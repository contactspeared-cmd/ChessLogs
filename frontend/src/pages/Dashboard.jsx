import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getCourses, getGamesForStudent } from '../lib/db';
import { fetchChesscomStats } from '../lib/chesscom';
import { detectOpening, openingFieldsFromDetection } from '../lib/openings';
import OpeningBadge from '../components/OpeningBadge';
import StatisticsPanel from '../components/dashboard/StatisticsPanel';
import {
  Trophy,
  BookOpen,
  Database,
  Crosshair,
  ArrowRight,
  Sparkles,
  Zap,
  GraduationCap,
  ShoppingBag,
  MessageSquare,
  Clock,
  Award,
} from 'lucide-react';

export default function Dashboard() {
  const { profile, isCoach } = useAuth();
  const navigate = useNavigate();

  const [courses, setCourses] = useState([]);
  const [games, setGames] = useState([]);
  const [chessStats, setChessStats] = useState(null);

  useEffect(() => {
    async function loadDashboardData() {
      try {
        const [cData, gData] = await Promise.all([
          getCourses(profile).catch(() => []),
          profile?.id ? getGamesForStudent(profile.id).catch(() => []) : [],
        ]);
        setCourses(cData || []);
        setGames(
          (gData || []).map((game) =>
            game.opening || game.eco || !game.pgn
              ? game
              : { ...game, ...openingFieldsFromDetection(detectOpening(game.pgn)) }
          )
        );

        if (profile?.chesscom_username) {
          const stats = await fetchChesscomStats(profile.chesscom_username);
          setChessStats(stats);
        }
      } catch (err) {}
    }

    loadDashboardData();
  }, [profile]);

  const totalGames = games.length;
  const wins = games.filter((g) => g.result === 'win').length;
  const losses = games.filter((g) => g.result === 'loss').length;
  const draws = games.filter((g) => g.result === 'draw').length;
  const winRate = totalGames > 0 ? Math.round((wins / totalGames) * 100) : 0;

  const reviewedGames = games.filter((g) => g.review);
  const averageAccuracy =
    reviewedGames.length > 0
      ? Math.round(
          reviewedGames.reduce((sum, g) => sum + (Number(g.review.accuracy_white) || 75), 0) /
            reviewedGames.length
        )
      : null;

  const sortedGames = useMemo(() => {
    return [...games].sort((a, b) => new Date(b.played_at || 0) - new Date(a.played_at || 0));
  }, [games]);

  const latestGame = sortedGames[0] || null;

  const myUsername = (profile?.chesscom_username || '').toLowerCase();
  const isMyWhite = myUsername && latestGame?.white_username?.toLowerCase() === myUsername;
  const isMyBlack = myUsername && latestGame?.black_username?.toLowerCase() === myUsername;
  const studentSide = isMyWhite ? 'White' : isMyBlack ? 'Black' : null;

  return (
    <div className="space-y-8">
      {isCoach && (
        <div className="notice flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-2.5 text-sm font-medium" style={{ color: 'var(--text)' }}>
            <GraduationCap className="w-4 h-4 shrink-0" style={{ color: 'var(--primary)' }} />
            <span>
              You are a certified coach. This is your personal student learning portal.
            </span>
          </div>
          <Link to="/coach" className="btn primary text-xs">
            <span>Switch to Coaching Mode</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}

      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="page-heading !mb-0">
          <div className="eyebrow">
            <span className="dot" />
            <span>YOUR STUDY ROOM</span>
            {profile?.chesscom_username && (
              <span className="font-mono text-xs normal-case tracking-normal" style={{ color: 'var(--secondary)' }}>
                · @{profile.chesscom_username}
              </span>
            )}
          </div>
          <h1>Welcome back, {profile?.display_name || 'Champion'}.</h1>
          <p className="max-w-xl">
            Strengthen your memory with MoveTrainer spaced repetition, evaluate your moves with Stockfish 18 NNUE, and explore the curriculum catalog.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link to="/marketplace" className="btn primary text-xs">
            <ShoppingBag className="w-4 h-4" />
            <span>Browse Marketplace</span>
          </Link>
          <Link to="/analysis" className="btn text-xs">
            <Crosshair className="w-4 h-4" style={{ color: 'var(--primary)' }} />
            <span>Analysis Board</span>
          </Link>
          {isCoach && (
            <Link to="/messages" className="btn text-xs">
              <MessageSquare className="w-4 h-4" style={{ color: 'var(--primary)' }} />
              <span>Messages</span>
            </Link>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <article className="card card-body space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--secondary)' }}>
            <span>Chess.com Rating</span>
            <Trophy className="w-4 h-4" style={{ color: 'var(--primary)' }} />
          </div>
          <div className="text-2xl font-bold" style={{ color: 'var(--text)' }}>
            {chessStats?.chess_rapid?.last?.rating || profile?.current_elo || '1200'} Elo
          </div>
          <p className="text-xs">
            {chessStats?.chess_rapid?.best?.rating ? `Peak: ${chessStats.chess_rapid.best.rating}` : 'Rapid Rating'}
          </p>
        </article>

        <article className="card card-body space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--secondary)' }}>
            <span>Synced Matches</span>
            <Database className="w-4 h-4" style={{ color: 'var(--primary)' }} />
          </div>
          <div className="text-2xl font-bold" style={{ color: 'var(--text)' }}>{totalGames}</div>
          <p className="text-xs font-medium" style={{ color: 'var(--primary)' }}>
            {winRate}% Win Rate ({wins}W / {losses}L / {draws}D)
          </p>
        </article>

        <article className="card card-body space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--secondary)' }}>
            <span>Engine Accuracy</span>
            <Zap className="w-4 h-4" style={{ color: 'var(--primary)' }} />
          </div>
          <div className="text-2xl font-bold" style={{ color: 'var(--text)' }}>
            {averageAccuracy ? `${averageAccuracy}%` : '—'}
          </div>
          <p className="text-xs">Stockfish 18 NNUE Review</p>
        </article>

        <article className="card card-body space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--secondary)' }}>
            <span>Active Courses</span>
            <BookOpen className="w-4 h-4" style={{ color: 'var(--primary)' }} />
          </div>
          <div className="text-2xl font-bold" style={{ color: 'var(--text)' }}>{courses.length}</div>
          <p className="text-xs font-medium" style={{ color: 'var(--primary)' }}>
            MoveTrainer Enrolled
          </p>
        </article>
      </div>

      <section className="card card-body space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4" style={{ borderBottom: '1px solid var(--border)' }}>
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="eyebrow text-xs">LATEST MATCH REVIEW</span>
              {latestGame?.played_at && (
                <span className="text-xs flex items-center gap-1 font-mono" style={{ color: 'var(--secondary)' }}>
                  <Clock className="w-3.5 h-3.5" />
                  {new Date(latestGame.played_at).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                </span>
              )}
            </div>
            <h2 className="flex items-center gap-2">
              <Crosshair className="w-5 h-5" style={{ color: 'var(--primary)' }} />
              <span>Review Your Last Game</span>
            </h2>
            <p className="text-sm">
              Deep engine analysis and tactical move classifications powered by Stockfish 18 NNUE.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {latestGame && (
              <button
                onClick={() => navigate(`/analysis?gameId=${latestGame.id}`)}
                className="btn primary text-xs"
              >
                <Sparkles className="w-4 h-4" />
                <span>{latestGame.review ? 'View Last Game Analysis' : 'Start Instant Game Review'}</span>
              </button>
            )}
            <Link to="/games" className="btn text-xs">
              <span>All Matches</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {latestGame ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-7 space-y-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="pill uppercase font-mono">
                  {latestGame.time_class || 'Standard'}
                </span>
                {latestGame.result && (
                  <span
                    className="pill uppercase"
                    style={
                      latestGame.result === 'win'
                        ? { background: 'var(--subtle)', color: 'var(--primary)' }
                        : latestGame.result === 'loss'
                        ? { background: 'rgba(185, 28, 28, 0.12)', color: 'color-mix(in srgb, #dc2626 80%, var(--text))' }
                        : { background: 'var(--surface)', color: 'var(--secondary)' }
                    }
                  >
                    {latestGame.result === 'win'
                      ? 'Victory'
                      : latestGame.result === 'loss'
                      ? 'Defeat'
                      : 'Draw'}
                  </span>
                )}
                {studentSide && (
                  <span className="text-xs" style={{ color: 'var(--secondary)' }}>
                    You played as <strong style={{ color: 'var(--text)' }}>{studentSide}</strong>
                  </span>
                )}
              </div>

              <div
                className="p-4 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
              >
                <div className="space-y-1">
                  <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--secondary)' }}>
                    White Player
                  </div>
                  <div className="font-semibold text-sm flex items-center gap-2" style={{ color: 'var(--text)' }}>
                    <span className="w-2.5 h-2.5 rounded-full bg-white border border-neutral-400 inline-block shrink-0" />
                    <span>{latestGame.white_username || 'White'}</span>
                    <span className="text-xs font-mono" style={{ color: 'var(--secondary)' }}>
                      ({latestGame.white_rating || '—'})
                    </span>
                  </div>
                </div>

                <div className="text-center px-2 font-bold text-xs uppercase tracking-widest hidden sm:block" style={{ color: 'var(--secondary)' }}>
                  vs
                </div>

                <div className="space-y-1 sm:text-right">
                  <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--secondary)' }}>
                    Black Player
                  </div>
                  <div className="font-semibold text-sm flex items-center sm:justify-end gap-2" style={{ color: 'var(--text)' }}>
                    <span className="w-2.5 h-2.5 rounded-full bg-neutral-900 border border-neutral-500 inline-block shrink-0" />
                    <span>{latestGame.black_username || 'Black'}</span>
                    <span className="text-xs font-mono" style={{ color: 'var(--secondary)' }}>
                      ({latestGame.black_rating || '—'})
                    </span>
                  </div>
                </div>
              </div>

              {(latestGame.opening || latestGame.eco) && (
                <div className="flex items-center gap-2">
                  <OpeningBadge
                    eco={latestGame.eco}
                    opening={latestGame.opening}
                    variation={latestGame.variation}
                  />
                </div>
              )}
            </div>

            <div
              className="lg:col-span-5 rounded-xl p-5 space-y-3.5"
              style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
            >
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--secondary)' }}>
                <span className="flex items-center gap-1.5">
                  <Award className="w-4 h-4" style={{ color: 'var(--primary)' }} />
                  <span>Evaluation Status</span>
                </span>
                <span className="font-mono text-[11px]">Stockfish 18</span>
              </div>

              {latestGame.review ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="card card-body !p-3">
                      <div className="text-[11px] font-semibold uppercase" style={{ color: 'var(--secondary)' }}>
                        White Acc
                      </div>
                      <div className="text-xl font-bold font-mono" style={{ color: 'var(--primary)' }}>
                        {latestGame.review.accuracy_white ?? '—'}%
                      </div>
                    </div>
                    <div className="card card-body !p-3">
                      <div className="text-[11px] font-semibold uppercase" style={{ color: 'var(--secondary)' }}>
                        Black Acc
                      </div>
                      <div className="text-xl font-bold font-mono" style={{ color: 'var(--text)' }}>
                        {latestGame.review.accuracy_black ?? '—'}%
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={() => navigate(`/analysis?gameId=${latestGame.id}`)}
                    className="btn w-full text-xs"
                  >
                    <span>Inspect Move-by-Move Analysis</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <div className="space-y-3 text-center py-2">
                  <p className="text-xs leading-relaxed">
                    This match has not been reviewed yet. Run Stockfish 18 NNUE to evaluate every move and discover your inaccuracies, blunders, and brilliant moves.
                  </p>
                  <button
                    onClick={() => navigate(`/analysis?gameId=${latestGame.id}`)}
                    className="btn primary w-full text-xs"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>Run Fast Game Review Now</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="empty rounded-xl" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
            <Database className="w-8 h-8" style={{ color: 'var(--secondary)' }} />
            <h3>No matches found in your database</h3>
            <p className="text-xs max-w-md">
              Sync your games from Chess.com or import PGNs to instantly review your last game with deep Stockfish NNUE engine analysis.
            </p>
            <Link to="/games" className="btn primary text-xs">
              <Database className="w-3.5 h-3.5" />
              <span>Go to Games &amp; Sync</span>
            </Link>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-lg">
              <BookOpen className="w-5 h-5" style={{ color: 'var(--primary)' }} />
              <span>Continue learning</span>
            </h2>
            <Link
              to="/courses"
              className="text-xs font-semibold flex items-center gap-1"
              style={{ color: 'var(--primary)' }}
            >
              <span>View all</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {courses.length === 0 ? (
            <div className="card empty">
              <BookOpen className="w-8 h-8" style={{ color: 'var(--secondary)' }} />
              <p className="text-xs">No courses enrolled in your personal study track yet.</p>
              <Link to="/marketplace" className="btn primary text-xs">
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>Explore Course Marketplace</span>
              </Link>
            </div>
          ) : (
            <div className="stack">
              {courses.slice(0, 3).map((course) => {
                const completed = course.progress?.completed_chapter_ids?.length || 0;
                const total = course.chapters?.length || 1;

                return (
                  <article
                    key={course.id}
                    className="card card-body flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5 flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="pill uppercase">
                          {course.trained_side || 'White'}
                        </span>
                        <span className="text-xs font-mono" style={{ color: 'var(--secondary)' }}>
                          {completed} of {total} chapters
                        </span>
                        {course.coach_name && (
                          <span className="pill flex items-center gap-1">
                            <GraduationCap className="w-3 h-3" style={{ color: 'var(--primary)' }} />
                            <span>Coach {course.coach_name}</span>
                          </span>
                        )}
                      </div>
                      <h3 className="truncate">{course.title}</h3>
                      <progress value={completed} max={total} className="!my-1" />
                    </div>

                    <Link to={`/courses/${course.id}`} className="btn text-xs shrink-0">
                      Study Now
                    </Link>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-lg">
              <Sparkles className="w-5 h-5" style={{ color: 'var(--primary)' }} />
              <span>Recent Game Evaluations</span>
            </h2>
            <Link
              to="/games"
              className="text-xs font-semibold flex items-center gap-1"
              style={{ color: 'var(--primary)' }}
            >
              <span>All Games</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {games.length === 0 ? (
            <div className="card empty">
              <Database className="w-8 h-8" style={{ color: 'var(--secondary)' }} />
              <p className="text-xs">No games synced yet.</p>
              <Link to="/games" className="btn text-xs">
                Sync Chess.com Database
              </Link>
            </div>
          ) : (
            <div className="card card-body !p-3 stack">
              {games.slice(0, 4).map((game) => (
                <button
                  type="button"
                  key={game.id}
                  onClick={() => navigate(`/analysis?gameId=${game.id}`)}
                  className="row"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className="pill uppercase text-[10px]"
                        style={
                          game.result === 'win'
                            ? { background: 'var(--subtle)', color: 'var(--primary)' }
                            : game.result === 'loss'
                            ? { background: 'rgba(185, 28, 28, 0.12)', color: 'color-mix(in srgb, #dc2626 80%, var(--text))' }
                            : undefined
                        }
                      >
                        {game.result}
                      </span>
                      <span className="text-xs font-semibold truncate" style={{ color: 'var(--text)' }}>
                        vs. {game.black_username || 'Opponent'}
                      </span>
                    </div>
                    <div className="text-[11px] flex items-center gap-2" style={{ color: 'var(--secondary)' }}>
                      <span className="capitalize">{game.time_class || 'Rapid'}</span>
                      <span>·</span>
                      <span>{new Date(game.played_at).toLocaleDateString()}</span>
                    </div>
                  </div>

                  {game.review ? (
                    <span className="pill font-mono text-xs">
                      {game.review.accuracy_white}% Acc
                    </span>
                  ) : (
                    <span className="text-xs font-semibold shrink-0" style={{ color: 'var(--primary)' }}>
                      Analyze →
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="pt-2">
        <StatisticsPanel
          role="student"
          games={games}
          courses={courses}
          profile={profile}
          chessStats={chessStats}
        />
      </div>
    </div>
  );
}
