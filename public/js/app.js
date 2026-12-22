import { compressImage } from "./compress.js";
import { schoolLogo, downloadMemo } from "./memo.js";
import { badge, esc, photoKindLabel, safeImage, thaiDate, thaiDateTime, thaiReady, urgencyBadge } from "./ui.js";

const NAV = [
  ["/", "หน้าแรก", iconHome],
  ["/repair", "แจ้งซ่อม", iconWrench],
  ["/track", "ติดตาม", iconSearch],
  ["/event", "จัดงาน", iconFlag],
  ["/calendar", "ปฏิทิน", iconGrid],
];

const state = {
  catalog: null,
  me: null,
  repairStep: 1,
  repair: defaultRepair(),
  repairSuccess: null,
  eventStep: 1,
  event: defaultEvent(),
  eventSuccess: null,
  conflicts: [],
  formError: "",
  busy: false,
  cal: currentMonth(),
  lineResult: null,
  memoCurrent: null,
};

let renderToken = 0;
let conflictTimer = 0;

function defaultRepair() {
  return {
    locationMode: "classroom",
    grade: "",
    room: "",
    customRoom: "",
    commonArea: "",
    customLocation: "",
    categoryKey: "",
    item: "",
    customItem: "",
    reporterName: "",
    contact: "",
    urgency: "normal",
    description: "",
    photos: [],
  };
}

function defaultEvent() {
  return {
    title: "",
    venue: "",
    customVenue: "",
    eventDate: "",
    startTime: "",
    endTime: "",
    readyAt: "",
    teacherName: "",
    contact: "",
    extraItems: "",
    items: {},
    photos: [],
    confirmConflict: false,
  };
}

