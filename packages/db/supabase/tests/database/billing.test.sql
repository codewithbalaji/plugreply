-- Paying at Dodo: what each of its messages does to the plan, also twice, late and in the wrong order. All of this runs
-- in one transaction, so now() stands still: the tests move the saved times. scripts/at-once.mjs tries 50 at the same
-- moment. Each part has businesses of its own: 'renews' is renews@example.com, its customer cus_renews at Dodo, and its
-- subscription sub_renews.
begin;
select plan(181);

-- Runs one statement and gives its first value, or the error.
create function pg_temp.try(statement text) returns text language plpgsql as $$
declare result text;
begin
  execute statement into result;
  return result;
exception when others then
  return case sqlstate when 'P0001' then sqlerrm else sqlstate end;
end $$;
-- Runs one statement as this owner and says how many rows it touched, or the error.
create function pg_temp.run(who text, statement text) returns text language plpgsql as $$
declare touched integer; v_owner uuid := (select id from auth.users where email = who || '@example.com');
begin
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner)::text, true);
  perform set_config('role', 'authenticated', true);
  execute statement;
  get diagnostics touched = row_count;
  perform set_config('role', 'none', true);
  return touched || ' rows';
exception when others then
  return case sqlstate when '42501' then 'refused' else sqlstate end;
end $$;
create function pg_temp.account(who text) returns uuid language sql as $$
  select a.id from public.accounts a join auth.users u on u.id = a.owner_user_id where u.email = who || '@example.com'
$$;
-- A new business on Free that opened the payment page once.
create function pg_temp.buyer(who text) returns void language plpgsql as $$
begin
  insert into auth.users (id, email) values (gen_random_uuid(), who || '@example.com');
  perform public.save_customer(pg_temp.account(who), 'cus_' || who);
end $$;
-- "starter subscription", and when the plan ends: "in 3 days".
create function pg_temp.state(who text) returns text language sql as $$
  select concat_ws(' ', a.plan_id, a.plan_source, 'in ' || (a.plan_expires_at - now()))
  from public.accounts a where a.id = pg_temp.account(who)
$$;
create function pg_temp.used(who text) returns text language sql as $$
  select u.used || '/' || u.msg_limit from public.peek_usage(pg_temp.account(who)) u
$$;
create function pg_temp.use(who text, messages integer) returns void language plpgsql as $$
begin
  for n in 1..messages loop
    perform public.use_message(pg_temp.account(who));
  end loop;
end $$;
-- One message from Dodo, and the plan after it. `more` changes what Dodo says; times are counted from now:
-- event, looked, deadline (past_due_ends_at), sub, plan (null: not ours), cancel, paid, created, next, next_at.
-- Its first payment came, but not with "never".
create function pg_temp.dodo(who text, status text, more jsonb default '{}') returns text language plpgsql as $$
declare answer record;
begin
  select * into answer from public.apply_billing_event(
    coalesce(more ->> 'event', gen_random_uuid()::text), 'subscription.updated',
    now() + coalesce(more ->> 'looked', '0 days')::interval, now() + (more ->> 'deadline')::interval,
    jsonb_build_object(
      'id', coalesce(more ->> 'sub', 'sub_' || who), 'customer_id', 'cus_' || who,
      'plan_id', case when more ? 'plan' then more ->> 'plan' else 'starter' end,
      'status', status, 'is_paid', not coalesce((more ->> 'never')::boolean, false), 'cancel_at_end', coalesce((more ->> 'cancel')::boolean, false),
      'paid_until', now() + coalesce(more ->> 'paid', '30 days')::interval,
      'created_at', now() + coalesce(more ->> 'created', '-1 hour')::interval,
      'next_plan_id', more ->> 'next', 'next_plan_at', now() + (more ->> 'next_at')::interval), null);
  return answer.result || case when answer.two_subscriptions then ', two' else '' end || ': '
    || coalesce(pg_temp.state(who), 'nobody');
end $$;
-- So much time passes for the subscriptions and the plan. The month of messages stands still, see next_month.
create function pg_temp.later(who text, how_long interval) returns void language sql as $$
  update public.subscriptions set paid_until = paid_until - how_long, next_plan_at = next_plan_at - how_long,
    unpaid_until = unpaid_until - how_long, ends_at = ends_at - how_long, created_at = created_at - how_long,
    looked_at = looked_at - how_long
  where account_id = pg_temp.account(who);
  update public.accounts set plan_expires_at = plan_expires_at - how_long where id = pg_temp.account(who);
$$;
-- 31 days, so that a new month of messages has begun, whatever day it is today.
create function pg_temp.next_month(who text) returns void language sql as $$
  select pg_temp.later(who, '31 days');
  update public.accounts set period_anchor = period_anchor - interval '31 days' where id = pg_temp.account(who);
  update public.usage set period_start = period_start - 31 where account_id = pg_temp.account(who);
$$;
create function pg_temp.night(who text) returns text language plpgsql as $$
begin
  perform public.end_expired_plans();
  return pg_temp.state(who);
end $$;
create function pg_temp.overdue() returns integer language sql as $$
  select overdue from public.end_expired_plans()
$$;
-- The emails about payments: how many were written, and how many may go now.
create function pg_temp.emails(who text) returns text language sql as $$
  select count(*) || ' written, ' || count(*) filter (where exists (select from public.waiting_alerts(l.id))) || ' may go'
  from public.alerts l where l.account_id = pg_temp.account(who) and l.kind = 'payment_failed'
