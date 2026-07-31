import { asc } from "drizzle-orm";
import { ensureDatabaseReady, getDb } from "../../../db";
import { vehicles } from "../../../db/schema";
import { getAppSession } from "../../auth";
import { recordVehicleNotification } from "../../vehicle-notifications";

const samples = [
  { make: "Toyota", model: "Raize", modelCode: "A200A", driveType: "2WD", grade: "Z", fuel: "Petrol", color: "Pearl White", kmMin: 10000, kmMax: 15000, year: 2024, price: 13950000, discount: 450000, specialPrice: 13250000 },
  { make: "Toyota", model: "Yaris Cross", modelCode: "MXPJ10", driveType: "2WD", grade: "Hybrid Z", fuel: "Hybrid", color: "Black Mica", kmMin: 5000, kmMax: 10000, year: 2024, price: 18400000, discount: 0, specialPrice: null },
  { make: "Honda", model: "Vezel", modelCode: "RV5", driveType: "2WD", grade: "e:HEV Z", fuel: "Hybrid", color: "Platinum White", kmMin: 10000, kmMax: 15000, year: 2023, price: 19850000, discount: 350000, specialPrice: 19200000 },
  { make: "Suzuki", model: "Wagon R", modelCode: "MH95S", driveType: "2WD", grade: "Hybrid FX", fuel: "Hybrid", color: "Silver", kmMin: 15000, kmMax: 20000, year: 2023, price: 9850000, discount: 250000, specialPrice: null },
  { make: "Nissan", model: "X-Trail", modelCode: "T33", driveType: "4WD", grade: "G e-4ORCE", fuel: "Hybrid", color: "Diamond Black", kmMin: 5000, kmMax: 10000, year: 2024, price: 26750000, discount: 0, specialPrice: null },
];

export function validateMileage(payload: { kmMin?: number; kmMax?: number }) {
  if (payload.kmMin == null || payload.kmMax == null) return "Mileage range is required";
  if (payload.kmMin < 0 || payload.kmMax < 0) return "Mileage cannot be negative";
  if (payload.kmMax < payload.kmMin) return "Maximum mileage must be greater than or equal to minimum mileage";
  return null;
}

export async function GET(request: Request) {
  try {
    const session = await getAppSession(request);
    if (!session) return Response.json({ error: "Please sign in to view vehicle prices" }, { status: 401 });
    await ensureDatabaseReady();
    const db = getDb();
    let rows = await db.select().from(vehicles).orderBy(asc(vehicles.make), asc(vehicles.model));
    if (rows.length === 0) {
      await db.insert(vehicles).values(samples);
      rows = await db.select().from(vehicles).orderBy(asc(vehicles.make), asc(vehicles.model));
    }
    return Response.json(
      { vehicles: rows, role: session.role, username: session.username },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Could not load vehicles" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const session = await getAppSession(request);
    if (!session) return Response.json({ error: "Please sign in" }, { status: 401 });
    if (session.role !== "admin") return Response.json({ error: "Admin access is required" }, { status: 403 });
    await ensureDatabaseReady();
    const payload = await request.json() as typeof vehicles.$inferInsert;
    const mileageError = validateMileage(payload);
    if (mileageError) return Response.json({ error: mileageError }, { status: 400 });
    const [vehicle] = await getDb().insert(vehicles).values(payload).returning();
    try {
      await recordVehicleNotification("created", vehicle, session.username);
    } catch (notificationError) {
      console.error("Vehicle was created, but its user notification could not be recorded", notificationError);
    }
    return Response.json({ vehicle }, { status: 201 });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Could not save vehicle" }, { status: 400 });
  }
}
