// A stand-in for a website and for our chat server, to look at the button and the window: pnpm --filter
// @bellreply/widget demo, then http://localhost:4170. Type one of the words on that page to see a state.
// The chat's page has the real safety rules (CSP), and Cloudflare's test keys for the human check.
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { setTimeout as wait } from "node:timers/promises";
import { crc32, deflateSync } from "node:zlib";

const site = "http://localhost:4170";
const chat = "http://localhost:4171";
const key = (letter) => `pk_${letter.repeat(36)}`;
/** Another bot, another human check. https://developers.cloudflare.com/turnstile/troubleshooting/testing/ */
const turnstile = {
  [key("a")]: "1x00000000000000000000BB", // passes unseen
  [key("b")]: "2x00000000000000000000AB", // always fails
  [key("c")]: "3x00000000000000000000FF", // the visitor has to do something
  [key("e")]: "1x00000000000000000000BB",
  [key("f")]: "1x00000000000000000000BB",
  [key("0")]: "1x00000000000000000000BB",
};
/** A PNG of 128 x 128 dots. `dot` gives red, green, blue and how solid it is, for x and y from -1 to 1. */
function png(dot) {
  const rows = Array.from({ length: 128 }, (_, y) => [
    0,
    ...Array.from({ length: 128 }, (_, x) => dot(x / 64 - 1, y / 64 - 1)).flat(),
  ]);
  const number = (value) => Buffer.from(value.toString(16).padStart(8, "0"), "hex");
  const part = (name, data) => {
    const body = Buffer.concat([Buffer.from(name), data]);
    return Buffer.concat([number(data.length), body, number(crc32(body))]);
  };
  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    part("IHDR", Buffer.from("00000080000000800806000000", "hex")),
    part("IDAT", deflateSync(Buffer.from(rows.flat()))),
    part("IEND", Buffer.alloc(0)),
  ]);
}
const logoPath = () => `/logo/${randomUUID()}/${randomUUID()}.png`;
const logos = { full: logoPath(), ring: logoPath(), gone: logoPath() };
const pictures = {
  // Full to its corners, which are black: they show whether something is cut
  [logos.full]: png((x, y) => {
    if (Math.abs(x) > 0.75 && Math.abs(y) > 0.75) return [0, 0, 0, 255];
    return Math.hypot(x, y) < 0.5 ? [250, 204, 21, 255] : [190, 24, 93, 255];
  }),
  // Dark, wide and see-through
  [logos.ring]: png((x, y) => {
    const far = Math.hypot(x, y * 2);
    return far < 0.98 && far > 0.6 ? [17, 24, 39, 255] : [0, 0, 0, 0];
  }),
};
/** What the owner chose, for a page each. /light and /dark stay so, whatever the computer has. */
const looks = {
  light: { theme: "light" },
  dark: { theme: "dark" },
  "dark-yellow": { theme: "dark", color: "#FACC15" },
  white: { theme: "light", color: "#FFFFFF" },
  hindi: { storeName: "श्री गणेश मिठाई भंडार", name: "श्री गणेश मिठाई भंडार सहायता" },
  tamil: { storeName: "கோமளா பட்டுப் புடவைகள்", name: "கோமளா பட்டுப் புடவைகள் உதவி" },
  long: { storeName: "Venkateswara Electricals", name: "Venkateswaraelectricalsandhardwares Help" },
  wide: { storeName: "ஹோட்டல் சரவணா", name: "ஹோட்டல் சரவணா உதவி", buttonText: "Need help?" },
  picture: { storeName: "🌸", name: "🌸" },
  // When the form for a name and phone comes. Everywhere else: only when the bot can't answer
  "form-start": { when: "start" },
  "form-after-3": { when: "after_3" },
  "form-never": { when: null },
  "form-hindi": { storeName: "श्री गणेश मिठाई भंडार", when: "start" },
  "form-tamil": { storeName: "கோமளா பட்டுப் புடவைகள்", when: "start" },
  "form-long": {
    storeName: "Venkateswaraelectricalsandhardwares and Sons, Madurai 625001",
    when: "start",
  },
};
/** Each design, like /bold-dark-white: light or dark, then a very light and a very dark colour, logos, and long words. */
for (const design of ["classic", "clean", "friendly", "bold"]) {
  for (const theme of ["light", "dark"]) {
    looks[`${design}-${theme}`] = { design, theme };
    looks[`${design}-${theme}-white`] = { design, theme, color: "#FFFFFF" };
    looks[`${design}-${theme}-black`] = { design, theme, color: "#111827" };
    for (const [logo, logoUrl] of Object.entries(logos)) {
      looks[`${design}-${theme}-logo-${logo}`] = { design, theme, logoUrl };
    }
  }
  looks[`${design}-tamil`] = { ...looks.tamil, design, buttonText: "எங்களிடம் கேளுங்கள்" };
}
const lookKeys = Object.keys(looks).map((name, i) => [
  `pk_${(i + 1).toString(16).padStart(36, "0")}`,
  name,
]);
for (const [bot] of lookKeys) turnstile[bot] = "1x00000000000000000000BB";

