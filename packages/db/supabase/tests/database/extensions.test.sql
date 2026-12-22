begin;
select plan(4);

select has_extension('extensions', 'vector', 'vector is on');
select has_extension('extensions', 'pgcrypto', 'pgcrypto is on');
select has_function('public', 'set_updated_at', 'the updated_at helper exists');

create table public.made_by_a_test (id int, updated_at timestamptz default '2000-01-01');
create trigger t before update on public.made_by_a_test
  for each row execute function public.set_updated_at();
insert into public.made_by_a_test (id) values (1);
update public.made_by_a_test set id = 2;
select is((select updated_at from public.made_by_a_test), now(), 'changing a row updates updated_at');

select * from finish();
rollback;
