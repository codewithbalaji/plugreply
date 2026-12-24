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

/** Runs one statement per visitor, all in the same moment, and counts the answers: { t: 1, f: 49 } */
async function atOnce(statement) {
  const start = new Date(Date.now() + 5000).toISOString(); // time for every psql to connect
  const answers = await Promise.all(
    Array.from({ length: visitors }, (_, i) =>
      sql(`select pg_sleep_until('${start}')`, statement(i + 1)),
    ),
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

if (failed) process.exit(1);
