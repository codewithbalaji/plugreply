import { limits } from "@bellreply/shared/limits";
import { planFacts } from "@bellreply/shared/plans";
import Link from "next/link";
import type { ReactNode } from "react";
import { AccountButton, afterButton, section, wide } from "../components/AccountButton";
import { ExampleAnswer, ExampleChat } from "../components/ExampleChat";
import { rowsClass } from "../components/LinkRow";
import { Question } from "../components/Question";
import { SiteData } from "../components/SiteData";
import { SiteFooter } from "../components/SiteFooter";
import { SiteHeader } from "../components/SiteHeader";
import { WhoCanJoin } from "../components/WhoCanJoin";
import { number, plansAreOpen, priceOf } from "../lib/prices";
import { pageMetadata } from "../lib/site-pages";

export const metadata = pageMetadata(
  "/",
  "The best website chatbot for your money – BellReply",
  "BellReply answers visitors from your own website and brings you their enquiries. Start on the Free plan. One price a month, never an extra bill.",
);

/** Everything here is true today. Change it together with what it describes. */
export default function Home() {
  return (
    <>
      <SiteData />
      <SiteHeader />

      <main>
        <section
          className={`${wide} grid items-center gap-10 pt-6 pb-12 lg:min-h-[min(100svh-72px,900px)] lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-20 lg:py-3`}
        >
          <div className="flex flex-col items-start gap-6">
            <h1 className="min-w-0 max-w-[17ch] font-heading text-hero text-balance break-words">
              Turn website visitors into customers
            </h1>
            <p className="max-w-[46ch] text-body-lg text-ink-muted">
              The best chatbot for your website, and the best value for money. It answers from your
              own pages and brings you enquiries.
            </p>
            <div className="flex flex-col gap-3 max-sm:w-full sm:items-start">
              <AccountButton />
              <p className="text-small text-ink-muted">{afterButton}</p>
            </div>
          </div>
          <ExampleChat />
        </section>

        <section
          id="how"
          className="scroll-mt-16 border-y border-border bg-surface py-12 lg:scroll-mt-18 lg:py-24"
        >
          <div className={wide}>
            <h2 className={`${section} reveal`}>Your bot in three steps</h2>
            <ol className="mt-8 grid gap-7 lg:mt-12 lg:grid-cols-3 lg:gap-8">
              <Step number="1" title="Type your website's address">
                It reads your pages. There is nothing to write.
              </Step>
              <Step number="2" title="Ask it a few questions">
                See the answers before your visitors do.
              </Step>
              <Step number="3" title="Add one line to your website">
                Or send it to whoever takes care of your website.
              </Step>
            </ol>
          </div>
        </section>

        <section id="why" className={`${wide} scroll-mt-16 py-12 lg:scroll-mt-18 lg:py-24`}>
          <h2 className={`${section} reveal`}>Why BellReply is the best choice</h2>
          <dl className="mt-8 grid gap-7 lg:mt-12 lg:grid-cols-3 lg:gap-8">
            <Reason title="Answers in your own words">
              It learns your pages, your PDFs and the answers you type. When it isn't sure, it says
              so.
            </Reason>
            <Reason title="Enquiries you can act on">
              Visitors leave their number or email. Write back on WhatsApp with one tap.
            </Reason>
            <Reason title="It looks and sounds like you">
              Your colour, your logo and four designs. Correct an answer in plain words, and your
              bot learns it.
            </Reason>
          </dl>
        </section>

        <section className="border-y border-border bg-surface py-12 lg:py-24">
          <div
            className={`${wide} grid gap-8 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] lg:items-center lg:gap-20`}
          >
            <div className="reveal">
              <h2 className={section}>It speaks your customers' language</h2>
              <p className="mt-4 max-w-prose text-body-lg text-ink-muted">
                English on every plan. With Starter also Hindi and Tamil, even in English letters.
              </p>
            </div>
            <div className="reveal">
              <ul className="grid gap-4 md:grid-cols-2">
                <Example>
                  <ExampleAnswer
                    question="Price of the 5 HP pump?"
                    answer="The 5 HP pump costs ₹28,500, plus GST."
                    source="Price list 2026"
                  />
                </Example>
                <Example>
                  <ExampleAnswer
                    question="AC service-ku evlo aagum?"
                    answer="Split AC service-ku ₹699 aagum."
                    source={<span className="text-action-text underline">Our services</span>}
                  />
                </Example>
              </ul>
              <p className="mt-3 text-small text-ink-muted">
                Examples. The businesses are made up.
              </p>
            </div>
          </div>
        </section>

        <Prices />

        <section
          className={`${wide} grid gap-8 pb-16 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] lg:gap-20 lg:pb-24`}
        >
          <h2 className={`${section} reveal`}>Questions</h2>
          <ul className={`${rowsClass} self-start`}>
            <Question under="h2" title="Can it be wrong?">
              <p>Yes. AI writes the answers. So try it first, and correct what is wrong.</p>
            </Question>
            <Question under="h2" title="Does it work with my website?">
              <p>
                With WordPress, and wherever you can add your own code. Not with Google Sites or
                free Wix websites.
              </p>
            </Question>
            <WhoCanJoin />
            <Question under="h2" title="Can I use it outside India?">
              <p>
                Yes. The chat works on websites anywhere, and visitors can leave their email. Phone
                numbers and the WhatsApp button need an Indian mobile number today, and prices are
                in rupees.
              </p>
            </Question>
            <Question under="h2" title="Does it answer on WhatsApp or take bookings?">
              <p>
                It answers on your website, and from there visitors can open your WhatsApp. You take
                the bookings, orders and payments yourself.
              </p>
            </Question>
            <Question under="h2" title="Which languages does it answer in?">
              <p>
                English on Free. Starter and Growth also answer in Hindi and Tamil. These two are
                newer, so read a few answers yourself first.
              </p>
            </Question>
            <Question under="h2" title="Can I stop?">
              <p>At any time. Take the line off your website, and the chat is gone.</p>
            </Question>
          </ul>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}

const Step = (props: { number: string; title: string; children: ReactNode }) => (
  <li className="reveal flex gap-5 lg:flex-col lg:gap-3">
    <span aria-hidden className="w-8 shrink-0 font-heading text-section text-action-text">
      {props.number}
    </span>
    <div className="flex flex-col gap-2">
      <h3 className="font-heading text-h2">{props.title}</h3>
      <p className="max-w-prose text-body-lg text-ink-muted">{props.children}</p>
    </div>
  </li>
);

const Reason = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="reveal flex flex-col gap-2 border-t border-border-strong pt-5">
    <dt className="font-heading text-h2">{title}</dt>
    <dd className="max-w-prose text-body-lg text-ink-muted">{children}</dd>
  </div>
);

