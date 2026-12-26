import { limits } from "@bellreply/shared/limits";
import { planFacts } from "@bellreply/shared/plans";
import Link from "next/link";
import type { ReactNode } from "react";
import { AccountButton, afterButton, section, wide } from "../components/AccountButton";
import { byInvitation } from "../components/ByInvitation";
import { ExampleAnswer, ExampleChat, ExampleForm } from "../components/ExampleChat";
import { rowsClass } from "../components/LinkRow";
import { Question } from "../components/Question";
import { SiteData } from "../components/SiteData";
import { SiteFooter } from "../components/SiteFooter";
import { SiteHeader } from "../components/SiteHeader";
import { pageMetadata } from "../lib/site-pages";

export const metadata = pageMetadata(
  "/",
  "Website chatbot for small businesses in India – BellReply",
  "BellReply answers visitors' questions from your own website, says so when it isn't sure, and brings you enquiries. Start on the Free plan.",
);

const number = (n: number) => n.toLocaleString("en-IN");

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
              A website chatbot that answers while you're busy
            </h1>
            <p className="max-w-[46ch] text-body-lg text-ink-muted">
              It learns from your own pages, answers your visitors and brings you their enquiries.
            </p>
            <div className="flex flex-col gap-3 max-sm:w-full sm:items-start">
              <AccountButton />
              <p className="text-small text-ink-muted">{afterButton}</p>
            </div>
          </div>
          <ExampleChat />
        </section>

        <section className="bg-brand-tint py-12 lg:py-28">
          <div className={wide}>
            <div className="reveal grid gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)] lg:items-end lg:gap-24">
              <h2 className={section}>
                Someone asks at 10 at night. You're closed, so they ask somebody else.
              </h2>
              <p className="max-w-prose text-body-lg">
                With BellReply they can get an answer, or leave their number for you.
              </p>
            </div>
            <dl className="mt-8 grid gap-x-24 gap-y-6 lg:mt-20 lg:grid-cols-2 lg:gap-y-14">
              <Gain title="Visitors get answers when you can't reply">
                Your bot answers from your own pages, even when you're busy or closed.
              </Gain>
              <Gain title="Stop typing the same answer again and again">
                Teach your bot once. It learns your pages, your PDFs and the answers you type.
              </Gain>
              <Gain title="Know who is interested, and write back">
                Visitors can leave their number. You find it under Enquiries and open WhatsApp with
                one tap.
              </Gain>
              <Gain title="See what your customers want to know">
                Read the chats on your phone. The questions your bot couldn't answer are marked.
              </Gain>
            </dl>
          </div>
        </section>

        <section id="how" className={`${wide} scroll-mt-16 py-12 lg:scroll-mt-18 lg:py-28`}>
          <h2 className={`${section} reveal`}>Your bot in three steps</h2>
          <ol className="mt-8 grid gap-7 lg:mt-16 lg:grid-cols-3 lg:gap-8">
            <Step number="1" title="Type your website's address">
              Your bot reads your pages. There is nothing to write first.
            </Step>
            <Step number="2" title="Ask it what visitors ask">
              See the answers before your visitors do, and correct what is wrong.
            </Step>
            <Step number="3" title="Add one line to your website">
              Do it yourself, or send it on WhatsApp to whoever takes care of your website.
            </Step>
          </ol>
          <div className="mt-8 flex flex-col items-start lg:mt-16">
            <p className="mb-6 max-w-prose text-body-lg text-ink-muted">
              First {byInvitation ? "ask for an invitation" : "make your account"}. We write to you
              when it's your turn.
            </p>
            <AccountButton />
          </div>
        </section>

        <section className="bg-surface-sunken py-12 lg:py-28">
          <div
            className={`${wide} grid gap-8 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-center lg:gap-24`}
          >
            <div>
              <h2 className={`${section} reveal`}>What your customers could ask tonight</h2>
              <p className="mt-4 text-ink-muted">Examples. The businesses are made up.</p>
              <ul className="mt-8 divide-y divide-border-strong border-t border-border-strong lg:mt-12">
                <Example kind="Showroom" what="Shows the page it used, so visitors can check">
                  <ExampleAnswer
                    question="Can I exchange a saree?"
                    answer="Yes, within 7 days, if it isn't worn and the tag is still on."
                    source={
                      <span className="text-action-text underline">Exchange and returns</span>
                    }
                  />
                </Example>
                <Example kind="Factory or wholesale" what="Finds the price in your PDF price list">
                  <ExampleAnswer
                    question="Price of the 5 HP pump?"
                    answer="The 5 HP pump costs ₹28,500, plus GST."
                    source="Price list 2026"
                  />
                </Example>
                <Example
                  kind="Services and repairs"
                  what="Answers in Tamil and Hindi too, also in English letters, with Starter"
                >
                  <ExampleAnswer
                    question="AC service-ku evlo aagum?"
                    answer="Split AC service-ku ₹699 aagum."
                    source={<span className="text-action-text underline">Our services</span>}
                  />
                </Example>
              </ul>
            </div>
            <div className="reveal">
              <h3 className="font-heading text-h2">Hotel</h3>
              <p className="mt-1 mb-6">
                Takes a number when it can't answer. Visitors can skip that.
              </p>
              <ExampleForm />
            </div>
          </div>
        </section>

        <section id="why" className={`${wide} scroll-mt-16 py-12 lg:scroll-mt-18 lg:py-28`}>
          <h2 className={`${section} reveal`}>Why choose BellReply?</h2>
          <dl className="mt-8 divide-y divide-border-strong border-y border-border-strong lg:mt-14">
            <Reason title="You correct it in plain words">
              Type the right answer below the wrong one. Your bot usually uses it within a minute.
            </Reason>
            <Reason title="No bill you didn't expect">
              One price a month in rupees, with GST. When your messages are used up, visitors see
              your WhatsApp or email, if you added them.
            </Reason>
            <Reason title="Honest when it isn't sure">
              When it finds nothing in what you taught it, it says so, and visitors can leave their
              number.
            </Reason>
            <Reason title="It looks like your business">
              Your colour, your logo and four designs to choose from, on the Free plan too.
            </Reason>
            <Reason title="Your chats are private">
              No other business can see them. We read them only if you agreed to it in writing, and
              we never use them for adverts.
            </Reason>
          </dl>
        </section>

        <Prices />

        <section
          className={`${wide} grid gap-8 py-16 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] lg:gap-24 lg:py-28`}
        >
          <div className="reveal">
            <h2 className={section}>What is BellReply?</h2>
            <p className="mt-4 max-w-prose text-body-lg text-ink-muted">
              BellReply is a website chatbot for small businesses in India. It answers visitors from
              your pages, your PDFs and the answers you type, and starts at ₹0 a month.
            </p>
          </div>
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
            <Question under="h2" title="Can every business join now?">
              <p>
                Not yet. Clinics, schools, coaching centres and websites made with Shopify have to
                wait. Every other business with a website can{" "}
                {byInvitation ? "ask for an invitation" : "make an account"} now.
              </p>
            </Question>
            <Question under="h2" title="What if my website changes?">
              <p>
                Press Learn again, and your bot reads your pages again. You can do that once an
                hour.
              </p>
            </Question>
            <Question under="h2" title="Does it answer on WhatsApp or take bookings?">
              <p>
                No. It answers on your website, and from there visitors can open your WhatsApp. You
                take the bookings, orders and payments yourself.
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

