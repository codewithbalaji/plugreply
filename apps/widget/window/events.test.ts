import { expect, test } from "vitest";
import { readEvents } from "./events";

const text = `: still here

event: delta
data: {"text":"டெலிவரி 3 நாட்கள் 🙂\\n\\nfree"}

event: done\r\ndata: {"counted":true}\r\n\r\nevent: delta
data: {"text":"cut o`;
const bytes = new TextEncoder().encode(text);

async function read(pieces: Uint8Array[]) {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const piece of pieces) controller.enqueue(piece);
      controller.close();
    },
  });
  const events = [];
  for await (const event of readEvents(body)) events.push(event);
  return events;
}

test("the events are the same wherever the network cuts them, and half an event is dropped", async () => {
  const whole = [
    { event: "delta", data: { text: "டெலிவரி 3 நாட்கள் 🙂\n\nfree" } },
    { event: "done", data: { counted: true } },
  ];
  expect(await read([bytes])).toEqual(whole);
  expect(await read([...bytes].map((byte) => Uint8Array.of(byte)))).toEqual(whole);
  for (let cut = 1; cut < bytes.length; cut++) {
    expect(await read([bytes.slice(0, cut), bytes.slice(cut)]), `cut at ${cut}`).toEqual(whole);
  }
});
