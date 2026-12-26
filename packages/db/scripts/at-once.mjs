// Many visitors at the same moment, on real connections: pgTAP has only one, so it can't show this.
// Only for the local database: the address is fixed, and nothing from outside can change it.
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { promisify } from "node:util";

const database = "postgresql://postgres:postgres@127.0.0.1:54622/postgres";
const visitors = 50;
const run = promisify(execFile);

/** The last line that these statements print. Each one is a transaction of its own. */
async function sql(...statements) {
  const commands = statements.flatMap((statement) => ["-c", statement]);
  const { stdout } = await run(
    "psql",
    ["-X", "-A", "-t", "-q", "-v", "ON_ERROR_STOP=1", ...commands, database],
    { env: { PATH: process.env.PATH } }, // PGHOSTADDR and friends would win over the address
  );
  return stdout.trim().split("\n").at(-1);
}

/** What the function raised, like TOO_SOON. Anything else is a mistake of this test. */
function raised(error) {
  const [, code] = /^ERROR: {2}([A-Z_]+)$/m.exec(error.stderr) ?? [];
  if (!code) throw error;
  return code;
}

/**
 * Runs one statement per visitor, all in the same moment, and counts the answers: { t: 1, f: 49 }. With a list, the
 * last one runs in that moment, and the others before it.
 */
async function atOnce(statement) {
  const start = new Date(Date.now() + 5000).toISOString(); // time for every psql to connect
  const answers = await Promise.all(
    Array.from({ length: visitors }, (_, i) => {
      const statements = [statement(i + 1)].flat();
      const last = statements.pop();
      return sql(...statements, `select pg_sleep_until('${start}')`, last).catch(raised);
    }),
  );
  const counts = {};
  for (const answer of answers) counts[answer] = (counts[answer] ?? 0) + 1;
  return counts;
}

/** A Free account with one bot and a chat for each visitor. It goes away with everything in it. */
async function withAccount(test) {
  const owner = randomUUID();
  try {
    await sql(
      `insert into auth.users (id, email) values ('${owner}', '${owner}@example.com')`,
      `insert into public.bots (account_id, name, store_name, website_url)
       select id, 'At once', 'At once', 'https://at-once.example' from public.accounts where owner_user_id = '${owner}'`,
      `insert into public.conversations (account_id, bot_id, visitor_id)
       select b.account_id, b.id, n from public.bots b join public.accounts a on a.id = b.account_id, generate_series(1, ${visitors}) n
       where a.owner_user_id = '${owner}'`,
    );
    const account = await sql(`select id from public.accounts where owner_user_id = '${owner}'`);
    await test(account);
  } finally {
    await sql(`delete from auth.users where id = '${owner}'`);
  }
}

/** Visitor n asks. The answer is the state. */
const ask = (account, n, key = randomUUID()) =>
  `select b.state from public.conversations c,
     public.begin_message(c.account_id, c.bot_id, c.id, '${key}', 'Hi') b
   where c.account_id = '${account}' and c.visitor_id = '${n}'`;

/** Visitor n sends the form. */
const send = (account, n) =>
  `select 'saved' from public.conversations c,
     public.save_lead(c.account_id, c.bot_id, c.id, null, null, 'v@example.com', 'I agree')
   where c.account_id = '${account}' and c.visitor_id = '${n}'`;

let failed = false;
function check(what, found, wanted) {
  const same = Object.keys(wanted).every((key) => found[key] === wanted[key]);
  const ok = same && Object.keys(found).length === Object.keys(wanted).length;
  if (!ok) failed = true;
  console.log(`${ok ? "ok" : "NOT OK"} - ${what}: ${JSON.stringify(found)}`);
}

await withAccount(async (account) => {
  await sql(
    `select count(b.state) from public.conversations c,
       public.begin_message(c.account_id, c.bot_id, c.id, gen_random_uuid(), 'Hi') b where c.account_id = '${account}'`,
    `insert into public.usage (account_id, period_start, messages_used)
     select a.id, public.current_period_start(a.id), p.messages_per_month - 1
     from public.accounts a join public.plans p on p.id = a.plan_id where a.id = '${account}'`,
  );
  const use = (n) =>
    `select u.allowed from public.use_message('${account}', (
       select m.id from public.messages m join public.conversations c on c.id = m.conversation_id
       where c.account_id = '${account}' and c.visitor_id = '${n}')) u`;
  check("one message left this month", await atOnce(use), { t: 1, f: visitors - 1 });
  const used = await sql(`select used = msg_limit from public.peek_usage('${account}')`);
  check("and the month is exactly full", { [used]: 1 }, { t: 1 });
});

