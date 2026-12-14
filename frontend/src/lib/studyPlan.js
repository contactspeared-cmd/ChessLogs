import { ratingOf } from './staffStats';

const SUGGESTIONS = 3;

/** Where a student stands in one course, and the chapter to open next. */
export function courseStanding(course) {
  const chapters = course.chapters || [];
  const progress = course.progress || {};
  const done = new Set(progress.completed_chapter_ids || []);
  const touched = new Set([...done, ...(progress.read_chapter_ids || []), ...(progress.trained_chapter_ids || [])]);
  const finished = chapters.filter((ch) => done.has(ch.id)).length;
  const left = chapters.length - finished;
  const started = chapters.some((ch) => touched.has(ch.id));

  let step = 'start';
  if (chapters.length > 0 && left === 0) step = 'done';
  else if (started) step = left === 1 ? 'finish' : 'continue';

  return {
    course,
    step,
    finished,
    left,
    total: chapters.length,
    percent: chapters.length ? Math.round((finished / chapters.length) * 100) : 0,
    next: chapters.find((ch) => !done.has(ch.id)) || null,
  };
}

/** Courses this student has not joined, the closest to their rating first. */
export function suggestCourses(catalog, joinedIds, rating) {
  return catalog
    .filter((c) => c.chapters?.length && !joinedIds.has(c.id))
    .map((c) => {
      const min = c.min_elo || 0;
      const max = c.max_elo || 3000;
      const fits = rating != null && rating >= min && rating <= max;
      // Unrated players get the most basic course; rated ones the best match.
      const distance = rating == null ? min : Math.abs((min + max) / 2 - rating) + (fits ? 0 : 5000);
      return { course: c, distance, fits };
    })
    .sort((a, b) => a.distance - b.distance || a.course.title.localeCompare(b.course.title))
    .slice(0, SUGGESTIONS);
}

/**
 * Sorts a student's courses into what to finish, continue and start, and picks
 * one to do first: the nearest to done wins, so courses actually get finished.
 */
export function buildStudyPlan(courses, catalog, profile) {
  const standings = courses.map(courseStanding).filter((s) => s.total > 0);
  const of = (step) => standings.filter((s) => s.step === step).sort((a, b) => b.percent - a.percent || a.left - b.left);

  const finish = of('finish');
  const keepGoing = of('continue');
  const start = of('start');
  const done = of('done');
  const rating = ratingOf(profile);
  const suggestions = suggestCourses(catalog, new Set(courses.map((c) => c.id)), rating);

  const first = finish[0] || keepGoing[0] || start[0] || null;
  return { first, finish, continue: keepGoing, start, done, suggestions, rating };
}
