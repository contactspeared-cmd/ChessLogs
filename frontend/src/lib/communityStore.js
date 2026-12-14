import { getAllAccounts, getStudentEnrollments, REMOVED_SEED_IDS, REMOVED_SEED_EMAILS } from './authStore';
import { getAllStudents } from './db';

const STORAGE_CHAT = 'chesslogs_chat_messages';
const STORAGE_SUPPORT = 'chesslogs_support_tickets';
const STORAGE_FEEDBACK = 'chesslogs_feedback_items';

const SEED_MESSAGES = [];

const SEED_TICKETS = [];

const SEED_FEEDBACK = [
  {
    id: 'fb-001',
    user_id: 'admin-satoalt33-uuid',
    user_name: 'Admin Desk',
    category: 'User Experience',
    rating: 5,
    title: 'Clean light mode default interface',
    comments: 'High contrast clean slate light mode makes board vision and long study sessions much easier on the eyes.',
    upvotes: 19,
    created_at: new Date(Date.now() - 3600000 * 10).toISOString(),
  },
];

export function getChatMessages(userId1, userId2) {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_CHAT);
    let list = raw ? JSON.parse(raw) : [];
    list = list.filter(
      (m) =>
        !REMOVED_SEED_IDS.has(m.sender_id) &&
        !REMOVED_SEED_IDS.has(m.receiver_id)
    );
    localStorage.setItem(STORAGE_CHAT, JSON.stringify(list));
    return list.filter(
      (m) =>
        (m.sender_id === userId1 && m.receiver_id === userId2) ||
        (m.sender_id === userId2 && m.receiver_id === userId1)
    ).sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  } catch {
    return [];
  }
}

export function sendChatMessage({ senderId, receiverId, text, pgn = '' }) {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem(STORAGE_CHAT);
  const list = raw ? JSON.parse(raw) : [...SEED_MESSAGES];
  const newMsg = {
    id: 'msg-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
    sender_id: senderId,
    receiver_id: receiverId,
    text: (text || '').trim(),
    pgn: (pgn || '').trim(),
    created_at: new Date().toISOString(),
    is_read: false,
  };
  list.push(newMsg);
  localStorage.setItem(STORAGE_CHAT, JSON.stringify(list));
  return newMsg;
}

export function getChatContacts(currentUserId, userRole = 'student') {
  const accounts = getAllAccounts();
  const enrollments = getStudentEnrollments();

  if (userRole === 'coach') {
    const studentIds = enrollments
      .filter((e) => e.coach_id === currentUserId)
      .map((e) => e.student_id);
    const directStudents = accounts.filter(
      (a) => studentIds.includes(a.id) || a.role === 'student'
    );
    return directStudents.length > 0
      ? directStudents
      : accounts.filter((a) => a.id !== currentUserId && a.role !== 'admin');
  }

  if (userRole === 'admin') {
    return accounts.filter((a) => a.id !== currentUserId);
  }

  const coachIds = enrollments
    .filter((e) => e.student_id === currentUserId)
    .map((e) => e.coach_id);
  const myCoaches = accounts.filter(
    (a) => coachIds.includes(a.id) || a.role === 'coach'
  );
  return myCoaches.length > 0
    ? myCoaches
    : accounts.filter((a) => a.role === 'coach');
}

export function getSupportTickets(userId = null) {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_SUPPORT);
    let list = raw ? JSON.parse(raw) : [];
    list = list.filter(
      (t) =>
        !REMOVED_SEED_IDS.has(t.user_id) &&
        !REMOVED_SEED_EMAILS.has(t.user_email?.toLowerCase())
    );
    localStorage.setItem(STORAGE_SUPPORT, JSON.stringify(list));
    if (userId) {
      return list.filter((t) => t.user_id === userId);
    }
    return list;
  } catch {
    return [];
  }
}

export function createSupportTicket({ userId, userName, userEmail, category, subject, message, priority = 'medium' }) {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem(STORAGE_SUPPORT);
  const list = raw ? JSON.parse(raw) : [...SEED_TICKETS];
  const newTicket = {
    id: 'tkt-' + (list.length + 1).toString().padStart(3, '0'),
    user_id: userId,
    user_name: userName || 'Student',
    user_email: userEmail || 'user@chesslogs.com',
    category: category || 'General Support',
    subject: (subject || '').trim(),
    message: (message || '').trim(),
    status: 'open',
    priority,
    response: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  list.unshift(newTicket);
  localStorage.setItem(STORAGE_SUPPORT, JSON.stringify(list));
  return newTicket;
}

export function updateSupportTicket(ticketId, { status, response }) {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem(STORAGE_SUPPORT);
  const list = raw ? JSON.parse(raw) : [...SEED_TICKETS];
  const idx = list.findIndex((t) => t.id === ticketId);
  if (idx !== -1) {
    list[idx] = {
      ...list[idx],
      status: status || list[idx].status,
      response: response !== undefined ? response : list[idx].response,
      updated_at: new Date().toISOString(),
    };
    localStorage.setItem(STORAGE_SUPPORT, JSON.stringify(list));
    return list[idx];
  }
  return null;
}

export function getFeedbackItems() {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_FEEDBACK);
    const list = raw ? JSON.parse(raw) : SEED_FEEDBACK;
    if (!raw) {
      localStorage.setItem(STORAGE_FEEDBACK, JSON.stringify(SEED_FEEDBACK));
    }
    return list.sort((a, b) => b.upvotes - a.upvotes);
  } catch (err) {
    return [];
  }
}

export function submitFeedback({ userId, userName, category, rating, title, comments }) {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem(STORAGE_FEEDBACK);
  const list = raw ? JSON.parse(raw) : [...SEED_FEEDBACK];
  const newFb = {
    id: 'fb-' + (list.length + 1).toString().padStart(3, '0'),
    user_id: userId,
    user_name: userName || 'Community Member',
    category: category || 'Feature Request',
    rating: parseInt(rating, 10) || 5,
    title: (title || '').trim(),
    comments: (comments || '').trim(),
    upvotes: 1,
    created_at: new Date().toISOString(),
  };
  list.unshift(newFb);
  localStorage.setItem(STORAGE_FEEDBACK, JSON.stringify(list));
  return newFb;
}

export function upvoteFeedback(feedbackId) {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem(STORAGE_FEEDBACK);
  const list = raw ? JSON.parse(raw) : [...SEED_FEEDBACK];
  const idx = list.findIndex((f) => f.id === feedbackId);
  if (idx !== -1) {
    list[idx].upvotes = (list[idx].upvotes || 0) + 1;
    localStorage.setItem(STORAGE_FEEDBACK, JSON.stringify(list));
    return list[idx];
  }
  return null;
}
