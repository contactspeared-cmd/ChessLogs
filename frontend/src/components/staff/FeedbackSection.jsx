import { average, formatDate, groupCount, inRange, matchesQuery, plural, RANGES, toDate, uniqueOptions , matchesDate} from '../../lib/staffStats';
import useQueryFilters from '../../lib/useQueryFilters';
import { BarList } from './charts';
import { Button, DataTable, EmptyNote, Figures, FilterBar, MonitorStrip, PageHeader, SearchField, SelectFilter , DateFilter} from './ui';

const FILTERS = { date: '', q: '', category: 'all', rating: 'all', range: 'all' };
const STARS = [5, 4, 3, 2, 1];

export default function FeedbackSection({ feedback }) {
  const { filters, setFilter, resetFilters, isFiltered } = useQueryFilters(FILTERS);
  const shown = feedback.filter(
    (f) =>
      matchesQuery(filters.q, f.title, f.comments, f.user_name) &&
      (filters.category === 'all' || f.category === filters.category) &&
      (filters.rating === 'all' || String(f.rating) === filters.rating) &&
      inRange(f.created_at, filters.range) && matchesDate(f.created_at, filters.date)
  );
  const score = average(shown.map((f) => f.rating));

  return (
    <div className="space-y-6">
      <PageHeader title="Feedback" summary="Ideas and ratings from the Feedback page, with the votes they have collected." />
      <FilterBar
        isFiltered={isFiltered}
        onReset={resetFilters}
        resultText={`${shown.length} of ${plural(feedback.length, 'post')}`}
        search={<SearchField value={filters.q} onChange={(v) => setFilter('q', v)} placeholder="Title, comment or person" label="Search feedback" />}
      >
        <SelectFilter label="Topic" value={filters.category} onChange={(v) => setFilter('category', v)} allLabel="Any topic" options={uniqueOptions(feedback, (f) => f.category)} />
        <SelectFilter label="Rating" value={filters.rating} onChange={(v) => setFilter('rating', v)} allLabel="Any rating" options={STARS.map((n) => ({ value: String(n), label: plural(n, 'star') }))} />
        <SelectFilter label="Posted" value={filters.range} onChange={(v) => setFilter('range', v)} options={RANGES} />
              <DateFilter value={filters.date} onChange={(v) => setFilter('date', v)} />
      </FilterBar>

      <MonitorStrip>
        <Figures
          items={[
            { label: 'Average rating out of 5', value: score == null ? 'None' : score.toFixed(1) },
            { label: 'Posts', value: shown.length },
            { label: 'Votes', value: shown.reduce((n, f) => n + (f.upvotes || 0), 0) },
            { label: 'Rated 2 stars or lower', value: shown.filter((f) => f.rating <= 2).length },
          ]}
        />
        <BarList title="Ratings" note="Select one to filter by it" items={STARS.map((n) => ({ key: String(n), label: plural(n, 'star'), value: shown.filter((f) => Number(f.rating) === n).length }))} selected={filters.rating} onSelect={(key) => setFilter('rating', key)} emptyText="No ratings for these filters." valueLabel="Posts" />
        <BarList title="Topics" items={groupCount(shown, (f) => f.category)} selected={filters.category} onSelect={(key) => setFilter('category', key)} emptyText="No topics to show." valueLabel="Posts" />
      </MonitorStrip>

      <DataTable
        caption="Feedback"
        rows={shown}
        initialSort={{ key: 'votes', dir: 'desc' }}
        columns={[
          {
            key: 'title',
            label: 'Post',
            sort: (f) => f.title,
            render: (f) => (
              <div className="max-w-[460px]">
                <div className="font-semibold text-board-ink">{f.title}</div>
                <div className="text-[13px]">{f.comments}</div>
              </div>
            ),
          },
          { key: 'person', label: 'From', sort: (f) => f.user_name, render: (f) => f.user_name },
          { key: 'category', label: 'Topic', sort: (f) => f.category, render: (f) => f.category },
          { key: 'rating', label: 'Rating', align: 'right', sort: (f) => f.rating, render: (f) => `${f.rating} of 5`, className: 'whitespace-nowrap' },
          { key: 'votes', label: 'Votes', align: 'right', firstSort: 'desc', sort: (f) => f.upvotes || 0, render: (f) => f.upvotes || 0 },
          { key: 'date', label: 'Posted', align: 'right', firstSort: 'desc', sort: (f) => toDate(f.created_at)?.getTime(), render: (f) => formatDate(f.created_at), className: 'whitespace-nowrap' },
        ]}
        empty={feedback.length ? <EmptyNote action={<Button onClick={resetFilters}>Clear filters</Button>}>No post matches these filters.</EmptyNote> : <EmptyNote>No feedback yet.</EmptyNote>}
      />
    </div>
  );
}
