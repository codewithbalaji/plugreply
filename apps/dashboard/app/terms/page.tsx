import type { Metadata } from "next";
import { LegalPage, List, Part } from "../../components/LegalPage";

export const metadata: Metadata = { title: "Terms · PlugReply" };

/** The rules for owners in the beta, and what a visitor may expect. LEGAL-GAP marks what a lawyer has to fill in. */
export default function Terms() {
  return (
    <LegalPage
      title="Terms"
      intro="These are the rules for using PlugReply. Most of them are for businesses with an account. If you only chat on a website, read the first part."
    >
      <Part title="If you chat on a website">
        <List>
          <li>
            An AI writes the answers, and it can be wrong. Check important details, like prices.
          </li>
          <li>
            The business is there for its products, orders and promises. We only run the chat.
          </li>
          <li>
            Please don't try to break the chat, and don't use it for spam or to insult people.
          </li>
        </List>
      </Part>

      <Part title="PlugReply is a test">
        <List>
          <li>
            Things can change, stop working for a while, or go wrong. Keep your phone number and
            email on your website too.
          </li>
          <li>
            We make a backup each night. In the worst case, what came in since the last one is lost.
            Download your enquiries now and then.
          </li>
          <li>
            Beta businesses pay nothing until the day we agreed on. After that day your plan becomes
            Free. You only pay if you buy a plan yourself.
          </li>
        </List>
      </Part>

      <Part title="Your account">
        <List>
          <li>You are 18 or older, and you may speak for your business.</li>
          <li>Keep your email safe. Whoever can open it can sign in to your account.</li>
          <li>
            Each plan has limits, for example for messages in a month. When they are used up, the
            bot stops answering until new ones come. Visitors then see your WhatsApp and email
            buttons, if you filled them in.
          </li>
        </List>
      </Part>

      <Part title="What you teach your bot">
        <List>
          <li>Use only a website that is yours, or that you are allowed to use for your bot.</li>
          <li>What you add stays yours. We use it to run your bot, and for no other business.</li>
          <li>
            Your bot can tell every visitor what it has learned. Don't add secrets, or private
            things about other people.
          </li>
          <li>Don't use PlugReply for anything that is against the law or that tricks people.</li>
        </List>
      </Part>

      <Part title="What your bot says">
        <List>
          <li>
            An AI writes the answers from what you taught it. It can still be wrong or leave
            something out.
          </li>
          <li>
            Try your bot before you put it on your website. Look at your chats, and add an answer
            where one was wrong or missing.
          </li>
          <li>Don't let it be the only way to get help with health, money or an emergency.</li>
          <li>
            If your bot tells people something harmful or false, we may pause it at once. Then we
            tell you.
          </li>
        </List>
      </Part>

      <Part title="Your visitors' data">
        <List>
          <li>
            Chats and enquiries belong to your business. We keep them for you, and use them to run
            the chat and to make its answers better.
          </li>
          <li>
            Use a visitor's name, phone number and email only to answer their question. That is what
            they agreed to.
          </li>
          <li>
            When a visitor asks you to delete their chat or details, do it. If you need help, write
            to us.
          </li>
          <li>
            Say on your own website's privacy page that you have a chat, that an AI answers, and
            that PlugReply runs it.
          </li>
          <li>
            We read your chats during the beta only if you said yes in writing. You can take that
            yes back. Write to us.
          </li>
        </List>
      </Part>

      <Part title="When you want to stop">
        <List>
          <li>
            Take our line off your website, and the chat is gone. You don't have to give a reason.
          </li>
          <li>Write to us, and we delete your bot or your account by hand within 30 days.</li>
          <li>We may close an account that breaks these rules. We tell you why.</li>
        </List>
        {/* LEGAL-GAP: what we answer for when something goes wrong and up to how much, which law and which court count,
            and the short agreement about handling data for a business that docs/05 asks for. Only a lawyer can write
            these. */}
      </Part>
    </LegalPage>
  );
}
