import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { catalogPayload, EVENT_STATUSES, REPAIR_STATUSES, URGENCY, labelOf } from "./catalog.js";
import { migrate, openDatabase } from "./db.js";
import {
  assertLoginRate,
  clearCookie,
  clearLoginRate,
  mustChangePassword,
  requireAdmin,
  sessionCookie,
  sessionSecret,
  sessionVersion,
  setAdminPassword,
  verifyAdminPassword,
} from "./auth.js";
import {
  addEventPhoto,
  calendarEvents,
  createEvent,
  conflictKey,
  findConflicts,
  getEventByCode,
  listEvents,
  updateEvent,
} from "./events.js";
import {
  lineConfig,
  notifyNewEvent,
  notifyNewRepair,
  notifyStatus,
  publicLineSettings,
  recordLineWebhook,
  saveLineSettings,
  sendTest,
  useLatestLineSource,
} from "./line.js";
import { addRepairPhoto, createRepair, getRepairByCode, listRepairs, repairRowsForCsv, updateRepair } from "./repairs.js";
import { listTrash, moveToTrash, restoreFromTrash } from "./trash.js";
import { seedDemo } from "./seed.js";
import { HttpError, bangkokMonthRange, bangkokToday, codePattern, toCsv } from "./util.js";

const publicDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");

