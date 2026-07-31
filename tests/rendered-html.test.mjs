import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  getAvailableGrades,
  matchesMileageRange,
  mileageRanges,
} from "../app/vehicle-filters.ts";
import { clearSessionCookie, createSessionCookie } from "../app/auth.ts";

test("keeps the finished application's security headers in the Node server configuration", async () => {
  const nextConfig = await readFile(
    new URL("../next.config.ts", import.meta.url),
    "utf8",
  );
  assert.match(nextConfig, /X-Frame-Options/);
  assert.match(nextConfig, /X-Content-Type-Options/);
  assert.match(nextConfig, /display-capture=\(\)/);
  assert.match(nextConfig, /Strict-Transport-Security/);
  assert.match(nextConfig, /frame-ancestors 'none'/);
  assert.match(nextConfig, /private, no-store/);
});

test("keeps the public login and role controls in the application source", async () => {
  const page = await readFile(
    new URL("../app/page.tsx", import.meta.url),
    "utf8",
  );

  assert.match(page, /Sign in to continue/);
  assert.match(page, /Administrator/);
  assert.match(page, /Manage and edit prices/);
  assert.match(page, /Search and view only/);
  assert.doesNotMatch(page, /Protected access/);
  assert.doesNotMatch(page, /security-watermark|INTERNAL USE ONLY/);
});

test("sets secure session cookies when HTTPS is terminated by the internal proxy", async () => {
  process.env.SESSION_SECRET =
    "0123456789abcdef0123456789abcdef0123456789abcdef";
  const request = new Request("http://application:3000/api/auth/login", {
    headers: { "x-forwarded-proto": "https" },
  });
  const sessionCookie = await createSessionCookie(request, "admin", "admin");
  const clearedCookie = clearSessionCookie(request);

  assert.match(sessionCookie, /; Secure/);
  assert.match(sessionCookie, /; HttpOnly/);
  assert.match(sessionCookie, /; SameSite=Strict/);
  assert.match(clearedCookie, /; Secure/);
});

test("contains the complete idempotent internal-server dataset", async () => {
  const seed = await readFile(
    new URL("../database/seed-vehicles.sql", import.meta.url),
    "utf8",
  );
  const records = seed.match(/^INSERT INTO vehicles /gm) ?? [];
  assert.equal(records.length, 594);
  assert.match(seed, /ON CONFLICT \(id\) DO NOTHING/);
  assert.match(seed, /SELECT setval/);
});

test("limits grades to the selected vehicle make", () => {
  const vehicles = [
    { make: "TOYOTA", grade: "G" },
    { make: "TOYOTA", grade: "Z" },
    { make: "SUZUKI", grade: "HYBRID X" },
  ];

  assert.deepEqual(getAvailableGrades(vehicles, "TOYOTA"), ["G", "Z"]);
  assert.deepEqual(getAvailableGrades(vehicles, "SUZUKI"), ["HYBRID X"]);
  assert.deepEqual(getAvailableGrades(vehicles, "All makes"), [
    "G",
    "HYBRID X",
    "Z",
  ]);
});

test("assigns each known mileage band to exactly one filter", () => {
  const records = [
    { expected: "0-5000", vehicle: { kmMin: 0, kmMax: 5000 } },
    { expected: "5000-11000", vehicle: { kmMin: 5000, kmMax: 11000 } },
    { expected: "11000-31000", vehicle: { kmMin: 11000, kmMax: 31000 } },
    { expected: "over-31000", vehicle: { kmMin: 31000, kmMax: 999999 } },
  ];
  const specificRanges = mileageRanges.filter((range) => range.value !== "all");

  for (const { expected, vehicle } of records) {
    const matches = specificRanges
      .filter((range) => matchesMileageRange(vehicle, range.value))
      .map((range) => range.value);
    assert.deepEqual(matches, [expected]);
  }

  const unknownMileage = { kmMin: 0, kmMax: 0 };
  assert.equal(matchesMileageRange(unknownMileage, "all"), true);
  assert.equal(matchesMileageRange(unknownMileage, "0-5000"), false);
});
