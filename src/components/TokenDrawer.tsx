import { useMemo, useState } from 'react'
import { useCandles } from '../hooks/useCandles'
import { formatAge, formatCompactUsd, formatMultiplier, formatPercent, formatUtcDayTime, formatUsd } from '../lib/format'
import { changeSince, ema, rsi, trailing24h } from '../lib/indicators'
import { lastRegularClose } from '../lib/marketClock'
import { transfersPaused } from '../lib/radar'
import type { RadarRow } from '../lib/types'
import { PriceChart } from './PriceChart'

interface Props {
  row: RadarRow | null
  onClose: () => void
}

interface Stat {
  label: string
  value: string
  tone?: string
}

function gapTone(gap: number | null): string | undefined {
  if (gap === null || gap === 0) return undefined
  return gap > 0 ? 'is-up' : 'is-down'
}

function shortAddress(address: string): string {
  return `${address.slice(0, 8)}…${address.slice(-6)}`
}

export function TokenDrawer({ row, onClose }: Props) {
  const { candles, loading: chartLoading, error: chartError } = useCandles(row)
  const [addressCopied, setAddressCopied] = useState(false)

  const closeTime = useMemo(() => lastRegularClose(), [])
  const derived = useMemo(() => {
    const closes = candles.map((candle) => candle.close)
    const fast = ema(closes, 20)
    const slow = ema(closes, 50)
    return {
      rsi: rsi(closes),
      rising: fast !== null && slow !== null ? fast >= slow : null,
      rolling: trailing24h(candles),
      // Works for every trading token, including those with no official price.
      sinceClose: changeSince(candles, closeTime),
    }
  }, [candles, closeTime])

  if (row === null) return null

  const { token, pair } = row
  const explorerUrl = `https://basescan.org/token/${token.address}`
  const routinePauses = token.pausedFeatures.filter((feature) => !feature.toLowerCase().includes('transfer'))

  const stats: Stat[] = [
    { label: 'On-chain price', value: formatUsd(row.priceUsd) },
    { label: 'Last official price', value: formatUsd(token.navPrice) },
    { label: 'Gap', value: formatPercent(row.gapPct), tone: gapTone(row.gapPct) },
    { label: 'Official price age', value: formatAge(row.navAgeMs) },
    {
      label: 'Official price updated',
      value: token.navUpdatedAt === null ? '—' : formatUtcDayTime(token.navUpdatedAt),
    },
    {
      label: `Since Wall Street closed (${formatUtcDayTime(closeTime)})`,
      value: formatPercent(derived.sinceClose),
      tone: gapTone(derived.sinceClose),
    },
    { label: 'RSI (14, hourly)', value: derived.rsi === null ? '—' : derived.rsi.toFixed(1) },
    {
      label: 'Hourly trend',
      value: derived.rising === null ? '—' : derived.rising ? 'Up, EMA20 above EMA50' : 'Down, EMA20 below EMA50',
    },
    {
      label: '24h high / low (on-chain)',
      value:
        derived.rolling.high === null || derived.rolling.low === null
          ? '—'
          : `${formatUsd(derived.rolling.high)} / ${formatUsd(derived.rolling.low)}`,
    },
    { label: '24h volume', value: formatCompactUsd(pair ? pair.volume24hUsd : null) },
    { label: 'Pool liquidity', value: formatCompactUsd(pair ? pair.liquidityUsd : null) },
    {
      label: 'Deepest pool',
      value: pair === null ? 'No pool found' : `${pair.dexId} · ${pair.pairAddress === '' ? '—' : shortAddress(pair.pairAddress)}`,
    },
    { label: 'Token units per share', value: formatMultiplier(token.multiplier) },
  ]

  async function copyAddress(): Promise<void> {
    try {
      await navigator.clipboard.writeText(token.address)
      setAddressCopied(true)
    } catch {
      // Clipboard unavailable: the address stays visible to select by hand.
    }
    window.setTimeout(() => setAddressCopied(false), 1600)
  }

  return (
    <aside className="drawer" role="dialog" aria-modal="true" aria-label={`${token.symbol} details`}>
      <button type="button" className="drawer__backdrop" aria-label="Close details" onClick={onClose} />
      <div className="drawer__panel">
        <header className="drawer__head">
          <div>
            <h2 className="drawer__title">{token.symbol}</h2>
            <p className="drawer__subtitle">{token.name}</p>
          </div>
          <button type="button" className="drawer__close" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </header>

        <div className="drawer__body">
          <div className="drawer__chart">
            {chartLoading && <p className="drawer__hint">Loading hourly candles…</p>}
            {!chartLoading && chartError !== null && <p className="drawer__hint">{chartError}</p>}
            {!chartLoading && chartError === null && <PriceChart candles={candles} officialPrice={token.navPrice} />}
            <ul className="legend">
              <li className="legend__item">
                <span className="legend__line" aria-hidden="true" />
                On-chain price, hourly
              </li>
              <li className="legend__item">
                <span className="legend__official" aria-hidden="true" />
                Last official price
              </li>
            </ul>
          </div>

          <dl className="stats">
            {stats.map((stat) => (
              <div key={stat.label} className="stats__row">
                <dt className="stats__label">{stat.label}</dt>
                <dd className={stat.tone === undefined ? 'stats__value' : `stats__value ${stat.tone}`}>{stat.value}</dd>
              </div>
            ))}
          </dl>

          <div className="drawer__links">
            <code className="drawer__address">{token.address}</code>
            <div className="drawer__link-row">
              <button type="button" className="button button--small" onClick={() => void copyAddress()}>
                {addressCopied ? 'Copied' : 'Copy address'}
              </button>
              <a className="button button--small" href={explorerUrl} target="_blank" rel="noreferrer noopener">
                Basescan
              </a>
              {pair !== null && pair.url !== '' && (
                <a className="button button--small" href={pair.url} target="_blank" rel="noreferrer noopener">
                  Pool on Dexscreener
                </a>
              )}
            </div>
          </div>

          {transfersPaused(token) && (
            <p className="drawer__warning">The issuer has paused transfers of this token.</p>
          )}
          {!transfersPaused(token) && routinePauses.length > 0 && (
            <p className="drawer__hint">
              The issuer has some token functions paused right now. Pauses on creating or redeeming tokens are
              routine outside market hours and do not block on-chain trading.
            </p>
          )}
          <p className="drawer__disclaimer">
            Informational only, not investment advice. Tokenized stocks are offered only to eligible users outside
            the United States.
          </p>
        </div>
      </div>
    </aside>
  )
}
