-- Adds a Final Audit stage after Tally Entry: audit -> tally -> final_audit -> completed.
-- Final Audit "Not Done" (remark required) sends the entry back to rectify.
begin;
alter table public.account_entries drop constraint if exists account_entries_current_stage_check;
alter table public.account_entries add constraint account_entries_current_stage_check
  check (current_stage in ('audit', 'rectify', 'reaudit', 'tally', 'final_audit', 'completed'));

alter table public.account_workflow_events drop constraint if exists account_workflow_events_stage_check;
alter table public.account_workflow_events add constraint account_workflow_events_stage_check
  check (stage in ('audit', 'rectify', 'reaudit', 'tally', 'final_audit'));
commit;
