import { useState, useMemo } from 'react';
import { Chess } from 'chess.js';
import {
  X,
  Upload,
  Scissors,
  MessageSquare,
  Star,
  StarOff,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  CheckCircle2,
  Layers,
} from 'lucide-react';

function parsePgn(pgnText) {
  try {
    const chess = new Chess();
    chess.loadPgn(pgnText.trim());
    const verbose = chess.history({ verbose: true });
    if (!verbose.length) return { moves: [], error: 'No moves found in PGN.' };

    const moves = [];
    const replay = new Chess();
    for (let i = 0; i < verbose.length; i++) {
      const m = verbose[i];
      replay.move(m);
      moves.push({
        ply: i + 1,
        san: m.san,
        from: m.from,
        to: m.to,
        color: m.color,
        promotion: m.promotion || undefined,
        moveNumber: Math.ceil((i + 1) / 2),
        fenAfter: replay.fen(),
        isKeyMove: false,
        comment: '',
      });
    }

    const headers = chess.header();
    return { moves, headers, error: null };
  } catch (err) {
    return { moves: [], headers: {}, error: err?.message || 'Invalid PGN.' };
  }
}

function buildChapterPgn(allMoves, fromPly, toPly) {
  const setup = new Chess();
  for (let i = 0; i < fromPly - 1; i++) {
    const m = allMoves[i];
    const played = setup.move({
      from: m.from,
      to: m.to,
      promotion: m.promotion || 'q',
    });
    if (!played) {
      throw new Error(`Could not reach start of chapter at ply ${fromPly} (failed on ${m.san}).`);
    }
  }

  const chapter = new Chess(setup.fen());
  const subset = allMoves.slice(fromPly - 1, toPly);
  for (const m of subset) {
    const played = chapter.move({
      from: m.from,
      to: m.to,
      promotion: m.promotion || 'q',
    });
    if (!played) {
      throw new Error(`Could not build chapter PGN: illegal move ${m.san}.`);
    }
  }

  let pgn = chapter.pgn().trim();
  if (pgn && !/\s(1-0|0-1|1\/2-1\/2|\*)$/.test(pgn)) {
    pgn = `${pgn} *`;
  }
  return pgn || '*';
}

function MoveChip({ move, isKeyMove, onClick, isChapterStart, isChapterEnd }) {
  const label =
    move.color === 'w'
      ? `${move.moveNumber}. ${move.san}`
      : move.san;

  return (
    <button
      type="button"
      onClick={onClick}
      title={isKeyMove ? 'Key move – click to toggle' : 'Click to toggle key move'}
      className={`
        relative inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono transition-all border
        ${isKeyMove
          ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/40'
          : 'bg-[var(--raised)] text-[var(--text)] border-[var(--border)] hover:border-[var(--primary)]'}
        ${isChapterStart ? 'ml-3 border-l-2 border-l-[var(--primary)]' : ''}
      `}
    >
      {isKeyMove && <Star className="w-2.5 h-2.5 text-amber-500 shrink-0" />}
      {label}
    </button>
  );
}

