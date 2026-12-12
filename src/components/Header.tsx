import { formatUtcTime } from '../lib/format'
import type { DataPath } from '../lib/types'
import type { Theme } from '../hooks/useTheme'
import { ThemeSwitch } from './ThemeSwitch'
import { Icon } from './Icon'

export type CopyState = 'idle' | 'copied' | 'downloaded'

interface Props {
  stockCount: number
  fetchedAt: number | null
  loading: boolean
  dataPath: DataPath
  copyState: CopyState
  onRefresh: () => void
  onCopyJson: () => void
  theme: Theme
  onThemeChange: (theme: Theme) => void
}

export function Header({ stockCount, fetchedAt, loading, dataPath, copyState, onRefresh, onCopyJson, theme, onThemeChange }: Props) {
  const updated = fetchedAt === null ? 'not loaded yet' : `updated ${formatUtcTime(fetchedAt)}`
  const copyLabel = copyState === 'copied' ? 'Copied' : copyState === 'downloaded' ? 'Downloaded' : 'Copy JSON'
  return (
    <header className="header">
      <a className="header__brand" href="#top" aria-label="GapRadar home">
        <svg className="header__mark" viewBox="0 0 32 32" width="36" height="36" aria-hidden="true">
          <rect width="32" height="32" rx="3" fill="var(--brand-blue)" />
          <path
            d="M6 21l6-8 5 5 5-9 4 6"
            fill="none"
            stroke="var(--on-brand)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <div>
          <h1 className="header__title">GapRadar</h1>
          <p className="header__subtitle">TOKENIZED STOCKS ON BASE</p>
        </div>
      </a>
      <nav className="header__nav" aria-label="Main navigation">
        <a href="#markets">Radar <span className="nav-dot" /></a>
        <a href="#agents-title">For agents</a>
        <a href="#methodology">Methodology</a>
      </nav>
      <div className="header__actions">
        <span className="header__status" role="status" title={dataPath === 'proxy' ? 'Data loaded through the site proxy' : 'Data loaded directly'}>
          <span className={loading ? 'live-dot is-loading' : 'live-dot'} />
          {stockCount > 0 ? `${stockCount} stocks · ` : ''}
          {updated}
        </span>
        <ThemeSwitch theme={theme} onChange={onThemeChange} />
        <button type="button" className="button" onClick={onCopyJson} disabled={stockCount === 0}>
          <Icon name={copyState === 'idle' ? 'copy' : 'check'} />
          {copyLabel}
        </button>
        <button type="button" className="button button--primary" onClick={onRefresh} disabled={loading}>
          <Icon name="refresh" className={loading ? 'is-spinning' : ''} />
          {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>
    </header>
  )
}