await withAccount(async (account) => {
  await sql(
    `insert into public.messages (account_id, bot_id, conversation_id, role, content, outcome, model)
     select c.account_id, c.bot_id, c.id, 'bot', 'Hi', 'answered', 'test-ai'
     from public.conversations c, public.accounts a join public.plans p on p.id = a.plan_id, generate_series(2, p.max_ai_a_day)
     where a.id = '${account}' and c.account_id = a.id and c.visitor_id = '1'`,
  );
  const states = await atOnce((n) => ask(account, n));
  check("one AI answer left today", states, { new: 1, day_limit: visitors - 1 });
});

await withAccount(async (account) => {
  const key = randomUUID();
  const states = await atOnce(() => ask(account, 1, key));
  check("one question sent many times", states, { new: 1, writing: visitors - 1 });
});

await withAccount(async (account) => {
  await sql(`update public.bots set status = 'ready' where account_id = '${account}'`);
  const bot = await sql(`select id from public.bots where account_id = '${account}'`);
  const seen = await atOnce(() => `select count(*) from public.mark_bot_seen('${bot}')`);
  check("the button is seen for the first time", seen, { 1: 1, 0: visitors - 1 });
  const alert = await sql(`select id from public.alerts where account_id = '${account}'`);
  const claims = await atOnce(() => `select count(email) from public.claim_alert('${alert}')`);
  check("one email for many workers", claims, { 1: 1, 0: visitors - 1 });

  await sql(
    `delete from public.alerts where account_id = '${account}'`,
    `insert into public.alerts (account_id, bot_id, kind, dedupe_key, status, sent_at)
     select '${account}', '${bot}', 'bot_live', 'at once sent ' || n, 'sent', now() from generate_series(1, 49) n`,
    `insert into public.alerts (account_id, bot_id, kind, dedupe_key)
     select '${account}', '${bot}', 'bot_live', 'at once ' || n from generate_series(1, ${visitors}) n`,
  );
  const claim = (n) =>
    `select count(email) from public.claim_alert((select id from public.alerts where dedupe_key = 'at once ${n}'))`;
  check("one email left today", await atOnce(claim), { 1: 1, 0: visitors - 1 });
});

await withAccount(async (account) => {
  const same = await atOnce(() => send(account, 1));
  check("one form sent many times", same, { saved: 5, TOO_SOON: visitors - 5 });
  const rows = await sql(`select count(*) from public.leads where account_id = '${account}'`);
  check("is one enquiry", { [rows]: 1 }, { 1: 1 });

  await sql(
    `insert into public.leads (account_id, bot_id, email, consent_text)
     select account_id, id, 'v@example.com', 'I agree' from public.bots, generate_series(1, 98) where account_id = '${account}'`,
  );
  const last = await atOnce((n) => send(account, n + 1)); // visitor 1 has sent one, and there is no visitor 51
  check("one enquiry left today", last, { saved: 1, TOO_SOON: visitors - 2, "": 1 });
});

await withAccount(async (account) => {
  await sql(`select public.grant_beta('${account}', 'starter', now() + interval '1 day')`);
  const saved = await atOnce((n) => send(account, n));
  check("many visitors send the form of a Starter bot", saved, { saved: visitors });
  // By their numbers: the script can run while the day changes in India, and then there are more.
  const emails = await sql(
    `select string_agg(distinct right(dedupe_key, 1), '') || ' ' || (count(*) = 5 * count(distinct left(dedupe_key, -2)))
     from public.alerts where account_id = '${account}' and kind = 'new_enquiry'`,
  );
  check("the owner gets 5 emails", { [emails]: 1 }, { "12345 true": 1 });
});

