# Start here

This folder is the root of the PlugReply repo, a pnpm monorepo. The Next.js app goes in `apps/dashboard`, not at the root.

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
pnpm dev
```

To sign in on your computer, start the small local Supabase (about 200 MB of memory) and put the publishable key it prints into `.env.local`. The sign-in emails arrive at http://localhost:54624, not in a real mailbox. `pnpm db:stop` stops it.

```bash
pnpm stack:start
```

The dashboard is at http://localhost:3000 and the chat API at http://localhost:8787/api/v1/health. All commands are in `docs/07-operations.md`.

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
