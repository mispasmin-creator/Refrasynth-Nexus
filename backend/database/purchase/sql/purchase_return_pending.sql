-- Incoming returns wait for the Purchase Return form before entering Approval.
begin;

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

-- Earlier Mismatch requests have not passed through the return-details form yet.
update public.purchase_returns set status = 'draft'
  where source_mismatch_lift_id is not null and status = 'pending_approval' and client_request_id is null;
commit;
