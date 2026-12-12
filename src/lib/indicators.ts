import type { Candle } from './types'

// Wilder's relative strength index, over the last `period` changes.
export function rsi(closes: number[], period: number = 14): number | null {
  if (period <= 0 || closes.length < period + 1) return null
  let averageGain = 0
  let averageLoss = 0
  for (let index = 1; index <= period; index += 1) {
    const change = closes[index] - closes[index - 1]
    if (change >= 0) averageGain += change
    else averageLoss -= change
  }
  averageGain /= period
  averageLoss /= period
  for (let index = period + 1; index < closes.length; index += 1) {
    const change = closes[index] - closes[index - 1]
    averageGain = (averageGain * (period - 1) + Math.max(change, 0)) / period
    averageLoss = (averageLoss * (period - 1) + Math.max(-change, 0)) / period
  }
  if (averageLoss === 0) return averageGain === 0 ? 50 : 100
  const relativeStrength = averageGain / averageLoss
  return 100 - 100 / (1 + relativeStrength)
}

// Exponential moving average, seeded with the simple average of the first values.
export function ema(values: number[], period: number): number | null {
  if (period <= 0 || values.length < period) return null
  const factor = 2 / (period + 1)
  let current = 0
  for (let index = 0; index < period; index += 1) current += values[index]
  current /= period
  for (let index = period; index < values.length; index += 1) {
    current = values[index] * factor + current * (1 - factor)
  }
  return current
}

export interface RollingStats {
  high: number | null
  low: number | null
  changePct: number | null
}

// High, low and change over the trailing 24 hourly candles.
export function trailing24h(candles: Candle[]): RollingStats {
  if (candles.length === 0) return { high: null, low: null, changePct: null }
  const recent = candles.slice(-24)
  const high = Math.max(...recent.map((candle) => candle.high))
  const low = Math.min(...recent.map((candle) => candle.low))
  const first = recent[0].open
  const last = candles[candles.length - 1].close
  return {
    high,
    low,
    changePct: first > 0 ? ((last - first) / first) * 100 : null,
  }
}
