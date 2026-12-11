import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { authHeaders, eventBody, jpegDataUrl, login, repairBody, start } from "./helpers.js";

async function postJson(url, body, headers = {}) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  const text = await response.text();
  let parsed = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = text;
  }
  return { status: response.status, body: parsed, response, text };
}

test("health returns 200 ok", async () => {
  const app = await start();
  try {
    const response = await fetch(`${app.base}/health`);
    assert.equal(response.status, 200);
    assert.equal(await response.text(), "ok");
  } finally {
    await app.close();
  }
});

test("repairs persist across database reopen", async () => {
  const file = path.join(os.tmpdir(), `school-${Date.now()}-${Math.random().toString(16).slice(2)}.sqlite`);
  const first = await start({ sqlitePath: file });
  let code = "";
  try {
    const created = await postJson(`${first.base}/api/repairs`, repairBody());
    assert.equal(created.status, 201);
    code = created.body.code;
    assert.match(code, /^RP-2026-\d{4}$/);
  } finally {
    await first.close();
  }
  const second = await start({ sqlitePath: file });
  try {
    const response = await fetch(`${second.base}/api/repairs/${code}`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.code, code);
    assert.equal(body.locationLabel, "ป.1/6");
    assert.equal(await second.db.get("SELECT COUNT(*) AS n FROM repairs").then((row) => Number(row.n)), 1);
  } finally {
    await second.close();
    fs.rmSync(file, { force: true });
  }
});

