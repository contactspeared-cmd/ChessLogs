<?php

// What the course page shows besides the course itself: its author, how many
// students it has, and their ratings. GET is public; rating needs an account.

require_once __DIR__ . '/config/cors.php';
require_once __DIR__ . '/config/db.php';
require_once __DIR__ . '/config/helpers.php';
require_once __DIR__ . '/config/auth.php';

$pdo = getDbConnection();
$user = currentUser($pdo);
$method = $_SERVER['REQUEST_METHOD'];
$courseId = (string) ($_GET['id'] ?? '');

$stmt = $pdo->prepare('SELECT id, created_by, is_published FROM courses WHERE id = ?');
$stmt->execute([$courseId]);
$course = $stmt->fetch();
$isStaff = $user && $user['role'] !== 'student';
if (!$course || (!$course['is_published'] && !$isStaff)) {
    jsonError('Course not found.', 404);
}

/** Only students who finished a chapter may rate, and never the author. */
function ratingBlock(PDO $pdo, ?array $user, array $course): string {
    if (!$user) return 'signed_out';
    if ($user['role'] === 'admin') return 'admin';
    if ($course['created_by'] === $user['id']) return 'author';
    $stmt = $pdo->prepare('SELECT COUNT(p.completed_at) FROM course_assignments a
        LEFT JOIN assignment_chapter_progress p ON p.assignment_id = a.id
        WHERE a.course_id = ? AND a.student_id = ? GROUP BY a.id');
    $stmt->execute([$course['id'], $user['id']]);
    $finished = $stmt->fetchColumn();
    if ($finished === false) return 'not_enrolled';
    return (int) $finished > 0 ? '' : 'not_started';
}

if ($method === 'GET') {
    $author = null;
    if ($course['created_by']) {
        $stmt = $pdo->prepare(profileSelectSql('WHERE u.id = ?'));
        $stmt->execute([$course['created_by']]);
        if ($row = $stmt->fetch()) {
            $author = publicProfile($row);
            $stmt = $pdo->prepare("SELECT credential_type, issuer FROM coach_credentials WHERE coach_id = ? AND verification_status = 'verified'");
            $stmt->execute([$row['id']]);
            $author['credentials'] = $stmt->fetchAll();
        }
    }

    $stmt = $pdo->prepare('SELECT COUNT(*) AS students,
            COALESCE(SUM(chapters.n > 0 AND finished.n >= chapters.n), 0) AS finished
        FROM course_assignments a
        CROSS JOIN (SELECT COUNT(*) AS n FROM course_chapters WHERE course_id = ?) chapters
        LEFT JOIN (SELECT assignment_id, COUNT(completed_at) AS n FROM assignment_chapter_progress GROUP BY assignment_id) finished
            ON finished.assignment_id = a.id
        WHERE a.course_id = ?');
    $stmt->execute([$courseId, $courseId]);
    $numbers = $stmt->fetch();

    $stmt = $pdo->prepare('SELECT r.user_id, r.stars, r.comment, UNIX_TIMESTAMP(r.updated_at) AS updated_at, u.display_name AS name
        FROM course_ratings r INNER JOIN users u ON u.id = r.user_id
        WHERE r.course_id = ? ORDER BY r.updated_at DESC');
    $stmt->execute([$courseId]);
    $breakdown = [1 => 0, 2 => 0, 3 => 0, 4 => 0, 5 => 0];
    $mine = null;
    $reviews = [];
    foreach ($stmt->fetchAll() as $r) {
        $breakdown[(int) $r['stars']]++;
        $review = [
            'id' => hash('sha256', $courseId . $r['user_id']),
            'name' => $r['name'],
            'stars' => (int) $r['stars'],
            'comment' => $r['comment'] ?? '',
            'date' => gmdate('Y-m-d\TH:i:s\Z', (int) $r['updated_at']),
            'mine' => $user && $r['user_id'] === $user['id'],
        ];
        if ($review['mine']) $mine = $review;
        if ($review['comment'] !== '') $reviews[] = $review;
    }
    $count = array_sum($breakdown);
    $total = 0;
    foreach ($breakdown as $stars => $n) $total += $stars * $n;

    jsonResponse([
        'author' => $author,
        'students' => (int) $numbers['students'],
        'finished' => (int) $numbers['finished'],
        'rating' => [
            'average' => $count ? round($total / $count, 2) : null,
            'count' => $count,
            'breakdown' => array_map(fn($s) => ['stars' => $s, 'count' => $breakdown[$s]], [5, 4, 3, 2, 1]),
        ],
        'reviews' => array_slice($reviews, 0, 50),
        'mine' => $mine,
        'rating_block' => ratingBlock($pdo, $user, $course),
    ]);
}

if ($method === 'POST') {
    $user = requireUser($pdo);
    $block = ratingBlock($pdo, $user, $course);
    if ($block !== '') {
        jsonError('You can rate this course once you have finished a chapter of it.', 403);
    }
    $body = getJsonBody();
    $stars = filter_var($body['stars'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 5]]);
    if ($stars === false) {
        jsonError('Choose between 1 and 5 stars.', 400);
    }
    $comment = trim((string) ($body['comment'] ?? ''));
    if (mb_strlen($comment) > 1000) {
        jsonError('Keep the review under 1000 characters.', 400);
    }
    $pdo->prepare('INSERT INTO course_ratings (course_id, user_id, stars, comment) VALUES (?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE stars = VALUES(stars), comment = VALUES(comment), updated_at = NOW()')
        ->execute([$courseId, $user['id'], $stars, $comment ?: null]);
    jsonResponse(['success' => true]);
}

jsonError('Method not allowed.', 405);