$$;
-- What the doors for paying get.
create function pg_temp.billing(who text) returns text language sql as $$
  select concat_ws(' ', b.customer_id, b.subscription_id, b.plan_id, b.status, b.cancel_at_end, 'then ' || b.next_plan_id,
    case when not b.is_paid then 'never paid' end,
    'page ' || b.checkout_plan_id || ' ' || b.checkout_url)
  from public.billing_of(pg_temp.account(who)) b
$$;
-- What the owner's own screen says about the end, the payment and the next plan.
create function pg_temp.mine(who text) returns text language plpgsql as $$
declare result text;
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', (select id from auth.users where email = who || '@example.com'))::text, true);
  perform set_config('role', 'authenticated', true);
  select concat_ws(', ', plan_id, ends_because || ' in ' || (ends_at - now()), case when is_unpaid then 'unpaid' end,
      'pays in ' || (pays_next_at - now()), next_plan_id || ' in ' || (next_plan_at - now()))
    into result from public.my_plan();
  perform set_config('role', 'none', true);
  return result;
end $$;
-- Does the owner's screen offer the bills?
create function pg_temp.bills(who text) returns boolean language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', (select id from auth.users where email = who || '@example.com'))::text, true);
  return (select has_bills from public.my_plan());
end $$;
-- Opens payment page number n, after finding that page `closed` is used up or closed. Gives the page to use.
create function pg_temp.open(who text, plan text, n integer, closed integer default null) returns text language sql as $$
  select public.save_checkout(pg_temp.account(who), plan, 'https://pay.example/' || n, 'https://pay.example/' || closed)
$$;
create function pg_temp.opened(who text, ago interval) returns void language sql as $$
  update public.billing_accounts set checkout_at = now() - ago where account_id = pg_temp.account(who)
$$;

-- The customer and the payment page
insert into auth.users (id, email) values (gen_random_uuid(), 'page@example.com');
select is(pg_temp.billing('page'), null, 'a new business has no customer at Dodo');
select is(pg_temp.try(format('select public.save_checkout(%L, %L, %L, null)', pg_temp.account('page'), 'starter', 'https://pay.example/0')), 'NOT_FOUND', 'so no payment page is kept for it');
select is(public.save_customer(pg_temp.account('page'), 'cus_page'), 'cus_page', 'the customer is saved');
select is(public.save_customer(pg_temp.account('page'), 'cus_late'), 'cus_page', 'made twice in the same moment: the first one stays');
select pg_temp.buyer('other');
select is(pg_temp.try(format('select public.save_customer(%L, %L)', gen_random_uuid(), 'cus_x')), '23503', 'an unknown account has none');
insert into auth.users (id, email) values (gen_random_uuid(), 'thief@example.com');
select is(pg_temp.try(format('select public.save_customer(%L, %L)', pg_temp.account('thief'), 'cus_page')), '23505', 'and nobody gets another business''s customer');
select is(pg_temp.open('page', 'starter', 1), 'https://pay.example/1', 'a payment page is opened');
select is(pg_temp.billing('page') || ' / ' || pg_temp.billing('other'), 'cus_page page starter https://pay.example/1 / cus_other', 'and kept, for this business only');
select is((select checkout_at from public.billing_of(pg_temp.account('page'))), now(), 'with the time');
select is(pg_temp.open('page', 'growth', 2), 'https://pay.example/2', 'one for another plan takes its place');
select is(pg_temp.open('page', 'growth', 3), 'https://pay.example/2', 'a second one for the same plan loses: everybody gets the first');
select is(pg_temp.open('page', 'growth', 3, 1), 'https://pay.example/2', 'also when another page was closed');
select is(pg_temp.open('page', 'growth', 3, 2), 'https://pay.example/3', 'but when this one is used up or closed, the new one takes its place');
select is(pg_temp.open('page', 'growth', 4, 2), 'https://pay.example/3', 'and a second phone that found the same one closed gets the new one');
select pg_temp.opened('page', '14 minutes');
select is(pg_temp.open('page', 'growth', 5), 'https://pay.example/3', 'after 14 minutes it still wins');
select pg_temp.opened('page', '15 minutes');
select is(pg_temp.billing('page'), 'cus_page page growth https://pay.example/3', 'after 15 it can still be paid, so the door still knows it');
select is(pg_temp.open('page', 'growth', 5), 'https://pay.example/5', 'but a new one takes its place');
select pg_temp.opened('page', '19 minutes');
select is(pg_temp.billing('page'), 'cus_page page growth https://pay.example/5', 'after 19 minutes too');
select pg_temp.opened('page', '20 minutes');
select is(pg_temp.billing('page'), 'cus_page', 'after 20 it is closed at Dodo');
select pg_temp.open('page', 'growth', 6);
select is(pg_temp.dodo('page', 'cancelled', '{"sub":"sub_before","created":"-1 minute","never":true}'), 'applied: free default', 'news about one that is older than the page');
select is(pg_temp.billing('page'), 'cus_page page growth https://pay.example/6', 'doesn''t use the page up');
select is(pg_temp.dodo('page', 'pending', '{"created":"0 days","never":true}'), 'applied: free default', 'one from this page, whose payment isn''t through: no plan yet');
select is(pg_temp.billing('page'), 'cus_page sub_page starter pending f never paid', 'the page is used up, and the door can end it before another one is bought');
select is((select concat_ws(' ', paid_until is null, status) from public.subscriptions where id = 'sub_page'), 't pending', 'nothing is paid, whatever date Dodo gives');
select pg_temp.open('page', 'growth', 7);
select is(pg_temp.dodo('page', 'failed', '{"never":true}'), 'applied: free default', 'the payment is refused: no plan');
select is(pg_temp.billing('page'), 'cus_page page growth https://pay.example/7', 'a page that was opened after it is still good');
select pg_temp.dodo('page', 'cancelled', '{"never":true}');
select is(pg_temp.bills('page'), false, 'nothing was ever paid, so there are no bills');
select is(pg_temp.dodo('page', 'active', '{"sub":"sub_page2","created":"0 days"}'), 'applied: starter subscription', 'then one is paid');
select is(pg_temp.dodo('page', 'cancelled', '{"sub":"sub_page2","created":"0 days"}'), 'applied: free default', 'and cancelled at once');
select is(pg_temp.bills('page') || ' ' || pg_temp.bills('other'), 'true false', 'the bills stay, for this business only');
select is(pg_temp.billing('page'), 'cus_page', 'buying again within 15 minutes gets a new page, not the used one');

