import type { Alert, MorningNumbers } from "@bellreply/db/functions";
import { limits } from "@bellreply/shared/limits";

export type Email = { subject: string; html: string; text: string };

// No link to Settings in either: there is nothing to turn off.
const comesOnce = "We send this email only once.";
const aboutPlan = "You get this email because you have a BellReply account.";
const ifAdded = 'if you added a WhatsApp number or email in "Your bot".';

/** "14 January", in India. Takes a day (2027-01-14) and a full time. */
const day = (date: string) =>
  new Date(date).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    timeZone: "Asia/Kolkata",
  });
const count = (messages: number) => messages.toLocaleString("en-IN");

/** The words of an email. A business's name comes from a website, so it is only ever text. */
export function writeEmail(alert: Alert, appUrl: string): Email {
  const plan = {
    button: "Open Plan and billing",
    link: `${appUrl}/app/plan`,
    footer: aboutPlan,
  };
  switch (alert.kind) {
    case "bot_live":
      return build({
        title: "Your bot is live",
        // Never an address: the button works on up to 3, and we don't know on which one it was seen.
        words: `The chat button is on your website. Visitors can now chat with the bot of ${nameOf(alert)}.`,
        button: "Open BellReply",
        link: `${appUrl}/app`,
        footer: comesOnce,
      });
    case "learn_done": {
      const pages = alert.pages === 1 ? "1 page" : `${alert.pages} pages`;
      const learned = alert.pages > 0 ? `read ${pages} of your website` : "learned what you added";
      return build({
        title: "Your bot is ready",
        words: `The bot of ${nameOf(alert)} has ${learned}. Try asking it a question.`,
        button: "Try your bot",
        link: `${appUrl}/app/bot/try`,
        footer: comesOnce,
      });
    }
    case "usage_80":
      return build({
        ...plan,
        // Not "80%": it can be more by the time the email goes out.
        title: "You're running low on messages",
        words: `Your bot has used ${count(alert.used)} of the ${count(alert.limit)} messages in your ${alert.planName} plan. You get new messages on ${day(alert.resetsOn)}. When no messages are left, your bot can't answer. Visitors then see your contact buttons, ${ifAdded}`,
      });
    case "usage_100":
      return build({
        ...plan,
        title: "This month's messages are used up",
        words: `Your bot has used all ${count(alert.limit)} messages in your ${alert.planName} plan. Visitors now see your contact buttons, ${ifAdded} Your bot answers again on ${day(alert.resetsOn)}, when you get new messages.`,
      });
    case "payment_failed":
      return build({
        ...plan,
        title: "Your payment didn't go through",
        words: `Your ${alert.planName} plan stays until ${day(alert.endsAt)}. To keep it, please update your payment before then. If not, you move to the Free plan.`,
        button: "Update payment",
      });
    case "plan_smaller":
      return build({
        ...plan,
        // Not "your plan is smaller": from Growth to Free and then up to Starter, this email comes too.
        title: "Some of your old chats will be deleted",
        words: `You're on the ${alert.planName} plan now. Chats that are older than this plan keeps will be deleted from ${day(alert.chatsGoOn)}. You can't download chats, so please copy what you need before then. Your enquiries stay.`,
      });
    case "new_enquiry": {
      // Nothing about the visitor: an email is easily forwarded, or read over somebody's shoulder.
      const more = `We send at most ${limits.leadEmails} of these emails a day, so more enquiries may be waiting.`;
      return build({
        title: "You have a new enquiry",
        words: `A visitor left their details in the chat on your website.${alert.isLast ? ` ${more}` : ""}`,
        button: "Open Enquiries",
        link: `${appUrl}/app/leads`,
        footer: aboutPlan,
      });
    }
    case "account_deleted":
      return build({
        title: "Your account will be deleted",
        words: `Your BellReply account will be deleted after ${day(alert.endsAt)}. If this wasn't you, sign in and press Keep my account.`,
        button: "Open BellReply",
        link: `${appUrl}/app`,
        footer: aboutPlan,
      });
    case "let_in":
      return build({
        title: "You can start with BellReply now",
        words: `Your place is ready. It takes a few minutes.${alert.hasWebsite ? " Your website is filled in already." : ""}`,
        button: "Start",
        link: `${appUrl}/app`,
        footer: comesOnce,
      });
  }
}

