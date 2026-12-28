import { Toaster } from '@/components/ui/sonner';
import type { UserPermissions } from '@/types/sheets';
import React, { createContext, useContext, useEffect, useState } from 'react';
import { logoutWorkspace, requestWorkspaceSignIn } from '../../../../workspace/shared/workspace-auth.js';

interface AuthState {
    loggedIn: boolean;
    logout: () => void;
    loading: boolean;
    user: UserPermissions;
}

const AuthContext = createContext<AuthState | null>(null);

export function canStoreAct(tab: string, permission: 'write' | 'approve' = 'write') {
    return (window as Window & {
        canStoreAct?: (tab: string, permission: 'write' | 'approve') => boolean;
    }).canStoreAct?.(tab, permission) ?? false;
}

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
    const [loggedIn, setLoggedIn] = useState(false);
    const [userPermissions, setUserPermissions] = useState<UserPermissions | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const syncPermissions = () => {
            const current=(window as any).workspaceUser;
            setUserPermissions(current ? {...current} : null);
            setLoggedIn(Boolean(current)); setLoading(false);
            if (!current) requestWorkspaceSignIn();
        };
        syncPermissions();
        window.addEventListener('workspace:permissions-updated', syncPermissions);
        return () => window.removeEventListener('workspace:permissions-updated', syncPermissions);
    }, []);

    // Create a default user object to prevent undefined errors
    const defaultUser: UserPermissions = userPermissions || {} as UserPermissions;

    return (
        <AuthContext.Provider value={{
            loggedIn,
            logout: logoutWorkspace,
            user: defaultUser,
            loading
        }}>
            {children}
            <Toaster expand richColors theme="light" closeButton />
        </AuthContext.Provider>
    );
};

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};
