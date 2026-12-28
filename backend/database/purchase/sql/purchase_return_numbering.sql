-- Shared PR numbering for manual Add Return and Mismatch submissions.
-- Apply after purchase_return_details.sql and mismatch_review_routing.sql.
begin;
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

revoke all on function public.act_on_lift_mismatch(text, text, text, numeric) from public, anon, authenticated;
grant execute on function public.act_on_lift_mismatch(text, text, text, numeric) to service_role;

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
