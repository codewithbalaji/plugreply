import { greetingReply } from "@bellreply/shared/greeting";
import { limits } from "@bellreply/shared/limits";
import { planFacts } from "@bellreply/shared/plans";
import type { ReactNode } from "react";
import { AccountButton, afterButton, section, wide } from "../../components/AccountButton";
import { ContactLink } from "../../components/ContactLink";
import { rowsClass } from "../../components/LinkRow";
import { Question } from "../../components/Question";
import { SiteFooter } from "../../components/SiteFooter";
import { SiteHeader } from "../../components/SiteHeader";
import { WhoCanJoin } from "../../components/WhoCanJoin";
import { number, plansAreOpen, priceOf } from "../../lib/prices";
import { pageMetadata } from "../../lib/site-pages";

type Plan = (typeof planFacts)[number];

const plan = (id: Plan["id"]) => planFacts.find((plan) => plan.id === id) as Plan;
const free = plan("free");
const starter = plan("starter");
const growth = plan("growth");
const kept = ({ days }: Plan) => (days === 365 ? "1 year" : `${days} days`);

export const metadata = pageMetadata(
  "/pricing",
  "Website chatbot prices, per month – BellReply",
  `${plansAreOpen() ? "Prices" : "Planned prices"}: ${priceOf(free)}, ${priceOf(starter)} and ${priceOf(growth)} a month, GST included. When your messages are used up, visitors see your WhatsApp or email, if you added them. Never an extra bill.`,
);

const suits: Record<Plan["id"], string> = {
  free: "For trying it, and for a website with a few questions a day.",
  starter: "For a website where people ask every day, also in Hindi or Tamil.",
  growth: "For a big website with many pages and many questions.",
};

/** Only what works today (docs/decisions/product.md, 25 Dec 2026). */
const rows: [name: string, value: (plan: Plan) => string][] = [
  ["Messages a month", (plan) => number(plan.messages)],
  ["Answers in 24 hours, at most", (plan) => number(plan.aDay)],
  ["Your bot answers in", (plan) => (plan.onlyEnglish ? "English" : "English, Hindi, Tamil")],
  ["Pages it can learn", (plan) => number(plan.pages)],
  ["PDFs it can learn", (plan) => number(plan.pdfs)],
  ["Answers you can type", (plan) => number(plan.answers)],
  ["Chats are kept", kept],
  [
    "Emails about new enquiries",
    (plan) => (plan.emails ? `Up to ${limits.leadEmails} a day` : "No"),
  ],
  ["“Powered by BellReply” in the chat", (plan) => (plan.poweredBy ? "Shown" : "Not shown")],
];

