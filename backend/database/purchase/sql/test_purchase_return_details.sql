-- All test records and actions are rolled back.
begin;
do $$
declare
  f uuid; vendor uuid; product uuid;
  po uuid := gen_random_uuid(); lift uuid := gen_random_uuid(); receipt uuid := gen_random_uuid();
  request uuid := gen_random_uuid(); request2 uuid := gen_random_uuid();
  lift_no text := 'TEST-MANUAL-RETURN-' || gen_random_uuid()::text;
  result jsonb; again jsonb; saved public.purchase_returns%rowtype;
  previous_number bigint; mismatch_number text;
begin
  select firm_id, vendor_id into strict f, vendor from public.purchase_orders limit 1;
  select product_id into strict product from public.purchase_order_items where firm_id = f limit 1;
  insert into public.purchase_orders (id, firm_id, po_number, vendor_id)
    values (po, f, 'TEST-' || po::text, vendor);
  insert into public.purchase_order_items (firm_id, purchase_order_id, product_id, quantity, rate)
    values (f, po, product, 10, 100);
  insert into public.material_lifts (id, firm_id, purchase_order_id, lift_number, quantity, bill_no)
    values (lift, f, po, lift_no, 10, 'BILL-TEST');
  insert into public.material_receipts (id, firm_id, lift_id, received_quantity)
    values (receipt, f, lift, 10);

  result := public.create_manual_purchase_return(request, lift_no, 3, 'Quality Rejection',
    125, 'BILL-TEST', 'Test Transporter', 'cg01aa1234', 'purchase-documents/' || f::text || '/test-credit.png');
  again := public.create_manual_purchase_return(request, lift_no, 3, 'Quality Rejection', 125);
  if result->>'id' <> again->>'id' then raise exception 'Retry created a duplicate return'; end if;
  select * into strict saved from public.purchase_returns where id = (result->>'id')::uuid;
  if saved.product_rate <> 125 or saved.transporter_name <> 'Test Transporter'
    or saved.vehicle_number <> 'CG01AA1234' or saved.previous_return_quantity <> 0
    or saved.total_quantity <> 10 or saved.credit_note_image_path is null
    or saved.status <> 'pending_approval' or saved.return_no !~ '^PR-[0-9]+$' then
    raise exception 'Return details were not saved correctly';
  end if;

  begin
    perform public.create_manual_purchase_return(gen_random_uuid(), lift_no, 8, 'Other', 100);
    raise exception 'Over-return was accepted';
  exception when others then
    if sqlerrm <> 'Return quantity must be positive and cannot exceed the remaining received quantity' then raise; end if;
  end;
  begin
    perform public.create_manual_purchase_return(request, lift_no, 4, 'Other', 100);
    raise exception 'Request ID reuse with changed fields was accepted';
  exception when others then
    if sqlerrm <> 'Request ID was already used for different return details' then raise; end if;
  end;
  begin
    perform public.create_manual_purchase_return(gen_random_uuid(), lift_no, 1, 'Other', 100,
      null, null, null, 'purchase-documents/wrong-firm/credit.png');
    raise exception 'Cross-firm credit image was accepted';
  exception when others then
    if sqlerrm <> 'Credit note image must belong to the same firm' then raise; end if;
  end;

  again := public.create_manual_purchase_return(request2, lift_no, 4, 'Damaged Material', 100);
  select * into strict saved from public.purchase_returns where id = (again->>'id')::uuid;
  if saved.previous_return_quantity <> 3 or saved.return_no = result->>'returnNumber' then
    raise exception 'Previous quantity or numbering is incorrect'; end if;
  previous_number := substring(saved.return_no from '^PR-([0-9]+)$')::bigint;

  insert into public.purchase_mismatches (firm_id, lift_id, material_receipt_id, mismatch_type, status)
    values (f, lift, receipt, 'Iron Specification', 'open');
  begin
    perform public.act_on_lift_mismatch(lift_no, 'purchase_return', 'Test over-return from Mismatch', 4);
    raise exception 'Mismatch bypassed the remaining-quantity rule';
  exception when others then
    if sqlerrm <> 'Return quantity exceeds the remaining received quantity' then raise; end if;
  end;
  perform public.review_lift_mismatch(lift_no, 'purchase_return', 'Test return from Mismatch', 2);
  select return_no into strict mismatch_number from public.purchase_returns where source_mismatch_lift_id = lift;
  if mismatch_number is distinct from 'PR-' || lpad((previous_number + 1)::text, greatest(3, length((previous_number + 1)::text)), '0') then
    raise exception 'Mismatch did not use the next shared PR number: %', mismatch_number;
  end if;
  perform public.review_lift_mismatch(lift_no, 'purchase_return', 'Test return from Mismatch', 2);
  if (select count(*) from public.purchase_returns where source_mismatch_lift_id = lift) <> 1 then
    raise exception 'Mismatch retry created a duplicate return';
  end if;
  again := public.create_manual_purchase_return(gen_random_uuid(), lift_no, 1, 'Other', 100);
  if again->>'returnNumber' is distinct from 'PR-' || lpad((previous_number + 2)::text, greatest(3, length((previous_number + 2)::text)), '0') then
    raise exception 'Manual return did not continue numbering after Mismatch';
  end if;
  if (select sum(quantity) from public.purchase_returns where lift_id = lift) <> 10 then
    raise exception 'Cumulative return quantity is incorrect'; end if;
end;
$$;
select 'PASS: serial PR numbers, saved fields, credit path, retries, cumulative quantities, shared Mismatch protection' as result;
rollback;