test("repair create, search, privacy, and status transitions", async () => {
  const app = await start();
  try {
    const bad = await postJson(`${app.base}/api/repairs`, repairBody({ grade: "ม.1" }));
    assert.equal(bad.status, 400);

    const created = await postJson(
      `${app.base}/api/repairs`,
      repairBody({
        photos: [jpegDataUrl()],
        contact: "0812345678",
        urgency: "high",
        locationMode: "common",
        commonArea: "อื่นๆ (ระบุเอง)",
        customLocation: "โรงจอดรถครู",
        grade: undefined,
        room: undefined,
      }),
    );
    assert.equal(created.status, 201);
    assert.equal(created.body.locationLabel, "โรงจอดรถครู");
    assert.equal(created.body.contact, undefined);
    assert.equal(created.body.photos[0].kind, "before");
    assert.match(created.body.photos[0].url, /^data:image\/jpeg;base64,/);
    assert.equal(created.body.timeline[0].status, "pending");

    const classroom = await postJson(`${app.base}/api/repairs`, repairBody({ room: "6", urgency: "low" }));
    assert.equal(classroom.body.locationLabel, "ป.1/6");

    const found = await fetch(`${app.base}/api/repairs?location=${encodeURIComponent("ป.1/6")}`);
    const list = await found.json();
    assert.equal(list.total, 1);
    assert.equal(list.items[0].code, classroom.body.code);

    const urgent = await fetch(`${app.base}/api/repairs?urgency=high`);
    assert.equal((await urgent.json()).total, 1);

    const { cookie } = await login(app.base);
    const hidden = await fetch(`${app.base}/api/repairs/${created.body.code}`);
    assert.equal((await hidden.json()).contact, undefined);
    const full = await fetch(`${app.base}/api/admin/repairs/${created.body.code}`, { headers: { cookie } });
    assert.equal((await full.json()).contact, "0812345678");

    const unauth = await fetch(`${app.base}/api/admin/repairs/${created.body.code}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: "accepted" }),
    });
    assert.equal(unauth.status, 401);

    for (const status of ["accepted", "repairing", "waiting_parts", "done"]) {
      const updated = await fetch(`${app.base}/api/admin/repairs/${created.body.code}`, {
        method: "PATCH",
        headers: authHeaders(cookie),
        body: JSON.stringify({ status, assignee: "ลุงสมปอง", adminNotes: "เปลี่ยนหลอดแล้ว" }),
      });
      assert.equal(updated.status, 200, await updated.clone().text());
      assert.equal((await updated.json()).status, status);
    }
    const detail = await fetch(`${app.base}/api/repairs/${created.body.code}`);
    const body = await detail.json();
    assert.equal(body.timeline.length, 5);
    assert.equal(body.statusLabel, "เสร็จสิ้น");
    assert.equal(body.assignee, "ลุงสมปอง");
    assert.equal(body.adminNotes, "เปลี่ยนหลอดแล้ว");

    const invalid = await fetch(`${app.base}/api/admin/repairs/${created.body.code}`, {
      method: "PATCH",
      headers: authHeaders(cookie),
      body: JSON.stringify({ status: "cancelled" }),
    });
    assert.equal(invalid.status, 400);

    const photo = await postJson(
      `${app.base}/api/admin/repairs/${created.body.code}/photos`,
      { dataUrl: jpegDataUrl() },
      { cookie },
    );
    assert.equal(photo.status, 201);
    assert.ok(photo.body.photos.some((item) => item.kind === "after"));
  } finally {
    await app.close();
  }
});

test("parallel repair codes stay unique", async () => {
  const app = await start();
  try {
    const created = await Promise.all([
      postJson(`${app.base}/api/repairs`, repairBody({ reporterName: "ครูหนึ่ง ทดสอบ" })),
      postJson(`${app.base}/api/repairs`, repairBody({ reporterName: "ครูสอง ทดสอบ" })),
    ]);
    assert.equal(created[0].status, 201);
    assert.equal(created[1].status, 201);
    const codes = created.map((item) => item.body.code).sort();
    assert.notEqual(codes[0], codes[1]);
    assert.deepEqual(
      codes.map((code) => code.slice(-4)),
      ["0001", "0002"],
    );
  } finally {
    await app.close();
  }
});

test("event setup, conflict warning, and status flow", async () => {
  const app = await start();
  try {
    const first = await postJson(`${app.base}/api/events`, eventBody());
    assert.equal(first.status, 201);
    assert.match(first.body.code, /^EV-2026-\d{4}$/);
    assert.equal(first.body.items.find((item) => item.key === "altar").option, "หมู่ 7");
    assert.equal(first.body.contact, undefined);

    const clash = await postJson(`${app.base}/api/events`, eventBody({ title: "ซ้อมนาฏศิลป์" }));
    assert.equal(clash.status, 409);
    assert.equal(clash.body.conflicts[0].code, first.body.code);

    const warned = await postJson(`${app.base}/api/events/conflicts`, {
      venue: "หอประชุม",
      eventDate: "2026-12-20",
    });
    assert.equal(warned.body.conflicts.length, 1);

    const override = await postJson(`${app.base}/api/events`, eventBody({ title: "ซ้อมนาฏศิลป์", confirmConflict: true }));
    assert.equal(override.status, 201);

    const otherVenue = await postJson(`${app.base}/api/events`, eventBody({ venue: "สนามกีฬา", title: "กีฬาสีสีเหลือง" }));
    assert.equal(otherVenue.status, 201);

    const customA = await postJson(
      `${app.base}/api/events`,
      eventBody({ venue: "อื่นๆ", customVenue: "ใต้ถุนอาคาร 2", title: "มุมอ่านหนังสือ" }),
    );
    assert.equal(customA.status, 201);
    const customB = await postJson(
      `${app.base}/api/events`,
      eventBody({ venue: "อื่นๆ", customVenue: "สวนหย่อม", title: "กิจกรรมสวน" }),
    );
    assert.equal(customB.status, 201);
    const customClash = await postJson(
      `${app.base}/api/events`,
      eventBody({ venue: "อื่นๆ", customVenue: "ใต้ถุนอาคาร 2", title: "จัดซ้ำ" }),
    );
    assert.equal(customClash.status, 409);

    const badTime = await postJson(`${app.base}/api/events`, eventBody({ endTime: "08:00", title: "เวลาผิด" }));
    assert.equal(badTime.status, 400);
    const badReady = await postJson(`${app.base}/api/events`, eventBody({ readyAt: "2026-12-20T10:00", title: "จัดไม่ทัน" }));
    assert.equal(badReady.status, 400);

    const calendar = await fetch(`${app.base}/api/events/calendar?from=2026-12-01&to=2026-12-31`);
    const days = await calendar.json();
    assert.ok(days.items.some((item) => item.code === first.body.code));

    const { cookie } = await login(app.base);
    for (const status of ["accepted", "preparing", "ready", "cleared"]) {
      const updated = await fetch(`${app.base}/api/admin/events/${first.body.code}`, {
        method: "PATCH",
        headers: authHeaders(cookie),
        body: JSON.stringify({ status, assignee: "พี่แดง" }),
      });
      assert.equal(updated.status, 200);
    }
    const detail = await (await fetch(`${app.base}/api/events/${first.body.code}`)).json();
    assert.equal(detail.statusLabel, "เก็บสถานที่เรียบร้อย");
    assert.equal(detail.timeline.length, 5);
    assert.equal(detail.contact, undefined);
    const adminDetail = await (await fetch(`${app.base}/api/admin/events/${first.body.code}`, { headers: { cookie } })).json();
    assert.equal(adminDetail.contact, "0899990000");
  } finally {
    await app.close();
  }
});

test("admin auth, password change, and csv bom", async () => {
  const app = await start();
  try {
    const wrong = await login(app.base, "nope");
    assert.equal(wrong.status, 401);
    const me = await fetch(`${app.base}/api/admin/me`);
    assert.equal(me.status, 401);

    const session = await login(app.base);
    assert.equal(session.status, 200);
    assert.equal(session.body.mustChangePassword, true);
    assert.match(session.cookie, /bph_session=/);
    const setCookie = (await fetch(`${app.base}/api/admin/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password: "admin1234" }),
    })).headers.get("set-cookie");
    assert.match(setCookie, /HttpOnly/i);

    const dashboard = await fetch(`${app.base}/api/admin/dashboard`, { headers: { cookie: session.cookie } });
    assert.equal(dashboard.status, 200);
    assert.equal((await dashboard.json()).openRepairs, 0);

    await postJson(`${app.base}/api/repairs`, repairBody({ description: "พัดลมเพดานไม่หมุน", item: "พัดลม" }));
    const csvRes = await fetch(`${app.base}/api/admin/repairs/export.csv`, { headers: { cookie: session.cookie } });
    const buf = Buffer.from(await csvRes.arrayBuffer());
    assert.equal(buf[0], 0xef);
    assert.equal(buf[1], 0xbb);
    assert.equal(buf[2], 0xbf);
    const csv = buf.toString("utf8");
    assert.match(csv, /เลขที่,วันที่แจ้ง/);
    assert.match(csv, /พัดลมเพดานไม่หมุน/);
    assert.match(csv, /ป\.1\/6/);

    const locked = await fetch(`${app.base}/api/admin/repairs/export.csv`);
    assert.equal(locked.status, 401);

    const changed = await postJson(
      `${app.base}/api/admin/password`,
      { currentPassword: "admin1234", newPassword: "new-pass-99" },
      { cookie: session.cookie },
    );
    assert.equal(changed.status, 200);
    assert.equal(changed.body.mustChangePassword, false);
    const oldSession = await fetch(`${app.base}/api/admin/me`, { headers: { cookie: session.cookie } });
    assert.equal(oldSession.status, 401);
    const next = await login(app.base, "new-pass-99");
    assert.equal(next.status, 200);
    const oldPassword = await login(app.base, "admin1234");
    assert.equal(oldPassword.status, 401);
  } finally {
    await app.close();
  }
});