await withAccount(async (account) => {
  await sql(
    `insert into public.conversations (account_id, bot_id, visitor_id, visitor_message_count, started_at, last_message_at)
     select account_id, id, 'old', 1, now() - interval '15 days', now() - interval '15 days'
     from public.bots, generate_series(1, 200) where account_id = '${account}'`,
  );
  const counts = await atOnce(() => "select public.purge_expired_history(4)");
  check("many clean-ups each delete other chats", counts, { 4: visitors });
  const left = await sql(
    `select count(*) from public.conversations where account_id = '${account}'`,
  );
  check("and only the old ones", { [left]: 1 }, { [visitors]: 1 });
});

await withAccount(async (account) => {
  await sql(
    `select count(b.state) from public.conversations c,
       public.begin_message(c.account_id, c.bot_id, c.id, gen_random_uuid(), 'Hi') b where c.account_id = '${account}'`,
    `insert into public.usage (account_id, period_start, messages_used)
     select a.id, public.current_period_start(a.id), p.messages_per_month
     from public.accounts a join public.plans p on p.id = a.plan_id where a.id = '${account}'`,
  );
  const saved = await atOnce(
    (
      n,
    ) => `select s.saved from public.conversations c join public.messages m on m.conversation_id = c.id,
       public.save_answer(c.account_id, c.bot_id, c.id, m.id, 'Hello', 'answered') s
     where c.account_id = '${account}' and c.visitor_id = '${n}'`,
  );
  check("many answers when all messages are used", saved, { t: visitors });
  const emails = await sql(
    `select string_agg(kind || ' ' || status, ', ' order by kind) from public.alerts where account_id = '${account}'`,
  );
  check("write each email once", { [emails]: 1 }, { "usage_100 pending, usage_80 failed": 1 });

  await sql(
    `select public.grant_beta('${account}', 'growth', now() + interval '1 day')`,
    `update public.accounts set plan_expires_at = now() where id = '${account}'`,
  );
  const ended = await atOnce(() => "select ended from public.end_expired_plans()");
  check("a plan that is over ends once", ended, { 1: 1, 0: visitors - 1 });
  const smaller = await sql(
    `select a.plan_id || ' ' || count(l.id) from public.accounts a
     left join public.alerts l on l.account_id = a.id and l.kind = 'plan_smaller' where a.id = '${account}' group by a.id`,
  );
  check("with one email about old chats", { [smaller]: 1 }, { "free 1": 1 });
});

await withAccount(async (account) => {
  const customers = await atOnce(
    (n) => `select public.save_customer('${account}', '${account} ${n}')`,
  );
  check("many phones make a customer, and all get one", Object.values(customers), [visitors]);
  const pages = await atOnce(
    (n) => `select public.save_checkout('${account}', 'starter', 'https://pay.example/${n}', null)`,
  );
  check("many presses open one payment page", Object.values(pages), [visitors]);
  const [closed] = Object.keys(pages);
  const again = await atOnce(
    (n) =>
      `select public.save_checkout('${account}', 'starter', 'https://pay.example/new${n}', '${closed}')`,
  );
  check("and one more when that one is closed", Object.values(again), [visitors]);
  const message = `msg_${account}`;
  const looked = new Date().toISOString();
  const dodo = (id, status) =>
    `select result from public.apply_billing_event('${id}', 'subscription.updated', '${looked}', null,
       (select jsonb_build_object('id', 'sub_${account}', 'customer_id', customer_id, 'plan_id', 'starter', 'status', '${status}',
          'is_paid', true, 'cancel_at_end', false, 'paid_until', now() + interval '1 month', 'created_at', now())
        from public.billing_accounts where account_id = '${account}'), null)`;
  const told = await atOnce(() => dodo(message, "active"));
  check("one message from Dodo sent many times", told, { applied: 1, repeated: visitors - 1 });
  const plan = await sql(
    `select plan_id || ' ' || plan_source from public.accounts where id = '${account}'`,
  );
  check("gives the plan", { [plan]: 1 }, { "starter subscription": 1 });

  await sql(dodo(`${message}_failed`, "past_due"));
  const alert = await sql(
    `select id from public.alerts where account_id = '${account}' and kind = 'payment_failed'`,
  );
  // A deadlock would be an error that stops this script.
  const both = await atOnce((n) =>
    n % 2
      ? dodo(`${message}_${n}`, "active")
      : `select count(email) from public.claim_alert('${alert}')`,
  );
  const sent = (both[0] ?? 0) + (both[1] ?? 0);
  check(
    "it is paid while many workers take the email about it",
    { paid: both.applied, sent, twice: (both[1] ?? 0) > 1 },
    { paid: visitors / 2, sent: visitors / 2, twice: false },
  );
  await sql(`delete from public.webhook_events where id like '${message}%'`);
});

