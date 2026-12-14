import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ChessKnightIcon } from '../components/ChessIcons';
import { StudyBoard } from './Landing';
import { AlertCircle, CheckCircle2 } from 'lucide-react';

const MONTHS = [
  { value: '01', label: 'January' },
  { value: '02', label: 'February' },
  { value: '03', label: 'March' },
  { value: '04', label: 'April' },
  { value: '05', label: 'May' },
  { value: '06', label: 'June' },
  { value: '07', label: 'July' },
  { value: '08', label: 'August' },
  { value: '09', label: 'September' },
  { value: '10', label: 'October' },
  { value: '11', label: 'November' },
  { value: '12', label: 'December' },
];

const CURRENT_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: 100 }, (_, i) => CURRENT_YEAR - i);

function getDaysInMonth(m, y) {
  if (!m) return 31;
  const monthNum = parseInt(m, 10);
  const yearNum = y ? parseInt(y, 10) : CURRENT_YEAR;
  return new Date(yearNum, monthNum, 0).getDate();
}

export default function Signup() {
  const { signUpWithEmail } = useAuth();
  const navigate = useNavigate();

  const [firstName, setFirstName] = useState('');
  const [middleInitial, setMiddleInitial] = useState('');
  const [lastName, setLastName] = useState('');
  const [suffix, setSuffix] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [dobMonth, setDobMonth] = useState('');
  const [dobDay, setDobDay] = useState('');
  const [dobYear, setDobYear] = useState('');
  const [email, setEmail] = useState('');
  const [chesscomUsername, setChesscomUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const passwordsMatch = password && confirmPassword && password === confirmPassword;
  const passwordsMismatch = password && confirmPassword && password !== confirmPassword;

  const handleDobChange = (nextMonth, nextDay, nextYear) => {
    const maxDays = getDaysInMonth(nextMonth, nextYear);
    let validDay = nextDay;
    if (nextDay && parseInt(nextDay, 10) > maxDays) {
      validDay = String(maxDays).padStart(2, '0');
    }
    setDobMonth(nextMonth);
    setDobDay(validDay);
    setDobYear(nextYear);
    if (nextMonth && validDay && nextYear) {
      setDateOfBirth(`${nextYear}-${nextMonth}-${validDay}`);
    } else {
      setDateOfBirth('');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMessage('');

    if (!firstName.trim()) {
      setError('First Name is required.');
      return;
    }
    if (!lastName.trim()) {
      setError('Last Name is required.');
      return;
    }
    if (!dateOfBirth) {
      setError('Date of Birth is required.');
      return;
    }
    if (!email.trim()) {
      setError('Email address is required.');
      return;
    }
    if (!password) {
      setError('Password is required.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match. Please re-enter.');
      return;
    }

    setLoading(true);
    try {
      await signUpWithEmail({
        firstName: firstName.trim(),
        middleInitial: middleInitial.trim().toUpperCase(),
        lastName: lastName.trim(),
        suffix: suffix.trim(),
        dateOfBirth,
        email: email.trim(),
        chesscomUsername: chesscomUsername.trim(),
        password,
        confirmPassword,
        role: 'student',
      });

      setSuccessMessage('Account created successfully! Redirecting to dashboard...');
      setTimeout(() => {
        navigate('/dashboard');
      }, 900);
    } catch (err) {
      setError(err.message || 'Failed to create account.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth">
      <div className="auth-form" style={{ width: 'min(480px, calc(100% - 48px))' }}>
        <Link to="/" className="wordmark">
          <span className="logo">
            <ChessKnightIcon className="w-5 h-5" />
          </span>
          <span>ChessLogs</span>
        </Link>

        <div className="page-heading">
          <div className="eyebrow">YOUR STUDY ROOM</div>
          <h1 style={{ fontFamily: 'Fraunces, Georgia, serif', fontWeight: 500 }}>
            Create your account
          </h1>
          <p>Start building a better chess practice.</p>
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

        {successMessage && (
          <div className="notice flex items-start gap-2.5 text-xs" role="status">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--primary)' }} />
            <span className="leading-relaxed">{successMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="form">
          <div className="grid gap-1.5">
            <span className="font-medium">Legal Name *</span>
            <div className="grid grid-cols-12 gap-2">
              <div className="col-span-5">
                <input
                  type="text"
                  placeholder="First Name *"
                  aria-label="First Name"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="field"
                  autoComplete="given-name"
                  required
                />
              </div>
              <div className="col-span-2">
                <input
                  type="text"
                  maxLength={2}
                  placeholder="M.I."
                  aria-label="Middle Initial"
                  value={middleInitial}
                  onChange={(e) => setMiddleInitial(e.target.value.toUpperCase())}
                  className="field text-center uppercase"
                />
              </div>
              <div className="col-span-3">
                <input
                  type="text"
                  placeholder="Last Name *"
                  aria-label="Last Name"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="field"
                  autoComplete="family-name"
                  required
                />
              </div>
              <div className="col-span-2">
                <input
                  type="text"
                  placeholder="Suffix"
                  aria-label="Suffix"
                  value={suffix}
                  onChange={(e) => setSuffix(e.target.value)}
                  className="field text-center"
                />
              </div>
            </div>
          </div>

          <div className="grid gap-1.5">
            <span className="font-medium">Date of Birth *</span>
            <div className="grid grid-cols-3 gap-2">
              <select
                required
                aria-label="Birth Month"
                value={dobMonth}
                onChange={(e) => handleDobChange(e.target.value, dobDay, dobYear)}
                className="field"
              >
                <option value="" disabled>
                  Month
                </option>
                {MONTHS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>

              <select
                required
                aria-label="Birth Day"
                value={dobDay}
                onChange={(e) => handleDobChange(dobMonth, e.target.value, dobYear)}
                className="field"
              >
                <option value="" disabled>
                  Day
                </option>
                {Array.from({ length: getDaysInMonth(dobMonth, dobYear) }, (_, i) => {
                  const dayVal = String(i + 1).padStart(2, '0');
                  return (
                    <option key={dayVal} value={dayVal}>
                      {i + 1}
                    </option>
                  );
                })}
              </select>

              <select
                required
                aria-label="Birth Year"
                value={dobYear}
                onChange={(e) => handleDobChange(dobMonth, dobDay, e.target.value)}
                className="field"
              >
                <option value="" disabled>
                  Year
                </option>
                {YEARS.map((y) => (
                  <option key={y} value={String(y)}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label>
              Email *
              <input
                type="email"
                required
                placeholder="name@chesslogs.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="field"
                autoComplete="email"
              />
            </label>

            <label>
              Chess.com Username (Optional)
              <input
                type="text"
                placeholder="Chess.com handle"
                value={chesscomUsername}
                onChange={(e) => setChesscomUsername(e.target.value)}
                className="field"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label>
              Password *
              <div className="flex gap-2">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  placeholder="At least 6 chars"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="field"
                  autoComplete="new-password"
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

            <label>
              Confirm Password *
              <div className="flex gap-2">
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  required
                  placeholder="Re-enter password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="field"
                  style={
                    passwordsMismatch
                      ? { borderColor: '#dc2626' }
                      : passwordsMatch
                      ? { borderColor: 'var(--primary)' }
                      : undefined
                  }
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  className="btn shrink-0"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                >
                  {showConfirmPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </label>
          </div>

          <button type="submit" disabled={loading} className="btn primary">
            {loading ? 'Creating Account...' : 'Create account'}
          </button>
        </form>

        <p className="mt-5">
          Already have an account? <Link to="/login">Log in</Link>
        </p>
      </div>

      <div className="auth-visual">
        <StudyBoard />
        <h2>Good moves start here.</h2>
      </div>
    </div>
  );
}
