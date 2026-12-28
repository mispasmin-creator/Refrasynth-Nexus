import React from 'react';
import { Check } from 'lucide-react';
import { LifecycleStage } from '../types';

interface WorkflowStepTrackerProps {
  currentStage: LifecycleStage;
  className?: string;
}

const STAGES: { stage: LifecycleStage; label: string }[] = [
  { stage: 'Indent', label: 'Indent' },
  { stage: 'Approved', label: 'Approved' },
  { stage: 'PO raised', label: 'PO' },
  { stage: 'In transit', label: 'Lifting' },
  { stage: 'Received', label: 'Receipt' },
  { stage: 'Quality check', label: 'Lab Test' },
  { stage: 'Posted to Tally', label: 'Tally' },
];

export const WorkflowStepTracker: React.FC<WorkflowStepTrackerProps> = ({ currentStage, className = '' }) => {
  const currentIndex = STAGES.findIndex((s) => s.stage === currentStage);
  const activeIdx = currentIndex !== -1 ? currentIndex : 0;

  return (
    <div className={`w-full py-2 ${className}`}>
      <div className="flex items-center justify-between relative">
        {/* Background connector line */}
        <div className="absolute top-3.5 left-4 right-4 h-0.5 bg-slate-200 z-0" />
        {/* Active colored line */}
        <div
          className="absolute top-3.5 left-4 h-0.5 bg-indigo-600 transition-all duration-300 z-0"
          style={{
            width: activeIdx === 0 ? '0%' : `${(activeIdx / (STAGES.length - 1)) * 100}%`,
          }}
        />

        {STAGES.map((step, idx) => {
          const isDone = idx < activeIdx;
          const isCurrent = idx === activeIdx;

          return (
            <div key={step.stage} className="relative z-10 flex flex-col items-center group">
              <div
                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                  isDone
                    ? 'bg-emerald-600 text-white shadow-2xs'
                    : isCurrent
                    ? 'bg-indigo-600 text-white ring-4 ring-indigo-100 shadow-sm shadow-indigo-200'
                    : 'bg-white border-2 border-slate-200 text-slate-400'
                }`}
              >
                {isDone ? <Check className="w-3.5 h-3.5" /> : <span>{idx + 1}</span>}
              </div>
              <span
                className={`text-[11px] mt-1.5 font-medium whitespace-nowrap ${
                  isCurrent
                    ? 'text-indigo-600 font-bold'
                    : isDone
                    ? 'text-slate-700'
                    : 'text-slate-400'
                }`}
              >
                {step.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
