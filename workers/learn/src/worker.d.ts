/** What wrangler.jsonc gives this Worker besides the settings in env.ts. */
type Bindings = {
  LEARN_QUEUE: Queue<import("@plugreply/shared/schemas/learning").LearnMessage>;
  /** Only on dev and prod: calling it needs a Cloudflare login. */
  AI?: Ai;
};
