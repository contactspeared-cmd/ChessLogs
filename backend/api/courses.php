<?php


require_once __DIR__ . '/config/cors.php';
require_once __DIR__ . '/config/db.php';
require_once __DIR__ . '/config/helpers.php';

$pdo = getDbConnection();
$method = $_SERVER['REQUEST_METHOD'];


function getCourseChapters($pdo, $courseId) {
    $stmt = $pdo->prepare('SELECT * FROM course_chapters WHERE course_id = ? ORDER BY order_index ASC, id ASC');
    $stmt->execute([$courseId]);
    $chapters = $stmt->fetchAll();
    return array_map(fn($chapter) => normalizeChapter($pdo, $chapter), $chapters);
}

/** Accepts an array of moments or {description, moments} and returns [description, moments]. */
function unpackAnnotationsPayload($raw) {
    if (is_string($raw)) {
        $raw = json_decode($raw, true);
    }
    if (!is_array($raw)) {
        return ['', []];
    }
    if (isset($raw['moments']) && is_array($raw['moments'])) {
        return [(string) ($raw['description'] ?? ''), $raw['moments']];
    }
    if (isset($raw['items']) && is_array($raw['items'])) {
        return [(string) ($raw['description'] ?? ''), $raw['items']];
    }
    return ['', $raw];
}




