-- For your computer and the tests only: here nobody waits to be let in. On dev and production everybody does.
update public.sign_up_rules set everybody_waits = false;

-- Two made-up stores. The sign-up trigger makes their accounts.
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

insert into public.bots (account_id, name, store_name, website_url, allowed_domains, confirmed_url)
select id, name || ' Help', name, 'https://' || site, array[site], 'https://' || site
from public.accounts, lateral (select replace(lower(name), ' ', '-') || '.example' as site) s;

-- Both have done the welcome page.
insert into public.welcome_answers (account_id, website, kind)
select id, replace(lower(name), ' ', '-') || '.example', case name when 'Store A' then 'online_shop' else 'services' end
from public.accounts;
insert into public.owner_yeses (account_id, what, is_yes, words, terms_version)
select id, 'terms', true, 'I''m 18 or older and I accept the Terms.', '2026-12-26' from public.accounts;

-- Twenty made-up answers, waiting to be learned. Store A sells sarees, Store B is a salon.
insert into public.sources (account_id, bot_id, type, faq_question, faq_answer)
select b.account_id, b.id, 'faq', faq.question, faq.answer
from (values
  ('Store A', 'How long does delivery take?', '3 to 5 days in most cities, and up to 8 days in villages.'),
  ('Store A', 'How much is delivery?', '₹60. It is free when you order for ₹999 or more.'),
  ('Store A', 'Can I pay when the order arrives?', 'Yes, for orders up to ₹5,000.'),
  ('Store A', 'Can I return a saree?', 'Yes, within 7 days, if it is not washed or worn and the tag is still on.'),
  ('Store A', 'When do I get my money back?', 'Within 5 working days after the saree reaches us.'),
  ('Store A', 'Does the saree come with a blouse piece?', 'Yes, every saree comes with 80 cm of blouse cloth. We do not stitch it.'),
  ('Store A', 'How do I wash a silk saree?', 'Give it to a dry cleaner. Please do not wash it at home.'),
  ('Store A', 'Is the colour the same as in the photo?', 'Very close. Phone screens can show it a little lighter or darker.'),
  ('Store A', 'Do you send sarees outside India?', 'Not yet. We deliver only in India.'),
  ('Store A', 'Do you have a shop I can visit?', 'Yes, in Kanchipuram. It is open from 10 am to 8 pm, and closed on Tuesday.'),
  ('Store B', 'When are you open?', 'Every day from 10 am to 8 pm, except Monday.'),
  ('Store B', 'Do I need to book?', 'Please book for a facial or hair colour. For a haircut you can just walk in.'),
  ('Store B', 'How much is a haircut?', '₹350 for women, ₹200 for men and ₹150 for children under 10.'),
  ('Store B', 'How long does hair colour take?', 'About 2 hours. Long hair can take 3 hours.'),
  ('Store B', 'Do you do bridal make-up?', 'Yes, from ₹12,000. Please book one month before the wedding.'),
  ('Store B', 'Can you come to my home?', 'Yes, for bridal make-up only, within 15 km of the salon.'),
  ('Store B', 'How do I pay?', 'Cash, card or UPI.'),
  ('Store B', 'Can I change my booking?', 'Yes. Please call us at least 3 hours before.'),
  ('Store B', 'Is there parking?', 'Yes, for bikes in front and for cars behind the building.'),
  ('Store B', 'Do you treat men too?', 'Yes, haircuts, shaves and facials.')
) faq (store, question, answer)
join public.bots b on b.store_name = faq.store;
