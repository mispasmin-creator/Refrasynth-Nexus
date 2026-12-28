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
