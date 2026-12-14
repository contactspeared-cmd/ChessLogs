import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  GraduationCap,
  HelpCircle,
  MessageCircle,
  ShoppingBag,
  User,
  LogOut,
  BookOpen,
  Users,
  LayoutDashboard,
  ClipboardList,
  BookMarked,
  Sun,
  Moon,
  MessageSquare,
} from 'lucide-react';

export default function Sidebar({ theme = 'auto', setTheme, dark = false }) {
  const { profile, isAdmin, isCoach, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  if (!isAdmin && !isCoach) {
    return null;
  }

  const handleLogout = async () => {
    await signOut();
    navigate('/login');
  };

  const cycleTheme = () => {
    const order = ['light', 'dark', 'auto'];
    const next = order[(order.indexOf(theme) + 1) % order.length];
    if (setTheme) {
      setTheme(next);
    } else {
      try {
        localStorage.setItem('chesslogs-theme', next);
        const mq = window.matchMedia('(prefers-color-scheme: dark)');
        const isDark = next === 'dark' || (next === 'auto' && mq.matches);
        document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
        window.dispatchEvent(new Event('chesslogs-theme-change'));
      } catch {}
    }
  };

  const adminLinks = [
    { name: 'Command Center', path: '/admin?tab=telemetry', tab: 'telemetry', icon: LayoutDashboard },
    { name: 'User Management', path: '/admin?tab=users', tab: 'users', icon: Users },
    { name: 'Course Library', path: '/admin?tab=courses', tab: 'courses', icon: BookMarked },
    { name: 'Coach Applications', path: '/admin?tab=coaches', tab: 'coaches', icon: ClipboardList },
    { name: 'Enrollment Requests', path: '/admin?tab=enrollments', tab: 'enrollments', icon: GraduationCap },
    { name: 'Marketplace', path: '/marketplace', icon: ShoppingBag },
    { name: 'Messages', path: '/messages', icon: MessageSquare },
    { name: 'Support Desk', path: '/support', icon: HelpCircle },
    { name: 'Feedback Hub', path: '/feedback', icon: MessageCircle },
    { name: 'Admin Profile', path: '/profile', icon: User },
  ];

  const coachLinks = [
    { name: 'Coach Studio', path: '/coach', icon: GraduationCap },
    { name: 'My Learning Portal', path: '/dashboard', icon: BookOpen },
    { name: 'Marketplace', path: '/marketplace', icon: ShoppingBag },
    { name: 'Messages', path: '/messages', icon: MessageSquare },
    { name: 'Help & Support', path: '/support', icon: HelpCircle },
    { name: 'Community Feedback', path: '/feedback', icon: MessageCircle },
    { name: 'Coach Profile', path: '/profile', icon: User },
  ];

  const links = isAdmin ? adminLinks : coachLinks;

  const isActive = (item) => {
    if (isAdmin && item.tab) {
      const searchTab = new URLSearchParams(location.search).get('tab') || 'telemetry';
      return location.pathname === '/admin' && searchTab === item.tab;
    }
    return location.pathname === item.path;
  };

  return (
    <aside className="portal-nav" aria-label={isAdmin ? 'Admin portal navigation' : 'Coach portal navigation'}>
      <div className="flex items-center justify-between gap-2 px-1 pb-2 border-b border-[var(--border)] max-[850px]:hidden">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-[var(--text)] truncate">
            {profile?.display_name || (isAdmin ? 'Admin' : 'Coach')}
          </div>
          <div className="text-[11px] text-[var(--secondary)] truncate">
            {isAdmin ? 'System Administrator' : 'Certified Coach'}
          </div>
        </div>
        <span className="pill">{isAdmin ? 'Admin' : 'Coach'}</span>
      </div>

      {links.map((item) => {
        const Icon = item.icon;
        const active = isActive(item);
        return (
          <Link
            key={item.path}
            to={item.path}
            className={`btn ${active ? 'active' : 'ghost'}`}
            aria-current={active ? 'page' : undefined}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span className="truncate">{item.name}</span>
          </Link>
        );
      })}

      <button
        type="button"
        className="icon"
        title={`Theme: ${theme} (click to cycle)`}
        aria-label={`Theme: ${theme}`}
        onClick={cycleTheme}
      >
        {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
      </button>

      <button
        type="button"
        onClick={handleLogout}
        className="btn ghost text-red-600 dark:text-red-400"
      >
        <LogOut className="w-4 h-4 shrink-0" />
        <span>Sign Out</span>
      </button>
    </aside>
  );
}
