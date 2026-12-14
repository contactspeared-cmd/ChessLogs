import { useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import { Button } from '../staff/ui';

const FOCUS = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-board-buff';

export const EMPTY_FILTERS = {
  popular: 'all',
  levels: [],
  aspects: [],
  language: 'english',
  section: 'all',
  price: 'all',
  tags: [],
  position: '',
};

export const LEVELS = [
  { id: 'novice', label: 'Novice', hint: 'Under 800', min: 0, max: 800 },
  { id: 'beginner', label: 'Beginner', hint: '800 - 1200', min: 800, max: 1200 },
  { id: 'intermediate', label: 'Intermediate', hint: '1200 - 1600', min: 1200, max: 1600 },
  { id: 'advanced', label: 'Advanced', hint: '1600 - 2000', min: 1600, max: 2000 },
  { id: 'expert', label: 'Expert', hint: '2000 - 2200', min: 2000, max: 2200 },
  { id: 'master', label: 'Master', hint: 'Over 2200', min: 2200, max: 4000 },
];

export const ASPECTS = [
  { id: 'openings', label: 'Openings' },
  { id: 'endgames', label: 'Endgames' },
  { id: 'strategy', label: 'Strategy' },
  { id: 'tactics', label: 'Tactics' },
];

const LANGUAGES = [
  { id: 'english', label: 'English' },
  { id: 'spanish', label: 'Spanish' },
  { id: 'german', label: 'German' },
  { id: 'french', label: 'French' },
  { id: 'polish', label: 'Polish' },
];

const TAGS = [
  { id: 'featured', label: 'Featured' },
  { id: 'video', label: 'Video' },
  { id: 'white', label: 'For white' },
  { id: 'black', label: 'For black' },
];

const SECTIONS = [
  { id: 'all', label: 'All' },
  { id: 'best-sellers', label: 'Best Sellers' },
  { id: 'popular', label: 'Popular now' },
  { id: 'titled', label: 'Titled players' },
  { id: 'publishers', label: 'Publishers' },
  { id: 'community', label: 'Community' },
  { id: 'female', label: 'Female Authors', disabled: true },
];

const PRICES = [
  { id: 'all', label: 'All' },
  { id: 'free', label: 'Free' },
  { id: 'on-offer', label: 'On offer', disabled: true },
  { id: 'exclusive', label: 'Exclusive', disabled: true },
  { id: 'upto-5', label: 'Up to $5', disabled: true },
  { id: '5-15', label: '$5-$15', disabled: true },
  { id: 'over-15', label: 'More than $15', disabled: true },
];

/** Best available topic for a course: stored category first, then the title. */
export function courseAspect(course) {
  const category = (course.category || '').toLowerCase();
  if (ASPECTS.some((a) => a.id === category)) return category;
  const title = (course.title || '').toLowerCase();
  if (/endgame/.test(title)) return 'endgames';
  if (/tactic|pin|skewer|fork|combination/.test(title)) return 'tactics';
  if (/strategy|positional|structure/.test(title)) return 'strategy';
  return 'openings';
}

function courseRange(course) {
  return { min: Number(course.min_elo) || 0, max: Number(course.max_elo) || 3000 };
}

function matchesText(course, search) {
  const q = search.toLowerCase().trim();
  if (!q) return true;
  return (
    course.title?.toLowerCase().includes(q) ||
    course.description?.toLowerCase().includes(q) ||
    course.coach_name?.toLowerCase().includes(q)
  );
}

function matchesLevel(course, levels) {
  if (!levels.length) return true;
  const { min, max } = courseRange(course);
  return LEVELS.some((level) => levels.includes(level.id) && min <= level.max && max >= level.min);
}

function matchesTag(course, tags) {
  if (!tags.length) return true;
  const side = course.trained_side || course.orientation;
  return tags.some((tag) => {
    if (tag === 'video') return course.type === 'video';
    if (tag === 'white') return side === 'white' || side === 'both';
    if (tag === 'black') return side === 'black' || side === 'both';
    if (tag === 'featured') return (Number(course.rating_count) || 0) >= 50;
    return true;
  });
}

function matchesSection(course, section) {
  if (!section || section === 'all') return true;
  const title = (course.coach_title || '').toLowerCase();
  const isTitled = /(^|\W)(gm|im|fm|cm|wgm|wim|grandmaster|master|fide)/.test(title);
  if (section === 'titled') return isTitled;
  if (section === 'publishers') return course.coach_role === 'coach' || Boolean(course.created_by);
  if (section === 'community') return !course.created_by || course.coach_role !== 'coach';
  return true;
}

/** Does any chapter of the course pass through this position? */
function matchesPosition(course, fenInput) {
  const raw = (fenInput || '').trim();
  if (!raw) return true;
  const wanted = raw.split(/\s+/);
  const wantedPlacement = wanted[0];
  if (!/^[rnbqkpRNBQKP1-8\/]+$/.test(wantedPlacement)) return true;
  const wantedTurn = wanted[1] === 'w' || wanted[1] === 'b' ? wanted[1] : null;

  const same = (fen) => {
    const parts = fen.split(/\s+/);
    if (parts[0] !== wantedPlacement) return false;
    return !wantedTurn || parts[1] === wantedTurn;
  };

  for (const chapter of course.chapters || []) {
    if (!chapter?.pgn) continue;
    try {
      const start = new Chess();
      start.loadPgn(chapter.pgn);
      const moves = start.history();
      const headers = typeof start.header === 'function' ? start.header() : {};
      const replay = new Chess(headers.FEN || undefined);
      if (same(replay.fen())) return true;
      for (const san of moves) {
        replay.move(san);
        if (same(replay.fen())) return true;
      }
    } catch {
      // Unparseable chapter PGN: skip it.
    }
  }
  return false;
}

export function filterCourses(courses, filters, search = '') {
  return courses.filter((course) => {
    if (!matchesText(course, search)) return false;
    if (!matchesLevel(course, filters.levels)) return false;
    if (filters.aspects.length && !filters.aspects.includes(courseAspect(course))) return false;
    if (!matchesTag(course, filters.tags)) return false;
    if (!matchesSection(course, filters.section)) return false;
    if (!matchesPosition(course, filters.position)) return false;
    return true;
  });
}

export function sortCourses(courses, popular) {
  const list = [...courses];
  if (popular === 'new') return list.sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
  if (popular === 'popular') return list.sort((a, b) => (Number(b.rating_count) || 0) - (Number(a.rating_count) || 0));
  if (popular === 'best') {
    return list.sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0) || (Number(b.rating_count) || 0) - (Number(a.rating_count) || 0));
  }
  return list;
}

