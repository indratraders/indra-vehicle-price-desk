export type AppRole = "admin" | "user";

export type AppSession = {
  role: AppRole;
  username: string;
  expiresAt: number;
};

const SESSION_COOKIE = "indra_session";
const SESSION_DURATION_SECONDS = 8 * 60 * 60;

function getRuntimeValue(name: string) {
  return process.env[name];
}

function getSessionSecret() {
  const secret = getRuntimeValue("SESSION_SECRET") ?? "";
  if (secret.length < 32) {
    throw new Error("SESSION_SECRET must contain at least 32 characters");
  }
  return secret;
}

function toBase64Url(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/u, "");
}

function fromBase64Url(value: string) {
  const normalized = value.replaceAll("-", "+").replaceAll("_", "/");
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
  const binary = atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

async function hmac(value: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(getSessionSecret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value)));
}

function constantTimeEqual(left: Uint8Array, right: Uint8Array) {
  const length = Math.max(left.length, right.length);
  let difference = left.length ^ right.length;
  for (let index = 0; index < length; index += 1) {
    difference |= (left[index] ?? 0) ^ (right[index] ?? 0);
  }
  return difference === 0;
}

function readCookie(request: Request, name: string) {
  const cookies = request.headers.get("cookie") ?? "";
  for (const item of cookies.split(";")) {
    const [cookieName, ...parts] = item.trim().split("=");
    if (cookieName === name) return parts.join("=");
  }
  return null;
}

export async function createSessionCookie(request: Request, role: AppRole, username: string) {
  const payload: AppSession = {
    role,
    username,
    expiresAt: Math.floor(Date.now() / 1000) + SESSION_DURATION_SECONDS,
  };
  const encodedPayload = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const signature = toBase64Url(await hmac(encodedPayload));
  const secure = requestUsesHttps(request) ? "; Secure" : "";
  return `${SESSION_COOKIE}=${encodedPayload}.${signature}; HttpOnly; Path=/; Max-Age=${SESSION_DURATION_SECONDS}; SameSite=Strict${secure}`;
}

export function clearSessionCookie(request: Request) {
  const secure = requestUsesHttps(request) ? "; Secure" : "";
  return `${SESSION_COOKIE}=; HttpOnly; Path=/; Max-Age=0; SameSite=Strict${secure}`;
}

function requestUsesHttps(request: Request) {
  const forwardedProtocol = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  if (forwardedProtocol) return forwardedProtocol === "https";
  return new URL(request.url).protocol === "https:";
}

export async function getAppSession(request: Request): Promise<AppSession | null> {
  const cookie = readCookie(request, SESSION_COOKIE);
  if (!cookie) return null;
  const [encodedPayload, encodedSignature, extra] = cookie.split(".");
  if (!encodedPayload || !encodedSignature || extra) return null;

  try {
    const expectedSignature = await hmac(encodedPayload);
    const actualSignature = fromBase64Url(encodedSignature);
    if (!constantTimeEqual(expectedSignature, actualSignature)) return null;

    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(encodedPayload))) as Partial<AppSession>;
    if (payload.role !== "admin" && payload.role !== "user") return null;
    if (typeof payload.username !== "string" || payload.username.length < 1 || payload.username.length > 80) return null;
    if (typeof payload.expiresAt !== "number" || payload.expiresAt <= Math.floor(Date.now() / 1000)) return null;

    return payload as AppSession;
  } catch {
    return null;
  }
}

export function getCredentials(role: AppRole) {
  const username = getRuntimeValue(role === "admin" ? "ADMIN_USERNAME" : "USER_USERNAME");
  const passwordDigest = getRuntimeValue(role === "admin" ? "ADMIN_PASSWORD_DIGEST" : "USER_PASSWORD_DIGEST");
  if (!username || !passwordDigest) {
    throw new Error(`${role === "admin" ? "Admin" : "User"} credentials are not configured`);
  }
  return { username, passwordDigest };
}

export function validateAuthConfiguration() {
  getSessionSecret();
  for (const role of ["admin", "user"] as const) {
    const { passwordDigest } = getCredentials(role);
    if (fromBase64Url(passwordDigest).length !== 32) {
      throw new Error(`${role === "admin" ? "Admin" : "User"} password digest is invalid`);
    }
  }
}

export async function verifyPassword(password: string, encodedDigest: string, role: AppRole) {
  try {
    const expected = fromBase64Url(encodedDigest);
    if (expected.length !== 32) return false;
    const actual = await hmac(`password:${role}:${password}`);
    return constantTimeEqual(actual, expected);
  } catch {
    return false;
  }
}

export async function loginAttemptKey(request: Request, role: AppRole) {
  const forwarded =
    request.headers.get("x-real-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    request.headers.get("cf-connecting-ip") ??
    "unknown";
  return toBase64Url(await hmac(`login:${role}:${forwarded}`));
}
