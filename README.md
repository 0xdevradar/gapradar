# GapRadar

**What tokenized stocks on Base are pricing right now, and how far that is from the last official price.**

Tokenized stocks trade on Base around the clock. The official reference price (NAV) published for them only updates while US markets are open. Every weekend, and every night, the two drift apart.

GapRadar puts every Coinbase-issued tokenized stock on Base in one table and shows that gap live.

- **On-chain price.** What the deepest Base pool trades the token for, from DexScreener.
- **Official price.** The issuer's last published reference value, from the Coinbase Tokenized Stocks API.
- **Gap.** On-chain price against the official price. While Wall Street is closed, this is the market's live guess for the next open.
- **Since Wall Street closed.** For every trading token, including those with no official price, the change since the last 4:00 PM ET close, from hourly candles.

People read the page for free, with no wallet and no sign-in. Agents read the same radar through a paid endpoint, and each payment is a Base transaction.

## On Base

| Item | Value |
|---|---|
| Endpoint | `GET https://gapradar-pi.vercel.app/api/radar` |
| Protocol | x402 v2, scheme `exact` |
| Network | Base mainnet (`eip155:8453`) |
| Asset | USDC (`0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`) |
| Price | 0.01 USDC per call |
| Builder Code | `bc_wmsyikva`, set as the `BUILDER_CODE` environment variable (`.env` locally) |
| Facilitator | PayAI (`https://facilitator.payai.network`) |
| Payments go to | `0x46f0Dd464C7884dB16d0eC46F779971CfE132f99` |

How one call works:

1. The agent calls the endpoint and receives HTTP 402 with the payment request: one cent of USDC on Base, to the address above.
2. The agent signs one USDC transfer authorization and repeats the call with the payment header.
3. The facilitator verifies the signature and settles one transaction on Base.
4. The endpoint answers the radar as JSON.

The settlement transaction carries the Builder Code in its calldata (ERC-8021), so every paid call can be read and attributed on-chain. No smart contract is deployed: the endpoint is a serverless function and the payment is a plain USDC transfer.

Ask without paying:

```bash
curl -i -H "Accept: application/json" https://gapradar-pi.vercel.app/api/radar
```

Pay with the x402 client. The last line registers the builder-code extension, which is what puts the Builder Code into the settlement:

```js
import { wrapFetchWithPayment, x402Client } from "@x402/fetch";
import { ExactEvmScheme } from "@x402/evm/exact/client";
import { BuilderCodeClientExtension } from "@x402/extensions/builder-code";
import { privateKeyToAccount } from "viem/accounts";

const signer = privateKeyToAccount(process.env.AGENT_PRIVATE_KEY);
const client = new x402Client();
client.register("eip155:*", new ExactEvmScheme(signer, { rpcUrl: "https://mainnet.base.org" }));
client.registerExtension(new BuilderCodeClientExtension("bc_wmsyikva"));

const response = await wrapFetchWithPayment(fetch, client)(
  "https://gapradar-pi.vercel.app/api/radar",
  { headers: { Accept: "application/json" } },
);
const radar = await response.json();
```

`scripts/agent.mjs` in this repository is the same client as a runnable script. The project uses it for its own first paid calls, to prove the flow end to end; they are listed at the end of this page.

### The answer

```json
{
  "generatedAt": "2026-12-12T10:40:00.000Z",
  "network": "eip155:8453",
  "builderCode": "bc_wmsyikva",
  "counts": { "listed": 498, "trading": 56, "withOfficialPrice": 13, "priceBatchesFailed": 0, "priceBatches": 17 },
  "tokens": [
    {
      "symbol": "MSTRc",
      "name": "Strategy Inc.",
      "contract": "0xb2000000000000000000004884b426556b92883d",
      "onchainPriceUsd": 60.77,
      "officialPriceUsd": 61.515,
      "officialPriceUpdatedAt": "2026-12-12T00:06:10.000Z",
      "gapPct": -1.21,
      "change1hPct": null,
      "change24hPct": -4.25,
      "volume24hUsd": 14764.06,
      "liquidityUsd": 78454.85,
      "pool": "0x051bdaefdb5714412b33b185464ea8c72e2798954c030f7394857743c996b1de",
      "dex": "uniswap",
      "status": "discount"
    }
  ]
}
```

`tokens` holds every token that has a pool, widest gap first. `status` is one of `premium`, `discount`, `flat` (within ±0.5 % of the official price), `thin` (under $10,000 of liquidity) and `no-nav` (no official price is published). `generatedAt` is the time of the snapshot. `counts.priceBatchesFailed` is not zero when some price requests failed, so some pools can be missing. If the data sources failed and an older snapshot was served, it carries `stale: true`.

## How it works

```
Coinbase Tokenized Stocks API  ->  token list, contracts, official price and its timestamp
DexScreener                    ->  on-chain price, volume, liquidity of the deepest pool
GeckoTerminal                  ->  hourly candles for the selected token
```

