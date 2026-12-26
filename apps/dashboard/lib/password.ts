import { newPassword } from "@bellreply/shared/schemas/password";
import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { supabase } from "./supabase";

/**
 * Is this password on the public list of stolen ones, https://haveibeenpwned.com/API/v3#PwnedPasswords? Only the first 5
 * letters of its scrambled form leave the browser. The answer has hundreds of passwords that start the same, and with
 * Add-Padding its size says nothing either. When the list doesn't answer, the owner goes on without it.
 */
export async function isStolen(password: string): Promise<boolean> {
  try {
    const print = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(password));
    const scrambled = [...new Uint8Array(print)]
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase();
    const answer = await fetch(
      `https://api.pwnedpasswords.com/range/${scrambled.slice(0, 5)}`, // the security header allows it
      {
        headers: { "Add-Padding": "true" },
        credentials: "omit",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(4000),
      },
    );
    if (!answer.ok) return false;
    return (await answer.text()).split("\n").some((line) => {
      const [rest, times] = line.split(":");
      return rest === scrambled.slice(5) && Number(times) > 0; // 0: made up, for the size
    });
  } catch {
    return false;
  }
}

/** Saves a new password for the signed-in owner, and Supabase signs out all other devices. Returns what is wrong, if anything. */
export async function savePassword(password: string): Promise<string | undefined> {
  const wrong = newPassword.safeParse(password).error?.issues[0]?.message;
  if (wrong) return wrong;
  if (await isStolen(password)) {
    return "Many people use this password, and it was stolen from another website. Please choose another one.";
  }
  const { error } = await supabase().auth.updateUser({ password });
  if (!error) return;
  if (error.code === "same_password") return "You have this password already. Choose another one.";
  if (error.code === "weak_password") return "This password is too easy. Please use a longer one.";
  // A day after signing in, Supabase wants a new link first. Or this device was signed out in between.
  if (
    error.code === "reauthentication_needed" ||
    error.status === 401 ||
    error.status === 403 ||
    isAuthSessionMissingError(error)
  ) {
    return 'This took too long. Get a new link with "Forgot password?" on the sign-in page.';
  }
  return "We couldn't save your password. Check your internet and try again.";
}

/** Has the signed-in owner a password? Nothing when we couldn't find out. */
export async function hasPassword(): Promise<boolean | undefined> {
  const { data } = await supabase().rpc("has_password");
  return data ?? undefined;
}

/** New: not through the welcome page yet. When we couldn't find out, no. */
export async function isNewOwner(): Promise<boolean> {
  const { data, error } = await supabase()
    .from("welcome_answers")
    .select("account_id")
    .maybeSingle();
  return !error && !data;
}
