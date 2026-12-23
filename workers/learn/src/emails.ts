import type { Alert } from "@plugreply/db/functions";
import { websiteHost } from "@plugreply/shared/website";

export type Email = { subject: string; html: string; text: string };

/** The words of an email. A business's name comes from a website, so it is only ever text. */
export function writeEmail(alert: Alert, appUrl: string): Email {
  // Signs that nobody sees can turn the words around. The two that are left join letters in Hindi and Malayalam.
  const name = alert.storeName.replace(/[^\P{Cf}\u200c\u200d]/gu, "").replace(/\s+/g, " ");
  if (alert.kind === "bot_live") {
    const host = websiteHost(alert.websiteUrl)?.replace(/^www\./, "");
    return build({
      title: "Your bot is live",
      words: `The chat button is on ${host ?? "your website"}. Visitors can now chat with the bot of ${name}.`,
      button: "Open PlugReply",
      link: `${appUrl}/app`,
    });
  }
  const pages = alert.pages === 1 ? "1 page" : `${alert.pages} pages`;
  const learned = alert.pages > 0 ? `read ${pages} of your website` : "learned what you added";
  return build({
    title: "Your bot is ready",
    // When the owner can try the bot (pull request G of phase 3): "Try asking it a question.", with that screen's link.
    words: `The bot of ${name} has ${learned}. See what it knows, and add answers of your own.`,
    button: "See what it knows",
    link: `${appUrl}/app/bot/knows`,
  });
}

// No link to Settings: there is nothing to turn off, because each of these comes once.
const footer = "We send this email only once.";

const asText = (text: string) => text.replace(/[&<>"']/g, (sign) => `&#${sign.charCodeAt(0)};`);

/** Looks like the sign-in email (packages/db/supabase/templates). Every color is named, so dark mode can't hide a word. */
function build(email: { title: string; words: string; button: string; link: string }): Email {
  const { title, words, button, link } = email;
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
    <p style="margin:0 0 24px;font-size:20px;font-weight:800;color:#0F766E">PlugReply</p>
    <h1 style="margin:0 0 12px;font-size:22px;line-height:30px;color:#0B1F1E">${asText(title)}</h1>
    <p style="margin:0 0 24px;font-size:16px;line-height:24px;color:#0B1F1E">${asText(words)}</p>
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
