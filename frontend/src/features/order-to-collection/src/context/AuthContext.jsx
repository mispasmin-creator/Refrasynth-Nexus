import React, { createContext, useContext, useState, useEffect } from 'react';
import { api } from '../services/api';
import { logoutWorkspace, requestWorkspaceSignIn } from '../../../../workspace/shared/workspace-auth.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const syncPermissions = () => {
      const current=window.workspaceUser;
      setUser(current ? {...current} : null);
      setLoading(false);
      if (!current) requestWorkspaceSignIn();
    };
    syncPermissions();
    window.addEventListener('workspace:permissions-updated', syncPermissions);
    return () => window.removeEventListener('workspace:permissions-updated', syncPermissions);
  }, []);

  return (
    <AuthContext.Provider value={{ user, logout: logoutWorkspace, loading, isMockMode: api.isMockMode }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
