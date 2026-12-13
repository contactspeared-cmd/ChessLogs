import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ChessKnightIcon } from './ChessIcons';
import {
  ShieldAlert,
  GraduationCap,
  HelpCircle,
  MessageCircle,
  ShoppingBag,
  User,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  CheckCircle2,
  BookOpen,
  Users,
  LayoutDashboard,
  ClipboardList,
  BookMarked,
  ArrowRight,
} from 'lucide-react';

export default function Sidebar({ collapsed: collapsedProp, onCollapsedChange }) {
  const { profile, isAdmin, isCoach, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsedLocal, setCollapsedLocal] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const collapsed = collapsedProp ?? collapsedLocal;
  const setCollapsed = (value) => {
    setCollapsedLocal(value);
    onCollapsedChange?.(value);
  };

  const handleLogout = async () => {
    await signOut();
    navigate('/login');
  };

  const adminLinks = [
    { name: 'Command Center', path: '/admin?tab=telemetry', tab: 'telemetry', icon: LayoutDashboard },
    { name: 'User Management', path: '/admin?tab=users', tab: 'users', icon: Users },
    { name: 'Course Library', path: '/admin?tab=courses', tab: 'courses', icon: BookMarked },
    { name: 'Coach Applications', path: '/admin?tab=coaches', tab: 'coaches', icon: ClipboardList },
    { name: 'Enrollment Requests', path: '/admin?tab=enrollments', tab: 'enrollments', icon: GraduationCap },
    { name: 'Marketplace', path: '/marketplace', icon: ShoppingBag },
    { name: 'Support Desk', path: '/support', icon: HelpCircle },
    { name: 'Feedback Hub', path: '/feedback', icon: MessageCircle },
    { name: 'Admin Profile', path: '/profile', icon: User },
  ];

  const coachLinks = [
    { name: 'Coach Studio', path: '/coach', icon: GraduationCap },
    { name: 'Marketplace', path: '/marketplace', icon: ShoppingBag },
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
    <>
      <div className="lg:hidden fixed top-0 left-0 right-0 z-40 bg-slate-900 border-b border-slate-800 px-4 py-3 flex items-center justify-between shadow-xl">
        <Link to={isAdmin ? '/admin' : '/coach'} className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center text-white shadow-md shadow-emerald-600/30">
            <ChessKnightIcon className="w-5 h-5" />
          </div>
          <span className="font-extrabold text-base tracking-tight text-white">
            ChessLogs
          </span>
          <span className={`text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded border ${isAdmin ? 'bg-purple-500/10 text-purple-400 border-purple-500/20' : 'bg-amber-500/10 text-amber-400 border-amber-500/20'}`}>
            {isAdmin ? 'Admin' : 'Coach'}
          </span>
        </Link>
        <button
          onClick={() => setMobileOpen(!mobileOpen)}
          className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          aria-label="Toggle menu"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-black/60 backdrop-blur-sm"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 bg-slate-900 border-r border-slate-800 transition-all duration-300 flex flex-col justify-between shadow-2xl text-white ${
          collapsed ? 'w-20' : 'w-64'
        } ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div>
          <div className="h-16 border-b border-slate-800 px-4 flex items-center justify-between">
            <Link
              to={isAdmin ? '/admin' : '/coach'}
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-2.5 overflow-hidden"
            >
              <div className="w-9 h-9 rounded-xl bg-emerald-600 flex items-center justify-center text-white shrink-0 shadow-md shadow-emerald-600/30">
                <ChessKnightIcon className="w-5 h-5" />
              </div>
              {!collapsed && (
                <div className="truncate">
                  <div className="flex items-center gap-1.5">
                    <span className="font-extrabold text-base tracking-tight text-white">
                      ChessLogs
                    </span>
                    <span className={`text-[9px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded border ${isAdmin ? 'bg-purple-500/10 text-purple-400 border-purple-500/20' : 'bg-amber-500/10 text-amber-400 border-amber-500/20'}`}>
                      {isAdmin ? 'Admin' : 'Coach'}
                    </span>
                  </div>
                </div>
              )}
            </Link>

            <button
              onClick={() => setCollapsed(!collapsed)}
              className="hidden lg:flex p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
          </div>

          <div className="p-3">
            <div className={`p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center gap-3 ${collapsed ? 'justify-center' : ''}`}>
              <img
                src={
                  profile?.avatar_url ||
                  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80'
                }
                alt={profile?.display_name || 'User'}
                className="w-9 h-9 rounded-full object-cover border border-emerald-500/40 shrink-0"
              />
              {!collapsed && (
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-white truncate">
                    {profile?.display_name || (isAdmin ? 'Admin' : 'Coach')}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                    <span>{isAdmin ? 'System Administrator' : 'Certified Coach'}</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          <nav className="px-3 py-2 space-y-0.5">
            {links.map((item) => {
              const Icon = item.icon;
              const active = isActive(item);
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  onClick={() => setMobileOpen(false)}
                  title={collapsed ? item.name : undefined}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                    active
                      ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 shadow-sm'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800'
                  } ${collapsed ? 'justify-center' : ''}`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-emerald-400' : 'text-slate-400'}`} />
                  {!collapsed && <span className="truncate">{item.name}</span>}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="p-3 border-t border-slate-800 space-y-1.5">
          {isCoach && (
            <Link
              to="/dashboard"
              onClick={() => setMobileOpen(false)}
              className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-amber-400 hover:text-white hover:bg-amber-500/10 border border-transparent hover:border-amber-500/20 transition-all ${
                collapsed ? 'justify-center' : ''
              }`}
              title="My Learning Portal"
            >
              <BookOpen className="w-4 h-4 shrink-0 text-amber-400" />
              {!collapsed && (
                <span className="flex items-center gap-1.5">
                  My Learning Portal
                  <ArrowRight className="w-3 h-3" />
                </span>
              )}
            </Link>
          )}

          <button
            onClick={handleLogout}
            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-400 hover:bg-rose-500/10 transition-colors ${
              collapsed ? 'justify-center' : ''
            }`}
            title="Sign out"
          >
            <LogOut className="w-4 h-4 shrink-0 text-rose-400" />
            {!collapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>
    </>
  );
}
