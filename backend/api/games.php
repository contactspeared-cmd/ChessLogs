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

/** Resolves a classification lookup row by label, creating it when unknown. */
function resolveClassificationTypeId($pdo, $label, $fallbackId = null, $symbol = null, $color = null) {
    $label = trim((string) $label);
    if ($label === '') {
        return $fallbackId ?: null;
    }
    $stmt = $pdo->prepare('SELECT id FROM move_classification_types WHERE label = ? LIMIT 1');
    $stmt->execute([$label]);
    $id = $stmt->fetchColumn();
    if (!$id) {
        $id = $fallbackId ?: trim(strtolower(preg_replace('/[^a-z0-9]+/i', '-', $label)), '-');
        $insert = $pdo->prepare('INSERT INTO move_classification_types (id, label, symbol, color)
                                VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE label = VALUES(label)');
        $insert->execute([$id, $label, $symbol, $color]);
    }
    return $id;
}





if ($method === 'GET') {
    $gameId = $_GET['id'] ?? null;
    $studentId = $_GET['student_id'] ?? null;

    if ($gameId) {
        $stmt = $pdo->prepare('SELECT g.*,
            r.id as review_id, r.engine_version,
            r.accuracy_white, r.accuracy_black, r.created_at as review_created_at
            FROM games g
            LEFT JOIN game_reviews r ON g.id = r.game_id
            WHERE g.id = ? OR g.chesscom_game_id = ?
            LIMIT 1');
        $stmt->execute([$gameId, $gameId]);
        $row = $stmt->fetch();

        if (!$row) {
            jsonError('Game not found', 404);
        }

        $review = null;
        if (!empty($row['review_id'])) {
            $review = normalizeGameReview($pdo, [
                'id' => $row['review_id'],
                'game_id' => $row['id'],
                'engine_version' => $row['engine_version'],
                'accuracy_white' => $row['accuracy_white'],
                'accuracy_black' => $row['accuracy_black'],
                'created_at' => $row['review_created_at'],
            ]);
        }
        unset($row['review_id'], $row['engine_version'], $row['accuracy_white'], $row['accuracy_black'], $row['review_created_at']);
        $row['review'] = $review;

        jsonResponse($row);
    }

    if ($studentId) {
        $stmt = $pdo->prepare('SELECT g.*,
            r.id as review_id, r.engine_version,
            r.accuracy_white, r.accuracy_black, r.created_at as review_created_at
            FROM games g
            LEFT JOIN game_reviews r ON g.id = r.game_id
            WHERE g.student_id = ?
            ORDER BY g.played_at DESC, g.synced_at DESC');
        $stmt->execute([$studentId]);
        $rows = $stmt->fetchAll();

        $games = [];
        foreach ($rows as $row) {
            $review = null;
            if (!empty($row['review_id'])) {
                $review = normalizeGameReview($pdo, [
                    'id' => $row['review_id'],
                    'game_id' => $row['id'],
                    'engine_version' => $row['engine_version'],
                    'accuracy_white' => $row['accuracy_white'],
                    'accuracy_black' => $row['accuracy_black'],
                    'created_at' => $row['review_created_at'],
                ]);
            }
            unset($row['review_id'], $row['engine_version'], $row['accuracy_white'], $row['accuracy_black'], $row['review_created_at']);
            $row['review'] = $review;
            $games[] = $row;
        }

        jsonResponse($games);
    }

    jsonError('Either id or student_id query parameter is required.', 400);
}




if ($action === 'review' && $method === 'POST') {
    $gameId = $body['game_id'] ?? '';
    $reviewData = $body['review'] ?? $body;

    if (!$gameId) {
        jsonError('game_id is required for saving review.', 400);
    }

    $engineVersion = $reviewData['engine_version'] ?? 'Stockfish 18 NNUE';
    $moveClass = $reviewData['move_classifications'] ?? null;
    if (is_string($moveClass)) {
        $moveClass = json_decode($moveClass, true);
    }
    $accWhite = isset($reviewData['accuracy_white']) ? (float)$reviewData['accuracy_white'] : null;
    $accBlack = isset($reviewData['accuracy_black']) ? (float)$reviewData['accuracy_black'] : null;

    $pdo->beginTransaction();
    try {
        $reviewId = 'review-' . generateUuid();

        $stmt = $pdo->prepare('INSERT INTO game_reviews (
            id, game_id, engine_version, accuracy_white, accuracy_black, created_at
        ) VALUES (?, ?, ?, ?, ?, NOW())
        ON DUPLICATE KEY UPDATE
            engine_version = VALUES(engine_version),
            accuracy_white = VALUES(accuracy_white),
            accuracy_black = VALUES(accuracy_black)');

        $stmt->execute([$reviewId, $gameId, $engineVersion, $accWhite, $accBlack]);

        $fetch = $pdo->prepare('SELECT * FROM game_reviews WHERE game_id = ?');
        $fetch->execute([$gameId]);
        $saved = $fetch->fetch();

        if (is_array($moveClass)) {
            $pdo->prepare('DELETE FROM review_moves WHERE review_id = ?')->execute([$saved['id']]);

            $insertMove = $pdo->prepare('INSERT INTO review_moves
                (review_id, ply, move_number, color, san, uci, fen_before, fen_after,
                 eval_before_cp, eval_after_played_cp, eval_after_best_cp,
                 winpct_before, winpct_after_played, winpct_after_best, winpct_loss,
                 classification_id, six_tier_classification_id, is_sacrifice, engine_depth, multipv_used,
                 eval_white_view, is_mate, mate_in, best_move_uci, accuracy, expected_points_lost)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');

            foreach ($moveClass as $move) {
                if (!is_array($move) || !isset($move['ply'])) {
                    continue;
                }
                $displayId = resolveClassificationTypeId(
                    $pdo,
                    $move['classificationLabel'] ?? null,
                    $move['classification'] ?? null,
                    $move['classificationSymbol'] ?? null,
                    $move['classificationColor'] ?? null
                );
                $sixId = resolveClassificationTypeId($pdo, $move['six_tier_label'] ?? null);

                $insertMove->execute([
                    $saved['id'],
                    (int) $move['ply'],
                    isset($move['moveNumber']) ? (int) $move['moveNumber'] : null,
                    $move['color'] ?? null,
                    $move['san'] ?? null,
                    $move['uci'] ?? null,
                    $move['fenBefore'] ?? null,
                    $move['fenAfter'] ?? null,
                    $move['evalBefore'] ?? $move['eval_before_cp'] ?? null,
                    $move['evalAfter'] ?? $move['eval_after_played_cp'] ?? null,
                    $move['eval_after_best_cp'] ?? null,
                    $move['winpct_before'] ?? null,
                    $move['winpct_after_played'] ?? null,
                    $move['winpct_after_best'] ?? null,
                    $move['winpct_loss'] ?? null,
                    $displayId,
                    $sixId,
                    !empty($move['is_sacrifice']) ? 1 : 0,
                    $move['engine_depth'] ?? null,
                    $move['multipv_used'] ?? null,
                    $move['evalWhiteView'] ?? null,
                    !empty($move['isMate']) ? 1 : 0,
                    $move['mateIn'] ?? null,
                    $move['bestMoveUci'] ?? null,
                    $move['accuracy'] ?? null,
                    $move['expectedPointsLost'] ?? null,
                ]);
            }
        }

        $pdo->commit();
        jsonResponse(normalizeGameReview($pdo, $saved));
    } catch (\Exception $e) {
        $pdo->rollBack();
        jsonError('Failed to save game review: ' . $e->getMessage(), 500);
    }
}


function upsertSingleGame($pdo, $stmt, $g, $fallbackStudentId = null) {
    $studentId = $g['student_id'] ?? $fallbackStudentId;
    if (!$studentId) return null;

    $gameId = !empty($g['id']) ? $g['id'] : ('game-' . generateUuid());
    $chesscomId = $g['chesscom_game_id'] ?? null;
    $pgn = $g['pgn'] ?? '';
    $timeClass = $g['time_class'] ?? null;
    $result = $g['result'] ?? null;
    $white = $g['white_username'] ?? null;
    $black = $g['black_username'] ?? null;
    $wRating = isset($g['white_rating']) ? (int)$g['white_rating'] : null;
    $bRating = isset($g['black_rating']) ? (int)$g['black_rating'] : null;
    $url = $g['url'] ?? null;
    $playedAt = !empty($g['played_at']) ? date('Y-m-d H:i:s', strtotime($g['played_at'])) : null;
    $eco = $g['eco'] ?? null;
    $opening = $g['opening'] ?? null;
    $variation = $g['variation'] ?? null;

    $stmt->execute([
        $gameId, $studentId, $chesscomId, $pgn, $timeClass,
        $result, $white, $black, $wRating, $bRating,
        $url, $playedAt, $eco, $opening, $variation
    ]);

    return $gameId;
}




if ($action === 'upsert' && $method === 'POST') {
    $games = $body['games'] ?? (isset($body[0]) ? $body : []);
    if (!is_array($games) || empty($games)) {
        jsonResponse([]);
    }

    $sql = 'INSERT INTO games (
        id, student_id, chesscom_game_id, pgn, time_class,
        result, white_username, black_username, white_rating, black_rating,
        url, played_at, eco, opening, variation, synced_at
    ) VALUES (
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, NOW()
    ) ON DUPLICATE KEY UPDATE
        pgn = VALUES(pgn),
        time_class = VALUES(time_class),
        result = VALUES(result),
        white_username = VALUES(white_username),
        black_username = VALUES(black_username),
        white_rating = VALUES(white_rating),
        black_rating = VALUES(black_rating),
        url = VALUES(url),
        played_at = VALUES(played_at),
        eco = VALUES(eco),
        opening = VALUES(opening),
        variation = VALUES(variation),
        synced_at = NOW()';

    $stmt = $pdo->prepare($sql);
    $pdo->beginTransaction();

    try {
        $savedIds = [];
        foreach ($games as $g) {
            $id = upsertSingleGame($pdo, $stmt, $g);
            if ($id) $savedIds[] = $id;
        }
        $pdo->commit();
        jsonResponse(['success' => true, 'count' => count($savedIds)]);
    } catch (\Exception $e) {
        $pdo->rollBack();
        jsonError('Failed to upsert games: ' . $e->getMessage(), 500);
    }
}




if ($action === 'replace_synced' && $method === 'POST') {
    $studentId = $body['student_id'] ?? '';
    $games = $body['games'] ?? [];

    if (!$studentId) {
        jsonError('student_id is required.', 400);
    }

    $pdo->beginTransaction();
    try {

        $delStmt = $pdo->prepare('DELETE FROM games WHERE student_id = ?
            AND (chesscom_game_id IS NULL OR (chesscom_game_id NOT LIKE "custom-%" AND id NOT LIKE "pgn-%"))');
        $delStmt->execute([$studentId]);

        if (is_array($games) && !empty($games)) {
            $sql = 'INSERT INTO games (
                id, student_id, chesscom_game_id, pgn, time_class,
                result, white_username, black_username, white_rating, black_rating,
                url, played_at, eco, opening, variation, synced_at
            ) VALUES (
                ?, ?, ?, ?, ?,
                ?, ?, ?, ?, ?,
                ?, ?, ?, ?, ?, NOW()
            ) ON DUPLICATE KEY UPDATE
                pgn = VALUES(pgn),
                time_class = VALUES(time_class),
                result = VALUES(result),
                white_username = VALUES(white_username),
                black_username = VALUES(black_username),
                white_rating = VALUES(white_rating),
                black_rating = VALUES(black_rating),
                url = VALUES(url),
                played_at = VALUES(played_at),
                eco = VALUES(eco),
                opening = VALUES(opening),
                variation = VALUES(variation),
                synced_at = NOW()';

            $stmt = $pdo->prepare($sql);
            foreach ($games as $g) {
                upsertSingleGame($pdo, $stmt, $g, $studentId);
            }
        }

        $pdo->commit();
        jsonResponse(['success' => true, 'synced_count' => count($games)]);
    } catch (\Exception $e) {
        $pdo->rollBack();
        jsonError('Failed to replace synced games: ' . $e->getMessage(), 500);
    }
}

jsonError("Unsupported games action: '{$action}'.", 400);
