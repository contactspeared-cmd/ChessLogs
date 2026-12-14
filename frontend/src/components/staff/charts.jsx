import { Fragment, useLayoutEffect, useRef, useState } from 'react';
import { EmptyNote } from './ui';

const GRID = '#31383c';
const AXIS = '#4b5459';
const TICK = '#929a94';
const SURFACE = '#1f2427';
const PAD = { top: 12, right: 12, bottom: 24, left: 44 };

function useWidth() {
  const ref = useRef(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(el);
    setWidth(el.getBoundingClientRect().width);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

function niceMax(value) {
  if (value <= 4) return 4;
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 4, 5, 8, 10].find((s) => value <= s * power);
  return step * power;
}

/** Title, optional table view, and an empty state shared by every chart. */
export function Chart({ title, note, isEmpty, emptyText, table, children }) {
  const [asTable, setAsTable] = useState(false);
  return (
    <figure className="flex h-full flex-col">
      <figcaption className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-board-ink">{title}</h3>
          {note && <p className="text-[13px] text-board-faint">{note}</p>}
        </div>
        {table && !isEmpty && (
          <button
            type="button"
            onClick={() => setAsTable((v) => !v)}
            className="shrink-0 rounded text-[13px] text-board-faint underline-offset-4 hover:text-board-ink hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-board-buff"
          >
            {asTable ? 'Show chart' : 'Show table'}
          </button>
        )}
      </figcaption>
      {isEmpty ? (
        <div className="flex flex-1 items-center justify-center">
          <EmptyNote>{emptyText || 'Nothing recorded for these filters.'}</EmptyNote>
        </div>
      ) : asTable ? (
        <div className="max-h-56 overflow-auto">
          <table className="w-full text-left text-[13px] tabular-nums text-board-soft">
            <thead>
              <tr className="border-b border-board-line">
                {table.columns.map((c, i) => (
                  <th key={c} scope="col" className={`py-1.5 pr-3 font-medium ${i ? 'text-right' : ''}`}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row, r) => (
                <tr key={r} className="border-b border-board-line/50">
                  {row.map((cell, i) => (
                    <td key={i} className={`py-1.5 pr-3 ${i ? 'text-right' : 'text-board-ink'}`}>
                      {cell ?? 'None'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        children
      )}
    </figure>
  );
}

export function Legend({ items }) {
  return (
    <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-board-soft">
      {items.map((s) => (
        <li key={s.key} className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-[2px]" style={{ background: s.color }} aria-hidden="true" />
          {s.label}
        </li>
      ))}
    </ul>
  );
}

function Tooltip({ x, width, title, rows }) {
  const onLeft = x > width / 2;
  return (
    <div
      className="pointer-events-none absolute top-0 z-10 min-w-[120px] rounded-md border border-board-line bg-board-ground px-3 py-2 text-[13px] shadow-lg"
      style={onLeft ? { right: width - x + 10 } : { left: x + 10 }}
    >
      <div className="mb-1 whitespace-nowrap text-board-faint">{title}</div>
      {rows.map((r) => (
        <div key={r.label} className="flex items-center gap-2 whitespace-nowrap">
          {r.color && <span className="h-0.5 w-3" style={{ background: r.color }} aria-hidden="true" />}
          <span className="font-semibold text-board-ink">{r.value}</span>
          <span className="text-board-soft">{r.label}</span>
        </div>
      ))}
    </div>
  );
}

/** Plot area with y ticks, sparse x labels, and pointer/arrow-key selection. */
function TimePlot({ buckets, height, min = 0, max, formatTick, label, tooltip, children }) {
  const [ref, width] = useWidth();
  const [active, setActive] = useState(null);
  const innerW = Math.max(0, width - PAD.left - PAD.right);
  const innerH = height - PAD.top - PAD.bottom;
  const band = buckets.length ? innerW / buckets.length : 0;
  const x = (i) => PAD.left + band * (i + 0.5);
  const y = (v) => PAD.top + innerH - ((v - min) / (max - min)) * innerH;
  const every = Math.max(1, Math.ceil(52 / Math.max(band, 1)));

  const pick = (e) => {
    const box = ref.current.getBoundingClientRect();
    const i = Math.floor((e.clientX - box.left - PAD.left) / band);
    setActive(i >= 0 && i < buckets.length ? i : null);
  };
  const step = (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const delta = e.key === 'ArrowRight' ? 1 : -1;
    setActive((i) => (i == null ? buckets.length - 1 : Math.min(buckets.length - 1, Math.max(0, i + delta))));
  };

  return (
    <div ref={ref} className="relative" style={{ height }}>
      {width > 0 && (
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={`${label}. Use the left and right arrow keys to read values.`}
          tabIndex={0}
          onPointerMove={pick}
          onPointerLeave={() => setActive(null)}
          onKeyDown={step}
          onBlur={() => setActive(null)}
          className="block rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-board-buff"
        >
          {[0, 0.5, 1].map((f) => [f, min + (max - min) * f]).map(([f, v]) => (
            <Fragment key={f}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(v)} y2={y(v)} stroke={f === 0 ? AXIS : GRID} />
              <text x={PAD.left - 8} y={y(v) + 4} textAnchor="end" fontSize="12" fill={TICK} className="tabular-nums">
                {formatTick ? formatTick(v) : v.toLocaleString()}
              </text>
            </Fragment>
          ))}
          {buckets.map((b, i) =>
            (buckets.length - 1 - i) % every === 0 ? (
              <text key={i} x={x(i)} y={height - 6} textAnchor="middle" fontSize="12" fill={TICK}>
                {b.label}
              </text>
            ) : null
          )}
          {children({ x, y, band, active })}
        </svg>
      )}
      {active != null && <Tooltip x={x(active)} width={width} title={buckets[active].title} rows={tooltip(active)} />}
    </div>
  );
}

function topRounded(x, y, w, h) {
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

/** Counts over time. `series`: [{ key, label, color, values }], stacked in order. */
export function ColumnChart({ title, note, buckets, series, height = 190, emptyText }) {
  const totals = buckets.map((_, i) => series.reduce((sum, s) => sum + s.values[i], 0));
  const max = niceMax(Math.max(0, ...totals));
  return (
    <Chart
      title={title}
      note={note}
      isEmpty={!totals.some(Boolean)}
      emptyText={emptyText}
      table={{ columns: ['Period', ...series.map((s) => s.label)], rows: buckets.map((b, i) => [b.title, ...series.map((s) => s.values[i])]) }}
    >
      <TimePlot
        buckets={buckets}
        height={height}
        max={max}
        label={title}
        tooltip={(i) => series.map((s) => ({ label: s.label, value: s.values[i].toLocaleString(), color: s.color }))}
      >
        {({ x, y, band, active }) => {
          const w = Math.min(24, Math.max(3, band * 0.62));
          return buckets.map((_, i) => {
            let base = 0;
            const last = series.reduce((found, s, n) => (s.values[i] > 0 ? n : found), -1);
            return (
              <g key={i} opacity={active == null || active === i ? 1 : 0.55}>
                {series.map((s, n) => {
                  const v = s.values[i];
                  if (!v) return null;
                  const top = y(base + v);
                  const full = y(base) - top;
                  const gap = base > 0 ? 2 : 0;
                  const h = Math.max(1, full - gap);
                  base += v;
                  return n === last ? (
                    <path key={s.key} d={topRounded(x(i) - w / 2, top, w, h)} fill={s.color} />
                  ) : (
                    <rect key={s.key} x={x(i) - w / 2} y={top} width={w} height={h} fill={s.color} />
                  );
                })}
              </g>
            );
          });
        }}
      </TimePlot>
      {series.length > 1 && <Legend items={series} />}
    </Chart>
  );
}

/** One measure over time. Null values leave a gap that the line bridges. `min` lifts the axis for measures, like ratings, that never go near zero. */
export function LineChart({ title, note, buckets, values, unit = '', min = 0, max: fixedMax, color = '#78a94a', height = 190, emptyText, seriesLabel }) {
  const known = values.filter((v) => v != null);
  const max = fixedMax || niceMax(Math.max(0, ...known));
  const show = (v) => `${Number.isInteger(v) ? v.toLocaleString() : v.toFixed(1)}${unit}`;
  const lastIndex = values.reduce((found, v, i) => (v != null ? i : found), -1);
  return (
    <Chart
      title={title}
      note={note}
      isEmpty={!known.some((v) => v > 0)}
      emptyText={emptyText}
      table={{ columns: ['Period', seriesLabel], rows: buckets.map((b, i) => [b.title, values[i] == null ? null : show(values[i])]) }}
    >
      <TimePlot
        buckets={buckets}
        height={height}
        min={min}
        max={max}
        label={title}
        formatTick={(v) => `${Math.round(v).toLocaleString()}${unit}`}
        tooltip={(i) => [{ label: seriesLabel, value: values[i] == null ? 'No data' : show(values[i]), color }]}
      >
        {({ x, y, active }) => {
          const points = values.map((v, i) => (v == null ? null : [x(i), y(v)])).filter(Boolean);
          return (
            <>
              {active != null && <line x1={x(active)} x2={x(active)} y1={PAD.top} y2={height - PAD.bottom} stroke={AXIS} />}
              <polyline points={points.map((p) => p.join(',')).join(' ')} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
              {values.map((v, i) =>
                v != null && (i === lastIndex || i === active || points.length <= 3) ? (
                  <circle key={i} cx={x(i)} cy={y(v)} r="5" fill={color} stroke={SURFACE} strokeWidth="2" />
                ) : null
              )}
              {lastIndex >= 0 && active == null && (
                <text x={x(lastIndex)} y={Math.max(11, y(values[lastIndex]) - 10)} textAnchor="end" fontSize="13" fontWeight="600" fill="#eceadb">
                  {show(values[lastIndex])}
                </text>
              )}
            </>
          );
        }}
      </TimePlot>
    </Chart>
  );
}

/** Ranked or ordered categories. Rows become filter buttons with `onSelect`. */
export function BarList({ title, note, items, onSelect, selected, emptyText, formatValue = (v) => v.toLocaleString(), max: fixedMax, valueLabel = 'Count' }) {
  const max = fixedMax || Math.max(1, ...items.map((i) => i.value));
  return (
    <Chart
      title={title}
      note={note}
      isEmpty={!items.some((i) => i.value > 0)}
      emptyText={emptyText}
      table={{ columns: ['Name', valueLabel], rows: items.map((i) => [i.label, formatValue(i.value)]) }}
    >
      <ul className="space-y-1">
        {items.map((item) => {
          const body = (
            <>
              <span className="truncate text-left text-board-soft" title={item.label}>
                {item.label}
              </span>
              <span className="flex items-center gap-2">
                <span
                  className="h-3.5 rounded-r bg-board-mark"
                  style={{ width: `${(item.value / max) * 82}%`, minWidth: item.value ? 2 : 0 }}
                  aria-hidden="true"
                />
                <span className="tabular-nums text-board-ink">{formatValue(item.value)}</span>
              </span>
            </>
          );
          const layout = 'grid w-full grid-cols-[minmax(84px,38%)_1fr] items-center gap-3 rounded px-1.5 py-1 text-[13px]';
          return (
            <li key={item.key ?? item.label} title={item.hint}>
              {onSelect ? (
                <button
                  type="button"
                  aria-pressed={selected === item.key}
                  onClick={() => onSelect(selected === item.key ? null : item.key)}
                  className={`${layout} hover:bg-board-raised focus:outline-none focus-visible:ring-2 focus-visible:ring-board-buff ${selected === item.key ? 'bg-board-raised' : ''}`}
                >
                  {body}
                </button>
              ) : (
                <div className={layout}>{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </Chart>
  );
}

/** One whole split into parts, with a legend that doubles as a filter. */
export function SplitBar({ title, note, segments, onSelect, selected, emptyText }) {
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const share = (v) => `${Math.round((v / total) * 100)}%`;
  return (
    <Chart title={title} note={note} isEmpty={!total} emptyText={emptyText}>
      <div className="flex h-3 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={segments.map((s) => `${s.label} ${s.value}`).join(', ')}>
        {segments
          .filter((s) => s.value > 0)
          .map((s) => (
            <div key={s.key} title={`${s.label}: ${s.value} (${share(s.value)})`} style={{ flexGrow: s.value, flexBasis: 0, background: s.color }} />
          ))}
      </div>
      <ul className="mt-3 space-y-0.5 text-sm">
        {segments.map((s) => {
          const body = (
            <>
              <span className="flex items-center gap-2 text-board-soft">
                <span className="h-2.5 w-2.5 rounded-[2px]" style={{ background: s.color }} aria-hidden="true" />
                {s.label}
              </span>
              <span className="tabular-nums">
                <span className="font-semibold text-board-ink">{s.value.toLocaleString()}</span>
                <span className="ml-2 inline-block w-10 text-right text-board-faint">{share(s.value)}</span>
              </span>
            </>
          );
          const layout = 'flex w-full items-center justify-between rounded px-1.5 py-1';
          return (
            <li key={s.key}>
              {onSelect ? (
                <button
                  type="button"
                  aria-pressed={selected === s.key}
                  onClick={() => onSelect(selected === s.key ? null : s.key)}
                  className={`${layout} hover:bg-board-raised focus:outline-none focus-visible:ring-2 focus-visible:ring-board-buff ${selected === s.key ? 'bg-board-raised' : ''}`}
                >
                  {body}
                </button>
              ) : (
                <div className={layout}>{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </Chart>
  );
}

const SQUARES = [
  { background: '#4a6633', color: '#eceadb' },
  { background: '#61893d', color: '#10140c' },
  { background: '#81b64c', color: '#10140c' },
  { background: '#b3d68a', color: '#10140c' },
];

/**
 * Tournament-style crosstable: one row per subject, one square per period.
 * Empty squares keep the board's checker pattern; busier squares are lighter.
 * `scale="row"` shades each row against its own peak, for rows with unlike units.
 */
export function Crosstable({ rows, buckets, scale = 'all', subject, unit, totalLabel = 'Total' }) {
  const overall = Math.max(4, ...rows.flatMap((r) => r.values));
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full border-separate border-spacing-0 text-[13px] tabular-nums">
        <thead>
          <tr>
            <th scope="col" className="sticky left-0 z-[1] bg-board-panel pb-2 pr-4 text-left font-medium text-board-faint">
              {subject}
            </th>
            {buckets.map((b, i) => (
              <th key={i} scope="col" title={b.title} className="min-w-[34px] whitespace-nowrap px-0.5 pb-2 text-center font-medium text-board-faint">
                {buckets.length > 14 && (buckets.length - 1 - i) % 5 !== 0 ? <span className="sr-only">{b.label}</span> : b.label}
              </th>
            ))}
            <th scope="col" className="pb-2 pl-4 text-right font-medium text-board-faint">
              {totalLabel}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => {
            // At least 4, so a row with a single event does not look busy.
            const peak = scale === 'row' ? Math.max(4, ...row.values) : overall;
            return (
              <tr key={row.key}>
                <th scope="row" className="sticky left-0 z-[1] max-w-[190px] truncate bg-board-panel pr-4 text-left font-normal text-board-ink">
                  {row.onClick ? (
                    <button type="button" onClick={row.onClick} className="max-w-full truncate rounded underline-offset-4 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-board-buff">
                      {row.label}
                    </button>
                  ) : (
                    row.label
                  )}
                </th>
                {row.values.map((v, i) => {
                  const square = v
                    ? SQUARES[Math.min(3, Math.ceil((v / peak) * 4) - 1)]
                    : { background: (r + i) % 2 ? '#262c30' : '#1b2022' };
                  return (
                    <td key={i} style={square} title={`${row.label}, ${buckets[i].title}: ${v} ${unit || ''}`.trim()} className="h-9 text-center">
                      {v ? v.toLocaleString() : <span className="sr-only">0</span>}
                    </td>
                  );
                })}
                <td className="pl-4 text-right font-semibold text-board-ink">{row.values.reduce((a, b) => a + b, 0).toLocaleString()}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Compact win/draw/loss bar for table rows. */
export function RecordBar({ record, colors }) {
  if (!record.total) return <span className="text-board-faint">No games</span>;
  const text = `${record.win} won, ${record.draw} drawn, ${record.loss} lost`;
  return (
    <div className="flex items-center gap-2.5" title={text}>
      <div className="flex h-1.5 w-20 gap-px overflow-hidden rounded-full" role="img" aria-label={text}>
        {['win', 'draw', 'loss'].map((k) => (record[k] ? <div key={k} style={{ flexGrow: record[k], flexBasis: 0, background: colors[k] }} /> : null))}
      </div>
      <span className="whitespace-nowrap tabular-nums text-board-soft">
        {record.win}/{record.draw}/{record.loss}
      </span>
    </div>
  );
}
