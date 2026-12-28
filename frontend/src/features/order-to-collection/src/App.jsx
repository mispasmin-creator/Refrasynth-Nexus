import React from 'react';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { navConfig } from './config/navigation';
import { getFirstAllowedPath } from './utils/permissions';
import ProtectedRoute from './components/common/ProtectedRoute';
import RequirePagePermission from './components/common/RequirePagePermission';
import AppLayout from './components/layout/AppLayout';

// Lands the user on the first page their Page Permissions actually allow,
// instead of a hardcoded route they may not have access to.
function DefaultRedirect() {
  const { user } = useAuth();
  const target = getFirstAllowedPath(user, navConfig) || '/dashboard';
  return <Navigate to={target} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <HashRouter>
        <Routes>
          {/* Protected Application Routes (Driven by navConfig) */}
          <Route element={<ProtectedRoute />}>
            <Route element={<AppLayout />}>
              {/* Default redirect to the user's first permitted page */}
              <Route path="/" element={<DefaultRedirect />} />

              {/* Dynamically register all pages defined in navConfig, each
                  gated by the logged-in user's Page Permissions */}
              {navConfig.map((item) => {
                const Component = item.component;
                return (
                  <Route
                    key={item.id}
                    path={item.path}
                    element={
                      <RequirePagePermission label={item.label}>
                        <Component />
                      </RequirePagePermission>
                    }
                  />
                );
              })}
            </Route>
          </Route>

          {/* Catch-all fallback */}
          <Route path="*" element={<DefaultRedirect />} />
        </Routes>
      </HashRouter>
    </AuthProvider>
  );
}
