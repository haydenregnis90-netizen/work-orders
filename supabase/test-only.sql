-- TEST PROJECT ONLY. NEVER RUN THIS ON THE REAL PROJECT.
--
-- Lets the automated tests empty the test database before each test, so every
-- test starts from Work Order 1001. Any signed-in user of the project can call
-- it, which is why it must only ever exist in the test project.
--
-- Run supabase/setup.sql first, then this (again, whenever setup.sql changes), in the test project's SQL Editor.

create or replace function public.reset_for_tests()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in first';
  end if;
  delete from work_orders where true;
  update work_order_counter set next_number = 1001, highest_issued = 0 where id = 1;
  delete from attachments where true;
  delete from subcontractors where true;
  delete from sites where true;
  update company_settings set settings = '{}', updated_at = now() where id = 1;
end;
$$;

revoke all on function public.reset_for_tests() from public, anon;
grant execute on function public.reset_for_tests() to authenticated;
