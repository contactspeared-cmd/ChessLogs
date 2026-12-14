// Pure helpers behind the coach and admin workspace: date ranges, buckets,
// and the figures derived from accounts, games, courses and requests.

const DAY = 24 * 60 * 60 * 1000;

export const RANGES = [
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: '90d', label: 'Last 90 days' },
  { value: '12m', label: 'Last 12 months' },
  { value: 'all', label: 'All time' },
];

export const RATING_BANDS = [
  { value: '0-999', label: 'Under 1000', min: 0, max: 999 },
  { value: '1000-1199', label: '1000 to 1199', min: 1000, max: 1199 },
  { value: '1200-1399', label: '1200 to 1399', min: 1200, max: 1399 },
  { value: '1400-1599', label: '1400 to 1599', min: 1400, max: 1599 },
  { value: '1600-1799', label: '1600 to 1799', min: 1600, max: 1799 },
  { value: '1800-1999', label: '1800 to 1999', min: 1800, max: 1999 },
  { value: '2000+', label: '2000 and up', min: 2000, max: Infinity },
];

export const RESULT_COLORS = { win: '#78a94a', draw: '#667077', loss: '#d0663f' };
export const STATUS_COLORS = { approved: '#78a94a', waiting: '#ddd6a3', rejected: '#d0663f' };
export const ROLE_COLORS = { student: '#6f9f45', coach: '#4f8fc4', admin: '#c08a2b' };

export function toDate(value) {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function startOfDay(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function rangeStart(range, now = new Date()) {
  const today = startOfDay(now);
  switch (range) {
    case '7d':
      return new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6);
    case '30d':
      return new Date(today.getFullYear(), today.getMonth(), today.getDate() - 29);
    case '90d':
      return new Date(today.getFullYear(), today.getMonth(), today.getDate() - 90);
    case '12m':
      return new Date(today.getFullYear(), today.getMonth() - 11, 1);
    default:
      return null;
  }
}

/** Undated records only count towards "All time". */
export function inRange(value, range, now = new Date()) {
  const start = rangeStart(range, now);
  if (!start) return true;
  const d = toDate(value);
  return !!d && d >= start;
}

/** Parses a dd/mm/yyyy (or d/m/yyyy) field. Returns null when empty or invalid. */
export function parseDdMmYyyy(text) {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(text || '').trim());
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const d = new Date(year, month - 1, day);
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) return null;
  return d;
}

/** True when the record's date is on or after the dd/mm/yyyy filter (empty = no filter). */
export function matchesDate(value, text) {
  const from = parseDdMmYyyy(text);
  if (!from) return true;
  const d = toDate(value);
  return !!d && d >= from;
}

const dayMonth = (d) => d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

/**
 * Consecutive time slots covering a range: days for short ranges, weeks for
 * 90 days, months beyond that (years once "all time" passes two years).
 */
export function buildBuckets(range, dates = [], now = new Date()) {
  const buckets = [];
  if (range === '7d' || range === '30d') {
    const days = range === '7d' ? 7 : 30;
    for (let i = days - 1; i >= 0; i--) {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1);
      buckets.push({ start, end, label: dayMonth(start), title: dayMonth(start) });
    }
    return buckets;
  }
  if (range === '90d') {
    for (let i = 12; i >= 0; i--) {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i * 7 - 6);
      const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7);
      buckets.push({ start, end, label: dayMonth(start), title: `Week from ${dayMonth(start)}` });
    }
    return buckets;
  }

  const valid = dates.map(toDate).filter(Boolean);
  let months = 12;
  if (range === 'all' && valid.length) {
    const first = new Date(Math.min(...valid.map((d) => d.getTime())));
    months = (now.getFullYear() - first.getFullYear()) * 12 + (now.getMonth() - first.getMonth()) + 1;
    if (months > 24) {
      for (let y = first.getFullYear(); y <= now.getFullYear(); y++) {
        buckets.push({ start: new Date(y, 0, 1), end: new Date(y + 1, 0, 1), label: String(y), title: String(y) });
      }
      return buckets;
    }
    months = Math.max(months, 6);
  }
  for (let i = months - 1; i >= 0; i--) {
    const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const end = new Date(start.getFullYear(), start.getMonth() + 1, 1);
    buckets.push({
      start,
      end,
      label: start.toLocaleDateString(undefined, { month: 'short' }),
      title: start.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }),
    });
  }
  return buckets;
}

export function bucketIndex(buckets, value) {
  const d = toDate(value);
  if (!d) return -1;
  return buckets.findIndex((b) => d >= b.start && d < b.end);
}

export function countByBucket(buckets, items, getDate) {
  const counts = buckets.map(() => 0);
  items.forEach((item) => {
    const i = bucketIndex(buckets, getDate(item));
    if (i >= 0) counts[i] += 1;
  });
  return counts;
}

export function average(values) {
  const nums = values.filter((v) => v != null && !Number.isNaN(Number(v))).map(Number);
  return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null;
}

export function averageByBucket(buckets, items, getDate, getValue) {
  const groups = buckets.map(() => []);
  items.forEach((item) => {
    const i = bucketIndex(buckets, getDate(item));
    const value = getValue(item);
    if (i >= 0 && value != null) groups[i].push(value);
  });
  return groups.map(average);
}

