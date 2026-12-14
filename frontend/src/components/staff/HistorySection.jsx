import { useState } from 'react';
import { restoreHistoryItem } from '../../lib/auditStore';
import { buildBuckets, countByBucket, formatDate, groupCount, inRange, matchesQuery, plural, RANGES, toDate, uniqueOptions , matchesDate} from '../../lib/staffStats';
import useQueryFilters from '../../lib/useQueryFilters';
import { BarList, ColumnChart } from './charts';
import { Button, DataTable, Dialog, EmptyNote, Figures, FilterBar, MonitorStrip, Notice, PageHeader, SearchField, SelectFilter, Status , DateFilter} from './ui';

const FILTERS = { date: '', q: '', type: 'all', state: 'all', by: 'all', range: 'all' };
const TYPES = { user: 'Account', student: 'Account', course: 'Course', chapter: 'Chapter', assignment: 'Assignment', game: 'Game' };
const CONSEQUENCE = {
  Account: 'They can sign in again with their old password, and their games, reviews and course progress come back.',
  Course: 'The course comes back with its chapters, assignments and student progress.',
  Chapter: 'The chapter goes back to the end of its course.',
  Assignment: 'The student gets the course back with the progress they had.',
  Game: 'The game goes back into the student’s list.',
};
const typeOf = (h) => TYPES[h.item_type] || 'Item';

export default function HistorySection({ history, profile, reload }) {
  const { filters, setFilter, resetFilters, isFiltered } = useQueryFilters(FILTERS);
  const [restoring, setRestoring] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);

  const shown = history.filter(
    (h) =>
      matchesQuery(filters.q, h.item_title, h.reason, h.deleted_by_name, h.deleted_by_email, h.item_id) &&
      (filters.type === 'all' || typeOf(h) === filters.type) &&
      (filters.state === 'all' || (filters.state === 'restored') === Boolean(h.restored_at)) &&
      (filters.by === 'all' || h.deleted_by_name === filters.by) &&
      inRange(h.deleted_at, filters.range) && matchesDate(h.deleted_at, filters.date)
  );
  const buckets = buildBuckets(filters.range, shown.map((h) => h.deleted_at));
  const restored = shown.filter((h) => h.restored_at);

  const restore = async () => {
    setBusy(true);
    try {
      await restoreHistoryItem(restoring, profile);
      await reload();
      setMessage({ text: `${restoring.item_title} was restored.` });
    } catch (err) {
      setMessage({ tone: 'bad', text: err?.message || 'The item could not be restored. Try again.' });
    }
    setBusy(false);
    setRestoring(null);
  };

  const columns = [
    {
      key: 'item',
      label: 'Item',
      sort: (h) => h.item_title,
      render: (h) => (
        <div className="max-w-[300px]">
          <div className="break-words font-semibold text-board-ink">{h.item_title}</div>
          <div className="text-[13px] text-board-faint">
            {typeOf(h)}
            {h.source === 'browser' && ', recorded in this browser only'}
          </div>
        </div>
      ),
    },
    { key: 'reason', label: 'Reason', render: (h) => <span className="block max-w-[260px] break-words">{h.reason || 'Not given'}</span> },
    { key: 'by', label: 'Deleted by', sort: (h) => h.deleted_by_name, render: (h) => <>{h.deleted_by_name || 'Unknown'}{h.deleted_by_role && <span className="block text-[13px] text-board-faint">{h.deleted_by_role}</span>}</> },
    { key: 'date', label: 'Deleted', firstSort: 'desc', sort: (h) => toDate(h.deleted_at)?.getTime(), render: (h) => <span title={toDate(h.deleted_at)?.toLocaleString()}>{formatDate(h.deleted_at)}</span>, className: 'whitespace-nowrap' },
    {
      key: 'state',
      label: 'Status',
      sort: (h) => (h.restored_at ? 1 : 0),
      render: (h) => (
        <div>
          <Status value={h.restored_at ? 'restored' : 'deleted'} />
          {h.restored_at && <div className="text-[13px] text-board-faint">{formatDate(h.restored_at)} by {h.restored_by || 'unknown'}</div>}
        </div>
      ),
    },
    { key: 'actions', label: 'Actions', hideLabel: true, align: 'right', render: (h) => !h.restored_at && <Button size="sm" onClick={() => setRestoring(h)}>Restore</Button> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Deletion history" summary="Everything anyone has deleted, with who did it and why. Entries are never removed." />
      {message && <Notice tone={message.tone} onClose={() => setMessage(null)}>{message.text}</Notice>}

      <FilterBar
        isFiltered={isFiltered}
        onReset={resetFilters}
        resultText={`${shown.length} of ${plural(history.length, 'entry', 'entries')}`}
        search={<SearchField value={filters.q} onChange={(v) => setFilter('q', v)} placeholder="Item, reason or person" label="Search deletion history" />}
      >
        <SelectFilter label="Type" value={filters.type} onChange={(v) => setFilter('type', v)} allLabel="All types" options={['Account', 'Course', 'Chapter', 'Assignment', 'Game'].map((t) => ({ value: t, label: t }))} />
        <SelectFilter label="Status" value={filters.state} onChange={(v) => setFilter('state', v)} allLabel="Any status" options={[{ value: 'deleted', label: 'Deleted' }, { value: 'restored', label: 'Restored' }]} />
        <SelectFilter label="Deleted by" value={filters.by} onChange={(v) => setFilter('by', v)} allLabel="Anyone" options={uniqueOptions(history, (h) => h.deleted_by_name)} />
        <SelectFilter label="Deleted" value={filters.range} onChange={(v) => setFilter('range', v)} options={RANGES} />
              <DateFilter value={filters.date} onChange={(v) => setFilter('date', v)} />
      </FilterBar>

      <MonitorStrip>
        <Figures
          items={[
            { label: 'Deleted and not restored', value: shown.length - restored.length },
            { label: 'Restored', value: restored.length },
            { label: 'In the last 30 days', value: shown.filter((h) => inRange(h.deleted_at, '30d')).length },
          ]}
        />
        <ColumnChart title="Deletions" buckets={buckets} series={[{ key: 'n', label: 'Deleted', color: '#d0663f', values: countByBucket(buckets, shown, (h) => h.deleted_at) }]} emptyText="Nothing was deleted in this period." />
        <BarList title="What was deleted" note="Select one to filter by it" items={groupCount(shown, typeOf)} selected={filters.type} onSelect={(key) => setFilter('type', key)} emptyText="Nothing was deleted in this period." valueLabel="Entries" />
      </MonitorStrip>

      <DataTable
        caption="Deletion history"
        columns={columns}
        rows={shown}
        initialSort={{ key: 'date', dir: 'desc' }}
        empty={history.length ? <EmptyNote action={<Button onClick={resetFilters}>Clear filters</Button>}>No entry matches these filters.</EmptyNote> : <EmptyNote>Nothing has been deleted yet.</EmptyNote>}
      />

      {restoring && (
        <Dialog title={`Restore this ${typeOf(restoring).toLowerCase()}?`} description={CONSEQUENCE[typeOf(restoring)]} onClose={() => setRestoring(null)}>
          <p className="mb-5 break-words rounded-md bg-board-ground px-3 py-2 font-semibold">{restoring.item_title}</p>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setRestoring(null)}>Cancel</Button>
            <Button variant="primary" disabled={busy} onClick={restore}>{busy ? 'Restoring' : 'Restore'}</Button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
