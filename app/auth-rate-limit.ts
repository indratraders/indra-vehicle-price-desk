import { eq } from "drizzle-orm";
import { getDb } from "../db";
import { loginAttempts } from "../db/schema";

const MAX_FAILURES = 5;
const WINDOW_SECONDS = 15 * 60;
const BLOCK_SECONDS = 15 * 60;

export async function getLoginBlock(key: string) {
  const now = Math.floor(Date.now() / 1000);
  const [attempt] = await getDb().select().from(loginAttempts).where(eq(loginAttempts.key, key)).limit(1);
  if (!attempt || attempt.blockedUntil <= now) return null;
  return attempt.blockedUntil - now;
}

export async function recordLoginFailure(key: string) {
  const now = Math.floor(Date.now() / 1000);
  const [current] = await getDb().select().from(loginAttempts).where(eq(loginAttempts.key, key)).limit(1);
  const withinWindow = current && current.windowStartedAt + WINDOW_SECONDS > now;
  const failures = withinWindow ? current.failures + 1 : 1;
  const windowStartedAt = withinWindow ? current.windowStartedAt : now;
  const blockedUntil = failures >= MAX_FAILURES ? now + BLOCK_SECONDS : 0;

  await getDb().insert(loginAttempts).values({
    key,
    failures,
    windowStartedAt,
    blockedUntil,
    updatedAt: now,
  }).onConflictDoUpdate({
    target: loginAttempts.key,
    set: { failures, windowStartedAt, blockedUntil, updatedAt: now },
  });

  return blockedUntil > now ? blockedUntil - now : null;
}

export async function clearLoginFailures(key: string) {
  await getDb().delete(loginAttempts).where(eq(loginAttempts.key, key));
}
