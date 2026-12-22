create extension if not exists vector with schema extensions; -- halfvec and iterative scan need 0.8 or later
create extension if not exists pgcrypto with schema extensions; -- gen_random_bytes

-- Used by every table that has updated_at.
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at := now(); return new; end $$;
revoke all on function public.set_updated_at() from public, anon, authenticated;

-- Safety net: nothing new is open to browsers unless a grant opens it.
-- The CLI picks the order of these files, so every table and function also has its own revoke.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated;
alter default privileges revoke execute on functions from public;
alter default privileges in schema public grant execute on functions to service_role;