const answers = {
  hello: "asks how to help",
  delivery: "an answer with its page",
  list: "bold, a list and links",
  hostile: "HTML and bad links in the answer",
  slow: "3 seconds of dots",
  unknown: "the bot doesn't know",
  limit: "the month is used up",
  partial: "breaks off after one sentence, and our server says so",
  break: "the connection breaks once, the resend works",
  lost: "the connection breaks each time",
  expired: "the pass is too old once",
  fast: "too many messages",
  full: "the chat is full",
  error: "our server is in trouble",
  yesterday: "an answer from yesterday: load the page again to see the day next to the time",
};

/** What our server says to the form, by the name that is typed into it. */
const formAnswers = {
  "any other name": "saved",
  slow: "3 seconds of Sending…",
  lost: "the connection breaks",
  error: "our server is in trouble",
  later: "too many tries, or 100 in a day",
  fast: "over 20 in a minute",
  closed: "the bot is switched off",
  wrong: "only our server finds the name too long",
  expired: "the pass is too old once, then it is saved",
  renamed: "the pass is too old, and the business has a new name: read again, press again",
  off: "the pass is too old, and the owner turned the form off",
};

const script = (more = "", bot = key("a")) =>
  `<script src="${chat}/v1/loader.js" data-bot="${bot}" async ${more}></script>`;
const lorem =
  "<p>Sarees, made by hand in Madurai. We send them to every state in India.</p>".repeat(40);
const page = (body, head = "") =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Kaveri Crafts</title>${head}</head><body>${body}</body></html>`;

const pages = {
  "/": page(`<h1>Kaveri Crafts</h1>
<ul>${[
    "hostile",
    "head",
    "strict",
    "swap",
    "twice",
    "left",
    "lifted",
    "contact",
    "fails",
    "check",
    "busy",
    "dead",
    "crowd",
    "none",
    "tryout",
    ...Object.keys(looks),
  ]
    .map((name) => `<li><a href="/${name}">${name}</a></li>`)
    .join("")}</ul>
<h2>Type in the chat</h2><dl>${Object.entries(answers)
    .map(([word, what]) => `<dt><b>${word}</b></dt><dd>${what}</dd>`)
    .join("")}</dl>
<h2>Type as the name in the form (ask "unknown" first)</h2><dl>${Object.entries(formAnswers)
    .map(([word, what]) => `<dt><b>${word}</b></dt><dd>${what}</dd>`)
    .join("")}</dl>${lorem}${script()}`),
  // A website that styles everything hard, with something of its own on top
  "/hostile": page(
    `<h1>Hostile</h1><div class="top">On top of everything</div>${lorem}${script()}`,
    `<style>*{color:red!important;letter-spacing:4px!important}
