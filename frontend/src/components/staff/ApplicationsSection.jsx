import { useState } from 'react';
import { reviewCredential } from '../../lib/sharedStore';
import { average, daysSince, formatDate, groupCount, inRange, matchesQuery, plural, RANGES, STATUS_COLORS, toDate, uniqueOptions , matchesDate} from '../../lib/staffStats';
import useQueryFilters from '../../lib/useQueryFilters';
import { BarList, SplitBar } from './charts';
import { Button, DataTable, Dialog, EmptyNote, Field, Figures, FilterBar, inputClass, MonitorStrip, Notice, PageHeader, SearchField, SelectFilter, Status , DateFilter} from './ui';

const FILTERS = { date: '', q: '', status: 'all', issuer: 'all', range: 'all' };

export default function ApplicationsSection({ credentials, profile, reload }) {
  const { filters, setFilter, resetFilters, isFiltered } = useQueryFilters(FILTERS);
  const [rejecting, setRejecting] = useState(null);
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState(null);

  const shown = credentials.filter(
    (c) =>
      matchesQuery(filters.q, c.coach_name, c.coach_email, c.credential_type, c.issuer) &&
      (filters.status === 'all' || c.verification_status === filters.status) &&
      (filters.issuer === 'all' || c.issuer === filters.issuer) &&
      inRange(c.submitted_at, filters.range) && matchesDate(c.submitted_at, filters.date)
  );
  const count = (status) => shown.filter((c) => c.verification_status === status).length;
  const typical = average(shown.filter((c) => c.verified_at).map((c) => daysSince(c.submitted_at, new Date(c.verified_at))));

  const verify = async (c) => {
    try {
      await reviewCredential(profile, c.id, 'verified');
      await reload();
      setMessage({ text: `${c.coach_name} is verified and can use the coach workspace.` });
    } catch (err) {
      setMessage({ tone: 'bad', text: err.message });
    }
  };

  const columns = [
    {
      key: 'coach',
      label: 'Applicant',
      sort: (c) => c.coach_name,
      render: (c) => (
        <div>
          <div className="font-semibold text-board-ink">{c.coach_name || 'Unnamed'}</div>
          <div className="text-[13px] text-board-faint">{c.coach_email}</div>
        </div>
      ),
    },
    {
      key: 'credential',
      label: 'Credential',
      sort: (c) => c.credential_type,
      render: (c) => (
        <div>
          <div className="text-board-ink">{c.credential_type}</div>
          {/^https?:\/\//i.test(c.document_url || '') && (
            <a href={c.document_url} target="_blank" rel="noopener noreferrer" className="text-[13px] underline underline-offset-4 hover:text-board-ink">View document</a>
          )}
        </div>
      ),
    },
    { key: 'issuer', label: 'Issued by', sort: (c) => c.issuer, render: (c) => c.issuer || 'Not given' },
    { key: 'submitted', label: 'Submitted', firstSort: 'desc', sort: (c) => toDate(c.submitted_at)?.getTime(), render: (c) => formatDate(c.submitted_at), className: 'whitespace-nowrap' },
    {
      key: 'status',
      label: 'Status',
      sort: (c) => c.verification_status,
      render: (c) => (
        <div>
          <Status value={c.verification_status} />
          {c.rejection_reason && <div className="mt-0.5 max-w-[220px] text-[13px] text-board-faint">{c.rejection_reason}</div>}
        </div>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      hideLabel: true,
      align: 'right',
      render: (c) => (
        <div className="flex justify-end gap-1.5">
          {c.verification_status !== 'verified' && <Button size="sm" onClick={() => verify(c)}>Verify</Button>}
          {c.verification_status !== 'rejected' && <Button size="sm" variant="quiet" onClick={() => { setReason(''); setRejecting(c); }}>Reject</Button>}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Coach applications" summary="Check each certificate with its issuer before verifying a coach." />
      {message && <Notice tone={message.tone} onClose={() => setMessage(null)}>{message.text}</Notice>}

      <FilterBar
        isFiltered={isFiltered}
        onReset={resetFilters}
        resultText={`${shown.length} of ${plural(credentials.length, 'application')}`}
        search={<SearchField value={filters.q} onChange={(v) => setFilter('q', v)} placeholder="Applicant, credential or issuer" label="Search applications" />}
      >
        <SelectFilter label="Status" value={filters.status} onChange={(v) => setFilter('status', v)} allLabel="Any status" options={[{ value: 'pending', label: 'Waiting' }, { value: 'verified', label: 'Verified' }, { value: 'rejected', label: 'Rejected' }]} />
        <SelectFilter label="Issued by" value={filters.issuer} onChange={(v) => setFilter('issuer', v)} allLabel="Any issuer" options={uniqueOptions(credentials, (c) => c.issuer)} />
        <SelectFilter label="Submitted" value={filters.range} onChange={(v) => setFilter('range', v)} options={RANGES} />
              <DateFilter value={filters.date} onChange={(v) => setFilter('date', v)} />
      </FilterBar>

      <MonitorStrip>
        <Figures
          items={[
            { label: 'Waiting for review', value: count('pending') },
            { label: 'Applications', value: shown.length },
            { label: 'Average time to decide', value: typical == null ? 'No decisions yet' : plural(Math.round(typical), 'day') },
          ]}
        />
        <SplitBar
          title="Status"
          note="Select one to filter by it"
          selected={filters.status}
          onSelect={(key) => setFilter('status', key)}
          segments={[
            { key: 'verified', label: 'Verified', value: count('verified'), color: STATUS_COLORS.approved },
            { key: 'pending', label: 'Waiting', value: count('pending'), color: STATUS_COLORS.waiting },
            { key: 'rejected', label: 'Rejected', value: count('rejected'), color: STATUS_COLORS.rejected },
          ]}
          emptyText="No applications for these filters."
        />
        <BarList title="Issuers" items={groupCount(shown, (c) => c.issuer).slice(0, 7)} selected={filters.issuer} onSelect={(key) => setFilter('issuer', key)} emptyText="No issuers to show." valueLabel="Applications" />
      </MonitorStrip>

      <DataTable
        caption="Coach applications"
        columns={columns}
        rows={shown}
        initialSort={{ key: 'submitted', dir: 'desc' }}
        empty={credentials.length ? <EmptyNote action={<Button onClick={resetFilters}>Clear filters</Button>}>No application matches these filters.</EmptyNote> : <EmptyNote>No applications yet. They arrive when someone submits a coaching credential.</EmptyNote>}
      />

      {rejecting && (
        <Dialog title="Reject this application?" description={`${rejecting.coach_name}, ${rejecting.credential_type}`} onClose={() => setRejecting(null)}>
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await reviewCredential(profile, rejecting.id, 'rejected', reason.trim());
                setMessage({ text: `${rejecting.coach_name}'s application was rejected.` });
              } catch (err) {
                setMessage({ tone: 'bad', text: err.message });
              }
              setRejecting(null);
            }}
          >
            <Field label="Reason" hint="Shown next to the application.">
              <textarea className={inputClass} rows={3} required value={reason} onChange={(e) => setReason(e.target.value)} />
            </Field>
            <div className="flex justify-end gap-2">
              <Button onClick={() => setRejecting(null)}>Cancel</Button>
              <Button type="submit" variant="danger" disabled={!reason.trim()}>Reject</Button>
            </div>
          </form>
        </Dialog>
      )}
    </div>
  );
}
