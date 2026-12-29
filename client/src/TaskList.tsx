import { useEffect, useState } from 'react'
import { api, type BoardMember, type BoardTask } from './api'

export function TaskList({ board, week, members, he }: { board: string; week: string; members: BoardMember[]; he: boolean }) {
  const [tasks, setTasks] = useState<BoardTask[]>([])
  const [title, setTitle] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const [assignee, setAssignee] = useState('')
  const assigneeLabel = he ? 'אחראי המשימה' : 'Assignee'
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const heading = he ? 'משימות השבוע' : 'Weekly tasks'
  useEffect(() => {
    const controller = new AbortController()
    api.tasks(board, week, controller.signal).then(setTasks).catch(e => {
      if (!controller.signal.aborted) setError(e.message)
    }).finally(() => { if (!controller.signal.aborted) setBusy(false) })
    return () => controller.abort()
  }, [board, week])

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    try { await action() } catch (e) { setError(String(e)) } finally { setBusy(false) }
  }
  function reset() { setEditing(null); setTitle(''); setAssignee('') }
  function replace(task: BoardTask) {
    setTasks(items => items.map(item => item.id === task.id ? task : item))
  }

  return <aside className="task-list" dir={he ? 'rtl' : 'ltr'} aria-label={heading}>
    <h2>{heading}</h2>
    <fieldset disabled={busy}>
      <form onSubmit={e => {
        e.preventDefault()
        if (!title.trim() || !assignee) return
        void run(async () => {
          if (editing) replace(await api.renameTask(board, editing, title.trim(), assignee))
          else {
            const task = await api.addTask(board, week, title.trim(), assignee)
            setTasks(items => [...items, task])
          }
          reset()
        })
      }}>
        <input aria-label={he ? 'שם המשימה' : 'Task name'} placeholder={he ? 'שם המשימה' : 'Task name'}
          maxLength={200} value={title} onChange={e => setTitle(e.target.value)} />
        <select aria-label={assigneeLabel} required value={assignee} onChange={e => setAssignee(e.target.value)}>
          <option value="">{assigneeLabel}</option>
          {members.map(member => <option key={member.id} value={member.id}>{member.displayName}</option>)}
        </select>
        <button disabled={!title.trim() || !assignee}>{editing ? (he ? 'שמירה' : 'Save') : (he ? 'הוספה' : 'Add')}</button>
        {editing && <button type="button" onClick={reset}>{he ? 'ביטול' : 'Cancel'}</button>}
      </form>
      <ul>{tasks.map(task => <li key={task.id}>
        <strong dir="auto" className={task.done ? 'task-done' : ''}>{task.title}</strong>
        <span>{assigneeLabel}: {members.find(member => member.id === task.assigneeId)?.displayName
          ?? (he ? 'ללא אחראי פעיל' : 'No active assignee')}</span>
        <div role="group" aria-label={task.title}>
          {[true, false].map(done => {
            const label = done ? (he ? 'בוצע' : 'Done') : (he ? 'טרם בוצע' : 'To do')
            return <button key={String(done)} aria-label={label} title={label} aria-pressed={task.done === done}
              onClick={() => void run(async () => replace(await api.markTask(board, task.id, done)))}>{done ? '✓' : '✗'}</button>
          })}
          <button onClick={() => { setTitle(task.title); setEditing(task.id); setAssignee(members.find(member => member.id === task.assigneeId)?.id ?? '') }}>{he ? 'עריכה' : 'Edit'}</button>
          <button onClick={() => void run(async () => {
            await api.removeTask(board, task.id)
            setTasks(items => items.filter(item => item.id !== task.id))
            if (editing === task.id) reset()
          })}>{he ? 'מחיקה' : 'Remove'}</button>
        </div>
      </li>)}</ul>
    </fieldset>
    {error && <p role="alert">{error}</p>}
  </aside>
}
