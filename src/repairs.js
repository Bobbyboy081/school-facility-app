import { REPAIR_STATUSES, URGENCY, labelOf } from "./catalog.js";
import { nextCode } from "./db.js";
import {
  HttpError,
  bangkokToday,
  cleanText,
  likeTerm,
  normalizeRepairItem,
  normalizeRepairLocation,
  optionalText,
  parsePhotos,
} from "./util.js";

const REPAIR_COLUMNS = `id, code, location_mode, grade, room, common_area, custom_location, location_label,
  category_key, category_label, item_choice, item_label, reporter_name, contact, urgency, description,
  status, assignee, admin_notes, created_at, updated_at, created_on`;

export async function createRepair(db, input, now = new Date()) {
  const location = normalizeRepairLocation(input || {});
  const item = normalizeRepairItem(input || {});
  const reporterName = cleanText(input.reporterName, { max: 100, min: 2, field: "ชื่อครูผู้แจ้ง" });
  const contact = optionalText(input.contact, 100, "ช่องทางติดต่อ");
  const description = cleanText(input.description, { max: 4000, min: 3, field: "รายละเอียดอาการเสีย" });
  const photos = parsePhotos(input.photos, { max: 4, field: "รูปหน้างาน" });
  const createdAt = now.toISOString();
  const createdOn = bangkokToday(now);

  return db.transaction(async () => {
    const code = await nextCode(db, "RP", now);
    const inserted = await db.get(
      `INSERT INTO repairs (
        code, location_mode, grade, room, common_area, custom_location, location_label,
        category_key, category_label, item_choice, item_label, reporter_name, contact, urgency,
        description, status, assignee, admin_notes, created_at, updated_at, created_on
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', '', '', ?, ?, ?)
      RETURNING id`,
      [
        code,
        location.locationMode,
        location.grade,
        location.room,
        location.commonArea,
        location.customLocation,
        location.locationLabel,
        item.category.key,
        item.category.label,
        item.itemChoice,
        item.itemLabel,
        reporterName,
        contact,
        item.urgency.key,
        description,
        createdAt,
        createdAt,
        createdOn,
      ],
    );
    const id = Number(inserted.id);
    for (const photo of photos) {
      await db.run(
        `INSERT INTO photos (entity_type, entity_id, kind, mime, data, created_at) VALUES ('repair', ?, 'before', ?, ?, ?)`,
        [id, photo.mime, photo.data, createdAt],
      );
    }
    await db.run(
      `INSERT INTO status_logs (entity_type, entity_id, status, note, actor, created_at)
       VALUES ('repair', ?, 'pending', 'รับเรื่องเข้าระบบ', ?, ?)`,
      [id, reporterName, createdAt],
    );
    return getRepairById(db, id, { admin: true });
  });
}

