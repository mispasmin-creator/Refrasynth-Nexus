-- Refrasynth Purchase Management - Supabase schema
-- Run this file once in Supabase SQL Editor on a new project.
-- All timestamps are stored as timestamptz (UTC) and displayed in the app timezone.

begin;

create extension if not exists pgcrypto;
create schema if not exists private;
revoke all on schema private from public;

-- -----------------------------------------------------------------------------
-- Shared helpers
-- -----------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.set_updated_at() from public;

-- -----------------------------------------------------------------------------
-- Masters and user access
-- -----------------------------------------------------------------------------

create table if not exists public.firms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint firms_code_not_blank check (btrim(code) <> ''),
  constraint firms_name_not_blank check (btrim(name) <> '')
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  phone text,
  role text not null default 'viewer',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_role_check check (
    role in ('admin', 'purchase_manager', 'purchase_user', 'accounts_user', 'lab_user', 'viewer')
  )
);

create table if not exists public.user_firm_access (
  user_id uuid not null references public.profiles(id) on delete cascade,
  firm_id uuid not null references public.firms(id) on delete cascade,
  can_view boolean not null default true,
  can_create boolean not null default false,
  can_edit boolean not null default false,
  can_approve boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, firm_id)
);

create table if not exists public.vendors (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms(id) on delete restrict,
  vendor_code text,
  name text not null,
  gstin text,
  phone text,
  email text,
  address text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint vendors_name_not_blank check (btrim(name) <> ''),
  unique (firm_id, vendor_code)
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms(id) on delete restrict,
  product_code text,
  name text not null,
  default_unit text not null default 'MT',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint products_name_not_blank check (btrim(name) <> ''),
  unique (firm_id, product_code)
);

create table if not exists public.transporters (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms(id) on delete restrict,
  name text not null,
  phone text,
  gstin text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint transporters_name_not_blank check (btrim(name) <> ''),
  unique (firm_id, name)
);

-- -----------------------------------------------------------------------------
-- Purchase workflow tables (sidebar pages)
-- -----------------------------------------------------------------------------

create table if not exists public.purchase_indents (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms(id) on delete restrict,
  indent_no text not null,
  indent_date date not null default current_date,
  requested_by uuid references public.profiles(id) on delete set null,
  product_id uuid not null references public.products(id) on delete restrict,
  quantity numeric(14,3) not null,
  unit text not null default 'MT',
  need_by_date date,
  purpose text,
  remark text,
  status text not null default 'draft',
  google_sheet_row integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint purchase_indents_quantity_positive check (quantity > 0),
  constraint purchase_indents_status_check check (
    status in ('draft', 'pending_approval', 'approved', 'rejected', 'po_created', 'cancelled', 'completed')
  ),
  unique (firm_id, indent_no)
);

create table if not exists public.indent_approvals (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms(id) on delete restrict,
  indent_id uuid not null references public.purchase_indents(id) on delete cascade,
  decision text not null default 'pending',
  decided_by uuid references public.profiles(id) on delete set null,
  decided_at timestamptz,
  remark text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint indent_approvals_decision_check check (decision in ('pending', 'approved', 'rejected', 'sent_back'))
);

create table if not exists public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms(id) on delete restrict,
  indent_id uuid references public.purchase_indents(id) on delete set null,
  po_number text not null,
  po_date date not null default current_date,
  vendor_id uuid not null references public.vendors(id) on delete restrict,
  expected_delivery_date date,
  payment_terms text,
  delivery_terms text,
  subtotal numeric(16,2) not null default 0,
  tax_amount numeric(16,2) not null default 0,
  total_amount numeric(16,2) generated always as (subtotal + tax_amount) stored,
  status text not null default 'draft',
  po_document_path text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint purchase_orders_amounts_nonnegative check (subtotal >= 0 and tax_amount >= 0),
  constraint purchase_orders_status_check check (
    status in ('draft', 'issued', 'partially_lifted', 'fully_lifted', 'cancelled', 'completed')
  ),
  unique (firm_id, po_number)
);