function currentMonth() {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

function boot() {
  restoreDrafts();
  const favicon = document.querySelector?.('link[rel="icon"]');
  if (favicon) { favicon.href = schoolLogo; favicon.type = "image/png"; }
  document.body.addEventListener("click", onClick);
  document.body.addEventListener("input", onField);
  document.body.addEventListener("change", onField);
  document.body.addEventListener("submit", onSubmit);
  window.addEventListener("popstate", () => render());
  render();
}

boot();

function pathNow() {
  return location.pathname.replace(/\/+$/, "") || "/";
}

function navigate(href) {
  const url = new URL(href, location.origin);
  history.pushState({}, "", url.pathname + url.search);
  window.scrollTo(0, 0);
  render();
}

async function render() {
  const token = ++renderToken;
  const path = pathNow();
  if (!path.startsWith("/repair")) state.repairSuccess = null;
  if (path !== "/event") state.eventSuccess = null;
  document.body.classList.toggle("mode-admin", path.startsWith("/admin"));
  document.body.classList.toggle("mode-print", path.startsWith("/print"));
  document.getElementById("topbar").innerHTML = headerHtml(path);
  document.getElementById("bottom-nav").innerHTML =
    path.startsWith("/admin") || path.startsWith("/print") ? "" : bottomHtml(path);
  const view = document.getElementById("view");
  view.innerHTML = `<p class="help">กำลังโหลด...</p>`;
  let html = "";
  try {
    html = await pageFor(path);
  } catch (error) {
    html = `<section class="card"><h1>โหลดหน้านี้ไม่สำเร็จ</h1><p>${esc(error.message || "กรุณาลองใหม่")}</p></section>`;
  }
  if (token !== renderToken) return;
  view.innerHTML = html;
  if (document.getElementById("conflict-box")) loadConflicts();
  const heading = view.querySelector("h1");
  document.title = `${heading ? heading.textContent : "ระบบอาคารสถานที่"} · โรงเรียนอนุบาลเคหะบางพลี`;
}

async function pageFor(path) {
  const parts = path.split("/").filter(Boolean);
  if (path === "/") return pageHome();
  if (path === "/repair") return pageRepair();
  if (path === "/track") return pageTrack();
  if (parts[0] === "track" && parts[1]) return pageRepairDetail(parts[1], false);
  if (path === "/event") return pageEvent();
  if (parts[0] === "events" && parts[1]) return pageEventDetail(parts[1], false);
  if (path === "/calendar") return pageCalendar();
  if (path === "/admin") return pageAdminHome();
  if (path === "/admin/repairs") return pageAdminRepairs();
  if (parts[0] === "admin" && parts[1] === "repairs" && parts[2]) return pageRepairDetail(parts[2], true);
  if (path === "/admin/events") return pageAdminEvents();
  if (parts[0] === "admin" && parts[1] === "events" && parts[2]) return pageEventDetail(parts[2], true);
  if (path === "/admin/trash") return pageTrash();
  if (path === "/admin/settings") return pageSettings();
  if (parts[0] === "print" && parts[1] === "repair" && parts[2]) return pagePrintRepair(parts[2]);
  if (parts[0] === "print" && parts[1] === "event" && parts[2]) return pagePrintEvent(parts[2]);
  return `<section class="card"><h1>ไม่พบหน้านี้</h1><p>ลิงก์อาจไม่ถูกต้อง กลับไปที่ <a data-nav href="/">หน้าแรก</a></p></section>`;
}

function headerHtml(path) {
  const desktop = NAV.map(
    ([href, label]) =>
      `<a data-nav href="${href}" ${current(path, href)}>${label}</a>`,
  ).join("");
  const staff = path.startsWith("/admin")
    ? `<a data-nav href="/">หน้าหลัก</a><button class="text-link" type="button" data-action="logout" aria-label="ออกจากระบบ">ออก</button>`
    : `<a data-nav class="staff-link" href="/admin">เจ้าหน้าที่</a>`;
  return `<div class="topbar-inner">
    <a class="brand" data-nav href="/">
      <span class="brand-mark" aria-hidden="true"><img src="${schoolLogo}" alt="" width="44" height="44"></span>
      <span><strong>โรงเรียนอนุบาลเคหะบางพลี</strong><span>(๑๐ ปี สปช.) · ระบบอาคารสถานที่</span></span>
    </a>
    <div class="top-actions">${staff}</div>
    <nav class="top-links" aria-label="เมนูบน">${desktop}${staff}</nav>
  </div>`;
}

function bottomHtml(path) {
  return NAV.map(
    ([href, label, icon]) =>
      `<a data-nav href="${href}" ${current(path, href)}>${icon()}<span>${label}</span></a>`,
  ).join("");
}

function current(path, href) {
  const on = href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`);
  return on ? 'aria-current="page"' : "";
}

function pageHome() {
  return `<section class="home-hero">
      <h1>แจ้งซ่อมและขอจัดสถานที่</h1>
      <p class="lead">บริการสำหรับครูและบุคลากร โรงเรียนอนุบาลเคหะบางพลี แจ้งเรื่องได้โดยไม่ต้องเข้าสู่ระบบ และติดตามความคืบหน้าได้ตลอดเวลา</p>
    </section>
    <div class="home-grid">
      <a class="action-card" data-nav href="/repair">
        <span class="service-icon" aria-hidden="true">${iconWrench()}</span>
        <strong>แจ้งซ่อมอาคารและครุภัณฑ์</strong>
        <p>แจ้งอุปกรณ์ชำรุด ไฟฟ้า แอร์ ประปา หรืออาคาร พร้อมแนบรูปถ่ายหน้างาน</p>
        <span class="action-next">สร้างใบแจ้งซ่อม <span aria-hidden="true">→</span></span>
      </a>
      <a class="action-card event" data-nav href="/event">
        <span class="service-icon" aria-hidden="true">${iconFlag()}</span>
        <strong>ขอเตรียมสถานที่จัดงาน</strong>
        <p>ระบุวัน เวลา สถานที่ และอุปกรณ์ที่ต้องใช้ พร้อมตรวจสอบคิวการใช้สถานที่</p>
        <span class="action-next">ส่งคำขอจัดสถานที่ <span aria-hidden="true">→</span></span>
      </a>
    </div>
    <div class="minor-links">
      <a class="btn ghost" data-nav href="/track">${iconSearch()} <span>ติดตามสถานะใบงาน</span><span aria-hidden="true" style="flex:0">→</span></a>
      <a class="btn ghost" data-nav href="/calendar">${iconGrid()} <span>ปฏิทินการใช้สถานที่</span><span aria-hidden="true" style="flex:0">→</span></a>
    </div>
    <p class="site-foot">ฝ่ายอาคารสถานที่ · โรงเรียนอนุบาลเคหะบางพลี (๑๐ ปี สปช.)</p>`;
}

async function pageRepair() {
  if (state.repairSuccess) return successRepair(state.repairSuccess);
  const cat = await catalog();
  const step = state.repairStep;
  const repair = state.repair;
  const category = cat.categories.find((item) => item.key === repair.categoryKey);
  return `<section class="page-head"><h1>แจ้งซ่อม</h1><p class="lead">ขั้นตอนที่ ${step} จาก 4 · ใช้เวลาไม่นาน และส่งจากมือถือได้เลย</p></section>
    <form class="card" id="repair-form">
      <div class="steps" aria-hidden="true">${[1, 2, 3, 4].map((n) => `<i class="${n <= step ? "on" : ""}"></i>`).join("")}</div>
      ${step === 1 ? repairStepLocation(cat, repair) : ""}
      ${step === 2 ? repairStepItem(cat, repair, category) : ""}
      ${step === 3 ? repairStepDetail(cat, repair) : ""}
      ${step === 4 ? repairStepReview(repair, category) : ""}
      ${state.formError ? `<p class="error" role="alert">${esc(state.formError)}</p>` : ""}
      <div class="btn-row">
        ${step > 1 ? `<button class="btn ghost" type="button" data-action="repair-back">ย้อนกลับ</button>` : `<a class="btn ghost" data-nav href="/">ยกเลิก</a>`}
        <button class="btn" type="submit" ${state.busy ? "disabled" : ""}>${step === 4 ? "ส่งเรื่องแจ้งซ่อม" : "ถัดไป"}</button>
      </div>
    </form>`;
}

function repairStepLocation(cat, repair) {
  return `<h2>สถานที่</h2>
    <div class="mode-switch" role="group" aria-label="ประเภทสถานที่">
      <button type="button" class="${repair.locationMode === "classroom" ? "active" : ""}" data-action="pick" data-scope="repair" data-field="locationMode" data-value="classroom">ห้องเรียน</button>
      <button type="button" class="${repair.locationMode === "common" ? "active" : ""}" data-action="pick" data-scope="repair" data-field="locationMode" data-value="common">พื้นที่ส่วนกลาง</button>
    </div>
    ${
      repair.locationMode === "classroom"
        ? `<p class="help">เลือกระดับชั้น แล้วกดเลขห้อง หรือพิมพ์ชื่อห้องเอง ระบบจะรวมเป็นเช่น ป.1/6</p>
          <div class="field"><span>ระดับชั้น</span><div class="chip-row">${chips("repair", "grade", cat.grades, repair.grade)}</div></div>
          <div class="field"><span>ห้อง</span><div class="chip-row">${chips("repair", "room", ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"].map((n) => ({ value: n, label: `/${n}` })), repair.customRoom ? "" : repair.room)}</div></div>
          <label class="field"><span>หรือระบุเลขห้อง / ชื่อห้องเอง</span><input data-bind="repair.customRoom" value="${esc(repair.customRoom)}" maxlength="40" placeholder="เช่น ห้องวิทยาศาสตร์"></label>`
        : `<div class="field"><span>พื้นที่ส่วนกลาง</span><div class="chip-row">${chips("repair", "commonArea", cat.commonAreas, repair.commonArea)}</div></div>
          ${repair.commonArea === "อื่นๆ (ระบุเอง)" ? `<label class="field"><span>ระบุชื่อพื้นที่</span><input data-bind="repair.customLocation" value="${esc(repair.customLocation)}" maxlength="120"></label>` : ""}`
    }`;
}

function repairStepItem(cat, repair, category) {
  return `<h2>อาการที่ชำรุด</h2>
    <div class="field"><span>หมวดหมู่</span><div class="chip-row">${chips("repair", "categoryKey", cat.categories.map((item) => ({ value: item.key, label: item.label })), repair.categoryKey)}</div></div>
    ${
      category
        ? `<div class="field"><span>รายการที่พบบ่อย</span><div class="chip-row">${chips("repair", "item", category.items, repair.item)}</div></div>`
        : `<p class="help">เลือกหมวดหมู่ก่อน แล้วรายการที่พบบ่อยจะแสดงให้กด</p>`
    }
    ${repair.item === "อื่นๆ (ระบุเอง)" ? `<label class="field"><span>ระบุรายการ</span><input data-bind="repair.customItem" value="${esc(repair.customItem)}" maxlength="120"></label>` : ""}`;
}

function repairStepDetail(cat, repair) {
  return `<h2>รายละเอียด</h2>
    <label class="field"><span>ชื่อครูผู้แจ้ง</span><input data-bind="repair.reporterName" value="${esc(repair.reporterName)}" maxlength="100" required></label>
    <label class="field"><span>เบอร์หรือช่องทางติดต่อ (ไม่จำเป็น)</span><input data-bind="repair.contact" value="${esc(repair.contact)}" maxlength="100" inputmode="tel"></label>
    <div class="field"><span>ความเร่งด่วน</span><div class="seg">${cat.urgency
      .map(
        (item) =>
          `<button type="button" class="${repair.urgency === item.key ? "active" : ""}" data-action="pick" data-scope="repair" data-field="urgency" data-value="${item.key}">${esc(item.label)}</button>`,
      )
      .join("")}</div></div>
    <label class="field"><span>รายละเอียดอาการเสีย</span><textarea data-bind="repair.description" maxlength="4000" required>${esc(repair.description)}</textarea></label>
    <div class="field"><span>รูปถ่ายหน้างาน</span>
      <p class="help">ถ่ายจากมือถือได้ ระบบจะย่อรูปให้อัตโนมัติก่อนส่ง สูงสุด 4 รูป</p>
      <input type="file" accept="image/*" multiple data-photos="repair">
      ${photoDrafts(repair.photos, "repair")}
    </div>`;
}

function repairStepReview(repair, category) {
  const room = (repair.customRoom || repair.room || "").trim();
  const place = repair.locationMode === "classroom" ? `${repair.grade}/${room}` : repair.commonArea === "อื่นๆ (ระบุเอง)" ? repair.customLocation : repair.commonArea;
  const item = repair.item === "อื่นๆ (ระบุเอง)" ? repair.customItem : repair.item;
  return `<h2>ตรวจสอบก่อนส่ง</h2>
    <p><strong>สถานที่</strong><br>${esc(place || "-")}</p>
    <p><strong>รายการ</strong><br>${esc(category ? category.label : "")} · ${esc(item || "-")}</p>
    <p><strong>ผู้แจ้ง</strong><br>${esc(repair.reporterName)} ${urgencyBadge(repair.urgency, urgencyLabel(repair.urgency))}</p>
    <p class="pre">${esc(repair.description)}</p>
    ${photoDrafts(repair.photos, "repair")}`;
}

function memoButton(kind, code, block = false) {
  return `<button class="btn ${block ? "block" : "ghost"}" type="button" data-action="download-memo" data-kind="${kind}" data-code="${esc(code)}">ดาวน์โหลดบันทึกข้อความ Word (.docx)</button>`;
}
async function autoMemo(kind, data) {
  try { await downloadMemo(kind, data); }
  catch { toast("ส่งเรื่องสำเร็จแล้ว กรุณากดปุ่มดาวน์โหลด Word อีกครั้ง"); }
}
function successRepair(data) {
  return `<section class="card">
      <h1>ส่งเรื่องเรียบร้อยแล้ว</h1>
      <p>เลขที่ใบแจ้งซ่อมของท่านคือ</p>
      <p class="success-code">${esc(data.code)}</p>
      <p>เก็บเลขนี้ไว้เพื่อติดตามสถานะ ได้ทั้งจากชื่อครูหรือห้องเรียนด้วย</p>
      <div class="btn-row">
        <button class="btn ghost" type="button" data-action="copy" data-value="${esc(data.code)}">คัดลอกเลขที่</button>
        <a class="btn" data-nav href="/track/${esc(data.code)}">ดูสถานะใบงาน</a>
      </div>
      <p class="help">ระบบสร้างบันทึกข้อความ Word จากข้อมูลที่ส่งแล้ว หากดาวน์โหลดไม่เริ่ม ให้กดปุ่มด้านล่าง</p>
      ${memoButton("repair", data.code, true)}
      <p><button class="btn ghost" type="button" data-action="another-repair">แจ้งซ่อมรายการใหม่</button></p>
    </section>`;
}

async function pageEvent() {
  if (state.eventSuccess) return successEvent(state.eventSuccess);
  const cat = await catalog();
  const step = state.eventStep;
  const event = state.event;
  return `<section class="page-head"><h1>ขอเตรียมสถานที่</h1><p class="lead">ขั้นตอนที่ ${step} จาก 4 · ระบุอุปกรณ์เท่าที่ต้องใช้ ฝ่ายอาคารจะจัดให้ตามคิว</p></section>
    <form class="card" id="event-form">
      <div class="steps" aria-hidden="true">${[1, 2, 3, 4].map((n) => `<i class="${n <= step ? "on" : ""}"></i>`).join("")}</div>
      ${step === 1 ? eventStepInfo(cat, event) : ""}
      ${step === 2 ? eventStepGear(cat, event) : ""}
      ${step === 3 ? eventStepExtra(event) : ""}
      ${step === 4 ? eventStepReview(event) : ""}
      <div id="conflict-box">${conflictHtml()}</div>
      ${state.formError ? `<p class="error" role="alert">${esc(state.formError)}</p>` : ""}
      <div class="btn-row">
        ${step > 1 ? `<button class="btn ghost" type="button" data-action="event-back">ย้อนกลับ</button>` : `<a class="btn ghost" data-nav href="/">ยกเลิก</a>`}
        <button class="btn" type="submit" ${state.busy ? "disabled" : ""}>${step === 4 ? "ส่งคำขอจัดสถานที่" : "ถัดไป"}</button>
      </div>
    </form>`;
}

function eventStepInfo(cat, event) {
  return `<h2>รายละเอียดงาน</h2>
    <label class="field"><span>ชื่องาน / กิจกรรม</span><input data-bind="event.title" value="${esc(event.title)}" maxlength="200" required></label>
    <div class="field"><span>สถานที่จัดงาน</span><div class="chip-row">${chips("event", "venue", cat.venues, event.venue)}</div></div>
    ${event.venue === "อื่นๆ" ? `<label class="field"><span>ระบุชื่อสถานที่</span><input data-bind="event.customVenue" value="${esc(event.customVenue)}" maxlength="120"></label>` : ""}
    <label class="field"><span>วันที่จัดงาน</span><input type="date" data-bind="event.eventDate" value="${esc(event.eventDate)}" required></label>
    <div class="filters">
      <label class="field"><span>เวลาเริ่ม</span><input type="time" data-bind="event.startTime" value="${esc(event.startTime)}" required></label>
      <label class="field"><span>เวลาเลิก</span><input type="time" data-bind="event.endTime" value="${esc(event.endTime)}" required></label>
    </div>
    <label class="field"><span>วันเวลาที่ต้องจัดเสร็จ</span><input type="datetime-local" data-bind="event.readyAt" value="${esc(event.readyAt)}" required></label>
    <p class="help">ควรเป็นเวลาก่อนกิจกรรมเริ่ม เพื่อให้ฝ่ายอาคารจัดสถานที่ได้ทัน</p>
    <label class="field"><span>ชื่อครูผู้รับผิดชอบ</span><input data-bind="event.teacherName" value="${esc(event.teacherName)}" maxlength="100" required></label>
    <label class="field"><span>เบอร์ติดต่อ</span><input data-bind="event.contact" value="${esc(event.contact)}" maxlength="100" inputmode="tel" required></label>`;
}

function eventStepGear(cat, event) {
  const chosen = Object.values(event.items).filter((item) => Number(item.quantity) > 0).length;
  return `<h2>รายการอุปกรณ์</h2><p class="help">กดบวกหรือลบจำนวน เลือกไว้ ${chosen} รายการ หากไม่ได้ใช้อุปกรณ์ สามารถข้ามขั้นนี้ได้</p>
    ${cat.equipment
      .map(
        (group) => `<section class="equip-group"><h3>${esc(group.label)}</h3>
        ${group.items
          .map((item) => {
            const current = event.items[item.key] || { quantity: 0, option: "", note: "" };
            return `<div class="equip-row">
              <div><strong>${esc(item.label)}</strong>
                ${
                  item.options
                    ? `<select data-item-option="${esc(item.key)}" aria-label="ขนาด${esc(item.label)}">
                        <option value="">เลือกชุด</option>
                        ${item.options.map((option) => `<option ${current.option === option ? "selected" : ""}>${esc(option)}</option>`).join("")}
                      </select>`
                    : ""
                }
                ${item.noteLabel ? `<input data-item-note="${esc(item.key)}" value="${esc(current.note)}" maxlength="300" placeholder="${esc(item.noteLabel)}" aria-label="${esc(item.noteLabel)}">` : ""}
              </div>
              <div class="qty">
                <button type="button" data-action="qty" data-key="${esc(item.key)}" data-dir="-1" aria-label="ลดจำนวน${esc(item.label)}">−</button>
                <input data-item-qty="${esc(item.key)}" inputmode="numeric" value="${Number(current.quantity) || 0}" aria-label="จำนวน${esc(item.label)}">
                <button type="button" data-action="qty" data-key="${esc(item.key)}" data-dir="1" aria-label="เพิ่มจำนวน${esc(item.label)}">+</button>
              </div>
            </div>`;
          })
          .join("")}
      </section>`,
      )
      .join("")}`;
}

function eventStepExtra(event) {
  return `<h2>เพิ่มเติมและผังสถานที่</h2>
    <label class="field"><span>รายการเพิ่มเติมที่ไม่มีในรายการด้านบน</span><textarea data-bind="event.extraItems" maxlength="2000" placeholder="เช่น ขอผ้าคลุมสีขาวเพิ่ม 10 ผืน">${esc(event.extraItems)}</textarea></label>
    <div class="field"><span>รูปผังจัดสถานที่</span>
      <p class="help">ถ้ามีภาพร่างการจัดโต๊ะหรือเวที แนบได้ไม่เกิน 3 รูป</p>
      <input type="file" accept="image/*" multiple data-photos="event">
      ${photoDrafts(event.photos, "event")}
    </div>`;
}

function eventStepReview(event) {
  const lines = Object.entries(event.items)
    .filter(([, item]) => Number(item.quantity) > 0)
    .map(([key, item]) => {
      const label = equipmentLabel(key);
      return `<li>${esc(label)}${item.option ? ` (${esc(item.option)})` : ""} × ${Number(item.quantity)}${item.note ? ` — ${esc(item.note)}` : ""}</li>`;
    })
    .join("");
  return `<h2>ตรวจสอบคำขอ</h2>
    <p><strong>${esc(event.title)}</strong><br>${esc(event.venue === "อื่นๆ" ? event.customVenue : event.venue)}</p>
    <p>${esc(thaiDate(event.eventDate))} เวลา ${esc(event.startTime)}–${esc(event.endTime)} น.<br>จัดให้เสร็จภายใน ${esc(thaiReady(event.readyAt))}</p>
    <p>ผู้รับผิดชอบ ${esc(event.teacherName)} · ${esc(event.contact)}</p>
    ${lines ? `<ul>${lines}</ul>` : `<p class="help">ไม่ได้ขออุปกรณ์ในรายการมาตรฐาน</p>`}
    ${event.extraItems ? `<p class="pre">${esc(event.extraItems)}</p>` : ""}
    ${photoDrafts(event.photos, "event")}
    ${
      state.conflicts.length
        ? `<label class="check-line"><input type="checkbox" data-bind="event.confirmConflict" ${event.confirmConflict ? "checked" : ""}> รับทราบว่ามีการใช้สถานที่ซ้อน และต้องการส่งคำขอต่อไป</label>`
        : ""
    }`;
}

function successEvent(data) {
  return `<section class="card">
    <h1>ส่งคำขอเรียบร้อยแล้ว</h1>
    <p>เลขที่คำขอเตรียมสถานที่คือ</p>
    <p class="success-code">${esc(data.code)}</p>
    <div class="btn-row">
      <button class="btn ghost" type="button" data-action="copy" data-value="${esc(data.code)}">คัดลอกเลขที่</button>
      <a class="btn" data-nav href="/events/${esc(data.code)}">ดูสถานะคำขอ</a>
    </div>
    <p class="help">ระบบสร้างบันทึกข้อความ Word จากข้อมูลที่ส่งแล้ว หากดาวน์โหลดไม่เริ่ม ให้กดปุ่มด้านล่าง</p>
    ${memoButton("event", data.code, true)}
    <p><a data-nav href="/calendar">เปิดปฏิทินการใช้สถานที่</a></p>
    <p><button class="btn ghost" type="button" data-action="another-event">ส่งคำขอใหม่</button></p>
  </section>`;
}

function conflictHtml() {
  if (!state.conflicts.length) return "";
  return `<div class="warn-box"><strong>สถานที่นี้มีกิจกรรมอื่นในวันเดียวกัน</strong>
    <ul>${state.conflicts
      .map(
        (item) =>
          `<li>${esc(item.code)} ${esc(item.title)} เวลา ${esc(item.startTime)}–${esc(item.endTime)} น. (${esc(item.statusLabel)})</li>`,
      )
      .join("")}</ul>
    <p class="help">ยังส่งคำขอได้หากเป็นการใช้สถานที่คนละช่วงเวลา แต่ฝ่ายอาคารจะเห็นคำเตือนนี้</p></div>`;
}

async function pageTrack() {
  const params = new URLSearchParams(location.search);
  const q = params.get("q") || "";
  const kind = params.get("kind") || "all";
  const status = params.get("status") || "";
  const [repairs, events] = await Promise.all([
    kind === "event" ? { items: [] } : api(`/api/repairs?q=${encodeURIComponent(q)}&status=${encodeURIComponent(status)}`),
    kind === "repair" ? { items: [] } : api(`/api/events?q=${encodeURIComponent(q)}`),
  ]);
  const repairCards = repairs.items
    .map(
      (item) => `<a class="list-card" data-nav href="/track/${esc(item.code)}">
        <div class="list-top"><strong>${esc(item.code)}</strong>${badge(item.status, item.statusLabel)}</div>
        <div>${esc(item.locationLabel)} · ${esc(item.itemLabel)}</div>
        <div class="meta">${esc(item.reporterName)} · ${esc(thaiDate(item.createdOn))} ${urgencyBadge(item.urgency, item.urgencyLabel)}</div>
      </a>`,
    )
    .join("");
  const eventCards = events.items
    .map(
      (item) => `<a class="list-card" data-nav href="/events/${esc(item.code)}">
        <div class="list-top"><strong>${esc(item.code)}</strong>${badge(item.status, item.statusLabel)}</div>
        <div>${esc(item.title)}</div>
        <div class="meta">${esc(item.venueLabel)} · ${esc(thaiDate(item.eventDate))} ${esc(item.startTime)}–${esc(item.endTime)} น.</div>
      </a>`,
    )
    .join("");
  const empty = !repairCards && !eventCards;
  return `<section class="page-head"><h1>ติดตามสถานะ</h1><p class="lead">ค้นด้วยเลขที่ใบงาน ห้องเรียน หรือชื่อครู เช่น RP-2026-0001 หรือ ป.1/6</p></section>
    <form class="card" id="track-form">
      <label class="field"><span>คำค้น</span><input name="q" value="${esc(q)}" placeholder="เลขที่ใบงาน ห้อง หรือชื่อครู"></label>
      <div class="seg">
        ${[
          ["all", "ทั้งหมด"],
          ["repair", "แจ้งซ่อม"],
          ["event", "จัดงาน"],
        ]
          .map(
            ([key, text]) =>
              `<button type="button" class="${kind === key ? "active" : ""}" data-action="track-kind" data-value="${key}">${text}</button>`,
          )
          .join("")}
      </div>
      <input type="hidden" name="kind" value="${esc(kind)}">
      <div class="btn-row"><button class="btn" type="submit">ค้นหา</button></div>
    </form>
    <div class="stack" style="margin-top:14px">
      ${repairCards}${eventCards}
      ${
        empty
          ? `<div class="card empty"><strong>${q ? "ไม่พบรายการที่ตรงกับคำค้น" : "ยังไม่มีรายการ"}</strong><p>${
              q
                ? "ลองตรวจเลขที่ใบงานอีกครั้ง หรือค้นด้วยชื่อครูผู้แจ้ง"
                : "เมื่อมีการแจ้งซ่อมหรือขอจัดสถานที่ รายการล่าสุดจะแสดงที่นี่"
            }</p></div>`
          : ""
      }
    </div>`;
}

async function pageRepairDetail(code, admin) {
  if (!/^RP-\d{4}-\d{4}$/.test(code)) return notFound("เลขที่ใบแจ้งซ่อมไม่ถูกต้อง");
  if (admin && !(await ensureAdmin())) return loginCard();
  const data = admin ? await api(`/api/admin/repairs/${code}`) : await api(`/api/repairs/${code}`);
  state.memoCurrent = { kind: "repair", data };
  const cat = admin ? await catalog() : null;
  return `${admin ? adminTabs("/admin/repairs") : ""}
    <article class="card">
      <div class="list-top"><h1 style="margin:0">${esc(data.code)}</h1>${badge(data.status, data.statusLabel)}</div>
      <p class="meta">แจ้งเมื่อ ${esc(thaiDateTime(data.createdAt))}</p>
      <p><strong>${esc(data.locationLabel)}</strong><br>${esc(data.categoryLabel)} · ${esc(data.itemLabel)} ${urgencyBadge(data.urgency, data.urgencyLabel)}</p>
      <p>ผู้แจ้ง ${esc(data.reporterName)}${data.contact ? ` · ${esc(data.contact)}` : ""}</p>
      <p class="pre">${esc(data.description)}</p>
      <p>ผู้รับผิดชอบ: ${esc(data.assignee || "ยังไม่ระบุ")}</p>
      ${data.adminNotes ? `<div class="ok-box"><strong>บันทึกฝ่ายอาคาร</strong><p class="pre">${esc(data.adminNotes)}</p></div>` : ""}
      <h2>ความคืบหน้า</h2>
      <ol class="timeline">${(data.timeline || [])
        .map(
          (item) =>
            `<li><strong>${esc(item.statusLabel)}</strong><div class="meta">${esc(thaiDateTime(item.createdAt))} · ${esc(item.actor || "")}</div></li>`,
        )
        .join("")}</ol>
      ${gallery(data.photos)}
      <div class="no-print memo-actions">${memoButton("repair", data.code)}</div>
      ${
        admin
          ? `<div class="no-print">
            <h2>อัปเดตงาน</h2>
            <div class="status-picks">${cat.repairStatuses
              .map(
                (item) =>
                  `<button type="button" class="btn ghost small" data-action="set-status" data-kind="repairs" data-code="${esc(data.code)}" data-value="${item.key}" aria-pressed="${data.status === item.key}">${esc(item.label)}</button>`,
              )
              .join("")}</div>
            <form id="staff-form" data-kind="repairs" data-code="${esc(data.code)}" style="margin-top:12px">
              <label class="field"><span>ชื่อช่าง / นักการภารโรง</span><input name="assignee" value="${esc(data.assignee || "")}" maxlength="100"></label>
              <label class="field"><span>บันทึกถึงผู้แจ้ง</span><textarea name="adminNotes" maxlength="4000">${esc(data.adminNotes || "")}</textarea><span class="help">ข้อความนี้แสดงบนหน้าติดตามสถานะ</span></label>
              <button class="btn" type="submit">บันทึกข้อมูลเจ้าหน้าที่</button>
            </form>
            <label class="field" style="margin-top:12px"><span>รูปหลังดำเนินงาน</span><input type="file" accept="image/*" data-upload="repairs" data-code="${esc(data.code)}"></label>
            <a class="btn ghost" data-nav href="/print/repair/${esc(data.code)}">เปิดใบงานสำหรับพิมพ์</a>
            ${trashButton("repairs", data.code)}
          </div>`
          : `<p class="no-print"><a class="btn ghost" data-nav href="/print/repair/${esc(data.code)}">พิมพ์ใบงาน</a></p>`
      }
    </article>`;
}

async function pageEventDetail(code, admin) {
  if (!/^EV-\d{4}-\d{4}$/.test(code)) return notFound("เลขที่คำขอไม่ถูกต้อง");
  if (admin && !(await ensureAdmin())) return loginCard();
  const data = admin ? await api(`/api/admin/events/${code}`) : await api(`/api/events/${code}`);
  state.memoCurrent = { kind: "event", data };
  const cat = admin ? await catalog() : null;
  return `${admin ? adminTabs("/admin/events") : ""}
    <article class="card">
      <div class="list-top"><h1 style="margin:0">${esc(data.code)}</h1>${badge(data.status, data.statusLabel)}</div>
      <p><strong>${esc(data.title)}</strong></p>
      <p>${esc(data.venueLabel)}<br>${esc(thaiDate(data.eventDate))} เวลา ${esc(data.startTime)}–${esc(data.endTime)} น.<br>จัดเสร็จภายใน ${esc(thaiReady(data.readyAt))}</p>
      <p>ผู้รับผิดชอบ ${esc(data.teacherName)}${data.contact ? ` · ${esc(data.contact)}` : ""}</p>
      <p>ฝ่ายอาคาร: ${esc(data.assignee || "ยังไม่ระบุ")}</p>
      ${itemList(data.items)}
      ${data.extraItems ? `<p class="pre">${esc(data.extraItems)}</p>` : ""}
      ${data.adminNotes ? `<div class="ok-box"><strong>บันทึกฝ่ายอาคาร</strong><p class="pre">${esc(data.adminNotes)}</p></div>` : ""}
      <h2>ความคืบหน้า</h2>
      <ol class="timeline">${(data.timeline || [])
        .map((item) => `<li><strong>${esc(item.statusLabel)}</strong><div class="meta">${esc(thaiDateTime(item.createdAt))}</div></li>`)
        .join("")}</ol>
      ${gallery(data.photos)}
      <div class="no-print memo-actions">${memoButton("event", data.code)}</div>
      ${
        admin
          ? `<div class="no-print">
            <h2>อัปเดตงาน</h2>
            <div class="status-picks">${cat.eventStatuses
              .map(
                (item) =>
                  `<button type="button" class="btn ghost small" data-action="set-status" data-kind="events" data-code="${esc(data.code)}" data-value="${item.key}" aria-pressed="${data.status === item.key}">${esc(item.label)}</button>`,
              )
              .join("")}</div>
            <form id="staff-form" data-kind="events" data-code="${esc(data.code)}" style="margin-top:12px">
              <label class="field"><span>ชื่อผู้รับผิดชอบจัดสถานที่</span><input name="assignee" value="${esc(data.assignee || "")}" maxlength="100"></label>
              <label class="field"><span>บันทึกถึงผู้ขอ</span><textarea name="adminNotes">${esc(data.adminNotes || "")}</textarea></label>
              <button class="btn" type="submit">บันทึกข้อมูลเจ้าหน้าที่</button>
            </form>
            <label class="field"><span>รูปหลังดำเนินงาน</span><input type="file" accept="image/*" data-upload="events" data-code="${esc(data.code)}"></label>
            <a class="btn ghost" data-nav href="/print/event/${esc(data.code)}">เปิดใบจัดสถานที่สำหรับพิมพ์</a>
            ${trashButton("events", data.code)}
          </div>`
          : `<p class="no-print"><a class="btn ghost" data-nav href="/print/event/${esc(data.code)}">พิมพ์รายการ</a></p>`
      }
    </article>`;
}

async function pageCalendar() {
  const { year, month } = state.cal;
  const from = isoDate(year, month, 1);
  const last = new Date(year, month, 0).getDate();
  const to = isoDate(year, month, last);
  const data = await api(`/api/events/calendar?from=${from}&to=${to}`);
  const byDate = new Map();
  for (const item of data.items) {
    if (!byDate.has(item.eventDate)) byDate.set(item.eventDate, []);
    byDate.get(item.eventDate).push(item);
  }
  const firstDow = new Date(year, month - 1, 1).getDay();
  const cells = [...Array(firstDow).fill(null), ...Array.from({ length: last }, (_, i) => i + 1)];
  const today = new Date();
  const todayIso = isoDate(today.getFullYear(), today.getMonth() + 1, today.getDate());
  const title = new Intl.DateTimeFormat("th-TH", { month: "long", year: "numeric" }).format(new Date(year, month - 1, 1));
  const groups = [...byDate.entries()]
    .map(
      ([date, items]) => `<section class="agenda-day" id="day-${date}"><h2>${esc(thaiDate(date))}</h2>
        ${items
          .map(
            (item) =>
              `<a class="list-card" data-nav href="/events/${esc(item.code)}"><strong>${esc(item.title)}</strong><div class="meta">${esc(item.venueLabel)} · ${esc(item.startTime)}–${esc(item.endTime)} น. ${esc(item.statusLabel)}</div></a>`,
          )
          .join("")}</section>`,
    )
    .join("");
  return `<section class="page-head"><h1>ปฏิทินการใช้สถานที่</h1><p class="lead">ดูกิจกรรมที่ขอไว้แล้ว ก่อนส่งคำขอใหม่ในวันและสถานที่เดียวกัน</p></section>
    <section class="card">
      <div class="month-head">
        <button class="btn ghost small" type="button" data-action="cal-move" data-dir="-1">เดือนก่อน</button>
        <strong>${esc(title)}</strong>
        <button class="btn ghost small" type="button" data-action="cal-move" data-dir="1">เดือนถัดไป</button>
      </div>
      <div class="month-grid">
        ${["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"].map((day) => `<div class="dow">${day}</div>`).join("")}
        ${cells
          .map((day) => {
            if (!day) return `<div></div>`;
            const date = isoDate(year, month, day);
            const count = byDate.get(date)?.length || 0;
            return `<button type="button" class="day${count ? " has" : ""}${date === todayIso ? " today" : ""}" data-action="cal-day" data-date="${date}">${day}${count ? `<small>${count} งาน</small>` : ""}</button>`;
          })
          .join("")}
      </div>
    </section>
    ${groups || `<div class="card empty"><strong>เดือนนี้ยังไม่มีงานในปฏิทิน</strong><p>เมื่อมีคำขอเตรียมสถานที่ วันและสถานที่จะแสดงที่นี่</p><a data-nav href="/event">ขอเตรียมสถานที่</a></div>`}`;
}

async function pageAdminHome() {
  if (!(await ensureAdmin())) return loginCard();
  const data = await api("/api/admin/dashboard");
  const quiet = data.openRepairs + data.upcomingEvents + data.completedThisMonth === 0;
  return `${adminTabs("/admin")}
    ${banner()}
    <h1>ภาพรวมงานอาคาร</h1>
    <div class="kpis">
      <a class="card kpi" data-nav href="/admin/repairs?open=1"><b>${data.openRepairs}</b><span>งานแจ้งซ่อมรอดำเนินการ</span></a>
      <a class="card kpi" data-nav href="/admin/repairs?urgency=high&open=1"><b>${data.urgentRepairs}</b><span>งานด่วนที่ยังไม่เสร็จ</span></a>
      <a class="card kpi" data-nav href="/admin/events"><b>${data.upcomingEvents}</b><span>งานจัดสถานที่ที่กำลังจะมาถึง</span></a>
      <div class="card kpi"><b>${data.completedThisMonth}</b><span>งานเสร็จสิ้นเดือนนี้</span></div>
    </div>
    ${quiet ? `<div class="card empty"><strong>ยังไม่มีงานในระบบ</strong><p>เมื่อครูแจ้งซ่อมหรือขอจัดสถานที่ ตัวเลขและรายการจะปรากฏที่หน้านี้</p></div>` : ""}
    <section class="card"><h2>แจ้งซ่อมล่าสุด</h2>${
      data.recentRepairs.length
        ? data.recentRepairs
            .map(
              (item) =>
                `<a class="list-card" data-nav href="/admin/repairs/${esc(item.code)}"><div class="list-top"><strong>${esc(item.code)}</strong>${badge(item.status, item.statusLabel)}</div><div>${esc(item.locationLabel)} · ${esc(item.itemLabel)}</div></a>`,
            )
            .join("")
        : `<p class="help">ยังไม่มีใบแจ้งซ่อม</p>`
    }</section>
    <section class="card"><h2>งานจัดสถานที่ที่กำลังจะถึง</h2>${
      data.upcomingEventItems.length
        ? data.upcomingEventItems
            .map(
              (item) =>
                `<a class="list-card" data-nav href="/admin/events/${esc(item.code)}"><strong>${esc(item.title)}</strong><div class="meta">${esc(thaiDate(item.eventDate))} · ${esc(item.venueLabel)}</div></a>`,
            )
            .join("")
        : `<p class="help">ยังไม่มีงานที่กำลังจะมาถึง</p>`
    }</section>`;
}

async function pageAdminRepairs() {
  if (!(await ensureAdmin())) return loginCard();
  const cat = await catalog();
  const params = new URLSearchParams(location.search);
  const query = {
    q: params.get("q") || "",
    status: params.get("status") || "",
    urgency: params.get("urgency") || "",
    category: params.get("category") || "",
    location: params.get("location") || "",
    from: params.get("from") || "",
    to: params.get("to") || "",
  };
  const open = params.get("open") === "1";
  const data = await api(`/api/admin/repairs?${params.toString()}`);
  const items = open && !query.status ? data.items.filter((item) => item.status !== "done") : data.items;
  return `${adminTabs("/admin/repairs")}${banner()}
    <div class="list-top"><h1>งานแจ้งซ่อม</h1><a class="btn ghost small" href="/api/admin/repairs/export.csv?${params.toString()}">ส่งออก CSV</a></div>
    <form class="card filters" id="filter-form" data-base="/admin/repairs">
      <label class="field"><span>ค้นหา</span><input name="q" value="${esc(query.q)}"></label>
      <label class="field"><span>สถานะ</span><select name="status"><option value="">ทั้งหมด</option>${options(cat.repairStatuses, query.status)}</select></label>
      <label class="field"><span>ความเร่งด่วน</span><select name="urgency"><option value="">ทั้งหมด</option>${options(cat.urgency, query.urgency)}</select></label>
      <label class="field"><span>หมวด</span><select name="category"><option value="">ทั้งหมด</option>${cat.categories.map((item) => `<option value="${esc(item.key)}" ${query.category === item.key ? "selected" : ""}>${esc(item.label)}</option>`).join("")}</select></label>
      <label class="field"><span>ห้อง / สถานที่</span><input name="location" value="${esc(query.location)}"></label>
      <label class="field"><span>ตั้งแต่วันที่</span><input type="date" name="from" value="${esc(query.from)}"></label>
      <label class="field"><span>ถึงวันที่</span><input type="date" name="to" value="${esc(query.to)}"></label>
      ${open ? `<input type="hidden" name="open" value="1">` : ""}
      <button class="btn" type="submit">กรองรายการ</button>
    </form>
    <div class="stack">${
      items.length
        ? items.map((item) => repairAdminCard(item, cat)).join("")
        : `<div class="card empty"><strong>ไม่มีงานตามตัวกรองนี้</strong><p>ลองเคลียร์ตัวกรอง หรือรอให้ครูส่งเรื่องแจ้งซ่อมจากหน้าแรก</p></div>`
    }</div>`;
}

function repairAdminCard(item, cat) {
  return `<article class="list-card">
    <div class="list-top"><a data-nav href="/admin/repairs/${esc(item.code)}"><strong>${esc(item.code)}</strong></a>${urgencyBadge(item.urgency, item.urgencyLabel)}</div>
    <div>${esc(item.locationLabel)} · ${esc(item.itemLabel)}</div>
    <div class="meta">${esc(item.reporterName)} · ${esc(thaiDate(item.createdOn))}${item.assignee ? ` · ${esc(item.assignee)}` : ""}</div>
    <label class="field"><span>สถานะ</span>
      <select data-status-kind="repairs" data-status-code="${esc(item.code)}">${options(cat.repairStatuses, item.status)}</select>
    </label>
    ${trashButton("repairs",item.code)}
  </article>`;
}

async function pageAdminEvents() {
  if (!(await ensureAdmin())) return loginCard();
  const cat = await catalog();
  const params = new URLSearchParams(location.search);
  const data = await api(`/api/admin/events?${params.toString()}`);
  return `${adminTabs("/admin/events")}${banner()}
    <div class="list-top"><h1>งานจัดสถานที่</h1><a class="btn ghost small" href="/api/admin/events/export.csv?${params.toString()}">ส่งออก CSV</a></div>
    <form class="card filters" id="filter-form" data-base="/admin/events">
      <label class="field"><span>ค้นหา</span><input name="q" value="${esc(params.get("q") || "")}"></label>
      <label class="field"><span>สถานะ</span><select name="status"><option value="">ทั้งหมด</option>${options(cat.eventStatuses, params.get("status") || "")}</select></label>
      <label class="field"><span>สถานที่</span><select name="venue"><option value="">ทั้งหมด</option>${cat.venues.map((venue) => `<option ${params.get("venue") === venue ? "selected" : ""}>${esc(venue)}</option>`).join("")}</select></label>
      <label class="field"><span>ตั้งแต่วันที่</span><input type="date" name="from" value="${esc(params.get("from") || "")}"></label>
      <label class="field"><span>ถึงวันที่</span><input type="date" name="to" value="${esc(params.get("to") || "")}"></label>
      <button class="btn" type="submit">กรองรายการ</button>
    </form>
    <div class="stack">${
      data.items.length
        ? data.items
            .map(
              (item) => `<article class="list-card">
              <div class="list-top"><a data-nav href="/admin/events/${esc(item.code)}"><strong>${esc(item.title)}</strong></a>${badge(item.status, item.statusLabel)}</div>
              <div class="meta">${esc(item.code)} · ${esc(item.venueLabel)} · ${esc(thaiDate(item.eventDate))} ${esc(item.startTime)}–${esc(item.endTime)}</div>
              <label class="field"><span>สถานะ</span><select data-status-kind="events" data-status-code="${esc(item.code)}">${options(cat.eventStatuses, item.status)}</select></label>
              ${trashButton("events",item.code)}
            </article>`,
            )
            .join("")
        : `<div class="card empty"><strong>ยังไม่มีคำขอจัดสถานที่</strong><p>เมื่อครูส่งคำขอ รายการและรายการอุปกรณ์จะมาแสดงที่นี่</p></div>`
    }</div>`;
}

function trashButton(kind, code) {
  return `<button class="btn ghost small trash-action" type="button" data-action="trash-job" data-kind="${kind}" data-code="${esc(code)}">ย้ายลงถังขยะ</button>`;
}

async function pageTrash() {
  if (!(await ensureAdmin())) return loginCard();
  const offset = Math.max(0, Math.floor(Number(new URLSearchParams(location.search).get("offset")) || 0));
  const data = await api(`/api/admin/trash?offset=${offset}`);
  const prev = data.offset > 0 ? `<a class="btn ghost small" data-nav href="/admin/trash?offset=${Math.max(0,data.offset-data.limit)}">ก่อนหน้า</a>` : "";
  const next = data.offset+data.limit < data.total ? `<a class="btn ghost small" data-nav href="/admin/trash?offset=${data.offset+data.limit}">ถัดไป</a>` : "";
  return `${adminTabs("/admin/trash")}${banner()}
    <h1>ถังขยะ</h1>
    <p class="lead">ใบงานที่ส่งผิดหรือส่งซ้ำสามารถกู้คืนได้ ข้อมูลและรูปแนบจะยังอยู่ครบ</p>
    <p class="meta">ทั้งหมด ${data.total} รายการ</p>
    <div class="stack">${data.items.length ? data.items.map(item => `<article class="list-card">
      <div class="list-top"><strong>${esc(item.code)}</strong><span class="meta">${item.kind === "repairs" ? "แจ้งซ่อม" : "จัดสถานที่"}</span></div>
      <strong>${esc(item.title)}</strong><div>${esc(item.location)} · ${esc(item.reporter)}</div>
      <p class="meta">ย้ายลงถังขยะเมื่อ ${esc(thaiDateTime(item.deletedAt))}</p>
      <button class="btn ghost small" type="button" data-action="restore-job" data-kind="${esc(item.kind)}" data-code="${esc(item.code)}">กู้คืนใบงาน</button>
    </article>`).join("") : `<div class="card empty"><strong>ไม่มีรายการในหน้านี้</strong><p>งานที่ย้ายลงถังขยะจะแสดงที่นี่</p></div>`}</div>
    <div class="btn-row">${prev}${next}</div>`;
}

async function pageSettings() {
  if (!(await ensureAdmin())) return loginCard();
  const settings = await api("/api/admin/settings");
  const sources = settings.detectedSources || [];
  const hasGroup = sources.some((item) => item.type === "group");
  return `${adminTabs("/admin/settings")}${banner()}
    <h1>ตั้งค่าระบบ</h1>
    <form class="card" id="password-form">
      <h2>รหัสผ่านผู้ดูแล</h2>
      <label class="field"><span>รหัสผ่านปัจจุบัน</span><input type="password" name="currentPassword" autocomplete="current-password" required></label>
      <label class="field"><span>รหัสผ่านใหม่</span><input type="password" name="newPassword" autocomplete="new-password" minlength="8" required></label>
      <button class="btn" type="submit">เปลี่ยนรหัสผ่าน</button>
    </form>
    <form class="card" id="settings-form">
      <h2>LINE Messaging API</h2>
      <p class="help">เชิญบอทเข้ากลุ่มไลน์ของฝ่ายอาคาร แล้วให้สมาชิกส่งข้อความใดก็ได้ในกลุ่ม จากนั้นกดใช้ Group ID ที่ระบบตรวจพบ โทเคนจากตัวแปรสภาพแวดล้อมจะถูกใช้จนกว่าจะบันทึกค่าใหม่ที่นี่</p>
      <label class="field"><span>Channel access token</span><input name="lineChannelAccessToken" placeholder="${settings.tokenConfigured ? esc(settings.tokenHint) + " เว้นว่างหากไม่เปลี่ยน" : "วางโทเคนจาก LINE Developers"}" autocomplete="off"></label>
      <label class="field"><span>ผู้รับ (Group ID / Room ID / User ID)</span><input name="lineTargetId" value="${esc(settings.targetId || "")}"></label>
      <label class="field"><span>ที่อยู่เว็บไซต์สำหรับลิงก์ในข้อความ</span><input name="appBaseUrl" value="${esc(settings.appBaseUrl || "")}" placeholder="https://ชื่อบริการ.onrender.com"></label>
      <label class="field"><span>Channel secret (ถ้าต้องการตรวจลายเซ็นเว็บฮุค)</span><input name="lineChannelSecret" placeholder="${settings.secretConfigured ? "บันทึกไว้แล้ว เว้นว่างหากไม่เปลี่ยน" : "ไม่บังคับ"}" autocomplete="off"></label>
      <label class="check-line"><input type="checkbox" name="notifyRepairNew" ${settings.notifyRepairNew ? "checked" : ""}> แจ้งเมื่อมีงานซ่อมใหม่</label>
      <label class="check-line"><input type="checkbox" name="notifyRepairUrgentOnly" ${settings.notifyRepairUrgentOnly ? "checked" : ""}> แจ้งเฉพาะงานซ่อมระดับด่วนมาก</label>
      <label class="check-line"><input type="checkbox" name="notifyStatusUpdate" ${settings.notifyStatusUpdate ? "checked" : ""}> แจ้งเมื่อมีการอัปเดตสถานะ</label>
      <label class="check-line"><input type="checkbox" name="notifyEventNew" ${settings.notifyEventNew ? "checked" : ""}> แจ้งเมื่อมีคำขอเตรียมสถานที่ใหม่</label>
      <div class="btn-row"><button class="btn" type="submit">บันทึกการตั้งค่า LINE</button></div>
    </form>
    <section class="card">
      <h2>Group ID ที่ตรวจพบ</h2>
      <p class="help">ตั้ง Webhook URL ของบอทเป็น <strong>${esc(location.origin)}/api/line/webhook</strong> แล้วเชิญบอทเข้ากลุ่มโรงเรียน</p>
      ${
        sources.length
          ? `<ul>${sources
              .map(
                (item) =>
                  `<li><strong>${esc(sourceLabel(item.type))}</strong> ${esc(item.id)}<div class="meta">${esc(item.preview || "")} · ${esc(thaiDateTime(item.receivedAt))}</div></li>`,
              )
              .join("")}</ul>
            <button class="btn" type="button" data-action="use-line">${hasGroup ? "ใช้ Group ID ที่ตรวจพบล่าสุด" : "ใช้ ID ที่ตรวจพบล่าสุด"}</button>`
          : `<div class="empty"><strong>ยังไม่พบรหัสจาก LINE</strong><p>เชิญบอทเข้ากลุ่ม แล้วส่งข้อความสักข้อความ จากนั้นรีเฟรชหน้านี้</p></div>`
      }
      <div class="btn-row"><button class="btn gold" type="button" data-action="test-line">ทดสอบส่งแจ้งเตือน LINE</button></div>
      <div id="line-result" class="${state.lineResult ? (state.lineResult.ok ? "ok-box" : "warn-box") : ""}" ${state.lineResult ? "" : "hidden"}>${state.lineResult ? esc(state.lineResult.message) : ""}</div>
    </section>`;
}

async function pagePrintRepair(code) {
  const loaded = await loadEither(`/api/admin/repairs/${code}`, `/api/repairs/${code}`);
  const data = loaded.data;
  return `<article class="print-sheet">
    <div class="school-print"><strong>โรงเรียนอนุบาลเคหะบางพลี (๑๐ ปี สปช.)</strong><div>ใบสั่งงานซ่อมอาคารสถานที่และครุภัณฑ์</div></div>
    <p class="no-print"><button class="btn" type="button" data-action="print">พิมพ์ใบงาน</button></p>
    <p><strong>เลขที่ ${esc(data.code)}</strong> · ${esc(data.statusLabel)} · ${esc(data.urgencyLabel)}</p>
    <p>วันที่แจ้ง ${esc(thaiDateTime(data.createdAt))}<br>สถานที่ ${esc(data.locationLabel)}<br>หมวด ${esc(data.categoryLabel)} · ${esc(data.itemLabel)}</p>
    <p>ผู้แจ้ง ${esc(data.reporterName)}${data.contact ? ` โทร ${esc(data.contact)}` : ""}<br>ผู้รับงาน ${esc(data.assignee || "........................")}</p>
    <p class="pre">${esc(data.description)}</p>
    ${data.adminNotes ? `<p>บันทึก: ${esc(data.adminNotes)}</p>` : ""}
    ${gallery(data.photos)}
    <div class="signs"><div><span class="line"></span>ผู้รับมอบงาน</div><div><span class="line"></span>ผู้ปฏิบัติงาน</div><div><span class="line"></span>ผู้ตรวจสอบ</div></div>
  </article>`;
}

async function pagePrintEvent(code) {
  const loaded = await loadEither(`/api/admin/events/${code}`, `/api/events/${code}`);
  const data = loaded.data;
  return `<article class="print-sheet">
    <div class="school-print"><strong>โรงเรียนอนุบาลเคหะบางพลี (๑๐ ปี สปช.)</strong><div>ใบเตรียมสถานที่และอุปกรณ์จัดงาน</div></div>
    <p class="no-print"><button class="btn" type="button" data-action="print">พิมพ์ใบงาน</button></p>
    <p><strong>เลขที่ ${esc(data.code)}</strong> · ${esc(data.statusLabel)}</p>
    <p>งาน ${esc(data.title)}<br>สถานที่ ${esc(data.venueLabel)}<br>วันที่ ${esc(thaiDate(data.eventDate))} เวลา ${esc(data.startTime)}–${esc(data.endTime)} น.<br>ต้องจัดเสร็จ ${esc(thaiReady(data.readyAt))}</p>
    <p>ผู้ขอ ${esc(data.teacherName)}${data.contact ? ` โทร ${esc(data.contact)}` : ""}<br>ผู้จัด ${esc(data.assignee || "........................")}</p>
    <table class="print-table"><thead><tr><th>รายการ</th><th>จำนวน</th><th>หมายเหตุ</th><th>ตรวจ</th></tr></thead><tbody>
      ${(data.items || [])
        .map(
          (item) =>
            `<tr><td>${esc(item.label)}${item.option ? ` (${esc(item.option)})` : ""}</td><td>${item.quantity}</td><td>${esc(item.note || "")}</td><td><span class="box"></span></td></tr>`,
        )
        .join("")}
      ${data.extraItems ? `<tr><td colspan="4">เพิ่มเติม: ${esc(data.extraItems)}</td></tr>` : ""}
      ${data.items?.length ? "" : `<tr><td colspan="4">ไม่มีรายการอุปกรณ์ในแบบฟอร์ม</td></tr>`}
    </tbody></table>
    ${data.adminNotes ? `<p>บันทึก: ${esc(data.adminNotes)}</p>` : ""}
    ${gallery(data.photos)}
    <div class="signs"><div><span class="line"></span>ผู้รับมอบงาน</div><div><span class="line"></span>ผู้จัดสถานที่</div><div><span class="line"></span>ผู้ตรวจสอบ</div></div>
  </article>`;
}

function loginCard() {
  return `<section class="card" style="max-width:460px;margin:24px auto"><h1>เข้าสู่ระบบฝ่ายอาคาร</h1>
    <p class="lead">สำหรับเจ้าหน้าที่อาคารสถานที่เท่านั้น กรุณาเข้าสู่ระบบด้วยรหัสผ่านของผู้ดูแล</p>
    <form id="login-form">
      <label class="field"><span>รหัสผ่าน</span><input type="password" name="password" autocomplete="current-password" required></label>
      ${state.formError ? `<p class="error" role="alert">${esc(state.formError)}</p>` : ""}
      <button class="btn block" type="submit">เข้าสู่ระบบ</button>
    </form></section>`;
}

function adminTabs(active) {
  const tabs = [
    ["/admin", "ภาพรวม"],
    ["/admin/repairs", "แจ้งซ่อม"],
    ["/admin/events", "จัดสถานที่"],
    ["/admin/trash", "ถังขยะ"],
    ["/admin/settings", "ตั้งค่า"],
  ];
  return `<nav class="admin-tabs" aria-label="เมนูผู้ดูแล">${tabs
    .map(([href, label]) => `<a data-nav href="${href}" ${active === href ? 'aria-current="page"' : ""}>${label}</a>`)
    .join("")}</nav>`;
}

function banner() {
  if (!state.me?.mustChangePassword) return "";
  return `<div class="banner">รหัสผ่านผู้ดูแลยังเป็นค่าเริ่มต้น (admin1234) กรุณาเปลี่ยนทันทีที่เมนูตั้งค่า เพื่อป้องกันไม่ให้ผู้อื่นเข้าสู่ระบบ</div>`;
}

function notFound(message) {
  return `<section class="card"><h1>ไม่พบรายการ</h1><p>${esc(message)}</p><a data-nav href="/track">กลับไปค้นหา</a></section>`;
}

function chips(scope, field, options, current) {
  return options
    .map((option) => {
      const value = typeof option === "string" ? option : option.value;
      const label = typeof option === "string" ? option : option.label;
      return `<button type="button" class="chip${current === value ? " active" : ""}" data-action="pick" data-scope="${scope}" data-field="${field}" data-value="${esc(value)}">${esc(label)}</button>`;
    })
    .join("");
}

function photoDrafts(photos, scope) {
  if (!photos?.length) return "";
  return `<div class="gallery">${photos
    .map((url, index) => {
      const safe = safeImage(url);
      if (!safe) return "";
      return `<div class="thumb-wrap"><img src="${safe}" alt="รูปที่เลือกไว้"><button type="button" data-action="remove-photo" data-scope="${scope}" data-index="${index}">เอาออก</button></div>`;
    })
    .join("")}</div>`;
}

function gallery(photos) {
  if (!photos?.length) return "";
  return `<div class="gallery">${photos
    .map((photo) => {
      const safe = safeImage(photo.url);
      if (!safe) return "";
      return `<figure><img src="${safe}" alt="${esc(photoKindLabel(photo.kind))}"><figcaption>${esc(photoKindLabel(photo.kind))}</figcaption></figure>`;
    })
    .join("")}</div>`;
}

function itemList(items) {
  if (!items?.length) return `<p class="help">ไม่มีรายการอุปกรณ์ในแบบฟอร์ม</p>`;
  return `<ul>${items
    .map(
      (item) =>
        `<li>${esc(item.label)}${item.option ? ` (${esc(item.option)})` : ""} × ${item.quantity}${item.note ? ` — ${esc(item.note)}` : ""}</li>`,
    )
    .join("")}</ul>`;
}

function options(list, current) {
  return list
    .map((item) => `<option value="${esc(item.key)}" ${item.key === current ? "selected" : ""}>${esc(item.label)}</option>`)
    .join("");
}

function sourceLabel(type) {
  if (type === "group") return "กลุ่ม";
  if (type === "room") return "ห้องแชท";
  return "ผู้ใช้";
}

function urgencyLabel(key) {
  return state.catalog?.urgency?.find((item) => item.key === key)?.label || key;
}

function equipmentLabel(key) {
  for (const group of state.catalog?.equipment || []) {
    const found = group.items.find((item) => item.key === key);
    if (found) return found.label;
  }
  return key;
}

async function onClick(event) {
  const link = event.target.closest("a[data-nav]");
  if (link) {
    event.preventDefault();
    navigate(link.getAttribute("href"));
    return;
  }
  const button = event.target.closest("[data-action]");
  if (!button) return;
  try {
    await runAction(button);
  } catch (error) {
    toast(error.message || "ทำรายการไม่สำเร็จ");
  }
}

async function runAction(button) {
  const action = button.dataset.action;
  if (action === "pick") {
    state[button.dataset.scope][button.dataset.field] = button.dataset.value;
    if (button.dataset.scope === "repair" && button.dataset.field === "room") state.repair.customRoom = "";
    if (button.dataset.scope === "repair" && button.dataset.field === "categoryKey") {
      state.repair.item = "";
      state.repair.customItem = "";
    }
    if (button.dataset.field === "venue") scheduleConflict();
    state.formError = "";
    persistDrafts();
    await render();
    return;
  }
  if (action === "repair-back") {
    state.repairStep = Math.max(1, state.repairStep - 1);
    state.formError = "";
    await render();
    return;
  }
  if (action === "event-back") {
    state.eventStep = Math.max(1, state.eventStep - 1);
    state.formError = "";
    await render();
    return;
  }
  if (action === "qty") {
    const item = ensureItem(button.dataset.key);
    item.quantity = clampQty(Number(item.quantity) + Number(button.dataset.dir));
    const input = button.parentElement.querySelector("input");
    if (input) input.value = item.quantity;
    persistDrafts();
    return;
  }
  if (action === "remove-photo") {
    const bucket = button.dataset.scope === "event" ? state.event.photos : state.repair.photos;
    bucket.splice(Number(button.dataset.index), 1);
    await render();
    return;
  }
  if (action === "download-memo") {
    const { kind, code } = button.dataset;
    if (!["repair", "event"].includes(kind)) return;
    const cached = state.memoCurrent;
    const data = cached?.kind === kind && cached.data.code === code ? cached.data : await api(`/api/${kind === "repair" ? "repairs" : "events"}/${encodeURIComponent(code)}`);
    await downloadMemo(kind, data);
    return;
  }
  if (action === "copy") {
    try {
      await navigator.clipboard.writeText(button.dataset.value);
      toast("คัดลอกเลขที่แล้ว");
    } catch {
      toast(button.dataset.value);
    }
    return;
  }
  if (action === "another-repair") {
    state.repairSuccess = null;
    state.repair = defaultRepair();
    state.repairStep = 1;
    sessionStorage.removeItem("repairDraft");
    await render();
    return;
  }
  if (action === "another-event") {
    state.eventSuccess = null;
    state.event = defaultEvent();
    state.eventStep = 1;
    state.conflicts = [];
    sessionStorage.removeItem("eventDraft");
    await render();
    return;
  }
  if (action === "track-kind") {
    const params = new URLSearchParams(location.search);
    params.set("kind", button.dataset.value);
    navigate(`/track?${params.toString()}`);
    return;
  }
  if (action === "cal-move") {
    const next = state.cal.month + Number(button.dataset.dir);
    if (next < 1) state.cal = { year: state.cal.year - 1, month: 12 };
    else if (next > 12) state.cal = { year: state.cal.year + 1, month: 1 };
    else state.cal = { year: state.cal.year, month: next };
    await render();
    return;
  }
  if (action === "cal-day") {
    document.getElementById(`day-${button.dataset.date}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }
  if (action === "trash-job" || action === "restore-job") {
    const { kind, code } = button.dataset;
    if (!["repairs", "events"].includes(kind) || !/^(RP|EV)-\d{4}-\d{4}$/.test(code)) return;
    const restoring = action === "restore-job";
    const message = restoring
      ? `กู้คืนใบงาน ${code} ใช่หรือไม่?${kind === "events" ? "\nงานจะกลับเข้าปฏิทิน โปรดตรวจสอบคิวสถานที่อีกครั้ง" : ""}`
      : `ย้ายใบงาน ${code} ลงถังขยะใช่หรือไม่?\nรายการจะไม่แสดงบนหน้าติดตามหรือปฏิทิน แต่สามารถกู้คืนได้`;
    if (!window.confirm(message)) return;
    button.disabled = true;
    try {
      await api(`/api/admin/${kind}/${encodeURIComponent(code)}/${restoring ? "restore" : "trash"}`, {
        method: "POST", body: "{}",
      });
      state.memoCurrent = null;
      toast(restoring ? "กู้คืนใบงานแล้ว" : "ย้ายลงถังขยะแล้ว");
      if (!restoring && pathNow() === `/admin/${kind}/${code}`) navigate(`/admin/${kind}`);
      else await render();
    } finally { button.disabled = false; }
    return;
  }
  if (action === "set-status") {
    await api(`/api/admin/${button.dataset.kind}/${button.dataset.code}`, {
      method: "PATCH",
      body: JSON.stringify({ status: button.dataset.value }),
    });
    toast("อัปเดตสถานะแล้ว");
    await render();
    return;
  }
  if (action === "logout") {
    await api("/api/admin/logout", { method: "POST", body: "{}" });
    state.me = null;
    toast("ออกจากระบบแล้ว");
    navigate("/admin");
    return;
  }
  if (action === "use-line") {
    await api("/api/admin/settings/use-line-source", { method: "POST", body: "{}" });
    toast("ใช้รหัสจาก LINE แล้ว");
    await render();
    return;
  }
  if (action === "test-line") {
    const box = document.getElementById("line-result");
    if (box) {
      box.hidden = false;
      box.className = "warn-box";
      box.textContent = "กำลังส่งข้อความทดสอบ...";
    }
    try {
      await api("/api/admin/line/test", { method: "POST", body: "{}" });
      state.lineResult = { ok: true, message: "ส่งข้อความทดสอบสำเร็จ ตรวจในกลุ่ม LINE ได้เลย" };
    } catch (error) {
      state.lineResult = { ok: false, message: error.data?.error || error.message };
    }
    await render();
    return;
  }
  if (action === "print") window.print();
}

