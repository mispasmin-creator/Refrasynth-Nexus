-- Run in the SQL Editor of the Supabase project chosen for unified login.
-- Creates only workspace_* tables; does not modify existing business tables.
-- Final setup: 6 custom tables, including backend-only Login as User sessions.
-- Uses Supabase Auth for passwords. No passwords or keys belong in these tables.
-- Safe to rerun: catalog entries are updated, user grants are preserved.
begin;

create table if not exists public.workspace_profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 username text not null,
 full_name text not null,
 email text,
 phone text,
 employee_id text,
 department text,
 designation text,
 photo_url text,
 is_super_admin boolean not null default false,
 is_admin boolean not null default false,
 is_active boolean not null default true,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint workspace_username_format check (username ~ '^[a-zA-Z0-9_.-]{2,48}$')
);
alter table public.workspace_profiles add column if not exists is_admin boolean not null default false;
create unique index if not exists workspace_profiles_username_unique
 on public.workspace_profiles (lower(username));

create table if not exists public.workspace_systems (
 id uuid primary key default gen_random_uuid(),
 code text not null unique,
 name text not null,
 is_active boolean not null default true
);

create table if not exists public.workspace_permission_scopes (
 id uuid primary key default gen_random_uuid(),
 system_id uuid not null references public.workspace_systems(id),
 parent_id uuid references public.workspace_permission_scopes(id),
 scope_key text not null unique,
 type text not null check (type in ('page','tab')),
 label text not null,
 path text not null,
 tab_id text,
 sort_order integer not null default 0,
 is_active boolean not null default true,
 constraint workspace_scope_shape check (
  (type='page' and parent_id is null and tab_id is null)
  or (type='tab' and parent_id is not null and tab_id is not null)
 ),
 constraint workspace_scope_not_self check (parent_id is distinct from id)
);
create index if not exists workspace_scopes_system_idx
 on public.workspace_permission_scopes(system_id);
create index if not exists workspace_scopes_parent_idx
 on public.workspace_permission_scopes(parent_id);

create table if not exists public.workspace_permission_actions (
 id uuid primary key default gen_random_uuid(),
 code text not null unique check (code in ('read','write','mis','approve','delete','export')),
 label text not null
);

create table if not exists public.workspace_user_permissions (
 user_id uuid not null references public.workspace_profiles(id) on delete cascade,
 scope_id uuid not null references public.workspace_permission_scopes(id) on delete cascade,
 action_id uuid not null references public.workspace_permission_actions(id),
 created_at timestamptz not null default now(),
 primary key (user_id,scope_id,action_id)
);
create index if not exists workspace_user_permissions_scope_idx
 on public.workspace_user_permissions(scope_id);

-- Created by the backend only after verifying an active authorized admin.
-- Store a token hash, never a raw token, password, or Supabase access token.
create table if not exists public.workspace_impersonation_sessions (
 id uuid primary key default gen_random_uuid(),
 admin_user_id uuid not null references public.workspace_profiles(id) on delete cascade,
 target_user_id uuid not null references public.workspace_profiles(id) on delete cascade,
 token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default (now() + interval '15 minutes'),
 revoked_at timestamptz,
 constraint workspace_impersonation_different_users check (admin_user_id <> target_user_id),
 constraint workspace_impersonation_expiry check (
  expires_at > created_at and expires_at <= created_at + interval '1 hour'
 ),
 constraint workspace_impersonation_revocation check (
  revoked_at is null or revoked_at >= created_at
 )
);
create index if not exists workspace_impersonation_admin_idx
 on public.workspace_impersonation_sessions(admin_user_id);
create index if not exists workspace_impersonation_target_idx
 on public.workspace_impersonation_sessions(target_user_id);
create index if not exists workspace_impersonation_expiry_idx
 on public.workspace_impersonation_sessions(expires_at) where revoked_at is null;

insert into public.workspace_systems(code,name) values
 ('orders','Order to Collection'),
 ('purchase','Purchase'),
 ('store','Store & Inventory')
on conflict(code) do update set name=excluded.name;

insert into public.workspace_permission_actions(code,label) values
 ('read','Read'),
 ('write','Write'),
 ('mis','Mis'),
 ('approve','Approve'),
 ('delete','Delete'),
 ('export','Export')
on conflict(code) do update set label=excluded.label;

