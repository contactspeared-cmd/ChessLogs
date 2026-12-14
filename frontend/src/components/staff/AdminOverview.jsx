import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { average, averageByBucket, buildBuckets, countByBucket, daysSince, formatAgo, inRange, matchesQuery, openingStats, percent, RANGES, ratingBands, record, ROLE_COLORS, toDate , matchesDate} from '../../lib/staffStats';
import useQueryFilters from '../../lib/useQueryFilters';
import Attention from './Attention';
import { BarList, Crosstable, LineChart, SplitBar } from './charts';
import { DataTable, EmptyNote, Figures, FilterBar, MonitorStrip, Notice, PageHeader, Panel, SearchField, SelectFilter , DateFilter} from './ui';

const FILTERS = { range: '12m', date: '' };
const oldest = (items, getDate) => Math.max(0, ...items.map((i) => daysSince(getDate(i)) || 0));

export function buildActivity({ accounts, credentials, enrollments, courses, tickets, feedback, history }) {
  const events = [];
  const add = (type, date, text, who) => {
    if (toDate(date)) events.push({ id: `${type}-${events.length}`, type, date, text, who });
  };
  accounts.forEach((a) => add('Account', a.created_at, `Joined as ${a.role || 'student'}`, a.display_name));
  credentials.forEach((c) => {
    add('Coach application', c.submitted_at, `Submitted ${c.credential_type}`, c.coach_name);
    if (c.verified_at) add('Coach application', c.verified_at, `${c.credential_type} ${c.verification_status}`, c.coach_name);
  });
  enrollments.forEach((e) => {
    add('Enrollment', e.applied_at, `Asked to train with ${e.coach_name}`, e.student_name);
    if (e.reviewed_at) add('Enrollment', e.reviewed_at, `Request to ${e.coach_name} ${e.review_status}`, e.student_name);
  });
  courses.forEach((c) => add('Course', c.created_at, `Created ${c.title}`, c.coach_name));
  tickets.forEach((t) => add('Support', t.created_at, `Opened a ticket: ${t.subject}`, t.user_name));
  feedback.forEach((f) => add('Feedback', f.created_at, `Posted: ${f.title}`, f.user_name));
  history.forEach((h) => {
    add('Deletion', h.deleted_at, `Deleted ${h.item_type}: ${h.item_title}`, h.deleted_by_name || 'Unknown');
    if (h.restored_at) add('Deletion', h.restored_at, `Restored ${h.item_type}: ${h.item_title}`, h.restored_by || 'Unknown');
  });
  return events;
}

