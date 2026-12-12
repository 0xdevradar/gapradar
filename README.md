# GapRadar

**What tokenized stocks on Base are pricing right now, and how far that is from the last official price.**

Tokenized stocks trade on Base around the clock. The official reference price (NAV) published for them only updates while US markets are open. Every weekend, and every night, the two drift apart.

GapRadar puts every Coinbase-issued tokenized stock on Base in one table and shows that gap live.

- **On-chain price.** What the deepest Base pool trades the token for, from DexScreener.
- **Official price.** The issuer's last published reference value, from the Coinbase Tokenized Stocks API.
- **Gap.** On-chain price against the official price. While Wall Street is closed, this is the market's live guess for the next open.

It is read-only. There is no wallet, no sign-in and no trading. It works for humans in the table, and for agents through a **Copy JSON** snapshot of the same data.

## How it works

```
Coinbase Tokenized Stocks API  ->  token list, contracts, official price and its timestamp
DexScreener                    ->  on-chain price, volume, liquidity of the deepest pool
GeckoTerminal                  ->  hourly candles for the selected token
```

- All three are public, keyless APIs.
- The page calls them from the browser. If a source does not allow browser requests, the request is retried through `api/proxy.js`, a serverless function that forwards to an allow-list of the three hosts.
- The session banner derives the US equity session from New York time (regular, pre-market, after hours, weekend). The "price age" column is the source of truth for a frozen official price, since holidays are not modelled.
- A pool with under $10,000 of liquidity is marked **thin**, because its price says more about slippage than sentiment. A token whose issuer has paused transfers is marked as paused. Mint and redeem pauses are routine outside market hours and are only shown as information.

## Run it locally

```bash
npm install
npm run dev
```

## Deploy

The build is a static site (`npm run build`, output in `dist`) with a relative base, so it works at a domain root and under a repository sub-path.

**Vercel (recommended).** Import the repository. Vercel detects Vite, builds `dist`, and deploys `api/proxy.js` as a function. Nothing else to configure.

**GitHub Pages.** In the repository settings set Pages to "GitHub Actions" as the source, then add a repository variable `PAGES_DEPLOY` with the value `true` (Settings, Actions, Variables). The workflow in `.github/workflows/pages.yml` builds on every push and publishes once that variable exists.

## Project layout

```
index.html                  page shell
api/proxy.js                serverless proxy for the three data sources (Vercel)
src/
  App.tsx                   page composition
  lib/
    fetcher.ts              fetch with timeout and proxy fallback
    tokenizedStocks.ts      token list and official prices
    dexscreener.ts          on-chain pairs
    geckoterminal.ts        pool lookup and hourly candles
    indicators.ts           RSI, EMA, trailing 24h stats
    marketClock.ts          US equity session
    radar.ts                rows, status rules, agent snapshot
    format.ts               number and time formatting
  hooks/
    useRadar.ts             load and auto-refresh the table
    useCandles.ts           candles for the selected token
  components/               header, banner, highlights, table, drawer, chart
```

Dependencies: React 18 and Vite 5 only. The chart is hand-drawn SVG.

## Limits

- Official-price history is not available from the public API, so the chart shows one official price (the latest) as a dashed line.
- Public rate limits apply: the table refreshes once a minute with five batched price requests, and candles load only for the token you select.
- Nothing here is investment advice, or an offer to buy or sell a security. Tokenized stocks are issued by Coinbase and available only to eligible users outside the United States.