function onField(event) {
  const el = event.target;
  if (el.dataset.statusCode && event.type === "change") {
    api(`/api/admin/${el.dataset.statusKind}/${el.dataset.statusCode}`, {
      method: "PATCH",
      body: JSON.stringify({ status: el.value }),
    })
      .then(() => toast("อัปเดตสถานะแล้ว"))
      .catch((error) => {
        toast(error.message || "อัปเดตสถานะไม่สำเร็จ");
        render();
      });
    return;
  }
  if (el.dataset.bind) {
    setDeep(state, el.dataset.bind, el.type === "checkbox" ? el.checked : el.value);
    if (el.dataset.bind === "repair.customRoom") {
      document.querySelectorAll('[data-field="room"]').forEach((chip) => chip.classList.remove("active"));
    }
    if (["event.eventDate", "event.venue", "event.customVenue", "event.startTime"].includes(el.dataset.bind)) {
      if (!state.event.readyAt && state.event.eventDate) state.event.readyAt = `${state.event.eventDate}T07:00`;
      scheduleConflict();
    }
    persistDrafts();
  }
  if (el.dataset.itemQty) ensureItem(el.dataset.itemQty).quantity = clampQty(el.value);
  if (el.dataset.itemNote) ensureItem(el.dataset.itemNote).note = el.value;
  if (el.dataset.itemOption && event.type === "change") {
    const item = ensureItem(el.dataset.itemOption);
    item.option = el.value;
    if (el.value && item.quantity === 0) {
      item.quantity = 1;
      const qty = el.closest(".equip-row")?.querySelector("[data-item-qty]");
      if (qty) qty.value = "1";
    }
  }
  if (el.dataset.photos && event.type === "change") {
    addPhotos(el.dataset.photos, el.files);
    el.value = "";
  }
  if (el.dataset.upload && event.type === "change" && el.files?.[0]) {
    uploadAfter(el.dataset.upload, el.dataset.code, el.files[0]);
    el.value = "";
  }
}

