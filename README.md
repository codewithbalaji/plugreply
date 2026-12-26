<picture>
  <source media="(prefers-color-scheme: dark)" srcset="design/logo/bellreply-logo-dark-outlined.svg">
  <img src="design/logo/bellreply-logo-light-outlined.svg" alt="BellReply" height="48">
</picture>

**A website chatbot for every kind of business, worldwide and ready for India.** It learns from a business’s own pages, PDFs and typed answers, answers visitors day and night, says so when it isn’t sure, and brings the owner enquiries. The owner needs no technical knowledge: type the website’s address, try the bot, add one line to the website.

| | Address |
| --- | --- |
| Live | [bellreply.in](https://bellreply.in), by invitation for now |
| Test version | [dev.bellreply.in](https://dev.bellreply.in) |

## How it works

```mermaid
flowchart LR
    O["Owner"] --> D["Dashboard<br/>apps/dashboard"]
    D -- "learn this website" --> Q["Queue"]
    Q --> L["Learning worker<br/>workers/learn"]
    L --> DB[("Supabase<br/>Postgres + pgvector")]
    D --> DB

    V["Visitor"] --> W["Chat button and window<br/>apps/widget"]
    W --> C["Chat API<br/>workers/chat-api"]
    C -- "finds the right pieces" --> DB
    C -- "writes the answer" --> AI["Workers AI"]
    L -- "makes text searchable" --> AI
```

The chat lives on its own address, apart from the owners’ dashboard. Every table has an account, and the database itself keeps businesses apart (row level security). More: [architecture](docs/02-architecture.md), [security](docs/05-security.md).

## What’s in the repo

| Folder | What it is |
| --- | --- |
| [`apps/dashboard`](apps/dashboard) | The public pages and the owner’s screens. Next.js on Cloudflare Workers |
| [`apps/widget`](apps/widget) | The chat button (plain TypeScript, under 10 KB compressed) and the chat window (Preact) |
| [`workers/chat-api`](workers/chat-api) | Answers visitors. Hono |
| [`workers/learn`](workers/learn) | Reads websites and PDFs, sends emails, cleans up at night |
| [`packages`](packages) | `shared` (rules, limits, words), `db` (migrations, types), `ui` (design), `ai` (the only place that calls the AI) |
| [`e2e`](e2e), [`evals`](evals) | Tests in real browsers, and tests of the AI’s answers |
| [`docs`](docs), [`plans`](plans), [`design`](design) | How everything works, the plan for each piece of work, and the design system |

## Run it on your computer

You need Node 26, pnpm and Docker.

```bash
pnpm install
cp apps/dashboard/.env.example apps/dashboard/.env.local
cp workers/learn/.dev.vars.example workers/learn/.dev.vars
cp workers/chat-api/.dev.vars.example workers/chat-api/.dev.vars
pnpm dev
```

The dashboard is at `http://localhost:3000`, the chat API at `http://localhost:8787/api/v1/health`. To sign in, learn a website or try the bot you also need the local database: [SETUP.md](SETUP.md) has every step.

| Command | Does |
| --- | --- |
| `pnpm test` | All quick tests |
| `pnpm lint`, `pnpm typecheck` | Checks format and types. `pnpm format` repairs the format |
| `pnpm stack:start`, `pnpm db:stop` | Starts and stops the local database with sign-in |
| `pnpm test:db` | Tests of the database, above all that businesses can’t see each other |
| `pnpm test:e2e` | Tests in real browsers. Heavy: GitHub runs them for each pull request |
| `pnpm db:new <name>` | Makes a migration from a change in `packages/db/supabase/schemas` |

## How a change goes live

1. A plan in `plans/`, approved by Balaji.
2. A small branch, `feat/...` or `fix/...`, with its tests and docs, and a pull request.
3. All tests green, then merge. `main` goes to the test version by itself.
4. Production only by hand: GitHub → Actions → **Deploy to production**. It makes a backup first, and goes back to the version before when something fails.

More: [deployment and operations](docs/07-operations.md), [testing](docs/06-testing.md).

## Where to read on

- **New here?** [docs/00-start-here.md](docs/00-start-here.md)
- **What is planned and what is done:** [the build plan](docs/build-plan.md)
- **What was decided, and why:** [docs/decisions](docs/decisions/README.md)
- **Working with an AI agent?** [AGENTS.md](AGENTS.md) has the rules it must follow

Private code.
