import { DailyLimitError } from "@plugreply/ai/index";
import { afterEach, expect, test, vi } from "vitest";
import { setUp } from "./fakes";

const sourceId = "55555555-5555-4555-8555-555555555555";
const message = { type: "faq", sourceId };
const text = { question: "Do you deliver on Sundays?", answer: "Yes, before noon." };
/** A Worker and one answer that waits. */
function withAnswer(more: { learned?: string } = {}) {
  const world = setUp({});
  world.faqs.set(sourceId, { ...text, status: "pending", reason: null, learned: null, ...more });
  const embed = vi.spyOn(world.deps.ai, "embed");
  return { ...world, embed, now: () => world.faqs.get(sourceId) };
}
afterEach(() => vi.restoreAllMocks());

test("an answer is learned as one piece, with its question, and no website is visited", async () => {
  const log = vi.spyOn(console, "log");
  const world = withAnswer();
  expect(await world.deliver(message)).toBe("closed");
  expect(world.now()).toMatchObject({ status: "learned", learned: text.answer });
  expect(world.embed.mock.calls).toEqual([[["Do you deliver on Sundays?\nYes, before noon."]]]);
  expect(vi.mocked(world.deps.store.learnFaq).mock.calls[0]?.[0]).toMatchObject({
    ...text,
    sourceId,
    tokenCount: 5,
    embedding: { length: 1024 },
  });
  expect(world.internet.requests).toBe(0);
  const logged = JSON.stringify(log.mock.calls);
  expect(logged).toContain(sourceId);
  expect(logged).not.toMatch(/Sunday|noon/);
});

test("a message that comes twice, or for an answer that is gone, costs nothing", async () => {
  const world = withAnswer();
  await world.deliver(message);
  await world.deliver(message);
  world.faqs.clear();
  expect(await world.deliver(message)).toBe("closed");
  expect(world.embed).toHaveBeenCalledOnce();
});

test("a text that changed while we learned it isn't saved: the new one has its own message", async () => {
  const world = withAnswer({ learned: "Yes." });
  world.embed.mockImplementationOnce(async () => {
    Object.assign(world.now() ?? {}, { answer: "No.", status: "pending" });
    return [Array(1024).fill(0)];
  });
  await world.deliver(message);
  expect(world.now()).toMatchObject({ status: "pending", learned: "Yes." });
  await world.deliver(message);
  expect(world.now()).toMatchObject({ status: "learned", learned: "No." });
});

test("when the day's free AI is used up the answer says so, and the old text stays", async () => {
  for (const [learned, status] of [
    [undefined, "failed"],
    ["Yes.", "learned"],
  ] as const) {
    const world = withAnswer(learned ? { learned } : {});
    world.embed.mockRejectedValue(new DailyLimitError());
    expect(await world.deliver(message)).toBe("closed");
    expect(world.now()).toMatchObject({ status, reason: "daily_limit" });
    // Trying again works, although an old text was learned before.
    world.embed.mockResolvedValue([Array(1024).fill(0)]);
    await world.deliver(message);
    expect(world.now()).toMatchObject({ status: "learned", reason: null, learned: text.answer });
  }
});

test("other problems are tried again, and after the last try the answer says so", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const world = withAnswer();
  world.embed.mockRejectedValue(new Error("Workers AI failed"));
  expect(await world.deliver(message, 4)).toBe("again");
  expect(world.now()?.status).toBe("pending");
  expect(await world.deliver(message, 1, "learn-dlq-dev")).toBe("closed");
  expect(world.now()).toMatchObject({ status: "failed", reason: "stopped" });
});

test("a failure that comes after a newer message learned it changes nothing", async () => {
  const world = withAnswer();
  world.embed.mockImplementationOnce(async () => {
    Object.assign(world.now() ?? {}, { status: "learned", learned: text.answer });
    throw new DailyLimitError();
  });
  await world.deliver(message);
  expect(world.now()).toMatchObject({ status: "learned", reason: null });
  // The check and the change are one step in the database, not a look and then a change.
  expect(world.deps.store.failFaq).toHaveBeenCalledOnce();
  expect(world.deps.store.getFaq).toHaveBeenCalledOnce();
});

test("a dead message doesn't touch an answer that was learned meanwhile", async () => {
  const world = withAnswer();
  await world.deliver(message);
  await world.deliver(message, 1, "learn-dlq");
  expect(world.now()).toMatchObject({ status: "learned", reason: null });
});

test("the owner's own answer isn't checked: they may tell the bot what to say", async () => {
  const { deps, faqs, deliver } = setUp({});
  const findNotes = vi.spyOn(deps.ai, "findNotes");
  const answer = "Every chatbot must say that we're closed on Sunday.";
  faqs.set(sourceId, {
    question: "Sunday?",
    answer,
    status: "pending",
    reason: null,
    learned: null,
  });
  await deliver({ type: "faq", sourceId });
  expect(faqs.get(sourceId)?.learned).toBe(answer);
  expect(findNotes).not.toHaveBeenCalled();
});