export function hasActiveFilters(filters) {
  return Boolean(
    filters.position ||
      filters.levels.length ||
      filters.aspects.length ||
      filters.tags.length ||
      filters.section !== 'all' ||
      filters.price !== 'all' ||
      filters.popular !== 'all' ||
      filters.language !== 'english'
  );
}

function Option({ type = 'checkbox', checked, onChange, label, hint, count, disabled = false }) {
  return (
    <label
      className={`flex items-center justify-between gap-2 rounded py-0.5 text-sm ${
        disabled ? 'cursor-not-allowed text-board-faint' : 'cursor-pointer text-board-soft hover:text-board-ink'
      }`}
      title={disabled ? 'No courses here yet' : undefined}
    >
      <span className="flex min-w-0 items-center gap-2">
        <input
          type={type}
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange?.(e.target.checked)}
          className={`h-3.5 w-3.5 shrink-0 accent-board-green ${FOCUS}`}
        />
        <span className="truncate">{label}</span>
        {hint && <span className="shrink-0 text-xs text-board-faint">{hint}</span>}
      </span>
      {typeof count === 'number' && <span className="shrink-0 text-xs text-board-faint">{count}</span>}
    </label>
  );
}

function Section({ title, action, children }) {
  return (
    <section className="border-t border-board-line py-4 first:border-t-0 first:pt-0">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-board-faint">{title}</h3>
        {action}
      </div>
      <div className="mt-2 space-y-0.5">{children}</div>
    </section>
  );
}

