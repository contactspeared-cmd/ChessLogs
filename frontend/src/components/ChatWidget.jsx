import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getChatContacts, getChatMessages, sendChatMessage } from '../lib/communityStore';
import {
  MessageSquare,
  Send,
  X,
  Minus,
  Search,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  ExternalLink,
} from 'lucide-react';

export default function ChatWidget() {
  const { user, profile, isCoach } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [isOpen, setIsOpen] = useState(false);
  const [inputText, setInputText] = useState('');
  const [inputPgn, setInputPgn] = useState('');
  const [showPgnInput, setShowPgnInput] = useState(false);
  const [contactDropdownOpen, setContactDropdownOpen] = useState(false);
  const [contactSearch, setContactSearch] = useState('');
  const [isSideDocked, setIsSideDocked] = useState(() => {
    try {
      return localStorage.getItem('chesslogs_chat_docked') === 'true';
    } catch {
      return false;
    }
  });

  const toggleSideDock = (docked) => {
    setIsSideDocked(docked);
    try {
      localStorage.setItem('chesslogs_chat_docked', docked ? 'true' : 'false');
    } catch {}
  };

  const messagesEndRef = useRef(null);

  const contacts = useMemo(() => {
    if (!profile?.id) return [];
    return getChatContacts(profile.id, profile.role || 'student');
  }, [profile?.id, profile?.role]);

  const [activeContactId, setActiveContactId] = useState('');

  useEffect(() => {
    if (contacts.length > 0 && (!activeContactId || !contacts.some((c) => c.id === activeContactId))) {
      setActiveContactId(contacts[0].id);
    }
  }, [contacts, activeContactId]);

  const activeContact = useMemo(() => {
    return contacts.find((c) => c.id === activeContactId) || contacts[0] || null;
  }, [contacts, activeContactId]);

  const [messages, setMessages] = useState([]);

  const loadMessages = () => {
    if (!profile?.id || !activeContactId) return;
    const msgs = getChatMessages(profile.id, activeContactId);
    setMessages(msgs);
  };

  useEffect(() => {
    loadMessages();
  }, [profile?.id, activeContactId]);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen]);

  const unreadCount = useMemo(() => {
    if (!profile?.id) return 0;
    return messages.filter((m) => m.receiver_id === profile.id && !m.is_read).length;
  }, [messages, profile?.id]);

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

  const handleOpenFullMessenger = () => {
    setIsOpen(false);
    const target = activeContact?.id ? `/messages?recipient=${activeContact.id}` : '/messages';
    navigate(target);
  };

  if (!user || !profile) return null;
  if (location.pathname === '/messages') return null;

  return (
    <>
      {!isOpen && (
        isSideDocked ? (
          <div className="fixed bottom-6 right-0 z-30">
            <button
              type="button"
              onClick={() => toggleSideDock(false)}
              className="flex items-center gap-1.5 pl-3 pr-2 py-3 rounded-l-2xl bg-[var(--raised)] text-[var(--text)] border-y border-l border-[var(--border)] shadow-lg hover:bg-[var(--surface)] transition-colors"
              title="Expand Messages"
              aria-label="Expand Messages"
            >
              <ChevronLeft className="w-5 h-5 text-[var(--primary)]" />
              {unreadCount > 0 && (
                <span className="w-2.5 h-2.5 rounded-full bg-[var(--primary)]" />
              )}
            </button>
          </div>
        ) : (
          <div className="chat-launch flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => toggleSideDock(true)}
              className="btn ghost text-xs px-2 min-h-[36px] bg-[var(--raised)] border border-[var(--border)] shadow-sm"
              title="Dock to side"
              aria-label="Dock chat launcher to side"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setIsOpen(true)}
              className="icon relative shadow-lg"
              title={isCoach ? 'Open Student Messages' : 'Open Chat'}
              aria-label={isCoach ? 'Open Student Messages' : 'Open Chat'}
            >
              <MessageSquare className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>
          </div>
        )
      )}

      {isOpen && (
        <div className="fixed bottom-5 right-5 z-40 w-[360px] sm:w-[400px] h-[520px] max-h-[85vh] card flex flex-col overflow-hidden shadow-2xl">
          <div className="bg-[var(--surface)] border-b border-[var(--border)] p-3 flex items-center justify-between gap-2 shrink-0">
            <div className="relative flex-1 min-w-0">
              <button
                type="button"
                onClick={() => setContactDropdownOpen(!contactDropdownOpen)}
                className="flex items-center gap-2.5 text-left w-full hover:bg-[var(--raised)] p-1.5 rounded-lg transition-colors"
              >
                <div className="relative shrink-0">
                  <img
                    src={
                      activeContact?.avatar_url ||
                      'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100&auto=format&fit=crop&q=80'
                    }
                    alt={activeContact?.display_name || 'Contact'}
                    className="w-8 h-8 rounded-full object-cover border border-[var(--border)]"
                  />
                  <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-[var(--primary)] border-2 border-[var(--surface)] rounded-full" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-[var(--text)] truncate">
                      {activeContact?.display_name || 'Chess Coach'}
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 text-[var(--secondary)] shrink-0" />
                  </div>
                  <div className="text-[11px] text-[var(--secondary)] capitalize truncate">
                    {activeContact?.role || (isCoach ? 'Student' : 'Coach')}
                  </div>
                </div>
              </button>

              {contactDropdownOpen && (
                <div className="absolute top-12 left-0 w-full card card-body p-2 z-50 space-y-2 shadow-xl">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[var(--secondary)] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Search contacts..."
                      value={contactSearch}
                      onChange={(e) => setContactSearch(e.target.value)}
                      className="field w-full pl-8 pr-2 py-1.5 text-xs min-h-[36px]"
                    />
                  </div>
                  <div className="max-h-40 overflow-y-auto stack">
                    {filteredContacts.map((c) => (
                      <button
                        type="button"
                        key={c.id}
                        onClick={() => {
                          setActiveContactId(c.id);
                          setContactDropdownOpen(false);
                        }}
                        className={`row min-h-[38px] text-xs ${
                          c.id === activeContact?.id ? 'active' : ''
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <img
                            src={
                              c.avatar_url ||
                              'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100&auto=format&fit=crop&q=80'
                            }
                            alt={c.display_name}
                            className="w-6 h-6 rounded-full object-cover shrink-0"
                          />
                          <div className="min-w-0 text-left">
                            <div className="font-semibold truncate text-[11px]">{c.display_name}</div>
                            <div className="text-[10px] text-[var(--secondary)] capitalize">{c.role || 'Member'}</div>
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>

                  <div className="pt-1.5 border-t border-[var(--border)]">
                    <button
                      type="button"
                      onClick={handleOpenFullMessenger}
                      className="btn ghost w-full justify-between text-xs text-[var(--primary)] min-h-[36px]"
                    >
                      <span>Open Full Messenger</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleOpenFullMessenger}
                className="icon"
                title="View full chat messenger page"
                aria-label="View full chat messenger page"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="icon"
                title="Minimize"
                aria-label="Minimize chat"
              >
                <Minus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="icon"
                title="Close"
                aria-label="Close chat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 bg-[var(--bg)]">
            {messages.length === 0 ? (
              <div className="empty h-full justify-center">
                <MessageSquare className="w-8 h-8 text-[var(--secondary)]" />
                <p className="text-xs">
                  No messages yet with {activeContact?.display_name || 'this contact'}.
                </p>
                <p className="text-[11px]">
                  Ask questions, share moves, or discuss training.
                </p>
                <button
                  type="button"
                  onClick={handleOpenFullMessenger}
                  className="btn ghost text-xs text-[var(--primary)]"
                >
                  <span>Open in Full Messenger</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="thread max-h-none mb-0">
                {messages.map((m) => {
                  const isMe = m.sender_id === profile.id;
                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col max-w-[85%] ${isMe ? 'items-end self-end' : 'items-start'}`}
                    >
                      <div className={`bubble ${isMe ? 'mine' : ''}`}>
                        {m.text && <p className="text-xs text-[var(--text)]">{m.text}</p>}
                        {m.pgn && (
                          <div className="mt-2 pt-2 border-t border-[var(--border)] text-[11px] font-mono">
                            <div className="text-[10px] uppercase font-bold text-[var(--primary)] flex items-center gap-1 mb-1">
                              <BookOpen className="w-3 h-3" />
                              <span>PGN Variation</span>
                            </div>
                            <div className="bg-[var(--raised)] border border-[var(--border)] p-2 rounded-lg break-words text-[var(--text)]">
                              {m.pgn}
                            </div>
                          </div>
                        )}
                      </div>
                      <span className="text-[10px] text-[var(--secondary)] mt-1 px-1 font-mono">
                        {new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>

          <form onSubmit={handleSend} className="p-3 bg-[var(--surface)] border-t border-[var(--border)] space-y-2 shrink-0">
            {showPgnInput && (
              <textarea
                rows={2}
                placeholder="Paste PGN (e.g. 1. e4 e5 2. Nf3...)"
                value={inputPgn}
                onChange={(e) => setInputPgn(e.target.value)}
                className="field w-full p-2 text-[11px] font-mono min-h-[60px]"
              />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowPgnInput(!showPgnInput)}
                className={`btn px-3 ${showPgnInput ? 'active' : ''}`}
                title="Attach PGN line"
                aria-label="Attach PGN line"
              >
                <BookOpen className="w-4 h-4" />
              </button>

              <input
                type="text"
                placeholder={`Message ${activeContact?.display_name || ''}...`}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                className="field flex-1 min-w-0 text-xs"
              />

              <button
                type="submit"
                disabled={!inputText.trim() && !inputPgn.trim()}
                className="btn primary px-3"
                title="Send"
                aria-label="Send message"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
