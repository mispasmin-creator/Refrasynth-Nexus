-- Validate both review destinations; all fixtures/actions are rolled back.
begin;
do $$
declare
  f uuid; vendor uuid; product uuid;
  po uuid := gen_random_uuid(); lift uuid := gen_random_uuid(); receipt uuid := gen_random_uuid();
  lift2 uuid := gen_random_uuid(); receipt2 uuid := gen_random_uuid();
  lift_no text := 'TEST-REVIEW-' || gen_random_uuid()::text;
  lift_no2 text := 'TEST-REVIEW-PR-' || gen_random_uuid()::text;
  result jsonb; account_id uuid; bilty_id uuid;
begin
  select firm_id, vendor_id into strict f, vendor from public.purchase_orders limit 1;
  select product_id into strict product from public.purchase_order_items where firm_id = f limit 1;
  insert into public.purchase_orders (id, firm_id, po_number, vendor_id)
    values (po, f, 'TEST-' || po::text, vendor);
  insert into public.purchase_order_items (firm_id, purchase_order_id, product_id, quantity, rate)
    values (f, po, product, 20, 100);
  insert into public.material_lifts (id, firm_id, purchase_order_id, lift_number, quantity, bill_no)
    values (lift, f, po, lift_no, 20, 'TEST-BILL');
  insert into public.material_receipts (id, firm_id, lift_id, received_quantity, total_bill_quantity)
    values (receipt, f, lift, 19, 20);
  insert into public.purchase_mismatches (firm_id, lift_id, material_receipt_id, mismatch_type, status)
    values (f, lift, receipt, 'Quantity Shortage', 'open');

  result := public.review_lift_mismatch(lift_no, 'resolve', 'Accepted after review');
  account_id := (result->>'accountId')::uuid;
  if result->>'destination' <> 'accounts_audit' or not exists (
    select 1 from public.account_entries where id = account_id and lift_id = lift
      and current_stage = 'audit' and status = 'Pending Audit' and mismatch_resolved_at is not null
  ) then raise exception 'Resolve did not route to Accounts Audit'; end if;
  if exists (select 1 from public.bilty_receipts where lift_id = lift) then
    raise exception 'Resolve created a placeholder Bilty'; end if;
  if not exists (select 1 from public.purchase_mismatches where lift_id = lift
    and status = 'acknowledged' and action_type = 'Resolved to Accounts Audit' and resolution_remark = 'Accepted after review') then
    raise exception 'Resolved mismatch did not move to History'; end if;

  perform public.review_lift_mismatch(lift_no, 'resolve');
  if (select count(*) from public.account_entries where lift_id = lift) <> 1 then
    raise exception 'Resolve retry duplicated the account entry'; end if;
  update public.account_entries set current_stage = 'tally', status = 'Pending Tally', remark_1 = 'Later Audit note' where id = account_id;
  if not exists (select 1 from public.purchase_mismatches where lift_id = lift and resolution_remark = 'Accepted after review') then
    raise exception 'Audit note overwrote the original mismatch remark'; end if;
  perform public.review_lift_mismatch(lift_no, 'resolve');
  if (select current_stage from public.account_entries where id = account_id) <> 'tally' then
    raise exception 'Resolve retry rewound an account already processed by Audit'; end if;

  insert into public.bilty_receipts (firm_id, lift_id, bill_no, bilty_received_at)
    values (f, lift, 'TEST-BILL', now()) returning id into bilty_id;
  if (select count(*) from public.account_entries where lift_id = lift) <> 1
    or (select bilty_receipt_id from public.account_entries where id = account_id) <> bilty_id then
    raise exception 'Real Bilty was not linked to the existing account'; end if;

  -- Resolve a new mismatch with an existing account: reuse it and return to Audit.
  insert into public.purchase_mismatches (firm_id, lift_id, material_receipt_id, mismatch_type, status)
    values (f, lift, receipt, 'Iron Specification', 'open');
  perform public.review_lift_mismatch(lift_no, 'resolve');
  if (select count(*) from public.account_entries where lift_id = lift) <> 1
    or (select current_stage from public.account_entries where id = account_id) <> 'audit' then
    raise exception 'Existing account was not reused for the new resolution'; end if;

  insert into public.material_lifts (id, firm_id, purchase_order_id, lift_number, quantity)
    values (lift2, f, po, lift_no2, 10);
  insert into public.material_receipts (id, firm_id, lift_id, received_quantity)
    values (receipt2, f, lift2, 10);
  insert into public.purchase_mismatches (firm_id, lift_id, material_receipt_id, mismatch_type, status)
    values (f, lift2, receipt2, 'Iron Specification', 'open');
  result := public.review_lift_mismatch(lift_no2, 'purchase_return', 'Quality rejection', 2);
  if result->>'destination' <> 'purchase_return' or not exists (
    select 1 from public.purchase_returns where lift_id = lift2 and quantity = 2
  ) then raise exception 'PR did not route to Purchase Return'; end if;
  if not exists (select 1 from public.purchase_mismatches where lift_id = lift2 and pr_remark = 'Quality rejection') then
    raise exception 'PR mismatch remark was not preserved'; end if;
  if exists (select 1 from public.account_entries where lift_id = lift2) then
    raise exception 'PR incorrectly created an account entry'; end if;
  perform public.review_lift_mismatch(lift_no2, 'purchase_return', 'Quality rejection', 2);
  if (select count(*) from public.purchase_returns where lift_id = lift2) <> 1 then
    raise exception 'PR retry duplicated the return'; end if;
end;
$$;
select 'PASS: Resolve Audit creation/reuse, retries, late Bilty linkage, PR destination and no duplicates' as result;
rollback;
