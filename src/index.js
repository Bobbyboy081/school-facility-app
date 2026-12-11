import { createApp } from "./app.js";

const port = Number(process.env.PORT) || 3000;
const { app, db } = await createApp();
const server = app.listen(port, "0.0.0.0", () => {
  console.log(`โรงเรียนอนุบาลเคหะบางพลี listening on 0.0.0.0:${port} (${db.driver})`);
});

async function shutdown() {
  server.close();
  await db.close();
  process.exit(0);
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