-- Buying, and messages that change nothing
select pg_temp.buyer('buys');
select pg_temp.use('buys', 40);
select is(pg_temp.used('buys'), '40/100', 'Free, with 40 messages used today');
select is(pg_temp.dodo('buys', 'active', '{"event":"evt_1"}'), 'applied: starter subscription', 'paid: the plan of its product');
select is(pg_temp.used('buys'), '0/2000', 'with a new month of messages, also on the same day');
select is(pg_temp.state('other'), 'free default', 'the other business stays on Free');
select is(pg_temp.billing('buys'), 'cus_buys sub_buys starter active f', 'the doors know it');
select is(pg_temp.mine('buys'), 'starter, pays in 30 days', 'the owner sees the next payment');
select is(pg_temp.dodo('buys', 'expired', '{"event":"evt_1"}'), 'repeated: starter subscription', 'the same message again changes nothing, whatever it says');
select is(pg_temp.dodo('buys', 'expired', '{"looked":"-1 second"}'), 'older: starter subscription', 'nor does an older look at Dodo that comes later');
select is(pg_temp.dodo('buys', 'active', '{"plan":null}'), 'unknown_product: starter subscription', 'nor a product we don''t know');
select is(pg_temp.dodo('stranger', 'active'), 'unknown_customer: nobody', 'nor a customer we don''t know');
select is(pg_temp.dodo('other', 'active', '{"sub":"sub_buys","plan":"growth"}'), 'unknown_customer: free default', 'nor another customer with this subscription');
select is(pg_temp.state('buys') || ', ' || (select account_id = pg_temp.account('buys') from public.subscriptions where id = 'sub_buys'), 'starter subscription, true', 'which stays with its own business');
select is((select concat_ws(' ', result, two_subscriptions) from public.apply_billing_event('evt_2', 'payment.succeeded', now(), null, null, null)), 'ignored f', 'a message about something else is written down');
select is((select concat_ws(' ', result, two_subscriptions) from public.apply_billing_event('evt_2', 'payment.succeeded', now(), null, null, null)), 'repeated f', 'once');
select is((select concat_ws(' ', result, two_subscriptions) from public.apply_billing_event('evt_3', 'payment.succeeded', now(), null, 'null', null)), 'ignored f', 'also when it comes as an empty value');
select is((select string_agg(id || ' ' || type || ' ' || result, ', ' order by id) from public.webhook_events where id like 'evt%'),
  'evt_1 subscription.updated applied, evt_2 payment.succeeded ignored, evt_3 payment.succeeded ignored', 'with its kind and what we did');
select is((select string_agg(attname, ' ' order by attnum) from pg_attribute where attrelid = 'public.webhook_events'::regclass and attnum > 0 and not attisdropped),
  'id type received_at looked_at result', 'and there is no place for its text');
