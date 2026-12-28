-- Run once in the unified Supabase SQL Editor before deploying role management.
-- Existing accounts and permission grants remain unchanged.
begin;
alter table public.workspace_profiles
 add column if not exists is_admin boolean not null default false;
commit;
