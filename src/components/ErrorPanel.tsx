import type { LoadError } from '../lib/types'

interface Props {
  error: LoadError
  compact: boolean
}

export function ErrorPanel({ error, compact }: Props) {
  return (
    <section className={compact ? 'alert alert--compact' : 'alert'} role="alert">
      <div className="alert__body">
        <strong className="alert__title">{error.title}</strong>
        <p className="alert__message">{error.message}</p>
        {!compact && <p className="alert__hint">{error.hint}</p>}
      </div>
      <details className="alert__details">
        <summary>Technical details</summary>
        <code>{error.detail}</code>
      </details>
    </section>
  )
}
