import type { RadarRow } from '../lib/types'
import { formatCompactUsd, formatPercent } from '../lib/format'
import { Icon } from './Icon'
import type { IconName } from './Icon'

interface Props {
  rows: RadarRow[]
  onSelect: (row: RadarRow) => void
}

function tone(value: number | null): string {
  if (value === null || value === 0) return ''
  return value > 0 ? 'is-up' : 'is-down'
}

function byGapDescending(a: RadarRow, b: RadarRow): number {
  return (b.gapPct ?? 0) - (a.gapPct ?? 0)
}

function byLiquidityDescending(a: RadarRow, b: RadarRow): number {
  return (b.pair ? b.pair.liquidityUsd ?? 0 : 0) - (a.pair ? a.pair.liquidityUsd ?? 0 : 0)
}

export function TopGaps({ rows, onSelect }: Props) {
  // A thin pool prints a wide gap that says more about slippage than sentiment.
  const trusted = rows.filter((row) => row.gapPct !== null && row.status !== 'thin')
  if (trusted.length === 0) return null

  const cards = [
    {
      key: 'highest',
      title: 'Priced highest vs official',
      note: 'The market expects these to open higher',
      items: [...trusted].sort(byGapDescending).slice(0, 3),
      value: (row: RadarRow) => formatPercent(row.gapPct),
      tone: (row: RadarRow) => tone(row.gapPct),
    },
    {
      key: 'lowest',
      title: 'Priced lowest vs official',
      note: 'The market expects these to open lower',
      items: [...trusted].sort(byGapDescending).reverse().slice(0, 3),
      value: (row: RadarRow) => formatPercent(row.gapPct),
      tone: (row: RadarRow) => tone(row.gapPct),
    },
    {
      key: 'liquid',
      title: 'Deepest on-chain liquidity',
      note: 'Where size moves the price least',
      items: rows.filter((row) => row.pair !== null).sort(byLiquidityDescending).slice(0, 3),
      value: (row: RadarRow) => formatCompactUsd(row.pair ? row.pair.liquidityUsd : null),
      tone: () => '',
    },
  ]

  return (
    <section className="gaps" aria-label="Highlights">
      {cards.map((card) => (
        <article key={card.key} className={`gaps__card gaps__card--${card.key}`}>
          <div className="gaps__head"><h2 className="gaps__title">{card.title}</h2><span className="gaps__icon"><Icon name={({ highest: 'up', lowest: 'down', liquid: 'layers' } as Record<string, IconName>)[card.key]} /></span></div>
          <p className="gaps__note">{card.note}</p>
          <ul className="gaps__list">
            {card.items.map((row, index) => (
              <li key={row.token.address}>
                <button type="button" className="gaps__item" onClick={() => onSelect(row)}>
                  <span className="gaps__stock"><span className="gaps__rank">0{index + 1}</span><span className="gaps__symbol">{row.token.symbol}</span></span>
                  <span className={`gaps__value ${card.tone(row)}`}>{card.value(row)}</span>
                </button>
              </li>
            ))}
          </ul>
        </article>
      ))}
    </section>
  )
}
