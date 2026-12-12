import { formatUtcDayTime, formatUsd } from '../lib/format'
import type { Candle } from '../lib/types'

interface Props {
  candles: Candle[]
  officialPrice: number | null
}

const WIDTH = 640
const HEIGHT = 260
const PAD_LEFT = 12
const PAD_RIGHT = 92
const PAD_TOP = 20
const PAD_BOTTOM = 30

// A dependency-free SVG chart: hourly closes with the last official price as a
// dashed line, so the gap is something you can see and not only read.
export function PriceChart({ candles, officialPrice }: Props) {
  if (candles.length < 2) return null

  const plotWidth = WIDTH - PAD_LEFT - PAD_RIGHT
  const plotHeight = HEIGHT - PAD_TOP - PAD_BOTTOM
  const closes = candles.map((candle) => candle.close)
  let min = Math.min(...closes)
  let max = Math.max(...closes)
  const spread = max - min > 0 ? max - min : max > 0 ? max * 0.01 : 1
  min -= spread * 0.12
  max += spread * 0.12

  let officialLine: number | null = null
  let officialNote: string | null = null
  if (officialPrice !== null && officialPrice > 0) {
    if (officialPrice >= min && officialPrice <= max) officialLine = officialPrice
    else {
      officialLine = officialPrice < min ? min : max
      officialNote =
        officialPrice < min
          ? 'The official price is below the range of this chart.'
          : 'The official price is above the range of this chart.'
    }
  }

  const baseline = HEIGHT - PAD_BOTTOM
  const last = candles[candles.length - 1]
  const x = (index: number) => PAD_LEFT + (index / (candles.length - 1)) * plotWidth
  const y = (value: number) => PAD_TOP + (1 - (value - min) / (max - min)) * plotHeight
  const linePoints = candles.map((candle, index) => `${x(index).toFixed(1)},${y(candle.close).toFixed(1)}`).join(' ')
  const areaPoints = `${x(0).toFixed(1)},${baseline} ${linePoints} ${x(candles.length - 1).toFixed(1)},${baseline}`
  const officialY = officialLine === null ? null : y(officialLine)
  const lastX = x(candles.length - 1)
  const lastY = y(last.close)

  return (
    <figure className="chart">
      <svg
        className="chart__svg"
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label="Hourly on-chain price with the last official price"
      >
        <defs>
          <linearGradient id="gapradar-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--blue)" stopOpacity="0.16" />
            <stop offset="100%" stopColor="var(--blue)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((fraction) => {
          const gridY = PAD_TOP + plotHeight * fraction
          return <line key={fraction} x1={PAD_LEFT} x2={WIDTH - PAD_RIGHT} y1={gridY} y2={gridY} className="chart__grid" />
        })}
        <polygon points={areaPoints} fill="url(#gapradar-area)" />
        <polyline points={linePoints} className="chart__line" />
        {officialY !== null && (
          <g>
            <line x1={PAD_LEFT} x2={WIDTH - PAD_RIGHT} y1={officialY} y2={officialY} className="chart__official" />
            <text x={WIDTH - PAD_RIGHT + 10} y={officialY + 4} className="chart__label chart__label--official">
              {formatUsd(officialPrice)}
            </text>
          </g>
        )}
        <line x1={PAD_LEFT} x2={WIDTH - PAD_RIGHT} y1={baseline} y2={baseline} className="chart__axis" />
        <text x={PAD_LEFT} y={HEIGHT - 8} className="chart__label">
          {formatUtcDayTime(candles[0].time)}
        </text>
        <text x={WIDTH - PAD_RIGHT} y={HEIGHT - 8} textAnchor="end" className="chart__label">
          {formatUtcDayTime(last.time)}
        </text>
        <text x={WIDTH - PAD_RIGHT + 10} y={PAD_TOP + 4} className="chart__label">
          {formatUsd(max)}
        </text>
        <text x={WIDTH - PAD_RIGHT + 10} y={baseline} className="chart__label">
          {formatUsd(min)}
        </text>
        <circle cx={lastX} cy={lastY} r="4" className="chart__dot" />
        <text x={WIDTH - PAD_RIGHT + 10} y={lastY + 4} className="chart__label chart__label--price">
          {formatUsd(last.close)}
        </text>
      </svg>
      {officialNote !== null && <figcaption className="chart__note">{officialNote}</figcaption>}
    </figure>
  )
}
