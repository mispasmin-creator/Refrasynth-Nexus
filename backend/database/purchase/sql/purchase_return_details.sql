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
