<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit;
$root = '/tmp/bot';
if ($argv[1] === 'setup') {
    @mkdir($root . '/api', 0700, true);
    file_put_contents($root . '/config.php', '<?php $pdo = new PDO("mysql:host=".getenv("DBHOST").";dbname=wallet", "wallet", "synthetic-wallet-only", [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]); $APIKEY="synthetic-test-token";');
    require $root . '/config.php';
    foreach (['mobocom_wallet_credits','mobocom_wallet_service_claims','payment_report','Payment_report','user','setting','panel_calls'] as $table) $pdo->exec("DROP TABLE IF EXISTS `$table`");
    $table = $argv[2] === 'CIRO_WALLET_V1' ? 'Payment_report' : 'payment_report';
    $pdo->exec('CREATE TABLE user (id BIGINT PRIMARY KEY, Balance INT NOT NULL DEFAULT 0, currency VARCHAR(10) DEFAULT \'IRT\') ENGINE=InnoDB');
    $pdo->exec("CREATE TABLE `$table` (id_order VARCHAR(100) PRIMARY KEY,id_user VARCHAR(20),price VARCHAR(200),payment_Status VARCHAR(100) DEFAULT 'Unpaid',currency VARCHAR(10) DEFAULT 'IRT') ENGINE=InnoDB");
    $pdo->exec('CREATE TABLE setting (api_token VARCHAR(100)) ENGINE=InnoDB');
    $pdo->exec('CREATE TABLE panel_calls (id INT AUTO_INCREMENT PRIMARY KEY, order_id VARCHAR(100)) ENGINE=InnoDB');
    $pdo->exec('INSERT INTO user(id,Balance) VALUES(123456789,1000000)');
    $source = '<?php function DirectPayment($order_id, $image = "images.jpg") { global $pdo; $pdo->prepare("INSERT INTO panel_calls(order_id) VALUES(?)")->execute([$order_id]); }';
    if ($argv[2] === 'CIRO_WALLET_V1') $source .= ' function DirectPayment_settle($orderId, $foo = null) { DirectPayment($orderId); }';
    file_put_contents($root . '/function.php', $source);
    file_put_contents($root . '/shortfall.php', '<?php function sf_settle_short($orderId, array $paymentReport, array $userRow, $price, $callback, $rows = []) { DirectPayment($orderId); }');
    file_put_contents($root . '/service.php', '<?php require __DIR__."/config.php"; require __DIR__."/function.php"; try { DirectPayment($_GET["order"]); echo "ok"; } catch(Throwable $e) { http_response_code(409); echo "blocked"; }');
    exit;
}
if ($argv[1] === 'sql') {
    require $root . '/config.php';
    $st = $pdo->query($argv[2]);
    echo json_encode($st->fetchAll(PDO::FETCH_ASSOC), JSON_THROW_ON_ERROR);
    exit;
}
$body = $argv[2];
$context = stream_context_create(['http' => ['method' => $argv[1] === 'service' ? 'GET' : 'POST', 'header' => "Content-Type: application/json\r\nToken: synthetic-test-token\r\n", 'content' => $body, 'ignore_errors' => true, 'timeout' => 10]]);
$url = $argv[1] === 'service' ? 'http://127.0.0.1:8080/service.php?order=' . rawurlencode($body) : 'http://127.0.0.1:8080/api/mobocom-pay-wallet.php';
$result = file_get_contents($url, false, $context);
preg_match('/\s(\d{3})\s/', $http_response_header[0] ?? '', $match);
echo json_encode(['status' => (int) ($match[1] ?? 0), 'body' => $result], JSON_THROW_ON_ERROR);
