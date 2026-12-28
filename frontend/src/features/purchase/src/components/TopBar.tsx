import React from 'react';
import { purchaseLogoUrl } from '../utils/branding';

export const TopBar: React.FC = () => {
  return (
    <header
      id="app-topbar"
      className="h-16 border-b border-slate-200 bg-white flex items-center px-6 sticky top-0 z-20 shrink-0 select-none shadow-2xs"
    >
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center shrink-0 shadow-2xs">
          <img src={purchaseLogoUrl} alt="Refrasynth Logo" className="w-5 h-5 object-contain" />
        </div>
        <h1 className="text-base sm:text-lg font-black text-slate-900 tracking-tight uppercase leading-none">
          REFRASYNTH
        </h1>
      </div>
    </header>
  );
};
