import { CATEGORIES, GRADES, OTHER_ITEM, URGENCY, equipmentByKey } from "./catalog.js";

export class HttpError extends Error {
  constructor(status, message, extra) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

export function bangkokToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function bangkokYear(now = new Date()) {
  return Number(bangkokToday(now).slice(0, 4));
}

export function bangkokMonthRange(now = new Date()) {
  const [year, month] = bangkokToday(now).split("-").map(Number);
  const start = zonedStart(year, month, 1);
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  const end = zonedStart(nextYear, nextMonth, 1);
  return { start, end, label: `${year}-${String(month).padStart(2, "0")}` };
}

function zonedStart(year, month, day) {
  return new Date(Date.UTC(year, month - 1, day, -7, 0, 0)).toISOString();
}

export function cleanText(value, { max = 500, min = 0, field = "ข้อมูล" } = {}) {
  const text = String(value ?? "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .trim();
  if (text.length < min) throw new HttpError(400, `กรุณากรอก${field}`);
  if (text.length > max) throw new HttpError(400, `${field}ยาวเกินกำหนด`);
  return text;
}

export function optionalText(value, max, field) {
  if (value == null || String(value).trim() === "") return "";
  return cleanText(value, { max, min: 0, field });
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function parseDate(value, field) {
  const text = cleanText(value, { max: 10, min: 10, field });
  if (!DATE_RE.test(text) || Number.isNaN(Date.parse(`${text}T00:00:00`))) {
    throw new HttpError(400, `${field}ไม่ถูกต้อง`);
  }
  return text;
}

export function parseTime(value, field) {
  const text = cleanText(value, { max: 5, min: 5, field });
  if (!TIME_RE.test(text)) throw new HttpError(400, `${field}ไม่ถูกต้อง`);
  return text;
}

export function parseDateTimeLocal(value, field) {
  const text = cleanText(value, { max: 16, min: 16, field });
  const match = /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):[0-5]\d$/.exec(text);
  if (!match || Number.isNaN(Date.parse(text))) throw new HttpError(400, `${field}ไม่ถูกต้อง`);
  return text;
}

export function assertReadyBeforeStart(eventDate, startTime, readyAt) {
  const start = `${eventDate}T${startTime}`;
  if (readyAt > start) {
    throw new HttpError(400, "วันเวลาที่ต้องจัดเสร็จควรอยู่ก่อนหรือตรงกับเวลาเริ่มกิจกรรม");
  }
}

export function parseImage(dataUrl) {
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\r\n]+)$/.exec(String(dataUrl || ""));
  if (!match) throw new HttpError(400, "รองรับเฉพาะรูป JPEG, PNG หรือ WebP");
  const base64 = match[2].replace(/\s/g, "");
  let bytes;
  try {
    bytes = Buffer.from(base64, "base64");
  } catch {
    throw new HttpError(400, "ไฟล์รูปไม่ถูกต้อง");
  }
  if (bytes.length < 32 || bytes.length > 1_500_000) {
    throw new HttpError(400, "รูปมีขนาดไม่เหมาะสม กรุณาถ่ายใหม่หรือลดขนาดรูป");
  }
  const mime = match[1] === "image/jpg" ? "image/jpeg" : match[1];
  if (!magicOk(mime, bytes)) throw new HttpError(400, "ไฟล์รูปไม่ถูกต้อง");
  return { mime, data: base64 };
}

function magicOk(mime, bytes) {
  if (mime === "image/jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mime === "image/png") return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  if (mime === "image/webp") {
    return bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
  }
  return false;
}

export function parsePhotos(list, { max = 4, field = "รูปถ่าย" } = {}) {
  if (list == null) return [];
  if (!Array.isArray(list)) throw new HttpError(400, `${field}ไม่ถูกต้อง`);
  if (list.length > max) throw new HttpError(400, `แนบ${field}ได้ไม่เกิน ${max} รูป`);
  return list.map((item) => parseImage(item));
}

