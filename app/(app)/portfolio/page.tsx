import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { positions, orders } from "@/lib/db/schema";
import { requireUser } from "@/lib/auth";
import { getPricedMarket } from "@/lib/onyx";
import { fmtCents, fmtUsd, fmtPnl } from "@/lib/money";

export const dynamic = "force-dynamic";

export default async function PortfolioPage() {
  const user = await requireUser();

  const [userPositions, recentOrders] = await Promise.all([
    db.select().from(positions).where(eq(positions.userId, user.id)),
    db
      .select()
      .from(orders)
      .where(eq(orders.userId, user.id))
      .orderBy(desc(orders.createdAt))
      .limit(20),
  ]);

  // Price each position in parallel
  const pricedPositions = await Promise.all(
    userPositions
      .filter((p) => p.shares > 0)
      .map(async (p) => {
        const m = await getPricedMarket(p.marketSymbol);
        const currentCents =
          m == null ? null : p.side === "YES" ? m.yesCents : m.noCents;
        const currentValueCents =
          currentCents == null ? null : currentCents * p.shares;
        const pnlCents =
          currentValueCents == null
            ? null
            : currentValueCents - p.costBasisCents;
        return {
          ...p,
          currentCents,
          currentValueCents,
          pnlCents,
          synthetic: m?.synthetic ?? false,
        };
      }),
  );

  const positionsValue = pricedPositions.reduce(
    (acc, p) => acc + (p.currentValueCents ?? p.costBasisCents),
    0,
  );
  const totalEquity = user.balanceCents + positionsValue;
  const totalPnl = pricedPositions.reduce(
    (acc, p) => acc + (p.pnlCents ?? 0),
    0,
  );

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Portfolio</h1>
        <p className="mt-1 text-sm text-zinc-400">
          Unrealized P&amp;L computed against latest live prices.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Cash balance" value={fmtUsd(user.balanceCents)} />
        <Stat label="Positions value" value={fmtUsd(positionsValue)} />
        <Stat
          label="Total equity"
          value={fmtUsd(totalEquity)}
          sub={`${totalPnl >= 0 ? "▲" : "▼"} ${fmtPnl(totalPnl)} unrealized`}
          subTone={totalPnl >= 0 ? "pos" : "neg"}
        />
      </div>

      <section>
        <h2 className="mb-3 text-sm uppercase tracking-wide text-zinc-400">
          Positions
        </h2>
        {pricedPositions.length === 0 ? (
          <Empty>
            No positions yet.{" "}
            <Link href="/markets" className="underline">
              Browse markets
            </Link>{" "}
            to place your first order.
          </Empty>
        ) : (
          <div className="overflow-hidden rounded-lg border border-zinc-900">
            <table className="w-full text-sm">
              <thead className="bg-zinc-900/50 text-left text-xs uppercase tracking-wide text-zinc-400">
                <tr>
                  <th className="px-4 py-2 font-medium">Market</th>
                  <th className="px-4 py-2 font-medium">Side</th>
                  <th className="px-4 py-2 text-right font-medium">Shares</th>
                  <th className="px-4 py-2 text-right font-medium">Avg cost</th>
                  <th className="px-4 py-2 text-right font-medium">Current</th>
                  <th className="px-4 py-2 text-right font-medium">Value</th>
                  <th className="px-4 py-2 text-right font-medium">P&amp;L</th>
                </tr>
              </thead>
              <tbody>
                {pricedPositions.map((p) => {
                  const avgCost = Math.round(p.costBasisCents / p.shares);
                  const pnlTone =
                    p.pnlCents == null
                      ? ""
                      : p.pnlCents > 0
                        ? "text-emerald-400"
                        : p.pnlCents < 0
                          ? "text-rose-400"
                          : "text-zinc-400";
                  return (
                    <tr key={p.id} className="border-t border-zinc-900">
                      <td className="px-4 py-2">
                        <Link
                          href={`/markets/${encodeURIComponent(p.marketSymbol)}`}
                          className="font-medium hover:underline"
                        >
                          {p.marketName}
                        </Link>
                        <div className="font-mono text-xs text-zinc-500">
                          {p.marketSymbol}
                          {p.synthetic && (
                            <span className="ml-2 rounded bg-amber-950/60 px-1 py-0.5 text-amber-400">
                              demo
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-2">
                        <span
                          className={
                            p.side === "YES"
                              ? "text-emerald-400"
                              : "text-rose-400"
                          }
                        >
                          {p.side}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-right font-mono tabular-nums">
                        {p.shares}
                      </td>
                      <td className="px-4 py-2 text-right font-mono tabular-nums">
                        {fmtCents(avgCost)}
                      </td>
                      <td className="px-4 py-2 text-right font-mono tabular-nums">
                        {p.currentCents != null ? fmtCents(p.currentCents) : "—"}
                      </td>
                      <td className="px-4 py-2 text-right font-mono tabular-nums">
                        {p.currentValueCents != null
                          ? fmtUsd(p.currentValueCents)
                          : "—"}
                      </td>
                      <td
                        className={`px-4 py-2 text-right font-mono tabular-nums ${pnlTone}`}
                      >
                        {p.pnlCents != null ? fmtPnl(p.pnlCents) : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-sm uppercase tracking-wide text-zinc-400">
          Recent orders
        </h2>
        {recentOrders.length === 0 ? (
          <Empty>No orders yet.</Empty>
        ) : (
          <div className="overflow-hidden rounded-lg border border-zinc-900">
            <table className="w-full text-sm">
              <thead className="bg-zinc-900/50 text-left text-xs uppercase tracking-wide text-zinc-400">
                <tr>
                  <th className="px-4 py-2 font-medium">When</th>
                  <th className="px-4 py-2 font-medium">Market</th>
                  <th className="px-4 py-2 font-medium">Side</th>
                  <th className="px-4 py-2 text-right font-medium">Shares</th>
                  <th className="px-4 py-2 text-right font-medium">Fill</th>
                  <th className="px-4 py-2 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody>
                {recentOrders.map((o) => (
                  <tr key={o.id} className="border-t border-zinc-900">
                    <td className="px-4 py-2 text-zinc-400">
                      {new Date(o.createdAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-2">
                      <Link
                        href={`/markets/${encodeURIComponent(o.marketSymbol)}`}
                        className="hover:underline"
                      >
                        {o.marketName}
                      </Link>
                    </td>
                    <td className="px-4 py-2">
                      <span
                        className={
                          o.side === "YES"
                            ? "text-emerald-400"
                            : "text-rose-400"
                        }
                      >
                        {o.side}
                      </span>
                    </td>
                    <td className="px-4 py-2 text-right font-mono tabular-nums">
                      {o.shares}
                    </td>
                    <td className="px-4 py-2 text-right font-mono tabular-nums">
                      {fmtCents(o.priceCents)}
                    </td>
                    <td className="px-4 py-2 text-right font-mono tabular-nums">
                      {fmtUsd(o.totalCents)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function Stat({
  label,
  value,
  sub,
  subTone,
}: {
  label: string;
  value: string;
  sub?: string;
  subTone?: "pos" | "neg";
}) {
  return (
    <div className="rounded-lg border border-zinc-900 bg-zinc-950 p-4">
      <div className="text-xs uppercase tracking-wide text-zinc-500">{label}</div>
      <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">
        {value}
      </div>
      {sub && (
        <div
          className={`mt-1 text-xs ${
            subTone === "pos"
              ? "text-emerald-400"
              : subTone === "neg"
                ? "text-rose-400"
                : "text-zinc-500"
          }`}
        >
          {sub}
        </div>
      )}
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-zinc-900 p-8 text-center text-sm text-zinc-500">
      {children}
    </div>
  );
}
