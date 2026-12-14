import { useState, useEffect, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getCourses } from '../lib/db';
import {
  BookOpen,
  PlaySquare,
  Layers,
  Brain,
  ShoppingBag,
  Search,
  X,
  RotateCcw,
} from 'lucide-react';

const COVER_PIECES = ['♘', '♜', '♔', '♗', '♕'];
const SAVED_COURSES_KEY = 'chesslogs_saved_courses';

const POPULAR_FILTERS = ['All', 'New', 'Popular now', 'Best Sellers', 'On offer'];
const SKILL_LEVELS = [
  'All',
  'Novice (Under 800)',
  'Beginner (800 - 1200)',
  'Intermediate (1200 - 1600)',
  'Advanced (1600 - 2000)',
  'Expert (2000 - 2200)',
  'Master (Over 2200)',
];
const GAME_ASPECTS = ['All', 'Openings', 'Endgames', 'Strategy', 'Tactics'];
const LANGUAGES = ['All', 'English', 'Spanish', 'German', 'French', 'Polish'];
const SECTIONS = [
  'All',
  'Best Sellers',
  'Popular now',
  'Titled players',
  'Publishers',
  'Community',
  'Female Authors',
];
const PRICE_FILTERS = [
  'All',
  'Free',
  'On offer',
  'Exclusive',
  'Up to $5',
  '$5-$15',
  'More than $15',
];
const TAG_FILTERS = [
  'All',
  'Featured',
  'Video',
  'For white',
  'For black',
  'Created',
  'Owned',
  'Archived',
  'Not Owned',
  'Wishlist',
];

