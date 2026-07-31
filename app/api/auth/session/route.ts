import { getAppSession } from "../../../auth";

export async function GET(request: Request) {
  try {
    const session = await getAppSession(request);
    return Response.json(
      session
        ? { authenticated: true, role: session.role, username: session.username }
        : { authenticated: false },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json({ authenticated: false }, { headers: { "Cache-Control": "no-store" } });
  }
}