div,iframe,button,svg{position:static!important;display:block!important;width:50px!important;height:20px!important;
opacity:.4!important;transform:rotate(20deg)!important;visibility:hidden!important}
body{transform:translateX(0);filter:none}.top{z-index:2147483647}</style>`,
  ),
  "/head": page(`<h1>In the head</h1>${lorem}`, script().replace("async", "")),
  // Only our address is allowed, and no styles in the page
  "/strict": page(`<h1>Strict</h1>${lorem}${script()}`),
  "/swap": page(
    `<h1>Page one</h1><button id="next">Next page</button>${script()}`,
    `<script>addEventListener("click", (event) => {
      if (event.target.id !== "next") return;
      const body = document.createElement("body");
      body.innerHTML = "<h1>Page two</h1><button id=next>Next page</button>";
      const again = document.createElement("script");
      again.src = "${chat}/v1/loader.js"; again.dataset.bot = "${key("a")}";
      body.append(again);
      document.body.replaceWith(body);
      history.pushState({}, "", "/swap?name=priya");
    })</script>`,
  ),
  "/twice": page(`<h1>Twice</h1>${script()}${script()}`),
  "/left": page(`<h1>Left</h1>${lorem}${script("data-position=left")}`),
  // A website with its own WhatsApp button in our corner, and on phones a bar
  "/lifted": page(
    `<h1>Lifted</h1>${lorem}<div class="theirs">WhatsApp</div>${script("data-bottom=96")}`,
    `<style>.theirs{position:fixed;right:24px;bottom:24px;width:60px;height:60px;border-radius:30px;background:#25d366;font-size:11px;line-height:60px}
@media(max-width:600px){.theirs{right:0;left:0;bottom:0;width:auto;height:64px;border-radius:0}}</style>`,
  ),
  "/privacy": page("<h1>Our privacy page</h1>"),
  "/contact": page(`<h1>Contact</h1>${lorem}${script("data-open=true")}`),
  "/fails": page(`<h1>The human check fails</h1>${script("", key("b"))}`),
  "/check": page(`<h1>The human check asks something</h1>${script("", key("c"))}`),
  "/busy": page(`<h1>Our database is down</h1>${lorem}${script("", key("e"))}`),
  "/dead": page(`<h1>The window says hello and then nothing</h1>${lorem}${script("", key("f"))}`),
  "/crowd": page(`<h1>Too many new chats, twice</h1>${script("", key("0"))}`),
  "/none": page(`<h1>Not in the owner's list</h1>${script("", key("d"))}`),
  // How the dashboard will show it
  "/tryout": page(`<h1>Try your bot</h1>
<iframe title="Try your bot" src="${chat}/w/${key("a")}?preview=1" style="width:376px;height:600px;border:1px solid"></iframe>
<script>addEventListener("message", (event) => {
  const frame = document.querySelector("iframe");
  if (event.origin !== "${chat}" || event.source !== frame.contentWindow || event.data.type !== "pr:hello") return;
  frame.contentWindow.postMessage({ type: "pr:init", v: 1, pageUrl: location.href, open: false,
    config: ${JSON.stringify(config(key("a")))}, accessToken: "owner" }, "${chat}");
})</script>`),
};

for (const [bot, name] of lookKeys) {
  pages[`/${name}`] = page(`<h1>${name}</h1>${lorem}${script("", bot)}`);
}

function config(publicKey) {
  const {
    theme = "auto",
    design,
    color = "#0F766E",
    buttonText = null,
    logoUrl = null,
    when: _,
    ...names
  } = looks[lookKeys.find(([bot]) => bot === publicKey)?.[1]] ?? {};
  return {
    publicKey,
    name: "Kaveri Crafts Help",
    storeName: "Kaveri Crafts",
    ...names,
    language: "auto",
    look: { color, position: "right", logoUrl, buttonText, theme, design },
    welcome: "Hi! How can I help you?",
    suggestedQuestions: [
      "How long is delivery?",
      "What are your prices?",
      "How can I contact you?",
    ],
    showPoweredBy: true,
    turnstileSiteKey: turnstile[publicKey],
    status: "ready",
  };
}

const chats = new Map(); // conversation -> history
const forms = new Map(); // conversation -> the form that its newest pass came with
function form(publicKey, storeName = config(publicKey).storeName) {
  const { when = "when_stuck" } = looks[lookKeys.find(([bot]) => bot === publicKey)?.[1]] ?? {};
  const consentText = `By sharing, you agree that ${storeName} may contact you about your question.`;
  return when ? { when, consentText } : undefined;
}
let refusedStarts = 0;
const seen = new Set(); // what happens only once
const once = (name) => !seen.has(name) && Boolean(seen.add(name));

const contact = {
  whatsapp: "https://wa.me/919876543210?text=Hi",
  email: "mailto:hello@kaveri-crafts.example",
};

