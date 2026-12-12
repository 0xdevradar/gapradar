import { useEffect, useState } from 'react'
import { findPoolAddress, loadCandles } from '../lib/geckoterminal'
import type { Candle, RadarRow } from '../lib/types'

export interface CandleState {
  candles: Candle[]
  loading: boolean
  error: string | null
}

// Loads hourly candles for the selected token. One request per selection, so
// the chart source's public rate limit is never in play.
export function useCandles(row: RadarRow | null): CandleState {
  const [state, setState] = useState<CandleState>({ candles: [], loading: false, error: null })
  const tokenAddress = row ? row.token.address : null
  const fallbackPool = row && row.pair && row.pair.pairAddress !== '' ? row.pair.pairAddress : null

  useEffect(() => {
    if (tokenAddress === null) {
      setState({ candles: [], loading: false, error: null })
      return
    }

    let cancelled = false
    setState({ candles: [], loading: true, error: null })

    async function run(): Promise<void> {
      try {
        let pool = fallbackPool
        try {
          pool = (await findPoolAddress(tokenAddress)) ?? fallbackPool
        } catch {
          pool = fallbackPool
        }
        if (pool === null) throw new Error('No on-chain pool is indexed for this token yet.')
        const candles = await loadCandles(pool)
        if (cancelled) return
        setState({
          candles,
          loading: false,
          error: candles.length < 2 ? 'The price feed has no candles for this pool yet.' : null,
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
  }, [tokenAddress, fallbackPool])

  return state
}
