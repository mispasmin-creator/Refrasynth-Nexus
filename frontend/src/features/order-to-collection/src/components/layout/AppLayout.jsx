import React from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';
import Navbar from './Navbar';
import { inWorkspace } from '../../services/workspaceData';

export default function AppLayout() {
  return (
    <div className="h-screen flex bg-slate-50 text-slate-800 antialiased overflow-hidden">
      {/* Fixed Sidebar */}
      {!inWorkspace && <Sidebar />}

      {/* Main Content Viewport */}
      <div className="flex-1 flex flex-col min-w-0 h-full min-h-0">
        <Navbar />
        <main className="flex-1 min-h-0 p-3 sm:p-6 md:p-8 overflow-hidden w-full flex flex-col">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