async function onSubmit(event) {
  const form = event.target;
  try {
  if (form.id === "repair-form") {
    event.preventDefault();
    await advanceRepair();
  } else if (form.id === "event-form") {
    event.preventDefault();
    await advanceEvent();
  } else if (form.id === "track-form") {
    event.preventDefault();
    const data = new FormData(form);
    navigate(`/track?q=${encodeURIComponent(data.get("q") || "")}&kind=${encodeURIComponent(data.get("kind") || "all")}`);
  } else if (form.id === "login-form") {
    event.preventDefault();
    state.formError = "";
    try {
      await api("/api/admin/login", { method: "POST", body: JSON.stringify({ password: new FormData(form).get("password") }) });
      state.me = await api("/api/admin/session");
      toast("เข้าสู่ระบบแล้ว");
      await render();
    } catch (error) {
      state.formError = error.message;
      await render();
    }
  } else if (form.id === "filter-form") {
    event.preventDefault();
    const params = new URLSearchParams(new FormData(form));
    for (const [key, value] of [...params.entries()]) if (!value) params.delete(key);
    navigate(`${form.dataset.base}?${params.toString()}`);
  } else if (form.id === "staff-form") {
    event.preventDefault();
    const data = new FormData(form);
    await api(`/api/admin/${form.dataset.kind}/${form.dataset.code}`, {
      method: "PATCH",
      body: JSON.stringify({ assignee: data.get("assignee"), adminNotes: data.get("adminNotes") }),
    });
    toast("บันทึกแล้ว");
    await render();
  } else if (form.id === "password-form") {
    event.preventDefault();
    const data = new FormData(form);
    try {
      await api("/api/admin/password", {
        method: "POST",
        body: JSON.stringify({ currentPassword: data.get("currentPassword"), newPassword: data.get("newPassword") }),
      });
      state.me = await api("/api/admin/session");
      toast("เปลี่ยนรหัสผ่านแล้ว");
      state.formError = "";
      await render();
    } catch (error) {
      toast(error.message);
    }
  } else if (form.id === "settings-form") {
    event.preventDefault();
    const data = new FormData(form);
    await api("/api/admin/settings", {
      method: "PUT",
      body: JSON.stringify({
        lineChannelAccessToken: data.get("lineChannelAccessToken"),
        lineTargetId: data.get("lineTargetId"),
        appBaseUrl: data.get("appBaseUrl"),
        lineChannelSecret: data.get("lineChannelSecret"),
        notifyRepairNew: data.get("notifyRepairNew") === "on",
        notifyRepairUrgentOnly: data.get("notifyRepairUrgentOnly") === "on",
        notifyStatusUpdate: data.get("notifyStatusUpdate") === "on",
        notifyEventNew: data.get("notifyEventNew") === "on",
      }),
    });
    toast("บันทึกการตั้งค่าแล้ว");
    await render();
  }
  } catch (error) {
    toast(error.message || "บันทึกไม่สำเร็จ");
  }
}

