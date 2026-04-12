import crypto from "node:crypto";

const cookieName = "dacnote_owner_session";
const sessionMaxAge = 60 * 60 * 24 * 14;

function base64UrlEncode(value) {
  return Buffer.from(value).toString("base64url");
}

function base64UrlDecode(value) {
  return Buffer.from(value, "base64url").toString("utf8");
}

function sign(value, secret) {
  return crypto.createHmac("sha256", secret).update(value).digest("base64url");
}

function parseCookies(request) {
  const header = request.headers.cookie || "";
  return header.split(";").reduce((cookies, item) => {
    const index = item.indexOf("=");
    if (index === -1) return cookies;
    const key = item.slice(0, index).trim();
    const value = item.slice(index + 1).trim();
    if (key) cookies[key] = decodeURIComponent(value);
    return cookies;
  }, {});
}

function sessionSecret() {
  return process.env.OWNER_SESSION_SECRET || process.env.SESSION_SECRET || process.env.OWNER_SECRET || "";
}

function cookieOptions(maxAge) {
  const secure = process.env.VERCEL || process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export function createOwnerSessionCookie() {
  const secret = sessionSecret();
  if (!secret) {
    throw new Error("Missing OWNER_SESSION_SECRET.");
  }

  const payload = base64UrlEncode(JSON.stringify({
    role: "owner",
    exp: Math.floor(Date.now() / 1000) + sessionMaxAge
  }));
  const token = `${payload}.${sign(payload, secret)}`;
  return `${cookieName}=${encodeURIComponent(token)}; ${cookieOptions(sessionMaxAge)}`;
}

export function clearOwnerSessionCookie() {
  return `${cookieName}=; ${cookieOptions(0)}`;
}

export function isOwnerRequest(request) {
  const secret = sessionSecret();
  if (!secret) return false;

  const token = parseCookies(request)[cookieName];
  if (!token || !token.includes(".")) return false;

  const [payload, signature] = token.split(".");
  const expected = sign(payload, secret);
  if (Buffer.byteLength(signature) !== Buffer.byteLength(expected)) {
    return false;
  }
  if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) {
    return false;
  }

  try {
    const session = JSON.parse(base64UrlDecode(payload));
    return session.role === "owner" && Number(session.exp) > Math.floor(Date.now() / 1000);
  } catch (error) {
    return false;
  }
}

export function requireOwner(request, response) {
  if (isOwnerRequest(request)) return true;
  response.status(401).json({ error: "Unauthorized owner action." });
  return false;
}

export function verifyOwnerPassword(password) {
  const expected = process.env.OWNER_PASSWORD || process.env.OWNER_SECRET || "";
  if (!expected || !password) return false;

  const left = Buffer.from(String(password));
  const right = Buffer.from(String(expected));
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

export function readJsonBody(request) {
  if (!request.body) return {};
  if (typeof request.body === "object") return request.body;
  try {
    return JSON.parse(request.body);
  } catch (error) {
    return {};
  }
}
