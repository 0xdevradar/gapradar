import { nextOpenLabel } from '../lib/marketClock'
import type { MarketClock } from '../lib/marketClock'
import { formatAge } from '../lib/format'

interface Props {
  clock: MarketClock
  medianNavAgeMs: number | null
}

export function RegimeBanner({ clock, medianNavAgeMs }: Props) {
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
        {nextOpen && <span className="banner__fact">{nextOpen}</span>}
      </div>
    </section>
  )
}
