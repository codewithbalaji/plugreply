import type { z } from "zod";

/** Reads settings through a zod schema and stops with the names of the bad ones, never their values. */
export function parseEnv<T extends z.ZodType>(schema: T, env: unknown): z.output<T> {
  const result = schema.safeParse(env);
  if (result.success) return result.data;
  const names = [...new Set(result.error.issues.map((issue) => issue.path.join(".")))];
  throw new Error(`Missing or invalid settings: ${names.join(", ")}`);
}
