import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { getSupportTickets, createSupportTicket } from '../lib/communityStore';
import {
  HelpCircle,
  MessageSquare,
  CheckCircle2,
  Clock,
  ChevronDown,
  ChevronUp,
  Send,
} from 'lucide-react';

export default function Support() {
  const { profile } = useAuth();
  const [tickets, setTickets] = useState(() => getSupportTickets(profile?.id));
  const [openFaq, setOpenFaq] = useState(null);

  const [category, setCategory] = useState('MoveTrainer');
  const [priority, setPriority] = useState('medium');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const faqs = [
    {
      q: 'How does the MoveTrainer Spaced Repetition system work?',
      a: 'MoveTrainer tracks every move variation you play in an interactive course. When you complete moves accurately, the repetition interval increases. When you make an error, the interval drops and the move is prioritized for review.',
    },
    {
      q: 'Can I study courses without being a private coaching student?',
      a: 'Yes. All interactive masterclasses in the marketplace are freely available for open enrollment. If you desire dedicated 1-on-1 private mentoring and personalized game reviews, visit the coach profile to apply for official mentorship.',
    },
    {
      q: 'How is game accuracy calculated with Stockfish 18 NNUE?',
      a: 'ChessLogs evaluates all positions locally inside your browser using a WASM Web Worker. Expected Points Lost (EPL) curves calculate your accuracy percentage across all plies.',
    },
    {
      q: 'How do I sync my recent matches from Chess.com?',
      a: 'Navigate to Games from the top navigation bar, ensure your Chess.com username is entered in your profile, and click "Sync Chess.com Matches". Up to 50 recent games are imported and categorized by ECO opening code.',
    },
  ];

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) return;

    const newTicket = createSupportTicket({
      userId: profile?.id || 'guest',
      userName: profile?.display_name || 'ChessLogs Learner',
      userEmail: profile?.email || 'learner@chesslogs.com',
      category,
      subject,
      message,
      priority,
    });

    if (newTicket) {
      setTickets((prev) => [newTicket, ...prev]);
      setSubject('');
      setMessage('');
      setSubmitted(true);
      setTimeout(() => setSubmitted(false), 3500);
    }
  };

  return (
    <div className="wrap inner space-y-8">
      <div className="page-heading">
        <div className="eyebrow">HELP CENTER</div>
        <h1 style={{ fontFamily: 'Fraunces, Georgia, serif', fontWeight: 500 }}>
          How can we help?
        </h1>
        <p>
          Find answers to frequently asked questions about MoveTrainer, Stockfish analysis, and coach mentorship, or submit a direct inquiry to our support staff.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
        <div className="space-y-4">
          <h2 className="flex items-center gap-2 text-lg">
            <HelpCircle className="w-5 h-5" style={{ color: 'var(--primary)' }} />
            <span>Frequently Asked Questions</span>
          </h2>

          <div className="stack">
            {faqs.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={idx} className="card overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full text-left p-4 flex items-center justify-between gap-3 font-semibold text-sm"
                    aria-expanded={isOpen}
                  >
                    <span>{faq.q}</span>
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4 shrink-0" style={{ color: 'var(--secondary)' }} />
                    ) : (
                      <ChevronDown className="w-4 h-4 shrink-0" style={{ color: 'var(--secondary)' }} />
                    )}
                  </button>
                  {isOpen && (
                    <div
                      className="p-4 pt-3 text-sm leading-relaxed"
                      style={{
                        borderTop: '1px solid var(--border)',
                        background: 'var(--surface)',
                      }}
                    >
                      <p>{faq.a}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="card card-body space-y-4">
          <div className="pb-3" style={{ borderBottom: '1px solid var(--border)' }}>
            <h2 className="flex items-center gap-2 text-lg">
              <MessageSquare className="w-5 h-5" style={{ color: 'var(--primary)' }} />
              <span>Submit a Support Inquiry</span>
            </h2>
            <p className="mt-1">We reply within 24 hours.</p>
          </div>

          {submitted && (
            <div className="notice flex items-center gap-2 text-xs font-medium" role="status">
              <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: 'var(--primary)' }} />
              <span>Ticket submitted successfully! Check status below.</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="form">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label>
                Topic Category
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="field"
                >
                  <option value="MoveTrainer">MoveTrainer / Spaced Repetition</option>
                  <option value="Courses">Course Enrollment &amp; Playback</option>
                  <option value="Engine">Stockfish 18 NNUE Accuracy</option>
                  <option value="Coaching">Coaching &amp; Mentorship</option>
                  <option value="Account">Account &amp; Profile</option>
                </select>
              </label>

              <label>
                Priority
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                  className="field"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </label>
            </div>

            <label>
              Subject
              <input
                type="text"
                required
                placeholder="Brief summary of the issue..."
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="field"
              />
            </label>

            <label>
              Detailed Description
              <textarea
                rows={3}
                required
                placeholder="Include steps to reproduce or specific course chapter..."
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="field"
              />
            </label>

            <button type="submit" className="btn primary">
              <span>Submit Ticket</span>
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>

      <div className="card card-body space-y-4">
        <h2 className="flex items-center gap-2 text-lg">
          <Clock className="w-5 h-5" style={{ color: 'var(--primary)' }} />
          <span>Your Support Ticket History</span>
        </h2>

        {tickets.length === 0 ? (
          <div className="empty">
            <Clock className="w-7 h-7" style={{ color: 'var(--secondary)' }} />
            <p>No support inquiries submitted yet.</p>
          </div>
        ) : (
          <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
            {tickets.map((tkt) => (
              <div key={tkt.id} className="py-4 space-y-2 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs" style={{ color: 'var(--secondary)' }}>
                      {tkt.id}
                    </span>
                    <strong>{tkt.subject}</strong>
                    <span className="pill">{tkt.category}</span>
                  </div>
                  <span className="pill uppercase">{tkt.status}</span>
                </div>

                <p className="leading-relaxed">{tkt.message}</p>

                {tkt.response && (
                  <div className="notice mb-0 space-y-1">
                    <div className="eyebrow text-xs">STAFF RESPONSE</div>
                    <p className="text-sm">{tkt.response}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
