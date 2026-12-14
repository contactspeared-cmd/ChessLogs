import React, { useState, useMemo } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  getAllAccounts,
  getCoachCredentials,
  applyStudentEnrollment,
  getStudentEnrollments,
} from '../lib/authStore';
import { getAllMarketplaceCourses, enrollInCourse } from '../lib/db';
import {
  ShieldCheck,
  Award,
  BookOpen,
  CheckCircle2,
  FileText,
  ExternalLink,
  Mail,
  ArrowLeft,
  X,
  AlertCircle,
} from 'lucide-react';

export default function CoachProfile() {
  const { id } = useParams();
  const { profile } = useAuth();
  const navigate = useNavigate();

  const [showApplyModal, setShowApplyModal] = useState(false);
  const [studentElo, setStudentElo] = useState(profile?.current_elo || 1200);
  const [goals, setGoals] = useState(
    'Aiming to build a strong classical opening repertoire and improve tactical calculation.'
  );
  const [notes, setNotes] = useState(
    'Available for weekly game reviews and interactive Stockfish analysis sessions.'
  );
  const [submitting, setSubmitting] = useState(false);
  const [applySuccess, setApplySuccess] = useState(false);
  const [applyError, setApplyError] = useState('');

  const accounts = useMemo(() => getAllAccounts(), []);
  const coach = useMemo(() => {
    return (
      accounts.find((a) => a.id === id) ||
      accounts.find((a) => a.role === 'coach') || {
        id: 'coach-magnus-uuid',
        display_name: 'Magnus C. Carlsen',
        role: 'coach',
        bio: 'FIDE Grandmaster, Senior Trainer, and former World Chess Champion. Mentoring competitive tournament players.',
        avatar_url:
          'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
        chesscom_username: 'magnuscarlsen',
        elo_rating: 2850,
        min_student_elo: 1300,
        coaching_standards:
          'Mastery of opening principles, tactical pattern recognition, pawn structures, and endgame fundamentals.',
      }
    );
  }, [accounts, id]);

  const credentials = useMemo(() => {
    const creds = getCoachCredentials(coach.id);
    return creds.length > 0
      ? creds
      : [
          {
            id: 'cred-fide-01',
            credential_type: 'FIDE Senior Trainer License',
            issuer: 'FIDE Qualification Commission',
            document_url: 'https://ratings.fide.com',
            verification_status: 'verified',
            submitted_at: '2026-01-05T00:00:00.000Z',
          },
        ];
  }, [coach.id]);

  const authoredCourses = useMemo(() => {
    const all = getAllMarketplaceCourses();
    return all.filter((c) => c.created_by === coach.id || !c.created_by);
  }, [coach.id]);

  const myEnrollment = useMemo(() => {
    if (!profile?.id) return null;
    const allEnr = getStudentEnrollments();
    return allEnr.find((e) => e.student_id === profile.id && e.coach_id === coach.id);
  }, [profile?.id, coach.id]);

  const handleApply = (e) => {
    e.preventDefault();
    if (!profile?.id) {
      navigate('/login');
      return;
    }
    setSubmitting(true);
    setApplyError('');
    try {
      applyStudentEnrollment({
        studentId: profile.id,
        studentName: profile.display_name || 'Student',
        studentEmail: profile.email || '',
        studentElo: parseInt(studentElo, 10) || 1200,
        coachId: coach.id,
        coachName: coach.display_name,
        notes: `Goals: ${goals} | Schedule/Notes: ${notes}`,
      });
      setApplySuccess(true);
      setTimeout(() => {
        setShowApplyModal(false);
        setApplySuccess(false);
      }, 1500);
    } catch (err) {
      setApplyError(err.message || 'Failed to submit application.');
    } finally {
      setSubmitting(false);
    }
  };

  const initials = (coach.display_name || 'Coach')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('');

  return (
    <div className="wrap inner space-y-8">
      <div>
        <Link to="/marketplace" className="btn ghost inline-flex">
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Course Marketplace</span>
        </Link>
      </div>

      <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
        <div className="flex flex-col sm:flex-row items-start gap-5">
          {coach.avatar_url ? (
            <img
              src={coach.avatar_url}
              alt={coach.display_name}
              className="avatar large object-cover shrink-0"
              style={{ border: '1px solid var(--border)' }}
            />
          ) : (
            <div className="avatar large shrink-0">{initials}</div>
          )}

          <div className="page-heading mb-0">
            <div className="eyebrow flex-wrap">
              <ShieldCheck className="w-4 h-4" />
              <span>VERIFIED FIDE INSTRUCTOR · {coach.elo_rating || 2850} ELO</span>
              {coach.chesscom_username && (
                <a
                  href={`https://www.chess.com/member/${coach.chesscom_username}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-mono text-xs"
                  style={{ color: 'var(--secondary)' }}
                >
                  <span>@{coach.chesscom_username}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>

            <h1 style={{ fontFamily: 'Fraunces, Georgia, serif', fontWeight: 500 }}>
              {coach.display_name}
            </h1>
            <p className="max-w-2xl">
              {coach.bio || 'Professional chess coach dedicated to tournament player growth.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3 shrink-0">
          {myEnrollment ? (
            <div className="pill capitalize flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" style={{ color: 'var(--primary)' }} />
              <span>{myEnrollment.review_status} Student</span>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowApplyModal(true)}
              className="btn primary"
            >
              <Award className="w-4 h-4" />
              <span>Apply for 1-on-1 Mentorship</span>
            </button>
          )}

          <Link to={`/messages?recipient=${coach.id}`} className="btn">
            <Mail className="w-4 h-4" />
            <span>Send Message</span>
          </Link>
        </div>
      </div>

      <div className="grid-3">
        <div className="card card-body">
          <p className="eyebrow mb-2">PEAK RATING</p>
          <h2 style={{ fontFamily: 'Fraunces, Georgia, serif', fontWeight: 500 }}>
            {coach.elo_rating || 2850} Elo
          </h2>
          <p className="mt-1">Grandmaster</p>
        </div>

        <div className="card card-body">
          <p className="eyebrow mb-2">AUTHORED MODULES</p>
          <h2 style={{ fontFamily: 'Fraunces, Georgia, serif', fontWeight: 500 }}>
            {authoredCourses.length}
          </h2>
          <p className="mt-1">Free open enrollment</p>
        </div>

        <div className="card card-body">
          <p className="eyebrow mb-2">MIN. STUDENT ELO</p>
          <h2 style={{ fontFamily: 'Fraunces, Georgia, serif', fontWeight: 500 }}>
            {coach.min_student_elo || 1200}
          </h2>
          <p className="mt-1">Recommended level</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="card card-body space-y-4">
          <h3 className="flex items-center gap-2">
            <Award className="w-5 h-5" style={{ color: 'var(--primary)' }} />
            <span>Federation Credentials &amp; Verification</span>
          </h3>

          <div className="stack">
            {credentials.map((cred) => (
              <div
                key={cred.id}
                className="p-3.5 rounded-lg space-y-1 text-xs"
                style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <strong>{cred.credential_type}</strong>
                  <span className="pill uppercase">{cred.verification_status}</span>
                </div>
                <p>Issuer: {cred.issuer || 'Official Federation'}</p>
                {cred.document_url && (
                  <a
                    href={cred.document_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium"
                    style={{ color: 'var(--primary)' }}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>View Federation Document</span>
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="card card-body space-y-4">
          <h3 className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5" style={{ color: 'var(--primary)' }} />
            <span>Coaching Methodology &amp; Standards</span>
          </h3>
          <div
            className="p-4 rounded-lg text-sm leading-relaxed"
            style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
          >
            <p>
              {coach.coaching_standards ||
                'Rigorous opening preparation, weekly tactical problem sets, and post-game engine evaluation reviews.'}
            </p>
          </div>
          <div className="notice mb-0">
            <strong>Open study access:</strong> You do not need to be an accepted private student to study this coach&apos;s interactive courses. Any player can enroll from the marketplace.
          </div>
        </div>
      </div>

      <section className="space-y-4">
        <div className="section-head">
          <div>
            <div className="eyebrow">CURRICULUM</div>
            <h2 className="flex items-center gap-2">
              <BookOpen className="w-6 h-6" style={{ color: 'var(--primary)' }} />
              <span>Masterclasses Authored by {coach.display_name}</span>
            </h2>
          </div>
          <Link to="/marketplace" className="btn">
            Browse All Marketplace →
          </Link>
        </div>

        <div className="grid-3">
          {authoredCourses.map((c, idx) => (
            <article key={c.id} className="card course flex flex-col justify-between">
              <div className={`cover cover-${idx % 3}`}>
                <div className="cover-grid" />
                <span>{(c.trained_side || 'white') === 'white' ? '♘' : '♞'}</span>
                <small>{(c.trained_side || 'White').toUpperCase()} REPERTOIRE</small>
              </div>
              <div className="card-body">
                <h3>{c.title}</h3>
                <p>{c.chapters?.length || 0} Interactive Chapters</p>
                <div className="meta">
                  <span className="pill">Free LMS</span>
                  <button
                    type="button"
                    onClick={() => {
                      if (profile?.id) {
                        enrollInCourse(c.id, profile.id);
                        navigate('/courses');
                      } else {
                        navigate('/login');
                      }
                    }}
                    className="btn primary"
                  >
                    Enroll Free
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {showApplyModal && (
        <div className="overlay" onClick={() => setShowApplyModal(false)}>
          <section
            className="dialog card card-body space-y-4"
            role="dialog"
            aria-modal="true"
            aria-label="Apply for 1-on-1 Mentorship"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 pb-3" style={{ borderBottom: '1px solid var(--border)' }}>
              <div>
                <h2 className="flex items-center gap-2 text-lg">
                  <Award className="w-5 h-5" style={{ color: 'var(--primary)' }} />
                  <span>Apply for 1-on-1 Mentorship</span>
                </h2>
                <p className="text-xs mt-0.5">With Coach {coach.display_name}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowApplyModal(false)}
                className="icon"
                aria-label="Close dialog"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {applySuccess && (
              <div className="notice flex items-center gap-2 text-xs font-medium" role="status">
                <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: 'var(--primary)' }} />
                <span>Application submitted to Coach {coach.display_name} for review!</span>
              </div>
            )}

            {applyError && (
              <div
                className="notice flex items-center gap-2 text-xs font-medium"
                role="alert"
                style={{ border: '1px solid #dc2626', color: '#dc2626', background: 'rgba(220, 38, 38, 0.08)' }}
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{applyError}</span>
              </div>
            )}

            <form onSubmit={handleApply} className="form">
              <label>
                Your Current Elo Rating
                <input
                  type="number"
                  required
                  value={studentElo}
                  onChange={(e) => setStudentElo(e.target.value)}
                  className="field"
                />
              </label>

              <label>
                Primary Chess Goals
                <textarea
                  rows={2}
                  required
                  value={goals}
                  onChange={(e) => setGoals(e.target.value)}
                  className="field"
                />
              </label>

              <label>
                Availability &amp; Notes
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="field"
                />
              </label>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowApplyModal(false)}
                  className="btn"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn primary"
                >
                  {submitting ? 'Submitting...' : 'Send Application'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
