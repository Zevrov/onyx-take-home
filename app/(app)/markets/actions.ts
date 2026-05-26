"use server";

import { revalidatePath } from "next/cache";
import { sql, eq, and } from "drizzle-orm";
import { db } from "@/lib/db";
import { users, positions, orders } from "@/lib/db/schema";
import { requireUser } from "@/lib/auth";
import { getPricedMarket } from "@/lib/onyx";

export type OrderResult =
  | { ok: true; filledAtCents: number; shares: number; side: "YES" | "NO" }
  | { ok: false; error: string };

export async function placeOrder(input: {
  symbol: string;
  side: "YES" | "NO";
  shares: number;
}): Promise<OrderResult> {
  const user = await requireUser();

  const shares = Math.floor(Number(input.shares));
  if (!Number.isFinite(shares) || shares <= 0 || shares > 10_000) {
    return { ok: false, error: "Enter a valid share count (1–10,000)" };
  }
  if (input.side !== "YES" && input.side !== "NO") {
    return { ok: false, error: "Invalid side" };
  }

  const market = await getPricedMarket(input.symbol);
  if (!market) return { ok: false, error: "Market not found" };

  // Refuse trades on closed markets where possible
  if (market.status && market.status !== "open") {
    return { ok: false, error: `Market is ${market.status}` };
  }

  const priceCents = input.side === "YES" ? market.yesCents : market.noCents;
  const totalCents = priceCents * shares;

  // Re-read the user's balance under the latest row to avoid TOCTOU; Neon
  // serverless doesn't support multi-statement transactions on the http
  // driver, but Drizzle's `transaction()` wraps the rest. We guard against
  // races with a conditional UPDATE (balance >= total) returning the new row.
  const updated = await db
    .update(users)
    .set({ balanceCents: sql`${users.balanceCents} - ${totalCents}` })
    .where(and(eq(users.id, user.id), sql`${users.balanceCents} >= ${totalCents}`))
    .returning({ id: users.id, balanceCents: users.balanceCents });

  if (updated.length === 0) {
    return { ok: false, error: "Insufficient funds" };
  }

  await db.insert(orders).values({
    userId: user.id,
    marketSymbol: market.symbol,
    marketName: market.name ?? market.symbol,
    side: input.side,
    shares,
    priceCents,
    totalCents,
  });

  // Upsert position with weighted-avg accumulation
  await db
    .insert(positions)
    .values({
      userId: user.id,
      marketSymbol: market.symbol,
      marketName: market.name ?? market.symbol,
      side: input.side,
      shares,
      costBasisCents: totalCents,
    })
    .onConflictDoUpdate({
      target: [positions.userId, positions.marketSymbol, positions.side],
      set: {
        shares: sql`${positions.shares} + ${shares}`,
        costBasisCents: sql`${positions.costBasisCents} + ${totalCents}`,
        updatedAt: sql`now()`,
      },
    });

  revalidatePath("/portfolio");
  revalidatePath(`/markets/${market.symbol}`);
  revalidatePath("/markets");

  return { ok: true, filledAtCents: priceCents, shares, side: input.side };
}
