"use client";
import { useState, useEffect, FormEvent, ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Wrench,
  CalendarDays,
  Search,
  CalendarPlus,
  ShieldCheck,
  ChevronRight,
  ChevronLeft,
  ArrowUpRight,
  MapPin,
  Clock,
  FileText,
  CheckCircle2,
  Camera,
  Trash2,
  LogOut,
  Settings,
  Menu,
  X,
  ArrowRight,
  AlertCircle,
  ClipboardList,
  LoaderCircle,
} from "lucide-react";
import { api, Data, thaiDate, today } from "../lib/client";
import { schoolLogo, downloadMemo } from "../lib/memo";
import { compressImage } from "../lib/compress";

const nav = [
  ["/", "หน้าหลัก", LayoutDashboard],
  ["/repair", "แจ้งซ่อม", Wrench],
  ["/event", "ขอใช้สถานที่", CalendarPlus],
  ["/calendar", "ปฏิทิน", CalendarDays],
  ["/track", "ติดตามงาน", Search],
] as const;
const adminNav = [
  ["/admin", "ภาพรวม", LayoutDashboard],
  ["/admin/repairs", "งานแจ้งซ่อม", Wrench],
  ["/admin/events", "งานสถานที่", CalendarDays],
  ["/admin/trash", "ถังขยะ", Trash2],
  ["/admin/settings", "ตั้งค่า", Settings],
] as const;
type Catalog = Data;
const school = "โรงเรียนอนุบาลเคหะบางพลี (๑๐ ปี สปช.)";
function useData(path: string | null, version = 0) {
  const [data, setData] = useState<Data | null>(null),
    [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setError("");
    setData(null);
    if (path)
      api(path)
        .then((d) => {
          if (active) setData(d);
        })
        .catch((e) => {
          if (active) setError(e.message);
        });
    return () => {
      active = false;
    };
  }, [path, version]);
  return { data, error };
}
function Notice({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="notice">
      <AlertCircle size={18} />
      {children}
    </div>
  );
}
function Wait() {
  return (
    <div className="loading">
      <LoaderCircle className="spin" size={25} />
      กำลังโหลดข้อมูล
    </div>
  );
}
function Heading({
  title,
  desc,
  action,
}: {
  title: string;
  desc?: string;
  action?: ReactNode;
}) {
  return (
    <header className="heading">
      <div>
        <h1>{title}</h1>
        {desc && <p>{desc}</p>}
      </div>
      {action}
    </header>
  );
}
function Status({ item }: { item: Data }) {
  return (
    <span
      className={
        "status " +
        (["done", "ready", "cleared"].includes(item.status)
          ? "success"
          : item.status === "pending" || item.status === "waiting_parts"
            ? "warning"
            : "active")
      }
    >
      <i />
      {item.statusLabel || item.status}
    </span>
  );
}
function Empty({ text = "ยังไม่มีรายการ" }: { text?: string }) {
  return (
    <div className="empty">
      <ClipboardList size={32} />
      <p>{text}</p>
    </div>
  );
}
function Job({ item, admin = false }: { item: Data; admin?: boolean }) {
  const repair = item.code?.startsWith("RP");
  return (
    <Link
      className="job"
      href={
        admin
          ? "/admin/" + (repair ? "repairs" : "events") + "/" + item.code
          : (repair ? "/track/" : "/events/") + item.code
      }
    >
      <span className={"jobIcon " + (repair ? "" : "purple")}>
        {repair ? <Wrench size={20} /> : <CalendarDays size={20} />}
      </span>
      <div className="jobText">
        <strong>
          {repair ? item.itemLabel || item.locationLabel : item.title}
        </strong>
        <span>
          {item.code} · {repair ? item.locationLabel : item.venueLabel}
        </span>
      </div>
      <Status item={item} />
      <ChevronRight size={17} />
    </Link>
  );
}
function Home() {
  const day = today();
  const { data, error } = useData(
    "/events/calendar?from=" + day + "&to=" + day,
  );
  return (
    <>
      <div className="welcome">
        <div className="eyebrow">
          <span className="dot" /> บริการสำหรับบุคลากร
        </div>
        <h1>
          จัดการอาคารสถานที่
          <br />
          ได้ง่ายในที่เดียว
        </h1>
        <p>ส่งเรื่องแจ้งซ่อม เตรียมงาน และติดตามความคืบหน้า</p>
        <div className="welcomeActions">
          <Link className="button white" href="/repair">
            แจ้งซ่อมใหม่ <ArrowRight size={18} />
          </Link>
          <Link className="button translucent" href="/calendar">
            ดูปฏิทิน
          </Link>
        </div>
        <div className="welcomeArt">
          <Wrench size={112} strokeWidth={0.75} />
          <CalendarDays size={82} strokeWidth={0.85} />
        </div>
      </div>
      <div className="sectionTitle">
        <h2>บริการของเรา</h2>
      </div>
      <div className="serviceGrid">
        {[
          {
            href: "/repair",
            name: "แจ้งซ่อม",
            description: "อาคาร ครุภัณฑ์ และอุปกรณ์",
            Icon: Wrench,
          },
          {
            href: "/event",
            name: "ขอเตรียมสถานที่",
            description: "จองวันและอุปกรณ์จัดงาน",
            Icon: CalendarPlus,
          },
          {
            href: "/track",
            name: "ติดตามใบงาน",
            description: "ค้นหาด้วยเลขที่งาน",
            Icon: Search,
          },
          {
            href: "/calendar",
            name: "ปฏิทินโรงเรียน",
            description: "ตรวจสอบคิวการใช้สถานที่",
            Icon: CalendarDays,
          },
        ].map(({ href, name, description, Icon }) => (
          <Link className="service" href={href} key={href}>
            <span className="serviceIcon">
              <Icon size={24} />
            </span>
            <ArrowUpRight className="out" size={18} />
            <h3>{name}</h3>
            <p>{description}</p>
          </Link>
        ))}
      </div>
      <div className="sectionTitle">
        <h2>กิจกรรมวันนี้</h2>
        <Link href="/calendar">
          ดูปฏิทิน <ChevronRight size={16} />
        </Link>
      </div>
      <div className="panel">
        {error ? (
          <Notice>{error}</Notice>
        ) : !data ? (
          <Wait />
        ) : data.items?.length ? (
          data.items.map((x: Data) => <Job key={x.code} item={x} />)
        ) : (
          <Empty text="วันนี้ยังไม่มีรายการใช้สถานที่" />
        )}
      </div>
    </>
  );
}
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}
function Select({
  value,
  onChange,
  options,
  required = true,
}: {
  value: string;
  onChange: (v: string) => void;
  options: (string | Data)[];
  required?: boolean;
}) {
  return (
    <select
      required={required}
      value={value || ""}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">{required ? "เลือก…" : "ทั้งหมด"}</option>
      {options?.map((o) => {
        let v = typeof o === "string" ? o : o.key;
        return (
          <option value={v} key={v}>
            {typeof o === "string" ? o : o.label}
          </option>
        );
      })}
    </select>
  );
}
function Photos({
  value,
  onChange,
  max,
}: {
  value: string[];
  onChange: (v: string[]) => void;
  max: number;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <>
      <label className="upload">
        <Camera size={24} />
        <strong>{busy ? "กำลังเตรียมภาพ…" : "เพิ่มรูปภาพ"}</strong>
        <small>แนบได้สูงสุด {max} รูป · ระบบย่อขนาดอัตโนมัติ</small>
        <input
          type="file"
          multiple
          accept="image/*"
          disabled={busy || value.length >= max}
          onChange={async (e) => {
            const files = Array.from(e.target.files || []).slice(
              0,
              max - value.length,
            );
            setBusy(true);
            setError("");
            try {
              onChange([
                ...value,
                ...(await Promise.all(
                  files.map((file) => compressImage(file)),
                )),
              ]);
            } catch (e: any) {
              setError(e.message);
            } finally {
              setBusy(false);
            }
          }}
        />
      </label>
      {error && <Notice>{error}</Notice>}
      <div className="pictures">
        {value.map((url, i) => (
          <figure key={i}>
            <img src={url} alt={"ภาพแนบ " + (i + 1)} />
            <button
              type="button"
              aria-label="เอารูปออก"
              onClick={() => onChange(value.filter((_, j) => j !== i))}
            >
              <X size={16} />
            </button>
          </figure>
        ))}
      </div>
    </>
  );
}
function RequestForm({
  kind,
  cat,
}: {
  kind: "repair" | "event";
  cat: Catalog;
}) {
  const repair = kind === "repair";
  const [values, setValues] = useState<Data>({
    locationMode: "classroom",
    urgency: "normal",
    photos: [],
    items: {},
    confirmConflict: false,
  });
  const [step, setStep] = useState(0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [done, setDone] = useState<Data | null>(null),
    [conflicts, setConflicts] = useState<Data[]>([]);
  const set = (k: string, v: any) => setValues((x) => ({ ...x, [k]: v }));
  const input = (k: string, type = "text", required = true) => (
    <input
      required={required}
      type={type}
      value={values[k] || ""}
      onChange={(e) => set(k, e.target.value)}
    />
  );
  const sel = (k: string, options: (string | Data)[]) => (
    <Select value={values[k]} onChange={(v) => set(k, v)} options={options} />
  );
  const category = cat.categories.find(
    (x: Data) => x.key === values.categoryKey,
  );
  const steps = repair
    ? ["สถานที่", "ปัญหาที่พบ", "ผู้แจ้งและรูปภาพ"]
    : ["รายละเอียดงาน", "อุปกรณ์", "ผู้ขอและรูปภาพ"];
  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (step < 2) {
      if (!repair && step === 0) {
        if (
          values.endTime <= values.startTime ||
          values.readyAt > values.eventDate + "T" + values.startTime
        ) {
          setError("กรุณาตรวจสอบเวลาเริ่ม เลิก และเวลาที่ต้องจัดเสร็จ");
          return;
        }
        try {
          const data = await api("/events/conflicts", "POST", {
            venue: values.venue,
            customVenue: values.customVenue,
            eventDate: values.eventDate,
          });
          setConflicts(data.conflicts || []);
        } catch (e: any) {
          setError(e.message);
          return;
        }
      }
      setStep(step + 1);
      return;
    }
    setBusy(true);
    try {
      const payload = {
        ...values,
        items: Object.entries(values.items)
          .filter(([, i]: any) => Number(i.quantity) > 0)
          .map(([key, i]: any) => ({
            key,
            ...i,
            quantity: Number(i.quantity),
          })),
      };
      const result = await api(
        repair ? "/repairs" : "/events",
        "POST",
        payload,
      );
      setDone(result);
      try {
        await downloadMemo(kind, result);
      } catch {
        setError(
          "ส่งรายการสำเร็จแล้ว แต่ดาวน์โหลด Word ไม่สำเร็จ กรุณากดดาวน์โหลดอีกครั้ง",
        );
      }
    } catch (e: any) {
      setError(e.message);
      if (e.status === 409) setConflicts(e.data.conflicts || []);
    } finally {
      setBusy(false);
    }
  }
  if (done)
    return (
      <div className="panel result">
        <CheckCircle2 size={54} />
        <h1>ส่งเรื่องเรียบร้อยแล้ว</h1>
        <p>เลขที่ใบงาน</p>
        <strong className="code">{done.code}</strong>
        {error && <Notice>{error}</Notice>}
        <button
          className="button primary"
          onClick={() =>
            downloadMemo(kind, done).catch((e) => setError(e.message))
          }
        >
          <FileText size={19} /> ดาวน์โหลดบันทึกข้อความ Word
        </button>
        <Link
          className="button secondary"
          href={(repair ? "/track/" : "/events/") + done.code}
        >
          ติดตามใบงาน
        </Link>
      </div>
    );
  return (
    <>
      <Heading
        title={repair ? "แจ้งซ่อมอาคารและครุภัณฑ์" : "ขอเตรียมสถานที่จัดงาน"}
        desc="กรอกข้อมูลตามขั้นตอน จากนั้นดาวน์โหลดบันทึกข้อความได้ทันที"
      />
      <div className="steps">
        {steps.map((s, i) => (
          <div
            className={i === step ? "current" : i < step ? "complete" : ""}
            key={s}
          >
            <b>{i < step ? "✓" : i + 1}</b>
            <span>{s}</span>
          </div>
        ))}
      </div>
      <form className="panel form" onSubmit={submit}>
        <h2>{steps[step]}</h2>
        {repair && step === 0 && (
          <>
            <div className="segments">
              {[
                ["classroom", "ห้องเรียน"],
                ["common", "พื้นที่ส่วนกลาง"],
              ].map(([v, s]) => (
                <button
                  className={values.locationMode === v ? "selected" : ""}
                  key={v}
                  type="button"
                  onClick={() => set("locationMode", v)}
                >
                  {s}
                </button>
              ))}
            </div>
            {values.locationMode === "classroom" ? (
              <div className="columns">
                <Field label="ระดับชั้น">{sel("grade", cat.grades)}</Field>
                <Field label="ห้อง (เช่น 6)">{input("room")}</Field>
              </div>
            ) : (
              <>
                <Field label="พื้นที่">{sel("commonArea", cat.commonAreas)}</Field>
                {values.commonArea === cat.otherItem && (
                  <Field label="ระบุสถานที่">{input("customLocation")}</Field>
                )}
              </>
            )}
          </>
        )}
        {repair && step === 1 && (
          <>
            <Field label="หมวดอาการ">
              <Select
                value={values.categoryKey}
                options={cat.categories}
                onChange={(v) =>
                  setValues((x) => ({
                    ...x,
                    categoryKey: v,
                    item: "",
                    customItem: "",
                  }))
                }
              />
            </Field>
            {category && (
              <Field label="รายการที่ชำรุด">{sel("item", category.items)}</Field>
            )}
            {values.item === cat.otherItem && (
              <Field label="ระบุรายการ">{input("customItem")}</Field>
            )}
            <Field label="ความเร่งด่วน">{sel("urgency", cat.urgency)}</Field>
            <Field label="รายละเอียดปัญหา">
              <textarea
                required
                rows={5}
                value={values.description || ""}
                onChange={(e) => set("description", e.target.value)}
              />
            </Field>
          </>
        )}
        {!repair && step === 0 && (
          <>
            <Field label="ชื่อกิจกรรม">{input("title")}</Field>
            <Field label="สถานที่">{sel("venue", cat.venues)}</Field>
            {values.venue === "อื่นๆ" && (
              <Field label="ระบุสถานที่">{input("customVenue")}</Field>
            )}
            <Field label="วันที่จัดงาน">{input("eventDate", "date")}</Field>
            <div className="columns">
              <Field label="เริ่มเวลา">{input("startTime", "time")}</Field>
              <Field label="เลิกเวลา">{input("endTime", "time")}</Field>
            </div>
            <Field label="ต้องจัดเสร็จภายใน">
              {input("readyAt", "datetime-local")}
            </Field>
          </>
        )}
        {!repair && step === 1 && (
          <>
            {cat.equipment.map((g: Data) => (
              <details key={g.key} className="equipment">
                <summary>{g.label}</summary>
                {g.items.map((item: Data) => {
                  const v = values.items[item.key] || {};
                  const change = (key: string, val: any) =>
                    setValues((x) => ({
                      ...x,
                      items: {
                        ...x.items,
                        [item.key]: { ...x.items[item.key], [key]: val },
                      },
                    }));
                  return (
                    <div className="equipmentRow" key={item.key}>
                      <Field label={item.label}>
                        <input
                          type="number"
                          min="0"
                          max="500"
                          value={v.quantity || ""}
                          placeholder="0"
                          onChange={(e) => change("quantity", e.target.value)}
                        />
                      </Field>
                      {Number(v.quantity) > 0 && item.options && (
                        <Select
                          value={v.option}
                          options={item.options}
                          onChange={(x) => change("option", x)}
                        />
                      )}
                      {Number(v.quantity) > 0 && item.noteLabel && (
                        <Field label={item.noteLabel}>
                          <input
                            value={v.note || ""}
                            onChange={(e) => change("note", e.target.value)}
                          />
                        </Field>
                      )}
                    </div>
                  );
                })}
              </details>
            ))}
            <Field label="รายละเอียดอุปกรณ์เพิ่มเติม">
              <textarea
                value={values.extraItems || ""}
                onChange={(e) => set("extraItems", e.target.value)}
              />
            </Field>
          </>
        )}
        {step === 2 && (
          <>
            <Field label={repair ? "ชื่อผู้แจ้ง" : "ชื่อครูผู้รับผิดชอบ"}>
              {input(repair ? "reporterName" : "teacherName")}
            </Field>
            <Field label="เบอร์ติดต่อ">{input("contact", "tel", !repair)}</Field>
            <Photos
              value={values.photos}
              onChange={(v) => set("photos", v)}
              max={repair ? 4 : 3}
            />
            {conflicts.length > 0 && (
              <Notice>
                <div>
                  พบกิจกรรมอื่นในวันและสถานที่เดียวกัน
                  {conflicts.map((x, i) => (
                    <p key={i}>
                      {x.title} {x.startTime}–{x.endTime}
                    </p>
                  ))}
                  <label>
                    <input
                      type="checkbox"
                      required
                      checked={values.confirmConflict}
                      onChange={(e) => set("confirmConflict", e.target.checked)}
                    />{" "}
                    รับทราบและขอส่งเรื่องต่อ
                  </label>
                </div>
              </Notice>
            )}
          </>
        )}
        {error && <Notice>{error}</Notice>}
        <div className="formActions">
          {step > 0 && (
            <button
              type="button"
              className="button secondary"
              onClick={() => setStep(step - 1)}
            >
              <ChevronLeft size={18} /> ย้อนกลับ
            </button>
          )}
          <button className="button primary" disabled={busy}>
            {busy ? "กำลังส่งเรื่อง…" : step === 2 ? "ส่งเรื่องและสร้าง Word" : "ถัดไป"}
            <ArrowRight size={18} />
          </button>
        </div>
      </form>
    </>
  );
}
function Tracking({
  admin = false,
  kind,
}: {
  admin?: boolean;
  kind?: "repairs" | "events";
}) {
  const [query, setQuery] = useState(""),
    [search, setSearch] = useState(""),
    [filter, setFilter] = useState(kind || "all"),
    [status, setStatus] = useState("");
  const r = useData(
    filter === "events" || (!admin && !search)
      ? null
      : (admin ? "/admin" : "") +
          "/repairs?q=" +
          encodeURIComponent(search) +
          "&status=" +
          encodeURIComponent(status),
  );
  const e = useData(
    filter === "repairs" || (!admin && !search)
      ? null
      : (admin ? "/admin" : "") +
          "/events?q=" +
          encodeURIComponent(search) +
          "&status=" +
          encodeURIComponent(status),
  );
  const rows = [...(r.data?.items || []), ...(e.data?.items || [])];
  return (
    <>
      <Heading
        title={
          admin
            ? kind === "repairs"
              ? "จัดการงานซ่อม"
              : "จัดการงานสถานที่"
            : "ติดตามสถานะใบงาน"
        }
        desc="ค้นหาด้วยเลขที่ใบงาน"
        action={
          admin && (
            <a
              className="button secondary"
              href={
                "/api/admin/" +
                kind +
                "/export.csv?q=" +
                encodeURIComponent(search) +
                "&status=" +
                encodeURIComponent(status)
              }
            >
              ส่งออก CSV
            </a>
          )
        }
      />
      <form
        className="panel searchbar"
        onSubmit={(evt) => {
          evt.preventDefault();
          setSearch(query.trim());
        }}
      >
        <Search size={21} />
        <input
          aria-label="เลขที่ใบงาน"
          value={query}
          onChange={(evt) => setQuery(evt.target.value)}
          placeholder="RP-2026-0003"
          required={!admin}
        />
        <button className="button primary">ค้นหา</button>
      </form>
      {!kind && (
        <div className="segments">
          {[
            ["all", "ทั้งหมด"],
            ["repairs", "แจ้งซ่อม"],
            ["events", "สถานที่"],
          ].map(([k, s]) => (
            <button
              key={k}
              className={filter === k ? "selected" : ""}
              onClick={() => setFilter(k)}
            >
              {s}
            </button>
          ))}
        </div>
      )}
      {admin && (
        <div className="filter">
          <Select
            required={false}
            value={status}
            onChange={setStatus}
            options={[
              { key: "pending", label: "รอรับเรื่อง" },
              { key: "accepted", label: "รับเรื่องแล้ว" },
              ...(kind === "repairs"
                ? [
                    { key: "repairing", label: "กำลังซ่อม" },
                    { key: "waiting_parts", label: "รออะไหล่" },
                    { key: "done", label: "เสร็จสิ้น" },
                  ]
                : [
                    { key: "preparing", label: "กำลังเตรียม" },
                    { key: "ready", label: "พร้อมใช้งาน" },
                    { key: "cleared", label: "เก็บเรียบร้อย" },
                  ]),
            ]}
          />
        </div>
      )}
      <div className="panel">
        {r.error || e.error ? (
          <Notice>{r.error || e.error}</Notice>
        ) : !admin && !search ? (
          <Empty text="กรอกเลขที่ใบงานเพื่อค้นหา" />
        ) : (filter !== "events" && !r.data) ||
          (filter !== "repairs" && !e.data) ? (
          <Wait />
        ) : rows.length ? (
          rows.map((x) => <Job item={x} key={x.code} admin={admin} />)
        ) : (
          <Empty text="ไม่พบรายการที่ตรงกัน" />
        )}
      </div>
    </>
  );
}
function Detail({
  code,
  admin,
  cat,
}: {
  code: string;
  admin: boolean;
  cat: Catalog | null;
}) {
  const repair = code.startsWith("RP");
  const kind = repair ? "repairs" : "events";
  const path =
    (admin ? "/admin" : "") + "/" + kind + "/" + encodeURIComponent(code);
  const [version, setVersion] = useState(0),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const { data, error } = useData(path, version);
  async function update(payload: Data) {
    setBusy(true);
    setMessage("");
    try {
      await api(path, "PATCH", payload);
      setVersion((v) => v + 1);
    } catch (e: any) {
      setMessage(e.message);
    } finally {
      setBusy(false);
    }
  }
  if (error) return <Notice>{error}</Notice>;
  if (!data) return <Wait />;
  return (
    <>
      <Heading
        title={repair ? data.itemLabel || "รายละเอียดใบงาน" : data.title}
        desc={data.code}
        action={<Status item={data} />}
      />
      <div className="detailGrid">
        <div className="panel">
          <h2>รายละเอียด</h2>
          <dl>
            <dt>สถานที่</dt>
            <dd>{data.locationLabel || data.venueLabel}</dd>
            <dt>ผู้แจ้ง</dt>
            <dd>{data.reporterName || data.teacherName}</dd>
            {repair ? (
              <>
                <dt>หมวด / ความเร่งด่วน</dt>
                <dd>
                  {data.categoryLabel} · {data.urgencyLabel}
                </dd>
                <dt>ปัญหา</dt>
                <dd>{data.description}</dd>
              </>
            ) : (
              <>
                <dt>วันที่และเวลา</dt>
                <dd>
                  {thaiDate(data.eventDate)} {data.startTime}–{data.endTime}
                </dd>
                <dt>อุปกรณ์</dt>
                <dd>
                  {data.items?.map((i: Data) => (
                    <p key={i.key}>
                      {i.label} × {i.quantity} {i.option} {i.note}
                    </p>
                  ))}
                  {data.extraItems}
                </dd>
              </>
            )}
            <dt>ผู้รับผิดชอบ</dt>
            <dd>{data.assignee || "ยังไม่ระบุ"}</dd>
            {data.adminNotes && (
              <>
                <dt>บันทึกเจ้าหน้าที่</dt>
                <dd>{data.adminNotes}</dd>
              </>
            )}
          </dl>
          {data.photos?.length > 0 && (
            <>
              <h2>รูปภาพประกอบ</h2>
              <div className="pictures">
                {data.photos
                  .filter((p: Data) =>
                    /^data:image\/(jpeg|png|webp);base64,/.test(p.url),
                  )
                  .map((p: Data, i: number) => (
                    <figure key={i}>
                      <img src={p.url} alt={"รูปประกอบ " + (i + 1)} />
                    </figure>
                  ))}
              </div>
            </>
          )}
          <div className="formActions">
            <button
              className="button primary"
              onClick={() =>
                downloadMemo(repair ? "repair" : "event", data).catch((e) =>
                  setMessage(e.message),
                )
              }
            >
              <FileText size={18} /> ดาวน์โหลด Word
            </button>
            <button className="button secondary" onClick={() => window.print()}>
              พิมพ์ใบงาน
            </button>
          </div>
        </div>
        <div className="panel">
          <h2>ความคืบหน้า</h2>
          <ol className="timeline">
            {data.timeline?.map((item: Data, i: number) => (
              <li key={i}>
                <span />
                <div>
                  <strong>{item.statusLabel}</strong>
                  <small>
                    {thaiDate(item.createdAt)} {item.actor}
                  </small>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
      {admin && (
        <form
          className="panel form"
          key={version}
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            update(Object.fromEntries(fd));
          }}
        >
          <h2>จัดการใบงาน</h2>
          <Field label="สถานะ">
            <select name="status" defaultValue={data.status}>
              {(repair ? cat?.repairStatuses : cat?.eventStatuses)?.map(
                (s: Data) => (
                  <option value={s.key} key={s.key}>
                    {s.label}
                  </option>
                ),
              )}
            </select>
          </Field>
          <Field label="ผู้รับผิดชอบ">
            <input name="assignee" defaultValue={data.assignee} />
          </Field>
          <Field label="บันทึกเจ้าหน้าที่">
            <textarea name="adminNotes" defaultValue={data.adminNotes} />
          </Field>
          <button className="button primary" disabled={busy}>
            บันทึกความคืบหน้า
          </button>
          <Field label="เพิ่มรูปหลังดำเนินงาน">
            <input
              type="file"
              accept="image/*"
              disabled={busy}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setBusy(true);
                try {
                  await api(path + "/photos", "POST", {
                    dataUrl: await compressImage(file),
                  });
                  setVersion((v) => v + 1);
                } catch (e: any) {
                  setMessage(e.message);
                } finally {
                  setBusy(false);
                }
              }}
            />
          </Field>
          <button
            type="button"
            className="button danger"
            disabled={busy}
            onClick={async () => {
              if (
                !window.confirm("ย้ายรายการ " + code + " ไปถังขยะ? สามารถกู้คืนได้")
              )
                return;
              setBusy(true);
              try {
                await api(path + "/trash", "POST", { reason: "รายการผิดหรือซ้ำ" });
                location.href = "/admin/trash";
              } catch (e: any) {
                setMessage(e.message);
                setBusy(false);
              }
            }}
          >
            <Trash2 size={18} /> ย้ายไปถังขยะ
          </button>
        </form>
      )}
      {message && <Notice>{message}</Notice>}
    </>
  );
}
function Calendar() {
  const initial = today().split("-").map(Number);
  const [month, setMonth] = useState(new Date(initial[0], initial[1] - 1, 1)),
    [selected, setSelected] = useState("");
  const y = month.getFullYear(),
    m = month.getMonth(),
    days = new Date(y, m + 1, 0).getDate();
  const date = (d: number) =>
    y + "-" + String(m + 1).padStart(2, "0") + "-" + String(d).padStart(2, "0");
  const { data, error } = useData(
    "/events/calendar?from=" + date(1) + "&to=" + date(days),
  );
  const list = data?.items || [];
  const move = (n: number) => {
    setMonth(new Date(y, m + n, 1));
    setSelected("");
  };
  return (
    <>
      <Heading
        title="ปฏิทินการใช้สถานที่"
        desc="ตรวจสอบคิวก่อนขอใช้สถานที่"
        action={
          <Link className="button primary" href="/event">
            <CalendarPlus size={18} /> ขอใช้สถานที่
          </Link>
        }
      />
      <div className="panel">
        <div className="monthbar">
          <button
            className="iconButton"
            aria-label="เดือนก่อน"
            onClick={() => move(-1)}
          >
            <ChevronLeft />
          </button>
          <h2>
            {new Intl.DateTimeFormat("th-TH", {
              month: "long",
              year: "numeric",
            }).format(month)}
          </h2>
          <button
            className="iconButton"
            aria-label="เดือนถัดไป"
            onClick={() => move(1)}
          >
            <ChevronRight />
          </button>
        </div>
        {error && <Notice>{error}</Notice>}
        <div className="legend">
          <span>
            <i className="amber" /> มีงาน
          </span>
          <span>
            <i className="blue" /> วันนี้
          </span>
        </div>
        <div className="calendar">
          {["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"].map((s) => (
            <span className="weekday" key={s}>
              {s}
            </span>
          ))}
          {Array.from({ length: month.getDay() }, (_, i) => (
            <div key={"blank" + i} />
          ))}
          {Array.from({ length: days }, (_, i) => {
            const d = date(i + 1),
              items = list.filter((x: Data) => x.eventDate === d);
            return (
              <button
                key={d}
                onClick={() => setSelected(selected === d ? "" : d)}
                className={
                  "day " +
                  (items.length ? "booked " : "") +
                  (d === today() ? "today " : "") +
                  (selected === d ? "chosen" : "")
                }
                aria-pressed={selected === d}
              >
                <b>{i + 1}</b>
                {items.length > 0 && <small>{items.length} งาน</small>}
              </button>
            );
          })}
        </div>
      </div>
      <div className="sectionTitle">
        <h2>{selected ? thaiDate(selected) : "กิจกรรมเดือนนี้"}</h2>
        {selected && (
          <button className="textButton" onClick={() => setSelected("")}>
            แสดงทั้งหมด
          </button>
        )}
      </div>
      <div className="panel">
        {!data && !error ? (
          <Wait />
        ) : list.filter((x: Data) => !selected || x.eventDate === selected)
            .length ? (
          list
            .filter((x: Data) => !selected || x.eventDate === selected)
            .map((x: Data) => <Job key={x.code} item={x} />)
        ) : (
          <Empty text="ไม่มีรายการกิจกรรม" />
        )}
      </div>
    </>
  );
}
function AdminDashboard() {
  const { data, error } = useData("/admin/dashboard");
  return (
    <>
      <Heading
        title="ภาพรวมงานอาคารสถานที่"
        desc="จัดการใบงานและติดตามผลการดำเนินงาน"
      />
      {error ? (
        <Notice>{error}</Notice>
      ) : !data ? (
        <Wait />
      ) : (
        <>
          <div className="metrics">
            {[
              ["งานรอดำเนินการ", data.openRepairs, Wrench, "/admin/repairs"],
              ["งานด่วน", data.urgentRepairs, AlertCircle, "/admin/repairs"],
              [
                "งานจัดสถานที่",
                data.upcomingEvents,
                CalendarDays,
                "/admin/events",
              ],
              [
                "เสร็จเดือนนี้",
                data.completedThisMonth,
                CheckCircle2,
                "/admin/repairs",
              ],
            ].map(([label, num, Icon, href]: any) => (
              <Link className="metric panel" key={label} href={href}>
                <Icon size={23} />
                <strong>{num}</strong>
                <span>{label}</span>
              </Link>
            ))}
          </div>
          <div className="sectionTitle">
            <h2>แจ้งซ่อมล่าสุด</h2>
            <Link href="/admin/repairs">ดูทั้งหมด</Link>
          </div>
          <div className="panel">
            {data.recentRepairs?.length ? (
              data.recentRepairs.map((x: Data) => (
                <Job key={x.code} item={x} admin />
              ))
            ) : (
              <Empty />
            )}
          </div>
          <div className="sectionTitle">
            <h2>กิจกรรมที่กำลังจะถึง</h2>
          </div>
          <div className="panel">
            {data.upcomingEventItems?.length ? (
              data.upcomingEventItems.map((x: Data) => (
                <Job key={x.code} item={x} admin />
              ))
            ) : (
              <Empty />
            )}
          </div>
        </>
      )}
    </>
  );
}
function Trash() {
  const [version, setVersion] = useState(0),
    [errorMsg, setErrorMsg] = useState("");
  const { data, error } = useData("/admin/trash", version);
  return (
    <>
      <Heading title="ถังขยะ" desc="รายการที่ย้ายออกจากระบบหลัก สามารถกู้คืนได้" />
      <div className="panel">
        {error || errorMsg ? <Notice>{error || errorMsg}</Notice> : null}
        {!data && !error ? (
          <Wait />
        ) : data?.items?.length ? (
          data.items.map((x: Data) => (
            <div className="job" key={x.code}>
              <div className="jobText">
                <strong>{x.code}</strong>
                <span>{x.title || x.locationLabel || x.reason}</span>
              </div>
              <button
                className="button secondary"
                onClick={async () => {
                  try {
                    await api(
                      "/admin/" +
                        (x.code.startsWith("RP") ? "repairs" : "events") +
                        "/" +
                        x.code +
                        "/restore",
                      "POST",
                      {},
                    );
                    setVersion((v) => v + 1);
                  } catch (e: any) {
                    setErrorMsg(e.message);
                  }
                }}
              >
                กู้คืน
              </button>
            </div>
          ))
        ) : (
          <Empty text="ถังขยะว่าง" />
        )}
      </div>
    </>
  );
}
function StaffSettings() {
  const { data, error } = useData("/admin/settings");
  const [note, setNote] = useState("");
  return (
    <>
      <Heading title="ตั้งค่าผู้ดูแล" />
      {error && <Notice>{error}</Notice>}
      <form
        className="panel form"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            const fd = new FormData(e.currentTarget);
            await api("/admin/password", "POST", Object.fromEntries(fd));
            setNote("เปลี่ยนรหัสผ่านแล้ว");
          } catch (e: any) {
            setNote(e.message);
          }
        }}
      >
        <h2>เปลี่ยนรหัสผ่าน</h2>
        <Field label="รหัสผ่านเดิม">
          <input
            name="currentPassword"
            type="password"
            required
            autoComplete="current-password"
          />
        </Field>
        <Field label="รหัสผ่านใหม่">
          <input
            name="newPassword"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
          />
        </Field>
        <button className="button primary">บันทึกรหัสผ่าน</button>
      </form>
      <div className="panel form">
        <h2>LINE Messaging API</h2>
        <p>คงค่าการแจ้งเตือนจากฐานข้อมูลเดิม</p>
        <button
          className="button secondary"
          disabled={!data}
          onClick={async () => {
            try {
              await api("/admin/line/test", "POST", {});
              setNote("ส่งคำขอทดสอบสำเร็จ");
            } catch (e: any) {
              setNote(e.message);
            }
          }}
        >
          ทดสอบแจ้งเตือน
        </button>
      </div>
      {note && <Notice>{note}</Notice>}
    </>
  );
}
function Login({ onLogin }: { onLogin: () => void }) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <div className="panel login">
      <ShieldCheck size={42} />
      <h1>เข้าสู่ระบบเจ้าหน้าที่</h1>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await api("/admin/login", "POST", {
              password: new FormData(e.currentTarget).get("password"),
            });
            onLogin();
          } catch (e: any) {
            setError(e.message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <Field label="รหัสผ่าน">
          <input
            type="password"
            required
            name="password"
            autoComplete="current-password"
          />
        </Field>
        {error && <Notice>{error}</Notice>}
        <button className="button primary" disabled={busy}>
          เข้าสู่ระบบ
        </button>
      </form>
    </div>
  );
}
export default function Facility() {
  const path = usePathname() || "/",
    admin = path.startsWith("/admin");
  const [authVersion, setAuthVersion] = useState(0),
    [open, setOpen] = useState(false);
  const session = useData(admin ? "/admin/session" : null, authVersion),
    catalog = useData("/catalog");
  const links = admin ? adminNav : nav;
  useEffect(() => {
    setOpen(false);
  }, [path]);
  let content: ReactNode;
  const cat = catalog.data;
  if (admin && session.error) content = <Notice>{session.error}</Notice>;
  else if (admin && !session.data) content = <Wait />;
  else if (admin && !session.data?.ok)
    content = <Login onLogin={() => setAuthVersion((v) => v + 1)} />;
  else if (path === "/") content = <Home />;
  else if (path === "/repair" || path === "/event")
    content = cat ? (
      <RequestForm
        key={path}
        kind={path === "/repair" ? "repair" : "event"}
        cat={cat}
      />
    ) : catalog.error ? (
      <Notice>{catalog.error}</Notice>
    ) : (
      <Wait />
    );
  else if (path === "/calendar") content = <Calendar />;
  else if (path === "/track") content = <Tracking />;
  else if (path === "/admin") content = <AdminDashboard />;
  else if (path === "/admin/repairs" || path === "/admin/events")
    content = (
      <Tracking
        key={path}
        admin
        kind={path.endsWith("repairs") ? "repairs" : "events"}
      />
    );
  else if (path === "/admin/trash") content = <Trash />;
  else if (path === "/admin/settings") content = <StaffSettings />;
  else if (
    /^\/(track|events|admin\/(repairs|events))\/(RP|EV)-\d{4}-\d{4}$/.test(path)
  )
    content = (
      <Detail
        key={path}
        code={path.split("/").at(-1)!}
        admin={admin}
        cat={cat}
      />
    );
  else content = <Empty text="ไม่พบหน้าที่ต้องการ" />;
  return (
    <div className="shell">
      <aside className={"sidebar " + (open ? "open" : "")}>
        <Link className="brand" href="/">
          <img src={schoolLogo} alt="ตราโรงเรียน" />
          <div>
            <strong>ระบบอาคารสถานที่</strong>
            <small>อนุบาลเคหะบางพลี</small>
          </div>
        </Link>
        <div className="navLabel">{admin ? "เมนูเจ้าหน้าที่" : "บริการ"}</div>
        <nav>
          {links.map(([url, label, Icon]) => (
            <Link
              key={url}
              href={url}
              className={
                path === url ||
                (url !== "/" && url !== "/admin" && path.startsWith(url + "/"))
                  ? "navLink current"
                  : "navLink"
              }
            >
              <Icon size={21} />
              {label}
            </Link>
          ))}
        </nav>
        <div className="sideBottom">
          {admin && session.data?.ok && (
            <button
              className="navLink"
              onClick={async () => {
                await api("/admin/logout", "POST", {});
                setAuthVersion((v) => v + 1);
              }}
            >
              <LogOut size={20} /> ออกจากระบบ
            </button>
          )}
          <Link className="navLink" href={admin ? "/" : "/admin"}>
            <ShieldCheck size={21} />
            {admin ? "หน้าบริการครู" : "ระบบเจ้าหน้าที่"}
          </Link>
          <small>{school}</small>
        </div>
      </aside>
      {open && (
        <button
          className="scrim"
          aria-label="ปิดเมนู"
          onClick={() => setOpen(false)}
        />
      )}
      <div className="main">
        <header className="top">
          <button
            className="iconButton mobileMenu"
            aria-label="เปิดเมนู"
            onClick={() => setOpen(!open)}
          >
            <Menu />
          </button>
          <div className="crumb">
            <span>โรงเรียนอนุบาลเคหะบางพลี</span>
            <ChevronRight size={15} />
            <strong>
              {links.find(([url]) => url === path)?.[1] || "รายละเอียดใบงาน"}
            </strong>
          </div>
          <span className="topDate">{thaiDate(today())}</span>
          <Link
            className="staffShortcut"
            href={admin ? "/" : "/admin"}
            aria-label="สลับหน้าบริการและเจ้าหน้าที่"
          >
            <ShieldCheck size={24} />
          </Link>
        </header>
        <main key={path} className="content">
          {content}
        </main>
        <footer>ฝ่ายอาคารสถานที่ · {school}</footer>
      </div>
      <nav className="bottomNav">
        {links.map(([url, label, Icon]) => (
          <Link key={url} href={url} className={path === url ? "current" : ""}>
            <Icon size={21} />
            <span>{label}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
