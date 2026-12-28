import React, { useState } from 'react';
import { purchaseLogoUrl } from '../utils/branding';
import { Eye, EyeOff, Loader2, LockKeyhole, UserRound } from 'lucide-react';
import { login, type AuthUser } from '../services/auth';

const fieldClass =
  'h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-800 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50';

export const LoginPage: React.FC<{ onLoggedIn: (user: AuthUser) => void; notice?: string }> = ({ onLoggedIn, notice }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      onLoggedIn(await login(username.trim(), password));
    } catch (err: any) {
      setError(err.message || 'Login failed.');
      setBusy(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-gradient-to-br from-sky-50 via-blue-50 to-indigo-50 p-4">
      <form onSubmit={submit} className="w-full max-w-sm rounded-2xl bg-white p-7 shadow-2xl" aria-labelledby="login-title">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-indigo-100 bg-indigo-50 shadow-md shadow-indigo-200/60">
            <img src={purchaseLogoUrl} alt="Refrasynth logo" className="h-9 w-9 object-contain" />
          </div>
          <h1 id="login-title" className="text-xl font-extrabold text-slate-900">Refrasynth Purchase</h1>
          <p className="mt-1 text-xs font-medium text-slate-500">Sign in to continue</p>
        </div>

        {notice && !error ? <p role="status" className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700">{notice}</p> : null}

        <label className="mb-1.5 block text-xs font-bold text-slate-700" htmlFor="login-username">Username or email</label>
        <div className="relative mb-4">
          <UserRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input id="login-username" className={fieldClass} value={username} autoComplete="username" autoFocus disabled={busy}
            onChange={(e) => setUsername(e.target.value)} />
        </div>

        <label className="mb-1.5 block text-xs font-bold text-slate-700" htmlFor="login-password">Password</label>
        <div className="relative">
          <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input id="login-password" className={`${fieldClass} pr-10`} type={showPassword ? 'text' : 'password'} value={password}
            autoComplete="current-password" disabled={busy} onChange={(e) => setPassword(e.target.value)} />
          <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? 'Hide password' : 'Show password'}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-slate-400 hover:text-slate-700">
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>

        {error ? <p role="alert" className="mt-3 text-xs font-semibold text-rose-600">{error}</p> : null}

        <button type="submit" disabled={busy || !username.trim() || !password}
          className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 text-sm font-bold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50">
          {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Signing in...</> : 'Sign in'}
        </button>
      </form>
      <footer className="absolute inset-x-0 bottom-4 text-center text-[9px] font-normal text-slate-500 [font-family:Calibri,sans-serif]">
        <a href="https://github.com/G1thub-05" target="_blank" rel="noopener noreferrer" className="cursor-pointer hover:underline transition-colors" data-rfs-copyright="">&copy; 2026 Mr. Digeshwar. All Rights Reserved.</a>
      </footer>
    </div>
  );
};