/** On the page's own colour, like in our chat window: else the bot's answer has the colour of what is behind it. */
const Example = ({ children }: { children: ReactNode }) => (
  <li className="rounded-lg border border-border bg-bg p-4">{children}</li>
);

/** Only the step from Free to the first paid plan. All plans are on /pricing. */
function Prices() {
  const [free, starter] = planFacts;
  if (!free || !starter) return null;
  const box = "flex flex-col rounded-lg border bg-surface p-6 lg:p-8";
  return (
    <section className={`${wide} py-12 lg:py-24`}>
      <div className="reveal flex flex-col gap-4">
        <h2 className={section}>The best value for money</h2>
        <p className="max-w-prose text-body-lg text-ink-muted">
          One price a month, GST included. Never an extra bill.{" "}
          {plansAreOpen()
            ? "Start on Free, and move up when you like."
            : "Paid plans aren't open yet, so these are the prices we plan."}
        </p>
      </div>
      <div className="reveal mt-8 grid gap-4 lg:mt-12 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] lg:gap-8">
        <div className={`${box} border-border-strong`}>
          <h3 className="font-heading text-h2">{free.name}</h3>
          <p className="mt-2 font-heading text-section">
            {priceOf(free)} <AMonth />
          </p>
          <p className="mt-4 text-body-lg">
            {number(free.messages)} messages a month, {number(free.pages)} pages, enquiries and all
            four designs.
          </p>
        </div>
        <div className={`${box} border-action-text`}>
          <h3 className="font-heading text-h2">{starter.name}</h3>
          <p className="mt-2 font-heading text-section">
            {priceOf(starter)} <AMonth />
          </p>
          <ul className="mt-4 grid gap-x-10 gap-y-3 text-body-lg sm:grid-cols-2">
            <li>
              <b>{number(starter.messages)} messages</b> a month instead of {number(free.messages)}
            </li>
            <li>
              <b>{number(starter.pages)} pages</b> to learn instead of {number(free.pages)}
            </li>
            <li>
              <b>Hindi and Tamil</b> besides English
            </li>
            <li>
              <b>An email</b> about new enquiries, up to {limits.leadEmails} a day
            </li>
          </ul>
        </div>
      </div>
      <Link
        href="/pricing"
        prefetch={false}
        className="mt-4 inline-flex min-h-12 items-center rounded-md font-semibold text-action-text underline outline-none focus-visible:shadow-focus"
      >
        See all plans and prices
      </Link>
    </section>
  );
}

const AMonth = () => (
  <span className="font-body text-body font-normal tracking-normal">a month</span>
);
