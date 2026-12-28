-- Draft for a new, isolated Supabase project only. No source connections.
begin;
create schema unified;
revoke all on schema unified from public, anon, authenticated;
create table unified.members (
 id uuid primary key references auth.users on delete cascade,
 active boolean not null default false,
 administrator boolean not null default false
);
create table unified.grants (
 member uuid references unified.members on delete cascade,
 scope text not null check (scope ~ '^(orders|purchase|store)/[^#]*(#[^#]+)?$'),
 action text not null check(action in ('read','write','approve','delete','export','mis')),
 primary key(member,scope,action)
);
create table unified.stage (
 source text not null check(source in ('orders','purchase','store')),
 entity text not null,
 legacy_id text not null check(length(trim(legacy_id))>0),
 payload jsonb not null check(jsonb_typeof(payload)='object'),
 primary key(source,entity,legacy_id)
);
create table unified.events (
 id bigint generated always as identity primary key,
 actor uuid, scope text not null, action text not null,
 occurred_at timestamptz not null default now()
);
create index events_by_actor on unified.events(actor,occurred_at desc,id desc);
create index events_by_scope on unified.events(scope,occurred_at desc,id desc);
alter table unified.stage enable row level security;
alter table unified.members enable row level security;
alter table unified.grants enable row level security;
alter table unified.events enable row level security;
revoke all on all tables in schema unified from anon,authenticated,public;
create function public.unified_can(resource text,operation text)
returns boolean language sql stable security definer set search_path='' as $$
 select exists (
  select 1 from unified.members m
  where m.id=(select auth.uid()) and m.active
   and operation in ('read','write','approve','delete','export','mis')
   and (m.administrator or (
     exists(select from unified.grants g where g.member=m.id and g.scope=split_part(resource,'#',1) and g.action='read')
     and exists(select from unified.grants g where g.member=m.id and g.scope=resource and g.action='read')
     and exists(select from unified.grants g where g.member=m.id and g.scope=resource and g.action=operation)
   ))
 )
$$;
revoke all on function public.unified_can(text,text) from public,anon;
grant execute on function public.unified_can(text,text) to authenticated;
commit;