async function advanceRepair() {
  const error = validateRepair(state.repairStep);
  if (error) {
    state.formError = error;
    await render();
    return;
  }
  state.formError = "";
  if (state.repairStep < 4) {
    state.repairStep += 1;
    persistDrafts();
    await render();
    return;
  }
  state.busy = true;
  await render();
  try {
    const repair = state.repair;
    const room = (repair.customRoom || repair.room).trim();
    const result = await api("/api/repairs", {
      method: "POST",
      body: JSON.stringify({
        locationMode: repair.locationMode,
        grade: repair.grade,
        room,
        commonArea: repair.commonArea,
        customLocation: repair.customLocation,
        categoryKey: repair.categoryKey,
        item: repair.item,
        customItem: repair.customItem,
        reporterName: repair.reporterName,
        contact: repair.contact,
        urgency: repair.urgency,
        description: repair.description,
        photos: repair.photos,
      }),
    });
    state.repairSuccess = result;
    state.memoCurrent = { kind: "repair", data: result };
    state.repair = defaultRepair();
    state.repairStep = 1;
    sessionStorage.removeItem("repairDraft");
  } catch (error) {
    state.formError = error.message;
  } finally {
    state.busy = false;
    await render();
    if (state.repairSuccess) await autoMemo("repair", state.repairSuccess);
  }
}

