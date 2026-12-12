import { formatUtcTime } from '../lib/format'
import type { DataPath } from '../lib/types'

export type CopyState = 'idle' | 'copied' | 'downloaded'

interface Props {
  stockCount: number
  fetchedAt: number | null
  loading: boolean
  dataPath: DataPath
  copyState: CopyState
  onRefresh: () => void
  onCopyJson: () => void
}

export function Header({ stockCount, fetchedAt, loading, dataPath, copyState, onRefresh, onCopyJson }: Props) {
  const updated = fetchedAt === null ? 'not loaded yet' : `updated ${formatUtcTime(fetchedAt)}`
  const copyLabel = copyState === 'copied' ? 'Copied' : copyState === 'downloaded' ? 'Downloaded' : 'Copy JSON'
  return (
    <header className="header">
      <div className="header__brand">
        <svg className="header__mark" viewBox="0 0 32 32" width="36" height="36" aria-hidden="true">
          <rect width="32" height="32" rx="8" fill="#0000ff" />
          <path
            d="M6 21l6-8 5 5 5-9 4 6"
            fill="none"
            stroke="#ffffff"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <div>
          <h1 className="header__title">GapRadar</h1>
          <p className="header__subtitle">Tokenized stocks on Base, against the last official price</p>
        </div>
      </div>
      <div className="header__actions">
        <span className="header__status">
          {stockCount > 0 ? `${stockCount} stocks · ` : ''}
          {updated}
          {dataPath === 'proxy' ? ' · via proxy' : ''}
        </span>
        <button type="button" className="button" onClick={onCopyJson} disabled={stockCount === 0}>
          {copyLabel}
        </button>
        <button type="button" className="button button--primary" onClick={onRefresh} disabled={loading}>
          {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>
    </header>
  )
}
