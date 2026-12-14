import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { checkBackendHealth } from './api';
import { getDeletionHistory } from './auditStore';
import { getFeedbackItems, getSupportTickets } from './communityStore';
import { getAllAccounts, getAllStudents, getCoachCredentials, getCourses, getStudentEnrollments } from './db';
import { refreshShared, useSharedVersion } from './sharedStore';
import { collectGames } from './staffStats';

const EMPTY = {
  accounts: [],
  students: [],
  courses: [],
  history: [],
  serverUp: true,
};

/** Everything the admin or coach workspace shows, with one reload for all of it. */
export default function useStaffData({ role, userId }) {
  const [data, setData] = useState(EMPTY);
  const [loading, setLoading] = useState(true);
  const latest = useRef(0);

  const reload = useCallback(async () => {
    latest.current += 1;
    const run = latest.current;
    const admin = role === 'admin';
    const [students, courses, accounts, history, serverUp] = await Promise.all([
      getAllStudents().catch(() => []),
      getCourses({ role: 'admin' }).catch(() => []),
      admin ? getAllAccounts().catch(() => []) : [],
      admin ? getDeletionHistory() : [],
      checkBackendHealth(),
      refreshShared(userId),
    ]);
    if (run !== latest.current) return null;
    const next = {
      accounts,
      students,
      courses: admin ? courses : courses.filter((c) => !c.created_by || c.created_by === userId),
      history,
      serverUp,
    };
    setData(next);
    setLoading(false);
    return next;
  }, [role, userId]);

  useEffect(() => {
    reload();
  }, [reload]);

  const games = useMemo(() => collectGames(data.students), [data.students]);
  const coursesById = useMemo(() => new Map(data.courses.map((c) => [c.id, c])), [data.courses]);

  const version = useSharedVersion();
  const shared = useMemo(() => {
    const admin = role === 'admin';
    return {
      version,
      credentials: getCoachCredentials(admin ? null : userId),
      enrollments: getStudentEnrollments(admin ? null : userId),
      tickets: admin ? getSupportTickets() : [],
      feedback: admin ? getFeedbackItems() : [],
    };
  }, [version, role, userId]);

  return { ...data, ...shared, games, coursesById, loading, reload };
}
