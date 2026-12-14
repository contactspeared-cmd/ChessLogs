import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getChatContacts, getChatMessages, sendChatMessage } from '../lib/communityStore';
import {
  MessageSquare,
  Send,
  CheckCheck,
  Search,
  BookOpen,
  ShieldCheck,
  Clock,
} from 'lucide-react';

export default function Chat() {
  const { profile, isCoach } = useAuth();
  const location = useLocation();

  const queryParams = new URLSearchParams(location.search);
  const requestedRecipient = queryParams.get('recipient');

  const contacts = useMemo(() => {
    if (!profile?.id) return [];
    return getChatContacts(profile.id, profile.role || 'student');
  }, [profile?.id, profile?.role]);

  const [activeContactId, setActiveContactId] = useState(
    requestedRecipient || (contacts[0]?.id || 'coach-magnus-uuid')
  );
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [inputPgn, setInputPgn] = useState('');
  const [showPgnInput, setShowPgnInput] = useState(false);
  const [contactSearch, setContactSearch] = useState('');
  const messagesEndRef = useRef(null);

  const activeContact = useMemo(() => {
    return contacts.find((c) => c.id === activeContactId) || contacts[0];
  }, [contacts, activeContactId]);

  const loadMessages = () => {
    if (!profile?.id || !activeContactId) return;
    const msgs = getChatMessages(profile.id, activeContactId);
    setMessages(msgs);
  };

  useEffect(() => {
    loadMessages();
  }, [profile?.id, activeContactId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = (e) => {
    e.preventDefault();
    if (!inputText.trim() && !inputPgn.trim()) return;
    if (!profile?.id || !activeContact?.id) return;

    sendChatMessage({
      senderId: profile.id,
      receiverId: activeContact.id,
      text: inputText.trim(),
      pgn: inputPgn.trim(),
    });

    setInputText('');
    setInputPgn('');
    setShowPgnInput(false);
    loadMessages();
  };

  const filteredContacts = useMemo(() => {
    if (!contactSearch.trim()) return contacts;
    const q = contactSearch.toLowerCase();
    return contacts.filter(
      (c) =>
        c.display_name?.toLowerCase().includes(q) ||
        c.email?.toLowerCase().includes(q) ||
        c.chesscom_username?.toLowerCase().includes(q)
    );
  }, [contacts, contactSearch]);

  return (
    <div>
      <div className="page-heading">
        <div className="eyebrow">INBOX</div>
        <h1>{isCoach ? 'Student Chats' : 'Messages'}</h1>
        <p>Revisit your coaching conversations and share annotated PGN lines.</p>
      </div>

      <div className="study inbox">
        {/* Conversations Sidebar */}
        <aside className="card card-body flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[var(--primary)]" />
              <span>Conversations</span>
            </h3>
            <span className="pill">{contacts.length} Active</span>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--secondary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Search conversations..."
              aria-label="Search conversations"
              value={contactSearch}
              onChange={(e) => setContactSearch(e.target.value)}
              className="field w-full pl-9 text-xs"
            />
          </div>

          <div className="stack max-h-[52vh] overflow-y-auto">
            {filteredContacts.length === 0 ? (
              <div className="empty py-6">
                <p className="text-xs">No conversations found.</p>
              </div>
            ) : (
              filteredContacts.map((c) => {
                const isSelected = c.id === activeContactId;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setActiveContactId(c.id)}
                    className={`row ${isSelected ? 'active' : ''}`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <img
                        src={
                          c.avatar_url ||
                          'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100&auto=format&fit=crop&q=80'
                        }
                        alt={c.display_name}
                        className="w-9 h-9 rounded-full object-cover border border-[var(--border)] shrink-0"
                      />
                      <div className="min-w-0 flex-1 text-left">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-semibold text-xs text-[var(--text)] truncate">
                            {c.display_name}
                          </span>
                          <span className="text-[10px] text-[var(--secondary)] capitalize shrink-0">
                            {c.role || 'Member'}
                          </span>
                        </div>
                        <p className="text-[11px] text-[var(--secondary)] truncate mt-0.5">
                          {c.bio || (c.role === 'coach' ? 'FIDE Certified Coach' : 'Student')}
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Active Thread */}
        <section className="card card-body flex flex-col justify-between min-h-[540px]">
          {activeContact ? (
            <>
              <div className="pb-4 mb-4 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img
                    src={
                      activeContact.avatar_url ||
                      'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100&auto=format&fit=crop&q=80'
                    }
                    alt={activeContact.display_name}
                    className="w-10 h-10 rounded-full object-cover border border-[var(--border)] shrink-0"
                  />
                  <div>
                    <div className="flex items-center gap-1.5 font-semibold text-sm text-[var(--text)]">
                      <span>{activeContact.display_name}</span>
                      {activeContact.role === 'coach' && (
                        <ShieldCheck className="w-4 h-4 text-[var(--primary)]" />
                      )}
                    </div>
                    <span className="text-xs text-[var(--secondary)]">
                      {activeContact.chesscom_username
                        ? `@${activeContact.chesscom_username}`
                        : activeContact.email}
                    </span>
                  </div>
                </div>

                <span className="pill flex items-center gap-1.5">
                  <span className="dot text-[var(--primary)]" />
                  <span>Online for instruction</span>
                </span>
              </div>

              <div className="thread flex-1 px-1">
                {messages.length === 0 ? (
                  <div className="empty w-full my-auto">
                    <MessageSquare className="w-8 h-8 text-[var(--secondary)]" />
                    <h3>No messages exchanged yet</h3>
                    <p className="text-xs max-w-xs">
                      Send a study question, opening variation discussion, or tactical position PGN below.
                    </p>
                  </div>
                ) : (
                  messages.map((m) => {
                    const isMine = m.sender_id === profile?.id;
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col max-w-[85%] ${
                          isMine ? 'self-end items-end' : 'self-start items-start'
                        }`}
                      >
                        <div className={`bubble space-y-2 ${isMine ? 'mine' : ''}`}>
                          {m.text && (
                            <p className="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap text-[var(--text)]">
                              {m.text}
                            </p>
                          )}

                          {m.pgn && (
                            <div className="p-2.5 rounded-lg text-[11px] font-mono overflow-x-auto bg-[var(--bg)] border border-[var(--border)] text-[var(--primary)]">
                              <div className="text-[10px] uppercase font-semibold tracking-wider text-[var(--secondary)] mb-1 flex items-center gap-1">
                                <BookOpen className="w-3 h-3" />
                                <span>Chess Move Sequence</span>
                              </div>
                              {m.pgn}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-1 text-[10px] text-[var(--secondary)] mt-1 px-1">
                          <Clock className="w-3 h-3" />
                          <span>
                            {new Date(m.created_at).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                          {isMine && <CheckCheck className="w-3 h-3 text-[var(--primary)] ml-1" />}
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              <form onSubmit={handleSend} className="pt-4 border-t border-[var(--border)] space-y-3">
                {showPgnInput && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-medium text-[var(--secondary)]">
                      <span>Attach PGN Move Sequence</span>
                      <button
                        type="button"
                        onClick={() => setShowPgnInput(false)}
                        className="text-xs text-[var(--secondary)] hover:text-[var(--text)]"
                      >
                        Dismiss
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      placeholder="1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 *"
                      value={inputPgn}
                      onChange={(e) => setInputPgn(e.target.value)}
                      className="field w-full text-xs font-mono text-[var(--primary)]"
                    />
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPgnInput(!showPgnInput)}
                    className={`btn shrink-0 text-xs ${
                      showPgnInput ? 'active' : ''
                    }`}
                    title="Add Chess PGN sequence to your message"
                  >
                    + PGN
                  </button>

                  <input
                    type="text"
                    placeholder="Type your study message or question..."
                    aria-label="Message"
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    className="field flex-1 min-w-0 text-xs sm:text-sm"
                  />

                  <button type="submit" className="btn primary shrink-0 text-xs">
                    <span>Send</span>
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </div>
              </form>
            </>
          ) : (
            <div className="empty my-auto">
              <MessageSquare className="w-8 h-8 text-[var(--secondary)]" />
              <h3>Select a conversation</h3>
              <p className="text-xs">Choose a contact on the left to start chatting.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
