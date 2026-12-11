import { createHmac, timingSafeEqual } from "node:crypto";
import { EVENT_STATUSES, REPAIR_STATUSES, labelOf } from "./catalog.js";
import { getSetting, setSetting } from "./db.js";
import { HttpError } from "./util.js";

const PUSH_URL = "https://api.line.me/v2/bot/message/push";

const TOGGLE_DEFAULTS = {
  notify_repair_new: "1",
  notify_repair_urgent_only: "0",
  notify_status_update: "1",
  notify_event_new: "1",
};

async function preferStored(db, flag, key, fallback) {
  if ((await getSetting(db, flag)) === "1") return (await getSetting(db, key)) || "";
  return (await getSetting(db, key)) || fallback || "";
}

export async function lineConfig(db, config) {
  return {
    token: await preferStored(db, "line_token_saved", "line_channel_access_token", config.lineToken),
    target: await preferStored(db, "line_target_saved", "line_target_id", config.lineTarget),
    baseUrl: await preferStored(db, "line_base_saved", "app_base_url", config.appBaseUrl),
    secret: await preferStored(db, "line_secret_saved", "line_channel_secret", config.lineSecret),
    notifyRepairNew: (await getSetting(db, "notify_repair_new")) ?? TOGGLE_DEFAULTS.notify_repair_new,
    notifyRepairUrgentOnly:
      (await getSetting(db, "notify_repair_urgent_only")) ?? TOGGLE_DEFAULTS.notify_repair_urgent_only,
    notifyStatusUpdate: (await getSetting(db, "notify_status_update")) ?? TOGGLE_DEFAULTS.notify_status_update,
    notifyEventNew: (await getSetting(db, "notify_event_new")) ?? TOGGLE_DEFAULTS.notify_event_new,
  };
}

export async function publicLineSettings(db, config) {
  const current = await lineConfig(db, config);
  const latest = await db.all(
    `SELECT source_type, source_id, preview, received_at FROM line_sources ORDER BY id DESC LIMIT 5`,
  );
  return {
    tokenConfigured: Boolean(current.token),
    tokenHint: current.token ? `••••${current.token.slice(-4)}` : "",
    targetId: current.target,
    appBaseUrl: current.baseUrl,
    secretConfigured: Boolean(current.secret),
    notifyRepairNew: current.notifyRepairNew === "1",
    notifyRepairUrgentOnly: current.notifyRepairUrgentOnly === "1",
    notifyStatusUpdate: current.notifyStatusUpdate === "1",
    notifyEventNew: current.notifyEventNew === "1",
    detectedSources: latest.map((row) => ({
      type: row.source_type,
      id: row.source_id,
      preview: row.preview,
      receivedAt: row.received_at,
    })),
    lastTest: await lastTest(db),
  };
}

export async function saveLineSettings(db, input) {
  const token = String(input.lineChannelAccessToken || "").trim();
  if (token) {
    if (token.length < 20 || token.length > 500) throw new HttpError(400, "Channel access token ไม่ถูกต้อง");
    await setSetting(db, "line_channel_access_token", token);
    await setSetting(db, "line_token_saved", "1");
  }
  const target = String(input.lineTargetId ?? "").trim();
  if (target.length > 80) throw new HttpError(400, "รหัสผู้รับยาวเกินไป");
  await setSetting(db, "line_target_id", target);
  await setSetting(db, "line_target_saved", "1");
  const base = String(input.appBaseUrl ?? "").trim().replace(/\/$/, "");
  if (base && !/^https?:\/\/[^\s]+$/.test(base)) throw new HttpError(400, "ที่อยู่เว็บไซต์ไม่ถูกต้อง");
  if (base.length > 300) throw new HttpError(400, "ที่อยู่เว็บไซต์ยาวเกินไป");
  await setSetting(db, "app_base_url", base);
  await setSetting(db, "line_base_saved", "1");
  const secret = String(input.lineChannelSecret || "").trim();
  if (secret) {
    if (secret.length < 8 || secret.length > 200) throw new HttpError(400, "Channel secret ไม่ถูกต้อง");
    await setSetting(db, "line_channel_secret", secret);
    await setSetting(db, "line_secret_saved", "1");
  }
  await setSetting(db, "notify_repair_new", input.notifyRepairNew ? "1" : "0");
  await setSetting(db, "notify_repair_urgent_only", input.notifyRepairUrgentOnly ? "1" : "0");
  await setSetting(db, "notify_status_update", input.notifyStatusUpdate ? "1" : "0");
  await setSetting(db, "notify_event_new", input.notifyEventNew ? "1" : "0");
}

