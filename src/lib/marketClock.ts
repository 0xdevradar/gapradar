import type { Regime } from './types'

export interface MarketClock {
  regime: Regime
  label: string
  detail: string
}

const WEEKDAYS: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }
const PRE_OPEN = 4 * 60 // 4:00 AM ET
const REGULAR_OPEN = 9 * 60 + 30 // 9:30 AM ET
const REGULAR_CLOSE = 16 * 60 // 4:00 PM ET
const POST_CLOSE = 20 * 60 // 8:00 PM ET

const COPY: Record<Regime, { label: string; detail: string }> = {
  regular: {
    label: 'US market open',
    detail: 'Official prices are updating, so the gap should be small. A wide gap now means a thin or lagging pool.',
  },
  pre: {
    label: 'Pre-market',
    detail: 'On-chain prices are tracking pre-market sentiment ahead of the 9:30 AM ET open.',
  },
  post: {
    label: 'After hours',
    detail: 'On-chain prices keep moving after the 4:00 PM ET close while the official price waits for the next update.',
  },
  weekend: {
    label: 'Weekend',
    detail: 'Wall Street is closed and official prices are frozen at Friday\u2019s close. Tokenized stocks keep trading on Base, so the gaps below are the market\u2019s live guess for the next open.',
  },
  closed: {
    label: 'Overnight',
    detail: 'US equities are closed until pre-market opens at 4:00 AM ET. Tokenized stocks still trade on Base.',
  },
}

// US equity session by New York time. Holidays are not accounted for; the
// "official price age" column is the source of truth for a frozen feed.
export function usMarketClock(now: Date = new Date()): MarketClock {
  let weekday = now.getUTCDay()
  let minutes = now.getUTCHours() * 60 + now.getUTCMinutes()
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(now)
    weekday = 0
    minutes = 0
    for (const part of parts) {
      if (part.type === 'weekday') weekday = WEEKDAYS[part.value] ?? 0
      else if (part.type === 'hour') minutes += Number(part.value) * 60
      else if (part.type === 'minute') minutes += Number(part.value)
    }
  } catch {
    weekday = now.getUTCDay()
    minutes = now.getUTCHours() * 60 + now.getUTCMinutes()
  }

  let regime: Regime
  if (weekday === 0 || weekday === 6 || (weekday === 5 && minutes >= POST_CLOSE)) regime = 'weekend'
  else if (minutes < PRE_OPEN) regime = 'closed'
  else if (minutes < REGULAR_OPEN) regime = 'pre'
  else if (minutes < REGULAR_CLOSE) regime = 'regular'
  else if (minutes < POST_CLOSE) regime = 'post'
  else regime = 'closed'

  return { regime, ...COPY[regime] }
}

export function nextOpenLabel(regime: Regime): string | null {
  if (regime === 'weekend') return 'Next open: Monday 9:30 AM ET'
  if (regime === 'closed' || regime === 'pre') return 'Next open: 9:30 AM ET'
  if (regime === 'post') return 'Next open: tomorrow 9:30 AM ET'
  return null
}
