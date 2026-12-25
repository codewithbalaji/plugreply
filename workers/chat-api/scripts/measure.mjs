// Measures real answers on dev (plans/phase-3-answer-visitors.md, step 10): the computing time and how soon the
// first words come. Plain Node, no packages. Each answer uses about 21 of the day's 10,000 free neurons, so ask
// Balaji before a run. Try-outs: the month isn't used, but a Free account has 50 AI answers a day.
//
// 1. A log in a second terminal, in workers/chat-api, for as long as the questions run:
//      pnpm exec wrangler tail --env dev --profile plugreply --format json >> ~/measure/tail.json
// 2. The owner's sign-in in OWNER_TOKEN: the access_token of the dashboard, good for an hour. Then:
//      node scripts/measure.mjs ask --key pk_... --sent ~/measure/sent.jsonl --count 40
//    Again on the next days, until 100. It stops by itself when the day's limit is reached.
// 3. node scripts/measure.mjs read ~/measure/tail.json --sent ~/measure/sent.jsonl
// Keep both files outside the repo: the log holds internet addresses. Delete them after.
import { randomUUID } from "node:crypto";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs } from "node:util";

// Each has a clear answer on the public pages of www.bkads.in (looked up on 23 Dec 2026).
const questions = [
  "What services does BKADS offer?",
  "What are the steps of a project with you, from the start to the launch?",
  "What did you build for MGM Collections?",
  "Do you still help after the website is launched?",
  "Can you build an app for both iPhone and Android?",
  "Who started BKADS, and when?",
  "How can I reach you, and how fast do you reply?",
  "What can AI automation do for my business?",
  "What do you do in SEO and digital marketing?",
  "What did you build for the crane rental company?",
];
const most = 100; // in all runs together
const pause = 4_000; // a chat may ask 20 a minute
const limitMs = 10;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    url: { type: "string", default: "https://chat-dev.plugreply.bkads.in" },
    app: { type: "string", default: "https://dev.plugreply.bkads.in" },
    key: { type: "string" },
    sent: { type: "string" },
    count: { type: "string", default: "1" },
    pause: { type: "string", default: String(pause) },
  },
});
const [mode, file] = positionals;

function stop(message) {
  console.error(message);
  process.exit(1);
}
const readSent = () =>
  existsSync(values.sent)
    ? readFileSync(values.sent, "utf8")
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line))
    : [];

async function post(path, token, body) {
  const response = await fetch(new URL(path, values.url), {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  if (!response.ok) stop(`${path}: ${response.status} ${await response.text()}`);
  return response;
}

/** A new chat for every 10 questions, so that no chat gets long. */
async function startChat() {
  const response = await post("/api/v1/session", process.env.OWNER_TOKEN, {
    publicKey: values.key,
    origin: values.app,
    pageUrl: `${values.app}/`,
    visitorId: randomUUID(),
    preview: true,
  });
  return (await response.json()).token;
}

async function askOne(pass, question) {
  const started = performance.now();
  const since = () => Math.round(performance.now() - started);
  const body = { text: question, clientMessageId: randomUUID() };
  const response = await post("/api/v1/messages", pass, body);
  const result = { requestId: response.headers.get("x-request-id"), question };
  let text = "";
  for await (const part of response.body.pipeThrough(new TextDecoderStream())) {
    text += part;
    if (/^event: (delta|fallback)$/m.test(text)) result.firstText ??= since();
  }
  result.whole = since();
  result.reason = /"reason":"(\w+)"/.exec(text)?.[1];
  result.isWhole = /^event: done$/m.test(text);
  return result;
}

async function ask() {
  if (!process.env.OWNER_TOKEN || !values.key || !values.sent) {
    stop("Set OWNER_TOKEN, and say --key pk_... and --sent <file>.");
  }
  const count = Number(values.count);
  const before = readSent().length;
  if (!(count > 0) || before + count > most) stop(`${before} so far, at most ${most} in all.`);
  let pass = "";
  for (let i = 0; i < count; i++) {
    if (i % questions.length === 0) pass = await startChat();
    const result = await askOne(pass, questions[(before + i) % questions.length]);
    appendFileSync(values.sent, `${JSON.stringify(result)}\n`, { mode: 0o600 });
    console.log(before + i + 1, result.firstText, result.whole, result.reason ?? "answered");
    if (result.reason === "limit_reached") stop("The day's limit. Go on tomorrow.");
    await sleep(Number(values.pause));
  }
}

/** Every {...} in the file. wrangler writes them one after another, each over many lines. */
function jsonObjects(text) {
  const found = [];
  let depth = 0;
  let start = 0;
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const letter = text[i];
    if (inString) {
      if (letter === "\\") i++;
      else if (letter === '"') inString = false;
    } else if (letter === '"' && depth) inString = true;
    else if (letter === "{" && depth++ === 0) start = i;
    else if (letter === "}" && depth && --depth === 0) {
      found.push(JSON.parse(text.slice(start, i + 1)));
    }
  }
  return found;
}

/** Our own line about the request (src/app.ts). It is missing when Cloudflare stopped the request. */
function ownLine({ logs = [] }) {
  for (const { message } of logs) {
    try {
      const line = JSON.parse([message].flat()[0]);
      if (line.requestId) return line;
    } catch {}
  }
  return {};
}

/** The value that `share` of all are at or under. */
function at(numbers, share) {
  const sorted = numbers.filter(Number.isFinite).sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(share * sorted.length) - 1)] ?? "-";
}

function read() {
  if (!file || !values.sent) stop("Say which files: read <log> --sent <file>");
  const asked = jsonObjects(readFileSync(file, "utf8")).filter(({ event }) =>
    event?.request?.url?.endsWith("/api/v1/messages"),
  );
  const logged = new Map(asked.map((event) => [ownLine(event).requestId, event]));
  const rows = readSent().map((sent) => {
    const event = logged.get(sent.requestId);
    return { ...sent, cpu: event?.cpuTime, ...(event && ownLine(event)) };
  });
  const cpu = asked.map((event) => event.cpuTime);
  const answered = rows.filter(({ outcome }) => outcome === "answered");
  const share = (list, test) => `${list.filter(test).length} of ${list.length}`;
  console.log("Computing time in ms. Cloudflare rounds down, so 10 means 10.0 to 10.9.");
  console.table({
    "computing time": {
      middle: at(cpu, 0.5),
      "95%": at(cpu, 0.95),
      highest: at(cpu, 1),
    },
    "first words, seen here": {
      middle: at(
        answered.map((row) => row.firstText),
        0.5,
      ),
      "75%": at(
        answered.map((row) => row.firstText),
        0.75,
      ),
      highest: at(
        answered.map((row) => row.firstText),
        1,
      ),
    },
  });
  console.log(`Sent: ${rows.length}, in the log: ${asked.length}`);
  console.log(`${limitMs} ms or more: ${share(asked, (event) => event.cpuTime >= limitMs)}`);
  console.log(`Stopped by Cloudflare: ${share(asked, ({ outcome }) => outcome !== "ok")}`);
  console.log(`First words within 2 seconds: ${share(answered, (row) => row.firstText <= 2000)}`);
  console.log(`Broke off here: ${share(rows, (row) => !row.isWhole)}`);
  console.table(
    rows.map(({ cpu, firstText, whole, outcome, reason, tokensIn, tokensOut, question }) => ({
      ...{ cpu, firstText, whole, outcome, reason, tokensIn, tokensOut },
      q: questions.indexOf(question) + 1,
    })),
  );
}

if (mode === "ask") await ask();
else if (mode === "read") read();
else stop("Use ask or read. The top of this file shows how.");
