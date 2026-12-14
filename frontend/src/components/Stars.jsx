import { Star } from 'lucide-react';

/** "4.3 from 12 ratings", with the stars drawn to the nearest half. */
export function StarRating({ average, count, className = '' }) {
  if (!count) return <span className={`text-sm text-board-faint ${className}`}>No ratings yet</span>;
  const fill = (Math.round(average * 2) / 2 / 5) * 100;
  const row = (style) => (
    <span className="flex">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} className={`h-4 w-4 shrink-0 ${style}`} />
      ))}
    </span>
  );
  return (
    <span className={`inline-flex items-center gap-2 text-sm ${className}`}>
      <span className="relative inline-block" aria-hidden="true">
        {row('text-board-edge')}
        <span className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: `${fill}%` }}>
          {row('fill-board-buff text-board-buff')}
        </span>
      </span>
      <span>
        <span className="font-semibold text-board-ink">{average.toFixed(1)}</span>
        <span className="sr-only"> out of 5</span>{' '}
        <span className="text-board-faint">
          from {count} {count === 1 ? 'rating' : 'ratings'}
        </span>
      </span>
    </span>
  );
}

/** Five radio buttons drawn as stars. */
export function StarInput({ value, onChange }) {
  return (
    <fieldset>
      <legend className="mb-1 text-sm text-board-soft">Your rating</legend>
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className="cursor-pointer rounded p-1 focus-within:ring-2 focus-within:ring-board-buff">
            <input type="radio" name="stars" value={n} checked={value === n} onChange={() => onChange(n)} className="sr-only" />
            <Star className={`h-7 w-7 ${n <= value ? 'fill-board-buff text-board-buff' : 'text-board-edge'}`} aria-hidden="true" />
            <span className="sr-only">
              {n} {n === 1 ? 'star' : 'stars'}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
