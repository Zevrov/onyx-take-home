import {
  pgTable,
  text,
  integer,
  timestamp,
  uuid,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

/**
 * Money is stored as integer cents everywhere. Floats and money do not mix.
 * Prediction-market prices come in as 0.0–1.0 floats; we multiply by 100 and
 * round to cents at the boundary. A "share" pays $1.00 (= 100 cents) if right.
 */

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  balanceCents: integer("balance_cents").notNull().default(100_000), // $1,000 start
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const positions = pgTable(
  "positions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    marketSymbol: text("market_symbol").notNull(),
    marketName: text("market_name").notNull(), // denormalized snapshot for display
    side: text("side", { enum: ["YES", "NO"] }).notNull(),
    shares: integer("shares").notNull().default(0),
    costBasisCents: integer("cost_basis_cents").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("positions_user_market_side_idx").on(
      t.userId,
      t.marketSymbol,
      t.side,
    ),
    index("positions_user_idx").on(t.userId),
  ],
);

export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    marketSymbol: text("market_symbol").notNull(),
    marketName: text("market_name").notNull(),
    side: text("side", { enum: ["YES", "NO"] }).notNull(),
    shares: integer("shares").notNull(),
    priceCents: integer("price_cents").notNull(),
    totalCents: integer("total_cents").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("orders_user_idx").on(t.userId, t.createdAt)],
);

export type User = typeof users.$inferSelect;
export type Position = typeof positions.$inferSelect;
export type Order = typeof orders.$inferSelect;