export async function useLatestLineSource(db) {
  const group = await db.get(
    `SELECT source_id, source_type FROM line_sources WHERE source_type = 'group' ORDER BY id DESC LIMIT 1`,
  );
  const latest = group || (await db.get(`SELECT source_id, source_type FROM line_sources ORDER BY id DESC LIMIT 1`));
  if (!latest) throw new HttpError(400, "ยังไม่พบ Group ID กรุณาเชิญบอทเข้ากลุ่มแล้วส่งข้อความใดก็ได้");
  await setSetting(db, "line_target_id", latest.source_id);
  await setSetting(db, "line_target_saved", "1");
  return { targetId: latest.source_id, type: latest.source_type };
}

export async function recordLineWebhook(db, body, rawBody, signature, config) {
  const settings = await lineConfig(db, config);
  if (settings.secret) verifySignature(rawBody, settings.secret, signature);
  const events = Array.isArray(body?.events) ? body.events : null;
  if (!events) throw new HttpError(400, "รูปแบบเว็บฮุคไม่ถูกต้อง");
  const receivedAt = new Date().toISOString();
  let stored = 0;
  for (const event of events.slice(0, 20)) {
    const source = event?.source;
    if (!source || typeof source !== "object") continue;
    let type = "";
    let id = "";
    if (source.groupId) {
      type = "group";
      id = String(source.groupId);
    } else if (source.roomId) {
      type = "room";
      id = String(source.roomId);
    } else if (source.userId) {
      type = "user";
      id = String(source.userId);
    }
    if (!type || !/^[A-Za-z0-9]{4,80}$/.test(id)) continue;
    const preview = String(event?.message?.text || event?.type || "").slice(0, 120);
    await db.run(
      `INSERT INTO line_sources (source_type, source_id, preview, received_at) VALUES (?, ?, ?, ?)`,
      [type, id, preview, receivedAt],
    );
    stored += 1;
  }
  return { stored };
}

export async function notifyNewRepair(db, config, req, repair) {
  const settings = await lineConfig(db, config);
  if (settings.notifyRepairNew !== "1") return { sent: false, reason: "disabled" };
  if (settings.notifyRepairUrgentOnly === "1" && repair.urgency !== "high") {
    return { sent: false, reason: "urgent_only" };
  }
  const text = [
    `🔧 แจ้งซ่อมใหม่ ${repair.code}`,
    `📍 สถานที่: ${repair.locationLabel}`,
    `🗂 หมวด: ${repair.categoryLabel}`,
    `🧰 รายการ: ${repair.itemLabel}`,
    `⚡ ความเร่งด่วน: ${repair.urgencyLabel}`,
    `👤 ผู้แจ้ง: ${repair.reporterName}`,
    `📝 ${trimText(repair.description, 300)}`,
    `🔗 ${linkFor(settings, req, `/track/${repair.code}`)}`,
  ].join("\n");
  return pushText(db, config, settings, text);
}

export async function notifyStatus(db, config, req, entity, kind) {
  const settings = await lineConfig(db, config);
  if (settings.notifyStatusUpdate !== "1") return { sent: false, reason: "disabled" };
  const isRepair = kind === "repair";
  const previousLabel =
    entity.previousLabel ||
    labelOf(isRepair ? REPAIR_STATUSES : EVENT_STATUSES, entity.previousStatus) ||
    entity.previousStatus;
  const text = [
    isRepair ? `🔄 อัปเดตงานซ่อม ${entity.code}` : `🔄 อัปเดตงานจัดสถานที่ ${entity.code}`,
    `สถานะ: ${previousLabel} → ${entity.statusLabel}`,
    isRepair ? `📍 ${entity.locationLabel}` : `📌 ${entity.title}`,
    isRepair ? "" : `📍 ${entity.venueLabel} · ${entity.eventDate}`,
    `👷 ผู้รับผิดชอบ: ${entity.assignee || "-"}`,
    `🔗 ${linkFor(settings, req, isRepair ? `/track/${entity.code}` : `/events/${entity.code}`)}`,
  ]
    .filter(Boolean)
    .join("\n");
  return pushText(db, config, settings, text);
}

