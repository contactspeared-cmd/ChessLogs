import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { getFeedbackItems, submitFeedback, upvoteFeedback } from '../lib/communityStore';
import {
  Star,
  ThumbsUp,
  Send,
  CheckCircle2,
  Sparkles,
  TrendingUp,
} from 'lucide-react';

export default function Feedback() {
  const { profile } = useAuth();
  const [feedbacks, setFeedbacks] = useState(() => getFeedbackItems());

  const [category, setCategory] = useState('Feature Request');
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [comments, setComments] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!title.trim() || !comments.trim()) return;

    const newFb = submitFeedback({
      userId: profile?.id || 'guest',
      userName: profile?.display_name || 'Community Member',
      category,
      rating,
      title,
      comments,
    });

    if (newFb) {
      setFeedbacks((prev) => [newFb, ...prev]);
      setTitle('');
      setComments('');
      setSubmitted(true);
      setTimeout(() => setSubmitted(false), 3000);
    }
  };

  const handleUpvote = (id) => {
    const updated = upvoteFeedback(id);
    if (updated) {
      setFeedbacks((prev) =>
        prev.map((f) => (f.id === id ? { ...f, upvotes: updated.upvotes } : f))
      );
    }
  };

  return (
    <div className="wrap inner space-y-8">
      <div className="page-heading">
        <div className="eyebrow">COMMUNITY</div>
        <h1 style={{ fontFamily: 'Fraunces, Georgia, serif', fontWeight: 500 }}>
          Feedback &amp; Ideas
        </h1>
        <p>
          Share your suggestions, feature requests, or report bugs. Vote on ideas submitted by the community to help us prioritize platform development.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
        <div className="md:col-span-5 card card-body space-y-4">
          <div className="pb-3" style={{ borderBottom: '1px solid var(--border)' }}>
            <h2 className="flex items-center gap-2 text-lg">
              <Sparkles className="w-5 h-5" style={{ color: 'var(--primary)' }} />
              <span>Share Your Feedback</span>
            </h2>
            <p className="mt-1">Let us know how we can improve.</p>
          </div>

          {submitted && (
            <div className="notice flex items-center gap-2 text-xs font-medium" role="status">
              <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: 'var(--primary)' }} />
              <span>Thank you! Your feedback has been posted.</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="form">
            <label>
              Feedback Category
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="field"
              >
                <option value="Feature Request">Feature Request</option>
                <option value="User Experience">User Experience / UI</option>
                <option value="Course Content">Course Content &amp; PGNs</option>
                <option value="Stockfish Engine">Stockfish NNUE Engine</option>
                <option value="Bug Report">Bug Report</option>
              </select>
            </label>

            <div className="grid gap-1.5">
              <span className="font-medium">Satisfaction Rating</span>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    type="button"
                    key={star}
                    aria-label={`Rate ${star} stars`}
                    onClick={() => setRating(star)}
                    className="p-1 transition-transform hover:scale-110"
                  >
                    <Star
                      className="w-5 h-5"
                      style={{
                        color: star <= rating ? '#f59e0b' : 'var(--border)',
                        fill: star <= rating ? '#f59e0b' : 'none',
                      }}
                    />
                  </button>
                ))}
                <span className="text-xs font-semibold ml-2" style={{ color: 'var(--secondary)' }}>
                  {rating} / 5 Stars
                </span>
              </div>
            </div>

            <label>
              Feedback Title
              <input
                type="text"
                required
                placeholder="e.g. Export training cards to PGN"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="field"
              />
            </label>

            <label>
              Comments &amp; Details
              <textarea
                rows={3}
                required
                placeholder="Describe your idea or experience..."
                value={comments}
                onChange={(e) => setComments(e.target.value)}
                className="field"
              />
            </label>

            <button type="submit" className="btn primary">
              <span>Post Feedback</span>
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>

        <div className="md:col-span-7 card card-body space-y-4">
          <div
            className="flex items-center justify-between pb-3"
            style={{ borderBottom: '1px solid var(--border)' }}
          >
            <h2 className="flex items-center gap-2 text-lg">
              <TrendingUp className="w-5 h-5" style={{ color: 'var(--primary)' }} />
              <span>Community Ideas &amp; Upvotes</span>
            </h2>
            <span className="pill font-mono">{feedbacks.length} ideas</span>
          </div>

          {feedbacks.length === 0 ? (
            <div className="empty">
              <p>No feedback yet.</p>
            </div>
          ) : (
            <div className="stack">
              {feedbacks.map((fb) => (
                <article
                  key={fb.id}
                  className="p-4 rounded-lg space-y-2"
                  style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <strong className="text-sm">{fb.title}</strong>
                        <span className="pill">{fb.category}</span>
                      </div>
                      <div
                        className="flex items-center gap-2 text-xs"
                        style={{ color: 'var(--secondary)' }}
                      >
                        <span>By {fb.user_name}</span>
                        <span>•</span>
                        <div className="flex items-center">
                          {Array.from({ length: fb.rating || 5 }).map((_, i) => (
                            <Star
                              key={i}
                              className="w-3 h-3"
                              style={{ color: '#f59e0b', fill: '#f59e0b' }}
                            />
                          ))}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleUpvote(fb.id)}
                      className="btn shrink-0"
                    >
                      <ThumbsUp className="w-3.5 h-3.5" />
                      <span>{fb.upvotes || 0}</span>
                    </button>
                  </div>

                  <p className="leading-relaxed">{fb.comments}</p>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
