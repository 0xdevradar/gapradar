import { useMemo, useState } from 'react'
import { formatAge, formatCompactUsd, formatPercent, formatUsd } from '../lib/format'
import type { RadarRow, RowStatus } from '../lib/types'
import { Icon } from './Icon'

type SortKey =
  | 'symbol'
  | 'price'
  | 'official'
  | 'gap'
  | 'age'
  | 'change1h'
  | 'change24h'
  | 'volume'
  | 'liquidity'
type SortDirection = 'asc' | 'desc'
type Filter = 'trading' | 'premium' | 'discount' | 'flat' | 'no-official' | 'all'

interface Column {
  key: SortKey
  label: string
  title: string
  className: string
}

interface Props {
  rows: RadarRow[]
  selectedAddress: string | null
  onSelect: (row: RadarRow) => void
}

const COLUMNS: Column[] = [
  { key: 'symbol', label: 'Stock', title: 'Tokenized stock', className: 'cell--stock' },
  {
    key: 'price',
    label: 'On-chain price',
    title: 'Live price on Base in USD, from the deepest pool',
    className: 'cell--number',
  },
  {
    key: 'official',
    label: 'Official price',
    title: 'Last published official price',
    className: 'cell--number cell--muted',
  },
  {
    key: 'gap',
    label: 'Gap',
    title: 'On-chain price against the last official price',
    className: 'cell--number',
  },
  {
    key: 'age',
    label: 'Price age',
    title: 'How old the last official price is',
    className: 'cell--number cell--muted cell--optional',
  },
  {
    key: 'change1h',
    label: '1h',
    title: 'On-chain price change over the last hour',
    className: 'cell--number cell--wide',
  },
  {
    key: 'change24h',
    label: '24h',
    title: 'On-chain price change over the last 24 hours',
    className: 'cell--number',
  },
  {
    key: 'volume',
    label: '24h volume',
    title: '24-hour volume of the deepest pool',
    className: 'cell--number cell--optional',
  },
  {
    key: 'liquidity',
    label: 'Liquidity',
    title: 'Liquidity of the deepest pool',
    className: 'cell--number cell--optional',
  },
]

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: 'trading', label: 'Trading' },
  { id: 'premium', label: 'Above official' },
  { id: 'discount', label: 'Below official' },
  { id: 'flat', label: 'In line' },
  { id: 'no-official', label: 'No official price' },
  { id: 'all', label: 'Everything' },
]

// Most listed tokens have no pool yet, so the table starts on the ones that trade.
function inFilter(row: RadarRow, filter: Filter): boolean {
  if (filter === 'all') return true
  if (filter === 'trading') return row.pair !== null
  if (filter === 'no-official') return row.pair !== null && row.status === 'no-nav'
  return row.status === filter
}

const STATUS_LABEL: Record<RowStatus, string> = {
  premium: 'Above official',
  discount: 'Below official',
  flat: 'In line',
  'no-pool': 'No pool',
  thin: 'Thin liquidity',
  'no-nav': 'No official price',
  paused: 'Transfers paused',
}

function metric(row: RadarRow, key: SortKey): number | null {
  switch (key) {
    case 'price':
      return row.priceUsd
    case 'official':
      return row.token.navPrice
    case 'gap':
      return row.gapPct === null ? null : Math.abs(row.gapPct)
    case 'age':
      return row.navAgeMs
    case 'change1h':
      return row.pair ? row.pair.change1hPct : null
    case 'change24h':
      return row.pair ? row.pair.change24hPct : null
    case 'volume':
      return row.pair ? row.pair.volume24hUsd : null
    case 'liquidity':
      return row.pair ? row.pair.liquidityUsd : null
    default:
      return null
  }
}

function tone(value: number | null): string {
  if (value === null || value === 0) return ''
  return value > 0 ? 'is-up' : 'is-down'
}