export default function PgnImportWizard({ onConfirm, onClose }) {
  const [pgnInput, setPgnInput] = useState('');
  const [parseError, setParseError] = useState('');
  const [step, setStep] = useState('input');

  const [allMoves, setAllMoves] = useState([]);
  const [pgnHeaders, setPgnHeaders] = useState({});
  const [splitPoints, setSplitPoints] = useState([1]);
  const [annotations, setAnnotations] = useState({});
  const [chapterMeta, setChapterMeta] = useState({});
  const [expandedChapter, setExpandedChapter] = useState(0);
  const [confirmError, setConfirmError] = useState('');

  const handleParse = () => {
    setParseError('');
    const { moves, headers, error } = parsePgn(pgnInput);
    if (error || !moves.length) {
      setParseError(error || 'No moves found.');
      return;
    }
    setAllMoves(moves);
    setPgnHeaders(headers || {});
    setSplitPoints([1]);
    setAnnotations({});

    const defaultTitle =
      headers?.White && headers?.Black
        ? `${headers.White} vs ${headers.Black}`
        : 'Chapter 1';
    setChapterMeta({ 0: { title: defaultTitle, description: '' } });
    setStep('divide');
  };

  const orderedSplits = useMemo(
    () => [...new Set([1, ...splitPoints])].sort((a, b) => a - b),
    [splitPoints]
  );

  const chapters = useMemo(() => {
    return orderedSplits.map((startPly, i) => ({
      startPly,
      endPly: orderedSplits[i + 1] ? orderedSplits[i + 1] - 1 : allMoves.length,
    }));
  }, [orderedSplits, allMoves.length]);

  const toggleSplitAt = (ply) => {
    if (ply === 1) return;
    setSplitPoints((prev) =>
      prev.includes(ply) ? prev.filter((p) => p !== ply) : [...prev, ply]
    );
  };

  const toggleKeyMove = (ply) => {
    setAnnotations((prev) => ({
      ...prev,
      [ply]: { ...prev[ply], isKeyMove: !prev[ply]?.isKeyMove },
    }));
  };

  const setMoveComment = (ply, comment) => {
    setAnnotations((prev) => ({
      ...prev,
      [ply]: { ...prev[ply], comment },
    }));
  };

  const setChapterTitle = (idx, title) => {
    setChapterMeta((prev) => ({ ...prev, [idx]: { ...prev[idx], title } }));
  };

  const setChapterDesc = (idx, description) => {
    setChapterMeta((prev) => ({ ...prev, [idx]: { ...prev[idx], description } }));
  };

  const handleConfirm = () => {
    setConfirmError('');
    try {
      const result = chapters.map((ch, idx) => {
        const meta = chapterMeta[idx] || {};
        const chMoves = allMoves.slice(ch.startPly - 1, ch.endPly);

        const chAnnotations = chMoves
          .filter((m) => annotations[m.ply]?.isKeyMove)
          .map((m) => ({
            ply: m.ply - ch.startPly + 1,
            keyMove: m.san,
            comment: annotations[m.ply]?.comment?.trim() || '',
          }));

        const pgn = buildChapterPgn(allMoves, ch.startPly, ch.endPly);

        return {
          title: meta.title?.trim() || `Chapter ${idx + 1}`,
          description: meta.description?.trim() || '',
          video_url: '',
          pgn,
          annotations: chAnnotations,
        };
      });

      onConfirm(result);
    } catch (err) {
      setConfirmError(err?.message || 'Failed to build chapter PGNs from the import.');
    }
  };

  return (
    <div className="overlay" onClick={onClose}>
      <div
        className="dialog card flex flex-col max-h-[92vh]"
        style={{ width: 'min(100%, 896px)' }}
        role="dialog"
        aria-modal="true"
        aria-label="PGN Game Import Wizard"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border)] shrink-0 gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="tile border border-[var(--border)]">
              <Upload className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-[var(--text)]">PGN Game Import Wizard</h2>
              <p className="text-[11px] text-[var(--secondary)] truncate">
                Import a game, divide it into chapters, and annotate key moves
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 ml-auto mr-2">
            {['input', 'divide', 'annotate'].map((s, i) => (
              <div key={s} className="flex items-center gap-1">
                <div
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold transition-all ${
                    step === s
                      ? 'bg-[var(--primary)] text-[var(--on)]'
                      : ['divide', 'annotate'].indexOf(s) <=
                        ['divide', 'annotate'].indexOf(step)
                      ? 'bg-[var(--subtle)] text-[var(--primary)] border border-[var(--primary)]'
                      : 'bg-[var(--surface)] text-[var(--secondary)] border border-[var(--border)]'
                  }`}
                >
                  {i + 1}
                </div>
                {i < 2 && <div className="w-4 h-px bg-[var(--border)]" />}
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="icon text-[var(--secondary)] hover:text-[var(--text)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 px-6 py-5 space-y-5">
          {step === 'input' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-bold text-[var(--text)] mb-1">Paste PGN</h3>
                <p className="text-xs text-[var(--secondary)]">
                  Paste the full PGN of the game you want to turn into a course. You can
                  export from Chess.com, Lichess, or any database.
                </p>
              </div>
              <textarea
                rows={12}
                value={pgnInput}
                onChange={(e) => { setPgnInput(e.target.value); setParseError(''); }}
                placeholder={`[Event "Example"]\n[White "Player1"]\n[Black "Player2"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d4 exd4 *`}
                className="field w-full text-xs font-mono resize-y"
                spellCheck={false}
              />
              {parseError && (
                <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{parseError}</span>
                </div>
              )}
            </div>
          )}

          {step === 'divide' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-bold text-[var(--text)] mb-1">
                  Divide Game into Chapters
                </h3>
                <p className="text-xs text-[var(--secondary)]">
                  Click a move to set it as the <strong className="text-[var(--primary)]">start of a new chapter</strong>.
                  Click again to remove that split. Chapter boundaries are highlighted.
                </p>
              </div>

              <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-4 flex flex-wrap gap-1.5 max-h-64 overflow-y-auto">
                {allMoves.map((move) => {
                  const isSplit = orderedSplits.includes(move.ply) && move.ply !== 1;
                  const isFirst = move.ply === 1;
                  return (
                    <button
                      key={move.ply}
                      type="button"
                      onClick={() => toggleSplitAt(move.ply)}
                      title={
                        isFirst
                          ? 'First chapter always starts here'
                          : isSplit
                          ? 'Chapter starts here — click to remove split'
                          : 'Click to start a new chapter here'
                      }
                      className={`
                        inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono transition-all border
                        ${isFirst
                          ? 'bg-[var(--subtle)] text-[var(--primary)] border-[var(--primary)] cursor-default font-semibold'
                          : isSplit
                          ? 'bg-[var(--subtle)] text-[var(--primary)] border-[var(--primary)] font-semibold'
                          : 'bg-[var(--raised)] text-[var(--text)] border-[var(--border)] hover:border-[var(--primary)]'}
                      `}
                    >
                      {isSplit && <Scissors className="w-2.5 h-2.5 text-[var(--primary)] shrink-0" />}
                      {move.color === 'w' ? `${move.moveNumber}. ${move.san}` : move.san}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-bold text-[var(--secondary)] uppercase tracking-wider">
                  Chapter Preview ({chapters.length} chapters)
                </h4>
                <div className="space-y-1.5">
                  {chapters.map((ch, i) => (
                    <div
                      key={i}
                      className="flex items-center gap-2 p-2.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs"
                    >
                      <span className="pill text-[10px] font-mono text-[var(--primary)] border border-[var(--border)] shrink-0">
                        Ch {i + 1}
                      </span>
                      <span className="text-[var(--text)] font-mono">
                        Plies {ch.startPly}–{ch.endPly}
                      </span>
                      <span className="text-[var(--secondary)]">•</span>
                      <span className="text-[var(--secondary)]">
                        {ch.endPly - ch.startPly + 1} moves
                      </span>
                      <span className="text-[var(--secondary)] ml-auto font-mono text-[10px]">
                        {allMoves[ch.startPly - 1]?.color === 'w'
                          ? `${allMoves[ch.startPly - 1].moveNumber}.`
                          : `${allMoves[ch.startPly - 1]?.moveNumber}...`}{' '}
                        {allMoves[ch.startPly - 1]?.san}
                        {' → '}
                        {allMoves[ch.endPly - 1]?.san}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 'annotate' && (
            <div className="space-y-3">
              <div>
                <h3 className="text-sm font-bold text-[var(--text)] mb-1">
                  Annotate Chapters &amp; Key Moves
                </h3>
                <p className="text-xs text-[var(--secondary)]">
                  Set a title and description for each chapter. Click the{' '}
                  <Star className="inline w-3 h-3 text-amber-500" /> next to any move
                  to mark it as a <strong className="text-amber-600 dark:text-amber-400">key move</strong>{' '}
                  students must play, then add coaching commentary.
                </p>
              </div>

              {chapters.map((ch, chIdx) => {
                const meta = chapterMeta[chIdx] || {};
                const chMoves = allMoves.slice(ch.startPly - 1, ch.endPly);
                const keyMoveCount = chMoves.filter((m) => annotations[m.ply]?.isKeyMove).length;
                const isExpanded = expandedChapter === chIdx;

                return (
                  <div
                    key={chIdx}
                    className="card bg-[var(--surface)] overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedChapter(isExpanded ? -1 : chIdx)}
                      className="w-full flex items-center justify-between px-4 py-3 hover:bg-[var(--raised)] transition-colors text-left gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="pill text-[10px] font-mono font-bold text-[var(--primary)] border border-[var(--border)] shrink-0">
                          Ch {chIdx + 1}
                        </span>
                        <span className="text-sm font-semibold text-[var(--text)] truncate">
                          {meta.title || `Chapter ${chIdx + 1}`}
                        </span>
                        {keyMoveCount > 0 && (
                          <span className="pill inline-flex items-center gap-1 text-[10px] font-mono text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/25 shrink-0">
                            <Star className="w-2.5 h-2.5" />
                            {keyMoveCount} key
                          </span>
                        )}
                        <span className="text-[10px] text-[var(--secondary)] font-mono shrink-0">
                          {chMoves.length} moves
                        </span>
                      </div>
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4 text-[var(--secondary)] shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-[var(--secondary)] shrink-0" />
                      )}
                    </button>

                    {isExpanded && (
                      <div className="px-4 pb-4 space-y-4 border-t border-[var(--border)] bg-[var(--raised)]">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4">
                          <div className="space-y-1">
                            <label className="block text-[11px] font-semibold uppercase text-[var(--secondary)]">
                              Chapter Title
                            </label>
                            <input
                              type="text"
                              value={meta.title || ''}
                              onChange={(e) => setChapterTitle(chIdx, e.target.value)}
                              placeholder={`Chapter ${chIdx + 1}: Opening Theme`}
                              className="field w-full text-xs py-1.5 min-h-[38px]"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="block text-[11px] font-semibold uppercase text-[var(--secondary)]">
                              Chapter Description (optional)
                            </label>
                            <input
                              type="text"
                              value={meta.description || ''}
                              onChange={(e) => setChapterDesc(chIdx, e.target.value)}
                              placeholder="What concept does this chapter teach?"
                              className="field w-full text-xs py-1.5 min-h-[38px]"
                            />
                          </div>
                        </div>

                        <div>
                          <h5 className="text-[11px] font-bold uppercase text-[var(--secondary)] mb-2 flex items-center gap-1.5">
                            <Layers className="w-3.5 h-3.5" />
                            Moves in this chapter — click{' '}
                            <Star className="w-3 h-3 text-amber-500 inline" /> to mark as key
                          </h5>
                          <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
                            {chMoves.map((move) => {
                              const anno = annotations[move.ply] || {};
                              return (
                                <div
                                  key={move.ply}
                                  className={`rounded-xl border transition-all ${
                                    anno.isKeyMove
                                      ? 'border-amber-500/40 bg-amber-500/5'
                                      : 'border-[var(--border)] bg-[var(--surface)]'
                                  }`}
                                >
                                  <div className="flex items-center gap-2 px-3 py-2">
                                    <button
                                      type="button"
                                      onClick={() => toggleKeyMove(move.ply)}
                                      title="Toggle key move"
                                      className={`shrink-0 p-1 rounded transition-colors ${
                                        anno.isKeyMove
                                          ? 'text-amber-500 hover:text-amber-400'
                                          : 'text-[var(--secondary)] hover:text-amber-500'
                                      }`}
                                    >
                                      {anno.isKeyMove ? (
                                        <Star className="w-3.5 h-3.5 fill-amber-500" />
                                      ) : (
                                        <StarOff className="w-3.5 h-3.5" />
                                      )}
                                    </button>

                                    <span className="font-mono text-xs font-semibold text-[var(--text)] w-20 shrink-0">
                                      {move.color === 'w'
                                        ? `${move.moveNumber}. ${move.san}`
                                        : `${move.moveNumber}… ${move.san}`}
                                    </span>

                                    <span className="text-[10px] text-[var(--secondary)] font-mono flex-1">
                                      ply {move.ply}
                                    </span>

                                    {anno.isKeyMove && (
                                      <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wide shrink-0">
                                        Key Move
                                      </span>
                                    )}
                                  </div>

                                  {anno.isKeyMove && (
                                    <div className="px-3 pb-2.5 flex items-center gap-2">
                                      <MessageSquare className="w-3.5 h-3.5 text-[var(--secondary)] shrink-0" />
                                      <input
                                        type="text"
                                        value={anno.comment || ''}
                                        onChange={(e) =>
                                          setMoveComment(move.ply, e.target.value)
                                        }
                                        placeholder="Coach commentary shown after student plays this move…"
                                        className="field flex-1 text-[11px] py-1 min-h-[34px]"
                                      />
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-[var(--border)] flex flex-col gap-3 shrink-0">
          {confirmError && (
            <div className="flex items-start gap-2 rounded-xl bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-xs text-rose-500">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{confirmError}</span>
            </div>
          )}
          <div className="flex items-center justify-between gap-3">
            <div className="text-[11px] text-[var(--secondary)]">
              {step === 'divide' && (
                <span>
                  {allMoves.length} moves parsed •{' '}
                  {chapters.length} chapter{chapters.length !== 1 ? 's' : ''}
                </span>
              )}
              {step === 'annotate' && (
                <span>
                  {Object.values(annotations).filter((a) => a.isKeyMove).length} key move
                  {Object.values(annotations).filter((a) => a.isKeyMove).length !== 1 ? 's' : ''} annotated
                </span>
              )}
            </div>

            <div className="flex items-center gap-3">
              {step !== 'input' && (
                <button
                  type="button"
                  onClick={() =>
                    setStep(step === 'annotate' ? 'divide' : 'input')
                  }
                  className="btn text-xs min-h-[38px]"
                >
                  ← Back
                </button>
              )}

              {step === 'input' && (
                <button
                  type="button"
                  onClick={handleParse}
                  disabled={!pgnInput.trim()}
                  className="btn primary text-xs min-h-[38px]"
                >
                  Parse PGN →
                </button>
              )}

              {step === 'divide' && (
                <button
                  type="button"
                  onClick={() => {
                    chapters.forEach((_, i) => {
                      if (!chapterMeta[i]) {
                        setChapterMeta((prev) => ({
                          ...prev,
                          [i]: { title: `Chapter ${i + 1}`, description: '' },
                        }));
                      }
                    });
                    setExpandedChapter(0);
                    setConfirmError('');
                    setStep('annotate');
                  }}
                  className="btn primary text-xs min-h-[38px]"
                >
                  Annotate Moves →
                </button>
              )}

              {step === 'annotate' && (
                <button
                  type="button"
                  onClick={handleConfirm}
                  className="btn primary text-xs min-h-[38px]"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Import {chapters.length} Chapter{chapters.length !== 1 ? 's' : ''} into Course
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
