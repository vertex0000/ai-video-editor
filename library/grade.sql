-- Lets the template library hold colour looks too. For the Supabase SQL Editor, once, after text.sql. Safe to run again.
alter table public.templates drop constraint if exists templates_kind_check;
alter table public.templates add constraint templates_kind_check check (kind in ('caption', 'scene', 'transition', 'text', 'grade'));
