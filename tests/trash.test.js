import test from "node:test";
import assert from "node:assert/strict";
import { openDatabase, migrate } from "../src/db.js";
import { createRepair, listRepairs, getRepairByCode, updateRepair, addRepairPhoto, repairRowsForCsv } from "../src/repairs.js";
import { createEvent, listEvents, getEventByCode, updateEvent, addEventPhoto, calendarEvents, findConflicts } from "../src/events.js";
import { moveToTrash, restoreFromTrash, listTrash } from "../src/trash.js";

const image = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aJZkAAAAASUVORK5CYII=";

test("trash keeps job history and photos; hides lists, details, calendar, conflicts and exports until restored", async () => {
  const db = await openDatabase({ databaseUrl: "", sqlitePath: ":memory:" });
  try {
    await migrate(db);
    const repair = await createRepair(db, {
      locationMode: "classroom", grade: "ป.3", room: "2", categoryKey: "electric",
      item: "หลอดไฟ", urgency: "high", reporterName: "ครูทดสอบ",
      description: "ทดสอบหลอดไฟ", photos: [image],
    });
    const event = await createEvent(db, {
      title: "ทดสอบจัดงาน", venue: "หอประชุม", eventDate: "2027-01-20",
      startTime: "08:30", endTime: "11:30", readyAt: "2027-01-20T07:30",
      teacherName: "ครูทดสอบ", contact: "ทดสอบ", items: [{ key: "student_chair", quantity: 8 }],
      photos: [image],
    });
    await updateRepair(db, repair.code, { status: "accepted" });
    await updateEvent(db, event.code, { status: "accepted" });
    const beforeRepair = await getRepairByCode(db, repair.code, { admin: true });
    const beforeEvent = await getEventByCode(db, event.code, { admin: true });
    const conflict = { venue: "หอประชุม", customVenue: "", eventDate: "2027-01-20" };
    assert.equal((await findConflicts(db, conflict)).length, 1);
    await migrate(db); // additive migration can run again for a populated database
    assert.equal((await listRepairs(db, {})).total, 1);
    await moveToTrash(db, "repairs", repair.code);
    await moveToTrash(db, "events", event.code);
    await moveToTrash(db, "repairs", repair.code); // repeated request is idempotent
    assert.equal((await listTrash(db)).total, 2);
    assert.deepEqual(new Set((await listTrash(db)).items.map(x => x.code)), new Set([repair.code,event.code]));
    for (const admin of [true,false]) {
      assert.equal((await listRepairs(db, {}, {admin})).total,0);
      assert.equal((await listEvents(db, {}, {admin})).total,0);
      await assert.rejects(getRepairByCode(db,repair.code,{admin}), {status:404});
      await assert.rejects(getEventByCode(db,event.code,{admin}), {status:404});
    }
    assert.equal((await repairRowsForCsv(db, {})).length,0);
    assert.equal((await calendarEvents(db,"2027-01-01","2027-01-31")).length,0);
    assert.equal((await findConflicts(db, conflict)).length,0);
    await assert.rejects(updateRepair(db,repair.code,{assignee:"A"}), {status:404});
    await assert.rejects(updateEvent(db,event.code,{assignee:"A"}), {status:404});
    await assert.rejects(addRepairPhoto(db,repair.code,image), {status:404});
    await assert.rejects(addEventPhoto(db,event.code,image), {status:404});
    await assert.rejects(moveToTrash(db,"repairs","RP-2026-9999"), {status:404});
    await assert.rejects(restoreFromTrash(db,"events",repair.code), {status:404});
    await restoreFromTrash(db,"repairs",repair.code);
    await restoreFromTrash(db,"events",event.code);
    assert.deepEqual(await getRepairByCode(db,repair.code,{admin:true}),beforeRepair);
    assert.deepEqual(await getEventByCode(db,event.code,{admin:true}),beforeEvent);
    assert.equal((await listTrash(db)).total,0);
    assert.equal((await calendarEvents(db,"2027-01-01","2027-01-31")).length,1);
    assert.equal((await findConflicts(db,conflict)).length,1);
  } finally { await db.close(); }
});
