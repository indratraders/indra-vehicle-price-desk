import { getDb } from "../db";
import { notifications, vehicles } from "../db/schema";

type NotificationAction = "created" | "updated" | "deleted";
type Vehicle = typeof vehicles.$inferSelect;

const copy: Record<NotificationAction, { title: string; message: (label: string) => string }> = {
  created: {
    title: "Vehicle added",
    message: (label) => `${label} was added to the price directory.`,
  },
  updated: {
    title: "Price details updated",
    message: (label) => `${label} price information was updated.`,
  },
  deleted: {
    title: "Vehicle removed",
    message: (label) => `${label} was removed from the price directory.`,
  },
};

export async function recordVehicleNotification(action: NotificationAction, vehicle: Vehicle, actor: string) {
  const vehicleLabel = `${vehicle.make} ${vehicle.model} • ${vehicle.year} • ${vehicle.grade}`;
  const notification = copy[action];

  await getDb().insert(notifications).values({
    action,
    title: notification.title,
    message: notification.message(vehicleLabel),
    vehicleLabel,
    actor,
  });
}
