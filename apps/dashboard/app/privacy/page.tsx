import { planFacts } from "@bellreply/shared/plans";
import { Heading, LegalPage, List, Part } from "../../components/LegalPage";
import { pageMetadata } from "../../lib/site-pages";

export const metadata = pageMetadata(
  "/privacy",
  "Privacy · BellReply",
  "What BellReply keeps about visitors and businesses, why, and for how long.",
);

const days = (id: (typeof planFacts)[number]["id"]) =>
  planFacts.find((plan) => plan.id === id)?.days;

/**
 * What we keep, why and for how long, for visitors and for owners. Each line says what the code does: change them
 * together. docs/legal-sources.md says which line answers which law.
 */
export default function Privacy() {
  return (
    <LegalPage
      title="Privacy"
      intro="BellReply makes chatbots for business websites. Here you read what we keep, why, and for how long. The first part is for people who chat on a website. The second is for businesses with a BellReply account."
    >
      <Part title="If you chat on a website">
        <p>
          The business whose website you are on has put the chat there, and we run it for them. The
          business can read your chat, and it decides what it does with it.
        </p>

        <Heading>An AI writes the answers</Heading>
        <p>
          The AI runs at a company called Cloudflare. It gets your question, the last few messages
          of your chat, and what the business told us about itself. It doesn't get what you type
          into the form for your name and number. Cloudflare says that it doesn't train AI with any
          of this. The AI can be wrong, so check important details with the business.
        </p>

        <Heading>What we keep</Heading>
        <List>
          <li>Your questions and the answers, with the time.</li>
          <li>
            The address of the page where you opened the chat. We cut off what comes after a ? or #,
            because it can hold a name or an email.
          </li>
          <li>
            A random number for your browser. With it, your chat goes on when you come back within
            24 hours. It doesn't say who you are. Until you clear its data, your browser keeps this
            number too, with the number and time of your last chat, and whether you're done with the
            form. If you close a chat that opened by itself, your browser remembers that until you
            close the tab.
          </li>
          <li>
            Your name, phone number and email, only if you type them into the form and press "Send
            my details". We also keep the sentence you agreed to, and the time. You can always skip
            the form.
          </li>
        </List>
        <Heading>What we use it for</Heading>
        <List>
          <li>To answer you, and to go on with your chat when you come back.</li>
          <li>So that the business can contact you, if you send the form.</li>
          <li>To stop spam.</li>
          <li>To find and repair wrong answers. More about that below.</li>
        </List>
        <p>
          We don't save your internet address with your chat. Cloudflare sees it when it carries the
          chat to you, and we use it for about a minute to stop spam.
        </p>
        <p>
          We don't sell any of this, and we don't use it for adverts. We don't follow you on other
          websites.
        </p>

        <Heading>When we read chats</Heading>
        <p>
          We look for wrong and missing answers, so that we can repair them. We only read the chats
          of businesses that agreed to it in writing. We don't open the forms with names and numbers
          for this.
        </p>
        <p>
          <b>
            If you type your phone number, or anything else about yourself, into the chat itself, we
            can see it.
          </b>{" "}
          The business and the AI get it too. So please don't write passwords, card numbers or
          anything about your health there.
        </p>
        <p>
          Sometimes we use a question to test our chatbot again later. Then we leave out names,
          numbers and everything else that shows who asked.
        </p>

        <Heading>How long we keep it</Heading>
        <List>
          <li>
            <b>Chats:</b> {days("free")}, {days("starter")} or {days("growth")} days after the last
            message. It depends on the plan of the business: {days("free")} days on Free,{" "}
            {days("starter")} on Starter, {days("growth")} on Growth. We delete old chats each
            night.
          </li>
          <li>
            <b>After a business takes a smaller plan:</b> its old chats stay for at least 30 more
            days, counted from the day we tell the business.
          </li>
          <li>
            <b>Chats without a question and without your details:</b> 2 days.
          </li>
          <li>
            <b>Your name, phone number and email from the form:</b> until the business deletes them.
            They stay when the chat is deleted.
          </li>
          <li>
            <b>Backups:</b> what is deleted can stay in our locked backups for up to 14 more days.
          </li>
        </List>

        <Heading>See, correct or delete what you wrote</Heading>
        <p>
          You can ask to see what is kept about you, to correct it, or to delete it. You can also
          take back your yes to being contacted.
        </p>
        <p>
          Ask the business first. It can see your chat and your details, and delete both. You can
          also write to us. We pass it on to the business and help with it, and you get an answer
          within 30 days.
        </p>
        <p>
          A chat has no name on it. So tell us which website it was, on which day, and what you
          asked. Otherwise we can't find it.
        </p>

        <Heading>If you are under 18</Heading>
        <p>
          The chat is meant for adults. But it doesn't ask how old you are, so we don't know if you
          are a child. If you are under 18, please let a parent chat for you, and don't type your
          name, phone number or email.
        </p>
        <p>Has a child done that already? Then a parent can ask the business or us to delete it.</p>
      </Part>

      <Part title="If you have a BellReply account">
        <Heading>What we keep about you</Heading>
        <List>
          <li>
            Your email. If you sign in with Google, also the name and picture that Google gives us.
          </li>
          <li>
            If your account has a password: only a scrambled form of it, at Supabase and in our
            locked backups. Nobody can read your password from that, not even us.
          </li>
          <li>
            Your answers on the welcome page: your website, the kind of your business, and how you
            heard of us.
          </li>
          <li>
            Each yes to the Terms and to our news, and each time you take one back, with its words
            and the time. Also your WhatsApp number, if you gave it to us for news.
          </li>
          <li>
            Each sign-in: the time, your internet address, and the kind of browser. Your browser
            keeps what it needs so that you stay signed in, and small notes for our screens, like a
            hint that you closed. Nothing for adverts.
          </li>
          <li>
            Your plan, how many messages are used, which emails we sent you, and first times, like
            the day your bot went live.
          </li>
          <li>
            If you open the page to pay for a plan: your customer number at Dodo Payments, and the
            state and dates of your plan there. No card, bank or UPI details. Paying isn't open yet.
          </li>
          <li>
            Your word that you may use a website for your bot: which website, who said so, and when.
          </li>
        </List>

        <Heading>What we keep for your bot</Heading>
        <List>
          <li>
            The text of your website's pages and of your PDFs, your own answers, your logo and your
            settings. Cloudflare's AI reads the text, so that the bot can find the right part.
          </li>
          <li>
            A PDF file only until your bot has learned it. After that we keep only its text. When
            reading it goes wrong, the file can stay until you try again or remove it.
          </li>
          <li>
            The WhatsApp number and email that you enter for visitors. Your visitors can see both.
          </li>
          <li>Your visitors' chats and enquiries, as the first part of this page says.</li>
          <li>
            What you ask when you try your bot yourself. We delete it after as many days as your
            visitors' chats. You don't see it in Chats.
          </li>
        </List>
        <p>Your bot can tell every visitor what it has learned. So don't teach it any secrets.</p>
        <p>
          We use all this to sign you in, to run your bot, to count your messages, to send you
          emails about your bot and your account, and to see how well BellReply works. We use your
          answers to decide when you can start, to fill in your setup, and to see which businesses
          come to us and from where. We send you news and offers only if you said yes. You can stop
          them in Settings. For nothing else.
        </p>

        <Heading>How long we keep it</Heading>
        <List>
          <li>
            <b>Your account and your bot:</b> as long as you have your account.
          </li>
          <li>
            <b>If you never open the link in our first email:</b> 7 days.
          </li>
          <li>
            <b>While you wait for your place:</b> 90 days at most. We let businesses in one after
            the other.
          </li>
          <li>
            <b>Your WhatsApp number for news:</b> until you take your yes back.
          </li>
          <li>
            <b>Backups:</b> what is deleted can stay in our locked backups for up to 14 more days.
          </li>
        </List>
        <p>
          You can remove pages, PDFs, answers, chats and enquiries yourself. A chat can be deleted
          when it has been quiet for 24 hours.
        </p>
        <p>
          There is no button yet to delete a bot or your whole account. Write to us from your
          sign-in email, and we do it by hand within 30 days. A copy of your logo can stay for up to
          a year at Cloudflare and in your visitors' browsers, because that is how pictures load
          fast.
        </p>

        <Heading>What you can ask us</Heading>
        <p>
          You can ask what we keep about you, and have it corrected or deleted. You can also name
          somebody who may ask for you when you can't any more. You can take back your yes to news
          in Settings. For everything else, write to us from your sign-in email. You get an answer
          within 30 days.
        </p>
      </Part>

      <Part title="Companies that help us">
        <p>We can't run BellReply alone. These companies handle some of the data for us:</p>
        <List>
          <li>
            <b>Cloudflare</b> runs BellReply, the chat and the AI. It also checks that you are a
            person and not a program, when you chat or sign in. For that it looks at your internet
            address and your browser.
          </li>
          <li>
            <b>Supabase</b> keeps our database and files in Mumbai, India, and handles sign-in.
          </li>
          <li>
            <b>Resend</b> sends our emails to owners.
          </li>
          <li>
            <b>GitHub</b> makes a backup for us each night and keeps it for 14 days. It is locked,
            and only we have the key.
          </li>
          <li>
            <b>Google</b>, if an owner signs in with Google, and when you send us an email: our
            mailbox is at Google.
          </li>
          <li>
            <b>Dodo Payments</b>, only if an owner opens the page to pay for a plan. That isn't open
            yet. Dodo gets the owner's email and name. Card and UPI details go straight to Dodo,
            never to us.
          </li>
          <li>
            <b>Have I Been Pwned</b> keeps a list of stolen passwords. When you choose a password
            for BellReply, your browser asks it if yours is on the list. It gets your internet
            address and 5 letters of a scrambled form, never the password or your email.
          </li>
          <li>
            <b>WhatsApp</b>, only if you press a WhatsApp button. Then WhatsApp's own rules count.
          </li>
        </List>
        <p>
          Some of them also work with computers outside India. So your data can leave India, for
          example when the AI reads a question. If you are in another country, your data goes to
          India, and can go to other countries too.
        </p>
        <p>
          These companies can keep records of their own for some time, for example of the emails we
          sent. And when the law orders us to hand something over, we have to do it.
        </p>
        <p>
          Our own technical notes stay for up to 7 days. They have no messages, names, phone
          numbers, emails or internet addresses in them.
        </p>
      </Part>

      <Part title="How we protect it">
        <p>
          Everything travels locked between your phone and us. Each business can see only its own
          chats and enquiries.
        </p>
        <p>
          If data ever gets into the wrong hands, we tell the businesses it belongs to as soon as we
          can, and at the latest 72 hours after we notice. We also tell the government offices that
          the law names.
        </p>
      </Part>

      <Part title="If you are not happy with our answer">
        <p>
          Write to us first. The address is below. You can always go to a court or an office that
          the law gives you.
        </p>
        <p>
          India is also setting up a Data Protection Board. By law it can look into complaints about
          personal data from May 2027, when we didn't solve them.
        </p>
      </Part>
    </LegalPage>
  );
}
