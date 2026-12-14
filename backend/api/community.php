<?php

// Support tickets, feedback, coach applications, coaching requests and messages.
// GET returns everything the caller may see; POST ?action= changes one thing.

require_once __DIR__ . '/config/cors.php';
require_once __DIR__ . '/config/db.php';
require_once __DIR__ . '/config/helpers.php';
require_once __DIR__ . '/config/auth.php';

$pdo = getDbConnection();
$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? '';
$user = currentUser($pdo);

/** Turns Unix seconds into dates the browser reads the same in any time zone. */
function withIsoDates(array $rows, array $columns): array {
    foreach ($rows as &$row) {
        foreach ($columns as $c) {
            $row[$c] = $row[$c] === null ? null : gmdate('Y-m-d\TH:i:s\Z', (int) $row[$c]);
        }
    }
    return $rows;
}

function fetchRows(PDO $pdo, string $sql, array $params = []): array {
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    return $stmt->fetchAll();
}

function text(array $body, string $key, int $max, bool $required = true): string {
    $value = trim((string) ($body[$key] ?? ''));
    if ($required && $value === '') {
        jsonError('Fill in the ' . str_replace('_', ' ', $key) . '.', 400);
    }
    if (mb_strlen($value) > $max) {
        jsonError('The ' . str_replace('_', ' ', $key) . " is too long. Keep it under $max characters.", 400);
    }
    return $value;
}

/**
 * Keeps the browser's own id, so re-sending an item is harmless. An id already
 * used by someone else gets replaced.
 */
function itemId(PDO $pdo, array $body, string $prefix, string $table, string $ownerColumn, string $userId): string {
    $id = (string) ($body['id'] ?? '');
    if (preg_match('/^[A-Za-z0-9_-]{6,64}$/', $id)) {
        $stmt = $pdo->prepare("SELECT `$ownerColumn` FROM `$table` WHERE id = ?");
        $stmt->execute([$id]);
        $owner = $stmt->fetchColumn();
        if ($owner === false || $owner === $userId) {
            return $id;
        }
    }
    return $prefix . '-' . generateUuid();
}

function oneOf($value, array $allowed, string $fallback): string {
    return in_array($value, $allowed, true) ? $value : $fallback;
}

const TICKET_SQL = 'SELECT id, user_id, user_name, user_email, category, subject, message, status, priority, response,
    UNIX_TIMESTAMP(created_at) AS created_at, UNIX_TIMESTAMP(updated_at) AS updated_at FROM support_tickets';
const CREDENTIAL_SQL = 'SELECT c.id, c.coach_id, u.display_name AS coach_name, u.email AS coach_email, c.credential_type, c.issuer,
    c.document_url, c.verification_status, c.rejection_reason, c.rating, c.specialty, c.experience, c.bio,
    UNIX_TIMESTAMP(c.submitted_at) AS submitted_at, UNIX_TIMESTAMP(c.verified_at) AS verified_at
    FROM coach_credentials c INNER JOIN users u ON u.id = c.coach_id';
const ENROLLMENT_SQL = 'SELECT e.id, e.student_id, s.display_name AS student_name, s.email AS student_email, s.rating AS student_elo,
    e.coach_id, c.display_name AS coach_name, e.review_status, e.review_notes,
    UNIX_TIMESTAMP(e.applied_at) AS applied_at, UNIX_TIMESTAMP(e.reviewed_at) AS reviewed_at
    FROM student_coach_enrollments e INNER JOIN users s ON s.id = e.student_id INNER JOIN users c ON c.id = e.coach_id';
const MESSAGE_SQL = 'SELECT id, sender_id, receiver_id, text, COALESCE(pgn, "") AS pgn, is_read,
    ROUND(UNIX_TIMESTAMP(created_at) * 1000) AS created_at FROM messages';

function presentMessages(array $rows): array {
    foreach ($rows as &$m) {
        $ms = (int) $m['created_at'];
        $m['created_at'] = gmdate('Y-m-d\TH:i:s', intdiv($ms, 1000)) . sprintf('.%03dZ', $ms % 1000);
        $m['is_read'] = (bool) $m['is_read'];
    }
    return $rows;
}

