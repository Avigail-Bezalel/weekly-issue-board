import { useState, useRef, useEffect } from 'react'
import { api, ApiError, type ChatDraft, type ChatTurn } from './api'
import { toDateKey } from './dateUtils'
import type { CalendarEvent } from './storage'

function AiIcon() {
  return <span className="chat-sparkles" aria-hidden="true"><span /></span>
}

export function BoardChat({board, boardName, he, review, saved}: {
  board: string
  boardName: string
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
  const log = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const launcher = useRef<HTMLButtonElement>(null)
  const restoreFocus = useRef(false)
  const label = he ? 'שאל את הלוח' : 'Ask the board'
  const prompts = he
    ? ['מה מתוכנן להיום?', 'צור לי אירוע', 'מה עושה הפקודה ״צור אירוע״?']
    : ['What’s on today?', 'Create an event', 'What does “Create event” do?']

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight
  }, [open, turns, busy, error])

  useEffect(() => {
    if (open && !busy) input.current?.focus({ preventScroll: true })
    if (!open && restoreFocus.current) {
      launcher.current?.focus({ preventScroll: true })
      restoreFocus.current = false
    }
  }, [open, busy])

  function close() {
    restoreFocus.current = true
    setOpen(false)
  }

  async function send(message = value) {
    const content = message.trim()
    if (!content || busy) return
    const history: ChatTurn[] = [...turns, {role:'user', content}]
    setValue(content)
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
  const visibleTurns: ChatTurn[] = busy ? [...turns, {role: 'user', content: value}] : turns
  return <aside className="board-chat" aria-label={label} onKeyDown={event => {
    if (open && event.key === 'Escape' && !event.nativeEvent.isComposing) close()
  }}>
    <button type="button" ref={launcher} className="chat-launcher" aria-label={label} title={label}
      aria-expanded={open} aria-controls="board-chat-panel" onClick={() => open ? close() : setOpen(true)}>
      <AiIcon />
    </button>
    {open && <section id="board-chat-panel" aria-label={label}>
      <header className="chat-header">
        <span className="chat-avatar"><AiIcon /></span>
        <div><strong>{label}</strong><span dir="auto">{boardName}</span></div>
        <button type="button" className="chat-close" aria-label={he ? 'סגירת הצ׳אט' : 'Close chat'}
          onClick={close}><span aria-hidden="true">×</span></button>
      </header>
      <div className="chat-log" role="log" ref={log} aria-label={he ? 'הודעות' : 'Messages'}>
        {!visibleTurns.length && <div className="chat-welcome">
          <p className="chat-bubble">{he ? 'איך אפשר לעזור לך בלוח?' : 'How can I help with your board?'}</p>
          {prompts.map(prompt => <button type="button" key={prompt} onClick={() => void send(prompt)}>{prompt}</button>)}
        </div>}
        {visibleTurns.map((turn, index) => <div key={index} className={`chat-message chat-${turn.role}`}>
          <span className="chat-sender">{turn.role === 'user' ? (he ? 'אני' : 'You') : label}</span>
          <div className="chat-bubble">
            <p dir="auto">{turn.content}</p>
            {draft && index === visibleTurns.length - 1 && <button type="button" className="chat-review"
              onClick={() => { review(draft, editing); setDraft(null); setOpen(false) }}>
              {editing ? (he ? 'עריכת האירוע הקיים' : 'Edit existing event') : (he ? 'פתיחת האירוע לשמירה' : 'Review event')}
            </button>}
          </div>
        </div>)}
        {busy && <div className="chat-bubble chat-typing" role="status">
          <span className="chat-sender">{he ? 'מכין תשובה' : 'Thinking'}</span>
          <span aria-hidden="true"><i /><i /><i /></span>
        </div>}
        {error && <p role="alert">{error}</p>}
      </div>
      <form className="chat-composer" onSubmit={event => {event.preventDefault(); void send()}}>
        <textarea ref={input} rows={1} aria-label={he ? 'הודעה ללוח' : 'Board message'}
          placeholder={he ? 'כתיבת הודעה…' : 'Type a message…'} maxLength={2000} value={busy ? '' : value}
          disabled={busy} onChange={event => setValue(event.target.value)} onKeyDown={event => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault()
              void send()
            }
          }} />
        <button type="submit" aria-label={he ? 'שליחה' : 'Send'} disabled={busy || !value.trim()}>
          <span aria-hidden="true" />
        </button>
      </form>
    </section>}
  </aside>
}