select pg_temp.buyer('fixed');
select is(pg_temp.dodo('fixed', 'active', '{"event":"evt_4","plan":null}'), 'unknown_product: free default', 'our list of products was wrong');
select is(pg_temp.dodo('fixed', 'active', '{"event":"evt_4"}'), 'applied: starter subscription', 'it is put right, and the same message sent again works');
select is(pg_temp.dodo('fixed', 'expired', '{"event":"evt_4"}'), 'repeated: starter subscription', 'once');
select is((select result from public.apply_billing_event('evt_7', 'subscription.active', now(), null, null, 'not_at_dodo')), 'not_at_dodo', 'Dodo doesn''t know the subscription that its message names');
select is((select result from public.webhook_events where id = 'evt_7'), 'not_at_dodo', 'that is written down');
select is((select result from public.apply_billing_event('evt_7', 'subscription.active', now(), null, null, 'not_at_dodo')), 'not_at_dodo', 'and looked at again when it is sent again');
select is(pg_temp.dodo('fixed', 'active', '{"event":"evt_7","plan":"growth"}'), 'applied: growth subscription', 'now Dodo does, and it works');
select is((select result from public.apply_billing_event('evt_7', 'subscription.active', now(), null, null, 'not_at_dodo')), 'repeated', 'once');
select pg_temp.buyer('oldprice');
select pg_temp.dodo('oldprice', 'active');
select is(pg_temp.dodo('oldprice', 'active', '{"plan":null}'), 'unknown_product: starter subscription', 'a product that left our settings: the plan runs on');
select is(pg_temp.dodo('oldprice', 'past_due', '{"plan":null}'), 'applied: starter subscription in 3 days', 'its payment can fail');
select is(pg_temp.dodo('oldprice', 'expired', '{"plan":null}'), 'applied: free default', 'and it can end');
select is(pg_temp.dodo('oldprice', 'expired', '{"plan":null,"sub":"sub_foreign"}'), 'unknown_product: free default', 'one that we never knew stays unknown');
select pg_temp.buyer('digits');
select is((select result from public.apply_billing_event('evt_5', 'subscription.active', now(), null, '{"id":"sub_digits","customer_id":"cus_digits","plan_id":"growth","status":"active","is_paid":true,"cancel_at_end":false,
  "paid_until":"2099-01-25T05:36:56.084810123Z","created_at":"2026-12-25T05:36:56.084810123Z","next_plan_id":null,"next_plan_at":null}', null)), 'applied', 'dates may have 9 digits after the second');
select is((select paid_until = '2099-01-25 05:36:56.08481+00' from public.subscriptions where id = 'sub_digits'), true, 'and are read right');
select is(pg_temp.try($$ select public.apply_billing_event('evt_6', 'subscription.active', now(), null, '{"id":"sub_new","customer_id":"cus_digits","plan_id":"growth","status":"odd","is_paid":true,"cancel_at_end":false,"paid_until":"2099-01-25T05:36:56Z","created_at":"2099-01-25T05:36:56Z"}', null) $$),
  '23514', 'a state that Dodo doesn''t have today is an error');
select is((select count(*)::integer from public.webhook_events where id = 'evt_6'), 0, 'then nothing is kept, so Dodo''s next try isn''t taken for a second one');

-- Dodo says "active", but the money isn't there
select pg_temp.buyer('waits');
select is(pg_temp.dodo('waits', 'active', '{"never":true}'), 'applied: free default', 'active before the money: no plan yet');
select is(pg_temp.mine('waits') || ' ' || pg_temp.bills('waits'), 'free false', 'and the owner sees no payment date, no failed payment and no bills');
select is(pg_temp.billing('waits'), 'cus_waits sub_waits starter active f never paid', 'the doors know that it is there');
select is(pg_temp.dodo('waits', 'active'), 'applied: starter subscription', 'the money comes: the plan starts');
select is(pg_temp.mine('waits') || ' ' || pg_temp.bills('waits'), 'starter, pays in 30 days true', 'with a payment date and bills');
select is(pg_temp.dodo('waits', 'active', '{"never":true}'), 'applied: starter subscription', 'paid once is paid for ever');
select is(pg_temp.dodo('waits', 'past_due', '{"never":true,"deadline":"3 days"}'), 'applied: starter subscription in 3 days', 'also when a later payment fails');
select pg_temp.buyer('bounces');
select pg_temp.dodo('bounces', 'active', '{"never":true}');
select is(pg_temp.dodo('bounces', 'on_hold', '{"never":true}') || ', ' || pg_temp.dodo('bounces', 'past_due', '{"never":true,"deadline":"3 days"}'), 'applied: free default, applied: free default', 'the first payment fails: no plan, not even for 3 days');
select is(pg_temp.emails('bounces') || ' / ' || pg_temp.mine('bounces'), '0 written, 0 may go / free', 'no email and no banner');
select is(pg_temp.dodo('bounces', 'cancelled', '{"never":true,"cancel":true}'), 'applied: free default', 'nor for a month, when it is cancelled for the end of it');
select is(pg_temp.billing('bounces'), 'cus_bounces', 'then the owner can choose again');
select is(pg_temp.dodo('bounces', 'active', '{"sub":"sub_better"}'), 'applied: starter subscription', 'and gets that plan');
select pg_temp.buyer('gift');
select public.grant_beta(pg_temp.account('gift'), 'growth', now() + interval '60 days');
select is(pg_temp.dodo('gift', 'active', '{"never":true}') || ', ' || pg_temp.dodo('gift', 'on_hold', '{"never":true}'), 'applied: growth beta in 60 days, applied: growth beta in 60 days', 'one that was never paid doesn''t touch a beta');
select is(pg_temp.mine('gift'), 'growth, beta in 60 days', 'and the owner sees nothing of it');
select pg_temp.buyer('second');
select pg_temp.dodo('second', 'active', '{"plan":"growth"}');
select is(pg_temp.dodo('second', 'active', '{"sub":"sub_extra","created":"-1 minute","never":true}'), 'applied: growth subscription', 'nor a plan that is paid, also when it is newer');
select is(pg_temp.dodo('second', 'on_hold', '{"sub":"sub_extra","created":"-1 minute","never":true}') || ', ' || pg_temp.emails('second'), 'applied: growth subscription, 0 written, 0 may go', 'in no state');
select is(pg_temp.billing('second') || ' / ' || pg_temp.mine('second'), 'cus_second sub_second growth active f / growth, pays in 30 days', 'the paid one is the one that counts');
select is(pg_temp.dodo('second', 'active', '{"sub":"sub_extra","created":"-1 minute"}'), 'applied, two: starter subscription', 'until the other one is paid too');

-- The month is paid on time
select pg_temp.buyer('renews');
select pg_temp.dodo('renews', 'active');
select pg_temp.use('renews', 3);
select pg_temp.next_month('renews');
select period_anchor as anchor from public.accounts where id = pg_temp.account('renews') \gset
select is(pg_temp.used('renews'), '0/2000', 'a month later the count begins again, by itself');
select pg_temp.use('renews', 2);
select is(pg_temp.dodo('renews', 'active'), 'applied: starter subscription', 'then Dodo says that the month is paid');
select is(pg_temp.used('renews'), '2/2000', 'and the count doesn''t begin a second time');
select pg_temp.dodo('renews', 'active', '{"paid":"60 days"}');
select is(pg_temp.used('renews'), '2/2000', 'nor when a payment comes early');
select is((select period_anchor from public.accounts where id = pg_temp.account('renews')), :'anchor', 'the month keeps its day');
select is(pg_temp.dodo('renews', 'active', '{"plan":"growth"}') || ' ' || pg_temp.used('renews'), 'applied: growth subscription 0/6000', 'moving up starts a new month');

-- It is paid two days late
select pg_temp.buyer('late');
select pg_temp.dodo('late', 'active');
select pg_temp.next_month('late');
select period_anchor as anchor from public.accounts where id = pg_temp.account('late') \gset
select pg_temp.use('late', 2);
select is(pg_temp.dodo('late', 'past_due', '{"deadline":"3 days"}'), 'applied: starter subscription in 3 days', 'the payment fails: the plan stays until Dodo''s day');
select pg_temp.use('late', 3);
select pg_temp.later('late', '2 days');
select is(pg_temp.dodo('late', 'active', '{"paid":"28 days"}'), 'applied: starter subscription', 'paid after two days: it goes on');
select is(pg_temp.used('late') || ' ' || (select period_anchor = :'anchor' from public.accounts where id = pg_temp.account('late')), '5/2000 true', 'in the same month of messages');
select pg_temp.buyer('processing');
select pg_temp.dodo('processing', 'active');
select pg_temp.next_month('processing');
select is(pg_temp.dodo('processing', 'active', '{"paid":"30 days"}'), 'applied: starter subscription', 'the date moves a month on while the money is still on its way: the plan runs');
select is(pg_temp.dodo('processing', 'past_due', '{"paid":"30 days"}'), 'applied: starter subscription in 3 days', 'it fails: 3 days from then, not until the new date');

-- A payment fails
select pg_temp.buyer('fails');
select pg_temp.dodo('fails', 'active');
select is(pg_temp.dodo('fails', 'past_due', '{"plan":"growth","deadline":"2 days"}'), 'applied: starter subscription in 2 days', 'a failed payment for a bigger plan doesn''t give it');
select is(pg_temp.emails('fails'), '1 written, 1 may go', 'the owner gets an email');
select is(pg_temp.mine('fails'), 'starter, unpaid in 2 days, unpaid', 'and sees it');
select is(pg_temp.billing('fails'), 'cus_fails sub_fails growth past_due f', 'the doors know it too');
select is(pg_temp.dodo('fails', 'past_due', '{"deadline":"3 days"}'), 'applied: starter subscription in 2 days', 'a second message doesn''t give more days');
select is(pg_temp.dodo('fails', 'on_hold'), 'applied: starter subscription in 2 days', 'nor another state');
select is(pg_temp.emails('fails'), '1 written, 1 may go', 'and brings no second email');
select concat_ws(' ', kind, plan_name, ends_at - now()) as claimed
from public.claim_alert((select id from public.alerts where account_id = pg_temp.account('fails') and kind = 'payment_failed')) \gset
select is(:'claimed'::text, 'payment_failed Starter 2 days', 'the email names the plan and the day');
update public.alerts set try_after = now(), last_error = '500 application_error' where account_id = pg_temp.account('fails');
select is(pg_temp.dodo('fails', 'active'), 'applied: starter subscription', 'it is paid: no end any more');
select is(pg_temp.emails('fails'), '1 written, 0 may go', 'and an email that isn''t out yet doesn''t go');
select is(pg_temp.dodo('fails', 'past_due', '{"looked":"-1 minute"}'), 'older: starter subscription', 'an older look from before the payment changes nothing');
select pg_temp.later('fails', '30 days');
select is(pg_temp.dodo('fails', 'on_hold'), 'applied: starter subscription in 3 days', 'the next failed payment: 3 days from the first notice when Dodo gives no day');
select is(pg_temp.emails('fails'), '2 written, 1 may go', 'with its own email');
select pg_temp.later('fails', '3 days');
select is(pg_temp.emails('fails'), '2 written, 0 may go', 'which doesn''t go when the day has passed');
select pg_temp.use('fails', 4);
select is(pg_temp.night('fails'), 'free default', 'after 3 days the plan ends at night');
select is(pg_temp.dodo('fails', 'on_hold'), 'applied: free default', 'a later message about it doesn''t bring it back');
select is(pg_temp.dodo('fails', 'past_due', '{"deadline":"3 days"}'), 'applied: free default', 'whatever day it names');
select is(pg_temp.emails('fails'), '2 written, 0 may go', 'and writes no email');
select is(pg_temp.mine('fails'), 'free, unpaid', 'the owner sees that the payment is still open');
select is(pg_temp.billing('fails'), 'cus_fails sub_fails starter past_due f', 'and can pay it, or cancel it');
select pg_temp.use('fails', 1);
select is(pg_temp.dodo('fails', 'active') || ' ' || pg_temp.used('fails'), 'applied: starter subscription 0/2000', 'paid after that: the plan comes back, with a new month');
select is(pg_temp.mine('fails'), 'starter, pays in 30 days', 'and all is well');
select pg_temp.dodo('fails', 'past_due');
select pg_temp.later('fails', '4 days');
select is(pg_temp.dodo('fails', 'on_hold'), 'applied: free default', 'the last day has passed: the message itself ends the plan, before the night');
select is(pg_temp.dodo('fails', 'cancelled'), 'applied: free default', 'the owner cancels it');
select is(pg_temp.mine('fails') || ' / ' || pg_temp.billing('fails'), 'free / cus_fails', 'then nothing is open, and the owner can choose again');
select pg_temp.buyer('never');
select is(pg_temp.dodo('never', 'past_due', '{"deadline":"3 days"}') || ', ' || pg_temp.emails('never'), 'applied: free default, 0 written, 0 may go', 'one that never gave a plan doesn''t give one by failing');

-- Cancelling
select pg_temp.buyer('cancels');
select pg_temp.dodo('cancels', 'active');
select is(pg_temp.dodo('cancels', 'active', '{"cancel":true,"paid":"10 days"}'), 'applied: starter subscription in 10 days', 'cancelled for the end of the month: it runs until the paid day');
select is(pg_temp.mine('cancels'), 'starter, cancelled in 10 days', 'the owner sees that, and no next payment');
select is(pg_temp.dodo('cancels', 'active', '{"paid":"10 days"}'), 'applied: starter subscription', 'the owner keeps the plan after all');
select is(pg_temp.dodo('cancels', 'cancelled', '{"cancel":true,"paid":"10 days"}'), 'applied: starter subscription in 10 days', 'the same when Dodo already calls it cancelled');
select is(pg_temp.billing('cancels'), 'cus_cancels sub_cancels starter cancelled t', 'it still counts');
select pg_temp.later('cancels', '10 days');
select is(pg_temp.night('cancels'), 'free default', 'on that day it ends');
select is(pg_temp.billing('cancels') || ' / ' || pg_temp.mine('cancels'), 'cus_cancels / free', 'and the owner can buy again');
select is(pg_temp.dodo('cancels', 'cancelled', '{"cancel":true,"paid":"20 days"}'), 'applied: free default', 'a later day in such a message doesn''t bring it back');
select is(pg_temp.dodo('cancels', 'active', '{"cancel":true,"paid":"-1 hour"}'), 'applied: free default', 'nor one from before, when its day is over');
select is(pg_temp.dodo('cancels', 'expired'), 'applied: free default', 'nor does its end change anything');
select is(pg_temp.dodo('cancels', 'active', '{"sub":"sub_again","plan":"growth"}'), 'applied: growth subscription', 'a new one does');
select is(pg_temp.dodo('cancels', 'cancelled', '{"cancel":false}'), 'applied: growth subscription', 'and the old one can''t end it');
select is(pg_temp.dodo('cancels', 'cancelled', '{"sub":"sub_again"}'), 'applied: free default', 'cancelled at once: Free at once');
select is(pg_temp.dodo('cancels', 'cancelled', '{"sub":"sub_again","cancel":true}'), 'applied: free default', 'and "at the end" after that changes nothing');
select pg_temp.buyer('expires');
select pg_temp.dodo('expires', 'active');
select is(pg_temp.dodo('expires', 'expired'), 'applied: free default', 'expired: Free at once');
select pg_temp.buyer('fakes');
select pg_temp.dodo('fakes', 'active');
select is(pg_temp.dodo('fakes', 'failed'), 'applied: free default', 'failed for good: Free at once, even if it was paid once');
select pg_temp.buyer('pauses');
select pg_temp.dodo('pauses', 'active');
select is(pg_temp.dodo('pauses', 'paused') || ', ' || pg_temp.dodo('pauses', 'pending', '{"sub":"sub_more","plan":"growth","never":true}') || ', ' || pg_temp.dodo('pauses', 'failed', '{"sub":"sub_more","plan":"growth","never":true}'),
  'applied: starter subscription, applied: starter subscription, applied: starter subscription', 'paused, or a second one that isn''t paid: a running plan stays');
select pg_temp.buyer('leaves');
select pg_temp.dodo('leaves', 'active');
select pg_temp.dodo('leaves', 'past_due', '{"deadline":"3 days"}');
select is(pg_temp.dodo('leaves', 'cancelled', '{"cancel":true}'), 'applied: starter subscription in 3 days', 'a month that isn''t paid doesn''t run to its end because it is cancelled');
select is(pg_temp.emails('leaves'), '1 written, 0 may go', 'and nobody has to pay it any more');
select pg_temp.buyer('planned');
select pg_temp.dodo('planned', 'active', '{"cancel":true,"paid":"10 days"}');
select pg_temp.later('planned', '10 days');
select is(pg_temp.dodo('planned', 'cancelled', '{"cancel":false,"paid":"-1 second"}'), 'applied: free default', 'how Dodo really carries out a planned end, on its day: cancelled, without the plan to end');
select pg_temp.buyer('moved');
select pg_temp.dodo('moved', 'active', '{"cancel":true,"paid":"10 days"}');
select is(pg_temp.dodo('moved', 'cancelled', '{"cancel":true,"paid":"40 days"}'), 'applied: starter subscription in 10 days', 'if its date were a month later by then, the day we knew counts');
select pg_temp.buyer('undone');
select pg_temp.dodo('undone', 'active', '{"cancel":true,"paid":"10 days"}');
select pg_temp.dodo('undone', 'active', '{"paid":"10 days"}');
select pg_temp.later('undone', '10 days');
select is(pg_temp.dodo('undone', 'active', '{"cancel":true}') || ', ' || pg_temp.dodo('undone', 'cancelled', '{"cancel":true}'), 'applied: starter subscription in 30 days, applied: starter subscription in 30 days', 'a cancellation that was undone doesn''t shorten the next one');
select pg_temp.buyer('stops');
select pg_temp.dodo('stops', 'active');
select pg_temp.dodo('stops', 'past_due');
select is(pg_temp.dodo('stops', 'paused') || ', ' || pg_temp.dodo('stops', 'paused', '{"cancel":true}'), 'applied: starter subscription in 3 days, applied: starter subscription in 3 days', 'paused with an open payment: only for its 3 days');
select pg_temp.later('stops', '3 days');
select is(pg_temp.night('stops'), 'free default', 'then it ends');

-- A smaller plan from the next month on
select pg_temp.buyer('shrinks');
select pg_temp.dodo('shrinks', 'active', '{"plan":"growth"}');
select is(pg_temp.dodo('shrinks', 'active', '{"plan":"growth","next":"starter","next_at":"30 days"}'), 'applied: growth subscription', 'a planned move down changes nothing today');
select is(pg_temp.mine('shrinks'), 'growth, pays in 30 days, starter in 30 days', 'the owner sees it');
select is(pg_temp.billing('shrinks'), 'cus_shrinks sub_shrinks growth active f then starter', 'and can undo it');
select is(pg_temp.dodo('shrinks', 'active', '{"plan":"growth","next":"starter","next_at":"30 days","cancel":true}') || ' / ' || pg_temp.mine('shrinks'),
  'applied: growth subscription in 30 days / growth, cancelled in 30 days', 'cancelled after that: only the end counts');
select is(pg_temp.dodo('shrinks', 'past_due', '{"deadline":"3 days"}'), 'applied: growth subscription in 3 days', 'the first smaller payment fails: the old plan stays for its days');
select is(pg_temp.dodo('shrinks', 'active') || ' / ' || pg_temp.mine('shrinks'), 'applied: starter subscription / starter, pays in 30 days', 'on its day Dodo has the smaller product, and so have we');

-- A plan for free, next to an old subscription
select pg_temp.buyer('beta');
select pg_temp.dodo('beta', 'active');
select is(pg_temp.try(format('select public.grant_beta(%L, %L, null)', pg_temp.account('beta'), 'growth')), 'HAS_SUBSCRIPTION', 'a business that pays gets no plan for free');
select pg_temp.dodo('beta', 'past_due');
select pg_temp.later('beta', '3 days');
select pg_temp.night('beta');
select public.grant_beta(pg_temp.account('beta'), 'growth', now() + interval '60 days');
select is(pg_temp.dodo('beta', 'on_hold') || ', ' || pg_temp.dodo('beta', 'cancelled', '{"cancel":true}') || ', ' || pg_temp.dodo('beta', 'cancelled') || ', ' || pg_temp.dodo('beta', 'expired'),
  'applied: growth beta in 60 days, applied: growth beta in 60 days, applied: growth beta in 60 days, applied: growth beta in 60 days', 'the end of an old one leaves it alone, in every state');
select pg_temp.dodo('beta', 'on_hold');
select is(pg_temp.mine('beta'), 'growth, beta in 60 days', 'nor does the owner hear about the old payment');
select is(pg_temp.night('beta'), 'growth beta in 60 days', 'the night leaves it alone too');
select is(pg_temp.dodo('beta', 'active', '{"sub":"sub_real"}'), 'applied: starter subscription', 'a real one takes its place');

-- Two are paid
select pg_temp.buyer('twice');
select is(pg_temp.dodo('twice', 'active', '{"sub":"sub_old","created":"-2 hours"}'), 'applied: starter subscription', 'one phone pays');
select is(pg_temp.dodo('twice', 'active', '{"sub":"sub_new","plan":"growth"}'), 'applied, two: growth subscription', 'the other one too: the newer counts, and we hear about it');
select is(pg_temp.dodo('twice', 'active', '{"sub":"sub_old","created":"-2 hours"}'), 'applied, two: growth subscription', 'also when the older one speaks last');
select is(pg_temp.billing('twice'), 'cus_twice sub_new growth active f', 'the doors get the newer one');
select is(pg_temp.dodo('twice', 'past_due', '{"sub":"sub_old","created":"-2 hours"}') || ', ' || pg_temp.emails('twice') || ' / ' || pg_temp.mine('twice'),
  'applied: growth subscription, 0 written, 0 may go / growth, pays in 30 days', 'the older one isn''t paid any more: that is no news for the owner');
select is(pg_temp.dodo('twice', 'cancelled', '{"sub":"sub_old","created":"-2 hours"}'), 'applied: growth subscription', 'the operator cancels the older one, and the plan stays');
select pg_temp.buyer('swapped');
select pg_temp.dodo('swapped', 'active', '{"sub":"sub_b","plan":"growth"}');
select is(pg_temp.dodo('swapped', 'active', '{"sub":"sub_a","created":"-2 hours"}'), 'applied, two: growth subscription', 'the older one comes second: the newer still counts');
select is(pg_temp.dodo('swapped', 'cancelled', '{"sub":"sub_b","plan":"growth"}'), 'applied: starter subscription', 'when the newer one is cancelled, the older one, which is paid, gives the plan');
select is(pg_temp.dodo('swapped', 'active', '{"sub":"sub_c","plan":"growth","created":"-1 minute","cancel":true,"paid":"5 days"}'), 'applied, two: growth subscription in 5 days', 'a newer one that ends soon');
select pg_temp.later('swapped', '5 days');
select is(pg_temp.night('swapped'), 'starter subscription', 'gives way at night to the one that goes on');
select is(pg_temp.dodo('swapped', 'expired', '{"sub":"sub_a","created":"-2 hours"}'), 'applied: free default', 'and after the last one it is Free');
select pg_temp.buyer('overlap');
select pg_temp.dodo('overlap', 'active', '{"sub":"sub_first","created":"-2 hours"}');
select pg_temp.dodo('overlap', 'active', '{"sub":"sub_last","plan":"growth"}');
select pg_temp.use('overlap', 5);
select is(pg_temp.dodo('overlap', 'past_due', '{"sub":"sub_last","plan":"growth","deadline":"3 days"}') || ', ' || pg_temp.emails('overlap'), 'applied: growth subscription in 3 days, 1 written, 1 may go', 'the payment of the newer one fails: it keeps its 3 days, and the owner hears about it');
select is(pg_temp.dodo('overlap', 'active', '{"sub":"sub_first","created":"-2 hours"}'), 'applied: growth subscription in 3 days', 'also when the older one speaks');
select is(pg_temp.dodo('overlap', 'active', '{"sub":"sub_last","plan":"growth"}') || ' ' || pg_temp.used('overlap'), 'applied, two: growth subscription 5/6000', 'it is paid: still the same month of messages');
select pg_temp.dodo('overlap', 'past_due', '{"sub":"sub_last","plan":"growth","deadline":"3 days"}');
select pg_temp.later('overlap', '3 days');
select is(pg_temp.night('overlap'), 'starter subscription', 'it isn''t paid: after its days the older one takes over');

-- No news from Dodo
select is(pg_temp.overdue(), 0, 'all payments are in time');
select pg_temp.buyer('silent');
select pg_temp.dodo('silent', 'active');
select pg_temp.later('silent', '36 days');
select is(pg_temp.overdue() || ' ' || pg_temp.state('silent'), '0 starter subscription', '6 days without news are still fine');
select pg_temp.later('silent', '1 day');
select is(pg_temp.overdue() || ' ' || pg_temp.state('silent'), '1 starter subscription', 'after 7 the plan is counted, and stays');
select pg_temp.dodo('silent', 'active', '{"cancel":true,"paid":"-7 days"}');
select is(pg_temp.overdue() || ' ' || pg_temp.state('silent'), '0 free default', 'one that is over isn''t');

-- Browsers
select is(pg_temp.run('buys', 'select * from public.subscriptions') || ', ' || pg_temp.run('buys', 'select * from public.billing_accounts') || ', ' || pg_temp.run('buys', 'select * from public.webhook_events'),
  'refused, refused, refused', 'an owner can''t read the three tables');
select is(pg_temp.run('buys', 'update public.subscriptions set plan_id = ''growth''') || ', ' || pg_temp.run('buys', 'update public.billing_accounts set subscription_id = null'), 'refused, refused', 'or change them');
select is(pg_temp.run('buys', $$ select public.apply_billing_event('x', 'subscription.active', now(), null, null, null) $$), 'refused', 'or speak for Dodo');
select is(pg_temp.run('buys', format('select public.settle_plan(%L)', pg_temp.account('buys'))) || ', ' || pg_temp.run('buys', format('select public.current_subscription(%L)', pg_temp.account('other'))), 'refused, refused', 'or call the inner functions');
select is(pg_temp.run('buys', format('select public.billing_of(%L)', pg_temp.account('other'))) || ', ' || pg_temp.run('buys', format('select public.save_customer(%L, %L)', pg_temp.account('buys'), 'cus_other')) || ', '
  || pg_temp.run('buys', format('select public.save_checkout(%L, %L, %L, null)', pg_temp.account('other'), 'starter', 'https://bad.example')), 'refused, refused, refused', 'or those of the doors');
select is(pg_temp.mine('buys') || ' / ' || pg_temp.mine('other'), 'starter, pays in 30 days / free', 'each sees only their own plan');

-- What goes with what
delete from auth.users where email = 'buys@example.com';
select is((select count(*)::integer from public.subscriptions where id = 'sub_buys') + (select count(*)::integer from public.billing_accounts where customer_id = 'cus_buys'), 0, 'when the account goes, both go');
select is(pg_temp.dodo('buys', 'active'), 'unknown_customer: nobody', 'and a late message makes nothing new');

select * from finish();
rollback;
