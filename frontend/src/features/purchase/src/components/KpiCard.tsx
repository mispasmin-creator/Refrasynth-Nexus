import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';

interface KpiCardProps {
  title: string;
  value: string | number;
  unit?: string;
  note?: string;
  ticketColor?: 'emerald' | 'amber' | 'rose' | 'indigo' | 'teal' | 'slate' | 'olive' | 'rust';
  icon?: React.ReactNode;
  /** 0-100. Renders a thin meter under the value. */
  progress?: number;
  /** Makes the whole card a link to the page that owns this number. */
  to?: string;
}

const TONES: Record<string, { tile: string; bar: string; strip: string }> = {
  indigo: { tile: 'bg-indigo-50 text-indigo-600 ring-indigo-100', bar: 'bg-indigo-500', strip: 'bg-indigo-500' },
  emerald: { tile: 'bg-emerald-50 text-emerald-600 ring-emerald-100', bar: 'bg-emerald-500', strip: 'bg-emerald-500' },
  amber: { tile: 'bg-amber-50 text-amber-600 ring-amber-100', bar: 'bg-amber-500', strip: 'bg-amber-500' },
  rose: { tile: 'bg-rose-50 text-rose-600 ring-rose-100', bar: 'bg-rose-500', strip: 'bg-rose-500' },
  teal: { tile: 'bg-sky-50 text-sky-600 ring-sky-100', bar: 'bg-sky-500', strip: 'bg-sky-500' },
  slate: { tile: 'bg-slate-100 text-slate-600 ring-slate-200', bar: 'bg-slate-500', strip: 'bg-slate-400' },
};
const ALIASES: Record<string, string> = { olive: 'emerald', rust: 'rose' };

export const KpiCard: React.FC<KpiCardProps> = ({
  title,
  value,
  unit,
  note,
  ticketColor = 'indigo',
  icon,
  progress,
  to,
}) => {
  const tone = TONES[ALIASES[ticketColor] || ticketColor] || TONES.indigo;

  const body = (
    <>
      <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-[3px] ${tone.strip}`} />
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{title}</span>
        {icon && (
          <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1 ${tone.tile}`}>
            {icon}
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-baseline gap-1.5">
        <span className="min-w-0 wrap-anywhere text-2xl font-extrabold leading-tight tracking-tight text-slate-900">{value}</span>
        {unit && <span className="text-xs font-medium text-slate-500">{unit}</span>}
      </div>

      {typeof progress === 'number' && (
        <div
          className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100"
          role="progressbar"
          aria-valuenow={Math.round(progress)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`${title} progress`}
        >
          <div className={`h-full rounded-full ${tone.bar}`} style={{ width: `${Math.max(0, Math.min(100, progress))}%` }} />
        </div>
      )}

      {note && <div className={`mt-2.5 wrap-anywhere text-xs text-slate-500 ${to ? 'pr-5' : ''}`}>{note}</div>}

      {to && (
        <ArrowUpRight className="absolute bottom-3.5 right-3.5 h-4 w-4 text-slate-300 transition-colors group-hover:text-indigo-600" aria-hidden="true" />
      )}
    </>
  );

  const className =
    'group relative flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white p-3 pt-4 shadow-[var(--shadow-card)] transition-all hover:-translate-y-0.5 hover:border-slate-300';

  return to ? (
    <Link to={to} className={className}>{body}</Link>
  ) : (
    <div className={className}>{body}</div>
  );
};
