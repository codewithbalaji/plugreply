import { Card } from "@bellreply/ui/card";
import Link from "next/link";
import { ContactLink } from "../../components/ContactLink";
import { Logo } from "../../components/Logo";
import { ThemeSwitch } from "../../components/ThemeSwitch";
import { pageMetadata } from "../../lib/site-pages";

export const metadata = pageMetadata(
  "/bot",
  "BellReplyBot · BellReply",
  "BellReplyBot reads the pages of a website for its chatbot. What it reads, how often it visits, and how to keep it out.",
);

const example = "overflow-x-auto rounded-md border border-border bg-surface-sunken p-4 text-small";
const heading = "font-heading text-h2";

/** For website owners who find our visits in their logs. Every visit links here. */
export default function AboutBellReplyBot() {
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 p-4 py-8">
      <div className="flex items-center justify-between gap-4">
        <Link
          href="/"
          className="flex min-h-12 items-center rounded-md outline-none focus-visible:shadow-focus"
        >
          <Logo />
        </Link>
        <ThemeSwitch />
      </div>
      <h1 className="font-heading text-h1">BellReplyBot, our page reader</h1>
      <Card className="flex flex-col gap-4">
        <h2 className={heading}>What it is</h2>
        <p>
          BellReply makes chatbots for business websites. BellReplyBot reads the pages of a website,
          so that its chatbot can answer visitors' questions.
        </p>
        <h2 className={heading}>What it reads</h2>
        <p>
          Only pages that anyone can open. It doesn't sign in, fill in forms or buy anything. It
          keeps the words on the page, not the pictures.
        </p>
        <h2 className={heading}>How often it visits</h2>
        <p>
          Once when someone sets up a chatbot for the website, and again when they ask us to read it
          again. It opens at most 2 pages a second.
        </p>
      </Card>
      <Card className="flex flex-col gap-4">
        <h2 className={heading}>How to keep it out</h2>
        <p>
          Your website can have a small file called robots.txt. It tells page readers where they may
          go. We follow it. To close your whole website to us, add these two lines:
        </p>
        <pre className={example}>{"User-agent: BellReplyBot\nDisallow: /"}</pre>
        <p>To close only one part, write that part of the address:</p>
        <pre className={example}>{"User-agent: BellReplyBot\nDisallow: /private/"}</pre>
        <p>
          We look at this file each time we start to read your website. If someone made a chatbot
          for your website without asking you, please write to us.
        </p>
        <p>
          Email <ContactLink />
        </p>
      </Card>
    </main>
  );
}
