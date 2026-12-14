-- ==============================================================================
-- ChessLogs: MySQL Database Schema (Third Normal Form)
-- Compatible with MySQL 5.7+ / 8.0+ and MariaDB 10.3+
-- Character set: utf8mb4, collation: utf8mb4_unicode_ci
--
-- Normalization notes
-- ------------------------------------------------------------------------------
-- 1NF  Every column holds a single atomic value. The old JSON blobs
--      (course_assignments.progress, course_chapters.annotations,
--      game_reviews.move_classifications) were decomposed into child tables.
-- 2NF  Every non-key column depends on the whole primary key. Assignment
--      chapter flags live in assignment_chapter_progress keyed by
--      (assignment_id, chapter_id); SRS values live in trainer_cards keyed by
--      (assignment_id, card_id); review values live in review_moves keyed by
--      (review_id, ply).
-- 3NF  No non-key column depends on another non-key column:
--        * the duplicated rating columns (profiles.elo_rating and
--          profiles.current_elo) were merged into users.rating;
--        * coach-only attributes (min_student_elo, coaching_standards) live in
--          coach_profiles;
--        * course_assignments.progress_pct/status were removed (derivable from
--          the chapter-progress rows);
--        * classification labels/symbols/colours live once in
--          move_classification_types instead of being repeated on every move;
--        * is_book is derived from classification_id and is not stored.
-- ==============================================================================

CREATE DATABASE IF NOT EXISTS `chesslogs`
  DEFAULT CHARACTER SET utf8mb4
  DEFAULT COLLATE utf8mb4_unicode_ci;

USE `chesslogs`;

SET FOREIGN_KEY_CHECKS = 0;

