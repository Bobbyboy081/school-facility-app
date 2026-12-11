export function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function thaiDate(iso) {
  if (!iso) return "-";
  const [year, month, day] = iso.slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return iso;
  return new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", year: "numeric" }).format(
    new Date(year, month - 1, day),
  );
}

export function thaiDateTime(iso) {
  if (!iso) return "-";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("th-TH", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Bangkok",
  }).format(date);
}

export function thaiReady(value) {
  if (!value || !value.includes("T")) return value || "-";
  const [date, time] = value.split("T");
  return `${thaiDate(date)} ${time} น.`;
}

export function badge(status, label) {
  return `<span class="badge st-${esc(status)}">${esc(label || status)}</span>`;
}

export function urgencyBadge(key, label) {
  return `<span class="badge urg-${esc(key)}">${esc(label || key)}</span>`;
}

export function safeImage(url) {
  return /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(url) ? url : "";
}

export function photoKindLabel(kind) {
  if (kind === "before") return "รูปก่อนดำเนินงาน";
  if (kind === "after") return "รูปหลังดำเนินงาน";
  if (kind === "layout") return "ผังจัดสถานที่";
  return "รูปภาพ";
}
