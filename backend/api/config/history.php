<?php

/**
 * Deletion history. Every delete stores a snapshot of the rows it removes
 * (including cascaded children), so an admin can review and restore it.
 *
 * Archived games keep their rows: an unrestored history entry of type `game`
 * is what marks them as archived.
 */

/** Must run before a transaction starts: CREATE TABLE commits implicitly. */
function ensureHistoryTable(PDO $pdo) {
    $pdo->exec('CREATE TABLE IF NOT EXISTS `deletion_history` (
        `id` VARCHAR(64) NOT NULL,
        `item_type` ENUM("user", "course", "chapter", "assignment", "game") NOT NULL,
        `item_id` VARCHAR(64) NOT NULL,
        `item_title` VARCHAR(255) NOT NULL,
        `reason` TEXT NULL,
        `deleted_by_id` VARCHAR(64) NULL,
        `deleted_by_name` VARCHAR(255) NULL,
        `deleted_by_email` VARCHAR(255) NULL,
        `deleted_by_role` VARCHAR(16) NULL,
        `deleted_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        `restored_at` DATETIME NULL,
        `restored_by` VARCHAR(255) NULL,
        `payload` LONGTEXT NULL,
        PRIMARY KEY (`id`),
        KEY `idx_history_item` (`item_type`, `item_id`, `restored_at`),
        KEY `idx_history_deleted_at` (`deleted_at`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci');
}

function rowsWhereIn(PDO $pdo, string $table, string $column, array $values): array {
    $rows = [];
    foreach (array_chunk(array_values(array_unique($values)), 500) as $chunk) {
        $marks = implode(',', array_fill(0, count($chunk), '?'));
        $stmt = $pdo->prepare("SELECT * FROM `$table` WHERE `$column` IN ($marks)");
        $stmt->execute($chunk);
        $rows = array_merge($rows, $stmt->fetchAll());
    }
    return $rows;
}

/** Rows that deleting the item would remove, parents before children. */
function snapshotItem(PDO $pdo, string $type, string $id): array {
    $tables = [];
    $add = function (string $table, string $column, array $values) use ($pdo, &$tables) {
        $tables[$table] = $values ? rowsWhereIn($pdo, $table, $column, $values) : [];
        return array_column($tables[$table], 'id');
    };
    $addAssignments = function (string $column, string $value) use ($add) {
        $ids = $add('course_assignments', $column, [$value]);
        $add('assignment_chapter_progress', 'assignment_id', $ids);
        $add('trainer_cards', 'assignment_id', $ids);
    };

    if ($type === 'user') {
        $add('users', 'id', [$id]);
        $add('coach_profiles', 'user_id', [$id]);
        $add('coach_credentials', 'coach_id', [$id]);
        $add('student_requirements', 'student_id', [$id]);
        $stmt = $pdo->prepare('SELECT * FROM student_coach_enrollments WHERE student_id = ? OR coach_id = ?');
        $stmt->execute([$id, $id]);
        $tables['student_coach_enrollments'] = $stmt->fetchAll();
        $gameIds = $add('games', 'student_id', [$id]);
        $reviewIds = $add('game_reviews', 'game_id', $gameIds);
        $add('review_moves', 'review_id', $reviewIds);
        $addAssignments('student_id', $id);
        $add('course_ratings', 'user_id', [$id]);
    } elseif ($type === 'course') {
        $add('courses', 'id', [$id]);
        $chapterIds = $add('course_chapters', 'course_id', [$id]);
        $add('chapter_annotations', 'chapter_id', $chapterIds);
        $addAssignments('course_id', $id);
        $add('course_ratings', 'course_id', [$id]);
    } elseif ($type === 'chapter') {
        $add('course_chapters', 'id', [$id]);
        $add('chapter_annotations', 'chapter_id', [$id]);
        $add('assignment_chapter_progress', 'chapter_id', [$id]);
    } elseif ($type === 'assignment') {
        $addAssignments('id', $id);
    }

    $snapshot = ['tables' => array_filter($tables)];
    if ($type === 'user') {
        // Their courses survive with no author; remember which ones to hand back.
        $stmt = $pdo->prepare('SELECT id FROM courses WHERE created_by = ?');
        $stmt->execute([$id]);
        $snapshot['authored_course_ids'] = $stmt->fetchAll(PDO::FETCH_COLUMN);
    }
    return $snapshot;
}

/** $actor: ['id' =>, 'name' =>, 'email' =>, 'role' =>] of whoever deleted it. */
function recordHistory(PDO $pdo, string $type, string $id, string $title, $reason, $actor, ?array $payload): string {
    $actor = is_array($actor) ? $actor : [];
    $json = null;
    if ($payload !== null) {
        $json = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
        if ($json === false) {
            throw new RuntimeException('The item could not be saved to the deletion history.');
        }
    }
    $historyId = 'hist-' . generateUuid();
    $pdo->prepare('INSERT INTO deletion_history
        (id, item_type, item_id, item_title, reason, deleted_by_id, deleted_by_name, deleted_by_email, deleted_by_role, payload)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')->execute([
            $historyId, $type, $id, mb_substr($title !== '' ? $title : $id, 0, 255),
            trim((string) $reason) ?: null,
            $actor['id'] ?? null, $actor['name'] ?? null, $actor['email'] ?? null, $actor['role'] ?? null,
            $json,
        ]);
    return $historyId;
}

/** Runs $delete and its history entry together, or not at all. */
function deleteWithHistory(PDO $pdo, string $type, string $id, string $titleSql, $reason, array $actor, callable $delete) {
    ensureHistoryTable($pdo);
    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare($titleSql);
        $stmt->execute([$id]);
        $row = $stmt->fetch(PDO::FETCH_NUM);
        if (!$row) {
            $pdo->rollBack();
            jsonError('This item no longer exists.', 410);
        }
        recordHistory($pdo, $type, $id, (string) $row[0], $reason, $actor, snapshotItem($pdo, $type, $id));
        $delete();
        $pdo->commit();
    } catch (\Exception $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        jsonError('Nothing was deleted: ' . $e->getMessage(), 422);
    }
}

function rowExists(PDO $pdo, string $table, string $column, $value): bool {
    $stmt = $pdo->prepare("SELECT 1 FROM `$table` WHERE `$column` = ? LIMIT 1");
    $stmt->execute([$value]);
    return (bool) $stmt->fetchColumn();
}

/** Puts a snapshot back. The item itself must insert cleanly; children whose other parent is gone are skipped. */
function restoreSnapshot(PDO $pdo, string $type, array $snapshot) {
    $roots = ['user' => 'users', 'course' => 'courses', 'chapter' => 'course_chapters', 'assignment' => 'course_assignments'];
    $root = $roots[$type] ?? null;
    $tables = $snapshot['tables'] ?? [];
    if (!$root || empty($tables[$root])) {
        throw new RuntimeException('There is no saved copy to restore from.');
    }

    $item = &$tables[$root][0];
    if ($type === 'course' && $item['created_by'] && !rowExists($pdo, 'users', 'id', $item['created_by'])) {
        $item['created_by'] = null;
    }
    if ($type === 'chapter') {
        if (!rowExists($pdo, 'courses', 'id', $item['course_id'])) {
            throw new RuntimeException('Its course has been deleted. Restore the course first.');
        }
        $stmt = $pdo->prepare('SELECT COALESCE(MAX(order_index), 0) + 1 FROM course_chapters WHERE course_id = ?');
        $stmt->execute([$item['course_id']]);
        $item['order_index'] = (int) $stmt->fetchColumn();
    }
    if ($type === 'assignment') {
        if (!rowExists($pdo, 'courses', 'id', $item['course_id']) || !rowExists($pdo, 'users', 'id', $item['student_id'])) {
            throw new RuntimeException('The course or the student has been deleted. Restore that first.');
        }
        $stmt = $pdo->prepare('SELECT 1 FROM course_assignments WHERE course_id = ? AND student_id = ?');
        $stmt->execute([$item['course_id'], $item['student_id']]);
        if ($stmt->fetchColumn()) {
            throw new RuntimeException('This student has been assigned the course again since.');
        }
    }
    unset($item);

    foreach ($tables as $table => $rows) {
        foreach ($rows as $row) {
            $columns = '`' . implode('`, `', array_keys($row)) . '`';
            $marks = implode(',', array_fill(0, count($row), '?'));
            $verb = $table === $root ? 'INSERT' : 'INSERT IGNORE';
            $pdo->prepare("$verb INTO `$table` ($columns) VALUES ($marks)")->execute(array_values($row));
        }
    }

    foreach ($snapshot['authored_course_ids'] ?? [] as $courseId) {
        $pdo->prepare('UPDATE courses SET created_by = ? WHERE id = ? AND created_by IS NULL')
            ->execute([$tables['users'][0]['id'], $courseId]);
    }
}

/** item_id => ['archived_at' =>, 'archived_reason' =>] for the student's archived games. */
function archivedGames(PDO $pdo, string $studentId): array {
    ensureHistoryTable($pdo);
    $stmt = $pdo->prepare('SELECT h.item_id, h.deleted_at, h.reason FROM deletion_history h
        INNER JOIN games g ON g.id = h.item_id
        WHERE h.item_type = "game" AND h.restored_at IS NULL AND g.student_id = ?');
    $stmt->execute([$studentId]);
    $archived = [];
    foreach ($stmt->fetchAll() as $row) {
        $archived[$row['item_id']] = ['archived_at' => $row['deleted_at'], 'archived_reason' => $row['reason']];
    }
    return $archived;
}
