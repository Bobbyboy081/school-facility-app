import { createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { getSetting, setSetting } from "./db.js";
import { HttpError } from "./util.js";

const scryptAsync = promisify(scrypt);
const COOKIE = "bph_session";
const DEFAULT_PASSWORD = "admin1234";
const SESSION_MS = 12 * 60 * 60 * 1000;

export function defaultPassword() {
  return DEFAULT_PASSWORD;
}

export async function verifyAdminPassword(db, config, password) {
  const hash = await getSetting(db, "admin_password_hash");
  if (hash) return verifyHash(password, hash);
  const expected = config.adminPassword || DEFAULT_PASSWORD;
  return safeEqual(password, expected);
}

export async function mustChangePassword(db, config) {
  const hash = await getSetting(db, "admin_password_hash");
  if (hash) return verifyHash(DEFAULT_PASSWORD, hash);
  return !config.adminPassword || config.adminPassword === DEFAULT_PASSWORD;
}

export async function setAdminPassword(db, password) {
  if (typeof password !== "string" || password.length < 8 || password.length > 100) {
    throw new HttpError(400, "รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร");
  }
  await setSetting(db, "admin_password_hash", await hashPassword(password));
  const version = Number((await getSetting(db, "session_version")) || "0") + 1;
  await setSetting(db, "session_version", String(version));
}

export async function sessionSecret(db, config) {
  if (config.sessionSecret) return config.sessionSecret;
  let secret = await getSetting(db, "session_secret");
  if (!secret) {
    secret = randomBytes(32).toString("hex");
    await setSetting(db, "session_secret", secret);
  }
  return secret;
}

export async function sessionVersion(db) {
  return Number((await getSetting(db, "session_version")) || "0");
}

export function readSession(req, secret) {
  const raw = parseCookies(req)[COOKIE];
  if (!raw) return null;
  const [body, sig] = raw.split(".");
  if (!body || !sig) return null;
  const expected = sign(body, secret);
  if (!safeEqual(sig, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (!payload || typeof payload.exp !== "number" || payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

export function sessionCookie(secret, version, req) {
  const payload = { exp: Date.now() + SESSION_MS, sv: version };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const value = `${body}.${sign(body, secret)}`;
  return serializeCookie(COOKIE, value, req, SESSION_MS / 1000);
}

export function clearCookie(req) {
  return serializeCookie(COOKIE, "", req, 0);
}

export async function requireAdmin(db, config, req) {
  const secret = await sessionSecret(db, config);
  const session = readSession(req, secret);
  const version = await sessionVersion(db);
  if (!session || Number(session.sv) !== version) {
    throw new HttpError(401, "กรุณาเข้าสู่ระบบผู้ดูแล");
  }
  return session;
}

function sign(body, secret) {
  return createHmac("sha256", secret).update(body).digest("base64url");
}

function serializeCookie(name, value, req, maxAge) {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAge}`,
  ];
  if (isSecure(req)) parts.push("Secure");
  return parts.join("; ");
}

function isSecure(req) {
  return Boolean(req.secure || req.get("x-forwarded-proto") === "https");
}

function parseCookies(req) {
  const header = req.headers.cookie || "";
  const out = {};
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    const key = part.slice(0, index).trim();
    out[key] = decodeURIComponent(part.slice(index + 1).trim());
  }
  return out;
}

async function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const hash = (await scryptAsync(password, salt, 32)).toString("hex");
  return `scrypt$16384$8$1$${salt}$${hash}`;
}

async function verifyHash(password, stored) {
  const parts = String(stored).split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const salt = parts[4];
  const expected = Buffer.from(parts[5], "hex");
  const actual = await scryptAsync(password, salt, expected.length);
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}

function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  if (left.length !== right.length) {
    timingSafeEqual(left, left);
    return false;
  }
  return timingSafeEqual(left, right);
}

const loginAttempts = new Map();

export function assertLoginRate(ip) {
  const now = Date.now();
  const recent = (loginAttempts.get(ip) || []).filter((time) => now - time < 15 * 60 * 1000);
  if (recent.length >= 8) throw new HttpError(429, "พยายามเข้าสู่ระบบบ่อยเกินไป กรุณารอสักครู่");
  recent.push(now);
  loginAttempts.set(ip, recent);
}

export function clearLoginRate(ip) {
  loginAttempts.delete(ip);
}