async function advanceEvent() {
  const error = validateEvent(state.eventStep) || ((state.eventStep === 2 || state.eventStep === 4) ? validateEquipment() : "");
  if (error) {
    state.formError = error;
    await render();
    return;
  }
  if (state.eventStep === 3) await loadConflicts();
  if (state.eventStep < 4) {
    state.eventStep += 1;
    state.formError = "";
    persistDrafts();
    await render();
    return;
  }
  if (state.conflicts.length && !state.event.confirmConflict) {
    state.formError = "สถานที่นี้มีกิจกรรมอื่นแล้ว หากต้องการส่งต่อ กรุณาติ๊กข้อความรับทราบ";
    await render();
    return;
  }
  state.busy = true;
  await render();
  try {
    const event = state.event;
    const result = await api("/api/events", {
      method: "POST",
      body: JSON.stringify({
        title: event.title,
        venue: event.venue,
        customVenue: event.customVenue,
        eventDate: event.eventDate,
        startTime: event.startTime,
        endTime: event.endTime,
        readyAt: event.readyAt,
        teacherName: event.teacherName,
        contact: event.contact,
        extraItems: event.extraItems,
        confirmConflict: event.confirmConflict,
        photos: event.photos,
        items: Object.entries(event.items)
          .filter(([, item]) => Number(item.quantity) > 0)
          .map(([key, item]) => ({
            key,
            quantity: Number(item.quantity),
            option: item.option || "",
            note: item.note || "",
          })),
      }),
    });
    state.eventSuccess = result;
    state.memoCurrent = { kind: "event", data: result };
    state.event = defaultEvent();
    state.eventStep = 1;
    state.conflicts = [];
    sessionStorage.removeItem("eventDraft");
  } catch (error) {
    state.formError = error.message;
    if (error.status === 409) {
      state.conflicts = error.data?.conflicts || state.conflicts;
      state.eventStep = 4;
    }
  } finally {
    state.busy = false;
    await render();
    if (state.eventSuccess) await autoMemo("event", state.eventSuccess);
  }
}

