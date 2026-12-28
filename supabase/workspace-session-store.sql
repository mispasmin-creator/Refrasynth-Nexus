-- Run once in the SAME Unified Supabase project containing workspace_profiles.
-- Adds only this dedicated session table and its backend-only function.
-- Does not alter existing accounts, grants, business tables or impersonation rows.
begin;

create table if not exists public.workspace_session_store (
 store_key text primary key,
 value jsonb not null,
 expires_at timestamptz,
 constraint workspace_session_store_key check (
  store_key ~ '^(session|epoch|attempt|upload):[a-f0-9]{64}$' or store_key = 'lock:accounts'
 ),
 constraint workspace_session_store_expiry check (
  (store_key like 'epoch:%' and expires_at is null) or
  (store_key not like 'epoch:%' and expires_at is not null)
 )
);
create index if not exists workspace_session_store_expiry_idx
 on public.workspace_session_store(expires_at) where expires_at is not null;

alter table public.workspace_session_store enable row level security;
revoke all on public.workspace_session_store from public,anon,authenticated;
grant select,insert,update,delete on public.workspace_session_store to service_role;

create or replace function public.workspace_session_store_action(
 p_action text, p_key text, p_payload jsonb default '{}'::jsonb
) returns jsonb
language plpgsql security invoker set search_path = ''
as $function$
declare
 v_now timestamptz := clock_timestamp();
 v_record jsonb;
 v_epoch_key text;
 v_epoch bigint;
 v_until timestamptz;
 v_count integer;
 v_changed text;