export function RadarTable({ rows, selectedAddress, onSelect }: Props) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('trading')
  const [sortKey, setSortKey] = useState<SortKey>('gap')
  const [direction, setDirection] = useState<SortDirection>('desc')

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    const filtered = rows.filter((row) => {
      if (!inFilter(row, filter)) return false
      if (needle === '') return true
      return row.token.symbol.toLowerCase().includes(needle) || row.token.name.toLowerCase().includes(needle)
    })
    // Rows without the sorted value always sink to the bottom.
    return [...filtered].sort((a, b) => {
      if (sortKey === 'symbol') {
        return direction === 'asc'
          ? a.token.symbol.localeCompare(b.token.symbol)
          : b.token.symbol.localeCompare(a.token.symbol)
      }
      const left = metric(a, sortKey)
      const right = metric(b, sortKey)
      if (left === null || right === null) {
        if (left === right) return a.token.symbol.localeCompare(b.token.symbol)
        return left === null ? 1 : -1
      }
      return direction === 'asc' ? left - right : right - left
    })
  }, [rows, query, filter, sortKey, direction])

  const notTrading = rows.filter((row) => row.pair === null).length

  function toggleSort(key: SortKey): void {
    if (key === sortKey) {
      setDirection((current) => (current === 'asc' ? 'desc' : 'asc'))
      return
    }
    setSortKey(key)
    setDirection(key === 'symbol' || key === 'age' ? 'asc' : 'desc')
  }

  return (
    <section className="table-block" id="markets" aria-label="All tokenized stocks">
      <div className="table-block__heading"><div><span className="eyebrow">THE MARKET, SIDE BY SIDE</span><h2>Stock radar <span className="table-block__total">{rows.filter((row) => row.pair !== null).length}</span></h2></div><span className="table-block__live"><span className="live-dot" /> Updates every 60s</span></div>
      <div className="table-block__bar">
        <div className="search-field"><Icon name="search" />
        <input
          type="search"
          className="table-block__search"
          placeholder="Search a stock"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="Search a stock"
        />
        </div>
        <div className="filters" role="group" aria-label="Filter stocks">
          {FILTERS.map((option) => {
            const count = rows.filter((row) => inFilter(row, option.id)).length
            return (
              <button
                key={option.id}
                type="button"
                className={filter === option.id ? 'filter is-active' : 'filter'}
                aria-pressed={filter === option.id}
                onClick={() => setFilter(option.id)}
              >
                {option.label}
                <span className="filter__count">{count}</span>
              </button>
            )
          })}
        </div>
      </div>

      <div className="table-scroll">
        <table className="table">
          <thead>
            <tr>
              {COLUMNS.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  className={column.className}
                  title={column.title}
                  aria-sort={sortKey === column.key ? (direction === 'asc' ? 'ascending' : 'descending') : 'none'}
                >
                  <button type="button" className="table__sort" onClick={() => toggleSort(column.key)}>
                    {column.label}
                    <span
                      className={sortKey === column.key ? 'table__arrow is-active' : 'table__arrow'}
                      aria-hidden="true"
                    >
                      {sortKey === column.key && direction === 'asc' ? '▲' : '▼'}
                    </span>
                  </button>
                </th>
              ))}
              <th scope="col" className="cell--status">
                Status
              </th>
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => {
              const isActive = row.token.address === selectedAddress
              return (
                <tr
                  key={row.token.address}
                  tabIndex={0}
                  className={isActive ? 'table__row is-active' : 'table__row'}
                  onClick={() => onSelect(row)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      onSelect(row)
                    }
                  }}
                >
                  <td className="cell cell--stock">
                    <span className="stock"><span className="stock__avatar" aria-hidden="true">{row.token.symbol.replace(/c$/, '').slice(0, 2)}</span><span className="stock__identity"><span className="stock__symbol">{row.token.symbol}</span><span className="stock__name">{row.token.name}</span></span></span>
                  </td>
                  <td className="cell cell--number cell--strong">{formatUsd(row.priceUsd)}</td>
                  <td className="cell cell--number cell--muted">{formatUsd(row.token.navPrice)}</td>
                  <td className={`cell cell--number cell--strong ${tone(row.gapPct)}`}>{formatPercent(row.gapPct)}</td>
                  <td className="cell cell--number cell--muted cell--optional">{formatAge(row.navAgeMs)}</td>
                  <td className={`cell cell--number cell--wide ${tone(row.pair ? row.pair.change1hPct : null)}`}>
                    {formatPercent(row.pair ? row.pair.change1hPct : null)}
                  </td>
                  <td className={`cell cell--number ${tone(row.pair ? row.pair.change24hPct : null)}`}>
                    {formatPercent(row.pair ? row.pair.change24hPct : null)}
                  </td>
                  <td className="cell cell--number cell--optional">
                    {formatCompactUsd(row.pair ? row.pair.volume24hUsd : null)}
                  </td>
                  <td className="cell cell--number cell--optional">
                    {formatCompactUsd(row.pair ? row.pair.liquidityUsd : null)}
                  </td>
                  <td className="cell cell--status">
                    <span className={`status status--${row.status}`}>{STATUS_LABEL[row.status]}</span>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {visible.length === 0 && <p className="table-block__empty">No stock matches this search.</p>}
      </div>
      <p className="table-block__caption" aria-live="polite">
        Showing {visible.length} of {rows.filter((row) => inFilter(row, filter)).length} stocks. Select a row for the
        chart and details.
        {filter !== 'all' && notTrading > 0 && ` ${notTrading} more tokens are listed but have no pool yet.`}
      </p>
    </section>
  )
}
