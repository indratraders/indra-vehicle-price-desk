import { eq } from "drizzle-orm";
import { ensureDatabaseReady, getDb } from "../../../../db";
import { vehicles } from "../../../../db/schema";
import { getAppSession } from "../../../auth";
import { recordVehicleNotification } from "../../../vehicle-notifications";
import { validateMileage } from "../route";

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await getAppSession(request);
    if (!session) return Response.json({ error: "Please sign in" }, { status: 401 });
    if (session.role !== "admin") return Response.json({ error: "Admin access is required" }, { status: 403 });
    await ensureDatabaseReady();
    const { id } = await context.params;
    const payload = await request.json() as Partial<typeof vehicles.$inferInsert>;
    const mileageError = validateMileage(payload);
    if (mileageError) return Response.json({ error: mileageError }, { status: 400 });
    const [vehicle] = await getDb().update(vehicles).set({ ...payload, updatedAt: new Date().toISOString() }).where(eq(vehicles.id, Number(id))).returning();
    if (!vehicle) return Response.json({ error: "Vehicle not found" }, { status: 404 });
    try {
      await recordVehicleNotification("updated", vehicle, session.username);
    } catch (notificationError) {
      console.error("Vehicle was updated, but its user notification could not be recorded", notificationError);
    }
    return Response.json({ vehicle });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Could not update vehicle" }, { status: 400 });
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await getAppSession(request);
    if (!session) return Response.json({ error: "Please sign in" }, { status: 401 });
    if (session.role !== "admin") return Response.json({ error: "Admin access is required" }, { status: 403 });
    await ensureDatabaseReady();
    const { id } = await context.params;
    const [vehicle] = await getDb().delete(vehicles).where(eq(vehicles.id, Number(id))).returning();
    if (!vehicle) return Response.json({ error: "Vehicle not found" }, { status: 404 });
    try {
      await recordVehicleNotification("deleted", vehicle, session.username);
    } catch (notificationError) {
      console.error("Vehicle was removed, but its user notification could not be recorded", notificationError);
    }
    return Response.json({ ok: true });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Could not remove vehicle" }, { status: 400 });
  }
}