-- The parent rows are inserted first so all foreign keys resolve.
insert into public.workspace_permission_scopes
 (system_id,parent_id,scope_key,type,label,path,tab_id,sort_order)
select s.id,p.id,v.scope_key,v.type,v.label,v.path,v.tab_id,v.sort_order
from (values
 ('orders',null::text,'orders/dashboard','page','Dashboard','/dashboard',null::text,0),
 ('orders',null::text,'orders/orders','page','Orders','/orders',null::text,100),
 ('orders',null::text,'orders/check-po','page','Check PO','/check-po',null::text,200),
 ('orders',null::text,'orders/received-accounts','page','Received Accounts','/received-accounts',null::text,300),
 ('orders',null::text,'orders/check-for-delivery','page','Check for Delivery','/check-for-delivery',null::text,400),
 ('orders',null::text,'orders/dispatch-planning','page','Dispatch Planning','/dispatch-planning',null::text,500),
 ('orders',null::text,'orders/arrange-logistics','page','Arrange Logistics','/arrange-logistics',null::text,600),
 ('orders',null::text,'orders/load-material','page','Load Material','/load-material',null::text,700),
 ('orders',null::text,'orders/weighment-entry','page','Weighment Entry','/weighment-entry',null::text,800),
 ('orders',null::text,'orders/make-invoice','page','Make Invoice','/make-invoice',null::text,900),
 ('orders',null::text,'orders/sales-form-3','page','Sales Form 3','/sales-form-3',null::text,1000),
 ('orders',null::text,'orders/make-send-test-certificate','page','Send Test Certificate','/make-send-test-certificate',null::text,1100),
 ('orders',null::text,'orders/entry-in-bilty','page','Entry In Bilty','/entry-in-bilty',null::text,1200),
 ('orders',null::text,'orders/party-get-report','page','Party Get Report','/party-get-report',null::text,1300),
 ('orders',null::text,'orders/full-kitting','page','Full Kitting','/full-kitting',null::text,1400),
 ('orders',null::text,'orders/order-cancel','page','Order Cancel','/order-cancel',null::text,1500),
 ('orders',null::text,'orders/material-return','page','Material Return','/material-return',null::text,1600),
 ('orders',null::text,'orders/mis-reporting','page','MIS & Reporting','/mis-reporting',null::text,1700),
 ('orders',null::text,'orders/master-data','page','Master Data','/master-data',null::text,1800),
 ('purchase',null::text,'purchase/','page','Dashboard','/',null::text,0),
 ('purchase',null::text,'purchase/indents','page','View / Raise Indent','/indents',null::text,100),
 ('purchase',null::text,'purchase/approvals','page','Approve Indents','/approvals',null::text,200),
 ('purchase',null::text,'purchase/pos','page','Generate PO','/pos',null::text,300),
 ('purchase',null::text,'purchase/po-history','page','PO History','/po-history',null::text,400),
 ('purchase',null::text,'purchase/deliveries','page','Material Lifts','/deliveries',null::text,500),
 ('purchase',null::text,'purchase/material-receipt','page','Material Receipt','/material-receipt',null::text,600),
 ('purchase',null::text,'purchase/lab-testing','page','Lab Test Entry','/lab-testing',null::text,700),
 ('purchase',null::text,'purchase/bilty','page','Bilty Received','/bilty',null::text,800),
 ('purchase',null::text,'purchase/mismatch','page','Mismatch','/mismatch',null::text,900),
 ('purchase',null::text,'purchase/purchase-return','page','Purchase Return','/purchase-return',null::text,1000),
 ('purchase',null::text,'purchase/purchase-return-approval','page','Purchase Return Approval','/purchase-return-approval',null::text,1100),
 ('purchase',null::text,'purchase/debit-note','page','Debit Note','/debit-note',null::text,1200),
 ('purchase',null::text,'purchase/accounts-tally','page','Accounts Verification / Tally ERP Posting','/accounts-tally',null::text,1300),
 ('purchase',null::text,'purchase/fullkitting','page','Fullkitting','/fullkitting',null::text,1400),
 ('store',null::text,'store/','page','Dashboard','/',null::text,0),
 ('store',null::text,'store/procurement-tracker','page','Procurement Tracker','/procurement-tracker',null::text,100),
 ('store',null::text,'store/store-issue','page','Store Issue','/store-issue',null::text,200),
 ('store',null::text,'store/Issue-data','page','Issue Data','/Issue-data',null::text,300),
 ('store',null::text,'store/inventory','page','Inventory','/inventory',null::text,400),
 ('store',null::text,'store/master','page','Master','/master',null::text,500),
 ('store',null::text,'store/create-indent','page','Create Indent','/create-indent',null::text,600),
 ('store',null::text,'store/approve-indent','page','Group Indent Approval','/approve-indent',null::text,700),
 ('store',null::text,'store/vendor-rate-update','page','Vendor Rate Update','/vendor-rate-update',null::text,800),
 ('store',null::text,'store/technical-approval','page','Technical Approval','/technical-approval',null::text,900),
 ('store',null::text,'store/management-approval','page','Mgmt Approval','/management-approval',null::text,1000),
 ('store',null::text,'store/pending-poss','page','Pending PO to be Created','/pending-poss',null::text,1100),
 ('store',null::text,'store/create-po','page','Create PO','/create-po',null::text,1200),
 ('store',null::text,'store/po-history','page','PO History','/po-history',null::text,1300),
 ('store',null::text,'store/get-lift','page','Material Receipt / Store In','/get-lift',null::text,1400),
 ('store',null::text,'store/store-in','page','HOD Check','/store-in',null::text,1500),
 ('store',null::text,'store/hod-store-check','page','Transporting Update','/hod-store-check',null::text,1600),
 ('store',null::text,'store/Full-Kiting','page','Freight Payment','/Full-Kiting',null::text,1700),
 ('store',null::text,'store/Payment-Status','page','Process for Payment / Debit Note','/Payment-Status',null::text,1800),
 ('store',null::text,'store/Make-Payment','page','Make Payment','/Make-Payment',null::text,1900),
 ('store',null::text,'store/Quality-Check-In-Received-Item','page','Reject For GRN','/Quality-Check-In-Received-Item',null::text,2000),
 ('store',null::text,'store/Send-Debit-Note','page','Send Debit Note','/Send-Debit-Note',null::text,2100),
 ('store',null::text,'store/audit-data','page','Audit Data','/audit-data',null::text,2200),
 ('store',null::text,'store/Bill-Not-Received','page','Bill Not Received','/Bill-Not-Received',null::text,2300)
) as v(system_code,parent_key,scope_key,type,label,path,tab_id,sort_order)
join public.workspace_systems s on s.code=v.system_code
left join public.workspace_permission_scopes p on p.scope_key=v.parent_key
on conflict(scope_key) do update set
 system_id=excluded.system_id,parent_id=excluded.parent_id,type=excluded.type,
 label=excluded.label,path=excluded.path,tab_id=excluded.tab_id,sort_order=excluded.sort_order;

