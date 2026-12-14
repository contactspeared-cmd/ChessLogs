// Tickets, feedback, coach applications, coaching requests and messages live on
// the server. This module keeps a copy in the browser so screens can read it
// instantly, and falls back to browser-only records when there is no server.

import { useSyncExternalStore } from 'react';
import { api, getSessionToken, shouldUseLocal } from './api';
import {
  applyStudentEnrollment,
  getCoachCredentials,
  getStudentEnrollments,
  reviewCoachCredential,
  reviewStudentEnrollment,
  STORAGE_CREDENTIALS,
  STORAGE_ENROLLMENTS,
  submitCoachCredential,
  updateAccountRole,
} from './authStore';
import {
  createSupportTicket,
  DIRECTORY_KEY,
  getAllChatMessages,
  getFeedbackItems,
  getSupportTickets,
  markMessagesRead,
  readDirectory,
  sendChatMessage,
  STORAGE_CHAT,
  STORAGE_FEEDBACK,
  STORAGE_SUPPORT,
  submitFeedback,
  updateSupportTicket,
  upvoteFeedback,
} from './communityStore';
import { enrollInCourse, SEED_COURSES, STORAGE_COURSES } from './db';

const UPDATED = 'chesslogs-shared-updated';
let version = 0;

function notify() {
  version += 1;
  window.dispatchEvent(new Event(UPDATED));
}

function subscribe(callback) {
  window.addEventListener(UPDATED, callback);
  return () => window.removeEventListener(UPDATED, callback);
}

/** Re-renders when shared records change. Use the number as an effect or memo dependency. */
export function useSharedVersion() {
  return useSyncExternalStore(subscribe, () => version);
}

const KINDS = {
  tickets: { key: STORAGE_SUPPORT, read: getSupportTickets, owner: 'user_id', action: 'ticket' },
  feedback: { key: STORAGE_FEEDBACK, read: getFeedbackItems, owner: 'user_id', action: 'feedback' },
  credentials: { key: STORAGE_CREDENTIALS, read: () => getCoachCredentials(), owner: 'coach_id', action: 'credential' },
  enrollments: { key: STORAGE_ENROLLMENTS, read: () => getStudentEnrollments(), owner: 'student_id', action: 'enrollment' },
  messages: { key: STORAGE_CHAT, read: getAllChatMessages, owner: 'sender_id', action: 'message' },
};

function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Out of space: the copy stays as it was, the server still has everything.
  }
}

/** Sends records this person made before they were kept on the server. */
async function uploadOwn(userId) {
  for (const { key, read, owner, action } of Object.values(KINDS)) {
    const items = read();
    const mine = items.filter((item) => !item.synced && !item.refused && item[owner] === userId);
    for (const item of mine) {
      try {
        const res = await api.community.post(action, item);
        if (res?.success) item.synced = true;
      } catch (err) {
        if (shouldUseLocal(err)) return;
        item.refused = true;
      }
    }
    if (mine.length) save(key, items);
  }
}

let running = Promise.resolve(false);

async function pull(userId) {
  const token = getSessionToken();
  if (userId && token) await uploadOwn(userId);
  let data;
  try {
    data = await api.community.getAll();
  } catch {
    return false;
  }
  // Signed out or switched account meanwhile: this answer is for someone else.
  if (!Array.isArray(data?.feedback) || getSessionToken() !== token) return false;

  for (const [kind, { key, read }] of Object.entries(KINDS)) {
    const fromServer = data[kind];
    if (!fromServer) continue;
    const ids = new Set(fromServer.map((item) => item.id));
    const onlyHere = read().filter((item) => !item.synced && !ids.has(item.id));
    save(key, [...fromServer.map((item) => ({ ...item, synced: true })), ...onlyHere]);
  }
  save(DIRECTORY_KEY, { contacts: data.contacts || null, coaches: data.coaches || [], assigned: data.assigned_course_ids || [] });
  notify();
  return true;
}

/** Brings the browser copy up to date. Calls queue up, so the last one sees the latest state. */
export function refreshShared(userId) {
  running = running.then(() => pull(userId)).catch(() => false);
  return running;
}

