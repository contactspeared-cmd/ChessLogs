import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useSearchParams, useLocation, useNavigate } from 'react-router-dom';
import { Chess } from 'chess.js';
import { useAuth } from '../context/AuthContext';
import ChessboardView from '../components/ChessboardView';
import EvalBar from '../components/EvalBar';
import MoveClassificationBadge from '../components/MoveClassificationBadge';
import ConfirmDeleteModal from '../components/ConfirmDeleteModal';
import {
  getEngineInstance,
  runFastReview,
} from '../lib/engine';
import { ENGINE_CONFIG } from '../config/engine';
import {
  fetchChesscomAllGames,
  formatChesscomGame,
} from '../lib/chesscom';
import {
  getGameById,
  getGamesForStudent,
  saveGameReview,
  upsertGames,
  replaceSyncedChesscomGames,
  archiveGame,
  unarchiveGame,
} from '../lib/db';
import { detectOpening, openingFieldsFromDetection, findOpeningByMoves } from '../lib/openings';
import OpeningBadge from '../components/OpeningBadge';
import {
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Zap,
  RefreshCw,
  Cpu,
  Award,
  ClipboardPaste,
  Trash2,
  X,
  BookOpen,
  Save,
  Database,
  ArrowRight,
  ExternalLink,
  PlusCircle,
  Clock,
  Flame,
  Calendar,
  AlertTriangle,
  Archive,
} from 'lucide-react';

const GAMES_PER_PAGE = 50;

function uciToSan(fen, uciMove) {
  if (!fen || !uciMove) return uciMove ?? '';
  try {
    const tmp = new Chess(fen);
    const from = uciMove.slice(0, 2);
    const to = uciMove.slice(2, 4);
    const promotion = uciMove.length === 5 ? uciMove[4] : undefined;
    const result = tmp.move({ from, to, ...(promotion && { promotion }) });
    return result?.san ?? uciMove;
  } catch {
    return uciMove;
  }
}

function pvToSan(fen, pvMoves, maxMoves = 6) {
  if (!fen || !pvMoves?.length) return '';
  try {
    const tmp = new Chess(fen);
    let moveNumber = typeof tmp.moveNumber === 'function' ? tmp.moveNumber() : 1;
    let isWhiteTurn = tmp.turn() === 'w';

    const parts = [];
    let pairBuf = [];

    for (const uci of pvMoves.slice(0, maxMoves)) {
      const from = uci.slice(0, 2);
      const to = uci.slice(2, 4);
      const promotion = uci.length === 5 ? uci[4] : undefined;
      const result = tmp.move({ from, to, ...(promotion && { promotion }) });
      if (!result) break;

      if (isWhiteTurn) {
        pairBuf = [`${moveNumber}. ${result.san}`];
      } else {
        if (pairBuf.length) {
          pairBuf.push(result.san);
          parts.push(pairBuf.join(' '));
          pairBuf = [];
          moveNumber++;
        } else {
          parts.push(`${moveNumber}... ${result.san}`);
          moveNumber++;
        }
      }
      isWhiteTurn = !isWhiteTurn;
    }

    if (pairBuf.length) parts.push(pairBuf.join(' '));

    return parts.join(' ');
  } catch {
    return '';
  }
}