export async function createApp(options = {}) {
  const db = await openDatabase(options);
  await migrate(db);
  const config = {
    adminPassword: options.adminPassword ?? process.env.ADMIN_PASSWORD,
    sessionSecret: options.sessionSecret ?? process.env.ADMIN_SESSION_SECRET,
    lineToken: options.lineToken ?? process.env.LINE_CHANNEL_ACCESS_TOKEN ?? "",
    lineTarget: options.lineTarget ?? process.env.LINE_TARGET_ID ?? "",
    lineSecret: options.lineSecret ?? process.env.LINE_CHANNEL_SECRET ?? "",
    appBaseUrl: options.appBaseUrl ?? process.env.APP_BASE_URL ?? "",
    fetchImpl: options.fetchImpl || globalThis.fetch,
  };
  const shouldSeed = options.seed ?? process.env.SEED_DEMO === "1";
  if (shouldSeed) await seedDemo(db);

  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    res.setHeader("Referrer-Policy", "same-origin");
    res.setHeader("X-Robots-Tag", "noindex");
    next();
  });
  app.use(
    express.json({
      limit: "12mb",
      verify: (req, _res, buf) => {
        req.rawBody = buf;
      },
    }),
  );

  app.get("/health", (_req, res) => {
    res.status(200).type("text/plain").send("ok");
  });

  app.get("/api/catalog", (_req, res) => {
    res.json(catalogPayload());
  });

  app.get("/api/repairs", wrap(async (req, res) => {
    const result = await listRepairs(db, queryOf(req));
    res.json(result);
  }));

  app.get("/api/repairs/:code", wrap(async (req, res) => {
    assertRepairCode(req.params.code);
    res.json(await getRepairByCode(db, req.params.code));
  }));

  app.post("/api/repairs", wrap(async (req, res) => {
    assertSameOrigin(req);
    const repair = await createRepair(db, req.body);
    const line = await notifyNewRepair(db, config, req, repair);
    res.status(201).json({ ...publicRepair(repair), lineNotified: Boolean(line.sent) });
  }));

  app.post("/api/events/conflicts", wrap(async (req, res) => {
    assertSameOrigin(req);
    const conflicts = await findConflicts(db, conflictKey(req.body || {}));
    res.json({ conflicts });
  }));

  app.get("/api/events/calendar", wrap(async (req, res) => {
    const from = String(req.query.from || bangkokToday());
    const to = String(req.query.to || from);
    res.json({ items: await calendarEvents(db, from, to) });
  }));

  app.get("/api/events", wrap(async (req, res) => {
    res.json(await listEvents(db, queryOf(req)));
  }));

  app.get("/api/events/:code", wrap(async (req, res) => {
    assertEventCode(req.params.code);
    res.json(await getEventByCode(db, req.params.code));
  }));

  app.post("/api/events", wrap(async (req, res) => {
    assertSameOrigin(req);
    const event = await createEvent(db, req.body);
    const line = await notifyNewEvent(db, config, req, event);
    res.status(201).json({ ...publicEvent(event), lineNotified: Boolean(line.sent) });
  }));

  app.post("/api/line/webhook", wrap(async (req, res) => {
    const result = await recordLineWebhook(db, req.body, req.rawBody, req.get("x-line-signature"), config);
    res.json({ ok: true, ...result });
  }));

  app.post("/api/admin/login", wrap(async (req, res) => {
    assertSameOrigin(req);
    assertLoginRate(req.ip || "local");
    const password = String(req.body?.password || "");
    const ok = await verifyAdminPassword(db, config, password);
    if (!ok) throw new HttpError(401, "รหัสผ่านไม่ถูกต้อง");
    clearLoginRate(req.ip || "local");
    const secret = await sessionSecret(db, config);
    const version = await sessionVersion(db);
    res.setHeader("Set-Cookie", sessionCookie(secret, version, req));
    res.json({ ok: true, mustChangePassword: await mustChangePassword(db, config) });
  }));

  app.post("/api/admin/logout", wrap(async (req, res) => {
    assertSameOrigin(req);
    res.setHeader("Set-Cookie", clearCookie(req));
    res.json({ ok: true });
  }));

  app.get("/api/admin/session", wrap(async (req, res) => {
    try {
      await requireAdmin(db, config, req);
    } catch (error) {
      if (error.status === 401) return res.json({ ok: false, mustChangePassword: false });
      throw error;
    }
    res.json({ ok: true, mustChangePassword: await mustChangePassword(db, config) });
  }));

  app.get("/api/admin/me", wrap(async (req, res) => {
    await requireAdmin(db, config, req);
    res.json({ ok: true, mustChangePassword: await mustChangePassword(db, config) });
  }));

  app.post("/api/admin/password", wrap(async (req, res) => {
    assertSameOrigin(req);
    await requireAdmin(db, config, req);
    const ok = await verifyAdminPassword(db, config, String(req.body?.currentPassword || ""));
    if (!ok) throw new HttpError(400, "รหัสผ่านปัจจุบันไม่ถูกต้อง");
    await setAdminPassword(db, String(req.body?.newPassword || ""));
    const secret = await sessionSecret(db, config);
    const version = await sessionVersion(db);
    res.setHeader("Set-Cookie", sessionCookie(secret, version, req));
    res.json({ ok: true, mustChangePassword: await mustChangePassword(db, config) });
  }));

  app.get("/api/admin/trash", wrap(async (req, res) => {
    await requireAdmin(db, config, req);
    res.setHeader("Cache-Control", "no-store");
    res.json(await listTrash(db, queryOf(req)));
  }));

  for (const [kind, check] of [["repairs", assertRepairCode], ["events", assertEventCode]]) {
    app.post(`/api/admin/${kind}/:code/trash`, wrap(async (req, res) => {
      assertSameOrigin(req);
      await requireAdmin(db, config, req);
      check(req.params.code);
      res.json(await moveToTrash(db, kind, req.params.code));
    }));
    app.post(`/api/admin/${kind}/:code/restore`, wrap(async (req, res) => {
      assertSameOrigin(req);
      await requireAdmin(db, config, req);
      check(req.params.code);
      res.json(await restoreFromTrash(db, kind, req.params.code));
    }));
  }

  app.get("/api/admin/dashboard", wrap(async (req, res) => {
    await requireAdmin(db, config, req);
    res.json(await dashboard(db));
  }));

  app.get("/api/admin/repairs/export.csv", wrap(async (req, res) => {
    await requireAdmin(db, config, req);
    const items = await repairRowsForCsv(db, queryOf(req));
    sendCsv(res, `repairs-${bangkokToday()}.csv`, [
      { key: "code", label: "เลขที่" },
      { key: "createdOn", label: "วันที่แจ้ง" },
      { key: "locationLabel", label: "สถานที่" },
      { key: "categoryLabel", label: "หมวด" },
      { key: "itemLabel", label: "รายการ" },
      { key: "urgencyLabel", label: "ความเร่งด่วน" },
      { key: "reporterName", label: "ผู้แจ้ง" },
      { key: "contact", label: "ช่องทางติดต่อ" },
      { key: "description", label: "อาการ" },
      { key: "statusLabel", label: "สถานะ" },
      { key: "assignee", label: "ผู้รับผิดชอบ" },
      { key: "adminNotes", label: "บันทึกเจ้าหน้าที่" },
      { key: "updatedAt", label: "อัปเดตล่าสุด" },
    ], items);
  }));

  app.get("/api/admin/events/export.csv", wrap(async (req, res) => {
    await requireAdmin(db, config, req);
    const { items } = await listEvents(db, { ...queryOf(req), limit: 5000, offset: 0 }, { admin: true });
    sendCsv(res, `events-${bangkokToday()}.csv`, [
      { key: "code", label: "เลขที่" },
      { key: "title", label: "ชื่องาน" },
      { key: "venueLabel", label: "สถานที่" },
      { key: "eventDate", label: "วันที่จัด" },
      { key: "startTime", label: "เวลาเริ่ม" },
      { key: "endTime", label: "เวลาเลิก" },
      { key: "readyAt", label: "ต้องจัดเสร็จ" },
      { key: "teacherName", label: "ผู้รับผิดชอบ" },
      { key: "contact", label: "เบอร์ติดต่อ" },
      { key: "itemSummary", label: "รายการอุปกรณ์" },
      { key: "extraItems", label: "รายการเพิ่มเติม" },
      { key: "statusLabel", label: "สถานะ" },
      { key: "assignee", label: "ผู้รับผิดชอบฝ่ายอาคาร" },
      { key: "adminNotes", label: "บันทึกเจ้าหน้าที่" },
    ], items);
  }));

  app.get("/api/admin/repairs", wrap(async (req, res) => {
    await requireAdmin(db, config, req);
    res.json(await listRepairs(db, queryOf(req), { admin: true }));
  }));

  app.get("/api/admin/repairs/:code", wrap(async (req, res) => {
    await requireAdmin(db, config, req);
    assertRepairCode(req.params.code);
    res.json(await getRepairByCode(db, req.params.code, { admin: true }));
  }));

  app.patch("/api/admin/repairs/:code", wrap(async (req, res) => {
    assertSameOrigin(req);
    await requireAdmin(db, config, req);
    assertRepairCode(req.params.code);
    const result = await updateRepair(db, req.params.code, req.body || {});
    let line = { sent: false };
    if (result.statusChanged) {
      line = await notifyStatus(db, config, req, { ...result.repair, previousStatus: result.previousStatus }, "repair");
    }
    res.json({ ...result.repair, lineNotified: Boolean(line.sent) });
  }));

  app.post("/api/admin/repairs/:code/photos", wrap(async (req, res) => {
    assertSameOrigin(req);
    await requireAdmin(db, config, req);
    assertRepairCode(req.params.code);
    res.status(201).json(await addRepairPhoto(db, req.params.code, req.body?.dataUrl));
  }));

  app.get("/api/admin/events", wrap(async (req, res) => {
    await requireAdmin(db, config, req);
    res.json(await listEvents(db, queryOf(req), { admin: true }));
  }));

  app.get("/api/admin/events/:code", wrap(async (req, res) => {
    await requireAdmin(db, config, req);
    assertEventCode(req.params.code);
    res.json(await getEventByCode(db, req.params.code, { admin: true }));
  }));

  app.patch("/api/admin/events/:code", wrap(async (req, res) => {
    assertSameOrigin(req);
    await requireAdmin(db, config, req);
    assertEventCode(req.params.code);
    const result = await updateEvent(db, req.params.code, req.body || {});
    let line = { sent: false };
    if (result.statusChanged) {
      line = await notifyStatus(db, config, req, { ...result.event, previousStatus: result.previousStatus }, "event");
    }
    res.json({ ...result.event, lineNotified: Boolean(line.sent) });
  }));

  app.post("/api/admin/events/:code/photos", wrap(async (req, res) => {
    assertSameOrigin(req);
    await requireAdmin(db, config, req);
    assertEventCode(req.params.code);
    res.status(201).json(await addEventPhoto(db, req.params.code, req.body?.dataUrl));
  }));

  app.get("/api/admin/settings", wrap(async (req, res) => {
    await requireAdmin(db, config, req);
    res.json({
      ...(await publicLineSettings(db, config)),
      mustChangePassword: await mustChangePassword(db, config),
    });
  }));

  app.put("/api/admin/settings", wrap(async (req, res) => {
    assertSameOrigin(req);
    await requireAdmin(db, config, req);
    await saveLineSettings(db, req.body || {});
    res.json(await publicLineSettings(db, config));
  }));

  app.post("/api/admin/settings/use-line-source", wrap(async (req, res) => {
    assertSameOrigin(req);
    await requireAdmin(db, config, req);
    const used = await useLatestLineSource(db);
    res.json({ ...used, ...(await publicLineSettings(db, config)) });
  }));

  app.post("/api/admin/line/test", wrap(async (req, res) => {
    assertSameOrigin(req);
    await requireAdmin(db, config, req);
    const result = await sendTest(db, config, req);
    res.status(result.sent ? 200 : 502).json(result);
  }));

  app.use("/api", (req, res) => {
    res.status(404).json({ error: "ไม่พบรายการที่ขอ" });
  });

  app.use(express.static(publicDir, { index: false, etag: true, maxAge: 0 }));
  app.get("*", (req, res) => {
    res.setHeader("Cache-Control", "no-cache");
    res.sendFile(path.join(publicDir, "index.html"));
  });

  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err.type === "entity.parse.failed") return res.status(400).json({ error: "รูปแบบข้อมูลไม่ถูกต้อง" });
    if (err.type === "entity.too.large") return res.status(413).json({ error: "ข้อมูลมีขนาดใหญ่เกินไป" });
    const status = err.status || 500;
    if (status >= 500) console.error(err);
    const body = { error: status >= 500 ? "ระบบขัดข้อง กรุณาลองใหม่อีกครั้ง" : err.message || "คำขอไม่ถูกต้อง" };
    if (err.extra) Object.assign(body, err.extra);
    res.status(status).json(body);
  });

  return {
    app,
    db,
    config,
    async close() {
      await db.close();
    },
  };
}