create table if not exists public.purchase_order_items (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms(id) on delete restrict,
  purchase_order_id uuid not null references public.purchase_orders(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  quantity numeric(14,3) not null,
  unit text not null default 'MT',
  rate numeric(16,2) not null default 0,
  tax_percent numeric(7,4) not null default 0,
  line_amount numeric(16,2) generated always as (
    round((quantity * rate) * (1 + tax_percent / 100), 2)
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint purchase_order_items_quantity_positive check (quantity > 0),
  constraint purchase_order_items_rate_nonnegative check (rate >= 0),
  constraint purchase_order_items_tax_range check (tax_percent between 0 and 100)
);

create table if not exists public.order_cancellations (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms(id) on delete restrict,
  purchase_order_id uuid not null references public.purchase_orders(id) on delete cascade,
  reason text not null,
  requested_by uuid references public.profiles(id) on delete set null,
  requested_at timestamptz not null default now(),
  decision text not null default 'pending',
  decided_by uuid references public.profiles(id) on delete set null,
  decided_at timestamptz,
  decision_remark text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint order_cancellations_reason_not_blank check (btrim(reason) <> ''),
  constraint order_cancellations_decision_check check (decision in ('pending', 'approved', 'rejected'))
);

create table if not exists public.material_lifts (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms(id) on delete restrict,
  purchase_order_id uuid not null references public.purchase_orders(id) on delete restrict,
  po_item_id uuid references public.purchase_order_items(id) on delete set null,
  lift_number text not null,
  lift_type text,
  area_lifting text,
  planned_lift_at timestamptz,
  actual_lift_at timestamptz,
  quantity numeric(14,3) not null,
  unit text not null default 'MT',
  truck_no text,
  driver_no text,
  transporter_id uuid references public.transporters(id) on delete set null,
  lead_time_days numeric(8,2),
  status text not null default 'planned',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint material_lifts_quantity_positive check (quantity > 0),
  constraint material_lifts_lead_time_nonnegative check (lead_time_days is null or lead_time_days >= 0),
  constraint material_lifts_status_check check (status in ('planned', 'lifted', 'in_transit', 'received', 'cancelled')),
  unique (firm_id, lift_number)
);

create table if not exists public.material_receipts (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms(id) on delete restrict,
  lift_id uuid not null references public.material_lifts(id) on delete restrict,
  receipt_no text,
  received_at timestamptz not null default now(),
  received_quantity numeric(14,3) not null,
  unit text not null default 'MT',
  truck_quantity numeric(14,3),
  weight_slip_copy_path text,
  received_by uuid references public.profiles(id) on delete set null,
  remark text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint material_receipts_quantity_positive check (received_quantity > 0),
  constraint material_receipts_truck_quantity_nonnegative check (truck_quantity is null or truck_quantity >= 0),
  unique (lift_id)
);

create table if not exists public.lab_tests (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms(id) on delete restrict,
  material_receipt_id uuid not null references public.material_receipts(id) on delete cascade,
  sample_no text,
  tested_by uuid references public.profiles(id) on delete set null,
  tested_at timestamptz,
  result text not null default 'pending',
  parameters jsonb not null default '{}'::jsonb,
  report_path text,
  remark text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint lab_tests_result_check check (result in ('pending', 'passed', 'failed', 'conditional'))
);

create table if not exists public.bilty_receipts (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms(id) on delete restrict,
  lift_id uuid not null references public.material_lifts(id) on delete restrict,
  material_receipt_id uuid references public.material_receipts(id) on delete set null,
  bill_no text not null,
  bill_received_at timestamptz not null default now(),
  bill_image_path text,
  bilty_no text,
  bilty_received_at timestamptz,
  bilty_image_path text,
  weight_slip_copy_path text,
  rate_type text,
  rate numeric(16,2),
  total_freight numeric(16,2),
  received_by uuid references public.profiles(id) on delete set null,
  remark text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bilty_receipts_rate_nonnegative check (rate is null or rate >= 0),
  constraint bilty_receipts_freight_nonnegative check (total_freight is null or total_freight >= 0),
  unique (lift_id, bill_no)
);

create table if not exists public.purchase_mismatches (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms(id) on delete restrict,
  lift_id uuid not null references public.material_lifts(id) on delete restrict,
  material_receipt_id uuid references public.material_receipts(id) on delete set null,
  mismatch_type text not null,
  expected_value text,
  actual_value text,
  difference_quantity numeric(14,3),
  status text not null default 'open',
  assigned_to uuid references public.profiles(id) on delete set null,
  resolved_by uuid references public.profiles(id) on delete set null,
  resolved_at timestamptz,
  resolution_remark text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint purchase_mismatches_status_check check (status in ('open', 'under_review', 'resolved', 'waived'))
);

-- -----------------------------------------------------------------------------
-- Accounts & Tally
-- One row contains the Accounts-sheet snapshot. Events retain complete history.
-- -----------------------------------------------------------------------------

create table if not exists public.account_entries (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms(id) on delete restrict,
  bilty_receipt_id uuid not null references public.bilty_receipts(id) on delete restrict,
  lift_id uuid not null references public.material_lifts(id) on delete restrict,
  purchase_order_id uuid not null references public.purchase_orders(id) on delete restrict,
  vendor_id uuid not null references public.vendors(id) on delete restrict,
  product_id uuid references public.products(id) on delete restrict,
  transporter_id uuid references public.transporters(id) on delete set null,
  source_timestamp timestamptz not null default now(),
  date_of_receiving timestamptz,
  entry_type text,
  bill_no text not null,
  quantity numeric(14,3),
  area_lifting text,
  lead_time_days numeric(8,2),
  truck_no text,
  driver_no text,
  bill_image_path text,
  bilty_no text,
  rate_type text,
  rate numeric(16,2),
  truck_quantity numeric(14,3),
  bilty_image_path text,
  quantity_difference_status text,
  difference_quantity numeric(14,3),
  weight_slip_copy_path text,
  total_freight numeric(16,2),
  actual_1_at timestamptz,
  current_stage text not null default 'audit',
  status text not null default 'Pending Audit',
  remark_1 text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint account_entries_current_stage_check check (
    current_stage in ('audit', 'rectify', 'reaudit', 'tally', 'completed')
  ),
  constraint account_entries_numeric_nonnegative check (
    (quantity is null or quantity >= 0)
    and (truck_quantity is null or truck_quantity >= 0)
    and (rate is null or rate >= 0)
    and (total_freight is null or total_freight >= 0)
  ),
  unique (bilty_receipt_id)
);

create table if not exists public.account_workflow_events (
  id bigint generated always as identity primary key,
  firm_id uuid not null references public.firms(id) on delete restrict,
  account_entry_id uuid not null references public.account_entries(id) on delete cascade,
  stage text not null,
  outcome text not null,
  remark text,
  acted_by uuid references public.profiles(id) on delete set null,
  acted_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint account_workflow_events_stage_check check (stage in ('audit', 'rectify', 'reaudit', 'tally')),
  constraint account_workflow_events_outcome_check check (outcome in ('done', 'not_done')),
  constraint account_workflow_events_not_done_remark check (outcome <> 'not_done' or nullif(btrim(remark), '') is not null)
);

create or replace function public.sync_account_entry_from_bilty()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  source_row record;
begin
  -- Account entry starts only when the Bilty Received actual timestamp is present.
  if new.bilty_received_at is null then
    return new;
  end if;

  select
    ml.firm_id,
    ml.id as lift_id,
    ml.purchase_order_id,
    po.vendor_id,
    poi.product_id,
    ml.transporter_id,
    mr.received_at,
    ml.lift_type,
    ml.quantity,
    ml.area_lifting,
    ml.lead_time_days,
    ml.truck_no,
    ml.driver_no,
    mr.received_quantity,
    mr.truck_quantity,
    coalesce(new.weight_slip_copy_path, mr.weight_slip_copy_path) as weight_slip_copy_path
  into source_row
  from public.material_lifts ml
  join public.purchase_orders po on po.id = ml.purchase_order_id
  left join public.purchase_order_items poi on poi.id = ml.po_item_id
  left join public.material_receipts mr on mr.lift_id = ml.id
  where ml.id = new.lift_id;

  if not found then
    raise exception 'Material lift not found for Bilty Receipt';
  end if;

  insert into public.account_entries (
    firm_id,
    bilty_receipt_id,
    lift_id,
    purchase_order_id,
    vendor_id,
    product_id,
    transporter_id,
    source_timestamp,
    date_of_receiving,
    entry_type,
    bill_no,
    quantity,
    area_lifting,
    lead_time_days,
    truck_no,
    driver_no,
    bill_image_path,
    bilty_no,
    rate_type,
    rate,
    truck_quantity,
    bilty_image_path,
    quantity_difference_status,
    difference_quantity,
    weight_slip_copy_path,
    total_freight
  ) values (
    source_row.firm_id,
    new.id,
    source_row.lift_id,
    source_row.purchase_order_id,
    source_row.vendor_id,
    source_row.product_id,
    source_row.transporter_id,
    new.bilty_received_at,
    source_row.received_at,
    source_row.lift_type,
    new.bill_no,
    source_row.quantity,
    source_row.area_lifting,
    source_row.lead_time_days,
    source_row.truck_no,
    source_row.driver_no,
    new.bill_image_path,
    new.bilty_no,
    new.rate_type,
    new.rate,
    source_row.truck_quantity,
    new.bilty_image_path,
    case
      when source_row.received_quantity is null then 'Pending'
      when source_row.received_quantity = source_row.quantity then 'Normal'
      else 'Difference'
    end,
    case
      when source_row.received_quantity is null then null
      else source_row.received_quantity - source_row.quantity
    end,
    source_row.weight_slip_copy_path,
    new.total_freight
  )
  on conflict (bilty_receipt_id) do update
  set date_of_receiving = excluded.date_of_receiving,
      entry_type = excluded.entry_type,
      bill_no = excluded.bill_no,
      quantity = excluded.quantity,
      area_lifting = excluded.area_lifting,
      lead_time_days = excluded.lead_time_days,
      truck_no = excluded.truck_no,
      driver_no = excluded.driver_no,
      bill_image_path = excluded.bill_image_path,
      bilty_no = excluded.bilty_no,
      rate_type = excluded.rate_type,
      rate = excluded.rate,
      truck_quantity = excluded.truck_quantity,
      bilty_image_path = excluded.bilty_image_path,
      quantity_difference_status = excluded.quantity_difference_status,
      difference_quantity = excluded.difference_quantity,
      weight_slip_copy_path = excluded.weight_slip_copy_path,
      total_freight = excluded.total_freight,
      updated_at = now();

  return new;
end;
$$;

drop trigger if exists sync_account_entry_after_bilty_actual on public.bilty_receipts;
create trigger sync_account_entry_after_bilty_actual
after insert or update of bilty_received_at, bill_no, bill_image_path, bilty_no,
  bilty_image_path, weight_slip_copy_path, rate_type, rate, total_freight
on public.bilty_receipts
for each row
execute function public.sync_account_entry_from_bilty();

revoke all on function public.sync_account_entry_from_bilty() from public;
revoke all on function public.sync_account_entry_from_bilty() from anon;
revoke all on function public.sync_account_entry_from_bilty() from authenticated;

-- -----------------------------------------------------------------------------
-- Return, approval and debit-note pages
-- -----------------------------------------------------------------------------

create table if not exists public.purchase_returns (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms(id) on delete restrict,
  return_no text not null,
  purchase_order_id uuid not null references public.purchase_orders(id) on delete restrict,
  lift_id uuid references public.material_lifts(id) on delete set null,
  material_receipt_id uuid references public.material_receipts(id) on delete set null,
  product_id uuid not null references public.products(id) on delete restrict,
  quantity numeric(14,3) not null,
  unit text not null default 'MT',
  reason text not null,
  status text not null default 'draft',
  return_document_path text,
  requested_by uuid references public.profiles(id) on delete set null,
  returned_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint purchase_returns_quantity_positive check (quantity > 0),
  constraint purchase_returns_status_check check (status in ('draft', 'pending_approval', 'approved', 'rejected', 'dispatched', 'completed')),
  unique (firm_id, return_no)
);

create table if not exists public.purchase_return_approvals (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms(id) on delete restrict,
  purchase_return_id uuid not null references public.purchase_returns(id) on delete cascade,
  decision text not null default 'pending',
  decided_by uuid references public.profiles(id) on delete set null,
  decided_at timestamptz,
  remark text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint purchase_return_approvals_decision_check check (decision in ('pending', 'approved', 'rejected', 'sent_back'))
);

create table if not exists public.debit_notes (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms(id) on delete restrict,
  debit_note_no text not null,
  vendor_id uuid not null references public.vendors(id) on delete restrict,
  purchase_order_id uuid references public.purchase_orders(id) on delete set null,
  purchase_return_id uuid references public.purchase_returns(id) on delete set null,
  mismatch_id uuid references public.purchase_mismatches(id) on delete set null,
  note_date date not null default current_date,
  amount numeric(16,2) not null,
  reason text not null,
  status text not null default 'draft',
  document_path text,
  edit_details jsonb not null default '{}'::jsonb,
  created_by uuid references public.profiles(id) on delete set null,
  issued_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint debit_notes_amount_positive check (amount > 0),
  constraint debit_notes_status_check check (status in ('draft', 'approved', 'issued', 'cancelled')),
  unique (firm_id, debit_note_no)
);

-- -----------------------------------------------------------------------------
-- Central Planned / Actual / Delay model used by every operational page
-- -----------------------------------------------------------------------------

create table if not exists public.workflow_stage_definitions (
  stage_code text primary key,
  display_name text not null,
  sidebar_page text not null,
  sequence_no smallint not null,
  is_active boolean not null default true,
  constraint workflow_stage_sequence_positive check (sequence_no > 0)
);

insert into public.workflow_stage_definitions (stage_code, display_name, sidebar_page, sequence_no)
values
  ('indent_created', 'Indent Created', 'Indents', 10),
  ('management_approval', 'Management Approval', 'Management Approval', 20),
  ('po_creation', 'PO Creation', 'Make PO', 30),
  ('material_lifting', 'Material Lifting', 'Material Lifts', 40),
  ('material_receipt', 'Material Receipt', 'Material Receipt', 50),
  ('lab_testing', 'Lab Testing', 'Lab Testing', 60),
  ('bilty_received', 'Bilty Received', 'Bilty Received', 70),
  ('mismatch_resolution', 'Mismatch Resolution', 'Mismatch', 80),
  ('accounts_audit', 'Accounts Audit', 'Accounts & Tally', 90),
  ('accounts_rectify', 'Accounts Rectify', 'Accounts & Tally', 100),
  ('accounts_reaudit', 'Accounts Re-Audit', 'Accounts & Tally', 110),
  ('tally_entry', 'Tally Entry', 'Accounts & Tally', 120),
  ('purchase_return', 'Purchase Return', 'Purchase Return', 130),
  ('purchase_return_approval', 'Return Approval', 'Return Approval', 140),
  ('debit_note_creation', 'Debit Note Creation', 'Debit Note', 150)
on conflict (stage_code) do update
set display_name = excluded.display_name,
    sidebar_page = excluded.sidebar_page,
    sequence_no = excluded.sequence_no;

create table if not exists public.lifecycle_stage_events (
  id bigint generated always as identity primary key,
  firm_id uuid not null references public.firms(id) on delete restrict,
  stage_code text not null references public.workflow_stage_definitions(stage_code) on delete restrict,
  indent_id uuid references public.purchase_indents(id) on delete cascade,
  purchase_order_id uuid references public.purchase_orders(id) on delete cascade,
  lift_id uuid references public.material_lifts(id) on delete cascade,
  account_entry_id uuid references public.account_entries(id) on delete cascade,
  purchase_return_id uuid references public.purchase_returns(id) on delete cascade,
  attempt_no smallint not null default 1,
  planned_at timestamptz not null,
  actual_at timestamptz,
  delay_minutes integer generated always as (
    case
      when actual_at is null then null
      else greatest(0, floor(extract(epoch from (actual_at - planned_at)) / 60)::integer)
    end
  ) stored,
  stage_status text not null default 'pending',
  completed_by uuid references public.profiles(id) on delete set null,
  remark text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint lifecycle_stage_attempt_positive check (attempt_no > 0),
  constraint lifecycle_stage_status_check check (stage_status in ('pending', 'done', 'not_done', 'cancelled')),
  constraint lifecycle_stage_parent_required check (
    num_nonnulls(indent_id, purchase_order_id, lift_id, account_entry_id, purchase_return_id) >= 1
  )
);

-- Application form fields used by the sidebar pages.
-- Kept as additive statements so this file also upgrades an existing schema safely.
alter table public.purchase_indents
  add column if not exists generated_by text,
  add column if not exists current_stock numeric(14,3) not null default 0,
  add column if not exists indent_type text,
  add column if not exists priority text,
  add column if not exists delivery_order_no text,
  add column if not exists vendor_id uuid references public.vendors(id) on delete restrict;

alter table public.indent_approvals
  add column if not exists approved_quantity numeric(14,3);

alter table public.purchase_orders
  add column if not exists alumina_percent numeric(7,4),
  add column if not exists iron_percent numeric(7,4),
  add column if not exists lead_time_to_lift_days numeric(8,2),
  add column if not exists advance_amount numeric(16,2) not null default 0,
  add column if not exists balance_amount numeric(16,2) not null default 0,
  add column if not exists delivery_type text,
  add column if not exists notes text;

alter table public.material_lifts
  add column if not exists bill_no text,
  add column if not exists bill_image_path text,
  add column if not exists rate_type text,
  add column if not exists rate numeric(16,2),
  add column if not exists truck_quantity numeric(14,3),
  add column if not exists moisture text;

alter table public.material_receipts
  add column if not exists bill_number text,
  add column if not exists total_bill_quantity numeric(14,3),
  add column if not exists physical_condition text,
  add column if not exists moisture text,
  add column if not exists quantity_difference_status text,
  add column if not exists difference_quantity numeric(14,3),
  add column if not exists product_image_path text,
  add column if not exists weighbridge_slip_no text,
  add column if not exists gross_weight numeric(14,3),
  add column if not exists tare_weight numeric(14,3),
  add column if not exists net_weight numeric(14,3),
  add column if not exists material_condition text;

alter table public.order_cancellations
  add column if not exists quantity numeric(14,3);

alter table public.profiles
  add column if not exists username text,
  add column if not exists email text,
  add column if not exists department text,
  add column if not exists page_access text not null default 'All Pages',
  add column if not exists permissions text[] not null default '{}'::text[],
  add column if not exists last_active_at timestamptz;

create unique index if not exists profiles_username_unique
  on public.profiles (lower(username))
  where username is not null;

insert into public.firms (code, name)
values ('REFRA', 'Refrasynth Purchase')
on conflict (code) do update set name = excluded.name, is_active = true;

-- -----------------------------------------------------------------------------
-- Indexes: foreign keys and common list/filter paths
-- -----------------------------------------------------------------------------

create index if not exists idx_user_firm_access_firm_id on public.user_firm_access (firm_id, user_id);
create index if not exists idx_vendors_firm_name on public.vendors (firm_id, name);
create index if not exists idx_products_firm_name on public.products (firm_id, name);
create index if not exists idx_transporters_firm_name on public.transporters (firm_id, name);
create index if not exists idx_indents_firm_status_created on public.purchase_indents (firm_id, status, created_at desc);
create index if not exists idx_indents_product_id on public.purchase_indents (product_id);
create index if not exists idx_indents_vendor_id on public.purchase_indents (vendor_id);
create index if not exists idx_indent_approvals_indent_id on public.indent_approvals (indent_id, created_at desc);
create index if not exists idx_indent_approvals_firm_decision on public.indent_approvals (firm_id, decision);
create index if not exists idx_purchase_orders_indent_id on public.purchase_orders (indent_id);
create index if not exists idx_purchase_orders_vendor_id on public.purchase_orders (vendor_id);
create index if not exists idx_purchase_orders_firm_status_date on public.purchase_orders (firm_id, status, po_date desc);
create index if not exists idx_po_items_purchase_order_id on public.purchase_order_items (purchase_order_id);
create index if not exists idx_po_items_product_id on public.purchase_order_items (product_id);
create index if not exists idx_order_cancellations_po_id on public.order_cancellations (purchase_order_id);
create index if not exists idx_material_lifts_po_id on public.material_lifts (purchase_order_id);
create index if not exists idx_material_lifts_po_item_id on public.material_lifts (po_item_id);
create index if not exists idx_material_lifts_transporter_id on public.material_lifts (transporter_id);
create index if not exists idx_material_lifts_firm_status on public.material_lifts (firm_id, status, created_at desc);
create index if not exists idx_material_receipts_firm_received on public.material_receipts (firm_id, received_at desc);
create index if not exists idx_lab_tests_receipt_id on public.lab_tests (material_receipt_id);
create index if not exists idx_lab_tests_firm_result on public.lab_tests (firm_id, result, created_at desc);
create index if not exists idx_bilty_receipts_firm_received on public.bilty_receipts (firm_id, bill_received_at desc);
create index if not exists idx_mismatches_lift_id on public.purchase_mismatches (lift_id);
create index if not exists idx_mismatches_receipt_id on public.purchase_mismatches (material_receipt_id);
create index if not exists idx_mismatches_firm_status on public.purchase_mismatches (firm_id, status, created_at desc);
create unique index if not exists uq_purchase_mismatches_lift_type
  on public.purchase_mismatches (lift_id, mismatch_type);
create index if not exists idx_account_entries_lift_id on public.account_entries (lift_id);
create index if not exists idx_account_entries_po_id on public.account_entries (purchase_order_id);
create index if not exists idx_account_entries_vendor_id on public.account_entries (vendor_id);
create index if not exists idx_account_entries_firm_stage on public.account_entries (firm_id, current_stage, created_at desc);
create index if not exists idx_account_events_entry_acted on public.account_workflow_events (account_entry_id, acted_at desc);
create index if not exists idx_returns_po_id on public.purchase_returns (purchase_order_id);
create index if not exists idx_returns_firm_status on public.purchase_returns (firm_id, status, created_at desc);
create index if not exists idx_return_approvals_return_id on public.purchase_return_approvals (purchase_return_id, created_at desc);
create index if not exists idx_debit_notes_vendor_id on public.debit_notes (vendor_id);
create index if not exists idx_debit_notes_po_id on public.debit_notes (purchase_order_id);
create index if not exists idx_debit_notes_return_id on public.debit_notes (purchase_return_id);
create index if not exists idx_lifecycle_firm_stage_status on public.lifecycle_stage_events (firm_id, stage_code, stage_status, planned_at);
create index if not exists idx_lifecycle_indent_id on public.lifecycle_stage_events (indent_id, planned_at);
create index if not exists idx_lifecycle_po_id on public.lifecycle_stage_events (purchase_order_id, planned_at);
create index if not exists idx_lifecycle_lift_id on public.lifecycle_stage_events (lift_id, planned_at);
create index if not exists idx_lifecycle_account_id on public.lifecycle_stage_events (account_entry_id, planned_at);
create index if not exists idx_lifecycle_return_id on public.lifecycle_stage_events (purchase_return_id, planned_at);

-- -----------------------------------------------------------------------------
-- updated_at triggers
-- -----------------------------------------------------------------------------

do $$
declare
  target_table text;
begin
  foreach target_table in array array[
    'firms', 'profiles', 'user_firm_access', 'vendors', 'products', 'transporters',
    'purchase_indents', 'indent_approvals', 'purchase_orders', 'purchase_order_items',
    'order_cancellations', 'material_lifts', 'material_receipts', 'lab_tests',
    'bilty_receipts', 'purchase_mismatches', 'account_entries', 'purchase_returns',
    'purchase_return_approvals', 'debit_notes', 'lifecycle_stage_events'
  ]
  loop
    execute format('drop trigger if exists set_%I_updated_at on public.%I', target_table, target_table);
    execute format(
      'create trigger set_%I_updated_at before update on public.%I for each row execute function public.set_updated_at()',
      target_table,
      target_table
    );
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- Tenant authorization helpers and RLS
-- -----------------------------------------------------------------------------

create or replace function private.has_firm_permission(target_firm_id uuid, required_permission text default 'view')
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_firm_access ufa
    join public.profiles p on p.id = ufa.user_id
    where ufa.user_id = (select auth.uid())
      and ufa.firm_id = target_firm_id
      and p.is_active
      and case required_permission
        when 'view' then ufa.can_view
        when 'create' then ufa.can_create
        when 'edit' then ufa.can_edit
        when 'approve' then ufa.can_approve
        else false
      end
  );
$$;

create or replace function private.has_firm_permission_text(target_firm_id text, required_permission text default 'view')
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_firm_access ufa
    join public.profiles p on p.id = ufa.user_id
    where ufa.user_id = (select auth.uid())
      and ufa.firm_id::text = target_firm_id
      and p.is_active
      and case required_permission
        when 'view' then ufa.can_view
        when 'create' then ufa.can_create
        when 'edit' then ufa.can_edit
        when 'approve' then ufa.can_approve
        else false
      end
  );