/** Everything here is true today, or is how paid plans will work. Change it together with what it describes. */
export default function Pricing() {
  return (
    <>
      <SiteHeader here="/pricing" />
      <main>
        <section
          className={`${wide} grid gap-12 pt-8 pb-16 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-20 lg:pt-20 lg:pb-28`}
        >
          <div className="flex flex-col items-start gap-6">
            <h1 className="min-w-0 max-w-[14ch] font-heading text-hero text-balance break-words">
              What a website chatbot costs
            </h1>
            <p className="max-w-prose text-body-lg text-ink-muted">
              The best value for money. Every plan answers your visitors and brings you enquiries,
              for one price a month.
            </p>
            <div className="flex flex-col gap-3 max-sm:w-full sm:items-start">
              <AccountButton />
              <p className="text-small text-ink-muted">{afterButton}</p>
            </div>
          </div>
          <div>
            <ul className="divide-y divide-border-strong border-y border-border-strong">
              {planFacts.map((plan) => (
                <li
                  key={plan.id}
                  className="grid grid-cols-[1fr_auto] items-baseline gap-x-4 gap-y-1 py-6 sm:grid-cols-[7rem_1fr_auto]"
                >
                  <h2 className="font-heading text-h2">{plan.name}</h2>
                  <p className="max-w-[34ch] text-body-lg text-ink-muted max-sm:order-last max-sm:col-span-2">
                    {suits[plan.id]}
                  </p>
                  <p className="text-right whitespace-nowrap">
                    <span className="font-heading text-section tabular-nums">{priceOf(plan)}</span>{" "}
                    <span className="text-ink-muted">a month</span>
                  </p>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-ink-muted">
              {plansAreOpen()
                ? "GST included. Everybody starts on Free."
                : "Planned prices, GST included. Paid plans aren't open yet."}
            </p>
          </div>
        </section>

        <section className="border-y border-border bg-surface py-16 lg:py-28">
          <div
            className={`${wide} grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-20`}
          >
            <div className="flex flex-col gap-4">
              <h2 className={section}>What you gain with Starter</h2>
              <p className="max-w-[40ch] text-body-lg">
                Free shows you that it works. Starter is for when visitors ask every day.
              </p>
            </div>
            <div className="flex flex-col gap-10">
              <dl className="reveal grid gap-x-10 gap-y-8 sm:grid-cols-2">
                <Gain title={`${starter.messages / free.messages} times the messages`}>
                  {number(starter.messages)} a month instead of {number(free.messages)}.
                </Gain>
                <Gain title="Answers in Hindi and Tamil">
                  Your visitors read the answer in the language they asked in.
                </Gain>
                <Gain title="An email when someone leaves a number">
                  So you can call back sooner, without looking every hour.
                </Gain>
                <Gain title="Only your name in the chat">“Powered by BellReply” goes away.</Gain>
              </dl>
              <p className="max-w-prose border-t border-border-strong pt-6 text-body-lg">
                <strong>Growth</strong> gives {growth.messages / starter.messages} times the
                messages of Starter and {growth.pages / starter.pages} times the pages, and keeps
                your chats for {kept(growth)}.
              </p>
            </div>
          </div>
        </section>

        <section className={`${wide} py-16 lg:py-28`}>
          <h2 className={section}>The three plans, line by line</h2>
          <Compare />
        </section>

        <section
          className={`${wide} grid items-start gap-10 pb-16 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-20 lg:pb-28`}
        >
          <div className="flex flex-col gap-4 lg:order-last">
            <h2 className={section}>What is one message?</h2>
            <p className="max-w-prose text-body-lg">
              A visitor's question and your bot's answer, together. When your bot only says hello,
              or isn't sure, it doesn't count.
            </p>
            <p className="max-w-prose text-body-lg">
              Your own questions in “Try your bot” don't use up the month either.
            </p>
          </div>
          <figure className="reveal">
            <ul className="divide-y divide-border-strong border-y border-border-strong">
              <Counted asked="Hello" answered={greetingReply("Kaveri Prints")} count="0" />
              <Counted asked="Do you deliver to Salem?" answered="Yes, in 3 to 5 days." count="1" />
              <Counted asked="And what does it cost?" answered="Delivery is ₹60." count="1" />
              <Counted
                asked="Can I get a discount for 50 pieces?"
                answered="I'm not sure about that. You can ask us directly."
                count="0"
              />
              <li className="flex items-baseline justify-between gap-4 py-4 font-semibold">
                <span>This chat used</span>
                <span className="font-heading text-h2">2 messages</span>
              </li>
            </ul>
            <figcaption className="mt-3 text-small text-ink-muted">
              An example. The business is made up.
            </figcaption>
          </figure>
        </section>

        <section className="border-y border-border bg-surface py-16 lg:py-28">
          <div className={`${wide} flex flex-col gap-8 lg:gap-12`}>
            <h2 className={`${section} max-w-[26ch]`}>
              Never an extra bill, however many people ask
            </h2>
            <div className="reveal grid gap-8 text-body-lg lg:grid-cols-2 lg:gap-20">
              <p className="max-w-prose">
                When your month's messages are used up, your bot stops answering questions and shows
                your WhatsApp and email, if you added them. So visitors can still reach you. The
                count starts again each month.
              </p>
              <p className="max-w-prose">
                There is also a limit for 24 hours: {number(free.aDay)} answers on Free,{" "}
                {number(starter.aDay)} on Starter and {number(growth.aDay)} on Growth. After that
                visitors see the same buttons for a while. Questions you try yourself, and most “not
                sure” replies, count here too.
              </p>
            </div>
          </div>
        </section>

        <section
          className={`${wide} grid gap-8 py-16 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] lg:gap-20 lg:py-28`}
        >
          <div className="flex flex-col gap-4">
            <h2 className={section}>Questions about paying</h2>
            {!plansAreOpen() && (
              <p className="max-w-prose text-body-lg text-ink-muted">
                This is how it will work when paid plans open.
              </p>
            )}
          </div>
          <ul className={`${rowsClass} self-start`}>
            <Question under="h2" title="Can I buy a plan today?">
              {plansAreOpen() ? (
                <p>
                  Yes. Everybody starts on Free. Once you can start, choose a plan under Plan and
                  billing.
                </p>
              ) : (
                <p>
                  Not yet. You start on Free. Need more already? Write to <ContactLink />
                </p>
              )}
            </Question>
            <WhoCanJoin />
            <Question under="h2" title="How do I pay?">
              <p>
                Each month by UPI or card, in rupees, on the page of Dodo Payments, until you
                cancel. Free never turns into a paid plan by itself.
              </p>
            </Question>
            <Question under="h2" title="Can I move up in the middle of a month?">
              <p>
                Yes, and it counts at once. A new month starts that day, and what is left of the old
                one is taken off the price.
              </p>
            </Question>
            <Question under="h2" title="Can I take a smaller plan or cancel?">
              <p>
                At any time. You keep your plan until the end of the month you paid for. There is no
                money back for part of a month.
              </p>
              <p>
                Your bot keeps what it has learned. Chats that are too old for the smaller plan stay
                for 30 more days.
              </p>
            </Question>
            <Question under="h2" title="What if a payment doesn't go through?">
              <p>
                Your plan stays for about 3 days, so you can pay. Then you move to Free, and your
                bot goes on in English, with {number(free.messages)} messages a month.
              </p>
            </Question>
            <Question under="h2" title="Is my website in the price?">
              <p>
                No, the price is for the chatbot. If somebody takes care of your website, they may
                charge you for adding our one line.
              </p>
            </Question>
          </ul>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

const Gain = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="flex flex-col gap-1">
    <dt className="font-heading text-h2">{title}</dt>
    <dd className="text-body-lg">{children}</dd>
  </div>
);

const Counted = (props: { asked: string; answered: string; count: "0" | "1" }) => (
  <li className="flex items-start justify-between gap-4 py-4">
    <div className="min-w-0">
      <p className="text-body-lg font-semibold">{props.asked}</p>
      <p className="text-ink-muted">{props.answered}</p>
    </div>
    <p className="shrink-0 pt-0.5 text-right whitespace-nowrap">
      {props.count === "1" ? <strong>1 message</strong> : "Not counted"}
    </p>
  </li>
);

/** On a phone the name of a line stands above its three values, so the plans stay side by side. */
function Compare() {
  const cells = "max-md:grid max-md:grid-cols-3 max-md:gap-x-3";
  return (
    <table className="mt-8 w-full table-fixed text-left max-md:block lg:mt-12">
      <thead className="max-md:block">
        <tr className={cells}>
          <td className="max-md:sr-only" />
          {planFacts.map((plan) => (
            <th key={plan.id} scope="col" className="pr-4 pb-4 align-bottom max-md:pr-0">
              <span className="block font-heading text-h2">{plan.name}</span>
              <span className="font-normal text-ink-muted">
                {priceOf(plan)}
                <span className="max-md:sr-only"> a month</span>
              </span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="max-md:block">
        {rows.map(([name, value]) => (
          <tr key={name} className={`${cells} border-t border-border-strong max-md:py-4`}>
            <th
              scope="row"
              className="pr-6 font-normal text-ink-muted max-md:col-span-3 max-md:pb-1 max-md:text-small md:py-4"
            >
              {name}
            </th>
            {planFacts.map((plan) => (
              <td
                key={plan.id}
                className="font-semibold tabular-nums md:py-4 md:pr-4 md:text-body-lg"
              >
                {value(plan)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
