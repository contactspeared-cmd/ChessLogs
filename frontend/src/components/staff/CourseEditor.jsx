import { useState } from 'react';
import { saveCourse } from '../../lib/db';
import { Button, DeleteDialog, Dialog, Field, inputClass, Notice, PageHeader, Panel } from './ui';

const blankChapter = (n, side) => ({
  key: `new-${Date.now()}-${n}`,
  title: `Chapter ${n}`,
  description: '',
  video_url: '',
  pgn: '',
  orientation: side,
  trained_side: side,
  annotations: [],
});

const sides = (
  <>
    <option value="white">White</option>
    <option value="black">Black</option>
  </>
);

export default function CourseEditor({ course, profile, onSaved, onCancel }) {
  const [form, setForm] = useState({
    title: course?.title || '',
    description: course?.description || '',
    type: course?.type || 'walkthrough',
    orientation: course?.orientation || 'white',
    trained_side: course?.trained_side || 'white',
    min_elo: course?.min_elo ?? 0,
    max_elo: course?.max_elo ?? 3000,
  });
  const [chapters, setChapters] = useState(() =>
    course?.chapters?.length ? course.chapters.map((ch) => ({ ...ch, key: ch.id })) : [blankChapter(1, course?.orientation || 'white')]
  );
  const [removed, setRemoved] = useState([]);
  const [removing, setRemoving] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const setChapter = (key, field) => (e) => setChapters((list) => list.map((ch) => (ch.key === key ? { ...ch, [field]: e.target.value } : ch)));
  const drop = (chapter) => setChapters((list) => list.filter((ch) => ch.key !== chapter.key));

  const askToRemove = (chapter) => {
    if (chapter.id || chapter.pgn || chapter.video_url) setRemoving(chapter);
    else drop(chapter);
  };

  const submit = async (e) => {
    e.preventDefault();
    const min = Number(form.min_elo) || 0;
    const max = Number(form.max_elo) || 3000;
    if (min > max) {
      setError('The lowest rating is above the highest one.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await saveCourse(
        {
          id: course?.id || null,
          ...form,
          title: form.title.trim(),
          description: form.description.trim(),
          min_elo: min,
          max_elo: max,
          created_by: course ? course.created_by : profile?.id,
        },
        chapters.map(({ key: _key, ...ch }) => ({
          ...ch,
          orientation: ch.orientation || form.orientation,
          trained_side: ch.trained_side || form.trained_side,
        })),
        { removed, deletedBy: profile }
      );
      await onSaved();
    } catch (err) {
      setError(err?.message || 'The course could not be saved. Try again.');
      setSaving(false);
    }
  };

  return (
    <>
      <form onSubmit={submit} className="space-y-6">
        <PageHeader title={course ? 'Edit course' : 'New course'} summary={course?.title}>
          <Button onClick={onCancel}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? 'Saving' : 'Save course'}
          </Button>
        </PageHeader>

        {error && <Notice tone="bad">{error}</Notice>}

        <Panel>
          <div className="grid gap-4 sm:grid-cols-6">
            <Field label="Title" className="sm:col-span-4">
              <input className={inputClass} required value={form.title} onChange={set('title')} placeholder="Ruy Lopez: the Open Variation" />
            </Field>
            <Field label="Format" className="sm:col-span-2">
              <select className={inputClass} value={form.type} onChange={set('type')}>
                <option value="walkthrough">Board walkthrough</option>
                <option value="video">Video lesson</option>
              </select>
            </Field>
            <Field label="Description" className="sm:col-span-6">
              <textarea
                className={inputClass}
                rows={2}
                value={form.description}
                onChange={set('description')}
                placeholder="What a student will be able to do afterwards"
              />
            </Field>
            <Field label="Lowest rating" className="sm:col-span-2">
              <input className={inputClass} type="number" min="0" max="3500" value={form.min_elo} onChange={set('min_elo')} />
            </Field>
            <Field label="Highest rating" className="sm:col-span-2">
              <input className={inputClass} type="number" min="0" max="3500" value={form.max_elo} onChange={set('max_elo')} />
            </Field>
            <Field label="Board seen from">
              <select className={inputClass} value={form.orientation} onChange={set('orientation')}>
                {sides}
              </select>
            </Field>
            <Field label="Student plays">
              <select className={inputClass} value={form.trained_side} onChange={set('trained_side')}>
                {sides}
              </select>
            </Field>
          </div>
        </Panel>

        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Chapters</h2>
            <Button onClick={() => setChapters((list) => [...list, blankChapter(list.length + 1, form.orientation)])}>Add chapter</Button>
          </div>
          <ol className="space-y-3">
            {chapters.map((ch, i) => (
              <li key={ch.key} className="rounded-lg border border-board-line bg-board-panel p-5">
                <div className="mb-3 flex items-center justify-between">
                  <span className="font-semibold">Chapter {i + 1}</span>
                  {chapters.length > 1 && (
                    <Button variant="quiet" size="sm" onClick={() => askToRemove(ch)}>
                      Remove
                    </Button>
                  )}
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Title">
                    <input className={inputClass} required value={ch.title} onChange={setChapter(ch.key, 'title')} />
                  </Field>
                  <Field label="Video link (optional)">
                    <input
                      className={inputClass}
                      type="url"
                      value={ch.video_url || ''}
                      onChange={setChapter(ch.key, 'video_url')}
                      placeholder="https://www.youtube.com/watch?v="
                    />
                  </Field>
                  <Field label="Moves (PGN)" className="sm:col-span-2">
                    <textarea
                      className={`${inputClass} font-mono`}
                      rows={3}
                      value={ch.pgn || ''}
                      onChange={setChapter(ch.key, 'pgn')}
                      placeholder="1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 *"
                    />
                  </Field>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </form>

      {/* Outside the form: a confirmation must not submit the course. */}
      {removing?.id && (
        <DeleteDialog
          title="Remove this chapter?"
          name={removing.title}
          consequence="It leaves the course when you save, along with student progress in it. An admin can restore it from the deletion history."
          onClose={() => setRemoving(null)}
          onConfirm={async (reason) => {
            setRemoved((list) => [...list, { chapter: removing, reason }]);
            drop(removing);
          }}
        />
      )}
      {removing && !removing.id && (
        <Dialog title="Discard this chapter?" description="It was never saved, so it cannot be brought back." onClose={() => setRemoving(null)}>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setRemoving(null)}>Keep it</Button>
            <Button
              variant="danger"
              onClick={() => {
                drop(removing);
                setRemoving(null);
              }}
            >
              Discard chapter
            </Button>
          </div>
        </Dialog>
      )}
    </>
  );
}
