import React, { useState } from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';

export default function ConfirmDeleteModal({
  isOpen,
  onClose,
  onConfirm,
  title = 'Confirm Deletion',
  itemName = '',
  itemType = 'Item',
  warningDetails = 'This action will remove the item from the platform. It will be archived in the Administrator Restoration Vault with your reason.',
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!reason.trim()) {
      setError('Please provide a mandatory reason for deletion before continuing.');
      return;
    }

    setIsSubmitting(true);
    setError('');

    try {
      await onConfirm(reason.trim());
      setReason('');
      onClose();
    } catch (err) {
      setError(err?.message || 'Failed to process deletion. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    if (isSubmitting) return;
    setReason('');
    setError('');
    onClose();
  };

  return (
    <div className="overlay" onClick={handleClose}>
      <div
        className="dialog card card-body space-y-5"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="tile bg-rose-500/10 border border-rose-500/25 text-rose-500 shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[var(--text)]">{title}</h3>
              <span className="pill mt-1 text-[10px] uppercase font-bold tracking-wider bg-rose-500/10 text-rose-500 border border-rose-500/25">
                Critical Deletion
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={isSubmitting}
            aria-label="Close dialog"
            className="icon text-[var(--secondary)] hover:text-[var(--text)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {itemName && (
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-4 space-y-1">
            <span className="text-[10px] uppercase font-bold text-[var(--secondary)] tracking-wider">
              Target {itemType}
            </span>
            <div className="font-bold text-[var(--text)] text-sm break-words">
              {itemName}
            </div>
          </div>
        )}

        <p className="text-xs text-[var(--secondary)] leading-relaxed">
          {warningDetails}
        </p>

        {error && (
          <div className="p-3 bg-rose-500/10 border border-rose-500/25 text-rose-500 text-xs rounded-xl font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text)]">
              Reason for Deletion <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={3}
              required
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (error) setError('');
              }}
              placeholder="State why this item is being deleted (e.g. Obsolete content, duplicate entry, student request)..."
              className="field w-full text-xs"
              autoFocus
            />
            <p className="text-[11px] text-[var(--secondary)]">
              This explanation is submitted to the Administrator Audit Vault and allows the admin to restore the item if needed.
            </p>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={handleClose}
              disabled={isSubmitting}
              className="btn ghost text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !reason.trim()}
              className="btn danger text-xs"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{isSubmitting ? 'Archiving & Deleting...' : 'Confirm Deletion'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
