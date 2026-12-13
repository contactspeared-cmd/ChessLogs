<?php
/**
 * Migrates an existing ChessLogs MySQL database to the 3NF schema.
 *
 * - Renames the legacy tables to legacy_* (kept for rollback; drop manually).
 * - Applies database/schema.sql (new normalized tables).
 * - Decomposes the old JSON columns into relation tables:
 *     course_assignments.progress  -> assignment_chapter_progress, trainer_cards,
 *                                    course_assignments.preferred_study_mode
 *     course_chapters.annotations  -> chapter_annotations
 *     game_reviews.move_classifications -> review_moves (+ move_classification_types)
 * - Merges profiles.elo_rating/current_elo into users.rating and moves
 *   coach-only columns into coach_profiles.
 *
 * Run: php backend/database/migrate_3nf.php
 */

require_once __DIR__ . '/../api/config/db.php';

const LEGACY_TABLES = [
    'profiles',
    'courses',
    'course_chapters',
    'course_assignments',
    'games',
    'game_reviews',
    'coach_credentials',
    'student_requirements',
    'student_coach_enrollments',
];

function tableExists(PDO $pdo, string $table): bool
{
    $stmt = $pdo->prepare('SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ?');
    $stmt->execute([$table]);
    return (int) $stmt->fetchColumn() > 0;
}