$$;

revoke all on function private.has_firm_permission(uuid, text) from public;
revoke all on function private.has_firm_permission_text(text, text) from public;
grant usage on schema private to authenticated;
grant execute on function private.has_firm_permission(uuid, text) to authenticated;
grant execute on function private.has_firm_permission_text(text, text) to authenticated;

alter table public.profiles enable row level security;
alter table public.user_firm_access enable row level security;
alter table public.workflow_stage_definitions enable row level security;

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
for select to authenticated
using (id = (select auth.uid()));

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
for update to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

drop policy if exists user_firm_access_select_own on public.user_firm_access;
create policy user_firm_access_select_own on public.user_firm_access
for select to authenticated
using (user_id = (select auth.uid()));

drop policy if exists workflow_stage_definitions_select on public.workflow_stage_definitions;
create policy workflow_stage_definitions_select on public.workflow_stage_definitions
for select to authenticated using (true);

do $$
declare
  target_table text;
begin
  foreach target_table in array array[
    'vendors', 'products', 'transporters', 'purchase_indents',
    'purchase_orders', 'purchase_order_items', 'material_lifts', 'material_receipts',
    'lab_tests', 'bilty_receipts', 'purchase_mismatches', 'account_entries',
    'purchase_returns', 'debit_notes', 'lifecycle_stage_events'
  ]
  loop
    execute format('alter table public.%I enable row level security', target_table);
    execute format('drop policy if exists %I on public.%I', target_table || '_select', target_table);
    execute format(
      'create policy %I on public.%I for select to authenticated using (private.has_firm_permission(firm_id, ''view''))',
      target_table || '_select', target_table
    );
    execute format('drop policy if exists %I on public.%I', target_table || '_insert', target_table);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (private.has_firm_permission(firm_id, ''create''))',
      target_table || '_insert', target_table
    );
    execute format('drop policy if exists %I on public.%I', target_table || '_update', target_table);
    execute format(
      'create policy %I on public.%I for update to authenticated using (private.has_firm_permission(firm_id, ''edit'')) with check (private.has_firm_permission(firm_id, ''edit''))',
      target_table || '_update', target_table
    );
  end loop;
