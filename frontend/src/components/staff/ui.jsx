import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Search, X } from 'lucide-react';

const FOCUS = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-board-buff';

export const inputClass = `w-full rounded-md border border-board-edge bg-board-ground px-3 py-2 text-sm text-board-ink placeholder:text-board-faint ${FOCUS}`;

const BUTTONS = {
  primary: 'bg-board-green text-[#12170d] font-semibold hover:bg-[#93c560]',
  secondary: 'border border-board-edge bg-board-raised text-board-ink hover:bg-board-line',
  light: 'bg-board-ink font-semibold text-[#171b1d] hover:bg-white',
  quiet: 'text-board-soft hover:text-board-ink hover:bg-board-raised',
  danger: 'border border-board-rust/60 text-board-rustInk hover:bg-board-rust hover:text-white',
};

/** Button styling for links: <Link className={buttonClass('primary')}>. */
export function buttonClass(variant = 'secondary', size = 'md') {
  const sizing = size === 'sm' ? 'px-2.5 py-1 text-[13px]' : 'px-3.5 py-2 text-sm';
  return `inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS} ${BUTTONS[variant]} ${sizing}`;
}

export function Button({ variant = 'secondary', size = 'md', className = '', type = 'button', ...props }) {
  return <button type={type} className={`${buttonClass(variant, size)} ${className}`} {...props} />;
}

export function Workspace({ loading, children }) {
  return (
    <div className="mx-auto max-w-[1240px] px-4 pb-24 pt-8 font-staff text-board-ink sm:px-6 lg:px-8">
      {loading ? <p role="status" className="py-24 text-center text-board-soft">Loading</p> : children}
    </div>
  );
}

export function PageHeader({ title, summary, children }) {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-[28px] font-semibold leading-tight text-board-ink">{title}</h1>
        {summary && <p className="mt-1 max-w-[70ch] text-[15px] text-board-soft">{summary}</p>}
      </div>
      {children && <div className="flex shrink-0 flex-wrap gap-2">{children}</div>}
    </header>
  );
}

