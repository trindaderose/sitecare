import { cookies } from "next/headers";

const COOKIE_NAME = "sitecare_session";
const SESSION_LIFETIME = 7 * 24 * 60 * 60 * 1000;
const encoder = new TextEncoder();

export function missingConfiguration(): string[] {
  const missing: string[] = [];
  if (!process.env.GITHUB_TOKEN) missing.push("GITHUB_TOKEN");
  if (!process.env.SITECARE_ADMIN_PASSWORD) missing.push("SITECARE_ADMIN_PASSWORD");
  if (!process.env.SITECARE_SESSION_SECRET || process.env.SITECARE_SESSION_SECRET.length < 32) {
    missing.push("SITECARE_SESSION_SECRET (mínimo de 32 caracteres)");
  }
  return missing;
}

function equalConstantTime(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

async function digest(value: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function sign(expires: string): Promise<string> {
  const secret = process.env.SITECARE_SESSION_SECRET;
  if (!secret) return "";
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode("sitecare:v1:" + expires));
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function validPassword(value: string): Promise<boolean> {
  const configured = process.env.SITECARE_ADMIN_PASSWORD;
  if (!configured || !value) return false;
  return equalConstantTime(await digest(value), await digest(configured));
}

export async function createSession(): Promise<void> {
  const expires = String(Date.now() + SESSION_LIFETIME);
  const signature = await sign(expires);
  (await cookies()).set(COOKIE_NAME, expires + "." + signature, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: SESSION_LIFETIME / 1000,
    path: "/",
  });
}

export async function clearSession(): Promise<void> {
  (await cookies()).delete(COOKIE_NAME);
}

export async function hasSession(): Promise<boolean> {
  if (missingConfiguration().length) return false;
  const cookie = (await cookies()).get(COOKIE_NAME)?.value;
  if (!cookie) return false;
  const [expires, signature, extra] = cookie.split(".");
  if (extra !== undefined || !expires || !signature || !/^\d{13}$/.test(expires)) return false;
  const expiration = Number(expires);
  if (!Number.isSafeInteger(expiration) || expiration < Date.now()) return false;
  return equalConstantTime(signature, await sign(expires));
}

export function originAllowed(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    const url = new URL(origin);
    const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
    return url.host === host && (url.protocol === "https:" || url.hostname === "localhost");
  } catch {
    return false;
  }
}
