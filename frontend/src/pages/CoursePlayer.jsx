import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Chess } from 'chess.js';
import confetti from 'canvas-confetti';
import { useAuth } from '../context/AuthContext';
import ChessboardView from '../components/ChessboardView';
import {
  getCourseById,
  markChapterComplete,
  savePreferredStudyMode,
} from '../lib/db';
import { getYouTubeEmbedUrl, isYouTubeUrl } from '../lib/youtube';
import {
  ArrowLeft,
  CheckCircle2,
  Video,
  ChevronRight,
  ChevronLeft,
  RotateCcw,
  HelpCircle,
  Award,
  BookOpen,
  Brain,
  CircleCheck,
  Circle,
  Sparkles,
  Eye,
  GraduationCap,
} from 'lucide-react';

const MODE_STORAGE_PREFIX = 'chesslogs_study_mode_';
const AUTO_ADVANCE_KEY = 'chesslogs_trainer_auto_advance';

function normalizeSan(san) {
  return String(san || '').replace(/[+#]/g, '');
}

function annotationAtPly(annotations, plyIndex0) {
  const ply = plyIndex0 + 1;
  return (annotations || []).find((a) => Number(a.ply) === ply) || null;
}

function autoMoveLabel(move) {
  if (!move) return '';
  const color = move.color === 'w' ? 'White' : 'Black';
  return `${color} plays ${move.san}`;
}

function keySquareStyles(move) {
  if (!move?.from || !move?.to) return {};
  return {
    [move.from]: {
      backgroundColor: 'rgba(245, 158, 11, 0.45)',
      boxShadow: 'inset 0 0 0 3px rgba(245, 158, 11, 0.95)',
    },
    [move.to]: {
      backgroundColor: 'rgba(245, 158, 11, 0.6)',
      boxShadow: 'inset 0 0 0 3px rgba(217, 119, 6, 1)',
    },
  };
}

function resolveChapterTrainedSide(chapter, course) {
  return chapter?.trained_side || course?.trained_side || 'both';
}

function isTrainedPly(move, trainedSide) {
  if (!move) return false;
  const side = String(trainedSide || 'both').toLowerCase();
  if (side === 'both') return true;
  if (side === 'white') return move.color === 'w';
  if (side === 'black') return move.color === 'b';
  return true;
}

function applyHistoryTo(chess, history, plyCount, startFen = null) {
  if (startFen) {
    chess.load(startFen);
  } else {
    chess.reset();
  }
  let last = null;
  for (let i = 0; i < plyCount; i++) {
    last = chess.move(history[i]);
  }
  return last;
}

export default function CoursePlayer() {
  const { id: courseId } = useParams();
  const { profile } = useAuth();
  const navigate = useNavigate();

  const [course, setCourse] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeChapterIndex, setActiveChapterIndex] = useState(0);
  const [studyMode, setStudyMode] = useState('trainer');

  const [readChapterIds, setReadChapterIds] = useState(() => new Set());
  const [trainedChapterIds, setTrainedChapterIds] = useState(() => new Set());
  const [completedChapterIds, setCompletedChapterIds] = useState(() => new Set());

  const [chess] = useState(() => new Chess());
  const [fen, setFen] = useState(chess.fen());
  const [history, setHistory] = useState([]);
  const [lastMove, setLastMove] = useState(null);
  const [chapterStartFen, setChapterStartFen] = useState(null);
  const [boardOrientation, setBoardOrientation] = useState('white');
  const [plyCursor, setPlyCursor] = useState(0);

  const [trainerPhase, setTrainerPhase] = useState('demo');
  const [chapterComplete, setChapterComplete] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [showCompletionModal, setShowCompletionModal] = useState(false);

  const [autoAdvance, setAutoAdvance] = useState(() => {
    try {
      return localStorage.getItem(AUTO_ADVANCE_KEY) === '1';
    } catch {
      return false;
    }
  });

  const demoTimerRef = useRef(null);
  const trainedSideRef = useRef('both');
  const autoAdvanceRef = useRef(autoAdvance);
  const chapterMetaRef = useRef({ chapter: null, isLast: false, mark: null });

  const clearDemoTimer = () => {
    if (demoTimerRef.current) {
      clearTimeout(demoTimerRef.current);
      demoTimerRef.current = null;
    }
  };

  useEffect(() => () => clearDemoTimer(), []);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const data = await getCourseById(courseId, profile?.id || null);
        setCourse(data);

        const progress = data?.progress || {};
        const completedIds = new Set(progress.completed_chapter_ids || []);
        const trainedIds = new Set(progress.trained_chapter_ids || []);
        const readIds = new Set(progress.read_chapter_ids || []);
        setReadChapterIds(readIds);
        setTrainedChapterIds(trainedIds);
        setCompletedChapterIds(completedIds);

        const storedMode =
          progress.preferred_study_mode ||
          (typeof localStorage !== 'undefined'
            ? localStorage.getItem(`${MODE_STORAGE_PREFIX}${courseId}`)
            : null);
        if (storedMode === 'read' || storedMode === 'trainer') {
          setStudyMode(storedMode);
        }

        const chapters = data?.chapters || [];
        const doneIds = new Set([...completedIds, ...trainedIds]);
        if (doneIds.size > 0 && chapters.length > 1) {
          let furthest = 0;
          chapters.forEach((ch, idx) => {
            if (doneIds.has(ch.id)) furthest = idx;
          });
          const resumeIdx = Math.min(furthest + 1, chapters.length - 1);
          setActiveChapterIndex(resumeIdx);
        }
      } catch (e) {
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [courseId, profile?.id]);

  const activeChapter = course?.chapters?.[activeChapterIndex] || null;
  const totalChapters = course?.chapters?.length || 1;
  const annotations = activeChapter?.annotations || [];

  const currentAnnotation =
    studyMode === 'trainer' && history[plyCursor]
      ? annotationAtPly(annotations, plyCursor)
      : null;
  const isKeyMoment = Boolean(currentAnnotation);
  const isLastChapter = activeChapterIndex + 1 >= (course?.chapters?.length || 0);

  const trainedCount = trainedChapterIds.size;
  const readCount = readChapterIds.size;
  const overallDoneCount = useMemo(() => {
    const ids = new Set([
      ...completedChapterIds,
      ...trainedChapterIds,
    ]);
    return ids.size;
  }, [completedChapterIds, trainedChapterIds]);
  const progressPercent = Math.min(100, Math.round((overallDoneCount / totalChapters) * 100));

  const syncBoard = useCallback(
    (plyCount, { highlightMove = true } = {}) => {
      const moveObj = applyHistoryTo(chess, history, plyCount, chapterStartFen);
      setFen(chess.fen());
      setLastMove(
        highlightMove && moveObj ? { from: moveObj.from, to: moveObj.to } : null
      );
    },
    [chess, history, chapterStartFen]
  );

  useEffect(() => {
    trainedSideRef.current = resolveChapterTrainedSide(activeChapter, course);
  }, [activeChapter, course]);

  useEffect(() => {
    autoAdvanceRef.current = autoAdvance;
    try {
      localStorage.setItem(AUTO_ADVANCE_KEY, autoAdvance ? '1' : '0');
    } catch {}
  }, [autoAdvance]);

  const enterRecallForPly = useCallback(
    (moves, ply, startFen) => {
      applyHistoryTo(chess, moves, ply, startFen);
      setFen(chess.fen());
      setLastMove(null);
      setPlyCursor(ply);
      setTrainerPhase('recall');
      const expected = moves[ply];
      setFeedback({
        type: 'prompt',
        message: expected
          ? `Your turn — play ${expected.san} on the board.`
          : 'Your turn.',
      });
    },
    [chess]
  );

  const startTrainerDemo = useCallback(
    (moves, startPly = 0, startFen = null) => {
      clearDemoTimer();
      setFeedback(null);
      setChapterComplete(false);

      if (!moves.length) {
        setPlyCursor(0);
        if (startFen) {
          chess.load(startFen);
        } else {
          chess.reset();
        }
        setFen(chess.fen());
        setLastMove(null);
        setTrainerPhase('complete');
        setChapterComplete(true);
        return;
      }

      const trainedSide = trainedSideRef.current;
      let ply = startPly;

      const finishChapter = () => {
        setPlyCursor(moves.length);
        setTrainerPhase('complete');
        setChapterComplete(true);
        const { chapter, isLast, mark } = chapterMetaRef.current;
        if (chapter && mark) mark(chapter, 'trained');
        if (isLast) setShowCompletionModal(true);
      };

      const demoTrainedMove = (trainedPly) => {
        applyHistoryTo(chess, moves, trainedPly, startFen);
        setFen(chess.fen());
        setLastMove(null);
        setPlyCursor(trainedPly);
        setTrainerPhase('demo');

        demoTimerRef.current = setTimeout(() => {
          const moveObj = chess.move(moves[trainedPly]);
          setFen(chess.fen());
          setLastMove(moveObj ? { from: moveObj.from, to: moveObj.to } : null);

          if (autoAdvanceRef.current) {
            enterRecallForPly(moves, trainedPly, startFen);
          } else {
            setTrainerPhase('awaiting_confirm');
          }
        }, 280);
      };

      const autoPlayUntrainedThenDemo = () => {
        applyHistoryTo(chess, moves, ply, startFen);
        setFen(chess.fen());
        setLastMove(null);
        setPlyCursor(ply);

        if (ply >= moves.length) {
          finishChapter();
          return;
        }

        if (!isTrainedPly(moves[ply], trainedSide)) {
          setTrainerPhase('demo');
          demoTimerRef.current = setTimeout(() => {
            const moveObj = chess.move(moves[ply]);
            setFen(chess.fen());
            setLastMove(moveObj ? { from: moveObj.from, to: moveObj.to } : null);
            ply += 1;
            setPlyCursor(ply);
            demoTimerRef.current = setTimeout(autoPlayUntrainedThenDemo, 420);
          }, 280);
          return;
        }

        demoTrainedMove(ply);
      };

      autoPlayUntrainedThenDemo();
    },
    [chess, enterRecallForPly]
  );

  const initChapter = useCallback(
    (chapter, mode) => {
      clearDemoTimer();
      setFeedback(null);
      setChapterComplete(false);
      setTrainerPhase('demo');
      setPlyCursor(0);

      if (!chapter?.pgn) {
        chess.reset();
        setChapterStartFen(null);
        setHistory([]);
        setFen(chess.fen());
        setLastMove(null);
        return;
      }

      try {
        const parser = new Chess();
        parser.loadPgn(chapter.pgn);
        const fullHistory = parser.history({ verbose: true });

        const headers = typeof parser.header === 'function' ? parser.header() : {};
        const fenHeader = headers?.FEN || null;
        setChapterStartFen(fenHeader);
        setHistory(fullHistory);

        if (mode === 'read') {
          if (fenHeader) {
            chess.load(fenHeader);
          } else {
            chess.reset();
          }
          setFen(chess.fen());
          setLastMove(null);
          setPlyCursor(0);
        } else {
          startTrainerDemo(fullHistory, 0, fenHeader);
        }
      } catch (err) {
        setChapterStartFen(null);
        setHistory([]);
      }
    },
    [chess, startTrainerDemo]
  );

  useEffect(() => {
    if (!activeChapter) return;
    setBoardOrientation(activeChapter.orientation || course?.orientation || 'white');
    initChapter(activeChapter, studyMode);
  }, [activeChapter?.id, studyMode]);

  const persistMode = useCallback(
    (mode) => {
      try {
        localStorage.setItem(`${MODE_STORAGE_PREFIX}${courseId}`, mode);
      } catch {}
      if (profile?.id) {
        savePreferredStudyMode(courseId, profile.id, mode);
      }
    },
    [courseId, profile?.id]
  );

  const handleModeChange = (mode) => {
    if (mode === studyMode) return;
    setStudyMode(mode);
    persistMode(mode);
  };

  const doMarkComplete = useCallback(
    (chapter, mode) => {
      if (!chapter?.id) return;
      if (mode === 'read') {
        setReadChapterIds((prev) => new Set(prev).add(chapter.id));
      } else if (mode === 'trained') {
        setTrainedChapterIds((prev) => new Set(prev).add(chapter.id));
        setCompletedChapterIds((prev) => new Set(prev).add(chapter.id));
      } else {
        setCompletedChapterIds((prev) => new Set(prev).add(chapter.id));
      }
      if (profile?.id) {
        markChapterComplete(courseId, profile.id, chapter.id, mode);
      }
    },
    [courseId, profile?.id]
  );

  useEffect(() => {
    chapterMetaRef.current = {
      chapter: activeChapter,
      isLast: isLastChapter,
      mark: doMarkComplete,
    };
  }, [activeChapter, isLastChapter, doMarkComplete]);

  const handleGotIt = () => {
    if (trainerPhase !== 'awaiting_confirm' || !history[plyCursor]) return;
    enterRecallForPly(history, plyCursor, chapterStartFen);
  };

  const handlePieceDrop = (sourceSquare, targetSquare) => {
    if (studyMode !== 'trainer' || trainerPhase !== 'recall' || chapterComplete) {
      return false;
    }

    const expected = history[plyCursor];
    if (!expected) return false;

    try {
      const attempt = chess.move({
        from: sourceSquare,
        to: targetSquare,
        promotion: 'q',
      });
      if (!attempt) return false;

      const correct = normalizeSan(attempt.san) === normalizeSan(expected.san);

      if (!correct) {
        chess.undo();
        setFen(chess.fen());
        setFeedback({
          type: 'error',
          message: `Not quite — try again. Look for ${expected.san}.`,
        });
        return false;
      }

      setFen(chess.fen());
      setLastMove({ from: attempt.from, to: attempt.to });

      const anno = annotationAtPly(annotations, plyCursor);
      setFeedback({
        type: 'success',
        message: anno?.comment || `Nice — ${attempt.san} is correct.`,
      });

      if (anno) {
        confetti({
          particleCount: 36,
          spread: 48,
          origin: { y: 0.8 },
          colors: ['#f59e0b', '#22c55e', '#1ba8c2'],
        });
      }

      const nextPly = plyCursor + 1;
      if (nextPly >= history.length) {
        setChapterComplete(true);
        setTrainerPhase('complete');
        doMarkComplete(activeChapter, 'trained');
        if (isLastChapter) {
          setShowCompletionModal(true);
        }
        confetti({
          particleCount: 70,
          spread: 70,
          origin: { y: 0.75 },
          colors: ['#22c55e', '#1ba8c2', '#f0c15c'],
        });
      } else {
        demoTimerRef.current = setTimeout(() => {
          startTrainerDemo(history, nextPly, chapterStartFen);
        }, 650);
      }
      return true;
    } catch {
      return false;
    }
  };

  const goReadPly = useCallback(
    (nextPly) => {
      if (!history.length) return;
      const count = Math.max(0, Math.min(history.length, nextPly));
      syncBoard(count);
      setPlyCursor(count);

      if (count >= history.length && activeChapter?.id && !readChapterIds.has(activeChapter.id)) {
        setChapterComplete(true);
        doMarkComplete(activeChapter, 'read');
        if (isLastChapter) {
          setShowCompletionModal(true);
        }
      }
    },
    [history, syncBoard, activeChapter, readChapterIds, doMarkComplete, isLastChapter]
  );

  const handleReadNext = () => goReadPly(plyCursor + 1);
  const handleReadPrev = () => goReadPly(Math.max(0, plyCursor - 1));

  useEffect(() => {
    if (studyMode !== 'read' || course?.type !== 'walkthrough') return undefined;
    const onKey = (e) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        goReadPly(plyCursor + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goReadPly(Math.max(0, plyCursor - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [studyMode, course?.type, goReadPly, plyCursor]);

  const handleNextChapter = () => {
    if (!isLastChapter) setActiveChapterIndex((idx) => idx + 1);
  };

  const handleMarkVideoComplete = () => {
    setChapterComplete(true);
    doMarkComplete(activeChapter, 'video');
    confetti({
      particleCount: 60,
      spread: 70,
      origin: { y: 0.75 },
      colors: ['#22c55e', '#1ba8c2', '#f0c15c'],
    });
    if (isLastChapter) {
      setShowCompletionModal(true);
    }
  };

  const handleResetChapter = () => {
    initChapter(activeChapter, studyMode);
  };

  const moveDescription = useMemo(() => {
    if (course?.type !== 'walkthrough' || !history.length) return null;

    if (studyMode === 'read') {
      if (plyCursor === 0) {
        return {
          text: 'Starting position — use Next to walk through the line.',
          isKey: false,
        };
      }
      const move = history[plyCursor - 1];
      const anno = annotationAtPly(annotations, plyCursor - 1);
      return {
        text: anno?.comment || autoMoveLabel(move),
        isKey: Boolean(anno),
        move,
      };
    }

    const move = history[plyCursor];
    if (!move) return null;
    const anno = annotationAtPly(annotations, plyCursor);
    if (trainerPhase === 'recall') {
      return {
        text: `Play ${move.san} yourself.`,
        isKey: Boolean(anno),
        move,
      };
    }
    return {
      text: anno?.comment || autoMoveLabel(move),
      isKey: Boolean(anno),
      move,
    };
  }, [course?.type, history, studyMode, plyCursor, annotations, trainerPhase]);

  const boardKeyStyles = useMemo(() => {
    if (!moveDescription?.isKey || !moveDescription.move) return {};
    if (studyMode === 'read' && plyCursor > 0) {
      return keySquareStyles(history[plyCursor - 1]);
    }
    if (studyMode === 'trainer' && (trainerPhase === 'awaiting_confirm' || trainerPhase === 'demo')) {
      return keySquareStyles(history[plyCursor]);
    }
    if (studyMode === 'trainer' && trainerPhase === 'recall' && lastMove) {
      return keySquareStyles(lastMove);
    }
    return {};
  }, [moveDescription, studyMode, plyCursor, history, trainerPhase, lastMove]);

  const readProgressLabel =
    history.length === 0
      ? 'No moves'
      : plyCursor === 0
        ? `Start · 0 of ${history.length}`
        : `Move ${plyCursor} of ${history.length}`;

  if (loading) {
    return (
      <div className="py-32 text-center text-sm font-medium" style={{ color: 'var(--secondary)' }}>
        Loading interactive training chapter...
      </div>
    );
  }

  if (!course) {
    return (
      <div className="card empty max-w-md mx-auto my-12">
        <h2>Course not found</h2>
        <button type="button" onClick={() => navigate('/courses')} className="btn primary text-xs">
          Return to Courses
        </button>
      </div>
    );
  }

  const isWalkthrough = course.type === 'walkthrough';

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <button
          type="button"
          onClick={() => navigate('/courses')}
          className="btn ghost text-xs"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to All Courses</span>
        </button>

        <div className="flex items-center gap-2">
          {isWalkthrough && (
            <button
              type="button"
              onClick={() => navigate(`/courses/${courseId}/train`)}
              className="btn text-xs"
            >
              <Brain className="w-3.5 h-3.5" style={{ color: 'var(--primary)' }} />
              <span>SRS Deck</span>
            </button>
          )}
          <span className="pill font-mono">
            Chapter {activeChapterIndex + 1} of {course.chapters?.length || 1}
          </span>
        </div>
      </div>

      <div className="card card-body space-y-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <div className="eyebrow text-xs mb-1">COURSE PLAYER</div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="!text-xl sm:!text-2xl">{course.title}</h1>
              {course.coach_name && (
                <span className="pill inline-flex items-center gap-1">
                  <GraduationCap className="w-3 h-3" style={{ color: 'var(--primary)' }} />
                  <span>Coach {course.coach_name}</span>
                </span>
              )}
            </div>
            <p className="text-xs mt-1">
              {overallDoneCount}/{totalChapters} trained · {readCount} read · {progressPercent}%
            </p>
          </div>

          {isWalkthrough && (
            <div className="tabs" role="group" aria-label="Study mode">
              <button
                type="button"
                aria-pressed={studyMode === 'trainer'}
                onClick={() => handleModeChange('trainer')}
                className="inline-flex items-center gap-1.5 text-xs"
              >
                <Brain className="w-3.5 h-3.5" />
                <span>Trainer</span>
              </button>
              <button
                type="button"
                aria-pressed={studyMode === 'read'}
                onClick={() => handleModeChange('read')}
                className="inline-flex items-center gap-1.5 text-xs"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Read</span>
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1">
          {(course.chapters || []).map((ch, idx) => {
            const trained = trainedChapterIds.has(ch.id) || completedChapterIds.has(ch.id);
            const read = readChapterIds.has(ch.id);
            const isCurrent = idx === activeChapterIndex;
            return (
              <button
                type="button"
                key={ch.id || idx}
                title={ch.title}
                aria-label={`Go to chapter ${idx + 1}: ${ch.title}`}
                onClick={() => setActiveChapterIndex(idx)}
                className="h-2.5 flex-1 rounded-full transition-all duration-300"
                style={{
                  background: trained
                    ? 'var(--primary)'
                    : read
                      ? 'color-mix(in srgb, var(--primary) 45%, var(--surface))'
                      : isCurrent
                        ? 'var(--subtle)'
                        : 'var(--border)',
                  outline: isCurrent ? '2px solid var(--primary)' : 'none',
                }}
              />
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <aside className="lg:col-span-3 space-y-3 order-2 lg:order-1">
          <div className="card card-body space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider flex items-center gap-2" style={{ color: 'var(--secondary)' }}>
                <BookOpen className="w-3.5 h-3.5" style={{ color: 'var(--primary)' }} />
                <span>Chapters</span>
              </h3>
              <span className="text-[11px] font-mono" style={{ color: 'var(--secondary)' }}>
                T {trainedCount} · R {readCount}
              </span>
            </div>

            <div className="stack max-h-[70vh] overflow-y-auto pr-0.5">
              {(course.chapters || []).map((ch, idx) => {
                const isCurrent = idx === activeChapterIndex;
                const trained = trainedChapterIds.has(ch.id) || completedChapterIds.has(ch.id);
                const read = readChapterIds.has(ch.id);
                return (
                  <button
                    type="button"
                    key={ch.id || idx}
                    onClick={() => setActiveChapterIndex(idx)}
                    className={`row !items-start ${isCurrent ? 'active' : ''}`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <span className="text-[10px] font-mono uppercase block" style={{ color: 'var(--secondary)' }}>
                        Ch. {idx + 1}
                      </span>
                      <span className="text-xs font-medium line-clamp-2 leading-snug">
                        {ch.title}
                      </span>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0 pt-0.5">
                      {trained ? (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold uppercase" style={{ color: 'var(--primary)' }}>
                          <CircleCheck className="w-3 h-3" /> T
                        </span>
                      ) : (
                        <Circle className="w-3 h-3" style={{ color: 'var(--secondary)' }} />
                      )}
                      {read && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold uppercase" style={{ color: 'var(--secondary)' }}>
                          <Eye className="w-3 h-3" /> R
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>

        <div className="lg:col-span-5 space-y-4 order-1 lg:order-2 min-w-0">
          <div className="card card-body space-y-4 overflow-hidden">
            <div>
              <h2 className="text-lg leading-snug">
                {activeChapter?.title || course.title}
              </h2>
              {isWalkthrough && (
                <p className="text-xs mt-1">
                  {studyMode === 'trainer'
                    ? 'Watch trained-side moves, confirm, then play them yourself. Opposite-side moves auto-play.'
                    : 'Flip through the line at your own pace — no quizzes.'}
                </p>
              )}
              {isWalkthrough && studyMode === 'trainer' && (
                <label className="mt-2 inline-flex items-center gap-2 text-xs cursor-pointer select-none" style={{ color: 'var(--secondary)' }}>
                  <input
                    type="checkbox"
                    checked={autoAdvance}
                    onChange={(e) => setAutoAdvance(e.target.checked)}
                  />
                  Auto-advance (skip &ldquo;Got it&rdquo; confirmation)
                </label>
              )}
            </div>

            {!isWalkthrough ? (
              <div
                className="aspect-video bg-black rounded-xl overflow-hidden relative flex items-center justify-center"
                style={{ border: '1px solid var(--border)' }}
              >
                {activeChapter?.video_url ? (
                  isYouTubeUrl(activeChapter.video_url) ? (
                    <iframe
                      title={activeChapter.title || 'Course video'}
                      src={getYouTubeEmbedUrl(activeChapter.video_url)}
                      className="absolute inset-0 w-full h-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                      allowFullScreen
                      referrerPolicy="strict-origin-when-cross-origin"
                    />
                  ) : (
                    <video controls className="w-full h-full object-contain" src={activeChapter.video_url}>
                      Your browser does not support the video tag.
                    </video>
                  )
                ) : (
                  <div className="text-center text-xs" style={{ color: 'var(--secondary)' }}>
                    <Video className="w-12 h-12 mx-auto mb-2 opacity-50" />
                    <p>No video URL attached to this chapter.</p>
                  </div>
                )}
              </div>
            ) : (
              <div className="w-full max-w-full overflow-hidden flex flex-col items-center">
                <ChessboardView
                  position={fen}
                  boardOrientation={boardOrientation}
                  onPieceDrop={handlePieceDrop}
                  lastMove={lastMove}
                  customSquareStyles={boardKeyStyles}
                  isDraggable={studyMode === 'trainer' && trainerPhase === 'recall' && !chapterComplete}
                />

                <div className="mt-3 flex items-center justify-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setBoardOrientation((prev) => (prev === 'white' ? 'black' : 'white'))}
                    className="btn text-xs"
                    title="Flip Board Perspective"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Flip</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleResetChapter}
                    className="btn text-xs"
                  >
                    Reset
                  </button>

                  {studyMode === 'read' && (
                    <>
                      <button
                        type="button"
                        onClick={handleReadPrev}
                        disabled={plyCursor <= 0}
                        className="btn text-xs"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span>Prev</span>
                      </button>
                      <span className="text-xs font-mono px-2" style={{ color: 'var(--secondary)' }}>
                        {readProgressLabel}
                      </span>
                      <button
                        type="button"
                        onClick={handleReadNext}
                        disabled={plyCursor >= history.length}
                        className="btn primary text-xs"
                      >
                        <span>Next</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}

            {!isWalkthrough && !chapterComplete && (
              <button
                type="button"
                onClick={handleMarkVideoComplete}
                className="btn primary w-full text-xs"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Mark Chapter as Watched &amp; Continue</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            )}

            {isWalkthrough &&
              studyMode === 'trainer' &&
              trainerPhase === 'awaiting_confirm' &&
              !chapterComplete && (
                <button
                  type="button"
                  onClick={handleGotIt}
                  className="btn primary w-full text-xs"
                >
                  <span>Got it — let me try</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              )}

            {feedback && isWalkthrough && studyMode === 'trainer' && (
              <div
                role="status"
                className="notice !mb-0 text-xs flex items-start gap-2.5"
                style={
                  feedback.type === 'error'
                    ? {
                        background: 'rgba(185, 28, 28, 0.1)',
                        border: '1px solid rgba(185, 28, 28, 0.25)',
                        color: 'color-mix(in srgb, #dc2626 80%, var(--text))',
                      }
                    : { color: 'var(--text)' }
                }
              >
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--primary)' }} />
                ) : feedback.type === 'error' ? (
                  <HelpCircle className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <Brain className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--primary)' }} />
                )}
                <p className="leading-relaxed" style={{ color: 'inherit' }}>{feedback.message}</p>
              </div>
            )}

            {chapterComplete && (
              <div className="notice !mb-0 flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="tile">
                    <Award className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold" style={{ color: 'var(--text)' }}>Chapter Complete</h4>
                    <p className="text-xs">
                      {!isWalkthrough
                        ? 'Marked as watched.'
                        : studyMode === 'trainer'
                          ? 'All moves trained for this chapter.'
                          : 'You finished reading this chapter.'}
                    </p>
                  </div>
                </div>
                {!isLastChapter ? (
                  <button
                    type="button"
                    onClick={handleNextChapter}
                    className="btn primary text-xs shrink-0"
                  >
                    <span>Next Chapter</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                ) : (
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveChapterIndex(0);
                        setShowCompletionModal(false);
                      }}
                      className="btn primary text-xs"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Review Course</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/courses')}
                      className="btn text-xs"
                    >
                      Back to Courses
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <aside className="lg:col-span-4 space-y-3 order-3">
          <div className="card card-body space-y-4 min-h-[280px]">
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--secondary)' }}>
                Chapter overview
              </h3>
              <p className="text-sm leading-relaxed whitespace-pre-line" style={{ color: 'var(--text)' }}>
                {activeChapter?.description?.trim() ||
                  'No chapter description yet. Coaches can add one in the course builder.'}
              </p>
            </div>

            {isWalkthrough && (
              <>
                <div className="pt-4 space-y-2" style={{ borderTop: '1px solid var(--border)' }}>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--secondary)' }}>
                      {studyMode === 'trainer' ? 'This move' : 'Position note'}
                    </h3>
                    {moveDescription?.isKey && (
                      <span
                        className="pill inline-flex items-center gap-1 text-[11px]"
                        style={{ background: 'rgba(217, 119, 6, 0.14)', color: 'color-mix(in srgb, #d97706 80%, var(--text))' }}
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>Key Moment</span>
                      </span>
                    )}
                  </div>
                  <p
                    className="text-sm leading-relaxed"
                    style={{
                      color: moveDescription?.isKey
                        ? 'color-mix(in srgb, #d97706 80%, var(--text))'
                        : 'var(--text)',
                      fontWeight: moveDescription?.isKey ? 600 : 400,
                    }}
                  >
                    {moveDescription?.text || 'Follow the line on the board.'}
                  </p>
                  {studyMode === 'read' && (
                    <p className="text-xs font-mono pt-1">
                      {readProgressLabel} · arrow keys supported
                    </p>
                  )}
                  {studyMode === 'trainer' && history.length > 0 && (
                    <p className="text-xs font-mono pt-1">
                      Ply {Math.min(plyCursor + 1, history.length)} of {history.length}
                      {trainerPhase === 'recall' ? ' · your move' : ''}
                      {trainerPhase === 'awaiting_confirm' ? ' · confirm to continue' : ''}
                    </p>
                  )}
                </div>

                {studyMode === 'trainer' &&
                  trainerPhase === 'awaiting_confirm' &&
                  isKeyMoment &&
                  currentAnnotation?.keyMove && (
                    <div
                      className="rounded-xl px-3 py-2 text-xs font-medium"
                      style={{
                        background: 'rgba(217, 119, 6, 0.12)',
                        border: '1px solid rgba(217, 119, 6, 0.25)',
                        color: 'color-mix(in srgb, #d97706 80%, var(--text))',
                      }}
                    >
                      Key move: <span className="font-mono font-bold">{currentAnnotation.keyMove}</span>
                    </div>
                  )}
              </>
            )}
          </div>
        </aside>
      </div>

      {showCompletionModal && (
        <div className="overlay" onClick={() => setShowCompletionModal(false)}>
          <section
            className="dialog card card-body text-center space-y-4"
            role="dialog"
            aria-modal="true"
            aria-label="Course Completed"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="tile mx-auto !w-12 !h-12">
              <Award className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg flex items-center justify-center gap-1.5">
                <span>Course Completed!</span>
                <Sparkles className="w-5 h-5" style={{ color: 'var(--primary)' }} />
              </h2>
              <p className="text-xs mt-1.5 leading-relaxed">
                You&apos;ve completed all chapters of <strong style={{ color: 'var(--text)' }}>{course.title}</strong>. Would you like to review the course again or return to your courses?
              </p>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setActiveChapterIndex(0);
                  setShowCompletionModal(false);
                }}
                className="btn primary w-full sm:w-auto text-xs"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Review Course (From Ch. 1)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowCompletionModal(false);
                  navigate('/courses');
                }}
                className="btn w-full sm:w-auto text-xs"
              >
                Back to Courses
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
