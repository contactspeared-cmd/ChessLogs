import { useState } from 'react';
import { replyToTicket } from '../../lib/sharedStore';
import { formatAgo, formatDate, groupCount, inRange, matchesQuery, plural, RANGES, STATUS_COLORS, toDate, uniqueOptions , matchesDate} from '../../lib/staffStats';
import useQueryFilters from '../../lib/useQueryFilters';
import { BarList, SplitBar } from './charts';
import { Button, DataTable, Dialog, EmptyNote, Field, Figures, FilterBar, inputClass, MonitorStrip, Notice, PageHeader, SearchField, SelectFilter, Status , DateFilter} from './ui';

const FILTERS = { date: '', q: '', status: 'all', priority: 'all', category: 'all', range: 'all' };
const PRIORITY = { high: 3, medium: 2, low: 1 };
const capital = (s) => (s ? s[0].toUpperCase() + s.slice(1) : 'None');

function TicketDialog({ ticket, profile, onClose, onSaved }) {
  const [error, setError] = useState('');
  const [status, setStatus] = useState(ticket.status === 'open' ? 'in-review' : ticket.status);
  const [response, setResponse] = useState(ticket.response || '');
  return (
    <Dialog wide title={ticket.subject} description={`${ticket.user_name}, ${ticket.user_email}. Sent ${formatDate(ticket.created_at)}`} onClose={onClose}>
      <p className="mb-5 whitespace-pre-wrap break-words rounded-md bg-board-ground p-4 text-[15px]">{ticket.message}</p>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await replyToTicket(profile, ticket.id, { status, response: response.trim() || null });
            onSaved();
          } catch (err) {
            setError(err.message);
          }
        }}
      >
        <Field label="Reply" hint="They see this under the ticket on the Support page.">
          <textarea className={inputClass} rows={4} value={response} onChange={(e) => setResponse(e.target.value)} required={status === 'resolved'} />
        </Field>
        <Field label="Status">
          <select className={inputClass} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="open">Open</option>
            <option value="in-review">In review</option>
            <option value="resolved">Resolved</option>
          </select>
        </Field>
        {error && <Notice tone="bad">{error}</Notice>}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary">Save reply</Button>
        </div>
      </form>
    </Dialog>
  );
}

