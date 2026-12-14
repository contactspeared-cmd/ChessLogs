import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check } from 'lucide-react';
import { getAllMarketplaceCourses } from '../../lib/db';
import { joinCourse, refreshCatalog, useSharedVersion } from '../../lib/sharedStore';
import { buildStudyPlan } from '../../lib/studyPlan';
import { buttonClass } from '../staff/ui';

const FOCUS = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-board-buff';
const primary = `shrink-0 ${buttonClass('primary')}`;
const secondary = `shrink-0 ${buttonClass()}`;

const VERB = { start: 'Start', continue: 'Continue', finish: 'Finish' };
const REASON = {
  finish: 'One chapter left. Finish this before opening anything new.',
  continue: 'You are partway through this one.',
  start: 'You have joined this course but not opened it yet.',
};

const chapters = (n) => `${n} ${n === 1 ? 'chapter' : 'chapters'}`;

/** One square per chapter, filled when it is finished. */
function ChapterSquares({ standing }) {
  const label = `${standing.finished} of ${chapters(standing.total)} finished`;
  if (standing.total > 16) return <span className="text-sm text-board-soft">{label}</span>;
  return (
    <span className="flex items-center gap-2.5">
      <span className="flex gap-0.5" aria-hidden="true">
        {Array.from({ length: standing.total }, (_, i) => (
          <span key={i} className={`h-3 w-3 ${i < standing.finished ? 'bg-board-green' : 'bg-board-line'}`} />
        ))}
      </span>
      <span className="text-sm text-board-soft">{label}</span>
    </span>
  );
}

function Group({ title, hint, wide = false, highlight = false, children }) {
  return (
    <div className={wide ? 'lg:col-span-2' : undefined}>
      <div className={highlight ? 'rounded-md border border-board-green/60 bg-board-ground p-4 sm:p-5' : undefined}>
        <h3 className={`text-base font-semibold ${highlight ? 'text-board-green' : 'text-board-ink'}`}>{title}</h3>
        <p className="text-sm text-board-soft">{hint}</p>
        <ul className="mt-2 divide-y divide-board-line">{children}</ul>
      </div>
    </div>
  );
}

function CourseRow({ standing }) {
  const { course, step, next } = standing;
  return (
    <li className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0 space-y-1">
        <div className="line-clamp-2 text-[15px] text-board-ink">{course.title}</div>
        <div className="truncate text-sm text-board-soft">Next: {next.title}</div>
        {step !== 'start' && <ChapterSquares standing={standing} />}
      </div>
      <Link to={`/courses/${course.id}`} aria-label={`${VERB[step]} ${course.title}`} className={secondary}>
        {VERB[step]}
      </Link>
    </li>
  );
}

export default function StudyPlan({ profile, courses, loading }) {
  const navigate = useNavigate();
  const [joining, setJoining] = useState(null);
  const [error, setError] = useState('');
  useSharedVersion();
  useEffect(() => {
    refreshCatalog();
  }, []);

  const plan = buildStudyPlan(courses, getAllMarketplaceCourses(), profile);
  const { first, done, suggestions, rating } = plan;
  const others = (step) => plan[step].filter((s) => s !== first);

  const groupsAbove = ['finish', 'continue', 'start'].filter((step) => others(step).length > 0).length;

  const join = async (course) => {
    setJoining(course.id);
    setError('');
    try {
      await joinCourse(profile, course.id);
      navigate(`/courses/${course.id}`);
    } catch (err) {
      setError(err.message || 'The course could not be started. Try again.');
      setJoining(null);
    }
  };

  const suggestionReason = ({ course, fits }) => {
    const range = `Rated ${course.min_elo || 0} to ${course.max_elo || 3000}`;
    if (fits) return `${range}, which fits your ${rating}`;
    return rating == null ? `${range}, a good first course` : range;
  };

  return (
    <section aria-labelledby="plan-title" className="rounded-lg border border-board-line bg-board-panel p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="plan-title" className="text-lg font-semibold text-board-ink">What to study</h2>
        <Link to="/courses" className={`rounded text-sm text-board-soft underline-offset-4 hover:text-board-ink hover:underline ${FOCUS}`}>
          All my courses
        </Link>
      </div>

      {loading ? (
        <p role="status" className="py-10 text-sm text-board-soft">Loading your courses</p>
      ) : (
        <div className="mt-5 space-y-8">
          {first ? (
            <div className="flex flex-col gap-5 rounded-md border border-board-green/60 bg-board-ground p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 space-y-2">
                <p className="text-sm text-board-buff">Do this first</p>
                <p className="text-xl font-semibold text-board-ink">{first.course.title}</p>
                <p className="text-[15px] text-board-soft">Next: {first.next.title}</p>
                <p className="text-sm text-board-soft">{REASON[first.step]}</p>
                <ChapterSquares standing={first} />
              </div>
              <Link to={`/courses/${first.course.id}`} aria-label={`${VERB[first.step]} ${first.course.title}`} className={primary}>
                {VERB[first.step]} course
              </Link>
            </div>
          ) : (
            <p className="text-[15px] text-board-soft">
              {done.length ? 'You have finished every course you joined. Pick the next one below.' : 'You have not joined a course yet. Start with the first one below.'}
            </p>
          )}

          <div className="grid grid-cols-1 gap-x-10 gap-y-8 lg:grid-cols-2">
            {others('finish').length > 0 && (
              <Group title="Finish" hint="One chapter left in each.">
                {others('finish').map((s) => <CourseRow key={s.course.id} standing={s} />)}
              </Group>
            )}
            {others('continue').length > 0 && (
              <Group title="Continue" hint="Already underway, the furthest along first.">
                {others('continue').map((s) => <CourseRow key={s.course.id} standing={s} />)}
              </Group>
            )}
            {others('start').length > 0 && (
              <Group title="Start" hint="Joined or assigned to you, not opened yet.">
                {others('start').map((s) => <CourseRow key={s.course.id} standing={s} />)}
              </Group>
            )}
            {suggestions.length > 0 && (
              <Group wide={groupsAbove % 2 === 0} highlight title="Suggested for you" hint={rating == null ? 'Beginner courses first. Link Chess.com for a better match.' : 'New courses, the closest to your rating first.'}>
                {suggestions.map((s) => (
                  <li key={s.course.id} className="flex items-center justify-between gap-4 py-3">
                    <div className="min-w-0 space-y-1">
                      <div className="line-clamp-2 text-[15px] text-board-ink">{s.course.title}</div>
                      <div className="text-sm text-board-soft">{suggestionReason(s)}. {chapters(s.course.chapters.length)}.</div>
                    </div>
                    <button type="button" disabled={Boolean(joining)} aria-label={`Start ${s.course.title}`} onClick={() => join(s.course)} className={secondary}>
                      {joining === s.course.id ? 'Starting' : 'Start'}
                    </button>
                  </li>
                ))}
              </Group>
            )}
          </div>

          {error && <p role="alert" className="text-sm text-board-rustInk">{error}</p>}

          {done.length > 0 && (
            <div className="border-t border-board-line pt-4">
              <h3 className="text-sm text-board-soft">Finished</h3>
              <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-2">
                {done.map((s) => (
                  <li key={s.course.id}>
                    <Link to={`/courses/${s.course.id}`} className={`flex items-center gap-2 rounded text-[15px] text-board-ink underline-offset-4 hover:underline ${FOCUS}`}>
                      <Check className="h-4 w-4 text-board-green" aria-hidden="true" />
                      {s.course.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
