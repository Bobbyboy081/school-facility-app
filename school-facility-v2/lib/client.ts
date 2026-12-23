export type Data = Record<string, any>;
export async function api(
  path: string,
  method = "GET",
  payload?: unknown,
): Promise<Data> {
  const res = await fetch("/api" + path, {
    method,
    credentials: "same-origin",
    cache: "no-store",
    headers:
      payload !== undefined
        ? { "Content-Type": "application/json" }
        : undefined,
    body: payload !== undefined ? JSON.stringify(payload) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok)
    throw Object.assign(
      new Error(data.error || "เชื่อมต่อระบบไม่สำเร็จ กรุณาลองใหม่"),
      { status: res.status, data },
    );
  return data;
}
export function thaiDate(d: string) {
  return d
    ? new Intl.DateTimeFormat("th-TH", {
        dateStyle: "medium",
        timeZone: "Asia/Bangkok",
      }).format(new Date(d))
    : "—";
}
export function iso(d: Date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}
export const today = () => iso(new Date());
