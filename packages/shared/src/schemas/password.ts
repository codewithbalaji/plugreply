import * as z from "zod";
import { limits } from "../limits";

/** A password that an owner chooses. Supabase checks the same two, and it counts the long ones in bytes. */
export const newPassword = z
  .string()
  .refine((password) => [...password].length >= limits.passwordLetters, {
    error: `Use at least ${limits.passwordLetters} letters or numbers.`,
    abort: true,
  })
  .refine((password) => new TextEncoder().encode(password).length <= limits.passwordBytes, {
    error: "This password is too long. Please use a shorter one.",
  });
