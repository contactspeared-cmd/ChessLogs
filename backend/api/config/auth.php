<?php

/**
 * Sessions and access rules. Every endpoint decides who is calling from the
 * bearer token alone; ids in a request body are never trusted for that.
 */

require_once __DIR__ . '/history.php';

const SESSION_DAYS = 30;
const LOGIN_ATTEMPTS = 10;
const LOGIN_WINDOW_MINUTES = 1;

/**
 * Creates the tables added after the original schema. Also in schema.sql; this
 * spares existing databases a manual migration. Must run outside a transaction.
 */
function ensureAppTables(PDO $pdo) {
    static $done = false;
    if ($done) {
        return;
    }
    $done = true;
    ensureHistoryTable($pdo);

    // `course_ratings` is created last, so its presence means the rest is there too.
    $exists = $pdo->query("SELECT 1 FROM information_schema.tables
        WHERE table_schema = DATABASE() AND table_name = 'course_ratings'")->fetchColumn();
    if ($exists) {
        return;
    }

    $options = 'ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
    $pdo->exec("CREATE TABLE IF NOT EXISTS `sessions` (
        `token_hash` CHAR(64) NOT NULL,
        `user_id` VARCHAR(64) NOT NULL,
        `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        `expires_at` DATETIME NOT NULL,
        PRIMARY KEY (`token_hash`),
        KEY `idx_sessions_expiry` (`expires_at`),
        CONSTRAINT `fk3_sessions_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
    ) $options");
    $pdo->exec("CREATE TABLE IF NOT EXISTS `login_attempts` (
        `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        `attempt_key` CHAR(64) NOT NULL,
        `attempted_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (`id`),
        KEY `idx_attempts` (`attempt_key`, `attempted_at`)
    ) $options");
    // No foreign key to users below: what someone wrote outlives their account,
    // and lines up again if the account is restored.
    $pdo->exec("CREATE TABLE IF NOT EXISTS `support_tickets` (
        `id` VARCHAR(64) NOT NULL,
        `user_id` VARCHAR(64) NOT NULL,
        `user_name` VARCHAR(255) NULL,
        `user_email` VARCHAR(255) NULL,
        `category` VARCHAR(100) NOT NULL,
        `subject` VARCHAR(255) NOT NULL,
        `message` TEXT NOT NULL,
        `status` ENUM('open', 'in-review', 'resolved') NOT NULL DEFAULT 'open',
        `priority` ENUM('low', 'medium', 'high') NOT NULL DEFAULT 'medium',
        `response` TEXT NULL,
        `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (`id`),
        KEY `idx_tickets_user` (`user_id`)
    ) $options");
    $pdo->exec("CREATE TABLE IF NOT EXISTS `feedback_items` (
        `id` VARCHAR(64) NOT NULL,
        `user_id` VARCHAR(64) NOT NULL,
        `user_name` VARCHAR(255) NULL,
        `category` VARCHAR(100) NOT NULL,
        `rating` TINYINT NOT NULL,
        `title` VARCHAR(255) NOT NULL,
        `comments` TEXT NOT NULL,
        `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (`id`)
    ) $options");
    $pdo->exec("CREATE TABLE IF NOT EXISTS `feedback_votes` (
        `feedback_id` VARCHAR(64) NOT NULL,
        `user_id` VARCHAR(64) NOT NULL,
        PRIMARY KEY (`feedback_id`, `user_id`),
        CONSTRAINT `fk3_votes_feedback` FOREIGN KEY (`feedback_id`) REFERENCES `feedback_items` (`id`) ON DELETE CASCADE
    ) $options");
    $hasDetails = $pdo->query("SELECT 1 FROM information_schema.columns
        WHERE table_schema = DATABASE() AND table_name = 'coach_credentials' AND column_name = 'experience'")->fetchColumn();
    if (!$hasDetails) {
        $pdo->exec('ALTER TABLE `coach_credentials`
            ADD COLUMN `rating` VARCHAR(16) NULL,
            ADD COLUMN `specialty` VARCHAR(100) NULL,
            ADD COLUMN `experience` VARCHAR(100) NULL,
            ADD COLUMN `bio` TEXT NULL');
    }
    $hasSuspension = $pdo->query("SELECT 1 FROM information_schema.columns
        WHERE table_schema = DATABASE() AND table_name = 'users' AND column_name = 'suspended_at'")->fetchColumn();
    if (!$hasSuspension) {
        $pdo->exec('ALTER TABLE `users`
            ADD COLUMN `suspended_at` DATETIME NULL,
            ADD COLUMN `suspension_reason` VARCHAR(255) NULL');
    }
    $pdo->exec("CREATE TABLE IF NOT EXISTS `messages` (
        `id` VARCHAR(64) NOT NULL,
        `sender_id` VARCHAR(64) NOT NULL,
        `receiver_id` VARCHAR(64) NOT NULL,
        `text` TEXT NOT NULL,
        `pgn` TEXT NULL,
        `is_read` TINYINT(1) NOT NULL DEFAULT 0,
        `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        PRIMARY KEY (`id`),
        KEY `idx_messages_sender` (`sender_id`, `created_at`),
        KEY `idx_messages_receiver` (`receiver_id`, `created_at`)
    ) $options");
    $pdo->exec("CREATE TABLE IF NOT EXISTS `course_ratings` (
        `course_id` VARCHAR(64) NOT NULL,
        `user_id` VARCHAR(64) NOT NULL,
        `stars` TINYINT NOT NULL,
        `comment` TEXT NULL,
        `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (`course_id`, `user_id`),
        KEY `idx_ratings_user` (`user_id`),
        CONSTRAINT `fk3_ratings_course` FOREIGN KEY (`course_id`) REFERENCES `courses` (`id`) ON DELETE CASCADE,
        CONSTRAINT `fk3_ratings_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
    ) $options");
}

/** Opens a session and returns its token. Only a hash of it is stored. */
function startSession(PDO $pdo, string $userId): string {
    ensureAppTables($pdo);
    $pdo->exec('DELETE FROM sessions WHERE expires_at < NOW()');
    $token = bin2hex(random_bytes(32));
    $pdo->prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, NOW() + INTERVAL ' . SESSION_DAYS . ' DAY)')
        ->execute([hash('sha256', $token), $userId]);
    return $token;
}

function bearerToken(): string {
    // Apache drops the header unless it is passed through under another name.
    $header = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if ($header === '' && function_exists('getallheaders')) {
        $headers = array_change_key_case(getallheaders(), CASE_LOWER);
        $header = $headers['authorization'] ?? '';
    }
    return preg_match('/^Bearer\s+([a-f0-9]{64})$/i', trim($header), $m) ? strtolower($m[1]) : '';
}

/** The signed-in account, or null. The role is read fresh on every request. */
function currentUser(PDO $pdo): ?array {
    static $user = false;
    if ($user !== false) {
        return $user;
    }
    ensureAppTables($pdo);
    $user = null;
    $token = bearerToken();
    if ($token !== '') {
        $stmt = $pdo->prepare('SELECT u.id, u.email, u.role, u.display_name, u.suspended_at FROM sessions s
            INNER JOIN users u ON u.id = s.user_id
            WHERE s.token_hash = ? AND s.expires_at > NOW()');
        $stmt->execute([hash('sha256', $token)]);
        $user = $stmt->fetch() ?: null;
        if ($user && !empty($user['suspended_at'])) {
            $user = null;
        }
    }
    return $user;
}

function requireUser(PDO $pdo, array $roles = []): array {
    $user = currentUser($pdo);
    if (!$user) {
        jsonError('Sign in to continue.', 401);
    }
    if ($roles && !in_array($user['role'], $roles, true)) {
        jsonError('Your account is not allowed to do this.', 403);
    }
    return $user;
}

/** Lets someone through for their own data, or when they hold one of the roles. */
function requireSelfOr(PDO $pdo, $ownerId, array $roles): array {
    $user = requireUser($pdo);
    if ((string) $ownerId !== $user['id'] && !in_array($user['role'], $roles, true)) {
        jsonError('Your account is not allowed to do this.', 403);
    }
    return $user;
}

/** Who to name in the deletion history. */
function actorOf(array $user): array {
    return ['id' => $user['id'], 'name' => $user['display_name'], 'email' => $user['email'], 'role' => $user['role']];
}

/** What anyone may see about an account. */
function publicProfile(array $u): array {
    $keys = ['id', 'role', 'display_name', 'avatar_url', 'bio', 'chesscom_username', 'elo_rating', 'current_elo', 'min_student_elo', 'coaching_standards'];
    return array_intersect_key($u, array_flip($keys));
}

function loginKeys(string $email): array {
    $ip = $_SERVER['REMOTE_ADDR'] ?? '';
    return [hash('sha256', "email:$email|$ip"), hash('sha256', "ip:$ip")];
}

/** Stops password guessing: a few tries per email, and more per address overall. */
function refuseIfThrottled(PDO $pdo, string $email) {
    ensureAppTables($pdo);
    $stmt = $pdo->prepare('SELECT COUNT(*) FROM login_attempts
        WHERE attempt_key = ? AND attempted_at > NOW() - INTERVAL ' . LOGIN_WINDOW_MINUTES . ' MINUTE');
    foreach (loginKeys($email) as $i => $key) {
        $stmt->execute([$key]);
        if ((int) $stmt->fetchColumn() >= LOGIN_ATTEMPTS * ($i === 0 ? 1 : 5)) {
            jsonError('Too many failed sign-ins. Wait ' . LOGIN_WINDOW_MINUTES . (LOGIN_WINDOW_MINUTES === 1 ? ' minute' : ' minutes') . ' and try again.', 429);
        }
    }
}

function recordFailedLogin(PDO $pdo, string $email) {
    $pdo->exec('DELETE FROM login_attempts WHERE attempted_at < NOW() - INTERVAL 1 DAY');
    $stmt = $pdo->prepare('INSERT INTO login_attempts (attempt_key) VALUES (?)');
    foreach (loginKeys($email) as $key) {
        $stmt->execute([$key]);
    }
}
