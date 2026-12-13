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

function findAssignment(PDO $pdo, string $courseId, string $studentId) {
    $stmt = $pdo->prepare('SELECT id FROM course_assignments WHERE course_id = ? AND student_id = ? LIMIT 1');
    $stmt->execute([$courseId, $studentId]);
    return $stmt->fetch() ?: null;
}

function createAssignment(PDO $pdo, string $courseId, string $studentId): string {
    $assignId = 'assign-' . generateUuid();
    $insert = $pdo->prepare('INSERT INTO course_assignments (id, course_id, student_id, assigned_at, status)
                            VALUES (?, ?, ?, NOW(), "active")');
    $insert->execute([$assignId, $courseId, $studentId]);
    return $assignId;
}


if ($method === 'GET') {
    $courseId = $_GET['course_id'] ?? '';
    $studentId = $_GET['student_id'] ?? '';

    if (!$courseId || !$studentId) {
        jsonError('Both course_id and student_id are required.', 400);
    }

    $assign = findAssignment($pdo, $courseId, $studentId);
    $progress = normalizeProgress($pdo, $assign['id'] ?? null);

    jsonResponse([
        'cards' => $progress['trainer']['cards'],
        'progress' => $progress,
    ]);
}




if ($action === 'assign' && $method === 'POST') {
    $courseId = $body['course_id'] ?? '';
    $studentIds = $body['student_ids'] ?? [];

    if (!$courseId) {
        jsonError('course_id is required.', 400);
    }
    if (!is_array($studentIds) || empty($studentIds)) {
        jsonError('student_ids array is required and must contain at least one ID.', 400);
    }

    $uniqueStudentIds = array_values(array_unique(array_filter($studentIds, fn($v) => is_string($v) && $v !== '')));

    $pdo->beginTransaction();
    try {

        $stmtExisting = $pdo->prepare('SELECT id, student_id FROM course_assignments WHERE course_id = ?');
        $stmtExisting->execute([$courseId]);
        $existing = $stmtExisting->fetchAll();

        $existingStudentIds = array_column($existing, 'student_id');
        $toRemove = [];
        foreach ($existing as $row) {
            if (!in_array($row['student_id'], $uniqueStudentIds, true)) {
                $toRemove[] = $row['id'];
            }
        }


        if (!empty($toRemove)) {
            $inPlaceholders = implode(',', array_fill(0, count($toRemove), '?'));
            $stmtDel = $pdo->prepare("DELETE FROM course_assignments WHERE id IN ($inPlaceholders)");
            $stmtDel->execute($toRemove);
        }


        $toAdd = array_diff($uniqueStudentIds, $existingStudentIds);
        foreach ($toAdd as $sid) {
            createAssignment($pdo, $courseId, $sid);
        }

        $pdo->commit();
        jsonResponse(['success' => true, 'course_id' => $courseId, 'assigned_count' => count($uniqueStudentIds)]);
    } catch (\Exception $e) {
        $pdo->rollBack();
        jsonError('Failed to update course assignments: ' . $e->getMessage(), 500);
    }
}




if ($action === 'progress' && $method === 'POST') {
    $courseId = $body['course_id'] ?? '';
    $studentId = $body['student_id'] ?? '';
    $chapterId = $body['chapter_id'] ?? '';
    $mode = $body['mode'] ?? 'video';

    if (!$courseId || !$studentId || !$chapterId) {
        jsonError('course_id, student_id, and chapter_id are required.', 400);
    }
    if (!in_array($mode, ['video', 'read', 'trained'], true)) {
        jsonError('mode must be one of: video, read, trained.', 400);
    }

    $chapterCheck = $pdo->prepare('SELECT id FROM course_chapters WHERE id = ? LIMIT 1');
    $chapterCheck->execute([$chapterId]);
    if (!$chapterCheck->fetch()) {
        jsonError('Chapter not found.', 404);
    }

    $assign = findAssignment($pdo, $courseId, $studentId);
    $assignId = $assign ? $assign['id'] : createAssignment($pdo, $courseId, $studentId);

    if ($mode === 'read') {
        $stmt = $pdo->prepare('INSERT INTO assignment_chapter_progress (assignment_id, chapter_id, read_at)
            VALUES (?, ?, NOW()) ON DUPLICATE KEY UPDATE read_at = VALUES(read_at)');
        $stmt->execute([$assignId, $chapterId]);
    } elseif ($mode === 'trained') {
        $stmt = $pdo->prepare('INSERT INTO assignment_chapter_progress (assignment_id, chapter_id, trained_at, completed_at)
            VALUES (?, ?, NOW(), NOW()) ON DUPLICATE KEY UPDATE trained_at = VALUES(trained_at), completed_at = VALUES(completed_at)');
        $stmt->execute([$assignId, $chapterId]);
    } else {
        $stmt = $pdo->prepare('INSERT INTO assignment_chapter_progress (assignment_id, chapter_id, completed_at)
            VALUES (?, ?, NOW()) ON DUPLICATE KEY UPDATE completed_at = VALUES(completed_at)');
        $stmt->execute([$assignId, $chapterId]);
    }

    $pdo->prepare('UPDATE course_assignments SET last_accessed_at = NOW() WHERE id = ?')->execute([$assignId]);

    jsonResponse(['success' => true, 'progress' => normalizeProgress($pdo, $assignId)]);
}




if ($action === 'study_mode' && $method === 'POST') {
    $courseId = $body['course_id'] ?? '';
    $studentId = $body['student_id'] ?? '';
    $mode = $body['mode'] ?? '';

    if (!$courseId || !$studentId || !in_array($mode, ['trainer', 'read'], true)) {
        jsonError('Valid course_id, student_id, and mode (trainer|read) are required.', 400);
    }

    $assign = findAssignment($pdo, $courseId, $studentId);
    if ($assign) {
        $update = $pdo->prepare('UPDATE course_assignments SET preferred_study_mode = ?, last_accessed_at = NOW() WHERE id = ?');
        $update->execute([$mode, $assign['id']]);
    } else {
        $assignId = createAssignment($pdo, $courseId, $studentId);
        $pdo->prepare('UPDATE course_assignments SET preferred_study_mode = ? WHERE id = ?')->execute([$mode, $assignId]);
    }

    jsonResponse(['success' => true, 'preferred_study_mode' => $mode]);
}




if ($action === 'trainer_progress' && $method === 'POST') {
    $courseId = $body['course_id'] ?? '';
    $studentId = $body['student_id'] ?? '';
    $trainerProgress = $body['trainerProgress'] ?? [];

    if (!$courseId || !$studentId) {
        jsonError('course_id and student_id are required.', 400);
    }

    $assign = findAssignment($pdo, $courseId, $studentId);
    $assignId = $assign ? $assign['id'] : createAssignment($pdo, $courseId, $studentId);

    $cards = is_array($trainerProgress) ? ($trainerProgress['cards'] ?? []) : [];
    if (is_array($cards)) {
        $pdo->beginTransaction();
        try {
            $pdo->prepare('DELETE FROM trainer_cards WHERE assignment_id = ?')->execute([$assignId]);
            $insert = $pdo->prepare('INSERT INTO trainer_cards
                (assignment_id, card_id, ease, interval_days, repetitions, due_at, lapses, seen, correct, streak, last_grade, last_reviewed_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
            foreach ($cards as $cardId => $card) {
                if (!is_array($card)) {
                    continue;
                }
                $insert->execute([
                    $assignId,
                    (string) $cardId,
                    isset($card['ease']) && is_numeric($card['ease']) ? $card['ease'] : 2.5,
                    (int) ($card['interval'] ?? 0),
                    (int) ($card['repetitions'] ?? 0),
                    msToDatetime($card['dueAt'] ?? null),
                    (int) ($card['lapses'] ?? 0),
                    (int) ($card['seen'] ?? 0),
                    (int) ($card['correct'] ?? 0),
                    (int) ($card['streak'] ?? 0),
                    isset($card['lastGrade']) ? (string) $card['lastGrade'] : null,
                    msToDatetime($card['lastReviewedAt'] ?? null),
                ]);
            }
            $pdo->prepare('UPDATE course_assignments SET last_accessed_at = NOW() WHERE id = ?')->execute([$assignId]);
            $pdo->commit();
        } catch (\Exception $e) {
            $pdo->rollBack();
            jsonError('Failed to save trainer progress: ' . $e->getMessage(), 500);
        }
    }

    $progress = normalizeProgress($pdo, $assignId);
    jsonResponse(['success' => true, 'trainer' => $progress['trainer']]);
}

jsonError("Unsupported assignments action: '{$action}'.", 400);
