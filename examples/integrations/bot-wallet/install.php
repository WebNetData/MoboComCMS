<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
// Stop bot and PHP workers before an apply. SQL DDL commits independently of file replacement.
$args = getopt('', ['root:', 'profile:', 'apply', 'upgrade']);
$root = realpath($args['root'] ?? '');
$profile = $args['profile'] ?? '';
$upgrade = array_key_exists('upgrade', $args);
$profiles = ['MIRZA_WALLET_V1','CIRO_WALLET_V1','MIRZA_WALLET_V2','CIRO_WALLET_V2'];
if (!$root || !is_dir($root . '/api') || !in_array($profile, $profiles, true) || ($upgrade && !str_ends_with($profile, '_V2'))) {
    throw new RuntimeException('Use --root=/path/to/bot --profile=MIRZA_WALLET_V1|CIRO_WALLET_V1|MIRZA_WALLET_V2|CIRO_WALLET_V2 [--upgrade] [--apply]');
}
$isCiro = str_starts_with($profile, 'CIRO_');
$targets = ['function.php' => ['DirectPayment']];
if ($isCiro) { $targets['function.php'][] = 'DirectPayment_settle'; $targets['shortfall.php'] = ['sf_settle_short']; }
$patched = [];
$bundle = [];
foreach (['mobocom-pay-wallet.php','mobocom-pay-wallet-guard.php','schema.sql'] as $file) {
    $contents = file_get_contents(__DIR__ . '/' . $file);
    if ($contents === false || $contents === '') throw new RuntimeException('Receiver bundle is incomplete: ' . $file);
    $bundle[$file] = $contents;
}
$destinationFiles = ['mobocom-pay-wallet.php','mobocom-pay-wallet-guard.php','mobocom-wallet-config.php'];
$prior = null;
foreach ($destinationFiles as $file) {
    if ($upgrade !== is_file($root . '/api/' . $file)) throw new RuntimeException('Receiver/config presence does not match the selected install mode: ' . $file);
}
if ($upgrade) {
    $prior = require $root . '/api/mobocom-wallet-config.php';
    if (!is_array($prior) || ($prior['profile'] ?? '') !== substr($profile, 0, -1) . '1'
        || !is_array($prior['guarded_files'] ?? null)
        || array_keys($prior['guarded_files']) !== array_keys($targets)) {
        throw new RuntimeException('Upgrade needs the existing V1 receiver of the same bot profile');
    }
}
if (!is_writable($root . '/api') || !is_writable($root)) throw new RuntimeException('Bot directories are not writable');
foreach ($targets as $file => $functions) {
    $path = $root . '/' . $file;
    $source = file_get_contents($path);
    if ($source === false || !is_writable($path)) throw new RuntimeException('Source missing or unwritable: ' . $file);
    if ($upgrade) {
        if (!hash_equals($prior['guarded_files'][$file], hash('sha256', $source))
            || substr_count($source, 'mobocom_wallet_service_guard(') !== count($functions)) {
            throw new RuntimeException('Installed source guard differs from the saved V1 source: ' . $file);
        }
        $patched[$file] = $source;
        continue;
    }
    if (str_contains($source, 'mobocom_wallet_service_guard(')) throw new RuntimeException('Already guarded source: ' . $file);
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
$table = $matches[0];
if ($upgrade && ($prior['payment_table'] ?? '') !== $table) throw new RuntimeException('Payment table differs from the installed receiver');
if ($upgrade && (!in_array('mobocom_wallet_credits', $tables, true) || !in_array('mobocom_wallet_service_claims', $tables, true))) {
    throw new RuntimeException('Installed wallet history tables are missing');
}
if (!$upgrade && in_array('mobocom_wallet_credits', $tables, true)
    && (int) $pdo->query('SELECT count(*) FROM mobocom_wallet_credits')->fetchColumn() !== 0) {
    throw new RuntimeException('Existing wallet history requires an upgrade');
}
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
if ($upgrade) {
    foreach ($destinationFiles as $file) {
        if (!copy($root . '/api/' . $file, $backup . '/' . $file)) throw new RuntimeException('Receiver backup failed');
    }
}
echo "Source backup: $backup\n";
$config = ['enabled' => false, 'profile' => $profile, 'payment_table' => $table, 'guarded_files' => $hashes,
    'guard_sha256' => hash('sha256', $bundle['mobocom-pay-wallet-guard.php'])];
function mw_install_config(string $root, array $config): void {
    mw_install_atomic($root . '/api/mobocom-wallet-config.php', "<?php\nreturn " . var_export($config, true) . ";\n");
}
function mw_install_schema(PDO $pdo, string $table, bool $isCiro, string $schema): void {
    $pdo->exec($schema);
    $column = $pdo->query("SHOW COLUMNS FROM mobocom_wallet_credits WHERE Field='disposition'")->fetch(PDO::FETCH_ASSOC);
    if (!$column) {
        $pdo->exec("ALTER TABLE mobocom_wallet_credits ADD COLUMN disposition ENUM('ALL_WALLET','SURPLUS') NOT NULL DEFAULT 'ALL_WALLET'");
    } elseif ($column['Type'] !== "enum('ALL_WALLET','SURPLUS')" || trim((string) $column['Default'], "'") !== 'ALL_WALLET' || $column['Null'] !== 'NO') {
        throw new RuntimeException('Unexpected wallet disposition schema');
    }
    $triggers = $pdo->query("SELECT TRIGGER_NAME FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE()")->fetchAll(PDO::FETCH_COLUMN);
    $keepCurrency = $isCiro ? ' OR NOT (BINARY NEW.currency <=> BINARY OLD.currency)' : '';
    $definitions = [
        'mobocom_wallet_payment_disposition_guard' => "BEFORE UPDATE ON `$table` FOR EACH ROW BEGIN
         DECLARE resolution VARCHAR(10);
         SET resolution = (SELECT disposition FROM mobocom_wallet_credits WHERE order_id = BINARY OLD.id_order FOR UPDATE);
         IF resolution IS NOT NULL AND (
           NOT (BINARY NEW.id_order <=> BINARY OLD.id_order) OR NOT (BINARY NEW.id_user <=> BINARY OLD.id_user)
           OR NOT (BINARY NEW.price <=> BINARY OLD.price)$keepCurrency
           OR (resolution='ALL_WALLET' AND NOT (BINARY NEW.payment_Status <=> BINARY 'wallet_credited'))
           OR (resolution='SURPLUS' AND NOT (LOWER(NEW.payment_Status) <=> 'paid'))
         ) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Wallet disposition and order facts are immutable'; END IF; END",
        'mobocom_wallet_payment_disposition_delete_guard' => "BEFORE DELETE ON `$table` FOR EACH ROW BEGIN
         IF EXISTS(SELECT 1 FROM mobocom_wallet_credits WHERE order_id=BINARY OLD.id_order FOR UPDATE)
         THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Wallet payment history is permanent'; END IF; END",
        'mobocom_wallet_credit_update_guard' => "BEFORE UPDATE ON mobocom_wallet_credits FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Wallet credit history is immutable'",
        'mobocom_wallet_credit_delete_guard' => "BEFORE DELETE ON mobocom_wallet_credits FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Wallet credit history is permanent'",
    ];
    foreach ($definitions as $name => $definition) {
        if (!in_array($name, $triggers, true)) $pdo->exec("CREATE TRIGGER `$name` $definition");
    }
    // Install the new guard before retiring the V1 guard. Both protect V1 history.
    $pdo->exec('DROP TRIGGER IF EXISTS mobocom_wallet_payment_guard');
    $pdo->exec('DROP TRIGGER IF EXISTS mobocom_wallet_payment_delete_guard');
}
$installed = [];
try {
    if ($upgrade) mw_install_config($root, array_replace($prior, ['enabled' => false]));
    mw_install_schema($pdo, $table, $isCiro, $bundle['schema.sql']);
    // Install all required dependencies while credits are disabled, before any service function changes.
    foreach (['mobocom-pay-wallet.php','mobocom-pay-wallet-guard.php'] as $file) {
        mw_install_atomic($root . '/api/' . $file, $bundle[$file]);
        $installed[] = $file;
    }
    mw_install_config($root, $config);
    $installed[] = 'mobocom-wallet-config.php';
    if (!$upgrade) foreach ($patched as $file => $source) mw_install_atomic($root . '/' . $file, $source);
    // This final rename is the only activation point. There are no later mutating steps.
    $config['enabled'] = true;
    mw_install_config($root, $config);
} catch (Throwable $e) {
    if ($upgrade) {
        foreach (array_slice($destinationFiles, 0, 2) as $file) mw_install_atomic($root . '/api/' . $file, (string) file_get_contents($backup . '/' . $file));
        // DDL may already have committed. Keep wallet credit disabled and preserve every service guard.
        mw_install_config($root, array_replace($prior, ['enabled' => false]));
    } else {
        foreach ($patched as $file => $_source) mw_install_atomic($root . '/' . $file, (string) file_get_contents($backup . '/' . $file));
        foreach ($installed as $file) if (is_file($root . '/api/' . $file)) unlink($root . '/api/' . $file);
    }
    throw $e;
}
echo "Receiver installed. Reload workers and verify capabilities with a synthetic order before enabling the MoboCom connection.\n";