// What we get for free (docs/07): about so many answers a day for all businesses together, and so many MB.
const freeAnswers = 360;
const freeMb = 500;

/** To the operator, each morning. Only numbers. `failed`: parts of the clean-up. No numbers: they couldn't be read. */
export function writeMorningEmail(
  numbers: MorningNumbers | undefined,
  failed: number,
  { APP_ENV, APP_URL }: { APP_ENV: string; APP_URL: string },
): Email {
  const isWell =
    numbers &&
    failed + numbers.failedEmails === 0 &&
    numbers.aiAnswers < freeAnswers * 0.8 &&
    numbers.databaseMb < freeMb * 0.8;
  const lines = numbers
    ? [
        `New chats: ${count(numbers.chats)}`,
        `Answers: ${count(numbers.answers)}`,
        `The bot didn't know: ${count(numbers.notFound)}`,
        `Written by the AI, try-outs too: ${count(numbers.aiAnswers)} of about ${freeAnswers}`,
        `New enquiries: ${count(numbers.enquiries)}`,
        `Pages that failed: ${count(numbers.failedPages)}`,
        `Emails that failed: ${count(numbers.failedEmails)}`,
        `Size of the database: ${count(numbers.databaseMb)} of ${freeMb} MB`,
        `New accounts: ${count(numbers.newAccounts)}. Waiting for you: ${count(numbers.waiting)}`,
      ]
    : ["The numbers of the last 24 hours couldn't be read."];
  return build({
    title: `BellReply ${APP_ENV}: ${isWell ? "all is well" : "please look"}`,
    words: ["The last 24 hours", ...lines, `Parts of the clean-up that failed: ${failed}`].join(
      "\n",
    ),
    button: "Open BellReply",
    link: `${APP_URL}/app`,
    footer: "This email comes each morning. When it doesn't, the work of the night didn't run.",
  });
}

/** To the operator, once on such a day. The same words each time, or Resend refuses the key of that day. */
export function writeUsedUpEmail({
  APP_ENV,
  APP_URL,
}: {
  APP_ENV: string;
  APP_URL: string;
}): Email {
  return build({
    title: `BellReply ${APP_ENV}: today's free AI is used up`,
    words:
      "Until 5:30 in the morning in India, chats show only the contact buttons, and nothing new can be learned.",
    button: "Open BellReply",
    link: `${APP_URL}/app`,
    footer: "You get this email once on a day when this happens.",
  });
}

/** Signs that nobody sees can turn the words around. The two that are left join letters in Hindi and Malayalam. */
const nameOf = ({ storeName }: { storeName: string }) =>
  storeName.replace(/[^\P{Cf}\u200c\u200d]/gu, "").replace(/\s+/g, " ");

const asText = (text: string) => text.replace(/[&<>"']/g, (sign) => `&#${sign.charCodeAt(0)};`);

/** Looks like the sign-in email (packages/db/supabase/templates). Every color is named, so dark mode can't hide a word. */
function build(email: Record<"title" | "words" | "button" | "link" | "footer", string>): Email {
  const { title, words, button, link, footer } = email;
  return {
    subject: title,
    text: `${title}\n\n${words}\n\n${button}: ${link}\n\n${footer}\n`,
    html: `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${asText(title)}</title>
</head>
<body style="margin:0;background:#F5FAF9">
<div style="background:#F5FAF9;padding:32px 16px;font-family:'Nunito Sans',Arial,sans-serif;color:#0B1F1E">
  <div style="max-width:480px;margin:0 auto;background:#FFFFFF;border:1px solid #D7E5E2;border-radius:16px;padding:24px">
    <p style="margin:0 0 24px;font-size:20px;font-weight:800;color:#0F766E">BellReply</p>
    <h1 style="margin:0 0 12px;font-size:22px;line-height:30px;color:#0B1F1E">${asText(title)}</h1>
    <p style="margin:0 0 24px;font-size:16px;line-height:24px;color:#0B1F1E">${asText(words).replaceAll("\n", "<br>")}</p>
    <a href="${asText(link)}"
       style="display:inline-block;background:#0F766E;color:#FFFFFF;font-size:18px;font-weight:700;text-decoration:none;padding:16px 24px;border-radius:12px">${asText(button)}</a>
    <p style="margin:24px 0 0;font-size:14px;line-height:20px;color:#4A5D5B">${asText(footer)}</p>
  </div>
</div>
</body>
</html>
`,
  };
}