/** Accounts the caller can write to, plus anyone they already have messages with. */
function contactsFor(PDO $pdo, array $user): array {
    if ($user['role'] === 'admin') {
        $rows = fetchRows($pdo, profileSelectSql('WHERE u.id <> ?', 'ORDER BY u.display_name'), [$user['id']]);
    } else {
        $other = $user['role'] === 'coach' ? 'student' : 'coach';
        $rows = fetchRows($pdo, profileSelectSql('WHERE u.id <> ? AND (u.role = ?
            OR u.id IN (SELECT sender_id FROM messages WHERE receiver_id = ?)
            OR u.id IN (SELECT receiver_id FROM messages WHERE sender_id = ?))', 'ORDER BY u.display_name'),
            [$user['id'], $other, $user['id'], $user['id']]);
    }
    return array_map('publicProfile', $rows);
}

if ($method === 'GET') {
    $me = $user['id'] ?? '';
    $isAdmin = $user && $user['role'] === 'admin';

    $feedback = fetchRows($pdo, 'SELECT f.id, f.user_name, f.category, f.rating, f.title, f.comments,
            UNIX_TIMESTAMP(f.created_at) AS created_at,
            (SELECT COUNT(*) FROM feedback_votes v WHERE v.feedback_id = f.id) AS upvotes,
            EXISTS (SELECT 1 FROM feedback_votes v WHERE v.feedback_id = f.id AND v.user_id = ?) AS voted
        FROM feedback_items f ORDER BY f.created_at DESC LIMIT 1000', [$me]);
    foreach ($feedback as &$f) {
        $f['rating'] = (int) $f['rating'];
        $f['upvotes'] = (int) $f['upvotes'];
        $f['voted'] = (bool) $f['voted'];
    }
    unset($f);

    $verified = withIsoDates(fetchRows($pdo, "SELECT id, coach_id, credential_type, issuer, document_url, verification_status,
        UNIX_TIMESTAMP(submitted_at) AS submitted_at FROM coach_credentials WHERE verification_status = 'verified'"), ['submitted_at']);
    $coaches = array_map(function ($row) use ($verified) {
        $coach = publicProfile($row);
        $coach['credentials'] = array_values(array_filter($verified, fn($c) => $c['coach_id'] === $row['id']));
        return $coach;
    }, fetchRows($pdo, profileSelectSql("WHERE u.role = 'coach'", 'ORDER BY u.display_name')));

    $result = ['feedback' => withIsoDates($feedback, ['created_at']), 'coaches' => $coaches];
    if ($user) {
        $result += [
            'tickets' => withIsoDates($isAdmin
                ? fetchRows($pdo, TICKET_SQL . ' ORDER BY created_at DESC')
                : fetchRows($pdo, TICKET_SQL . ' WHERE user_id = ? ORDER BY created_at DESC', [$me]), ['created_at', 'updated_at']),
            'credentials' => withIsoDates($isAdmin
                ? fetchRows($pdo, CREDENTIAL_SQL . ' ORDER BY c.submitted_at DESC')
                : fetchRows($pdo, CREDENTIAL_SQL . ' WHERE c.coach_id = ? ORDER BY c.submitted_at DESC', [$me]), ['submitted_at', 'verified_at']),
            'enrollments' => withIsoDates($isAdmin
                ? fetchRows($pdo, ENROLLMENT_SQL . ' ORDER BY e.applied_at DESC')
                : fetchRows($pdo, ENROLLMENT_SQL . ' WHERE e.coach_id = ? OR e.student_id = ? ORDER BY e.applied_at DESC', [$me, $me]), ['applied_at', 'reviewed_at']),
            'messages' => presentMessages(fetchRows($pdo, MESSAGE_SQL . ' WHERE sender_id = ? OR receiver_id = ? ORDER BY messages.created_at DESC LIMIT 1000', [$me, $me])),
            'contacts' => contactsFor($pdo, $user),
            'assigned_course_ids' => array_column(fetchRows($pdo, 'SELECT course_id FROM course_assignments WHERE student_id = ?', [$me]), 'course_id'),
        ];
    }
    jsonResponse($result);
}

if ($method !== 'POST') {
    jsonError('Method not allowed.', 405);
}

$user = requireUser($pdo);
$body = getJsonBody();
$isAdmin = $user['role'] === 'admin';

switch ($action) {
    case 'ticket':
        $id = itemId($pdo, $body, 'tkt', 'support_tickets', 'user_id', $user['id']);
        $pdo->prepare('INSERT IGNORE INTO support_tickets (id, user_id, user_name, user_email, category, subject, message, priority)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)')->execute([
                $id, $user['id'], $user['display_name'], $user['email'], text($body, 'category', 100),
                text($body, 'subject', 255), text($body, 'message', 5000), oneOf($body['priority'] ?? '', ['low', 'medium', 'high'], 'medium'),
            ]);
        jsonResponse(['success' => true, 'id' => $id], 201);

    case 'ticket_update':
        requireUser($pdo, ['admin']);
        $status = oneOf($body['status'] ?? '', ['open', 'in-review', 'resolved'], '');
        if ($status === '') {
            jsonError('Choose a status.', 400);
        }
        $response = text($body, 'response', 5000, $status === 'resolved');
        $stmt = $pdo->prepare('UPDATE support_tickets SET status = ?, response = ?, updated_at = NOW() WHERE id = ?');
        $stmt->execute([$status, $response ?: null, (string) ($body['id'] ?? '')]);
        if (!$stmt->rowCount()) {
            jsonError('This ticket no longer exists.', 410);
        }
        jsonResponse(['success' => true]);

    case 'feedback':
        $id = itemId($pdo, $body, 'fb', 'feedback_items', 'user_id', $user['id']);
        $rating = max(1, min(5, (int) ($body['rating'] ?? 5)));
        $stmt = $pdo->prepare('INSERT IGNORE INTO feedback_items (id, user_id, user_name, category, rating, title, comments) VALUES (?, ?, ?, ?, ?, ?, ?)');
        $stmt->execute([$id, $user['id'], $user['display_name'], text($body, 'category', 100), $rating, text($body, 'title', 255), text($body, 'comments', 5000)]);
        if ($stmt->rowCount()) {
            $pdo->prepare('INSERT IGNORE INTO feedback_votes (feedback_id, user_id) VALUES (?, ?)')->execute([$id, $user['id']]);
        }
        jsonResponse(['success' => true, 'id' => $id], 201);

    case 'vote':
        $id = (string) ($body['id'] ?? '');
        if (!rowExists($pdo, 'feedback_items', 'id', $id)) {
            jsonError('This post no longer exists.', 410);
        }
        $pdo->prepare('INSERT IGNORE INTO feedback_votes (feedback_id, user_id) VALUES (?, ?)')->execute([$id, $user['id']]);
        jsonResponse(['success' => true]);

    case 'credential':
        $url = text($body, 'document_url', 2000);
        if (!preg_match('#^https?://#i', $url)) {
            jsonError('The document link has to start with http:// or https://.', 400);
        }
        $id = itemId($pdo, $body, 'cred', 'coach_credentials', 'coach_id', $user['id']);
        $pdo->prepare('INSERT IGNORE INTO coach_credentials (id, coach_id, credential_type, issuer, document_url, rating, specialty, experience, bio)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')->execute([
                $id, $user['id'], text($body, 'credential_type', 100), text($body, 'issuer', 255), $url, text($body, 'rating', 16, false),
                text($body, 'specialty', 100, false), text($body, 'experience', 100, false), text($body, 'bio', 5000, false),
            ]);
        jsonResponse(['success' => true, 'id' => $id], 201);

    case 'credential_review':
        requireUser($pdo, ['admin']);
        $status = oneOf($body['status'] ?? '', ['verified', 'rejected'], '');
        if ($status === '') {
            jsonError('Choose to verify or reject.', 400);
        }
        $reason = text($body, 'reason', 2000, $status === 'rejected');
        $pdo->beginTransaction();
        $stmt = $pdo->prepare('SELECT coach_id FROM coach_credentials WHERE id = ? FOR UPDATE');
        $stmt->execute([(string) ($body['id'] ?? '')]);
        $coachId = $stmt->fetchColumn();
        if (!$coachId) {
            $pdo->rollBack();
            jsonError('This application no longer exists.', 410);
        }
        $pdo->prepare('UPDATE coach_credentials SET verification_status = ?, rejection_reason = ?, verified_by_admin_id = ?, verified_at = NOW() WHERE id = ?')
            ->execute([$status, $status === 'rejected' ? $reason : null, $user['id'], $body['id']]);
        if ($status === 'verified') {
            $pdo->prepare("UPDATE users SET role = 'coach' WHERE id = ? AND role = 'student'")->execute([$coachId]);
        }
        $pdo->commit();
        jsonResponse(['success' => true]);

    case 'enrollment':
        $coachId = (string) ($body['coach_id'] ?? '');
        $stmt = $pdo->prepare("SELECT 1 FROM users WHERE id = ? AND role = 'coach'");
        $stmt->execute([$coachId]);
        if (!$stmt->fetchColumn() || $coachId === $user['id']) {
            jsonError('This coach is not taking requests.', 400);
        }
        $pdo->prepare('INSERT IGNORE INTO student_coach_enrollments (id, student_id, coach_id, review_notes) VALUES (?, ?, ?, ?)')
            ->execute([itemId($pdo, $body, 'enr', 'student_coach_enrollments', 'student_id', $user['id']), $user['id'], $coachId, text($body, 'review_notes', 2000, false)]);
        jsonResponse(['success' => true], 201);

    case 'enrollment_review':
        $status = oneOf($body['status'] ?? '', ['approved', 'rejected'], '');
        if ($status === '') {
            jsonError('Choose to approve or decline.', 400);
        }
        $stmt = $pdo->prepare('SELECT coach_id FROM student_coach_enrollments WHERE id = ?');
        $stmt->execute([(string) ($body['id'] ?? '')]);
        $coachId = $stmt->fetchColumn();
        if (!$coachId) {
            jsonError('This request no longer exists.', 410);
        }
        if (!$isAdmin && $coachId !== $user['id']) {
            jsonError('Only the coach it was sent to can answer this request.', 403);
        }
        $pdo->prepare('UPDATE student_coach_enrollments SET review_status = ?, review_notes = ?, reviewed_by_admin_id = ?, reviewed_at = NOW() WHERE id = ?')
            ->execute([$status, text($body, 'notes', 2000, false), $isAdmin ? $user['id'] : null, $body['id']]);
        jsonResponse(['success' => true]);

    case 'message':
        $receiver = (string) ($body['receiver_id'] ?? '');
        if (!in_array($receiver, array_column(contactsFor($pdo, $user), 'id'), true)) {
            jsonError('You cannot write to this account.', 403);
        }
        $message = text($body, 'text', 5000, false);
        $pgn = text($body, 'pgn', 20000, false);
        if ($message === '' && $pgn === '') {
            jsonError('Write a message first.', 400);
        }
        $id = itemId($pdo, $body, 'msg', 'messages', 'sender_id', $user['id']);
        $pdo->prepare('INSERT IGNORE INTO messages (id, sender_id, receiver_id, text, pgn) VALUES (?, ?, ?, ?, ?)')
            ->execute([$id, $user['id'], $receiver, $message, $pgn ?: null]);
        jsonResponse(['success' => true, 'id' => $id], 201);

    case 'messages_read':
        $pdo->prepare('UPDATE messages SET is_read = 1 WHERE receiver_id = ? AND sender_id = ? AND is_read = 0')
            ->execute([$user['id'], (string) ($body['contact_id'] ?? '')]);
        jsonResponse(['success' => true]);
}

jsonError('Unsupported action.', 400);