-- ------------------------------------------------------------------------------
-- 1. USERS (identity shared by admins, coaches and students)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `users` (
  `id` VARCHAR(64) NOT NULL,
  `email` VARCHAR(255) NULL,
  `password_hash` VARCHAR(255) NULL,
  `salt` VARCHAR(64) NULL,
  `role` ENUM('admin', 'coach', 'student') NOT NULL DEFAULT 'student',
  `first_name` VARCHAR(100) NULL,
  `middle_initial` VARCHAR(10) NULL,
  `last_name` VARCHAR(100) NULL,
  `suffix` VARCHAR(20) NULL,
  `date_of_birth` DATE NULL,
  `display_name` VARCHAR(255) NULL,
  `avatar_url` TEXT NULL,
  `chesscom_username` VARCHAR(100) NULL,
  `bio` TEXT NULL,
  `rating` INT NULL COMMENT 'Single chess rating (replaces elo_rating/current_elo)',
  `suspended_at` DATETIME NULL COMMENT 'Set while the account is suspended',
  `suspension_reason` VARCHAR(255) NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_email` (`email`),
  UNIQUE KEY `uq_users_chesscom` (`chesscom_username`),
  KEY `idx_users_role` (`role`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 2. COACH PROFILES (coach-only attributes; 1:1 with users)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `coach_profiles` (
  `user_id` VARCHAR(64) NOT NULL,
  `min_student_elo` INT NOT NULL DEFAULT 0,
  `coaching_standards` TEXT NULL,
  PRIMARY KEY (`user_id`),
  CONSTRAINT `fk3_coach_profiles_user` FOREIGN KEY (`user_id`)
    REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 3. COURSES
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `courses` (
  `id` VARCHAR(64) NOT NULL,
  `title` VARCHAR(255) NOT NULL,
  `description` TEXT NULL,
  `type` ENUM('video', 'walkthrough') NOT NULL DEFAULT 'walkthrough',
  `created_by` VARCHAR(64) NULL,
  `orientation` ENUM('white', 'black') NOT NULL DEFAULT 'white',
  `trained_side` ENUM('white', 'black', 'both') NOT NULL DEFAULT 'white',
  `min_elo` INT NOT NULL DEFAULT 0,
  `max_elo` INT NOT NULL DEFAULT 3000,
  `is_published` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_courses_created_by` (`created_by`),
  KEY `idx_courses_published` (`is_published`),
  CONSTRAINT `fk3_courses_created_by` FOREIGN KEY (`created_by`)
    REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `chk3_courses_elo_range` CHECK (`max_elo` >= `min_elo`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 4. COURSE CHAPTERS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `course_chapters` (
  `id` VARCHAR(64) NOT NULL,
  `course_id` VARCHAR(64) NOT NULL,
  `order_index` INT NOT NULL DEFAULT 0,
  `title` VARCHAR(255) NOT NULL,
  `description` TEXT NULL,
  `video_url` TEXT NULL,
  `pgn` LONGTEXT NULL,
  `orientation` ENUM('white', 'black') NOT NULL DEFAULT 'white',
  `trained_side` ENUM('white', 'black', 'both') NOT NULL DEFAULT 'white',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_chapters_course_order` (`course_id`, `order_index`),
  CONSTRAINT `fk3_chapters_course` FOREIGN KEY (`course_id`)
    REFERENCES `courses` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 5. CHAPTER ANNOTATIONS (replaces course_chapters.annotations JSON)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `chapter_annotations` (
  `chapter_id` VARCHAR(64) NOT NULL,
  `ply` INT NOT NULL,
  `key_move` VARCHAR(32) NULL,
  `comment` TEXT NULL,
  PRIMARY KEY (`chapter_id`, `ply`),
  CONSTRAINT `fk3_annotations_chapter` FOREIGN KEY (`chapter_id`)
    REFERENCES `course_chapters` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 6. COURSE ASSIGNMENTS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `course_assignments` (
  `id` VARCHAR(64) NOT NULL,
  `course_id` VARCHAR(64) NOT NULL,
  `student_id` VARCHAR(64) NOT NULL,
  `assigned_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `status` ENUM('active', 'paused', 'completed', 'dropped') NOT NULL DEFAULT 'active',
  `preferred_study_mode` ENUM('read', 'trainer') NULL,
  `last_accessed_at` DATETIME NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_course_assignments` (`course_id`, `student_id`),
  KEY `idx_assignments_student` (`student_id`),
  CONSTRAINT `fk3_assignments_course` FOREIGN KEY (`course_id`)
    REFERENCES `courses` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk3_assignments_student` FOREIGN KEY (`student_id`)
    REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 7. ASSIGNMENT CHAPTER PROGRESS (replaces progress JSON chapter-id arrays)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `assignment_chapter_progress` (
  `assignment_id` VARCHAR(64) NOT NULL,
  `chapter_id` VARCHAR(64) NOT NULL,
  `read_at` DATETIME NULL,
  `trained_at` DATETIME NULL,
  `completed_at` DATETIME NULL,
  PRIMARY KEY (`assignment_id`, `chapter_id`),
  KEY `idx_acp_chapter` (`chapter_id`),
  CONSTRAINT `fk3_acp_assignment` FOREIGN KEY (`assignment_id`)
    REFERENCES `course_assignments` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk3_acp_chapter` FOREIGN KEY (`chapter_id`)
    REFERENCES `course_chapters` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 8. TRAINER CARDS (replaces progress JSON trainer.cards map)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `trainer_cards` (
  `assignment_id` VARCHAR(64) NOT NULL,
  `card_id` VARCHAR(191) NOT NULL,
  `ease` DECIMAL(4,2) NOT NULL DEFAULT 2.50,
  `interval_days` INT NOT NULL DEFAULT 0,
  `repetitions` INT NOT NULL DEFAULT 0,
  `due_at` DATETIME(3) NULL,
  `lapses` INT NOT NULL DEFAULT 0,
  `seen` INT NOT NULL DEFAULT 0,
  `correct` INT NOT NULL DEFAULT 0,
  `streak` INT NOT NULL DEFAULT 0,
  `last_grade` VARCHAR(16) NULL,
  `last_reviewed_at` DATETIME(3) NULL,
  PRIMARY KEY (`assignment_id`, `card_id`),
  KEY `idx_trainer_cards_due` (`assignment_id`, `due_at`),
  CONSTRAINT `fk3_trainer_cards_assignment` FOREIGN KEY (`assignment_id`)
    REFERENCES `course_assignments` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 9. GAMES
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `games` (
  `id` VARCHAR(64) NOT NULL,
  `student_id` VARCHAR(64) NOT NULL,
  `chesscom_game_id` VARCHAR(100) NULL,
  `pgn` LONGTEXT NOT NULL,
  `time_class` VARCHAR(50) NULL,
  `result` VARCHAR(50) NULL,
  `white_username` VARCHAR(100) NULL,
  `black_username` VARCHAR(100) NULL,
  `white_rating` INT NULL,
  `black_rating` INT NULL,
  `url` TEXT NULL,
  `played_at` DATETIME NULL,
  `synced_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `eco` VARCHAR(20) NULL,
  `opening` VARCHAR(255) NULL,
  `variation` VARCHAR(255) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_student_chesscom_game` (`student_id`, `chesscom_game_id`),
  KEY `idx_games_student` (`student_id`, `played_at`),
  CONSTRAINT `fk3_games_student` FOREIGN KEY (`student_id`)
    REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 10. GAME REVIEWS (summary only; moves are in review_moves)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `game_reviews` (
  `id` VARCHAR(64) NOT NULL,
  `game_id` VARCHAR(64) NOT NULL,
  `engine_version` VARCHAR(100) NOT NULL DEFAULT 'Stockfish 18 NNUE',
  `accuracy_white` DECIMAL(5,2) NULL,
  `accuracy_black` DECIMAL(5,2) NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_game_reviews_game` (`game_id`),
  CONSTRAINT `fk3_reviews_game` FOREIGN KEY (`game_id`)
    REFERENCES `games` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 11. MOVE CLASSIFICATION TYPES (lookup: label/symbol/colour depend on the id)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `move_classification_types` (
  `id` VARCHAR(32) NOT NULL,
  `label` VARCHAR(50) NOT NULL,
  `symbol` VARCHAR(16) NULL,
  `color` VARCHAR(16) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_move_classification_label` (`label`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 12. REVIEW MOVES (replaces game_reviews.move_classifications JSON)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `review_moves` (
  `review_id` VARCHAR(64) NOT NULL,
  `ply` INT NOT NULL,
  `move_number` INT NULL,
  `color` CHAR(1) NULL,
  `san` VARCHAR(32) NULL,
  `uci` VARCHAR(16) NULL,
  `fen_before` VARCHAR(100) NULL,
  `fen_after` VARCHAR(100) NULL,
  `eval_before_cp` INT NULL,
  `eval_after_played_cp` INT NULL,
  `eval_after_best_cp` INT NULL,
  `winpct_before` DECIMAL(5,1) NULL,
  `winpct_after_played` DECIMAL(5,1) NULL,
  `winpct_after_best` DECIMAL(5,1) NULL,
  `winpct_loss` DECIMAL(5,1) NULL,
  `classification_id` VARCHAR(32) NULL,
  `six_tier_classification_id` VARCHAR(32) NULL,
  `is_sacrifice` TINYINT(1) NOT NULL DEFAULT 0,
  `engine_depth` INT NULL,
  `multipv_used` INT NULL,
  `eval_white_view` INT NULL,
  `is_mate` TINYINT(1) NOT NULL DEFAULT 0,
  `mate_in` INT NULL,
  `best_move_uci` VARCHAR(16) NULL,
  `accuracy` DECIMAL(5,2) NULL,
  `expected_points_lost` DECIMAL(6,3) NULL,
  PRIMARY KEY (`review_id`, `ply`),
  KEY `idx_review_moves_classification` (`classification_id`),
  KEY `idx_review_moves_six_tier` (`six_tier_classification_id`),
  CONSTRAINT `fk3_review_moves_review` FOREIGN KEY (`review_id`)
    REFERENCES `game_reviews` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk3_review_moves_classification` FOREIGN KEY (`classification_id`)
    REFERENCES `move_classification_types` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk3_review_moves_six_tier` FOREIGN KEY (`six_tier_classification_id`)
    REFERENCES `move_classification_types` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 13. COACH CREDENTIALS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `coach_credentials` (
  `id` VARCHAR(64) NOT NULL,
  `coach_id` VARCHAR(64) NOT NULL,
  `verified_by_admin_id` VARCHAR(64) NULL,
  `credential_type` VARCHAR(100) NOT NULL,
  `issuer` VARCHAR(255) NULL,
  `document_url` TEXT NULL,
  `verification_status` ENUM('pending', 'verified', 'rejected') NOT NULL DEFAULT 'pending',
  `rejection_reason` TEXT NULL,
  `submitted_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `verified_at` DATETIME NULL,
  PRIMARY KEY (`id`),
  KEY `idx_credentials_coach` (`coach_id`),
  KEY `idx_credentials_status` (`verification_status`),
  CONSTRAINT `fk3_credentials_coach` FOREIGN KEY (`coach_id`)
    REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk3_credentials_verifier` FOREIGN KEY (`verified_by_admin_id`)
    REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 14. STUDENT REQUIREMENTS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `student_requirements` (
  `id` VARCHAR(64) NOT NULL,
  `student_id` VARCHAR(64) NOT NULL,
  `reviewed_by_admin_id` VARCHAR(64) NULL,
  `requirement_type` VARCHAR(100) NOT NULL,
  `document_url` TEXT NULL,
  `review_status` ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
  `review_notes` TEXT NULL,
  `submitted_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `reviewed_at` DATETIME NULL,
  PRIMARY KEY (`id`),
  KEY `idx_requirements_student` (`student_id`),
  KEY `idx_requirements_status` (`review_status`),
  CONSTRAINT `fk3_requirements_student` FOREIGN KEY (`student_id`)
    REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk3_requirements_reviewer` FOREIGN KEY (`reviewed_by_admin_id`)
    REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 15. STUDENT-COACH ENROLLMENTS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `student_coach_enrollments` (
  `id` VARCHAR(64) NOT NULL,
  `student_id` VARCHAR(64) NOT NULL,
  `coach_id` VARCHAR(64) NOT NULL,
  `reviewed_by_admin_id` VARCHAR(64) NULL,
  `applied_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `review_status` ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
  `review_notes` TEXT NULL,
  `reviewed_at` DATETIME NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_student_coach` (`student_id`, `coach_id`),
  KEY `idx_enrollments_status` (`review_status`),
  CONSTRAINT `fk3_enrollments_student` FOREIGN KEY (`student_id`)
    REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk3_enrollments_coach` FOREIGN KEY (`coach_id`)
    REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk3_enrollments_reviewer` FOREIGN KEY (`reviewed_by_admin_id`)
    REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 16. REFERENCE DATA: move classification catalogue used by review_moves
-- ------------------------------------------------------------------------------
INSERT INTO `move_classification_types` (`id`, `label`, `symbol`, `color`) VALUES
  ('brilliant', 'Brilliant', '!!', '#1ba8c2'),
  ('great',     'Great',     '!',  '#5c8bb0'),
  ('best',      'Best',      '*',  '#95bb4a'),
  ('excellent', 'Excellent', '*',  '#95bb4a'),
  ('good',      'Good',      '+',  '#81b64c'),
  ('inaccuracy','Inaccuracy','?!', '#f0c15c'),
  ('mistake',   'Mistake',   '?',  '#e58f2a'),
  ('miss',      'Miss',      'x',  '#ea5252'),
  ('blunder',   'Blunder',   '??', '#ca3431'),
  ('book',      'Book',      '',   '#8b8b8b')
ON DUPLICATE KEY UPDATE
  `label` = VALUES(`label`),
  `symbol` = VALUES(`symbol`),
  `color` = VALUES(`color`);

SET FOREIGN_KEY_CHECKS = 1;
