<?php
declare(strict_types=1);

// Dedicated endpoint. It never includes botapi, DirectPayment, or a panel client.
ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
function mw_reply(int $status, array $body): never {
    http_response_code($status);
    echo json_encode($body, JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    exit;
}
function mw_fail(int $status, string $code): never { mw_reply($status, ['error' => $code]); }
function mw_positive($value): bool {
    return is_string($value) && preg_match('/^[1-9][0-9]{0,18}$/D', $value) === 1
        && (strlen($value) < 19 || strcmp($value, '9223372036854775807') <= 0);
}
function mw_ready(PDO $pdo, array $config): bool {
    if (($config['enabled'] ?? false) !== true || !in_array($config['profile'] ?? '', ['MIRZA_WALLET_V1','CIRO_WALLET_V1','MIRZA_WALLET_V2','CIRO_WALLET_V2'], true)
        || !in_array($config['payment_table'] ?? '', ['payment_report','Payment_report'], true)) return false;
    if (!is_string($config['guard_sha256'] ?? null)
        || !hash_equals($config['guard_sha256'], hash_file('sha256', __DIR__ . '/mobocom-pay-wallet-guard.php') ?: '')) return false;
    if (str_starts_with($config['profile'], 'CIRO_') && empty($config['guarded_files']['shortfall.php'])) return false;
    foreach (($config['guarded_files'] ?? []) as $file => $hash) {
        if (!in_array($file, ['function.php','shortfall.php'], true) || !hash_equals($hash, hash_file('sha256', dirname(__DIR__) . '/' . $file) ?: '')) return false;
    }
    if (empty($config['guarded_files']['function.php'])) return false;
    $st = $pdo->prepare('SELECT TABLE_NAME, ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN (?,?,?,?)');
    $st->execute([$config['payment_table'], 'user', 'mobocom_wallet_credits', 'mobocom_wallet_service_claims']);
    $rows = $st->fetchAll(PDO::FETCH_ASSOC);
    if (count($rows) !== 4) return false;
    foreach ($rows as $row) if (strtoupper((string) $row['ENGINE']) !== 'INNODB') return false;
    $guards = $pdo->query("SELECT count(*) FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() AND TRIGGER_NAME IN ('mobocom_wallet_payment_disposition_guard','mobocom_wallet_payment_disposition_delete_guard','mobocom_wallet_credit_update_guard','mobocom_wallet_credit_delete_guard')")->fetchColumn();
    if ((int) $guards !== 4) return false;
    $disposition = $pdo->query("SELECT count(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='mobocom_wallet_credits' AND COLUMN_NAME='disposition' AND COLUMN_TYPE='enum(''ALL_WALLET'',''SURPLUS'')'")->fetchColumn();
    if ((int) $disposition !== 1) return false;
    return preg_match('/STRICT_TRANS_TABLES|STRICT_ALL_TABLES|TRADITIONAL/', (string) $pdo->query('SELECT @@sql_mode')->fetchColumn()) === 1;
}
function mw_result(array $body, string $status): array {
    $result = ['version' => $body['version'], 'delivery_id' => $body['delivery_id'], 'order_id' => $body['order_id'], 'user_id' => $body['user_id'],
        'credit_amount_rial' => $body['credit_amount_rial'], 'currency' => 'IRR', 'status' => $status];
    if ($body['version'] === 1) return $result + ['service_delivered' => false];
    return $result + ['disposition' => $body['disposition'], 'order_paid' => $body['disposition'] === 'SURPLUS'];
}
try {
    if (PHP_INT_SIZE !== 8 || ($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') mw_fail(405, 'METHOD_OR_RUNTIME_UNSUPPORTED');
    require dirname(__DIR__) . '/config.php';
    $config = require __DIR__ . '/mobocom-wallet-config.php';
    if (!isset($pdo) || !($pdo instanceof PDO)) mw_fail(503, 'DATABASE_UNAVAILABLE');
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $provided = $_SERVER['HTTP_TOKEN'] ?? '';
    $tokens = [];
    if (isset($APIKEY) && is_string($APIKEY) && $APIKEY !== '') $tokens[] = $APIKEY;
    $profile = (string) ($config['profile'] ?? '');
    $isCiro = str_starts_with($profile, 'CIRO_');
    if ($isCiro && is_file(__DIR__ . '/hash.txt')) $tokens[] = trim((string) file_get_contents(__DIR__ . '/hash.txt'));
    if (str_starts_with($profile, 'MIRZA_')) {
        $setting = $pdo->query('SELECT * FROM setting LIMIT 1')->fetch(PDO::FETCH_ASSOC);
        if (is_string($setting['api_token'] ?? null) && $setting['api_token'] !== '') $tokens = [$setting['api_token']];
    }
    $valid = false;
    foreach ($tokens as $token) if ($token !== '' && is_string($provided) && hash_equals($token, $provided)) $valid = true;
    if (!$valid) mw_fail(403, 'TOKEN_INVALID');
    if (!mw_ready($pdo, $config)) mw_fail(409, 'SERVICE_GUARD_NOT_READY');
    $raw = file_get_contents('php://input', false, null, 0, 4097);
    if ($raw === false || strlen($raw) > 4096) mw_fail(413, 'BODY_LIMIT');
    $body = json_decode($raw, true, 16, JSON_THROW_ON_ERROR);
    if (!is_array($body) || !in_array($body['version'] ?? null, [1, 2], true)) mw_fail(422, 'CONTRACT_INVALID');
    $version = $body['version'];
    if ($version === 2 && !str_ends_with($profile, '_V2')) mw_fail(422, 'CONTRACT_INVALID');
    preg_match_all('/"[a-z_]+"\s*:/', $raw, $rawKeys);
    if (str_contains($raw, '\\') || count($rawKeys[0]) !== count($body)) mw_fail(422, 'AMBIGUOUS_JSON');
    if (($body['actions'] ?? '') === "wallet_credit_capabilities_v$version") {
        if (count($body) !== 2) mw_fail(422, 'CONTRACT_INVALID');
        $result = ['version' => $version, 'profile' => ($isCiro ? 'CIRO' : 'MIRZA') . "_WALLET_V$version",
            'wallet_only' => true, 'idempotency' => true, 'status_query' => true, 'currency' => 'IRR', 'service_guard' => true];
        if ($version === 2) $result['surplus_after_paid'] = true;
        mw_reply(200, $result);
    }
    $keys = ['version','actions','delivery_id','order_id','user_id','requested_amount_rial','received_amount_rial','credit_amount_rial','currency'];
    if ($version === 2) $keys[] = 'disposition';
    $disposition = $version === 1 ? 'ALL_WALLET' : ($body['disposition'] ?? null);
    if (count($body) !== count($keys) || array_diff($keys, array_keys($body)) || !in_array($body['actions'], ["wallet_credit_v$version","wallet_credit_status_v$version"], true)
        || !in_array($disposition, ['ALL_WALLET','SURPLUS'], true)
        || !is_string($body['delivery_id']) || !preg_match('/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/D', $body['delivery_id'])
        || !is_string($body['order_id']) || !preg_match('/^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/D', $body['order_id'])
        || !mw_positive($body['user_id']) || strlen($body['user_id']) > 16 || strcmp(str_pad($body['user_id'], 16, '0', STR_PAD_LEFT), '9007199254740991') > 0
        || $body['currency'] !== 'IRR') mw_fail(422, 'CONTRACT_INVALID');
    foreach (['requested_amount_rial','received_amount_rial','credit_amount_rial'] as $key) if (!mw_positive($body[$key])) mw_fail(422, 'AMOUNT_INVALID');
    $requested = (int) $body['requested_amount_rial'];
    $received = (int) $body['received_amount_rial'];
    $credit = (int) $body['credit_amount_rial'];
    $maximumCredit = $disposition === 'SURPLUS' ? $received - $requested : $received;
    if ($credit > $maximumCredit || $credit % 10
        || ($version === 1 && ($received >= $requested || $received % 10))
        || ($disposition === 'SURPLUS' && $received <= $requested)) mw_fail(422, 'AMOUNT_INVALID');
    $identity = $body; unset($identity['actions']); ksort($identity);
    $fingerprint = hash('sha256', json_encode($identity, JSON_THROW_ON_ERROR));
    $pdo->beginTransaction();
    $table = $config['payment_table'];
    $st = $pdo->prepare("SELECT * FROM `$table` WHERE id_order = ? FOR UPDATE"); $st->execute([$body['order_id']]);
    $orders = $st->fetchAll(PDO::FETCH_ASSOC);
    if (count($orders) !== 1) { $pdo->rollBack(); mw_fail(409, 'ORDER_AMBIGUOUS'); }
    $order = $orders[0];
    if ((string) $order['id_order'] !== $body['order_id']) { $pdo->rollBack(); mw_fail(409, 'ORDER_ID_MISMATCH'); }
    if ((string) $order['id_user'] !== $body['user_id']) { $pdo->rollBack(); mw_fail(409, 'ORDER_USER_MISMATCH'); }
    $st = $pdo->prepare('SELECT * FROM mobocom_wallet_credits WHERE delivery_id = ? OR order_id = ? FOR UPDATE');
    $st->execute([$body['delivery_id'], $body['order_id']]); $existing = $st->fetchAll(PDO::FETCH_ASSOC);
    if ($existing) {
        if (count($existing) !== 1 || $existing[0]['delivery_id'] !== $body['delivery_id'] || !hash_equals($existing[0]['fingerprint'], $fingerprint)) { $pdo->rollBack(); mw_fail(409, 'EVENT_CONFLICT'); }
        $pdo->commit(); mw_reply(200, mw_result($body, 'credited'));
    }
    $isStatus = $body['actions'] === "wallet_credit_status_v$version";
    if ($isStatus && $version === 1) { $pdo->commit(); mw_reply(200, mw_result($body, 'not_found')); }
    $price = (string) $order['price'];
    if (!preg_match('/^[1-9][0-9]{0,14}(?:\.0{1,2})?$/D', $price) || ((int) $price) * 10 !== $requested) { $pdo->rollBack(); mw_fail(409, 'ORDER_PRICE_MISMATCH'); }
    $paymentStatus = strtolower((string) $order['payment_Status']);
    $st = $pdo->prepare('SELECT order_id FROM mobocom_wallet_service_claims WHERE order_id = ? FOR UPDATE');
    $st->execute([$body['order_id']]);
    $serviceClaimed = $st->fetchColumn() !== false;
    if ($disposition === 'SURPLUS') {
        if ($paymentStatus !== 'paid' || !$serviceClaimed) { $pdo->rollBack(); mw_fail(409, 'PAID_SERVICE_CLAIM_REQUIRED'); }
    } elseif (!in_array($paymentStatus, ['unpaid','waiting'], true) || $serviceClaimed) {
        $pdo->rollBack(); mw_fail(409, 'UNCLAIMED_PENDING_ORDER_REQUIRED');
    }
    if ($isStatus) { $pdo->commit(); mw_reply(200, mw_result($body, 'not_found')); }
    $st = $pdo->prepare('SELECT * FROM user WHERE id = ? FOR UPDATE'); $st->execute([$body['user_id']]); $user = $st->fetch(PDO::FETCH_ASSOC);
    if (!$user) { $pdo->rollBack(); mw_fail(409, 'USER_NOT_FOUND'); }
    // Ciro's inactive/currency-converted wallets are not silently mixed with toman.
    if ($isCiro && (($user['currency'] ?? '') !== 'IRT' || ($order['currency'] ?? '') !== 'IRT')) { $pdo->rollBack(); mw_fail(409, 'ACTIVE_TOMAN_WALLET_REQUIRED'); }
    $st = $pdo->prepare('INSERT INTO mobocom_wallet_credits (delivery_id,order_id,user_id,fingerprint,received_rial,credit_rial,disposition) VALUES (?,?,?,?,?,?,?)');
    $st->execute([$body['delivery_id'],$body['order_id'],$body['user_id'],$fingerprint,$body['received_amount_rial'],$body['credit_amount_rial'],$disposition]);
    $amount = intdiv($credit, 10);
    $st = $pdo->prepare('UPDATE user SET Balance = Balance + ? WHERE id = ? AND Balance >= 0 AND Balance <= ?');
    $st->execute([$amount,$body['user_id'],2147483647 - $amount]);
    if ($st->rowCount() !== 1) throw new RuntimeException('Wallet precision or capacity unsupported');
    if ($disposition === 'ALL_WALLET') {
        $st = $pdo->prepare("UPDATE `$table` SET payment_Status = 'wallet_credited' WHERE id_order = ? AND payment_Status = ?");
        $st->execute([$body['order_id'],$order['payment_Status']]);
        if ($st->rowCount() !== 1) throw new RuntimeException('Order changed concurrently');
    }
    $pdo->commit(); mw_reply(200, mw_result($body, 'credited'));
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) $pdo->rollBack();
    mw_fail(409, 'WALLET_ACTION_NOT_CONFIRMED');
}
