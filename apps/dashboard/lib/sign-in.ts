import { supabase } from "./supabase";

/** What the link in the email is for. */
export type LinkFor = "signin" | "signup" | "password";

// The address waits in this browser tab for the next screen. It never goes in a link or a log.
const key = "signin-email";
const linkKey = "signin-link";
export function rememberEmail(email: string, link: LinkFor) {
  sessionStorage.setItem(key, email);
  sessionStorage.setItem(linkKey, link);
}
export const rememberedEmail = () => sessionStorage.getItem(key);
export const rememberedLink = () => (sessionStorage.getItem(linkKey) ?? "signin") as LinkFor;

/**
 * Supabase's code when new accounts are switched off and it doesn't know this email, for the email link and for Google.
 * So a stranger can find out whether an email is invited. Other words here wouldn't hide it: Supabase's own answer
 * says it to anyone who asks, one email for each human check.
 */
export const signUpsClosed = "signup_disabled";
export const notInvited =
  "BellReply is by invitation for now, and this email isn't invited. If we invited another email of yours, use that one.";

export const checkMissing = "Quick safety check. If you see a box, tick it and try again.";
export const checkFailed = "The safety check didn't work. Refresh the page and try again.";

/**
 * Signs in with a password. Returns nothing when it worked, or what to tell the owner.
 * Supabase answers the same for an unknown email, an account without a password and a wrong password. So do we.
 */
export async function signInWithPassword(
  email: string,
  password: string,
  captchaToken: string,
): Promise<string | undefined> {
  const { error } = await supabase().auth.signInWithPassword({
    email,
    password,
    options: { captchaToken },
  });
  if (!error) return;
  if (error.code === "invalid_credentials") {
    return "The email or password is wrong. Try again, or get a sign-in link below.";
  }
  if (error.code === "captcha_failed") return checkFailed;
  if (error.status === 429) return "Too many tries. Wait 5 minutes, then try again.";
  return "We couldn't sign you in. Try again, or get a sign-in link below.";
}

/** Opens Google. Returns what to tell the owner when that didn't work: else the browser is on its way. */
export async function openGoogle(): Promise<string | undefined> {
  const { error } = await supabase().auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${location.origin}/auth/callback` },
  });
  if (error) return "We couldn't open Google. Try again, or use your email.";
}

/**
 * Emails a link that signs in. For a new email it also makes the account, when Supabase lets new ones in: so it is the
 * link for signing up too, and Supabase answers the same for both. Returns nothing when it worked, or what to tell the
 * owner.
 */
export async function sendLink(email: string, captchaToken: string): Promise<string | undefined> {
  const { error } = await supabase().auth.signInWithOtp({ email, options: { captchaToken } });
  if (!error) return;
  if (error.code === "captcha_failed") return checkFailed;
  if (error.code === signUpsClosed) return notInvited;
  if (error.status === 429) return "Please wait a minute before asking for another link.";
  return "We couldn't send the email. Check the address and try again.";
}

/**
 * Emails a link for choosing a password, the first one or a new one. Returns nothing when it worked, or what to tell the
 * owner. For an email without an account Supabase sends nothing and says that all is well. Only an email with one can be
 * asked too often: so unless it is the owner's own (`isMine`), that counts as sent. Mostly a link did go out a moment ago.
 * But when all emails of the hour are used up, none did, and the owner has to press "Send again" later.
 */
export async function sendPasswordLink(
  email: string,
  captchaToken: string,
  isMine = false,
): Promise<string | undefined> {
  // Our own text for this email doesn't use `redirectTo`. Supabase's standard text does, where ours isn't set yet: then
  // the link comes back through the page that Google uses too (FinishGoogle).
  const { error } = await supabase().auth.resetPasswordForEmail(email, {
    captchaToken,
    redirectTo: `${location.origin}/auth/callback?to=password`,
  });
  if (!error) return;
  if (error.code === "captcha_failed") return checkFailed;
  if (error.code === "over_email_send_rate_limit" && !isMine) return;
  if (error.status === 429) return "Please wait a minute before asking for another link.";
  return "We couldn't send the email. Try again in a few minutes.";
}
