import type { Metadata } from "next";
import { LegalPage, List, Part } from "../../components/LegalPage";

export const metadata: Metadata = { title: "Terms · PlugReply" };

/** The rules for owners in the beta, and what a visitor may expect. The law behind them: docs/legal-sources.md. */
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
          <li>Nothing on this page takes away a right that the law gives you.</li>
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
            Download your enquiries now and then, and keep your logo: picture files aren't in the
            backup.
          </li>
          <li>
            Beta businesses pay nothing until the day we agreed on. After that day your plan becomes
            Free. You only pay if you buy a plan yourself.
          </li>
        </List>
      </Part>

      <Part title="Your account">
        <List>
          <li>
            You agree to these rules when you tick the box on the welcome page. We save the day and
            the version.
          </li>
          <li>
            An account doesn't give you a bot at once. We let businesses in one after the other, and
            we can say no.
          </li>
          <li>You are 18 or older, and you may speak for your business.</li>
          <li>
            Keep your email and your password safe. Whoever has one of them can sign in to your
            account.
          </li>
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
          <li>
            The same goes for PDFs, pictures and texts. You need the right to use them, and to give
            them to us.
          </li>
          <li>
            What you add stays yours. You allow us to save it, to cut it into parts and to let the
            AI read it, only to run your bot, and only until it is deleted. We use it for no other
            business.
          </li>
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
            During the beta, don't put the chat on a website for people under 18, like a school or a
            coaching centre, or on the website of a clinic. The chat doesn't ask for the age, and it
            can't ask a parent.
          </li>
          <li>
            If your bot tells people something harmful or false, we may pause it at once. Then we
            tell you.
          </li>
        </List>
      </Part>

      <Part title="Your visitors' data">
        <List>
          <li>
            Chats and enquiries belong to your business. You decide what happens with them, and you
            answer for that to your visitors. For the chat, the law calls you the data fiduciary,
            and us the data processor.
          </li>
          <li>
            Tell your visitors about the chat, on your own website's privacy page. You can write:
            "An AI answers in our chat. PlugReply runs it for us and saves what you write." Add a
            link to our Privacy page.
          </li>
          <li>
            Use a visitor's name, phone number and email only to answer their question. That is what
            they agreed to.
          </li>
          <li>
            When a visitor asks you to see, correct or delete their chat or details, do it. If you
            need help, write to us.
          </li>
        </List>
      </Part>

      <Part title="What we do with your visitors' data">
        <List>
          <li>
            We use it only to run the chat for you, the way these rules say or you write to us. We
            don't sell it.
          </li>
          <li>
            We read your chats during the beta only if you said yes in writing. We do it to make the
            answers better, and we may keep a question for our tests, without anything that shows
            who asked. You can take that yes back. Write to us.
          </li>
          <li>We keep it safe. Only you and we can open it, and the companies that help us.</li>
          <li>
            Those companies are on our Privacy page. You allow us to work with them. When a new one
            comes, we write it there.
          </li>
          <li>
            If data gets into the wrong hands, we tell you as soon as we can, and at the latest 72
            hours after we notice. We say what we know, so that you can tell your visitors and the
            government offices.
          </li>
          <li>
            When you leave, we delete it within 30 days. It can stay in our locked backups for up to
            14 more days.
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
          <li>
            If we end PlugReply, we write to you at least 30 days before. Then you have time to
            download your enquiries.
          </li>
        </List>
      </Part>

      <Part title="If something goes wrong">
        <List>
          <li>
            We run PlugReply with care. But it is a free test, run by one person. We can't promise
            that it always works, or that every answer is right.
          </li>
          <li>Did we make a mistake that costs your business money? Tell us.</li>
          <li>We don't pay for sales or profit that you missed.</li>
          <li>
            That doesn't count when we do harm on purpose or are very careless, and nowhere where
            the law doesn't allow it.
          </li>
          <li>
            It is only between your business and us. It takes nothing away from your visitors.
          </li>
          <li>
            You answer for what you teach your bot, and for your own products, orders and promises.
          </li>
        </List>
      </Part>

      <Part title="Law and courts">
        <List>
          <li>The law of India counts for these rules.</li>
          <li>If we don't agree on something, write to us first. We try to solve it in 30 days.</li>
          <li>
            If that doesn't help, the courts in Chennai decide. If the law also lets you go to
            another court or office, you still can.
          </li>
          <li>
            When we change a rule that matters for your business, we write to you before it counts.
          </li>
        </List>
      </Part>
    </LegalPage>
  );
}
