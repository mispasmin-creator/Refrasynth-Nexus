import React from 'react';

export function MismatchRemark({ value }: { value?: string }) {
  return <p className="min-w-[220px] max-w-[360px] whitespace-pre-wrap break-words text-xs text-slate-700">{value || '-'}</p>;
}
