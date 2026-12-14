import { useState, useEffect, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import StatisticsPanel from './StatisticsPanel';
import {
  getAllStudents,
  getCourses,
  saveCourse,
  deleteCourse,
  assignCourseToStudents,
  getCoachCredentials,
  submitCoachCredential,
  getStudentEnrollments,
  reviewStudentEnrollment,
  getGamesForStudent,
} from '../../lib/db';
import PgnImportWizard from '../PgnImportWizard';
import EngineVariationTools from '../EngineVariationTools';
import OpeningBadge from '../OpeningBadge';
import {
  GraduationCap,
  Users,
  BookOpen,
  PlusCircle,
  Trash2,
  Edit,
  ExternalLink,
  CheckCircle2,
  Clock,
  AlertCircle,
  Crosshair,
  Award,
  FileText,
  Search,
  ShieldCheck,
  ChevronRight,
  Eye,
  Zap,
  Sliders,
  CheckSquare,
  Square,
  Save,
  UserCheck,
  BarChart2,
} from 'lucide-react';

export default function CoachDashboard({ onPreviewStudentView }) {
  const { profile, updateProfile } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState('roster');

  const [students, setStudents] = useState([]);
  const [courses, setCourses] = useState([]);
  const [credentials, setCredentials] = useState([]);
  const [enrollments, setEnrollments] = useState([]);
  const [myGames, setMyGames] = useState([]);
  const [loading, setLoading] = useState(true);

  const [studentSearch, setStudentSearch] = useState('');
  const [selectedStudent, setSelectedStudent] = useState(null);

  const [editingCourseId, setEditingCourseId] = useState(null);
  const [courseTitle, setCourseTitle] = useState('');
  const [courseDesc, setCourseDesc] = useState('');
  const [courseType, setCourseType] = useState('walkthrough');
  const [courseOrientation, setCourseOrientation] = useState('white');
  const [courseTrainedSide, setCourseTrainedSide] = useState('white');
  const [courseMinElo, setCourseMinElo] = useState(0);
  const [courseMaxElo, setCourseMaxElo] = useState(3000);
  const [chapters, setChapters] = useState([]);
  const [courseSaving, setCourseSaving] = useState(false);
  const [courseSaveError, setCourseSaveError] = useState('');
  const [showPgnWizard, setShowPgnWizard] = useState(false);

  const [assigningCourse, setAssigningCourse] = useState(null);
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [assigning, setAssigning] = useState(false);
  const [assignSuccess, setAssignSuccess] = useState(false);
  const [assignError, setAssignError] = useState('');

  const [deletingCourse, setDeletingCourse] = useState(null);
  const [deleteConfirmTitle, setDeleteConfirmTitle] = useState('');
  const [deleteReason, setDeleteReason] = useState('');
  const [deleteError, setDeleteError] = useState('');

  const [minStudentElo, setMinStudentElo] = useState(profile?.min_student_elo || 1200);
  const [coachingStandards, setCoachingStandards] = useState(
    profile?.coaching_standards ||
      'Mastery of opening principles, tactical pattern recognition, pawn structures, and endgame fundamentals.'
  );
  const [coachingBio, setCoachingBio] = useState(profile?.bio || '');
  const [standardsSaving, setStandardsSaving] = useState(false);
  const [standardsSuccess, setStandardsSuccess] = useState(false);

  useEffect(() => {
    if (profile) {
      if (profile.min_student_elo !== undefined && profile.min_student_elo !== null) {
        setMinStudentElo(profile.min_student_elo);
      }
      if (profile.coaching_standards !== undefined && profile.coaching_standards !== null) {
        setCoachingStandards(profile.coaching_standards);
      }
      if (profile.bio !== undefined && profile.bio !== null) {
        setCoachingBio(profile.bio);
      }
    }
  }, [profile]);

  const [newCredType, setNewCredType] = useState('FIDE Trainer License');
  const [newCredIssuer, setNewCredIssuer] = useState('FIDE Qualification Commission');
  const [newCredUrl, setNewCredUrl] = useState('');
  const [credSubmitting, setCredSubmitting] = useState(false);
  const [credSuccess, setCredSuccess] = useState(false);

  const loadDashboardData = async () => {
    setLoading(true);
    try {
      const [sData, cData, mgData] = await Promise.all([
        getAllStudents().catch(() => []),
        getCourses({ role: 'admin' }).catch(() => []),
        profile?.id ? getGamesForStudent(profile.id).catch(() => []) : [],
      ]);
      setStudents(sData || []);
      setCourses(cData || []);
      setMyGames(mgData || []);

      const creds = getCoachCredentials(profile?.id);
      setCredentials(creds || []);

      const enrs = getStudentEnrollments(profile?.id);
      setEnrollments(enrs || []);
    } catch (err) {
      // handled gracefully
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, [profile?.id]);

  const totalStudents = students.length;
  const activeTrainingStudents = students.filter((s) =>
    (s.assignments || []).some((a) => (a.progress?.completed_chapter_ids?.length || 0) > 0)
  ).length;

  const coachCourses = courses.filter(
    (c) => c.created_by === profile?.id || !c.created_by || profile?.role === 'admin'
  );

  const allStudentGames = useMemo(() => {
    const list = [];
    students.forEach((s) => {
      (s.games || []).forEach((g) => {
        list.push({ ...g, studentName: s.display_name, studentId: s.id });
      });
    });
    return list;
  }, [students]);

  const reviewedGames = allStudentGames.filter((g) => g.review?.accuracy_white || g.review?.accuracy_black);
  const cohortAvgAccuracy =
    reviewedGames.length > 0
      ? Math.round(
          reviewedGames.reduce(
            (sum, g) => sum + (Number(g.review?.accuracy_white || g.review?.accuracy_black) || 75),
            0
          ) / reviewedGames.length
        )
      : null;

  const pendingEnrollments = enrollments.filter((e) => e.review_status === 'pending');

  const verifiedCredential = credentials.find((c) => c.verification_status === 'verified');
  const pendingCredential = credentials.find((c) => c.verification_status === 'pending');

  const filteredStudents = useMemo(() => {
    if (!studentSearch.trim()) return students;
    const q = studentSearch.toLowerCase();
    return students.filter(
      (s) =>
        s.display_name?.toLowerCase().includes(q) ||
        s.email?.toLowerCase().includes(q) ||
        s.chesscom_username?.toLowerCase().includes(q)
    );
  }, [students, studentSearch]);

  const handleOpenNewCourse = () => {
    setEditingCourseId(null);
    setCourseTitle('');
    setCourseDesc('');
    setCourseType('walkthrough');
    setCourseOrientation('white');
    setCourseTrainedSide('white');
    setCourseMinElo(0);
    setCourseMaxElo(3000);
    setChapters([
      {
        title: 'Chapter 1: Critical Positional Theme',
        description: 'Key opening moves and ideas to study.',
        video_url: '',
        orientation: 'white',
        trained_side: 'white',
        pgn: '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d4 exd4 6. cxd4 Bb4+ *',
        annotations: [{ ply: 12, keyMove: 'Bb4+', comment: 'Check with bishop to challenge the center.' }],
      },
    ]);
    setActiveTab('courseBuilder');
  };

  const handleEditCourse = (course) => {
    setEditingCourseId(course.id);
    setCourseTitle(course.title);
    setCourseDesc(course.description || '');
    setCourseType(course.type || 'walkthrough');
    setCourseOrientation(course.orientation || 'white');
    setCourseTrainedSide(course.trained_side || 'white');
    setCourseMinElo(course.min_elo || 0);
    setCourseMaxElo(course.max_elo || 3000);
    setChapters(
      (course.chapters || []).length > 0
        ? course.chapters.map((ch) => ({
            ...ch,
            orientation: ch.orientation || course.orientation || 'white',
            trained_side: ch.trained_side || course.trained_side || 'white',
          }))
        : [
            {
              title: 'Chapter 1',
              description: '',
              video_url: '',
              orientation: course.orientation || 'white',
              trained_side: course.trained_side || 'white',
              pgn: '',
              annotations: [],
            },
          ]
    );
    setActiveTab('courseBuilder');
  };

  const handleSaveCourse = async (e) => {
    e.preventDefault();
    if (!courseTitle.trim()) return;

    setCourseSaving(true);
    setCourseSaveError('');
    try {
      await saveCourse(
        {
          id: editingCourseId,
          title: courseTitle.trim(),
          description: courseDesc.trim(),
          type: courseType,
          orientation: courseOrientation,
          trained_side: courseTrainedSide,
          min_elo: parseInt(courseMinElo, 10) || 0,
          max_elo: parseInt(courseMaxElo, 10) || 3000,
          created_by: profile?.id,
        },
        chapters.map((ch) => ({
          ...ch,
          orientation: ch.orientation || courseOrientation || 'white',
          trained_side: ch.trained_side || courseTrainedSide || 'white',
        }))
      );

      await loadDashboardData();
      setActiveTab('curriculum');
    } catch (err) {
      setCourseSaveError(err?.message || 'Failed to save course.');
    } finally {
      setCourseSaving(false);
    }
  };

  const handleOpenDeleteModal = (course) => {
    setDeletingCourse(course);
    setDeleteConfirmTitle('');
    setDeleteReason('');
    setDeleteError('');
  };

  const handleConfirmDelete = async () => {
    if (!deletingCourse) return;
    if (deleteConfirmTitle.trim().toLowerCase() !== deletingCourse.title.trim().toLowerCase()) {
      setDeleteError('Course title does not match. Please type the exact title to confirm.');
      return;
    }
    if (!deleteReason.trim()) {
      setDeleteError('Please provide a mandatory reason for deletion before continuing.');
      return;
    }
    try {
      await deleteCourse(deletingCourse.id, {
        reason: deleteReason.trim(),
        deletedBy: profile,
      });
      setDeletingCourse(null);
      setDeleteConfirmTitle('');
      setDeleteReason('');
      setDeleteError('');
      await loadDashboardData();
    } catch (err) {
      setDeleteError(err?.message || 'Failed to delete course. Please try again.');
    }
  };

  const handleAddChapter = () => {
    setChapters([
      ...chapters,
      {
        title: `Chapter ${chapters.length + 1}: Key Variation`,
        description: '',
        video_url: '',
        orientation: courseOrientation,
        trained_side: courseTrainedSide,
        pgn: '',
        annotations: [],
      },
    ]);
  };

  const handleRemoveChapter = (idx) => {
    setChapters(chapters.filter((_, i) => i !== idx));
  };

  const handleOpenAssignModal = (course) => {
    setAssigningCourse(course);
    const alreadyAssigned = students
      .filter((s) => (s.assignments || []).some((a) => a.course_id === course.id))
      .map((s) => s.id);
    setSelectedStudentIds(alreadyAssigned);
    setAssignSuccess(false);
    setAssignError('');
    setAssigning(false);
  };

  const handleToggleStudentSelection = (studentId) => {
    setAssignError('');
    setSelectedStudentIds((prev) =>
      prev.includes(studentId) ? prev.filter((id) => id !== studentId) : [...prev, studentId]
    );
  };

  const handleSaveAssignments = async () => {
    if (!assigningCourse) return;
    setAssigning(true);
    setAssignError('');
    try {
      await assignCourseToStudents(assigningCourse.id, selectedStudentIds);
      setAssignSuccess(true);
      await loadDashboardData();
      setTimeout(() => {
        setAssigningCourse(null);
        setAssignSuccess(false);
      }, 900);
    } catch (err) {
      setAssignError(err.message || 'Failed to update student assignments.');
    } finally {
      setAssigning(false);
    }
  };

  const handleSaveStandards = async (e) => {
    e.preventDefault();
    setStandardsSaving(true);
    setStandardsSuccess(false);
    try {
      await updateProfile({
        min_student_elo: parseInt(minStudentElo, 10) || 0,
        coaching_standards: coachingStandards,
        bio: coachingBio,
      });
      setStandardsSuccess(true);
      setTimeout(() => setStandardsSuccess(false), 3000);
    } catch (err) {
      // handled gracefully
    } finally {
      setStandardsSaving(false);
    }
  };

  const handleSubmitCredential = (e) => {
    e.preventDefault();
    if (!newCredUrl.trim()) return;
    setCredSubmitting(true);
    setCredSuccess(false);
    try {
      submitCoachCredential({
        coachId: profile?.id,
        coachName: profile?.display_name || 'Coach',
        coachEmail: profile?.email || '',
        credentialType: newCredType,
        issuer: newCredIssuer,
        documentUrl: newCredUrl.trim(),
      });
      setCredSuccess(true);
      setNewCredUrl('');
      const updatedCreds = getCoachCredentials(profile?.id);
      setCredentials(updatedCreds);
      setTimeout(() => setCredSuccess(false), 3000);
    } catch (err) {
      // handled gracefully
    } finally {
      setCredSubmitting(false);
    }
  };

  const handleReviewEnrollment = (enrollmentId, status) => {
    reviewStudentEnrollment(enrollmentId, status, `Reviewed by coach ${profile?.display_name}`);
    const updated = getStudentEnrollments(profile?.id);
    setEnrollments(updated);
  };

  const kpiCards = [
    {
      label: 'Active Students',
      value: totalStudents,
      sub: `${activeTrainingStudents} currently active in training`,
      icon: Users,
    },
    {
      label: 'Authored Courses',
      value: coachCourses.length,
      sub: `${coachCourses.reduce((acc, c) => acc + (c.chapters?.length || 0), 0)} total chapters`,
      icon: BookOpen,
    },
    {
      label: 'Cohort Avg Accuracy',
      value: cohortAvgAccuracy ? `${cohortAvgAccuracy}%` : '—',
      sub: `${reviewedGames.length} reviewed student games`,
      icon: Zap,
    },
    {
      label: 'Pending Inquiries',
      value: pendingEnrollments.length,
      sub: pendingEnrollments.length > 0 ? 'Applications awaiting review' : 'All applications resolved',
      icon: UserCheck,
    },
  ];

  const tabItems = [
    { id: 'roster', label: `Student Roster (${students.length})`, icon: Users },
    { id: 'analytics', label: 'Analytics & Telemetry', icon: BarChart2 },
    {
      id: 'curriculum',
      label: `Curriculum Studio (${coachCourses.length})`,
      icon: BookOpen,
      active: activeTab === 'curriculum' || activeTab === 'courseBuilder',
    },
    { id: 'diagnostics', label: `Student Games (${allStudentGames.length})`, icon: Crosshair },
    { id: 'standards', label: 'Coaching Standards & Credentials', icon: Award },
  ];

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="page-heading mb-0">
          <div className="flex items-center gap-2 flex-wrap mb-2">
            <span className="eyebrow">
              <GraduationCap className="w-4 h-4" />
              <span>COACH COMMAND STUDIO</span>
            </span>
            {verifiedCredential ? (
              <span className="pill text-[var(--primary)] flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Verified FIDE / USCF Coach</span>
              </span>
            ) : pendingCredential ? (
              <span className="pill flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                <span>Credential Pending Admin Review</span>
              </span>
            ) : (
              <span className="pill">Independent Instructor</span>
            )}
            {profile?.chesscom_username && (
              <span className="text-xs text-[var(--secondary)] font-mono">
                @{profile.chesscom_username}
              </span>
            )}
          </div>

          <h1>Welcome, Coach {profile?.display_name || 'Instructor'}!</h1>
          <p className="max-w-2xl">
            Manage your student cohorts, author interactive curriculum walkthroughs with Stockfish 18 NNUE, and monitor performance analytics across your training roster.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button type="button" onClick={handleOpenNewCourse} className="btn primary text-xs">
            <PlusCircle className="w-4 h-4" />
            <span>Author Course</span>
          </button>

          <Link to="/dashboard" className="btn text-xs" title="Switch to Student Mode">
            <BookOpen className="w-4 h-4 text-[var(--primary)]" />
            <span>Switch to Student Mode</span>
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map(({ label, value, sub, icon: IconComp }) => (
          <div key={label} className="card card-body flex items-center justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--secondary)] block">
                {label}
              </span>
              <div className="text-2xl font-bold text-[var(--text)]">{value}</div>
              <p className="text-xs truncate">{sub}</p>
            </div>
            <div className="tile">
              <IconComp className="w-5 h-5" />
            </div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="tabs">
        {tabItems.map((tab) => {
          const IconComp = tab.icon;
          const isActive = tab.active ?? activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-pressed={isActive}
              onClick={() => setActiveTab(tab.id)}
              className="inline-flex items-center gap-2 text-xs sm:text-sm"
            >
              <IconComp className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab: Roster */}
      {activeTab === 'roster' && (
        <div className="space-y-6">
          <div className="toolbar justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[var(--secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search students by name, email, or Chess.com handle..."
                aria-label="Search students"
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                className="field w-full pl-10 text-xs sm:text-sm"
              />
            </div>
            <div className="text-xs text-[var(--secondary)]">
              Showing {filteredStudents.length} of {students.length} enrolled students
            </div>
          </div>

          {filteredStudents.length === 0 ? (
            <div className="card empty">
              <Users className="w-8 h-8 text-[var(--secondary)]" />
              <h3>No students found matching your criteria.</h3>
            </div>
          ) : (
            <div className="grid-3">
              {filteredStudents.map((student) => {
                const assigned = student.assignments || [];
                const games = student.games || [];
                const winCount = games.filter((g) => g.result === 'win').length;
                const winRate = games.length > 0 ? Math.round((winCount / games.length) * 100) : 0;
                const activeCount = assigned.filter(
                  (a) => (a.progress?.completed_chapter_ids?.length || 0) > 0
                ).length;
                const progressPct =
                  assigned.length > 0 ? Math.min(100, Math.round((activeCount / assigned.length) * 100)) : 0;

                return (
                  <article key={student.id} className="card card-body flex flex-col justify-between gap-4">
                    <div className="space-y-3">
                      <div className="flex items-center gap-3">
                        <img
                          src={
                            student.avatar_url ||
                            'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100&auto=format&fit=crop&q=80'
                          }
                          alt={student.display_name}
                          className="w-11 h-11 rounded-full object-cover border border-[var(--border)] shrink-0"
                        />
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold truncate">{student.display_name}</h3>
                          <div className="text-xs text-[var(--secondary)] flex items-center gap-1.5 flex-wrap">
                            {student.chesscom_username ? (
                              <a
                                href={`https://www.chess.com/member/${student.chesscom_username}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[var(--primary)] hover:underline flex items-center gap-0.5"
                              >
                                <span>@{student.chesscom_username}</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            ) : (
                              <span>No Chess.com link</span>
                            )}
                            <span>•</span>
                            <span className="font-mono font-semibold">{student.current_elo || 1200} Elo</span>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-center text-xs">
                        <div>
                          <div className="text-[10px] text-[var(--secondary)] uppercase font-semibold">Games</div>
                          <div className="font-bold text-[var(--text)]">{games.length}</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-[var(--secondary)] uppercase font-semibold">Win Rate</div>
                          <div className="font-bold text-[var(--primary)]">{winRate}%</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-[var(--secondary)] uppercase font-semibold">Courses</div>
                          <div className="font-bold text-[var(--text)]">{assigned.length}</div>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs text-[var(--secondary)]">
                          <span>Curriculum Progress</span>
                          <span className="font-mono">{activeCount} active</span>
                        </div>
                        <progress value={progressPct} max="100" className="my-0" />
                      </div>
                    </div>

                    <div className="pt-3 border-t border-[var(--border)] flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedStudent(student)}
                        className="text-xs font-semibold text-[var(--primary)] hover:underline flex items-center gap-1"
                      >
                        <span>Inspect Student</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (coachCourses.length > 0) {
                            handleOpenAssignModal(coachCourses[0]);
                          } else {
                            setActiveTab('curriculum');
                          }
                        }}
                        className="btn text-xs min-h-[34px] px-3"
                      >
                        Assign Module
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab: Analytics */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          <StatisticsPanel
            role="coach"
            students={students}
            courses={coachCourses}
            credentials={credentials}
            enrollments={enrollments}
            myGames={myGames}
            profile={profile}
          />
        </div>
      )}

      {/* Tab: Curriculum */}
      {activeTab === 'curriculum' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-xl flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-[var(--primary)]" />
                <span>Coach Curriculum Studio</span>
              </h2>
              <p className="text-xs mt-0.5">
                Build masterclasses, tactical repertoires, and interactive move walkthroughs for your students.
              </p>
            </div>
            <button type="button" onClick={handleOpenNewCourse} className="btn primary text-xs">
              <PlusCircle className="w-4 h-4" />
              <span>Create New Course</span>
            </button>
          </div>

          {coachCourses.length === 0 ? (
            <div className="card empty">
              <BookOpen className="w-10 h-10 text-[var(--secondary)]" />
              <h3>No courses authored yet</h3>
              <p className="text-xs max-w-sm">
                Start crafting your curriculum by clicking &quot;Create New Course&quot; above.
              </p>
            </div>
          ) : (
            <div className="grid-3">
              {coachCourses.map((course) => {
                const assignedCount = students.filter((s) =>
                  (s.assignments || []).some((a) => a.course_id === course.id)
                ).length;

                return (
                  <article key={course.id} className="card card-body flex flex-col justify-between gap-4">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="pill text-[11px] uppercase tracking-wider text-[var(--primary)]">
                          {course.type === 'walkthrough' ? 'Interactive Board' : 'Video Lecture'}
                        </span>
                        <span className="text-xs text-[var(--secondary)] font-mono">
                          {course.chapters?.length || 0} chapters
                        </span>
                      </div>

                      <h3 className="text-base">{course.title}</h3>
                      <p className="text-xs line-clamp-2 leading-relaxed">
                        {course.description || 'No description provided.'}
                      </p>

                      <div className="flex items-center gap-2 flex-wrap pt-1">
                        <span className="pill font-mono text-[11px]">
                          Elo {course.min_elo || 0} – {course.max_elo || 3000}
                        </span>
                        <span className="pill capitalize text-[11px]">
                          Side: {course.trained_side || 'white'}
                        </span>
                        <span className="pill text-[11px]">
                          {assignedCount > 0 ? `${assignedCount} assigned` : 'Unassigned'}
                        </span>
                      </div>
                    </div>

                    <div className="pt-4 border-t border-[var(--border)] space-y-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleEditCourse(course)}
                          className="btn flex-1 text-xs"
                          title="Edit course details and chapters"
                        >
                          <Edit className="w-3.5 h-3.5 text-[var(--primary)]" />
                          <span>Edit Course</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenAssignModal(course)}
                          className="btn flex-1 text-xs"
                          title="Assign or re-assign this course to students"
                        >
                          <Users className="w-3.5 h-3.5 text-[var(--primary)]" />
                          <span>Assign</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => navigate(`/courses/${course.id}`)}
                          className="btn flex-1 text-xs"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Preview</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenDeleteModal(course)}
                          className="btn danger text-xs"
                          title="Delete this course permanently"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab: Course Builder */}
      {activeTab === 'courseBuilder' && (
        <div className="card card-body space-y-6">
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-4">
            <div>
              <h2 className="text-xl flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-[var(--primary)]" />
                <span>{editingCourseId ? 'Edit Curriculum Module' : 'Create Curriculum Module'}</span>
              </h2>
              <p className="text-xs mt-0.5">
                Set module parameters, target Elo rating bounds, and write coaching commentary.
              </p>
            </div>
            <button type="button" onClick={() => setActiveTab('curriculum')} className="btn text-xs">
              Cancel
            </button>
          </div>

          {courseSaveError && (
            <div className="p-3.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{courseSaveError}</span>
            </div>
          )}

          <form onSubmit={handleSaveCourse} className="form max-w-none space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label>
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--secondary)]">
                  Course Title *
                </span>
                <input
                  type="text"
                  required
                  placeholder="e.g. Master the Sicilian Najdorf: Key Pawn Breaks"
                  value={courseTitle}
                  onChange={(e) => setCourseTitle(e.target.value)}
                  className="field text-xs sm:text-sm"
                />
              </label>

              <label>
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--secondary)]">
                  Course Mode
                </span>
                <select
                  value={courseType}
                  onChange={(e) => setCourseType(e.target.value)}
                  className="field text-xs sm:text-sm"
                >
                  <option value="walkthrough">Interactive Board Walkthrough</option>
                  <option value="video">Video Masterclass &amp; Lecture</option>
                </select>
              </label>
            </div>

            <label>
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--secondary)]">
                Course Description
              </span>
              <textarea
                rows={2}
                placeholder="Core objectives, tactical goals, and what the student will learn..."
                value={courseDesc}
                onChange={(e) => setCourseDesc(e.target.value)}
                className="field text-xs sm:text-sm"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 p-4 rounded-xl bg-[var(--surface)] border border-[var(--border)]">
              <label>
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--secondary)]">
                  Min Student Elo
                </span>
                <input
                  type="number"
                  value={courseMinElo}
                  onChange={(e) => setCourseMinElo(e.target.value)}
                  className="field text-xs"
                />
              </label>

              <label>
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--secondary)]">
                  Max Student Elo
                </span>
                <input
                  type="number"
                  value={courseMaxElo}
                  onChange={(e) => setCourseMaxElo(e.target.value)}
                  className="field text-xs"
                />
              </label>

              <label>
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--secondary)]">
                  Board Orientation
                </span>
                <select
                  value={courseOrientation}
                  onChange={(e) => setCourseOrientation(e.target.value)}
                  className="field text-xs"
                >
                  <option value="white">White</option>
                  <option value="black">Black</option>
                </select>
              </label>

              <label>
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--secondary)]">
                  Trained Side
                </span>
                <select
                  value={courseTrainedSide}
                  onChange={(e) => setCourseTrainedSide(e.target.value)}
                  className="field text-xs"
                >
                  <option value="white">White</option>
                  <option value="black">Black</option>
                </select>
              </label>
            </div>

            <div className="space-y-4 pt-4 border-t border-[var(--border)]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold">Course Chapters ({chapters.length})</h3>
                  <p className="text-xs">
                    Each chapter contains a PGN variation tree, move commentary, and key training moments.
                  </p>
                </div>
                <button type="button" onClick={handleAddChapter} className="btn text-xs">
                  <PlusCircle className="w-3.5 h-3.5 text-[var(--primary)]" />
                  <span>Add Chapter</span>
                </button>
              </div>

              <div className="space-y-4">
                {chapters.map((ch, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-xl bg-[var(--surface)] border border-[var(--border)] space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="eyebrow text-xs">Chapter {idx + 1}</span>
                      {chapters.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveChapter(idx)}
                          className="text-xs text-rose-500 hover:underline flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label>
                        <span className="text-xs font-medium text-[var(--secondary)]">Chapter Title</span>
                        <input
                          type="text"
                          value={ch.title}
                          onChange={(e) => {
                            const next = [...chapters];
                            next[idx].title = e.target.value;
                            setChapters(next);
                          }}
                          className="field text-xs"
                        />
                      </label>

                      <label>
                        <span className="text-xs font-medium text-[var(--secondary)]">
                          Video URL (YouTube / MP4)
                        </span>
                        <input
                          type="text"
                          placeholder="https://www.youtube.com/watch?v=..."
                          value={ch.video_url || ''}
                          onChange={(e) => {
                            const next = [...chapters];
                            next[idx].video_url = e.target.value;
                            setChapters(next);
                          }}
                          className="field text-xs"
                        />
                      </label>
                    </div>

                    <label>
                      <span className="text-xs font-medium text-[var(--secondary)]">
                        PGN Notation / Move Sequence
                      </span>
                      <textarea
                        rows={3}
                        placeholder="1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 *"
                        value={ch.pgn || ''}
                        onChange={(e) => {
                          const next = [...chapters];
                          next[idx].pgn = e.target.value;
                          setChapters(next);
                        }}
                        className="field text-xs font-mono text-[var(--primary)]"
                      />
                    </label>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-[var(--border)]">
              <button type="button" onClick={() => setActiveTab('curriculum')} className="btn text-xs">
                Cancel
              </button>
              <button type="submit" disabled={courseSaving} className="btn primary text-xs">
                {courseSaving ? 'Saving Curriculum...' : 'Publish Curriculum Module'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Tab: Diagnostics */}
      {activeTab === 'diagnostics' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl flex items-center gap-2">
                <Crosshair className="w-5 h-5 text-[var(--primary)]" />
                <span>Student Game Diagnostics</span>
              </h2>
              <p className="text-xs mt-0.5">
                Examine games synced by your students, view Stockfish 18 NNUE accuracy evaluations, and spot opening weaknesses.
              </p>
            </div>
            <span className="pill">Total Student Games: {allStudentGames.length}</span>
          </div>

          {allStudentGames.length === 0 ? (
            <div className="card empty">
              <Crosshair className="w-8 h-8 text-[var(--secondary)]" />
              <h3>No student games synced yet.</h3>
              <p className="text-xs">Once your students sync their Chess.com games, they will appear here.</p>
            </div>
          ) : (
            <div className="card card-body stack">
              {allStudentGames.slice(0, 20).map((game) => (
                <div key={game.id} className="row game">
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-[var(--primary)]">{game.studentName}</span>
                      <span className="pill text-[10px] uppercase">{game.result}</span>
                      <span className="text-xs font-semibold text-[var(--text)]">
                        vs. {game.black_username || 'Opponent'}
                      </span>
                    </div>

                    <div className="text-xs text-[var(--secondary)] flex items-center gap-2 flex-wrap">
                      <span className="capitalize">{game.time_class || 'Rapid'}</span>
                      {game.played_at && (
                        <>
                          <span>•</span>
                          <span>{new Date(game.played_at).toLocaleDateString()}</span>
                        </>
                      )}
                      {(game.opening || game.eco) && (
                        <>
                          <span>•</span>
                          <OpeningBadge
                            eco={game.eco}
                            opening={game.opening}
                            variation={game.variation}
                            size="sm"
                          />
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    {game.review ? (
                      <span className="pill font-mono text-xs text-[var(--primary)]">
                        {game.review.accuracy_white}% Acc
                      </span>
                    ) : (
                      <span className="text-xs text-[var(--secondary)]">Unreviewed</span>
                    )}

                    <button
                      type="button"
                      onClick={() => navigate(`/analysis?gameId=${game.id}`)}
                      className="btn text-xs min-h-[36px] px-3"
                    >
                      <span>Analyze</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab: Standards & Credentials */}
      {activeTab === 'standards' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 card card-body space-y-6">
            <div className="border-b border-[var(--border)] pb-4">
              <h2 className="text-xl flex items-center gap-2">
                <Sliders className="w-5 h-5 text-[var(--primary)]" />
                <span>Coaching Standards &amp; Philosophy</span>
              </h2>
              <p className="text-xs mt-0.5">
                Set minimum Elo expectations and guidelines for incoming students.
              </p>
            </div>

            {standardsSuccess && (
              <div className="notice mb-0 text-xs text-[var(--primary)] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Coaching standards updated successfully!</span>
              </div>
            )}

            <form onSubmit={handleSaveStandards} className="form max-w-none">
              <label>
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--secondary)]">
                  Minimum Student Elo Threshold
                </span>
                <input
                  type="number"
                  min="0"
                  max="3000"
                  value={minStudentElo}
                  onChange={(e) => setMinStudentElo(e.target.value)}
                  className="field text-xs sm:text-sm"
                />
                <span className="text-xs text-[var(--secondary)] font-normal">
                  Students below this rating will be flagged when applying for mentorship.
                </span>
              </label>

              <label>
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--secondary)]">
                  Coaching Guidelines &amp; Syllabus Focus
                </span>
                <textarea
                  rows={4}
                  value={coachingStandards}
                  onChange={(e) => setCoachingStandards(e.target.value)}
                  placeholder="Outline your coaching methodology, recommended study time, and expectations..."
                  className="field text-xs sm:text-sm"
                />
              </label>

              <label>
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--secondary)]">
                  Public Coaching Bio
                </span>
                <textarea
                  rows={3}
                  value={coachingBio}
                  onChange={(e) => setCoachingBio(e.target.value)}
                  placeholder="Your background, titles, and tournament achievements..."
                  className="field text-xs sm:text-sm"
                />
              </label>

              <div>
                <button type="submit" disabled={standardsSaving} className="btn primary text-xs">
                  <Save className="w-4 h-4" />
                  <span>{standardsSaving ? 'Saving...' : 'Save Coaching Standards'}</span>
                </button>
              </div>
            </form>
          </div>

          <div className="lg:col-span-5 space-y-6">
            <div className="card card-body space-y-5">
              <div className="border-b border-[var(--border)] pb-3">
                <h3 className="flex items-center gap-2">
                  <Award className="w-5 h-5 text-[var(--primary)]" />
                  <span>Coach Verification Status</span>
                </h3>
                <p className="text-xs mt-0.5">Official credentials verified by ChessLogs Administrators.</p>
              </div>

              <div className="stack">
                {credentials.length === 0 ? (
                  <div className="p-4 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--secondary)] text-center">
                    No credentials submitted yet. Submit your FIDE or national certification below.
                  </div>
                ) : (
                  credentials.map((cred) => (
                    <div
                      key={cred.id}
                      className="p-3.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[var(--text)] text-xs">{cred.credential_type}</span>
                        <span
                          className={`pill text-[10px] uppercase ${
                            cred.verification_status === 'verified'
                              ? 'text-[var(--primary)]'
                              : cred.verification_status === 'rejected'
                              ? 'bg-rose-500/10 text-rose-500'
                              : ''
                          }`}
                        >
                          {cred.verification_status}
                        </span>
                      </div>
                      <div className="text-xs text-[var(--secondary)]">
                        Issuer: {cred.issuer || 'Official Federation'}
                      </div>
                      {cred.document_url && (
                        <a
                          href={cred.document_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-[var(--primary)] hover:underline inline-flex items-center gap-1"
                        >
                          <FileText className="w-3 h-3" />
                          <span>View Certificate Document</span>
                        </a>
                      )}
                    </div>
                  ))
                )}
              </div>

              <div className="pt-4 border-t border-[var(--border)] space-y-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--secondary)] block">
                  Submit Credential for Review
                </span>

                {credSuccess && (
                  <div className="notice mb-0 text-xs text-[var(--primary)]">
                    Credential submitted for admin verification!
                  </div>
                )}

                <form onSubmit={handleSubmitCredential} className="form">
                  <input
                    type="text"
                    required
                    placeholder="Credential Title (e.g. FIDE Trainer, USCF Senior Coach)"
                    value={newCredType}
                    onChange={(e) => setNewCredType(e.target.value)}
                    className="field text-xs"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Issuer (e.g. FIDE, US Chess Federation)"
                    value={newCredIssuer}
                    onChange={(e) => setNewCredIssuer(e.target.value)}
                    className="field text-xs"
                  />
                  <input
                    type="url"
                    required
                    placeholder="Document URL (PDF / Verification link)"
                    value={newCredUrl}
                    onChange={(e) => setNewCredUrl(e.target.value)}
                    className="field text-xs"
                  />
                  <button type="submit" disabled={credSubmitting} className="btn primary w-full text-xs">
                    {credSubmitting ? 'Submitting...' : 'Submit to Admin Desk'}
                  </button>
                </form>
              </div>
            </div>

            <div className="card card-body space-y-4">
              <div className="border-b border-[var(--border)] pb-3 flex items-center justify-between">
                <h3 className="flex items-center gap-2">
                  <UserCheck className="w-5 h-5 text-[var(--primary)]" />
                  <span>Mentorship Inquiries</span>
                </h3>
                <span className="pill font-mono text-xs">{pendingEnrollments.length} pending</span>
              </div>

              {enrollments.length === 0 ? (
                <div className="text-center py-6 text-[var(--secondary)] text-xs">
                  No incoming mentorship inquiries at this time.
                </div>
              ) : (
                <div className="stack">
                  {enrollments.map((enr) => (
                    <div
                      key={enr.id}
                      className="p-3.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[var(--text)]">{enr.student_name}</span>
                        <span
                          className={`pill text-[10px] uppercase ${
                            enr.review_status === 'approved'
                              ? 'text-[var(--primary)]'
                              : enr.review_status === 'rejected'
                              ? 'bg-rose-500/10 text-rose-500'
                              : ''
                          }`}
                        >
                          {enr.review_status}
                        </span>
                      </div>
                      <p className="text-xs">{enr.review_notes || 'Student applied for coaching.'}</p>
                      {enr.review_status === 'pending' && (
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handleReviewEnrollment(enr.id, 'approved')}
                            className="btn primary text-xs min-h-[34px] px-3"
                          >
                            Accept Student
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReviewEnrollment(enr.id, 'rejected')}
                            className="btn danger text-xs min-h-[34px] px-3"
                          >
                            Decline
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Delete Course */}
      {deletingCourse && (
        <div className="overlay" onClick={() => setDeletingCourse(null)}>
          <section
            className="dialog card card-body space-y-5"
            role="dialog"
            aria-modal="true"
            aria-label="Delete Course"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="tile bg-rose-500/10 text-rose-500">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3>Delete Course</h3>
                <p className="text-xs mt-0.5 leading-relaxed">
                  This action is <strong className="text-rose-500">permanent and irreversible</strong>. All chapter data and student assignments linked to this course will be removed.
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] space-y-1">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--secondary)]">
                Course to delete
              </div>
              <div className="font-semibold text-[var(--text)] text-sm">{deletingCourse.title}</div>
              <div className="text-xs text-[var(--secondary)]">
                {deletingCourse.chapters?.length || 0} chapters ·{' '}
                {students.filter((s) =>
                  (s.assignments || []).some((a) => a.course_id === deletingCourse.id)
                ).length}{' '}
                students assigned
              </div>
            </div>

            <div className="form">
              <label>
                <span className="text-xs font-semibold text-[var(--secondary)]">
                  Type the course title to confirm deletion:
                </span>
                <input
                  type="text"
                  placeholder={deletingCourse.title}
                  value={deleteConfirmTitle}
                  onChange={(e) => {
                    setDeleteConfirmTitle(e.target.value);
                    setDeleteError('');
                  }}
                  className="field text-xs"
                  autoFocus
                />
              </label>

              <label>
                <span className="text-xs font-semibold text-[var(--secondary)]">
                  Reason for Deletion <span className="text-rose-500">*</span>:
                </span>
                <textarea
                  rows={2}
                  required
                  placeholder="State mandatory reason for archiving this course (submitted to Admin Vault)..."
                  value={deleteReason}
                  onChange={(e) => {
                    setDeleteReason(e.target.value);
                    setDeleteError('');
                  }}
                  className="field text-xs"
                />
                <span className="text-[11px] text-[var(--secondary)] font-normal">
                  This course will be archived and logged in the Administrator Restoration Vault. Only the Admin can restore it.
                </span>
              </label>
            </div>

            {deleteError && (
              <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs flex items-center gap-2">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  setDeletingCourse(null);
                  setDeleteConfirmTitle('');
                  setDeleteReason('');
                  setDeleteError('');
                }}
                className="btn flex-1 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={
                  deleteConfirmTitle.trim().toLowerCase() !==
                    deletingCourse.title.trim().toLowerCase() || !deleteReason.trim()
                }
                className="btn danger flex-1 text-xs"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete &amp; Archive</span>
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Modal: Inspect Student */}
      {selectedStudent && (
        <div className="overlay" onClick={() => setSelectedStudent(null)}>
          <section
            className="dialog card card-body space-y-6"
            style={{ maxWidth: '672px' }}
            role="dialog"
            aria-modal="true"
            aria-label={selectedStudent.display_name}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-4 gap-3">
              <div className="flex items-center gap-3">
                <img
                  src={
                    selectedStudent.avatar_url ||
                    'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100&auto=format&fit=crop&q=80'
                  }
                  alt={selectedStudent.display_name}
                  className="w-12 h-12 rounded-full object-cover border border-[var(--border)]"
                />
                <div>
                  <h3>{selectedStudent.display_name}</h3>
                  <div className="text-xs text-[var(--secondary)]">
                    {selectedStudent.email} • {selectedStudent.current_elo || 1200} Elo
                  </div>
                </div>
              </div>
              <button type="button" onClick={() => setSelectedStudent(null)} className="btn text-xs">
                Close
              </button>
            </div>

            {selectedStudent.bio && (
              <p className="text-xs leading-relaxed bg-[var(--surface)] p-3.5 rounded-xl border border-[var(--border)]">
                {selectedStudent.bio}
              </p>
            )}

            <div className="space-y-3">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--secondary)]">
                Assigned Modules ({(selectedStudent.assignments || []).length})
              </h4>
              {(selectedStudent.assignments || []).length === 0 ? (
                <div className="text-xs text-[var(--secondary)] bg-[var(--surface)] p-4 rounded-xl border border-[var(--border)]">
                  No courses assigned to this student yet.
                </div>
              ) : (
                <div className="stack">
                  {(selectedStudent.assignments || []).map((a, i) => {
                    const course = courses.find((c) => c.id === a.course_id);
                    return (
                      <div key={i} className="row text-xs">
                        <span className="font-semibold text-[var(--text)]">
                          {course?.title || `Course ID: ${a.course_id}`}
                        </span>
                        <span className="pill font-mono text-[11px] text-[var(--primary)]">
                          {a.progress?.completed_chapter_ids?.length || 0} chapters complete
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--secondary)]">
                Recent Synced Games ({(selectedStudent.games || []).length})
              </h4>
              {(selectedStudent.games || []).length === 0 ? (
                <div className="text-xs text-[var(--secondary)] bg-[var(--surface)] p-4 rounded-xl border border-[var(--border)]">
                  No games synced by this student yet.
                </div>
              ) : (
                <div className="stack max-h-48 overflow-y-auto">
                  {(selectedStudent.games || []).slice(0, 5).map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => {
                        setSelectedStudent(null);
                        navigate(`/analysis?gameId=${g.id}`);
                      }}
                      className="row text-xs"
                    >
                      <div>
                        <span className="font-semibold text-[var(--text)]">vs. {g.black_username}</span>
                        <span className="text-[var(--secondary)] ml-2">({g.result})</span>
                      </div>
                      <span className="text-xs text-[var(--primary)] font-semibold">Open Analysis →</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* Modal: Assign Course */}
      {assigningCourse && (
        <div className="overlay" onClick={() => setAssigningCourse(null)}>
          <section
            className="dialog card card-body space-y-5"
            role="dialog"
            aria-modal="true"
            aria-label="Assign Students"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-[var(--border)] pb-4 gap-3">
              <div>
                <h3 className="flex items-center gap-2">
                  <Users className="w-5 h-5 text-[var(--primary)]" />
                  <span>Assign / Re-assign Students</span>
                </h3>
                <p className="text-xs mt-0.5 line-clamp-1 font-mono">{assigningCourse.title}</p>
                <p className="text-xs mt-1">
                  Check students to assign · Uncheck to remove assignment
                </p>
              </div>
              <button type="button" onClick={() => setAssigningCourse(null)} className="btn text-xs">
                Cancel
              </button>
            </div>

            {assignSuccess && (
              <div className="notice mb-0 text-xs text-[var(--primary)] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Assignments successfully updated!</span>
              </div>
            )}

            {assignError && (
              <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{assignError}</span>
              </div>
            )}

            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--secondary)] uppercase tracking-wider">
                  Select Students ({selectedStudentIds.length} selected)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (selectedStudentIds.length === students.length) {
                      setSelectedStudentIds([]);
                    } else {
                      setSelectedStudentIds(students.map((s) => s.id));
                    }
                  }}
                  className="text-[var(--primary)] hover:underline text-xs font-medium"
                >
                  {selectedStudentIds.length === students.length ? 'Deselect All' : 'Select All'}
                </button>
              </div>

              <div className="max-h-60 overflow-y-auto stack border border-[var(--border)] rounded-xl p-2 bg-[var(--surface)]">
                {students.length === 0 ? (
                  <div className="py-6 text-center text-xs text-[var(--secondary)]">
                    No students enrolled yet.
                  </div>
                ) : (
                  students.map((s) => {
                    const isChecked = selectedStudentIds.includes(s.id);
                    const wasAlreadyAssigned = students
                      .filter((st) =>
                        (st.assignments || []).some((a) => a.course_id === assigningCourse?.id)
                      )
                      .map((st) => st.id)
                      .includes(s.id);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => handleToggleStudentSelection(s.id)}
                        className={`row text-xs ${isChecked ? 'active' : ''}`}
                      >
                        <div className="flex items-center gap-2.5">
                          {isChecked ? (
                            <CheckSquare className="w-4 h-4 text-[var(--primary)] shrink-0" />
                          ) : (
                            <Square className="w-4 h-4 text-[var(--secondary)] shrink-0" />
                          )}
                          <div>
                            <span className="font-semibold text-[var(--text)]">{s.display_name}</span>
                            {wasAlreadyAssigned && (
                              <span className="ml-2 text-[10px] text-[var(--primary)] font-semibold uppercase tracking-wide">
                                Currently Assigned
                              </span>
                            )}
                          </div>
                        </div>
                        <span className="text-xs text-[var(--secondary)] font-mono">
                          {s.current_elo || 1200} Elo
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-[var(--border)]">
              <button type="button" onClick={() => setAssigningCourse(null)} className="btn text-xs">
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveAssignments}
                disabled={assigning}
                className="btn primary text-xs"
              >
                {assigning ? 'Saving...' : 'Confirm Assignments'}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
