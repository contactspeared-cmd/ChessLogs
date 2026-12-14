import { useState } from 'react';
import { reviewEnrollment } from '../../lib/sharedStore';
import { average, buildBuckets, countByBucket, daysSince, formatDate, groupCount, inRange, inRatingBand, matchesQuery, plural, RANGES, RATING_BANDS, STATUS_COLORS, toDate, uniqueOptions , matchesDate} from '../../lib/staffStats';
import useQueryFilters from '../../lib/useQueryFilters';
import { BarList, ColumnChart, SplitBar } from './charts';
import { Button, DataTable, Dialog, EmptyNote, Field, Figures, FilterBar, inputClass, MonitorStrip, Notice, PageHeader, SearchField, SelectFilter, Status , DateFilter} from './ui';

const FILTERS = { date: '', q: '', status: 'all', coach: 'all', range: 'all', rating: 'all' };

export default function EnrollmentsSection({ role, enrollments, profile }) {
  const { filters, setFilter, resetFilters, isFiltered } = useQueryFilters(FILTERS);
  const [declining, setDeclining] = useState(null);
  const [notes, setNotes] = useState('');
  const [message, setMessage] = useState(null);
  const isCoach = role === 'coach';
  const minimum = isCoach ? Number(profile?.min_student_elo) || 0 : 0;

  const shown = enrollments.filter(
    (e) =>
      matchesQuery(filters.q, e.student_name, e.student_email, e.coach_name, e.review_notes) &&
      (filters.status === 'all' || e.review_status === filters.status) &&
      (filters.coach === 'all' || e.coach_id === filters.coach) &&
      inRange(e.applied_at, filters.range) && matchesDate(e.applied_at, filters.date) &&
      inRatingBand(Number(e.student_elo) || null, filters.rating)
  );
  const count = (status) => shown.filter((e) => e.review_status === status).length;
  const buckets = buildBuckets(filters.range, shown.map((e) => e.applied_at));
  const waits = shown.filter((e) => e.reviewed_at).map((e) => daysSince(e.applied_at, new Date(e.reviewed_at)));
  const typical = average(waits);

  const review = async (request, status, text) => {
    try {
      await reviewEnrollment(profile, request.id, status, text);
      setMessage({ text: `${request.student_name} was ${status === 'approved' ? 'approved' : 'declined'}.` });
    } catch (err) {
      setMessage({ tone: 'bad', text: err.message });
    }
  };

  const columns = [
    {
      key: 'student',
      label: 'Student',
      sort: (e) => e.student_name,
      render: (e) => (
        <div>
          <div className="font-semibold text-board-ink">{e.student_name}</div>
          <div className="text-[13px] text-board-faint">{e.student_email}</div>
        </div>
      ),
    },
    {
      key: 'rating',
      label: 'Rating',
      align: 'right',
      firstSort: 'desc',
      sort: (e) => Number(e.student_elo) || null,
      render: (e) => (
        <div>
          {e.student_elo || 'Unrated'}
          {minimum > 0 && e.student_elo && Number(e.student_elo) < minimum && <div className="text-[13px] text-board-rustInk">Below your {minimum}</div>}
        </div>
      ),
    },
    ...(isCoach ? [] : [{ key: 'coach', label: 'Coach', sort: (e) => e.coach_name, render: (e) => e.coach_name }]),
    { key: 'applied', label: 'Applied', firstSort: 'desc', sort: (e) => toDate(e.applied_at)?.getTime(), render: (e) => formatDate(e.applied_at), className: 'whitespace-nowrap' },
    { key: 'status', label: 'Status', sort: (e) => e.review_status, render: (e) => <Status value={e.review_status} /> },
    { key: 'notes', label: 'Notes', render: (e) => <span className="line-clamp-2 max-w-[280px]" title={e.review_notes}>{e.review_notes || 'None'}</span> },
    {
      key: 'actions',
      label: 'Actions',
      hideLabel: true,
      align: 'right',
      render: (e) => (
        <div className="flex justify-end gap-1.5">
          {e.review_status !== 'approved' && <Button size="sm" onClick={() => review(e, 'approved', isCoach ? `Approved by ${profile?.display_name}` : 'Approved by an admin')}>Approve</Button>}
          {e.review_status !== 'rejected' && <Button size="sm" variant="quiet" onClick={() => { setNotes(''); setDeclining(e); }}>{e.review_status === 'approved' ? 'End coaching' : 'Decline'}</Button>}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title={isCoach ? 'Coaching requests' : 'Enrollments'} summary={isCoach ? 'Students asking you to coach them.' : 'Which students are paired with which coaches, and who is still waiting.'} />
      {message && <Notice tone={message.tone} onClose={() => setMessage(null)}>{message.text}</Notice>}

      <FilterBar
        isFiltered={isFiltered}
        onReset={resetFilters}
        resultText={`${shown.length} of ${plural(enrollments.length, 'request')}`}
        search={<SearchField value={filters.q} onChange={(v) => setFilter('q', v)} placeholder={isCoach ? 'Student or notes' : 'Student, coach or notes'} label="Search requests" />}
      >
        <SelectFilter label="Status" value={filters.status} onChange={(v) => setFilter('status', v)} allLabel="Any status" options={[{ value: 'pending', label: 'Waiting' }, { value: 'approved', label: 'Approved' }, { value: 'rejected', label: 'Rejected' }]} />
        {!isCoach && <SelectFilter label="Coach" value={filters.coach} onChange={(v) => setFilter('coach', v)} allLabel="All coaches" options={uniqueOptions(enrollments, (e) => e.coach_id, (e) => e.coach_name)} />}
        <SelectFilter label="Applied" value={filters.range} onChange={(v) => setFilter('range', v)} options={RANGES} />
        <SelectFilter label="Rating" value={filters.rating} onChange={(v) => setFilter('rating', v)} allLabel="Any rating" options={RATING_BANDS} />
              <DateFilter value={filters.date} onChange={(v) => setFilter('date', v)} />
      </FilterBar>

      <MonitorStrip>
        <Figures
          items={[
            { label: 'Waiting for an answer', value: count('pending') },
            { label: 'Requests', value: shown.length },
            { label: 'Average time to answer', value: typical == null ? 'No answers yet' : plural(Math.round(typical), 'day') },
          ]}
        />
        <SplitBar
          title="Status"
          note="Select one to filter by it"
          selected={filters.status}
          onSelect={(key) => setFilter('status', key)}
          segments={[
            { key: 'approved', label: 'Approved', value: count('approved'), color: STATUS_COLORS.approved },
            { key: 'pending', label: 'Waiting', value: count('pending'), color: STATUS_COLORS.waiting },
            { key: 'rejected', label: 'Rejected', value: count('rejected'), color: STATUS_COLORS.rejected },
          ]}
          emptyText="No requests for these filters."
        />
        {isCoach ? (
          <ColumnChart title="Requests received" buckets={buckets} series={[{ key: 'n', label: 'Requests', color: '#78a94a', values: countByBucket(buckets, shown, (e) => e.applied_at) }]} />
        ) : (
          <BarList title="Approved students per coach" items={groupCount(shown.filter((e) => e.review_status === 'approved'), (e) => e.coach_name).slice(0, 7)} emptyText="No approved pairings for these filters." valueLabel="Students" />
        )}
      </MonitorStrip>

      <DataTable
        caption="Enrollment requests"
        columns={columns}
        rows={shown}
        initialSort={{ key: 'applied', dir: 'desc' }}
        empty={
          enrollments.length ? (
            <EmptyNote action={<Button onClick={resetFilters}>Clear filters</Button>}>No request matches these filters.</EmptyNote>
          ) : (
            <EmptyNote>No requests yet. Students apply from a coach&apos;s public profile.</EmptyNote>
          )
        }
      />

      {declining && (
        <Dialog
          title={declining.review_status === 'approved' ? 'End this coaching?' : 'Decline this request?'}
          description={`${declining.student_name}, asking for ${declining.coach_name}`}
          onClose={() => setDeclining(null)}
        >
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              await review(declining, 'rejected', notes.trim());
              setDeclining(null);
            }}
          >
            <Field label="Reason" hint="Saved with the request.">
              <textarea className={inputClass} rows={3} required value={notes} onChange={(e) => setNotes(e.target.value)} />
            </Field>
            <div className="flex justify-end gap-2">
              <Button onClick={() => setDeclining(null)}>Cancel</Button>
              <Button type="submit" variant="danger" disabled={!notes.trim()}>{declining.review_status === 'approved' ? 'End coaching' : 'Decline'}</Button>
            </div>
          </form>
        </Dialog>
      )}
    </div>
  );
}
