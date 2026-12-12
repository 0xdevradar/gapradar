import type { CSSProperties } from 'react'

export type IconName = 'sun' | 'moon' | 'monitor' | 'refresh' | 'copy' | 'arrow' | 'search' | 'up' | 'down' | 'layers' | 'code' | 'check'

const paths: Record<IconName, string> = {
  sun: 'M12 3v1m0 16v1M3 12h1m16 0h1M5.6 5.6l.7.7m11.4 11.4.7.7m0-12.8-.7.7M6.3 17.7l-.7.7M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  moon: 'M20.3 14.1A8.5 8.5 0 0 1 9.9 3.7a8.5 8.5 0 1 0 10.4 10.4Z',
  monitor: 'M4 4h16v12H4V4Zm8 12v4m-4 0h8',
  refresh: 'M20 7v5h-5M4 17v-5h5M5.6 7a7.5 7.5 0 0 1 12.3-1L20 9M4 15l2.1 3A7.5 7.5 0 0 0 18.4 17',
  copy: 'M9 9h11v11H9V9ZM5 15H3V3h12v2',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  search: 'm16 16 4 4M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z',
  up: 'm5 15 6-6 4 4 5-8m-5 0h5v5',
  down: 'm5 9 6 6 4-4 5 8m-5 0h5v-5',
  layers: 'm12 3 10 5-10 5L2 8l10-5ZM2 12l10 5 10-5M2 16l10 5 10-5',
  code: 'm8 6-6 6 6 6m8-12 6 6-6 6m-3-15-2 18',
  check: 'm5 12 4 4L19 6',
}

export function Icon({ name, className = '', style }: { name: IconName; className?: string; style?: CSSProperties }) {
  return (
    <svg className={`icon ${className}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={style}>
      <path d={paths[name]} />
    </svg>
  )
}