function validateRepair(step) {
  const repair = state.repair;
  if (step === 1) {
    if (repair.locationMode === "classroom") {
      if (!repair.grade) return "กรุณาเลือกระดับชั้น";
      if (!(repair.customRoom || repair.room).trim()) return "กรุณาเลือกห้องหรือระบุชื่อห้อง";
    } else if (!repair.commonArea) return "กรุณาเลือกพื้นที่ส่วนกลาง";
    else if (repair.commonArea === "อื่นๆ (ระบุเอง)" && !repair.customLocation.trim()) return "กรุณาระบุชื่อพื้นที่";
  }
  if (step === 2) {
    if (!repair.categoryKey) return "กรุณาเลือกหมวดหมู่";
    if (!repair.item) return "กรุณาเลือกรายการที่ชำรุด";
    if (repair.item === "อื่นๆ (ระบุเอง)" && !repair.customItem.trim()) return "กรุณาระบุรายละเอียดรายการ";
  }
  if (step === 3) {
    if (repair.reporterName.trim().length < 2) return "กรุณากรอกชื่อครูผู้แจ้ง";
    if (repair.description.trim().length < 3) return "กรุณาอธิบายอาการเสียสั้น ๆ";
  }
  return "";
}

function validateEquipment() {
  for (const group of state.catalog?.equipment || []) {
    for (const spec of group.items) {
      const item = state.event.items[spec.key];
      if (item && Number(item.quantity) > 0 && spec.options && !spec.options.includes(item.option)) {
        return `กรุณาเลือกขนาดของ${spec.label}`;
      }
    }
  }
  return "";
}

