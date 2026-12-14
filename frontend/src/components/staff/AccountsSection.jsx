import { useState } from 'react';
import { api, apiRequest, shouldUseLocal } from '../../lib/api';
import { isStrongPassword } from '../../lib/passwordRules';
import { PasswordChecklist } from '../AuthShell';
import { createSiteAccount, formatCompositeName, updateSiteAccount } from '../../lib/authStore';
import { deleteStudent, updateStudentProfile } from '../../lib/db';
import { changeRole } from '../../lib/sharedStore';
import { buildBuckets, countByBucket, formatDate, inRange, inRatingBand, matchesDate, matchesQuery, plural, RANGES, RATING_BANDS, ratingOf, ROLE_COLORS, toDate } from '../../lib/staffStats';
import useQueryFilters from '../../lib/useQueryFilters';
import { ColumnChart, SplitBar } from './charts';
import { Button, DataTable, DateFilter, DeleteDialog, Dialog, EmptyNote, Field, Figures, FilterBar, inputClass, MonitorStrip, Notice, PageHeader, Person, SearchField, SelectFilter } from './ui';

const FILTERS = { q: '', role: 'all', rating: 'all', linked: 'all', range: 'all', status: 'all', date: '' };
const ROLES = [
  { value: 'student', label: 'Student' },
  { value: 'coach', label: 'Coach' },
  { value: 'admin', label: 'Admin' },
];
const STATUS_OPTIONS = [
  { value: 'active', label: 'Active' },
  { value: 'suspended', label: 'Suspended' },
];
const roleName = (role) => ROLES.find((r) => r.value === role)?.label || 'Student';
const BLANK = { first_name: '', middle_initial: '', last_name: '', suffix: '', date_of_birth: '', chesscom_username: '', bio: '', email: '', password: '', role: 'student' };

