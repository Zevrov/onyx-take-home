"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import type { PricedMarket } from "@/lib/onyx";
import { fmtCents } from "@/lib/money";

const fetcher = (url: string) => fetch(url).then((r) => r.json());

export function MarketsTable({ initial }: { initial: PricedMarket[] }) {
  const [q, setQ] = useState("");
  const [sport, setSport] = useState<string>("");

  const { data } = useSWR<{ markets: PricedMarket[] }>(
    sport ? `/api/markets?sport=${encodeURIComponent(sport)}&limit=100` : "/api/markets?limit=100",
    fetcher,
    {
      refreshInterval: 3000,
      fallbackData: { markets: initial },
      revalidateOnFocus: false,
    },
  );

  const markets = data?.markets ?? initial;

  const sports = useMemo(() => {
    const set = new Set(markets.map((m) => m.sport));
    return Array.from(set).sort();
  }, [markets]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return markets;
    return markets.filter(
      (m) =>
        m.symbol.toLowerCase().includes(needle) ||
        (m.name ?? "").toLowerCase().includes(needle) ||
        (m.event_name ?? "").toLowerCase().includes(needle),
    );
  }, [markets, q]);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search markets…"
          className="min-w-[240px] flex-1 rounded-md border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm outline-none focus:border-zinc-600"
        />
        <select
          value={sport}
          onChange={(e) => setSport(e.target.value)}
          className="rounded-md border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm outline-none focus:border-zinc-600"
        >
          <option value="">All sports</option>
          {sports.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <span className="ml-auto text-xs text-zinc-500">
          {filtered.length} markets
        </span>
      </div>

      <div className="overflow-hidden rounded-lg border border-zinc-900">
        <table className="w-full text-sm">
          <thead className="bg-zinc-900/50 text-left text-xs uppercase tracking-wide text-zinc-400">
            <tr>
              <th className="px-4 py-2 font-medium">Market</th>
              <th className="px-4 py-2 font-medium">Sport</th>
              <th className="px-4 py-2 text-right font-medium">YES</th>
              <th className="px-4 py-2 text-right font-medium">NO</th>
              <th className="px-4 py-2 text-right font-medium">Source</th>
            </tr>
          </thead>
          <tbody>
            {filtered.slice(0, 200).map((m) => (
              <tr
                key={m.symbol}
                className="border-t border-zinc-900 hover:bg-zinc-900/40"
              >
                <td className="px-4 py-2">
                  <Link
                    href={`/markets/${encodeURIComponent(m.symbol)}`}
                    className="font-medium hover:underline"
                  >
                    {m.name ?? m.symbol}
                  </Link>
                  <div className="font-mono text-xs text-zinc-500">{m.symbol}</div>
                </td>
                <td className="px-4 py-2 text-zinc-400">{m.sport}</td>
                <td className="px-4 py-2 text-right font-mono tabular-nums text-emerald-400">
                  {fmtCents(m.yesCents)}
                </td>
                <td className="px-4 py-2 text-right font-mono tabular-nums text-rose-400">
                  {fmtCents(m.noCents)}
                </td>
                <td className="px-4 py-2 text-right text-xs">
                  {m.synthetic ? (
                    <span
                      className="rounded bg-amber-950/60 px-1.5 py-0.5 text-amber-400"
                      title="Upstream returned NO_DATA; using deterministic synthetic price for demo. See README."
                    >
                      demo
                    </span>
                  ) : (
                    <span className="text-zinc-500">live</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <div className="p-8 text-center text-sm text-zinc-500">No markets match.</div>
        )}
      </div>
    </div>
  );
}
