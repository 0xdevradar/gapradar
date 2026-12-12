import type { Theme } from '../hooks/useTheme'
import { Icon } from './Icon'
import type { IconName } from './Icon'

const options: { value: Theme; label: string; icon: IconName }[] = [
  { value: 'light', label: 'Light theme', icon: 'sun' },
  { value: 'dark', label: 'Dark theme', icon: 'moon' },
  { value: 'system', label: 'System theme', icon: 'monitor' },
]

export function ThemeSwitch({ theme, onChange }: { theme: Theme; onChange: (theme: Theme) => void }) {
  return (
    <div className="theme-switch" role="group" aria-label="Appearance">
      {options.map((option) => (
        <button key={option.value} type="button" aria-label={option.label} aria-pressed={theme === option.value} title={option.label} onClick={() => onChange(option.value)}>
          <Icon name={option.icon} />
        </button>
      ))}
    </div>
  )
}