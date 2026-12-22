import { env as raw } from "cloudflare:workers";
import { parseEnv } from "@plugreply/shared/env";
import { z } from "zod";

export const env = parseEnv(
  z.object({ APP_ENV: z.enum(["local", "dev", "prod"]), VERSION: z.string().min(1) }),
  raw,
);