end;
$$;

alter table public.firms enable row level security;
drop policy if exists firms_select on public.firms;
create policy firms_select on public.firms
for select to authenticated
using (private.has_firm_permission(id, 'view'));

drop policy if exists firms_update on public.firms;
create policy firms_update on public.firms
for update to authenticated
using (private.has_firm_permission(id, 'edit'))
with check (private.has_firm_permission(id, 'edit'));

alter table public.account_workflow_events enable row level security;
drop policy if exists account_workflow_events_select on public.account_workflow_events;
create policy account_workflow_events_select on public.account_workflow_events
for select to authenticated
using (private.has_firm_permission(firm_id, 'view'));

drop policy if exists account_workflow_events_insert on public.account_workflow_events;
create policy account_workflow_events_insert on public.account_workflow_events
for insert to authenticated
with check (private.has_firm_permission(firm_id, 'edit'));

do $$
declare
  target_table text;
begin
  foreach target_table in array array[
    'indent_approvals', 'order_cancellations', 'purchase_return_approvals'
  ]
  loop
    execute format('alter table public.%I enable row level security', target_table);
    execute format('drop policy if exists %I on public.%I', target_table || '_select', target_table);
    execute format(
      'create policy %I on public.%I for select to authenticated using (private.has_firm_permission(firm_id, ''view''))',
      target_table || '_select', target_table
    );
    execute format('drop policy if exists %I on public.%I', target_table || '_insert', target_table);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (private.has_firm_permission(firm_id, ''approve''))',
      target_table || '_insert', target_table
    );
    execute format('drop policy if exists %I on public.%I', target_table || '_update', target_table);
    execute format(
      'create policy %I on public.%I for update to authenticated using (private.has_firm_permission(firm_id, ''approve'')) with check (private.has_firm_permission(firm_id, ''approve''))',
      target_table || '_update', target_table
    );
  end loop;
end;
$$;

revoke all on all tables in schema public from anon;
revoke all on all tables in schema public from authenticated;
grant usage on schema public to authenticated;
grant select, insert, update on table
  public.firms,
  public.vendors,
  public.products,
  public.transporters,
  public.purchase_indents,
  public.indent_approvals,
  public.purchase_orders,
  public.purchase_order_items,
  public.order_cancellations,
  public.material_lifts,
  public.material_receipts,
  public.lab_tests,
  public.bilty_receipts,
  public.purchase_mismatches,
  public.account_entries,
  public.account_workflow_events,
  public.purchase_returns,
  public.purchase_return_approvals,
  public.debit_notes,
  public.lifecycle_stage_events
to authenticated;
grant select on table public.profiles, public.user_firm_access, public.workflow_stage_definitions to authenticated;
grant update (full_name, phone) on table public.profiles to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- -----------------------------------------------------------------------------
-- Account workflow RPC
-- Audit done -> Tally; Audit not_done -> Rectify -> Re-Audit -> Tally.
-- -----------------------------------------------------------------------------

create or replace function public.submit_account_stage(
  p_account_entry_id uuid,
  p_outcome text,
  p_remark text default null
)
returns public.account_entries
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_entry public.account_entries%rowtype;
  next_stage text;
  next_status text;
begin
  if p_outcome not in ('done', 'not_done') then
    raise exception 'Outcome must be done or not_done';
  end if;

  if p_outcome = 'not_done' and nullif(btrim(p_remark), '') is null then
    raise exception 'Remark is required for Not Done';
  end if;

  select * into current_entry
  from public.account_entries
  where id = p_account_entry_id
  for update;

  if not found then
    raise exception 'Account entry not found';
  end if;

  if current_entry.current_stage = 'completed' then
    raise exception 'Account entry is already completed';
  end if;

  if not private.has_firm_permission(current_entry.firm_id, 'edit') then
    raise exception 'Permission denied';
  end if;

  insert into public.account_workflow_events (
    firm_id, account_entry_id, stage, outcome, remark, acted_by
  ) values (
    current_entry.firm_id,
    current_entry.id,
    current_entry.current_stage,
    p_outcome,
    nullif(btrim(p_remark), ''),
    (select auth.uid())
  );

  if current_entry.current_stage = 'audit' then
    if p_outcome = 'done' then
      next_stage := 'tally';
      next_status := 'Pending Tally';
    else
      next_stage := 'rectify';
      next_status := 'Pending Rectification';
    end if;
  elsif current_entry.current_stage = 'rectify' then
    if p_outcome = 'done' then
      next_stage := 'reaudit';
      next_status := 'Pending Re-Audit';
    else
      next_stage := 'rectify';
      next_status := 'Rectification Not Done';
    end if;
  elsif current_entry.current_stage = 'reaudit' then
    if p_outcome = 'done' then
      next_stage := 'tally';
      next_status := 'Pending Tally';
    else
      next_stage := 'rectify';
      next_status := 'Pending Rectification';
    end if;
  elsif current_entry.current_stage = 'tally' then
    if p_outcome = 'done' then
      next_stage := 'completed';
      next_status := 'Completed';
    else
      next_stage := 'tally';
      next_status := 'Tally Not Done';
    end if;
  else
    raise exception 'Invalid current account stage';
  end if;

  update public.account_entries
  set current_stage = next_stage,
      status = next_status,
      remark_1 = nullif(btrim(p_remark), ''),
      actual_1_at = case when next_stage = 'completed' then now() else actual_1_at end
  where id = current_entry.id
  returning * into current_entry;

  return current_entry;
end;
$$;

revoke all on function public.submit_account_stage(uuid, text, text) from public;
grant execute on function public.submit_account_stage(uuid, text, text) to authenticated;

-- -----------------------------------------------------------------------------
-- Secure reporting views
-- -----------------------------------------------------------------------------

create or replace view public.purchase_lifecycle_report
with (security_invoker = true)
as
select
  e.id,
  e.firm_id,
  f.name as firm_name,
  e.stage_code,
  d.display_name as stage_name,
  d.sidebar_page,
  e.indent_id,
  i.indent_no,
  e.purchase_order_id,
  po.po_number,
  e.lift_id,
  ml.lift_number,
  e.account_entry_id,
  e.purchase_return_id,
  e.attempt_no,
  e.planned_at,
  e.actual_at,
  case
    when e.actual_at is not null then e.delay_minutes
    else greatest(0, floor(extract(epoch from (now() - e.planned_at)) / 60)::integer)
  end as delay_minutes,
  case
    when e.stage_status = 'cancelled' then 'cancelled'
    when e.actual_at is null and now() <= e.planned_at then 'pending'
    when e.actual_at is null and now() > e.planned_at then 'delayed'
    when e.actual_at <= e.planned_at then 'on_time'
    else 'delayed'
  end as delay_status,
  e.stage_status,
  e.completed_by,
  e.remark,
  e.created_at,
  e.updated_at
from public.lifecycle_stage_events e
join public.workflow_stage_definitions d on d.stage_code = e.stage_code
join public.firms f on f.id = e.firm_id
left join public.purchase_indents i on i.id = e.indent_id
left join public.purchase_orders po on po.id = e.purchase_order_id
left join public.material_lifts ml on ml.id = e.lift_id;

create or replace view public.po_history
with (security_invoker = true)
as
select
  po.id,
  po.firm_id,
  po.po_number,
  po.po_date,
  po.indent_id,
  i.indent_no,
  po.vendor_id,
  v.name as vendor_name,
  po.expected_delivery_date,
  po.total_amount,
  po.status,
  coalesce(sum(poi.quantity), 0) as ordered_quantity,
  po.created_at,
  po.updated_at
from public.purchase_orders po
join public.vendors v on v.id = po.vendor_id
left join public.purchase_indents i on i.id = po.indent_id
left join public.purchase_order_items poi on poi.purchase_order_id = po.id
group by po.id, i.indent_no, v.name;

create or replace view public.account_entry_details
with (security_invoker = true)
as
select
  ae.id,
  ae.firm_id,
  ae.source_timestamp as "Timestamp",
  ae.date_of_receiving as "Date Of Receiving",
  ml.lift_number as "Lift Number",
  ae.entry_type as "Type",
  po.po_number as "Po Number",
  ae.bill_no as "Bill No.",
  v.name as "Party Name",
  p.name as "Product Name",
  ae.quantity as "Qty",
  ae.area_lifting as "Area Lifting",
  ae.lead_time_days as "Lead Time To Reach Factory",
  ae.truck_no as "Truck No.",
  ae.driver_no as "Driver No.",
  t.name as "Transporter Name",
  ae.bill_image_path as "Bill Image",
  ae.bilty_no as "Bilty No.",
  ae.rate_type as "Type Of Rate",
  ae.rate as "Rate",
  ae.truck_quantity as "Truck Qty",
  ae.bilty_image_path as "Bilty Image",
  ae.quantity_difference_status as "Qty Difference Status",
  ae.difference_quantity as "Difference Qty",
  ae.weight_slip_copy_path as "Weight Slip Copy (Storage Path)",
  ae.total_freight as "Total Freight",
  ae.actual_1_at as "Actual 1",
  ae.status as "Status",
  ae.remark_1 as "Remark 1",
  ae.current_stage,
  stage.planned_at,
  stage.actual_at,
  case
    when stage.actual_at is not null then stage.delay_minutes
    when stage.planned_at is not null then greatest(0, floor(extract(epoch from (now() - stage.planned_at)) / 60)::integer)
    else null
  end as delay_minutes,
  case
    when stage.planned_at is null then 'not_planned'
    when stage.actual_at is null and now() <= stage.planned_at then 'pending'
    when stage.actual_at is null and now() > stage.planned_at then 'delayed'
    when stage.actual_at <= stage.planned_at then 'on_time'
    else 'delayed'
  end as delay_status,
  ae.created_at,
  ae.updated_at
