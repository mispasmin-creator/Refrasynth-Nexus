-- Transactional regression checks. Every fixture and action is rolled back.
begin;
do $$
declare
  f uuid;
  v uuid;
  product uuid;
  p uuid := gen_random_uuid();
  l uuid := gen_random_uuid();
  r uuid := gen_random_uuid();
  lab uuid := gen_random_uuid();
  lift_no text := 'TEST-MISMATCH-' || gen_random_uuid()::text;
  n integer;
begin
  select firm_id, vendor_id into strict f, v from public.purchase_orders limit 1;
  select product_id into strict product from public.purchase_order_items where firm_id = f limit 1;
  insert into public.purchase_orders (id, firm_id, po_number, vendor_id, alumina_percent, iron_percent)
    values (p, f, 'TEST-' || p::text, v, 60, 2);
  insert into public.purchase_order_items (firm_id, purchase_order_id, product_id, quantity, rate)
    values (f, p, product, 20, 100);
  insert into public.material_lifts (id, firm_id, purchase_order_id, lift_number, quantity)
    values (l, f, p, lift_no, 20);
  insert into public.material_receipts (id, firm_id, lift_id, received_quantity, total_bill_quantity)
    values (r, f, l, 19.95, 20);

  perform public.reconcile_purchase_mismatches(l);
  if exists (select 1 from public.purchase_mismatches where lift_id = l and status = 'open') then
    raise exception 'Exactly 0.05 vendor shortage must be tolerated'; end if;
  update public.material_receipts set received_quantity = 19.949 where id = r;
  perform public.reconcile_purchase_mismatches(l);
  if not exists (select 1 from public.purchase_mismatches where lift_id = l
    and mismatch_type = 'Quantity Shortage' and difference_quantity = -0.051 and status = 'open') then
    raise exception 'Vendor shortage beyond tolerance was not detected'; end if;

  update public.material_receipts set shortage_responsibility = 'transporter', received_quantity = 19.90 where id = r;
  perform public.reconcile_purchase_mismatches(l);
  if exists (select 1 from public.purchase_mismatches where lift_id = l and status = 'open') then
    raise exception 'Exactly 0.10 transporter shortage must be tolerated'; end if;
  update public.material_receipts set received_quantity = 19.899 where id = r;
  perform public.reconcile_purchase_mismatches(l);
  if not exists (select 1 from public.purchase_mismatches where lift_id = l and status = 'open') then
    raise exception 'Transporter shortage beyond tolerance was not detected'; end if;

  update public.material_receipts set received_quantity = 21 where id = r;
  insert into public.lab_tests (id, firm_id, material_receipt_id, parameters)
    values (lab, f, r, '{"aluminaPercent":null,"ironPercent":null}');
  perform public.reconcile_purchase_mismatches(l);
  if exists (select 1 from public.purchase_mismatches where lift_id = l and status = 'open') then
    raise exception 'Excess or missing lab values must not create an active mismatch'; end if;

  update public.lab_tests set parameters = '{"aluminaPercent":58,"ironPercent":2.4,"moisturePercent":10}' where id = lab;
  perform public.reconcile_purchase_mismatches(l);
  perform public.reconcile_purchase_mismatches(l);
  select count(*) into n from public.purchase_mismatches where lift_id = l and status = 'open';
  if n <> 2 then raise exception 'Expected exactly two lab mismatches, got %', n; end if;
  update public.lab_tests set parameters = '{"aluminaPercent":60,"ironPercent":2}' where id = lab;
  perform public.reconcile_purchase_mismatches(l);
  if exists (select 1 from public.purchase_mismatches where lift_id = l and status = 'open') then
    raise exception 'Equal PO limits must clear mismatches'; end if;

  update public.lab_tests set parameters = '{"aluminaPercent":0,"ironPercent":3}' where id = lab;
  perform public.reconcile_purchase_mismatches(l);
  perform public.act_on_lift_mismatch(lift_no, 'acknowledge');
  perform public.reconcile_purchase_mismatches(l);
  if (select count(*) from public.purchase_mismatches where lift_id = l and status = 'acknowledged') <> 2 then
    raise exception 'Acknowledged lab mismatch must stay in History'; end if;

  -- New shortage on the same lift can still be sent to PR.
  update public.material_receipts set received_quantity = 19 where id = r;
  perform public.reconcile_purchase_mismatches(l);
  begin
    perform public.act_on_lift_mismatch(lift_no, 'purchase_return', '', 1);
    raise exception 'Blank remark was accepted';
  exception when others then
    if sqlerrm <> 'Purchase Return remark is required' then raise; end if;
  end;
  begin
    perform public.act_on_lift_mismatch(lift_no, 'purchase_return', 'Test', 30);
    raise exception 'Oversized return quantity was accepted';
  exception when others then
    if sqlerrm <> 'Return quantity must be positive and cannot exceed received quantity' then raise; end if;
  end;
  perform public.act_on_lift_mismatch(lift_no, 'purchase_return', 'Test return', 1);
  perform public.act_on_lift_mismatch(lift_no, 'purchase_return', 'Test return', 1);
  perform public.reconcile_purchase_mismatches(l);
  if (select count(*) from public.purchase_returns where source_mismatch_lift_id = l) <> 1 then
    raise exception 'Purchase Return retry created a duplicate'; end if;
  if not exists (select 1 from public.purchase_mismatches where lift_id = l
    and status = 'purchase_return' and sent_to_pr_at is not null and pr_remark = 'Test return') then
    raise exception 'Purchase Return transition was not saved'; end if;
end;
$$;
select 'PASS: vendor/transporter tolerance, missing/equal/zero lab, duplicates, OK persistence, PR validation and retry' as result;
rollback;
