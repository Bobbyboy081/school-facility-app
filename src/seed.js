import { createEvent } from "./events.js";
import { createRepair } from "./repairs.js";
import { bangkokToday } from "./util.js";

export async function seedDemo(db) {
  const repairs = await db.get("SELECT COUNT(*) AS n FROM repairs");
  const events = await db.get("SELECT COUNT(*) AS n FROM events");
  if (Number(repairs.n) > 0 || Number(events.n) > 0) return;
  const today = bangkokToday();
  await createRepair(db, {
    locationMode: "classroom",
    grade: "ป.3",
    room: "2",
    categoryKey: "electric",
    item: "หลอดไฟ",
    urgency: "high",
    reporterName: "ครูมาลี ใจดี",
    contact: "0812345678",
    description: "หลอดไฟแถวกลางห้องกระพริบแล้วดับ ทั้งแถวใช้การไม่ได้ตั้งแต่เช้า",
  });
  await createRepair(db, {
    locationMode: "common",
    commonArea: "ห้องน้ำนักเรียน",
    categoryKey: "plumbing",
    item: "ก๊อกน้ำ",
    urgency: "normal",
    reporterName: "ครูสมชาย รักษา",
    contact: "",
    description: "ก๊อกอ่างล้างมือตัวขวากดแล้วน้ำไม่ไหล",
  });
  const eventDate = addDays(today, 14);
  await createEvent(db, {
    title: "วันไหว้ครู",
    venue: "หอประชุม",
    eventDate,
    startTime: "08:30",
    endTime: "11:30",
    readyAt: `${eventDate}T07:30`,
    teacherName: "ครูวิไล จัดงาน",
    contact: "0890001122",
    extraItems: "ขอความช่วยเหลือจัดแถวเก้าอี้ให้ตรงทางเดินกลาง",
    items: [
      { key: "student_chair", quantity: 80 },
      { key: "altar", quantity: 1, option: "หมู่ 9" },
      { key: "national_flag", quantity: 1 },
      { key: "wireless_mic", quantity: 2 },
      { key: "sound", quantity: 1 },
    ],
    confirmConflict: true,
  });
}

function addDays(isoDate, days) {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}
