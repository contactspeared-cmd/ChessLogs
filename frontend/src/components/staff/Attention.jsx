/** Work waiting on the reader: { count, one, many, wait, onClick }. Empty lines are left out. */
export default function Attention({ items }) {
  const waiting = items.filter((i) => i.count > 0);
  if (!waiting.length) {
    return <p className="rounded-lg border border-board-line bg-board-panel px-5 py-4 text-board-soft">Nothing is waiting on you.</p>;
  }
  return (
    <ul className="divide-y divide-board-line rounded-lg border border-board-line bg-board-panel">
      {waiting.map((item) => (
        <li key={item.many}>
          <button
            type="button"
            onClick={item.onClick}
            className="flex w-full items-center gap-4 px-5 py-3 text-left hover:bg-board-raised focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-board-buff"
          >
            <span className="flex h-9 min-w-9 items-center justify-center rounded bg-board-buff px-2 text-lg font-semibold tabular-nums text-[#1c1a10]">{item.count}</span>
            <span className="flex-1 text-[15px] text-board-ink">{item.count === 1 ? item.one : item.many}</span>
            {item.wait > 0 && <span className="text-sm text-board-faint">Longest wait {item.wait === 1 ? '1 day' : `${item.wait} days`}</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}
