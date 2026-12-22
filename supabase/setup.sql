-- Work Orders: shared storage with staff logins (docs/adr/0001).
--
-- Run this whole script once in the Supabase SQL Editor of each project
-- (the real one and the test one). It is safe to run again: it only creates
-- what is missing and replaces the functions with their latest version.
--
-- Staff sign in with Supabase Auth. Signed-in staff can read every Work Order,
-- but can only create or change them through the functions below, which hand
-- out Work Order Numbers one at a time so two people issuing at once never get
-- the same number.

-- The Work Order Number counter: a single row.
create table if not exists public.work_order_counter (
  id             int primary key default 1 check (id = 1),
  next_number    int not null default 1001,
  highest_issued int not null default 0
);
insert into public.work_order_counter (id) values (1) on conflict (id) do nothing;

-- Issued Work Orders. `record` holds everything printed on the Work Order,
-- exactly as Issued, so history can reprint it.
create table if not exists public.work_orders (
  number          int primary key,
  record          jsonb not null,
  issued_by       uuid not null references auth.users (id),
  issued_by_email text,
  issued_at       timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

alter table public.work_order_counter enable row level security;
alter table public.work_orders        enable row level security;

drop policy if exists "Staff can read the counter" on public.work_order_counter;
create policy "Staff can read the counter" on public.work_order_counter
  for select to authenticated using (true);

drop policy if exists "Staff can read Work Orders" on public.work_orders;
create policy "Staff can read Work Orders" on public.work_orders
  for select to authenticated using (true);

revoke all on public.work_order_counter, public.work_orders from anon, authenticated;
grant select on public.work_order_counter, public.work_orders to authenticated;

-- Issues a Work Order and returns its number.
-- With p_correct, corrects that Work Order instead (generating again after a
-- typo), but only if the signed-in staff member issued it and it hasn't been
-- sent; otherwise a new number is used.
create or replace function public.issue_work_order(p_record jsonb, p_correct int default null)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  n int;
begin
  if auth.uid() is null then
    raise exception 'Sign in to issue a Work Order';
  end if;

  if p_correct is not null then
    update work_orders
       set record = jsonb_set(p_record, '{woNum}', to_jsonb(p_correct)), updated_at = now()
     where number = p_correct and issued_by = auth.uid()
       and coalesce(record ->> 'status', '') <> 'Sent';
    if found then
      return p_correct;
    end if;
  end if;

  -- Locking the counter row makes simultaneous issues take turns.
  select next_number into n from work_order_counter where id = 1 for update;
  insert into work_orders (number, record, issued_by, issued_by_email)
  values (n, jsonb_set(p_record, '{woNum}', to_jsonb(n)), auth.uid(), auth.jwt() ->> 'email');
  update work_order_counter
     set next_number = n + 1, highest_issued = greatest(highest_issued, n)
   where id = 1;
  return n;
end;
$$;

-- Moves the counter to a new starting number. A Work Order Number is never
-- reused, so the number must be above the highest already issued.
create or replace function public.set_starting_number(p_number int)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  highest int;
begin
  if auth.uid() is null then
    raise exception 'Sign in to change the starting number';
  end if;
  select highest_issued into highest from work_order_counter where id = 1 for update;
  if p_number is null or p_number < 1 or p_number <= highest then
    raise exception 'Starting number must be above %, the highest Work Order Number already used.', highest;
  end if;
  update work_order_counter set next_number = p_number where id = 1;
end;
$$;

revoke all on function public.issue_work_order(jsonb, int)  from public, anon;
revoke all on function public.set_starting_number(int)      from public, anon;
grant execute on function public.issue_work_order(jsonb, int) to authenticated;
grant execute on function public.set_starting_number(int)     to authenticated;

-- ─────────────────────────────────────────────────────────────────────────
-- Shared Subcontractors, Sites, staff list and company Settings (#14).
-- Staff build these up as they issue Work Orders, and any signed-in staff
-- member can change them.

-- Saved Subcontractors, one per name (ignoring case). `entry` holds the name,
-- email and state, as offered when a Work Order is filled in.
create table if not exists public.subcontractors (
  name_key   text primary key,
  entry      jsonb not null,
  updated_at timestamptz not null default now()
);

-- Saved Sites, one per name (ignoring case). `entry` holds the address,
-- contact, phone, Site Access Details and remembered Equipment.
create table if not exists public.sites (
  name_key   text primary key,
  entry      jsonb not null,
  updated_at timestamptz not null default now()
);

-- Company Settings and the staff list: a single row.
create table if not exists public.company_settings (
  id         int primary key default 1 check (id = 1),
  settings   jsonb not null default '{}',
  updated_at timestamptz not null default now()
);
insert into public.company_settings (id) values (1) on conflict (id) do nothing;

alter table public.subcontractors   enable row level security;
alter table public.sites            enable row level security;
alter table public.company_settings enable row level security;

drop policy if exists "Staff manage Subcontractors" on public.subcontractors;
create policy "Staff manage Subcontractors" on public.subcontractors
  for all to authenticated using (true) with check (true);

drop policy if exists "Staff manage Sites" on public.sites;
create policy "Staff manage Sites" on public.sites
  for all to authenticated using (true) with check (true);

drop policy if exists "Staff manage Settings" on public.company_settings;
create policy "Staff manage Settings" on public.company_settings
  for all to authenticated using (true) with check (true);

revoke all on public.subcontractors, public.sites, public.company_settings from anon, authenticated;
grant select, insert, update, delete on public.subcontractors, public.sites to authenticated;
grant select, update on public.company_settings to authenticated;

-- ─────────────────────────────────────────────────────────────────────────
-- Importing a browser's Work Orders from before they were shared (#15).

-- Work Orders brought across from a browser are marked as imported.
alter table public.work_orders add column if not exists imported boolean not null default false;

-- Adds a browser's earlier Work Orders under their own numbers and moves the
-- counter above every number that browser used. Safe to run more than once:
-- a Work Order already in the database is skipped. If a number is already
-- used by a different Work Order, neither is changed and the number is
-- returned in `clashes` for staff to sort out.
create or replace function public.import_work_orders(p_records jsonb, p_highest_used int default 0)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  r        jsonb;
  n        int;
  existing jsonb;
  added    int := 0;
  already  int := 0;
  clashes  int[] := '{}';
  top      int := greatest(coalesce(p_highest_used, 0), 0);
  same     boolean;
begin
  if auth.uid() is null then
    raise exception 'Sign in to import Work Orders';
  end if;

  -- Hold the counter so nothing is issued part-way through the import.
  perform 1 from work_order_counter where id = 1 for update;

  for r in select value from jsonb_array_elements(coalesce(p_records, '[]'::jsonb)) loop
    if jsonb_typeof(r) <> 'object' or coalesce(r ->> 'woNum', '') !~ '^[0-9]{1,9}$' then
      continue;
    end if;
    n := (r ->> 'woNum')::int;
    if n < 1 then
      continue;
    end if;
    top := greatest(top, n);

    select record into existing from work_orders where number = n;
    if not found then
      insert into work_orders (number, record, issued_by, issued_by_email, imported)
      values (n, jsonb_set(r, '{woNum}', to_jsonb(n)), auth.uid(), auth.jwt() ->> 'email', true);
      added := added + 1;
    else
      same := coalesce(existing ->> 'subName', '')  = coalesce(r ->> 'subName', '')
          and coalesce(existing ->> 'siteName', '') = coalesce(r ->> 'siteName', '')
          and coalesce(existing ->> 'date', '')     = coalesce(r ->> 'date', '');
      if same then
        already := already + 1;
      else
        clashes := clashes || n;
      end if;
    end if;
  end loop;

  update work_order_counter
     set next_number = greatest(next_number, top + 1),
         highest_issued = greatest(highest_issued, top)
   where id = 1;

  return jsonb_build_object('added', added, 'already', already, 'clashes', to_jsonb(clashes));
end;
$$;

revoke all on function public.import_work_orders(jsonb, int) from public, anon;
grant execute on function public.import_work_orders(jsonb, int) to authenticated;

-- ─────────────────────────────────────────────────────────────────────────
-- Read-only link page for Subcontractors (#16).

-- Each Work Order has a long random link token (two random UUIDs: 244 random
-- bits) that opens it read-only without signing in, until it is revoked.
alter table public.work_orders add column if not exists link_token text;
alter table public.work_orders add column if not exists link_revoked boolean not null default false;
update public.work_orders
   set link_token = replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')
 where link_token is null;
alter table public.work_orders
  alter column link_token set default (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')),
  alter column link_token set not null;
create unique index if not exists work_orders_link_token on public.work_orders (link_token);

-- The Work Order for a link, as Issued, with the company logo; nothing if the
-- token doesn't match exactly or the link has been revoked. Anyone with the
-- link can call this; it never returns any other Work Order.
create or replace function public.work_order_for_link(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
           'record', w.record,
           'logo', coalesce((select settings ->> 'logo' from company_settings where id = 1), '')
         )
    from work_orders w
   where p_token ~ '^[0-9a-f]{64}$'
     and w.link_token = p_token
     and not w.link_revoked;
$$;

-- Revokes a Work Order's link, or restores it.
create or replace function public.set_work_order_link_revoked(p_number int, p_revoked boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in to change a Work Order link';
  end if;
  update work_orders set link_revoked = coalesce(p_revoked, true), updated_at = now() where number = p_number;
  if not found then
    raise exception 'There is no Work Order %', p_number;
  end if;
end;
$$;

revoke all on function public.work_order_for_link(text)                  from public;
revoke all on function public.set_work_order_link_revoked(int, boolean)   from public, anon;
grant execute on function public.work_order_for_link(text)                to anon, authenticated;
grant execute on function public.set_work_order_link_revoked(int, boolean) to authenticated;

-- Logs a Work Order as sent, once Outlook has accepted the email or staff say
-- they sent it. History shows the status and date.
create or replace function public.mark_work_order_sent(p_number int)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  sent timestamptz := now();
begin
  if auth.uid() is null then
    raise exception 'Sign in to mark a Work Order as sent';
  end if;
  update work_orders
     set record = record || jsonb_build_object('status', 'Sent', 'sentAt', sent),
         updated_at = now()
   where number = p_number;
  if not found then
    raise exception 'There is no Work Order %', p_number;
  end if;
  return sent;
end;
$$;

revoke all on function public.mark_work_order_sent(int) from public, anon;
grant execute on function public.mark_work_order_sent(int) to authenticated;

-- ─────────────────────────────────────────────────────────────────────────
-- Attachments on the link page (#17, docs/adr/0003).

-- Files attached to Work Orders: the Client's photos, earlier reports, floor
-- plans. A Work Order's record lists the attachments it was Issued with by id.
-- The file is kept here (base64) rather than in file storage so that the link
-- page can open it through the same token check as the Work Order.
create table if not exists public.attachments (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (length(name) between 1 and 200),
  content_type text not null default 'application/octet-stream',
  size         int  not null check (size between 0 and 10485760),
  data         text not null,
  uploaded_by  uuid not null default auth.uid() references auth.users (id),
  uploaded_at  timestamptz not null default now()
);

alter table public.attachments enable row level security;

drop policy if exists "Staff manage attachments" on public.attachments;
create policy "Staff manage attachments" on public.attachments
  for all to authenticated using (true) with check (true);

revoke all on public.attachments from anon, authenticated;
grant select, insert, delete on public.attachments to authenticated;

-- An attachment opened from a Work Order's link: only if the link is valid,
-- not revoked, and the Work Order lists that attachment.
create or replace function public.attachment_for_link(p_token text, p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('name', a.name, 'type', a.content_type, 'data', a.data)
    from work_orders w
    join attachments a on a.id = p_id
   where p_token ~ '^[0-9a-f]{64}$'
     and w.link_token = p_token
     and not w.link_revoked
     and coalesce(w.record -> 'attachments', '[]'::jsonb) @> jsonb_build_array(jsonb_build_object('id', p_id::text));
$$;

revoke all on function public.attachment_for_link(text, uuid) from public;
grant execute on function public.attachment_for_link(text, uuid) to anon, authenticated;
