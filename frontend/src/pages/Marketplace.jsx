import React, { useState, useMemo, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getAllMarketplaceCourses, enrollInCourse, isStudentEnrolled } from '../lib/db';
import { matchesDate } from '../lib/staffStats';
import {
  BookOpen,
  CheckCircle2,
  ChevronRight,
  ChevronLeft,
  ShieldCheck,
  Zap,
  LayoutGrid,
  List,
  RotateCcw,
} from 'lucide-react';

const ITEMS_PER_PAGE = 6;

const POPULAR_FILTERS = ['All', 'New', 'Popular now', 'Best Sellers', 'On offer'];
const SKILL_LEVELS = [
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
const PRICES = ['All', 'Free', 'On offer', 'Exclusive', 'Up to $5', '$5-$15', 'More than $15'];
const TAGS = [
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

export default function Marketplace() {
  const { profile } = useAuth();
  const navigate = useNavigate();

  const [search, setSearch] = useState('');
  const [popularFilter, setPopularFilter] = useState('All');
  const [skillLevel, setSkillLevel] = useState('All');
  const [gameAspect, setGameAspect] = useState('All');
  const [language, setLanguage] = useState('All');
  const [section, setSection] = useState('All');
  const [priceFilter, setPriceFilter] = useState('All');
  const [tagFilter, setTagFilter] = useState('All');
  const [currency, setCurrency] = useState('$USD');
  const [comingSoonOnly, setComingSoonOnly] = useState(false);
  const [customDate, setCustomDate] = useState('');
  const [enrollTarget, setEnrollTarget] = useState(null);

  useEffect(() => {
    if (!enrollTarget) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setEnrollTarget(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [enrollTarget]);

  const [sortBy, setSortBy] = useState('Recommended');
  const [viewMode, setViewMode] = useState('grid');
  const [currentPage, setCurrentPage] = useState(1);
  const [enrollingId, setEnrollingId] = useState(null);
  const [enrolledNotice, setEnrolledNotice] = useState('');

  const courses = useMemo(() => getAllMarketplaceCourses(), []);

  const filteredCourses = useMemo(() => {
    const list = courses.filter((c) => {
      const q = search.toLowerCase().trim();
      const titleLower = (c.title || '').toLowerCase();
      const descLower = (c.description || '').toLowerCase();
      const coachLower = (c.coach_name || '').toLowerCase();

      const matchSearch =
        !q || titleLower.includes(q) || descLower.includes(q) || coachLower.includes(q);

      const aspectLower = gameAspect.toLowerCase();
      const matchAspect =
        gameAspect === 'All' ||
        (aspectLower === 'openings' &&
          (c.category === 'openings' ||
            titleLower.includes('defense') ||
            titleLower.includes('gambit') ||
            titleLower.includes('game') ||
            titleLower.includes('sicilian') ||
            titleLower.includes('italian'))) ||
        (aspectLower === 'endgames' &&
          (c.category === 'endgames' || titleLower.includes('endgame'))) ||
        (aspectLower === 'tactics' &&
          (c.category === 'tactics' || titleLower.includes('tactic'))) ||
        (aspectLower === 'strategy' &&
          (c.category === 'strategy' || titleLower.includes('strategy')));

      const min = c.min_elo ?? 0;
      const max = c.max_elo ?? 2400;
      const matchSkill =
        skillLevel === 'All' ||
        (skillLevel === 'Novice (Under 800)' && min <= 800) ||
        (skillLevel === 'Beginner (800 - 1200)' && min <= 1200 && max >= 800) ||
        (skillLevel === 'Intermediate (1200 - 1600)' && min <= 1600 && max >= 1200) ||
        (skillLevel === 'Advanced (1600 - 2000)' && min <= 2000 && max >= 1600) ||
        (skillLevel === 'Expert (2000 - 2200)' && max >= 2000) ||
        (skillLevel === 'Master (Over 2200)' && max >= 2200);

      const courseLang = c.language || 'English';
      const matchLang = language === 'All' || courseLang === language;

      const rating = c.rating ?? 4.9;
      const matchPopular =
        popularFilter === 'All' ||
        ((popularFilter === 'Popular now' || popularFilter === 'Best Sellers') && rating >= 4.8) ||
        (popularFilter === 'New' && (c.is_new ?? true)) ||
        (popularFilter === 'On offer' && (c.on_offer || (c.price ?? 0) === 0));

      const matchSection =
        section === 'All' ||
        ((section === 'Best Sellers' || section === 'Popular now') && rating >= 4.8) ||
        (section === 'Titled players' &&
          (c.titled || /\b(gm|im|fm|cm|wgm|wim)\b/i.test(c.coach_name || 'Magnus'))) ||
        (section === 'Publishers' && Boolean(c.publisher || c.coach_name)) ||
        (section === 'Community' && Boolean(c.is_community ?? true)) ||
        (section === 'Female Authors' && Boolean(c.female_author));

      const price = c.price ?? 0;
      const matchPrice =
        priceFilter === 'All' ||
        (priceFilter === 'Free' && price === 0) ||
        (priceFilter === 'On offer' && (c.on_offer || price === 0)) ||
        (priceFilter === 'Exclusive' && Boolean(c.exclusive)) ||
        (priceFilter === 'Up to $5' && price <= 5) ||
        (priceFilter === '$5-$15' && price >= 5 && price <= 15) ||
        (priceFilter === 'More than $15' && price > 15);

      const enrolled = Boolean(profile?.id && isStudentEnrolled(c.id, profile.id));
      const side = c.trained_side || c.orientation || 'white';
      const matchTag =
        tagFilter === 'All' ||
        (tagFilter === 'Featured' && rating >= 4.8) ||
        (tagFilter === 'Video' &&
          Boolean(c.has_video || c.chapters?.some((ch) => Boolean(ch.video_url)))) ||
        (tagFilter === 'For white' && side === 'white') ||
        (tagFilter === 'For black' && side === 'black') ||
        (tagFilter === 'Created' && Boolean(profile?.id && c.created_by === profile.id)) ||
        (tagFilter === 'Owned' && enrolled) ||
        (tagFilter === 'Not Owned' && !enrolled) ||
        (tagFilter === 'Archived' && Boolean(c.archived)) ||
        (tagFilter === 'Wishlist' && Boolean(c.wishlisted));

      const matchComingSoon = !comingSoonOnly || Boolean(c.coming_soon || c.release_year === 2026);
      const matchDate = matchesDate(c.created_at, customDate);

      return (
        matchSearch &&
        matchAspect &&
        matchSkill &&
        matchLang &&
        matchPopular &&
        matchSection &&
        matchPrice &&
        matchTag &&
        matchComingSoon &&
        matchDate
      );
    });

    if (sortBy === 'Price') {
      return [...list].sort((a, b) => (a.price ?? 0) - (b.price ?? 0));
    }
    if (sortBy === 'Rating') {
      return [...list].sort((a, b) => (b.rating ?? 4.9) - (a.rating ?? 4.9));
    }
    return list;
  }, [
    courses,
    search,
    gameAspect,
    skillLevel,
    language,
    popularFilter,
    section,
    priceFilter,
    tagFilter,
    comingSoonOnly,
    sortBy,
    customDate,
    profile?.id,
  ]);

  const totalPages = Math.ceil(filteredCourses.length / ITEMS_PER_PAGE) || 1;
  const paginatedCourses = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredCourses.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredCourses, currentPage]);

  const handleEnroll = async (courseId) => {
    if (!profile?.id) {
      setEnrollTarget(null);
      navigate('/login');
      return;
    }
    setEnrollingId(courseId);
    enrollInCourse(courseId, profile.id);
    setTimeout(() => {
      setEnrollingId(null);
      setEnrollTarget(null);
      setEnrolledNotice('Course successfully added to your active study dashboard!');
      setTimeout(() => setEnrolledNotice(''), 3500);
    }, 400);
  };

  const resetFilters = () => {
    setSearch('');
    setPopularFilter('All');
    setSkillLevel('All');
    setGameAspect('All');
    setLanguage('All');
    setSection('All');
    setPriceFilter('All');
    setTagFilter('All');
    setCurrency('$USD');
    setComingSoonOnly(false);
    setCustomDate('');
    setCurrentPage(1);
  };

  const renderFilterGroup = (title, items, activeValue, onSelect, toggleable = false) => (
    <div className="space-y-1.5 pt-3" style={{ borderTop: '1px solid var(--border)' }}>
      <div
        className="text-[11px] font-bold tracking-wider uppercase"
        style={{ color: 'var(--secondary)' }}
      >
        {title}
      </div>
      <div className="flex flex-col gap-1">
        {items.map((item) => {
          const isActive = activeValue === item;
          return (
            <button
              key={item}
              type="button"
              aria-pressed={isActive}
              onClick={() => {
                onSelect(toggleable && isActive ? 'All' : item);
                setCurrentPage(1);
              }}
              className="text-left text-xs px-2.5 py-1.5 rounded-md transition-colors flex items-center justify-between"
              style={{
                background: isActive ? 'var(--subtle)' : 'transparent',
                color: isActive ? 'var(--primary)' : 'var(--text)',
                fontWeight: isActive ? 600 : 400,
              }}
            >
              <span>{item}</span>
              {isActive && <span>✓</span>}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="wrap inner space-y-6">
      <div className="page-heading">
        <div className="eyebrow">CURRICULUM &amp; COACH MARKETPLACE</div>
        <h1 style={{ fontFamily: 'Fraunces, Georgia, serif', fontWeight: 500 }}>
          Master every move with spaced repetition
        </h1>
        <p>
          Enroll in grandmaster masterclasses, tactical courses, and opening repertoires, or connect with verified FIDE coaches.
        </p>
      </div>

      {enrolledNotice && (
        <div className="notice flex flex-wrap items-center justify-between gap-3" role="status">
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: 'var(--primary)' }} />
            <span>{enrolledNotice}</span>
          </div>
          <Link to="/courses" className="btn primary">
            Go to My Study
          </Link>
        </div>
      )}

      <div className="catalog-layout grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-6 items-start">
        <aside
          className="card card-body space-y-4"
          aria-label="Marketplace filters"
          style={{ background: 'var(--surface)' }}
        >
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <strong className="text-sm">Filters</strong>
              <button
                type="button"
                onClick={resetFilters}
                className="btn ghost text-xs min-h-[32px] px-2"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Clear Filters</span>
              </button>
            </div>
            <input
              type="text"
              className="field w-full"
              aria-label="Search marketplace"
              placeholder="Search title, coach, opening..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
            />
          </div>

          {renderFilterGroup('POPULAR FILTERS', POPULAR_FILTERS, popularFilter, setPopularFilter)}
          {renderFilterGroup('SKILL LEVEL', SKILL_LEVELS, skillLevel, setSkillLevel, true)}
          {renderFilterGroup('GAME ASPECT', GAME_ASPECTS, gameAspect, setGameAspect)}
          {renderFilterGroup('LANGUAGE', LANGUAGES, language, setLanguage)}
          {renderFilterGroup('SECTION', SECTIONS, section, setSection)}
          {renderFilterGroup('PRICE', PRICES, priceFilter, setPriceFilter)}
          {renderFilterGroup('TAGS', TAGS, tagFilter, setTagFilter)}

          <div className="space-y-2 pt-3" style={{ borderTop: '1px solid var(--border)' }}>
            <div
              className="text-[11px] font-bold tracking-wider uppercase"
              style={{ color: 'var(--secondary)' }}
            >
              CUSTOM DATE
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                inputMode="numeric"
                placeholder="dd/mm/yyyy"
                aria-label="Only courses created on or after this date (dd/mm/yyyy)"
                className="field w-full"
                value={customDate}
                onChange={(e) => {
                  setCustomDate(e.target.value);
                  setCurrentPage(1);
                }}
              />
              {customDate && (
                <button
                  type="button"
                  onClick={() => setCustomDate('')}
                  className="btn ghost text-xs min-h-[32px] px-2"
                  aria-label="Clear custom date"
                >
                  ✕
                </button>
              )}
            </div>
            {customDate && !/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(customDate.trim()) && (
              <p className="text-xs" style={{ color: 'var(--danger, #d0663f)' }}>
                Use the format dd/mm/yyyy
              </p>
            )}
            <p className="text-xs" style={{ color: 'var(--secondary)' }}>
              Shows courses added on or after this date.
            </p>
          </div>

          <div className="space-y-2 pt-3" style={{ borderTop: '1px solid var(--border)' }}>
            <div
              className="text-[11px] font-bold tracking-wider uppercase"
              style={{ color: 'var(--secondary)' }}
            >
              CURRENCY
            </div>
            <div className="tabs">
              {['$USD'].map((cur) => (
                <button
                  key={cur}
                  type="button"
                  aria-pressed={currency === cur}
                  onClick={() => setCurrency(cur)}
                >
                  {cur}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 pt-3" style={{ borderTop: '1px solid var(--border)' }}>
            <div
              className="text-[11px] font-bold tracking-wider uppercase"
              style={{ color: 'var(--secondary)' }}
            >
              COMING SOON
            </div>
            <button
              type="button"
              aria-pressed={comingSoonOnly}
              onClick={() => {
                setComingSoonOnly((v) => !v);
                setCurrentPage(1);
              }}
              className="w-full text-left text-xs px-2.5 py-1.5 rounded-md flex items-center justify-between"
              style={{
                background: comingSoonOnly ? 'var(--subtle)' : 'transparent',
                color: comingSoonOnly ? 'var(--primary)' : 'var(--text)',
                fontWeight: comingSoonOnly ? 600 : 400,
              }}
            >
              <span>2026</span>
              {comingSoonOnly && <span>✓</span>}
            </button>
          </div>
        </aside>

        <div className="space-y-5 min-w-0">
          <div className="toolbar justify-between">
            <div className="text-xs font-medium" style={{ color: 'var(--secondary)' }}>
              Showing {paginatedCourses.length} of {filteredCourses.length} courses · Page{' '}
              {currentPage} of {totalPages}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="tabs">
                {['Recommended', 'Rating', 'Price'].map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    aria-pressed={sortBy === opt}
                    onClick={() => setSortBy(opt)}
                  >
                    {opt}
                  </button>
                ))}
              </div>

              <button
                type="button"
                className="btn"
                onClick={() => setViewMode((m) => (m === 'grid' ? 'list' : 'grid'))}
                aria-label={viewMode === 'grid' ? 'Switch to list view' : 'Switch to grid view'}
              >
                {viewMode === 'grid' ? (
                  <>
                    <List className="w-4 h-4" />
                    <span>List view</span>
                  </>
                ) : (
                  <>
                    <LayoutGrid className="w-4 h-4" />
                    <span>Grid view</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {paginatedCourses.length === 0 ? (
            <div className="card empty">
              <BookOpen className="w-8 h-8" style={{ color: 'var(--secondary)' }} />
              <h3>No courses match your filter</h3>
              <p>Try resetting your search query or selecting broader filters.</p>
              <button type="button" className="btn" onClick={resetFilters}>
                Clear filters
              </button>
            </div>
          ) : (
            <div
              className={
                viewMode === 'list'
                  ? 'grid gap-4'
                  : 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5'
              }
            >
              {paginatedCourses.map((course, idx) => {
                const enrolled = profile?.id && isStudentEnrolled(course.id, profile.id);
                const isWhite = (course.trained_side || 'white') === 'white';
                return (
                  <article
                    key={course.id}
                    className={`card course flex ${
                      viewMode === 'list' ? 'flex-col sm:flex-row' : 'flex-col justify-between'
                    }`}
                  >
                    <Link
                      to={`/courses/${course.id}`}
                      className={`cover cover-${idx % 3} ${
                        viewMode === 'list' ? 'sm:w-52 shrink-0 h-auto min-h-[140px]' : 'w-full'
                      }`}
                      aria-label={`Open ${course.title}`}
                    >
                      <div className="cover-grid" />
                      <span>{isWhite ? '♘' : '♞'}</span>
                      <small>
                        CHESSLOGS / {isWhite ? 'WHITE REPERTOIRE' : 'BLACK REPERTOIRE'}
                      </small>
                    </Link>

                    <div className="flex-1 flex flex-col justify-between">
                      <div className="card-body">
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span className="pill">
                            Elo {course.min_elo || 0}–{course.max_elo || 2400}
                          </span>
                          <span
                            className="text-xs font-semibold"
                            style={{ color: 'var(--secondary)' }}
                          >
                            ★ {course.rating || 4.9}
                          </span>
                        </div>

                        <h3>
                          <Link to={`/courses/${course.id}`}>{course.title}</Link>
                        </h3>
                        <p className="line-clamp-2 mb-3">{course.description}</p>

                        <div
                          className="flex items-center justify-between gap-2 pt-3"
                          style={{ borderTop: '1px solid var(--border)' }}
                        >
                          <Link
                            to={`/coaches/${course.created_by || 'coach-magnus-uuid'}`}
                            className="flex items-center gap-2 min-w-0"
                            title="View Coach Profile & Mentorship"
                          >
                            <img
                              src={
                                course.coach_avatar ||
                                'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&auto=format&fit=crop&q=80'
                              }
                              alt={course.coach_name || 'Coach'}
                              className="w-7 h-7 rounded-full object-cover shrink-0"
                              style={{ border: '1px solid var(--border)' }}
                            />
                            <span className="text-xs font-semibold truncate flex items-center gap-1">
                              {course.coach_name || 'Coach Magnus'}
                              <ShieldCheck
                                className="w-3.5 h-3.5 shrink-0"
                                style={{ color: 'var(--primary)' }}
                              />
                            </span>
                          </Link>
                          <span className="pill">
                            {(course.price ?? 0) === 0 ? 'Free' : `${currency} ${course.price}`}
                          </span>
                        </div>
                      </div>

                      <div className="card-body pt-0 flex items-center gap-2">
                        {enrolled ? (
                          <Link to={`/courses/${course.id}`} className="btn flex-1">
                            <Zap className="w-3.5 h-3.5" style={{ color: 'var(--primary)' }} />
                            <span>Continue Studying</span>
                          </Link>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setEnrollTarget(course)}
                            disabled={enrollingId === course.id}
                            className="btn primary flex-1"
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                            <span>
                              {enrollingId === course.id ? 'Enrolling...' : 'Enroll Course'}
                            </span>
                          </button>
                        )}

                        <Link
                          to={`/courses/${course.id}`}
                          className="btn"
                          title="Preview course chapters"
                        >
                          Preview
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 pt-4">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                disabled={currentPage === 1}
                className="icon"
                aria-label="Previous page"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              {Array.from({ length: totalPages }, (_, i) => i + 1).map((num) => (
                <button
                  type="button"
                  key={num}
                  onClick={() => setCurrentPage(num)}
                  className={`btn ${currentPage === num ? 'primary' : ''}`}
                >
                  {num}
                </button>
              ))}

              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
                disabled={currentPage === totalPages}
                className="icon"
                aria-label="Next page"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      {enrollTarget && (
        <div className="overlay" onClick={() => setEnrollTarget(null)}>
          <div
            className="dialog card card-body space-y-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="enroll-overview-title"
            onClick={(e) => e.stopPropagation()}
            style={{ background: 'var(--surface)' }}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="eyebrow">COURSE OVERVIEW</div>
                <h2 id="enroll-overview-title" className="text-xl" style={{ fontFamily: 'Fraunces, Georgia, serif', fontWeight: 500 }}>
                  {enrollTarget.title}
                </h2>
                <p className="text-xs" style={{ color: 'var(--secondary)' }}>
                  By {enrollTarget.coach_name || 'ChessLogs Coach'} · Elo {enrollTarget.min_elo || 0}–{enrollTarget.max_elo || 2400} ·{' '}
                  {enrollTarget.chapters?.length || 0} chapters · {enrollTarget.trained_side === 'black' ? 'Black' : enrollTarget.trained_side === 'both' ? 'Both sides' : 'White'} repertoire
                </p>
              </div>
              <button type="button" className="icon" aria-label="Close course overview" onClick={() => setEnrollTarget(null)}>
                ✕
              </button>
            </div>

            {enrollTarget.description && <p className="text-sm">{enrollTarget.description}</p>}

            {enrollTarget.chapters?.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-sm font-semibold m-0">What you will study</h3>
                <ol className="list-decimal space-y-1 pl-5 text-sm">
                  {enrollTarget.chapters.map((chapter, i) => (
                    <li key={chapter.id || i}>
                      <span className="font-medium">{chapter.title || `Chapter ${i + 1}`}</span>
                      {chapter.description && (
                        <span style={{ color: 'var(--secondary)' }}> - {chapter.description}</span>
                      )}
                    </li>
                  ))}
                </ol>
              </div>
            )}

            <p className="text-xs" style={{ color: 'var(--secondary)' }}>
              Enrolling adds this course to your study dashboard. You can unenroll any time from My Courses.
            </p>

            <div className="flex justify-end gap-2">
              <button type="button" className="btn" onClick={() => setEnrollTarget(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn primary"
                disabled={enrollingId === enrollTarget.id}
                onClick={() => handleEnroll(enrollTarget.id)}
              >
                {enrollingId === enrollTarget.id ? 'Enrolling...' : 'Enroll in this course'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
