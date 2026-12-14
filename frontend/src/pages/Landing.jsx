import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ArrowRight, Target, Activity, Users, RefreshCw } from 'lucide-react';

const POSITION = [
  'r.bq.rk.',
  'ppp..ppp',
  '..np.n..',
  '..b.p...',
  '..B.P...',
  '..NP.N..',
  'PPP..PPP',
  'R.BQ.RK.',
].join('');

const PIECES = { r: '♜', n: '♞', b: '♝', q: '♛', k: '♚', p: '♟' };
const PIECE_NAMES = { r: 'rook', n: 'knight', b: 'bishop', q: 'queen', k: 'king', p: 'pawn' };

function BoardPiece({ piece }) {
  const [failed, setFailed] = useState(false);
  const isWhite = piece === piece.toUpperCase();
  const kind = piece.toLowerCase();

  if (failed) {
    return (
      <span aria-hidden="true" className={isWhite ? 'white-piece' : 'black-piece'}>
        {PIECES[kind]}
      </span>
    );
  }

  return (
    <img
      className="pointer-events-none absolute inset-0 size-full object-contain"
      src={`https://images.chesscomfiles.com/chess-themes/pieces/neo/150/${isWhite ? 'w' : 'b'}${kind}.png`}
      alt=""
      draggable={false}
      onError={() => setFailed(true)}
    />
  );
}

export function StudyBoard({ flip = false, move = 0, onMove }) {
  const [selected, setSelected] = useState('');
  const cells = POSITION.split('');
  if (move % 2 === 1) {
    cells[42] = '.';
    cells[25] = 'N';
  }

  return (
    <div className="board" aria-label="Chessboard">
      {Array.from({ length: 64 }, (_, i) => {
        const j = flip ? 63 - i : i;
        const p = cells[j];
        const square = 'abcdefgh'[j % 8] + (8 - Math.floor(j / 8));
        const isDark = (i + Math.floor(i / 8)) % 2 === 1;
        const isMarked = ['c3', 'b5', selected].includes(square);
        const pieceDesc =
          p === '.'
            ? ''
            : `, ${p === p.toUpperCase() ? 'white' : 'black'} ${PIECE_NAMES[p.toLowerCase()]}`;

        return (
          <button
            type="button"
            key={i}
            aria-label={`${square}${pieceDesc}`}
            aria-pressed={selected === square}
            tabIndex={onMove ? 0 : -1}
            className={`${isDark ? 'dark-square' : 'light-square'} ${isMarked ? 'marked' : ''}`}
            onClick={() => {
              if (selected && selected !== square) {
                onMove?.(square);
                setSelected('');
              } else {
                setSelected(square);
              }
            }}
          >
            {p !== '.' && <BoardPiece key={p} piece={p} />}
            {i % 8 === 0 && <small className="rank z-1">{square[1]}</small>}
            {i >= 56 && <small className="file z-1">{square[0]}</small>}
          </button>
        );
      })}
    </div>
  );
}

