<?php


require_once __DIR__ . '/config/cors.php';
require_once __DIR__ . '/config/db.php';
require_once __DIR__ . '/config/helpers.php';

$pdo = getDbConnection();
$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? '';
$body = getJsonBody();
if (!$action && isset($body['action'])) {
    $action = $body['action'];
}




if ($action === 'login' && $method === 'POST') {
    $email = strtolower(trim($body['email'] ?? ''));
    $password = (string)($body['password'] ?? '');

    if (!$email || !$password) {
        jsonError('Email and password are required.', 400);
    }

    $stmt = $pdo->prepare(profileSelectSql('WHERE LOWER(u.email) = ? LIMIT 1'));
    $stmt->execute([$email]);
    $user = $stmt->fetch();

    if (!$user || !verifyPasswordHash($password, $user['password_hash'], $user['salt'] ?? '')) {
        jsonError('Invalid email or password. Please verify your credentials.', 401);
    }

    if (!empty($user['suspended_at'])) {
        jsonError('This account is suspended. Contact the administrator if you believe this is a mistake.', 403);
    }

    $safeProfile = sanitizeProfile($user);
    $token = bin2hex(random_bytes(24));

    jsonResponse([
        'user' => [
            'id' => $safeProfile['id'],
            'email' => $safeProfile['email'],
        ],
        'profile' => $safeProfile,
        'token' => $token,
    ]);
}




if ($action === 'signup' && $method === 'POST') {
    $firstName = trim($body['firstName'] ?? $body['first_name'] ?? '');
    $middleInitial = trim($body['middleInitial'] ?? $body['middle_initial'] ?? '');
    $lastName = trim($body['lastName'] ?? $body['last_name'] ?? '');
    $suffix = trim($body['suffix'] ?? '');
    $dateOfBirth = trim($body['dateOfBirth'] ?? $body['date_of_birth'] ?? '');
    $email = strtolower(trim($body['email'] ?? ''));
    $password = (string)($body['password'] ?? '');
    $confirmPassword = isset($body['confirmPassword']) ? (string)$body['confirmPassword'] : null;
    $chesscomUsername = trim($body['chesscomUsername'] ?? $body['chesscom_username'] ?? '');
    $role = 'student';

    if (!$firstName || !$lastName) {
        jsonError('First name and last name are required.', 400);
    }
    if (!$email || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        jsonError('A valid email address is required.', 400);
    }
    if (!$password || strlen($password) < 6) {
        jsonError('Password must be at least 6 characters long.', 400);
    }
    if ($confirmPassword !== null && $password !== $confirmPassword) {
        jsonError('Passwords do not match. Please re-enter.', 400);
    }


    $check = $pdo->prepare('SELECT id FROM users WHERE LOWER(email) = ? LIMIT 1');
    $check->execute([$email]);
    if ($check->fetch()) {
        jsonError('An account with this email already exists. Please sign in.', 409);
    }

    $id = 'usr-' . generateUuid();
    $salt = bin2hex(random_bytes(8));
    $hashedPassword = hashUserPassword($password);
    $displayName = formatCompositeName($firstName, $middleInitial, $lastName, $suffix);

    $sql = 'INSERT INTO users (
        id, email, password_hash, salt, role,
        first_name, middle_initial, last_name, suffix, date_of_birth,
        display_name, chesscom_username, bio, avatar_url, rating,
        created_at, updated_at
    ) VALUES (
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        NOW(), NOW()
    )';

    $avatarUrl = $body['avatar_url'] ?? 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80';
    $bio = $body['bio'] ?? '';
    $rating = isset($body['current_elo']) ? (int)$body['current_elo'] : 1200;
    $dob = $dateOfBirth ? date('Y-m-d', strtotime($dateOfBirth)) : null;

    $stmt = $pdo->prepare($sql);
    $stmt->execute([
        $id,
        $email,
        $hashedPassword,
        $salt,
        $role,
        $firstName,
        $middleInitial,
        $lastName,
        $suffix,
        $dob,
        $displayName,
        $chesscomUsername ?: null,
        $bio,
        $avatarUrl,
        $rating,
    ]);

    $fetch = $pdo->prepare(profileSelectSql('WHERE u.id = ?'));
    $fetch->execute([$id]);
    $created = $fetch->fetch();
    $safeProfile = sanitizeProfile($created);
    $token = bin2hex(random_bytes(24));

    jsonResponse([
        'user' => [
            'id' => $safeProfile['id'],
            'email' => $safeProfile['email'],
        ],
        'profile' => $safeProfile,
        'token' => $token,
    ], 201);
}




