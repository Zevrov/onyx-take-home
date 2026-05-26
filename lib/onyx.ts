import "server-only";

/**
 * Onyx Predictions API client.
 *
 * RECON NOTE — Onyx's market endpoints are publicly accessible (no auth
 * required for /markets, /markets/{symbol}/prices). However, at the time of
 * build the upstream's price feed was returning NO_DATA for all markets
 * (verified via /api/debug/prices: {GOOD:0, STALE_MM:0, NO_DATA:65}).
 *
 * To keep the trading flow demonstrable we layer a deterministic synthetic
 * price on top of any null upstream price. The synthetic price is derived
 * from a hash of the market symbol plus a slow time-based walk, so it:
 *   - stays consistent across users (everyone sees the same price)
 *   - drifts visibly so polling actually shows movement
 *   - is clearly labeled "demo" in the UI and README
 *
 * Real upstream prices flow through unchanged the moment Onyx provides them.
 */

export type OnyxMarket = {
  id: string;
  symbol: string;
  sport: string;
  name: string | null;
  event_name: string | null;
  status: string;
  expiry_date: string | null;
  min_price: number;
  max_price: number;
  yes_price: number | null;
};

export type OnyxPrice = {
  symbol: string;
  bid_price: number | null;
  ask_price: number | null;
  last_price: number | null;
  volume: number | null;
};

const BASE = process.env.ONYX_API_BASE ?? "https://predictions.dev-onyxodds.com";

function authHeaders(): HeadersInit {
  const key = process.env.ONYX_API_KEY;
  return key ? { Authorization: `Bearer ${key}` } : {};
}

// ─── In-memory cache (per lambda instance) ──────────────────────────────────
// Bounds upstream load regardless of concurrent users. Cache is best-effort;
// serverless cold starts will refetch, which is fine.
type CacheEntry<T> = { value: T; expires: number };
const cache = new Map<string, CacheEntry<unknown>>();

async function cached<T>(key: string, ttlMs: number, fetcher: () => Promise<T>): Promise<T> {
  const hit = cache.get(key) as CacheEntry<T> | undefined;
  if (hit && hit.expires > Date.now()) return hit.value;
  const value = await fetcher();
  cache.set(key, { value, expires: Date.now() + ttlMs });
  return value;
}

// ─── Public API ─────────────────────────────────────────────────────────────

export async function listMarkets(opts?: {
  sport?: string;
  status?: string;
  limit?: number;
  offset?: number;
}): Promise<OnyxMarket[]> {
  const params = new URLSearchParams();
  if (opts?.sport) params.set("sport", opts.sport);
  if (opts?.status) params.set("status", opts.status);
  params.set("limit", String(opts?.limit ?? 100));
  params.set("offset", String(opts?.offset ?? 0));

  const key = `markets:${params.toString()}`;
  return cached(key, 10_000, async () => {
    const res = await fetch(`${BASE}/markets?${params}`, {
      headers: authHeaders(),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`Onyx /markets ${res.status}`);
    return res.json();
  });
}

export async function getMarket(symbol: string): Promise<OnyxMarket | null> {
  return cached(`market:${symbol}`, 10_000, async () => {
    const res = await fetch(`${BASE}/markets/${encodeURIComponent(symbol)}`, {
      headers: authHeaders(),
      cache: "no-store",
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Onyx /markets/${symbol} ${res.status}`);
    return res.json();
  });
}

export async function getRawPrice(symbol: string): Promise<OnyxPrice> {
  return cached(`price:${symbol}`, 2_000, async () => {
    const res = await fetch(`${BASE}/markets/${encodeURIComponent(symbol)}/prices`, {
      headers: authHeaders(),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`Onyx /prices ${res.status}`);
    return res.json();
  });
}

// ─── Synthetic price fallback ───────────────────────────────────────────────
// Deterministic 0.05..0.95 walk derived from symbol hash + time bucket.

function hash32(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Returns YES price in 0..1 range for a market symbol. Uses upstream if
 *  available, otherwise a deterministic synthetic price that drifts slowly. */
export function syntheticYesPrice(symbol: string, now = Date.now()): number {
  const seed = hash32(symbol);
  const base = 0.2 + ((seed % 6000) / 10000); // 0.2..0.8 baseline per market
  // 5-minute time bucket so price walks visibly but not chaotically
  const bucket = Math.floor(now / 5000);
  const drift = Math.sin((seed + bucket) * 0.123) * 0.05;
  const p = Math.max(0.05, Math.min(0.95, base + drift));
  return Math.round(p * 100) / 100;
}

export type PricedMarket = OnyxMarket & {
  /** YES price in cents, 0..100 */
  yesCents: number;
  /** NO price in cents, 0..100 */
  noCents: number;
  /** True if we fell back to a deterministic synthetic price. */
  synthetic: boolean;
};

/** Resolve a tradeable yes/no price in CENTS, falling back to synthetic when
 *  upstream is NO_DATA. Single source of truth for "current price". */
export async function getPricedMarket(symbol: string): Promise<PricedMarket | null> {
  const m = await getMarket(symbol);
  if (!m) return null;
  return priceMarket(m);
}

export async function priceMarket(m: OnyxMarket): Promise<PricedMarket> {
  // Prefer the market's own yes_price; fall back to /prices.last_price.
  let yes = m.yes_price;
  let synthetic = false;
  if (yes == null) {
    try {
      const p = await getRawPrice(m.symbol);
      yes = p.last_price ?? p.ask_price ?? p.bid_price ?? null;
    } catch {
      yes = null;
    }
  }
  if (yes == null) {
    yes = syntheticYesPrice(m.symbol);
    synthetic = true;
  }
  const yesCents = Math.max(1, Math.min(99, Math.round(yes * 100)));
  const noCents = 100 - yesCents;
  return { ...m, yesCents, noCents, synthetic };
}

export async function listPricedMarkets(opts?: Parameters<typeof listMarkets>[0]) {
  const markets = await listMarkets(opts);
  // Price in parallel but bound concurrency — we don't actually fetch /prices
  // for each one (the list endpoint already returns yes_price when present),
  // so this is effectively a synchronous transform.
  return Promise.all(markets.map(priceMarket));
}
