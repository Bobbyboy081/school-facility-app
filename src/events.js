import { EVENT_STATUSES, VENUES } from "./catalog.js";
import { nextCode } from "./db.js";
import {
  HttpError,
  assertReadyBeforeStart,
  cleanText,
  likeTerm,
  normalizeEquipment,
  optionalText,
  parseDate,
  parseDateTimeLocal,
  parsePhotos,
  parseTime,
} from "./util.js";

const EVENT_COLUMNS = `id, code, title, venue, custom_venue, venue_label, event_date, start_time, end_time,
  ready_at, teacher_name, contact, extra_items, status, assignee, admin_notes, created_at, updated_at`;

export function normalizeEventInput(input) {
  const title = cleanText(input.title, { max: 200, min: 2, field: "ชื่องานหรือกิจกรรม" });
  const venue = cleanText(input.venue, { max: 80, min: 1, field: "สถานที่จัดงาน" });
  if (!VENUES.includes(venue)) throw new HttpError(400, "สถานที่จัดงานไม่ถูกต้อง");
  let customVenue = "";
  let venueLabel = venue;
  if (venue === "อื่นๆ") {
    customVenue = cleanText(input.customVenue, { max: 120, min: 1, field: "ชื่อสถานที่" });
    venueLabel = customVenue;
  }
  const eventDate = parseDate(input.eventDate, "วันที่จัดงาน");
  const startTime = parseTime(input.startTime, "เวลาเริ่ม");
  const endTime = parseTime(input.endTime, "เวลาเลิก");
  if (endTime <= startTime) throw new HttpError(400, "เวลาเลิกต้องอยู่หลังเวลาเริ่ม");
  const readyAt = parseDateTimeLocal(input.readyAt, "วันเวลาที่ต้องจัดเสร็จ");
  assertReadyBeforeStart(eventDate, startTime, readyAt);
  const teacherName = cleanText(input.teacherName, { max: 100, min: 2, field: "ชื่อครูผู้รับผิดชอบ" });
  const contact = cleanText(input.contact, { max: 100, min: 3, field: "เบอร์ติดต่อ" });
  const extraItems = optionalText(input.extraItems, 2000, "รายการเพิ่มเติม");
  const items = normalizeEquipment(input.items);
  const photos = parsePhotos(input.photos, { max: 3, field: "รูปผังจัดสถานที่" });
  return {
    title,
    venue,
    customVenue,
    venueLabel,
    eventDate,
    startTime,
    endTime,
    readyAt,
    teacherName,
    contact,
    extraItems,
    items,
    photos,
  };
}

export function conflictKey(input) {
  const venue = cleanText(input.venue, { max: 80, min: 1, field: "สถานที่จัดงาน" });
  if (!VENUES.includes(venue)) throw new HttpError(400, "สถานที่จัดงานไม่ถูกต้อง");
  let customVenue = "";
  if (venue === "อื่นๆ") customVenue = cleanText(input.customVenue, { max: 120, min: 1, field: "ชื่อสถานที่" });
  const eventDate = parseDate(input.eventDate, "วันที่จัดงาน");
  return { venue, customVenue, eventDate, excludeId: Number(input.excludeId) || 0 };
}

export async function findConflicts(db, { venue, customVenue = "", eventDate, excludeId = 0 }) {
  const rows = await db.all(
    `SELECT id, code, title, venue_label, event_date, start_time, end_time, teacher_name, status
     FROM events
     WHERE event_date = ? AND venue = ? AND custom_venue = ? AND id <> ? AND NOT EXISTS (SELECT 1 FROM trashed_jobs t WHERE t.code = events.code)
     ORDER BY start_time`,
    [eventDate, venue, customVenue || "", Number(excludeId) || 0],
  );
  return rows.map(mapConflict);
}

