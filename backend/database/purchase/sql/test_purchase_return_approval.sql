begin;
do $$
declare
  f uuid; vendor uuid; product uuid;
  po uuid := gen_random_uuid(); lift uuid := gen_random_uuid(); receipt uuid := gen_random_uuid();
  lift_no text := 'TEST-PR-APPROVAL-' || gen_random_uuid()::text;
  manual jsonb; incoming public.purchase_returns%rowtype; result jsonb;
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
  manual := public.create_manual_purchase_return(gen_random_uuid(), lift_no, 3, 'Other', 100);
  if (select status from public.purchase_returns where id = (manual->>'id')::uuid) <> 'pending_approval' then
    raise exception 'Add Return did not enter Approval Pending';
  end if;
  insert into public.purchase_mismatches (firm_id, lift_id, material_receipt_id, mismatch_type, status)
    values (f, lift, receipt, 'Iron Specification', 'open');
  perform public.review_lift_mismatch(lift_no, 'purchase_return', 'Quality issue', 2);
  select * into strict incoming from public.purchase_returns where source_mismatch_lift_id = lift;
  begin
    perform public.decide_purchase_return(incoming.id, 'approved');
    raise exception 'Unfinalized return was approved';
  exception when others then
    if sqlerrm <> 'Only returns awaiting approval can be approved or rejected. Refresh the page.' then raise; end if;
  end;
  perform public.finalize_purchase_return(incoming.id, gen_random_uuid(), lift_no, 2, 'Other', 100);
  result := public.decide_purchase_return((manual->>'id')::uuid, 'approved');
  if result->>'status' <> 'approved' or result->>'returnNumber' <> manual->>'returnNumber' then
    raise exception 'Approval lost the PR number or decision';
  end if;
  perform public.decide_purchase_return((manual->>'id')::uuid, 'approved');
  perform public.decide_purchase_return(incoming.id, 'rejected');
  perform public.decide_purchase_return(incoming.id, 'rejected');
  if (select status from public.purchase_returns where id = incoming.id) <> 'rejected'
    or (select count(*) from public.purchase_return_approvals where purchase_return_id = incoming.id and decision = 'rejected') <> 1
    or (select count(*) from public.purchase_return_approvals where purchase_return_id = (manual->>'id')::uuid and decision = 'approved') <> 1 then
    raise exception 'Decisions or idempotent approval history were not saved';
  end if;
  begin
    perform public.decide_purchase_return(incoming.id, 'approved');
    raise exception 'Stale approval reversed a rejected return';
  exception when others then
    if sqlerrm <> 'Only returns awaiting approval can be approved or rejected. Refresh the page.' then raise; end if;
  end;
  begin
    perform public.decide_purchase_return((manual->>'id')::uuid, 'invalid');
    raise exception 'Invalid decision was accepted';
  exception when others then
    if sqlerrm <> 'Select Approve or Reject' then raise; end if;
  end;
  -- Rejected quantity is available again; approved quantity stays reserved.
  perform public.create_manual_purchase_return(gen_random_uuid(), lift_no, 7, 'Other', 100);
end;
$$;
select 'PASS: Add Return and finalized Mismatch Approval Pending, approve/reject, unchanged PR, decision history, retries, stale protection and released rejected quantity' as result;
rollback;
