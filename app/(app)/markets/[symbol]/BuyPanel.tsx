"use client";

import { useState, useTransition } from "react";
import useSWR from "swr";
import { useRouter } from "next/navigation";
import type { PricedMarket } from "@/lib/onyx";
import { placeOrder, type OrderResult } from "../actions";
import { fmtCents, fmtUsd } from "@/lib/money";

const fetcher = (url: string) => fetch(url).then((r) => r.json());

export function BuyPanel({
  symbol,
  initialYesCents,
  initialNoCents,
}: {
  symbol: string;
  initialYesCents: number;
  initialNoCents: number;
}) {
  const router = useRouter();
  const { data } = useSWR<PricedMarket>(
    `/api/markets/${encodeURIComponent(symbol)}/price`,
    fetcher,
    {
      refreshInterval: 2000,
      fallbackData: {
        symbol,
        yesCents: initialYesCents,
        noCents: initialNoCents,
        // these aren't actually used here but type wants them
        id: "",
        sport: "",
        name: null,
        event_name: null,
        status: "open",
        expiry_date: null,
        min_price: 0.01,
        max_price: 0.99,
        yes_price: null,
        synthetic: false,
      },
      revalidateOnFocus: false,
    },
  );

  const yesCents = data?.yesCents ?? initialYesCents;
  const noCents = data?.noCents ?? initialNoCents;

  const [side, setSide] = useState<"YES" | "NO">("YES");
  const [shares, setShares] = useState<string>("10");
  const [result, setResult] = useState<OrderResult | null>(null);
  const [pending, startTransition] = useTransition();

  const sharesNum = Math.max(0, Math.floor(Number(shares) || 0));
  const price = side === "YES" ? yesCents : noCents;
  const totalCents = price * sharesNum;

  function submit() {
    setResult(null);
    startTransition(async () => {
      const r = await placeOrder({ symbol, side, shares: sharesNum });
      setResult(r);
      if (r.ok) {
        // Refresh balance in header & any other server data
        router.refresh();
      }
    });
  }

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="grid grid-cols-2 gap-3">
        <PriceCard
          label="Buy YES"
          cents={yesCents}
          active={side === "YES"}
          onClick={() => setSide("YES")}
          tone="yes"
        />
        <PriceCard
          label="Buy NO"
          cents={noCents}
          active={side === "NO"}
          onClick={() => setSide("NO")}
          tone="no"
        />
      </div>

      <div className="rounded-lg border border-zinc-900 bg-zinc-950 p-5">
        <div className="text-xs uppercase tracking-wide text-zinc-500">
          Place order
        </div>
        <div className="mt-3 flex items-end gap-2">
          <label className="flex-1">
            <span className="text-xs text-zinc-400">Shares</span>
            <input
              type="number"
              min={1}
              max={10000}
              step={1}
              value={shares}
              onChange={(e) => setShares(e.target.value)}
              className="mt-1 w-full rounded-md border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm outline-none focus:border-zinc-600"
            />
          </label>
        </div>
        <dl className="mt-4 space-y-1 text-sm">
          <Row label="Side" value={side} />
          <Row label="Price" value={fmtCents(price)} mono />
          <Row label="Total cost" value={fmtUsd(totalCents)} mono strong />
          <Row label="Max payoff" value={fmtUsd(sharesNum * 100)} mono />
        </dl>
        <button
          onClick={submit}
          disabled={pending || sharesNum <= 0}
          className="mt-5 w-full rounded-md bg-white px-3 py-2 text-sm font-medium text-black hover:bg-zinc-200 disabled:opacity-60"
        >
          {pending ? "Placing…" : `Buy ${sharesNum} ${side} @ ${fmtCents(price)}`}
        </button>

        {result && (
          <div
            className={`mt-3 rounded-md border px-3 py-2 text-sm ${
              result.ok
                ? "border-emerald-900 bg-emerald-950/40 text-emerald-300"
                : "border-rose-900 bg-rose-950/40 text-rose-300"
            }`}
          >
            {result.ok
              ? `Filled ${result.shares} ${result.side} @ ${fmtCents(result.filledAtCents)}`
              : result.error}
          </div>
        )}
      </div>
    </div>
  );
}

function PriceCard({
  label,
  cents,
  active,
  onClick,
  tone,
}: {
  label: string;
  cents: number;
  active: boolean;
  onClick: () => void;
  tone: "yes" | "no";
}) {
  const accent =
    tone === "yes" ? "text-emerald-400 border-emerald-900" : "text-rose-400 border-rose-900";
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-lg border bg-zinc-950 p-5 text-left transition ${
        active ? `${accent} ring-1 ring-current` : "border-zinc-900 hover:border-zinc-700"
      }`}
    >
      <div className="text-xs uppercase tracking-wide text-zinc-500">{label}</div>
      <div className={`mt-2 font-mono text-3xl font-semibold tabular-nums ${active ? accent.split(" ")[0] : ""}`}>
        {fmtCents(cents)}
      </div>
    </button>
  );
}

function Row({
  label,
  value,
  mono,
  strong,
}: {
  label: string;
  value: string;
  mono?: boolean;
  strong?: boolean;
}) {
  return (
    <div className="flex justify-between">
      <dt className="text-zinc-400">{label}</dt>
      <dd
        className={`${mono ? "font-mono tabular-nums" : ""} ${
          strong ? "font-semibold" : ""
        }`}
      >
        {value}
      </dd>
    </div>
  );
}