export async function createEvent(db, input, now = new Date()) {
  const data = normalizeEventInput(input || {});
  const conflicts = await findConflicts(db, data);
  if (conflicts.length && !input.confirmConflict) {
    throw new HttpError(409, "สถานที่นี้มีกิจกรรมอื่นในวันเดียวกัน", { conflicts });
  }
  const createdAt = now.toISOString();
  return db.transaction(async () => {
    const code = await nextCode(db, "EV", now);
    const inserted = await db.get(
      `INSERT INTO events (
        code, title, venue, custom_venue, venue_label, event_date, start_time, end_time, ready_at,
        teacher_name, contact, extra_items, status, assignee, admin_notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', '', '', ?, ?)
      RETURNING id`,
      [
        code,
        data.title,
        data.venue,
        data.customVenue,
        data.venueLabel,
        data.eventDate,
        data.startTime,
        data.endTime,
        data.readyAt,
        data.teacherName,
        data.contact,
        data.extraItems,
        createdAt,
        createdAt,
      ],
    );
    const id = Number(inserted.id);
    for (const item of data.items) {
      await db.run(
        `INSERT INTO event_items (event_id, group_name, item_key, label, quantity, option_value, note)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [id, item.groupName, item.itemKey, item.label, item.quantity, item.optionValue, item.note],
      );
    }
    for (const photo of data.photos) {
      await db.run(
        `INSERT INTO photos (entity_type, entity_id, kind, mime, data, created_at) VALUES ('event', ?, 'layout', ?, ?, ?)`,
        [id, photo.mime, photo.data, createdAt],
      );
    }
    await db.run(
      `INSERT INTO status_logs (entity_type, entity_id, status, note, actor, created_at)
       VALUES ('event', ?, 'pending', 'รับคำขอเข้าระบบ', ?, ?)`,
      [id, data.teacherName, createdAt],
    );
    return getEventById(db, id, { admin: true });
  });
}

export async function listEvents(db, query, { admin = false } = {}) {
  const where = ["NOT EXISTS (SELECT 1 FROM trashed_jobs t WHERE t.code = events.code)"];
  const params = [];
  const term = likeTerm(query.q);
  if (term) {
    where.push(
      `(code LIKE ? ESCAPE '\\' OR title LIKE ? ESCAPE '\\' OR venue_label LIKE ? ESCAPE '\\' OR teacher_name LIKE ? ESCAPE '\\' OR assignee LIKE ? ESCAPE '\\')`,
    );
    params.push(term, term, term, term, term);
  }
  if (query.status) {
    assertStatus(query.status);
    where.push("status = ?");
    params.push(query.status);
  }
  if (query.venue) {
    where.push("(venue = ? OR venue_label LIKE ? ESCAPE '\\')");
    params.push(String(query.venue).slice(0, 80), likeTerm(query.venue));
  }
  if (query.from) {
    where.push("event_date >= ?");
    params.push(String(query.from).slice(0, 10));
  }
  if (query.to) {
    where.push("event_date <= ?");
    params.push(String(query.to).slice(0, 10));
  }
  const limit = Math.min(Math.max(Number(query.limit) || (admin ? 200 : 100), 1), 5000);
  const offset = Math.min(Math.max(Number(query.offset) || 0, 0), 100000);
  const sqlWhere = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const totalRow = await db.get(`SELECT COUNT(*) AS n FROM events ${sqlWhere}`, params);
  const rows = await db.all(
    `SELECT ${EVENT_COLUMNS} FROM events ${sqlWhere} ORDER BY event_date ASC, start_time ASC LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  );
  const items = [];
  for (const row of rows) {
    const itemRows = await db.all(
      `SELECT group_name, item_key, label, quantity, option_value, note FROM event_items WHERE event_id = ? ORDER BY id`,
      [row.id],
    );
    items.push(mapEvent(row, { admin, items: itemRows }));
  }
  return { total: Number(totalRow.n), items };
}

export async function calendarEvents(db, from, to) {
  const start = parseDate(from, "วันเริ่ม");
  const end = parseDate(to, "วันสิ้นสุด");
  const rows = await db.all(
    `SELECT code, title, venue_label, event_date, start_time, end_time, status, teacher_name
     FROM events WHERE event_date >= ? AND event_date <= ? AND NOT EXISTS (SELECT 1 FROM trashed_jobs t WHERE t.code = events.code) ORDER BY event_date, start_time`,
    [start, end],
  );
  return rows.map((row) => ({
    code: row.code,
    title: row.title,
    venueLabel: row.venue_label,
    eventDate: row.event_date,
    startTime: row.start_time,
    endTime: row.end_time,
    status: row.status,
    statusLabel: labelStatus(row.status),
    teacherName: row.teacher_name,
  }));
}

export async function getEventByCode(db, code, { admin = false } = {}) {
  const row = await db.get(`SELECT ${EVENT_COLUMNS} FROM events WHERE code = ? AND NOT EXISTS (SELECT 1 FROM trashed_jobs t WHERE t.code = events.code)`, [code]);
  if (!row) throw new HttpError(404, "ไม่พบคำขอจัดสถานที่");
  return hydrateEvent(db, row, { admin });
}

async function getEventById(db, id, options) {
  const row = await db.get(`SELECT ${EVENT_COLUMNS} FROM events WHERE id = ?`, [id]);
  if (!row) throw new HttpError(404, "ไม่พบคำขอจัดสถานที่");
  return hydrateEvent(db, row, options);
}

async function hydrateEvent(db, row, { admin }) {
  const items = await db.all(
    `SELECT group_name, item_key, label, quantity, option_value, note FROM event_items WHERE event_id = ? ORDER BY id`,
    [row.id],
  );
  const photos = await db.all(
    `SELECT id, kind, mime, data, created_at FROM photos WHERE entity_type = 'event' AND entity_id = ? ORDER BY id`,
    [row.id],
  );
  const logs = await db.all(
    `SELECT status, note, actor, created_at FROM status_logs WHERE entity_type = 'event' AND entity_id = ? ORDER BY id`,
    [row.id],
  );
  return mapEvent(row, { admin, items, photos, logs, detailed: true });
}

export async function updateEvent(db, code, input, now = new Date()) {
  const current = await db.get(`SELECT ${EVENT_COLUMNS} FROM events WHERE code = ? AND NOT EXISTS (SELECT 1 FROM trashed_jobs t WHERE t.code = events.code)`, [code]);
  if (!current) throw new HttpError(404, "ไม่พบคำขอจัดสถานที่");
  const patch = {};
  if (input.status != null && input.status !== "") {
    assertStatus(input.status);
    patch.status = input.status;
  }
  if (input.assignee != null) patch.assignee = optionalText(input.assignee, 100, "ชื่อผู้รับผิดชอบ");
  if (input.adminNotes != null) patch.admin_notes = optionalText(input.adminNotes, 4000, "บันทึกเจ้าหน้าที่");
  if (!Object.keys(patch).length) throw new HttpError(400, "ไม่มีข้อมูลที่ต้องการบันทึก");
  const updatedAt = now.toISOString();
  patch.updated_at = updatedAt;
  const fields = Object.keys(patch);
  await db.transaction(async () => {
    await db.run(
      `UPDATE events SET ${fields.map((field) => `${field} = ?`).join(", ")} WHERE id = ?`,
      [...fields.map((field) => patch[field]), current.id],
    );
    if (patch.status && patch.status !== current.status) {
      await db.run(
        `INSERT INTO status_logs (entity_type, entity_id, status, note, actor, created_at)
         VALUES ('event', ?, ?, ?, 'ฝ่ายอาคารสถานที่', ?)`,
        [current.id, patch.status, "", updatedAt],
      );
    }
  });
  const event = await getEventById(db, current.id, { admin: true });
  return { event, statusChanged: Boolean(patch.status && patch.status !== current.status), previousStatus: current.status };
}

export async function addEventPhoto(db, code, dataUrl, now = new Date()) {
  const current = await db.get("SELECT id FROM events WHERE code = ? AND NOT EXISTS (SELECT 1 FROM trashed_jobs t WHERE t.code = events.code)", [code]);
  if (!current) throw new HttpError(404, "ไม่พบคำขอจัดสถานที่");
  const [photo] = parsePhotos([dataUrl], { max: 1, field: "รูปหลังดำเนินงาน" });
  const count = await db.get(
    `SELECT COUNT(*) AS n FROM photos WHERE entity_type = 'event' AND entity_id = ? AND kind = 'after'`,
    [current.id],
  );
  if (Number(count.n) >= 4) throw new HttpError(400, "แนบรูปหลังดำเนินงานได้ไม่เกิน 4 รูป");
  const createdAt = now.toISOString();
  await db.run(
    `INSERT INTO photos (entity_type, entity_id, kind, mime, data, created_at) VALUES ('event', ?, 'after', ?, ?, ?)`,
    [current.id, photo.mime, photo.data, createdAt],
  );
  await db.run("UPDATE events SET updated_at = ? WHERE id = ?", [createdAt, current.id]);
  return getEventById(db, current.id, { admin: true });
}

function mapEvent(row, { admin, items = [], photos = [], logs = [], detailed = false }) {
  const dto = {
    id: Number(row.id),
    code: row.code,
    title: row.title,
    venue: row.venue,
    venueLabel: row.venue_label,
    eventDate: row.event_date,
    startTime: row.start_time,
    endTime: row.end_time,
    readyAt: row.ready_at,
    teacherName: row.teacher_name,
    status: row.status,
    statusLabel: labelStatus(row.status),
    assignee: row.assignee,
    adminNotes: row.admin_notes,
    extraItems: row.extra_items,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    items: items.map((item) => ({
      groupName: item.group_name,
      key: item.item_key,
      label: item.label,
      quantity: Number(item.quantity),
      option: item.option_value,
      note: item.note,
    })),
    itemSummary: summarizeItems(items, row.extra_items),
  };
  if (admin) dto.contact = row.contact;
  if (detailed) {
    dto.photos = photos.map((photo) => ({
      id: Number(photo.id),
      kind: photo.kind,
      url: `data:${photo.mime};base64,${photo.data}`,
      createdAt: photo.created_at,
    }));
    dto.timeline = logs.map((log) => ({
      status: log.status,
      statusLabel: labelStatus(log.status),
      note: log.note,
      actor: log.actor,
      createdAt: log.created_at,
    }));
  }
  if (!admin) delete dto.id;
  return dto;
}

function mapConflict(row) {
  return {
    code: row.code,
    title: row.title,
    venueLabel: row.venue_label,
    eventDate: row.event_date,
    startTime: row.start_time,
    endTime: row.end_time,
    teacherName: row.teacher_name,
    status: row.status,
    statusLabel: labelStatus(row.status),
  };
}

export function summarizeItems(items, extra) {
  const parts = items.map((item) => {
    const option = item.option_value || item.option ? ` ${item.option_value || item.option}` : "";
    return `${item.label}${option} x${item.quantity}`;
  });
  if (extra) parts.push(extra);
  return parts.join(", ");
}

function labelStatus(status) {
  return EVENT_STATUSES.find((item) => item.key === status)?.label || status;
}

function assertStatus(status) {
  if (!EVENT_STATUSES.some((item) => item.key === status)) throw new HttpError(400, "สถานะไม่ถูกต้อง");
}