export default function Courses() {
  const { profile } = useAuth();
  const navigate = useNavigate();

  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [popularFilter, setPopularFilter] = useState('All');
  const [skillLevel, setSkillLevel] = useState('All');
  const [gameAspect, setGameAspect] = useState('All');
  const [language, setLanguage] = useState('All');
  const [section, setSection] = useState('All');
  const [priceFilter, setPriceFilter] = useState('All');
  const [tagFilter, setTagFilter] = useState('All');
  const [currency, setCurrency] = useState('$USD');
  const [comingSoonOnly, setComingSoonOnly] = useState(false);

  const [savedIds, setSavedIds] = useState(() => {
    try {
      const raw = localStorage.getItem(SAVED_COURSES_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const data = await getCourses(profile);
        setCourses(data || []);
      } catch (err) {
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [profile]);

  const toggleSaved = (courseId) => {
    setSavedIds((prev) => {
      const next = prev.includes(courseId)
        ? prev.filter((id) => id !== courseId)
        : [...prev, courseId];
      try {
        localStorage.setItem(SAVED_COURSES_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const resetAllFilters = () => {
    setSearchQuery('');
    setPopularFilter('All');
    setSkillLevel('All');
    setGameAspect('All');
    setLanguage('All');
    setSection('All');
    setPriceFilter('All');
    setTagFilter('All');
    setComingSoonOnly(false);
    setActiveTab('All');
  };

  const hasFilters =
    Boolean(searchQuery) ||
    popularFilter !== 'All' ||
    skillLevel !== 'All' ||
    gameAspect !== 'All' ||
    language !== 'All' ||
    section !== 'All' ||
    priceFilter !== 'All' ||
    tagFilter !== 'All' ||
    comingSoonOnly ||
    activeTab !== 'All';

  const filteredCourses = useMemo(() => {
    return courses.filter((course) => {
      const q = searchQuery.trim().toLowerCase();
      const textBlob = [
        course.title,
        course.coach_name,
        course.description,
        course.category,
        course.aspect,
        course.level,
        course.skill_level,
        ...(Array.isArray(course.tags) ? course.tags : []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      if (q && !textBlob.includes(q)) return false;

      if (activeTab === 'Saved' && !savedIds.includes(course.id)) return false;
      if (activeTab === 'My courses') {
        const isEnrolled =
          Boolean(course.progress) ||
          Boolean(course.enrolled) ||
          course.coach_id === profile?.id;
        if (!isEnrolled) return false;
      }

      if (popularFilter !== 'All') {
        if (popularFilter === 'New' && course.is_new === false) return false;
        if (popularFilter === 'On offer' && !course.on_offer && !course.discount_price) return false;
        if (popularFilter === 'Best Sellers' && course.is_bestseller === false) return false;
      }

      if (skillLevel !== 'All') {
        const levelKeyword = skillLevel.split(' ')[0].toLowerCase();
        const courseLevel = String(course.skill_level || course.level || '').toLowerCase();
        if (courseLevel && !courseLevel.includes(levelKeyword)) return false;
        if (!courseLevel && !textBlob.includes(levelKeyword)) return false;
      }

      if (gameAspect !== 'All') {
        const aspectLower = gameAspect.toLowerCase();
        const aspectField = String(course.aspect || course.category || '').toLowerCase();
        if (aspectField) {
          if (!aspectField.includes(aspectLower) && !textBlob.includes(aspectLower)) return false;
        } else if (!textBlob.includes(aspectLower)) {
          return false;
        }
      }

      if (language !== 'All') {
        const courseLang = String(course.language || 'English').toLowerCase();
        if (courseLang !== language.toLowerCase()) return false;
      }

      if (section !== 'All') {
        if (section === 'Titled players') {
          const hasTitle = Boolean(course.coach_title || /\b(GM|IM|FM|WGM|WIM|NM)\b/i.test(course.coach_name || ''));
          if (course.coach_title !== undefined && !hasTitle) return false;
        } else if (course.section && course.section.toLowerCase() !== section.toLowerCase()) {
          return false;
        }
      }

      if (priceFilter !== 'All') {
        const numericPrice = Number(course.price || 0);
        if (priceFilter === 'Free' && numericPrice > 0) return false;
        if (priceFilter === 'On offer' && !course.on_offer && !course.discount_price) return false;
        if (priceFilter === 'Exclusive' && !course.exclusive) return false;
        if (priceFilter === 'Up to $5' && (numericPrice <= 0 || numericPrice > 5)) return false;
        if (priceFilter === '$5-$15' && (numericPrice < 5 || numericPrice > 15)) return false;
        if (priceFilter === 'More than $15' && numericPrice <= 15) return false;
      }

      if (tagFilter !== 'All') {
        const side = (course.trained_side || 'white').toLowerCase();
        if (tagFilter === 'For white' && side !== 'white') return false;
        if (tagFilter === 'For black' && side !== 'black') return false;
        if (tagFilter === 'Video' && course.type !== 'video') return false;
        if (tagFilter === 'Wishlist' && !savedIds.includes(course.id)) return false;
        if (tagFilter === 'Owned' && !course.progress && !course.enrolled) return false;
        if (tagFilter === 'Not Owned' && (course.progress || course.enrolled)) return false;
        if (tagFilter === 'Archived' && !course.archived) return false;
        if (tagFilter === 'Created' && course.coach_id !== profile?.id) return false;
        if (tagFilter === 'Featured' && course.featured === false) return false;
      }

      if (comingSoonOnly && !course.coming_soon && course.release_year !== 2026) {
        return false;
      }

      return true;
    });
  }, [
    courses,
    searchQuery,
    activeTab,
    savedIds,
    profile?.id,
    popularFilter,
    skillLevel,
    gameAspect,
    language,
    section,
    priceFilter,
    tagFilter,
    comingSoonOnly,
  ]);

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="page-heading !mb-0">
          <div className="eyebrow">
            <span className="dot" />
            <span>THE LIBRARY</span>
          </div>
          <h1>Courses</h1>
          <p>
            Repertoires, tactical courses, and endgame walkthroughs enrolled in your personal study schedule.
          </p>
        </div>

        <Link to="/marketplace" className="btn primary text-xs shrink-0">
          <ShoppingBag className="w-4 h-4" />
          <span>Explore Marketplace</span>
        </Link>
      </div>

      {loading ? (
        <div className="py-24 text-center text-sm" style={{ color: 'var(--secondary)' }}>
          Loading your curriculum...
        </div>
      ) : (
        <div className="catalog-layout grid grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)] gap-6 items-start">
          <aside className="card card-body space-y-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold uppercase tracking-wider" style={{ color: 'var(--text)' }}>
                Filters
              </h2>
              {hasFilters && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="btn ghost !min-h-0 !px-2 !py-1 text-xs"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              )}
            </div>

            <div className="relative">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search courses or coaches"
                placeholder="Search courses..."
                className="field w-full pr-9"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded"
                  style={{ color: 'var(--secondary)' }}
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <FilterSection
              title="POPULAR FILTERS"
              options={POPULAR_FILTERS}
              value={popularFilter}
              onChange={setPopularFilter}
            />

            <FilterSection
              title="SKILL LEVEL"
              options={SKILL_LEVELS}
              value={skillLevel}
              onChange={setSkillLevel}
            />

            <FilterSection
              title="GAME ASPECT"
              options={GAME_ASPECTS}
              value={gameAspect}
              onChange={setGameAspect}
            />

            <FilterSection
              title="LANGUAGE"
              options={LANGUAGES}
              value={language}
              onChange={setLanguage}
            />

            <FilterSection
              title="SECTION"
              options={SECTIONS}
              value={section}
              onChange={setSection}
            />

            <FilterSection
              title="PRICE"
              options={PRICE_FILTERS}
              value={priceFilter}
              onChange={setPriceFilter}
            />

            <FilterSection
              title="TAGS"
              options={TAG_FILTERS}
              value={tagFilter}
              onChange={setTagFilter}
            />

            <div className="pt-3 space-y-3" style={{ borderTop: '1px solid var(--border)' }}>
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--secondary)' }}>
                  CURRENCY
                </div>
                <select
                  aria-label="Currency"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="field w-full text-xs !min-h-[38px] !py-1.5"
                >
                  <option value="$USD">$USD</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--secondary)' }}>
                  COMING SOON
                </div>
                <button
                  type="button"
                  aria-pressed={comingSoonOnly}
                  onClick={() => setComingSoonOnly(!comingSoonOnly)}
                  className="row !min-h-[36px] !py-1.5 text-xs"
                  style={
                    comingSoonOnly
                      ? { background: 'var(--subtle)', color: 'var(--primary)', fontWeight: 600 }
                      : undefined
                  }
                >
                  <span>2026</span>
                  <span className="pill text-[10px]">{comingSoonOnly ? 'Active' : 'Preview'}</span>
                </button>
              </div>
            </div>

            {hasFilters && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="btn w-full text-xs"
              >
                Clear Filters
              </button>
            )}
          </aside>

          <div className="space-y-5 min-w-0">
            <div className="toolbar justify-between">
              <div className="tabs" role="tablist" aria-label="Course view">
                {['All', 'My courses', 'Saved'].map((tab) => (
                  <button
                    type="button"
                    key={tab}
                    aria-pressed={activeTab === tab}
                    onClick={() => setActiveTab(tab)}
                    className="text-xs"
                  >
                    {tab}
                  </button>
                ))}
              </div>
              <span className="text-xs font-mono" style={{ color: 'var(--secondary)' }}>
                {filteredCourses.length} {filteredCourses.length === 1 ? 'course' : 'courses'}
              </span>
            </div>

            {courses.length === 0 ? (
              <div className="card empty">
                <BookOpen className="w-10 h-10" style={{ color: 'var(--secondary)' }} />
                <h3>No courses in your library yet</h3>
                <p className="text-xs max-w-sm">
                  Browse the course marketplace to enroll in interactive masterclasses or ask your coach to assign modules.
                </p>
                <Link to="/marketplace" className="btn primary text-xs">
                  <ShoppingBag className="w-4 h-4" />
                  <span>Browse All Courses</span>
                </Link>
              </div>
            ) : filteredCourses.length === 0 ? (
              <div className="card empty">
                <Search className="w-9 h-9" style={{ color: 'var(--secondary)' }} />
                <h3>No courses match this view.</h3>
                <p className="text-xs">Try adjusting your search or clearing the filters.</p>
                <button type="button" onClick={resetAllFilters} className="btn text-xs">
                  Clear filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                {filteredCourses.map((course, idx) => {
                  const trainedIds = new Set([
                    ...(course.progress?.trained_chapter_ids || []),
                    ...(course.progress?.completed_chapter_ids || []),
                  ]);
                  const readIds = new Set(course.progress?.read_chapter_ids || []);
                  const completedChapters = trainedIds.size;
                  const totalChapters = course.chapters?.length || 1;
                  const progressPercent = Math.min(100, Math.round((completedChapters / totalChapters) * 100));
                  const coverVariant = idx % 3;
                  const coverPiece = COVER_PIECES[idx % COVER_PIECES.length];
                  const isSaved = savedIds.includes(course.id);

                  return (
                    <article key={course.id} className="card course flex flex-col justify-between">
                      <div>
                        <button
                          type="button"
                          className={`cover cover-${coverVariant} w-full`}
                          aria-label={`Open ${course.title}`}
                          onClick={() => navigate(`/courses/${course.id}`)}
                        >
                          <div className="cover-grid" />
                          <span>{coverPiece}</span>
                          <small>CHESSLOGS / STUDY SERIES</small>
                        </button>

                        <div className="card-body space-y-3">
                          <div className="flex justify-between items-center gap-2">
                            <span className="pill uppercase inline-flex items-center gap-1.5">
                              <PlaySquare className="w-3 h-3" style={{ color: 'var(--primary)' }} />
                              <span>{course.trained_side || 'White'}</span>
                            </span>
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs flex items-center gap-1 font-mono" style={{ color: 'var(--secondary)' }}>
                                <Layers className="w-3.5 h-3.5" />
                                <span>{course.chapters?.length || 0} Ch.</span>
                              </span>
                              <button
                                type="button"
                                className="icon !w-8 !h-8"
                                aria-label={`${isSaved ? 'Unsave' : 'Save'} ${course.title}`}
                                aria-pressed={isSaved}
                                onClick={() => toggleSaved(course.id)}
                                title={isSaved ? 'Remove from Saved' : 'Save course'}
                              >
                                <span style={{ color: isSaved ? 'var(--primary)' : 'var(--secondary)' }}>
                                  {isSaved ? '★' : '☆'}
                                </span>
                              </button>
                            </div>
                          </div>

                          <div>
                            <h3 className="line-clamp-1">
                              <Link
                                to={`/courses/${course.id}`}
                                className="hover:underline"
                                style={{ color: 'var(--text)' }}
                              >
                                {course.title}
                              </Link>
                            </h3>
                            {course.coach_name && (
                              <p className="text-xs mt-0.5">with {course.coach_name}</p>
                            )}
                            <p className="text-xs mt-2 line-clamp-2">
                              {course.description || 'Comprehensive training module.'}
                            </p>
                          </div>

                          <div className="space-y-1.5 pt-1">
                            <div className="flex items-center justify-between text-xs font-medium" style={{ color: 'var(--secondary)' }}>
                              <span>Memory Progress</span>
                              <span className="font-mono font-semibold" style={{ color: 'var(--text)' }}>
                                {progressPercent}%
                              </span>
                            </div>

                            <div className="flex items-center gap-1">
                              {(course.chapters || []).map((ch, ci) => {
                                const trained = trainedIds.has(ch.id);
                                const read = readIds.has(ch.id);
                                return (
                                  <div
                                    key={ch.id || ci}
                                    className="h-2 flex-1 rounded-full transition-all duration-300"
                                    style={{
                                      background: trained
                                        ? 'var(--primary)'
                                        : read
                                        ? 'color-mix(in srgb, var(--primary) 40%, var(--surface))'
                                        : 'var(--border)',
                                    }}
                                  />
                                );
                              })}
                            </div>
                          </div>

                          <div className="meta flex-col !items-stretch gap-2">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => navigate(`/courses/${course.id}/train`)}
                                className="btn primary flex-1 text-xs"
                              >
                                <Brain className="w-3.5 h-3.5" />
                                <span>MoveTrainer</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => navigate(`/courses/${course.id}`)}
                                className="btn text-xs"
                              >
                                Walkthrough
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function FilterSection({ title, options, value, onChange }) {
  return (
    <div className="space-y-2 pt-3" style={{ borderTop: '1px solid var(--border)' }}>
      <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--secondary)' }}>
        {title}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {options.map((opt) => {
          const active = value === opt;
          return (
            <button
              key={opt}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(opt)}
              className="px-2.5 py-1 rounded-full text-xs font-medium transition-colors"
              style={{
                background: active ? 'var(--subtle)' : 'var(--surface)',
                color: active ? 'var(--primary)' : 'var(--secondary)',
                border: active ? '1px solid var(--primary)' : '1px solid var(--border)',
              }}
            >
              {opt}
            </button>
          );
        })}
      </div>
    </div>
  );
}