/** Forgets what belongs to the account that is signing out. */
export function clearShared() {
  Object.values(KINDS).forEach(({ key, read }) => save(key, read().filter((item) => !item.synced)));
  localStorage.removeItem(DIRECTORY_KEY);
  notify();
}

/** Loads the published courses next to the built-in starter ones. */
export async function refreshCatalog() {
  try {
    const courses = await api.courses.getAll(null);
    if (!Array.isArray(courses)) return;
    const ids = new Set(courses.map((c) => c.id));
    const stored = JSON.parse(localStorage.getItem(STORAGE_COURSES) || '[]').filter((c) => !c.synced && !ids.has(c.id));
    save(STORAGE_COURSES, [...courses.map((c) => ({ ...c, synced: true })), ...(stored.length ? stored : SEED_COURSES)]);
    notify();
  } catch {
    // No server: the courses already in this browser are the catalog.
  }
}

async function change(userId, request, local) {
  try {
    const res = await request();
    if (res?.success) {
      await refreshShared(userId);
      return;
    }
  } catch (err) {
    if (!shouldUseLocal(err)) throw err;
  }
  local();
  notify();
}

export const createTicket = (profile, ticket) =>
  change(
    profile.id,
    () => api.community.post('ticket', ticket),
    () => createSupportTicket({ ...ticket, userId: profile.id, userName: profile.display_name, userEmail: profile.email })
  );

export const replyToTicket = (profile, id, { status, response }) =>
  change(profile.id, () => api.community.post('ticket_update', { id, status, response }), () => updateSupportTicket(id, { status, response }));

export const postFeedback = (profile, feedback) =>
  change(
    profile.id,
    () => api.community.post('feedback', feedback),
    () => submitFeedback({ ...feedback, userId: profile.id, userName: profile.display_name })
  );

export const voteForFeedback = (profile, id) => change(profile.id, () => api.community.post('vote', { id }), () => upvoteFeedback(id));

export const submitCredential = (profile, c) =>
  change(
    profile.id,
    () => api.community.post('credential', c),
    () =>
      submitCoachCredential({
        coachId: profile.id,
        coachName: profile.display_name,
        coachEmail: profile.email,
        credentialType: c.credential_type,
        issuer: c.issuer,
        documentUrl: c.document_url,
        rating: c.rating,
        specialty: c.specialty,
        experience: c.experience,
        bio: c.bio,
      })
  );

export const reviewCredential = (profile, id, status, reason = '') =>
  change(profile.id, () => api.community.post('credential_review', { id, status, reason }), () => reviewCoachCredential(id, status, reason, profile.id));

export const requestCoaching = (profile, coach, notes) =>
  change(
    profile.id,
    () => api.community.post('enrollment', { coach_id: coach.id, review_notes: notes }),
    () =>
      applyStudentEnrollment({
        studentId: profile.id,
        studentName: profile.display_name,
        studentEmail: profile.email,
        studentElo: profile.current_elo,
        coachId: coach.id,
        coachName: coach.display_name,
        notes,
      })
  );

export const reviewEnrollment = (profile, id, status, notes) =>
  change(
    profile.id,
    () => api.community.post('enrollment_review', { id, status, notes }),
    () => reviewStudentEnrollment(id, status, notes, profile.role === 'admin' ? profile.id : null)
  );

export const sendMessage = (profile, receiverId, text, pgn) =>
  change(
    profile.id,
    () => api.community.post('message', { receiver_id: receiverId, text, pgn }),
    () => sendChatMessage({ senderId: profile.id, receiverId, text, pgn })
  );

/** Marks a conversation read here at once, then on the server. */
export function readConversation(userId, contactId) {
  if (!getAllChatMessages().some((m) => m.receiver_id === userId && m.sender_id === contactId && !m.is_read)) return;
  markMessagesRead(userId, contactId);
  notify();
  api.community.post('messages_read', { contact_id: contactId }).catch(() => {});
}

export const changeRole = (profile, id, role) => change(profile.id, () => api.auth.setRole(id, role), () => updateAccountRole(id, role));

export const joinCourse = (profile, courseId) =>
  change(profile.id, () => api.assignments.enroll(courseId), () => enrollInCourse(courseId, profile.id));

export const findCoach = (id) => readDirectory()?.coaches?.find((c) => c.id === id) || null;