/** JS epoch milliseconds -> MySQL DATETIME(3) in UTC. */
function msToDatetime($ms)
{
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

function slugify(string $value): string
{
    $slug = strtolower(trim($value));
    $slug = preg_replace('/[^a-z0-9]+/', '-', $slug);
    return trim($slug, '-') ?: 'unknown';
}

/** Normalizes the legacy annotations JSON into [description, moments]. */
function unpackAnnotations($raw): array
{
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

/** Resolves a classification type id by its label, creating it if needed. */
function resolveClassificationType(PDO $pdo, array &$cache, ?string $label, ?string $fallbackId, ?string $symbol = null, ?string $color = null): ?string
{
    $label = trim((string) $label);
    if ($label === '') {
        return $fallbackId ?: null;
    }
    if (isset($cache[$label])) {
        return $cache[$label];
    }
    $stmt = $pdo->prepare('SELECT id FROM move_classification_types WHERE label = ? LIMIT 1');
    $stmt->execute([$label]);
    $id = $stmt->fetchColumn();
    if (!$id) {
        $id = $fallbackId ?: slugify($label);
        $pdo->prepare('INSERT INTO move_classification_types (id, label, symbol, color) VALUES (?, ?, ?, ?)
                       ON DUPLICATE KEY UPDATE label = VALUES(label)')
            ->execute([$id, $label, $symbol, $color]);
    }
    $cache[$label] = $id;
    return $id;
}

echo "=== ChessLogs 3NF migration ===\n";
$pdo = getDbConnection();

$hasLegacy = tableExists($pdo, 'profiles') || tableExists($pdo, 'legacy_profiles');
if (!$hasLegacy) {
    echo "No legacy 'profiles' table found - applying the 3NF schema to a fresh database.\n";
    $pdo->exec(file_get_contents(__DIR__ . '/schema.sql'));
    echo "Done. New tables initialized.\n";
    exit(0);
}

$userCount = tableExists($pdo, 'users') ? (int) $pdo->query('SELECT COUNT(*) FROM users')->fetchColumn() : 0;
$alreadyMigrated = tableExists($pdo, 'legacy_profiles');

if ($alreadyMigrated && $userCount > 0) {
    echo "Database already migrated (legacy_profiles exists, users has {$userCount} rows). Nothing to do.\n";
    exit(0);
}

// ---------------------------------------------------------------------------
// 1. Rename legacy tables
// ---------------------------------------------------------------------------
$renames = [];
foreach (LEGACY_TABLES as $table) {
    if (tableExists($pdo, $table)) {
        $renames[] = "`$table` TO `legacy_$table`";
    }
}
if (!empty($renames) && !$alreadyMigrated) {
    $pdo->exec('RENAME TABLE ' . implode(', ', $renames));
    echo 'Renamed ' . count($renames) . " legacy tables to legacy_*.\n";
}

// ---------------------------------------------------------------------------
// 2. Apply the normalized schema
// ---------------------------------------------------------------------------
$pdo->exec(file_get_contents(__DIR__ . '/schema.sql'));
echo "Applied 3NF schema.\n";

// ---------------------------------------------------------------------------
// 3. Copy and decompose data
// ---------------------------------------------------------------------------
$pdo->beginTransaction();
$warnings = [];

try {
    // --- users (merge the duplicated rating columns) ---
    $pdo->exec("INSERT INTO users
        (id, email, password_hash, salt, role, first_name, middle_initial, last_name, suffix,
         date_of_birth, display_name, avatar_url, chesscom_username, bio, rating, created_at, updated_at)
        SELECT id, email, password_hash, salt, role, first_name, middle_initial, last_name, suffix,
               date_of_birth, display_name, avatar_url, NULLIF(chesscom_username, ''), bio,
               COALESCE(elo_rating, current_elo), created_at, updated_at
        FROM legacy_profiles");
    echo "Copied users.\n";

    // --- coach_profiles (coach-only attributes) ---
    $pdo->exec("INSERT INTO coach_profiles (user_id, min_student_elo, coaching_standards)
        SELECT id, min_student_elo, coaching_standards FROM legacy_profiles WHERE role = 'coach'");
    echo "Copied coach profiles.\n";

    // --- courses / chapters / games / review summaries / credentials etc. ---
    $pdo->exec('INSERT INTO courses
        (id, title, description, type, created_by, orientation, trained_side, min_elo, max_elo, is_published, created_at, updated_at)
        SELECT c.id, c.title, c.description, c.type, c.created_by, c.orientation, c.trained_side,
               c.min_elo, c.max_elo, c.is_published, c.created_at, c.updated_at
        FROM legacy_courses c');

    $pdo->exec('INSERT INTO course_chapters
        (id, course_id, order_index, title, description, video_url, pgn, orientation, trained_side, created_at)
        SELECT id, course_id, order_index, title, description, video_url, pgn, orientation, trained_side, created_at
        FROM legacy_course_chapters');

    $pdo->exec('INSERT INTO games
        (id, student_id, chesscom_game_id, pgn, time_class, result, white_username, black_username,
         white_rating, black_rating, url, played_at, synced_at, eco, opening, variation)
        SELECT g.id, g.student_id, g.chesscom_game_id, g.pgn, g.time_class, g.result, g.white_username,
               g.black_username, g.white_rating, g.black_rating, g.url, g.played_at, g.synced_at,
               g.eco, g.opening, g.variation
        FROM legacy_games g');

    $pdo->exec('INSERT INTO game_reviews (id, game_id, engine_version, accuracy_white, accuracy_black, created_at)
        SELECT r.id, r.game_id, r.engine_version, r.accuracy_white, r.accuracy_black, r.created_at
        FROM legacy_game_reviews r');

    foreach (['coach_credentials', 'student_requirements', 'student_coach_enrollments'] as $table) {
        if (tableExists($pdo, "legacy_$table")) {
            $columns = [
                'coach_credentials' => 'id, coach_id, verified_by_admin_id, credential_type, issuer, document_url,
                    verification_status, rejection_reason, submitted_at, verified_at',
                'student_requirements' => 'id, student_id, reviewed_by_admin_id, requirement_type, document_url,
                    review_status, review_notes, submitted_at, reviewed_at',
                'student_coach_enrollments' => 'id, student_id, coach_id, reviewed_by_admin_id, applied_at,
                    review_status, review_notes, reviewed_at',
            ][$table];
            $pdo->exec("INSERT INTO $table ($columns) SELECT $columns FROM legacy_$table");
        }
    }
    echo "Copied courses, chapters, games, review summaries and moderation tables.\n";

    // --- chapter annotations ---
    $insertAnn = $pdo->prepare('INSERT INTO chapter_annotations (chapter_id, ply, key_move, comment) VALUES (?, ?, ?, ?)
                               ON DUPLICATE KEY UPDATE key_move = VALUES(key_move), comment = VALUES(comment)');
    $updateChapterDesc = $pdo->prepare("UPDATE course_chapters SET description = ? WHERE id = ? AND (description IS NULL OR description = '')");

    $chapters = $pdo->query('SELECT id, description, annotations FROM legacy_course_chapters')->fetchAll();
    $annCount = 0;
    foreach ($chapters as $chapter) {
        [$desc, $moments] = unpackAnnotations($chapter['annotations']);
        if ($desc !== '' && trim((string) $chapter['description']) === '') {
            $updateChapterDesc->execute([$desc, $chapter['id']]);
        }
        $seen = [];
        foreach ($moments as $moment) {
            if (!is_array($moment)) {
                continue;
            }
            $ply = isset($moment['ply']) ? (int) $moment['ply'] : null;
            if ($ply === null || $ply < 1 || isset($seen[$ply])) {
                continue;
            }
            $seen[$ply] = true;
            $insertAnn->execute([
                $chapter['id'],
                $ply,
                isset($moment['keyMove']) ? (string) $moment['keyMove'] : null,
                isset($moment['comment']) ? (string) $moment['comment'] : null,
            ]);
            $annCount++;
        }
    }
    echo "Decomposed $annCount chapter annotations.\n";

    // --- assignments (the progress JSON is decomposed further below) ---
    $pdo->exec('INSERT INTO course_assignments
        (id, course_id, student_id, assigned_at, status, last_accessed_at)
        SELECT id, course_id, student_id, assigned_at, status, last_accessed_at
        FROM legacy_course_assignments');

    // --- assignments, chapter progress, trainer cards ---
    $insertProgress = $pdo->prepare('INSERT INTO assignment_chapter_progress
        (assignment_id, chapter_id, read_at, trained_at, completed_at)
        VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE read_at = VALUES(read_at), trained_at = VALUES(trained_at), completed_at = VALUES(completed_at)');
    $insertCard = $pdo->prepare('INSERT INTO trainer_cards
        (assignment_id, card_id, ease, interval_days, repetitions, due_at, lapses, seen, correct, streak, last_grade, last_reviewed_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE ease = VALUES(ease), interval_days = VALUES(interval_days),
          repetitions = VALUES(repetitions), due_at = VALUES(due_at), lapses = VALUES(lapses),
          seen = VALUES(seen), correct = VALUES(correct), streak = VALUES(streak),
          last_grade = VALUES(last_grade), last_reviewed_at = VALUES(last_reviewed_at)');
    $updateMode = $pdo->prepare('UPDATE course_assignments SET preferred_study_mode = ? WHERE id = ?');

    $assignments = $pdo->query('SELECT id, progress FROM legacy_course_assignments')->fetchAll();
    $cardCount = 0;
    $progressCount = 0;
    foreach ($assignments as $assignment) {
        $progress = json_decode((string) $assignment['progress'], true);
        if (!is_array($progress)) {
            $warnings[] = "Assignment {$assignment['id']}: progress JSON was invalid; skipped.";
            continue;
        }

        $mode = $progress['preferred_study_mode'] ?? null;
        if (in_array($mode, ['read', 'trainer'], true)) {
            $updateMode->execute([$mode, $assignment['id']]);
        }

        $chapterIds = [];
        foreach (['completed_chapter_ids' => 'completed_at', 'read_chapter_ids' => 'read_at', 'trained_chapter_ids' => 'trained_at'] as $key => $column) {
            foreach ((array) ($progress[$key] ?? []) as $chapterId) {
                if (!is_string($chapterId) || $chapterId === '') {
                    continue;
                }
                $chapterIds[$chapterId][$column] = true;
            }
        }
        foreach ($chapterIds as $chapterId => $flags) {
            $chapterExists = $pdo->prepare('SELECT 1 FROM course_chapters WHERE id = ?');
            $chapterExists->execute([$chapterId]);
            if (!$chapterExists->fetchColumn()) {
                $warnings[] = "Assignment {$assignment['id']}: chapter $chapterId no longer exists; progress skipped.";
                continue;
            }
            $now = date('Y-m-d H:i:s');
            $insertProgress->execute([
                $assignment['id'],
                $chapterId,
                !empty($flags['read_at']) ? $now : null,
                !empty($flags['trained_at']) ? $now : null,
                !empty($flags['completed_at']) ? $now : null,
            ]);
            $progressCount++;
        }

        $cards = $progress['trainer']['cards'] ?? [];
        if (is_array($cards)) {
            foreach ($cards as $cardId => $card) {
                if (!is_array($card)) {
                    continue;
                }
                $insertCard->execute([
                    $assignment['id'],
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
                $cardCount++;
            }
        }
    }
    echo "Decomposed assignments: $progressCount chapter-progress rows, $cardCount trainer cards.\n";

    // --- review moves ---
    $typeCache = [];
    foreach ($pdo->query('SELECT id, label FROM move_classification_types') as $row) {
        $typeCache[$row['label']] = $row['id'];
    }

    $insertMove = $pdo->prepare('INSERT INTO review_moves
        (review_id, ply, move_number, color, san, uci, fen_before, fen_after,
         eval_before_cp, eval_after_played_cp, eval_after_best_cp,
         winpct_before, winpct_after_played, winpct_after_best, winpct_loss,
         classification_id, six_tier_classification_id, is_sacrifice, engine_depth, multipv_used,
         eval_white_view, is_mate, mate_in, best_move_uci, accuracy, expected_points_lost)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE san = VALUES(san)');

    $reviews = $pdo->query('SELECT id, move_classifications FROM legacy_game_reviews')->fetchAll();
    $moveCount = 0;
    foreach ($reviews as $review) {
        $moves = json_decode((string) $review['move_classifications'], true);
        if (!is_array($moves)) {
            $warnings[] = "Review {$review['id']}: move_classifications JSON was invalid; skipped.";
            continue;
        }
        foreach ($moves as $move) {
            if (!is_array($move) || !isset($move['ply'])) {
                continue;
            }
            $displayId = resolveClassificationType(
                $pdo,
                $typeCache,
                $move['classificationLabel'] ?? null,
                $move['classification'] ?? null,
                $move['classificationSymbol'] ?? null,
                $move['classificationColor'] ?? null
            );
            $sixId = resolveClassificationType($pdo, $typeCache, $move['six_tier_label'] ?? null, null);

            $insertMove->execute([
                $review['id'],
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
            $moveCount++;
        }
    }
    echo "Decomposed $moveCount review moves.\n";

    $pdo->commit();
} catch (Throwable $e) {
    $pdo->rollBack();
    fwrite(STDERR, "Migration failed: {$e->getMessage()}\n");
    fwrite(STDERR, "The legacy_* tables were kept; no data was dropped.\n");
    exit(1);
}

foreach ($warnings as $warning) {
    echo "WARNING: $warning\n";
}

$counts = [
    'users' => 'users',
    'coach_profiles' => 'coach_profiles',
    'courses' => 'courses',
    'course_chapters' => 'course_chapters',
    'chapter_annotations' => 'chapter_annotations',
    'course_assignments' => 'course_assignments',
    'assignment_chapter_progress' => 'assignment_chapter_progress',
    'trainer_cards' => 'trainer_cards',
    'games' => 'games',
    'game_reviews' => 'game_reviews',
    'review_moves' => 'review_moves',
];
echo "\nRow counts in the 3NF schema:\n";
foreach ($counts as $label => $table) {
    echo "  - $label: " . (int) $pdo->query("SELECT COUNT(*) FROM `$table`")->fetchColumn() . "\n";
}
echo "\n=== 3NF migration complete ===\n";
echo "The old tables are kept as legacy_* for rollback. Drop them when you are satisfied.\n";
