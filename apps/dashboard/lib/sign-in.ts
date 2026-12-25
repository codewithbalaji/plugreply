import { supabase } from "./supabase";

// The address waits in this browser tab for the next screen. It never goes in a link or a log.
const key = "signin-email";
export const rememberEmail = (email: string) => sessionStorage.setItem(key, email);
export const rememberedEmail = () => sessionStorage.getItem(key);

/**
 * Supabase's code when new accounts are switched off and it doesn't know this email, for the email link and for Google.
 * So a stranger can find out whether an email is invited. Other words here wouldn't hide it: Supabase's own answer
 * says it to anyone who asks, one email for each human check.
 */
export const signUpsClosed = "signup_disabled";
export const notInvited =
  "PlugReply is by invitation for now, and this email isn't invited. If we invited another email of yours, use that one.";

/** Emails a sign-in link. Returns nothing when it worked, or what to tell the owner. */
export async function sendLink(email: string, captchaToken: string): Promise<string | undefined> {
  const { error } = await supabase().auth.signInWithOtp({ email, options: { captchaToken } });
  if (!error) return;
  if (error.code === "captcha_failed") {
    return "The safety check didn't work. Refresh the page and try again.";
  }
  if (error.code === signUpsClosed) return notInvited;
  if (error.status === 429) return "Please wait a minute before asking for another link.";
  return "We couldn't send the email. Check the address and try again.";
}
