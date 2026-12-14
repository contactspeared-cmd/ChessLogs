import React, { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Link, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import Navbar from './components/Navbar';
import Sidebar from './components/Sidebar';
import { ChessKnightIcon } from './components/ChessIcons';

import Landing from './pages/Landing';
import Login from './pages/Login';
import Signup from './pages/Signup';
import Dashboard from './pages/Dashboard';
import Marketplace from './pages/Marketplace';
import CoachProfile from './pages/CoachProfile';
import Chat from './pages/Chat';
import Support from './pages/Support';
import Feedback from './pages/Feedback';
import Profile from './pages/Profile';
import Games from './pages/Games';
import Analysis from './pages/Analysis';
import Courses from './pages/Courses';
import CoursePlayer from './pages/CoursePlayer';
import MoveTrainer from './pages/MoveTrainer';
import AdminDashboard from './pages/AdminDashboard';
import CoachDashboard from './components/dashboard/CoachDashboard';
import Applications from './pages/Applications';
import ErrorBoundary from './components/ErrorBoundary';
import ChatWidget from './components/ChatWidget';

function AppLayout({ children }) {
  const location = useLocation();
  const { isCoach, isAdmin } = useAuth();

  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('chesslogs-theme') || 'auto';
    } catch {
      return 'auto';
    }
  });
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const isDark = theme === 'dark' || (theme === 'auto' && mq.matches);
      setDark(isDark);
      document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
    };
    apply();
    mq.addEventListener('change', apply);
    try {
      localStorage.setItem('chesslogs-theme', theme);
    } catch {}
    return () => mq.removeEventListener('change', apply);
  }, [theme]);

  useEffect(() => {
    const onThemeSync = () => {
      try {
        const stored = localStorage.getItem('chesslogs-theme') || 'auto';
        setTheme(stored);
      } catch {}
    };
    window.addEventListener('storage', onThemeSync);
    window.addEventListener('chesslogs-theme-change', onThemeSync);
    return () => {
      window.removeEventListener('storage', onThemeSync);
      window.removeEventListener('chesslogs-theme-change', onThemeSync);
    };
  }, []);

  const isAuthPage = ['/login', '/signup'].includes(location.pathname);
  const isSidebarPage = isAdmin || (isCoach && location.pathname.startsWith('/coach')) || location.pathname.startsWith('/admin');
  const isFullBleedLanding = location.pathname === '/';
  const isTraining = location.pathname.endsWith('/train');

  return (
    <div className="min-h-screen flex flex-col">
      {!isAuthPage && (
        <Navbar theme={theme} setTheme={setTheme} dark={dark} />
      )}
      {!isAuthPage && isSidebarPage && (
        <Sidebar theme={theme} setTheme={setTheme} dark={dark} />
      )}

      <main
        className={`flex-1 ${
          isFullBleedLanding || isAuthPage
            ? ''
            : `wrap inner ${isSidebarPage ? 'portal-content' : ''}`
        }`}
      >
        <ErrorBoundary>
          {children}
        </ErrorBoundary>
      </main>

      {!isAuthPage && <ChatWidget />}

      {!isAuthPage && !isTraining && (
        <footer>
          <div className={`${isSidebarPage ? 'portal-content' : 'wrap'} flex justify-between flex-wrap gap-4 items-center`}>
            <Link to="/" className="wordmark">
              <span className="logo">
                <ChessKnightIcon className="w-5 h-5" />
              </span>
              ChessLogs
            </Link>
            <div className="flex flex-wrap gap-4 items-center">
              <Link to="/marketplace">Marketplace</Link>
              <Link to="/support">Support</Link>
              <Link to="/feedback">Feedback</Link>
              {isCoach && <Link to="/coach">Coach portal</Link>}
              {isAdmin && <Link to="/admin">Admin</Link>}
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppLayout>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />

            <Route path="/marketplace" element={<Marketplace />} />
            <Route path="/coaches/:id" element={<CoachProfile />} />
            <Route path="/support" element={<Support />} />
            <Route path="/feedback" element={<Feedback />} />
            <Route
              path="/applications"
              element={
                <ProtectedRoute disallowAdmin>
                  <Applications />
                </ProtectedRoute>
              }
            />

            <Route
              path="/dashboard"
              element={
                <ProtectedRoute disallowAdmin>
                  <Dashboard />
                </ProtectedRoute>
              }
            />

            <Route
              path="/messages"
              element={
                <ProtectedRoute>
                  <Chat />
                </ProtectedRoute>
              }
            />

            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <Profile />
                </ProtectedRoute>
              }
            />

            <Route
              path="/games"
              element={
                <ProtectedRoute disallowAdmin>
                  <Games />
                </ProtectedRoute>
              }
            />

            <Route
              path="/analysis"
              element={
                <ProtectedRoute disallowAdmin>
                  <Analysis />
                </ProtectedRoute>
              }
            />

            <Route
              path="/courses"
              element={
                <ProtectedRoute disallowAdmin>
                  <Courses />
                </ProtectedRoute>
              }
            />

            <Route
              path="/courses/:id"
              element={
                <ProtectedRoute disallowAdmin>
                  <CoursePlayer />
                </ProtectedRoute>
              }
            />

            <Route
              path="/courses/:id/train"
              element={
                <ProtectedRoute disallowAdmin>
                  <MoveTrainer />
                </ProtectedRoute>
              }
            />

            <Route
              path="/coach"
              element={
                <ProtectedRoute requireCoach>
                  <CoachDashboard />
                </ProtectedRoute>
              }
            />

            <Route
              path="/admin"
              element={
                <ProtectedRoute requireAdmin>
                  <AdminDashboard />
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AppLayout>
      </AuthProvider>
    </BrowserRouter>
  );
}
