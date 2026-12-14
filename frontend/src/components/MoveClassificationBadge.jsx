import { CLASSIFICATIONS } from '../config/engine';

export default function MoveClassificationBadge({ classificationId, size = 'md' }) {
  if (!classificationId) return null;

  const key = classificationId.toUpperCase();
  const info = CLASSIFICATIONS[key] || CLASSIFICATIONS.BOOK;

  const sizeClasses = size === 'sm'
    ? 'px-2 py-0.5 text-[11px]'
    : 'px-2.5 py-1 text-xs font-semibold';

  return (
    <span
      className={`pill items-center gap-1.5 border ${sizeClasses}`}
      style={{
        backgroundColor: `${info.color}1a`,
        borderColor: `${info.color}55`,
        color: 'var(--text)',
      }}
      title={info.description}
    >
      <span className="font-mono font-bold" style={{ color: info.color }}>{info.symbol}</span>
      <span>{info.label}</span>
    </span>
  );
}
