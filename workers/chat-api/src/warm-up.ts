import { fakeAi } from "@bellreply/ai/testing";
import type { Db } from "@bellreply/db/client";
import { beginMessage } from "@bellreply/db/functions";
import { messageRequest } from "@bellreply/shared/schemas/chat";
import { answerMessage } from "./answer";

const id = "00000000-0000-4000-8000-000000000000";
const rows: Record<string, unknown[]> = {
  begin_message: [
    {
      ...{ state: "new", question_id: 1, answer: null, name: "Asha", store_name: "Kaveri Crafts" },
      ...{ rules: {}, languages: ["en"], used: 0, msg_limit: 1 },
      recent: [{ role: "visitor", text: "Do you sell sarees?" }],
    },
  ],
  match_chunks: [
    {
      ...{
        chunk_id: 1,
        source_id: id,
        url: "https://kaveri.example/",
        heading: "Delivery",
        similarity: 1,
      },
      content:
        "Delivery to Chennai takes 3 to 5 days and costs ₹80. See https://kaveri.example/delivery\n".repeat(
          20,
        ),
    },
  ],
  use_message: [{ allowed: true, used: 1, msg_limit: 1 }],
};

/**
 * Answers a made-up question, the longest way: its first search finds nothing, and the one in English does. The
 * first use of our code is slow, and a visitor's request has only 10 ms of computing time. While the Worker
 * starts it has a whole second. In plain Node the first real answer then takes 8 ms and not 15. Nothing here may
 * wait, use the network or need a random number: Cloudflare allows that only in a request. Gives back the last
 * event, for the test: answerMessage keeps its troubles to itself.
 */
export async function warmUp() {
  let searches = 0;
  const rpc = async (name: string, { p_outcome }: { p_outcome?: string }) => {
    if (name === "save_answer") {
      // So the test sees it when the second search finds nothing: that way is much shorter.
      const saved = { saved: true, counted: p_outcome === "answered", sources: [] };
      return { data: [saved], error: null };
    }
    const isFirst = name === "match_chunks" && ++searches === 1;
    return { data: isFirst ? [] : rows[name], error: null };
  };
  const db = { rpc } as unknown as Db;
  const body = { text: "How long is delivery to Chennai?", clientMessageId: id };
  const { text, clientMessageId } = messageRequest.parse(body);
  const ids = { botId: id, accountId: id, conversationId: id };
  let last = "";
  await answerMessage({
    pass: { ...ids, visitorId: id, origin: "", isPreview: false },
    question: text,
    begun: await beginMessage(db, { ...ids, clientMessageId, text }),
    ...{ started: Date.now(), ai: fakeAi(), model: "@cf/google/gemma-4-26b-a4b-it", busy: "" },
    ...{ db, savingDb: db, log: { outcome: "" } },
    send: (event) => {
      last = JSON.stringify(event);
    },
  });
  return last;
}