export function normalizeRepairLocation(input) {
  const mode = input.locationMode === "common" ? "common" : input.locationMode === "classroom" ? "classroom" : "";
  if (!mode) throw new HttpError(400, "กรุณาเลือกประเภทสถานที่");
  if (mode === "classroom") {
    const grade = cleanText(input.grade, { max: 8, min: 1, field: "ระดับชั้น" });
    if (!GRADES.includes(grade)) throw new HttpError(400, "ระดับชั้นไม่ถูกต้อง");
    const room = cleanText(input.room, { max: 40, min: 1, field: "ห้อง" });
    if (!/^[\u0E00-\u0E7Fa-zA-Z0-9 .\-\/()]{1,40}$/.test(room)) {
      throw new HttpError(400, "เลขห้องหรือชื่อห้องไม่ถูกต้อง");
    }
    return {
      locationMode: "classroom",
      grade,
      room,
      commonArea: "",
      customLocation: "",
      locationLabel: `${grade}/${room}`,
    };
  }
  const commonArea = cleanText(input.commonArea, { max: 80, min: 1, field: "พื้นที่ส่วนกลาง" });
  const allowed = [
    "หอประชุม",
    "ลานอเนกประสงค์",
    "สนามกีฬา",
    "ห้องดนตรี",
    "ห้องสมุด",
    "ห้องคอมพิวเตอร์",
    "โรงอาหาร",
    "ห้องธุรการ",
    "ห้องพยาบาล",
    "ห้องน้ำนักเรียน",
    "ห้องน้ำครู",
    "หน้าเสาธง",
    OTHER_ITEM,
  ];
  if (!allowed.includes(commonArea)) throw new HttpError(400, "พื้นที่ส่วนกลางไม่ถูกต้อง");
  let customLocation = "";
  let locationLabel = commonArea;
  if (commonArea === OTHER_ITEM) {
    customLocation = cleanText(input.customLocation, { max: 120, min: 1, field: "ชื่อพื้นที่" });
    locationLabel = customLocation;
  }
  return {
    locationMode: "common",
    grade: "",
    room: "",
    commonArea,
    customLocation,
    locationLabel,
  };
}

export function normalizeRepairItem(input) {
  const category = CATEGORIES.find((item) => item.key === input.categoryKey);
  if (!category) throw new HttpError(400, "กรุณาเลือกหมวดหมู่");
  const choice = cleanText(input.item, { max: 80, min: 1, field: "รายการที่ชำรุด" });
  if (!category.items.includes(choice)) throw new HttpError(400, "รายการที่ชำรุดไม่ตรงกับหมวดหมู่");
  let itemLabel = choice;
  if (choice === OTHER_ITEM) {
    itemLabel = cleanText(input.customItem, { max: 120, min: 1, field: "รายละเอียดรายการ" });
  }
  const urgency = URGENCY.find((item) => item.key === input.urgency);
  if (!urgency) throw new HttpError(400, "กรุณาเลือกระดับความเร่งด่วน");
  return { category, itemChoice: choice, itemLabel, urgency };
}

export function normalizeEquipment(items) {
  if (items == null) return [];
  if (!Array.isArray(items)) throw new HttpError(400, "รายการอุปกรณ์ไม่ถูกต้อง");
  const seen = new Set();
  const normalized = [];
  for (const raw of items) {
    if (!raw || typeof raw !== "object") throw new HttpError(400, "รายการอุปกรณ์ไม่ถูกต้อง");
    const found = equipmentByKey(raw.key);
    if (!found) throw new HttpError(400, "มีรายการอุปกรณ์ที่ระบบไม่รู้จัก");
    if (seen.has(raw.key)) throw new HttpError(400, "รายการอุปกรณ์ซ้ำ");
    seen.add(raw.key);
    const quantity = Number(raw.quantity);
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > 500) {
      throw new HttpError(400, "จำนวนอุปกรณ์ต้องเป็นจำนวนเต็มไม่เกิน 500");
    }
    if (quantity === 0) continue;
    let option = optionalText(raw.option, 40, "ตัวเลือกอุปกรณ์");
    if (found.item.options) {
      if (!found.item.options.includes(option)) {
        throw new HttpError(400, `กรุณาเลือกขนาดของ${found.item.label}`);
      }
    } else {
      option = "";
    }
    const note = optionalText(raw.note, 300, "หมายเหตุอุปกรณ์");
    normalized.push({
      groupName: found.group.label,
      itemKey: found.item.key,
      label: found.item.label,
      quantity,
      optionValue: option,
      note,
    });
  }
  return normalized;
}

export function likeTerm(value) {
  const text = String(value ?? "").trim().slice(0, 80);
  if (!text) return "";
  return `%${text.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`;
}

export function csvEscape(value) {
  const text = value == null ? "" : String(value);
  if (/[",\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function toCsv(headers, rows) {
  const lines = [headers.map((header) => csvEscape(header.label)).join(",")];
  for (const row of rows) {
    lines.push(headers.map((header) => csvEscape(row[header.key])).join(","));
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

export function codePattern(prefix) {
  return new RegExp(`^${prefix}-\\d{4}-\\d{4}$`);
}
