import { Badge } from "@bellreply/ui/badge";
import { Button } from "@bellreply/ui/button";
import { Card } from "@bellreply/ui/card";
import type { ReactNode } from "react";
import { amount } from "../../../../components/PlanNotice";
import { supabase } from "../../../../lib/supabase";
import { useUntil } from "../../../../lib/until";

async function read() {
  const { data, error } = await supabase()
    .from("plans")
    .select(
      "id, name, price_inr_paise, messages_per_month, max_ai_a_day, max_pages, max_pdfs, max_faqs, history_days, languages, show_powered_by",
    )
    .order("price_inr_paise")
    .abortSignal(AbortSignal.timeout(20_000));
  if (error) throw error;
  return data;
}
export type Plan = Awaited<ReturnType<typeof read>>[number];

/** All plans, the cheapest first. */
export const usePlans = () => useUntil("", read, () => true);

/** ₹2,499 */
export const price = (plan: Plan) => `₹${amount(plan.price_inr_paise / 100)}`;
export const chatsAreKept = ({ history_days: days }: Plan) =>
  days === 365 ? "1 year" : `${days} days`;

/** Only what works today (docs/decisions/product.md, 25 Dec 2026). */
const rows = (plan: Plan): [name: string, value: string][] => [
  ["Messages a month", amount(plan.messages_per_month)],
  ["At most in 24 hours", amount(plan.max_ai_a_day)],
  ["Pages", amount(plan.max_pages)],
  ["PDFs", amount(plan.max_pdfs)],
  ["Answers", amount(plan.max_faqs)],
  ["Chats are kept", chatsAreKept(plan)],
  [
    "The bot answers in",
    plan.languages.some((language) => language !== "en") ? "The visitor's language" : "English",
  ],
  ["“Powered by BellReply”", plan.show_powered_by ? "Shown" : "Not shown"],
];

/** What is different in another plan. */
export function Differences({ from, to }: { from: Plan; to: Plan }) {
  const before = new Map(rows(from));
  return (
    <dl className="flex flex-col">
      {rows(to)
        .filter(([name, value]) => before.get(name) !== value)
        .map(([name, value]) => (
          <div
            key={name}
            className="flex items-baseline justify-between gap-4 border-t border-border py-2"
          >
            <dt className="text-small text-ink-muted">{name}</dt>
            <dd className="text-right">
              <span className="font-semibold">{value}</span>{" "}
              <span className="text-small text-ink-muted">(now {before.get(name)})</span>
            </dd>
          </div>
        ))}
    </dl>
  );
}

/** All plans side by side, on a phone one below the other. `action` is what stands at the bottom of each card. */
export function PlanCards(props: {
  plans: ReturnType<typeof usePlans>;
  current: string;
  action?: (plan: Plan) => ReactNode;
}) {
  const { data, failed, again } = props.plans;
  if (failed) {
    return (
      <Card className="flex flex-col items-start gap-4">
        <p role="alert">We couldn't load the plans. Check your internet and try again.</p>
        <Button onClick={again}>Try again</Button>
      </Card>
    );
  }
  if (!data) {
    return (
      <p role="status" className="text-ink-muted">
        One moment…
      </p>
    );
  }
  return (
    <ul className="grid gap-4 xl:grid-cols-3">
      {data.map((plan) => (
        <li key={plan.id}>
          <Card className="flex h-full flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-heading text-h3">{plan.name}</h3>
              {plan.id === props.current && <Badge tone="success">Your plan</Badge>}
            </div>
            <p>
              <span className="font-heading text-h2">{price(plan)}</span> a month
            </p>
            <dl className="flex flex-col">
              {rows(plan).map(([name, value]) => (
                <div
                  key={name}
                  className="flex items-baseline justify-between gap-4 border-t border-border py-2"
                >
                  <dt className="text-small text-ink-muted">{name}</dt>
                  <dd className="text-right font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
            {props.action?.(plan)}
          </Card>
        </li>
      ))}
    </ul>
  );
}
