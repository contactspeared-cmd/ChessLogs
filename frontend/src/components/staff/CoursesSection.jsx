import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { deleteCourse } from '../../lib/db';
import { courseUptake, matchesQuery, percent, plural, uniqueOptions , matchesDate} from '../../lib/staffStats';
import useQueryFilters from '../../lib/useQueryFilters';
import AssignDialog from './AssignDialog';
import { BarList } from './charts';
import CourseEditor from './CourseEditor';
import { Button, DataTable, DeleteDialog, Dialog, EmptyNote, Figures, FilterBar, Meter, MonitorStrip, Notice, PageHeader, SearchField, SelectFilter , DateFilter} from './ui';

const FILTERS = { date: '', q: '', format: 'all', side: 'all', author: 'all', state: 'all', rating: '' };

export default function CoursesSection({ role, courses, students, profile, reload }) {
  const navigate = useNavigate();
  const { filters, setFilter, resetFilters, isFiltered } = useQueryFilters(FILTERS);
  const [editing, setEditing] = useState(null);
  const [assigning, setAssigning] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [message, setMessage] = useState('');

  const rows = useMemo(() => courses.map((c) => ({ ...c, uptake: courseUptake(c, students) })), [courses, students]);
  const authors = useMemo(() => uniqueOptions(courses, (c) => c.created_by || 'none', (c) => c.coach_name), [courses]);

  const shown = rows.filter((c) => matchesDate(c.created_at, filters.date)).filter((c) => {
    const rating = Number(filters.rating);
    return (
      matchesQuery(filters.q, c.title, c.description, c.coach_name, ...(c.chapters || []).map((ch) => ch.title)) &&
      (filters.format === 'all' || (c.type || 'walkthrough') === filters.format) &&
      (filters.side === 'all' || c.trained_side === filters.side) &&
      (filters.author === 'all' || (c.created_by || 'none') === filters.author) &&
      (!filters.rating || (rating >= (c.min_elo || 0) && rating <= (c.max_elo || 3000))) &&
      (filters.state === 'all' ||
        (filters.state === 'assigned' && c.uptake.assigned > 0) ||
        (filters.state === 'unassigned' && c.uptake.assigned === 0) ||
        (filters.state === 'empty' && !c.chapters?.length))
    );
  });

  if (editing) {
    return (
      <CourseEditor
        course={editing === 'new' ? null : editing}
        profile={profile}
        onCancel={() => setEditing(null)}
        onSaved={async () => {
          await reload();
          setMessage('Course saved.');
          setEditing(null);
        }}
      />
    );
  }

  const done = shown.reduce((n, c) => n + c.uptake.done, 0);
  const total = shown.reduce((n, c) => n + c.uptake.total, 0);
  const top = (value) =>
    [...shown]
      .sort((a, b) => value(b) - value(a))
      .slice(0, 6)
      .map((c) => ({ key: c.id, label: c.title, value: value(c) }));

  const columns = [
    {
      key: 'title',
      label: 'Course',
      sort: (c) => c.title,
      render: (c) => (
        <div className="max-w-[340px]">
          <button type="button" onClick={() => setViewing(c)} className="block max-w-full truncate rounded text-left font-semibold text-board-ink underline-offset-4 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-board-buff">
            {c.title}
          </button>
          <div className="text-[13px] text-board-faint">
            {c.type === 'video' ? 'Video lesson' : 'Board walkthrough'}, {c.trained_side === 'black' ? 'Black' : 'White'} side
          </div>
        </div>
      ),
    },
    ...(role === 'admin' ? [{ key: 'author', label: 'Author', sort: (c) => c.coach_name, render: (c) => c.coach_name }] : []),
    { key: 'rating', label: 'Rating range', sort: (c) => c.min_elo || 0, render: (c) => `${c.min_elo || 0} to ${c.max_elo || 3000}`, className: 'whitespace-nowrap tabular-nums' },
    { key: 'chapters', label: 'Chapters', align: 'right', firstSort: 'desc', sort: (c) => c.chapters?.length || 0, render: (c) => c.chapters?.length || 0 },
    { key: 'assigned', label: 'Students', align: 'right', firstSort: 'desc', sort: (c) => c.uptake.assigned, render: (c) => c.uptake.assigned },
    {
      key: 'progress',
      label: 'Completed',
      firstSort: 'desc',
      sort: (c) => (c.uptake.total ? c.uptake.percent : null),
      render: (c) => (c.uptake.total ? <Meter percent={c.uptake.percent} label={`${c.uptake.done} of ${c.uptake.total} assigned chapters finished`} /> : <span className="text-board-faint">Not assigned</span>),
    },
    {
      key: 'actions',
      label: 'Actions',
      hideLabel: true,
      align: 'right',
      render: (c) => (
        <div className="flex justify-end gap-1">
          <Button variant="quiet" size="sm" onClick={() => setAssigning(c)}>Assign</Button>
          <Button variant="quiet" size="sm" onClick={() => setEditing(c)}>Edit</Button>
          <Button variant="quiet" size="sm" onClick={() => setDeleting(c)}>Delete</Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Courses" summary={role === 'admin' ? 'Every course on the platform and how far students get in it.' : 'Your courses and how far your students get in them.'}>
        <Button variant="primary" onClick={() => setEditing('new')}>New course</Button>
      </PageHeader>
      {message && <Notice onClose={() => setMessage('')}>{message}</Notice>}

      <FilterBar
        isFiltered={isFiltered}
        onReset={resetFilters}
        resultText={`${shown.length} of ${plural(courses.length, 'course')}`}
        search={<SearchField value={filters.q} onChange={(v) => setFilter('q', v)} placeholder="Title, chapter or author" label="Search courses" />}
      >
        <SelectFilter label="Status" value={filters.state} onChange={(v) => setFilter('state', v)} allLabel="Any status" options={[{ value: 'assigned', label: 'Assigned' }, { value: 'unassigned', label: 'Not assigned' }, { value: 'empty', label: 'No chapters' }]} />
        <SelectFilter label="Format" value={filters.format} onChange={(v) => setFilter('format', v)} allLabel="Any format" options={[{ value: 'walkthrough', label: 'Board walkthrough' }, { value: 'video', label: 'Video lesson' }]} />
        <SelectFilter label="Side" value={filters.side} onChange={(v) => setFilter('side', v)} allLabel="Both sides" options={[{ value: 'white', label: 'White' }, { value: 'black', label: 'Black' }]} />
        {role === 'admin' && <SelectFilter label="Author" value={filters.author} onChange={(v) => setFilter('author', v)} allLabel="All authors" options={authors} />}
        <SelectFilter label="Suits rating" value={filters.rating} onChange={(v) => setFilter('rating', v)} options={[{ value: '', label: 'Any rating' }, ...[800, 1000, 1200, 1400, 1600, 1800, 2000, 2200].map((r) => ({ value: String(r), label: String(r) }))]} />
              <DateFilter value={filters.date} onChange={(v) => setFilter('date', v)} />
      </FilterBar>

      <MonitorStrip>
        <Figures
          items={[
            { label: 'Courses', value: shown.length },
            { label: 'Chapters', value: shown.reduce((n, c) => n + (c.chapters?.length || 0), 0) },
            { label: 'Not assigned yet', value: shown.filter((c) => !c.uptake.assigned).length },
            { label: 'Assigned chapters finished', value: total ? `${percent(done, total)}%` : 'None' },
          ]}
        />
        <BarList title="Students per course" items={top((c) => c.uptake.assigned)} emptyText="No course here has been assigned yet." valueLabel="Students" />
        <BarList
          title="Chapters completed"
          note="Share of assigned chapters finished"
          max={100}
          formatValue={(v) => `${v}%`}
          items={shown.filter((c) => c.uptake.total).sort((a, b) => b.uptake.percent - a.uptake.percent).slice(0, 6).map((c) => ({ key: c.id, label: c.title, value: c.uptake.percent }))}
          emptyText="No one has finished a chapter yet."
          valueLabel="Completed"
        />
      </MonitorStrip>

      <DataTable
        caption="Courses"
        columns={columns}
        rows={shown}
        initialSort={{ key: 'assigned', dir: 'desc' }}
        empty={
          courses.length ? (
            <EmptyNote action={<Button onClick={resetFilters}>Clear filters</Button>}>No course matches these filters.</EmptyNote>
          ) : (
            <EmptyNote action={<Button variant="primary" onClick={() => setEditing('new')}>New course</Button>}>No courses yet. Write the first one to start assigning work.</EmptyNote>
          )
        }
      />

      {viewing && (
        <Dialog side title={viewing.title} description={viewing.description} onClose={() => setViewing(null)}>
          <dl className="mb-6 grid grid-cols-2 gap-3 text-sm">
            {[
              ['Author', viewing.coach_name],
              ['Rating range', `${viewing.min_elo || 0} to ${viewing.max_elo || 3000}`],
              ['Students', viewing.uptake.assigned],
              ['Chapters finished', `${viewing.uptake.done} of ${viewing.uptake.total}`],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="text-board-faint">{k}</dt>
                <dd className="font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
          <h3 className="mb-2 font-semibold">Chapters</h3>
          {viewing.chapters?.length ? (
            <ol className="divide-y divide-board-line rounded-md border border-board-line">
              {viewing.chapters.map((ch, i) => (
                <li key={ch.id || i} className="p-3 text-sm">
                  <div className="font-semibold">{ch.title}</div>
                  {ch.description && <p className="text-board-soft">{ch.description}</p>}
                  {ch.pgn && <p className="mt-1 break-words text-[13px] text-board-faint">{ch.pgn}</p>}
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-board-soft">This course has no chapters yet.</p>
          )}
          <div className="mt-6 flex flex-wrap gap-2">
            {role === 'coach' && <Button variant="primary" onClick={() => navigate(`/courses/${viewing.id}`)}>Open as a student</Button>}
            <Button onClick={() => { setEditing(viewing); setViewing(null); }}>Edit</Button>
            <Button onClick={() => { setAssigning(viewing); setViewing(null); }}>Assign</Button>
          </div>
        </Dialog>
      )}
      {assigning && (
        <AssignDialog
          course={assigning}
          students={students}
          profile={profile}
          onClose={() => setAssigning(null)}
          onSaved={async (text) => {
            await reload();
            setMessage(text);
          }}
        />
      )}
      {deleting && (
        <DeleteDialog
          title="Delete this course?"
          name={deleting.title}
          requireName
          consequence={`${plural(deleting.chapters?.length || 0, 'chapter')} and the progress of ${plural(deleting.uptake.assigned, 'student')} go with it. An admin can restore it from the deletion history.`}
          onClose={() => setDeleting(null)}
          onConfirm={async (reason) => {
            await deleteCourse(deleting.id, { reason, deletedBy: profile });
            await reload();
            setMessage(`${deleting.title} was deleted.`);
          }}
        />
      )}
    </div>
  );
}
