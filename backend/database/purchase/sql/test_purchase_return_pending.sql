-- The complete Pending -> Create Return -> History/Approval flow, rolled back.
begin;
do $$
declare
  f uuid; vendor uuid; product uuid;
  po uuid := gen_random_uuid(); lift uuid := gen_random_uuid(); receipt uuid := gen_random_uuid();
  lift_no text := 'TEST-PR-PENDING-' || gen_random_uuid()::text;
  request uuid := gen_random_uuid();
  result jsonb; again jsonb; incoming public.purchase_returns%rowtype; saved public.purchase_returns%rowtype;
  expected_next text;
begin
  select firm_id, vendor_id into strict f, vendor from public.purchase_orders limit 1;
  select product_id into strict product from public.purchase_order_items where firm_id = f limit 1;
  insert into public.purchase_orders (id, firm_id, po_number, vendor_id)
    values (po, f, 'TEST-' || po::text, vendor);
  insert into public.purchase_order_items (firm_id, purchase_order_id, product_id, quantity, rate)
    values (f, po, product, 10, 100);
  insert into public.material_lifts (id, firm_id, purchase_order_id, lift_number, quantity)
    values (lift, f, po, lift_no, 10);
  insert into public.material_receipts (id, firm_id, lift_id, received_quantity)
    values (receipt, f, lift, 10);
  perform public.create_manual_purchase_return(gen_random_uuid(), lift_no, 3, 'Other', 100);
  insert into public.purchase_mismatches (firm_id, lift_id, material_receipt_id, mismatch_type, status)
    values (f, lift, receipt, 'Iron Specification', 'open');
  perform public.review_lift_mismatch(lift_no, 'purchase_return', 'Iron rejection from Mismatch', 2);
  select * into strict incoming from public.purchase_returns where source_mismatch_lift_id = lift;
  if incoming.status <> 'draft' or incoming.return_no !~ '^PR-[0-9]+$' then
    raise exception 'Incoming PR must have a serial number and wait in Pending';
  end if;
  expected_next := public.next_purchase_return_number(f);
  begin
    perform public.finalize_purchase_return(incoming.id, request, lift_no, 8, 'Other', 150);
    raise exception 'Finalization accepted an over-return';
  exception when others then
    if sqlerrm <> 'Return quantity must be positive and cannot exceed the remaining received quantity' then raise; end if;
  end;
  if (select status from public.purchase_returns where id = incoming.id) <> 'draft' then
    raise exception 'Failed finalization removed the pending entry';
  end if;
  begin
    perform public.finalize_purchase_return(incoming.id, request, lift_no, 7, 'Other', 150,
      null, null, null, 'purchase-documents/wrong-firm/image.png');
    raise exception 'Cross-firm image was accepted';
  exception when others then
    if sqlerrm <> 'Credit note image must belong to the same firm' then raise; end if;
  end;
  result := public.finalize_purchase_return(incoming.id, request, lift_no, 7, 'Quality Rejection', 150,
    'BILL-123', 'Test Transporter', 'cg01aa1234', 'purchase-documents/' || f::text || '/test.png');
  select * into strict saved from public.purchase_returns where id = incoming.id;
  if saved.return_no <> incoming.return_no or result->>'returnNumber' <> incoming.return_no
    or saved.status <> 'pending_approval' or saved.quantity <> 7 or saved.product_rate <> 150
    or saved.previous_return_quantity <> 3 or saved.total_quantity <> 10
    or saved.bill_number <> 'BILL-123' or saved.vehicle_number <> 'CG01AA1234'
    or saved.transporter_name <> 'Test Transporter' or saved.credit_note_image_path is null then
    raise exception 'Finalization did not preserve the PR or save all form details';
  end if;
  if public.next_purchase_return_number(f) <> expected_next then
    raise exception 'Finalization consumed an extra PR number';
  end if;
  again := public.finalize_purchase_return(incoming.id, request, lift_no, 7, 'Quality Rejection', 150);
  if result->>'id' <> again->>'id' or (select count(*) from public.purchase_returns where lift_id = lift) <> 2 then
    raise exception 'Retry created a duplicate return';
  end if;
  begin
    perform public.finalize_purchase_return(incoming.id, gen_random_uuid(), lift_no, 1, 'Other', 100);
    raise exception 'Stale form overwrote a finalized return';
  exception when others then
    if sqlerrm <> 'This return has already been finalized. Refresh the page.' then raise; end if;
  end;
  if not exists (select 1 from public.purchase_mismatches where lift_id = lift and pr_remark = 'Iron rejection from Mismatch') then
    raise exception 'Finalization lost the original Mismatch Remark';
  end if;
end;
$$;
select 'PASS: incoming Pending, finalize same PR, Approval/History status, quantities, saved form, original remark, retry and stale protection' as result;
rollback;
