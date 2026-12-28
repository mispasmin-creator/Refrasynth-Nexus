export interface AuthUser {
  id: string;
  name: string;
  username: string;
  role: string;
  pageAccess: string;
  permissions: string[];
}

const TOKEN_KEY = 'refra_auth_token';
const USER_KEY = 'refra_auth_user';
export const AUTH_EXPIRED_EVENT = 'refra:auth-expired';

export function getToken(): string {
  try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; }
}

export function getStoredUser(): AuthUser | null { return (window as any).workspaceUser }

export function clearSession(): void {
  try { localStorage.clear(); sessionStorage.clear(); } catch { /* storage unavailable */ }
}

export async function login(username: string, password: string): Promise<AuthUser> {
  const res = await fetch('/api/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }),
  });
  const result = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(result.error || 'Login failed.');
  clearSession();
  localStorage.setItem(TOKEN_KEY, result.token);
  localStorage.setItem(USER_KEY, JSON.stringify(result.user));
  return result.user as AuthUser;
}

export async function fetchCurrentUser(): Promise<AuthUser | null> {
  if (!getToken()) return null;
  const res = await fetch('/api/me');
  if (!res.ok) return null;
  const { user } = await res.json();
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  return user as AuthUser;
}

/**
 * Adds the session token to every same-origin /api request and signals when the
 * server rejects it, so the existing api.ts fetch calls need no changes.
 */
export function installAuthFetch(): void {
  const original = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.pathname : input.url;
    const isApi = url.startsWith('/api/');
    const isLogin = url.startsWith('/api/login');
    if (!isApi || isLogin) return original(input, init);

    const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
    const token = getToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
    const response = await original(input, { ...init, headers });
    if (response.status === 401) window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
    return response;
  };
}
