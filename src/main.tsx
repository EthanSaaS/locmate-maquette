import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, MemoryRouter, useNavigate } from 'react-router-dom'
import './index.css'
import App from './App'
import { useStore } from './store/store'

/**
 * Mode vidéo (?video=1&route=/…) : la maquette est pilotée par le film de présentation.
 * Connexion directe, store et navigation exposés au réalisateur. Sans effet en usage normal.
 */
const vp = new URLSearchParams(location.search)
const VIDEO = vp.has('video')
if (VIDEO) {
  const w = window as unknown as Record<string, unknown>
  w.__VIDEO__ = true
  w.__store = useStore
  useStore.getState().login()
}
function VideoBridge() {
  ;(window as unknown as Record<string, unknown>).__nav = useNavigate()
  return null
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {VIDEO ? (
      <MemoryRouter initialEntries={[vp.get('route') ?? '/']}>
        <VideoBridge />
        <App />
      </MemoryRouter>
    ) : import.meta.env.VITE_ARTIFACT ? (
      <MemoryRouter>
        <App />
      </MemoryRouter>
    ) : (
      <HashRouter>
        <App />
      </HashRouter>
    )}
  </StrictMode>,
)
