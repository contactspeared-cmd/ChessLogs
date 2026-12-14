import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { average, buildBuckets, countByBucket, formatDate, inRange, matchesQuery, openingStats, percent, plural, RANGES, record, RESULT_COLORS, toDate, uniqueOptions , matchesDate} from '../../lib/staffStats';
import useQueryFilters from '../../lib/useQueryFilters';
import { BarList, ColumnChart } from './charts';
import { Button, DataTable, EmptyNote, Figures, FilterBar, MonitorStrip, PageHeader, SearchField, SelectFilter , DateFilter} from './ui';

const FILTERS = { date: '', q: '', range: '12m', player: 'all', result: 'all', time: 'all', side: 'all', review: 'all', opening: 'all' };
const RESULTS = [
  { value: 'win', label: 'Won' },
  { value: 'draw', label: 'Drawn' },
  { value: 'loss', label: 'Lost' },
];
const capital = (s) => (s ? s[0].toUpperCase() + s.slice(1) : 'Unknown');

export function resultSeries(buckets, games) {
  return RESULTS.map((r) => ({
    key: r.value,
    label: r.label,
    color: RESULT_COLORS[r.value],
    values: countByBucket(buckets, games.filter((g) => g.result === r.value), (g) => g.played_at),
  }));
}

export default function GamesSection({ role, games, students }) {
  const navigate = useNavigate();
  const { filters, setFilter, resetFilters, isFiltered } = useQueryFilters(FILTERS);

  const shown = useMemo(
    () =>
      games.filter(
        (g) =>
          matchesQuery(filters.q, g.studentName, g.opponent, g.opening, g.variation, g.eco) &&
          inRange(g.played_at, filters.range) && matchesDate(g.played_at, filters.date) &&
          (filters.player === 'all' || g.studentId === filters.player) &&
          (filters.result === 'all' || g.result === filters.result) &&
          (filters.time === 'all' || g.time_class === filters.time) &&
          (filters.side === 'all' || g.side === filters.side) &&
          (filters.opening === 'all' || g.openingName === filters.opening) &&
          (filters.review === 'all' || (filters.review === 'yes') === (g.accuracy != null))
      ),
    [games, filters]
  );

  const buckets = buildBuckets(filters.range, shown.map((g) => g.played_at));
  const totals = record(shown);
  const accuracy = average(shown.map((g) => g.accuracy));
  const openings = openingStats(shown);
  const players = uniqueOptions(students.filter((s) => s.games?.length), (s) => s.id, (s) => s.display_name);

  const columns = [
    { key: 'player', label: 'Student', sort: (g) => g.studentName, render: (g) => <span className="font-semibold text-board-ink">{g.studentName}</span> },
    {
      key: 'result',
      label: 'Result',
      sort: (g) => g.result,
      render: (g) => (
        <span className="flex items-center gap-2 text-board-ink">
          <span className="h-2.5 w-2.5 rounded-[2px]" style={{ background: RESULT_COLORS[g.result] || '#667077' }} aria-hidden="true" />
          {RESULTS.find((r) => r.value === g.result)?.label || 'Unknown'}
        </span>
      ),
    },
    { key: 'opponent', label: 'Opponent', sort: (g) => g.opponent, render: (g) => <>{g.opponent} <span className="text-board-faint">as {capital(g.side)}</span></> },
    { key: 'opening', label: 'Opening', sort: (g) => g.openingName, render: (g) => <span className="block max-w-[220px] truncate" title={g.opening}>{g.openingName || 'Not identified'}</span> },
    { key: 'time', label: 'Time control', sort: (g) => g.time_class, render: (g) => capital(g.time_class) },
    { key: 'accuracy', label: 'Accuracy', align: 'right', firstSort: 'desc', sort: (g) => g.accuracy, render: (g) => (g.accuracy == null ? <span className="text-board-faint">Not reviewed</span> : `${g.accuracy.toFixed(1)}%`) },
    { key: 'date', label: 'Played', align: 'right', firstSort: 'desc', sort: (g) => toDate(g.played_at)?.getTime(), render: (g) => formatDate(g.played_at), className: 'whitespace-nowrap' },
    {
      key: 'open',
      label: 'Open',
      hideLabel: true,
      align: 'right',
      render: (g) =>
        role === 'coach' ? (
          <Button size="sm" onClick={() => navigate(`/analysis?gameId=${g.id}&review=1&side=${g.side}`)}>
            {g.accuracy == null ? 'Review' : 'Open review'}
          </Button>
        ) : g.url ? (
          <a href={g.url} target="_blank" rel="noopener noreferrer" className="text-board-ink underline underline-offset-4">
            Chess.com
          </a>
        ) : null,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Games" summary={role === 'admin' ? 'Games students have synced from Chess.com or imported.' : 'Games your students have synced. Open one to review it with the engine.'} />

      <FilterBar
        isFiltered={isFiltered}
        onReset={resetFilters}
        resultText={`${shown.length.toLocaleString()} of ${plural(games.length, 'game')}`}
        search={<SearchField value={filters.q} onChange={(v) => setFilter('q', v)} placeholder="Student, opponent or opening" label="Search games" />}
      >
        <SelectFilter label="Played" value={filters.range} onChange={(v) => setFilter('range', v)} options={RANGES} />
        <SelectFilter label="Student" value={filters.player} onChange={(v) => setFilter('player', v)} allLabel="All students" options={players} />
        <SelectFilter label="Result" value={filters.result} onChange={(v) => setFilter('result', v)} allLabel="Any result" options={RESULTS} />
        <SelectFilter label="Time control" value={filters.time} onChange={(v) => setFilter('time', v)} allLabel="Any" options={uniqueOptions(games, (g) => g.time_class, (g) => capital(g.time_class))} />
        <SelectFilter label="Side" value={filters.side} onChange={(v) => setFilter('side', v)} allLabel="Both" options={[{ value: 'white', label: 'White' }, { value: 'black', label: 'Black' }]} />
        <SelectFilter label="Review" value={filters.review} onChange={(v) => setFilter('review', v)} allLabel="Any" options={[{ value: 'yes', label: 'Reviewed' }, { value: 'no', label: 'Not reviewed' }]} />
        {filters.opening !== 'all' && <SelectFilter label="Opening" value={filters.opening} onChange={(v) => setFilter('opening', v)} allLabel="Any opening" options={uniqueOptions(games, (g) => g.openingName)} />}
              <DateFilter value={filters.date} onChange={(v) => setFilter('date', v)} />
      </FilterBar>

      <MonitorStrip>
        <Figures
          items={[
            { label: 'Games', value: shown.length.toLocaleString() },
            { label: 'Won', value: `${percent(totals.win, totals.total)}%`, note: `${totals.win} won, ${totals.draw} drawn, ${totals.loss} lost` },
            { label: 'Average accuracy', value: accuracy == null ? 'No reviews' : `${accuracy.toFixed(1)}%` },
            { label: 'Reviewed', value: `${percent(shown.filter((g) => g.accuracy != null).length, shown.length)}%` },
          ]}
        />
        <ColumnChart title="Games played" buckets={buckets} series={resultSeries(buckets, shown)} />
        <BarList
          title="Openings"
          note="Select one to filter by it"
          items={openings.slice(0, 7).map((o) => ({ key: o.name, label: o.name, value: o.games, hint: `${percent(o.win, o.total)}% won` }))}
          selected={filters.opening}
          onSelect={(key) => setFilter('opening', key)}
          emptyText="No openings identified in these games."
          valueLabel="Games"
        />
      </MonitorStrip>

      <DataTable
        caption="Games"
        columns={columns}
        rows={shown}
        rowKey={(g) => `${g.studentId}-${g.id}`}
        initialSort={{ key: 'date', dir: 'desc' }}
        pageSize={15}
        empty={
          games.length ? (
            <EmptyNote action={<Button onClick={resetFilters}>Clear filters</Button>}>No game matches these filters.</EmptyNote>
          ) : (
            <EmptyNote>No games yet. They appear here once a student syncs their Chess.com account from the Games page.</EmptyNote>
          )
        }
      />
    </div>
  );
}
