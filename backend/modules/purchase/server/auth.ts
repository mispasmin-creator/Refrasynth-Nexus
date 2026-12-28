import type { Express, NextFunction, Request, Response } from 'express';
import type { SupabaseClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import { can, isReadOnly, requiredPermissions } from '../../../../frontend/src/features/purchase/src/utils/access.js';

type Row = Record<string, any>;

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_WINDOW_MS = 15 * 60 * 1000;

// ── Password hashing ────────────────────────────────────────────────────────
export function isHashed(value: unknown): boolean {
  return typeof value === 'string' && value.startsWith('scrypt$');
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

function safeEqual(a: Buffer, b: Buffer): boolean {
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Verifies a stored value. Legacy plain-text rows are still accepted (and upgraded on login). */
export function verifyPassword(password: string, stored: string): boolean {
  if (!isHashed(stored)) return safeEqual(Buffer.from(password), Buffer.from(String(stored || '')));
  const [, saltHex, hashHex] = stored.split('$');
  if (!saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), expected.length);
  return safeEqual(actual, expected);
}

// ── Signed stateless token ──────────────────────────────────────────────────
function secret(): string {
  const configured = process.env.AUTH_SECRET;
  if (configured && configured.length >= 16) return configured;
  const fallback = process.env.PURCHASE_SUPABASE_SECRET_KEY || '';
  return crypto.createHash('sha256').update(`refrasynth-auth:${fallback}`).digest('hex');
}

function sign(body: string): string {
  return crypto.createHmac('sha256', secret()).update(body).digest('base64url');
}

export function issueToken(userId: string): string {
  const body = Buffer.from(JSON.stringify({ sub: userId, exp: Date.now() + TOKEN_TTL_MS })).toString('base64url');
  return `${body}.${sign(body)}`;
}

export function readToken(token: string): { sub: string } | null {
  const [body, signature] = String(token || '').split('.');
  if (!body || !signature) return null;
  if (!safeEqual(Buffer.from(signature), Buffer.from(sign(body)))) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    return payload?.sub && Number(payload.exp) > Date.now() ? { sub: String(payload.sub) } : null;
  } catch {
    return null;
  }
}

function bearer(req: Request): string {
  const header = String(req.headers.authorization || '');
  return header.startsWith('Bearer ') ? header.slice(7) : '';
}

export function publicUser(row: Row) {
  return {
    id: row.id,
    name: row.full_name,
    username: row.username,
    role: row.role,
    pageAccess: row.page_access || 'All Pages',
    permissions: row.permissions || [],
  };
}

// ── Routes + guard ──────────────────────────────────────────────────────────
const failures = new Map<string, { count: number; first: number }>();

function lockedOut(key: string): boolean {
  const entry = failures.get(key);
  if (!entry) return false;
  if (Date.now() - entry.first > LOCK_WINDOW_MS) { failures.delete(key); return false; }
  return entry.count >= MAX_FAILED_ATTEMPTS;
}

function recordFailure(key: string) {
  const entry = failures.get(key);
  if (!entry || Date.now() - entry.first > LOCK_WINDOW_MS) failures.set(key, { count: 1, first: Date.now() });
  else entry.count += 1;
}

const PUBLIC_PATHS = new Set(['/login', '/health']);

export function registerAuth(app: Express, client: SupabaseClient): void {
  app.post('/api/login', async (req: Request, res: Response) => {
    try {
      const identifier = String(req.body?.username || '').trim().toLowerCase();
      const password = String(req.body?.password || '');
      if (!identifier || !password) return res.status(400).json({ error: 'Username and password are required.' });

      const key = `${req.ip}|${identifier}`;
      if (lockedOut(key)) return res.status(429).json({ error: 'Too many failed attempts. Try again in 15 minutes.' });

      const result = await client.from('users_management').select('*');
      if (result.error) throw new Error(result.error.message);
      const user = (result.data || []).find((row: Row) =>
        String(row.username || '').toLowerCase() === identifier || String(row.email || '').toLowerCase() === identifier);

      // Same message for unknown user / wrong password / inactive so accounts cannot be probed.
      if (!user || !verifyPassword(password, user.password) || !user.is_active) {
        recordFailure(key);
        return res.status(401).json({ error: 'Invalid username or password.' });
      }
      failures.delete(key);

      const update: Row = { last_active_at: new Date().toISOString() };
      if (!isHashed(user.password)) update.password = hashPassword(password);
      await client.from('users_management').update(update).eq('id', user.id);

      res.json({ success: true, token: issueToken(user.id), user: publicUser(user) });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Login failed.' });
    }
  });

  // Everything under /api below this point needs a valid token, and write routes
  // need the matching User Management permission (checked against the live DB row,
  // so permission changes and deactivation apply immediately).
  app.use('/api', async (req: Request, res: Response, next: NextFunction) => {
    if (PUBLIC_PATHS.has(req.path)) return next();
    const token = readToken(bearer(req));
    if (!token) return res.status(401).json({ error: 'Session expired. Please sign in again.' });

    const needed = requiredPermissions(req.method, req.path, req.body);
    const isWrite = !['GET', 'HEAD', 'OPTIONS'].includes(req.method);
    if (!needed && !isWrite) return next();
    try {
      const result = await client.from('users_management').select('*').eq('id', token.sub).maybeSingle();
      if (result.error) throw new Error(result.error.message);
      if (!result.data || !result.data.is_active) return res.status(401).json({ error: 'Session expired. Please sign in again.' });
      const current = publicUser(result.data);
      if (isWrite && isReadOnly(current)) {
        return res.status(403).json({ error: 'Viewer accounts are read-only. Ask an administrator for edit access.' });
      }
      if (needed && !can(current, ...needed)) {
        return res.status(403).json({ error: `You do not have permission for this action (${needed.join(' / ')}).` });
      }
      next();
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Permission check failed.' });
    }
  });

  app.get('/api/me', async (req: Request, res: Response) => {
    const token = readToken(bearer(req));
    const result = token ? await client.from('users_management').select('*').eq('id', token.sub).maybeSingle() : null;
    if (!result || result.error || !result.data || !result.data.is_active) {
      return res.status(401).json({ error: 'Session expired. Please sign in again.' });
    }
    res.json({ user: publicUser(result.data) });
  });
}