export async function listRepairs(db, query, { admin = false } = {}) {
  const where = ["NOT EXISTS (SELECT 1 FROM trashed_jobs t WHERE t.code = repairs.code)"];
  const params = [];
  const term = likeTerm(query.q);
  if (term) {
    where.push(
      `(code LIKE ? ESCAPE '\\' OR location_label LIKE ? ESCAPE '\\' OR reporter_name LIKE ? ESCAPE '\\' OR item_label LIKE ? ESCAPE '\\' OR description LIKE ? ESCAPE '\\' OR assignee LIKE ? ESCAPE '\\')`,
    );
    params.push(term, term, term, term, term, term);
  }
  if (query.status) {
    assertStatus(query.status);
    where.push("status = ?");
    params.push(query.status);
  }
  if (query.urgency) {
    if (!URGENCY.some((item) => item.key === query.urgency)) throw new HttpError(400, "ความเร่งด่วนไม่ถูกต้อง");
    where.push("urgency = ?");
    params.push(query.urgency);
  }
  if (query.category) {
    where.push("category_key = ?");
    params.push(String(query.category).slice(0, 40));
  }
  if (likeTerm(query.location)) {
    where.push("location_label LIKE ? ESCAPE '\\'");
    params.push(likeTerm(query.location));
  }
  if (query.from) {
    where.push("created_on >= ?");
    params.push(String(query.from).slice(0, 10));
  }
  if (query.to) {
    where.push("created_on <= ?");
    params.push(String(query.to).slice(0, 10));
  }
  const limit = clampLimit(query.limit, admin ? 200 : 50);
  const offset = clampOffset(query.offset);
  const sqlWhere = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const totalRow = await db.get(`SELECT COUNT(*) AS n FROM repairs ${sqlWhere}`, params);
  const rows = await db.all(
    `SELECT ${REPAIR_COLUMNS},
      (SELECT COUNT(*) FROM photos p WHERE p.entity_type = 'repair' AND p.entity_id = repairs.id AND p.kind = 'before') AS before_count,
      (SELECT COUNT(*) FROM photos p WHERE p.entity_type = 'repair' AND p.entity_id = repairs.id AND p.kind = 'after') AS after_count
     FROM repairs ${sqlWhere}
     ORDER BY created_at DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  );
  return {
    total: Number(totalRow.n),
    items: rows.map((row) => mapRepair(row, { admin, photos: false })),
  };
}

export async function getRepairByCode(db, code, { admin = false } = {}) {
  const row = await db.get(`SELECT ${REPAIR_COLUMNS} FROM repairs WHERE code = ? AND NOT EXISTS (SELECT 1 FROM trashed_jobs t WHERE t.code = repairs.code)`, [code]);
  if (!row) throw new HttpError(404, "ไม่พบใบแจ้งซ่อม");
  return hydrateRepair(db, row, { admin });
}

async function getRepairById(db, id, options) {
  const row = await db.get(`SELECT ${REPAIR_COLUMNS} FROM repairs WHERE id = ?`, [id]);
  if (!row) throw new HttpError(404, "ไม่พบใบแจ้งซ่อม");
  return hydrateRepair(db, row, options);
}

async function hydrateRepair(db, row, { admin }) {
  const photos = await db.all(
    `SELECT id, kind, mime, data, created_at FROM photos WHERE entity_type = 'repair' AND entity_id = ? ORDER BY id`,
    [row.id],
  );
  const logs = await db.all(
    `SELECT status, note, actor, created_at FROM status_logs WHERE entity_type = 'repair' AND entity_id = ? ORDER BY id`,
    [row.id],
  );
  return mapRepair(row, { admin, photos: true, photoRows: photos, logs });
}

export async function updateRepair(db, code, input, now = new Date()) {
  const current = await db.get(`SELECT ${REPAIR_COLUMNS} FROM repairs WHERE code = ? AND NOT EXISTS (SELECT 1 FROM trashed_jobs t WHERE t.code = repairs.code)`, [code]);
  if (!current) throw new HttpError(404, "ไม่พบใบแจ้งซ่อม");
  const patch = {};
  let nextStatus = current.status;
  if (input.status != null && input.status !== "") {
    assertStatus(input.status);
    nextStatus = input.status;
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
      `UPDATE repairs SET ${fields.map((field) => `${field} = ?`).join(", ")} WHERE id = ?`,
      [...fields.map((field) => patch[field]), current.id],
    );
    if (patch.status && patch.status !== current.status) {
      await db.run(
        `INSERT INTO status_logs (entity_type, entity_id, status, note, actor, created_at)
         VALUES ('repair', ?, ?, ?, 'ฝ่ายอาคารสถานที่', ?)`,
        [current.id, patch.status, "", updatedAt],
      );
    }
  });
  const repair = await getRepairById(db, current.id, { admin: true });
  return { repair, statusChanged: Boolean(patch.status && patch.status !== current.status), previousStatus: current.status };
}

export async function addRepairPhoto(db, code, dataUrl, now = new Date()) {
  const current = await db.get("SELECT id FROM repairs WHERE code = ? AND NOT EXISTS (SELECT 1 FROM trashed_jobs t WHERE t.code = repairs.code)", [code]);
  if (!current) throw new HttpError(404, "ไม่พบใบแจ้งซ่อม");
  const [photo] = parsePhotos([dataUrl], { max: 1, field: "รูปหลังดำเนินงาน" });
  const count = await db.get(
    `SELECT COUNT(*) AS n FROM photos WHERE entity_type = 'repair' AND entity_id = ? AND kind = 'after'`,
    [current.id],
  );
  if (Number(count.n) >= 4) throw new HttpError(400, "แนบรูปหลังดำเนินงานได้ไม่เกิน 4 รูป");
  const createdAt = now.toISOString();
  await db.run(
    `INSERT INTO photos (entity_type, entity_id, kind, mime, data, created_at) VALUES ('repair', ?, 'after', ?, ?, ?)`,
    [current.id, photo.mime, photo.data, createdAt],
  );
  await db.run("UPDATE repairs SET updated_at = ? WHERE id = ?", [createdAt, current.id]);
  return getRepairById(db, current.id, { admin: true });
}

export async function repairRowsForCsv(db, query) {
  const { items } = await listRepairs(db, { ...query, limit: 5000, offset: 0 }, { admin: true });
  return items;
}

function mapRepair(row, { admin, photos, photoRows = [], logs = [] }) {
  const dto = {
    id: Number(row.id),
    code: row.code,
    locationMode: row.location_mode,
    locationLabel: row.location_label,
    grade: row.grade,
    room: row.room,
    commonArea: row.common_area,
    categoryKey: row.category_key,
    categoryLabel: row.category_label,
    itemChoice: row.item_choice,
    itemLabel: row.item_label,
    reporterName: row.reporter_name,
    urgency: row.urgency,
    urgencyLabel: labelOf(URGENCY, row.urgency),
    description: row.description,
    status: row.status,
    statusLabel: labelOf(REPAIR_STATUSES, row.status),
    assignee: row.assignee,
    adminNotes: row.admin_notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    createdOn: row.created_on,
    beforeCount: row.before_count != null ? Number(row.before_count) : undefined,
    afterCount: row.after_count != null ? Number(row.after_count) : undefined,
  };
  if (admin) dto.contact = row.contact;
  if (photos) {
    dto.photos = photoRows.map((photo) => ({
      id: Number(photo.id),
      kind: photo.kind,
      url: `data:${photo.mime};base64,${photo.data}`,
      createdAt: photo.created_at,
    }));
    dto.timeline = logs.map((log) => ({
      status: log.status,
      statusLabel: labelOf(REPAIR_STATUSES, log.status),
      note: log.note,
      actor: log.actor,
      createdAt: log.created_at,
    }));
    delete dto.beforeCount;
    delete dto.afterCount;
  }
  if (!admin) delete dto.id;
  return dto;
}

function assertStatus(status) {
  if (!REPAIR_STATUSES.some((item) => item.key === status)) throw new HttpError(400, "สถานะไม่ถูกต้อง");
}

function clampLimit(value, fallback) {
  const number = Number(value ?? fallback);
  if (!Number.isFinite(number) || number <= 0) return fallback;
  return Math.min(Math.floor(number), 5000);
}

function clampOffset(value) {
  const number = Number(value ?? 0);
  if (!Number.isFinite(number) || number < 0) return 0;
  return Math.min(Math.floor(number), 100000);
}
