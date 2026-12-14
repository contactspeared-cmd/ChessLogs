import { useMemo, useState } from 'react';
import { assignCourseToStudents } from '../../lib/db';
import { useNavigate } from 'react-router-dom';
import { assignmentProgress, average, daysSince, formatAgo, formatDate, inRatingBand, matchesQuery, percent, plural, RATING_BANDS, ratingBands, ratingOf, record, RESULT_COLORS , matchesDate} from '../../lib/staffStats';
import useQueryFilters from '../../lib/useQueryFilters';
import { BarList, RecordBar, SplitBar } from './charts';
import { Button, DataTable, Dialog, EmptyNote, Field, Figures, FilterBar, inputClass, Meter, MonitorStrip, Notice, PageHeader, Person, SearchField, SelectFilter , DateFilter} from './ui';

const FILTERS = { date: '', q: '', rating: 'all', coaching: 'all', activity: 'all', work: 'all' };
const ACTIVITY = [
  { key: 'active', label: 'Played in the last 2 weeks', color: '#78a94a' },
  { key: 'quiet', label: 'Quiet for longer', color: '#ddd6a3' },
  { key: 'never', label: 'No games yet', color: '#667077' },
];

export function describeStudents({ students, games, enrollments, coursesById }) {
  return students.map((s) => {
    const mine = games.filter((g) => g.studentId === s.id);
    const last = mine[0]?.played_at || null;
    const idle = daysSince(last);
    return {
      ...s,
      rating: ratingOf(s),
      mine,
      last,
      record: record(mine),
      accuracy: average(mine.map((g) => g.accuracy)),
      progress: assignmentProgress(s.assignments, coursesById),
      coaching: enrollments.find((e) => e.student_id === s.id)?.review_status || 'none',
      activity: idle == null ? 'never' : idle <= 14 ? 'active' : 'quiet',
    };
  });
}

