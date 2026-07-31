import { ensureDatabaseReady, getSqlClient } from "../../../db";
import { validateAuthConfiguration } from "../../auth";

export async function GET() {
  try {
    validateAuthConfiguration();
    await ensureDatabaseReady();
    await getSqlClient()`SELECT 1`;
    return new Response("ok", {
      headers: {
        "Cache-Control": "no-store",
        "Content-Type": "text/plain; charset=utf-8",
      },
    });
  } catch {
    return new Response("unavailable", {
      status: 503,
      headers: {
        "Cache-Control": "no-store",
        "Content-Type": "text/plain; charset=utf-8",
      },
    });
  }
}
