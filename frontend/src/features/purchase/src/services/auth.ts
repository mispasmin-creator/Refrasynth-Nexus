export interface AuthUser {
  id: string;
  name: string;
  username: string;
  role: string;
  pageAccess: string;
  permissions: string[];
}

export const AUTH_EXPIRED_EVENT = 'refra:auth-expired';

export function getStoredUser(): AuthUser | null { return (window as any).workspaceUser || null }

export { requestWorkspaceSignIn, logoutWorkspace } from '../../../../workspace/shared/workspace-auth.js';

// The bridge supplies the authenticated transport. Never start a second login
// or attach legacy module tokens to workspace requests.
export function installAuthFetch(): void {
  const original = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.pathname : input.url;
    const isApi = url.startsWith('/api/');
    if (!isApi) return original(input, init);
    const response = await original(input, init);
    if (response.status === 401) window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
    return response;
  };
}
