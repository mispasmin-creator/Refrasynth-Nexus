import React from 'react';
import { DelayStatus } from '../types';

interface StatusPillProps {
  status: DelayStatus | 'pass' | 'fail' | 'approved' | 'rejected' | 'open' | 'active' | 'completed' | string;
  label?: string;
  className?: string;
  variant?: 'pill' | 'plain';
}

export const StatusPill: React.FC<StatusPillProps> = ({ status, label, className = '', variant = 'pill' }) => {
  const norm = (status || '').toLowerCase().trim();

  let colorClass = 'bg-[var(--surface-2)] text-[var(--text-2)] border-[var(--border)]';
  let dotColor = 'bg-[var(--text-3)]';

  if (
    norm === 'on_time' ||
    norm === 'on time' ||
    norm === 'pass' ||
    norm === 'approved' ||
    norm === 'completed' ||
    norm === 'success' ||
    norm === 'done' ||
    norm === 'good' ||
    norm === 'yes'
  ) {
    colorClass = 'bg-[var(--green-soft)] text-[var(--green-ink)] border-[var(--green)]';
    dotColor = 'bg-[var(--green)]';
  } else if (
    norm === 'pending' ||
    norm === 'open' ||
    norm === 'active' ||
    norm === 'under testing' ||
    norm === 'warning' ||
    norm === 'awaiting action'
  ) {
    colorClass = 'bg-[var(--amber-soft)] text-[var(--amber-ink)] border-[var(--amber)]';
    dotColor = 'bg-[var(--amber)]';
  } else if (
    norm === 'in transit' ||
    norm === 'in_transit' ||
    norm === 'transit' ||
    norm === 'info'
  ) {
    colorClass = 'bg-[var(--blue-soft)] text-[var(--blue-ink)] border-[var(--blue)]';
    dotColor = 'bg-[var(--blue)]';
  } else if (
    norm === 'delayed' ||
    norm === 'fail' ||
    norm === 'rejected' ||
    norm === 'error' ||
    norm === 'danger' ||
    norm === 'delete' ||
    norm === 'bad' ||
    norm === 'shortage' ||
    norm === 'overdue' ||
    norm === 'no'
  ) {
    colorClass = 'bg-[var(--red-soft)] text-[var(--red-ink)] border-[var(--red)]';
    dotColor = 'bg-[var(--red)]';
  } else if (
    norm === 'partially lifted' ||
    norm === 'received' ||
    norm === 'verified' ||
    norm === 'inspected'
  ) {
    colorClass = 'bg-[var(--sky-soft)] text-[var(--sky-ink)] border-[var(--sky)]';
    dotColor = 'bg-[var(--sky)]';
  } else if (
    norm === 'po raised' ||
    norm === 'posted to tally' ||
    norm === 'tally ok' ||
    norm === 'regular'
  ) {
    colorClass = 'bg-[var(--accent-soft)] text-[var(--accent-ink)] border-[var(--accent)]';
    dotColor = 'bg-[var(--accent)]';
  }

  const displayLabel =
    label ||
    (norm === 'on_time'
      ? 'On Time'
      : norm === 'delayed'
      ? 'Delayed'
      : norm === 'pending'
      ? 'Pending'
      : status);

  if (variant === 'plain') {
    return (
      <span className={`text-[var(--amber-ink)] font-medium text-[11px] ${className}`}>
        {displayLabel}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${colorClass} ${className}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
      <span>{displayLabel}</span>
    </span>
  );
};
