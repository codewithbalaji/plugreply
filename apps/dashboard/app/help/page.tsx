import { buttonClass } from "@bellreply/ui/button";
import { Card } from "@bellreply/ui/card";
import { ChevronDown } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { ContactLink } from "../../components/ContactLink";
import { rowsClass } from "../../components/LinkRow";
import { Logo } from "../../components/Logo";
import { WayHome } from "../../components/WaysOut";
import { env } from "../../env";
import { feedbackLink, helpWords } from "../../lib/feedback";

export const metadata: Metadata = { title: "Help · BellReply" };

/** Open to everybody, and it loads nothing. Change an answer together with the screen that it describes. */
export default function Help() {
  const whatsapp = feedbackLink(env.NEXT_PUBLIC_FEEDBACK_WHATSAPP, helpWords);
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 p-4 py-8">
      <Link
        href="/"
        className="flex min-h-12 items-center self-start rounded-md outline-none focus-visible:shadow-focus"
      >
        <Logo />
      </Link>
      <h1 className="font-heading text-h1">Help</h1>
      <ul className={rowsClass}>
        <Question title="How do I add the chat to my website?">
          <p>
            Open <b>Your bot</b>, then <b>Add to your website</b>. There you choose who takes care
            of your website:
          </p>
          <List>
            <li>
              <b>Somebody else:</b> we write the message, and you send it on WhatsApp or by email.
            </li>
            <li>
              <b>I do it myself:</b> you copy one line and paste it into your website. The steps for
              Shopify, WordPress and other websites stand there.
            </li>
          </List>
          <p>
            Then open your website once. Home shows <b>Live</b> when the chat button is there.
          </p>
        </Question>
        <Question title="An answer is wrong">
          <p>
            Open <b>Your bot</b>, then <b>Try your bot</b>, and ask the question. Below the chat,
            tap <b>Correct this answer</b> and type the right one. In <b>Chats</b> the same button
            stands under the answers that your visitors got.
          </p>
          <p>
            Your bot learns it within a minute. Then ask again. If your website says something else,
            change it there too.
          </p>
        </Question>
        <Question title="My website has changed">
          <p>
            Your bot doesn't see that by itself. Open <b>Your bot</b>, then <b>What it knows</b>,
            and tap <b>Learn again</b>. You can do that once an hour.
          </p>
          <p>Answers that you typed and PDFs stay as they are. Change those there too.</p>
        </Question>
        <Question title={`Why does it say "I'm not sure"?`}>
          <p>
            Your bot answers from your pages, your PDFs and the answers that you typed. When it
            finds nothing there, it says so. Below, your visitors see your WhatsApp or email, if you
            added them in <b>Your bot</b>, <b>How your bot answers</b>.
          </p>
          <p>
            To help it, open the chat in <b>Chats</b> and tap <b>Add an answer</b>.
          </p>
        </Question>
        <Question title="The chat isn't on my website">
          <p>Please check:</p>
          <List>
            <li>Did you press Save on your website, and is the whole line there?</li>
            <li>
              Is your website's address right? It stands in <b>Add to your website</b>, under{" "}
              <b>Website addresses</b>. The chat works only on those.
            </li>
            <li>Does your website use a cache plugin? Then clear the cache.</li>
            <li>Open your website again, and wait a minute.</li>
          </List>
          <p>
            Google Sites, free Wix websites, and pages on Instagram or Facebook can't have the chat.
          </p>
        </Question>
        <Question title="How do I take the chat away?">
          <p>
            Take our line out of your website, in the place where it was pasted, and save. Did
            somebody else add it? Ask them.
          </p>
          <p>Your bot, your chats and your enquiries stay in your account.</p>
        </Question>
        <Question title="I can't sign in">
          <p>
            On the sign-in page, type your email and tap <b>Send me a sign-in link</b>. You need no
            password for that. The link works once, for 1 hour.
          </p>
          <p>No email? Check Spam or Promotions, and that you typed the right email.</p>
        </Question>
      </ul>
      <Card className="flex flex-col items-start gap-4">
        <h2 className="font-heading text-h3">Still stuck?</h2>
        <p>
          Write to us: <ContactLink />
        </p>
        {whatsapp && (
          <a
            href={whatsapp}
            target="_blank"
            rel="noreferrer"
            className={buttonClass({ variant: "secondary" })}
          >
            Write on WhatsApp
          </a>
        )}
      </Card>
      <div>
        <WayHome look={{ variant: "ghost" }} />
      </div>
    </main>
  );
}

/** Closed at first, so that all questions fit on a phone. The browser opens it, without our code. */
const Question = ({ title, children }: { title: string; children: ReactNode }) => (
  <li>
    <details className="group">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-lg px-4 py-3 outline-none hover:bg-surface-sunken focus-visible:shadow-focus [&::-webkit-details-marker]:hidden">
        <h2 className="min-w-0 flex-1 font-semibold">{title}</h2>
        <ChevronDown
          size={20}
          aria-hidden
          className="shrink-0 text-ink-muted group-open:rotate-180"
        />
      </summary>
      <div className="flex flex-col gap-3 px-4 pt-1 pb-4">{children}</div>
    </details>
  </li>
);

const List = ({ children }: { children: ReactNode }) => (
  <ul className="flex list-disc flex-col gap-2 pl-5">{children}</ul>
);
