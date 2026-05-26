import { MarketsTable } from "./MarketsTable";
import { listPricedMarkets } from "@/lib/onyx";

export const dynamic = "force-dynamic";

export default async function MarketsPage() {
  // SSR the first page so it loads instantly; SWR takes over from there.
  const initial = await listPricedMarkets({ limit: 50 });
  return (
    <div>
      <h1 className="mb-1 text-2xl font-semibold tracking-tight">Markets</h1>
      <p className="mb-6 text-sm text-zinc-400">
        Live prices from Onyx. Polling every 3s.
      </p>
      <MarketsTable initial={initial} />
    </div>
  );
}
