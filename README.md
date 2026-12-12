# GapRadar

**What tokenized stocks on Base are pricing right now, and how far that is from the last official price.**

Tokenized stocks trade on Base around the clock. The official reference price (NAV) published for them only updates while US markets are open. Every weekend, and every night, the two drift apart.

GapRadar puts every Coinbase-issued tokenized stock on Base in one table and shows that gap live.

- **On-chain price.** What the deepest Base pool trades the token for, from DexScreener.
- **Official price.** The issuer's last published reference value, from the Coinbase Tokenized Stocks API.
- **Gap.** On-chain price against the official price. While Wall Street is closed, this is the market's live guess for the next open.
- **Since Wall Street closed.** For every trading token, including those with no official price, the change since the last 4:00 PM ET close, from hourly candles.

It is read-only. There is no wallet, no sign-in and no trading. It works for humans in the table, and for agents through a **Copy JSON** snapshot of the same data.

## How it works

```
Coinbase Tokenized Stocks API  ->  token list, contracts, official price and its timestamp
DexScreener                    ->  on-chain price, volume, liquidity of the deepest pool
GeckoTerminal                  ->  hourly candles for the selected token
```

- All three are public, keyless APIs.
- The issuer lists about 500 tokens. Around 60 have a pool and trade; the rest are listed but not trading yet. Only tokens with a configured Chainlink NAV feed publish an official price (13 when this was written). The table starts on trading tokens, and a row without an official price says so instead of guessing.
- The issuer's endpoint does not allow browser requests. So every build takes a snapshot of the official prices (`scripts/fetch-tokenized-stocks.mjs`, bundled into the app) as a fallback, and the app reads the endpoint live through `api/proxy.js`, a serverless function deployed by Vercel. On a plain static host the snapshot is what the page uses, as fresh as the last build. On-chain prices always load live.
- The route is chosen per source. On-chain prices and candles are read straight from the browser, and fall back to the same proxy only when a browser call is blocked. The first load scans every listed token for a pool. Later refreshes ask only about the tokens that trade, and the full list is scanned again every ten minutes so a new pool is not missed.
- The session banner derives the US equity session from New York time (regular, pre-market, after hours, weekend). The "price age" column is the source of truth for a frozen official price, since holidays are not modelled.
- A pool with under $10,000 of liquidity is marked **thin**, because its price says more about slippage than sentiment. A token whose issuer has paused transfers is marked as paused. Other issuer pauses are routine outside market hours and are only shown as information.

## Run it locally

```bash
npm install
npm run dev
```

## Deploy

**Vercel.** Import the repository. Vercel detects Vite, builds `dist`, and deploys `api/proxy.js` as a function, so official prices are read live. Nothing else to configure. Every push to `main` deploys again.

**Any static host.** Run `npm run build` and publish `dist`. Without the proxy the page uses the official-price snapshot taken during the build, so rebuild to refresh it.

## Project layout

```
index.html                          page shell
api/proxy.js                        serverless proxy for the three data sources (Vercel)
scripts/fetch-tokenized-stocks.mjs  takes the official-price snapshot before each build
scripts/screenshot.mjs             loads the live page in a headless browser and prints what it shows (CI check)
src/
  App.tsx                           page composition
  lib/
    fetcher.ts                      fetch with timeout and proxy fallback
    tokenizedStocks.ts              token list and official prices, live or from the snapshot
    dexscreener.ts                  on-chain pairs
    geckoterminal.ts                pool lookup and hourly candles
    indicators.ts                   RSI, EMA, trailing 24h stats, change since the close
    marketClock.ts                  US equity session and the last regular close
    radar.ts                        rows, status rules, agent snapshot
    format.ts                       number and time formatting
  hooks/
    useRadar.ts                     load and auto-refresh the table
    useCandles.ts                   candles for the selected token
  components/                       header, banner, highlights, table, drawer, chart
```

Dependencies: React 18 and Vite 5 only. The chart is hand-drawn SVG.

## Limits

- Official prices exist only for tokens with a NAV feed; for the rest GapRadar shows the on-chain change since Wall Street's last close.
- On a static host without the proxy the official price is as fresh as the last build, and the page says when that snapshot was taken. The timestamp on each official price is always the issuer's own.
- Official-price history is not available from the public API, so the chart shows one official price (the latest) as a dashed line.
- Public rate limits apply: the table refreshes once a minute with a few batched price requests at a time, and candles load only for the token you select.
- Nothing here is investment advice, or an offer to buy or sell a security. Tokenized stocks are issued by Coinbase and available only to eligible users outside the United States.
