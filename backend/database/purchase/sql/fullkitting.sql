-- Fullkitting runs after Accounts Final Audit is Completed.
begin;
alter table public.account_entries add column if not exists fullkitting_done_at timestamptz;
alter table public.account_entries add column if not exists fullkitting_remark text;
commit;
