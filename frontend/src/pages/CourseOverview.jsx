import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Chess } from 'chess.js';
import { Check } from 'lucide-react';
import ChessboardView from '../components/ChessboardView';
import { BarList } from '../components/staff/charts';
import { Button, buttonClass, EmptyNote, Field, Initials, inputClass, Notice, Workspace } from '../components/staff/ui';
import { StarInput, StarRating } from '../components/Stars';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { getAllMarketplaceCourses, getCourseById, isStudentEnrolled } from '../lib/db';
import { detectOpening, openingFieldsFromDetection } from '../lib/openings';
import { joinCourse, refreshCatalog, useSharedVersion } from '../lib/sharedStore';
import { formatDate, percent, plural, ratingOf } from '../lib/staffStats';
import { courseStanding } from '../lib/studyPlan';

const CANNOT_RATE = {
  signed_out: 'Sign in and finish a chapter to rate this course.',
  not_enrolled: 'You can rate this course after you join it and finish a chapter.',
  not_started: 'You can rate this course after you finish your first chapter.',
  author: 'You wrote this course, so you cannot rate it.',
};

/** Replays a chapter: how many moves it has and the position it ends on. */
function readChapter(chapter) {
  if (!chapter.pgn) return { ...chapter, moves: 0, fen: null };
  try {
    const chess = new Chess();
    chess.loadPgn(chapter.pgn);
    const opening = openingFieldsFromDetection(detectOpening(chapter.pgn)).opening;
    return { ...chapter, moves: Math.ceil(chess.history().length / 2), fen: chess.fen(), opening };
  } catch {
    return { ...chapter, moves: 0, fen: null };
  }
}

function levelNote(rating, min, max) {
  if (rating == null) return null;
  if (rating < min) return `Above your ${rating}`;
  if (rating > max) return `Below your ${rating}`;
  return `Fits your ${rating}`;
}

