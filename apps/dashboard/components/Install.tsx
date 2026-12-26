import { Button, buttonClass } from "@bellreply/ui/button";
import { Card } from "@bellreply/ui/card";
import { Radio } from "@bellreply/ui/radio";
import { Tabs } from "@bellreply/ui/tabs";
import { usePathname } from "next/navigation";
import { type ReactNode, useRef, useState } from "react";
import { env } from "../env";
import { developerText, line } from "../lib/developer-text";
import { Addresses } from "./Addresses";
import { LearningCard, takesButton, useLearning } from "./Learning";
import { type Live, LiveCard } from "./Live";
import { useOwner } from "./Owner";

/** Who puts the line into the website. It comes first, because many owners never touch it themselves. */
const people = [
  { id: "other", name: "Somebody else", about: "We write the message, you send it." },
  {
    id: "owner",
    name: "I do it myself",
    about: "You copy one line and paste it into your website.",
  },
] as const;
export type Person = (typeof people)[number]["id"];

type Kind = "shopify" | "wordpress" | "other";
const kinds: { id: Kind; name: string }[] = [
  { id: "shopify", name: "Shopify" },
  { id: "wordpress", name: "WordPress" },
  { id: "other", name: "Other" },
];

const steps: Record<Kind, ReactNode[]> = {
  shopify: [
    <>
      In Shopify, open <b>Online Store</b>, then <b>Themes</b>. In the Shopify app on a phone:{" "}
      <b>More</b>, <b>Online Store</b>, <b>Manage all themes</b>.
    </>,
    <>
      Next to your theme, press the three dots, then <b>Edit code</b>.
    </>,
    <>
      Open the file <b>theme.liquid</b>. It is in the folder <b>layout</b>.
    </>,
    <>
      Go to the end of the file and find <b>{"</body>"}</b>. Paste the line just above it.
    </>,
    <>
      Press <b>Save</b>.
    </>,
  ],
  wordpress: [
    <>
      In WordPress, open <b>Plugins</b>, then <b>Add Plugin</b>.
    </>,
    <>
      Search for <b>WPCode</b>. Press <b>Install Now</b>, then <b>Activate</b>. The free one is
      enough.
    </>,
    <>
      In the menu, open <b>Code Snippets</b>, then <b>Header & Footer</b>.
    </>,
    <>
      Paste the line into the box named <b>Footer</b>.
    </>,
    <>
      Press <b>Save Changes</b>.
    </>,
  ],
  other: [
    <>
      In your website's settings, find the place for your own code. It is often called{" "}
      <b>Custom code</b> or <b>Footer</b>.
    </>,
    <>
      Paste the line there. If you can choose, put it at the end of the page, just above{" "}
      <b>{"</body>"}</b>.
    </>,
    <>Choose all pages, if it asks.</>,
    <>Save, and publish your website.</>,
  ],
};

const notes: Record<Kind, ReactNode> = {
  shopify:
    "A paid theme must be bought before you can change its code. The button doesn't show on Shopify's payment pages.",
  wordpress:
    "Can't change the box? Ask the person who manages your website. Is your website on WordPress.com? Then it only works on a plan that lets you add plugins.",
  other: (
    <>
      <p className="font-semibold">Where it works, and where it doesn't</p>
      <ul className="mt-1 flex list-disc flex-col gap-1 pl-5">
        <li>Wix: only with your own web address. Look in Settings, then Custom code.</li>
        <li>Squarespace: only on the plans Core, Plus and Advanced, and some old plans.</li>
        <li>Webflow, GoDaddy and others: yes, if your website lets you add your own code.</li>
        <li>Google Sites and free Wix websites: no.</li>
        <li>
          Instagram, Facebook, Google Maps and Linktree: no. It has to be a website of your own.
        </li>
        <li>
          A website with strict safety rules: your developer has to allow our address first. The
          steps we write for your developer say how.
        </li>
      </ul>
    </>
  ),
};

/**
 * Who takes care of the website, then the message for that person, or the line to copy with the steps. And if the button
 * was seen. In setup and under Your bot.
 */
