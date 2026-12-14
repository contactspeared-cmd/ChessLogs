<?php

// Creates an account, or sets the role and password of an existing one.
// The rest of an existing profile (name, games, courses) is left alone.
//
//   php backend/database/set_account.php <email> <admin|coach|student> ["Display Name"]
//
// The password comes from ACCOUNT_PASSWORD, or is generated and printed once.

if (PHP_SAPI !== 'cli') {
    exit(1);
}

require_once __DIR__ . '/../api/config/db.php';
require_once __DIR__ . '/../api/config/helpers.php';
require_once __DIR__ . '/../api/config/auth.php';

$email = strtolower(trim($argv[1] ?? ''));
$role = $argv[2] ?? '';
$name = trim($argv[3] ?? '');

if (!filter_var($email, FILTER_VALIDATE_EMAIL) || !in_array($role, ['admin', 'coach', 'student'], true)) {
    fwrite(STDERR, "Usage: php set_account.php <email> <admin|coach|student> [\"Display Name\"]\n");
    exit(1);
}

$password = getenv('ACCOUNT_PASSWORD') ?: '';
$generated = $password === '';
if ($generated) {
    // Four groups without look-alike characters, about 90 bits.
    $alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
    do {
        $groups = [];
        for ($g = 0; $g < 4; $g++) {
            $group = '';
            for ($i = 0; $i < 4; $i++) {
                $group .= $alphabet[random_int(0, strlen($alphabet) - 1)];
            }
            $groups[] = $group;
        }
        $password = implode('-', $groups);
    } while (passwordProblem($password) !== '');
} elseif (($problem = passwordProblem($password, [$email, $name])) !== '') {
    fwrite(STDERR, "$problem\n");
    exit(1);
}

$pdo = getDbConnection();
ensureAppTables($pdo);
$stmt = $pdo->prepare('SELECT id FROM users WHERE LOWER(email) = ?');
$stmt->execute([$email]);
$id = $stmt->fetchColumn();

if ($id) {
    $pdo->prepare('UPDATE users SET role = ?, password_hash = ?, salt = ?, display_name = COALESCE(NULLIF(?, ""), display_name) WHERE id = ?')
        ->execute([$role, hashUserPassword($password), bin2hex(random_bytes(8)), $name, $id]);
    $pdo->prepare('DELETE FROM sessions WHERE user_id = ?')->execute([$id]);
    echo "Updated $email ($role). Profile kept, open sessions ended.\n";
} else {
    $pdo->prepare('INSERT INTO users (id, email, password_hash, salt, role, display_name) VALUES (?, ?, ?, ?, ?, ?)')
        ->execute(['usr-' . generateUuid(), $email, hashUserPassword($password), bin2hex(random_bytes(8)), $role, $name ?: strstr($email, '@', true)]);
    echo "Created $email ($role).\n";
}

if ($generated) {
    echo "Password: $password\n";
}
