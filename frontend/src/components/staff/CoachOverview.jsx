import { useNavigate } from 'react-router-dom';
import { assignmentProgress, average, averageByBucket, buildBuckets, countByBucket, daysSince, inRange, inRatingBand, matchesQuery, openingStats, percent, plural, RANGES, RATING_BANDS, ratingBands, ratingOf, record, RESULT_COLORS, uniqueOptions , matchesDate} from '../../lib/staffStats';
import useQueryFilters from '../../lib/useQueryFilters';
import Attention from './Attention';
import { BarList, Crosstable, LineChart, SplitBar } from './charts';
import { Button, EmptyNote, Figures, FilterBar, MonitorStrip, Notice, PageHeader, Panel, SearchField, SelectFilter , DateFilter} from './ui';

const FILTERS = { q: '', range: '90d', time: 'all', rating: 'all', date: '' };
const ROWS = 12;

export default function CoachOverview({ data, onOpenStudent }) {
  const { students, courses, coursesById, enrollments, games, serverUp } = data;
  const navigate = useNavigate();
  const { filters, setFilter, resetFilters, isFiltered } = useQueryFilters(FILTERS);
  const { range } = filters;
  const go = (query) => () => navigate(`/coach?tab=${query}`);

  const people = students.filter((s) => matchesQuery(filters.q, s.display_name, s.email, s.chesscom_username) && inRatingBand(ratingOf(s), filters.rating));
  const ids = new Set(people.map((s) => s.id));
  const played = games.filter((g) => ids.has(g.studentId) && inRange(g.played_at, range) && matchesDate(g.played_at, filters.date) && (filters.time === 'all' || g.time_class === filters.time));
  const buckets = buildBuckets(range, played.map((g) => g.played_at));
  const totals = record(played);
  const accuracy = average(played.map((g) => g.accuracy));
  const progress = assignmentProgress(people.flatMap((s) => s.assignments || []), coursesById);

  const rows = people
    .map((s) => ({ key: s.id, label: s.display_name, onClick: () => onOpenStudent(s), values: countByBucket(buckets, played.filter((g) => g.studentId === s.id), (g) => g.played_at) }))
    .map((r) => ({ ...r, total: r.values.reduce((a, b) => a + b, 0) }))
    .sort((a, b) => b.total - a.total || a.label.localeCompare(b.label));

  const waiting = enrollments.filter((e) => e.review_status === 'pending');
  const quiet = students.filter((s) => {
    const mine = games.filter((g) => g.studentId === s.id);
    return mine.length > 0 && Math.min(...mine.map((g) => daysSince(g.played_at) ?? Infinity)) > 14;
  });
  const notStarted = students.filter((s) => {
    const p = assignmentProgress(s.assignments, coursesById);
    return p.total > 0 && p.done === 0;
  });
  const trouble = openingStats(played)
    .filter((o) => o.total >= 3 && o.loss > 0)
    .map((o) => ({ key: o.name, label: o.name, value: percent(o.loss, o.total), hint: `${o.loss} lost of ${o.total}` }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 7);

  return (
    <div className="space-y-6">
      <PageHeader title="Overview" summary="Who needs your attention, and how your students have been playing." />
      {!serverUp && <Notice tone="info">The server is not reachable. These figures come from what is saved in this browser and may be out of date.</Notice>}

      <Attention
        items={[
          { count: waiting.length, one: 'coaching request to answer', many: 'coaching requests to answer', wait: Math.max(0, ...waiting.map((e) => daysSince(e.applied_at) || 0)), onClick: go('requests&status=pending') },
          { count: quiet.length, one: 'student who has not played for two weeks', many: 'students who have not played for two weeks', onClick: go('students&activity=quiet') },
          { count: notStarted.length, one: 'student who has not started their assigned courses', many: 'students who have not started their assigned courses', onClick: go('students&work=unstarted') },
          { count: courses.filter((c) => !c.chapters?.length).length, one: 'course with no chapters', many: 'courses with no chapters', onClick: go('courses&state=empty') },
        ]}
      />

      <FilterBar
        isFiltered={isFiltered}
        onReset={resetFilters}
        resultText={`${plural(people.length, 'student')}, ${plural(played.length, 'game')}`}
        search={<SearchField value={filters.q} onChange={(v) => setFilter('q', v)} placeholder="Student name or Chess.com" label="Search students" />}
      >
        <SelectFilter label="Played" value={range} onChange={(v) => setFilter('range', v)} options={RANGES} />
        <SelectFilter label="Time control" value={filters.time} onChange={(v) => setFilter('time', v)} allLabel="Any" options={uniqueOptions(games, (g) => g.time_class, (g) => g.time_class[0].toUpperCase() + g.time_class.slice(1))} />
        <SelectFilter label="Rating" value={filters.rating} onChange={(v) => setFilter('rating', v)} allLabel="Any rating" options={RATING_BANDS} />
              <DateFilter value={filters.date} onChange={(v) => setFilter('date', v)} />
      </FilterBar>

      <Panel
        title="Games played by each student"
        note={rows.length > ROWS ? `The ${ROWS} most active of ${rows.length}. Lighter squares mean more games.` : 'Lighter squares mean more games. Select a name to see that student.'}
        action={rows.length > ROWS && <Button variant="quiet" size="sm" onClick={go('students')}>All students</Button>}
      >
        {rows.length ? <Crosstable rows={rows.slice(0, ROWS)} buckets={buckets} subject="Student" unit="games" totalLabel="Games" /> : <EmptyNote>{students.length ? 'No student matches these filters.' : 'You have no students yet. Approved requests appear here.'}</EmptyNote>}
      </Panel>

      <MonitorStrip columns="lg:grid-cols-[minmax(200px,0.8fr)_1.6fr_1fr]">
        <Figures
          items={[
            { label: 'Average accuracy', value: accuracy == null ? 'None' : `${accuracy.toFixed(1)}%`, note: accuracy == null ? 'Review a game to get one' : `From ${plural(played.filter((g) => g.accuracy != null).length, 'reviewed game')}` },
            { label: 'Students who played', value: `${rows.filter((r) => r.total).length} of ${people.length}` },
            { label: 'Assigned chapters finished', value: progress.total ? `${progress.done} of ${progress.total}` : 'None assigned' },
          ]}
        />
        <LineChart title="Accuracy over time" note="Your students' own moves, reviewed games only" seriesLabel="Accuracy" unit="%" max={100} buckets={buckets} values={averageByBucket(buckets, played, (g) => g.played_at, (g) => g.accuracy)} emptyText="No reviewed games in this period." />
        <SplitBar
          title="Results"
          onSelect={(key) => key && navigate(`/coach?tab=games&range=${range}&result=${key}`)}
          segments={[
            { key: 'win', label: 'Won', value: totals.win, color: RESULT_COLORS.win },
            { key: 'draw', label: 'Drawn', value: totals.draw, color: RESULT_COLORS.draw },
            { key: 'loss', label: 'Lost', value: totals.loss, color: RESULT_COLORS.loss },
          ]}
          emptyText="No games in this period."
        />
      </MonitorStrip>

      <MonitorStrip columns="lg:grid-cols-2">
        <BarList title="Openings losing the most games" note="Share of games lost, openings played at least three times" max={100} formatValue={(v) => `${v}%`} items={trouble} onSelect={(key) => key && navigate(`/coach?tab=games&range=${range}&opening=${encodeURIComponent(key)}`)} emptyText="Not enough games to compare openings." valueLabel="Lost" />
        <BarList title="Student ratings" items={ratingBands(people)} onSelect={(key) => key && navigate(`/coach?tab=students&rating=${encodeURIComponent(key)}`)} emptyText="No student has a rating yet." valueLabel="Students" />
      </MonitorStrip>
    </div>
  );
}
