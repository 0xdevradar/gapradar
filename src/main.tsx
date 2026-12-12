import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'

// Which commit this bundle was built from, for checks of the live site.
document.documentElement.dataset.build = __BUILD_ID__

const container = document.getElementById('root')
if (container === null) throw new Error('Root element not found')
createRoot(container).render(<App />)