export default function Analysis({ initialTab = 'analysis' }) {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const gameIdParam = searchParams.get('gameId');
  const tabParam = searchParams.get('tab');
  const { profile } = useAuth();

  const resolvedInitialTab =
    tabParam === 'games' || tabParam === 'analysis'
      ? tabParam
      : gameIdParam || location.state?.game
      ? 'analysis'
      : initialTab;

  const [activeView, setActiveView] = useState(resolvedInitialTab);

  useEffect(() => {
    if (tabParam === 'games' || tabParam === 'analysis') {
      setActiveView(tabParam);
    } else if (gameIdParam || location.state?.game) {
      setActiveView('analysis');
    } else if (initialTab === 'games' || location.pathname === '/games') {
      setActiveView('games');
    } else {
      setActiveView('analysis');
    }
  }, [tabParam, gameIdParam, location.state?.game, location.pathname, initialTab]);

  // Analysis Board state
  const [chess] = useState(() => new Chess());
  const [fen, setFen] = useState(chess.fen());
  const [history, setHistory] = useState([]);
  const [currentPly, setCurrentPly] = useState(0);
  const [boardOrientation, setBoardOrientation] = useState('white');
  const [lastMove, setLastMove] = useState(null);

  const [isReviewing, setIsReviewing] = useState(false);
  const [reviewProgress, setReviewProgress] = useState(0);
  const [reviewData, setReviewData] = useState(null);
  const isReviewingRef = useRef(false);

  const [deepAnalysisEnabled, setDeepAnalysisEnabled] = useState(false);
  const [deepEngineInfo, setDeepEngineInfo] = useState(null);
  const [isDeepSearching, setIsDeepSearching] = useState(false);

  const [currentGame, setCurrentGame] = useState(null);
  const [liveEval, setLiveEval] = useState({ scoreCp: 0, isMate: false, mateIn: 0 });
  const [arrows, setArrows] = useState([]);

  const [isPasteModalOpen, setIsPasteModalOpen] = useState(false);
  const [pasteInput, setPasteInput] = useState('');
  const [pasteError, setPasteError] = useState('');

  const [liveOpening, setLiveOpening] = useState(null);
  const [isSavingAnalysis, setIsSavingAnalysis] = useState(false);
  const [saveAnalysisFeedback, setSaveAnalysisFeedback] = useState(null);

  // Games Library state
  const [games, setGames] = useState([]);
  const [gamesLoading, setGamesLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncProgress, setSyncProgress] = useState(null);
  const [syncFeedback, setSyncFeedback] = useState(null);

  const [gameFilterMode, setGameFilterMode] = useState('active');
  const [archiveModalGame, setArchiveModalGame] = useState(null);
  const [timeFilter, setTimeFilter] = useState('all');
  const [resultFilter, setResultFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);

  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [pastedPgn, setPastedPgn] = useState('');
  const [importError, setImportError] = useState('');
  const lastSyncedUserRef = useRef(null);

  const runFastReviewForMoves = useCallback(
    async (movesToReview, targetGame) => {
      if (isReviewingRef.current || !movesToReview?.length) return;
      isReviewingRef.current = true;
      setIsReviewing(true);
      setReviewProgress(0);

      try {
        const result = await runFastReview(movesToReview, {
          onProgress: (p) => setReviewProgress(p),
        });

        setReviewData(result);

        const reviewPayload = {
          accuracy_white: result.accuracyWhite,
          accuracy_black: result.accuracyBlack,
          move_classifications: result.moveClassifications,
          summary: result.summary,
        };

        if (
          targetGame?.id &&
          !String(targetGame.id).startsWith('pgn-') &&
          !String(targetGame.id).startsWith('fen-')
        ) {
          await saveGameReview(targetGame.id, reviewPayload);
          setGames((prev) =>
            prev.map((g) =>
              g.id === targetGame.id || g.chesscom_game_id === targetGame.id
                ? { ...g, review: reviewPayload }
                : g
            )
          );
        }
      } catch (err) {
      } finally {
        isReviewingRef.current = false;
        setIsReviewing(false);
      }
    },
    []
  );

  const loadGameIntoAnalysis = useCallback(
    (game, { autoReview = false } = {}) => {
      if (!game) return;
      let augmented = game;
      if (!game.opening && !game.eco && game.pgn) {
        augmented = { ...game, ...openingFieldsFromDetection(detectOpening(game.pgn)) };
      }
      setCurrentGame(augmented);
      setSaveAnalysisFeedback(null);

      const studentUser = (profile?.chesscom_username || '').toLowerCase();
      const blackUser = (game.black_username || '').toLowerCase();
      setBoardOrientation(studentUser && blackUser && studentUser === blackUser ? 'black' : 'white');

      let loadedMoves = [];
      if (game.pgn) {
        try {
          chess.loadPgn(game.pgn);
          loadedMoves = chess.history({ verbose: true });
          setHistory(loadedMoves);
          chess.reset();
          setFen(chess.fen());
          setCurrentPly(0);
          setLastMove(null);
        } catch {
          chess.reset();
          setFen(chess.fen());
          setHistory([]);
          setCurrentPly(0);
          setLastMove(null);
        }
      } else {
        chess.reset();
        setFen(chess.fen());
        setHistory([]);
        setCurrentPly(0);
        setLastMove(null);
      }

      setActiveView('analysis');

      if (game.review) {
        setReviewData({
          accuracyWhite: game.review.accuracy_white,
          accuracyBlack: game.review.accuracy_black,
          moveClassifications: game.review.move_classifications || [],
          summary: game.review.summary || {},
        });
      } else {
        setReviewData(null);
        if (autoReview && loadedMoves.length > 0) {
          runFastReviewForMoves(loadedMoves, augmented);
        }
      }
    },
    [chess, profile?.chesscom_username, runFastReviewForMoves]
  );

  useEffect(() => {
    let cancelled = false;
    async function init() {
      const stateGame = location.state?.game;
      if (stateGame) {
        loadGameIntoAnalysis(stateGame, {
          autoReview: location.state?.autoReview ?? !stateGame.review,
        });
        return;
      }

      if (!gameIdParam) {
        if (!currentGame) {
          chess.reset();
          setFen(chess.fen());
          setHistory([]);
          setCurrentPly(0);
          setReviewData(null);
          setLastMove(null);
          setBoardOrientation('white');
        }
        return;
      }

      try {
        const memGame = games.find(
          (g) => g.id === gameIdParam || g.chesscom_game_id === gameIdParam
        );
        const game = memGame || (await getGameById(gameIdParam));
        if (cancelled) return;
        if (game) {
          loadGameIntoAnalysis(game, { autoReview: !game.review });
        } else {
          chess.reset();
          setFen(chess.fen());
          setHistory([]);
          setCurrentPly(0);
        }
      } catch (err) {}
    }

    init();
    return () => {
      cancelled = true;
    };
  }, [gameIdParam, location.state]);

  // Games Library loading & syncing
  const loadGames = useCallback(async () => {
    if (!profile?.id) {
      setGamesLoading(false);
      return;
    }
    setGamesLoading(true);
    try {
      const data = await getGamesForStudent(profile.id);
      setGames(data || []);
    } catch (err) {
    } finally {
      setGamesLoading(false);
    }
  }, [profile?.id, profile?.chesscom_username]);

  useEffect(() => {
    loadGames();
  }, [loadGames]);

  const handleSyncGames = async () => {
    const username = profile?.chesscom_username;
    if (!username) {
      setSyncFeedback({
        type: 'error',
        text: 'Please link a Chess.com username in your Profile first.',
      });
      return;
    }

    setSyncing(true);
    setSyncFeedback(null);
    setSyncProgress({ completed: 0, total: 0, gameCount: 0 });

    try {
      const rawGames = await fetchChesscomAllGames(username, {
        onProgress: (p) => setSyncProgress(p),
      });

      if (!rawGames || rawGames.length === 0) {
        setSyncFeedback({
          type: 'info',
          text: `No archives found for Chess.com user "${username}".`,
        });
        setSyncing(false);
        setSyncProgress(null);
        return;
      }

      const formatted = rawGames
        .map((g) => formatChesscomGame(g, profile.chesscom_username, profile.id))
        .filter(Boolean);

      setGames(formatted);
      await replaceSyncedChesscomGames(profile.id, formatted);

      setSyncFeedback({
        type: 'success',
        text: `Successfully synced ${formatted.length.toLocaleString()} games from Chess.com!`,
      });
    } catch (err) {
      setSyncFeedback({
        type: 'error',
        text: 'Failed to sync games from Chess.com. Please try again.',
      });
    } finally {
      setSyncing(false);
      setSyncProgress(null);
    }
  };

  useEffect(() => {
    if (
      !gamesLoading &&
      profile?.chesscom_username &&
      lastSyncedUserRef.current !== profile.chesscom_username
    ) {
      lastSyncedUserRef.current = profile.chesscom_username;
      handleSyncGames();
    }
  }, [gamesLoading, profile?.chesscom_username]);

  useEffect(() => {
    setPage(1);
  }, [gameFilterMode, timeFilter, resultFilter, searchQuery, games.length]);

  const activeCount = useMemo(() => games.filter((g) => !g.archived).length, [games]);
  const archivedCount = useMemo(() => games.filter((g) => g.archived).length, [games]);

  const handleUnarchiveGame = async (gameId) => {
    try {
      await unarchiveGame(gameId);
      await loadGames();
    } catch (err) {}
  };

  const handleImportCustomPgn = async (e) => {
    e.preventDefault();
    setImportError('');

    if (!pastedPgn.trim()) {
      setImportError('Please paste a valid PGN.');
      return;
    }

    try {
      const tmpChess = new Chess();
      tmpChess.loadPgn(pastedPgn);

      const header = tmpChess.header();
      const white = header.White || 'White';
      const black = header.Black || 'Black';
      const userIsWhite =
        white.toLowerCase() === (profile?.chesscom_username || '').toLowerCase();

      let result = 'draw';
      if (header.Result === '1-0') result = userIsWhite ? 'win' : 'loss';
      else if (header.Result === '0-1') result = userIsWhite ? 'loss' : 'win';

      const detected = detectOpening(pastedPgn);
      const openingFields = openingFieldsFromDetection(detected);

      const newGame = {
        id: `custom-${Date.now()}`,
        student_id: profile?.id,
        chesscom_game_id: `custom-${Date.now()}`,
        url: null,
        pgn: pastedPgn,
        time_control: header.TimeControl || 'Unknown',
        time_class: 'rapid',
        rated: false,
        white_username: white,
        white_rating: parseInt(header.WhiteElo, 10) || 1500,
        black_username: black,
        black_rating: parseInt(header.BlackElo, 10) || 1500,
        result,
        played_at: header.Date
          ? new Date(header.Date.replace(/\./g, '-')).toISOString()
          : new Date().toISOString(),
        ...openingFields,
      };

      await upsertGames([newGame]);
      setGames((prev) => [newGame, ...prev]);
      setIsImportModalOpen(false);
      setPastedPgn('');
      loadGameIntoAnalysis(newGame, { autoReview: true });
    } catch (err) {
      setImportError('Invalid PGN format. Please verify the game notation.');
    }
  };

  const handleReviewGameClick = (game) => {
    loadGameIntoAnalysis(game, { autoReview: !game.review });
  };

  const filteredGames = useMemo(() => {
    return games.filter((game) => {
      if (gameFilterMode === 'archived') {
        if (!game.archived) return false;
      } else {
        if (game.archived) return false;
      }
      if (timeFilter !== 'all' && game.time_class !== timeFilter) return false;
      if (resultFilter !== 'all' && game.result !== resultFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const opponent =
          (game.white_username || '').toLowerCase() ===
          (profile?.chesscom_username || '').toLowerCase()
            ? (game.black_username || '').toLowerCase()
            : (game.white_username || '').toLowerCase();

        const opening = (game.opening || '').toLowerCase();
        const eco = (game.eco || '').toLowerCase();
        const variation = (game.variation || '').toLowerCase();

        return (
          opponent.includes(q) ||
          opening.includes(q) ||
          eco.includes(q) ||
          variation.includes(q)
        );
      }
      return true;
    });
  }, [games, gameFilterMode, timeFilter, resultFilter, searchQuery, profile?.chesscom_username]);

  const totalPages = Math.max(1, Math.ceil(filteredGames.length / GAMES_PER_PAGE));
  const safePage = Math.min(page, totalPages);

  const pagedGames = useMemo(() => {
    const start = (safePage - 1) * GAMES_PER_PAGE;
    const slice = filteredGames.slice(start, start + GAMES_PER_PAGE);
    return slice.map((game) => {
      if (game.opening || game.eco || !game.pgn) return game;
      return { ...game, ...openingFieldsFromDetection(detectOpening(game.pgn)) };
    });
  }, [filteredGames, safePage]);

  const rangeStart = filteredGames.length === 0 ? 0 : (safePage - 1) * GAMES_PER_PAGE + 1;
  const rangeEnd = Math.min(safePage * GAMES_PER_PAGE, filteredGames.length);

  const getTimeClassIcon = (timeClass) => {
    switch (timeClass) {
      case 'bullet':
        return <Flame className="w-3.5 h-3.5" style={{ color: 'color-mix(in srgb, #dc2626 80%, var(--text))' }} />;
      case 'blitz':
        return <Zap className="w-3.5 h-3.5" style={{ color: 'color-mix(in srgb, #d97706 80%, var(--text))' }} />;
      case 'rapid':
      case 'daily':
      default:
        return <Clock className="w-3.5 h-3.5" style={{ color: 'var(--primary)' }} />;
    }
  };

  // Board navigation & engine hooks
  const goToPly = useCallback(
    (targetPly) => {
      const boundedPly = Math.max(0, Math.min(targetPly, history.length));
      chess.reset();
      let last = null;
      for (let i = 0; i < boundedPly; i++) {
        last = chess.move(history[i]);
      }
      setFen(chess.fen());
      setCurrentPly(boundedPly);
      setLastMove(last ? { from: last.from, to: last.to } : null);
    },
    [chess, history]
  );

  const handlePieceDrop = (sourceSquare, targetSquare, piece) => {
    try {
      const p = chess.get(sourceSquare);
      const pieceStr = typeof piece === 'string' ? piece : piece?.pieceType || '';
      const isWhite = p?.color === 'w' || (pieceStr ? pieceStr.startsWith('w') : false);
      const isBlack = p?.color === 'b' || (pieceStr ? pieceStr.startsWith('b') : false);
      const isPawn = p?.type === 'p' || (pieceStr ? pieceStr.toLowerCase().includes('p') : false);

      const promotion =
        isPawn &&
        ((isWhite && targetSquare[1] === '8') ||
         (isBlack && targetSquare[1] === '1'))
          ? 'q'
          : undefined;

      const move = chess.move({
        from: sourceSquare,
        to: targetSquare,
        promotion,
      });

      if (!move) return false;

      const newHistory = history.slice(0, currentPly);
      newHistory.push(move);
      setHistory(newHistory);
      setCurrentPly(newHistory.length);
      setFen(chess.fen());
      setLastMove({ from: move.from, to: move.to });

      return true;
    } catch {
      return false;
    }
  };

  const handleResetToGame = () => {
    if (!currentGame?.pgn) return;
    try {
      chess.loadPgn(currentGame.pgn);
      const moves = chess.history({ verbose: true });
      setHistory(moves);
      chess.reset();
      setFen(chess.fen());
      setCurrentPly(0);
      setLastMove(null);
      if (currentGame.review) {
        setReviewData({
          accuracyWhite: currentGame.review.accuracy_white,
          accuracyBlack: currentGame.review.accuracy_black,
          moveClassifications: currentGame.review.move_classifications || [],
          summary: currentGame.review.summary || {},
        });
      }
    } catch {}
  };

  const handleNewAnalysis = () => {
    chess.reset();
    setFen(chess.fen());
    setHistory([]);
    setCurrentPly(0);
    setCurrentGame(null);
    setReviewData(null);
    setLastMove(null);
    setDeepEngineInfo(null);
  };

  const handlePasteSubmit = (e) => {
    e.preventDefault();
    setPasteError('');
    const raw = pasteInput.trim();
    if (!raw) return;

    try {
      const testChess = new Chess();
      testChess.load(raw);

      chess.load(raw);
      setFen(chess.fen());
      setHistory([]);
      setCurrentPly(0);
      setCurrentGame({
        id: `fen-${Date.now()}`,
        time_class: 'sandbox',
        white_username: 'White',
        black_username: 'Black',
      });
      setReviewData(null);
      setLastMove(null);
      setIsPasteModalOpen(false);
      setPasteInput('');
      return;
    } catch {}

    try {
      const testChess = new Chess();
      testChess.loadPgn(raw);

      chess.loadPgn(raw);
      const moves = chess.history({ verbose: true });
      const detected = detectOpening(raw);
      const openingFields = openingFieldsFromDetection(detected);

      const pastedGame = {
        id: `pgn-${Date.now()}`,
        time_class: 'custom',
        white_username: testChess.header().White || 'White',
        white_rating: testChess.header().WhiteElo || '—',
        black_username: testChess.header().Black || 'Black',
        black_rating: testChess.header().BlackElo || '—',
        pgn: raw,
        ...openingFields,
      };

      setHistory(moves);
      setCurrentGame(pastedGame);
      chess.reset();
      setFen(chess.fen());
      setCurrentPly(0);
      setReviewData(null);
      setLastMove(null);

      setIsPasteModalOpen(false);
      setPasteInput('');
    } catch {
      setPasteError('Invalid PGN or FEN string. Please check the notation and format.');
    }
  };

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (activeView !== 'analysis') return;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) {
        if (['input', 'textarea'].includes(document.activeElement?.tagName?.toLowerCase())) {
          return;
        }
        e.preventDefault();

        if (e.code === 'ArrowLeft') goToPly(currentPly - 1);
        if (e.code === 'ArrowRight') goToPly(currentPly + 1);
        if (e.code === 'ArrowUp') goToPly(0);
        if (e.code === 'ArrowDown') goToPly(history.length);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeView, currentPly, history.length, goToPly]);

  const handleStartFastReview = () => {
    runFastReviewForMoves(history, currentGame);
  };

  useEffect(() => {
    if (activeView !== 'analysis' || !deepAnalysisEnabled) {
      setDeepEngineInfo(null);
      return;
    }

    let isMounted = true;
    setIsDeepSearching(true);

    const engine = getEngineInstance();
    if (!engine || typeof engine.subscribe !== 'function') {
      setIsDeepSearching(false);
      return;
    }

    const unsub = engine.subscribe((info) => {
      if (!isMounted) return;
      if (info?.depth) {
        setDeepEngineInfo({
          depth: info.depth,
          scoreCp: info.scoreCp || 0,
          isMate: Boolean(info.isMate),
          mateIn: info.mateIn || 0,
          bestMove: info.bestMove,
          pv: info.pv || [],
        });
      }
    });

    engine
      .evaluatePosition(fen, ENGINE_CONFIG.deepAnalysis?.depth || 20)
      .then(() => {
        if (isMounted) setIsDeepSearching(false);
      })
      .catch(() => {
        if (isMounted) setIsDeepSearching(false);
      });

    return () => {
      isMounted = false;
      unsub();
      if (typeof engine.stop === 'function') engine.stop();
    };
  }, [activeView, fen, deepAnalysisEnabled]);

  useEffect(() => {
    if (activeView !== 'analysis' || reviewData?.moveClassifications?.length) return;

    let cancelled = false;
    const engine = getEngineInstance();
    if (!engine || typeof engine.subscribe !== 'function') return;

    const unsub = engine.subscribe((info) => {
      if (cancelled) return;
      if (info && (info.scoreCp !== undefined || info.isMate)) {
        setLiveEval({
          scoreCp: info.scoreCp || 0,
          isMate: Boolean(info.isMate),
          mateIn: info.mateIn || 0,
        });
      }
    });

    engine.evaluatePosition(fen, 10).catch(() => {});

    return () => {
      cancelled = true;
      unsub();
      if (typeof engine.stop === 'function') engine.stop();
    };
  }, [activeView, fen, reviewData]);

  useEffect(() => {
    const newArrows = [];

    const activeClassification = reviewData?.moveClassifications?.find(
      (m) => m.ply === currentPly
    );

    if (activeClassification?.bestMoveUci) {
      const from = activeClassification.bestMoveUci.slice(0, 2);
      const to = activeClassification.bestMoveUci.slice(2, 4);
      newArrows.push([from, to, 'rgba(16, 185, 129, 0.85)']);
    }

    if (deepAnalysisEnabled && deepEngineInfo?.bestMove) {
      const from = deepEngineInfo.bestMove.slice(0, 2);
      const to = deepEngineInfo.bestMove.slice(2, 4);
      newArrows.push([from, to, 'rgba(14, 165, 233, 0.85)']);
    }

    setArrows(newArrows);
  }, [currentPly, reviewData, deepAnalysisEnabled, deepEngineInfo]);

  useEffect(() => {
    if (history.length === 0) {
      setLiveOpening(null);
      return;
    }
    const sans = history.map((m) => m.san);
    const detected = findOpeningByMoves(sans);
    setLiveOpening(detected || null);
  }, [history]);

  const handleSaveAnalysis = async () => {
    if (!reviewData || !currentGame) return;
    setIsSavingAnalysis(true);
    setSaveAnalysisFeedback(null);
    try {
      const pgn = currentGame.pgn || '';
      const gameToSave = {
        student_id: profile?.id,
        white_username: currentGame.white_username || 'White',
        white_rating: currentGame.white_rating || null,
        black_username: currentGame.black_username || 'Black',
        black_rating: currentGame.black_rating || null,
        time_class: currentGame.time_class || 'custom',
        pgn,
        eco: currentGame.eco || null,
        opening: currentGame.opening || null,
        variation: currentGame.variation || null,
        result: currentGame.result || null,
        played_at: currentGame.played_at || null,
        source: 'manual',
        review: {
          accuracy_white: reviewData.accuracyWhite,
          accuracy_black: reviewData.accuracyBlack,
          move_classifications: reviewData.moveClassifications,
          summary: reviewData.summary,
        },
      };
      const saved = await upsertGames([gameToSave]);
      if (saved?.[0]?.id) {
        setCurrentGame((prev) => ({ ...prev, id: saved[0].id }));
      }
      setSaveAnalysisFeedback('saved');
    } catch {
      setSaveAnalysisFeedback('error');
    } finally {
      setIsSavingAnalysis(false);
    }
  };

  const currentClassification = reviewData?.moveClassifications?.find(
    (m) => m.ply === currentPly
  );

  const activeScoreCp =
    currentClassification?.scoreCp !== undefined
      ? currentClassification.scoreCp
      : liveEval.scoreCp;

  const activeIsMate =
    currentClassification?.isMate !== undefined
      ? currentClassification.isMate
      : liveEval.isMate;

  const activeMateIn =
    currentClassification?.mateIn !== undefined
      ? currentClassification.mateIn
      : liveEval.mateIn;

  const bestMoveSan = currentClassification?.bestMoveUci
    ? uciToSan(currentClassification.fenBefore, currentClassification.bestMoveUci)
    : null;

  const pvSan = deepEngineInfo?.pv?.length > 0
    ? pvToSan(fen, deepEngineInfo.pv, 8)
    : '';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4" style={{ borderBottom: '1px solid var(--border)' }}>
        <div className="tabs" role="tablist" aria-label="Workspace view">
          <button
            type="button"
            role="tab"
            aria-selected={activeView === 'analysis'}
            aria-pressed={activeView === 'analysis'}
            onClick={() => setActiveView('analysis')}
            className="inline-flex items-center gap-2 text-xs"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Game Analysis</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeView === 'games'}
            aria-pressed={activeView === 'games'}
            onClick={() => setActiveView('games')}
            className="inline-flex items-center gap-2 text-xs"
          >
            <Database className="w-3.5 h-3.5" />
            <span>Games Library ({games.length.toLocaleString()})</span>
          </button>
        </div>

        {activeView === 'games' ? (
          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={() => setIsImportModalOpen(true)}
              className="btn text-xs"
            >
              <PlusCircle className="w-4 h-4" style={{ color: 'var(--primary)' }} />
              <span>Import PGN</span>
            </button>
            <button
              type="button"
              onClick={handleSyncGames}
              disabled={syncing}
              className="btn primary text-xs"
            >
              <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
              <span>{syncing ? 'Syncing All Games…' : 'Sync Chess.com'}</span>
            </button>
          </div>
        ) : (
          <div className="toolbar !mb-0">
            <button
              type="button"
              onClick={() => setIsPasteModalOpen(true)}
              className="btn text-xs"
              title="Paste Game (PGN or FEN)"
            >
              <ClipboardPaste className="w-4 h-4" style={{ color: 'var(--primary)' }} />
              <span>Paste Game</span>
            </button>

            <button
              type="button"
              onClick={handleNewAnalysis}
              className="btn text-xs"
              title="Reset to fresh board"
            >
              <Trash2 className="w-4 h-4" />
              <span>Fresh Board</span>
            </button>

            {currentGame?.pgn && (
              <button
                type="button"
                onClick={handleResetToGame}
                className="btn text-xs"
                title="Reset board back to original game moves"
              >
                <RefreshCw className="w-4 h-4" style={{ color: 'var(--primary)' }} />
                <span>Reset to Game</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setDeepAnalysisEnabled(!deepAnalysisEnabled)}
              aria-pressed={deepAnalysisEnabled}
              className={`btn text-xs ${deepAnalysisEnabled ? 'active' : ''}`}
            >
              <Cpu className="w-4 h-4" />
              <span>Deep {deepAnalysisEnabled ? 'ON' : 'OFF'}</span>
            </button>

            <button
              type="button"
              onClick={handleStartFastReview}
              disabled={isReviewing || (history.length === 0 && !currentGame?.pgn)}
              className="btn primary text-xs"
            >
              <Sparkles className={`w-4 h-4 ${isReviewing ? 'animate-spin' : ''}`} />
              <span>{isReviewing ? `Reviewing (${reviewProgress}%)...` : 'Run Game Review'}</span>
            </button>
          </div>
        )}
      </div>

      {activeView === 'analysis' ? (
        <div className="space-y-6">
          <div className="page-heading !mb-0">
            <div className="eyebrow">
              <span className="dot" />
              <span>GAME ANALYSIS</span>
              <span className="font-mono text-xs normal-case tracking-normal" style={{ color: 'var(--secondary)' }}>
                · {currentGame?.time_class ? currentGame.time_class.toUpperCase() : 'FRESH BOARD'}
                {currentGame?.played_at
                  ? ` · ${new Date(currentGame.played_at).toLocaleDateString()}`
                  : ' · Stockfish 18 NNUE'}
              </span>
            </div>
            <h1>
              {currentGame
                ? `${currentGame.white_username || 'White'} (${currentGame.white_rating || '—'}) vs. ${currentGame.black_username || 'Black'} (${currentGame.black_rating || '—'})`
                : 'Live Analysis Board'}
            </h1>
            {currentGame?.opening || currentGame?.eco ? (
              <div className="mt-2">
                <OpeningBadge
                  eco={currentGame.eco}
                  opening={currentGame.opening}
                  variation={currentGame.variation}
                />
              </div>
            ) : liveOpening ? (
              <div className="mt-2">
                <OpeningBadge
                  eco={liveOpening.eco}
                  opening={liveOpening.family}
                  variation={liveOpening.variation}
                />
              </div>
            ) : currentGame?.pgn || history.length > 0 ? (
              <p className="text-xs inline-flex items-center gap-1.5 mt-1">
                <BookOpen className="w-3.5 h-3.5" />
                <span>Opening not identified for this position</span>
              </p>
            ) : (
              <p>Make moves on the board, paste a game, or pick one from your Games Library.</p>
            )}
          </div>

          {isReviewing && (
            <div className="card card-body space-y-2">
              <div className="flex items-center justify-between text-xs" style={{ color: 'var(--secondary)' }}>
                <span>Analyzing game with Stockfish 18 NNUE…</span>
                <span className="font-mono font-semibold" style={{ color: 'var(--primary)' }}>
                  {reviewProgress}%
                </span>
              </div>
              <progress value={reviewProgress} max={100} className="!my-0" />
            </div>
          )}

          {reviewData && (
            <div className="card card-body space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
                  <span className="text-[11px] uppercase tracking-wider font-semibold block" style={{ color: 'var(--secondary)' }}>
                    White Accuracy
                  </span>
                  <span className="text-2xl font-bold font-mono" style={{ color: 'var(--primary)' }}>
                    {reviewData.accuracyWhite}%
                  </span>
                </div>
                <div className="p-3.5 rounded-xl" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
                  <span className="text-[11px] uppercase tracking-wider font-semibold block" style={{ color: 'var(--secondary)' }}>
                    Black Accuracy
                  </span>
                  <span className="text-2xl font-bold font-mono" style={{ color: 'var(--primary)' }}>
                    {reviewData.accuracyBlack}%
                  </span>
                </div>
                <div className="p-3.5 rounded-xl" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
                  <span className="text-[11px] uppercase tracking-wider font-semibold block" style={{ color: 'var(--secondary)' }}>
                    Engine Version
                  </span>
                  <span className="text-sm font-semibold truncate block mt-1" style={{ color: 'var(--text)' }}>
                    Stockfish 18 NNUE
                  </span>
                </div>
                <div className="p-3.5 rounded-xl" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
                  <span className="text-[11px] uppercase tracking-wider font-semibold block" style={{ color: 'var(--secondary)' }}>
                    Key Moments
                  </span>
                  <span className="text-sm font-semibold mt-1 flex items-center gap-1.5" style={{ color: 'var(--text)' }}>
                    <Award className="w-4 h-4" style={{ color: 'var(--primary)' }} />
                    <span>
                      {reviewData.moveClassifications.filter((m) =>
                        ['brilliant', 'great', 'miss', 'blunder'].includes(m.classification)
                      ).length}{' '}
                      Critical Moves
                    </span>
                  </span>
                </div>
              </div>

              {(currentGame?.id?.startsWith('pgn-') || currentGame?.id?.startsWith('fen-')) && (
                <div className="flex items-center justify-between pt-3 gap-3 flex-wrap" style={{ borderTop: '1px solid var(--border)' }}>
                  <span className="text-xs" style={{ color: 'var(--secondary)' }}>
                    {saveAnalysisFeedback === 'saved'
                      ? 'Analysis saved — find it in your Games Library.'
                      : saveAnalysisFeedback === 'error'
                      ? 'Failed to save. Please try again.'
                      : 'Save this analysis to your Games Library for future review.'}
                  </span>
                  <button
                    type="button"
                    onClick={handleSaveAnalysis}
                    disabled={isSavingAnalysis || saveAnalysisFeedback === 'saved'}
                    className="btn primary text-xs shrink-0"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>
                      {isSavingAnalysis
                        ? 'Saving...'
                        : saveAnalysisFeedback === 'saved'
                        ? 'Saved to Games'
                        : 'Save Analysis'}
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="study">
            <div className="min-w-0 space-y-3">
              <div className="flex gap-3 items-stretch justify-center">
                <div className="hidden sm:block h-[440px] md:h-[500px]">
                  <EvalBar
                    scoreCp={activeScoreCp}
                    isMate={activeIsMate}
                    mateIn={activeMateIn}
                    orientation={boardOrientation}
                  />
                </div>

                <div className="w-full max-w-[520px]">
                  <ChessboardView
                    position={fen}
                    boardOrientation={boardOrientation}
                    customArrows={arrows}
                    lastMove={lastMove}
                    isDraggable={true}
                    onPieceDrop={handlePieceDrop}
                  />
                </div>
              </div>

              <div className="card card-body !p-2.5 flex items-center justify-between gap-2 max-w-[560px] mx-auto">
                <button
                  type="button"
                  onClick={() => setBoardOrientation(boardOrientation === 'white' ? 'black' : 'white')}
                  className="icon"
                  title="Flip Board"
                  aria-label="Flip Board"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => goToPly(0)}
                    disabled={currentPly === 0}
                    className="icon"
                    title="First Move"
                    aria-label="First Move"
                  >
                    <ChevronLeft className="w-4 h-4 -mr-2" />
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => goToPly(currentPly - 1)}
                    disabled={currentPly === 0}
                    className="icon"
                    title="Previous Move"
                    aria-label="Previous Move"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="px-3 py-1 font-mono text-xs font-semibold" style={{ color: 'var(--text)' }}>
                    {currentPly} / {history.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => goToPly(currentPly + 1)}
                    disabled={currentPly === history.length}
                    className="icon"
                    title="Next Move"
                    aria-label="Next Move"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => goToPly(history.length)}
                    disabled={currentPly === history.length}
                    className="icon"
                    title="Last Move"
                    aria-label="Last Move"
                  >
                    <ChevronRight className="w-4 h-4" />
                    <ChevronRight className="w-4 h-4 -ml-2" />
                  </button>
                </div>

                <div className="text-xs font-mono font-medium pr-2" style={{ color: 'var(--secondary)' }}>
                  {currentPly > 0 ? history[currentPly - 1]?.san : 'Start'}
                </div>
              </div>
            </div>

            <aside className="space-y-4 min-w-0">
              <div className="card card-body space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--secondary)' }}>
                    Move Inspection
                  </span>
                  {currentClassification && (
                    <MoveClassificationBadge
                      classificationId={currentClassification.classification}
                    />
                  )}
                </div>

                {currentPly > 0 ? (
                  <div className="space-y-2.5">
                    <div className="flex items-baseline justify-between">
                      <div className="font-bold text-lg" style={{ color: 'var(--text)' }}>
                        {Math.ceil(currentPly / 2)}.{currentPly % 2 === 1 ? '' : '..'}{' '}
                        <span style={{ color: 'var(--primary)' }}>{history[currentPly - 1]?.san}</span>
                      </div>
                      {currentClassification?.accuracy !== undefined && (
                        <span className="text-xs font-mono" style={{ color: 'var(--secondary)' }}>
                          Accuracy: <strong style={{ color: 'var(--text)' }}>{currentClassification.accuracy}%</strong>
                        </span>
                      )}
                    </div>

                    {bestMoveSan && (
                      <div
                        className="text-xs flex items-center gap-1.5 p-2.5 rounded-lg"
                        style={{ background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--secondary)' }}
                      >
                        <span className="font-semibold" style={{ color: 'var(--primary)' }}>Engine Best Move:</span>
                        <span className="font-mono font-bold" style={{ color: 'var(--text)' }}>
                          {bestMoveSan}
                        </span>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-xs">Initial position before move 1.</p>
                )}

                {deepAnalysisEnabled && (
                  <div className="pt-3 text-xs space-y-1.5" style={{ borderTop: '1px solid var(--border)' }}>
                    <div className="flex items-center justify-between" style={{ color: 'var(--secondary)' }}>
                      <span className="flex items-center gap-1 font-medium">
                        <Zap className="w-3.5 h-3.5" style={{ color: 'var(--primary)' }} />
                        <span>Deep Analysis (Depth 20)</span>
                      </span>
                      {isDeepSearching && <RefreshCw className="w-3 h-3 animate-spin" style={{ color: 'var(--primary)' }} />}
                    </div>
                    {deepEngineInfo ? (
                      <div
                        className="p-2.5 rounded-lg font-mono text-[11px] space-y-1"
                        style={{ background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--text)' }}
                      >
                        <div className="flex justify-between font-semibold">
                          <span>Depth: {deepEngineInfo.depth}</span>
                          <span>
                            Eval:{' '}
                            {deepEngineInfo.isMate
                              ? `Mate in ${deepEngineInfo.mateIn}`
                              : `${(deepEngineInfo.scoreCp / 100).toFixed(2)}`}
                          </span>
                        </div>
                        {pvSan && (
                          <div className="leading-relaxed break-words whitespace-normal" style={{ color: 'var(--secondary)' }}>
                            <span>Line: </span>{pvSan}
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="text-[11px]">Evaluating position...</p>
                    )}
                  </div>
                )}
              </div>

              <div className="card card-body space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider flex items-center justify-between" style={{ color: 'var(--secondary)' }}>
                  <span>Move list</span>
                  <span className="font-mono">{history.length} Plies</span>
                </h3>

                <div className="max-h-[380px] overflow-y-auto space-y-1 pr-1 font-mono text-xs">
                  {history.length === 0 ? (
                    <p className="text-xs font-sans">Play moves on the board to build a line.</p>
                  ) : (
                    Array.from({ length: Math.ceil(history.length / 2) }).map((_, moveNumIdx) => {
                      const whitePly = moveNumIdx * 2 + 1;
                      const blackPly = moveNumIdx * 2 + 2;

                      const whiteMove = history[whitePly - 1];
                      const blackMove = history[blackPly - 1];

                      const whiteReview = reviewData?.moveClassifications?.find((m) => m.ply === whitePly);
                      const blackReview = reviewData?.moveClassifications?.find((m) => m.ply === blackPly);

                      return (
                        <div
                          key={moveNumIdx}
                          className="grid grid-cols-12 gap-1 items-center py-0.5 px-1 rounded-lg"
                        >
                          <span className="col-span-2 font-semibold" style={{ color: 'var(--secondary)' }}>
                            {moveNumIdx + 1}.
                          </span>

                          <button
                            type="button"
                            onClick={() => goToPly(whitePly)}
                            className="col-span-5 text-left px-2 py-1.5 rounded-md transition-colors flex items-center justify-between"
                            style={
                              currentPly === whitePly
                                ? { background: 'var(--subtle)', color: 'var(--primary)', fontWeight: 700 }
                                : { color: 'var(--text)' }
                            }
                          >
                            <span>{whiteMove?.san}</span>
                            {whiteReview && (
                              <span
                                className="text-[10px] font-bold"
                                style={{ color: whiteReview.classificationColor }}
                              >
                                {whiteReview.classificationSymbol}
                              </span>
                            )}
                          </button>

                          {blackMove ? (
                            <button
                              type="button"
                              onClick={() => goToPly(blackPly)}
                              className="col-span-5 text-left px-2 py-1.5 rounded-md transition-colors flex items-center justify-between"
                              style={
                                currentPly === blackPly
                                  ? { background: 'var(--subtle)', color: 'var(--primary)', fontWeight: 700 }
                                  : { color: 'var(--text)' }
                              }
                            >
                              <span>{blackMove.san}</span>
                              {blackReview && (
                                <span
                                  className="text-[10px] font-bold"
                                  style={{ color: blackReview.classificationColor }}
                                >
                                  {blackReview.classificationSymbol}
                                </span>
                              )}
                            </button>
                          ) : (
                            <div className="col-span-5" />
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </aside>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="page-heading !mb-0">
            <div className="eyebrow">
              <span className="dot" />
              <span>YOUR LIBRARY</span>
            </div>
            <h1>Games</h1>
            <p>
              Review positions and find patterns in your play with Stockfish 18 NNUE.
              {games.length > 0 && (
                <span className="font-mono text-xs"> · {games.length.toLocaleString()} games stored</span>
              )}
            </p>
          </div>

          {syncing && syncProgress && (
            <div className="card card-body space-y-2">
              <div className="flex items-center justify-between text-xs" style={{ color: 'var(--secondary)' }}>
                <span>
                  Fetching archives{syncProgress.total > 0 ? ` ${syncProgress.completed}/${syncProgress.total}` : '…'}
                </span>
                <span className="font-mono font-semibold" style={{ color: 'var(--primary)' }}>
                  {syncProgress.gameCount.toLocaleString()} games
                </span>
              </div>
              <progress
                value={syncProgress.total > 0 ? syncProgress.completed : 8}
                max={syncProgress.total > 0 ? syncProgress.total : 100}
                className="!my-0"
              />
            </div>
          )}

          {syncFeedback && (
            <div
              className="notice flex items-center gap-2.5 text-sm"
              style={
                syncFeedback.type === 'error'
                  ? {
                      background: 'rgba(185, 28, 28, 0.1)',
                      border: '1px solid rgba(185, 28, 28, 0.25)',
                      color: 'color-mix(in srgb, #dc2626 80%, var(--text))',
                    }
                  : { color: 'var(--text)' }
              }
              role="status"
            >
              {syncFeedback.type === 'error' ? (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              ) : (
                <Sparkles className="w-4 h-4 shrink-0" style={{ color: 'var(--primary)' }} />
              )}
              <span className="font-medium">{syncFeedback.text}</span>
            </div>
          )}

          <div className="tabs" role="tablist" aria-label="Game archive filter">
            <button
              type="button"
              aria-pressed={gameFilterMode === 'active'}
              onClick={() => setGameFilterMode('active')}
              className="inline-flex items-center gap-2 text-xs"
            >
              <Database className="w-3.5 h-3.5" />
              <span>Active Games ({activeCount.toLocaleString()})</span>
            </button>

            <button
              type="button"
              aria-pressed={gameFilterMode === 'archived'}
              onClick={() => setGameFilterMode('archived')}
              className="inline-flex items-center gap-2 text-xs"
            >
              <Archive className="w-3.5 h-3.5" />
              <span>Archived Games ({archivedCount.toLocaleString()})</span>
            </button>
          </div>

          <div className="toolbar justify-between">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search games"
              placeholder="Search opponent, opening, or ECO..."
              className="field flex-1 min-w-[220px] max-w-sm"
            />

            <div className="flex flex-wrap items-center gap-2">
              <div className="tabs" role="group" aria-label="Time control filter">
                {['all', 'bullet', 'blitz', 'rapid', 'daily'].map((tc) => (
                  <button
                    type="button"
                    key={tc}
                    aria-pressed={timeFilter === tc}
                    onClick={() => setTimeFilter(tc)}
                    className="capitalize text-xs"
                  >
                    {tc}
                  </button>
                ))}
              </div>

              <div className="tabs" role="group" aria-label="Result filter">
                {['all', 'win', 'loss', 'draw'].map((res) => (
                  <button
                    type="button"
                    key={res}
                    aria-pressed={resultFilter === res}
                    onClick={() => setResultFilter(res)}
                    className="capitalize text-xs"
                  >
                    {res}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {gamesLoading ? (
            <div className="py-24 text-center flex flex-col items-center gap-3" style={{ color: 'var(--secondary)' }}>
              <RefreshCw className="w-7 h-7 animate-spin" style={{ color: 'var(--primary)' }} />
              <p className="text-sm font-medium">Loading game database...</p>
            </div>
          ) : filteredGames.length === 0 ? (
            <div className="card empty">
              <Database className="w-10 h-10" style={{ color: 'var(--secondary)' }} />
              <h3>No games found</h3>
              <p className="text-xs max-w-md">
                {!profile?.chesscom_username
                  ? 'Link your Chess.com username in Profile to sync your games.'
                  : games.length === 0
                  ? `No games for @${profile.chesscom_username}. Sync to pull your full Chess.com history, or this account has no games.`
                  : 'No games match your current filters. Clear search/filters or sync again.'}
              </p>
              <div className="flex justify-center gap-2">
                {profile?.chesscom_username ? (
                  <button type="button" onClick={handleSyncGames} className="btn primary text-xs">
                    Sync Now
                  </button>
                ) : (
                  <button type="button" onClick={() => navigate('/profile')} className="btn primary text-xs">
                    Go to Profile
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="card card-body !p-3 stack">
                {pagedGames.map((game) => {
                  const isUserWhite =
                    (game.white_username || '').toLowerCase() ===
                    (profile?.chesscom_username || '').toLowerCase();
                  const opponentName = isUserWhite ? game.black_username : game.white_username;
                  const opponentRating = isUserWhite ? game.black_rating : game.white_rating;
                  const userRating = isUserWhite ? game.white_rating : game.black_rating;

                  return (
                    <div
                      key={game.id || game.chesscom_game_id}
                      className="row game !py-3"
                    >
                      <div className="flex items-center gap-3.5 min-w-0 flex-1">
                        <span
                          className="pill font-mono font-bold shrink-0"
                          style={
                            game.result === 'win'
                              ? { background: 'var(--subtle)', color: 'var(--primary)' }
                              : game.result === 'loss'
                              ? { background: 'rgba(185, 28, 28, 0.12)', color: 'color-mix(in srgb, #dc2626 80%, var(--text))' }
                              : { background: 'var(--surface)', color: 'var(--secondary)' }
                          }
                        >
                          {game.result === 'win' ? 'W' : game.result === 'loss' ? 'L' : 'D'}
                        </span>

                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <strong className="text-sm" style={{ color: 'var(--text)' }}>
                              vs. {opponentName || 'Unknown Opponent'}
                            </strong>
                            <span className="text-xs font-mono" style={{ color: 'var(--secondary)' }}>
                              ({opponentRating || '?'})
                            </span>

                            <span className="pill capitalize inline-flex items-center gap-1">
                              {getTimeClassIcon(game.time_class)}
                              <span>{game.time_class}</span>
                            </span>

                            {game.archived && (
                              <span
                                className="pill inline-flex items-center gap-1"
                                style={{ background: 'rgba(217, 119, 6, 0.12)', color: 'color-mix(in srgb, #d97706 80%, var(--text))' }}
                              >
                                <Archive className="w-3 h-3" />
                                <span>Archived</span>
                              </span>
                            )}

                            {game.review && (
                              <span className="pill font-mono">
                                Acc: {isUserWhite ? game.review.accuracy_white : game.review.accuracy_black}%
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2.5 text-xs flex-wrap" style={{ color: 'var(--secondary)' }}>
                            <span className="flex items-center gap-1.5">
                              <span
                                className={`w-2.5 h-2.5 rounded-full border ${
                                  isUserWhite ? 'bg-white border-neutral-400' : 'bg-neutral-900 border-neutral-500'
                                }`}
                              />
                              <span>Playing {isUserWhite ? 'White' : 'Black'} ({userRating || '?'})</span>
                            </span>

                            <span>·</span>

                            <span className="flex items-center gap-1">
                              <Calendar className="w-3.5 h-3.5" />
                              <span>{new Date(game.played_at).toLocaleDateString()}</span>
                            </span>

                            {(game.opening || game.eco) && (
                              <>
                                <span className="hidden sm:inline">·</span>
                                <OpeningBadge
                                  eco={game.eco}
                                  opening={game.opening}
                                  variation={game.variation}
                                  size="sm"
                                  className="max-w-[16rem]"
                                />
                              </>
                            )}
                          </div>

                          {game.archived && game.archived_reason && (
                            <div className="text-[11px] italic" style={{ color: 'var(--secondary)' }}>
                              Archive reason: &quot;{game.archived_reason}&quot;
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {game.archived ? (
                          <button
                            type="button"
                            onClick={() => handleUnarchiveGame(game.id)}
                            className="btn text-xs"
                            title="Unarchive game"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Unarchive</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setArchiveModalGame(game)}
                            className="icon"
                            title="Archive game"
                            aria-label="Archive game"
                          >
                            <Archive className="w-4 h-4" />
                          </button>
                        )}

                        {game.url && (
                          <a
                            href={game.url}
                            target="_blank"
                            rel="noreferrer"
                            className="icon"
                            title="View on Chess.com"
                            aria-label="View on Chess.com"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </a>
                        )}

                        {game.review && (
                          <div className="hidden md:flex items-center gap-1 text-[11px] font-mono font-semibold">
                            <span className="pill">W {game.review.accuracy_white ?? '—'}%</span>
                            <span className="pill">B {game.review.accuracy_black ?? '—'}%</span>
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => handleReviewGameClick(game)}
                          className="btn text-xs"
                        >
                          <span>{game.review ? 'View Analysis' : 'Review Game'}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="card card-body !py-3 flex flex-col sm:flex-row items-center justify-between gap-3">
                <p className="text-xs">
                  Showing{' '}
                  <strong className="font-mono" style={{ color: 'var(--text)' }}>
                    {rangeStart}–{rangeEnd}
                  </strong>{' '}
                  of{' '}
                  <strong className="font-mono" style={{ color: 'var(--text)' }}>
                    {filteredGames.length.toLocaleString()}
                  </strong>{' '}
                  games · {GAMES_PER_PAGE} per page
                </p>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={safePage <= 1}
                    className="btn text-xs"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    Prev
                  </button>
                  <span className="text-xs font-mono px-2" style={{ color: 'var(--secondary)' }}>
                    Page {safePage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={safePage >= totalPages}
                    className="btn text-xs"
                  >
                    Next
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {isPasteModalOpen && (
        <div
          className="overlay"
          onClick={() => {
            setIsPasteModalOpen(false);
            setPasteError('');
          }}
        >
          <section
            className="dialog card card-body space-y-4"
            role="dialog"
            aria-modal="true"
            aria-label="Paste Game or FEN Position"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-lg">
                <ClipboardPaste className="w-5 h-5" style={{ color: 'var(--primary)' }} />
                <span>Paste Game or FEN Position</span>
              </h2>
              <button
                type="button"
                onClick={() => {
                  setIsPasteModalOpen(false);
                  setPasteError('');
                }}
                className="icon"
                aria-label="Close dialog"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs leading-relaxed">
              Paste standard PGN notation (from Chess.com, Lichess, etc.) or a FEN string.
              For PGN games, ChessLogs will identify the opening and variation automatically.
            </p>

            {pasteError && (
              <div
                className="p-3 rounded-lg text-xs font-medium"
                style={{
                  background: 'rgba(185, 28, 28, 0.1)',
                  border: '1px solid rgba(185, 28, 28, 0.25)',
                  color: 'color-mix(in srgb, #dc2626 80%, var(--text))',
                }}
              >
                {pasteError}
              </div>
            )}

            <form onSubmit={handlePasteSubmit} className="form">
              <textarea
                value={pasteInput}
                onChange={(e) => setPasteInput(e.target.value)}
                placeholder="Paste PGN (e.g. 1. e4 e5 2. Nf3...) or FEN string here"
                rows={6}
                className="field font-mono text-xs"
                autoFocus
              />

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsPasteModalOpen(false);
                    setPasteError('');
                  }}
                  className="btn ghost text-xs"
                >
                  Cancel
                </button>
                <button type="submit" className="btn primary text-xs">
                  Load into Board
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {isImportModalOpen && (
        <div className="overlay" onClick={() => setIsImportModalOpen(false)}>
          <section
            className="dialog card card-body space-y-4"
            role="dialog"
            aria-modal="true"
            aria-label="Import Game PGN"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-lg">
                <PlusCircle className="w-5 h-5" style={{ color: 'var(--primary)' }} />
                <span>Import Game PGN</span>
              </h2>
              <button
                type="button"
                onClick={() => setIsImportModalOpen(false)}
                className="icon"
                aria-label="Close dialog"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs leading-relaxed">
              Paste a PGN to save and open it in analysis. ChessLogs will detect the opening and variation automatically.
            </p>

            <form onSubmit={handleImportCustomPgn} className="form">
              <textarea
                rows={7}
                value={pastedPgn}
                onChange={(e) => setPastedPgn(e.target.value)}
                placeholder="1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5..."
                className="field font-mono text-xs"
                required
              />

              {importError && (
                <div
                  className="p-3 rounded-lg text-xs font-medium"
                  style={{
                    background: 'rgba(185, 28, 28, 0.1)',
                    border: '1px solid rgba(185, 28, 28, 0.25)',
                    color: 'color-mix(in srgb, #dc2626 80%, var(--text))',
                  }}
                >
                  {importError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsImportModalOpen(false)}
                  className="btn ghost text-xs"
                >
                  Cancel
                </button>
                <button type="submit" className="btn primary text-xs">
                  Save &amp; Analyze
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      <ConfirmDeleteModal
        isOpen={!!archiveModalGame}
        onClose={() => setArchiveModalGame(null)}
        title="Archive Saved Game"
        itemType="Saved Game"
        itemName={
          archiveModalGame
            ? `vs. ${(archiveModalGame.white_username || '').toLowerCase() === (profile?.chesscom_username || '').toLowerCase() ? archiveModalGame.black_username : archiveModalGame.white_username} (${archiveModalGame.time_class || 'game'})`
            : ''
        }
        warningDetails="Archiving this game removes it from your active game catalog. It is retained in your archive and can be unarchived at any time, and an audit snapshot is recorded in the platform audit trail."
        onConfirm={async (reason) => {
          if (!archiveModalGame) return;
          await archiveGame(archiveModalGame.id, { reason, user: profile });
          setArchiveModalGame(null);
          await loadGames();
        }}
      />
    </div>
  );
}
