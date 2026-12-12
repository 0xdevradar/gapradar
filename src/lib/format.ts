const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const compactUsd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  maximumFractionDigits: 1,
})
const utcTime = new Intl.DateTimeFormat('en-US', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' })
const utcDayTime = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'UTC',
})

const MISSING = '—'

export function formatUsd(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return MISSING
  if (value < 0.01) return `$${value.toFixed(6)}`
  if (value < 1) return `$${value.toFixed(4)}`
  return usd.format(value)
}

export function formatCompactUsd(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return MISSING
  if (value < 1000) return usd.format(value)
  return compactUsd.format(value)
}

export function formatPercent(value: number | null, digits: number = 2): string {
  if (value === null || !Number.isFinite(value)) return MISSING
  const magnitude = `${Math.abs(value).toFixed(digits)}%`
  if (value > 0) return `+${magnitude}`
  if (value < 0) return `−${magnitude}`
  return magnitude
}

export function formatAge(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms) || ms < 0) return MISSING
  const minutes = ms / 60000
  if (minutes < 1) return '<1m'
  if (minutes < 90) return `${Math.round(minutes)}m`
  const hours = minutes / 60
  if (hours < 48) return `${hours.toFixed(1)}h`
  return `${(hours / 24).toFixed(1)}d`
}

export function formatUtcTime(ms: number): string {
  return Number.isFinite(ms) ? `${utcTime.format(new Date(ms))} UTC` : MISSING
}

export function formatUtcDayTime(ms: number): string {
  return Number.isFinite(ms) ? `${utcDayTime.format(new Date(ms))} UTC` : MISSING
}

export function formatMultiplier(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return MISSING
  // Published as a fixed-point WAD (1e18) in some responses.
  const multiplier = value > 1e9 ? value / 1e18 : value
  return `${Number(multiplier.toFixed(6))}`
}
