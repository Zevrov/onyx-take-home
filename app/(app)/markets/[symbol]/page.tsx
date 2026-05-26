import { notFound } from "next/navigation";
import Link from "next/link";
import { getPricedMarket } from "@/lib/onyx";
import { BuyPanel } from "./BuyPanel";

export const dynamic = "force-dynamic";

export default async function MarketPage({
  params,
}: {
  params: Promise<{ symbol: string }>;
}) {
  const { symbol } = await params;
  const decoded = decodeURIComponent(symbol);
  const market = await getPricedMarket(decoded);
  if (!market) notFound();

  return (
    <div>
      <Link href="/markets" className="text-sm text-zinc-400 hover:text-white">
        ← All markets
      </Link>
      <div className="mt-3 flex items-start justify-between gap-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {market.name ?? market.symbol}
          </h1>
          <p className="mt-1 font-mono text-xs text-zinc-500">{market.symbol}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-zinc-400">
            <span className="rounded border border-zinc-800 px-2 py-0.5">
              {market.sport}
            </span>
            <span className="rounded border border-zinc-800 px-2 py-0.5">
              {market.status}
            </span>
            {market.expiry_date && (
              <span className="rounded border border-zinc-800 px-2 py-0.5">
                expires {new Date(market.expiry_date).toLocaleDateString()}
              </span>
            )}
            {market.synthetic && (
              <span
                className="rounded bg-amber-950/60 px-2 py-0.5 text-amber-400"
                title="Upstream NO_DATA — using deterministic synthetic price for demo."
              >
                demo price
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="mt-8">
        <BuyPanel
          symbol={market.symbol}
          initialYesCents={market.yesCents}
          initialNoCents={market.noCents}
        />
      </div>
    </div>
  );
}
