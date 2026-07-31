import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { ensureDatabaseReady, getDb, getSqlClient } from "../../../db";
import { notificationReads, notifications } from "../../../db/schema";
import { getAppSession } from "../../auth";

async function getUserSession(request: Request) {
  const session = await getAppSession(request);
  if (!session) return { error: Response.json({ error: "Please sign in" }, { status: 401 }) };
  if (session.role !== "user") return { error: Response.json({ error: "User access is required" }, { status: 403 }) };
  return { session };
}

export async function GET(request: Request) {
  try {
    const access = await getUserSession(request);
    if (access.error) return access.error;
    const username = access.session.username.trim().toLowerCase();

    await ensureDatabaseReady();
    const db = getDb();
    const [rows, [unread]] = await Promise.all([
      db
        .select({
          id: notifications.id,
          action: notifications.action,
          title: notifications.title,
          message: notifications.message,
          vehicleLabel: notifications.vehicleLabel,
          actor: notifications.actor,
          createdAt: notifications.createdAt,
          readAt: notificationReads.readAt,
        })
        .from(notifications)
        .leftJoin(
          notificationReads,
          and(
            eq(notificationReads.notificationId, notifications.id),
            eq(notificationReads.username, username),
          ),
        )
        .orderBy(desc(notifications.id))
        .limit(50),
      db
        .select({ value: sql<number>`count(*)` })
        .from(notifications)
        .leftJoin(
          notificationReads,
          and(
            eq(notificationReads.notificationId, notifications.id),
            eq(notificationReads.username, username),
          ),
        )
        .where(isNull(notificationReads.notificationId)),
    ]);

    return Response.json(
      {
        notifications: rows.map(({ readAt, ...notification }) => ({
          ...notification,
          isRead: readAt !== null,
        })),
        unreadCount: Number(unread?.value ?? 0),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Could not load notifications" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const access = await getUserSession(request);
    if (access.error) return access.error;
    const username = access.session.username.trim().toLowerCase();

    await ensureDatabaseReady();
    await getSqlClient()`
      INSERT INTO notification_reads (notification_id, username)
      SELECT id, ${username} FROM notifications
      ON CONFLICT (notification_id, username) DO NOTHING
    `;
    return Response.json({ ok: true });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Could not update notifications" }, { status: 500 });
  }
}
