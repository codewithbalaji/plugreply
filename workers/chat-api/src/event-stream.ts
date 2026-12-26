import type { ChatEvent } from "@bellreply/shared/schemas/chat";

/** Server-sent events. It never waits for the visitor, and goes on when the visitor has left. */
export function eventStream() {
  const encoder = new TextEncoder();
  let out: ReadableStreamDefaultController<Uint8Array> | undefined;
  const whileOpen = (work: (open: NonNullable<typeof out>) => void) => {
    try {
      if (out) work(out);
    } catch {
      out = undefined; // the visitor left
    }
  };
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      out = controller;
    },
    cancel() {
      out = undefined;
    },
  });
  return {
    body,
    send({ event, data }: ChatEvent) {
      const text = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
      whileOpen((open) => open.enqueue(encoder.encode(text)));
    },
    close: () => whileOpen((open) => open.close()),
  };
}
