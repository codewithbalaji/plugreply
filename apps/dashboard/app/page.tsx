import { planFacts } from "@bellreply/shared/plans";
import { buttonClass } from "@bellreply/ui/button";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { byInvitation } from "../components/ByInvitation";
import { ContactLink } from "../components/ContactLink";
import { ExampleChat, ExampleForm } from "../components/ExampleChat";
import { LegalLinks } from "../components/LegalLinks";
import { rowsClass } from "../components/LinkRow";
import { Logo } from "../components/Logo";
import { Question } from "../components/Question";

export const metadata: Metadata = {
  title: "Website chatbot for businesses in India · BellReply",
  description:
    "BellReply answers your website visitors' questions from your own pages, day and night, and says so when it isn't sure.",
};

const wide = "mx-auto w-full max-w-360 px-4 sm:px-8 lg:px-16";
const section = "font-heading text-section text-balance";
const number = (n: number) => n.toLocaleString("en-IN");

/** Everything here is true today. Change it together with what it describes. */
export default function Home() {
  return (
    <>
      <header className={`${wide} flex min-h-18 items-center justify-between gap-4`}>
        <Logo height={36} />
        <Link
          href="/signin"
          prefetch={false}
          className="-mr-2 inline-flex min-h-12 items-center rounded-md px-2 font-semibold text-action-text outline-none hover:underline focus-visible:shadow-focus"
        >
          Sign in
        </Link>
      </header>

      <main>
        <section
          className={`${wide} grid items-center gap-10 pt-6 pb-16 lg:min-h-[calc(100svh-72px)] lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-20 lg:py-6`}
        >
          <div className="flex flex-col items-start gap-6">
            <h1 className="min-w-0 max-w-[16ch] font-heading text-hero text-balance break-words">
              A chatbot that answers from your website
            </h1>
            <p className="max-w-prose text-body-lg text-ink-muted">
              It replies day and night, and says so when it isn't sure.
            </p>
            <div className="flex flex-col gap-3 max-sm:w-full sm:items-start">
              <AskForPlace />
              <p className="text-small text-ink-muted">
                {byInvitation
                  ? "By invitation for now."
                  : "Free to start. We let businesses in one after the other."}
              </p>
            </div>
          </div>
          <ExampleChat />
        </section>

        <section className={`${wide} py-16 lg:py-24`}>
          <h2 className={section}>Once you're in, three steps</h2>
          <ol className="mt-10 grid gap-10 lg:mt-16 lg:grid-cols-3 lg:gap-8">
            <Step number="1" title="Type your website's address">
              Your bot reads your pages. You can add PDFs and your own answers too.
            </Step>
            <Step number="2" title="Ask it what visitors ask">
              Is an answer wrong? Type the right one, and your bot learns it.
            </Step>
            <Step number="3" title="Add one line to your website">
              Do it yourself, or send it on WhatsApp to whoever takes care of your website.
            </Step>
          </ol>
        </section>

        <section
          className={`${wide} grid items-center gap-10 py-16 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-24 lg:pt-12 lg:pb-32`}
        >
          <div className="flex flex-col gap-4 lg:order-last">
            <h2 className={section}>Interested visitors can leave their number</h2>
            <p className="max-w-prose text-body-lg">
              When your bot can't answer, it can ask for a phone number or email. Visitors can
              always skip that.
            </p>
            <p className="max-w-prose text-body-lg">
              You find the details under Enquiries and the questions under Chats, also on your
              phone.
            </p>
          </div>
          <ExampleForm />
        </section>

        <section className="bg-brand-tint py-16 lg:py-28">
          <div
            className={`${wide} grid gap-8 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] lg:gap-24`}
          >
            <h2 className={section}>Four things it doesn't do</h2>
            <dl className="divide-y divide-border-strong border-y border-border-strong">
              <Limit title="Answer on WhatsApp">
                It works on your website. From there, visitors can open your WhatsApp.
              </Limit>
              <Limit title="Take bookings, orders or payments">
                It answers questions and shows how to reach you.
              </Limit>
              <Limit title="Let you write in the chat">
                You can read the chats, but you can't reply in it.
              </Limit>
              <Limit title="Notice changes on your website">
                You press Learn again, and it reads your pages anew.
              </Limit>
            </dl>
          </div>
        </section>

        <section className={`${wide} py-16 lg:py-32`}>
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between lg:gap-16">
            <h2 className={section}>What we plan to charge</h2>
            <p className="max-w-prose text-body-lg text-ink-muted">
              Paid plans aren't open yet. Everybody starts on Free.
            </p>
          </div>
          <Prices />
          <p className="mt-6 max-w-prose text-ink-muted">
            GST is included. A question and its answer are one message. When they are used up, your
            bot shows your WhatsApp or email if you added them. You never pay extra.
          </p>
        </section>

        <section
          className={`${wide} grid gap-8 pb-16 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] lg:gap-24 lg:pt-8 lg:pb-36`}
        >
          <h2 className={section}>You may be wondering</h2>
          <ul className={`${rowsClass} self-start`}>
            <Question under="h2" title="Can it be wrong?">
              <p>
                Yes. A computer (AI) writes the answers. So try it first, and correct what is wrong.
              </p>
            </Question>
            <Question under="h2" title="Does it work with my website?">
              <p>
                With WordPress, and wherever you can add your own code. Not with Google Sites or
                free Wix websites.
              </p>
            </Question>
            <Question under="h2" title="Which languages?">
              <p>
                It understands English, Hindi and Tamil. Hindi and Tamil are newer, so read a few
                answers yourself first.
              </p>
            </Question>
            <Question under="h2" title="Who reads the chats?">
              <p>
                You do, and no other business. We read them only if you agreed to it in writing.
              </p>
            </Question>
            <Question under="h2" title="Can I stop?">
              <p>At any time. Take the line off your website, and the chat is gone.</p>
            </Question>
          </ul>
        </section>
      </main>

      <footer className="bg-surface-sunken pt-16 pb-8 lg:pt-24">
        <div className={wide}>
          <div className="flex flex-col items-start gap-6 lg:flex-row lg:items-center lg:justify-between">
            <h2 className={section}>
              {byInvitation ? "Would you like an invitation?" : "Would you like a place?"}
            </h2>
            <AskForPlace />
          </div>
          <p className="mt-4 max-w-prose text-body-lg">
            For now we can't take clinics, schools, coaching centres and websites made with Shopify.
          </p>
          <p className="mt-2">
            Questions first? Write to <ContactLink />
          </p>
          <div className="mt-12 flex flex-col gap-2 border-t border-border pt-6 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-small text-ink-muted">
              BellReply is run by one person in Chennai, India.
            </p>
            <LegalLinks />
          </div>
        </div>
      </footer>
    </>
  );
}

