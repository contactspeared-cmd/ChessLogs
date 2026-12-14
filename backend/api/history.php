<?php

require_once __DIR__ . '/config/cors.php';
require_once __DIR__ . '/config/db.php';
require_once __DIR__ . '/config/helpers.php';
require_once __DIR__ . '/config/auth.php';

$pdo = getDbConnection();
$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? '';
$admin = requireUser($pdo, ['admin']);

if ($method === 'GET') {
    // Payloads stay on the server: they hold password hashes and full game text.
    $stmt = $pdo->query('SELECT id, item_type, item_id, item_title, reason,
            deleted_by_id, deleted_by_name, deleted_by_email, deleted_by_role,
            deleted_at, restored_at, restored_by
        FROM deletion_history ORDER BY deleted_at DESC, id DESC');
    jsonResponse($stmt->fetchAll());
}

if ($method === 'POST' && $action === 'restore') {
    $body = getJsonBody();
    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare('SELECT * FROM deletion_history WHERE id = ? FOR UPDATE');
        $stmt->execute([$body['id'] ?? '']);
        $entry = $stmt->fetch();
        if (!$entry) {
            throw new RuntimeException('This history entry no longer exists.');
        }
        if ($entry['restored_at']) {
            throw new RuntimeException('This item has already been restored.');
        }
        // An archived game still has its rows; closing the entry brings it back.
        if ($entry['item_type'] !== 'game') {
            restoreSnapshot($pdo, $entry['item_type'], json_decode($entry['payload'] ?? '[]', true) ?: []);
        } elseif (!rowExists($pdo, 'games', 'id', $entry['item_id'])) {
            throw new RuntimeException('This game was removed along with its account. Restore the account first.');
        }
        $pdo->prepare('UPDATE deletion_history SET restored_at = NOW(), restored_by = ? WHERE id = ?')
            ->execute([$admin['display_name'] ?: $admin['email'], $entry['id']]);
        $pdo->commit();
        jsonResponse(['success' => true, 'id' => $entry['id']]);
    } catch (\PDOException $e) {
        $pdo->rollBack();
        $message = $e->getCode() === '23000'
            ? 'Another item is already using this one\'s ID, email or Chess.com username.'
            : $e->getMessage();
        jsonError('Could not restore: ' . $message, 409);
    } catch (\Exception $e) {
        $pdo->rollBack();
        jsonError($e->getMessage(), 409);
    }
}

jsonError('Unsupported history request.', 405);
