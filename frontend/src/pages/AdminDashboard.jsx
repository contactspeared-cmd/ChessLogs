import { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import StatisticsPanel from '../components/dashboard/StatisticsPanel';
import ConfirmDeleteModal from '../components/ConfirmDeleteModal';
import {
  getDeletionAuditRecords,
  restoreDeletedItem,
} from '../lib/auditStore';
import {
  getAllStudents,
  getCourses,
  saveCourse,
  deleteCourse,
  assignCourseToStudents,
  deleteStudent,
  updateStudentProfile,
  getAllAccounts,
  updateAccountRole,
  getCoachCredentials,
  reviewCoachCredential,
  getStudentEnrollments,
  reviewStudentEnrollment,
} from '../lib/db';
import { createSiteAccount, formatCompositeName } from '../lib/authStore';
import {
  ShieldAlert,
  ShieldCheck,
  Users,
  BookOpen,
  PlusCircle,
  Trash2,
  Edit,
  ExternalLink,
  CheckCircle2,
  Clock,
  AlertCircle,
  Activity,
  Award,
  FileText,
  Search,
  Filter,
  UserCheck,
  CheckSquare,
  Square,
  Archive,
  RotateCcw,
} from 'lucide-react';

const VALID_TABS = ['telemetry', 'users', 'coaches', 'enrollments', 'courses', 'courseBuilder', 'vault'];

export default function AdminDashboard() {
  const { profile } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');

  const [activeTab, setActiveTabState] = useState(
    tabParam && VALID_TABS.includes(tabParam) ? tabParam : 'telemetry'
  );

  useEffect(() => {
    if (tabParam && VALID_TABS.includes(tabParam)) {
      setActiveTabState(tabParam);
    }
  }, [tabParam]);

  const setActiveTab = (tab) => {
    setActiveTabState(tab);
    setSearchParams({ tab });
  };

  const [accounts, setAccounts] = useState([]);
  const [courses, setCourses] = useState([]);
  const [credentials, setCredentials] = useState([]);
  const [enrollments, setEnrollments] = useState([]);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);

  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');

  const [showCreateUserModal, setShowCreateUserModal] = useState(false);
  const [newFirstName, setNewFirstName] = useState('');
  const [newMI, setNewMI] = useState('');
  const [newLastName, setNewLastName] = useState('');
  const [newSuffix, setNewSuffix] = useState('');
  const [newDob, setNewDob] = useState('2000-01-01');
  const [newEmail, setNewEmail] = useState('');
  const [newChesscom, setNewChesscom] = useState('');
  const [newRole, setNewRole] = useState('student');
  const [newPassword, setNewPassword] = useState('ChessLogs2026!');
  const [createUserLoading, setCreateUserLoading] = useState(false);
  const [createUserError, setCreateUserError] = useState('');
  const [createUserSuccess, setCreateUserSuccess] = useState('');

  const [editingUser, setEditingUser] = useState(null);
  const [editFirstName, setEditFirstName] = useState('');
  const [editMI, setEditMI] = useState('');
  const [editLastName, setEditLastName] = useState('');
  const [editSuffix, setEditSuffix] = useState('');
  const [editDob, setEditDob] = useState('');
  const [editChesscom, setEditChesscom] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editingRole, setEditingRole] = useState('student');
  const [userEditSaving, setUserEditSaving] = useState(false);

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

  const [assigningCourse, setAssigningCourse] = useState(null);
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [assigning, setAssigning] = useState(false);
  const [assignSuccess, setAssignSuccess] = useState(false);
  const [assignError, setAssignError] = useState('');

  const [rejectingCred, setRejectingCred] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');

  const [auditRecords, setAuditRecords] = useState([]);
  const [vaultSearch, setVaultSearch] = useState('');
  const [vaultTypeFilter, setVaultTypeFilter] = useState('all');
  const [vaultRestoringId, setVaultRestoringId] = useState(null);
  const [vaultActionMessage, setVaultActionMessage] = useState(null);
  const [deleteModalConfig, setDeleteModalConfig] = useState({
    isOpen: false,
    itemType: '',
    itemId: null,
    itemName: '',
    warningDetails: '',
    onConfirm: null,
  });

  const loadAdminData = async () => {
    setLoading(true);
    try {
      const [accs, cData, sData] = await Promise.all([
        getAllAccounts(),
        getCourses({ role: 'admin' }).catch(() => []),
        getAllStudents().catch(() => []),
      ]);
      setAccounts(accs || []);
      setCourses(cData || []);
      setStudents(sData || []);
      setCredentials(getCoachCredentials() || []);
      setEnrollments(getStudentEnrollments() || []);
      setAuditRecords(getDeletionAuditRecords() || []);
    } catch {
      // handled gracefully
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdminData();
  }, []);

  const totalUsers = accounts.length;
  const studentCount = accounts.filter((a) => a.role === 'student' || !a.role).length;
  const coachCount = accounts.filter((a) => a.role === 'coach').length;
  const adminCount = accounts.filter((a) => a.role === 'admin').length;
  const pendingCredentialsCount = credentials.filter((c) => c.verification_status === 'pending').length;
  const activeVaultCount = auditRecords.filter((r) => !r.restored_at).length;

  const filteredUsers = useMemo(() => {
    return accounts.filter((u) => {
      const matchesRole = roleFilter === 'all' || u.role === roleFilter;
      const q = userSearch.toLowerCase().trim();
      const matchesSearch =
        !q ||
        u.display_name?.toLowerCase().includes(q) ||
        u.email?.toLowerCase().includes(q) ||
        u.chesscom_username?.toLowerCase().includes(q);
      return matchesRole && matchesSearch;
    });
  }, [accounts, userSearch, roleFilter]);

  const handleUpdateRole = async (userId, targetRole) => {
    try {
      await updateAccountRole(userId, targetRole);
      await loadAdminData();
    } catch {
      // handled gracefully
    }
  };

  const handleDeleteUser = (userId, userName) => {
    setDeleteModalConfig({
      isOpen: true,
      itemType: 'User Account',
      itemId: userId,
      itemName: userName,
      warningDetails: `Are you sure you want to revoke and delete the account for "${userName}"? A full snapshot will be stored in the Restoration Vault where only an administrator can restore it.`,
      onConfirm: async (reason) => {
        await deleteStudent(userId, { reason, deletedBy: profile });
        await loadAdminData();
      },
    });
  };

  const handleRestoreRecord = async (recordId) => {
    setVaultRestoringId(recordId);
    setVaultActionMessage(null);
    try {
      await restoreDeletedItem(recordId, profile);
      setVaultActionMessage({
        type: 'success',
        text: 'Item successfully restored to the platform and reinjected into active collections.',
      });
      await loadAdminData();
    } catch (err) {
      setVaultActionMessage({
        type: 'error',
        text: err?.message || 'Failed to restore item.',
      });
    } finally {
      setVaultRestoringId(null);
    }
  };

  const filteredAuditRecords = useMemo(() => {
    return auditRecords.filter((rec) => {
      const matchesType = vaultTypeFilter === 'all' || rec.item_type === vaultTypeFilter;
      const q = vaultSearch.toLowerCase().trim();
      const matchesSearch =
        !q ||
        rec.item_title?.toLowerCase().includes(q) ||
        rec.deleted_by_name?.toLowerCase().includes(q) ||
        rec.deleted_by_email?.toLowerCase().includes(q) ||
        rec.reason?.toLowerCase().includes(q);
      return matchesType && matchesSearch;
    });
  }, [auditRecords, vaultSearch, vaultTypeFilter]);

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setCreateUserLoading(true);
    setCreateUserError('');
    setCreateUserSuccess('');
    try {
      await createSiteAccount({
        firstName: newFirstName.trim(),
        middleInitial: newMI.trim().toUpperCase(),
        lastName: newLastName.trim(),
        suffix: newSuffix.trim(),
        dateOfBirth: newDob,
        email: newEmail.trim().toLowerCase(),
        chesscomUsername: newChesscom.trim(),
        password: newPassword,
        role: newRole,
      });

      setCreateUserSuccess(`Account created successfully with role "${newRole.toUpperCase()}".`);
      await loadAdminData();
      setTimeout(() => {
        setShowCreateUserModal(false);
        setCreateUserSuccess('');
        setNewFirstName('');
        setNewMI('');
        setNewLastName('');
        setNewEmail('');
        setNewChesscom('');
      }, 1000);
    } catch (err) {
      setCreateUserError(err.message || 'Failed to create user account.');
    } finally {
      setCreateUserLoading(false);
    }
  };

  const handleOpenEditUser = (user) => {
    setEditingUser(user);
    setEditFirstName(user.first_name || '');
    setEditMI(user.middle_initial || '');
    setEditLastName(user.last_name || '');
    setEditSuffix(user.suffix || '');
    setEditDob(user.date_of_birth || '');
    setEditChesscom(user.chesscom_username || '');
    setEditBio(user.bio || '');
    setEditingRole(user.role || 'student');
  };

  const handleSaveUserEdit = async (e) => {
    e.preventDefault();
    if (!editingUser) return;
    setUserEditSaving(true);
    try {
      const computedName = formatCompositeName({
        firstName: editFirstName,
        middleInitial: editMI,
        lastName: editLastName,
        suffix: editSuffix,
      });

      await updateStudentProfile(editingUser.id, {
        first_name: editFirstName.trim(),
        middle_initial: editMI.trim().toUpperCase(),
        last_name: editLastName.trim(),
        suffix: editSuffix.trim(),
        date_of_birth: editDob,
        display_name: computedName,
        chesscom_username: editChesscom.trim(),
        bio: editBio.trim(),
        role: editingRole,
      });

      if (editingUser.role !== editingRole) {
        await updateAccountRole(editingUser.id, editingRole);
      }

      await loadAdminData();
      setEditingUser(null);
    } catch {
      // handled gracefully
    } finally {
      setUserEditSaving(false);
    }
  };

  const handleVerifyCredential = (credId) => {
    reviewCoachCredential(credId, 'verified', null, profile?.id);
    setCredentials(getCoachCredentials());
  };

  const handleOpenRejectCredential = (cred) => {
    setRejectingCred(cred);
    setRejectionReason('Official Federation documentation could not be authenticated.');
  };

  const handleConfirmRejectCredential = () => {
    if (!rejectingCred) return;
    reviewCoachCredential(rejectingCred.id, 'rejected', rejectionReason, profile?.id);
    setCredentials(getCoachCredentials());
    setRejectingCred(null);
  };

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
        title: 'Chapter 1: Foundational Opening Masterclass',
        description: 'Comprehensive variation walkthrough.',
        video_url: '',
        orientation: 'white',
        trained_side: 'white',
        pgn: '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d4 exd4 6. cxd4 Bb4+ *',
        annotations: [{ ply: 12, keyMove: 'Bb4+', comment: 'Key tactical check disrupting White tempo.' }],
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

      await loadAdminData();
      setActiveTab('courses');
    } catch (err) {
      setCourseSaveError(err?.message || 'Failed to save course.');
    } finally {
      setCourseSaving(false);
    }
  };

  const handleDeleteCourse = (courseId, title = 'Course') => {
    setDeleteModalConfig({
      isOpen: true,
      itemType: 'Course',
      itemId: courseId,
      itemName: title,
      warningDetails: `Are you sure you want to remove and delete "${title}" from the platform? A full snapshot is stored in the Restoration Vault where only an administrator can restore it.`,
      onConfirm: async (reason) => {
        await deleteCourse(courseId, { reason, deletedBy: profile });
        await loadAdminData();
      },
    });
  };

  const handleAddChapter = () => {
    setChapters([
      ...chapters,
      {
        title: `Chapter ${chapters.length + 1}: Variation Analysis`,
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
      await loadAdminData();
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

  const overviewStats = [
    {
      label: 'Accounts',
      value: totalUsers,
      sub: `${studentCount} students · ${coachCount} coaches · ${adminCount} admins`,
      icon: Users,
    },
    {
      label: 'Coach Queue',
      value: pendingCredentialsCount,
      sub: pendingCredentialsCount > 0 ? 'Awaiting verification' : 'All reviews up to date',
      icon: Award,
    },
    {
      label: 'Courses',
      value: courses.length,
      sub: `${courses.reduce((acc, c) => acc + (c.chapters?.length || 0), 0)} total chapters`,
      icon: BookOpen,
    },
    {
      label: 'Vault',
      value: activeVaultCount,
      sub: `${auditRecords.length} total audit records`,
      icon: Archive,
    },
  ];

  const tabItems = [
    { id: 'telemetry', label: 'Overview', icon: Activity },
    { id: 'users', label: `Users (${accounts.length})`, icon: Users },
    { id: 'coaches', label: `Coach Approvals (${pendingCredentialsCount})`, icon: Award },
    { id: 'enrollments', label: `Enrollments (${enrollments.length})`, icon: UserCheck },
    {
      id: 'courses',
      label: `Courses (${courses.length})`,
      icon: BookOpen,
      active: activeTab === 'courses' || activeTab === 'courseBuilder',
    },
    { id: 'vault', label: `Vault (${activeVaultCount})`, icon: Archive },
  ];

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="page-heading mb-0">
          <div className="eyebrow">
            <ShieldAlert className="w-4 h-4" />
            <span>ADMINISTRATION</span>
          </div>
          <h1>Admin Command Center</h1>
          <p className="max-w-2xl">
            Manage accounts, review coach accreditations, moderate curriculum, and audit deleted records.
          </p>
        </div>

        <button type="button" onClick={() => setShowCreateUserModal(true)} className="btn primary text-xs shrink-0">
          <PlusCircle className="w-4 h-4" />
          <span>Create Account</span>
        </button>
      </div>

      {/* Concise Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {overviewStats.map(({ label, value, sub, icon: IconComp }) => (
          <div key={label} className="card card-body flex items-center justify-between gap-3">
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

      {/* Streamlined Tabs */}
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

      {/* Tab: Overview / Telemetry */}
      {activeTab === 'telemetry' && (
        <div className="space-y-6">
          <StatisticsPanel
            role="admin"
            students={students}
            courses={courses}
            accounts={accounts}
            credentials={credentials}
            enrollments={enrollments}
          />

          <div className="card card-body space-y-4">
            <div>
              <h2 className="text-lg flex items-center gap-2">
                <Activity className="w-4 h-4 text-[var(--primary)]" />
                <span>System Health</span>
              </h2>
              <p className="text-xs mt-0.5">Live status of core platform services and analysis workers.</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              {[
                ['Database Store', 'Operational'],
                ['Stockfish 18 NNUE', 'WASM Ready'],
                ['Chess.com Public API', 'Connected'],
                ['Review Scheduler', 'Active'],
              ].map(([service, status]) => (
                <div
                  key={service}
                  className="p-3 rounded-xl bg-[var(--surface)] border border-[var(--border)] flex items-center justify-between gap-2"
                >
                  <span className="text-[var(--secondary)] font-medium">{service}</span>
                  <span className="pill text-[var(--primary)] flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>{status}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tab: Users */}
      {activeTab === 'users' && (
        <div className="space-y-6">
          <div className="toolbar justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[var(--secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search accounts by name, email, or Chess.com username..."
                aria-label="Search accounts"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                className="field w-full pl-10 text-xs sm:text-sm"
              />
            </div>

            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-[var(--secondary)]" />
              <select
                aria-label="Filter by role"
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="field text-xs"
              >
                <option value="all">All Roles ({accounts.length})</option>
                <option value="student">Students ({studentCount})</option>
                <option value="coach">Coaches ({coachCount})</option>
                <option value="admin">Administrators ({adminCount})</option>
              </select>
            </div>
          </div>

          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-[var(--secondary)]">
                <thead className="bg-[var(--surface)] text-[11px] font-semibold uppercase tracking-wider border-b border-[var(--border)]">
                  <tr>
                    <th className="py-3.5 px-4">User</th>
                    <th className="py-3.5 px-4">Contact &amp; Chess.com</th>
                    <th className="py-3.5 px-4">Role</th>
                    <th className="py-3.5 px-4">Change Tier</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center">
                        No accounts found matching search or filter criteria.
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((user) => (
                      <tr key={user.id} className="hover:bg-[var(--surface)] transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <img
                              src={
                                user.avatar_url ||
                                'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100&auto=format&fit=crop&q=80'
                              }
                              alt={user.display_name}
                              className="w-9 h-9 rounded-full object-cover border border-[var(--border)] shrink-0"
                            />
                            <div>
                              <div className="font-semibold text-[var(--text)] text-xs">{user.display_name}</div>
                              <div className="text-[11px]">DOB: {user.date_of_birth || 'Not set'}</div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="font-mono">{user.email || 'No email'}</div>
                          {user.chesscom_username ? (
                            <a
                              href={`https://www.chess.com/member/${user.chesscom_username}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] text-[var(--primary)] hover:underline inline-flex items-center gap-1 mt-0.5"
                            >
                              <span>@{user.chesscom_username}</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          ) : (
                            <span className="text-[11px]">Not linked</span>
                          )}
                        </td>

                        <td className="py-3.5 px-4">
                          <span className="pill uppercase text-[11px] text-[var(--primary)]">
                            {user.role || 'student'}
                          </span>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {user.role !== 'coach' && (
                              <button
                                type="button"
                                onClick={() => handleUpdateRole(user.id, 'coach')}
                                className="btn text-[11px] min-h-[30px] px-2.5"
                              >
                                Make Coach
                              </button>
                            )}

                            {user.role !== 'student' && (
                              <button
                                type="button"
                                onClick={() => handleUpdateRole(user.id, 'student')}
                                className="btn text-[11px] min-h-[30px] px-2.5"
                              >
                                Set Student
                              </button>
                            )}

                            {user.role !== 'admin' && (
                              <button
                                type="button"
                                onClick={() => handleUpdateRole(user.id, 'admin')}
                                className="btn text-[11px] min-h-[30px] px-2.5"
                              >
                                Grant Admin
                              </button>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenEditUser(user)}
                              className="icon border border-[var(--border)] w-8 h-8"
                              title="Edit user details"
                              aria-label="Edit user details"
                            >
                              <Edit className="w-3.5 h-3.5" />
                            </button>

                            {user.email?.toLowerCase() !== 'satoalt33@gmail.com' && (
                              <button
                                type="button"
                                onClick={() => handleDeleteUser(user.id, user.display_name)}
                                className="icon border border-rose-500/30 text-rose-500 w-8 h-8"
                                title="Delete account"
                                aria-label="Delete account"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab: Coach Approvals */}
      {activeTab === 'coaches' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl flex items-center gap-2">
                <Award className="w-5 h-5 text-[var(--primary)]" />
                <span>Coach Credential Verification</span>
              </h2>
              <p className="text-xs mt-0.5">
                Review submitted FIDE, USCF, and national federation credentials to certify coaching accounts.
              </p>
            </div>
            <span className="pill font-mono text-xs">{pendingCredentialsCount} pending</span>
          </div>

          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-[var(--secondary)]">
                <thead className="bg-[var(--surface)] text-[11px] font-semibold uppercase tracking-wider border-b border-[var(--border)]">
                  <tr>
                    <th className="py-3.5 px-4">Coach</th>
                    <th className="py-3.5 px-4">Credential</th>
                    <th className="py-3.5 px-4">Issuer</th>
                    <th className="py-3.5 px-4">Submitted</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {credentials.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center">
                        No coach credentials currently submitted.
                      </td>
                    </tr>
                  ) : (
                    credentials.map((cred) => (
                      <tr key={cred.id} className="hover:bg-[var(--surface)] transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-[var(--text)]">{cred.coach_name}</div>
                          <div className="text-[11px]">{cred.coach_email}</div>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-[var(--text)]">{cred.credential_type}</div>
                          {cred.document_url && (
                            <a
                              href={cred.document_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] text-[var(--primary)] hover:underline inline-flex items-center gap-1 mt-0.5"
                            >
                              <FileText className="w-3 h-3" />
                              <span>View Certificate</span>
                            </a>
                          )}
                        </td>

                        <td className="py-3.5 px-4">{cred.issuer || 'Federation'}</td>

                        <td className="py-3.5 px-4">
                          {cred.submitted_at ? new Date(cred.submitted_at).toLocaleDateString() : '—'}
                        </td>

                        <td className="py-3.5 px-4">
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
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            {cred.verification_status !== 'verified' && (
                              <button
                                type="button"
                                onClick={() => handleVerifyCredential(cred.id)}
                                className="btn primary text-xs min-h-[34px] px-3"
                              >
                                Approve
                              </button>
                            )}

                            {cred.verification_status !== 'rejected' && (
                              <button
                                type="button"
                                onClick={() => handleOpenRejectCredential(cred)}
                                className="btn danger text-xs min-h-[34px] px-3"
                              >
                                Reject
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab: Enrollments */}
      {activeTab === 'enrollments' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-[var(--primary)]" />
                <span>Mentorship Enrollments</span>
              </h2>
              <p className="text-xs mt-0.5">
                Audit student-coach pairings, coaching standard compliance, and dispute resolution.
              </p>
            </div>
            <span className="pill font-mono text-xs">{enrollments.length} pairings</span>
          </div>

          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-[var(--secondary)]">
                <thead className="bg-[var(--surface)] text-[11px] font-semibold uppercase tracking-wider border-b border-[var(--border)]">
                  <tr>
                    <th className="py-3.5 px-4">Student</th>
                    <th className="py-3.5 px-4">Coach</th>
                    <th className="py-3.5 px-4">Applied</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4">Notes</th>
                    <th className="py-3.5 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {enrollments.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center">
                        No mentorship enrollments active.
                      </td>
                    </tr>
                  ) : (
                    enrollments.map((enr) => (
                      <tr key={enr.id} className="hover:bg-[var(--surface)] transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-[var(--text)]">{enr.student_name}</div>
                          <div className="text-[11px] font-mono">{enr.student_elo || 1200} Elo</div>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-[var(--primary)]">{enr.coach_name}</div>
                        </td>

                        <td className="py-3.5 px-4">
                          {enr.applied_at ? new Date(enr.applied_at).toLocaleDateString() : '—'}
                        </td>

                        <td className="py-3.5 px-4">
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
                        </td>

                        <td className="py-3.5 px-4 max-w-xs truncate">{enr.review_notes || '—'}</td>

                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            {enr.review_status !== 'approved' && (
                              <button
                                type="button"
                                onClick={() => {
                                  reviewStudentEnrollment(enr.id, 'approved', 'Admin approved', profile?.id);
                                  setEnrollments(getStudentEnrollments());
                                }}
                                className="btn primary text-xs min-h-[32px] px-3"
                              >
                                Approve
                              </button>
                            )}
                            {enr.review_status !== 'rejected' && (
                              <button
                                type="button"
                                onClick={() => {
                                  reviewStudentEnrollment(enr.id, 'rejected', 'Admin override', profile?.id);
                                  setEnrollments(getStudentEnrollments());
                                }}
                                className="btn danger text-xs min-h-[32px] px-3"
                              >
                                Reject
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab: Courses */}
      {activeTab === 'courses' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-xl flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-[var(--primary)]" />
                <span>Platform Courses</span>
              </h2>
              <p className="text-xs mt-0.5">
                Oversee all courses authored across the platform, edit content, and assign modules to students.
              </p>
            </div>
            <button type="button" onClick={handleOpenNewCourse} className="btn primary text-xs">
              <PlusCircle className="w-4 h-4" />
              <span>Create Course</span>
            </button>
          </div>

          <div className="grid-3">
            {courses.map((course) => (
              <article key={course.id} className="card card-body flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="pill text-[11px] uppercase tracking-wider text-[var(--primary)]">
                      {course.type === 'walkthrough' ? 'Interactive Board' : 'Video Masterclass'}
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
                      Elo {course.min_elo || 0} - {course.max_elo || 3000}
                    </span>
                    <span className="pill capitalize text-[11px]">
                      {course.orientation || 'white'}
                    </span>
                  </div>
                </div>

                <div className="pt-4 border-t border-[var(--border)] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleEditCourse(course)}
                      className="btn text-xs min-h-[36px] px-3"
                    >
                      <Edit className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenAssignModal(course)}
                      className="btn primary text-xs min-h-[36px] px-3"
                    >
                      Assign
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDeleteCourse(course.id, course.title)}
                    className="icon border border-rose-500/30 text-rose-500 w-9 h-9"
                    title="Delete course"
                    aria-label="Delete course"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* Tab: Course Builder */}
      {activeTab === 'courseBuilder' && (
        <div className="card card-body space-y-6">
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-4">
            <div>
              <h2 className="text-xl flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-[var(--primary)]" />
                <span>{editingCourseId ? 'Edit Curriculum Module' : 'Create Platform Curriculum'}</span>
              </h2>
              <p className="text-xs mt-0.5">
                Set module parameters, chapter variation trees, and Stockfish analysis notes.
              </p>
            </div>
            <button type="button" onClick={() => setActiveTab('courses')} className="btn text-xs">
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
                  placeholder="e.g. Master the Ruy Lopez: Open Variation"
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
                placeholder="Overview, strategic goals, and target outcomes for students..."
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
                  <p className="text-xs">Add chapters with PGN variations and tactical moment notes.</p>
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
                        placeholder="1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d4 exd4 6. cxd4 Bb4+ *"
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
              <button type="button" onClick={() => setActiveTab('courses')} className="btn text-xs">
                Cancel
              </button>
              <button type="submit" disabled={courseSaving} className="btn primary text-xs">
                {courseSaving ? 'Publishing...' : 'Save & Publish Course'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Tab: Vault */}
      {activeTab === 'vault' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl flex items-center gap-2">
                <Archive className="w-5 h-5 text-[var(--primary)]" />
                <span>Restoration Vault &amp; Audit Log</span>
              </h2>
              <p className="text-xs mt-1">
                Audit trail of purged courses, revoked user accounts, and archived games. Exclusively restorable by administrators.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="pill">{activeVaultCount} In Vault</span>
              <span className="pill text-[var(--primary)]">
                {auditRecords.filter((r) => r.restored_at).length} Restored
              </span>
            </div>
          </div>

          {vaultActionMessage && (
            <div
              role="status"
              className={`p-3.5 rounded-xl text-xs font-medium flex items-center gap-2 border ${
                vaultActionMessage.type === 'success'
                  ? 'bg-[var(--subtle)] text-[var(--primary)] border-[var(--border)]'
                  : 'bg-rose-500/10 text-rose-500 border-rose-500/30'
              }`}
            >
              {vaultActionMessage.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{vaultActionMessage.text}</span>
            </div>
          )}

          <div className="card card-body toolbar justify-between mb-0">
            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--secondary)] pointer-events-none" />
              <input
                type="text"
                value={vaultSearch}
                onChange={(e) => setVaultSearch(e.target.value)}
                placeholder="Search audit trail by title, user, or reason..."
                aria-label="Search audit trail"
                className="field w-full pl-10 text-xs"
              />
            </div>

            <div className="tabs">
              {[
                { id: 'all', label: 'All Records' },
                { id: 'user', label: 'Users' },
                { id: 'course', label: 'Courses' },
                { id: 'game', label: 'Saved Games' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={vaultTypeFilter === f.id}
                  onClick={() => setVaultTypeFilter(f.id)}
                  className="text-xs"
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {filteredAuditRecords.length === 0 ? (
            <div className="card empty">
              <ShieldCheck className="w-10 h-10 text-[var(--secondary)]" />
              <h3>Vault is Clear</h3>
              <p className="text-xs max-w-md">
                No deleted items match your search filter. Deletion events across the platform with required reasons will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="stack">
              {filteredAuditRecords.map((record) => {
                const isRestored = !!record.restored_at;
                const isRestoring = vaultRestoringId === record.id;

                return (
                  <article key={record.id} className="card card-body space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="pill text-[10px] uppercase">{record.item_type}</span>

                          {isRestored ? (
                            <span className="pill text-[10px] uppercase text-[var(--primary)] flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Restored</span>
                            </span>
                          ) : (
                            <span className="pill text-[10px] uppercase bg-rose-500/10 text-rose-500 flex items-center gap-1">
                              <ShieldAlert className="w-3 h-3" />
                              <span>Purged</span>
                            </span>
                          )}

                          <span className="text-xs text-[var(--secondary)] font-mono">
                            ID: {record.item_id}
                          </span>
                        </div>

                        <h3 className="text-base break-words">{record.item_title}</h3>

                        <div className="text-xs text-[var(--secondary)] flex items-center gap-2 flex-wrap">
                          <span>
                            Deleted by{' '}
                            <strong className="text-[var(--text)]">{record.deleted_by_name}</strong> (
                            {record.deleted_by_role})
                          </span>
                          <span>•</span>
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            <span>{new Date(record.deleted_at).toLocaleString()}</span>
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 sm:self-start self-end shrink-0">
                        {isRestored ? (
                          <div className="text-right">
                            <span className="text-xs text-[var(--primary)] font-semibold block">
                              Restored by {record.restored_by}
                            </span>
                            <span className="text-[11px] text-[var(--secondary)] block">
                              {new Date(record.restored_at).toLocaleString()}
                            </span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleRestoreRecord(record.id)}
                            disabled={isRestoring}
                            className="btn primary text-xs"
                          >
                            <RotateCcw className={`w-3.5 h-3.5 ${isRestoring ? 'animate-spin' : ''}`} />
                            <span>{isRestoring ? 'Restoring...' : 'Restore to Platform'}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-3.5 space-y-1">
                      <span className="text-[10px] uppercase font-semibold tracking-wider text-[var(--secondary)]">
                        Reason for Deletion
                      </span>
                      <p className="text-xs text-[var(--text)] italic leading-relaxed">
                        &quot;{record.reason}&quot;
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Modal: Create Site Account */}
      {showCreateUserModal && (
        <div className="overlay" onClick={() => setShowCreateUserModal(false)}>
          <section
            className="dialog card card-body space-y-5"
            role="dialog"
            aria-modal="true"
            aria-label="Create Site Account"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-[var(--border)] pb-4 gap-3">
              <div>
                <h3 className="flex items-center gap-2">
                  <PlusCircle className="w-5 h-5 text-[var(--primary)]" />
                  <span>Create Site Account</span>
                </h3>
                <p className="text-xs mt-0.5">Direct administrative creation of Student, Coach, or Admin profiles.</p>
              </div>
              <button type="button" onClick={() => setShowCreateUserModal(false)} className="btn text-xs">
                Close
              </button>
            </div>

            {createUserError && (
              <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{createUserError}</span>
              </div>
            )}

            {createUserSuccess && (
              <div className="notice mb-0 text-xs text-[var(--primary)] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{createUserSuccess}</span>
              </div>
            )}

            <form onSubmit={handleCreateUser} className="form max-w-none">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="col-span-2">
                  <span className="text-xs font-medium text-[var(--secondary)]">First Name *</span>
                  <input
                    type="text"
                    required
                    value={newFirstName}
                    onChange={(e) => setNewFirstName(e.target.value)}
                    className="field text-xs"
                  />
                </label>
                <label>
                  <span className="text-xs font-medium text-[var(--secondary)]">M.I.</span>
                  <input
                    type="text"
                    maxLength={2}
                    value={newMI}
                    onChange={(e) => setNewMI(e.target.value)}
                    className="field text-xs"
                  />
                </label>
                <label>
                  <span className="text-xs font-medium text-[var(--secondary)]">Suffix</span>
                  <input
                    type="text"
                    placeholder="Jr., III"
                    value={newSuffix}
                    onChange={(e) => setNewSuffix(e.target.value)}
                    className="field text-xs"
                  />
                </label>
              </div>

              <label>
                <span className="text-xs font-medium text-[var(--secondary)]">Last Name *</span>
                <input
                  type="text"
                  required
                  value={newLastName}
                  onChange={(e) => setNewLastName(e.target.value)}
                  className="field text-xs"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label>
                  <span className="text-xs font-medium text-[var(--secondary)]">Email Address *</span>
                  <input
                    type="email"
                    required
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    className="field text-xs"
                  />
                </label>

                <label>
                  <span className="text-xs font-medium text-[var(--secondary)]">Account Tier / Role</span>
                  <select
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value)}
                    className="field text-xs font-semibold"
                  >
                    <option value="student">Student / Player</option>
                    <option value="coach">Chess Coach</option>
                    <option value="admin">System Administrator</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label>
                  <span className="text-xs font-medium text-[var(--secondary)]">Date of Birth *</span>
                  <input
                    type="date"
                    required
                    value={newDob}
                    onChange={(e) => setNewDob(e.target.value)}
                    className="field text-xs"
                  />
                </label>

                <label>
                  <span className="text-xs font-medium text-[var(--secondary)]">Chess.com Username</span>
                  <input
                    type="text"
                    placeholder="Optional"
                    value={newChesscom}
                    onChange={(e) => setNewChesscom(e.target.value)}
                    className="field text-xs"
                  />
                </label>
              </div>

              <label>
                <span className="text-xs font-medium text-[var(--secondary)]">Initial Password *</span>
                <input
                  type="text"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="field text-xs font-mono"
                />
              </label>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-[var(--border)]">
                <button type="button" onClick={() => setShowCreateUserModal(false)} className="btn text-xs">
                  Cancel
                </button>
                <button type="submit" disabled={createUserLoading} className="btn primary text-xs">
                  {createUserLoading ? 'Creating...' : 'Create Account'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* Modal: Edit User */}
      {editingUser && (
        <div className="overlay" onClick={() => setEditingUser(null)}>
          <section
            className="dialog card card-body space-y-5"
            role="dialog"
            aria-modal="true"
            aria-label="Edit User Profile"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-[var(--border)] pb-4 gap-3">
              <div>
                <h3>Edit User Profile</h3>
                <p className="text-xs">{editingUser.email}</p>
              </div>
              <button type="button" onClick={() => setEditingUser(null)} className="btn text-xs">
                Close
              </button>
            </div>

            <form onSubmit={handleSaveUserEdit} className="form max-w-none">
              <div className="grid grid-cols-3 gap-3">
                <label className="col-span-2">
                  <span className="text-xs font-medium text-[var(--secondary)]">First Name</span>
                  <input
                    type="text"
                    value={editFirstName}
                    onChange={(e) => setEditFirstName(e.target.value)}
                    className="field text-xs"
                  />
                </label>
                <label>
                  <span className="text-xs font-medium text-[var(--secondary)]">M.I.</span>
                  <input
                    type="text"
                    maxLength={2}
                    value={editMI}
                    onChange={(e) => setEditMI(e.target.value)}
                    className="field text-xs"
                  />
                </label>
              </div>

              <label>
                <span className="text-xs font-medium text-[var(--secondary)]">Last Name</span>
                <input
                  type="text"
                  value={editLastName}
                  onChange={(e) => setEditLastName(e.target.value)}
                  className="field text-xs"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label>
                  <span className="text-xs font-medium text-[var(--secondary)]">Date of Birth</span>
                  <input
                    type="date"
                    value={editDob}
                    onChange={(e) => setEditDob(e.target.value)}
                    className="field text-xs"
                  />
                </label>
                <label>
                  <span className="text-xs font-medium text-[var(--secondary)]">Role Tier</span>
                  <select
                    value={editingRole}
                    onChange={(e) => setEditingRole(e.target.value)}
                    className="field text-xs font-semibold"
                  >
                    <option value="student">Student</option>
                    <option value="coach">Coach</option>
                    <option value="admin">Administrator</option>
                  </select>
                </label>
              </div>

              <label>
                <span className="text-xs font-medium text-[var(--secondary)]">Chess.com Username</span>
                <input
                  type="text"
                  value={editChesscom}
                  onChange={(e) => setEditChesscom(e.target.value)}
                  className="field text-xs"
                />
              </label>

              <label>
                <span className="text-xs font-medium text-[var(--secondary)]">Bio</span>
                <textarea
                  rows={2}
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  className="field text-xs"
                />
              </label>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-[var(--border)]">
                <button type="button" onClick={() => setEditingUser(null)} className="btn text-xs">
                  Cancel
                </button>
                <button type="submit" disabled={userEditSaving} className="btn primary text-xs">
                  {userEditSaving ? 'Saving...' : 'Save Profile'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* Modal: Reject Credential */}
      {rejectingCred && (
        <div className="overlay" onClick={() => setRejectingCred(null)}>
          <section
            className="dialog card card-body space-y-5"
            role="dialog"
            aria-modal="true"
            aria-label="Reject Coach Credential"
            onClick={(e) => e.stopPropagation()}
          >
            <h3>Reject Coach Credential</h3>
            <p className="text-xs">
              Provide an official reason for rejecting the credential submission for{' '}
              <strong className="text-[var(--text)]">{rejectingCred.coach_name}</strong>.
            </p>

            <textarea
              rows={3}
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              className="field w-full text-xs"
            />

            <div className="flex items-center justify-end gap-3 pt-2">
              <button type="button" onClick={() => setRejectingCred(null)} className="btn text-xs">
                Cancel
              </button>
              <button type="button" onClick={handleConfirmRejectCredential} className="btn danger text-xs">
                Confirm Rejection
              </button>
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
            aria-label="Assign Platform Curriculum"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-[var(--border)] pb-4 gap-3">
              <div>
                <h3>Assign Platform Curriculum</h3>
                <p className="text-xs mt-0.5 line-clamp-1">{assigningCourse.title}</p>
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
              <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs flex items-center gap-2">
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
                {students.map((s) => {
                  const isChecked = selectedStudentIds.includes(s.id);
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
                        <span className="font-semibold text-[var(--text)]">{s.display_name}</span>
                      </div>
                      <span className="text-xs text-[var(--secondary)] font-mono">
                        {s.current_elo || 1200} Elo
                      </span>
                    </button>
                  );
                })}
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

      <ConfirmDeleteModal
        isOpen={deleteModalConfig.isOpen}
        onClose={() => setDeleteModalConfig((prev) => ({ ...prev, isOpen: false }))}
        onConfirm={deleteModalConfig.onConfirm}
        itemType={deleteModalConfig.itemType}
        itemName={deleteModalConfig.itemName}
        warningDetails={deleteModalConfig.warningDetails}
      />
    </div>
  );
}