async function answer(text, id, send) {
  const word = text.toLowerCase();
  const unknown = "I'm not sure about that. You can ask us directly.";
  const say = async (...sentences) => {
    for (const sentence of sentences) {
      send("delta", { text: sentence });
      await wait(400);
    }
    return sentences.join("");
  };
  if (word === "slow") await wait(3000);
  if (word === "unknown") send("fallback", { reason: "not_found", text: unknown, contact });
  else if (word === "limit") send("fallback", { reason: "limit_reached", text: unknown, contact });
  else if (word === "partial") {
    await say("We deliver in 3 to 5 days.");
    send("fallback", { reason: "ai_unavailable", text: "I can't answer right now.", contact });
  } else if (word === "list") {
    return say(
      "We have **three** kinds:\n\n",
      "- Cotton, from ₹900\n- Silk, from **₹4,650**\n- Linen\n\n",
      `1. Look at [our shop](https://localhost:4170/shop)\n2. Pay with [UPI](https://pay.example/upi)\n3. Or see https://kaveri-crafts.example.`,
    );
  } else if (word === "hostile") {
    return say(
      `<img src=x onerror="alert(1)"> <script>alert(1)</script> **<b>bold</b>** [Click](javascript:alert(1)) `,
      "[your bank](https://evil.example/login) [http](http://a.example)",
    );
  } else if (word === "hello") return say("Hello! What would you like to know?");
  else if ((word === "break" && once(id)) || word === "lost") {
    await say("We deliver in ");
    return null;
  } else {
    const text = await say("We deliver in 3 to 5 days. ", "Delivery is free above ₹999.");
    send("sources", {
      items: [
        { title: "Shipping policy", url: "https://kaveri-crafts.example/shipping" },
        { title: "Price list.pdf", url: null },
      ],
    });
    return text;
  }
  return unknown;
}

const refusals = {
  fast: [429, "RATE_LIMITED", "Too fast."],
  full: [409, "CHAT_TOO_LONG", "Full."],
  error: [500, "INTERNAL", "Chat is busy, please try again in a minute."],
};

const formRefusals = {
  error: [500, "INTERNAL", "We couldn't send your details. Please try again."],
  later: [429, "TOO_SOON", "We can't take your details right now. Please try again later."],
  fast: [429, "RATE_LIMITED", "Too fast."],
  closed: [404, "BOT_NOT_FOUND", "We couldn't find this chat."],
};