const Gain = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="reveal flex flex-col gap-2 border-t border-border-strong pt-5 lg:pt-6">
    <dt className="font-heading text-h2 text-balance lg:text-h1">{title}</dt>
    <dd className="max-w-prose text-body-lg">{children}</dd>
  </div>
);

const Step = (props: { number: string; title: string; children: ReactNode }) => (
  <li className="reveal flex gap-5 lg:flex-col lg:gap-4">
    <span aria-hidden className="w-8 font-heading text-hero text-brand">
      {props.number}
    </span>
    <div className="flex flex-col gap-2">
      <h3 className="font-heading text-h2">{props.title}</h3>
      <p className="max-w-prose text-body-lg text-ink-muted">{props.children}</p>
    </div>
  </li>
);

const Example = (props: { kind: string; what: string; children: ReactNode }) => (
  <li className="reveal grid gap-4 py-6 lg:py-8 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:gap-8">
    <div>
      <h3 className="font-heading text-h2">{props.kind}</h3>
      <p className="mt-1">{props.what}</p>
    </div>
    {props.children}
  </li>
);

const Reason = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="reveal grid gap-1 py-5 lg:grid-cols-2 lg:gap-24 lg:py-8">
    <dt className="font-heading text-h2 lg:text-h1">{title}</dt>
    <dd className="max-w-prose text-body-lg lg:pt-1">{children}</dd>
  </div>
);

/** Only the step from Free to the first paid plan. All plans stand on /pricing. */
function Prices() {
  const [free, starter] = planFacts;
  if (!free || !starter) return null;
  return (
    <section className="bg-brand-tint py-12 lg:py-28">
      <div className={wide}>
        <div className="reveal flex flex-col gap-4">
          <h2 className={section}>Start at ₹0. Grow when it helps you.</h2>
          <p className="max-w-prose text-body-lg">
            Everybody starts on Free. Paid plans aren't open yet, so these are the prices we plan,
            with GST.
          </p>
        </div>
        <div className="reveal mt-8 grid gap-7 lg:mt-16 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] lg:gap-24">
          <div>
            <h3 className="font-heading text-h2">{free.name}</h3>
            <p className="mt-2 font-heading text-section">
              ₹{number(free.price)}{" "}
              <span className="font-body text-body font-normal tracking-normal">a month</span>
            </p>
            <p className="mt-4 text-body-lg">
              {number(free.messages)} messages a month, {number(free.pages)} pages and answers in
              English. Enough to see what your visitors ask.
            </p>
          </div>
          <div className="border-t border-border-strong pt-8 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-16">
            <h3 className="font-heading text-h2">{starter.name}</h3>
            <p className="mt-2 font-heading text-hero">
              ₹{number(starter.price)}{" "}
              <span className="font-body text-body font-normal tracking-normal">a month</span>
            </p>
            <ul className="mt-4 grid gap-x-10 gap-y-3 text-body-lg sm:grid-cols-2">
              <li>
                <b>{number(starter.messages)} messages</b> a month instead of{" "}
                {number(free.messages)}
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
          className="mt-8 inline-flex min-h-12 items-center rounded-md font-semibold text-action-text underline outline-none focus-visible:shadow-focus"
        >
          See all plans and prices
        </Link>
      </div>
    </section>
  );
}
