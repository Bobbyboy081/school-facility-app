import { createServer } from "node:http";
import path from "node:path";
import next from "next";
import { createApp } from "../src/app.js";
const dev = process.argv.includes("--dev");
const port = Number(process.env.PORT || 3100);
if (!dev && !process.env.V2_DATABASE_URL && !process.env.V2_ALLOW_SQLITE)
  throw new Error(
    "Set V2_DATABASE_URL for staging/production or V2_ALLOW_SQLITE=1 for local testing.",
  );
if (
  process.env.V2_DATABASE_URL &&
  (!process.env.V2_ADMIN_PASSWORD || !process.env.V2_ADMIN_SESSION_SECRET)
)
  throw new Error(
    "Set explicit V2 admin password and session secret before connecting to PostgreSQL.",
  );
const { app: api, db } = await createApp({
  databaseUrl: process.env.V2_DATABASE_URL || null,
  sqlitePath: path.join(process.cwd(), "data", "school.sqlite"),
  adminPassword:
    process.env.V2_ADMIN_PASSWORD || "local-preview-only-change-me",
  sessionSecret: process.env.V2_ADMIN_SESSION_SECRET || "",
  lineToken: process.env.V2_LINE_CHANNEL_ACCESS_TOKEN || "",
  lineTarget: process.env.V2_LINE_TARGET_ID || "",
  lineSecret: process.env.V2_LINE_CHANNEL_SECRET || "",
  appBaseUrl: process.env.V2_APP_BASE_URL || "",
  seed: dev && process.env.V2_SEED_DEMO === "1",
  // Never send real LINE messages from a staging clone.
  fetchImpl:
    process.env.V2_ENABLE_LINE === "1"
      ? globalThis.fetch
      : async () => new Response("LINE disabled for staging", { status: 503 }),
});
const web = next({ dev, dir: process.cwd(), hostname: "0.0.0.0", port });
await web.prepare();
const handle = web.getRequestHandler();
const server = createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/health" || url.pathname.startsWith("/api/"))
    return api(req, res);
  return handle(req, res);
});
server.listen(port, "0.0.0.0", () =>
  console.log("School Facility V2 listening on port " + port),
);
for (const signal of ["SIGTERM", "SIGINT"])
  process.on(signal, () =>
    server.close(async () => {
      await db.close();
      process.exit(0);
    }),
  );