from public.account_entries ae
join public.material_lifts ml on ml.id = ae.lift_id
join public.purchase_orders po on po.id = ae.purchase_order_id
join public.vendors v on v.id = ae.vendor_id
left join public.products p on p.id = ae.product_id
left join public.transporters t on t.id = ae.transporter_id
left join lateral (
  select le.planned_at, le.actual_at, le.delay_minutes
  from public.lifecycle_stage_events le
  where le.account_entry_id = ae.id
    and le.stage_code = case ae.current_stage
      when 'audit' then 'accounts_audit'
      when 'rectify' then 'accounts_rectify'
      when 'reaudit' then 'accounts_reaudit'
      else 'tally_entry'
    end
  order by le.attempt_no desc, le.created_at desc
  limit 1
) stage on true;

create or replace view public.fullkitting_status
with (security_invoker = true)
as
select
  i.id as indent_id,
  i.firm_id,
  i.indent_no,
  i.status as indent_status,
  exists (
    select 1 from public.indent_approvals ia
    where ia.indent_id = i.id and ia.decision = 'approved'
  ) as management_approved,
  exists (
    select 1 from public.purchase_orders po
    where po.indent_id = i.id and po.status <> 'cancelled'
  ) as po_created,
  exists (
    select 1
    from public.purchase_orders po
    join public.material_lifts ml on ml.purchase_order_id = po.id
    where po.indent_id = i.id and ml.status <> 'cancelled'
  ) as material_lifted,
  exists (
    select 1
    from public.purchase_orders po
    join public.material_lifts ml on ml.purchase_order_id = po.id
    join public.material_receipts mr on mr.lift_id = ml.id
    where po.indent_id = i.id
  ) as material_received,
  exists (
    select 1
    from public.purchase_orders po
    join public.material_lifts ml on ml.purchase_order_id = po.id
    join public.bilty_receipts br on br.lift_id = ml.id
    where po.indent_id = i.id
  ) as bilty_received,
  not exists (
    select 1
    from public.purchase_orders po
    join public.material_lifts ml on ml.purchase_order_id = po.id
    join public.purchase_mismatches pm on pm.lift_id = ml.id
    where po.indent_id = i.id and pm.status in ('open', 'under_review')
  ) as mismatch_clear,
  exists (
    select 1
    from public.purchase_orders po
    join public.account_entries ae on ae.purchase_order_id = po.id
    where po.indent_id = i.id and ae.current_stage = 'completed'
  ) as accounts_completed
from public.purchase_indents i;

create or replace view public.dashboard_summary
with (security_invoker = true)
as
select
  f.id as firm_id,
  f.name as firm_name,
  (select count(*) from public.purchase_indents i where i.firm_id = f.id and i.status = 'pending_approval') as pending_indents,
  (select count(*) from public.purchase_orders po where po.firm_id = f.id and po.status in ('draft', 'issued', 'partially_lifted')) as open_purchase_orders,
  (select count(*) from public.material_lifts ml where ml.firm_id = f.id and ml.status in ('planned', 'lifted', 'in_transit')) as open_lifts,
  (select count(*) from public.purchase_mismatches pm where pm.firm_id = f.id and pm.status in ('open', 'under_review')) as open_mismatches,
  (select count(*) from public.account_entries ae where ae.firm_id = f.id and ae.current_stage <> 'completed') as pending_accounts,
  (select count(*) from public.lifecycle_stage_events le where le.firm_id = f.id and le.actual_at is null and le.planned_at < now()) as delayed_stages
from public.firms f
where f.is_active;

grant select on public.purchase_lifecycle_report, public.po_history, public.account_entry_details,
  public.fullkitting_status, public.dashboard_summary to authenticated;

-- These legacy reporting views are not used by the current Supabase-backed app.
-- Keep fresh schema runs aligned with the production database state.
drop view if exists public.account_entry_details;
drop view if exists public.dashboard_summary;
drop view if exists public.fullkitting_status;
drop view if exists public.po_history;
drop view if exists public.purchase_lifecycle_report;

-- -----------------------------------------------------------------------------
-- Private Storage buckets and firm-folder RLS
-- Required object path: {firm_uuid}/{entity}/{record_uuid}/{filename}
-- Store this object path in *_path columns; generate signed URLs at view time.
-- -----------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('purchase-documents', 'purchase-documents', false, 20971520, null),
  ('lab-reports', 'lab-reports', false, 20971520, null),
  ('account-documents', 'account-documents', false, 20971520, null),
  ('return-documents', 'return-documents', false, 20971520, null),
  ('debit-notes', 'debit-notes', false, 20971520, null)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists purchase_files_select on storage.objects;
create policy purchase_files_select on storage.objects
for select to authenticated
using (
  bucket_id in ('purchase-documents', 'lab-reports', 'account-documents', 'return-documents', 'debit-notes')
  and private.has_firm_permission_text((storage.foldername(name))[1], 'view')
);

drop policy if exists purchase_files_insert on storage.objects;
create policy purchase_files_insert on storage.objects
for insert to authenticated
with check (
  bucket_id in ('purchase-documents', 'lab-reports', 'account-documents', 'return-documents', 'debit-notes')
  and private.has_firm_permission_text((storage.foldername(name))[1], 'create')
);

drop policy if exists purchase_files_update on storage.objects;
create policy purchase_files_update on storage.objects
for update to authenticated
using (
  bucket_id in ('purchase-documents', 'lab-reports', 'account-documents', 'return-documents', 'debit-notes')
  and private.has_firm_permission_text((storage.foldername(name))[1], 'edit')
)
with check (
  bucket_id in ('purchase-documents', 'lab-reports', 'account-documents', 'return-documents', 'debit-notes')
  and private.has_firm_permission_text((storage.foldername(name))[1], 'edit')
);

drop policy if exists purchase_files_delete on storage.objects;
create policy purchase_files_delete on storage.objects
for delete to authenticated
using (
  bucket_id in ('purchase-documents', 'lab-reports', 'account-documents', 'return-documents', 'debit-notes')
  and private.has_firm_permission_text((storage.foldername(name))[1], 'edit')
);

commit;

-- -----------------------------------------------------------------------------
-- Single-table User Management
-- The application server owns user CRUD; Supabase Auth is not used by this UI.
-- -----------------------------------------------------------------------------

begin;

