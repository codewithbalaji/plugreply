/** The one line for the owner's website, the same on every kind. `chat` is our chat worker's address. */
export const line = (chat: string, publicKey: string) =>
  `<script src="${chat}/v1/loader.js" data-bot="${publicKey}" async></script>`;

/** What the owner sends to the person who made their website, so technical words are fine here. */
export function developerText(chat: string, publicKey: string, websites: string[]) {
  return `Hi! Please add our chat button to our website.

1. Add this line to every page, just before </body>:

${line(chat, publicKey)}

Shopify: Online Store, Themes, Edit code, theme.liquid.
WordPress: the free plugin WPCode, then Code Snippets, Header & Footer, Footer.

2. Only if the website sends a Content-Security-Policy (CSP): add ${chat} to script-src, connect-src and frame-src. If script-src works with a nonce or 'strict-dynamic', put the nonce on our line too.

3. Open the website. A round chat button shows in the corner. It works only on ${websites.join(", ")}, with or without www. For another address, please tell me first.

4. Only if something else sits in that corner, like a WhatsApp button: add data-bottom="96" to our line. Our button then sits 96 pixels higher than the bottom edge, on phones and computers. Any number from 0 to 200 works.

Thank you!`;
}
