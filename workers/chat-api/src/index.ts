import { createApp } from "./app";
import { env } from "./env";
import { warmUp } from "./warm-up";

const app = createApp(env);
app.router.match("POST", "/api/v1/messages"); // Hono sorts its routes at the first request
await warmUp();

export default app;
