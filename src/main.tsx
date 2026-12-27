import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './i18n'
import './index.css'
import { App } from './app/App'
import { DataProvider } from './data/store'
import { AuthProvider } from './lib/AuthProvider'
import { registerServiceWorker } from './lib/pwa'
import { applyTheme, storedTheme } from './lib/theme'

applyTheme(storedTheme())
registerServiceWorker()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <DataProvider>
        <App />
      </DataProvider>
    </AuthProvider>
  </StrictMode>,
)