insert into public.workspace_permission_scopes
 (system_id,parent_id,scope_key,type,label,path,tab_id,sort_order)
select s.id,p.id,v.scope_key,v.type,v.label,v.path,v.tab_id,v.sort_order
from (values
 ('orders','orders/dashboard','orders/dashboard#Pending','tab','Pending Orders','/dashboard','Pending',1),
 ('orders','orders/dashboard','orders/dashboard#Recent','tab','Recent Orders','/dashboard','Recent',2),
 ('orders','orders/orders','orders/orders#Pending','tab','Pending','/orders','Pending',101),
 ('orders','orders/orders','orders/orders#Complete','tab','History','/orders','Complete',102),
 ('orders','orders/received-accounts','orders/received-accounts#Pending','tab','Pending','/received-accounts','Pending',301),
 ('orders','orders/received-accounts','orders/received-accounts#History','tab','History','/received-accounts','History',302),
 ('orders','orders/check-for-delivery','orders/check-for-delivery#Pending','tab','Pending','/check-for-delivery','Pending',401),
 ('orders','orders/check-for-delivery','orders/check-for-delivery#History','tab','History','/check-for-delivery','History',402),
 ('orders','orders/dispatch-planning','orders/dispatch-planning#Pending','tab','Pending','/dispatch-planning','Pending',501),
 ('orders','orders/dispatch-planning','orders/dispatch-planning#History','tab','History','/dispatch-planning','History',502),
 ('orders','orders/arrange-logistics','orders/arrange-logistics#Pending','tab','Pending','/arrange-logistics','Pending',601),
 ('orders','orders/arrange-logistics','orders/arrange-logistics#History','tab','History','/arrange-logistics','History',602),
 ('orders','orders/load-material','orders/load-material#Pending','tab','Pending','/load-material','Pending',701),
 ('orders','orders/load-material','orders/load-material#History','tab','History','/load-material','History',702),
 ('orders','orders/weighment-entry','orders/weighment-entry#Pending','tab','Pending','/weighment-entry','Pending',801),
 ('orders','orders/weighment-entry','orders/weighment-entry#History','tab','History','/weighment-entry','History',802),
 ('orders','orders/make-invoice','orders/make-invoice#Pending','tab','Pending','/make-invoice','Pending',901),
 ('orders','orders/make-invoice','orders/make-invoice#History','tab','History','/make-invoice','History',902),
 ('orders','orders/sales-form-3','orders/sales-form-3#Pending','tab','Pending','/sales-form-3','Pending',1001),
 ('orders','orders/sales-form-3','orders/sales-form-3#History','tab','History','/sales-form-3','History',1002),
 ('orders','orders/make-send-test-certificate','orders/make-send-test-certificate#Pending','tab','Pending','/make-send-test-certificate','Pending',1101),
 ('orders','orders/make-send-test-certificate','orders/make-send-test-certificate#History','tab','History','/make-send-test-certificate','History',1102),
 ('orders','orders/entry-in-bilty','orders/entry-in-bilty#Pending','tab','Pending','/entry-in-bilty','Pending',1201),
 ('orders','orders/entry-in-bilty','orders/entry-in-bilty#History','tab','History','/entry-in-bilty','History',1202),
 ('orders','orders/party-get-report','orders/party-get-report#Pending','tab','Pending','/party-get-report','Pending',1301),
 ('orders','orders/party-get-report','orders/party-get-report#History','tab','History','/party-get-report','History',1302),
 ('orders','orders/full-kitting','orders/full-kitting#Pending','tab','Pending','/full-kitting','Pending',1401),
 ('orders','orders/full-kitting','orders/full-kitting#History','tab','History','/full-kitting','History',1402),
 ('orders','orders/order-cancel','orders/order-cancel#Pending','tab','Pending','/order-cancel','Pending',1501),
 ('orders','orders/order-cancel','orders/order-cancel#History','tab','History','/order-cancel','History',1502),
 ('orders','orders/material-return','orders/material-return#Pending','tab','Pending','/material-return','Pending',1601),
 ('orders','orders/material-return','orders/material-return#History','tab','History','/material-return','History',1602),
 ('orders','orders/mis-reporting','orders/mis-reporting#mis','tab','MIS','/mis-reporting','mis',1701),
 ('orders','orders/mis-reporting','orders/mis-reporting#tat','tab','TAT Management','/mis-reporting','tat',1702),
 ('orders','orders/master-data','orders/master-data#parties','tab','Parties','/master-data','parties',1801),
 ('orders','orders/master-data','orders/master-data#lists','tab','Lists','/master-data','lists',1802),
 ('purchase','purchase/indents','purchase/indents#form','tab','Raise Indent','/indents','form',101),
 ('purchase','purchase/indents','purchase/indents#history','tab','History','/indents','history',102),
 ('purchase','purchase/approvals','purchase/approvals#pending','tab','Pending','/approvals','pending',201),
 ('purchase','purchase/approvals','purchase/approvals#history','tab','History','/approvals','history',202),
 ('purchase','purchase/pos','purchase/pos#create','tab','Create','/pos','create',301),
 ('purchase','purchase/pos','purchase/pos#revise','tab','Revise','/pos','revise',302),
 ('purchase','purchase/deliveries','purchase/deliveries#orders','tab','Orders','/deliveries','orders',501),
 ('purchase','purchase/deliveries','purchase/deliveries#history','tab','History','/deliveries','history',502),
 ('purchase','purchase/material-receipt','purchase/material-receipt#pending','tab','Pending','/material-receipt','pending',601),
 ('purchase','purchase/material-receipt','purchase/material-receipt#history','tab','History','/material-receipt','history',602),
 ('purchase','purchase/lab-testing','purchase/lab-testing#pending','tab','Pending','/lab-testing','pending',701),
 ('purchase','purchase/lab-testing','purchase/lab-testing#history','tab','History','/lab-testing','history',702),
 ('purchase','purchase/bilty','purchase/bilty#pending','tab','Pending','/bilty','pending',801),
 ('purchase','purchase/bilty','purchase/bilty#history','tab','History','/bilty','history',802),
 ('purchase','purchase/mismatch','purchase/mismatch#active','tab','Active','/mismatch','active',901),
 ('purchase','purchase/mismatch','purchase/mismatch#history','tab','History','/mismatch','history',902),
 ('purchase','purchase/purchase-return','purchase/purchase-return#pending','tab','Pending','/purchase-return','pending',1001),
 ('purchase','purchase/purchase-return','purchase/purchase-return#history','tab','History','/purchase-return','history',1002),
 ('purchase','purchase/purchase-return-approval','purchase/purchase-return-approval#pending','tab','Pending','/purchase-return-approval','pending',1101),
 ('purchase','purchase/purchase-return-approval','purchase/purchase-return-approval#history','tab','History','/purchase-return-approval','history',1102),
 ('purchase','purchase/accounts-tally','purchase/accounts-tally#audit','tab','Audit','/accounts-tally','audit',1301),
 ('purchase','purchase/accounts-tally','purchase/accounts-tally#rectify','tab','Rectify','/accounts-tally','rectify',1302),
 ('purchase','purchase/accounts-tally','purchase/accounts-tally#reaudit','tab','Re-Audit','/accounts-tally','reaudit',1303),
 ('purchase','purchase/accounts-tally','purchase/accounts-tally#tally','tab','Tally Entry','/accounts-tally','tally',1304),
 ('purchase','purchase/accounts-tally','purchase/accounts-tally#finalAudit','tab','Final Audit','/accounts-tally','finalAudit',1305),
 ('purchase','purchase/accounts-tally','purchase/accounts-tally#history','tab','History','/accounts-tally','history',1306),
 ('purchase','purchase/fullkitting','purchase/fullkitting#pending','tab','Pending','/fullkitting','pending',1401),
 ('purchase','purchase/fullkitting','purchase/fullkitting#history','tab','History','/fullkitting','history',1402),
 ('store','store/','store/#overview','tab','Overview','/','overview',1),
 ('store','store/','store/#financial','tab','Financial','/','financial',2),
 ('store','store/','store/#lifting','tab','Lifting','/','lifting',3),
 ('store','store/','store/#pending','tab','Pending Work','/','pending',4),
 ('store','store/','store/#analytics','tab','Analytics','/','analytics',5),
 ('store','store/procurement-tracker','store/procurement-tracker#overview','tab','Overview & Analytics','/procurement-tracker','overview',101),
 ('store','store/procurement-tracker','store/procurement-tracker#pipeline','tab','Pipeline Dashboard','/procurement-tracker','pipeline',102),
 ('store','store/procurement-tracker','store/procurement-tracker#report','tab','Lifecycle Report','/procurement-tracker','report',103),
 ('store','store/procurement-tracker','store/procurement-tracker#pending','tab','Pending Report','/procurement-tracker','pending',104),
 ('store','store/Issue-data','store/Issue-data#pending','tab','Pending','/Issue-data','pending',301),
 ('store','store/Issue-data','store/Issue-data#history','tab','History','/Issue-data','history',302),
 ('store','store/create-indent','store/create-indent#pending','tab','Pending','/create-indent','pending',601),
 ('store','store/create-indent','store/create-indent#history','tab','History','/create-indent','history',602),
 ('store','store/approve-indent','store/approve-indent#pending','tab','Pending','/approve-indent','pending',701),
 ('store','store/approve-indent','store/approve-indent#history','tab','History','/approve-indent','history',702),
 ('store','store/vendor-rate-update','store/vendor-rate-update#pending','tab','Pending','/vendor-rate-update','pending',801),
 ('store','store/vendor-rate-update','store/vendor-rate-update#history','tab','History','/vendor-rate-update','history',802),
 ('store','store/technical-approval','store/technical-approval#pending','tab','Pending','/technical-approval','pending',901),
 ('store','store/technical-approval','store/technical-approval#history','tab','History','/technical-approval','history',902),
 ('store','store/management-approval','store/management-approval#pending','tab','Pending','/management-approval','pending',1001),
 ('store','store/management-approval','store/management-approval#history','tab','History','/management-approval','history',1002),
 ('store','store/pending-poss','store/pending-poss#pending','tab','Pending','/pending-poss','pending',1101),
 ('store','store/pending-poss','store/pending-poss#history','tab','History','/pending-poss','history',1102),
 ('store','store/pending-poss','store/pending-poss#complete','tab','Complete','/pending-poss','complete',1103),
 ('store','store/create-po','store/create-po#create','tab','Create','/create-po','create',1201),
 ('store','store/create-po','store/create-po#revise','tab','Revise','/create-po','revise',1202),
 ('store','store/get-lift','store/get-lift#pending','tab','Pending','/get-lift','pending',1401),
 ('store','store/get-lift','store/get-lift#history','tab','History','/get-lift','history',1402),
 ('store','store/store-in','store/store-in#pending','tab','Pending','/store-in','pending',1501),
 ('store','store/store-in','store/store-in#history','tab','History','/store-in','history',1502),
 ('store','store/hod-store-check','store/hod-store-check#pending','tab','Pending','/hod-store-check','pending',1601),
 ('store','store/hod-store-check','store/hod-store-check#history','tab','History','/hod-store-check','history',1602),
 ('store','store/Full-Kiting','store/Full-Kiting#pending','tab','Pending','/Full-Kiting','pending',1701),
 ('store','store/Full-Kiting','store/Full-Kiting#history','tab','History','/Full-Kiting','history',1702),
 ('store','store/Make-Payment','store/Make-Payment#pending','tab','Pending Payments','/Make-Payment','pending',1901),
 ('store','store/Make-Payment','store/Make-Payment#history','tab','Payment History','/Make-Payment','history',1902),
 ('store','store/Quality-Check-In-Received-Item','store/Quality-Check-In-Received-Item#pending','tab','Pending','/Quality-Check-In-Received-Item','pending',2001),
 ('store','store/Quality-Check-In-Received-Item','store/Quality-Check-In-Received-Item#history','tab','History','/Quality-Check-In-Received-Item','history',2002),
 ('store','store/Send-Debit-Note','store/Send-Debit-Note#pending','tab','Pending','/Send-Debit-Note','pending',2101),
 ('store','store/Send-Debit-Note','store/Send-Debit-Note#history','tab','History','/Send-Debit-Note','history',2102),
 ('store','store/audit-data','store/audit-data#ALL','tab','All Pending','/audit-data','ALL',2201),
 ('store','store/audit-data','store/audit-data#AUDIT','tab','Audit','/audit-data','AUDIT',2202),
 ('store','store/audit-data','store/audit-data#RECTIFY','tab','Rectify','/audit-data','RECTIFY',2203),
 ('store','store/audit-data','store/audit-data#REAUDIT','tab','Reaudit','/audit-data','REAUDIT',2204),
 ('store','store/audit-data','store/audit-data#TALLY_ENTRY','tab','Tally Entry','/audit-data','TALLY_ENTRY',2205),
 ('store','store/audit-data','store/audit-data#AGAIN_AUDIT','tab','Again Audit','/audit-data','AGAIN_AUDIT',2206),
 ('store','store/audit-data','store/audit-data#COMPLETED','tab','Completed','/audit-data','COMPLETED',2207)
) as v(system_code,parent_key,scope_key,type,label,path,tab_id,sort_order)
join public.workspace_systems s on s.code=v.system_code
left join public.workspace_permission_scopes p on p.scope_key=v.parent_key
on conflict(scope_key) do update set
 system_id=excluded.system_id,parent_id=excluded.parent_id,type=excluded.type,
 label=excluded.label,path=excluded.path,tab_id=excluded.tab_id,sort_order=excluded.sort_order;

