import { useState } from 'react';
import { submitCredential } from '../../lib/sharedStore';
import { formatDate } from '../../lib/staffStats';
import { Button, Field, inputClass, Notice, PageHeader, Panel, Status } from './ui';

const BLANK = { type: '', issuer: '', url: '' };

export default function CoachingProfileSection({ profile, updateProfile, credentials }) {
  const [form, setForm] = useState({
    min_student_elo: profile?.min_student_elo ?? 0,
    coaching_standards: profile?.coaching_standards || '',
    bio: profile?.bio || '',
  });
  const [credential, setCredential] = useState(BLANK);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const setCred = (key) => (e) => setCredential((c) => ({ ...c, [key]: e.target.value }));

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfile({ ...form, min_student_elo: Number(form.min_student_elo) || 0 });
      setMessage({ text: 'Coaching profile saved.' });
    } catch (err) {
      setMessage({ tone: 'bad', text: err?.message || 'The profile could not be saved. Try again.' });
    }
    setSaving(false);
  };

  const submit = async (e) => {
    e.preventDefault();
    try {
      await submitCredential(profile, {
        credential_type: credential.type.trim(),
        issuer: credential.issuer.trim(),
        document_url: credential.url.trim(),
      });
      setCredential(BLANK);
      setMessage({ text: 'Credential sent to the admins for review.' });
    } catch (err) {
      setMessage({ tone: 'bad', text: err.message });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Coaching profile" summary="What students see before they ask you to coach them." />
      {message && <Notice tone={message.tone} onClose={() => setMessage(null)}>{message.text}</Notice>}

      <div className="grid items-start gap-6 lg:grid-cols-[1.3fr_1fr]">
        <Panel title="Public details">
          <form onSubmit={save} className="space-y-4">
            <Field label="About you">
              <textarea className={inputClass} rows={4} value={form.bio} onChange={set('bio')} placeholder="Titles, playing experience and who you like to teach" />
            </Field>
            <Field label="How you work">
              <textarea className={inputClass} rows={4} value={form.coaching_standards} onChange={set('coaching_standards')} placeholder="Lesson format, weekly study time and what you expect" />
            </Field>
            <Field label="Lowest student rating" hint="Requests from players rated below this are marked, not blocked.">
              <input className={`${inputClass} max-w-[160px]`} type="number" min="0" max="3000" value={form.min_student_elo} onChange={set('min_student_elo')} />
            </Field>
            <Button type="submit" variant="primary" disabled={saving}>{saving ? 'Saving' : 'Save profile'}</Button>
          </form>
        </Panel>

        <Panel title="Credentials" note="An admin checks each one before it shows as verified.">
          {credentials.length > 0 && (
            <ul className="mb-6 divide-y divide-board-line border-y border-board-line text-sm">
              {credentials.map((c) => (
                <li key={c.id} className="space-y-1 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <span className="font-semibold">{c.credential_type}</span>
                    <Status value={c.verification_status} />
                  </div>
                  <div className="text-board-soft">{c.issuer}, sent {formatDate(c.submitted_at)}</div>
                  {c.rejection_reason && <div className="text-board-rustInk">{c.rejection_reason}</div>}
                </li>
              ))}
            </ul>
          )}
          <form onSubmit={submit} className="space-y-4">
            <Field label="Credential">
              <input className={inputClass} required value={credential.type} onChange={setCred('type')} placeholder="FIDE Trainer" />
            </Field>
            <Field label="Issued by">
              <input className={inputClass} required value={credential.issuer} onChange={setCred('issuer')} placeholder="FIDE Trainers' Commission" />
            </Field>
            <Field label="Link to the document">
              <input className={inputClass} type="url" required value={credential.url} onChange={setCred('url')} placeholder="https://" />
            </Field>
            <Button type="submit">Send for review</Button>
          </form>
        </Panel>
      </div>
    </div>
  );
}