await withAccount(async (account) => {
  const moments = await atOnce(() => `select public.delete_account('${account}')`);
  check("many presses delete an account once", Object.values(moments), [visitors]);
  const emails = await sql(
    `select string_agg(kind || ' ' || status, ', ') from public.alerts where account_id = '${account}'`,
  );
  check("with one email", { [emails]: 1 }, { "account_deleted pending": 1 });
});

await withAccount(async (account) => {
  const waiting = `'${account}', null, null, null`;
  await sql(`update public.accounts set let_in_at = null where id = '${account}'`);
  const saved = await atOnce(
    () =>
      `select 'saved' from public.save_welcome(${waiting}, 'I accept', 'v1', 'Email me', null, null)`,
  );
  // The first one counts twice of the 20 in a day: the page, and its yes.
  check("one welcome page sent many times", saved, { saved: 19, TOO_SOON: visitors - 19 });
  const moments = await atOnce(
    () => `select public.set_yes('${account}', 'email', false, 'Email me', null) is null`,
  );
  check("and its yes taken back many times", moments, { t: visitors });
  const rows = await sql(
    `select string_agg(what || ' ' || is_yes, ', ' order by id) from public.owner_yeses where account_id = '${account}'`,
  );
  check("are one row each", { [rows]: 1 }, { "terms true, email true, email false": 1 });
  const lets = await atOnce(
    () =>
      `select public.let_in(u.email) from auth.users u join public.accounts a on a.owner_user_id = u.id where a.id = '${account}'`,
  );
  check("an owner is let in once", lets, { "can start now": 1, "was in already": visitors - 1 });
});

/**
 * 25 chats of yesterday, each with a question that got no answer. In the same moment the owner deletes each one, and
 * its visitor does something in it. Either the owner is first, and the visitor hears that the chat is gone. Or the
 * visitor is, and the chat stays.
 */
async function whileDeleting(what, account, { visitorDoes, answer, countIt }) {
  await sql(
    `update public.conversations set visitor_message_count = 1, started_at = now() - interval '25 hours',
       last_message_at = now() - interval '25 hours' where account_id = '${account}'`,
    `insert into public.messages (account_id, bot_id, conversation_id, client_message_id, role, content, created_at)
     select account_id, bot_id, id, '${account}', 'visitor', 'Hi', last_message_at
     from public.conversations where account_id = '${account}'`,
  );
  const owner = await sql(`select owner_user_id from public.accounts where id = '${account}'`);
  const deletes = (n) => [
    `select set_config('request.jwt.claims', '{"sub":"${owner}"}', false)`,
    "set role authenticated",
    `with gone as (delete from public.conversations where visitor_id = '${n}' returning id)
     select case count(*) when 1 then 'deleted' else 'stays' end from gone`,
  ];
  const {
    deleted = 0,
    stays = 0,
    NOT_FOUND = 0,
    ...rest
  } = await atOnce((i) => {
    const n = Math.ceil(i / 2);
    // No row: the owner was so early that the chat wasn't even seen.
    return i % 2 ? deletes(n) : `select coalesce((${visitorDoes(n)}), 'NOT_FOUND')`;
  });
  const done = rest[answer] ?? 0;
  const pairs = visitors / 2;
  const fits = deleted === NOT_FOUND && stays === done && deleted + stays === pairs;
  const left = Number(await sql(countIt));
  check(`${what}: ${deleted} deleted, ${stays} stay`, { [fits && left === done]: 1 }, { true: 1 });
}

await withAccount((account) =>
  whileDeleting("chats are deleted while an answer starts", account, {
    visitorDoes: (n) => ask(account, n, account), // the question from before, sent again
    answer: "new",
    countIt: `select count(*) from public.messages where account_id = '${account}' and answering_since is not null`,
  }),
);
await withAccount((account) =>
  whileDeleting("chats are deleted while the form is sent", account, {
    visitorDoes: (n) => send(account, n),
    answer: "saved",
    countIt: `select count(conversation_id) from public.leads where account_id = '${account}'`,
  }),
);

if (failed) process.exit(1);