insert into public.workspace_permission_scopes
 (system_id,parent_id,scope_key,type,label,path,tab_id,sort_order)
select s.id,p.id,v.scope_key,v.type,v.label,v.path,v.tab_id,v.sort_order
from (values
 ('orders','orders/mis-reporting#mis','orders/mis-reporting#mis:Pending','tab','Pending Tasks','/mis-reporting','mis:Pending',1703),
 ('orders','orders/mis-reporting#mis','orders/mis-reporting#mis:History','tab','History Tasks','/mis-reporting','mis:History',1704),
 ('store','store/#analytics','store/#analytics:trend','tab','Monthly Business Trend','/','analytics:trend',6),
 ('store','store/#analytics','store/#analytics:department','tab','Department Indenting','/','analytics:department',7),
 ('store','store/#analytics','store/#analytics:activities','tab','Recent Activities','/','analytics:activities',8),
 ('store','store/#analytics','store/#analytics:pc','tab','PC Report Summary','/','analytics:pc',9),
 ('store','store/get-lift#history','store/get-lift#history:lifting','tab','Lifting History','/get-lift','history:lifting',1403),
 ('store','store/get-lift#history','store/get-lift#history:receipt','tab','Receipt History','/get-lift','history:receipt',1404)
) as v(system_code,parent_key,scope_key,type,label,path,tab_id,sort_order)
join public.workspace_systems s on s.code=v.system_code
left join public.workspace_permission_scopes p on p.scope_key=v.parent_key
on conflict(scope_key) do update set
 system_id=excluded.system_id,parent_id=excluded.parent_id,type=excluded.type,
 label=excluded.label,path=excluded.path,tab_id=excluded.tab_id,sort_order=excluded.sort_order;