export default function Landing() {
  const { user } = useAuth();
  const [move, setMove] = useState(0);
  const [flip, setFlip] = useState(false);

  const features = [
    {
      title: 'Train with intention',
      desc: 'Make good moves second nature with MoveTrainer spaced repetition.',
      icon: Target,
      to: '/courses',
    },
    {
      title: 'Understand your games',
      desc: 'Go beyond the result with local Stockfish 18 NNUE evaluations and EPL.',
      icon: Activity,
      to: '/analysis',
    },
    {
      title: 'Learn with a coach',
      desc: 'Study open repertoires or apply for 1-on-1 mentorship with FIDE trainers.',
      icon: Users,
      to: '/marketplace',
    },
  ];

  const popularCourses = [
    {
      title: 'Mastering the Sicilian Defense: Open Variations',
      author: 'GM Magnus Carlsen',
      level: '1300–2400 Elo',
      chapters: 2,
      side: 'Black',
      rating: 4.9,
      piece: '♞',
    },
    {
      title: 'Rook & Pawn Endgames: Lucena & Philidor',
      author: 'GM Magnus Carlsen',
      level: '1200–2200 Elo',
      chapters: 1,
      side: 'White',
      rating: 4.8,
      piece: '♜',
    },
    {
      title: 'The Italian Game: Giuoco Piano & Evans Gambit',
      author: 'GM Magnus Carlsen',
      level: '1000–2000 Elo',
      chapters: 1,
      side: 'White',
      rating: 4.9,
      piece: '♔',
    },
  ];

  const featuredCoaches = [
    {
      id: 'coach-magnus-uuid',
      name: 'Magnus Carlsen',
      title: 'GM',
      elo: '2850 FIDE',
      specialty: 'Openings & Endgames',
      note: 'FIDE Senior Trainer · Open enrollment courses',
    },
    {
      id: 'coach-magnus-uuid',
      name: 'Sofia Marin',
      title: 'IM',
      elo: '2450 FIDE',
      specialty: 'Classical Repertoires',
      note: 'Structured opening preparation & game review',
    },
    {
      id: 'coach-magnus-uuid',
      name: 'Daniel Reyes',
      title: 'GM',
      elo: '2618 FIDE',
      specialty: 'Tactics & Calculation',
      note: 'Practical middlegame calculation & motifs',
    },
  ];

  return (
    <div>
      <section className="hero wrap">
        <div className="hero-copy">
          <div className="eyebrow">
            <span className="dot" />
            <span>THE CHESS STUDY ROOM</span>
          </div>

          <h1>
            Think deeper.
            <br />
            <em>Play better.</em>
          </h1>

          <p>
            A quieter place to get better at chess. Build lasting opening knowledge with MoveTrainer spaced repetition, analyze with Stockfish 18 NNUE, and learn from verified coaches.
          </p>

          <div className="flex gap-3 flex-wrap">
            {user ? (
              <Link to="/dashboard" className="btn primary">
                <span>Open learning dashboard</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link to="/signup" className="btn primary">
                  <span>Start learning</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link to="/marketplace" className="btn">
                  Explore courses
                </Link>
              </>
            )}
          </div>

          <div className="hero-note">
            <span className="mini-pieces">♘ ♜ ♔</span>
            <span>Free open access · Stockfish 18 NNUE · Built for thoughtful practice</span>
          </div>
        </div>

        <div className="board-stage">
          <div className="stage-top">
            <span>
              <i />
              POSITION OF THE DAY
            </span>
            <span>01 / 08</span>
          </div>

          <div className="stage-board">
            <StudyBoard move={move} flip={flip} onMove={() => setMove((m) => m + 1)} />
          </div>

          <div className="stage-bottom">
            <div>
              <strong>Italian Game</strong>
              <span>Classical development · White to move</span>
            </div>
            <button
              type="button"
              className="icon"
              title="Flip board"
              aria-label="Flip board"
              onClick={() => setFlip((f) => !f)}
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      <section className="feature-band">
        <div className="wrap grid-3">
          {features.map((feat) => {
            const Icon = feat.icon;
            return (
              <Link key={feat.title} to={feat.to} className="feature">
                <span className="tile">
                  <Icon className="w-5 h-5" />
                </span>
                <div>
                  <h3>{feat.title}</h3>
                  <p>{feat.desc}</p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="wrap section">
        <div className="section-head">
          <div>
            <div className="eyebrow">THE COURSE LIBRARY</div>
            <h2>Find your next edge.</h2>
          </div>
          <Link to="/marketplace" className="btn">
            View all courses →
          </Link>
        </div>

        <div className="grid-3">
          {popularCourses.map((c, i) => (
            <article className="card course" key={c.title}>
              <Link to="/marketplace" className={`cover cover-${i} w-full`} aria-label={`Open ${c.title}`}>
                <div className="cover-grid" />
                <span>{c.piece}</span>
                <small>CHESSLOGS / {c.side.toUpperCase()} REPERTOIRE</small>
              </Link>
              <div className="card-body">
                <div className="flex justify-between items-center gap-2 mb-2">
                  <span className="pill">{c.level}</span>
                  <span className="text-xs font-semibold" style={{ color: 'var(--secondary)' }}>
                    ★ {c.rating}
                  </span>
                </div>
                <h3>
                  <Link to="/marketplace">{c.title}</Link>
                </h3>
                <p>with {c.author}</p>
                <div className="meta">
                  <span>{c.chapters} chapters</span>
                  <Link to="/marketplace">Start free →</Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="wrap section">
        <div className="section-head">
          <div>
            <div className="eyebrow">COACH SPOTLIGHT</div>
            <h2>Study with an expert.</h2>
          </div>
          <Link to="/marketplace" className="btn">
            Meet the coaches →
          </Link>
        </div>

        <div className="grid-3">
          {featuredCoaches.map((coach) => (
            <article className="card card-body" key={coach.name}>
              <div className="avatar">
                {coach.name
                  .split(' ')
                  .map((w) => w[0])
                  .join('')}
              </div>
              <h3>
                {coach.name} <span className="pill">{coach.title}</span>
              </h3>
              <p>
                {coach.elo} · {coach.specialty}
              </p>
              <div className="meta">
                <span>{coach.note}</span>
                <Link to={`/coaches/${coach.id}`}>View profile →</Link>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="wrap section">
        <div className="card callout">
          <div className="eyebrow">YOUR NEXT MOVE</div>
          <h2>Make time for better chess.</h2>
          <p>
            Create your account today, sync your games, and start studying with MoveTrainer spaced repetition and Stockfish 18 NNUE.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link to={user ? '/dashboard' : '/signup'} className="btn primary">
              {user ? 'Go to dashboard' : 'Start learning'}
            </Link>
            <Link to="/marketplace" className="btn">
              Explore catalog
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
