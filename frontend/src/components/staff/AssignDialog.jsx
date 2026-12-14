import { useMemo, useState } from 'react';
import { assignCourseToStudents } from '../../lib/db';
import { matchesQuery, plural, ratingOf } from '../../lib/staffStats';
import { Button, Dialog, Field, inputClass, Notice, SearchField } from './ui';

export default function AssignDialog({ course, students, profile, onSaved, onClose }) {
  const before = useMemo(
    () => new Set(students.filter((s) => (s.assignments || []).some((a) => a.course_id === course.id)).map((s) => s.id)),
    [students, course.id]
  );
  const [selected, setSelected] = useState(before);
  const [query, setQuery] = useState('');
  const [fitsOnly, setFitsOnly] = useState(false);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const visible = students.filter((s) => {
    const rating = ratingOf(s);
    const fits = rating != null && rating >= (course.min_elo || 0) && rating <= (course.max_elo || 3000);
    return matchesQuery(query, s.display_name, s.email, s.chesscom_username) && (!fitsOnly || fits || selected.has(s.id));
  });
  const losing = students.filter((s) => before.has(s.id) && !selected.has(s.id));
  const unchanged = losing.length === 0 && selected.size === before.size;

  const toggle = (id) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await assignCourseToStudents(course.id, [...selected], { reason, deletedBy: profile });
      await onSaved(`${course.title} is now assigned to ${plural(selected.size, 'student')}.`);
      onClose();
    } catch (err) {
      setError(err?.message || 'The assignments could not be saved. Try again.');
      setSaving(false);
    }
  };

  return (
    <Dialog title="Assign course" description={course.title} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <SearchField value={query} onChange={setQuery} placeholder="Name, email or Chess.com" label="Search students" />
          <label className="flex items-center gap-2 text-sm text-board-soft">
            <input type="checkbox" className="h-4 w-4 accent-board-green" checked={fitsOnly} onChange={(e) => setFitsOnly(e.target.checked)} />
            Rated {course.min_elo || 0} to {course.max_elo || 3000}
          </label>
        </div>

        <div className="max-h-72 overflow-y-auto rounded-md border border-board-line">
          {visible.length === 0 ? (
            <p className="p-6 text-center text-sm text-board-soft">No students match.</p>
          ) : (
            visible.map((s) => (
              <label key={s.id} className="flex cursor-pointer items-center gap-3 border-b border-board-line/60 px-3 py-2.5 text-sm last:border-0 hover:bg-board-raised">
                <input type="checkbox" className="h-4 w-4 accent-board-green" checked={selected.has(s.id)} onChange={() => toggle(s.id)} />
                <span className="min-w-0 flex-1 truncate">{s.display_name}</span>
                <span className="tabular-nums text-board-faint">{ratingOf(s) ?? 'Unrated'}</span>
              </label>
            ))
          )}
        </div>

        {losing.length > 0 && (
          <div className="space-y-3 rounded-md border border-board-rust/60 p-4">
            <p className="text-sm">
              This removes the course and its progress from {losing.map((s) => s.display_name).join(', ')}. An admin can restore it.
            </p>
            <Field label="Reason for removing">
              <input className={inputClass} required value={reason} onChange={(e) => setReason(e.target.value)} />
            </Field>
          </div>
        )}
        {error && <Notice tone="bad">{error}</Notice>}

        <div className="flex items-center justify-between gap-3">
          <span className="text-sm text-board-soft">{plural(selected.size, 'student')} selected</span>
          <div className="flex gap-2">
            <Button onClick={onClose}>Cancel</Button>
            <Button type="submit" variant={losing.length ? 'danger' : 'primary'} disabled={saving || unchanged || selected.size === 0}>
              {saving ? 'Saving' : losing.length ? `Remove ${losing.length} and save` : 'Save'}
            </Button>
          </div>
        </div>
        {selected.size === 0 && before.size > 0 && (
          <p className="text-[13px] text-board-faint">A course needs at least one student once it has been assigned. Delete the course to take it from everyone.</p>
        )}
      </form>
    </Dialog>
  );
}