function wrap(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

function queryOf(req) {
  const one = (value) => (Array.isArray(value) ? value[0] : value) ?? "";
  return {
    q: String(one(req.query.q) || ""),
    status: String(one(req.query.status) || ""),
    urgency: String(one(req.query.urgency) || ""),
    category: String(one(req.query.category) || ""),
    location: String(one(req.query.location) || ""),
    venue: String(one(req.query.venue) || ""),
    from: String(one(req.query.from) || ""),
    to: String(one(req.query.to) || ""),
    limit: one(req.query.limit),
    offset: one(req.query.offset),
  };
}

function assertSameOrigin(req) {
  const origin = req.get("origin");
  if (!origin) return;
  let host = "";
  try {
    host = new URL(origin).host;
  } catch {
    throw new HttpError(403, "คำขอถูกปฏิเสธ");
  }
  if (host !== req.get("host")) throw new HttpError(403, "คำขอถูกปฏิเสธ");
}

function assertRepairCode(code) {
  if (!codePattern("RP").test(code)) throw new HttpError(400, "เลขที่ใบแจ้งซ่อมไม่ถูกต้อง");
}

function assertEventCode(code) {
  if (!codePattern("EV").test(code)) throw new HttpError(400, "เลขที่คำขอไม่ถูกต้อง");
}

function publicRepair(repair) {
  const copy = { ...repair };
  delete copy.contact;
  delete copy.id;
  return copy;
}

function publicEvent(event) {
  const copy = { ...event };
  delete copy.contact;
  delete copy.id;
  return copy;
}

function sendCsv(res, filename, headers, rows) {
  const body = toCsv(headers, rows);
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.setHeader("Cache-Control", "no-store");
  res.send(body);
}

async function dashboard(db) {
  const today = bangkokToday();
  const month = bangkokMonthRange();
  const openRepairs = await db.get("SELECT COUNT(*) AS n FROM repairs WHERE NOT EXISTS (SELECT 1 FROM trashed_jobs t WHERE t.code = repairs.code) AND status != 'done'");
  const urgentRepairs = await db.get("SELECT COUNT(*) AS n FROM repairs WHERE NOT EXISTS (SELECT 1 FROM trashed_jobs t WHERE t.code = repairs.code) AND status != 'done' AND urgency = 'high'");
  const upcomingEvents = await db.get(
    "SELECT COUNT(*) AS n FROM events WHERE NOT EXISTS (SELECT 1 FROM trashed_jobs t WHERE t.code = events.code) AND event_date >= ? AND status != 'cleared'",
    [today],
  );
  const doneRepairs = await db.get(
    "SELECT COUNT(*) AS n FROM repairs WHERE NOT EXISTS (SELECT 1 FROM trashed_jobs t WHERE t.code = repairs.code) AND status = 'done' AND updated_at >= ? AND updated_at < ?",
    [month.start, month.end],
  );
  const doneEvents = await db.get(
    "SELECT COUNT(*) AS n FROM events WHERE NOT EXISTS (SELECT 1 FROM trashed_jobs t WHERE t.code = events.code) AND status IN ('ready', 'cleared') AND updated_at >= ? AND updated_at < ?",
    [month.start, month.end],
  );
  const recentRepairs = await listRepairs(db, { limit: 6 }, { admin: true });
  const upcoming = await db.all(
    `SELECT code, title, venue_label, event_date, start_time, end_time, status, teacher_name
     FROM events WHERE NOT EXISTS (SELECT 1 FROM trashed_jobs t WHERE t.code = events.code) AND event_date >= ? AND status != 'cleared'
     ORDER BY event_date, start_time LIMIT 6`,
    [today],
  );
  return {
    openRepairs: Number(openRepairs.n),
    urgentRepairs: Number(urgentRepairs.n),
    upcomingEvents: Number(upcomingEvents.n),
    completedThisMonth: Number(doneRepairs.n) + Number(doneEvents.n),
    recentRepairs: recentRepairs.items,
    upcomingEventItems: upcoming.map((row) => ({
      code: row.code,
      title: row.title,
      venueLabel: row.venue_label,
      eventDate: row.event_date,
      startTime: row.start_time,
      endTime: row.end_time,
      status: row.status,
      statusLabel: labelOf(EVENT_STATUSES, row.status),
      teacherName: row.teacher_name,
    })),
    repairStatuses: REPAIR_STATUSES,
    eventStatuses: EVENT_STATUSES,
    urgency: URGENCY,
  };
}
