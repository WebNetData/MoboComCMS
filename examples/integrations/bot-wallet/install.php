<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
// Default is read-only. Source guard changes are explicit and fail on unknown signatures.
$args = getopt('', ['root:', 'profile:', 'apply']);
$root = realpath($args['root'] ?? '');
$profile = $args['profile'] ?? '';
if (!$root || !is_dir($root . '/api') || !in_array($profile, ['MIRZA_WALLET_V1','CIRO_WALLET_V1'], true)) throw new RuntimeException('Use --root=/path/to/bot --profile=MIRZA_WALLET_V1|CIRO_WALLET_V1 [--apply]');
$targets = ['function.php' => ['DirectPayment']];
if ($profile === 'CIRO_WALLET_V1') { $targets['function.php'][] = 'DirectPayment_settle'; $targets['shortfall.php'] = ['sf_settle_short']; }
$patched = [];
$bundle = [];
foreach (['mobocom-pay-wallet.php','mobocom-pay-wallet-guard.php','schema.sql'] as $file) {
    $contents = file_get_contents(__DIR__ . '/' . $file);
    if ($contents === false || $contents === '') throw new RuntimeException('Receiver bundle is incomplete: ' . $file);
    $bundle[$file] = $contents;
}
$destinationFiles = ['mobocom-pay-wallet.php','mobocom-pay-wallet-guard.php','mobocom-wallet-config.php'];
foreach ($destinationFiles as $file) if (file_exists($root . '/api/' . $file)) throw new RuntimeException('Receiver/config already exists; preserve/review it: ' . $file);
if (!is_writable($root . '/api') || !is_writable($root)) throw new RuntimeException('Bot directories are not writable');
foreach ($targets as $file => $functions) {
    $path = $root . '/' . $file;
    $source = file_get_contents($path);
    if ($source === false || !is_writable($path) || str_contains($source, 'mobocom_wallet_service_guard(')) throw new RuntimeException('Unknown, unwritable or already guarded source; review before changing it: ' . $file);
    foreach ($functions as $name) {
        $pattern = '/(function\s+' . preg_quote($name, '/') . '\s*\(\s*(\$[A-Za-z_][A-Za-z0-9_]*)[^)]*\)\s*(?::\s*[A-Za-z_\\\\]+\s*)?\{)/';
        $count = 0;
        $source = preg_replace_callback($pattern, static function ($match) {
            return $match[1] . "\n    require_once __DIR__ . '/api/mobocom-pay-wallet-guard.php';\n    mobocom_wallet_service_guard(" . $match[2] . ");";
        }, $source, -1, $count);
        if ($count !== 1) throw new RuntimeException('Unsupported service entry: ' . $name);
    }
    $patched[$file] = $source;
}
echo 'Profile ' . $profile . '; guarded files: ' . implode(', ', array_keys($patched)) . "\n";
if (!array_key_exists('apply', $args)) { echo "Read-only preview. No files or database changed.\n"; exit; }
require $root . '/config.php';
if (!isset($pdo) || !($pdo instanceof PDO)) throw new RuntimeException('PDO configuration is required');
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$tables = $pdo->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN);
$matches = array_values(array_intersect(['payment_report','Payment_report'], $tables));
if (count($matches) !== 1) throw new RuntimeException('Payment table missing or ambiguous');
$pdo->exec($bundle['schema.sql']);
if ((int) $pdo->query('SELECT count(*) FROM mobocom_wallet_credits')->fetchColumn() !== 0) throw new RuntimeException('Existing wallet history needs a reviewed upgrade, never a fresh install');
$table = $matches[0];
foreach (['mobocom_wallet_payment_guard','mobocom_wallet_payment_delete_guard','mobocom_wallet_credit_update_guard','mobocom_wallet_credit_delete_guard'] as $name) $pdo->exec("DROP TRIGGER IF EXISTS `$name`");
$pdo->exec("CREATE TRIGGER mobocom_wallet_payment_guard BEFORE UPDATE ON `$table` FOR EACH ROW BEGIN
 IF EXISTS(SELECT 1 FROM mobocom_wallet_credits WHERE order_id=OLD.id_order) AND
   (NOT (NEW.id_order <=> OLD.id_order) OR NOT (NEW.id_user <=> OLD.id_user) OR NOT (NEW.price <=> OLD.price) OR NOT (NEW.payment_Status <=> 'wallet_credited'))
 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Wallet-only order cannot become a service payment'; END IF; END");
$pdo->exec("CREATE TRIGGER mobocom_wallet_payment_delete_guard BEFORE DELETE ON `$table` FOR EACH ROW BEGIN
 IF EXISTS(SELECT 1 FROM mobocom_wallet_credits WHERE order_id=OLD.id_order)
 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Wallet-only payment history is permanent'; END IF; END");
$pdo->exec("CREATE TRIGGER mobocom_wallet_credit_update_guard BEFORE UPDATE ON mobocom_wallet_credits FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Wallet credit history is immutable'");
$pdo->exec("CREATE TRIGGER mobocom_wallet_credit_delete_guard BEFORE DELETE ON mobocom_wallet_credits FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Wallet credit history is permanent'");
$backup = sys_get_temp_dir() . '/mobocom-wallet-backup-' . gmdate('Ymd-His') . '-' . bin2hex(random_bytes(3));
if (!mkdir($backup, 0700)) throw new RuntimeException('Backup directory unavailable');
$hashes = [];
foreach ($patched as $file => $source) {
    if (!copy($root . '/' . $file, $backup . '/' . $file)) throw new RuntimeException('Backup failed');
    $hashes[$file] = hash('sha256', $source);
}
function mw_install_atomic(string $path, string $contents): void {
    $temporary = dirname($path) . '/.mw-' . bin2hex(random_bytes(8)) . '.php';
    try {
        if (file_put_contents($temporary, $contents, LOCK_EX) === false || !rename($temporary, $path)) throw new RuntimeException('Atomic install write failed');
    } finally { if (is_file($temporary)) unlink($temporary); }
}
$config = ['enabled' => false, 'profile' => $profile, 'payment_table' => $matches[0], 'guarded_files' => $hashes];
$installed = [];
try {
    // Install all required dependencies while credits are disabled, before any service function changes.
    foreach (['mobocom-pay-wallet.php','mobocom-pay-wallet-guard.php'] as $file) {
        mw_install_atomic($root . '/api/' . $file, $bundle[$file]);
        $installed[] = $file;
    }
    mw_install_atomic($root . '/api/mobocom-wallet-config.php', "<?php\nreturn " . var_export($config, true) . ";\n");
    $installed[] = 'mobocom-wallet-config.php';
    foreach ($patched as $file => $source) mw_install_atomic($root . '/' . $file, $source);
    // This final rename is the only activation point. There are no later mutating steps.
    $config['enabled'] = true;
    mw_install_atomic($root . '/api/mobocom-wallet-config.php', "<?php\nreturn " . var_export($config, true) . ";\n");
} catch (Throwable $e) {
    foreach ($patched as $file => $_source) mw_install_atomic($root . '/' . $file, (string) file_get_contents($backup . '/' . $file));
    foreach ($installed as $file) if (is_file($root . '/api/' . $file)) unlink($root . '/api/' . $file);
    throw $e;
}
echo "Receiver installed; reload PHP workers, then verify capabilities and a synthetic no-service trial. Source backup: $backup\n";
