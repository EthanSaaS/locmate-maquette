import { createRoot } from 'react-dom/client'
import '../index.css'
import Film from './Film'
import { H, W } from './lib'

/** Aperçu : le film est mis à l'échelle de la fenêtre. Rendu (?render) : 1920 × 1080 exact. */
const render = new URLSearchParams(location.search).has('render')
const fit = () => Math.min(window.innerWidth / W, window.innerHeight / H)
function Stage() {
  const s = render ? 1 : fit()
  return (
    <div style={{ width: W, height: H, transform: `scale(${s})`, transformOrigin: '0 0', position: 'absolute', left: render ? 0 : (window.innerWidth - W * s) / 2, top: render ? 0 : (window.innerHeight - H * s) / 2 }}>
      <Film />
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<Stage />)