test("custom env password does not show the default reminder", async () => {
  const app = await start({ adminPassword: "from-env-pass" });
  try {
    const session = await login(app.base, "from-env-pass");
    assert.equal(session.status, 200);
    assert.equal(session.body.mustChangePassword, false);
  } finally {
    await app.close();
  }
});

test("line payload, urgent-only toggle, webhook, and test button", async () => {
  const calls = [];
  const fetchImpl = async (url, opts) => {
    calls.push({ url, opts, body: JSON.parse(opts.body) });
    return new Response(JSON.stringify({ sent: true }), { status: 200, headers: { "content-type": "application/json" } });
  };
  const app = await start({
    fetchImpl,
    lineToken: "token-abcdefghijklmnopqrstuvwxyz",
    lineTarget: "Udeadbeef",
    lineSecret: "",
  });
  try {
    const created = await postJson(`${app.base}/api/repairs`, repairBody({ urgency: "high", reporterName: "ครูด่วน มาก" }));
    assert.equal(created.status, 201);
    assert.equal(created.body.lineNotified, true);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "https://api.line.me/v2/bot/message/push");
    assert.equal(calls[0].opts.headers.Authorization, "Bearer token-abcdefghijklmnopqrstuvwxyz");
    assert.equal(calls[0].body.to, "Udeadbeef");
    assert.equal(calls[0].body.messages[0].type, "text");
    assert.match(calls[0].body.messages[0].text, new RegExp(created.body.code));
    assert.match(calls[0].body.messages[0].text, /ป\.1\/6/);
    assert.match(calls[0].body.messages[0].text, /ด่วนมาก/);
    assert.match(calls[0].body.messages[0].text, /ครูด่วน มาก/);
    assert.match(calls[0].body.messages[0].text, /หลอดไฟ/);

    const { cookie } = await login(app.base);
    const saved = await fetch(`${app.base}/api/admin/settings`, {
      method: "PUT",
      headers: authHeaders(cookie),
      body: JSON.stringify({
        lineTargetId: "Udeadbeef",
        appBaseUrl: "https://school.example",
        notifyRepairNew: true,
        notifyRepairUrgentOnly: true,
        notifyStatusUpdate: true,
        notifyEventNew: true,
      }),
    });
    assert.equal(saved.status, 200);
    calls.length = 0;
    const normal = await postJson(`${app.base}/api/repairs`, repairBody({ urgency: "normal", reporterName: "ครูปกติ ทั่วไป" }));
    assert.equal(normal.status, 201);
    assert.equal(normal.body.lineNotified, false);
    assert.equal(calls.length, 0);
    const urgent = await postJson(`${app.base}/api/repairs`, repairBody({ urgency: "high", reporterName: "ครูด่วน อีกครั้ง" }));
    assert.equal(calls.length, 1);
    assert.match(calls[0].body.messages[0].text, /https:\/\/school\.example\/track\//);

    const status = await fetch(`${app.base}/api/admin/repairs/${urgent.body.code}`, {
      method: "PATCH",
      headers: authHeaders(cookie),
      body: JSON.stringify({ status: "accepted" }),
    });
    assert.equal((await status.json()).lineNotified, true);
    assert.match(calls.at(-1).body.messages[0].text, /รอรับเรื่อง → รับเรื่องแล้ว/);

    calls.length = 0;
    const event = await postJson(`${app.base}/api/events`, eventBody());
    assert.equal(event.body.lineNotified, true);
    assert.match(calls[0].body.messages[0].text, /ประชุมผู้ปกครอง/);
    assert.match(calls[0].body.messages[0].text, /ไมค์ลอย x2/);
    assert.match(calls[0].body.messages[0].text, /หมู่ 7/);

    const hook = await postJson(`${app.base}/api/line/webhook`, {
      events: [
        {
          type: "message",
          source: { type: "group", groupId: "C1234567890abcdef", userId: "Uignored111" },
          message: { type: "text", text: "สวัสดีจากกลุ่มโรงเรียน" },
        },
      ],
    });
    assert.equal(hook.status, 200);
    assert.equal(hook.body.stored, 1);
    const settings = await (await fetch(`${app.base}/api/admin/settings`, { headers: { cookie } })).json();
    assert.equal(settings.detectedSources[0].id, "C1234567890abcdef");
    assert.equal(settings.detectedSources[0].type, "group");
    const used = await postJson(`${app.base}/api/admin/settings/use-line-source`, {}, { cookie });
    assert.equal(used.body.targetId, "C1234567890abcdef");

    calls.length = 0;
    const testSend = await postJson(`${app.base}/api/admin/line/test`, {}, { cookie });
    assert.equal(testSend.status, 200);
    assert.equal(testSend.body.sent, true);
    assert.equal(calls[0].body.to, "C1234567890abcdef");
    assert.match(calls[0].body.messages[0].text, /ทดสอบการแจ้งเตือน LINE/);
  } finally {
    await app.close();
  }
});

