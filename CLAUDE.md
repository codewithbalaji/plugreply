# PlugReply

Embeddable website chatbot for Indian Shopify/WooCommerce stores. Owners are
not technical: every screen must be usable on a phone by someone who has
never heard "AI", "crawl" or "embed". Docs: docs/00-start-here.md first.

## Stack
- pnpm monorepo + Turborepo, Node 22, TypeScript strict everywhere
- apps/dashboard: Next.js (App Router) on Cloudflare Workers via OpenNext
- apps/widget: loader (plain TS, <10 KB gz) + chat window (Preact, iframe)
- workers/chat-api: Hono on Workers; workers/learn: queue consumer + crons
- packages/shared (zod schemas, limits, prompt, i18n), packages/db
  (migrations, types, function wrappers), packages/ui (Tailwind tokens),
  packages/ai (the ONLY place that calls Workers AI)
- Supabase Postgres + pgvector, Auth, Realtime; R2; Dodo Payments

## Commands
pnpm dev | pnpm test | pnpm test:db | pnpm test:e2e | pnpm db:new <name>
pnpm db:reset | pnpm db:types | pnpm build:widget | pnpm evals

## Hard rules
1. Every table has account_id and RLS. New table => RLS + policies +
   pgTAP tests in the same PR. Never turn RLS off.
2. Service-role code (Workers, server routes) touches data ONLY through
   database functions, with bot_id/account_id from the session token or
   the signed-in user, never from the request body.
3. Vector search always filters by bot_id inside the query.
4. The plan changes only from Dodo webhooks or grant_beta. Never from the
   browser or the checkout return page.
5. Order of the message path is fixed: rate limit -> peek_usage -> search
   -> not found? fallback (not counted) -> use_message -> AI ->
   release_message on failure. Read docs/04-api.md before changing it.
6. No secrets in client code or logs. No message text, phone, email or
   full IP in logs.
7. Shopper and owner text is rendered as text. No dangerouslySetInnerHTML,
   no eval, no SVG uploads.
8. Plain words in the UI (docs/01-product.md table). Never show: knowledge
   base, tokens, embed, crawl, fallback, tenant, API key.
9. Free tiers only. Don't add a paid service, SDK or dependency that
   needs one. Ask first.
10. Limits and plan numbers live in packages/shared/src/limits.ts and the
    plans table, never hard-coded in components.

## How to work
- Read the doc section for the task before writing code; if the docs are
  unclear or disagree, stop and ask instead of guessing.
- Small PRs. Tests in the same PR (docs/06-testing.md "Done means").
- Migrations only add (expand, then contract later). Regenerate types.
- Zod schema first, then the endpoint, then the UI.
- Biome for lint/format; Conventional Commits; branch feat/... or fix/...
- Design tokens from packages/ui only; 48 px touch targets; check phone
  size and dark mode.
- Update docs/ in the same PR when behaviour changes.
- Never skip, delete or weaken a failing test to make CI pass.
