import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  fetchChesscomProfile,
  fetchChesscomStats,
  generateVerificationCode,
} from '../lib/chesscom';
import { replaceSyncedChesscomGames } from '../lib/db';
import { formatCompositeName } from '../lib/authStore';
import { APP_CONFIG } from '../config/engine';
import {
  ShieldCheck,
  ExternalLink,
  RefreshCw,
  Copy,
  CheckCircle2,
  AlertCircle,
  Trophy,
  Zap,
  Flame,
  Clock,
  Save,
  GraduationCap,
  ChevronRight,
  Award,
  BookOpen,
} from 'lucide-react';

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

export default function Profile() {
  const { profile, updateProfile, isCoach, isAdmin } = useAuth();

  const [displayName, setDisplayName] = useState(profile?.display_name || '');
  const [firstName, setFirstName] = useState(profile?.first_name || '');
  const [middleInitial, setMiddleInitial] = useState(profile?.middle_initial || '');
  const [lastName, setLastName] = useState(profile?.last_name || '');
  const [suffix, setSuffix] = useState(profile?.suffix || '');
  const [dateOfBirth, setDateOfBirth] = useState(profile?.date_of_birth || '');
  const [dobMonth, setDobMonth] = useState('');
  const [dobDay, setDobDay] = useState('');
  const [dobYear, setDobYear] = useState('');
  const [bio, setBio] = useState(profile?.bio || '');
  const [chesscomInput, setChesscomInput] = useState(profile?.chesscom_username || '');
  const [verificationCode, setVerificationCode] = useState('');
  const [copied, setCopied] = useState(false);

  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [verifyMessage, setVerifyMessage] = useState(null);

  const [chesscomData, setChesscomData] = useState(null);
  const [statsData, setStatsData] = useState(null);
  const [loadingStats, setLoadingStats] = useState(false);

  useEffect(() => {
    if (chesscomInput) {
      setVerificationCode(generateVerificationCode(chesscomInput));
    }
  }, [chesscomInput]);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.display_name || '');
      setFirstName(profile.first_name || '');
      setMiddleInitial(profile.middle_initial || '');
      setLastName(profile.last_name || '');
      setSuffix(profile.suffix || '');
      setDateOfBirth(profile.date_of_birth || '');
      if (profile.date_of_birth && profile.date_of_birth.includes('-')) {
        const [y, m, d] = profile.date_of_birth.split('-');
        setDobYear(y || '');
        setDobMonth(m || '');
        setDobDay(d || '');
      }
      setBio(profile.bio || '');
      setChesscomInput(profile.chesscom_username || '');
    }
  }, [profile]);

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

  const loadChesscomData = async (username) => {
    if (!username) return;
    setLoadingStats(true);
    try {
      const [prof, stats] = await Promise.all([
        fetchChesscomProfile(username).catch(() => null),
        fetchChesscomStats(username).catch(() => null),
      ]);
      setChesscomData(prof);
      setStatsData(stats);
    } catch (err) {
      // handled gracefully
    } finally {
      setLoadingStats(false);
    }
  };

  useEffect(() => {
    if (profile?.chesscom_username) {
      loadChesscomData(profile.chesscom_username);
    }
  }, [profile?.chesscom_username]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    setSaveSuccess(false);
    try {
      const computedDefault = formatCompositeName({
        firstName,
        middleInitial,
        lastName,
        suffix,
      });
      const finalDisplayName = displayName.trim() || computedDefault;

      await updateProfile({
        display_name: finalDisplayName,
        first_name: firstName.trim(),
        middle_initial: middleInitial.trim().toUpperCase(),
        last_name: lastName.trim(),
        suffix: suffix.trim(),
        date_of_birth: dateOfBirth,
        bio,
      });
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err) {
      // handled gracefully
    } finally {
      setIsSaving(false);
    }
  };

  const linkChesscomUsername = async (liveProfile) => {
    const nextUsername = liveProfile?.username || chesscomInput.trim();
    const prevUsername = profile?.chesscom_username || '';

    await updateProfile({
      chesscom_username: nextUsername,
      avatar_url: liveProfile?.avatar || profile?.avatar_url,
    });

    if (profile?.id && prevUsername.toLowerCase() !== nextUsername.toLowerCase()) {
      await replaceSyncedChesscomGames(profile.id, []);
    }

    await loadChesscomData(nextUsername);
    return nextUsername;
  };

  const handleVerifyBio = async () => {
    if (!chesscomInput.trim()) return;
    setIsVerifying(true);
    setVerifyMessage(null);

    try {
      const liveProfile = await fetchChesscomProfile(chesscomInput.trim());
      const bioText = (liveProfile?.bio || '').toLowerCase();
      const codeToFind = verificationCode.toLowerCase();

      if (bioText.includes(codeToFind) || APP_CONFIG.verificationMethod === 'trusted') {
        const linked = await linkChesscomUsername(liveProfile);
        setVerifyMessage({
          type: 'success',
          text: `Success! Linked @${linked}. Previous Chess.com games were cleared — open Games and sync to load this account.`,
        });
      } else {
        setVerifyMessage({
          type: 'error',
          text: `Verification code was not found in @${chesscomInput}'s Chess.com bio. Please paste "${verificationCode}" into your bio and try again, or click "Link Account".`,
        });
      }
    } catch (err) {
      setVerifyMessage({
        type: 'error',
        text: err.message || 'Verification check failed. Please check the username.',
      });
    } finally {
      setIsVerifying(false);
    }
  };

  const handleQuickLink = async () => {
    if (!chesscomInput.trim()) return;
    setIsVerifying(true);
    setVerifyMessage(null);
    try {
      const liveProfile = await fetchChesscomProfile(chesscomInput.trim());
      const linked = await linkChesscomUsername(liveProfile);
      setVerifyMessage({
        type: 'success',
        text: `Linked @${linked} via trusted ownership. Previous Chess.com games were cleared — open Games and sync to load this account.`,
      });
    } catch (err) {
      setVerifyMessage({
        type: 'error',
        text: err.message || 'Could not find that Chess.com user.',
      });
    } finally {
      setIsVerifying(false);
    }
  };

  const copyVerificationCode = () => {
    navigator.clipboard.writeText(verificationCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const ratingCards = [
    { label: 'Rapid', icon: Clock, stat: statsData?.chess_rapid },
    { label: 'Blitz', icon: Zap, stat: statsData?.chess_blitz },
    { label: 'Bullet', icon: Flame, stat: statsData?.chess_bullet },
    { label: 'Daily', icon: Trophy, stat: statsData?.chess_daily },
  ];

  return (
    <div className="space-y-8">
      <div className="page-heading">
        <div className="eyebrow">SETTINGS</div>
        <h1>Profile &amp; Settings</h1>
        <p>Manage your platform identity, Chess.com game synchronization, and coaching credentials.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Left Column: Identity Form & Coach Status */}
        <div className="space-y-6">
          <div className="card card-body space-y-6">
            <div className="flex items-center gap-4">
              <img
                src={
                  profile?.avatar_url ||
                  'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80'
                }
                alt={profile?.display_name || 'Profile'}
                className="w-16 h-16 rounded-full object-cover border-2 border-[var(--primary)] shrink-0"
              />
              <div className="min-w-0">
                <h2 className="text-lg truncate">{profile?.display_name || 'Chess Enthusiast'}</h2>
                <div className="flex flex-wrap items-center gap-2 mt-1">
                  <span className="pill uppercase text-[11px] font-mono text-[var(--primary)]">
                    {profile?.role || 'student'}
                  </span>
                  {profile?.chesscom_username ? (
                    <span className="text-xs text-[var(--primary)] font-mono font-medium flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      @{profile.chesscom_username}
                    </span>
                  ) : (
                    <span className="text-xs text-[var(--secondary)]">No Chess.com linked</span>
                  )}
                </div>
              </div>
            </div>

            <form onSubmit={handleSaveProfile} className="form pt-5 border-t border-[var(--border)]">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[var(--secondary)]">
                    Display Name
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const auto = formatCompositeName({
                        firstName,
                        middleInitial,
                        lastName,
                        suffix,
                      });
                      if (auto) setDisplayName(auto);
                    }}
                    className="text-xs text-[var(--primary)] hover:underline font-medium"
                  >
                    Auto-fill from Full Name
                  </button>
                </div>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="field text-sm"
                  placeholder="Your display name or handle"
                  required
                />
                <p className="text-xs mt-1">
                  Configure how your name appears across the dashboard, leaderboards, and coach records.
                </p>
              </div>

              <div className="space-y-3 pt-1">
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--secondary)] block">
                  Full Name Composite
                </span>

                <div className="grid grid-cols-12 gap-2">
                  <label className="col-span-5">
                    <span className="text-[11px] font-semibold uppercase text-[var(--secondary)]">
                      First Name
                    </span>
                    <input
                      type="text"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      className="field text-xs"
                      required
                    />
                  </label>

                  <label className="col-span-2">
                    <span className="text-[11px] font-semibold uppercase text-[var(--secondary)]">
                      M.I.
                    </span>
                    <input
                      type="text"
                      maxLength={2}
                      value={middleInitial}
                      onChange={(e) => setMiddleInitial(e.target.value.toUpperCase())}
                      className="field text-xs text-center font-bold"
                    />
                  </label>

                  <label className="col-span-5">
                    <span className="text-[11px] font-semibold uppercase text-[var(--secondary)]">
                      Last Name
                    </span>
                    <input
                      type="text"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      className="field text-xs"
                      required
                    />
                  </label>
                </div>

                <label className="w-full sm:w-1/2">
                  <span className="text-[11px] font-semibold uppercase text-[var(--secondary)]">
                    Suffix
                  </span>
                  <select
                    value={suffix}
                    onChange={(e) => setSuffix(e.target.value)}
                    className="field text-xs"
                  >
                    <option value="">None</option>
                    <option value="Jr.">Jr.</option>
                    <option value="Sr.">Sr.</option>
                    <option value="II">II</option>
                    <option value="III">III</option>
                    <option value="IV">IV</option>
                    <option value="V">V</option>
                  </select>
                </label>
              </div>

              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--secondary)] block mb-1">
                  Date of Birth
                </span>
                <div className="grid grid-cols-3 gap-2">
                  <select
                    aria-label="Birth month"
                    value={dobMonth}
                    onChange={(e) => handleDobChange(e.target.value, dobDay, dobYear)}
                    className="field text-xs"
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
                    aria-label="Birth day"
                    value={dobDay}
                    onChange={(e) => handleDobChange(dobMonth, e.target.value, dobYear)}
                    className="field text-xs"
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
                    aria-label="Birth year"
                    value={dobYear}
                    onChange={(e) => handleDobChange(dobMonth, dobDay, e.target.value)}
                    className="field text-xs"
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

              <label>
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--secondary)]">
                  Bio &amp; Study Goals
                </span>
                <textarea
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  className="field text-sm"
                  placeholder="Describe your current study goals, rating target, opening rep..."
                />
              </label>

              <div className="flex items-center justify-between pt-2">
                <button type="submit" disabled={isSaving} className="btn primary text-sm">
                  <Save className="w-4 h-4" />
                  <span>{isSaving ? 'Saving...' : 'Save Profile'}</span>
                </button>
                {saveSuccess && (
                  <span className="text-xs text-[var(--primary)] flex items-center gap-1 font-semibold">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Updated!</span>
                  </span>
                )}
              </div>
            </form>
          </div>

          {!isAdmin &&
            (!isCoach ? (
              <div className="card card-body space-y-3 bg-[var(--surface)]">
                <div className="flex items-center gap-3">
                  <div className="tile">
                    <Award className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold">Become an Official Coach</h3>
                    <p className="text-xs">All accounts start as Students. Apply with your titles to teach.</p>
                  </div>
                </div>
                <Link to="/applications" className="btn primary w-full text-xs">
                  <span>Become a Coach</span>
                  <ChevronRight className="w-4 h-4" />
                </Link>
              </div>
            ) : (
              <div className="card card-body space-y-3 bg-[var(--surface)]">
                <div className="flex items-center gap-3">
                  <div className="tile">
                    <GraduationCap className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-semibold">Coach Accreditation Verified</h3>
                      <span className="pill text-[10px] uppercase text-[var(--primary)]">Active</span>
                    </div>
                    <p className="text-xs">You are an approved and verified coach.</p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Link to="/coach" className="btn primary text-xs">
                    <GraduationCap className="w-4 h-4" />
                    <span>Coaching Mode</span>
                  </Link>
                  <Link to="/dashboard" className="btn text-xs">
                    <BookOpen className="w-4 h-4 text-[var(--primary)]" />
                    <span>Student Mode</span>
                  </Link>
                </div>
              </div>
            ))}

          <div className="card card-body text-xs space-y-2">
            <div className="flex items-center gap-1.5 text-[var(--text)] font-semibold">
              <AlertCircle className="w-4 h-4 text-[var(--primary)]" />
              <span>Chess.com Identity Architecture</span>
            </div>
            <p className="leading-relaxed">
              Chess.com’s Public API is unauthenticated and read-only. ChessLogs uses secure authentication with lightweight ownership linking.
            </p>
            <div className="text-[11px] font-mono text-[var(--secondary)]">
              Config flag: <code>VITE_CHESSCOM_OAUTH_ENABLED={String(APP_CONFIG.chesscomOAuthEnabled)}</code>
            </div>
          </div>
        </div>

        {/* Right Column: Chess.com Linking & Live Ratings */}
        <div className="lg:col-span-2 space-y-6">
          <div className="card card-body space-y-5">
            <div>
              <h2 className="text-xl flex items-center gap-2">
                <span>Chess.com Account Linking</span>
                {profile?.chesscom_username && (
                  <span className="pill text-xs text-[var(--primary)]">Verified</span>
                )}
              </h2>
              <p className="text-xs mt-1">
                Link your username to unlock game sync, Stockfish reviews, and coach progress tracking.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <label className="sm:col-span-2 grid gap-1">
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--secondary)]">
                  Chess.com Username
                </span>
                <input
                  type="text"
                  value={chesscomInput}
                  onChange={(e) => setChesscomInput(e.target.value)}
                  placeholder="e.g. hikaru, magnuscarlsen, danielnaroditsky"
                  className="field text-sm font-mono w-full"
                />
              </label>

              <button
                type="button"
                onClick={handleQuickLink}
                disabled={isVerifying || !chesscomInput.trim()}
                className="btn primary w-full text-xs"
              >
                {isVerifying ? 'Checking...' : 'Link Account'}
              </button>
            </div>

            {chesscomInput && (
              <div className="p-4 rounded-xl bg-[var(--surface)] border border-[var(--border)] space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--text)]">Optional Bio Ownership Check:</span>
                  <button
                    type="button"
                    onClick={copyVerificationCode}
                    className="inline-flex items-center gap-1 text-[var(--primary)] hover:underline font-semibold"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{copied ? 'Copied!' : 'Copy Code'}</span>
                  </button>
                </div>
                <div className="p-2.5 rounded-lg bg-[var(--bg)] border border-[var(--border)] font-mono text-xs text-[var(--primary)] font-semibold break-all">
                  {verificationCode}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                  <span className="text-[var(--secondary)]">
                    Paste this into your Chess.com bio, then click &quot;Verify Bio Check&quot;.
                  </span>
                  <button
                    type="button"
                    onClick={handleVerifyBio}
                    disabled={isVerifying}
                    className="btn text-xs"
                  >
                    Verify Bio Check
                  </button>
                </div>
              </div>
            )}

            {verifyMessage && (
              <div
                role="status"
                className={`p-3 rounded-lg text-xs flex items-center gap-2 font-medium border ${
                  verifyMessage.type === 'success'
                    ? 'bg-[var(--subtle)] text-[var(--primary)] border-[var(--border)]'
                    : 'bg-rose-500/10 text-rose-500 border-rose-500/30'
                }`}
              >
                {verifyMessage.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{verifyMessage.text}</span>
              </div>
            )}
          </div>

          <div className="card card-body space-y-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-xl flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-[var(--primary)]" />
                  <span>Chess.com Ratings &amp; Stats</span>
                </h2>
                <p className="text-xs mt-1">
                  Synchronized live from{' '}
                  <code>api.chess.com/pub/player/{profile?.chesscom_username || 'username'}/stats</code>
                </p>
              </div>

              {profile?.chesscom_username && (
                <button
                  type="button"
                  onClick={() => loadChesscomData(profile.chesscom_username)}
                  disabled={loadingStats}
                  className="icon border border-[var(--border)]"
                  title="Refresh Public API Stats"
                  aria-label="Refresh Public API Stats"
                >
                  <RefreshCw className={`w-4 h-4 ${loadingStats ? 'animate-spin text-[var(--primary)]' : ''}`} />
                </button>
              )}
            </div>

            {loadingStats ? (
              <div className="empty py-10">
                <RefreshCw className="w-6 h-6 animate-spin text-[var(--primary)]" />
                <span className="text-sm text-[var(--secondary)]">
                  Fetching live ratings from Chess.com Public API...
                </span>
              </div>
            ) : statsData ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {ratingCards.map(({ label, icon: IconComponent, stat }) => (
                  <div
                    key={label}
                    className="p-4 rounded-xl bg-[var(--surface)] border border-[var(--border)] space-y-2"
                  >
                    <div className="flex items-center justify-between text-[var(--secondary)]">
                      <span className="text-xs font-semibold uppercase tracking-wider">{label}</span>
                      <IconComponent className="w-4 h-4 text-[var(--primary)]" />
                    </div>
                    <div className="text-2xl font-bold text-[var(--text)]">
                      {stat?.last?.rating || '—'}
                    </div>
                    <div className="text-xs text-[var(--secondary)] flex justify-between font-medium">
                      <span>Best: {stat?.best?.rating || '—'}</span>
                      <span>
                        W: {stat?.record?.win || 0} / L: {stat?.record?.loss || 0}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty py-8 border border-dashed border-[var(--border)] rounded-xl">
                <p className="text-xs">
                  No stats available. Link a valid Chess.com username above to load ratings automatically.
                </p>
              </div>
            )}

            {chesscomData && (
              <div className="p-4 rounded-xl bg-[var(--surface)] border border-[var(--border)] flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-3">
                  <img
                    src={chesscomData.avatar || profile?.avatar_url}
                    alt=""
                    className="w-10 h-10 rounded-full border border-[var(--border)] object-cover"
                  />
                  <div>
                    <div className="font-semibold text-[var(--text)] flex items-center gap-1.5">
                      <span>{chesscomData.name || chesscomData.username}</span>
                      {chesscomData.title && (
                        <span className="pill font-mono text-[10px] text-[var(--primary)]">
                          {chesscomData.title}
                        </span>
                      )}
                    </div>
                    <div className="text-[var(--secondary)]">
                      Member since {new Date(chesscomData.joined * 1000).toLocaleDateString()}
                    </div>
                  </div>
                </div>

                <a
                  href={chesscomData.url}
                  target="_blank"
                  rel="noreferrer"
                  className="btn text-xs"
                >
                  <span>View on Chess.com</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