async function chatServer(request, response) {
  const { pathname, searchParams } = new URL(request.url, chat);
  const json = (status, body, headers = {}) =>
    response
      .writeHead(status, { "content-type": "application/json", ...headers })
      .end(JSON.stringify(body));
  const refuse = (status, code, message) => json(status, { error: { code, message } });
  const last = pathname.split("/").at(-1);

  if (["/v1/loader.js", "/window/window.js", "/window/window.css"].includes(pathname)) {
    const type = pathname.endsWith(".css") ? "text/css" : "text/javascript";
    const file = await readFile(new URL(`../dist${pathname}`, import.meta.url));
    return response.writeHead(200, { "content-type": `${type}; charset=utf-8` }).end(file);
  }
  if (pictures[pathname]) {
    return response.writeHead(200, { "content-type": "image/png" }).end(pictures[pathname]);
  }
  if (pathname === `/w/${key("e")}`) {
    return response.writeHead(503, { "content-type": "text/plain" }).end("Chat is busy.");
  }
  if (pathname === `/w/${key("f")}`) {
    const dead = `<script>parent.postMessage({ type: "pr:hello", v: 1 }, "*")</script>`;
    return response.writeHead(200, { "content-type": "text/html" }).end(dead);
  }
  if (pathname.startsWith("/w/") && turnstile[last]) {
    return response
      .writeHead(200, {
        "content-type": "text/html; charset=utf-8",
        "content-security-policy": `frame-ancestors ${site}; default-src 'self'; script-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; img-src 'self' data:; connect-src 'self'`,
        "x-content-type-options": "nosniff",
        "referrer-policy": "strict-origin",
      })
      .end(`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>Chat</title>
<link rel="stylesheet" href="/window/window.css"><script type="module" src="/window/window.js"></script></head>
<body><div id="app" data-key="${last}" data-turnstile="${turnstile[last]}" data-privacy="${site}/privacy" data-preview="${searchParams.get("preview") === "1"}"></div></body></html>`);
  }
  if (pathname.startsWith("/api/v1/config/")) {
    if (!turnstile[last]) return refuse(403, "DOMAIN_NOT_ALLOWED", "Not in the list.");
    return json(200, config(last), { "access-control-allow-origin": site });
  }
  if (request.method !== "POST") return response.writeHead(404).end();

  let raw = "";
  for await (const piece of request) raw += piece;
  const body = JSON.parse(raw);
  // As on our real server, no details in the log.
  console.log(pathname, pathname === "/api/v1/leads" ? "" : raw.slice(0, 400));

  if (pathname === "/api/v1/session") {
    if (body.publicKey === key("0") && refusedStarts++ < 2) {
      return refuse(429, "RATE_LIMITED", "Slow down.");
    }
    const owner = body.preview && request.headers.authorization === "Bearer owner";
    if (!owner && !body.turnstileToken) return refuse(403, "TURNSTILE_FAILED", "No.");
    const id = chats.has(body.conversationId) ? body.conversationId : randomUUID();
    if (!chats.has(id)) chats.set(id, []);
    const expiresAt = new Date(Date.now() + 30 * 60_000).toISOString();
    // "renamed" and "off" have put another form here.
    const leadForm = body.preview
      ? undefined
      : forms.has(id)
        ? forms.get(id)
        : form(body.publicKey);
    forms.set(id, leadForm);
    return json(200, {
      token: id,
      expiresAt,
      conversationId: id,
      history: chats.get(id),
      leadForm,
    });
  }

  const id = request.headers.authorization?.slice(7);
  const history = chats.get(id);
  const { text, clientMessageId } = body;
  if (!history || (text === "expired" && once(clientMessageId))) {
    return refuse(401, "SESSION_EXPIRED", "Old.");
  }
  if (pathname === "/api/v1/leads") {
    const old = () => refuse(401, "SESSION_EXPIRED", "Please open the chat again.");
    const offered = forms.get(id);
    if (!offered) return old();
    if (body.name === "expired" && once(`${id} expired`)) return old();
    if (body.name === "renamed" && once(`${id} renamed`)) {
      const consentText =
        "By sharing, you agree that Kaveri Silks may contact you about your question.";
      forms.set(id, { ...offered, consentText });
      return old();
    }
    if (body.name === "off") {
      forms.set(id, undefined);
      return old();
    }
    if (body.name === "slow") await wait(3000);
    if (body.name === "lost") return response.destroy();
    if (body.name === "wrong") {
      const fields = { name: "Use 80 letters or fewer." };
      return json(400, { error: { code: "VALIDATION_FAILED", message: fields.name, fields } });
    }
    if (formRefusals[body.name]) return refuse(...formRefusals[body.name]);
    return json(200, { saved: true });
  }
  if (refusals[text]) return refuse(...refusals[text]);

  response.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store" });
  const send = (event, data) =>
    response.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  send("meta", { messageId: clientMessageId, conversationId: id });
  await wait(600);
  const said = await answer(text, clientMessageId, send);
  if (said === null) return response.destroy();
  const ago = text === "yesterday" ? 24 * 60 * 60_000 : 0;
  const createdAt = new Date(Date.now() - ago).toISOString();
  history.push({ id: clientMessageId, role: "visitor", text, createdAt });
  const buttons = ["unknown", "limit", "partial"].includes(text) ? { contact } : {};
  history.push({ id: randomUUID(), role: "bot", text: said, ...buttons, createdAt });
  send("done", { counted: true });
  response.end();
}

createServer((request, response) => {
  chatServer(request, response).catch((error) => {
    console.error(error);
    response.destroy();
  });
}).listen(4171);

createServer((request, response) => {
  const { pathname } = new URL(request.url, site);
  const html = pages[pathname];
  const headers = { "content-type": "text/html; charset=utf-8" };
  if (pathname === "/strict") {
    headers["content-security-policy"] =
      `default-src 'none'; script-src ${chat}; connect-src ${chat}; frame-src ${chat}; require-trusted-types-for 'script'`;
  }
  response.writeHead(html ? 200 : 404, headers).end(html);
}).listen(4170, () => console.log(`Open ${site}`));
