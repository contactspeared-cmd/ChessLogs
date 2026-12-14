export default function StatCard({ title, value, subtitle, icon: Icon, color = 'emerald' }) {
  const colorMap = {
    emerald: 'text-[var(--primary)] bg-[var(--subtle)] border-[var(--border)]',
    blue: 'text-sky-600 dark:text-sky-400 bg-sky-500/10 border-sky-500/25',
    amber: 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/25',
    purple: 'text-violet-600 dark:text-violet-400 bg-violet-500/10 border-violet-500/25',
    cyan: 'text-teal-600 dark:text-teal-400 bg-teal-500/10 border-teal-500/25',
  };

  return (
    <div className="card card-body transition-colors hover:border-[var(--primary)]">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--secondary)]">{title}</p>
        {Icon && (
          <div className={`tile border ${colorMap[color] || colorMap.emerald}`}>
            <Icon className="w-5 h-5" />
          </div>
        )}
      </div>
      <div className="mt-2 flex items-baseline gap-2">
        <span className="text-2xl font-bold tracking-tight text-[var(--text)]">{value}</span>
      </div>
      {subtitle && <p className="mt-1 text-xs text-[var(--secondary)]">{subtitle}</p>}
    </div>
  );
}
