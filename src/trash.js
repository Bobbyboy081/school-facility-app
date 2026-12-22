import { HttpError } from "./util.js";

function tableFor(kind) {
  if (kind !== "repairs" && kind !== "events") throw new HttpError(400, "ประเภทใบงานไม่ถูกต้อง");
  return kind;
}

// Only write a marker; original jobs, photos, status history and counters stay untouched.
export async function moveToTrash(db, kind, code, now = new Date()) {
  const table = tableFor(kind);
  return db.transaction(async () => {
    const row = await db.get(`SELECT code FROM ${table} WHERE code = ?`, [code]);
    if (!row) throw new HttpError(404, "ไม่พบใบงาน");
    await db.run("INSERT INTO trashed_jobs (code, deleted_at) VALUES (?, ?) ON CONFLICT (code) DO NOTHING", [code, now.toISOString()]);
    return { ok: true, code };
  });
}

export async function restoreFromTrash(db, kind, code) {
  const table = tableFor(kind);
  return db.transaction(async () => {
    const row = await db.get(`SELECT code FROM ${table} WHERE code = ?`, [code]);
    if (!row) throw new HttpError(404, "ไม่พบใบงาน");
    await db.run("DELETE FROM trashed_jobs WHERE code = ?", [code]);
    return { ok: true, code };
  });
}

export async function listTrash(db, query = {}) {
  const limit = 50;
  const offset = Math.max(0, Math.min(100000, Math.floor(Number(query.offset) || 0)));
  const total = await db.get("SELECT COUNT(*) AS n FROM trashed_jobs");
  const rows = await db.all(`
    SELECT * FROM (
    SELECT t.code, t.deleted_at, 'repairs' AS kind, r.item_label AS title,
      r.location_label AS location, r.reporter_name AS reporter
      FROM trashed_jobs t JOIN repairs r ON r.code = t.code
    UNION ALL
    SELECT t.code, t.deleted_at, 'events' AS kind, e.title,
      e.venue_label AS location, e.teacher_name AS reporter
      FROM trashed_jobs t JOIN events e ON e.code = t.code
    ) AS jobs ORDER BY deleted_at DESC, code DESC LIMIT ? OFFSET ?`, [limit, offset]);
  return { total: Number(total.n), limit, offset, items: rows.map(row => ({
    code: row.code, deletedAt: row.deleted_at, kind: row.kind,
    title: row.title, location: row.location, reporter: row.reporter,
  })) };
}