-- Public reference data can be read after login. Users can read only their own
-- active profile and grants. All writes must go through the authorized backend.
alter table public.workspace_profiles enable row level security;
alter table public.workspace_systems enable row level security;
alter table public.workspace_permission_scopes enable row level security;
alter table public.workspace_permission_actions enable row level security;
alter table public.workspace_user_permissions enable row level security;
alter table public.workspace_impersonation_sessions enable row level security;

-- No browser role may read or write impersonation tokens or sessions.
-- Backend must validate admin status, target status, expiry, revocation and
-- current target permissions on every impersonated request.
revoke all on public.workspace_impersonation_sessions from public,anon,authenticated;
grant all on public.workspace_impersonation_sessions to service_role;

revoke all on public.workspace_profiles,public.workspace_systems,
 public.workspace_permission_scopes,public.workspace_permission_actions,
 public.workspace_user_permissions from anon,authenticated;
grant select on public.workspace_profiles,public.workspace_systems,
 public.workspace_permission_scopes,public.workspace_permission_actions,
 public.workspace_user_permissions to authenticated;
grant all on public.workspace_profiles,public.workspace_systems,
 public.workspace_permission_scopes,public.workspace_permission_actions,
 public.workspace_user_permissions to service_role;

drop policy if exists workspace_own_profile on public.workspace_profiles;
create policy workspace_own_profile on public.workspace_profiles
 for select to authenticated using (id=(select auth.uid()) and is_active);
