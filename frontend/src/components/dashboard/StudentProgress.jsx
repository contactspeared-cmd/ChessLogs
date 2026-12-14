import { useState } from 'react';
import { average, averageByBucket, buildBuckets, groupCount, inRange, openingStats, percent, RANGES, ratingOf, record } from '../../lib/staffStats';
import { ColumnChart, LineChart } from '../staff/charts';
import { resultSeries } from '../staff/GamesSection';
import { DataTable, EmptyNote, Figures, MonitorStrip, SelectFilter } from '../staff/ui';

const capital = (s) => (s ? s[0].toUpperCase() + s.slice(1) : '');

/** `games` are already described from the student's side. */
export default function StudentProgress({ games, profile, chessStats }) {
  const [range, setRange] = useState('90d');
  const shown = games.filter((g) => inRange(g.played_at, range));
  const buckets = buildBuckets(range, shown.map((g) => g.played_at));
  const totals = record(shown);
  const accuracy = average(shown.map((g) => g.accuracy));

  // Ratings differ per time control, so the line follows the one played most.
  const control = groupCount(shown, (g) => g.time_class)[0]?.key;
  const ratings = averageByBucket(buckets, shown.filter((g) => g.time_class === control), (g) => g.played_at, (g) => Number(g[`${g.side}_rating`]) || null).map((v) => (v == null ? null : Math.round(v)));
  const known = ratings.filter((v) => v != null);
  const floor = known.length ? Math.floor((Math.min(...known) - 50) / 100) * 100 : 0;
  const ceiling = known.length ? Math.ceil((Math.max(...known) + 50) / 100) * 100 : 100;

  const rapid = chessStats?.chess_rapid;
  const rating = rapid?.last?.rating || ratingOf(profile);

  return (
    <section aria-labelledby="progress-title" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 id="progress-title" className="text-lg font-semibold">Your progress</h2>
        <SelectFilter label="Played" value={range} onChange={setRange} options={RANGES} />
      </div>

      <MonitorStrip>
        <Figures
          items={[
            { label: 'Rating', value: rating || 'Unrated', note: rapid?.best?.rating ? `Rapid on Chess.com, best ${rapid.best.rating}` : undefined },
            { label: 'Games', value: shown.length },
            { label: 'Won', value: totals.total ? `${percent(totals.win, totals.total)}%` : 'No games', note: totals.total ? `${totals.win} won, ${totals.draw} drawn, ${totals.loss} lost` : undefined },
            { label: 'Average accuracy', value: accuracy == null ? 'No reviews' : `${accuracy.toFixed(1)}%` },
          ]}
        />
        <LineChart title="Rating" note={control ? `${capital(control)} games` : undefined} seriesLabel="Rating" buckets={buckets} values={ratings} min={floor} max={ceiling} emptyText="No rated games in this period." />
        <LineChart title="Accuracy" note="Your own moves, reviewed games only" seriesLabel="Accuracy" unit="%" max={100} buckets={buckets} values={averageByBucket(buckets, shown, (g) => g.played_at, (g) => g.accuracy)} emptyText="Review a game to see your accuracy here." />
      </MonitorStrip>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[1fr_1.4fr]">
        <div className="min-w-0 rounded-lg border border-board-line bg-board-panel p-5">
          <ColumnChart title="Games played" buckets={buckets} series={resultSeries(buckets, shown)} emptyText="No games in this period." />
        </div>
        <div className="min-w-0">
          <DataTable
            caption="Results by opening"
            pageSize={6}
            rows={openingStats(shown)}
            rowKey={(o) => o.name}
            initialSort={{ key: 'games', dir: 'desc' }}
            minWidth={0}
            columns={[
              { key: 'name', label: 'Opening', sort: (o) => o.name, render: (o) => <span className="text-board-ink">{o.name}</span> },
              { key: 'games', label: 'Games', align: 'right', firstSort: 'desc', sort: (o) => o.games, render: (o) => o.games },
              { key: 'won', label: 'Won', align: 'right', firstSort: 'desc', sort: (o) => percent(o.win, o.total), render: (o) => `${percent(o.win, o.total)}%` },
              { key: 'accuracy', label: 'Accuracy', align: 'right', firstSort: 'desc', sort: (o) => o.accuracy, render: (o) => (o.accuracy == null ? <span className="text-board-faint">None</span> : `${o.accuracy.toFixed(0)}%`) },
            ]}
            empty={<EmptyNote>No openings identified in this period.</EmptyNote>}
          />
        </div>
      </div>
    </section>
  );
}