export function Install({ live, onPerson }: { live: Live; onPerson?: (person: Person) => void }) {
  const { bot } = useOwner();
  const learning = useLearning();
  const inSetup = usePathname().startsWith("/app/setup/");
  const [person, setPerson] = useState<Person>();
  const [kind, setKind] = useState<Kind>("shopify");
  const [copies, setCopies] = useState(0);
  const [said, setSaid] = useState("");
  const code = useRef<HTMLElement>(null);
  const publicKey = bot?.public_key ?? "";
  const chat = env.NEXT_PUBLIC_CHAT_URL;
  const websites = live.data?.websites;

  async function copy() {
    setCopies((n) => n + 1);
    try {
      await navigator.clipboard.writeText(line(chat, publicKey));
      setSaid("Copied. Now paste it into your website.");
    } catch {
      if (code.current) getSelection()?.selectAllChildren(code.current);
      setSaid("We couldn't copy it. The line is selected now, so you can copy it yourself.");
    }
  }

  const addresses = websites && <Addresses websites={websites} changed={live.again} />;
  // The card says why, and lets the owner change the address. That can need room in the list.
  if (!takesButton(learning)) {
    return (
      <>
        <LearningCard learning={learning} />
        {addresses}
      </>
    );
  }

  const text = developerText(chat, publicKey, websites ?? []);
  const subject = encodeURIComponent("Please add our chat button");
  const body = encodeURIComponent(text.replace(/\n/g, "\r\n")); // what emails want
  // Not in setup for an owner who sends the message: "We haven't seen your button yet" would only worry them there.
  const showsLive = !inSetup || person === "owner" || live.failed || !!live.data?.seenAt;
  return (
    <>
      <Card>
        <fieldset className="min-w-0">
          <legend>
            <h2 className="mb-2 font-heading text-h3">Who takes care of your website?</h2>
          </legend>
          {people.map(({ id, name, about }) => (
            <Radio
              key={id}
              name="person"
              about={about}
              checked={person === id}
              onChange={() => {
                setPerson(id);
                onPerson?.(id);
              }}
            >
              {name}
            </Radio>
          ))}
        </fieldset>
      </Card>

      {person === "other" && websites && (
        <Card className="flex flex-col items-start gap-4">
          <h2 className="font-heading text-h3">Send them the steps</h2>
          <p>The message is ready. You send it from your own WhatsApp or email.</p>
          <div className="flex flex-wrap gap-3">
            <a
              href={`https://wa.me/?text=${encodeURIComponent(text)}`}
              target="_blank"
              rel="noreferrer"
              className={buttonClass()}
            >
              Send on WhatsApp
            </a>
            <a
              href={`mailto:?subject=${subject}&body=${body}`}
              className={buttonClass({ variant: "secondary" })}
            >
              Send by email
            </a>
          </div>
          <p className="text-small text-ink-muted">
            Once they have added it and somebody has opened your website, Home shows “Live”.
          </p>
        </Card>
      )}

      {person === "owner" && (
        <>
          <Card className="flex flex-col items-start gap-4">
            <h2 className="font-heading text-h3">1. Copy this line</h2>
            <code
              ref={code}
              className="w-full select-all rounded-md bg-surface-sunken p-3.5 text-small break-all"
            >
              {line(chat, publicKey)}
            </code>
            <Button onClick={copy}>Copy the line</Button>
            <p role="status" className="text-small">
              {said}
            </p>
          </Card>

          <Card className="flex flex-col gap-4">
            <h2 className="font-heading text-h3">2. Paste it into your website</h2>
            <Tabs label="Kind of website" tabs={kinds} open={kind} onOpen={setKind}>
              <ol className="flex list-decimal flex-col gap-3 pl-6">
                {steps[kind].map((step, at) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: the steps never move
                  <li key={at}>{step}</li>
                ))}
              </ol>
              <div className="mt-5 text-small text-ink-muted">{notes[kind]}</div>
            </Tabs>
          </Card>
        </>
      )}

      {/* Here and not at the top: on a phone it has to be near the step before it. */}
      {showsLive && <LiveCard live={live} copies={copies} />}

      {/* In setup only once it is known who does it: the first screen has one question. */}
      {(person || !inSetup) && addresses}
    </>
  );
}