export function StudentDrawer({ student, courses, coursesById, profile, reload, onClose }) {
  const navigate = useNavigate();
  const [courseId, setCourseId] = useState('');
  const [status, setStatus] = useState(null);
  const available = courses.filter((c) => !(student.assignments || []).some((a) => a.course_id === c.id));

  const assign = async (e) => {
    e.preventDefault();
    try {
      // The server replaces a course's whole list, so everyone already on it goes along.
      const fresh = await reload();
      const current = (fresh?.students || []).filter((s) => (s.assignments || []).some((a) => a.course_id === courseId)).map((s) => s.id);
      await assignCourseToStudents(courseId, [...current, student.id], { deletedBy: profile });
      await reload();
      setStatus({ text: `${coursesById.get(courseId)?.title} was assigned.` });
      setCourseId('');
    } catch (err) {
      setStatus({ tone: 'bad', text: err?.message || 'The course could not be assigned. Try again.' });
    }
  };

  return (
    <Dialog side title={student.display_name} description={student.email} onClose={onClose}>
      <div className="space-y-7">
        <dl className="grid grid-cols-3 gap-4 text-sm">
          {[
            ['Rating', student.rating ?? 'Unrated'],
            ['Accuracy', student.accuracy == null ? 'No reviews' : `${student.accuracy.toFixed(1)}%`],
            ['Last game', formatAgo(student.last)],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="text-board-faint">{k}</dt>
              <dd className="text-lg font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
        {student.bio && <p className="text-sm text-board-soft">{student.bio}</p>}
        <SplitBar
          title="Results"
          segments={[
            { key: 'win', label: 'Won', value: student.record.win, color: RESULT_COLORS.win },
            { key: 'draw', label: 'Drawn', value: student.record.draw, color: RESULT_COLORS.draw },
            { key: 'loss', label: 'Lost', value: student.record.loss, color: RESULT_COLORS.loss },
          ]}
          emptyText="No games synced yet."
        />

        <section>
          <h3 className="mb-2 font-semibold">Courses</h3>
          {student.assignments?.length ? (
            <ul className="divide-y divide-board-line rounded-md border border-board-line text-sm">
              {student.assignments.map((a) => {
                const p = assignmentProgress([a], coursesById);
                return (
                  <li key={a.course_id} className="flex items-center justify-between gap-3 p-3">
                    <span className="min-w-0">{coursesById.get(a.course_id)?.title || 'Course by another coach'}</span>
                    {p.total > 0 && <Meter percent={p.percent} label={`${p.done} of ${p.total} chapters finished`} />}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-board-soft">Nothing assigned yet.</p>
          )}
          {available.length > 0 && (
            <form onSubmit={assign} className="mt-3 flex items-end gap-2">
              <Field label="Assign a course" className="flex-1">
                <select className={inputClass} required value={courseId} onChange={(e) => setCourseId(e.target.value)}>
                  <option value="">Choose a course</option>
                  {available.map((c) => (
                    <option key={c.id} value={c.id}>{c.title}</option>
                  ))}
                </select>
              </Field>
              <Button type="submit" variant="primary">Assign</Button>
            </form>
          )}
          {status && <div className="mt-3"><Notice tone={status.tone} onClose={() => setStatus(null)}>{status.text}</Notice></div>}
        </section>

        <section>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="font-semibold">Recent games</h3>
            {student.mine.length > 5 && <Button variant="quiet" size="sm" onClick={() => navigate(`/coach?tab=games&range=all&player=${encodeURIComponent(student.id)}`)}>All {student.mine.length} games</Button>}
          </div>
          {student.mine.length ? (
            <ul className="divide-y divide-board-line rounded-md border border-board-line text-sm">
              {student.mine.slice(0, 5).map((g) => (
                <li key={g.id} className="flex items-center justify-between gap-3 p-3">
                  <div className="min-w-0">
                    <div className="truncate">{{ win: 'Beat', loss: 'Lost to', draw: 'Drew with' }[g.result] || 'Played'} {g.opponent}</div>
                    <div className="truncate text-[13px] text-board-faint">{g.openingName || 'Opening not identified'}, {formatDate(g.played_at)}</div>
                  </div>
                  <Button size="sm" onClick={() => navigate(`/analysis?gameId=${g.id}&review=1&side=${g.side}`)}>{g.accuracy == null ? 'Review' : 'Open review'}</Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-board-soft">No games yet. They appear after the student syncs Chess.com.</p>
          )}
        </section>
      </div>
    </Dialog>
  );
}

export default function StudentsSection({ data, onOpenStudent }) {
  const { students, games, enrollments, coursesById } = data;
  const { filters, setFilter, resetFilters, isFiltered } = useQueryFilters(FILTERS);
  const rows = useMemo(() => describeStudents({ students, games, enrollments, coursesById }), [students, games, enrollments, coursesById]);

  const shown = rows.filter((s) => matchesDate(s.created_at, filters.date)).filter(
    (s) =>
      matchesQuery(filters.q, s.display_name, s.email, s.chesscom_username) &&
      inRatingBand(s.rating, filters.rating) &&
      (filters.coaching === 'all' || s.coaching === filters.coaching) &&
      (filters.activity === 'all' || s.activity === filters.activity) &&
      (filters.work === 'all' ||
        (filters.work === 'none' && s.progress.total === 0) ||
        (filters.work === 'unstarted' && s.progress.total > 0 && s.progress.done === 0) ||
        (filters.work === 'underway' && s.progress.done > 0 && s.progress.percent < 100) ||
        (filters.work === 'finished' && s.progress.total > 0 && s.progress.percent === 100))
  );
  const totals = shown.reduce((t, s) => ({ win: t.win + s.record.win, total: t.total + s.record.total }), { win: 0, total: 0 });
  const accuracy = average(shown.flatMap((s) => s.mine.map((g) => g.accuracy)));

  const columns = [
    { key: 'name', label: 'Student', sort: (s) => s.display_name, render: (s) => <Person name={s.display_name} detail={s.chesscom_username || s.email} src={s.avatar_url} onClick={() => onOpenStudent(s)} /> },
    { key: 'rating', label: 'Rating', align: 'right', firstSort: 'desc', sort: (s) => s.rating, render: (s) => s.rating ?? <span className="text-board-faint">Unrated</span> },
    { key: 'record', label: 'Won/drawn/lost', firstSort: 'desc', sort: (s) => (s.record.total ? s.record.win / s.record.total : null), render: (s) => <RecordBar record={s.record} colors={RESULT_COLORS} /> },
    { key: 'accuracy', label: 'Accuracy', align: 'right', firstSort: 'desc', sort: (s) => s.accuracy, render: (s) => (s.accuracy == null ? <span className="text-board-faint">No reviews</span> : `${s.accuracy.toFixed(1)}%`) },
    { key: 'progress', label: 'Courses', firstSort: 'desc', sort: (s) => (s.progress.total ? s.progress.percent : null), render: (s) => (s.progress.total ? <Meter percent={s.progress.percent} label={`${s.progress.done} of ${s.progress.total} chapters finished`} /> : <span className="text-board-faint">None assigned</span>) },
    { key: 'last', label: 'Last game', firstSort: 'desc', sort: (s) => (s.last ? new Date(s.last).getTime() : null), render: (s) => formatAgo(s.last), className: 'whitespace-nowrap' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Students" summary="Results, accuracy and course progress. Select a name for detail and to assign work." />
      <FilterBar
        isFiltered={isFiltered}
        onReset={resetFilters}
        resultText={`${shown.length} of ${plural(students.length, 'student')}`}
        search={<SearchField value={filters.q} onChange={(v) => setFilter('q', v)} placeholder="Name, email or Chess.com" label="Search students" />}
      >
        <SelectFilter label="Rating" value={filters.rating} onChange={(v) => setFilter('rating', v)} allLabel="Any rating" options={[...RATING_BANDS, { value: 'unrated', label: 'Unrated' }]} />
        <SelectFilter label="Coaching" value={filters.coaching} onChange={(v) => setFilter('coaching', v)} allLabel="Everyone" options={[{ value: 'approved', label: 'Coached by you' }, { value: 'pending', label: 'Request waiting' }, { value: 'none', label: 'No request' }]} />
        <SelectFilter label="Activity" value={filters.activity} onChange={(v) => setFilter('activity', v)} allLabel="Any" options={ACTIVITY.map((a) => ({ value: a.key, label: a.label }))} />
        <SelectFilter label="Courses" value={filters.work} onChange={(v) => setFilter('work', v)} allLabel="Any progress" options={[{ value: 'none', label: 'None assigned' }, { value: 'unstarted', label: 'Not started' }, { value: 'underway', label: 'Underway' }, { value: 'finished', label: 'Finished' }]} />
              <DateFilter value={filters.date} onChange={(v) => setFilter('date', v)} />
      </FilterBar>

      <MonitorStrip>
        <Figures
          items={[
            { label: 'Students', value: shown.length },
            { label: 'Games won', value: totals.total ? `${percent(totals.win, totals.total)}%` : 'No games' },
            { label: 'Average accuracy', value: accuracy == null ? 'No reviews' : `${accuracy.toFixed(1)}%` },
            { label: 'Without a course', value: shown.filter((s) => !s.progress.total).length },
          ]}
        />
        <SplitBar title="Activity" note="Select one to filter by it" selected={filters.activity} onSelect={(key) => setFilter('activity', key)} segments={ACTIVITY.map((a) => ({ ...a, value: shown.filter((s) => s.activity === a.key).length }))} emptyText="No students for these filters." />
        <BarList title="Ratings" items={ratingBands(shown)} selected={filters.rating} onSelect={(key) => setFilter('rating', key)} emptyText="No student here has a rating." valueLabel="Students" />
      </MonitorStrip>

      <DataTable caption="Students" columns={columns} rows={shown} initialSort={{ key: 'last', dir: 'desc' }} empty={students.length ? <EmptyNote action={<Button onClick={resetFilters}>Clear filters</Button>}>No student matches these filters.</EmptyNote> : <EmptyNote>No students yet.</EmptyNote>} />
    </div>
  );
}