export default function SupportSection({ tickets, profile }) {
  const { filters, setFilter, resetFilters, isFiltered } = useQueryFilters(FILTERS);
  const [viewing, setViewing] = useState(null);
  const [message, setMessage] = useState('');

  const shown = tickets.filter(
    (t) =>
      matchesQuery(filters.q, t.subject, t.message, t.user_name, t.user_email, t.id) &&
      (filters.status === 'all' || t.status === filters.status || (filters.status === 'unresolved' && t.status !== 'resolved')) &&
      (filters.priority === 'all' || t.priority === filters.priority) &&
      (filters.category === 'all' || t.category === filters.category) &&
      inRange(t.created_at, filters.range) && matchesDate(t.created_at, filters.date)
  );
  const count = (status) => shown.filter((t) => t.status === status).length;

  const columns = [
    {
      key: 'subject',
      label: 'Ticket',
      sort: (t) => t.subject,
      render: (t) => (
        <button type="button" onClick={() => setViewing(t)} className="block max-w-[340px] rounded text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-board-buff">
          <span className="block truncate font-semibold text-board-ink underline-offset-4 hover:underline">{t.subject}</span>
          <span className="block truncate text-[13px] text-board-faint">{t.message}</span>
        </button>
      ),
    },
    { key: 'person', label: 'From', sort: (t) => t.user_name, render: (t) => t.user_name },
    { key: 'category', label: 'Topic', sort: (t) => t.category, render: (t) => t.category },
    { key: 'priority', label: 'Priority', firstSort: 'desc', sort: (t) => PRIORITY[t.priority] || 0, render: (t) => <span className={t.priority === 'high' ? 'font-semibold text-board-rustInk' : ''}>{capital(t.priority)}</span> },
    { key: 'status', label: 'Status', sort: (t) => t.status, render: (t) => <Status value={t.status} /> },
    { key: 'created', label: 'Sent', firstSort: 'desc', sort: (t) => toDate(t.created_at)?.getTime(), render: (t) => formatAgo(t.created_at), className: 'whitespace-nowrap' },
    { key: 'open', label: 'Open', hideLabel: true, align: 'right', render: (t) => <Button size="sm" onClick={() => setViewing(t)}>{t.response ? 'View' : 'Reply'}</Button> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Support tickets" summary="Questions and problems sent in from the Support page." />
      {message && <Notice onClose={() => setMessage('')}>{message}</Notice>}

      <FilterBar
        isFiltered={isFiltered}
        onReset={resetFilters}
        resultText={`${shown.length} of ${plural(tickets.length, 'ticket')}`}
        search={<SearchField value={filters.q} onChange={(v) => setFilter('q', v)} placeholder="Subject, message or person" label="Search tickets" />}
      >
        <SelectFilter label="Status" value={filters.status} onChange={(v) => setFilter('status', v)} allLabel="Any status" options={[{ value: 'unresolved', label: 'Not resolved' }, { value: 'open', label: 'Open' }, { value: 'in-review', label: 'In review' }, { value: 'resolved', label: 'Resolved' }]} />
        <SelectFilter label="Priority" value={filters.priority} onChange={(v) => setFilter('priority', v)} allLabel="Any priority" options={[{ value: 'high', label: 'High' }, { value: 'medium', label: 'Medium' }, { value: 'low', label: 'Low' }]} />
        <SelectFilter label="Topic" value={filters.category} onChange={(v) => setFilter('category', v)} allLabel="Any topic" options={uniqueOptions(tickets, (t) => t.category)} />
        <SelectFilter label="Sent" value={filters.range} onChange={(v) => setFilter('range', v)} options={RANGES} />
              <DateFilter value={filters.date} onChange={(v) => setFilter('date', v)} />
      </FilterBar>

      <MonitorStrip>
        <Figures
          items={[
            { label: 'Not resolved', value: shown.filter((t) => t.status !== 'resolved').length },
            { label: 'High priority, not resolved', value: shown.filter((t) => t.priority === 'high' && t.status !== 'resolved').length },
            { label: 'Without a reply', value: shown.filter((t) => !t.response).length },
          ]}
        />
        <SplitBar
          title="Status"
          note="Select one to filter by it"
          selected={filters.status}
          onSelect={(key) => setFilter('status', key)}
          segments={[
            { key: 'resolved', label: 'Resolved', value: count('resolved'), color: STATUS_COLORS.approved },
            { key: 'in-review', label: 'In review', value: count('in-review'), color: '#4f8fc4' },
            { key: 'open', label: 'Open', value: count('open'), color: STATUS_COLORS.waiting },
          ]}
          emptyText="No tickets for these filters."
        />
        <BarList title="Topics" items={groupCount(shown, (t) => t.category)} selected={filters.category} onSelect={(key) => setFilter('category', key)} emptyText="No topics to show." valueLabel="Tickets" />
      </MonitorStrip>

      <DataTable caption="Support tickets" columns={columns} rows={shown} initialSort={{ key: 'created', dir: 'desc' }} empty={tickets.length ? <EmptyNote action={<Button onClick={resetFilters}>Clear filters</Button>}>No ticket matches these filters.</EmptyNote> : <EmptyNote>No tickets yet.</EmptyNote>} />

      {viewing && (
        <TicketDialog
          ticket={viewing}
          profile={profile}
          onClose={() => setViewing(null)}
          onSaved={() => {
            setViewing(null);
            setMessage('Reply saved.');
          }}
        />
      )}
    </div>
  );
}
