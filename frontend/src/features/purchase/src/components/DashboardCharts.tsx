import React from 'react';
import { AlertTriangle, CheckCircle2, Clock } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

// One accent hue for magnitude (the app accent), recessive gray for chrome.
const ACCENT = 'var(--accent)';
const ACCENT_SOFT = 'color-mix(in srgb, var(--accent) 25%, var(--surface))';
const GRID = 'var(--border)';
const MUTED = 'var(--text-2)';

// Status colors always travel with an icon + label, never color alone.
export const STATUS = {
  on_time: { label: 'On time', color: '#10b981', ink: '#ffffff', Icon: CheckCircle2 },
  pending: { label: 'In progress', color: '#f59e0b', ink: '#1c1b3a', Icon: Clock },
  delayed: { label: 'Delayed', color: '#ef4444', ink: '#ffffff', Icon: AlertTriangle },
} as const;

type StatusKey = keyof typeof STATUS;

interface TipProps {
  active?: boolean;
  payload?: Array<{ payload: any }>;
  render: (row: any) => React.ReactNode;
}

const ChartTooltip: React.FC<TipProps> = ({ active, payload, render }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg">
      {render(payload[0].payload)}
    </div>
  );
};

/* ---------- Pipeline: ranked-by-stage horizontal bars ---------- */

export interface StageBar {
  stage: string;
  count: number;
  delayed: number;
}

export const PipelineBars: React.FC<{ data: StageBar[] }> = ({ data }) => {
  const max = Math.max(1, ...data.map((d) => d.count));
  return (
    <div className="h-48 min-w-0" role="img" aria-label="Items in each lifecycle stage">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 30, bottom: 0, left: 0 }} barCategoryGap={6}>
          <CartesianGrid horizontal={false} stroke={GRID} />
          <XAxis type="number" hide domain={[0, max]} />
          <YAxis
            type="category"
            dataKey="stage"
            width={102}
            axisLine={false}
            tickLine={false}
            tick={{ fill: MUTED, fontSize: 11, fontWeight: 600 }}
          />
          <Tooltip
            cursor={{ fill: 'rgba(91,77,224,0.06)' }}
            content={
              <ChartTooltip
                render={(row: StageBar) => (
                  <>
                    <div className="font-bold text-slate-800">{row.stage}</div>
                    <div className="mt-1 text-slate-600">{row.count} items in this stage</div>
                    {row.delayed > 0 && <div className="text-rose-600 font-semibold">{row.delayed} delayed</div>}
                  </>
                )}
              />
            }
          />
          <Bar dataKey="count" radius={[0, 4, 4, 0]} maxBarSize={22} minPointSize={3}>
            {data.map((row) => (
              <Cell key={row.stage} fill={ACCENT} />
            ))}
            <LabelList dataKey="count" position="right" fill="#1c1b3a" fontSize={12} fontWeight={700} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

/* ---------- Weekly inbound lifts: columns, latest week emphasised ---------- */

export interface WeekBar {
  label: string;
  qty: number;
  lifts: number;
}

export const WeeklyLifts: React.FC<{ data: WeekBar[]; unit?: string }> = ({ data, unit = 'MT' }) => (
  <div className="h-48 min-w-0" role="img" aria-label="Quantity lifted per week">
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 20, right: 4, bottom: 0, left: -12 }} barCategoryGap={14}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="label" axisLine={{ stroke: '#d3d7ec' }} tickLine={false} tick={{ fill: MUTED, fontSize: 11 }} />
        <YAxis axisLine={false} tickLine={false} tick={{ fill: MUTED, fontSize: 11 }} width={44} allowDecimals={false} />
        <Tooltip
          cursor={{ fill: 'rgba(91,77,224,0.06)' }}
          content={
            <ChartTooltip
              render={(row: WeekBar) => (
                <>
                  <div className="font-bold text-slate-800">Week of {row.label}</div>
                  <div className="mt-1 text-slate-600">{row.qty.toLocaleString('en-IN')} {unit} lifted</div>
                  <div className="text-slate-500">{row.lifts} {row.lifts === 1 ? 'lift' : 'lifts'}</div>
                </>
              )}
            />
          }
        />
        <Bar dataKey="qty" radius={[4, 4, 0, 0]} maxBarSize={34}>
          {data.map((row, index) => (
            <Cell key={row.label} fill={index === data.length - 1 ? ACCENT : ACCENT_SOFT} />
          ))}
          <LabelList
            dataKey="qty"
            position="top"
            fill="#1c1b3a"
            fontSize={11}
            fontWeight={700}
            formatter={(value: unknown) => (Number(value) > 0 ? Math.round(Number(value)) : '')}
          />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  </div>
);

/* ---------- SLA health: tall segmented bar + names-only legend ---------- */

export const SlaSplit: React.FC<{ counts: Record<StatusKey, number> }> = ({ counts }) => {
  const order: StatusKey[] = ['on_time', 'pending', 'delayed'];
  const total = order.reduce((sum, key) => sum + counts[key], 0);

  if (total === 0) {
    return <div className="flex h-16 items-center justify-center text-xs text-slate-500">No lifecycle items yet</div>;
  }

  return (
    <div>
      <div className="flex h-8 w-full gap-0.5 overflow-hidden rounded-lg" role="img"
        aria-label={order.map((key) => `${STATUS[key].label} ${counts[key]}`).join(', ')}>
        {order.filter((key) => counts[key] > 0).map((key) => {
          const share = (counts[key] / total) * 100;
          const { color, ink } = STATUS[key];
          return (
            <div key={key} title={`${STATUS[key].label}: ${counts[key]} (${Math.round(share)}%)`}
              className="flex items-center justify-center text-sm font-extrabold transition-opacity hover:opacity-90"
              style={{ width: `${share}%`, background: color, color: ink }}>
              {share >= 9 ? counts[key] : ''}
            </div>
          );
        })}
      </div>

      <ul className="mt-2 space-y-1.5">
        {order.map((key) => {
          const { label, color, Icon } = STATUS[key];
          const share = Math.round((counts[key] / total) * 100);
          return (
            <li key={key} className="flex items-center gap-2.5 text-xs">
              <span className="h-3 w-3 shrink-0 rounded-[4px]" style={{ background: color }} aria-hidden="true" />
              <Icon className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
              <span className="font-semibold text-slate-700">{label}</span>
              <span className="ml-auto font-mono font-bold text-slate-900">{counts[key]}</span>
              <span className="w-10 text-right text-slate-400">{share}%</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
};
