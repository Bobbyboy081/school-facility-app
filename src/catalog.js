export const SCHOOL = {
  name: "โรงเรียนอนุบาลเคหะบางพลี",
  subtitle: "(๑๐ ปี สปช.)",
  system: "ระบบอาคารสถานที่และครุภัณฑ์",
};

export const GRADES = ["อ.1", "อ.2", "อ.3", "ป.1", "ป.2", "ป.3", "ป.4", "ป.5", "ป.6"];

export const COMMON_AREAS = [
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
  "อื่นๆ (ระบุเอง)",
];

export const VENUES = ["หอประชุม", "ลานอเนกประสงค์", "สนามกีฬา", "ห้องประชุม", "หน้าเสาธง", "อื่นๆ"];

export const OTHER_ITEM = "อื่นๆ (ระบุเอง)";

export const CATEGORIES = [
  {
    key: "electric",
    label: "ไฟฟ้า & แอร์/พัดลม",
    items: ["หลอดไฟ", "พัดลม", "แอร์ไม่เย็น/น้ำหยด", "ปลั๊กไฟ", "สวิตช์", "เบรกเกอร์", OTHER_ITEM],
  },
  {
    key: "furniture",
    label: "เฟอร์นิเจอร์ห้องเรียน",
    items: ["โต๊ะ-เก้าอี้นักเรียน", "โต๊ะครู", "กระดาน", "ตู้/ชั้นวางของ", OTHER_ITEM],
  },
  {
    key: "building",
    label: "อาคาร & โครงสร้าง",
    items: ["ประตู/ลูกบิด/กลอน", "หน้าต่าง/บานเกล็ด", "ฝ้า/เพดาน", "หลังคารั่ว", "พื้นกระเบื้อง", OTHER_ITEM],
  },
  {
    key: "av",
    label: "โสตฯ & ไอที",
    items: ["โปรเจกเตอร์/ทีวี", "ลำโพง/ไมค์", "Wi-Fi/อินเทอร์เน็ต", "คอมพิวเตอร์", OTHER_ITEM],
  },
  {
    key: "plumbing",
    label: "ประปา & ห้องน้ำ",
    items: ["ก๊อกน้ำ", "ชักโครก", "อ่างล้างมือ", "ท่อตัน/น้ำรั่ว", OTHER_ITEM],
  },
  {
    key: "safety",
    label: "สนาม & ความปลอดภัย",
    items: ["รั้ว", "เครื่องเล่น", "กิ่งไม้หัก", "ถังดับเพลิง", "ป้ายอาคาร", OTHER_ITEM],
  },
  {
    key: "other",
    label: "อื่นๆ",
    items: [OTHER_ITEM],
  },
];

export const URGENCY = [
  { key: "high", label: "ด่วนมาก" },
  { key: "normal", label: "ปกติ" },
  { key: "low", label: "รอได้" },
];

export const REPAIR_STATUSES = [
  { key: "pending", label: "รอรับเรื่อง" },
  { key: "accepted", label: "รับเรื่องแล้ว" },
  { key: "repairing", label: "กำลังซ่อม" },
  { key: "waiting_parts", label: "รออะไหล่" },
  { key: "done", label: "เสร็จสิ้น" },
];

export const EVENT_STATUSES = [
  { key: "pending", label: "รอรับเรื่อง" },
  { key: "accepted", label: "รับเรื่องแล้ว" },
  { key: "preparing", label: "กำลังเตรียมสถานที่" },
  { key: "ready", label: "พร้อมใช้งานแล้ว" },
  { key: "cleared", label: "เก็บสถานที่เรียบร้อย" },
];

export const EQUIPMENT = [
  {
    key: "tables",
    label: "โต๊ะ-เก้าอี้",
    items: [
      { key: "reg_table", label: "โต๊ะลงทะเบียน" },
      { key: "vip_table", label: "โต๊ะ VIP/โต๊ะขาวพร้อมผ้าคลุม" },
      { key: "student_chair", label: "เก้าอี้นักเรียน" },
      { key: "plastic_chair", label: "เก้าอี้พลาสติก/ผ้าคลุม" },
      { key: "sofa", label: "โซฟาชุดรับแขก" },
    ],
  },
  {
    key: "ceremony",
    label: "พิธีการ & ธง",
    items: [
      { key: "altar", label: "โต๊ะหมู่บูชา", options: ["หมู่ 5", "หมู่ 7", "หมู่ 9"] },
      { key: "royal_portrait", label: "พระบรมฉายาลักษณ์" },
      { key: "flag_stand", label: "ขาธง" },
      { key: "national_flag", label: "ธงชาติ" },
      { key: "dhamma_flag", label: "ธงธรรมจักร" },
      { key: "scout_flag", label: "ธงลูกเสือ" },
      { key: "school_flag", label: "ธงโรงเรียน" },
      { key: "podium", label: "แท่นโพเดียม" },
    ],
  },
  {
    key: "decor",
    label: "ป้าย & ตกแต่ง",
    items: [
      { key: "vinyl", label: "ติดตั้งป้ายไวนิล", noteLabel: "ขนาดและจุดติดตั้ง" },
      { key: "xstand", label: "ขาตั้งป้าย (X-Stand/Roll-up)" },
      { key: "red_carpet", label: "พรมแดง" },
      { key: "arch", label: "ซุ้มตกแต่ง/ดอกไม้" },
    ],
  },
  {
    key: "av",
    label: "เครื่องเสียง & ไฟฟ้า",
    items: [
      { key: "sound", label: "เครื่องเสียง/ลำโพง" },
      { key: "wireless_mic", label: "ไมค์ลอย" },
      { key: "wired_mic", label: "ไมค์สาย/ขาไมค์" },
      { key: "projector", label: "โปรเจกเตอร์/จอ" },
      { key: "power_strip", label: "ปลั๊กพ่วง" },
      { key: "mist_fan", label: "พัดลมไอน้ำ/พัดลมตั้งพื้น" },
      { key: "tent", label: "เต็นท์ผ้าใบ" },
    ],
  },
];

export function labelOf(list, key) {
  return list.find((item) => item.key === key)?.label || key;
}

export function equipmentByKey(key) {
  for (const group of EQUIPMENT) {
    const item = group.items.find((entry) => entry.key === key);
    if (item) return { group, item };
  }
  return null;
}

export function catalogPayload() {
  return {
    school: SCHOOL,
    grades: GRADES,
    commonAreas: COMMON_AREAS,
    venues: VENUES,
    categories: CATEGORIES,
    urgency: URGENCY,
    repairStatuses: REPAIR_STATUSES,
    eventStatuses: EVENT_STATUSES,
    equipment: EQUIPMENT,
    otherItem: OTHER_ITEM,
  };
}
