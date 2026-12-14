import { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Chess } from 'chess.js';
import confetti from 'canvas-confetti';
import { useAuth } from '../context/AuthContext';
import ChessboardView from '../components/ChessboardView';
import {
  getCourseById,
  getTrainerProgress,
  saveTrainerProgress,
} from '../lib/db';
import {
  buildCourseCards,
  buildSessionQueue,
  getTrainerStats,
  applyTrainerGrade,
  createInitialSrsState,
  sansEqual,
  TRAINER_GRADES,
  resolveTrainColor,
} from '../lib/moveTrainer';
import {
  ArrowLeft,
  Brain,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Lightbulb,
  Eye,
  ChevronRight,
  Sparkles,
  Target,
  Layers,
  Trophy,
} from 'lucide-react';

const SESSION_LIMIT = 20;
const AUTO_ADVANCE_KEY = 'chesslogs_srs_auto_advance';

export default function MoveTrainer() {
  const { id: courseId } = useParams();
  const { profile } = useAuth();
  const navigate = useNavigate();

  const [course, setCourse] = useState(null);
  const [loading, setLoading] = useState(true);
  const [deckMode, setDeckMode] = useState('auto');
  const [srsMap, setSrsMap] = useState({});

  const [autoAdvance, setAutoAdvance] = useState(() => {
    try {
      const stored = localStorage.getItem(AUTO_ADVANCE_KEY);
      return stored === null ? true : stored === '1';
    } catch {
      return true;
    }
  });

  const [phase, setPhase] = useState('lobby');
  const [queue, setQueue] = useState([]);
  const [queueIndex, setQueueIndex] = useState(0);
  const [chess] = useState(() => new Chess());
  const [fen, setFen] = useState(chess.fen());
  const [lastMove, setLastMove] = useState(null);
  const [arrows, setArrows] = useState([]);
  const [feedback, setFeedback] = useState(null);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [awaitingGrade, setAwaitingGrade] = useState(false);
  const [awaitingConfirm, setAwaitingConfirm] = useState(false);
  const [pendingGrade, setPendingGrade] = useState(null);
  const [sessionStats, setSessionStats] = useState({
    correct: 0,
    wrong: 0,
    reviewed: 0,
  });

  const trainedSide = course?.trained_side || course?.chapters?.[0]?.trained_side || null;

  const cards = useMemo(() => {
    if (!course?.chapters) return [];
    return buildCourseCards(course.chapters, {
      mode: deckMode,
      trainedSide,
    });
  }, [course, deckMode, trainedSide]);

  const deckStats = useMemo(
    () => getTrainerStats(cards, srsMap),
    [cards, srsMap]
  );

  const currentCard = phase === 'training' ? queue[queueIndex] : null;

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const data = await getCourseById(courseId);
        setCourse(data);
        if (profile?.id) {
          const trainer = await getTrainerProgress(courseId, profile.id);
          setSrsMap(trainer?.cards || {});
        }
      } catch (err) {
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [courseId, profile?.id]);

  const persistSrs = useCallback(
    async (nextMap) => {
      setSrsMap(nextMap);
      if (!profile?.id || !courseId) return;
      try {
        await saveTrainerProgress(courseId, profile.id, {
          cards: nextMap,
          lastSessionAt: new Date().toISOString(),
          mode: deckMode,
        });
      } catch (err) {
      }
    },
    [courseId, profile?.id, deckMode]
  );

  const loadCardOntoBoard = useCallback(
    (card) => {
      if (!card) return;
      try {
        chess.load(card.fenBefore);
        setFen(card.fenBefore);
        setLastMove(null);
        setArrows([]);
        setFeedback(null);
        setFailedAttempts(0);
        setRevealed(false);
        setAwaitingGrade(false);
        setAwaitingConfirm(false);
        setPendingGrade(null);
      } catch (err) {
      }
    },
    [chess]
  );

  const startSession = () => {
    if (cards.length === 0) return;
    const nextQueue = buildSessionQueue(cards, srsMap, { limit: SESSION_LIMIT });
    if (nextQueue.length === 0) {
      const practice = [...cards].sort(() => Math.random() - 0.5).slice(0, SESSION_LIMIT);
      setQueue(practice);
    } else {
      setQueue(nextQueue);
    }
    setQueueIndex(0);
    setSessionStats({ correct: 0, wrong: 0, reviewed: 0 });
    setPhase('training');
  };

  useEffect(() => {
    if (phase === 'training' && queue[queueIndex]) {
      loadCardOntoBoard(queue[queueIndex]);
    }
  }, [phase, queue, queueIndex, loadCardOntoBoard]);

  const finishOrAdvance = useCallback(
    (nextMap, didFailFirst) => {
      setSessionStats((prev) => ({
        correct: prev.correct + (didFailFirst ? 0 : 1),
        wrong: prev.wrong + (didFailFirst ? 1 : 0),
        reviewed: prev.reviewed + 1,
      }));
      persistSrs(nextMap);

      const isLast = queueIndex + 1 >= queue.length;
      setTimeout(() => {
        if (isLast) {
          setPhase('summary');
          confetti({
            particleCount: 70,
            spread: 65,
            origin: { y: 0.7 },
            colors: ['#22c55e', '#1ba8c2', '#f0c15c'],
          });
        } else {
          setQueueIndex((i) => i + 1);
        }
      }, 400);
    },
    [queue.length, queueIndex, persistSrs]
  );

  const gradeCurrentCard = useCallback(
    (grade, didFailFirst = false) => {
      if (!currentCard) return;
      const prev = srsMap[currentCard.id] || createInitialSrsState();
      const nextState = applyTrainerGrade(prev, grade);
      const nextMap = { ...srsMap, [currentCard.id]: nextState };
      finishOrAdvance(nextMap, didFailFirst);
    },
    [currentCard, srsMap, finishOrAdvance]
  );

  const playOpponentReply = useCallback(() => {
    if (!currentCard?.replySan) return;
    try {
      const reply = chess.move(currentCard.replySan);
      if (reply) {
        setFen(chess.fen());
        setLastMove({ from: reply.from, to: reply.to });
      }
    } catch {}
  }, [chess, currentCard]);

  const handlePieceDrop = (sourceSquare, targetSquare) => {
    if (!currentCard || awaitingGrade || revealed || phase !== 'training') {
      return false;
    }

    try {
      const moveAttempt = chess.move({
        from: sourceSquare,
        to: targetSquare,
        promotion: 'q',
      });
      if (!moveAttempt) return false;

      const correct = sansEqual(moveAttempt.san, currentCard.keyMove);

      if (correct) {
        setFen(chess.fen());
        setLastMove({ from: sourceSquare, to: targetSquare });
        setArrows([]);
        setFeedback({
          type: 'success',
          message:
            currentCard.comment ||
            `Correct! ${moveAttempt.san} is the booked move.`,
        });
        confetti({
          particleCount: 28,
          spread: 40,
          origin: { y: 0.75 },
          colors: ['#22c55e', '#86efac'],
        });

        setAwaitingGrade(true);
        setTimeout(() => playOpponentReply(), 500);

        const grade =
          failedAttempts === 0 ? TRAINER_GRADES.GOOD : TRAINER_GRADES.HARD;

        if (autoAdvance) {
          setTimeout(() => {
            gradeCurrentCard(grade, failedAttempts > 0);
          }, 1100);
        } else {
          setPendingGrade({ grade, didFailFirst: failedAttempts > 0 });
          setAwaitingConfirm(true);
        }
        return true;
      }

      chess.undo();
      setFen(chess.fen());
      const attempts = failedAttempts + 1;
      setFailedAttempts(attempts);
      setFeedback({
        type: 'error',
        message:
          attempts >= 2
            ? `Still not it. Hint available — or reveal the solution.`
            : `${moveAttempt.san} isn't the move to remember here. Try again.`,
      });
      return false;
    } catch {
      return false;
    }
  };

  const showHint = () => {
    if (!currentCard) return;
    setArrows([[currentCard.from, currentCard.to, '#f0c15c']]);
    setFeedback({
      type: 'hint',
      message: `Hint: look at the ${currentCard.from} → ${currentCard.to} idea.`,
    });
  };

  const revealSolution = () => {
    if (!currentCard || revealed) return;
    try {
      const move = chess.move(currentCard.keyMove);
      if (!move) {
        chess.move({
          from: currentCard.from,
          to: currentCard.to,
          promotion: 'q',
        });
      }
      setFen(chess.fen());
      setLastMove({ from: currentCard.from, to: currentCard.to });
      setArrows([[currentCard.from, currentCard.to, '#ca3431']]);
      setRevealed(true);
      setAwaitingGrade(true);
      setFeedback({
        type: 'reveal',
        message: `Solution: ${currentCard.keyMove}. ${currentCard.comment || 'Commit this to memory for next review.'}`,
      });
    } catch (err) {
    }
  };

  const continueAfterReveal = () => {
    gradeCurrentCard(TRAINER_GRADES.AGAIN, true);
  };

  const confirmAndAdvance = () => {
    if (!pendingGrade) return;
    const { grade, didFailFirst } = pendingGrade;
    setAwaitingConfirm(false);
    setPendingGrade(null);
    gradeCurrentCard(grade, didFailFirst);
  };

  const toggleAutoAdvance = (checked) => {
    setAutoAdvance(checked);
    try {
      localStorage.setItem(AUTO_ADVANCE_KEY, checked ? '1' : '0');
    } catch {}
  };

  if (loading) {
    return (
      <div className="py-32 text-center text-sm font-medium" style={{ color: 'var(--secondary)' }}>
        Loading Move Trainer…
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

  const trainColor = resolveTrainColor(course.chapters || [], trainedSide);
  const trainColorLabel =
    trainColor === 'both' ? 'Both sides' : trainColor === 'w' ? 'White' : 'Black';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate(`/courses/${courseId}`)}
          className="btn ghost text-xs"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Course</span>
        </button>

        <span className="pill inline-flex items-center gap-1.5 font-mono">
          <Brain className="w-3.5 h-3.5" style={{ color: 'var(--primary)' }} />
          <span>Move Trainer</span>
        </span>
      </div>

      {phase === 'lobby' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 card card-body space-y-5">
            <div className="page-heading !mb-0">
              <div className="eyebrow">
                <span className="dot" />
                <span>SPACED REPETITION</span>
              </div>
              <h1 className="!text-2xl sm:!text-3xl">{course.title}</h1>
              <p className="text-sm leading-relaxed">
                Chessable-style spaced repetition: you&apos;re shown a position from this course,
                play the correct move from memory, then review again on a schedule so the line sticks.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <StatPill icon={Layers} label="Cards" value={deckStats.total} />
              <StatPill icon={Target} label="Due" value={deckStats.due} accent="amber" />
              <StatPill icon={Sparkles} label="New" value={deckStats.new} accent="primary" />
              <StatPill icon={Trophy} label="Learned" value={deckStats.learned} accent="primary" />
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--secondary)' }}>
                Deck source
              </p>
              <div className="tabs" role="group" aria-label="Deck source">
                {[
                  { id: 'auto', label: 'Auto (key moves → full line)' },
                  { id: 'annotations', label: 'Coach key moves only' },
                  { id: 'line', label: `Full variation (${trainColorLabel})` },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={deckMode === opt.id}
                    onClick={() => setDeckMode(opt.id)}
                    className="text-xs"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--secondary)' }}>
                Session pacing
              </p>
              <label className="inline-flex items-center gap-2 text-xs cursor-pointer select-none" style={{ color: 'var(--text)' }}>
                <input
                  type="checkbox"
                  checked={autoAdvance}
                  onChange={(e) => toggleAutoAdvance(e.target.checked)}
                />
                Auto-advance after correct moves (skip confirmation)
              </label>
              <p className="text-xs">
                Training side: <strong style={{ color: 'var(--text)' }}>{trainColorLabel}</strong>
                {trainedSide ? ' (from course settings)' : ' (inferred from annotations)'}
              </p>
            </div>

            {cards.length === 0 ? (
              <div className="notice !mb-0 text-xs">
                This course has no PGN walkthrough moves to train yet. Ask your coach to add
                annotated walkthrough chapters, or open a walkthrough course.
              </div>
            ) : (
              <button
                type="button"
                onClick={startSession}
                className="btn primary"
              >
                <Brain className="w-4 h-4" />
                <span>
                  Start Session
                  {deckStats.due + deckStats.new > 0
                    ? ` (${Math.min(SESSION_LIMIT, deckStats.due + deckStats.new)} cards)`
                    : ' (practice)'}
                </span>
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </div>

          <aside className="lg:col-span-4 card card-body space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--secondary)' }}>
              How it works
            </h3>
            <ol className="space-y-2.5 text-xs list-decimal list-inside leading-relaxed" style={{ color: 'var(--secondary)' }}>
              <li>A position from your course appears on the board.</li>
              <li>Play the move you studied — no engine help.</li>
              <li>Correct answers schedule the card further out (spaced repetition).</li>
              <li>Misses come back sooner until the line is solid.</li>
            </ol>
            <button
              type="button"
              onClick={() => navigate(`/courses/${courseId}`)}
              className="btn w-full text-xs mt-2"
            >
              Study chapter walkthrough first
            </button>
          </aside>
        </div>
      )}

      {phase === 'training' && currentCard && (
        <div className="study">
          <div className="card card-body space-y-4 min-w-0">
            <div className="w-full max-w-[520px] mx-auto overflow-hidden flex flex-col items-center">
              <ChessboardView
                position={fen}
                onPieceDrop={handlePieceDrop}
                boardOrientation={currentCard.orientation}
                lastMove={lastMove}
                customArrows={arrows}
                isDraggable={!awaitingGrade && !revealed}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={showHint}
                disabled={revealed || awaitingGrade}
                className="btn text-xs"
              >
                <Lightbulb className="w-3.5 h-3.5" style={{ color: 'color-mix(in srgb, #d97706 80%, var(--text))' }} />
                <span>Hint</span>
              </button>
              <button
                type="button"
                onClick={revealSolution}
                disabled={revealed || awaitingGrade}
                className="btn text-xs"
              >
                <Eye className="w-3.5 h-3.5" style={{ color: 'color-mix(in srgb, #dc2626 80%, var(--text))' }} />
                <span>Reveal</span>
              </button>
              <button
                type="button"
                onClick={() => loadCardOntoBoard(currentCard)}
                disabled={awaitingGrade}
                className="btn text-xs"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>

              {awaitingConfirm && (
                <button
                  type="button"
                  onClick={confirmAndAdvance}
                  className="btn primary text-xs ml-auto"
                >
                  <span>Correct — continue</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}

              {revealed && (
                <button
                  type="button"
                  onClick={continueAfterReveal}
                  className="btn primary text-xs ml-auto"
                >
                  <span>Continue</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <aside className="card card-body space-y-4">
            <div>
              <p className="text-xs font-mono uppercase" style={{ color: 'var(--secondary)' }}>
                Card {queueIndex + 1} / {queue.length} · {currentCard.chapterTitle}
              </p>
              <h2 className="text-lg mt-1">Find the move</h2>
              <progress value={queueIndex} max={queue.length} />
            </div>

            {feedback ? (
              <div
                role="status"
                className="notice !mb-0 text-xs flex items-start gap-2.5"
                style={
                  feedback.type === 'error' || feedback.type === 'reveal'
                    ? {
                        background: 'rgba(185, 28, 28, 0.1)',
                        border: '1px solid rgba(185, 28, 28, 0.25)',
                        color: 'color-mix(in srgb, #dc2626 80%, var(--text))',
                      }
                    : feedback.type === 'hint'
                    ? {
                        background: 'rgba(217, 119, 6, 0.12)',
                        border: '1px solid rgba(217, 119, 6, 0.25)',
                        color: 'color-mix(in srgb, #d97706 80%, var(--text))',
                      }
                    : { color: 'var(--text)' }
                }
              >
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--primary)' }} />
                ) : feedback.type === 'hint' ? (
                  <Lightbulb className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <p className="leading-relaxed" style={{ color: 'inherit' }}>{feedback.message}</p>
              </div>
            ) : (
              <p className="text-xs" role="status">
                Play the booked move on the board to advance.
              </p>
            )}

            <div className="pt-3 space-y-3" style={{ borderTop: '1px solid var(--border)' }}>
              <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--secondary)' }}>
                This session
              </h3>
              <div className="grid grid-cols-3 gap-2 text-center">
                <MiniStat label="Done" value={sessionStats.reviewed} />
                <MiniStat label="Hit" value={sessionStats.correct} tone="primary" />
                <MiniStat label="Miss" value={sessionStats.wrong} tone="danger" />
              </div>
              <button
                type="button"
                onClick={() => setPhase('lobby')}
                className="btn w-full text-xs"
              >
                End session early
              </button>
            </div>
          </aside>
        </div>
      )}

      {phase === 'summary' && (
        <div className="max-w-xl mx-auto card card-body text-center space-y-5">
          <div className="tile mx-auto !w-14 !h-14">
            <Trophy className="w-7 h-7" />
          </div>
          <div>
            <h2>Session complete</h2>
            <p className="text-sm mt-1">
              Spaced repetition updated — due cards will return when you&apos;re ready.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <MiniStat label="Reviewed" value={sessionStats.reviewed} />
            <MiniStat label="Correct" value={sessionStats.correct} tone="primary" />
            <MiniStat label="Missed" value={sessionStats.wrong} tone="danger" />
          </div>
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPhase('lobby')}
              className="btn text-xs"
            >
              Back to lobby
            </button>
            <button
              type="button"
              onClick={startSession}
              className="btn primary text-xs"
            >
              Train again
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function StatPill({ icon: Icon, label, value, accent = 'default' }) {
  const color =
    accent === 'primary'
      ? 'var(--primary)'
      : accent === 'amber'
      ? 'color-mix(in srgb, #d97706 80%, var(--text))'
      : 'var(--text)';

  return (
    <div
      className="rounded-xl p-3 text-center"
      style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
    >
      <Icon className="w-4 h-4 mx-auto mb-1" style={{ color }} />
      <div className="text-lg font-bold font-mono" style={{ color }}>
        {value}
      </div>
      <div className="text-[10px] uppercase tracking-wider font-semibold" style={{ color: 'var(--secondary)' }}>
        {label}
      </div>
    </div>
  );
}

function MiniStat({ label, value, tone = 'default' }) {
  const color =
    tone === 'primary'
      ? 'var(--primary)'
      : tone === 'danger'
      ? 'color-mix(in srgb, #dc2626 80%, var(--text))'
      : 'var(--text)';

  return (
    <div
      className="rounded-xl p-3"
      style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
    >
      <div className="text-lg font-bold font-mono" style={{ color }}>
        {value}
      </div>
      <div className="text-[10px] uppercase font-semibold" style={{ color: 'var(--secondary)' }}>
        {label}
      </div>
    </div>
  );
}
