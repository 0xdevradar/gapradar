import { useEffect, useState } from 'react'
import { findPoolAddress, loadCandles } from '../lib/geckoterminal'
import type { Candle, RadarRow } from '../lib/types'

export interface CandleState {
  candles: Candle[]
  loading: boolean
  error: string | null
}

const IDLE: CandleState = { candles: [], loading: false, error: null }

// Loads hourly candles for the selected token. Usually one request per
// selection, so the chart source's public rate limit is never in play.
export function useCandles(row: RadarRow | null): CandleState {
  const [state, setState] = useState<CandleState>(IDLE)
  const tokenAddress = row ? row.token.address : null
  const pairPool = row && row.pair && row.pair.pairAddress !== '' ? row.pair.pairAddress : null

  useEffect(() => {
    if (tokenAddress === null) {
      setState(IDLE)
      return
    }

    // The address as it is after the check above. The function below is a
    // declaration, which TypeScript does not let carry the narrowing along.
    const address: string = tokenAddress

    let cancelled = false
    setState({ candles: [], loading: true, error: null })

    async function run(): Promise<void> {
      try {
        // The deepest pool known to the price feed is normally indexed by the
        // chart feed under the same address; otherwise look the token up.
        let candles: Candle[] = []
        if (pairPool !== null) {
          try {
            candles = await loadCandles(pairPool)
          } catch {
            candles = []
          }
        }
        if (candles.length < 2) {
          const pool = await findPoolAddress(address)
          if (pool !== null) candles = await loadCandles(pool)
        }
        if (cancelled) return
        setState({
          candles,
          loading: false,
          error: candles.length < 2 ? 'The price feed has no candles for this token yet.' : null,
        })
      } catch (cause) {
        if (cancelled) return
        setState({ candles: [], loading: false, error: cause instanceof Error ? cause.message : String(cause) })
      }
    }

    void run()
    return () => {
      cancelled = true
    }
  }, [tokenAddress, pairPool])

  return state
}