function RatingForm({ courseId, mine, onSaved }) {
  const [stars, setStars] = useState(mine?.stars || 0);
  const [comment, setComment] = useState(mine?.comment || '');
  const [state, setState] = useState({});

  const submit = async (e) => {
    e.preventDefault();
    setState({ busy: true });
    try {
      await api.courses.rate(courseId, { stars, comment: comment.trim() });
      await onSaved();
      setState({ saved: true });
    } catch (err) {
      setState({ error: err.message });
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <StarInput value={stars} onChange={setStars} />
      <Field label="Review (optional)">
        <textarea className={inputClass} rows={3} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Who is it good for, and what did you take from it?" />
      </Field>
      {state.error && <Notice tone="bad">{state.error}</Notice>}
      {state.saved && <Notice onClose={() => setState({})}>Your rating was saved.</Notice>}
      <Button type="submit" disabled={!stars || state.busy}>{mine ? 'Update rating' : 'Save rating'}</Button>
    </form>
  );
}

export default function CourseOverview() {
  const { id } = useParams();
  const { profile, isAdmin, loading: loadingSession } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const userId = profile?.id;

  const [course, setCourse] = useState(null);
  const [facts, setFacts] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(0);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState('');
  useSharedVersion();

  const loadFacts = useCallback(() => api.courses.getOverview(id).then((f) => setFacts(f?.rating ? f : null), () => setFacts(null)), [id]);

  useEffect(() => {
    if (loadingSession) return undefined;
    let current = true;
    setLoading(true);
    setSelected(0);
    setError('');
    Promise.all([getCourseById(id, isAdmin ? null : userId), loadFacts(), refreshCatalog()]).then(([found]) => {
      if (!current) return;
      setCourse(found);
      setLoading(false);
    });
    return () => {
      current = false;
    };
  }, [id, userId, isAdmin, loadingSession, loadFacts]);

  const chapters = useMemo(() => (course?.chapters || []).map(readChapter), [course]);

  if (loading) {
    return <Workspace loading />;
  }
  if (!course) {
    return (
      <Workspace>
        <EmptyNote action={<Link to="/marketplace" className={buttonClass()}>Browse courses</Link>}>This course is not available. It may have been removed, or the link is out of date.</EmptyNote>
      </Workspace>
    );
  }

  const standing = courseStanding(course);
  const enrolled = !isAdmin && userId && (isStudentEnrolled(course.id, userId) || standing.step !== 'start');
  const done = new Set(course.progress?.completed_chapter_ids || []);
  const min = course.min_elo || 0;
  const max = course.max_elo || 3000;
  const side = course.trained_side === 'black' ? 'Black' : 'White';
  const author = facts?.author;
  const moves = chapters.reduce((n, ch) => n + ch.moves, 0);
  const openings = [...new Set(chapters.map((ch) => ch.opening?.split(':')[0]).filter(Boolean))];
  const shown = chapters[selected]?.fen ? chapters[selected] : chapters.find((ch) => ch.fen);
  const study = `/courses/${course.id}/study`;
  const canTrain = course.type !== 'video' && moves > 0;

  const related = getAllMarketplaceCourses()
    .filter((c) => c.id !== course.id && c.chapters?.length && ((course.created_by && c.created_by === course.created_by) || c.trained_side === course.trained_side))
    .sort((a, b) => (b.created_by === course.created_by) - (a.created_by === course.created_by) || Math.abs((a.min_elo || 0) - min) - Math.abs((b.min_elo || 0) - min))
    .slice(0, 3);

  const start = async () => {
    if (!userId) {
      navigate('/login', { state: { from: location } });
      return;
    }
    setJoining(true);
    setError('');
    try {
      await joinCourse(profile, course.id);
      navigate(study);
    } catch (err) {
      setError(err.message || 'The course could not be started. Try again.');
      setJoining(false);
    }
  };

  const details = [
    ['Rating range', `${min} to ${max}`, isAdmin ? null : levelNote(ratingOf(profile), min, max)],
    ['You play', side],
    ['Format', course.type === 'video' ? 'Video lessons' : 'Moves on a board'],
    ['Length', plural(chapters.length, 'chapter'), moves ? `${plural(moves, 'move')} to learn` : null],
    ...(facts ? [['Students', facts.students.toLocaleString(), facts.students ? `${percent(facts.finished, facts.students)}% have finished it` : null]] : []),
    ...(openings.length ? [['Covers', openings.slice(0, 3).join(', ')]] : []),
    ...(course.updated_at || course.created_at ? [['Last updated', formatDate(course.updated_at || course.created_at)]] : []),
  ];

  return (
    <Workspace>
      <Link to="/marketplace" className="rounded text-sm text-board-soft underline-offset-4 hover:text-board-ink hover:underline">All courses</Link>

      <div className="mt-4 grid grid-cols-1 gap-10 lg:grid-cols-[1.35fr_1fr] lg:gap-14">
        <div className="min-w-0">
          <h1 className="text-[32px] font-semibold leading-tight [font-stretch:92%] sm:text-[40px]">{course.title}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-[15px] text-board-soft">
            <span>
              By{' '}
              {author ? (
                <Link to={`/coaches/${author.id}`} className="rounded font-semibold text-board-ink underline-offset-4 hover:underline">{author.display_name}</Link>
              ) : (
                <span className="font-semibold text-board-ink">{course.coach_name}</span>
              )}
            </span>
            {facts && <StarRating average={facts.rating.average} count={facts.rating.count} />}
          </div>
          <p className="mt-5 max-w-[65ch] whitespace-pre-line text-base leading-relaxed text-board-soft">{course.description || 'The author has not written a description yet.'}</p>

          {enrolled && standing.finished > 0 && (
            <p className="mt-5 text-[15px]">
              You have finished {standing.finished} of {plural(standing.total, 'chapter')}.
              {standing.next && <span className="text-board-soft"> Next: {standing.next.title}</span>}
            </p>
          )}

          {!isAdmin && (
            <div className="mt-6 flex flex-wrap gap-2">
              {enrolled ? (
                <Link to={study} className={`${buttonClass('primary')} px-5 py-2.5 text-base`}>
                  {{ start: 'Start course', continue: 'Continue course', finish: 'Finish course', done: 'Study again' }[standing.step]}
                </Link>
              ) : (
                <Button variant="primary" className="px-5 py-2.5 text-base" disabled={joining || chapters.length === 0} onClick={start}>
                  {joining ? 'Starting' : userId ? 'Enroll and start' : 'Sign in to start'}
                </Button>
              )}
              {enrolled && canTrain && <Link to={`/courses/${course.id}/train`} className={`${buttonClass()} px-5 py-2.5 text-base`}>Train moves</Link>}
            </div>
          )}
          {error && <div className="mt-4"><Notice tone="bad">{error}</Notice></div>}

          <section aria-labelledby="chapters-title" className="mt-12">
            <h2 id="chapters-title" className="text-xl font-semibold">Chapters</h2>
            {chapters.length === 0 ? (
              <p className="mt-3 text-board-soft">The author has not added chapters yet.</p>
            ) : (
              <ol className="mt-3 divide-y divide-board-line border-y border-board-line">
                {chapters.map((ch, i) => {
                  const content = (
                    <>
                      <span className={`flex h-8 w-8 shrink-0 items-center justify-center text-sm font-semibold ${done.has(ch.id) ? 'bg-board-green text-[#12170d]' : i % 2 ? 'bg-board-line' : 'bg-board-raised'}`}>
                        {done.has(ch.id) ? <Check className="h-4 w-4" aria-label="Finished" /> : i + 1}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-semibold">{ch.title}</span>
                        {ch.description && <span className="mt-0.5 block text-sm text-board-soft">{ch.description}</span>}
                      </span>
                      <span className="shrink-0 text-sm text-board-faint">{ch.moves ? plural(ch.moves, 'move') : ch.video_url ? 'Video' : ''}</span>
                    </>
                  );
                  return (
                    <li key={ch.id || i}>
                      {ch.fen ? (
                        <button
                          type="button"
                          aria-pressed={shown === ch}
                          onClick={() => setSelected(i)}
                          className={`flex w-full items-start gap-4 px-3 py-3.5 text-left hover:bg-board-panel focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-board-buff ${shown === ch ? 'bg-board-panel' : ''}`}
                        >
                          {content}
                        </button>
                      ) : (
                        <div className="flex items-start gap-4 px-3 py-3.5">{content}</div>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </div>

        <aside className="min-w-0 space-y-8">
          {shown && (
            <figure>
              <ChessboardView position={shown.fen} boardOrientation={shown.orientation || course.orientation || 'white'} isDraggable={false} framed={false} />
              <figcaption className="mt-2 text-sm text-board-soft">Where “{shown.title}” ends. Select a chapter to see its position.</figcaption>
            </figure>
          )}
          <dl className="divide-y divide-board-line border-y border-board-line text-[15px]">
            {details.map(([label, value, note]) => (
              <div key={label} className="flex items-baseline justify-between gap-6 py-2.5">
                <dt className="shrink-0 text-board-soft">{label}</dt>
                <dd className="text-right">
                  <span className="font-semibold">{value}</span>
                  {note && <span className="block text-sm text-board-faint">{note}</span>}
                </dd>
              </div>
            ))}
          </dl>
        </aside>
      </div>

      {author && (
        <section aria-labelledby="author-title" className="mt-16 border-t border-board-line pt-10">
          <h2 id="author-title" className="text-xl font-semibold">Who made it</h2>
          <div className="mt-4 flex flex-col gap-5 sm:flex-row sm:items-start">
            <Initials name={author.display_name} src={author.avatar_url} className="h-16 w-16 text-xl" />
            <div className="min-w-0 flex-1">
              <p className="text-lg font-semibold">{author.display_name}</p>
              <p className="text-sm text-board-faint">
                {[author.elo_rating && `Rated ${author.elo_rating}`, ...author.credentials.map((c) => `${c.credential_type} (${c.issuer})`)].filter(Boolean).join(', ') || 'Coach on ChessLogs'}
              </p>
              {author.bio && <p className="mt-3 max-w-[65ch] text-[15px] leading-relaxed text-board-soft">{author.bio}</p>}
            </div>
            <Link to={`/coaches/${author.id}`} className={buttonClass()}>View coach</Link>
          </div>
        </section>
      )}

      {facts && (
        <section aria-labelledby="ratings-title" className="mt-16 border-t border-board-line pt-10">
          <h2 id="ratings-title" className="text-xl font-semibold">Ratings and reviews</h2>
          <div className="mt-5 grid grid-cols-1 gap-10 lg:grid-cols-[1fr_1.6fr]">
            <div className="min-w-0 space-y-8">
              {facts.rating.count > 0 && (
                <div>
                  <StarRating average={facts.rating.average} count={facts.rating.count} className="mb-4" />
                  <BarList title="All ratings" items={facts.rating.breakdown.map((b) => ({ key: b.stars, label: plural(b.stars, 'star'), value: b.count }))} valueLabel="Ratings" />
                </div>
              )}
              {facts.rating_block ? (
                CANNOT_RATE[facts.rating_block] && <p className="text-[15px] text-board-soft">{CANNOT_RATE[facts.rating_block]}</p>
              ) : (
                <RatingForm key={facts.mine ? 'mine' : 'new'} courseId={course.id} mine={facts.mine} onSaved={loadFacts} />
              )}
            </div>
            <div className="min-w-0">
              {facts.reviews.length === 0 ? (
                <p className="text-[15px] text-board-soft">No written reviews yet.</p>
              ) : (
                <ul className="divide-y divide-board-line border-y border-board-line">
                  {facts.reviews.map((r) => (
                    <li key={r.id} className="py-4">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                        <span className="font-semibold">{r.mine ? 'You' : r.name}</span>
                        <span className="text-sm text-board-faint">{r.stars} of 5, {formatDate(r.date)}</span>
                      </div>
                      <p className="mt-1 whitespace-pre-line break-words text-[15px] text-board-soft">{r.comment}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      )}

      {related.length > 0 && (
        <section aria-labelledby="related-title" className="mt-16 border-t border-board-line pt-10">
          <h2 id="related-title" className="text-xl font-semibold">Similar courses</h2>
          <ul className="mt-4 divide-y divide-board-line border-y border-board-line">
            {related.map((c) => (
              <li key={c.id}>
                <Link to={`/courses/${c.id}`} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-2 py-4 hover:bg-board-panel focus:outline-none focus-visible:ring-2 focus-visible:ring-board-buff">
                  <span className="font-semibold">{c.title}</span>
                  <span className="text-sm text-board-soft">By {c.coach_name}, rated {c.min_elo || 0} to {c.max_elo || 3000}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Workspace>
  );
}
