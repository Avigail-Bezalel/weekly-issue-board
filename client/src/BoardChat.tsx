import { useState, useRef, useEffect } from 'react'
import { api, ApiError, type ChatDraft, type ChatTurn } from './api'
import { toDateKey } from './dateUtils'
import type { CalendarEvent } from './storage'

export function BoardChat({board, he, review, saved}: {
  board: string
  he: boolean
  saved: CalendarEvent | null
  review: (draft: ChatDraft, existing: CalendarEvent | null) => void
}) {
  const [open, setOpen] = useState(false)
  const [turns, setTurns] = useState<ChatTurn[]>([])
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const [draft, setDraft] = useState<ChatDraft | null>(null)
  const [previous, setPrevious] = useState<ChatDraft | null>(null)
  const [editing, setEditing] = useState<CalendarEvent | null>(null)
  const [busy, setBusy] = useState(false)
  const bottom = useRef<HTMLDivElement>(null)
  useEffect(() => { bottom.current?.scrollIntoView({block:'nearest'}) }, [open, turns, busy])
  async function send() {
    const content = value.trim()
    if (!content || busy) return
    const history: ChatTurn[] = [...turns, {role:'user', content}]
    setBusy(true)
    setError('')
    try {
      const reply = await api.chat(board, toDateKey(new Date()), history.slice(-23), previous)
      setTurns([...history, {role:'assistant', content:reply.text}])
      if (reply.draft) {
        const sameEvent = previous && reply.draft.title === previous.title && reply.draft.date === previous.date
          && reply.draft.startTime === previous.startTime && reply.draft.endTime === previous.endTime
        setEditing(sameEvent && reply.draft.weekly && saved?.boardId === board ? saved : null)
        setPrevious(reply.draft)
      }
      setDraft(reply.draft)
      setValue('')
    } catch (e) {
      setError(e instanceof ApiError && e.status === 503
        ? (he ? 'יש להגדיר מפתח Groq בשרת.' : 'Configure the Groq key on the server.')
        : (he ? 'לא התקבלה תשובה. אפשר לנסות שוב.' : 'Could not get a reply. Please retry.'))
    } finally { setBusy(false) }
  }
  return <aside className="board-chat">
    <button className="primary-button" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? (he ? 'סגירה' : 'Close') : (he ? 'שאל את הלוח' : 'Ask the board')}</button>
    {open && <section>
      <div role="log">{!turns.length && <p>{he ? 'אפשר לבקש אירוע, לברר מה מתוכנן היום או לשאול מה עושה פקודה.' : 'Ask about a command, check today’s schedule, or create an event.'}</p>}
        {turns.map((t,i) => <p key={i}><strong>{t.role === 'user' ? (he ? 'אני' : 'You') : (he ? 'הלוח' : 'Board')}</strong><br/>{t.content}</p>)}
        {busy && <p>{he ? 'רגע…' : 'Thinking…'}</p>}<div ref={bottom}/>
      </div>
      {draft && <button disabled={busy} onClick={() => {review(draft, editing); setDraft(null); setOpen(false)}}>
        {editing ? (he ? 'עריכת האירוע הקיים' : 'Edit existing event') : (he ? 'פתיחת האירוע לשמירה' : 'Review event')}
      </button>}
      {error && <p role="alert">{error}</p>}
      <form onSubmit={e => {e.preventDefault(); void send()}}>
        <input aria-label={he ? 'הודעה ללוח' : 'Board message'} autoFocus maxLength={2000} value={value} disabled={busy} onChange={e => setValue(e.target.value)}/>
        <button disabled={busy || !value.trim()}>{he ? 'שליחה' : 'Send'}</button>
      </form>
    </section>}
  </aside>
}
