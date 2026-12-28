-- Kitting records created from the Fullkitting page ("Create Kitting" modal).
-- A lift is Pending Kitting until a row exists here for it; then it moves to Kitting History.
begin;
create table if not exists public.fullkitting_records (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms(id) on delete restrict,
  lift_id uuid not null references public.material_lifts(id) on delete restrict,
  indent_no text,
  fms_name text not null default 'Purchase',
  status text not null default 'No',
  transporter_name text,
  vehicle_number text,
  from_location text,
  to_location text,
  material_load_details text,
  bilty_number text,
  rate_type text,
  amount numeric(16,2),
  bilty_image_path text,
  transporter_bill_image_path text,
  fullkitting_remarks text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fullkitting_records_status_check check (status in ('Yes', 'No')),
  unique (lift_id)
);

alter table public.fullkitting_records enable row level security;
drop policy if exists fullkitting_records_select on public.fullkitting_records;
create policy fullkitting_records_select on public.fullkitting_records
  for select to authenticated using (private.has_firm_permission(firm_id, 'view'));
drop policy if exists fullkitting_records_insert on public.fullkitting_records;
create policy fullkitting_records_insert on public.fullkitting_records
  for insert to authenticated with check (private.has_firm_permission(firm_id, 'create'));
drop policy if exists fullkitting_records_update on public.fullkitting_records;
create policy fullkitting_records_update on public.fullkitting_records
  for update to authenticated using (private.has_firm_permission(firm_id, 'edit'))
  with check (private.has_firm_permission(firm_id, 'edit'));
commit;