if ($action === 'chesscom' && $method === 'POST') {
    $username = trim($body['username'] ?? $body['chesscom_username'] ?? '');
    if (!$username) {
        jsonError('Chess.com username is required.', 400);
    }
    $cleanUsername = strtolower($username);


    $stmt = $pdo->prepare(profileSelectSql('WHERE LOWER(u.chesscom_username) = ? LIMIT 1'));
    $stmt->execute([$cleanUsername]);
    $user = $stmt->fetch();

    if ($user) {
        $safeProfile = sanitizeProfile($user);
        jsonResponse([
            'user' => [
                'id' => $safeProfile['id'],
                'email' => $safeProfile['email'] ?? "{$cleanUsername}@chess.com",
            ],
            'profile' => $safeProfile,
            'token' => bin2hex(random_bytes(24)),
        ]);
    }


    $id = 'chesscom-' . $cleanUsername;
    $displayName = $body['displayName'] ?? $username;
    $avatarUrl = $body['avatarUrl'] ?? 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80';
    $bio = $body['bio'] ?? "Chess.com player {$username}";
    $email = "{$cleanUsername}@chess.com";

    $insert = $pdo->prepare('INSERT INTO users (
        id, email, role, display_name, chesscom_username, bio, avatar_url, rating, created_at, updated_at
    ) VALUES (
        ?, ?, "student", ?, ?, ?, ?, 1200, NOW(), NOW()
    ) ON DUPLICATE KEY UPDATE display_name = VALUES(display_name), avatar_url = VALUES(avatar_url)');
    $insert->execute([$id, $email, $displayName, $cleanUsername, $bio, $avatarUrl]);

    $fetch = $pdo->prepare(profileSelectSql('WHERE u.id = ?'));
    $fetch->execute([$id]);
    $created = $fetch->fetch();
    $safeProfile = sanitizeProfile($created);

    jsonResponse([
        'user' => [
            'id' => $safeProfile['id'],
            'email' => $safeProfile['email'],
        ],
        'profile' => $safeProfile,
        'token' => bin2hex(random_bytes(24)),
    ]);
}




if ($action === 'profile') {
    if ($method === 'GET') {
        $id = $_GET['id'] ?? '';
        if (!$id) {
            jsonError('User ID is required.', 400);
        }
        $stmt = $pdo->prepare(profileSelectSql('WHERE u.id = ? LIMIT 1'));
        $stmt->execute([$id]);
        $row = $stmt->fetch();
        if (!$row) {
            jsonError('User profile not found.', 404);
        }
        jsonResponse(sanitizeProfile($row));
    }

    if ($method === 'PUT' || $method === 'POST') {
        $id = $body['id'] ?? $_GET['id'] ?? '';
        if (!$id) {
            jsonError('User ID is required to update profile.', 400);
        }

        $fields = [];
        $params = [];
        $coachFields = [];
        $coachParams = [];

        $allowedKeys = [
            'first_name', 'middle_initial', 'last_name', 'suffix',
            'date_of_birth', 'display_name', 'avatar_url', 'chesscom_username',
            'bio'
        ];

        foreach ($allowedKeys as $k) {
            if (array_key_exists($k, $body)) {
                $fields[] = "`$k` = ?";
                $params[] = $body[$k];
            }
        }

        if (isset($body['firstName']) && !array_key_exists('first_name', $body)) {
            $fields[] = '`first_name` = ?';
            $params[] = $body['firstName'];
        }
        if (isset($body['middleInitial']) && !array_key_exists('middle_initial', $body)) {
            $fields[] = '`middle_initial` = ?';
            $params[] = $body['middleInitial'];
        }
        if (isset($body['lastName']) && !array_key_exists('last_name', $body)) {
            $fields[] = '`last_name` = ?';
            $params[] = $body['lastName'];
        }
        if (isset($body['displayName']) && !array_key_exists('display_name', $body)) {
            $fields[] = '`display_name` = ?';
            $params[] = $body['displayName'];
        }
        if (isset($body['dateOfBirth']) && !array_key_exists('date_of_birth', $body)) {
            $fields[] = '`date_of_birth` = ?';
            $params[] = $body['dateOfBirth'];
        }
        if (isset($body['chesscomUsername']) && !array_key_exists('chesscom_username', $body)) {
            $fields[] = '`chesscom_username` = ?';
            $params[] = $body['chesscomUsername'] ?: null;
        }
        if (isset($body['avatarUrl']) && !array_key_exists('avatar_url', $body)) {
            $fields[] = '`avatar_url` = ?';
            $params[] = $body['avatarUrl'];
        }
        // The duplicated elo_rating/current_elo columns were merged into users.rating.
        foreach (['current_elo', 'elo_rating', 'rating'] as $ratingKey) {
            if (array_key_exists($ratingKey, $body)) {
                $fields[] = '`rating` = ?';
                $params[] = (int) $body[$ratingKey];
            }
        }
        foreach (['currentElo', 'eloRating', 'rating'] as $ratingKey) {
            if (isset($body[$ratingKey]) && !array_key_exists('rating', $body)
                && !array_key_exists('current_elo', $body) && !array_key_exists('elo_rating', $body)) {
                $fields[] = '`rating` = ?';
                $params[] = (int) $body[$ratingKey];
            }
        }

        if (array_key_exists('min_student_elo', $body)) {
            $coachFields[] = '`min_student_elo` = ?';
            $coachParams[] = (int) $body['min_student_elo'];
        } elseif (isset($body['minStudentElo'])) {
            $coachFields[] = '`min_student_elo` = ?';
            $coachParams[] = (int) $body['minStudentElo'];
        }
        if (array_key_exists('coaching_standards', $body)) {
            $coachFields[] = '`coaching_standards` = ?';
            $coachParams[] = $body['coaching_standards'];
        } elseif (isset($body['coachingStandards'])) {
            $coachFields[] = '`coaching_standards` = ?';
            $coachParams[] = $body['coachingStandards'];
        }

        if (empty($fields) && empty($coachFields)) {
            jsonError('No valid profile fields provided for update.', 400);
        }

        if (!empty($fields)) {
            $fields[] = '`updated_at` = NOW()';
            $params[] = $id;

            $sql = 'UPDATE users SET ' . implode(', ', $fields) . ' WHERE id = ?';
            $stmt = $pdo->prepare($sql);
            $stmt->execute($params);
        }

        if (!empty($coachFields)) {
            $minElo = array_key_exists('min_student_elo', $body)
                ? (int) $body['min_student_elo']
                : (isset($body['minStudentElo']) ? (int) $body['minStudentElo'] : null);
            $standards = array_key_exists('coaching_standards', $body)
                ? $body['coaching_standards']
                : ($body['coachingStandards'] ?? null);

            $columns = [];
            $values = [];
            $updates = [];
            if ($minElo !== null) {
                $columns[] = 'min_student_elo';
                $values[] = $minElo;
                $updates[] = 'min_student_elo = VALUES(min_student_elo)';
            }
            if ($standards !== null) {
                $columns[] = 'coaching_standards';
                $values[] = $standards;
                $updates[] = 'coaching_standards = VALUES(coaching_standards)';
            }
            if ($columns) {
                $sql = 'INSERT INTO coach_profiles (user_id, ' . implode(', ', $columns) . ')
                        VALUES (?, ' . implode(', ', array_fill(0, count($values), '?')) . ')
                        ON DUPLICATE KEY UPDATE ' . implode(', ', $updates);
                $pdo->prepare($sql)->execute(array_merge([$id], $values));
            }
        }

        $fetch = $pdo->prepare(profileSelectSql('WHERE u.id = ?'));
        $fetch->execute([$id]);
        $updated = $fetch->fetch();
        jsonResponse(sanitizeProfile($updated));
    }
}