- All three are public, keyless APIs.
- The issuer lists about 500 tokens. Only some have a pool and trade. Only tokens with a configured Chainlink NAV feed publish an official price (13 when this was written). The table starts on trading tokens, and a row without an official price says so instead of guessing.
- The issuer's endpoint does not allow browser requests. So every build takes a snapshot of the official prices (`scripts/fetch-tokenized-stocks.mjs`, bundled into the app) as a fallback, and the app reads the endpoint live through `api/proxy.js`, a serverless function. The paid endpoint reads the same sources from the server.
- The route is chosen per source. On-chain prices and candles are read straight from the browser, and fall back to the same proxy only when a browser call is blocked. The first load scans every listed token for a pool. Later refreshes ask only about the tokens that trade, and the full list is scanned again every ten minutes so a new pool is not missed.
- The session banner derives the US equity session from New York time (regular, pre-market, after hours, weekend). The "price age" column is the source of truth for a frozen official price, since holidays are not modelled.
- A pool with under $10,000 of liquidity is marked **thin**, because its price says more about slippage than sentiment. A token whose issuer has paused transfers is marked as paused.

## Run it locally

Copy `.env.example` to `.env` and fill in `BUILDER_CODE`. It is the only required setting: the build and the paid endpoint both refuse to run without it, so no payment can ever be taken without the Builder Code.

```bash
npm install
npm run dev
```

The paid demo agent also needs `AGENT_PRIVATE_KEY=0x…` in `.env`: a small wallet holding USDC on Base. Each call is a real payment.

```bash
npm run agent -- 3
```

## Deploy

**Vercel.** Import the repository. Vercel detects Vite, builds `dist`, and deploys `api/` as functions: the proxy and the paid endpoint. One environment variable is required in the project's settings: `BUILDER_CODE`. A deployment without it fails the build and the endpoint answers 503, so the previous deployment keeps serving. Every push to `main` deploys again.

**Any static host.** Run `npm run build` and publish `dist`. Without the functions the page uses the official-price snapshot taken during the build, and the paid endpoint is not available.

## Project layout

```
index.html                          page shell
api/proxy.js                        serverless proxy for the three data sources
api/radar.js                        the paid endpoint, served at /api/radar (api/index.js is an alias at /api)
server/config.js                    price, network, payee, Builder Code, facilitator: read from .env or the environment
server/dotenv.js                    reads .env, key by key
server/endpoint.js                  the endpoint's app: x402 middleware and the radar route
server/radar.js                     builds the agent snapshot from the three sources
scripts/fetch-tokenized-stocks.mjs  takes the official-price snapshot before each build
scripts/agent.mjs                   the demo agent: pays on Base and checks the calldata
scripts/screenshot.mjs              loads the live page in a headless browser and prints what it shows (CI check)
src/
  App.tsx                           page composition
  lib/
    fetcher.ts                      fetch with timeout and proxy fallback, route per source
    tokenizedStocks.ts              token list and official prices, live or from the snapshot
    dexscreener.ts                  on-chain pairs
    geckoterminal.ts                pool lookup and hourly candles
    indicators.ts                   RSI, EMA, trailing 24h stats, change since the close
    marketClock.ts                  US equity session and the last regular close
    radar.ts                        rows, status rules, agent snapshot
    onchain.ts                      the paid endpoint as the page shows it
    format.ts                       number and time formatting
  hooks/
    useRadar.ts                     load and auto-refresh the table
    useCandles.ts                   candles for the selected token
  components/                       header, banner, highlights, table, drawer, chart, agent block
```

The page depends on React 18 and Vite 5 only. The chart is hand-drawn SVG. The paid endpoint uses the x402 reference packages and Express.

## Paid calls made so far

Made by the project's own demo agent (`scripts/agent.mjs`), to prove the flow end to end. They are not customers.

| # | UTC | Transaction on Base | Block | Builder Code read back from its calldata |
|---|---|---|---|---|
| 1 | 2026-12-12 12:36 | [0x128981b9…ab6d2b](https://basescan.org/tx/0x128981b9e37ad480265a6366c8c208759cdf49aaedef93e81d68b54b76ab6d2b) | 69443024 | `a: bc_wmsyikva`, `w: bc_kxo8ybca`, `s: [bc_wmsyikva]` |
| 2 | 2026-12-12 12:58 | [0xd9a9d1f3…23dba8](https://basescan.org/tx/d9a9d1f3511b6cf589a01887ea3d1dbc08bbd437e24c017730166ac1e623dba8) | 69449756 | `a: bc_wmsyikva`, `w: bc_kxo8ybca`, `s: [bc_wmsyikva]` |
| 3 | 2026-12-12 12:58 | [0x7edb9472…e54c05](https://basescan.org/tx/0x7edb9472a183ac760f1ca19024342bebc7bf90bcae3c72a61f71ab24b7e54c05) | 69449761 | `a: bc_wmsyikva`, `w: bc_kxo8ybca`, `s: [bc_wmsyikva]` |

Three calls, 0.03 USDC in total, all with status success. The first was made on an earlier build of the endpoint; the other two on the build that reads the Builder Code from the environment.

`a` is the application's Builder Code, this project's. `w` is the facilitator's own code. `s` holds the service codes, here the demo agent's. Anyone can read them from the transaction with `parseBuilderCodeSuffixFromCalldata` from `@x402/extensions/builder-code`.

## Limits

- Official prices exist only for tokens with a NAV feed. For the rest GapRadar shows the on-chain change since Wall Street's last close.
- On a static host without the functions the official price is as fresh as the last build, and the page says when that snapshot was taken. The timestamp on each official price is always the issuer's own.
- Official-price history is not available from the public API, so the chart shows one official price (the latest) as a dashed line.
- Public rate limits apply. The table refreshes once a minute with a few batched price requests at a time. The paid endpoint builds one snapshot for about 20 seconds and shares it between callers.
- Nothing here is investment advice, or an offer to buy or sell a security. Tokenized stocks are issued by Coinbase and available only to eligible users outside the United States.