if ($method === 'GET') {
    $id = $_GET['id'] ?? null;
    $studentId = $_GET['student_id'] ?? null;
    $role = $_GET['role'] ?? null;


    if ($id) {
        $stmt = $pdo->prepare('SELECT * FROM courses WHERE id = ? LIMIT 1');
        $stmt->execute([$id]);
        $course = $stmt->fetch();

        if (!$course) {
            jsonError('Course not found.', 404);
        }

        $course['chapters'] = getCourseChapters($pdo, $id);
        $course['min_elo'] = (int)($course['min_elo'] ?? 0);
        $course['max_elo'] = (int)($course['max_elo'] ?? 3000);
        $course['is_published'] = (bool)($course['is_published'] ?? 1);

        if ($studentId) {
            $stmtAssign = $pdo->prepare('SELECT id FROM course_assignments WHERE course_id = ? AND student_id = ? LIMIT 1');
            $stmtAssign->execute([$id, $studentId]);
            $assign = $stmtAssign->fetch();
            $course['progress'] = normalizeProgress($pdo, $assign['id'] ?? null);
        } else {
            $course['progress'] = normalizeProgress($pdo, null);
        }

        jsonResponse($course);
    }


    if ($studentId && $role !== 'admin') {
        $sql = 'SELECT c.*, ca.id as assignment_id, ca.assigned_at,
                       p.display_name as coach_name, p.avatar_url as coach_avatar, p.role as coach_role, p.chesscom_username as coach_chesscom
                FROM courses c
                INNER JOIN course_assignments ca ON c.id = ca.course_id
                LEFT JOIN users p ON c.created_by = p.id
                WHERE ca.student_id = ?
                ORDER BY c.created_at DESC';
        $stmt = $pdo->prepare($sql);
        $stmt->execute([$studentId]);
        $rows = $stmt->fetchAll();

        $result = [];
        foreach ($rows as $row) {
            $assignmentId = $row['assignment_id'];
            unset($row['assignment_id']);
            $row['chapters'] = getCourseChapters($pdo, $row['id']);
            $row['progress'] = normalizeProgress($pdo, $assignmentId);
            $row['min_elo'] = (int)($row['min_elo'] ?? 0);
            $row['max_elo'] = (int)($row['max_elo'] ?? 3000);
            $row['is_published'] = (bool)($row['is_published'] ?? 1);
            $result[] = $row;
        }

        jsonResponse($result);
    }


    $stmt = $pdo->query('SELECT c.*, p.display_name as coach_name, p.avatar_url as coach_avatar, p.role as coach_role, p.chesscom_username as coach_chesscom
                         FROM courses c
                         LEFT JOIN users p ON c.created_by = p.id
                         ORDER BY c.created_at DESC');
    $courses = $stmt->fetchAll();

    $result = [];
    foreach ($courses as $c) {
        $c['chapters'] = getCourseChapters($pdo, $c['id']);
        $c['progress'] = normalizeProgress($pdo, null);
        $c['min_elo'] = (int)($c['min_elo'] ?? 0);
        $c['max_elo'] = (int)($c['max_elo'] ?? 3000);
        $c['is_published'] = (bool)($c['is_published'] ?? 1);
        $result[] = $c;
    }

    jsonResponse($result);
}




if ($method === 'POST') {
    $body = getJsonBody();
    $courseData = $body['course'] ?? $body;
    $hasChapters = array_key_exists('chapters', $body) || array_key_exists('chapters', $courseData);
    $chaptersData = $body['chapters'] ?? ($courseData['chapters'] ?? []);

    $title = trim($courseData['title'] ?? '');
    if (!$title) {
        jsonError('Course title is required.', 400);
    }

    $courseId = !empty($courseData['id']) ? $courseData['id'] : ('course-' . generateUuid());
    $desc = $courseData['description'] ?? '';
    $type = in_array($courseData['type'] ?? '', ['video', 'walkthrough']) ? $courseData['type'] : 'walkthrough';
    $orientation = in_array($courseData['orientation'] ?? '', ['white', 'black']) ? $courseData['orientation'] : 'white';
    $trainedSide = in_array($courseData['trained_side'] ?? '', ['white', 'black', 'both']) ? $courseData['trained_side'] : 'white';
    $createdBy = $courseData['created_by'] ?? null;
    $minElo = isset($courseData['min_elo']) ? (int)$courseData['min_elo'] : 0;
    $maxElo = isset($courseData['max_elo']) ? (int)$courseData['max_elo'] : 3000;
    $isPublished = isset($courseData['is_published']) ? ($courseData['is_published'] ? 1 : 0) : 1;

    if ($minElo > $maxElo) {
        jsonError('min_elo cannot be greater than max_elo.', 400);
    }

    $pdo->beginTransaction();

    try {

        $sqlCourse = 'INSERT INTO courses (
            id, title, description, type, created_by,
            orientation, trained_side, min_elo, max_elo, is_published,
            created_at, updated_at
        ) VALUES (
            ?, ?, ?, ?, ?,
            ?, ?, ?, ?, ?,
            NOW(), NOW()
        ) ON DUPLICATE KEY UPDATE
            title = VALUES(title),
            description = VALUES(description),
            type = VALUES(type),
            orientation = VALUES(orientation),
            trained_side = VALUES(trained_side),
            min_elo = VALUES(min_elo),
            max_elo = VALUES(max_elo),
            is_published = VALUES(is_published),
            updated_at = NOW()';

        $stmtCourse = $pdo->prepare($sqlCourse);
        $stmtCourse->execute([
            $courseId, $title, $desc, $type, $createdBy,
            $orientation, $trainedSide, $minElo, $maxElo, $isPublished
        ]);


        if ($hasChapters && is_array($chaptersData)) {
            $incomingIds = [];
            foreach ($chaptersData as $ch) {
                if (!empty($ch['id'])) {
                    $incomingIds[] = $ch['id'];
                }
            }

            // Remove chapters that were explicitly dropped from the course.
            if (!empty($incomingIds)) {
                $placeholders = implode(',', array_fill(0, count($incomingIds), '?'));
                $del = $pdo->prepare("DELETE FROM course_chapters WHERE course_id = ? AND id NOT IN ($placeholders)");
                $del->execute(array_merge([$courseId], $incomingIds));
            } else {
                $pdo->prepare('DELETE FROM course_chapters WHERE course_id = ?')->execute([$courseId]);
            }

            // Shift existing order indexes so re-ordering cannot collide with the
            // unique (course_id, order_index) constraint while upserting.
            $pdo->prepare('UPDATE course_chapters SET order_index = order_index + 1000 WHERE course_id = ?')->execute([$courseId]);

            $upsertChapter = $pdo->prepare('INSERT INTO course_chapters (
                id, course_id, order_index, title, description,
                video_url, pgn, orientation, trained_side, created_at
            ) VALUES (
                ?, ?, ?, ?, ?,
                ?, ?, ?, ?, NOW()
            ) ON DUPLICATE KEY UPDATE
                course_id = VALUES(course_id),
                order_index = VALUES(order_index),
                title = VALUES(title),
                description = VALUES(description),
                video_url = VALUES(video_url),
                pgn = VALUES(pgn),
                orientation = VALUES(orientation),
                trained_side = VALUES(trained_side)');

            $clearAnnotations = $pdo->prepare('DELETE FROM chapter_annotations WHERE chapter_id = ?');
            $insertAnnotation = $pdo->prepare('INSERT INTO chapter_annotations (chapter_id, ply, key_move, comment)
                                              VALUES (?, ?, ?, ?)
                                              ON DUPLICATE KEY UPDATE key_move = VALUES(key_move), comment = VALUES(comment)');

            foreach ($chaptersData as $idx => $ch) {
                $chapId = !empty($ch['id']) ? $ch['id'] : ('chap-' . generateUuid());
                $chapTitle = trim($ch['title'] ?? "Chapter " . ($idx + 1));
                [$annDesc, $moments] = unpackAnnotationsPayload($ch['annotations'] ?? []);
                $chapDesc = trim($ch['description'] ?? '') ?: $annDesc;
                $videoUrl = $ch['video_url'] ?? null;
                $pgn = $ch['pgn'] ?? null;
                $chapOrientation = in_array($ch['orientation'] ?? '', ['white', 'black']) ? $ch['orientation'] : $orientation;
                $chapTrainedSide = in_array($ch['trained_side'] ?? '', ['white', 'black', 'both']) ? $ch['trained_side'] : $trainedSide;

                $upsertChapter->execute([
                    $chapId,
                    $courseId,
                    $idx + 1,
                    $chapTitle,
                    $chapDesc,
                    $videoUrl,
                    $pgn,
                    $chapOrientation,
                    $chapTrainedSide,
                ]);

                $clearAnnotations->execute([$chapId]);
                foreach ($moments as $moment) {
                    if (!is_array($moment) || !isset($moment['ply'])) {
                        continue;
                    }
                    $insertAnnotation->execute([
                        $chapId,
                        (int) $moment['ply'],
                        isset($moment['keyMove']) ? (string) $moment['keyMove'] : null,
                        isset($moment['comment']) ? (string) $moment['comment'] : null,
                    ]);
                }
            }
        }

        $pdo->commit();


        $stmtFetch = $pdo->prepare('SELECT * FROM courses WHERE id = ?');
        $stmtFetch->execute([$courseId]);
        $saved = $stmtFetch->fetch();
        $saved['chapters'] = getCourseChapters($pdo, $courseId);
        $saved['progress'] = normalizeProgress($pdo, null);

        jsonResponse($saved);
    } catch (\Exception $e) {
        $pdo->rollBack();
        jsonError('Failed to save course: ' . $e->getMessage(), 500);
    }
}




if ($method === 'DELETE') {
    $courseId = $_GET['id'] ?? '';
    if (!$courseId) {
        $body = getJsonBody();
        $courseId = $body['id'] ?? '';
    }

    if (!$courseId) {
        jsonError('Course ID is required for deletion.', 400);
    }

    $stmt = $pdo->prepare('DELETE FROM courses WHERE id = ?');
    $stmt->execute([$courseId]);

    jsonResponse(['success' => true, 'id' => $courseId]);
}

jsonError("Method '{$method}' not allowed on courses endpoint.", 405);
