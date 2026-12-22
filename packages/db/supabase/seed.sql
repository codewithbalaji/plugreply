-- Two made-up stores, for your computer only. The sign-up trigger makes their accounts.
insert into auth.users
  (instance_id, id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
   confirmation_token, recovery_token, email_change, email_change_token_new)
select '00000000-0000-0000-0000-000000000000', id::uuid, 'authenticated', 'authenticated', email, now(),
  '{"provider":"email","providers":["email"]}', json_build_object('full_name', name), now(), now(), '', '', '', ''
from (values
  ('a0000000-0000-4000-8000-000000000001', 'store-a@example.com', 'Store A'),
  ('b0000000-0000-4000-8000-000000000002', 'store-b@example.com', 'Store B')
) owner (id, email, name);

insert into auth.identities (user_id, provider_id, provider, identity_data, created_at, updated_at)
select id, id::text, 'email', json_build_object('sub', id, 'email', email, 'email_verified', true), now(), now()
from auth.users;

insert into public.bots (account_id, name, store_name, website_url, allowed_domains)
select id, name || ' Help', name, 'https://' || site, array[site]
from public.accounts, lateral (select replace(lower(name), ' ', '-') || '.example' as site) s;
