import { useEffect, useId, useRef, useState } from 'react'
import { api, type BoardMember, type BoardTask, type DutyTemplate } from './api'

type TaskChoice = { title: string; preset?: DutyTemplate }

function TaskNamePicker({ title, choices, he, onChange, onChoose }: {
  title: string
  choices: TaskChoice[]
  he: boolean
  onChange: (value: string) => void
  onChoose: (choice: TaskChoice) => void
}) {
  const listId = useId()
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const list = useRef<HTMLDivElement>(null)
  const matches = choices.filter(choice => choice.title.toLowerCase().includes(title.trim().toLowerCase()))
  const expanded = open && matches.length > 0
  const label = he ? 'שם המשימה' : 'Task name'

  useEffect(() => {
    if (expanded && active >= 0) list.current?.children[active]?.scrollIntoView({ block: 'nearest' })
  }, [active, expanded])

  function close() {
    setOpen(false)
    setActive(-1)
  }

  function choose(choice: TaskChoice) {
    onChoose(choice)
    close()
  }

  return <div className="task-name-picker">
    <input role="combobox" aria-label={label} aria-autocomplete="list" aria-expanded={expanded}
      aria-controls={listId} aria-activedescendant={expanded && matches[active] ? `${listId}-${active}` : undefined}
      placeholder={he ? 'בחירה או הקלדת שם משימה' : 'Choose or type a task'} autoComplete="off"
      maxLength={200} value={title} onFocus={() => setOpen(true)} onClick={() => setOpen(true)}
      onBlur={close} onChange={e => { onChange(e.target.value); setActive(-1); setOpen(true) }}
      onKeyDown={e => {
        if (e.nativeEvent.isComposing) return
        if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && matches.length) {
          e.preventDefault()
          setOpen(true)
          setActive(e.key === 'ArrowDown' ? Math.min(active + 1, matches.length - 1)
            : active < 0 ? matches.length - 1 : Math.max(0, active - 1))
        } else if (expanded && e.key === 'Enter' && matches[active]) {
          e.preventDefault()
          choose(matches[active])
        } else if (expanded && e.key === 'Escape') {
          e.preventDefault()
          close()
        }
      }} />
    <div id={listId} ref={list} role="listbox" aria-label={label} hidden={!expanded} className="task-name-options">
      {matches.map((choice, index) => <div key={choice.preset?.id ?? choice.title} id={`${listId}-${index}`}
        role="option" aria-selected={index === active} onMouseDown={e => e.preventDefault()} onClick={() => choose(choice)}>
        {choice.title}{choice.preset?.defaultAssigneeName && ` · ${choice.preset.defaultAssigneeName}`}
      </div>)}
    </div>
  </div>
}