create table if not exists public.users_management (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms(id) on delete restrict,
  full_name text not null check (btrim(full_name) <> ''),
  username text not null check (btrim(username) <> ''),
  email text,
  password text not null check (btrim(password) <> ''),
  role text not null default 'User' check (role in ('User', 'Admin')),
  page_access text not null default 'All Pages',
  permissions text[] not null default '{}',
  phone text,
  department text,
  is_active boolean not null default true,
  can_view boolean not null default true,
  can_create boolean not null default false,
  can_edit boolean not null default false,
  can_approve boolean not null default false,
  last_active_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists users_management_firm_username_key
  on public.users_management (firm_id, lower(username));
create unique index if not exists users_management_email_key
  on public.users_management (lower(email))
  where email is not null and btrim(email) <> '';
create index if not exists users_management_firm_active_idx
  on public.users_management (firm_id, is_active);

drop trigger if exists set_users_management_updated_at on public.users_management;
create trigger set_users_management_updated_at
before update on public.users_management
for each row execute function public.set_updated_at();

alter table public.users_management enable row level security;
revoke all on table public.users_management from public, anon, authenticated;

drop policy if exists users_management_no_direct_client_access on public.users_management;
create policy users_management_no_direct_client_access
on public.users_management
for all
to anon, authenticated
using (false)
with check (false);

create or replace function private.has_firm_permission(
  target_firm_id uuid,
  required_permission text default 'view'
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.users_management um
    where um.id = (select auth.uid())
      and um.firm_id = target_firm_id
      and um.is_active
      and case required_permission
        when 'view' then um.can_view
        when 'create' then um.can_create
        when 'edit' then um.can_edit
        when 'approve' then um.can_approve
        else false
      end
  );
$$;

alter table public.account_workflow_events drop constraint if exists account_workflow_events_acted_by_fkey;
alter table public.account_workflow_events add constraint account_workflow_events_acted_by_fkey foreign key (acted_by) references public.users_management(id) on delete set null;
alter table public.bilty_receipts drop constraint if exists bilty_receipts_received_by_fkey;
alter table public.bilty_receipts add constraint bilty_receipts_received_by_fkey foreign key (received_by) references public.users_management(id) on delete set null;
alter table public.debit_notes drop constraint if exists debit_notes_created_by_fkey;
alter table public.debit_notes add constraint debit_notes_created_by_fkey foreign key (created_by) references public.users_management(id) on delete set null;
alter table public.indent_approvals drop constraint if exists indent_approvals_decided_by_fkey;
alter table public.indent_approvals add constraint indent_approvals_decided_by_fkey foreign key (decided_by) references public.users_management(id) on delete set null;
alter table public.lab_tests drop constraint if exists lab_tests_tested_by_fkey;
alter table public.lab_tests add constraint lab_tests_tested_by_fkey foreign key (tested_by) references public.users_management(id) on delete set null;
alter table public.lifecycle_stage_events drop constraint if exists lifecycle_stage_events_completed_by_fkey;
alter table public.lifecycle_stage_events add constraint lifecycle_stage_events_completed_by_fkey foreign key (completed_by) references public.users_management(id) on delete set null;
alter table public.material_receipts drop constraint if exists material_receipts_received_by_fkey;
alter table public.material_receipts add constraint material_receipts_received_by_fkey foreign key (received_by) references public.users_management(id) on delete set null;
alter table public.order_cancellations drop constraint if exists order_cancellations_decided_by_fkey;
alter table public.order_cancellations add constraint order_cancellations_decided_by_fkey foreign key (decided_by) references public.users_management(id) on delete set null;
alter table public.order_cancellations drop constraint if exists order_cancellations_requested_by_fkey;
alter table public.order_cancellations add constraint order_cancellations_requested_by_fkey foreign key (requested_by) references public.users_management(id) on delete set null;
alter table public.purchase_indents drop constraint if exists purchase_indents_requested_by_fkey;
alter table public.purchase_indents add constraint purchase_indents_requested_by_fkey foreign key (requested_by) references public.users_management(id) on delete set null;
alter table public.purchase_mismatches drop constraint if exists purchase_mismatches_assigned_to_fkey;
alter table public.purchase_mismatches add constraint purchase_mismatches_assigned_to_fkey foreign key (assigned_to) references public.users_management(id) on delete set null;
alter table public.purchase_mismatches drop constraint if exists purchase_mismatches_resolved_by_fkey;
alter table public.purchase_mismatches add constraint purchase_mismatches_resolved_by_fkey foreign key (resolved_by) references public.users_management(id) on delete set null;
alter table public.purchase_orders drop constraint if exists purchase_orders_created_by_fkey;
alter table public.purchase_orders add constraint purchase_orders_created_by_fkey foreign key (created_by) references public.users_management(id) on delete set null;
alter table public.purchase_return_approvals drop constraint if exists purchase_return_approvals_decided_by_fkey;
alter table public.purchase_return_approvals add constraint purchase_return_approvals_decided_by_fkey foreign key (decided_by) references public.users_management(id) on delete set null;
alter table public.purchase_returns drop constraint if exists purchase_returns_requested_by_fkey;
alter table public.purchase_returns add constraint purchase_returns_requested_by_fkey foreign key (requested_by) references public.users_management(id) on delete set null;

create index if not exists idx_account_workflow_events_acted_by on public.account_workflow_events (acted_by);
create index if not exists idx_bilty_receipts_received_by on public.bilty_receipts (received_by);
create index if not exists idx_debit_notes_created_by on public.debit_notes (created_by);
create index if not exists idx_indent_approvals_decided_by on public.indent_approvals (decided_by);
create index if not exists idx_lab_tests_tested_by on public.lab_tests (tested_by);
create index if not exists idx_lifecycle_stage_events_completed_by on public.lifecycle_stage_events (completed_by);
create index if not exists idx_material_receipts_received_by on public.material_receipts (received_by);
create index if not exists idx_order_cancellations_decided_by on public.order_cancellations (decided_by);
create index if not exists idx_order_cancellations_requested_by on public.order_cancellations (requested_by);
create index if not exists idx_purchase_indents_requested_by on public.purchase_indents (requested_by);
create index if not exists idx_purchase_mismatches_assigned_to on public.purchase_mismatches (assigned_to);
create index if not exists idx_purchase_mismatches_resolved_by on public.purchase_mismatches (resolved_by);
create index if not exists idx_purchase_orders_created_by on public.purchase_orders (created_by);
create index if not exists idx_purchase_return_approvals_decided_by on public.purchase_return_approvals (decided_by);
create index if not exists idx_purchase_returns_requested_by on public.purchase_returns (requested_by);

-- -----------------------------------------------------------------------------
-- Single wide dropdown master
-- Each column is an independent ordered list, matching the Google Master tab.
-- -----------------------------------------------------------------------------

create table if not exists public.master (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms(id) on delete restrict,
  vendor_name text,
  raw_material_name text,
  transporter_name text,
  generated_by text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint master_has_value check (
    nullif(btrim(vendor_name), '') is not null
    or nullif(btrim(raw_material_name), '') is not null
    or nullif(btrim(transporter_name), '') is not null
    or nullif(btrim(generated_by), '') is not null
  )
);

create unique index if not exists uq_master_vendor_per_firm
  on public.master (firm_id, lower(vendor_name)) where nullif(btrim(vendor_name), '') is not null;
create unique index if not exists uq_master_raw_material_per_firm
  on public.master (firm_id, lower(raw_material_name)) where nullif(btrim(raw_material_name), '') is not null;
create unique index if not exists uq_master_transporter_per_firm
  on public.master (firm_id, lower(transporter_name)) where nullif(btrim(transporter_name), '') is not null;
create unique index if not exists uq_master_generated_by_per_firm
  on public.master (firm_id, lower(generated_by)) where nullif(btrim(generated_by), '') is not null;
create index if not exists idx_master_firm_sort on public.master (firm_id, sort_order);

create or replace function public.set_master_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_master_updated_at on public.master;
create trigger trg_master_updated_at
before update on public.master
for each row execute function public.set_master_updated_at();

alter table public.master disable row level security;
revoke all on public.master from public, anon, authenticated;
grant select, insert, update, delete on public.master to service_role;

drop view if exists public.master_dropdown_options;

alter table public.account_entries drop constraint if exists account_entries_product_id_fkey;
alter table public.account_entries add constraint account_entries_product_id_fkey foreign key (product_id) references public.master(id) on delete restrict;
alter table public.account_entries drop constraint if exists account_entries_transporter_id_fkey;
alter table public.account_entries add constraint account_entries_transporter_id_fkey foreign key (transporter_id) references public.master(id) on delete set null;
alter table public.account_entries drop constraint if exists account_entries_vendor_id_fkey;
alter table public.account_entries add constraint account_entries_vendor_id_fkey foreign key (vendor_id) references public.master(id) on delete restrict;
alter table public.debit_notes drop constraint if exists debit_notes_vendor_id_fkey;
alter table public.debit_notes add constraint debit_notes_vendor_id_fkey foreign key (vendor_id) references public.master(id) on delete restrict;
alter table public.material_lifts drop constraint if exists material_lifts_transporter_id_fkey;
alter table public.material_lifts add constraint material_lifts_transporter_id_fkey foreign key (transporter_id) references public.master(id) on delete set null;
alter table public.purchase_indents drop constraint if exists purchase_indents_product_id_fkey;
alter table public.purchase_indents add constraint purchase_indents_product_id_fkey foreign key (product_id) references public.master(id) on delete restrict;
alter table public.purchase_indents drop constraint if exists purchase_indents_vendor_id_fkey;
alter table public.purchase_indents add constraint purchase_indents_vendor_id_fkey foreign key (vendor_id) references public.master(id) on delete restrict;
alter table public.purchase_order_items drop constraint if exists purchase_order_items_product_id_fkey;
alter table public.purchase_order_items add constraint purchase_order_items_product_id_fkey foreign key (product_id) references public.master(id) on delete restrict;
alter table public.purchase_orders drop constraint if exists purchase_orders_vendor_id_fkey;
alter table public.purchase_orders add constraint purchase_orders_vendor_id_fkey foreign key (vendor_id) references public.master(id) on delete restrict;
alter table public.purchase_returns drop constraint if exists purchase_returns_product_id_fkey;
alter table public.purchase_returns add constraint purchase_returns_product_id_fkey foreign key (product_id) references public.master(id) on delete restrict;

drop table if exists public.products;
drop table if exists public.vendors;
drop table if exists public.transporters;

drop table if exists public.user_firm_access;
drop table if exists public.profiles;

commit;

-- Additive upgrade for Quantity + Alumina + Iron mismatch handling.
begin;

alter table public.material_receipts
  add column if not exists shortage_responsibility text not null default 'vendor'
  check (shortage_responsibility in ('vendor', 'transporter'));

alter table public.purchase_mismatches
  add column if not exists action_type text,
  add column if not exists sent_to_pr_at timestamptz,
  add column if not exists pr_remark text;
alter table public.purchase_mismatches drop constraint if exists purchase_mismatches_status_check;
alter table public.purchase_mismatches add constraint purchase_mismatches_status_check
  check (status in ('open', 'under_review', 'resolved', 'waived', 'acknowledged', 'purchase_return'));

alter table public.purchase_returns
  add column if not exists source_mismatch_lift_id uuid references public.material_lifts(id) on delete restrict;
create unique index if not exists uq_return_source_mismatch_lift
  on public.purchase_returns (source_mismatch_lift_id);

create or replace function public.reconcile_purchase_mismatches(p_lift_id uuid)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  l public.material_lifts%rowtype;
  r public.material_receipts%rowtype;
  p public.purchase_orders%rowtype;
  lab public.lab_tests%rowtype;
  c record;
  bill numeric;
  diff numeric;
  tolerance numeric;
  al numeric;
  fe numeric;
  active_types text[] := '{}';
begin
  select * into strict l from public.material_lifts where id = p_lift_id for update;
  select * into strict p from public.purchase_orders where id = l.purchase_order_id;
  select * into r from public.material_receipts where lift_id = l.id;
  if r.id is null then return; end if;
  select * into lab from public.lab_tests where material_receipt_id = r.id
    order by created_at desc, id desc limit 1;
  bill := coalesce(r.total_bill_quantity, l.quantity);
  diff := round(r.received_quantity - bill, 3);
  tolerance := case when r.shortage_responsibility = 'transporter'
    or upper(coalesce(l.lift_type, '')) in ('TO PAY', 'TRANSPORTER') then 0.10 else 0.05 end;
  if upper(r.unit) = 'KG' then tolerance := tolerance * 1000; end if;
  al := nullif(lab.parameters->>'aluminaPercent', '')::numeric;
  fe := nullif(lab.parameters->>'ironPercent', '')::numeric;

  for c in
    select * from (values
      ('Quantity Shortage', bill::text || ' ' || r.unit,
       r.received_quantity::text || ' ' || r.unit, diff, diff < -tolerance),
      ('Alumina Specification', 'Min ' || p.alumina_percent::text || '%',
       al::text || '%', null::numeric, p.alumina_percent > 0 and al is not null and al < p.alumina_percent),
      ('Iron Specification', 'Max ' || p.iron_percent::text || '%',
       fe::text || '%', null::numeric, p.iron_percent > 0 and fe is not null and fe > p.iron_percent)
    ) as checks(kind, expected, actual, difference, failed) where failed
  loop
    active_types := array_append(active_types, c.kind);
    insert into public.purchase_mismatches as existing
      (firm_id, lift_id, material_receipt_id, mismatch_type, expected_value,
       actual_value, difference_quantity, status)
    values (l.firm_id, l.id, r.id, c.kind, c.expected, c.actual, c.difference, 'open')
    on conflict (lift_id, mismatch_type) do update set
      expected_value = excluded.expected_value, actual_value = excluded.actual_value,
      difference_quantity = excluded.difference_quantity,
      status = case when existing.status = 'under_review' then 'under_review' else 'open' end,
      resolved_at = null, resolved_by = null, resolution_remark = null
    where existing.status not in ('acknowledged', 'purchase_return', 'waived');
  end loop;

  update public.purchase_mismatches set status = 'resolved', resolved_at = now(),
    resolution_remark = 'Automatically cleared: values are within the approved mismatch rules.'
  where lift_id = l.id and status in ('open', 'under_review')
    and not (mismatch_type = any(active_types));
end;
$$;

-- Both manual returns and Mismatch returns must call this in the insert transaction.
create or replace function public.next_purchase_return_number(p_firm_id uuid)
returns text language plpgsql security invoker set search_path = '' as $$
declare next_number bigint;
begin
  -- Serialize both routes without blocking foreign-key reads of the firm.
  perform 1 from public.firms where id = p_firm_id for no key update;
  if not found then raise exception 'Purchase Return firm was not found'; end if;
  select coalesce(max(substring(return_no from '^PR-([0-9]{1,9})$')::bigint), 0) + 1
    into next_number from public.purchase_returns where firm_id = p_firm_id;
  return 'PR-' || lpad(next_number::text, greatest(3, length(next_number::text)), '0');
end;
$$;
revoke all on function public.next_purchase_return_number(uuid) from public, anon, authenticated;
grant execute on function public.next_purchase_return_number(uuid) to service_role;

create or replace function public.act_on_lift_mismatch(
  p_lift_number text, p_action text, p_remark text default null, p_return_qty numeric default null
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  l public.material_lifts%rowtype;
  r public.material_receipts%rowtype;
  product uuid;
  return_id uuid;
  desired_status text;
begin
  if p_action not in ('acknowledge', 'purchase_return') then
    raise exception 'Invalid mismatch action';
  end if;
  select * into strict l from public.material_lifts where lift_number = p_lift_number for update;
  desired_status := case when p_action = 'acknowledge' then 'acknowledged' else 'purchase_return' end;
  if not exists (select 1 from public.purchase_mismatches where lift_id = l.id
    and status in ('open', 'under_review') and mismatch_type in
      ('Quantity Shortage', 'Alumina Specification', 'Iron Specification')) then
    if exists (select 1 from public.purchase_mismatches where lift_id = l.id and status = desired_status) then
      return jsonb_build_object('success', true, 'status', desired_status);
    end if;
    raise exception 'This lift no longer has an active mismatch. Refresh the page.';
  end if;

  if p_action = 'purchase_return' then
    if nullif(btrim(p_remark), '') is null then raise exception 'Purchase Return remark is required'; end if;
    select * into strict r from public.material_receipts where lift_id = l.id;
    if p_return_qty is null or p_return_qty <= 0 or p_return_qty > r.received_quantity then
      raise exception 'Return quantity must be positive and cannot exceed received quantity';
    end if;
    select product_id into product from public.purchase_order_items
      where purchase_order_id = l.purchase_order_id
      order by (id = l.po_item_id) desc nulls last, id limit 1;
    if product is null then raise exception 'Linked PO product was not found'; end if;
    insert into public.purchase_returns
      (firm_id, return_no, purchase_order_id, lift_id, material_receipt_id, product_id,
       quantity, unit, reason, status, source_mismatch_lift_id)
    values (l.firm_id, public.next_purchase_return_number(l.firm_id),
      l.purchase_order_id, l.id, r.id, product, p_return_qty, r.unit, btrim(p_remark),
      'draft', l.id)
    on conflict (source_mismatch_lift_id) do nothing returning id into return_id;
  end if;

  update public.purchase_mismatches set status = desired_status,
    action_type = case when p_action = 'acknowledge' then 'Manual Acknowledge' else 'Purchase Return' end,
    resolved_at = now(),
    resolution_remark = case when p_action = 'acknowledge' then 'Marked as proper by user' else btrim(p_remark) end,
    sent_to_pr_at = case when p_action = 'purchase_return' then now() else null end,
    pr_remark = case when p_action = 'purchase_return' then btrim(p_remark) else null end
  where lift_id = l.id and status in ('open', 'under_review')
    and mismatch_type in ('Quantity Shortage', 'Alumina Specification', 'Iron Specification');
  return jsonb_build_object('success', true, 'status', desired_status, 'returnId', return_id);
end;
$$;

revoke all on function public.reconcile_purchase_mismatches(uuid) from public, anon, authenticated;
revoke all on function public.act_on_lift_mismatch(text, text, text, numeric) from public, anon, authenticated;
grant execute on function public.reconcile_purchase_mismatches(uuid) to service_role;
grant execute on function public.act_on_lift_mismatch(text, text, text, numeric) to service_role;

-- Existing entries are rechecked without creating test records.
do $$ declare l record; begin
  for l in select lift_id from public.material_receipts order by lift_id loop
    perform public.reconcile_purchase_mismatches(l.lift_id);
  end loop;
end $$;
commit;

-- Manual Purchase Return form: serial numbers, document and transport details.
begin;
alter table public.purchase_returns
  add column if not exists product_rate numeric(16,2),
  add column if not exists total_quantity numeric(14,3),
  add column if not exists previous_return_quantity numeric(14,3),
  add column if not exists bill_number text,
  add column if not exists bill_image_path text,
  add column if not exists weight_slip_copy_path text,
  add column if not exists transporter_name text,
  add column if not exists vehicle_number text,
  add column if not exists credit_note_image_path text,
  add column if not exists client_request_id uuid;
create unique index if not exists uq_purchase_return_client_request
  on public.purchase_returns (client_request_id);

-- Apply the same remaining-quantity rule to manual and Mismatch-origin returns.
create or replace function public.check_purchase_return_quantity()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare received numeric; already_returned numeric;
begin
  if new.lift_id is null or new.status = 'rejected' then return new; end if;
  perform 1 from public.material_lifts where id = new.lift_id for update;
  select received_quantity into received from public.material_receipts where lift_id = new.lift_id;
  if received is null then raise exception 'A Material Receipt is required before a purchase return'; end if;
  select coalesce(sum(quantity), 0) into already_returned from public.purchase_returns
    where lift_id = new.lift_id and id <> new.id and status <> 'rejected';
  if new.quantity > received - already_returned then
    raise exception 'Return quantity exceeds the remaining received quantity';
  end if;
  return new;
end;
$$;
revoke all on function public.check_purchase_return_quantity() from public, anon, authenticated;
drop trigger if exists check_purchase_return_quantity on public.purchase_returns;
create trigger check_purchase_return_quantity before insert or update of quantity, status, lift_id
  on public.purchase_returns for each row execute function public.check_purchase_return_quantity();

create or replace function public.create_manual_purchase_return(
  p_request_id uuid, p_lift_number text, p_quantity numeric, p_reason text,
  p_product_rate numeric, p_bill_number text default null,
  p_transporter_name text default null, p_vehicle_number text default null,
  p_credit_note_image_path text default null
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  l public.material_lifts%rowtype;
  r public.material_receipts%rowtype;
  item public.purchase_order_items%rowtype;
  existing public.purchase_returns%rowtype;
  previous_qty numeric;
  new_number text;
  new_id uuid;
begin
  if p_request_id is null then raise exception 'Request ID is required'; end if;
  if nullif(btrim(p_reason), '') is null then raise exception 'Return reason is required'; end if;
  if p_product_rate is null or p_product_rate < 0 then raise exception 'Product rate cannot be negative'; end if;
  select * into strict l from public.material_lifts where lift_number = btrim(p_lift_number) for update;
  select * into existing from public.purchase_returns where client_request_id = p_request_id;
  if existing.id is not null then
    if existing.lift_id <> l.id or existing.quantity <> p_quantity or existing.reason <> btrim(p_reason) then
      raise exception 'Request ID was already used for different return details';
    end if;
    return jsonb_build_object('success', true, 'id', existing.id, 'returnNumber', existing.return_no);
  end if;
  select * into r from public.material_receipts where lift_id = l.id;
  if r.id is null then raise exception 'Record Material Receipt before creating a purchase return'; end if;
  select coalesce(sum(quantity), 0) into previous_qty from public.purchase_returns
    where lift_id = l.id and status <> 'rejected';
  if p_quantity is null or p_quantity <= 0 or p_quantity <> round(p_quantity, 3)
    or p_quantity > r.received_quantity - previous_qty then
    raise exception 'Return quantity must be positive and cannot exceed the remaining received quantity';
  end if;
  select * into item from public.purchase_order_items where purchase_order_id = l.purchase_order_id
    order by (id = l.po_item_id) desc nulls last, id limit 1;
  if item.id is null then raise exception 'Linked PO product was not found'; end if;
  if nullif(p_credit_note_image_path, '') is not null
    and p_credit_note_image_path not like 'purchase-documents/' || l.firm_id::text || '/%' then
    raise exception 'Credit note image must belong to the same firm';
  end if;

  new_number := public.next_purchase_return_number(l.firm_id);
  insert into public.purchase_returns (
    firm_id, return_no, purchase_order_id, lift_id, material_receipt_id, product_id,
    quantity, unit, reason, status, product_rate, total_quantity, previous_return_quantity,
    bill_number, bill_image_path, weight_slip_copy_path, transporter_name, vehicle_number,
    credit_note_image_path, client_request_id
  ) values (
    l.firm_id, new_number, l.purchase_order_id, l.id, r.id, item.product_id,
    p_quantity, r.unit, btrim(p_reason), 'pending_approval', p_product_rate, r.received_quantity, previous_qty,
    nullif(btrim(p_bill_number), ''), l.bill_image_path, r.weight_slip_copy_path,
    nullif(btrim(p_transporter_name), ''), nullif(upper(btrim(p_vehicle_number)), ''),
    nullif(p_credit_note_image_path, ''), p_request_id
  ) returning id into new_id;
  return jsonb_build_object('success', true, 'id', new_id, 'returnNumber', new_number);
end;
$$;
revoke all on function public.create_manual_purchase_return(uuid, text, numeric, text, numeric, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.create_manual_purchase_return(uuid, text, numeric, text, numeric, text, text, text, text)
  to service_role;
commit;

-- Resolve -> Accounts Audit, PR -> Purchase Return. No placeholder Bilty records.
begin;
alter table public.account_entries alter column bilty_receipt_id drop not null;
alter table public.account_entries add column if not exists mismatch_resolved_at timestamptz;
alter table public.account_entries drop constraint if exists account_entry_source_required;
alter table public.account_entries add constraint account_entry_source_required
  check (bilty_receipt_id is not null or mismatch_resolved_at is not null);

create or replace function public.link_resolved_account_to_bilty()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  update public.account_entries set bilty_receipt_id = new.id
    where lift_id = new.lift_id and bilty_receipt_id is null and mismatch_resolved_at is not null;
  return new;
end;
$$;
revoke all on function public.link_resolved_account_to_bilty() from public, anon, authenticated;
-- AFTER triggers run in name order; attach the real Bilty before the existing sync upsert.
drop trigger if exists a_link_resolved_account_to_bilty on public.bilty_receipts;
create trigger a_link_resolved_account_to_bilty after insert or update of bilty_received_at
  on public.bilty_receipts for each row execute function public.link_resolved_account_to_bilty();

create or replace function public.review_lift_mismatch(
  p_lift_number text, p_action text, p_remark text default null, p_return_qty numeric default null
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  l public.material_lifts%rowtype;
  r public.material_receipts%rowtype;
  p public.purchase_orders%rowtype;
  item public.purchase_order_items%rowtype;
  b public.bilty_receipts%rowtype;
  account_id uuid;
  result jsonb;
begin
  if p_action not in ('resolve', 'acknowledge', 'purchase_return') then raise exception 'Invalid review action'; end if;
  select * into strict l from public.material_lifts where lift_number = p_lift_number for update;
  if p_action = 'purchase_return' then
    return public.act_on_lift_mismatch(p_lift_number, 'purchase_return', p_remark, p_return_qty)
      || jsonb_build_object('destination', 'purchase_return');
  end if;

  select id into account_id from public.account_entries where lift_id = l.id
    and mismatch_resolved_at is not null order by created_at, id limit 1;
  if account_id is not null and not exists (select 1 from public.purchase_mismatches
    where lift_id = l.id and status in ('open', 'under_review'))
    and exists (select 1 from public.purchase_mismatches where lift_id = l.id
      and status = 'acknowledged' and action_type = 'Resolved to Accounts Audit') then
    return jsonb_build_object('success', true, 'status', 'acknowledged',
      'destination', 'accounts_audit', 'accountId', account_id);
  end if;

  result := public.act_on_lift_mismatch(p_lift_number, 'acknowledge', p_remark, null);
  select * into strict r from public.material_receipts where lift_id = l.id;
  select * into strict p from public.purchase_orders where id = l.purchase_order_id;
  select * into item from public.purchase_order_items where purchase_order_id = p.id
    order by (id = l.po_item_id) desc nulls last, id limit 1;
  if item.id is null then raise exception 'Linked PO product was not found'; end if;
  select * into b from public.bilty_receipts where lift_id = l.id order by created_at desc, id desc limit 1;
  select id into account_id from public.account_entries where lift_id = l.id order by created_at, id limit 1 for update;

  if account_id is null then
    insert into public.account_entries (
      firm_id, bilty_receipt_id, lift_id, purchase_order_id, vendor_id, product_id, transporter_id,
      date_of_receiving, entry_type, bill_no, quantity, area_lifting, lead_time_days,
      truck_no, driver_no, bill_image_path, bilty_no, rate_type, rate, truck_quantity,
      bilty_image_path, quantity_difference_status, difference_quantity, weight_slip_copy_path,
      total_freight, current_stage, status, remark_1, mismatch_resolved_at
    ) values (
      l.firm_id, b.id, l.id, p.id, p.vendor_id, item.product_id, l.transporter_id,
      r.received_at, l.lift_type, coalesce(nullif(r.bill_number, ''), nullif(l.bill_no, ''), l.lift_number),
      r.received_quantity, l.area_lifting, l.lead_time_days, l.truck_no, l.driver_no,
      coalesce(b.bill_image_path, l.bill_image_path), b.bilty_no, coalesce(b.rate_type, l.rate_type),
      coalesce(item.rate, l.rate, 0), coalesce(r.truck_quantity, l.truck_quantity), b.bilty_image_path,
      r.quantity_difference_status, r.received_quantity - coalesce(r.total_bill_quantity, l.quantity),
      r.weight_slip_copy_path, b.total_freight, 'audit', 'Pending Audit',
      coalesce(nullif(btrim(p_remark), ''), 'Mismatch resolved; sent to Accounts Audit.'), now()
    ) returning id into account_id;
  else
    update public.account_entries set current_stage = 'audit', status = 'Pending Audit',
      actual_1_at = null, mismatch_resolved_at = now(),
      remark_1 = coalesce(nullif(btrim(p_remark), ''), 'Mismatch resolved; sent to Accounts Audit.')
    where id = account_id;
  end if;
  update public.purchase_mismatches set action_type = 'Resolved to Accounts Audit',
    resolution_remark = coalesce(nullif(btrim(p_remark), ''), 'Resolved and sent to Accounts Audit.')
    where lift_id = l.id and status = 'acknowledged'
      and mismatch_type in ('Quantity Shortage', 'Alumina Specification', 'Iron Specification');
  return result || jsonb_build_object('destination', 'accounts_audit', 'accountId', account_id);
end;
$$;
revoke all on function public.review_lift_mismatch(text, text, text, numeric) from public, anon, authenticated;
grant execute on function public.review_lift_mismatch(text, text, text, numeric) to service_role;
grant execute on function public.link_resolved_account_to_bilty() to service_role;
commit;

create or replace function public.finalize_purchase_return(
  p_return_id uuid, p_request_id uuid, p_lift_number text, p_quantity numeric, p_reason text,
  p_product_rate numeric, p_bill_number text default null,
  p_transporter_name text default null, p_vehicle_number text default null,
  p_credit_note_image_path text default null
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  l public.material_lifts%rowtype;
  r public.material_receipts%rowtype;
  existing public.purchase_returns%rowtype;
  previous_qty numeric;
begin
  if p_request_id is null then raise exception 'Request ID is required'; end if;
  if nullif(btrim(p_reason), '') is null then raise exception 'Return reason is required'; end if;
  if p_product_rate is null or p_product_rate < 0 then raise exception 'Product rate cannot be negative'; end if;
  -- Use the same lock order as manual and Mismatch creation: lift, then return.
  select * into strict l from public.material_lifts where lift_number = btrim(p_lift_number) for update;
  select * into strict existing from public.purchase_returns where id = p_return_id for update;
  if existing.lift_id is distinct from l.id or existing.firm_id <> l.firm_id then
    raise exception 'Return does not belong to the selected lift';
  end if;
  if existing.status <> 'draft' then
    if existing.client_request_id = p_request_id and existing.quantity = p_quantity
      and existing.reason = btrim(p_reason) and existing.product_rate = p_product_rate then
      return jsonb_build_object('success', true, 'id', existing.id, 'returnNumber', existing.return_no);
    end if;
    raise exception 'This return has already been finalized. Refresh the page.';
  end if;
  select * into strict r from public.material_receipts where lift_id = l.id;
  select coalesce(sum(quantity), 0) into previous_qty from public.purchase_returns
    where lift_id = l.id and id <> existing.id and status <> 'rejected';
  if p_quantity is null or p_quantity <= 0 or p_quantity <> round(p_quantity, 3)
    or p_quantity > r.received_quantity - previous_qty then
    raise exception 'Return quantity must be positive and cannot exceed the remaining received quantity';
  end if;
  if nullif(p_credit_note_image_path, '') is not null
    and p_credit_note_image_path not like 'purchase-documents/' || l.firm_id::text || '/%' then
    raise exception 'Credit note image must belong to the same firm';
  end if;
  update public.purchase_returns set
    quantity = p_quantity, reason = btrim(p_reason), product_rate = p_product_rate,
    total_quantity = r.received_quantity, previous_return_quantity = previous_qty,
    bill_number = nullif(btrim(p_bill_number), ''), bill_image_path = l.bill_image_path,
    weight_slip_copy_path = r.weight_slip_copy_path,
    transporter_name = nullif(btrim(p_transporter_name), ''),
    vehicle_number = nullif(upper(btrim(p_vehicle_number)), ''),
    credit_note_image_path = coalesce(nullif(p_credit_note_image_path, ''), credit_note_image_path),
    client_request_id = p_request_id, status = 'pending_approval', updated_at = now()
    where id = existing.id;
  return jsonb_build_object('success', true, 'id', existing.id, 'returnNumber', existing.return_no);
end;
$$;
revoke all on function public.finalize_purchase_return(uuid, uuid, text, numeric, text, numeric, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.finalize_purchase_return(uuid, uuid, text, numeric, text, numeric, text, text, text, text)
  to service_role;

-- Approve/reject finalized returns atomically, retaining the same PR in both histories.
begin;
create or replace function public.decide_purchase_return(p_return_id uuid, p_decision text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  lift uuid;
  existing public.purchase_returns%rowtype;
begin
  if p_decision is null or p_decision not in ('approved', 'rejected') then
    raise exception 'Select Approve or Reject';
  end if;
  select lift_id into strict lift from public.purchase_returns where id = p_return_id;
  -- Same lock order as creation/finalization and the remaining-quantity guard.
  perform 1 from public.material_lifts where id = lift for update;
  select * into strict existing from public.purchase_returns where id = p_return_id for update;
  if existing.status = p_decision then
    return jsonb_build_object('success', true, 'returnNumber', existing.return_no, 'status', existing.status);
  end if;
  if existing.status <> 'pending_approval' then
    raise exception 'Only returns awaiting approval can be approved or rejected. Refresh the page.';
  end if;
  insert into public.purchase_return_approvals (firm_id, purchase_return_id, decision, decided_at)
    values (existing.firm_id, existing.id, p_decision, now());
  update public.purchase_returns set status = p_decision, updated_at = now() where id = existing.id;
  return jsonb_build_object('success', true, 'returnNumber', existing.return_no, 'status', p_decision);
end;
$$;
revoke all on function public.decide_purchase_return(uuid, text) from public, anon, authenticated;
grant execute on function public.decide_purchase_return(uuid, text) to service_role;
commit;
