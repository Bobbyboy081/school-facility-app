import { createServer } from "node:http";
import { createApp } from "../src/app.js";

export async function start(options = {}) {
  const created = await createApp({
    databaseUrl: null,
    sqlitePath: ":memory:",
    sessionSecret: "test-secret",
    adminPassword: "admin1234",
    ...options,
  });
  const server = createServer(created.app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  return {
    base: `http://127.0.0.1:${port}`,
    db: created.db,
    async close() {
      await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
      await created.close();
    },
  };
}

export function jpegDataUrl() {
  const bytes = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(48, 7)]);
  return `data:image/jpeg;base64,${bytes.toString("base64")}`;
}

export function repairBody(overrides = {}) {
  return {
    locationMode: "classroom",
    grade: "ป.1",
    room: "6",
    categoryKey: "electric",
    item: "หลอดไฟ",
    urgency: "normal",
    reporterName: "ครูสมหญิง แสงดี",
    contact: "0811112222",
    description: "หลอดไฟหน้าห้องกระพริบทั้งแถว",
    ...overrides,
  };
}

export function eventBody(overrides = {}) {
  return {
    title: "ประชุมผู้ปกครอง",
    venue: "หอประชุม",
    eventDate: "2026-12-20",
    startTime: "09:00",
    endTime: "12:00",
    readyAt: "2026-12-20T08:00",
    teacherName: "ครูวิภา ตั้งใจ",
    contact: "0899990000",
    extraItems: "ขอสายไฟเพิ่มบริเวณเวที",
    items: [
      { key: "reg_table", quantity: 2 },
      { key: "altar", quantity: 1, option: "หมู่ 7" },
      { key: "vinyl", quantity: 1, note: "ขนาด 2x3 เมตร ติดหน้าเวที" },
      { key: "wireless_mic", quantity: 2 },
    ],
    ...overrides,
  };
}

export async function login(base, password = "admin1234") {
  const response = await fetch(`${base}/api/admin/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ password }),
  });
  const body = await response.json();
  const cookie = (response.headers.getSetCookie?.() || []).map((item) => item.split(";")[0]).join("; ");
  return { status: response.status, body, cookie };
}

export function authHeaders(cookie, extra = {}) {
  return { "content-type": "application/json", cookie, ...extra };
}
