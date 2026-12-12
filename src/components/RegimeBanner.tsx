import { formatAge, formatUtcTime } from '../lib/format'
import { nextOpenLabel } from '../lib/marketClock'
import type { MarketClock } from '../lib/marketClock'
import type { OfficialPriceSource } from '../lib/types'

interface Props {
  clock: MarketClock
  medianNavAgeMs: number | null
  officialSource: OfficialPriceSource
  snapshotAt: number | null
}

export function RegimeBanner({ clock, medianNavAgeMs, officialSource, snapshotAt }: Props) {
  const nextOpen = nextOpenLabel(clock.regime)
  return (
    <section className={`banner banner--${clock.regime}`} role="status">
      <div className="banner__text">
        <strong className="banner__label">{clock.label}</strong>
        <span className="banner__detail">{clock.detail}</span>
      </div>
      <div className="banner__facts">
        {medianNavAgeMs !== null && (
          <span className="banner__fact">
            Official prices are <strong>{formatAge(medianNavAgeMs)}</strong> old
          </span>
        )}
        {officialSource === 'snapshot' && snapshotAt !== null && (
          <span className="banner__fact">Official prices read from a snapshot taken at {formatUtcTime(snapshotAt)}</span>
        )}
        {nextOpen && <span className="banner__fact">{nextOpen}</span>}
      </div>
    </section>
  )
}
