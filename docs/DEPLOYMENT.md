# Deploy to Vercel

The frontend and backend deploy together as one Vercel project. Set Root Directory to `Refrasynth-Unified` if the repository includes its parent folder. Choose the **Other** framework preset and Node.js **24.x**. The committed `vercel.json` supplies install, build, output and routing settings; keep these settings.

## Environment variables

Copy names from [`.env.example`](../.env.example) into Vercel Project Settings → Environment Variables. Enter actual values privately. Never prefix server keys with `VITE_`, commit `.env`, or put credentials in frontend files.

| Variable | Value |
| --- | --- |
| `APP_ORIGIN` | Final HTTPS origin, such as `https://your-app.vercel.app`, without a path |
| `SESSION_STORE` | `supabase`; run the session migration below before deploying |
| `UNIFIED_SUPABASE_SECRET_KEY` | Existing Unified authentication project's server key |
| `ORDERS_SUPABASE_URL`, `ORDERS_SUPABASE_PUBLISHABLE_KEY` | Existing Orders URL and public/anon key |
| `STORE_SUPABASE_URL`, `STORE_SUPABASE_PUBLISHABLE_KEY` | Existing Store URL and public/anon key; also supplies the Unified authentication project |
| `PURCHASE_SUPABASE_URL`, `PURCHASE_SUPABASE_SECRET_KEY` | Existing Purchase URL and server key |
| `SUPABASE_ANON_KEY` | Existing Purchase public/anon key if used by the integration |
| `SUPABASE_DEFAULT_FIRM_CODE` | Existing Purchase firm code, normally `REFRA` |

Keep existing Google integration variables when used. Supply environment variables for Preview too if enabling preview deployments. Vercel's generated deployment and production hostnames are trusted automatically; custom domains require their exact `APP_ORIGIN`.

## Supabase sessions: no Redis required

1. Open the existing Unified Supabase project containing `workspace_profiles`, configured by `STORE_SUPABASE_URL` and `UNIFIED_SUPABASE_SECRET_KEY`.
2. Open **SQL Editor → New query**. Copy all of [`supabase/workspace-session-store.sql`](../supabase/workspace-session-store.sql), then click **Run**.
3. This creates only `public.workspace_session_store`, its expiry index and the backend-only `workspace_session_store_action` function. Existing users, permission grants, business tables and `workspace_impersonation_sessions` are not changed by this migration. It is safe to rerun.
4. Set `SESSION_STORE=supabase` in Vercel. Reuse your existing Store URL, Store public key and Unified backend secret key. No Redis account/token or new Supabase project is required.
5. Deploy/redeploy the changed code. `/healthz` should report `sessions: "supabase"`; this endpoint checks configuration only. Login, refresh and logout verify the actual session connection. Existing memory/Redis sessions do not migrate automatically; sign in again after switching providers.

The dedicated table stores hashed session/view identifiers, expiry, user revocation versions, login throttles, temporary upload records and an account-update lock. Database functions keep counters and lock acquisition atomic across Vercel instances. Expired metadata is cleaned in bounded batches during requests. Browser roles cannot read the table or call the function. Keep the backend secret private. The original eight-hour Admin login expiry, +15-minute extension validation, maximum 60 minutes remaining and Back to Admin behavior are preserved. Storage failures reject requests rather than bypass authentication.

Startup and builds never execute the migration. Run it yourself in the correct Supabase project before switching providers. Without it, authenticated operations fail with a session-storage error.

Redis remains optional: set `SESSION_STORE=redis` with `SESSION_REDIS_REST_URL` and `SESSION_REDIS_REST_TOKEN`. Existing Redis configurations without a provider selection retain Redis. Without a selection or Redis credentials, production defaults to Supabase and local development uses memory. To use Supabase locally, set `SESSION_STORE=supabase` after running the migration. Memory sessions end on restart and cannot be selected in production.

## Build and verify

```powershell
npm.cmd ci --include=dev
npm.cmd run build
npm.cmd test
```

The build compiles all three frontends and the existing backend business adapters. Every route passes through the authenticated backend, including protected module assets. Large JSON snapshots stream, and authorized uploads go directly to signed Supabase Storage URLs to avoid the serverless request body limit. Existing storage buckets, policies and business tables must already exist. Deployment does not create tables, run SQL, or modify business records.

After deployment check `/healthz` (configuration readiness only), sign in, refresh, open each permitted system and verify data. Test Login as User, refresh, extension and Back to Admin. Verify an authorized upload using a disposable file only when permitted. Actual database connectivity, storage policies and provider quotas must be checked against your configured services.

## Local development

Keep the private `.env`, then run `npm.cmd run dev` at `http://127.0.0.1:4179`. For compiled mode run `npm.cmd run build` followed by `npm.cmd start` at `http://127.0.0.1:4178`. Leave `NODE_ENV=production` and `VERCEL=1` unset for ordinary local development. A separate production Node host needs `NODE_ENV=production`, `APP_ORIGIN`, shared session storage and the same Supabase variables; set `HOST`/`PORT` as needed.

References: [Vercel configuration](https://vercel.com/docs/project-configuration#functions), [function limits](https://vercel.com/docs/functions/limitations), [Supabase signed uploads](https://supabase.com/docs/reference/javascript/storage-from-createsigneduploadurl), [Upstash REST API](https://upstash.com/docs/redis/features/restapi).
