import { createHmac, randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";

const sessionSecret = randomBytes(48).toString("hex");
const digest = (role, password) =>
  createHmac("sha256", sessionSecret)
    .update(`password:${role}:${password}`)
    .digest("base64url");

const adminPassword = "admin12345";
const userPassword = "user123456";

const env = [
  "DATABASE_URL=pglite",
  "ADMIN_USERNAME=admin",
  `ADMIN_PASSWORD_DIGEST=${digest("admin", adminPassword)}`,
  "USER_USERNAME=user",
  `USER_PASSWORD_DIGEST=${digest("user", userPassword)}`,
  `SESSION_SECRET=${sessionSecret}`,
  "",
].join("\n");

writeFileSync(".env.local", env, { mode: 0o600 });
console.log("Wrote .env.local");
console.log(`Admin: admin / ${adminPassword}`);
console.log(`User:  user / ${userPassword}`);
