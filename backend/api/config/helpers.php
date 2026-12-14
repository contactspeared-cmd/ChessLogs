<?php


function generateUuid() {
    $data = random_bytes(16);
    $data[6] = chr(ord($data[6]) & 0x0f | 0x40);
    $data[8] = chr(ord($data[8]) & 0x3f | 0x80);
    return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($data), 4));
}

function formatCompositeName($firstName, $middleInitial, $lastName, $suffix) {
    $parts = [];
    $f = trim($firstName ?? '');
    $m = trim($middleInitial ?? '');
    $l = trim($lastName ?? '');
    $s = trim($suffix ?? '');

    if ($f !== '') $parts[] = $f;
    if ($m !== '' && trim($m, '. ') !== '') {
        $miClean = rtrim($m, '.');
        $parts[] = $miClean . '.';
    }
    if ($l !== '') $parts[] = $l;
    if ($s !== '') $parts[] = $s;

    return count($parts) > 0 ? implode(' ', $parts) : 'Chess Player';
}

function verifyPasswordHash($inputPassword, $storedHash, $storedSalt = '') {
    if (!$storedHash) {
        return false;
    }

    if (password_verify($inputPassword, $storedHash)) {
        return true;
    }

    if ($storedSalt) {
        $sha = hash('sha256', "{$storedSalt}:{$inputPassword}");
        if (hash_equals($storedHash, $sha)) {
            return true;
        }
    }

    if (hash_equals($storedHash, hash('sha256', $inputPassword))) {
        return true;
    }

    if (hash_equals($storedHash, $inputPassword)) {
        return true;
    }
    return false;
}

function hashUserPassword($password) {
    return password_hash($password, PASSWORD_BCRYPT);
}

/**
 * Compatibility projection of the users table.
 *
 * The frontend still expects the flat profile shape it had before the 3NF
 * split, so `rating` is exposed both as `elo_rating` and `current_elo`.
 */
function profileSelectSql($where = '', $orderBy = '') {
    return "SELECT u.*, u.rating AS elo_rating, COALESCE(u.rating, 1200) AS current_elo,
                   cp.min_student_elo, cp.coaching_standards
            FROM users u
            LEFT JOIN coach_profiles cp ON cp.user_id = u.id
            $where $orderBy";
}

function sanitizeProfile($profile) {
    if (!$profile) return null;
    unset($profile['password_hash']);
    unset($profile['salt']);
    return $profile;
}

/** JS epoch milliseconds -> MySQL DATETIME(3) (UTC). */
function msToDatetime($ms) {
    if ($ms === null || $ms === '' || !is_numeric($ms)) {
        return null;
    }
    $ms = (int) $ms;
    $seconds = intdiv($ms, 1000);
    $millis = $ms % 1000;
    if ($millis < 0) {
        $seconds -= 1;
        $millis += 1000;
    }
    return gmdate('Y-m-d H:i:s', $seconds) . sprintf('.%03d', $millis);
}

/** MySQL DATETIME(3) (UTC) -> JS epoch milliseconds. */
function datetimeToMs($datetime) {
    if (!$datetime) {
        return null;
    }
    $date = new DateTimeImmutable($datetime, new DateTimeZone('UTC'));
    return (int) round(((float) $date->format('U.u')) * 1000);
}

/**
 * Rebuilds the legacy chapter shape (annotations as a JSON array) from
 * chapter_annotations.
 */
function normalizeChapter(PDO $pdo, $chapter) {
    if (!$chapter) return null;

    $stmt = $pdo->prepare('SELECT ply, key_move, comment FROM chapter_annotations WHERE chapter_id = ? ORDER BY ply ASC');
    $stmt->execute([$chapter['id']]);
    $annotations = [];
    foreach ($stmt->fetchAll() as $row) {
        $annotations[] = [
            'ply' => (int) $row['ply'],
            'keyMove' => $row['key_move'],
            'comment' => $row['comment'],
        ];
    }

    return [
        'id' => $chapter['id'],
        'course_id' => $chapter['course_id'],
        'order_index' => (int)($chapter['order_index'] ?? 0),
        'title' => $chapter['title'] ?? '',
        'description' => $chapter['description'] ?? '',
        'video_url' => $chapter['video_url'] ?? '',
        'pgn' => $chapter['pgn'] ?? '',
        'orientation' => $chapter['orientation'] ?? 'white',
        'trained_side' => $chapter['trained_side'] ?? 'white',
        'annotations' => $annotations,
        'created_at' => $chapter['created_at'] ?? null,
    ];
}

/**
 * Rebuilds the legacy progress object from assignment_chapter_progress and
 * trainer_cards. The frontend keeps consuming the same JSON shape.
 */
