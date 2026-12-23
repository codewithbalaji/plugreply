import {
  type Bot,
  DbError,
  markBotSeen,
  resolveBot,
  startConversation,
} from "@plugreply/db/functions";
import { type ApiError, AppError, errorResponse } from "@plugreply/shared/errors";
import { readLook } from "@plugreply/shared/schemas/bot-settings";
import {
  type BotConfig,
  publicKey,
  type SessionResponse,
  sessionRequest,
} from "@plugreply/shared/schemas/chat";
import { type Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { matchedRoutes } from "hono/route";
import { ownerAccount, plainDb } from "./database";
import type { Settings } from "./env";
import { sessionPasses } from "./session-pass";
import { checkSpeed, ipKey, type SpeedLimits } from "./speed-limits";
import { turnstileProblem } from "./turnstile";
import { isAllowed, windowHeaders } from "./websites";

/**
 * What our one log line says about a request, besides its number, route, status and time. Never add what a
 * visitor or an owner typed, a phone number, an email, a pass or an internet address.
 */
type LogLine = { botId?: string; accountId?: string; outcome: string; reason?: string };
type ConfigAnswer = BotConfig | { refused: "BOT_NOT_FOUND" | "DOMAIN_NOT_ALLOWED" };
type App = { Bindings: SpeedLimits; Variables: { log: LogLine } };

const noBot = () => new AppError("BOT_NOT_FOUND", "We couldn't find this chat.");
const notHere = () => new AppError("DOMAIN_NOT_ALLOWED", "This chat isn't for this website.");
const busy = "Chat is busy, please try again in a minute.";

const visitorIp = (c: Context<App>) => c.req.header("cf-connecting-ip") ?? "";

/** After the answer is sent. When it fails, only the log knows. */
function later(c: Context<App>, name: string, work: Promise<unknown>) {
  c.executionCtx.waitUntil(
    work.catch(({ name: error, code }) => {
      console.error(JSON.stringify({ event: "later_failed", work: name, error, code }));
    }),
  );
}

export function createApp(env: Settings) {
  const app = new Hono<App>();
  const db = plainDb(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY);
  const passes = sessionPasses(env.SESSION_SIGNING_KEY);

  async function findBot(c: Context<App>, key: string): Promise<Bot | undefined> {
    const bot = await resolveBot(db, { publicKey: key });
    Object.assign(c.var.log, { botId: bot?.botId, accountId: bot?.accountId });
    return bot;
  }

  app.use(async (c, next) => {
    const started = Date.now();
    const requestId = crypto.randomUUID();
    const log: LogLine = { outcome: "ok" };
    c.set("log", log);
    await next();
    c.header("x-request-id", requestId);
    if (!c.res.headers.has("Cache-Control")) c.header("Cache-Control", "no-store");

    // The pattern, because the address itself can hold anything.
    const path = matchedRoutes(c).at(-1)?.path;
    const route = path === "/*" ? "unknown" : `${c.req.method} ${path}`;
    const { status } = c.res;
    const line = JSON.stringify({ requestId, route, status, ms: Date.now() - started, ...log });
    if (status < 500) console.log(line);
    else console.error(line);
  });

  app.onError(async (thrown, c) => {
    // The database's trouble isn't the visitor's: they can only try again.
    const response = errorResponse(
      thrown instanceof DbError ? new AppError("INTERNAL", busy) : thrown,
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

  app.get("/api/v1/health", (c) => c.json({ ok: true, version: env.VERSION }));

  app.get("/api/v1/config/:publicKey", async (c) => {
    const key = c.req.param("publicKey");
    if (!publicKey.safeParse(key).success) throw noBot();
    const origin = c.req.header("origin") ?? "";

    // One saved answer per bot and website, for a minute. A refusal too, or a copied button on a busy
    // website would ask the database for every visitor. Browsers keep only the good ones: a website that
    // the owner just added waits for our minute, not for theirs too.
    const place = `${env.CHAT_URL}/api/v1/config/${key}?origin=${encodeURIComponent(origin)}`;
    let answer = await (await caches.default.match(place))?.json<ConfigAnswer>();
    if (answer) c.var.log.outcome = "saved";
    else {
      await checkSpeed(c.env, "requestsPerIp", ipKey(visitorIp(c)));
      const bot = await findBot(c, key);
      if (!bot) answer = { refused: "BOT_NOT_FOUND" };
      else if (!isAllowed(env, bot, origin)) answer = { refused: "DOMAIN_NOT_ALLOWED" };
      else {
        answer = botConfig(env, key, bot);
        later(c, "mark_bot_seen", markBotSeen(db, bot));
      }
      const saved = Response.json(answer, { headers: { "Cache-Control": "max-age=60" } });
      later(c, "save_config", caches.default.put(place, saved));
    }

    if ("refused" in answer) throw answer.refused === "BOT_NOT_FOUND" ? noBot() : notHere();
    return c.json(answer, 200, {
      "Access-Control-Allow-Origin": origin,
      Vary: "Origin",
      "Cache-Control": "public, max-age=60",
    });
  });

  app.get("/w/:publicKey", async (c) => {
    const key = c.req.param("publicKey");
    await checkSpeed(c.env, "requestsPerIp", ipKey(visitorIp(c)));
    const bot = publicKey.safeParse(key).success ? await findBot(c, key) : undefined;
    if (!bot) {
      c.var.log.outcome = "BOT_NOT_FOUND";
      return c.html("", 404);
    }
    const isPreview = c.req.query("preview") === "1";
    return c.html(windowPage(env, key, isPreview), 200, windowHeaders(env, bot, isPreview));
  });

  app.post(
    "/api/v1/session",
    bodyLimit({
      maxSize: 32 * 1024, // a page's address can be long before we cut it
      onError: () => {
        throw new AppError("VALIDATION_FAILED", "This is too long.");
      },
    }),
    async (c) => {
      const ip = visitorIp(c);
      await checkSpeed(c.env, "requestsPerIp", ipKey(ip));
      await checkSpeed(c.env, "newChatsPerIp", ipKey(ip));
      const body = sessionRequest.parse(await c.req.json().catch(() => undefined));
      const isPreview = body.preview ?? false;

      const signIn = c.req.header("authorization")?.replace(/^Bearer /, "");
      if (isPreview && !signIn) throw new AppError("UNAUTHORIZED", "Please sign in again.");

      // Side by side, because the visitor waits.
      const [bot, problem, account] = await Promise.all([
        findBot(c, body.publicKey),
        isPreview ? undefined : turnstileProblem(env, body.turnstileToken ?? "", ip),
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
        const words = "We couldn't start the chat. Please refresh the page.";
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
      const pass = await passes.make({ ...ids, conversationId, origin: body.origin, isPreview });
      return c.json({ ...pass, conversationId, history } satisfies SessionResponse);
    },
  );

  return app;
}

function botConfig(env: Settings, key: string, bot: Bot): BotConfig {
  const { color, position, logoUrl, buttonText, welcome, suggestions } = readLook(bot.look);
  return {
    publicKey: key,
    name: bot.name,
    storeName: bot.storeName,
    language: bot.languages.some((language) => language !== "en") ? "auto" : "en",
    look: { color, position, logoUrl, buttonText },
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
<div id="app" data-key="${key}" data-turnstile="${env.TURNSTILE_SITE_KEY}" data-preview="${isPreview}"></div>
</body>
</html>
`;
