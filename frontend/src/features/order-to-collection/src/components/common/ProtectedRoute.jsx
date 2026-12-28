import React from 'react';
import { Outlet } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export default function ProtectedRoute() {
  const { user, loading } = useAuth();

  if (loading || !user) {
    return (
      <div className="loading-layout" role="status" aria-label="Loading workspace session" />
    );
  }

  return <Outlet />;
}
