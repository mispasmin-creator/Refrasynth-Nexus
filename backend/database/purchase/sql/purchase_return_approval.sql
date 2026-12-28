-- Approve/reject finalized returns atomically, retaining the same PR in both histories.
begin;
create or replace function public.decide_purchase_return(p_return_id uuid, p_decision text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  lift uuid;
  existing public.purchase_returns%rowtype;
begin
  if p_decision is null or p_decision not in ('approved', 'rejected') then
    raise exception 'Select Approve or Reject';
  end if;
  select lift_id into strict lift from public.purchase_returns where id = p_return_id;
  -- Same lock order as creation/finalization and the remaining-quantity guard.
  perform 1 from public.material_lifts where id = lift for update;
  select * into strict existing from public.purchase_returns where id = p_return_id for update;
  if existing.status = p_decision then
    return jsonb_build_object('success', true, 'returnNumber', existing.return_no, 'status', existing.status);
  end if;
  if existing.status <> 'pending_approval' then
    raise exception 'Only returns awaiting approval can be approved or rejected. Refresh the page.';
  end if;
  insert into public.purchase_return_approvals (firm_id, purchase_return_id, decision, decided_at)
    values (existing.firm_id, existing.id, p_decision, now());
  update public.purchase_returns set status = p_decision, updated_at = now() where id = existing.id;
  return jsonb_build_object('success', true, 'returnNumber', existing.return_no, 'status', p_decision);
end;
$$;
revoke all on function public.decide_purchase_return(uuid, text) from public, anon, authenticated;
grant execute on function public.decide_purchase_return(uuid, text) to service_role;
commit;
