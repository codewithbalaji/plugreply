import { supabase } from "./supabase";

// The address waits in this browser tab for the next screen. It never goes in a link or a log.
const key = "signin-email";
export const rememberEmail = (email: string) => sessionStorage.setItem(key, email);
export const rememberedEmail = () => sessionStorage.getItem(key);

/** Emails a sign-in link. Returns nothing when it worked, or what to tell the owner. */
export async function sendLink(email: string, captchaToken: string): Promise<string | undefined> {
  const { error } = await supabase().auth.signInWithOtp({ email, options: { captchaToken } });
  if (!error) return;
  if (error.code === "captcha_failed") {
    return "We couldn't check that you're a person. Refresh the page and try again.";
  }
  if (error.status === 429) return "Please wait a minute before asking for another link.";
  return "We couldn't send the email. Check the address and try again.";
}