drop policy if exists workspace_read_systems on public.workspace_systems;
create policy workspace_read_systems on public.workspace_systems
 for select to authenticated using (is_active);
drop policy if exists workspace_read_scopes on public.workspace_permission_scopes;
create policy workspace_read_scopes on public.workspace_permission_scopes
 for select to authenticated using (is_active);
drop policy if exists workspace_read_actions on public.workspace_permission_actions;
create policy workspace_read_actions on public.workspace_permission_actions
 for select to authenticated using (true);
drop policy if exists workspace_own_permissions on public.workspace_user_permissions;
create policy workspace_own_permissions on public.workspace_user_permissions
 for select to authenticated using (
  user_id=(select auth.uid()) and exists (
   select 1 from public.workspace_profiles p
   where p.id=(select auth.uid()) and p.is_active
  )
 );

commit;

-- Verification: expected 3 systems, 6 actions, 58 pages, 119 tabs.
select 'systems' as category,count(*) as records from public.workspace_systems
union all select 'actions',count(*) from public.workspace_permission_actions
union all select 'pages',count(*) from public.workspace_permission_scopes where type='page'
union all select 'tabs',count(*) from public.workspace_permission_scopes where type='tab';

-- ONE-TIME ADMIN SETUP (run separately after creating a user in Authentication).
-- Replace AUTH_USER_UUID with that user's real Auth UUID, then uncomment:
-- insert into public.workspace_profiles(id,username,full_name,is_super_admin)
-- values ('AUTH_USER_UUID'::uuid,'admin','Workspace Admin',true);
-- Re-running the main setup never creates or promotes an administrator.
--
-- This sets up the schema and catalog only. The application login and admin
-- save handlers must still be connected to Supabase Auth and these tables.

