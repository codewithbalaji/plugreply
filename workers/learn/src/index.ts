// Placeholder until phase 2 adds the queue and timers. Cloudflare needs at least one handler.
export default {
  fetch: () => new Response(null, { status: 404 }),
} satisfies ExportedHandler;
