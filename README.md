# Onyx Paper Trading

A simulated prediction-market trading app built against the [Onyx Predictions API](https://predictions.dev-onyxodds.com/docs).
No real orders ever hit the upstream venue — orders are matched against the live upstream
price, then recorded entirely in this app's own database.

- **Live app:** https://onyx-take-home-8makx6b42-wolf-hopkins-projects.vercel.app
- **Repo:** https://github.com/Zevrov/onyx-take-home

---

## Run locally

```bash
git clone https://github.com/Zevrov/onyx-take-home
cd onyx-take-home
npm install
cp .env.example .env   # fill in DATABASE_URL + AUTH_SECRET
npm run db:push        # apply schema to your Neon Postgres
npm run dev
```

`AUTH_SECRET` should be 32+ random chars: `openssl rand -base64 32`.
`DATABASE_URL` is any Neon-compatible Postgres connection string (use the pooled URL).

Open <http://localhost:3000>, sign up, and you'll land on the markets page with a $1,000 paper balance.

---

## Stack

| Layer        | Choice                                              |
| ------------ | --------------------------------------------------- |
| Framework    | Next.js 16 (App Router, Server Actions, Turbopack)  |
| Language     | TypeScript                                          |
| DB           | Neon Postgres + Drizzle ORM (`neon-http` driver)    |
| Auth         | Hand-rolled: bcrypt password hashing + jose JWT in httpOnly cookie |
| Data fetching| `swr` with `refreshInterval` for live polling       |
| Styling      | Tailwind v4 (zero-config), dark theme                |
| Hosting      | Vercel                                              |

## Architecture

```
Browser ── SWR poll (3s) ─▶ /api/markets ── 2-10s in-mem cache ─▶ Onyx API
   │                            │
   │                            └──▶ Postgres (read positions, compute P&L)
   │
   └─ Server Action ─▶ placeOrder() ── tx ─▶ Postgres (orders, positions)
```

Single Next.js process. No microservices, no message queues. Server Actions
do all mutations; Route Handlers serve the SWR-polled JSON.

## Data model (`lib/db/schema.ts`)

- `users(id, email, password_hash, balance_cents, …)` — $1,000 start (= `100_000` cents).
- `positions(user_id, market_symbol, side, shares, cost_basis_cents)` with a
  unique index on `(user_id, market_symbol, side)`. One row per user × market × side;
  buying more adds shares and accumulates cost basis. Weighted-avg entry =
  `cost_basis / shares`.
- `orders(user_id, market_symbol, side, shares, price_cents, total_cents, …)` —
  immutable trade log.

**All money is integer cents. No floats touch the money path.**

## Design decisions & trade-offs

### Hand-rolled auth instead of Auth.js / Clerk
Under a 90-minute clock, ~60 LOC of bcrypt + jose was the lowest-risk path.
Auth.js v5's credentials provider has enough setup quirks that it routinely
eats 15-20 minutes; Clerk adds a vendor dependency the assignment doesn't need.
The session is a JWT in an `httpOnly`, `sameSite=lax`, `secure`-in-prod cookie.
Middleware does a cheap presence check; server components call `getCurrentUser()`
which actually verifies the JWT and loads the user row.

### Polling, not WebSockets, for live prices
SWR polls `/api/markets` every 3s; the server route is fronted by a 2s
in-memory TTL cache. Worst-case staleness: ~5s. Upstream load is bounded
regardless of how many users are connected. WebSockets / SSE would be the
next step, but only after confirming the upstream supports a streaming feed —
the Onyx OpenAPI spec didn't expose one obviously, so I didn't gamble on it.

### Atomic order placement without a real transaction
The Neon `neon-http` driver doesn't support multi-statement transactions, so
the order placement uses a conditional `UPDATE … WHERE balance_cents >= total`
to guarantee no negative-balance fills under concurrent orders. The order log
insert and position upsert run after the debit succeeds. If those follow-up
writes ever failed, the user would have a deducted balance with no position
record — for production I'd switch to the websocket-based `neon` driver and
wrap all three statements in a true transaction.

### Position model: aggregate + immutable log
`positions` is the live aggregate, `orders` is the append-only log. This
matches how real exchanges think about it. Each new buy upserts into
`positions` via `ON CONFLICT … DO UPDATE` with weighted-avg cost accumulation.

### Upstream price reality (read this!)
At build time, the Onyx API returned `NO_DATA` for every market I sampled
(verified via `/api/debug/prices` showing `{GOOD:0, STALE_MM:0, NO_DATA:65}`
and 50/50 markets with `yes_price: null`). The endpoints are real and
publicly accessible (no auth required for `/markets` and
`/markets/{symbol}/prices`), the data is just absent — likely because the dev
venue's market-maker feed isn't running.

Rather than ship a UI where every price said "—" and trading was unusable,
the client (`lib/onyx.ts`) layers a **deterministic synthetic price** on top
of any null upstream price:

- Derived from a hash of the market symbol + a slow time-walk, so prices are
  consistent across users and drift visibly when you poll.
- Bounded to 5¢..95¢ (real prediction-market range).
- Clearly labeled "demo" in the UI on every market that fell back.
- Real upstream prices flow through untouched the moment Onyx provides them —
  zero code change needed when the feed comes back.

This was an engineering-judgment call. Documenting it honestly seemed more
useful than pretending the upstream prices worked.

### Money in cents
Everything is `integer cents` in the DB. The Onyx API returns 0.0-1.0
decimals; we multiply by 100 and `Math.round` once at the boundary. No
floats anywhere downstream.

## What I cut

- **Selling / closing positions.** Spec is buy-only ("buy YES or buy NO").
  Selling is a one-line addition given the schema (a sell is a buy of the
  opposite side; closing reduces `shares` and reclaims `cost_basis * (sold/total)`).
- **Limit orders.** Only market orders required.
- **OAuth, email verification, password reset.**
- **Charts / price history.** Onyx didn't expose a historical endpoint I
  could lean on and it wasn't worth synthesizing.
- **Sport filter actually filtering upstream.** I noticed the `?sport=` query
  param on `/markets` doesn't behave as the OpenAPI doc suggests; my UI does
  client-side filtering on the page's loaded markets instead. With more time
  I'd debug or page through all markets.
- **Pagination on the markets list.** Capped at 100 markets for the MVP.

## If I had 2 more hours

1. **Close-position flow** (sell shares back at current price, realize P&L,
   move to a `realized_pnl_cents` column on `users`).
2. **True DB transactions** via the `neon` websocket driver — current
   `neon-http` doesn't support them, so I used a conditional-UPDATE guard.
3. **SSE for prices** (`/api/markets/stream`) — only if I could confirm Onyx
   exposes a streaming feed. Otherwise SWR polling is honest.
4. **Order-history page** with filters by market/side/date range.
5. **Playwright e2e** covering signup → browse → buy → portfolio.
6. **Sentry + structured request logging.**
7. **Skeleton loaders** instead of SSR-then-swap for snappier perceived perf.
8. **Per-market polling** when on the detail page so the markets-list poll
   can slow down.

## Project layout

```
app/
  (auth)/             login + signup pages, server actions, shared form
  (app)/              authed layout (nav + balance), pages
    markets/          list + [symbol] detail + placeOrder action
    portfolio/        positions, P&L, recent orders
  api/markets/        JSON routes consumed by SWR
lib/
  auth.ts             hashPassword, createSession, getCurrentUser, requireUser
  onyx.ts             typed Onyx client + TTL cache + synthetic-price fallback
  money.ts            cents-aware formatting
  db/                 drizzle schema + neon-http client
middleware.ts         redirects /markets, /portfolio when unauthed
drizzle.config.ts     drizzle-kit config (uses DATABASE_URL)
```
