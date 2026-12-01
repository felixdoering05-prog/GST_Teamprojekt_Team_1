import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';

const TONE_BG = {
  default: 'bg-slate-100 text-slate-600',
  primary: 'bg-cyan-50 text-cyan-700',
  ok: 'bg-emerald-50 text-emerald-700',
  warn: 'bg-amber-50 text-amber-700',
  crit: 'bg-red-50 text-red-700',
};

export default function StatCard({ label, value, unit, hint, icon: Icon, tone = 'default', to, onClick, pressed }) {
  const action = Boolean(to || onClick);
  const Card = to ? Link : onClick ? 'button' : 'div';
  const actionProps = to ? { to } : onClick ? { type: 'button', onClick, 'aria-pressed': pressed } : {};

  return (
    <Card
      className={cn(
        'surface dashboard-stat-card flex h-full min-w-0 flex-col p-4 sm:p-5',
        action && 'w-full text-left hover:ring-1 hover:ring-primary/45 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
        pressed && 'ring-1 ring-primary/60',
      )}
      {...actionProps}
    >
      <span className="flex items-start justify-between gap-3">
        <span className="min-w-0 text-xs font-medium leading-relaxed text-muted-foreground">{label}</span>
        {Icon ? (
          <span className={cn('grid h-8 w-8 shrink-0 place-items-center rounded-lg', TONE_BG[tone] || TONE_BG.default)}>
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
        ) : null}
      </span>
      <span className="mb-3 mt-4 flex flex-wrap items-baseline gap-1.5">
        <span className="tabular text-2xl font-semibold tracking-tight leading-none text-foreground sm:text-[28px]">{value}</span>
        {unit ? <span className="text-sm text-muted-foreground">{unit}</span> : null}
      </span>
      {(hint || action) && <span className="mt-auto flex min-h-4 items-end gap-2 text-xs leading-relaxed text-muted-foreground">
        {hint && <span className="min-w-0">{hint}</span>}
        {action && <ChevronRight className="ml-auto h-4 w-4 shrink-0 text-primary" aria-hidden="true" />}
      </span>}
    </Card>
  );
}
