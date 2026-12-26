import { type AnswerModel, usedUpToday, workersAi } from "@bellreply/ai/index";
import { fakeAi } from "@bellreply/ai/testing";
import {
  alertsToQueue,
  type Bot,
  beginMessage,
  DbError,
  markBotSeen,
  resolveBot,
  startConversation,
} from "@bellreply/db/functions";
import { type ApiError, AppError, errorResponse } from "@bellreply/shared/errors";
import { openLogo } from "@bellreply/shared/files";
import { limits } from "@bellreply/shared/limits";
import { safeLogo } from "@bellreply/shared/logo";
import { readLook, readRules } from "@bellreply/shared/schemas/bot-settings";
import {
  type BotConfig,
  messageRequest,
  publicKey,
  type SessionResponse,
  sessionRequest,
} from "@bellreply/shared/schemas/chat";
import { leadRequest } from "@bellreply/shared/schemas/leads";
import type { LearnMessage } from "@bellreply/shared/schemas/learning";
import { type Context, Hono, type MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { matchedRoutes } from "hono/route";
import { type AnswerLog, answerMessage, answerMs, savingMs } from "./answer";
import { ownerAccount, plainDb } from "./database";
import type { Settings } from "./env";
import { eventStream } from "./event-stream";
import { contactLinks } from "./fallback";
import { leadForm, notSaved, saveEnquiry } from "./leads";
import { type Pass, sessionPasses } from "./session-pass";
import { checkSpeed, ipKey, type SpeedLimits } from "./speed-limits";
import { turnstileProblem } from "./turnstile";
import { isAllowed, windowHeaders } from "./websites";

/**
 * What our one log line says about a request, besides its number, route, status and time. Never add what a
 * visitor or an owner typed, a phone number, an email, a pass or an internet address.
 */
type LogLine = AnswerLog & { botId?: string; accountId?: string };
type ConfigAnswer = BotConfig | { refused: "BOT_NOT_FOUND" | "DOMAIN_NOT_ALLOWED" };
/** Only `answer` ever leaves us. `at`: when we asked the database. */
type Saved = { at: number; botId?: string; accountId?: string; answer: ConfigAnswer };
type App = {
  Bindings: SpeedLimits & { AI?: Ai; LEARN_QUEUE: Pick<Queue<LearnMessage>, "sendBatch"> };
  /** `ending`: the answer goes on after the headers are sent, until this is done. */
  Variables: { log: LogLine; pass: Pass; ending?: Promise<void> };
};

const noBot = () => new AppError("BOT_NOT_FOUND", "We couldn't find this chat.");
const notHere = () => new AppError("DOMAIN_NOT_ALLOWED", "This chat isn't for this website.");
const tooLong = () =>
  new AppError("MESSAGE_TOO_LONG", `Please use ${limits.message} letters or fewer.`);
/** How long a saved look counts, in ms. */
const fresh = 60_000;
const busy = "Chat is busy, please try again in a minute.";

/** Our address that was asked: the old or the new one. Each keeps its own saved answers. */
const here = (c: Context<App>) => new URL(c.req.url);
const visitorIp = (c: Context<App>) => c.req.header("cf-connecting-ip") ?? "";

/** Undefined when there is none, or Cloudflare can't read it: then we ask the database. */
async function savedAnswer(place: string): Promise<Saved | undefined> {
  try {
    const saved = await (await caches.default.match(place))?.json<Saved>();
    return saved?.answer && saved;
  } catch {
    return;
  }
}

const logoHeaders = {
  "Content-Type": "image/png",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'; sandbox",
  // A name is never used for another picture.
  "Cache-Control": "public, max-age=31536000, immutable",
};

/** After the answer is sent. When it fails, only the log knows. */
function later(c: Context<App>, name: string, work: Promise<unknown>) {
  c.executionCtx.waitUntil(
    work.catch(({ name: error, code }) => {
      console.error(JSON.stringify({ event: "later_failed", work: name, error, code }));
    }),
  );
}

/** What begin_message and save_lead refuse, for the visitor. */
function noAnswerYet(error: unknown): never {
  if (error instanceof DbError) {
    // The chat was deleted. With this the window starts a new one, and asks again.
    if (error.code === "NOT_FOUND") {
      throw new AppError("SESSION_EXPIRED", "Please open the chat again.");
    }
    if (error.code === "BOT_NOT_FOUND") throw noBot();
    if (error.code === "CHAT_TOO_LONG") {
      throw new AppError("CHAT_TOO_LONG", "This chat is full. Please start a new one.");
    }
  }
  throw error;
}

export function createApp(env: Settings) {
  const app = new Hono<App>();
  const db = plainDb(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY);
  const passes = sessionPasses(env.SESSION_SIGNING_KEY);

  function createAi(binding: Ai | undefined) {
    if (env.AI_ANSWER_MODEL === "fake") return fakeAi(); // env.ts allows it only on local
    if (!binding) throw new Error("The AI binding is missing");
    return workersAi(binding);
  }

  /** Whose chat it is. Before the body is read, so nobody without a good pass gets further. */
  const readPass: MiddlewareHandler<App> = async (c, next) => {
    const pass = await passes.read(c.req.header("authorization"));
    Object.assign(c.var.log, { botId: pass.botId, accountId: pass.accountId });
    c.set("pass", pass);
    await next();
  };

  async function findBot(c: Context<App>, key: string): Promise<Bot | undefined> {
    const bot = await resolveBot(db, { publicKey: key });
    Object.assign(c.var.log, { botId: bot?.botId, accountId: bot?.accountId });
    return bot;
  }

  /**
   * The button is on a website: the bot is live. Or a visitor sent the form. The database writes the email about it, and
   * gives back which emails wait. The learning worker sends them. When the queue fails, a later visit gets the same ones
   * again.
   */
  async function queueAlerts(c: Context<App>, alertIds: Promise<string[]>) {
    const waiting = await alertIds;
    if (waiting.length === 0) return;
    await c.env.LEARN_QUEUE.sendBatch(
      waiting.map((alertId) => ({ body: { type: "alert", alertId } })),
    );
  }

  /** The day on which this Worker last told the operator. Many copies of it run, and the email's key is the day too. */
  let toldOn = "";
  /** The free AI is used up, so every chat shows only the contact buttons. The learning worker emails the operator. */
  async function tellUsedUp(c: Context<App>) {
    const day = new Date().toISOString().slice(0, 10); // Cloudflare's day: it begins at midnight UTC
    if (toldOn === day) return;
    toldOn = day;
    try {
      await c.env.LEARN_QUEUE.sendBatch([{ body: { type: "ai_used_up", day } }]);
    } catch (error) {
      toldOn = ""; // the next question tries again
      throw error;
    }
  }

  /** The look of a bot for one website, or why not, from the database. Also saves it at `place`. */
  async function lookUp(c: Context<App>, key: string, origin: string, place: string) {
    const at = Date.now();
    const bot = await findBot(c, key);
    let answer: ConfigAnswer;
    if (!bot) answer = { refused: "BOT_NOT_FOUND" };
    else if (!isAllowed(env, bot, origin)) answer = { refused: "DOMAIN_NOT_ALLOWED" };
    else {
      answer = botConfig(env, key, bot);
      // Our own dashboard is never the owner's website: there it is a try-out.
      if (origin !== env.APP_URL) later(c, "mark_bot_seen", queueAlerts(c, markBotSeen(db, bot)));
    }
    const saved: Saved = { at, botId: bot?.botId, accountId: bot?.accountId, answer };
    // A look stays for an hour, for when we can't ask.
    const headers = { "Cache-Control": `max-age=${"refused" in answer ? 60 : 3600}` };
    later(c, "save_config", caches.default.put(place, Response.json(saved, { headers })));
    return saved;
  }

  app.use(async (c, next) => {
    const started = Date.now();
    const requestId = crypto.randomUUID();
    const log: LogLine = { outcome: "ok" };
    c.set("log", log);
    await next();
    c.header("x-request-id", requestId);
    c.header("X-Content-Type-Options", "nosniff");
    c.header("Strict-Transport-Security", "max-age=31536000");
    if (!c.res.headers.has("Cache-Control")) c.header("Cache-Control", "no-store");

    // The pattern, because the address itself can hold anything.
    const path = matchedRoutes(c).at(-1)?.path;
    const route = path === "/*" ? "unknown" : `${c.req.method} ${path}`;
    const { status } = c.res;
    const write = () => {
      const line = JSON.stringify({ requestId, route, status, ms: Date.now() - started, ...log });
      if (status < 500 && log.outcome !== "INTERNAL" && !log.notSaved) console.log(line);
      else console.error(line);
    };
    const { ending } = c.var;
    if (ending) c.executionCtx.waitUntil(ending.finally(write));
    else write();
  });

  app.onError(async (thrown, c) => {
    // The database's trouble isn't the visitor's: they can only try again.
    const words = c.req.path === "/api/v1/leads" ? notSaved : busy;
    const response = errorResponse(
      thrown instanceof DbError ? new AppError("INTERNAL", words) : thrown,
    );
    const { error } = await response.clone().json<ApiError>();
    c.var.log.outcome = error.code;
    if (error.code === "INTERNAL") {
      // Never the message: it can repeat what somebody typed.
      const { name, code } = thrown as { name: string; code?: string };
      c.var.log.reason = code ? `${name} ${code}` : name;
    }
    // Here the visitor would read it as it is.
    if (c.req.path.startsWith("/w/")) return c.text(busy, response.status as 500);
    return response;
  });

  app.notFound((c) => {
    c.var.log.outcome = "NOT_FOUND";
    return errorResponse(new AppError("NOT_FOUND", "There is nothing here."));
  });

  app.get("/api/v1/health", async (c) => {
    const health = { ok: true, version: env.VERSION };
    if (c.req.query("deep") !== "1") return c.json(health);

    // Can we ask the database? Anybody may ask us, so an answer counts for a minute, also a bad one.
    const place = `${here(c).origin}/api/v1/health?deep=1&v=${env.VERSION}`;
    const saved = await caches.default.match(place).catch(() => undefined);
    if (saved) {
      health.ok = await saved.json<boolean>();
      c.var.log.outcome = "saved";
    } else {
      await checkSpeed(c.env, "requestsPerIp", ipKey(visitorIp(c)));
      try {
        // The same small question as for a visitor, about a bot that can't exist.
        await resolveBot(
          plainDb(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, () => 5000),
          { publicKey: "health" },
        );
      } catch (error) {
        const { name, code } = error as { name: string; code?: string };
        Object.assign(c.var.log, { outcome: "INTERNAL", reason: code ?? name });
        health.ok = false;
      }
      const headers = { "Cache-Control": "max-age=60" };
      later(c, "save_health", caches.default.put(place, Response.json(health.ok, { headers })));
    }
    return c.json(health, health.ok ? 200 : 503);
  });

  app.get("/api/v1/config/:publicKey", async (c) => {
    const key = c.req.param("publicKey");
    if (!publicKey.safeParse(key).success) throw noBot();
    const origin = c.req.header("origin") ?? "";

    // One saved answer per bot and website. It is good for a minute, the visitor's browser included. A refusal
    // too, or a copied button on a busy website would ask the database for every visitor.
    const place = `${here(c).origin}/api/v1/config/${key}?v=${env.VERSION}&origin=${encodeURIComponent(origin)}`;
    let saved = await savedAnswer(place);
    if (saved && Date.now() - saved.at < fresh) c.var.log.outcome = "saved";
    else {
      try {
        await checkSpeed(c.env, "requestsPerIp", ipKey(visitorIp(c)));
        saved = await lookUp(c, key, origin, place);
      } catch (error) {
        // Too many questions, or the database is down: an older look is better than no button.
        if (!saved || "refused" in saved.answer) throw error;
        const { name, code } = error as { name: string; code?: string };
        Object.assign(c.var.log, { outcome: "saved_old", reason: code ?? name });
      }
    }
    const { at, botId, accountId, answer } = saved;
    Object.assign(c.var.log, { botId, accountId });

    if ("refused" in answer) throw answer.refused === "BOT_NOT_FOUND" ? noBot() : notHere();
    return c.json(answer, 200, {
      "Access-Control-Allow-Origin": origin,
      Vary: "Origin",
      "Cache-Control": `public, max-age=${Math.max(0, Math.floor((at + fresh - Date.now()) / 1000))}`,
    });
  });

  app.get("/logo/:bot/:file", async (c) => {
    // As it was sent, not decoded. Only an exact path goes on: what follows /logo/ names a file in the store.
    const path = safeLogo(here(c).pathname);
    if (!path) return c.notFound();

    // Cloudflare keeps a copy, so the store is asked once for each of its places, not for every visitor.
    const place = `${here(c).origin}${path}`;
    let logo = await caches.default.match(place).catch(() => undefined);
    if (logo) c.var.log.outcome = "saved";
    else {
      await checkSpeed(c.env, "requestsPerIp", ipKey(visitorIp(c)));
      const file = await openLogo(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, path);
      // A missing one is remembered too, for a minute.
      logo = file
        ? new Response(file, { headers: logoHeaders })
        : new Response(null, { status: 404, headers: { "Cache-Control": "public, max-age=60" } });
      later(c, "save_logo", caches.default.put(place, logo.clone()));
    }
    if (logo.ok) return c.body(logo.body as ReadableStream, 200, logoHeaders);
    const missing = await c.notFound();
    missing.headers.set("Cache-Control", "public, max-age=60");
    return missing;
  });

  app.get("/w/:publicKey", async (c) => {
    const key = c.req.param("publicKey");
    let bot: Bot | undefined;
    // A false key isn't counted: 60 of them would close the window for everybody behind the same address.
    if (publicKey.safeParse(key).success) {
      await checkSpeed(c.env, "windowsPerIp", ipKey(visitorIp(c)));
      bot = await findBot(c, key);
    }
    if (!bot) {
      c.var.log.outcome = "BOT_NOT_FOUND";
      return c.html("", 404);
    }
    const isPreview = c.req.query("preview") === "1";
    return c.html(windowPage(env, key, isPreview), 200, windowHeaders(env, bot, isPreview));
  });

  app.post(
    "/api/v1/session",
    // Counted before the body is read, so too long ones count too.
    async (c, next) => {
      await checkSpeed(c.env, "newChatsPerIp", ipKey(visitorIp(c)));
      await next();
    },
    bodyLimit({
      maxSize: 32 * 1024, // a page's address can be long before we cut it
      onError: () => {
        throw new AppError("VALIDATION_FAILED", "This is too long.");
      },
    }),
    async (c) => {
      const body = sessionRequest.parse(await c.req.json().catch(() => undefined));
      const isPreview = body.preview ?? false;

      const signIn = c.req.header("authorization")?.replace(/^Bearer /, "");
      if (isPreview && !signIn) throw new AppError("UNAUTHORIZED", "Please sign in again.");

      // Side by side, because the visitor waits.
      const [bot, problem, account] = await Promise.all([
        findBot(c, body.publicKey),
        isPreview
          ? undefined
          : turnstileProblem(env, body.turnstileToken ?? "", visitorIp(c), here(c).hostname),
        isPreview && signIn
          ? ownerAccount(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, signIn)
          : undefined,
      ]);
      if (!bot) throw noBot();
      if (isPreview ? body.origin !== env.APP_URL : !isAllowed(env, bot, body.origin)) {
        throw notHere();
      }
      if (problem) {
        c.var.log.reason = problem;
        const words = "We couldn't start the chat. Please try again.";
        throw new AppError("TURNSTILE_FAILED", words);
      }
      if (isPreview && !account) throw new AppError("UNAUTHORIZED", "Please sign in again.");
      if (isPreview && account !== bot.accountId) {
        throw new AppError("FORBIDDEN", "This bot isn't yours.");
      }

      const ids = { accountId: bot.accountId, botId: bot.botId, visitorId: body.visitorId };
      const { conversationId, history } = await startConversation(db, {
        ...ids,
        pageUrl: body.pageUrl,
        isPreview,
        conversationId: body.conversationId, // the database looks whose it is
      });
      const rules = readRules(bot.rules);
      const form = leadForm(bot.storeName, rules, isPreview);
      const pass = await passes.make({
        ...{ ...ids, conversationId, origin: body.origin, isPreview },
        consentText: form?.consentText,
      });
      // An old "I'm not sure" gets its buttons again.
      const contact = contactLinks(rules);
      const answer: SessionResponse = {
        ...pass,
        conversationId,
        history: history.map(({ outcome, ...message }) =>
          outcome && outcome !== "answered" ? { ...message, contact } : message,
        ),
        leadForm: form,
      };
      return c.json(answer);
    },
  );

  app.post(
    "/api/v1/messages",
    readPass,
    // 500 letters are at most 3,000 bytes, however they are written.
    bodyLimit({
      maxSize: 8 * 1024,
      onError: () => {
        throw tooLong();
      },
    }),
    async (c) => {
      const started = Date.now();
      const { pass } = c.var;
      const read = messageRequest.safeParse(await c.req.json().catch(() => undefined));
      if (!read.success) {
        const onlyLength = read.error.issues.every(
          ({ code, path }) => code === "too_big" && path[0] === "text",
        );
        throw onlyLength ? tooLong() : read.error;
      }
      const { text, clientMessageId } = read.data;

      // Not by internet address: many visitors share one.
      await checkSpeed(c.env, "messagesPerChat", pass.conversationId);
      await checkSpeed(c.env, "messagesPerBot", pass.botId);

      const ai = createAi(c.env.AI);
      const { accountId, botId, conversationId } = pass;
      const stream = eventStream();
      const begun = beginMessage(db, { accountId, botId, conversationId, clientMessageId, text });
      const ending = begun.then(async (begun) => {
        if (begun.state === "writing") return;
        const untilSaving = () => Math.min(10_000, started + answerMs - Date.now());
        await answerMessage({
          ...{ pass, question: text, begun, started, ai, busy, log: c.var.log, send: stream.send },
          model: env.AI_ANSWER_MODEL as AnswerModel,
          db: plainDb(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, untilSaving),
          savingDb: plainDb(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, () => savingMs),
        }).finally(stream.close);
        if (c.var.log.reason === usedUpToday) later(c, "used_up_email", tellUsedUp(c));
      });
      // From here on it goes on without the visitor.
      c.executionCtx.waitUntil(ending.catch(() => {}));

      const { state } = await begun.catch(noAnswerYet);
      if (state === "writing") {
        // The same question came twice. The window waits, and then gets the saved answer.
        const words = "We're still writing your answer. Please wait a moment.";
        throw new AppError("RATE_LIMITED", words, undefined, 4);
      }
      c.set("ending", ending);
      return c.body(stream.body, 200, { "Content-Type": "text/event-stream" });
    },
  );

  app.post(
    "/api/v1/leads",
    readPass,
    bodyLimit({
      maxSize: 8 * 1024,
      onError: () => {
        throw new AppError("VALIDATION_FAILED", "This is too long.");
      },
    }),
    async (c) => {
      const lead = leadRequest.parse(await c.req.json().catch(() => undefined));
      const { pass } = c.var;
      // The same limit as for messages, but a count of its own: a quick chat never closes the form.
      await checkSpeed(c.env, "messagesPerChat", `lead ${pass.conversationId}`);
      const saved = await saveEnquiry(db, pass, lead).catch(noAnswerYet);
      later(c, "enquiry_email", queueAlerts(c, alertsToQueue(db)));
      return c.json(saved);
    },
  );

  return app;
}

function botConfig(env: Settings, key: string, bot: Bot): BotConfig {
  const look = readLook(bot.look);
  const { color, position, logoUrl, buttonText, theme, design, welcome, suggestions } = look;
  return {
    publicKey: key,
    name: bot.name,
    storeName: bot.storeName,
    language: bot.languages.some((language) => language !== "en") ? "auto" : "en",
    look: { color, position, logoUrl, buttonText, theme, design },
    welcome,
    suggestedQuestions: suggestions,
    showPoweredBy: bot.showPoweredBy,
    turnstileSiteKey: env.TURNSTILE_SITE_KEY,
    status: bot.status,
  };
}

/** No name and no text of the bot: the button hands them over (docs/04). `key` and the site key are checked. */
const windowPage = (env: Settings, key: string, isPreview: boolean) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Chat</title>
<link rel="stylesheet" href="/window/window.css">
<script type="module" src="/window/window.js"></script>
</head>
<body>
<div id="app" data-key="${key}" data-turnstile="${env.TURNSTILE_SITE_KEY}" data-privacy="${env.APP_URL}/privacy" data-preview="${isPreview}"></div>
</body>
</html>
`;
