import {
  bigint,
  boolean,
  integer,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export const vehicles = pgTable("vehicles", {
  id: serial("id").primaryKey(),
  make: text("make").notNull(),
  model: text("model").notNull(),
  modelCode: text("model_code").notNull(),
  driveType: text("drive_type").notNull(),
  grade: text("grade").notNull(),
  fuel: text("fuel").notNull(),
  color: text("color").notNull(),
  km: integer("km").notNull().default(0),
  kmMin: integer("km_min").notNull().default(0),
  kmMax: integer("km_max").notNull().default(0),
  year: integer("year").notNull(),
  price: integer("price").notNull(),
  discount: integer("discount").notNull().default(0),
  discountNote: text("discount_note").notNull().default(""),
  specialPrice: integer("special_price"),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
    .notNull()
    .defaultNow(),
});

export const loginAttempts = pgTable("login_attempts", {
  key: text("key").primaryKey(),
  failures: integer("failures").notNull().default(0),
  windowStartedAt: bigint("window_started_at", { mode: "number" }).notNull(),
  blockedUntil: bigint("blocked_until", { mode: "number" }).notNull().default(0),
  updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
});

export const notifications = pgTable("notifications", {
  id: serial("id").primaryKey(),
  action: text("action").notNull(),
  title: text("title").notNull(),
  message: text("message").notNull(),
  vehicleLabel: text("vehicle_label").notNull(),
  actor: text("actor").notNull(),
  isRead: boolean("is_read").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
    .notNull()
    .defaultNow(),
});

export const notificationReads = pgTable(
  "notification_reads",
  {
    notificationId: integer("notification_id")
      .notNull()
      .references(() => notifications.id, { onDelete: "cascade" }),
    username: text("username").notNull(),
    readAt: timestamp("read_at", { withTimezone: true, mode: "string" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.notificationId, table.username] }),
  ],
);