begin
 if current_user not in ('service_role','postgres') then
  raise insufficient_privilege using message = 'Backend session access only.';
 end if;
 if p_action is null or p_key is null or p_payload is null or jsonb_typeof(p_payload) <> 'object' then
  raise invalid_parameter_value using message = 'Invalid session operation.';
 end if;

 -- Expired session metadata only; never touches epochs or any existing table.
 -- Bounded cleanup avoids an external scheduler and concurrent cleanup waits.
 delete from public.workspace_session_store
 where store_key in (
  select store_key from public.workspace_session_store
  where expires_at <= v_now order by expires_at limit 32 for update skip locked
 );

 if p_action = 'get' and p_key ~ '^session:[a-f0-9]{64}$' then
  select s.value into v_record from public.workspace_session_store s
   where s.store_key = p_key and s.expires_at > v_now;
  if v_record is null then return 'null'::jsonb; end if;
  select coalesce((s.value->>'version')::bigint,0) into v_epoch
   from public.workspace_session_store s where s.store_key = v_record->>'epochKey';
  if (v_record->>'epoch')::bigint <> coalesce(v_epoch,0) then return 'null'::jsonb; end if;
  return v_record - 'epochKey' - 'epoch';

 elsif p_action = 'set' and p_key ~ '^session:[a-f0-9]{64}$' then
  v_record := p_payload->'record';
  v_epoch_key := p_payload->>'epochKey';
  if jsonb_typeof(v_record) is distinct from 'object' or
     jsonb_typeof(v_record->'id') is distinct from 'string' or
     jsonb_typeof(v_record->'until') is distinct from 'number' or
     v_epoch_key is null or v_epoch_key !~ '^epoch:[a-f0-9]{64}$' then
   raise invalid_parameter_value using message = 'Invalid session record.';
  end if;
  v_until := to_timestamp((v_record->>'until')::double precision / 1000);
  if v_until <= v_now or v_until > v_now + interval '8 hours 1 minute' then
   raise invalid_parameter_value using message = 'Invalid login expiry.';
  end if;
  select coalesce((s.value->>'version')::bigint,0) into v_epoch
   from public.workspace_session_store s where s.store_key = v_epoch_key;
  insert into public.workspace_session_store(store_key,value,expires_at)
   values(p_key,v_record || jsonb_build_object('epoch',coalesce(v_epoch,0),'epochKey',v_epoch_key,'views','[]'::jsonb),v_until)
   on conflict(store_key) do update set value=excluded.value,expires_at=excluded.expires_at;
  return 'true'::jsonb;

 elsif p_action = 'view' and p_key ~ '^session:[a-f0-9]{64}$' then
  if coalesce(p_payload->>'view','') !~ '^[a-f0-9]{64}$' then
   raise invalid_parameter_value using message = 'Invalid view binding.';
  end if;
  update public.workspace_session_store s
   set value=jsonb_set(s.value,'{views}',case
    when (s.value->'views') @> jsonb_build_array(p_payload->>'view') then s.value->'views'
    else (s.value->'views') || jsonb_build_array(p_payload->>'view') end)
   where s.store_key=p_key and s.expires_at>v_now returning s.store_key into v_changed;
  return to_jsonb(v_changed is not null);

 elsif p_action = 'remove' and p_key ~ '^(session|attempt|upload):[a-f0-9]{64}$' then
  delete from public.workspace_session_store where store_key=p_key;
  return 'true'::jsonb;

 elsif p_action = 'revoke' and p_key ~ '^epoch:[a-f0-9]{64}$' then
  insert into public.workspace_session_store as s(store_key,value,expires_at)
   values(p_key,jsonb_build_object('version',1),null)
   on conflict(store_key) do update set value=jsonb_build_object('version',(s.value->>'version')::bigint+1);
  return 'true'::jsonb;

 elsif p_action = 'attempt' and p_key ~ '^attempt:[a-f0-9]{64}$' then
  insert into public.workspace_session_store as s(store_key,value,expires_at)
   values(p_key,jsonb_build_object('count',1),v_now+interval '60 seconds')
   on conflict(store_key) do update set
    value=jsonb_build_object('count',case when s.expires_at<=v_now then 1 else least(7,(s.value->>'count')::integer+1) end),
    expires_at=case when s.expires_at<=v_now then excluded.expires_at else s.expires_at end
   returning (value->>'count')::integer into v_count;
  return to_jsonb(v_count<=6);

 elsif p_action = 'put-upload' and p_key ~ '^upload:[a-f0-9]{64}$' then
  if jsonb_typeof(p_payload->'record') is distinct from 'object' then
   raise invalid_parameter_value using message = 'Invalid upload record.';
  end if;
  insert into public.workspace_session_store(store_key,value,expires_at)
   values(p_key,p_payload->'record',v_now+interval '15 minutes')
   on conflict(store_key) do update set value=excluded.value,expires_at=excluded.expires_at;
  return 'true'::jsonb;

 elsif p_action = 'get-upload' and p_key ~ '^upload:[a-f0-9]{64}$' then
  select value into v_record from public.workspace_session_store where store_key=p_key and expires_at>v_now;
  return coalesce(v_record,'null'::jsonb);

 elsif p_action in ('lock','unlock') and p_key='lock:accounts' then
  if coalesce(p_payload->>'owner','') !~ '^[a-f0-9]{48}$' then
   raise invalid_parameter_value using message = 'Invalid lock owner.';
  end if;
  if p_action='unlock' then
   delete from public.workspace_session_store where store_key=p_key and value->>'owner'=p_payload->>'owner';
   return 'true'::jsonb;
  end if;
  insert into public.workspace_session_store as s(store_key,value,expires_at)
   values(p_key,jsonb_build_object('owner',p_payload->>'owner'),v_now+interval '6 minutes')
   on conflict(store_key) do update set value=excluded.value,expires_at=excluded.expires_at
    where s.expires_at<=v_now
   returning store_key into v_changed;
  return to_jsonb(v_changed is not null);
 end if;
 raise invalid_parameter_value using message = 'Unknown session operation.';
end;
$function$;

revoke all on function public.workspace_session_store_action(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.workspace_session_store_action(text,text,jsonb) to service_role;
commit;
