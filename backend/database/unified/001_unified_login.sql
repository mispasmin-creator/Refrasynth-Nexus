begin;

create schema unified;
revoke all on schema unified from public, anon, authenticated;
grant usage on schema unified to service_role;

create table unified.members (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_.-]{2,48}$'),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  phone text not null default '',
  employee text not null default '',
  department text not null default '',
  designation text not null default '',
  firm text not null default '',
  active boolean not null default false,
  administrator boolean not null default false,
  created_at timestamptz not null default now()
);

create table unified.grants (
  member uuid not null references unified.members (id) on delete cascade,
  scope text not null check (scope ~ '^(orders|purchase|store)/[^#]*(#[^#]+)?$'),
  action text not null check (action in ('read', 'write', 'mis', 'approve', 'export', 'delete')),
  primary key (member, scope, action)
);

alter table unified.members enable row level security;
alter table unified.grants enable row level security;
revoke all on unified.members, unified.grants from public, anon, authenticated;
grant select, insert, update, delete on unified.members, unified.grants to service_role;

commit;
