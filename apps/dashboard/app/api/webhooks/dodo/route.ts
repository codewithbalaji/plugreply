import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { Db } from "@plugreply/db/client";
import { alertsToQueue, applyBillingEvent } from "@plugreply/db/functions";
import { errorResponse } from "@plugreply/shared/errors";
import { Webhook } from "standardwebhooks";
import { z } from "zod";
import { DodoError, type DodoSettings, dodo, dodoSettings, planOf } from "../../../../lib/dodo";
import { secretDb } from "../../../../lib/learning";

/** All we read of a message. It also holds the owner's name and email, which we neither keep nor log. */
const message = z.object({
  type: z.string().regex(/^[\w.]{1,80}$/),
  data: z.object({
    subscription_id: z.string().min(1).nullish(),
    past_due_ends_at: z.iso.datetime({ offset: true }).nullish(),
  }),
});

/** Far more than Dodo sends. Checking the signature of a huge body would cost us computing time. */
const MAX_LETTERS = 200_000;

/**
 * Dodo's messages: the only way a plan is bought, changed or ended (docs/04). They come late, twice and in any order,
 * so a message is only a knock on the door: what counts is the subscription as Dodo has it now. Anything but 200
 * makes Dodo send it again.
 */
export async function POST(request: Request) {
  let type: string | undefined;
  try {
    const from = dodoSettings();
    if (!from) return new Response(null, { status: 500 });
    const checker = new Webhook(from.DODO_WEBHOOK_SECRET);
    const body = await request.text(); // exactly as sent: that is what is signed
    const eventId = request.headers.get("webhook-id") ?? "";
    if (body.length > MAX_LETTERS || !isFromDodo(checker, body, request.headers)) {
      console.warn(JSON.stringify({ event: "dodo_message", result: "wrong_signature" }));
      return new Response(null, { status: 401 });
    }

    const { type: kind, data } = message.parse(JSON.parse(body));
    type = kind;
    const lookedAt = new Date().toISOString(); // before asking, so that a newer look wins
    // A payment too: a plan starts with the money, and Dodo can call a subscription active before that.
    const about = /^(subscription|payment)\./.test(kind) ? data.subscription_id : null;
    const subscription = about ? await asItIsNow(from, about) : null;
    const db = secretDb();
    const { result, twoSubscriptions } = await applyBillingEvent(db, {
      eventId,
      type,
      lookedAt,
      pastDueEndsAt: data.past_due_ends_at ?? null, // only the message has it
      subscription,
    });
    const reason = about && !subscription ? "not_at_dodo" : undefined;
    console.log(JSON.stringify({ event: "dodo_message", type, result, reason }));
    if (twoSubscriptions) {
      console.error(JSON.stringify({ event: "two_subscriptions", subscriptionId: about }));
    }
    if (result === "applied") await sendEmails(db);
    return Response.json({});
  } catch (error) {
    // The database's and Dodo's own words can hold an email, so only codes are logged.
    const { name, code } = error as { name?: string; code?: string };
    console.error(JSON.stringify({ event: "dodo_message_failed", type, name, code }));
    return errorResponse(null);
  }
}

/** Checks the signature, and that the message is at most 5 minutes old. */
function isFromDodo(checker: Webhook, body: string, headers: Headers): boolean {
  try {
    checker.verify(body, {
      "webhook-id": headers.get("webhook-id") ?? "",
      "webhook-timestamp": headers.get("webhook-timestamp") ?? "",
      "webhook-signature": headers.get("webhook-signature") ?? "",
    });
    return true;
  } catch {
    return false;
  }
}

/** Null: Dodo has no such subscription. Its button "Send example" sends one. */
async function asItIsNow(from: DodoSettings, id: string) {
  const { subscription, isPaid } = dodo(from);
  const [now, paid] = await Promise.all([
    subscription(id).catch((error: unknown) => {
      if (error instanceof DodoError && error.code === "NOT_FOUND") return null;
      throw error;
    }),
    isPaid(id),
  ]);
  if (!now) return null;
  const next = now.scheduled_change;
  const nextPlanId = next ? planOf(from, next.product_id) : null;
  return {
    id: now.subscription_id,
    customerId: now.customer.customer_id,
    planId: planOf(from, now.product_id),
    status: now.status,
    isPaid: paid,
    cancelAtEnd: now.cancel_at_next_billing_date,
    paidUntil: now.next_billing_date,
    createdAt: now.created_at,
    nextPlanId,
    nextPlanAt: next && nextPlanId ? next.effective_at : null,
  };
}

/** The plan is saved, so a problem here changes nothing: the next visit or the night takes the emails along. */
async function sendEmails(db: Db): Promise<void> {
  try {
    const queue = getCloudflareContext().env.LEARN_QUEUE;
    const waiting = await alertsToQueue(db);
    await Promise.all(waiting.map((alertId) => queue.send({ type: "alert", alertId })));
  } catch (error) {
    const { name, code } = error as { name?: string; code?: string };
    console.error(JSON.stringify({ event: "emails_not_queued", name, code }));
  }
}
