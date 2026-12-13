<?php

require_once __DIR__ . '/../api/config/db.php';

echo "=== ChessLogs MySQL Migration Runner (3NF) ===\n";

try {
    $pdo = getDbConnection();
    $sqlPath = __DIR__ . '/schema.sql';

    if (!file_exists($sqlPath)) {
        throw new Exception("Schema file not found at: $sqlPath");
    }

    // An existing pre-3NF database must be converted, not overlaid.
    $hasLegacy = (int) $pdo->query("SELECT COUNT(*) FROM information_schema.tables
        WHERE table_schema = DATABASE() AND table_name = 'profiles'")->fetchColumn() > 0;
    $hasUsers = (int) $pdo->query("SELECT COUNT(*) FROM information_schema.tables
        WHERE table_schema = DATABASE() AND table_name = 'users'")->fetchColumn() > 0;

    if ($hasLegacy && !$hasUsers) {
        echo "Legacy schema detected. Run the upgrader instead:\n";
        echo "  php backend/database/migrate_3nf.php\n";
        exit(1);
    }

    echo "Reading schema from: $sqlPath\n";
    $sql = file_get_contents($sqlPath);
    $pdo->exec($sql);

    echo "Schema successfully migrated and tables initialized!\n";

    // Bootstrap an admin only when none exists. The password never lives in
    // the schema: it comes from the environment or is generated once.
    $adminCount = (int) $pdo->query("SELECT COUNT(*) FROM users WHERE role = 'admin'")->fetchColumn();
    if ($adminCount === 0) {
        $adminEmail = getenv('ADMIN_EMAIL') ?: 'admin@chesslogs.local';
        $adminPassword = getenv('ADMIN_PASSWORD');
        $generated = false;
        if (!$adminPassword) {
            $adminPassword = bin2hex(random_bytes(9));
            $generated = true;
        }
        $adminName = getenv('ADMIN_NAME') ?: 'Administrator';
        $stmt = $pdo->prepare('INSERT INTO users (id, email, password_hash, salt, role, first_name, display_name, rating)
            VALUES (?, ?, ?, ?, "admin", ?, ?, 2400)');
        $stmt->execute([
            'admin-' . bin2hex(random_bytes(8)),
            strtolower($adminEmail),
            password_hash($adminPassword, PASSWORD_BCRYPT),
            bin2hex(random_bytes(8)),
            $adminName,
            $adminName,
        ]);
        echo "\nAdmin account created:\n";
        echo "  Email:    $adminEmail\n";
        if ($generated) {
            echo "  Password: $adminPassword  (generated - store it now)\n";
        } else {
            echo "  Password: (from ADMIN_PASSWORD)\n";
        }
    }

    $stmt = $pdo->query("SHOW TABLES");
    $tables = $stmt->fetchAll(PDO::FETCH_COLUMN);
    echo "\nExisting tables in 'chesslogs':\n";
    foreach ($tables as $t) {
        echo "  - $t\n";
    }

    echo "\n=== Migration Complete ===\n";
} catch (\Exception $e) {
    echo "Migration failed: " . $e->getMessage() . "\n";
    exit(1);
}
