import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getCoachCredentials, submitCoachCredential } from '../lib/authStore';
import {
  GraduationCap,
  Award,
  Clock,
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FileText,
  ChevronRight,
  Send,
  HelpCircle,
  ShieldAlert,
} from 'lucide-react';

const FEDERATION_TITLES = [
  'None / Candidate Instructor',
  'Grandmaster (GM)',
  'International Master (IM)',
  'FIDE Master (FM)',
  'Candidate Master (CM)',
  'Woman Grandmaster (WGM)',
  'Woman International Master (WIM)',
  'National Master (NM)',
  'FIDE Senior Trainer (FST)',
  'FIDE Trainer (FT)',
  'FIDE Instructor (FI)',
  'National Instructor (NI)',
  'Certified Club Coach (1800+ ELO)',
];

const SPECIALTIES = [
  'Opening Repertoire & Theory',
  'Middle-game Tactics & Calculation',
  'Endgame Technique & Bridges',
  'Tournament Psychology & Strategy',
  'Youth & Scholastic Foundations',
  'Adult Improver Coaching (1000–1800)',
];

export default function Applications() {
  const { profile, isCoach, isAdmin } = useAuth();

  if (isAdmin) {
    return (
      <div className="max-w-2xl mx-auto py-12">
        <div className="card card-body empty space-y-4">
          <ShieldAlert className="w-12 h-12 text-[var(--primary)]" />
          <div className="eyebrow">ADMINISTRATION</div>
          <h2>Coach Applications</h2>
          <p className="text-sm max-w-lg">
            As a site administrator, you review and approve coach applications from the Admin Command Center — not from this page.
            Coach application management is available under the <strong className="text-[var(--text)]">Coach Applications</strong> tab in your dashboard.
          </p>
          <a href="/admin" className="btn primary">
            <ShieldAlert className="w-4 h-4" />
            <span>Go to Admin Command Center</span>
          </a>
        </div>
      </div>
    );
  }

  const [myCredentials, setMyCredentials] = useState([]);
  const [loading, setLoading] = useState(true);

  const [applicantName, setApplicantName] = useState(profile?.display_name || '');
  const [fideTitle, setFideTitle] = useState('FIDE Instructor (FI)');
  const [federationId, setFederationId] = useState(profile?.chesscom_username || '');
  const [peakRating, setPeakRating] = useState('2050');
  const [experienceYears, setExperienceYears] = useState('4');
  const [specialty, setSpecialty] = useState('Opening Repertoire & Theory');
  const [documentUrl, setDocumentUrl] = useState('');
  const [coachingBio, setCoachingBio] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (profile?.id) {
      const creds = getCoachCredentials(profile.id);
      setMyCredentials(creds);
      setLoading(false);
    }
  }, [profile?.id]);

  const handleSubmitApplication = (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!profile?.id) {
      setErrorMsg('You must be signed in to submit a coach application.');
      return;
    }

    if (!applicantName.trim()) {
      setErrorMsg('Please provide your full legal or coach display name.');
      return;
    }

    if (!documentUrl.trim()) {
      setErrorMsg('Please provide a documentation URL (e.g., FIDE profile, USCF card, certification link).');
      return;
    }

    setSubmitting(true);

    try {
      const newCred = submitCoachCredential({
        coachId: profile.id,
        coachName: applicantName.trim(),
        coachEmail: profile.email || '',
        credentialType: fideTitle,
        issuer: 'Official Chess Federation / Verification Bureau',
        documentUrl: documentUrl.trim(),
        title: fideTitle,
        rating: peakRating.trim(),
        specialty,
        experience: `${experienceYears} years`,
        bio: coachingBio.trim(),
      });

      setMyCredentials((prev) => [newCred, ...prev]);
      setSuccessMsg('Your coach credential application has been submitted to the platform administration queue!');
      setDocumentUrl('');
      setCoachingBio('');
    } catch (err) {
      setErrorMsg(err.message || 'Failed to submit application.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Page Heading */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="page-heading mb-0">
          <div className="eyebrow">
            <Award className="w-4 h-4" />
            <span>COACH ACCREDITATION BUREAU</span>
          </div>
          <h1>Apply to Become an Official Coach</h1>
          <p className="max-w-2xl">
            By default, all ChessLogs accounts are created as Tournament Students. Certified instructors, titled players (GM/IM/FM/NM), and experienced coaches can apply here to unlock Coach Studio tools, publish masterclasses to the Marketplace, and mentor students 1-on-1.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <span className="pill">
            Role: <strong className="ml-1 capitalize text-[var(--primary)]">{profile?.role || 'student'}</strong>
          </span>

          {isCoach && (
            <Link to="/coach" className="btn primary text-xs">
              <GraduationCap className="w-4 h-4" />
              <span>Switch to Coaching Mode</span>
              <ChevronRight className="w-4 h-4" />
            </Link>
          )}

          {isAdmin && (
            <Link to="/admin" className="btn text-xs">
              <ShieldAlert className="w-4 h-4" />
              <span>Review Verification Queue</span>
            </Link>
          )}
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Application Form */}
        <div className="lg:col-span-2 card card-body space-y-5">
          <div>
            <h2 className="text-xl flex items-center gap-2">
              <FileText className="w-5 h-5 text-[var(--primary)]" />
              <span>Coach Accreditation Form</span>
            </h2>
            <p className="text-xs mt-1">
              Provide your chess credentials, tournament history, and teaching experience for administrator evaluation.
            </p>
          </div>

          {successMsg && (
            <div className="notice flex items-center gap-2.5 text-xs font-medium text-[var(--primary)] border border-[var(--border)]">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="p-3.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs flex items-center gap-2.5 font-medium"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmitApplication} className="form max-w-none">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label>
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--secondary)]">
                  Coach Name *
                </span>
                <input
                  type="text"
                  required
                  value={applicantName}
                  onChange={(e) => setApplicantName(e.target.value)}
                  placeholder="Full legal or coaching name"
                  className="field text-xs sm:text-sm"
                />
              </label>

              <label>
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--secondary)]">
                  Contact Email
                </span>
                <input
                  type="email"
                  disabled
                  value={profile?.email || 'user@chesslogs.com'}
                  className="field text-xs sm:text-sm opacity-65 cursor-not-allowed"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label>
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--secondary)]">
                  Accreditation / Title Tier *
                </span>
                <select
                  value={fideTitle}
                  onChange={(e) => setFideTitle(e.target.value)}
                  className="field text-xs sm:text-sm font-medium"
                >
                  {FEDERATION_TITLES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--secondary)]">
                  Chess.com / FIDE / USCF ID *
                </span>
                <input
                  type="text"
                  required
                  value={federationId}
                  onChange={(e) => setFederationId(e.target.value)}
                  placeholder="e.g. magnuscarlsen or FIDE #1503014"
                  className="field text-xs sm:text-sm font-mono"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label>
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--secondary)]">
                  Peak Elo Rating *
                </span>
                <input
                  type="text"
                  required
                  value={peakRating}
                  onChange={(e) => setPeakRating(e.target.value)}
                  placeholder="e.g. 2150"
                  className="field text-xs sm:text-sm font-mono"
                />
              </label>

              <label>
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--secondary)]">
                  Coaching Experience *
                </span>
                <input
                  type="number"
                  min="1"
                  max="50"
                  required
                  value={experienceYears}
                  onChange={(e) => setExperienceYears(e.target.value)}
                  placeholder="Years active"
                  className="field text-xs sm:text-sm font-mono"
                />
              </label>

              <label>
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--secondary)]">
                  Core Curriculum Focus
                </span>
                <select
                  value={specialty}
                  onChange={(e) => setSpecialty(e.target.value)}
                  className="field text-xs sm:text-sm"
                >
                  {SPECIALTIES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label>
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--secondary)]">
                Credential / Verification URL *
              </span>
              <input
                type="url"
                required
                value={documentUrl}
                onChange={(e) => setDocumentUrl(e.target.value)}
                placeholder="https://ratings.fide.com/profile/... or certificate link"
                className="field text-xs sm:text-sm font-mono"
              />
              <span className="text-xs text-[var(--secondary)] font-normal">
                Provide a publicly verifiable link to your FIDE ratings profile, USCF member card, or official coaching diploma.
              </span>
            </label>

            <label>
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--secondary)]">
                Coaching Bio &amp; Philosophy
              </span>
              <textarea
                rows={4}
                value={coachingBio}
                onChange={(e) => setCoachingBio(e.target.value)}
                placeholder="Describe your coaching philosophy, target student rating range, preferred opening repertoires, and any notable tournament pupils..."
                className="field text-xs sm:text-sm"
              />
            </label>

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)]">
              <p className="text-xs">
                Applications are reviewed by platform admins within 24–48 hours.
              </p>

              <button
                type="submit"
                disabled={submitting}
                className="btn primary text-xs"
              >
                <Send className="w-4 h-4" />
                <span>{submitting ? 'Submitting Application...' : 'Submit Application'}</span>
              </button>
            </div>
          </form>
        </div>

        {/* Sidebar: History & Guidelines */}
        <div className="space-y-6">
          <div className="card card-body space-y-4">
            <h3 className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-[var(--primary)]" />
              <span>Your Application History</span>
            </h3>

            {loading ? (
              <p className="text-xs">Checking credentials on file...</p>
            ) : myCredentials.length === 0 ? (
              <div className="empty py-6 border border-dashed border-[var(--border)] rounded-xl">
                <Award className="w-8 h-8 text-[var(--secondary)]" />
                <p className="text-xs font-medium text-[var(--text)]">No applications submitted yet.</p>
                <p className="text-xs">Fill out the form on the left to apply for certified coach status.</p>
              </div>
            ) : (
              <div className="stack">
                {myCredentials.map((cred) => {
                  const isVerified = cred.verification_status === 'verified';
                  const isRejected = cred.verification_status === 'rejected';

                  return (
                    <div
                      key={cred.id}
                      className="p-3.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="font-semibold text-xs text-[var(--text)] block">
                            {cred.credential_type || 'Coach Credential'}
                          </span>
                          <span className="text-[11px] text-[var(--secondary)]">
                            Submitted: {new Date(cred.submitted_at).toLocaleDateString()}
                          </span>
                        </div>

                        <span
                          className={`pill text-[10px] uppercase tracking-wider ${
                            isVerified
                              ? 'text-[var(--primary)]'
                              : isRejected
                              ? 'bg-rose-500/10 text-rose-500'
                              : ''
                          }`}
                        >
                          {cred.verification_status}
                        </span>
                      </div>

                      {cred.document_url && (
                        <a
                          href={cred.document_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-[var(--primary)] hover:underline font-mono"
                        >
                          <span>View submitted verification document</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}

                      {isRejected && cred.rejection_reason && (
                        <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-xs text-rose-500 space-y-1">
                          <strong className="block">Admin Feedback:</strong>
                          <span>{cred.rejection_reason}</span>
                        </div>
                      )}

                      {isVerified && (
                        <div className="notice mb-0 text-xs text-[var(--primary)] flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>Approved &amp; verified. Your account tier is upgraded to Coach!</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="card card-body space-y-4">
            <h3 className="flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-[var(--primary)]" />
              <span>Accreditation Guidelines</span>
            </h3>

            <div className="space-y-3 text-xs leading-relaxed">
              <div className="space-y-1">
                <strong className="text-[var(--text)] block">1. Who is eligible?</strong>
                <p>
                  Any player holding an official FIDE title (GM, IM, FM, CM), national federation title (NM), or recognized instructor license (FST, FT, FI, NI).
                </p>
              </div>

              <div className="space-y-1">
                <strong className="text-[var(--text)] block">2. What can Coaches do?</strong>
                <p>
                  Coaches can create MoveTrainer &amp; video curriculum, list courses in the public Marketplace, review games, and offer private 1-on-1 mentorship.
                </p>
              </div>

              <div className="space-y-1">
                <strong className="text-[var(--text)] block">3. Can students still study courses?</strong>
                <p>
                  Yes! All students can freely browse the Marketplace, enroll in courses, and study with MoveTrainer regardless of coach status.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
