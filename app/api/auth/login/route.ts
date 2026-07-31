import { clearLoginFailures, getLoginBlock, recordLoginFailure } from "../../../auth-rate-limit";
import { AppRole, createSessionCookie, getCredentials, loginAttemptKey, verifyPassword } from "../../../auth";
import { ensureDatabaseReady } from "../../../../db";

const INVALID_LOGIN_MESSAGE = "The username or password is incorrect";

export async function POST(request: Request) {
  try {
    await ensureDatabaseReady();
    const payload = await request.json() as { role?: unknown; username?: unknown; password?: unknown };
    if (
      (payload.role !== "admin" && payload.role !== "user") ||
      typeof payload.username !== "string" ||
      typeof payload.password !== "string" ||
      payload.username.length < 1 ||
      payload.username.length > 80 ||
      payload.password.length < 1 ||
      payload.password.length > 256
    ) {
      return Response.json({ error: INVALID_LOGIN_MESSAGE }, { status: 400 });
    }

    const role = payload.role as AppRole;
    const key = await loginAttemptKey(request, role);
    const blockedFor = await getLoginBlock(key);
    if (blockedFor) {
      return Response.json(
        { error: "Too many unsuccessful attempts. Please wait before trying again.", retryAfter: blockedFor },
        { status: 429, headers: { "Retry-After": String(blockedFor) } },
      );
    }

    const { username, passwordDigest } = getCredentials(role);
    const validPassword = await verifyPassword(payload.password, passwordDigest, role);
    const validUsername = payload.username.trim().toLowerCase() === username.trim().toLowerCase();
    if (!validUsername || !validPassword) {
      const retryAfter = await recordLoginFailure(key);
      return Response.json(
        { error: retryAfter ? "Too many unsuccessful attempts. Please wait before trying again." : INVALID_LOGIN_MESSAGE, retryAfter },
        { status: retryAfter ? 429 : 401, headers: retryAfter ? { "Retry-After": String(retryAfter) } : undefined },
      );
    }

    await clearLoginFailures(key);
    return Response.json(
      { authenticated: true, role, username },
      { headers: { "Set-Cookie": await createSessionCookie(request, role, username), "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Login is unavailable";
    const configurationError = message.includes("credentials are not configured") || message.includes("SESSION_SECRET");
    return Response.json(
      { error: configurationError ? "Login is not configured yet. Contact the administrator." : "Login is temporarily unavailable." },
      { status: configurationError ? 503 : 500 },
    );
  }
}