function AccountForm({ account, profile, onClose, onSaved, reload }) {
  const [form, setForm] = useState(() => (account ? { ...BLANK, ...Object.fromEntries(Object.keys(BLANK).map((k) => [k, account[k] || BLANK[k]])) } : BLANK));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const personal = [form.first_name, form.last_name, form.email, form.chesscom_username];
  const composite = { firstName: form.first_name.trim(), middleInitial: form.middle_initial.trim().toUpperCase(), lastName: form.last_name.trim(), suffix: form.suffix.trim() };

  const create = async () => {
    const details = { ...composite, dateOfBirth: form.date_of_birth, email: form.email.trim().toLowerCase(), chesscomUsername: form.chesscom_username.trim(), password: form.password };
    try {
      const res = await api.auth.createUser({ ...details, role: form.role });
      if (res?.success) return;
    } catch (err) {
      if (!shouldUseLocal(err)) throw err;
    }
    await createSiteAccount({ ...details, role: form.role });
  };
  const update = async () => {
    await updateStudentProfile(account.id, {
      first_name: composite.firstName,
      middle_initial: composite.middleInitial,
      last_name: composite.lastName,
      suffix: composite.suffix,
      date_of_birth: form.date_of_birth || null,
      chesscom_username: form.chesscom_username.trim() || null,
      bio: form.bio.trim(),
      ...(composite.firstName || composite.lastName ? { display_name: formatCompositeName(composite) } : {}),
    });
    if (form.role !== (account.role || 'student')) await changeRole(profile, account.id, form.role);
  };

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await (account ? update() : create());
      const fresh = await reload();
      const saved = fresh?.accounts.find((a) => (account ? a.id === account.id : a.email?.toLowerCase() === form.email.trim().toLowerCase()));
      onSaved(account ? `${saved?.display_name || 'The account'} was saved.` : `Account created for ${form.email.trim()}.`);
      onClose();
    } catch (err) {
      setError(err?.message || 'The account could not be saved. Try again.');
      setSaving(false);
    }
  };

  return (
    <Dialog title={account ? 'Edit account' : 'New account'} description={account?.email} onClose={onClose}>
      <form onSubmit={submit} className="grid grid-cols-6 gap-4">
        <Field label="First name" className="col-span-4">
          <input className={inputClass} required={!account} value={form.first_name} onChange={set('first_name')} />
        </Field>
        <Field label="Initial" className="col-span-2">
          <input className={inputClass} maxLength={2} value={form.middle_initial} onChange={set('middle_initial')} />
        </Field>
        <Field label="Last name" className="col-span-4">
          <input className={inputClass} required={!account} value={form.last_name} onChange={set('last_name')} />
        </Field>
        <Field label="Suffix" className="col-span-2">
          <input className={inputClass} placeholder="Jr., III" value={form.suffix} onChange={set('suffix')} />
        </Field>
        <Field label="Date of birth" className="col-span-3">
          <input className={inputClass} type="date" required={!account} value={form.date_of_birth} onChange={set('date_of_birth')} />
        </Field>
        <Field label="Role" className="col-span-3">
          <select className={inputClass} value={form.role} onChange={set('role')}>
            {ROLES.map((r) => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </select>
        </Field>
        <Field label="Chess.com username" className="col-span-6">
          <input className={inputClass} value={form.chesscom_username} onChange={set('chesscom_username')} />
        </Field>
        {account ? (
          <Field label="Bio" className="col-span-6">
            <textarea className={inputClass} rows={3} value={form.bio} onChange={set('bio')} />
          </Field>
        ) : (
          <>
            <Field label="Email" className="col-span-6">
              <input className={inputClass} type="email" required autoComplete="off" value={form.email} onChange={set('email')} />
            </Field>
            <Field label="Temporary password" hint="Share it with them privately." className="col-span-6">
              <input className={inputClass} required autoComplete="new-password" value={form.password} onChange={set('password')} />
            </Field>
            <PasswordChecklist className="col-span-6" password={form.password} personal={personal} />
          </>
        )}
        {error && <div className="col-span-6"><Notice tone="bad">{error}</Notice></div>}
        <div className="col-span-6 flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={saving || (!account && !isStrongPassword(form.password, personal))}>{saving ? 'Saving' : account ? 'Save account' : 'Create account'}</Button>
        </div>
      </form>
    </Dialog>
  );
}

export default function AccountsSection({ accounts, profile, reload }) {
  const { filters, setFilter, resetFilters, isFiltered } = useQueryFilters(FILTERS);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [suspending, setSuspending] = useState(null);
  const [suspendReason, setSuspendReason] = useState('');
  const [suspendingBusy, setSuspendingBusy] = useState(false);
  const [message, setMessage] = useState(null);

  const shown = accounts.filter(
    (a) =>
      matchesQuery(filters.q, a.display_name, a.email, a.chesscom_username) &&
      (filters.role === 'all' || (a.role || 'student') === filters.role) &&
      inRatingBand(ratingOf(a), filters.rating) &&
      (filters.linked === 'all' || (filters.linked === 'yes') === Boolean(a.chesscom_username)) &&
      inRange(a.created_at, filters.range) &&
      (filters.status === 'all' || (filters.status === 'suspended') === Boolean(a.suspended_at)) &&
      matchesDate(a.created_at, filters.date)
  );
  const buckets = buildBuckets(filters.range, shown.map((a) => a.created_at));
  const count = (role) => shown.filter((a) => (a.role || 'student') === role).length;
  const adminCount = accounts.filter((a) => a.role === 'admin').length;
  const canDelete = (a) => a.id !== profile?.id && !(a.role === 'admin' && adminCount === 1);
  const canSuspend = (a) => a.id !== profile?.id && !(a.role === 'admin' && adminCount === 1);

  const applySuspension = async (account, suspended, reason) => {
    try {
      await apiRequest('/auth.php?action=admin_suspend', {
        method: 'POST',
        body: { id: account.id, suspended, reason, actor_id: profile?.id },
      });
    } catch (err) {
      if (!shouldUseLocal(err)) throw err;
      updateSiteAccount(account.id, {
        suspended_at: suspended ? new Date().toISOString() : null,
        suspension_reason: suspended ? reason : null,
      });
    }
    await reload();
    setMessage({
      tone: suspended ? 'bad' : 'good',
      text: suspended
        ? `${account.display_name || account.email} was suspended.`
        : `${account.display_name || account.email} was reinstated.`,
    });
  };

  const confirmSuspend = async () => {
    if (!suspending) return;
    setSuspendingBusy(true);
    try {
      await applySuspension(suspending, !suspending.suspended_at, suspendReason.trim());
      setSuspending(null);
      setSuspendReason('');
    } catch (err) {
      setMessage({ tone: 'bad', text: err?.message || 'The account could not be updated.' });
    } finally {
      setSuspendingBusy(false);
    }
  };

  const columns = [
    { key: 'name', label: 'Name', sort: (a) => a.display_name, render: (a) => <Person name={a.display_name || a.email} detail={a.email || 'No email'} src={a.avatar_url} onClick={() => setEditing(a)} /> },
    { key: 'role', label: 'Role', sort: (a) => a.role || 'student', render: (a) => <span className="text-board-ink">{roleName(a.role)}</span> },
    { key: 'rating', label: 'Rating', align: 'right', firstSort: 'desc', sort: ratingOf, render: (a) => ratingOf(a) ?? <span className="text-board-faint">Unrated</span> },
    {
      key: 'chesscom',
      label: 'Chess.com',
      sort: (a) => a.chesscom_username,
      render: (a) =>
        a.chesscom_username ? (
          <a href={`https://www.chess.com/member/${a.chesscom_username}`} target="_blank" rel="noopener noreferrer" className="text-board-ink underline underline-offset-4">{a.chesscom_username}</a>
        ) : (
          <span className="text-board-faint">Not linked</span>
        ),
    },
    { key: 'joined', label: 'Joined', firstSort: 'desc', sort: (a) => toDate(a.created_at)?.getTime(), render: (a) => formatDate(a.created_at), className: 'whitespace-nowrap' },
    {
      key: 'status',
      label: 'Status',
      sort: (a) => (a.suspended_at ? 1 : 0),
      render: (a) =>
        a.suspended_at ? (
          <span title={a.suspension_reason || 'Suspended'} className="inline-flex items-center gap-1 rounded border border-board-rust/30 bg-board-rust/10 px-2 py-0.5 text-xs font-semibold text-board-rustInk">
            Suspended
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded border border-board-mark/30 bg-board-mark/10 px-2 py-0.5 text-xs font-semibold text-board-mark">
            Active
          </span>
        ),
    },
    {
      key: 'actions',
      label: 'Actions',
      hideLabel: true,
      align: 'right',
      render: (a) => (
        <div className="flex justify-end gap-1">
          <Button variant="quiet" size="sm" onClick={() => setEditing(a)}>Edit</Button>
          <Button
            variant="quiet"
            size="sm"
            disabled={!canSuspend(a)}
            title={canSuspend(a) ? undefined : 'You cannot suspend your own account or the last admin'}
            onClick={() => {
              setSuspendReason(a.suspension_reason || '');
              setSuspending(a);
            }}
          >
            {a.suspended_at ? 'Reinstate' : 'Suspend'}
          </Button>
          <Button variant="quiet" size="sm" disabled={!canDelete(a)} title={canDelete(a) ? undefined : 'You cannot delete your own account or the last admin'} onClick={() => setDeleting(a)}>Delete</Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Accounts" summary="Everyone who can sign in: students, coaches and admins.">
        <Button variant="primary" onClick={() => setEditing('new')}>New account</Button>
      </PageHeader>
      {message && <Notice tone={message.tone} onClose={() => setMessage(null)}>{message.text}</Notice>}

      <FilterBar
        isFiltered={isFiltered}
        onReset={resetFilters}
        resultText={`${shown.length} of ${plural(accounts.length, 'account')}`}
        search={<SearchField value={filters.q} onChange={(v) => setFilter('q', v)} placeholder="Name, email or Chess.com" label="Search accounts" />}
      >
        <SelectFilter label="Role" value={filters.role} onChange={(v) => setFilter('role', v)} allLabel="All roles" options={ROLES} />
        <SelectFilter label="Rating" value={filters.rating} onChange={(v) => setFilter('rating', v)} allLabel="Any rating" options={[...RATING_BANDS, { value: 'unrated', label: 'Unrated' }]} />
        <SelectFilter label="Chess.com" value={filters.linked} onChange={(v) => setFilter('linked', v)} allLabel="Any" options={[{ value: 'yes', label: 'Linked' }, { value: 'no', label: 'Not linked' }]} />
        <SelectFilter label="Status" value={filters.status} onChange={(v) => setFilter('status', v)} allLabel="Any status" options={STATUS_OPTIONS} />
        <SelectFilter label="Joined" value={filters.range} onChange={(v) => setFilter('range', v)} options={RANGES} />
        <DateFilter value={filters.date} onChange={(v) => setFilter('date', v)} />
      </FilterBar>

      <MonitorStrip>
        <Figures
          items={[
            { label: 'Accounts', value: shown.length },
            { label: 'Joined in the last 30 days', value: shown.filter((a) => inRange(a.created_at, '30d')).length },
            { label: 'Chess.com linked', value: shown.filter((a) => a.chesscom_username).length },
            { label: 'Unrated', value: shown.filter((a) => ratingOf(a) == null).length },
          ]}
        />
        <ColumnChart title="New accounts" buckets={buckets} series={[{ key: 'n', label: 'Accounts', color: '#78a94a', values: countByBucket(buckets, shown, (a) => a.created_at) }]} />
        <SplitBar
          title="Roles"
          note="Select one to filter by it"
          selected={filters.role}
          onSelect={(key) => setFilter('role', key)}
          segments={ROLES.map((r) => ({ key: r.value, label: `${r.label}${r.value === 'coach' ? 'es' : 's'}`, value: count(r.value), color: ROLE_COLORS[r.value] }))}
        />
      </MonitorStrip>

      <DataTable caption="Accounts" columns={columns} rows={shown} initialSort={{ key: 'joined', dir: 'desc' }} empty={<EmptyNote action={<Button onClick={resetFilters}>Clear filters</Button>}>No account matches these filters.</EmptyNote>} />

      {editing && <AccountForm account={editing === 'new' ? null : editing} profile={profile} reload={reload} onClose={() => setEditing(null)} onSaved={(text, tone) => setMessage({ text, tone })} />}
      {deleting && (
        <DeleteDialog
          title="Delete this account?"
          name={deleting.display_name || deleting.email}
          requireName
          consequence="They lose access straight away, and their games, reviews and course progress go with the account. You can restore all of it from the deletion history."
          onClose={() => setDeleting(null)}
          onConfirm={async (reason) => {
            await deleteStudent(deleting.id, { reason, deletedBy: profile });
            await reload();
            setMessage({ text: `${deleting.display_name || deleting.email} was deleted.` });
          }}
        />
      )}

      {suspending && (
        <Dialog
          title={suspending.suspended_at ? 'Reinstate this account?' : 'Suspend this account?'}
          description={suspending.display_name || suspending.email}
          onClose={() => {
            setSuspending(null);
            setSuspendReason('');
          }}
        >
          <div className="space-y-4">
            {suspending.suspended_at ? (
              <p className="text-sm text-board-soft">They will be able to sign in again right away.</p>
            ) : (
              <>
                <p className="text-sm text-board-soft">They are signed out and cannot sign in until you reinstate them.</p>
                <Field label="Reason" hint="Shown to the account holder when they try to sign in.">
                  <textarea
                    className={inputClass}
                    rows={3}
                    value={suspendReason}
                    onChange={(e) => setSuspendReason(e.target.value)}
                    placeholder="e.g. Terms of service violation"
                  />
                </Field>
              </>
            )}
            <div className="flex justify-end gap-2">
              <Button
                onClick={() => {
                  setSuspending(null);
                  setSuspendReason('');
                }}
              >
                Cancel
              </Button>
              <Button
                variant={suspending.suspended_at ? 'primary' : 'danger'}
                disabled={suspendingBusy || (!suspending.suspended_at && !suspendReason.trim())}
                onClick={confirmSuspend}
              >
                {suspendingBusy ? 'Saving' : suspending.suspended_at ? 'Reinstate account' : 'Suspend account'}
              </Button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
}