function normalizeProgress(PDO $pdo, $assignmentId) {
    $progress = [
        'completed_chapter_ids' => [],
        'read_chapter_ids' => [],
        'trained_chapter_ids' => [],
        'preferred_study_mode' => null,
        'trainer' => ['cards' => new stdClass()],
    ];

    if (!$assignmentId) {
        return $progress;
    }

    $stmt = $pdo->prepare('SELECT preferred_study_mode FROM course_assignments WHERE id = ?');
    $stmt->execute([$assignmentId]);
    $mode = $stmt->fetchColumn();
    if (in_array($mode, ['read', 'trainer'], true)) {
        $progress['preferred_study_mode'] = $mode;
    }

    $stmt = $pdo->prepare('SELECT chapter_id, read_at, trained_at, completed_at
                          FROM assignment_chapter_progress WHERE assignment_id = ?');
    $stmt->execute([$assignmentId]);
    foreach ($stmt->fetchAll() as $row) {
        if ($row['completed_at']) $progress['completed_chapter_ids'][] = $row['chapter_id'];
        if ($row['read_at']) $progress['read_chapter_ids'][] = $row['chapter_id'];
        if ($row['trained_at']) $progress['trained_chapter_ids'][] = $row['chapter_id'];
    }

    $stmt = $pdo->prepare('SELECT * FROM trainer_cards WHERE assignment_id = ? ORDER BY card_id');
    $stmt->execute([$assignmentId]);
    $cards = [];
    foreach ($stmt->fetchAll() as $row) {
        $cards[$row['card_id']] = [
            'ease' => (float) $row['ease'],
            'interval' => (int) $row['interval_days'],
            'repetitions' => (int) $row['repetitions'],
            'dueAt' => datetimeToMs($row['due_at']),
            'lapses' => (int) $row['lapses'],
            'seen' => (int) $row['seen'],
            'correct' => (int) $row['correct'],
            'streak' => (int) $row['streak'],
            'lastGrade' => $row['last_grade'],
            'lastReviewedAt' => datetimeToMs($row['last_reviewed_at']),
        ];
    }
        $progress['trainer']['cards'] = count($cards) > 0 ? $cards : new stdClass();
    return $progress;
}

/**
 * Rebuilds the legacy move-classification array for one review.
 */
function loadReviewMoves(PDO $pdo, $reviewId) {
    $sql = 'SELECT rm.*,
                   dt.label AS display_label, dt.symbol AS display_symbol, dt.color AS display_color,
                   st.label AS six_tier_label
            FROM review_moves rm
            LEFT JOIN move_classification_types dt ON dt.id = rm.classification_id
            LEFT JOIN move_classification_types st ON st.id = rm.six_tier_classification_id
            WHERE rm.review_id = ?
            ORDER BY rm.ply ASC';
    $stmt = $pdo->prepare($sql);
    $stmt->execute([$reviewId]);

    $moves = [];
    foreach ($stmt->fetchAll() as $r) {
        $num = function ($value) {
            return $value === null ? null : (int) $value;
        };
        $dec = function ($value) {
            return $value === null ? null : (float) $value;
        };
        $moves[] = [
            'ply' => (int) $r['ply'],
            'moveNumber' => $num($r['move_number']),
            'color' => $r['color'],
            'san' => $r['san'],
            'uci' => $r['uci'],
            'fenBefore' => $r['fen_before'],
            'fenAfter' => $r['fen_after'],
            'evalBefore' => $num($r['eval_before_cp']),
            'evalAfter' => $num($r['eval_after_played_cp']),
            'eval_before_cp' => $num($r['eval_before_cp']),
            'eval_after_played_cp' => $num($r['eval_after_played_cp']),
            'eval_after_best_cp' => $num($r['eval_after_best_cp']),
            'winpct_before' => $dec($r['winpct_before']),
            'winpct_after_played' => $dec($r['winpct_after_played']),
            'winpct_after_best' => $dec($r['winpct_after_best']),
            'winpct_loss' => $dec($r['winpct_loss']),
            'six_tier_label' => $r['six_tier_label'],
            'display_label' => $r['display_label'],
            'is_book' => $r['classification_id'] === 'book',
            'is_sacrifice' => (bool) $r['is_sacrifice'],
            'engine_depth' => $num($r['engine_depth']),
            'multipv_used' => $num($r['multipv_used']),
            'evalWhiteView' => $num($r['eval_white_view']),
            'isMate' => (bool) $r['is_mate'],
            'mateIn' => $num($r['mate_in']),
            'bestMoveUci' => $r['best_move_uci'],
            'classification' => $r['classification_id'],
            'classificationLabel' => $r['display_label'],
            'classificationSymbol' => $r['display_symbol'],
            'classificationColor' => $r['display_color'],
            'accuracy' => $dec($r['accuracy']),
            'expectedPointsLost' => $dec($r['expected_points_lost']),
        ];
    }
    return $moves;
}

/** Compatibility shape for a single game review row. */
function normalizeGameReview(PDO $pdo, $review) {
    if (!$review) return null;
    return [
        'id' => $review['id'],
        'game_id' => $review['game_id'],
        'engine_version' => $review['engine_version'],
        'move_classifications' => loadReviewMoves($pdo, $review['id']),
        'accuracy_white' => $review['accuracy_white'] !== null ? (float) $review['accuracy_white'] : null,
        'accuracy_black' => $review['accuracy_black'] !== null ? (float) $review['accuracy_black'] : null,
        'created_at' => $review['created_at'],
    ];
}
