import React from 'react';
import { Clock3, type LucideIcon } from 'lucide-react';

interface PendingWorkflowPageProps {
  title: string;
  description: string;
  icon: LucideIcon;
}

export const PendingWorkflowPage: React.FC<PendingWorkflowPageProps> = ({
  title,
  description,
  icon: Icon,
}) => (
  <div className="h-full bg-slate-50 p-6">
    <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm shadow-indigo-200">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </div>
      <div>
        <h1 className="text-lg font-bold leading-tight text-slate-800">{title}</h1>
        <p className="text-xs font-medium text-slate-500">{description}</p>
      </div>
    </div>

    <section className="mt-4 flex min-h-64 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
      <div className="max-w-md">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600">
          <Clock3 className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2 className="mt-4 text-base font-bold text-slate-800">Workflow configuration pending</h2>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          This page is ready in the application. Forms and business logic will be added after the
          workflow is finalized.
        </p>
      </div>
    </section>
  </div>
);
