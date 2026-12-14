import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ChessKnightIcon } from './ChessIcons';
import {
  GraduationCap,
  ShieldAlert,
  Award,
  User,
  LogOut,
  ChevronDown,
  Menu,
  X,
  Sun,
  Moon,
  HelpCircle,
  LayoutDashboard,
} from 'lucide-react';

export default function Navbar({ theme = 'auto', setTheme, dark = false }) {
  const { user, profile, isAdmin, isCoach, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const dropdownRef = useRef(null);

  const navLinks = isAdmin
    ? [
        { name: 'Admin', path: '/admin' },
        { name: 'Marketplace', path: '/marketplace' },
        { name: 'Feedback', path: '/feedback' },
      ]
    : [
        ...(user ? [{ name: 'Dashboard', path: '/dashboard' }] : []),
        { name: 'Marketplace', path: '/marketplace' },
        { name: 'Courses', path: '/courses' },
        { name: 'Games', path: '/games' },
        { name: 'Analysis', path: '/analysis' },
      ];

  const isActive = (path) => {
    if (path === '/dashboard' && location.pathname === '/dashboard') return true;
    if (path !== '/dashboard' && location.pathname.startsWith(path)) return true;
    return false;
  };

  useEffect(() => {
    setMobileMenuOpen(false);
    setDropdownOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!appearanceOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setAppearanceOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [appearanceOpen]);

  useEffect(() => {
    if (!dropdownOpen) return;
    const onClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [dropdownOpen]);

  const handleLogout = async () => {
    setDropdownOpen(false);
    setMobileMenuOpen(false);
    await signOut();
    navigate('/login');
  };

  const handleThemeSelect = (value) => {
    if (setTheme) {
      setTheme(value);
    } else {
      try {
        localStorage.setItem('chesslogs-theme', value);
        const mq = window.matchMedia('(prefers-color-scheme: dark)');
        const isDark = value === 'dark' || (value === 'auto' && mq.matches);
        document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
        window.dispatchEvent(new Event('chesslogs-theme-change'));
      } catch {}
    }
  };

  return (
    <>
      <header className="top">
        <div className="wrap top-inner">
          <Link
            to={isAdmin ? '/admin' : user ? '/dashboard' : '/'}
            className="wordmark"
          >
            <span className="logo">
              <ChessKnightIcon className="w-5 h-5" />
            </span>
            ChessLogs
          </Link>

          <nav
            aria-label="Main navigation"
            className={mobileMenuOpen ? 'nav open' : 'nav'}
          >
            {navLinks.map((link) => (
              <Link
                key={link.path}
                to={link.path}
                className={isActive(link.path) ? 'current' : ''}
                onClick={() => setMobileMenuOpen(false)}
              >
                {link.name}
              </Link>
            ))}

            <div className="mobile-auth pt-4 mt-2 border-t border-[var(--border)] flex flex-wrap gap-2">
              {user ? (
                <>
                  <Link
                    to={isAdmin ? '/admin' : '/dashboard'}
                    className="btn"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    {isAdmin ? 'Admin Console' : 'Dashboard'}
                  </Link>
                  <Link
                    to="/profile"
                    className="btn"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    Profile
                  </Link>
                  {!isCoach && !isAdmin && (
                    <Link
                      to="/applications"
                      className="btn"
                      onClick={() => setMobileMenuOpen(false)}
                    >
                      Become a Coach
                    </Link>
                  )}
                  {isCoach && (
                    <Link
                      to={location.pathname.startsWith('/coach') ? '/dashboard' : '/coach'}
                      className="btn"
                      onClick={() => setMobileMenuOpen(false)}
                    >
                      {location.pathname.startsWith('/coach') ? 'Student Mode' : 'Coaching Mode'}
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="btn danger"
                  >
                    Sign Out
                  </button>
                </>
              ) : (
                <>
                  <Link
                    to="/login"
                    className="btn"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    Log in
                  </Link>
                  <Link
                    to="/signup"
                    className="btn primary"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    Sign up
                  </Link>
                </>
              )}
            </div>
          </nav>

          <div className="top-actions">
            <Link
              to="/support"
              className="icon"
              title="Support"
              aria-label="Support"
            >
              <HelpCircle className="w-5 h-5" />
            </Link>
            <button
              type="button"
              className="icon"
              title="Appearance"
              aria-label="Appearance"
              onClick={() => setAppearanceOpen(true)}
            >
              {dark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>

            <div className="desktop-auth">
              {user ? (
                <div className="relative" ref={dropdownRef}>
                  <button
                    type="button"
                    onClick={() => setDropdownOpen((prev) => !prev)}
                    className="btn"
                    aria-expanded={dropdownOpen}
                  >
                    <img
                      src={
                        profile?.avatar_url ||
                        'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100&auto=format&fit=crop&q=80'
                      }
                      alt={profile?.display_name || 'User'}
                      className="w-6 h-6 rounded-full object-cover border border-[var(--border)]"
                    />
                    <span className="max-w-[120px] truncate text-sm">
                      {profile?.display_name || (isAdmin ? 'Admin' : isCoach ? 'Coach' : 'Learner')}
                    </span>
                    <ChevronDown className="w-4 h-4 text-[var(--secondary)]" />
                  </button>

                  {dropdownOpen && (
                    <div className="card card-body absolute right-0 mt-2 w-64 z-50 shadow-xl space-y-3">
                      <div className="pb-3 border-b border-[var(--border)]">
                        <div className="font-semibold text-[var(--text)] truncate">
                          {profile?.display_name || 'Learner'}
                        </div>
                        <div className="text-xs text-[var(--secondary)] truncate">
                          {profile?.email}
                        </div>
                        <div className="mt-2 flex items-center gap-2">
                          <span className="pill capitalize">{profile?.role || 'student'}</span>
                          {profile?.current_elo && (
                            <span className="pill">{profile.current_elo} Elo</span>
                          )}
                        </div>
                      </div>

                      <div className="stack">
                        {!isAdmin && (
                          <Link
                            to="/dashboard"
                            onClick={() => setDropdownOpen(false)}
                            className="row"
                          >
                            <span className="flex items-center gap-2">
                              <LayoutDashboard className="w-4 h-4 text-[var(--secondary)]" />
                              Dashboard
                            </span>
                          </Link>
                        )}
                        <Link
                          to="/profile"
                          onClick={() => setDropdownOpen(false)}
                          className="row"
                        >
                          <span className="flex items-center gap-2">
                            <User className="w-4 h-4 text-[var(--secondary)]" />
                            Profile &amp; Settings
                          </span>
                        </Link>
                        {!isCoach && !isAdmin && (
                          <Link
                            to="/applications"
                            onClick={() => setDropdownOpen(false)}
                            className="row"
                          >
                            <span className="flex items-center gap-2 text-[var(--primary)]">
                              <Award className="w-4 h-4" />
                              Become a Coach
                            </span>
                          </Link>
                        )}
                        {isCoach && (
                          <Link
                            to={location.pathname.startsWith('/coach') ? '/dashboard' : '/coach'}
                            onClick={() => setDropdownOpen(false)}
                            className="row"
                          >
                            <span className="flex items-center gap-2 text-[var(--primary)]">
                              <GraduationCap className="w-4 h-4" />
                              {location.pathname.startsWith('/coach')
                                ? 'Switch to Student Mode'
                                : 'Switch to Coaching Mode'}
                            </span>
                          </Link>
                        )}
                        {isAdmin && (
                          <Link
                            to="/admin"
                            onClick={() => setDropdownOpen(false)}
                            className="row"
                          >
                            <span className="flex items-center gap-2 text-[var(--primary)]">
                              <ShieldAlert className="w-4 h-4" />
                              Administrator Console
                            </span>
                          </Link>
                        )}
                      </div>

                      <div className="pt-2 border-t border-[var(--border)]">
                        <button
                          type="button"
                          onClick={handleLogout}
                          className="btn danger w-full"
                        >
                          <LogOut className="w-4 h-4" />
                          <span>Sign Out</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <Link to="/login" className="btn ghost">
                    Log in
                  </Link>
                  <Link to="/signup" className="btn primary">
                    Sign up
                  </Link>
                </>
              )}
            </div>

            <div className="menu-button">
              <button
                type="button"
                className="icon"
                aria-label={mobileMenuOpen ? 'Close navigation' : 'Open navigation'}
                onClick={() => setMobileMenuOpen((prev) => !prev)}
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>
        </div>
      </header>

      {appearanceOpen && (
        <div className="overlay" onClick={() => setAppearanceOpen(false)}>
          <section
            className="dialog card card-body"
            role="dialog"
            aria-modal="true"
            aria-label="Appearance"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center gap-2 mb-4">
              <h2>Appearance</h2>
              <button
                type="button"
                autoFocus
                className="icon"
                aria-label="Close dialog"
                onClick={() => setAppearanceOpen(false)}
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="stack">
              {[
                ['light', 'Light'],
                ['dark', 'Dark'],
                ['auto', 'Auto (system)'],
              ].map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={`row ${theme === value ? 'active' : ''}`}
                  aria-pressed={theme === value}
                  onClick={() => handleThemeSelect(value)}
                >
                  <span>{label}</span>
                  {theme === value && <span aria-hidden="true">✓</span>}
                </button>
              ))}
            </div>
          </section>
        </div>
      )}
    </>
  );
}
