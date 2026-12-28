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
