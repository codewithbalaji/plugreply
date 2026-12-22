import { Hono } from "hono";
import { env } from "./env";

const app = new Hono();

app.get("/api/v1/health", (c) => c.json({ ok: true, version: env.VERSION }));

export default app;