/** While sign-up is closed, the same page says how to ask for an invitation. */
const AskForPlace = () => (
  <Link
    href="/signup"
    prefetch={false}
    className={`${buttonClass({ size: "lg" })} whitespace-nowrap max-sm:w-full`}
  >
    {byInvitation ? "Ask for an invitation" : "Ask for a place"}
  </Link>
);

const Step = (props: { number: string; title: string; children: ReactNode }) => (
  <li className="flex gap-5 lg:flex-col lg:gap-4">
    <span aria-hidden className="w-8 font-heading text-hero text-brand">
      {props.number}
    </span>
    <div className="flex flex-col gap-2">
      <h3 className="font-heading text-h2">{props.title}</h3>
      <p className="max-w-prose text-body-lg text-ink-muted">{props.children}</p>
    </div>
  </li>
);

const Limit = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="flex flex-col gap-1 py-6">
    <dt className="font-heading text-h2">{title}</dt>
    <dd className="text-body-lg">{children}</dd>
  </div>
);

const columns = ["Messages a month", "Pages it can learn", "It answers in"];

/** On a phone each plan is a block of its own, and each number has its name next to it. */
function Prices() {
  return (
    <table className="mt-10 w-full text-left max-md:block lg:mt-14">
      <thead className="text-ink-muted max-md:hidden">
        <tr>
          {["Plan", "A month", ...columns].map((name) => (
            <th key={name} scope="col" className="pr-4 pb-3 font-semibold whitespace-nowrap">
              {name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="max-md:block">
        {planFacts.map(({ id, name, price, messages, pages, onlyEnglish }) => (
          <tr
            key={id}
            className="border-t border-border-strong max-md:grid max-md:grid-cols-[1fr_auto] max-md:items-baseline max-md:gap-y-2 max-md:py-5"
          >
            <th scope="row" className="pr-4 font-heading text-h2 md:py-6">
              {name}
            </th>
            <td className="font-heading text-h1 tabular-nums md:py-6 md:pr-4">
              ₹{number(price)}
              <span className="font-body text-body font-normal text-ink-muted md:hidden">
                {" "}
                a month
              </span>
            </td>
            {[
              number(messages),
              number(pages),
              onlyEnglish ? "English" : "The visitor's language",
            ].map((value, i) => (
              <td
                key={columns[i]}
                className="text-body-lg tabular-nums max-md:col-span-2 max-md:flex max-md:justify-between max-md:gap-4 max-md:text-body md:py-6 md:pr-4"
              >
                <span className="text-ink-muted md:hidden">{columns[i]}</span>
                {value}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