export function percent(part, whole) {
  return whole ? Math.round((part / whole) * 100) : 0;
}

/** Every word in the query has to appear somewhere in the given fields. */
export function matchesQuery(query, ...fields) {
  const words = (query || '').toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const haystack = fields.filter((f) => f != null).join(' ').toLowerCase();
  return words.every((w) => haystack.includes(w));
}

/** Null when a player has no rating on record (the API reports those as 1200). */
export function ratingOf(person) {
  if (!person) return null;
  if ('rating' in person && person.rating == null && person.elo_rating == null) return null;
  const value = Number(person.elo_rating || person.current_elo || person.rating);
  return value > 0 ? value : null;
}

export function inRatingBand(rating, bandValue) {
  if (bandValue === 'all') return true;
  if (bandValue === 'unrated') return rating == null;
  const band = RATING_BANDS.find((b) => b.value === bandValue);
  return !!band && rating != null && rating >= band.min && rating <= band.max;
}

export function ratingBands(people) {
  return RATING_BANDS.map((b) => ({
    key: b.value,
    label: b.label,
    value: people.filter((p) => inRatingBand(ratingOf(p), b.value)).length,
  }));
}

/** Adds the student's own side, opponent and accuracy to a synced game. */
export function describeGame(game, student) {
  const handle = (student?.chesscom_username || '').toLowerCase();
  const isBlack = !!handle && (game.black_username || '').toLowerCase() === handle;
  const side = isBlack ? 'black' : 'white';
  const accuracy = game.review?.[`accuracy_${side}`];
  return {
    ...game,
    side,
    studentId: student?.id,
    studentName: student?.display_name || 'Unknown player',
    opponent: (isBlack ? game.white_username : game.black_username) || 'Unknown opponent',
    accuracy: accuracy == null || accuracy === '' ? null : Number(accuracy),
    openingName: openingFamily(game),
  };
}

export function openingFamily(game) {
  const raw = (game.opening || '').split(':')[0].trim();
  return raw || game.eco || null;
}

export function collectGames(students) {
  return students
    .flatMap((s) => (s.games || []).filter((g) => !g.archived).map((g) => describeGame(g, s)))
    .sort((a, b) => (toDate(b.played_at) || 0) - (toDate(a.played_at) || 0));
}

export function record(games) {
  const r = { win: 0, draw: 0, loss: 0 };
  games.forEach((g) => {
    if (g.result in r) r[g.result] += 1;
  });
  return { ...r, total: r.win + r.draw + r.loss };
}

export function openingStats(games) {
  const map = new Map();
  games.forEach((g) => {
    if (!g.openingName) return;
    if (!map.has(g.openingName)) map.set(g.openingName, []);
    map.get(g.openingName).push(g);
  });
  return [...map.entries()]
    .map(([name, list]) => ({ name, games: list.length, ...record(list), accuracy: average(list.map((g) => g.accuracy)) }))
    .sort((a, b) => b.games - a.games || a.name.localeCompare(b.name));
}

/** Chapters finished against chapters assigned, over any set of assignments. */
export function assignmentProgress(assignments, coursesById) {
  let done = 0;
  let total = 0;
  (assignments || []).forEach((a) => {
    const course = coursesById.get(a.course_id);
    if (!course) return;
    const ids = new Set((course.chapters || []).map((ch) => ch.id));
    total += ids.size;
    done += new Set((a.progress?.completed_chapter_ids || []).filter((id) => ids.has(id))).size;
  });
  return { done, total, percent: percent(done, total) };
}

export function courseUptake(course, students) {
  const byId = new Map([[course.id, course]]);
  const assigned = students.filter((s) => (s.assignments || []).some((a) => a.course_id === course.id));
  const progress = assignmentProgress(
    assigned.flatMap((s) => s.assignments.filter((a) => a.course_id === course.id)),
    byId
  );
  return { assigned: assigned.length, ...progress };
}

export function daysSince(value, now = new Date()) {
  const d = toDate(value);
  return d ? Math.max(0, Math.floor((now - d) / DAY)) : null;
}

export function formatDate(value) {
  const d = toDate(value);
  return d ? d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : 'No date';
}

export function formatAgo(value) {
  const days = daysSince(value);
  if (days == null) return 'Never';
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 60) return `${days} days ago`;
  return formatDate(value);
}

export function plural(n, one, many = `${one}s`) {
  return `${n.toLocaleString()} ${n === 1 ? one : many}`;
}

export function groupCount(items, getKey) {
  const map = new Map();
  items.forEach((item) => {
    const key = getKey(item);
    if (key == null || key === '') return;
    map.set(key, (map.get(key) || 0) + 1);
  });
  return [...map.entries()]
    .map(([key, value]) => ({ key, label: key, value }))
    .sort((a, b) => b.value - a.value || String(a.label).localeCompare(String(b.label)));
}

export function uniqueOptions(items, getValue, getLabel = getValue) {
  const map = new Map();
  items.forEach((item) => {
    const value = getValue(item);
    if (value != null && value !== '') map.set(String(value), getLabel(item) || String(value));
  });
  return [...map.entries()]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label));
}