test("line webhook rejects a bad signature and repair survives a failed push", async () => {
  const app = await start({
    lineSecret: "channel-secret-value",
    lineToken: "token-abcdefghijklmnopqrstuvwxyz",
    lineTarget: "Utarget0001",
    fetchImpl: async () => new Response("invalid token", { status: 401 }),
  });
  try {
    const payload = JSON.stringify({
      events: [{ type: "message", source: { type: "user", userId: "Uuser123456" }, message: { type: "text", text: "ทดสอบ" } }],
    });
    const bad = await fetch(`${app.base}/api/line/webhook`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-line-signature": "nope" },
      body: payload,
    });
    assert.equal(bad.status, 401);
    const sig = createHmac("sha256", "channel-secret-value").update(payload).digest("base64");
    const ok = await fetch(`${app.base}/api/line/webhook`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-line-signature": sig },
      body: payload,
    });
    assert.equal(ok.status, 200);

    const created = await postJson(`${app.base}/api/repairs`, repairBody());
    assert.equal(created.status, 201);
    assert.equal(created.body.lineNotified, false);
    const { cookie } = await login(app.base);
    const testSend = await postJson(`${app.base}/api/admin/line/test`, {}, { cookie });
    assert.equal(testSend.status, 502);
    assert.match(testSend.body.error, /invalid token/);
  } finally {
    await app.close();
  }
});

test("event csv includes a utf-8 bom and demo seed is opt-in", async () => {
  const plain = await start();
  try {
    assert.equal(Number((await plain.db.get("SELECT COUNT(*) AS n FROM repairs")).n), 0);
  } finally {
    await plain.close();
  }
  const seeded = await start({ seed: true });
  try {
    assert.ok(Number((await seeded.db.get("SELECT COUNT(*) AS n FROM repairs")).n) >= 2);
    const { cookie } = await login(seeded.base);
    const csvRes = await fetch(`${seeded.base}/api/admin/events/export.csv`, { headers: { cookie } });
    const buf = Buffer.from(await csvRes.arrayBuffer());
    assert.equal(buf.subarray(0, 3).toString("hex"), "efbbbf");
    assert.match(buf.toString("utf8"), /วันไหว้ครู/);
  } finally {
    await seeded.close();
  }
});