export default function AdminOverview({ data }) {
  const { accounts, students, courses, credentials, enrollments, tickets, feedback, history, games, serverUp } = data;
  const navigate = useNavigate();
  const { filters, setFilter } = useQueryFilters(FILTERS);
  const [logQuery, setLogQuery] = useState('');
  const [logType, setLogType] = useState('all');
  const { range } = filters;
  const go = (query) => () => navigate(`/admin?tab=${query}`);

  const inGames = games.filter((g) => inRange(g.played_at, range) && matchesDate(g.played_at, filters.date));
  const newAccounts = accounts.filter((a) => inRange(a.created_at, range));
  const buckets = buildBuckets(range, [...accounts.map((a) => a.created_at), ...games.map((g) => g.played_at)]);
  const totals = record(inGames);
  const accuracy = average(inGames.map((g) => g.accuracy));
  const active = new Set(inGames.map((g) => g.studentId)).size;

  const before = accounts.filter((a) => toDate(a.created_at) && toDate(a.created_at) < buckets[0].start).length;
  const undated = accounts.filter((a) => !toDate(a.created_at)).length;
  let running = before + undated;
  const accountTotals = countByBucket(buckets, accounts, (a) => a.created_at).map((n) => (running += n));

  const row = (key, label, items, getDate, query) => ({ key, label, values: countByBucket(buckets, items, getDate), onClick: go(query) });
  const rows = [
    row('games', 'Games played', games, (g) => g.played_at, 'games'),
    row('accounts', 'New accounts', accounts, (a) => a.created_at, 'users'),
    row('credentials', 'Coach applications', credentials, (c) => c.submitted_at, 'coaches'),
    row('enrollments', 'Enrollment requests', enrollments, (e) => e.applied_at, 'enrollments'),
    row('tickets', 'Support tickets', tickets, (t) => t.created_at, 'support'),
    row('deletions', 'Items deleted', history, (h) => h.deleted_at, 'vault'),
  ];

  const waitingCoaches = credentials.filter((c) => c.verification_status === 'pending');
  const waitingStudents = enrollments.filter((e) => e.review_status === 'pending');
  const openTickets = tickets.filter((t) => t.status !== 'resolved');
  const emptyCourses = courses.filter((c) => !c.chapters?.length);

  const events = useMemo(
    () => buildActivity({ accounts, credentials, enrollments, courses, tickets, feedback, history }),
    [accounts, credentials, enrollments, courses, tickets, feedback, history]
  );
  const log = events.filter((e) => inRange(e.date, range) && (logType === 'all' || e.type === logType) && matchesQuery(logQuery, e.text, e.who));
  const role = (r) => accounts.filter((a) => (a.role || 'student') === r).length;

  return (
    <div className="space-y-6">
      <PageHeader title="Overview" summary="What needs a decision today, and how the platform is being used." />
      {!serverUp && <Notice tone="info">The server is not reachable. These figures come from what is saved in this browser and may be out of date.</Notice>}

      <Attention
        items={[
          { count: waitingCoaches.length, one: 'coach application to review', many: 'coach applications to review', wait: oldest(waitingCoaches, (c) => c.submitted_at), onClick: go('coaches&status=pending') },
          { count: waitingStudents.length, one: 'student waiting for a coach', many: 'students waiting for a coach', wait: oldest(waitingStudents, (e) => e.applied_at), onClick: go('enrollments&status=pending') },
          { count: openTickets.length, one: 'support ticket not resolved', many: 'support tickets not resolved', wait: oldest(openTickets, (t) => t.created_at), onClick: go('support&status=unresolved') },
          { count: emptyCourses.length, one: 'course with no chapters', many: 'courses with no chapters', onClick: go('courses&state=empty') },
        ]}
      />

      <FilterBar>
        <SelectFilter label="Show activity from" value={range} onChange={(v) => setFilter('range', v)} options={RANGES} />
              <DateFilter value={filters.date} onChange={(v) => setFilter('date', v)} />
      </FilterBar>

      <Panel title="Activity" note="Each row is shaded against its own busiest period. Select a row name to open that page.">
        <Crosstable rows={rows} buckets={buckets} scale="row" subject="" />
      </Panel>

      <MonitorStrip columns="lg:grid-cols-[minmax(200px,0.8fr)_1.6fr_1fr]">
        <Figures
          items={[
            { label: 'Accounts', value: accounts.length.toLocaleString(), note: `${newAccounts.length} joined in this period` },
            { label: 'Students who played', value: `${active} of ${students.length}` },
            { label: 'Average accuracy', value: accuracy == null ? 'No reviews' : `${accuracy.toFixed(1)}%` },
            { label: 'Games won', value: `${percent(totals.win, totals.total)}%` },
          ]}
        />
        <LineChart title="Accounts over time" seriesLabel="Accounts" buckets={buckets} values={accountTotals} />
        <SplitBar
          title="Accounts by role"
          onSelect={(key) => key && navigate(`/admin?tab=users&role=${key}`)}
          segments={[
            { key: 'student', label: 'Students', value: role('student'), color: ROLE_COLORS.student },
            { key: 'coach', label: 'Coaches', value: role('coach'), color: ROLE_COLORS.coach },
            { key: 'admin', label: 'Admins', value: role('admin'), color: ROLE_COLORS.admin },
          ]}
        />
      </MonitorStrip>

      <MonitorStrip columns="lg:grid-cols-3">
        <LineChart title="Game accuracy" note="Average of reviewed games" seriesLabel="Accuracy" unit="%" max={100} buckets={buckets} values={averageByBucket(buckets, inGames, (g) => g.played_at, (g) => g.accuracy)} emptyText="No reviewed games in this period." />
        <BarList title="Most played openings" items={openingStats(inGames).slice(0, 7).map((o) => ({ key: o.name, label: o.name, value: o.games }))} onSelect={(key) => key && navigate(`/admin?tab=games&range=${range}&opening=${encodeURIComponent(key)}`)} emptyText="No openings identified in this period." valueLabel="Games" />
        <BarList title="Student ratings" items={ratingBands(students)} onSelect={(key) => key && navigate(`/admin?tab=users&role=student&rating=${encodeURIComponent(key)}`)} emptyText="No student has a rating yet." valueLabel="Students" />
      </MonitorStrip>

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-lg font-semibold">Event log</h2>
          <div className="flex flex-1 flex-wrap items-end justify-end gap-3">
            <SearchField value={logQuery} onChange={setLogQuery} placeholder="Person or event" label="Search the event log" />
            <SelectFilter label="Type" value={logType} onChange={setLogType} allLabel="All events" options={['Account', 'Coach application', 'Course', 'Deletion', 'Enrollment', 'Feedback', 'Support'].map((t) => ({ value: t, label: t }))} />
          </div>
        </div>
        <DataTable
          caption="Event log"
          rows={log}
          pageSize={8}
          initialSort={{ key: 'date', dir: 'desc' }}
          columns={[
            { key: 'date', label: 'When', firstSort: 'desc', sort: (e) => toDate(e.date).getTime(), render: (e) => formatAgo(e.date), className: 'whitespace-nowrap' },
            { key: 'type', label: 'Type', sort: (e) => e.type, render: (e) => e.type, className: 'whitespace-nowrap' },
            { key: 'text', label: 'Event', render: (e) => <span className="text-board-ink">{e.text}</span> },
            { key: 'who', label: 'Person', sort: (e) => e.who, render: (e) => e.who },
          ]}
          empty={<EmptyNote>{events.length ? 'No events match. Try a longer period or a different search.' : 'Nothing has happened yet.'}</EmptyNote>}
        />
      </section>
    </div>
  );
}
