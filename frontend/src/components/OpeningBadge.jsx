import { BookOpen } from 'lucide-react';
import { formatOpeningLabel, getOpeningNameByEco } from '../lib/openings';

export default function OpeningBadge({
  eco,
  opening,
  variation,
  name,
  size = 'md',
  className = '',
}) {
  const fallbackEcoName = eco ? getOpeningNameByEco(eco) : null;
  const resolvedOpening = opening && opening !== eco ? opening : (name && name !== eco ? name : fallbackEcoName);

  const label = formatOpeningLabel({
    eco,
    family: resolvedOpening,
    variation,
    name: resolvedOpening,
  });

  if (!label) return null;

  const sizing =
    size === 'sm'
      ? 'text-[11px] px-2 py-0.5 gap-1'
      : 'text-xs px-2.5 py-1 gap-1.5';

  return (
    <div
      className={`pill items-center max-w-full border border-[var(--border)] bg-[var(--subtle)] text-[var(--text)] font-medium ${sizing} ${className}`}
      title={label}
    >
      <BookOpen className={size === 'sm' ? 'w-3 h-3 shrink-0 text-[var(--primary)]' : 'w-3.5 h-3.5 shrink-0 text-[var(--primary)]'} />
      <span className="truncate">{label}</span>
    </div>
  );
}