export function Panel({ title, note, action, className = '', children }) {
  return (
    <section className={`rounded-lg border border-board-line bg-board-panel ${className}`}>
      {title && (
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 pt-4">
          <div>
            <h2 className="text-base font-semibold text-board-ink">{title}</h2>
            {note && <p className="mt-0.5 text-[13px] text-board-faint">{note}</p>}
          </div>
          {action}
        </div>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

/** One surface split by hairlines: figures on the left, charts beside them. */
export function MonitorStrip({ columns = 'lg:grid-cols-[minmax(200px,0.8fr)_1.3fr_1.3fr]', children }) {
  return (
    <div
      className={`grid grid-cols-1 divide-y divide-board-line rounded-lg border border-board-line bg-board-panel lg:divide-x lg:divide-y-0 [&>*]:min-w-0 [&>*]:p-5 ${columns}`}
    >
      {children}
    </div>
  );
}

/** First figure is the one the page is about; the rest support it. */
export function Figures({ items }) {
  const [lead, ...rest] = items;
  return (
    <div className="space-y-4">
      <div>
        <div className="text-[13px] text-board-soft">{lead.label}</div>
        <div className="mt-0.5 text-5xl font-semibold leading-none text-board-ink">{lead.value}</div>
        {lead.note && <div className="mt-1.5 text-[13px] text-board-faint">{lead.note}</div>}
      </div>
      {rest.length > 0 && (
        <dl className="divide-y divide-board-line border-t border-board-line text-sm">
          {rest.map((item) => (
            <div key={item.label} className="flex items-baseline justify-between gap-3 py-2">
              <dt className="text-board-soft">
                {item.label}
                {item.note && <span className="block text-xs text-board-faint">{item.note}</span>}
              </dt>
              <dd className="shrink-0 font-semibold tabular-nums text-board-ink">{item.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

export function SearchField({ value, onChange, placeholder, label = 'Search' }) {
  const [text, setText] = useState(value);
  const sent = useRef(value);
  const timer = useRef(null);
  const latest = useRef(onChange);
  latest.current = onChange;

  useEffect(() => {
    if (value !== sent.current) {
      sent.current = value;
      setText(value);
    }
  }, [value]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const push = (next, delay) => {
    setText(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      sent.current = next;
      latest.current(next);
    }, delay);
  };

  return (
    <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-board-faint" aria-hidden="true" />
      <input
        type="text"
        role="searchbox"
        aria-label={label}
        value={text}
        placeholder={placeholder}
        onChange={(e) => push(e.target.value, 150)}
        className={`${inputClass} h-10 pl-9 pr-9`}
      />
      {text && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => push('', 0)}
          className={`absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-board-faint hover:text-board-ink ${FOCUS}`}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

export function SelectFilter({ label, value, onChange, options, allLabel }) {
  const active = allLabel ? value !== 'all' : false;
  return (
    <label className="flex flex-col gap-1 text-xs text-board-faint">
      {label}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`h-10 max-w-[210px] rounded-md border bg-board-ground pl-2.5 pr-7 text-sm text-board-ink ${FOCUS} ${
          active ? 'border-board-buff' : 'border-board-edge'
        }`}
      >
        {allLabel && <option value="all">{allLabel}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** A dd/mm/yyyy date field: keeps records dated on or after the given day. */
export function DateFilter({ value, onChange, label = 'From date' }) {
  const invalid = Boolean(value) && !/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(value.trim());
  return (
    <label className="flex flex-col gap-1 text-xs text-board-faint">
      {label}
      <span className="relative">
        <input
          type="text"
          inputMode="numeric"
          placeholder="dd/mm/yyyy"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-label={`${label} (dd/mm/yyyy)`}
          aria-invalid={invalid || undefined}
          className={`${inputClass} h-10 w-[140px] pr-7 ${invalid ? 'border-board-rust' : ''}`}
        />
        {value && (
          <button
            type="button"
            onClick={() => onChange('')}
            aria-label="Clear date"
            className={`absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-board-faint hover:text-board-ink ${FOCUS}`}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </span>
    </label>
  );
}

/** The one filter row of a page. Everything below it follows these filters. */
export function FilterBar({ search, children, isFiltered, onReset, resultText }) {
  return (
    <div role="search" className="flex flex-wrap items-end gap-3">
      {search}
      {children}
      <div className="flex h-10 items-center gap-2 text-sm text-board-soft">
        {resultText && <span aria-live="polite">{resultText}</span>}
        {isFiltered && (
          <Button variant="quiet" size="sm" onClick={onReset}>
            Clear filters
          </Button>
        )}
      </div>
    </div>
  );
}

const STATUS = {
  verified: ['Verified', 'bg-board-mark'],
  approved: ['Approved', 'bg-board-mark'],
  resolved: ['Resolved', 'bg-board-mark'],
  restored: ['Restored', 'bg-board-mark'],
  pending: ['Waiting', 'bg-board-buff'],
  open: ['Open', 'bg-board-buff'],
  'in-review': ['In review', 'bg-board-blue'],
  rejected: ['Rejected', 'bg-board-rust'],
  deleted: ['Deleted', 'bg-board-rust'],
};

export function Status({ value }) {
  const [label, color] = STATUS[value] || [value, 'bg-board-faint'];
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap text-board-ink">
      <span className={`h-2.5 w-2.5 rounded-[2px] ${color}`} aria-hidden="true" />
      {label}
    </span>
  );
}

// Accounts created by earlier builds were all given one of these stock portraits.
const isStockPhoto = (src) => /images\.unsplash\.com/.test(src || '');

/** Someone's own picture, or their initials. */
export function Initials({ name, src, className = 'h-8 w-8 text-xs' }) {
  if (src && !isStockPhoto(src)) return <img src={src} alt="" className={`shrink-0 rounded object-cover ${className}`} />;
  const initials = (name || '?')
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  return (
    <span className={`flex shrink-0 items-center justify-center rounded bg-board-line font-semibold text-board-ink ${className}`} aria-hidden="true">
      {initials}
    </span>
  );
}

export function Person({ name, detail, src, onClick }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Initials name={name} src={src} />
      <div className="min-w-0">
        {onClick ? (
          <button type="button" onClick={onClick} className={`block max-w-full truncate rounded text-left font-semibold text-board-ink underline-offset-4 hover:underline ${FOCUS}`}>
            {name}
          </button>
        ) : (
          <div className="truncate font-semibold text-board-ink">{name}</div>
        )}
        {detail && <div className="truncate text-[13px] text-board-faint">{detail}</div>}
      </div>
    </div>
  );
}

export function Meter({ percent, label }) {
  return (
    <div className="flex items-center gap-2.5" title={label}>
      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[#33432a]" role="img" aria-label={label}>
        <div className="h-full rounded-full bg-board-green" style={{ width: `${percent}%` }} />
      </div>
      <span className="w-10 tabular-nums text-board-soft">{percent}%</span>
    </div>
  );
}

export function EmptyNote({ children, action }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-10 text-center text-sm text-board-soft">
      <p className="max-w-[48ch]">{children}</p>
      {action}
    </div>
  );
}

export function Notice({ tone = 'good', children, onClose }) {
  return (
    <div
      role={tone === 'bad' ? 'alert' : 'status'}
      className={`flex items-start justify-between gap-3 rounded-md border-l-4 bg-board-raised px-4 py-3 text-sm text-board-ink ${
        tone === 'bad' ? 'border-board-rust' : tone === 'info' ? 'border-board-buff' : 'border-board-mark'
      }`}
    >
      <span>{children}</span>
      {onClose && (
        <button type="button" aria-label="Dismiss" onClick={onClose} className={`rounded text-board-faint hover:text-board-ink ${FOCUS}`}>
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

const blank = (v) => v == null || v === '';

/**
 * Sortable, paginated table. Columns: { key, label, render, sort, align }.
 * A column without `sort` is not sortable.
 */
export function DataTable({ columns, rows, rowKey = (r) => r.id, initialSort, pageSize = 10, empty, caption, minWidth = 720 }) {
  const [sort, setSort] = useState(initialSort || null);
  const [page, setPage] = useState(0);

  const sorted = useMemo(() => {
    const column = sort && columns.find((c) => c.key === sort.key);
    if (!column?.sort) return rows;
    const direction = sort.dir === 'desc' ? -1 : 1;
    return [...rows].sort((a, b) => {
      const x = column.sort(a);
      const y = column.sort(b);
      if (blank(x) || blank(y)) return blank(x) - blank(y);
      if (typeof x === 'string') return x.localeCompare(String(y)) * direction;
      return (x - y) * direction;
    });
  }, [rows, columns, sort]);

  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const current = Math.min(page, pages - 1);
  const visible = sorted.slice(current * pageSize, (current + 1) * pageSize);

  if (!rows.length) return <div className="rounded-lg border border-board-line bg-board-panel">{empty}</div>;

  return (
    <div className="rounded-lg border border-board-line bg-board-panel">
      <div className="relative overflow-x-auto">
        <table className="w-full text-left text-sm text-board-soft" style={{ minWidth }}>
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="border-b border-board-line">
              {columns.map((c) => {
                const active = sort?.key === c.key;
                return (
                  <th
                    key={c.key}
                    scope="col"
                    aria-sort={active ? (sort.dir === 'desc' ? 'descending' : 'ascending') : undefined}
                    className={`whitespace-nowrap px-4 py-2.5 text-[13px] font-medium text-board-faint ${c.align === 'right' ? 'text-right' : ''}`}
                  >
                    {c.sort ? (
                      <button
                        type="button"
                        onClick={() => {
                          setPage(0);
                          setSort({ key: c.key, dir: active && sort.dir === 'desc' ? 'asc' : active ? 'desc' : c.firstSort || 'asc' });
                        }}
                        className={`inline-flex items-center gap-1 rounded hover:text-board-ink ${FOCUS} ${active ? 'text-board-ink' : ''}`}
                      >
                        {c.label}
                        {active &&
                          (sort.dir === 'desc' ? (
                            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                          ))}
                      </button>
                    ) : c.hideLabel ? (
                      <span className="sr-only">{c.label}</span>
                    ) : (
                      c.label
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-board-line/60">
            {visible.map((row) => (
              <tr key={rowKey(row)} className="hover:bg-board-raised/50">
                {columns.map((c) => (
                  <td key={c.key} className={`px-4 py-3 align-middle ${c.align === 'right' ? 'text-right tabular-nums' : ''} ${c.className || ''}`}>
                    {c.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="flex items-center justify-between gap-3 border-t border-board-line px-4 py-2.5 text-[13px] text-board-soft">
          <span>
            {current * pageSize + 1} to {Math.min((current + 1) * pageSize, sorted.length)} of {sorted.length}
          </span>
          <div className="flex gap-1">
            <Button variant="quiet" size="sm" aria-label="Previous page" disabled={current === 0} onClick={() => setPage(current - 1)}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="quiet" size="sm" aria-label="Next page" disabled={current === pages - 1} onClick={() => setPage(current + 1)}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Modal on the native dialog element: focus trap and Escape come with it. */
export function Dialog({ title, description, onClose, side = false, wide = false, children }) {
  const ref = useRef(null);
  const titleId = useId();

  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
    return () => el?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className={`border border-board-line bg-board-panel p-0 font-staff text-board-ink backdrop:bg-black/60 ${
        side
          ? 'm-0 ml-auto h-full max-h-none w-full max-w-xl rounded-none border-y-0 border-r-0'
          : `m-auto max-h-[90vh] w-[calc(100%-2rem)] rounded-lg ${wide ? 'max-w-2xl' : 'max-w-lg'}`
      }`}
    >
      <div className="p-6">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 id={titleId} className="text-xl font-semibold">
              {title}
            </h2>
            {description && <p className="mt-1 text-sm text-board-soft">{description}</p>}
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className={`rounded p-1 text-board-faint hover:text-board-ink ${FOCUS}`}>
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function Field({ label, hint, className = '', children }) {
  return (
    <label className={`block text-sm ${className}`}>
      <span className="mb-1 block text-board-soft">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[13px] text-board-faint">{hint}</span>}
    </label>
  );
}

/** Asks for a reason, and optionally for the item's name to be typed out. */
export function DeleteDialog({ title, name, consequence, requireName = false, onConfirm, onClose }) {
  const [reason, setReason] = useState('');
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const nameMatches = !requireName || typed.trim().toLowerCase() === (name || '').trim().toLowerCase();

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await onConfirm(reason.trim());
      onClose();
    } catch (err) {
      setError(err?.message || 'The item could not be deleted. Try again.');
      setBusy(false);
    }
  };

  return (
    <Dialog title={title} description={consequence} onClose={busy ? () => {} : onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="break-words rounded-md bg-board-ground px-3 py-2 font-semibold">{name}</p>
        {requireName && (
          <Field label="Type the name above to confirm">
            <input className={inputClass} value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus />
          </Field>
        )}
        <Field label="Reason" hint="Saved with the deleted item so an admin can decide whether to restore it.">
          <textarea className={inputClass} rows={3} required value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        {error && <Notice tone="bad">{error}</Notice>}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" variant="danger" disabled={busy || !reason.trim() || !nameMatches}>
            {busy ? 'Deleting' : 'Delete'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
