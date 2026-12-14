import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ChessKnightIcon } from '../components/ChessIcons';
import { StudyBoard } from './Landing';
import { AlertCircle, CheckCircle2 } from 'lucide-react';

export default function Login() {
  const { signInWithEmail } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoMessage] = useState('');

  const handleEmailSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const result = await signInWithEmail(email.trim(), password);
      const role = result?.profile?.role || 'student';
      if (role === 'admin') {
        navigate('/admin');
      } else if (role === 'coach') {
        navigate('/coach');
      } else {
        navigate('/dashboard');
      }
    } catch (err) {
      setError(err.message || 'Failed to sign in. Please verify your credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth">
      <div className="auth-form">
        <Link to="/" className="wordmark">
          <span className="logo">
            <ChessKnightIcon className="w-5 h-5" />
          </span>
          <span>ChessLogs</span>
        </Link>

        <div className="page-heading">
          <div className="eyebrow">YOUR STUDY ROOM</div>
          <h1 style={{ fontFamily: 'Fraunces, Georgia, serif', fontWeight: 500 }}>Welcome back</h1>
          <p>Pick up where you left off.</p>
        </div>

        {error && (
          <div
            className="notice flex items-start gap-2.5 text-xs"
            role="alert"
            style={{ border: '1px solid #dc2626', color: '#dc2626', background: 'rgba(220, 38, 38, 0.08)' }}
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{error}</span>
          </div>
        )}

        {infoMessage && (
          <div className="notice flex items-start gap-2.5 text-xs" role="status">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--primary)' }} />
            <span className="leading-relaxed">{infoMessage}</span>
          </div>
        )}

        <form onSubmit={handleEmailSubmit} className="form">
          <label>
            Email
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@chesslogs.com"
              className="field"
              autoComplete="email"
              required
              autoFocus
            />
          </label>

          <label>
            Password
            <div className="flex gap-2">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                className="field"
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                className="btn shrink-0"
                onClick={() => setShowPassword(!showPassword)}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </label>

          <button type="submit" disabled={loading} className="btn primary">
            {loading ? 'Authenticating...' : 'Log in'}
          </button>
        </form>

        <p className="mt-5">
          New to ChessLogs? <Link to="/signup">Sign up</Link>
        </p>
      </div>

      <div className="auth-visual">
        <StudyBoard />
        <h2>Good moves start here.</h2>
      </div>
    </div>
  );
}