export async function notifyNewEvent(db, config, req, event) {
  const settings = await lineConfig(db, config);
  if (settings.notifyEventNew !== "1") return { sent: false, reason: "disabled" };
  const text = [
    `🎉 คำขอเตรียมสถานที่ใหม่ ${event.code}`,
    `📌 งาน: ${event.title}`,
    `📍 สถานที่: ${event.venueLabel}`,
    `📅 ${event.eventDate} เวลา ${event.startTime}–${event.endTime} น.`,
    `⏰ จัดให้เสร็จภายใน: ${event.readyAt.replace("T", " ")} น.`,
    `👤 ${event.teacherName}${event.contact ? ` (${event.contact})` : ""}`,
    event.itemSummary ? `🧰 ${trimText(event.itemSummary, 300)}` : "🧰 ไม่ได้ขออุปกรณ์เพิ่ม",
    `🔗 ${linkFor(settings, req, `/events/${event.code}`)}`,
  ].join("\n");
  return pushText(db, config, settings, text);
}

export async function sendTest(db, config, req) {
  const settings = await lineConfig(db, config);
  const text = [
    "✅ ทดสอบการแจ้งเตือน LINE",
    "ระบบอาคารสถานที่ โรงเรียนอนุบาลเคหะบางพลี (๑๐ ปี สปช.)",
    "หากเห็นข้อความนี้ แปลว่าการเชื่อมต่อใช้งานได้แล้ว",
    `🔗 ${linkFor(settings, req, "/")}`,
  ].join("\n");
  return pushText(db, config, settings, text);
}

async function pushText(db, config, settings, text) {
  if (!settings.token || !settings.target) {
    const result = { sent: false, reason: "not_configured", error: "ยังไม่ได้ตั้งค่า LINE channel access token หรือผู้รับ" };
    await remember(db, result);
    return result;
  }
  try {
    const response = await config.fetchImpl(PUSH_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${settings.token}`,
      },
      body: JSON.stringify({
        to: settings.target,
        messages: [{ type: "text", text: text.slice(0, 4900) }],
      }),
    });
    const raw = await response.text();
    if (!response.ok) {
      const result = {
        sent: false,
        status: response.status,
        error: raw.slice(0, 500) || `LINE ตอบกลับรหัส ${response.status}`,
      };
      await remember(db, result);
      return result;
    }
    const result = { sent: true, status: response.status };
    await remember(db, result);
    return result;
  } catch (error) {
    const result = { sent: false, error: error.message || "ส่งข้อความไม่สำเร็จ" };
    await remember(db, result);
    return result;
  }
}

async function remember(db, result) {
  await setSetting(
    db,
    "line_last_test",
    JSON.stringify({
      at: new Date().toISOString(),
      sent: Boolean(result.sent),
      status: result.status || null,
      error: result.error || "",
      reason: result.reason || "",
    }),
  );
}

async function lastTest(db) {
  const raw = await getSetting(db, "line_last_test");
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function linkFor(settings, req, path) {
  const configured = settings.baseUrl;
  if (configured) return `${configured}${path}`;
  const proto = req.get("x-forwarded-proto") || req.protocol || "http";
  const host = req.get("x-forwarded-host") || req.get("host");
  return `${proto}://${host}${path}`;
}

function trimText(value, max) {
  const text = String(value || "");
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

function verifySignature(rawBody, secret, signature) {
  if (!signature) throw new HttpError(401, "ลายเซ็น LINE ไม่ถูกต้อง");
  const digest = createHmac("sha256", secret).update(rawBody || Buffer.alloc(0)).digest("base64");
  const left = Buffer.from(digest);
  const right = Buffer.from(String(signature));
  if (left.length !== right.length || !timingSafeEqual(left, right)) {
    throw new HttpError(401, "ลายเซ็น LINE ไม่ถูกต้อง");
  }
}
