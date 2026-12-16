import { createRoot } from 'react-dom/client'
import '@fontsource/jersey-10/latin-400.css'
import '@fontsource-variable/nunito'
import { Game } from './runtime/game'
import { App } from './ui/App'

createRoot(document.getElementById('root')!).render(<App game={new Game()} />)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch((e) => console.warn(e))
}
