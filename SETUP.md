# Start here

This folder is the root of the BellReply repo, a pnpm monorepo. The Next.js app goes in `apps/dashboard`, not at the root.

1. Read `docs/00-start-here.md`.
2. Every piece of work has a plan in `plans/`. Nothing is built until Balaji approves its plan.
3. Open Claude Code in this folder. It picks up `AGENTS.md` by itself.

## Run it on your computer

You need Node 26, pnpm and Docker (running).

```bash
pnpm install
```

The first time only, make your own settings file. The example values are fine for now:

```bash
cp apps/dashboard/.env.example apps/dashboard/.env.local
```

```bash
cp workers/learn/.dev.vars.example workers/learn/.dev.vars
```

```bash
cp workers/chat-api/.dev.vars.example workers/chat-api/.dev.vars
```

```bash
pnpm dev
```

To sign in on your computer, start the small local Supabase (about 200 MB of memory) and put the publishable key it prints into `.env.local`. The sign-in emails arrive at http://localhost:54624, not in a real mailbox. `pnpm db:stop` stops it. To work on PDFs or logos, use `pnpm stack:start:files` instead: it also starts the part that keeps files.

```bash
pnpm stack:start
```

To learn a website on your computer, keep the small Supabase running. Put the secret key it prints into `apps/dashboard/.env.local` and `workers/learn/.dev.vars`, as `SUPABASE_SECRET_KEY`. Then start the made-up shop in one terminal:

```bash
node evals/store/serve.mjs
```

In another terminal, stop `pnpm dev` and start the dashboard and the learning worker together. This builds the dashboard first, which needs a lot of memory:

```bash
pnpm --filter @bellreply/dashboard preview
```

Type `kaveri-crafts.example` as the website address. To try the bot, also put the secret key into `workers/chat-api/.dev.vars` and run `pnpm --filter @bellreply/chat-api dev` in a third terminal. An `.env.local` from before 24 Dec 2026 needs one more line: `NEXT_PUBLIC_CHAT_URL=http://localhost:8787`. With `pnpm dev` the two don’t share a queue, so learning doesn’t start there.

The dashboard is at http://localhost:3000 and the chat API at http://localhost:8787/api/v1/health. All commands are in `docs/07-operations.md`.

## Once by hand: the store for logos

Do this once in the Supabase project for dev, and once more in the one for production when it exists. Your computer and CI make it by themselves.

1. Open https://supabase.com/dashboard and click the BellReply project.
2. On the left, click **Storage**, then **New bucket**.
3. Name: `logos`. Exactly so, in small letters.
4. Leave **Public bucket** off.
5. Switch on **Restrict file size** and type `100` KB.
6. Switch on **Restrict MIME types** and type `image/png`.
7. Click **Create**. Add no policies.

Until then everything else works: visitors see the first letters of the business, and choosing a logo says "Something went wrong. Please try again."

## What's inside

| Path | What it is |
| --- | --- |
| `AGENTS.md` | Rules and lessons for the coding agent. `CLAUDE.md` only loads it |
| `docs/decisions/` | What is decided, by whom and when |
| `docs/00` to `docs/07` | Start here, product, architecture, database, API, security, testing, operations |
| `docs/build-plan.md` | Phases 0 to 9 |
| `docs/planning.md` | The 15 launch features, plans and prices |
| `docs/screens.md` | Build notes for all 58 screens, as text |
| `docs/research.md`, `docs/niche.md` | Research behind the decisions |
| `plans/` | The plan for each piece of work, and the docs review |
| `design/prototype/index.html` | Clickable screens, open in a browser |
| `design/light-and-dark.html` | The confirmed look in both modes |
| `design/system/` | Design rules, `tokens.css`, `tailwind.config.js`, `tokens.json`, component examples |
| `design/logo/` | Logo SVGs |
| `design/explorations/` | Earlier logo and style options, for reference only. Don't build from these |

## Good to know

- **Logo:** use the two `-outlined.svg` files on the site. Their text is drawn as shapes, so they look right without the Nunito font. The other two need Nunito installed.
- **Tailwind:** `tailwind.config.js` is written for Tailwind 3 and we use Tailwind 4. Phase 0 turns it into `packages/ui/src/theme.css`, using the same `tokens.css`.
- **Still open:** the unanswered decisions are listed under "Open questions" in `docs/00-start-here.md`.