export function TaskList({ board, week, members, he, presets, search, searchLocale }: {
  presets: DutyTemplate[]
  board: string
  week: string
  members: BoardMember[]
  he: boolean
  search: string
  searchLocale: 'he-IL' | 'en-US'
}) {
  const [tasks, setTasks] = useState<BoardTask[]>([])
  const [title, setTitle] = useState('')
  const [recurring, setRecurring] = useState(false)
  const [titles, setTitles] = useState<string[]>([])
  const [editing, setEditing] = useState<BoardTask | null>(null)
  const assigneeLabel = he ? 'אחראי המשימה' : 'Assignee'
  const unassigned = he ? 'ללא אחראי' : 'Unassigned'
  const choices: TaskChoice[] = [
    ...presets.map(preset => ({ title: preset.title, preset })),
    ...titles.filter(name => !presets.some(preset => preset.title === name)).map(name => ({ title: name })),
  ]
  const normalizedSearch = search.trim().toLocaleLowerCase(searchLocale)
  const taskMatchesSearch = (task: BoardTask) => {
    if (!normalizedSearch) return false
    const assigneeName = !task.assigneeId ? (he ? 'ללא אחראי' : 'Unassigned')
      : members.find(member => member.id === task.assigneeId)?.displayName
        ?? (he ? 'ללא אחראי פעיל' : 'No active assignee')
    return task.title.toLocaleLowerCase(searchLocale).includes(normalizedSearch)
      || assigneeName.toLocaleLowerCase(searchLocale).includes(normalizedSearch)
  }
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const heading = he ? 'משימות השבוע' : 'Weekly tasks'
  useEffect(() => {
    const controller = new AbortController()
    Promise.all([api.tasks(board, week, controller.signal), api.taskTitles(board, controller.signal)])
      .then(([rows, names]) => { setTasks(rows); setTitles(names) }).catch(e => {
      if (!controller.signal.aborted) setError(e.message)
    }).finally(() => { if (!controller.signal.aborted) setBusy(false) })
    return () => controller.abort()
  }, [board, week])

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    try { await action() } catch (e) { setError(String(e)) } finally { setBusy(false) }
  }
  function reset() { setEditing(null); setRecurring(false); setTitle('') }
  function replace(task: BoardTask) {
    setTasks(items => items.map(item => item.id === task.id ? task : item))
  }

  function openCommands(row: HTMLLIElement, x: number, y: number) {
    const menu = row.querySelector<HTMLElement>('[popover]')
    if (!menu || busy) return
    row.focus({ preventScroll: true })
    menu.showPopover()
    const { width, height } = menu.getBoundingClientRect()
    menu.style.left = `${Math.max(8, Math.min(he ? x - width : x, innerWidth - width - 8))}px`
    menu.style.top = `${Math.max(8, Math.min(y, innerHeight - height - 8))}px`
    menu.querySelector<HTMLElement>('select, button')?.focus({ preventScroll: true })
  }

  return <aside className="task-list" dir={he ? 'rtl' : 'ltr'} aria-label={heading}>
    <h2>{heading}</h2>
    <fieldset disabled={busy}>
      <form onSubmit={e => {
        e.preventDefault()
        if (!title.trim()) return
        void run(async () => {
          if (editing) replace(await api.renameTask(board, editing.id, title.trim(), editing.assigneeId, recurring))
          else {
            const task = await api.addTask(board, week, title.trim(), null, recurring)
            setTasks(items => [...items, task])
          }
          setTitles(names => [...new Set([...names, title.trim()])])
          reset()
        })
      }}>
        {editing ? <input aria-label={he ? 'שם המשימה' : 'Task name'} maxLength={200}
          value={title} onChange={e => setTitle(e.target.value)} />
          : <TaskNamePicker title={title} choices={choices} he={he} onChange={setTitle} onChoose={choice => {
            setTitle(choice.title)
          }} />}
        <label className="task-recurring">
          <input type="checkbox" checked={recurring} onChange={e => setRecurring(e.target.checked)} />
          {he ? 'בכל שבוע' : 'Every week'}
        </label>
        <button disabled={!title.trim()}>{editing ? (he ? 'שמירה' : 'Save') : (he ? 'הוספה' : 'Add')}</button>
        {editing && <button type="button" onClick={reset}>{he ? 'ביטול' : 'Cancel'}</button>}
      </form>
      <ul>{tasks.map(task => <li key={task.id} tabIndex={0} className={taskMatchesSearch(task) ? 'task-search-match' : undefined}
        title={he ? 'לחיצה ימנית לפעולות המשימה' : 'Right-click for task actions'}
        onContextMenu={e => {
          e.preventDefault()
          if (!(e.target as Element).closest('[popover]')) openCommands(e.currentTarget, e.clientX, e.clientY)
        }}
        onPointerUp={e => {
          if (e.pointerType === 'touch' && !(e.target as Element).closest('[popover]')) {
            openCommands(e.currentTarget, e.clientX, e.clientY)
          }
        }}
        onKeyDown={e => {
          if (e.target !== e.currentTarget || !(e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10'))) return
          e.preventDefault()
          const rect = e.currentTarget.getBoundingClientRect()
          openCommands(e.currentTarget, he ? rect.right : rect.left, rect.top)
        }}>
        <strong dir="auto" className={(task.recurring ? task.completedWeeks.includes(week) : task.done) ? 'task-done' : ''}>{task.title}</strong>
        <span>{assigneeLabel}: {!task.assigneeId ? unassigned : members.find(member => member.id === task.assigneeId)?.displayName
          ?? (he ? 'ללא אחראי פעיל' : 'No active assignee')}</span>
        <div popover="auto" className="event-actions" role="group" aria-label={task.title}
          onClick={e => { if ((e.target as Element).closest('button')) e.currentTarget.hidePopover() }}>
          <label className="event-assignee">
            {assigneeLabel}
            <select aria-label={`${assigneeLabel}: ${task.title}`} value={task.assigneeId ?? ''}
              onChange={e => {
                const assigneeId = e.target.value || null
                e.currentTarget.closest<HTMLElement>('[popover]')?.hidePopover()
                void run(async () => replace(await api.renameTask(
                  board, task.id, task.title, assigneeId, Boolean(task.recurring),
                )))
              }}>
              <option value="">{unassigned}</option>
              {members.map(member => <option key={member.id} value={member.id}>{member.displayName}</option>)}
            </select>
          </label>
          {[true, false].map(done => {
            const label = done ? (he ? 'בוצע' : 'Done') : (he ? 'טרם בוצע' : 'To do')
            return <button key={String(done)} aria-label={label} title={label} aria-pressed={(task.recurring ? task.completedWeeks.includes(week) : task.done) === done}
              onClick={() => void run(async () => replace(await api.markTask(board, task.id, week, done)))}>{label}</button>
          })}
          <button onClick={() => { setTitle(task.title); setEditing(task); setRecurring(Boolean(task.recurring)) }}>{he ? 'עריכה' : 'Edit'}</button>
          <button onClick={() => void run(async () => {
            await api.removeTask(board, task.id)
            setTasks(items => items.filter(item => item.id !== task.id))
            if (editing?.id === task.id) reset()
          })}>{he ? 'מחיקה' : 'Remove'}</button>
        </div>
      </li>)}</ul>
    </fieldset>
    {error && <p role="alert">{error}</p>}
  </aside>
}
