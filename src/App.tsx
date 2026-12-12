import { useCallback, useEffect, useState } from 'react'
import { AgentBlock } from './components/AgentBlock'
import { ErrorPanel } from './components/ErrorPanel'
import { Header } from './components/Header'
import type { CopyState } from './components/Header'
import { RadarTable } from './components/RadarTable'
import { RegimeBanner } from './components/RegimeBanner'
import { TokenDrawer } from './components/TokenDrawer'
import { TopGaps } from './components/TopGaps'
import { MarketOverview } from './components/MarketOverview'
import { useTheme } from './hooks/useTheme'
import { useRadar } from './hooks/useRadar'
import { usMarketClock } from './lib/marketClock'
import type { MarketClock } from './lib/marketClock'
import { medianNavAgeMs, toAgentJson } from './lib/radar'
import type { RadarRow } from './lib/types'

const REFRESH_MS = 60000

function useClock(): MarketClock {
  const [clock, setClock] = useState<MarketClock>(() => usMarketClock())
  useEffect(() => {
    const update = () => setClock(usMarketClock())
    const interval = window.setInterval(update, 30000)
    return () => window.clearInterval(interval)
  }, [])
  return clock
}

// Used only when the clipboard is unavailable.
function downloadJson(text: string): void {
  const blob = new Blob([text], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = 'gapradar-snapshot.json'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

export default function App() {
  const { theme, chooseTheme } = useTheme()
  const clock = useClock()
  const { snapshot, error, loading, refresh } = useRadar(REFRESH_MS)
  const [selection, setSelection] = useState<RadarRow | null>(null)
  const [copyState, setCopyState] = useState<CopyState>('idle')

  const rows = snapshot ? snapshot.rows : []
  // Keep the open token in step with every refresh.
  const selected = selection ? (rows.find((row) => row.token.address === selection.token.address) ?? selection) : null
  const tradingCount = rows.filter((row) => row.pair !== null).length

  useEffect(() => {
    if (selection === null) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelection(null)
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [selection])

  const closeDrawer = useCallback(() => {
    setSelection(null)
  }, [])

  const copyJson = useCallback(async () => {
    if (rows.length === 0) return
    const text = toAgentJson(rows, clock.regime, snapshot ? snapshot.fetchedAt : Date.now())
    try {
      await navigator.clipboard.writeText(text)
      setCopyState('copied')
    } catch {
      downloadJson(text)
      setCopyState('downloaded')
    }
    window.setTimeout(() => setCopyState('idle'), 2000)
  }, [rows, clock.regime, snapshot])

  if (snapshot === null) {
    return (
      <main className="page" id="top">
        <Header stockCount={0} fetchedAt={null} loading={loading} dataPath="direct" copyState={copyState} onRefresh={refresh} onCopyJson={() => void copyJson()} theme={theme} onThemeChange={chooseTheme} />
        {error ? (
          <ErrorPanel error={error} compact={false} />
        ) : (
          <section className="loading" role="status">
            <span className="loading__spinner" aria-hidden="true" />
            Loading every tokenized stock on Base…
          </section>
        )}
      </main>
    )
  }

  return (
    <main className="page" id="top">
      <a className="skip-link" href="#markets">Skip to market data</a>
      <Header
        stockCount={tradingCount}
        fetchedAt={snapshot.fetchedAt}
        loading={loading}
        dataPath={snapshot.dataPath}
        copyState={copyState}
        onRefresh={refresh}
        onCopyJson={() => void copyJson()}
        theme={theme}
        onThemeChange={chooseTheme}
      />

      <MarketOverview rows={rows} />

      <RegimeBanner
        clock={clock}
        medianNavAgeMs={medianNavAgeMs(rows)}
        officialSource={snapshot.officialSource}
        snapshotAt={snapshot.snapshotAt}
      />

      {error && <ErrorPanel error={error} compact />}

      {snapshot.warnings.length > 0 && (
        <section className="notice" role="status">
          {snapshot.warnings.map((warning, index) => (
            <div key={`${index}-${warning}`} className="notice__row">
              <span>{warning}</span>
            </div>
          ))}
          <button type="button" className="notice__retry" onClick={refresh}>
            Try again
          </button>
        </section>
      )}

      <TopGaps rows={rows} onSelect={setSelection} />

      <RadarTable rows={rows} selectedAddress={selected ? selected.token.address : null} onSelect={setSelection} />

      <TokenDrawer row={selected} onClose={closeDrawer} />

      <AgentBlock />

      <footer className="footer" id="methodology">
        <div className="section-heading"><span className="eyebrow">UNDERSTAND THE NUMBERS</span><h2>Clarity, before everything.</h2></div>
        <div className="footer__grid">
          <div>
            <h2 className="footer__title">How to read this</h2>
            <ul className="footer__list">
              <li>
                <strong>On-chain price.</strong> What the deepest Base pool trades the token for, around the clock.
              </li>
              <li>
                <strong>Official price.</strong> The issuer&rsquo;s last published reference value, updated only while
                US markets are open.
              </li>
              <li>
                <strong>Gap.</strong> The difference between the two. While Wall Street is closed, it is the
                market&rsquo;s live guess for the next open.
              </li>
            </ul>
          </div>
          <div>
            <h2 className="footer__title">Data sources</h2>
            <ul className="footer__list">
              <li>Token list, contracts and official prices: Coinbase Tokenized Stocks API</li>
              <li>On-chain prices, volume and liquidity: DexScreener</li>
              <li>Hourly candles: GeckoTerminal</li>
            </ul>
          </div>
          <p className="footer__disclaimer">
            Informational only, not investment advice. Nothing here is an offer to buy or sell a security. Tokenized
            stocks are issued by Coinbase and available only to eligible users outside the United States.
          </p>
        </div>
        <div className="footer__bottom"><span>GapRadar <span className="footer__separator">/</span> Built on <span className="base-square" /> Base</span><span>Independent market information. Free for people.</span></div>
      </footer>
    </main>
  )
}