function validateEvent(step) {
  const event = state.event;
  if (step !== 1 && step !== 4) return "";
  if (step === 4) return "";
  if (event.title.trim().length < 2) return "กรุณากรอกชื่องานหรือกิจกรรม";
  if (!event.venue) return "กรุณาเลือกสถานที่จัดงาน";
  if (event.venue === "อื่นๆ" && !event.customVenue.trim()) return "กรุณาระบุชื่อสถานที่";
  if (!event.eventDate) return "กรุณาเลือกวันที่จัดงาน";
  if (!event.startTime || !event.endTime) return "กรุณากรอกเวลาเริ่มและเวลาเลิก";
  if (event.endTime <= event.startTime) return "เวลาเลิกต้องอยู่หลังเวลาเริ่ม";
  if (!event.readyAt) return "กรุณาระบุวันเวลาที่ต้องจัดเสร็จ";
  if (event.readyAt > `${event.eventDate}T${event.startTime}`) return "วันเวลาที่ต้องจัดเสร็จควรอยู่ก่อนเวลาเริ่มกิจกรรม";
  if (event.teacherName.trim().length < 2) return "กรุณากรอกชื่อครูผู้รับผิดชอบ";
  if (event.contact.trim().length < 3) return "กรุณากรอกเบอร์ติดต่อ";
  return "";
}

function scheduleConflict() {
  clearTimeout(conflictTimer);
  conflictTimer = setTimeout(loadConflicts, 250);
}

async function loadConflicts() {
  const event = state.event;
  if (!event.venue || !event.eventDate || (event.venue === "อื่นๆ" && !event.customVenue.trim())) {
    state.conflicts = [];
    const box = document.getElementById("conflict-box");
    if (box) box.innerHTML = "";
    return;
  }
  try {
    const data = await api("/api/events/conflicts", {
      method: "POST",
      body: JSON.stringify({ venue: event.venue, customVenue: event.customVenue, eventDate: event.eventDate }),
    });
    state.conflicts = data.conflicts || [];
  } catch {
    state.conflicts = [];
  }
  const box = document.getElementById("conflict-box");
  if (box) box.innerHTML = conflictHtml();
}

async function addPhotos(scope, fileList) {
  const bucket = scope === "event" ? state.event.photos : state.repair.photos;
  const max = scope === "event" ? 3 : 4;
  for (const file of [...fileList].slice(0, max - bucket.length)) {
    try {
      bucket.push(await compressImage(file));
    } catch (error) {
      toast(error.message);
    }
  }
  if (fileList.length && bucket.length >= max) toast(`แนบได้ไม่เกิน ${max} รูป`);
  await render();
}

async function uploadAfter(kind, code, file) {
  try {
    toast("กำลังย่อและอัปโหลดรูป...");
    const dataUrl = await compressImage(file);
    await api(`/api/admin/${kind}/${code}/photos`, { method: "POST", body: JSON.stringify({ dataUrl }) });
    toast("เพิ่มรูปหลังดำเนินงานแล้ว");
    await render();
  } catch (error) {
    toast(error.message || "อัปโหลดรูปไม่สำเร็จ");
  }
}

async function api(url, options = {}) {
  const response = await fetch(url, {
    credentials: "same-origin",
    ...options,
    headers: {
      ...(options.body ? { "content-type": "application/json" } : {}),
      ...(options.headers || {}),
    },
  });
  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: text };
    }
  }
  if (!response.ok) {
    if (response.status === 401) state.me = null;
    const error = new Error(data?.error || "คำขอไม่สำเร็จ");
    error.status = response.status;
    error.data = data;
    throw error;
  }
  return data;
}

async function catalog() {
  if (!state.catalog) state.catalog = await api("/api/catalog");
  return state.catalog;
}

async function ensureAdmin() {
  const me = await api("/api/admin/session");
  if (!me.ok) {
    state.me = null;
    return false;
  }
  state.me = me;
  state.formError = "";
  return true;
}

async function loadEither(adminUrl, publicUrl) {
  try {
    return { data: await api(adminUrl), admin: true };
  } catch (error) {
    if (error.status !== 401 && error.status !== 403) throw error;
    return { data: await api(publicUrl), admin: false };
  }
}

function ensureItem(key) {
  if (!state.event.items[key]) state.event.items[key] = { quantity: 0, option: "", note: "" };
  return state.event.items[key];
}

function clampQty(value) {
  const number = Math.round(Number(value) || 0);
  return Math.max(0, Math.min(500, number));
}

function setDeep(obj, path, value) {
  const keys = path.split(".");
  let cursor = obj;
  for (let index = 0; index < keys.length - 1; index += 1) {
    if (cursor[keys[index]] == null || typeof cursor[keys[index]] !== "object") cursor[keys[index]] = {};
    cursor = cursor[keys[index]];
  }
  cursor[keys[keys.length - 1]] = value;
}

function persistDrafts() {
  try {
    const { photos, ...repair } = state.repair;
    const { photos: eventPhotos, ...event } = state.event;
    sessionStorage.setItem("repairDraft", JSON.stringify({ repair, step: state.repairStep }));
    sessionStorage.setItem("eventDraft", JSON.stringify({ event, step: state.eventStep }));
  } catch {
    /* เครื่องบางรุ่นเก็บแบบร่างไม่ได้ */
  }
}

function restoreDrafts() {
  try {
    const repair = JSON.parse(sessionStorage.getItem("repairDraft") || "null");
    if (repair?.repair) {
      state.repair = { ...defaultRepair(), ...repair.repair, photos: [] };
      state.repairStep = repair.step || 1;
    }
    const event = JSON.parse(sessionStorage.getItem("eventDraft") || "null");
    if (event?.event) {
      state.event = { ...defaultEvent(), ...event.event, photos: [] };
      state.eventStep = event.step || 1;
    }
  } catch {
    /* ใช้แบบฟอร์มว่าง */
  }
}

function isoDate(year, month, day) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

let toastTimer = 0;
function toast(message) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.hidden = false;
  el.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.hidden = true;
  }, 3200);
}

function iconBuilding() {
  return `<svg width="26" height="26" viewBox="0 0 32 32" aria-hidden="true"><path d="M5 14 L16 6 L27 14 V26 H5Z" fill="none" stroke="white" stroke-width="2"/><rect x="14" y="18" width="4" height="8" fill="#e0b15a"/></svg>`;
}
function iconHome() {
  return `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 11 L12 4 L20 11 V20 H4Z"/></svg>`;
}
function iconWrench() {
  return `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 7 a4 4 0 0 0 5 5 L14 17 L7 10 Z"/><path d="M6 16 l2 2"/></svg>`;
}
function iconSearch() {
  return `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="6"/><path d="M16 16 L20 20"/></svg>`;
}
function iconFlag() {
  return `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 21 V4 h10 l-2 4 2 4 H6"/></svg>`;
}
function iconGrid() {
  return `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="5" width="6" height="6"/><rect x="14" y="5" width="6" height="6"/><rect x="4" y="14" width="6" height="6"/><rect x="14" y="14" width="6" height="6"/></svg>`;
}
