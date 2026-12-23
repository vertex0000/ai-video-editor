-- Lets one person add their own looks to the template library from the editor. For the Supabase SQL Editor, after templates.sql.
-- First make that person's login: Authentication > Users > Add user > Create new user, with "Auto Confirm User" on.
-- Everybody else can still only read, also if they manage to make an account.

create schema if not exists private; -- not reachable through the API
create table if not exists private.library_owner (
  only_one boolean primary key default true check (only_one),
  user_id uuid not null references auth.users (id) on delete cascade
);
alter table private.library_owner enable row level security;
revoke all on private.library_owner from public, anon, authenticated;

-- The one login of this project becomes the owner. With none, or more than one, nothing is changed.
do $$
begin
  if not exists (select from private.library_owner) then
    if (select count(*) from auth.users) <> 1 then
      raise exception 'There must be exactly one login (Authentication > Users). Found %.', (select count(*) from auth.users);
    end if;
    insert into private.library_owner (user_id) select id from auth.users;
  end if;
end $$;

create or replace function private.owns_library() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select from private.library_owner where user_id = (select auth.uid())) $$;
revoke all on function private.owns_library() from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.owns_library() to authenticated;

-- The looks that come with the editor (builtin) can still be changed only here in the dashboard.
grant insert (id, kind, name, data), update (name, data), delete on public.templates to authenticated;
drop policy if exists "The owner adds looks" on public.templates;
drop policy if exists "The owner changes looks" on public.templates;
drop policy if exists "The owner deletes looks" on public.templates;
create policy "The owner adds looks" on public.templates for insert to authenticated
  with check (not builtin and (select private.owns_library()));
create policy "The owner changes looks" on public.templates for update to authenticated
  using (not builtin and (select private.owns_library())) with check (not builtin and (select private.owns_library()));
create policy "The owner deletes looks" on public.templates for delete to authenticated
  using (not builtin and (select private.owns_library()));

-- Should show your own email address
select u.email as library_owner from private.library_owner o join auth.users u on u.id = o.user_id;
