import { createRoot } from 'react-dom/client'
import '../index.css'
import App from '../App'
import type { Language } from '../dateUtils'
import { resetDemo } from './state'
import './preview.css'

function previewBar(language: Language, signedOut = false) {
  const he = language === 'he'
  return <aside className="demo-bar" aria-label={he ? 'הדגמת הלוח' : 'Board demo'}>
    <div>
      <strong>{he ? 'לוח לדוגמה' : 'Demo board'}</strong>
      <span>{signedOut
        ? (he ? 'לכניסה כמנהל השתמשו בשם demo ובקוד 1234.' : 'Sign in as the sample owner with username demo and PIN 1234.')
        : (he ? 'נסו להוסיף אירוע או משימה. השינויים נשארים בכרטיסייה הזו.' : 'Try adding an event or a task. Your changes stay in this tab.')}</span>
    </div>
    <nav aria-label={he ? 'פעולות הדגמה' : 'Demo actions'}>
      <a href="https://github.com/Avigail-Bezalel/weekly-issue-board#run-locally" target="_blank" rel="noreferrer">
        {he ? 'הוראות התקנה' : 'Installation guide'}
      </a>
      <button type="button" className="secondary-button" onClick={() => {
        if (window.confirm(he ? 'למחוק את השינויים בהדגמה ולשחזר את הלוח לדוגמה?' : 'Discard your demo changes and restore the sample board?')) resetDemo()
      }}>{he ? 'איפוס ההדגמה' : 'Reset demo'}</button>
    </nav>
  </aside>
}

createRoot(document.getElementById('root')!).render(<App previewBar={previewBar} />)