if ($action === 'me' && $method === 'GET') {
    $id = $_GET['id'] ?? '';
    if (!$id) {
        jsonError('Session query requires user ID.', 400);
    }
    $stmt = $pdo->prepare(profileSelectSql('WHERE u.id = ? LIMIT 1'));
    $stmt->execute([$id]);
    $row = $stmt->fetch();
    if (!$row) {
        jsonError('Profile not found', 404);
    }
    jsonResponse([
        'user' => [
            'id' => $row['id'],
            'email' => $row['email'],
        ],
        'profile' => sanitizeProfile($row),
    ]);
}

if ($action === 'users' && $method === 'GET') {
    $stmt = $pdo->query(profileSelectSql('', 'ORDER BY u.created_at DESC'));
    $rows = $stmt->fetchAll();
    $sanitized = array_map('sanitizeProfile', $rows);
    jsonResponse($sanitized);
}

if ($action === 'admin_suspend' && $method === 'POST') {
    $id = trim($body['id'] ?? '');
    $suspended = !empty($body['suspended']);
    $reason = trim((string) ($body['reason'] ?? ''));
    $actorId = trim($body['actor_id'] ?? '');

    if (!$id) {
        jsonError('User ID is required.', 400);
    }
    if ($id === $actorId && $suspended) {
        jsonError('You cannot suspend your own account.', 400);
    }

    $check = $pdo->prepare('SELECT id, role FROM users WHERE id = ?');
    $check->execute([$id]);
    $target = $check->fetch();
    if (!$target) {
        jsonError('Account not found.', 404);
    }

    if ($actorId) {
        $actor = $pdo->prepare('SELECT role, suspended_at FROM users WHERE id = ?');
        $actor->execute([$actorId]);
        $actorRow = $actor->fetch();
        if (!$actorRow || $actorRow['role'] !== 'admin' || $actorRow['suspended_at']) {
            jsonError('Only an active administrator can suspend accounts.', 403);
        }
    }

    if ($suspended && $target['role'] === 'admin') {
        $activeAdmins = (int) $pdo->query("SELECT COUNT(*) FROM users WHERE role = 'admin' AND suspended_at IS NULL")->fetchColumn();
        if ($activeAdmins <= 1) {
            jsonError('The last active administrator cannot be suspended.', 400);
        }
    }

    if ($suspended) {
        $stmt = $pdo->prepare('UPDATE users SET suspended_at = NOW(), suspension_reason = ? WHERE id = ?');
        $stmt->execute([$reason !== '' ? $reason : 'Suspended by an administrator', $id]);
    } else {
        $pdo->prepare('UPDATE users SET suspended_at = NULL, suspension_reason = NULL WHERE id = ?')->execute([$id]);
    }

    $fetch = $pdo->prepare(profileSelectSql('WHERE u.id = ?'));
    $fetch->execute([$id]);
    jsonResponse(['success' => true, 'account' => sanitizeProfile($fetch->fetch())]);
}

jsonError("Unsupported auth action: '{$action}' with method '{$method}'.", 400);