export default function FilterSidebar({ courses, filters, onChange, onClear }) {
  const [positionDraft, setPositionDraft] = useState(filters.position);
  const counts = useMemo(() => {
    const byAspect = Object.fromEntries(ASPECTS.map((a) => [a.id, 0]));
    const byLevel = Object.fromEntries(LEVELS.map((l) => [l.id, 0]));
    const byTag = Object.fromEntries(TAGS.map((t) => [t.id, 0]));
    for (const course of courses) {
      byAspect[courseAspect(course)] = (byAspect[courseAspect(course)] || 0) + 1;
      for (const level of LEVELS) {
        const { min, max } = courseRange(course);
        if (min <= level.max && max >= level.min) byLevel[level.id] += 1;
      }
      for (const tag of TAGS) {
        if (matchesTag(course, [tag.id])) byTag[tag.id] += 1;
      }
    }
    return { byAspect, byLevel, byTag };
  }, [courses]);

  const set = (patch) => onChange({ ...filters, ...patch });
  const toggle = (key, id) => {
    const list = filters[key];
    set({ [key]: list.includes(id) ? list.filter((x) => x !== id) : [...list, id] });
  };

  return (
    <div className="rounded-lg border border-board-line bg-board-panel p-4 sm:p-5">
      <Section
        title="Position"
        action={
          <button
            type="button"
            onClick={() => {
              setPositionDraft('');
              set({ position: '' });
            }}
            className={`rounded text-xs text-board-soft underline-offset-4 hover:text-board-ink hover:underline ${FOCUS}`}
          >
            Reset
          </button>
        }
      >
        <input
          type="text"
          value={positionDraft}
          onChange={(e) => setPositionDraft(e.target.value)}
          onBlur={() => set({ position: positionDraft })}
          onKeyDown={(e) => {
            if (e.key === 'Enter') set({ position: positionDraft });
          }}
          placeholder="Paste a FEN to find courses that reach it"
          aria-label="Search courses by position (FEN)"
          className="w-full rounded-md border border-board-edge bg-board-ground px-2.5 py-1.5 text-sm text-board-ink placeholder:text-board-faint focus:border-board-buff focus:outline-none"
        />
      </Section>

      <Section title="Popular filters">
        {[
          { id: 'all', label: 'All' },
          { id: 'new', label: 'New' },
          { id: 'popular', label: 'Popular now' },
          { id: 'best', label: 'Best Sellers' },
          { id: 'offer', label: 'On offer', disabled: true },
        ].map((item) => (
          <Option
            key={item.id}
            type="radio"
            checked={filters.popular === item.id}
            disabled={item.disabled}
            onChange={() => set({ popular: item.id })}
            label={item.label}
          />
        ))}
      </Section>

      <Section title="Skill level">
        {LEVELS.map((level) => (
          <Option
            key={level.id}
            checked={filters.levels.includes(level.id)}
            onChange={() => toggle('levels', level.id)}
            label={level.label}
            hint={`(${level.hint})`}
            count={counts.byLevel[level.id]}
          />
        ))}
      </Section>

      <Section title="Game aspect">
        <Option type="radio" checked={!filters.aspects.length} onChange={() => set({ aspects: [] })} label="All" />
        {ASPECTS.map((aspect) => (
          <Option
            key={aspect.id}
            checked={filters.aspects.includes(aspect.id)}
            onChange={() => toggle('aspects', aspect.id)}
            label={aspect.label}
            count={counts.byAspect[aspect.id]}
          />
        ))}
      </Section>

      <Section title="Language">
        {LANGUAGES.map((language) => (
          <Option
            key={language.id}
            type="radio"
            checked={filters.language === language.id}
            disabled={language.id !== 'english'}
            onChange={() => set({ language: language.id })}
            label={language.label}
          />
        ))}
      </Section>

      <Section title="Section">
        {SECTIONS.map((section) => (
          <Option
            key={section.id}
            type="radio"
            checked={filters.section === section.id}
            disabled={section.disabled}
            onChange={() => set({ section: section.id })}
            label={section.label}
          />
        ))}
      </Section>

      <Section title="Price">
        {PRICES.map((price) => (
          <Option
            key={price.id}
            type="radio"
            checked={filters.price === price.id}
            disabled={price.disabled}
            onChange={() => set({ price: price.id })}
            label={price.label}
          />
        ))}
      </Section>

      <Section title="Tags">
        {TAGS.map((tag) => (
          <Option
            key={tag.id}
            checked={filters.tags.includes(tag.id)}
            onChange={() => toggle('tags', tag.id)}
            label={tag.label}
            count={counts.byTag[tag.id]}
          />
        ))}
      </Section>

      <Section title="Currency">
        <select
          aria-label="Currency"
          className="w-full rounded-md border border-board-edge bg-board-ground px-2.5 py-1.5 text-sm text-board-ink focus:border-board-buff focus:outline-none"
          defaultValue="usd"
        >
          <option value="usd">$ USD</option>
        </select>
        <p className="pt-1 text-xs text-board-faint">Coming soon</p>
      </Section>

      <div className="border-t border-board-line pt-4">
        <Button variant="secondary" className="w-full" onClick={onClear}>
          Clear filters
        </Button>
      </div>
    </div>
  );
}
