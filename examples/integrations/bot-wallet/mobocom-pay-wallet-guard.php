<?php
declare(strict_types=1);

if (isset($_SERVER['SCRIPT_FILENAME']) && realpath($_SERVER['SCRIPT_FILENAME']) === __FILE__) {
    http_response_code(404);
    exit;
}

/** A durable service attempt and a wallet-only disposition cannot both win. */
function mobocom_wallet_service_guard($orderId): void
{
    global $pdo;
    $config = require __DIR__ . '/mobocom-wallet-config.php';
    $table = $config['payment_table'];
    if (!in_array($table, ['payment_report', 'Payment_report'], true) || !($pdo instanceof PDO)) {
        throw new RuntimeException('MoboCom wallet guard is not configured');
    }
    if ($pdo->inTransaction()) throw new RuntimeException('Service guard requires its own transaction');
    $pdo->beginTransaction();
    try {
        $st = $pdo->prepare("SELECT id_order FROM `$table` WHERE id_order = ? FOR UPDATE");
        $st->execute([(string) $orderId]);
        $orders = $st->fetchAll(PDO::FETCH_COLUMN);
        if (count($orders) !== 1 || (string) $orders[0] !== (string) $orderId) throw new RuntimeException('Order identity is ambiguous');
        $st = $pdo->prepare('SELECT delivery_id FROM mobocom_wallet_credits WHERE order_id = ? FOR UPDATE');
        $st->execute([(string) $orderId]);
        if ($st->fetchColumn() !== false) throw new RuntimeException('This order already has a wallet disposition');
        $pdo->prepare('INSERT INTO mobocom_wallet_service_claims (order_id) VALUES (?) ON DUPLICATE KEY UPDATE order_id = order_id')->execute([(string) $orderId]);
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
}
