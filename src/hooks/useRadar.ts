import { useCallback, useEffect, useRef, useState } from 'react'
import { describeError } from '../lib/fetcher'
import { loadRadar } from '../lib/radar'
import type { LoadError, RadarSnapshot } from '../lib/types'

export interface RadarState {
  snapshot: RadarSnapshot | null
  error: LoadError | null
  loading: boolean
  refresh: () => void
}

export function useRadar(refreshMs: number): RadarState {
  const [snapshot, setSnapshot] = useState<RadarSnapshot | null>(null)
  const [error, setError] = useState<LoadError | null>(null)
  const [loading, setLoading] = useState(true)
  const [tick, setTick] = useState(0)
  const latestRequest = useRef(0)
  const hasSnapshot = useRef(false)

  const refresh = useCallback(() => {
    setTick((value) => value + 1)
  }, [])

  useEffect(() => {
    const requestId = latestRequest.current + 1
    latestRequest.current = requestId
    setLoading(true)
    loadRadar()
      .then((next) => {
        if (latestRequest.current !== requestId) return
        hasSnapshot.current = true
        setSnapshot(next)
        setError(null)
      })
      .catch((cause: unknown) => {
        if (latestRequest.current !== requestId) return
        setError(
          describeError(cause, {
            title: 'Could not load the radar',
            hint: hasSnapshot.current
              ? 'Showing the last successful snapshot.'
              : 'Check the connection. On a host without the bundled proxy route, the data sources must allow browser requests.',
          }),
        )
      })
      .finally(() => {
        if (latestRequest.current === requestId) setLoading(false)
      })
  }, [tick])

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') refresh()
    }, refreshMs)
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [refreshMs, refresh])

  return { snapshot, error, loading, refresh }
}
