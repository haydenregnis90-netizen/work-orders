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
-- typo), but only if the signed-in staff member issued it; otherwise a new
-- number is used.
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
     where number = p_correct and issued_by = auth.uid();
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
