import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { api, ApiError, type Account, type Board, type BoardMember, type DutyTemplate, type ManagedAccount } from './api'
import { copy, type Dictionary } from './copy'
import {
  addDays,
  formatCalendarDate,
  fromDateKey,
  getWeekStart,
  toDateKey,
  weekdayDateFrom,
  type CalendarSystem,
  type Language,
} from './dateUtils'
import type { BoardId, CalendarEvent, PeriodKey } from './storage'
import './App.css'

interface EventDraft {
  title: string
  date: string
  startTime: string
  endTime: string
  period: PeriodKey
  recurrence: 'none' | 'daily' | 'weekly'
  templateId: string
  assignedUserId: string | null
  color: string | null
  selectedDays: number[]
}

type AuthState = 'loading' | 'signed-out' | 'signed-in' | 'error'
const periods: PeriodKey[] = ['morning', 'lunch', 'evening']
const weekdayKeys = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY']

const personColorNumbers = new Map<string, number>()

function getPersonColor(id: string, _name = ''): CSSProperties {
  let number = personColorNumbers.get(id)
  if (number === undefined) {
    number = personColorNumbers.size
    personColorNumbers.set(id, number)
  }
  const hue = (number * 137.508) % 360
  return {
    '--person-bg': `hsl(${hue} 70% 95%)`,
    '--person-border': `hsl(${hue} 55% 80%)`,
    '--person-fg': `hsl(${hue} 45% 30%)`,
    '--person-accent': `hsl(${hue} 60% 65%)`,
  } as CSSProperties
}

function messageFromError(error: unknown, fallback: string): string {
  if (error instanceof ApiError && error.status !== 500) return error.message
  return fallback
}

function displayTime(value: string): string {
  return value.slice(0, 5)
}

function periodForTime(value: string): PeriodKey {
  return value < '12:00' ? 'morning' : value < '17:00' ? 'lunch' : 'evening'
}

function preferredBoardId(availableBoards: Board[]): string {
  const requested = new URLSearchParams(window.location.search).get('board')
  return availableBoards.find((board) => board.id === requested)?.id ?? availableBoards[0]?.id ?? ''
}

function App() {
  const [language, setLanguage] = useState<Language>('he')
  const [calendarSystem, setCalendarSystem] = useState<CalendarSystem>('hebrew')
  const [weekStart, setWeekStart] = useState(() => getWeekStart(new Date()))
  const [authState, setAuthState] = useState<AuthState>('loading')
  const [authError, setAuthError] = useState('')
  const [account, setAccount] = useState<Account | null>(null)
  const [boards, setBoards] = useState<Board[]>([])
  const [boardMembers, setBoardMembers] = useState<BoardMember[]>([])
  const [membersLoading, setMembersLoading] = useState(false)
  const [dutyTemplates, setDutyTemplates] = useState<DutyTemplate[]>([])
  const [savingEvent, setSavingEvent] = useState(false)
  const saveInProgress = useRef(false)
  const saveToListOnConfirm = useRef(false)
  const [boardId, setBoardId] = useState<BoardId>('')
  const [activePage, setActivePage] = useState<'calendar' | 'members'>('calendar')
  const [events, setEvents] = useState<CalendarEvent[]>([])
  const [eventsLoading, setEventsLoading] = useState(false)
  const [eventsError, setEventsError] = useState('')
  const [search, setSearch] = useState('')
  const [printing, setPrinting] = useState(false)
  const [eventModalOpen, setEventModalOpen] = useState(false)
  const [sabbathWarningOpen, setSabbathWarningOpen] = useState(false)
  const [editingEventId, setEditingEventId] = useState<string | null>(null)
  const [editingOccurrenceDate, setEditingOccurrenceDate] = useState<string | null>(null)
  const [sharedEvent, setSharedEvent] = useState<CalendarEvent | null>(null)
  const [boardShareOpen, setBoardShareOpen] = useState(false)
  const [boardShareStatus, setBoardShareStatus] = useState('')
  const [boardShareError, setBoardShareError] = useState('')
  const [boardShareRecipient, setBoardShareRecipient] = useState('')
  const [boardShareSending, setBoardShareSending] = useState(false)
  const [boardEmailSent, setBoardEmailSent] = useState(false)
  const boardShareInput = useRef<HTMLInputElement>(null)
  const [formError, setFormError] = useState('')
  const [draft, setDraft] = useState<EventDraft>({
    title: '',
    date: toDateKey(weekStart),
    startTime: '09:00',
    endTime: '10:00',
    period: 'morning',
    recurrence: 'none',
    templateId: '',
    assignedUserId: null,
    color: null,
    selectedDays: [weekStart.getDay()],
  })
  const descriptionInput = useRef<HTMLTextAreaElement>(null)
  const confirmSaturdayButton = useRef<HTMLButtonElement>(null)
  const t = copy[language]

  const days = useMemo(
    () => Array.from({ length: 7 }, (_, index) => addDays(weekStart, index)),
    [weekStart],
  )
  const weekStartKey = toDateKey(days[0])
  const weekEndKey = toDateKey(days[6])
  const activeBoard = boards.find((board) => board.id === boardId) ?? null
  const boardShareUrl = activeBoard ? new URL(window.location.href) : null
  if (boardShareUrl && activeBoard) {
    boardShareUrl.search = ''
    boardShareUrl.hash = ''
    boardShareUrl.searchParams.set('board', activeBoard.id)
  }
  const boardShareSubject = activeBoard ? `${t.shareBoard}: ${getBoardName(activeBoard)}` : ''
  const boardShareBody = activeBoard && boardShareUrl
    ? `${getBoardName(activeBoard)}\n${t.boardShareAccessNote}\n${boardShareUrl.toString()}`
    : ''
  const boardShareMailto = `mailto:?subject=${encodeURIComponent(boardShareSubject)}&body=${encodeURIComponent(boardShareBody)}`
  const boardShareGmail = `https://mail.google.com/mail/?view=cm&fs=1&su=${encodeURIComponent(boardShareSubject)}&body=${encodeURIComponent(boardShareBody)}`
  const boardShareOutlook = `https://outlook.office.com/mail/deeplink/compose?subject=${encodeURIComponent(boardShareSubject)}&body=${encodeURIComponent(boardShareBody)}`
  const boardShareIsLocal = boardShareUrl && ['localhost', '127.0.0.1', '[::1]'].includes(boardShareUrl.hostname)
  const weekEvents = events.filter((event) => event.boardId === boardId)
  const normalizedSearch = search.trim().toLocaleLowerCase(language === 'he' ? 'he-IL' : 'en-US')
  const visibleEvents = weekEvents.filter((event) => printing ||
    event.title.toLocaleLowerCase(language === 'he' ? 'he-IL' : 'en-US').includes(normalizedSearch),
  )
  const secondarySystem: CalendarSystem = calendarSystem === 'hebrew' ? 'gregorian' : 'hebrew'

  useEffect(() => {
    document.documentElement.lang = language
    document.documentElement.dir = language === 'he' ? 'rtl' : 'ltr'
  }, [language])

  useEffect(() => {
    const finishPrinting = () => setPrinting(false)
    window.addEventListener('afterprint', finishPrinting)
    return () => window.removeEventListener('afterprint', finishPrinting)
  }, [])

  useEffect(() => {
    if (!printing) return
    const frame = requestAnimationFrame(() => window.print())
    return () => cancelAnimationFrame(frame)
  }, [printing])

  useEffect(() => {
    let active = true
    api.me().then((currentAccount) => {
      if (!active) return
      setAccount(currentAccount)
      setBoards(currentAccount.boards)
      setBoardId(preferredBoardId(currentAccount.boards))
      setAuthState('signed-in')
    }).catch((error: unknown) => {
      if (!active) return
      if (error instanceof ApiError && error.status === 401) {
        setAuthState('signed-out')
        return
      }
      setAuthError(t.sessionFailed)
      setAuthState('error')
    })
    return () => { active = false }
  }, [])

  useEffect(() => {
    document.body.classList.toggle(
      'no-scroll',
      eventModalOpen || sabbathWarningOpen || sharedEvent !== null || boardShareOpen,
    )
    return () => document.body.classList.remove('no-scroll')
  }, [eventModalOpen, sabbathWarningOpen, sharedEvent, boardShareOpen])

  useEffect(() => {
    if (eventModalOpen) descriptionInput.current?.focus()
  }, [eventModalOpen])

  useEffect(() => {
    if (sabbathWarningOpen) confirmSaturdayButton.current?.focus()
  }, [sabbathWarningOpen])

  useEffect(() => {
    if (authState !== 'signed-in' || !boardId || account?.pinChangeRequired) {
      setEvents([])
      setBoardMembers([])
      setMembersLoading(false)
      setDutyTemplates([])
      return
    }

    const controller = new AbortController()
    setEventsLoading(true)
    setEventsError('')
    api.events(boardId, weekStartKey, weekEndKey, controller.signal).then((result) => {
      setEvents(result)
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return
      if (error instanceof ApiError && error.status === 401) {
        setAccount(null)
        setAuthState('signed-out')
        return
      }
      setEventsError(messageFromError(error, t.requestFailed))
    }).finally(() => {
      if (!controller.signal.aborted) setEventsLoading(false)
    })
    return () => controller.abort()
  }, [authState, account?.id, account?.pinChangeRequired, boardId, weekStartKey, weekEndKey])

  useEffect(() => {
    if (authState !== 'signed-in' || !boardId || account?.pinChangeRequired) {
      setBoardMembers([])
      setDutyTemplates([])
      setMembersLoading(false)
      return
    }
    let active = true
    setBoardMembers([])
    setDutyTemplates([])
    setMembersLoading(true)
    Promise.all([api.boardMembers(boardId), api.dutyTemplates(boardId)]).then(([members, templates]) => {
      if (!active) return
      setBoardMembers(members)
      setDutyTemplates(templates)
    }).catch((error: unknown) => {
      if (!active) return
      setEventsError(messageFromError(error, t.requestFailed))
    }).finally(() => {
      if (active) setMembersLoading(false)
    })
    return () => { active = false }
  }, [authState, account?.id, account?.pinChangeRequired, boardId])

  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      if (sabbathWarningOpen) setSabbathWarningOpen(false)
      else if (sharedEvent) setSharedEvent(null)
      else if (boardShareOpen && !boardShareSending) setBoardShareOpen(false)
      else if (eventModalOpen) closeEventModal()
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [eventModalOpen, sabbathWarningOpen, sharedEvent, boardShareOpen, boardShareSending])

  async function handleLogin(username: string, pin: string) {
    setAuthError('')
    try {
      const currentAccount = await api.login(username, pin)
      setSearch('')
      setWeekStart(getWeekStart(new Date()))
      setEvents([])
      setEventsError('')
      setAccount(currentAccount)
      setBoards(currentAccount.boards)
      setBoardId(preferredBoardId(currentAccount.boards))
      setActivePage('calendar')
      setAuthState('signed-in')
    } catch (error) {
      setAuthError(error instanceof ApiError && error.status === 401 ? t.signInFailed : t.sessionFailed)
    }
  }

  async function handleLogout() {
    try {
      await api.logout()
    } catch (error) {
      setAuthError(messageFromError(error, t.requestFailed))
      return
    }
    setAccount(null)
    setBoards([])
    setBoardId('')
    setEvents([])
    setSearch('')
    setWeekStart(getWeekStart(new Date()))
    setEventsError('')
    setBoardMembers([])
    setActivePage('calendar')
    setAuthError('')
    setAuthState('signed-out')
  }

  async function handleChangePin(currentPin: string, newPin: string) {
    setAuthError('')
    try {
      const updatedAccount = await api.changePin(currentPin, newPin)
      setAccount(updatedAccount)
      setBoards(updatedAccount.boards)
      setBoardId(preferredBoardId(updatedAccount.boards))
    } catch (error) {
      setAuthError(error instanceof ApiError ? error.message : t.pinChangeFailed)
    }
  }

  function getBoardName(board: Board): string {
    if (board.key === 'family') return t.boardFamily
    if (board.key === 'private') return t.boardPrivate
    return board.name
  }

  function selectBoard(nextBoardId: string) {
    setBoardId(nextBoardId)
    const url = new URL(window.location.href)
    if (nextBoardId) url.searchParams.set('board', nextBoardId)
    else url.searchParams.delete('board')
    window.history.replaceState(null, '', url)
  }

  function shareBoardByEmail() {
    if (!activeBoard) return
    setBoardShareStatus('')
    setBoardShareError('')
    setBoardShareRecipient('')
    setBoardEmailSent(false)
    setBoardShareOpen(true)
  }

  async function sendBoardEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!activeBoard || boardShareSending) return
    setBoardShareError('')
    setBoardShareStatus('')
    setBoardShareSending(true)
    try {
      await api.sendBoardEmail(activeBoard.id, boardShareRecipient.trim(), weekStartKey, language)
      setBoardEmailSent(true)
      setBoardShareStatus(t.boardEmailSent)
    } catch (error) {
      setBoardShareError(error instanceof ApiError && error.status === 503
        ? t.boardEmailNotConfigured
        : messageFromError(error, t.boardEmailFailed))
    } finally {
      setBoardShareSending(false)
    }
  }

  async function copyBoardShareUrl() {
    if (!boardShareUrl) return
    try {
      await navigator.clipboard.writeText(boardShareUrl.toString())
      setBoardShareStatus(t.boardLinkCopied)
    } catch {
      boardShareInput.current?.focus()
      boardShareInput.current?.select()
      setBoardShareStatus(t.boardLinkSelectToCopy)
    }
  }

  function closeEventModal() {
    setEventModalOpen(false)
    setSabbathWarningOpen(false)
    setEditingEventId(null)
    setEditingOccurrenceDate(null)
    setFormError('')
  }

  function openNewEvent(date = weekStartKey, period: PeriodKey = 'morning') {
    const startTime = period === 'morning' ? '09:00' : period === 'lunch' ? '13:00' : '18:00'
    const endTime = period === 'morning' ? '10:00' : period === 'lunch' ? '14:00' : '19:00'
    setDraft({
      title: '',
      date,
      startTime,
      endTime,
      period,
      recurrence: 'none',
      templateId: '',
      assignedUserId: null,
      color: null,
      selectedDays: [fromDateKey(date).getDay()],
    })
    setEditingEventId(null)
    setEditingOccurrenceDate(null)
    setFormError('')
    setEventModalOpen(true)
  }

  function openEditEvent(event: CalendarEvent, occurrenceOnly = false) {
    setDraft({
      title: event.title,
      date: occurrenceOnly ? event.date : event.seriesStartDate,
      startTime: displayTime(event.startTime),
      endTime: displayTime(event.endTime),
      period: event.period,
      recurrence: event.recurrence ?? 'none',
      templateId: '',
      assignedUserId: occurrenceOnly ? event.assignedUserId : event.seriesAssigneeId,
      color: event.color,
      selectedDays: occurrenceOnly ? [fromDateKey(event.date).getDay()]
        : event.weekdays?.length ? event.weekdays.map((day) => weekdayKeys.indexOf(day))
        : event.recurrence === 'daily' ? [0, 1, 2, 3, 4, 5]
        : [fromDateKey(event.seriesStartDate).getDay()],
    })
    setEditingEventId(event.id)
    setEditingOccurrenceDate(occurrenceOnly ? event.date : null)
    setFormError('')
    setEventModalOpen(true)
  }

  function updateDraft<K extends keyof EventDraft>(key: K, value: EventDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }))
    setFormError('')
  }

  function applyDutyTemplate(templateId: string) {
    const template = dutyTemplates.find((item) => item.id === templateId)
    if (!template) {
      updateDraft('templateId', '')
      return
    }
    setDraft((current) => ({
      ...current,
      templateId,
      title: template.title,
      recurrence: template.recurrence,
      date: template.weekday ? weekdayDateFrom(current.date, template.weekday) : current.date,
      startTime: template.startTime ? displayTime(template.startTime) : current.startTime,
      endTime: template.endTime ? displayTime(template.endTime) : current.endTime,
      period: template.period ?? current.period,
      assignedUserId: template.defaultAssigneeId,
      selectedDays: template.weekdays?.length ? template.weekdays.map((day) => weekdayKeys.indexOf(day))
        : template.recurrence === 'daily' ? [0, 1, 2, 3, 4, 5]
        : [template.weekday ? weekdayKeys.indexOf(template.weekday.toUpperCase()) : fromDateKey(current.date).getDay()],
    }))
    setFormError('')
  }

  async function saveDraft(addToList = false) {
    if (!activeBoard || saveInProgress.current) return
    saveInProgress.current = true
    setSavingEvent(true)
    const values = {
      boardId: activeBoard.id,
      title: draft.title.trim(),
      date: draft.date,
      startTime: draft.startTime,
      endTime: draft.endTime,
      period: draft.period,
      recurrence: draft.recurrence === 'none' ? null : draft.recurrence,
      assignedUserId: draft.assignedUserId,
      color: draft.color,
      weekdays: draft.recurrence === 'none' ? [] : draft.selectedDays.map((day) => weekdayKeys[day]),
    }

    try {
      if (addToList && draft.recurrence !== 'none' && !draft.templateId) {
        const template = await api.createDutyTemplate(activeBoard.id, {
          title: draft.title.trim(), recurrence: draft.recurrence,
          weekday: draft.recurrence === 'weekly' ? weekdayKeys[draft.selectedDays[0]] : null,
          weekdays: draft.selectedDays.map((day) => weekdayKeys[day]),
          startTime: draft.startTime, endTime: draft.endTime, period: draft.period,
          defaultAssigneeId: draft.assignedUserId,
        })
        setDutyTemplates((current) => [...current, template])
        setDraft((current) => ({ ...current, templateId: template.id }))
      }
      if (editingEventId && editingOccurrenceDate) {
        await api.updateEventOccurrence({
          ...values, id: editingEventId, date: editingOccurrenceDate,
          creatorId: account?.id ?? '', creatorName: account?.displayName ?? '',
          seriesStartDate: draft.date, seriesAssigneeId: draft.assignedUserId,
          assignedUserName: null,
        })
      } else if (editingEventId && draft.recurrence === 'none') {
        const start = getWeekStart(fromDateKey(draft.date))
        const selectedDates = draft.selectedDays.map((day) => toDateKey(addDays(start, day)))
        await api.updateEvent({
          ...values, date: selectedDates[0], id: editingEventId,
          creatorId: account?.id ?? '', creatorName: account?.displayName ?? '',
          seriesStartDate: selectedDates[0], seriesAssigneeId: null, assignedUserName: null,
        })
        await Promise.all(selectedDates.slice(1).map((date) => api.createEvent(activeBoard.id, {
          ...values, date,
        })))
      } else if (editingEventId) {
        await api.updateEvent({
          ...values,
          id: editingEventId,
          boardId: activeBoard.id,
          creatorId: account?.id ?? '',
          creatorName: account?.displayName ?? '',
          seriesStartDate: draft.date,
          seriesAssigneeId: draft.assignedUserId,
          assignedUserName: null,
        })
      } else {
        if (draft.recurrence === 'none') {
          const start = getWeekStart(fromDateKey(draft.date))
          await Promise.all(draft.selectedDays.map((day) => api.createEvent(activeBoard.id, {
            ...values, date: toDateKey(addDays(start, day)),
          })))
        } else {
          await api.createEvent(activeBoard.id, {
            ...values, date: toDateKey(getWeekStart(fromDateKey(draft.date))),
          })
        }
      }
      closeEventModal()
      try {
        setEvents(await api.events(activeBoard.id, weekStartKey, weekEndKey))
      } catch (reloadError) {
        setEventsError(messageFromError(reloadError, t.requestFailed))
      }
    } catch (error) {
      setFormError(messageFromError(error, t.requestFailed))
    } finally {
      saveInProgress.current = false
      setSavingEvent(false)
    }
  }

  function handleEventSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const addToList = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('data-save-to-list') === 'true'
    if (draft.startTime >= draft.endTime) {
      setFormError(t.endAfterStart)
      return
    }
    if (draft.selectedDays.length === 0) {
      setFormError(t.chooseDay)
      return
    }
    if (draft.selectedDays.includes(6) && draft.recurrence !== 'daily') {
      saveToListOnConfirm.current = addToList
      setSabbathWarningOpen(true)
      return
    }
    void saveDraft(addToList)
  }

  async function deleteEvent(event: CalendarEvent) {
    if (!window.confirm(event.recurrence ? t.deleteDutyConfirm : t.deleteConfirm)) return
    try {
      await api.deleteEvent(event)
      setEvents(await api.events(event.boardId, weekStartKey, weekEndKey))
    } catch (error) {
      setEventsError(messageFromError(error, t.requestFailed))
    }
  }

  async function deleteOneOccurrence(event: CalendarEvent) {
    if (!window.confirm(t.deleteOccurrenceConfirm)) return
    try {
      await api.deleteEventOccurrence(event)
      setEvents(await api.events(event.boardId, weekStartKey, weekEndKey))
    } catch (error) {
      setEventsError(messageFromError(error, t.requestFailed))
    }
  }

  async function assignEventOccurrence(event: CalendarEvent, assignedUserId: string | null) {
    try {
      const updated = await api.assignEventOccurrence(
        event.boardId, event.id, event.date, assignedUserId,
      )
      setEvents((current) => current.map((item) =>
        item.id === updated.id && item.date === updated.date ? updated : item
      ))
    } catch (error) {
      setEventsError(messageFromError(error, t.requestFailed))
    }
  }

  if (authState === 'loading') {
    return <main className="auth-page"><p>{t.loading}</p></main>
  }

  if (authState === 'error') {
    return (
      <main className="auth-page">
        <section className="auth-card" dir={language === 'he' ? 'rtl' : 'ltr'}>
          <LanguageButton language={language} onChange={setLanguage} />
          <h1>{t.signInTitle}</h1>
          <p className="auth-help">{authError}</p>
          <button className="primary-button" type="button" onClick={() => window.location.reload()}>
            {t.tryAgain}
          </button>
        </section>
      </main>
    )
  }

  if (authState === 'signed-out') {
    return (
      <LoginScreen
        language={language}
        onLanguageChange={setLanguage}
        error={authError}
        onSubmit={handleLogin}
      />
    )
  }

  if (account?.pinChangeRequired) {
    return (
      <ChangePinScreen
        language={language}
        onLanguageChange={setLanguage}
        error={authError}
        onSubmit={handleChangePin}
        onLogout={handleLogout}
      />
    )
  }

  return (
    <div className={`app-shell ${language === 'he' ? 'is-hebrew' : 'is-english'}`}>
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">מ</span>
          <span>{t.brand}</span>
        </div>
        <div className="sidebar-section">
          <p className="section-label">{t.workspace}</p>
          <button
            className={`sidebar-link${activePage === 'calendar' ? ' active' : ''}`}
            type="button"
            aria-current={activePage === 'calendar' ? 'page' : undefined}
            onClick={() => setActivePage('calendar')}
          >
            <span aria-hidden="true">▦</span>{t.calendar}
          </button>
          <button
            className={`sidebar-link${activePage === 'members' ? ' active' : ''}`}
            type="button"
            aria-current={activePage === 'members' ? 'page' : undefined}
            onClick={() => setActivePage('members')}
          >
            <span aria-hidden="true">◉</span>{t.members}
          </button>
        </div>
        <div className="sidebar-bottom">
          {!activeBoard?.privateBoard && (
            <section className="family-card">
              <h2>{t.familyMembers}</h2>
              <div className="member-avatars" aria-hidden="true">
                {boardMembers.slice(0, 4).map((member) => (
                  <span
                    key={member.id}
                    title={member.displayName}
                    style={getPersonColor(member.id, member.displayName)}
                  >
                    {member.displayName.slice(0, 1)}
                  </span>
                ))}
                {boardMembers.length > 4 && <span>+{boardMembers.length - 4}</span>}
              </div>
              <p>{t.accessNote}</p>
            </section>
          )}
          <div className="profile-card" style={account ? getPersonColor(account.id, account.displayName) : undefined}>
            <strong>{account?.displayName}</strong>
            <span>@{account?.username}</span>
            {account?.admin && <span className="role-badge">{t.adminPanel}</span>}
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumbs">
            <span>{t.workspace}</span><span aria-hidden="true">/</span>
            <span>{activeBoard ? getBoardName(activeBoard) : t.workspace}</span>
            <span aria-hidden="true">/</span><span>{activePage === 'calendar' ? t.calendar : t.members}</span>
          </div>
          <div className="top-actions">
            <LanguageButton language={language} onChange={setLanguage} />
            <button className="secondary-button" type="button" onClick={() => void handleLogout()}>
              {t.signOut}
            </button>
            {activePage === 'calendar' && (
              <button className="primary-button" type="button" onClick={() => openNewEvent()} disabled={!activeBoard}>
                <span aria-hidden="true">＋</span>{t.addEvent}
              </button>
            )}
          </div>
        </header>

        {eventsError && <p className="storage-alert" role="alert">{eventsError}</p>}
        {activePage === 'calendar' ? (
          <>
        <section className="page-heading">
          <div>
            <h1>{t.pageTitle}</h1>
            <p>{activeBoard?.privateBoard ? t.privateVisibility : t.pageSubtitle}</p>
            <p className="print-board-name">{activeBoard ? getBoardName(activeBoard) : ''}</p>
          </div>
          <div className="week-picker" aria-label={t.calendar}>
            <button className="icon-button" type="button" onClick={() => setWeekStart((current) => addDays(current, -7))} aria-label={t.previousWeek}>‹</button>
            <div className="week-label">
              <strong><bdi>{formatCalendarDate(days[0], calendarSystem, language, true)}</bdi> – <bdi>{formatCalendarDate(days[6], calendarSystem, language, true)}</bdi></strong>
              <span><bdi>{formatCalendarDate(days[0], secondarySystem, language, true)}</bdi> – <bdi>{formatCalendarDate(days[6], secondarySystem, language, true)}</bdi></span>
            </div>
            <button className="icon-button" type="button" onClick={() => setWeekStart((current) => addDays(current, 7))} aria-label={t.nextWeek}>›</button>
            <button className="secondary-button" type="button" onClick={() => setWeekStart(getWeekStart(new Date()))}>{t.thisWeek}</button>
            <button className="secondary-button print-week-button" type="button" onClick={() => setPrinting(true)} disabled={!activeBoard || eventsLoading || printing}>{t.printWeek}</button>
          </div>
        </section>

        <section className="summary">
          <p className="summary-copy">
            <strong>{weekEvents.length}</strong> {t.eventCount}<span> · </span>
            {activeBoard?.privateBoard ? t.privateVisibility : t.familyVisibility}
          </p>
          <div className="summary-tools">
            <button className="secondary-button" type="button" onClick={shareBoardByEmail} disabled={!activeBoard}>{t.shareBoard}</button>
            <label className="visually-hidden" htmlFor="boardSelect">{t.workspace}</label>
            <select id="boardSelect" className="board-select" value={boardId} onChange={(event) => selectBoard(event.target.value)}>
              {boards.map((board) => <option value={board.id} key={board.id}>{getBoardName(board)}</option>)}
            </select>
            <label className="visually-hidden" htmlFor="calendarSelect">{t.hebrewCalendar} / {t.gregorianCalendar}</label>
            <select id="calendarSelect" className="board-select" value={calendarSystem} onChange={(event) => setCalendarSystem(event.target.value as CalendarSystem)}>
              <option value="hebrew">{t.hebrew}</option>
              <option value="gregorian">{t.gregorian}</option>
            </select>
            <label className="visually-hidden" htmlFor="calendarSearch">{t.search}</label>
            <input id="calendarSearch" className="search-input" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t.search} />
          </div>
        </section>

        {eventsLoading && <p className="loading-note">{t.loading}</p>}

        <section className="calendar-frame" aria-label={t.calendar}>
          <table className="calendar-table" dir={calendarSystem === 'gregorian' ? 'ltr' : 'rtl'}>
            <thead>
              <tr>
                <th className="period-heading" scope="col" />
                {days.map((date, index) => {
                  const isSabbath = date.getDay() === 6
                  return (
                    <th className={`day-heading${isSabbath ? ' sabbath-cell' : ''}`} scope="col" key={toDateKey(date)}>
                      <span className="day-name">{t.days[index]}</span>
                      <span className="day-date"><bdi>{formatCalendarDate(date, calendarSystem, language)}</bdi> / <bdi>{formatCalendarDate(date, secondarySystem, language)}</bdi></span>
                    </th>
                  )
                })}
              </tr>
            </thead>
            <tbody>
              {periods.map((period) => (
                <tr key={period}>
                  <th className="period-label" scope="row">
                    <span className="period-icon" aria-hidden="true">{period === 'morning' ? '☀' : period === 'lunch' ? '◷' : '☾'}</span>
                    {t.periodNames[period]}
                  </th>
                  {days.map((date) => {
                    const dateKey = toDateKey(date)
                    const cellEvents = visibleEvents
                      .filter((event) => event.date === dateKey && event.period === period)
                      .sort((first, second) => first.startTime.localeCompare(second.startTime))
                    const isSabbath = date.getDay() === 6
                    return (
                      <td className={`period-cell${isSabbath ? ' sabbath-cell' : ''}`} key={`${dateKey}-${period}`}
                        onClick={(clickEvent) => {
                          if (!(clickEvent.target as HTMLElement).closest('.event-card, button, select')) openNewEvent(dateKey, period)
                        }}>
                        {cellEvents.length === 0
                          ? <span className="empty-cell" aria-hidden="true" />
                          : <div className="event-list">{cellEvents.map((event) => (
                            <EventCard
                              key={`${event.id}-${event.date}`}
                              event={event}
                              isOwner={event.creatorId === account?.id}
                              language={language}
                              members={boardMembers}
                              onEdit={() => openEditEvent(event)}
                              onEditOccurrence={() => openEditEvent(event, true)}
                              onDelete={() => void deleteEvent(event)}
                              onDeleteOccurrence={() => void deleteOneOccurrence(event)}
                              onAssign={(assignedUserId) => void assignEventOccurrence(event, assignedUserId)}
                              onShare={() => setSharedEvent(event)}
                            />
                          ))}</div>}
                        <button className="cell-add-button" type="button" aria-label={`${t.addEvent}: ${t.days[date.getDay()]}, ${formatCalendarDate(date, calendarSystem, language)}, ${t.periodNames[period]}`}
                          onClick={() => openNewEvent(dateKey, period)}>+</button>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        {account?.admin && <AdminPanel language={language} t={t} currentUserId={account.id} onBoardCreated={(board) => {
          setBoards((current) => [...current, board])
          selectBoard(board.id)
        }} onUsersChanged={() => {
          if (boardId) void api.boardMembers(boardId).then(setBoardMembers).catch(() => {})
        }} />}
          </>
        ) : (
          <MembersPanel members={boardMembers} loading={membersLoading} t={t} />
        )}
      </main>

      {eventModalOpen && (
        <div className="modal-backdrop" onClick={(event) => { if (event.target === event.currentTarget) closeEventModal() }}>
          <form className="dialog-card" role="dialog" aria-modal="true" aria-labelledby="eventDialogTitle" onSubmit={handleEventSubmit}>
            <h2 id="eventDialogTitle">{editingOccurrenceDate ? t.editThisDay : editingEventId ? t.editEvent : t.newEvent}</h2>
            {!editingOccurrenceDate && <label className="form-field">
              <span>{t.itemType}</span>
              <select
                value={draft.recurrence === 'none' ? 'event' : 'duty'}
                onChange={(event) => setDraft((current) => ({
                  ...current,
                  recurrence: event.target.value === 'duty' ? 'daily' : 'none',
                  selectedDays: event.target.value === 'duty' ? [0, 1, 2, 3, 4, 5] : [fromDateKey(current.date).getDay()],
                  templateId: '',
                  assignedUserId: event.target.value === 'duty' ? current.assignedUserId : null,
                }))}
              >
                <option value="event">{t.oneTimeEvent}</option>
                <option value="duty">{t.recurringDuty}</option>
              </select>
            </label>}
            {draft.recurrence !== 'none' && (
              <>
                {!editingEventId && (
                  <label className="form-field">
                    <span>{t.dutyTemplate}</span>
                    <select value={draft.templateId} onChange={(event) => applyDutyTemplate(event.target.value)}>
                      <option value="">{t.customDuty}</option>
                      {dutyTemplates.map((template) => (
                        <option value={template.id} key={template.id}>
                          {template.title}{template.defaultAssigneeName ? ` · ${template.defaultAssigneeName}` : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {!editingOccurrenceDate && <label className="form-field">
                  <span>{t.dutyFrequency}</span>
                  <select
                    value={draft.recurrence}
                    onChange={(event) => setDraft((current) => ({ ...current,
                      recurrence: event.target.value as 'daily' | 'weekly',
                      selectedDays: event.target.value === 'daily' ? [0, 1, 2, 3, 4, 5]
                        : [fromDateKey(current.date).getDay()],
                    }))}
                  >
                    <option value="daily">{t.daily}</option>
                    <option value="weekly">{t.weekly}</option>
                  </select>
                </label>}
                <label className="form-field">
                  <span>{t.responsiblePerson}</span>
                  <select
                    value={draft.assignedUserId ?? ''}
                    onChange={(event) => updateDraft('assignedUserId', event.target.value || null)}
                  >
                    <option value="">{t.unassigned}</option>
                    {boardMembers.map((member) => (
                      <option key={member.id} value={member.id}>{member.displayName}</option>
                    ))}
                  </select>
                </label>
              </>
            )}
            <label className="form-field">
              <span>{t.description}</span>
              <textarea ref={descriptionInput} value={draft.title} onChange={(event) => {
                setDraft((current) => ({ ...current, title: event.target.value, templateId: '' }))
                setFormError('')
              }} maxLength={180} required />
            </label>
            <label className="form-field">
              <span>{t.date}</span>
              <input type="date" value={draft.date} onChange={(event) => setDraft((current) => ({
                ...current, date: event.target.value,
                selectedDays: editingOccurrenceDate ? current.selectedDays : [fromDateKey(event.target.value).getDay()],
              }))} required disabled={!!editingOccurrenceDate} />
            </label>
            {!editingOccurrenceDate && <fieldset className="weekday-picker">
              <legend>{t.chooseDays}</legend>
              {t.days.map((dayName, index) => <label key={index}>
                <input type="checkbox" checked={draft.selectedDays.includes(index)}
                  disabled={draft.recurrence === 'daily' && index === 6}
                  onChange={(event) => setDraft((current) => ({ ...current,
                    selectedDays: event.target.checked ? [...current.selectedDays, index].sort()
                      : current.selectedDays.filter((day) => day !== index),
                  }))} />{dayName}
              </label>)}
            </fieldset>}
            <div className="time-fields">
              <label className="form-field"><span>{t.startTime}</span><input type="time" value={draft.startTime} onChange={(event) => {
                setDraft((current) => ({ ...current, startTime: event.target.value,
                  period: periodForTime(event.target.value) }))
                setFormError('')
              }} required /></label>
              <label className="form-field"><span>{t.endTime}</span><input type="time" value={draft.endTime} onChange={(event) => updateDraft('endTime', event.target.value)} required /></label>
            </div>
            <label className="form-field">
              <span>{t.timePeriod}</span>
              <select value={draft.period} onChange={(event) => updateDraft('period', event.target.value as PeriodKey)}>
                {periods.map((period) => <option value={period} key={period}>{t.periodNames[period]}</option>)}
              </select>
            </label>
            <label className="form-field">
              <span>{t.eventColor}</span>
              <span className="color-choice"><input type="checkbox" checked={draft.color !== null} onChange={(event) => updateDraft('color', event.target.checked ? '#788bd8' : null)} />{t.useColor}</span>
              {draft.color && <input type="color" value={draft.color} onChange={(event) => updateDraft('color', event.target.value)} />}
            </label>
            {formError && <p className="form-error" role="alert">{formError}</p>}
            <div className="dialog-actions">
              {draft.recurrence !== 'none' && !editingEventId && !draft.templateId && <button className="secondary-button" type="submit" data-save-to-list="true" disabled={savingEvent}>{t.addDutyToList}</button>}
              <button className="primary-button" type="submit" disabled={savingEvent}>{savingEvent ? t.loading : t.save}</button>
              <button className="secondary-button" type="button" onClick={closeEventModal}>{t.cancel}</button>
            </div>
          </form>
        </div>
      )}

      {sabbathWarningOpen && (
        <div className="modal-backdrop warning-layer" onClick={(event) => { if (event.target === event.currentTarget) setSabbathWarningOpen(false) }}>
          <section className="dialog-card warning-card" role="alertdialog" aria-modal="true" aria-labelledby="sabbathWarningText">
            <p id="sabbathWarningText">{t.saturdayWarning}</p>
            <div className="dialog-actions">
              <button className="primary-button" type="button" ref={confirmSaturdayButton} disabled={savingEvent} onClick={() => void saveDraft(saveToListOnConfirm.current)}>{t.confirm}</button>
              <button className="secondary-button" type="button" onClick={() => setSabbathWarningOpen(false)}>{t.cancel}</button>
            </div>
          </section>
        </div>
      )}

      {boardShareOpen && activeBoard && boardShareUrl && (
        <div className="modal-backdrop" onClick={(event) => { if (event.target === event.currentTarget && !boardShareSending) setBoardShareOpen(false) }}>
          <section className="dialog-card share-dialog" role="dialog" aria-modal="true" aria-labelledby="boardShareTitle">
            <h2 id="boardShareTitle">{t.shareBoard}</h2>
            <p className="share-summary">{getBoardName(activeBoard)} · {weekStartKey} – {weekEndKey}</p>
            <p className="share-help">{t.boardEmailDescription}</p>
            <form onSubmit={(event) => void sendBoardEmail(event)}>
              <label className="form-field">
                <span>{t.recipientEmail}</span>
                <input type="email" value={boardShareRecipient} required autoComplete="email" maxLength={254}
                  onChange={(event) => { setBoardShareRecipient(event.target.value); setBoardShareStatus(''); setBoardShareError(''); setBoardEmailSent(false) }} />
              </label>
              {boardShareError && <p className="form-error" role="alert">{boardShareError}</p>}
              {boardShareStatus && <p className="share-help" role="status">{boardShareStatus}</p>}
              <div className="dialog-actions">
                <button className="primary-button" type="submit" disabled={boardShareSending || boardEmailSent || eventsLoading}>{boardShareSending ? t.loading : t.sendBoardPdf}</button>
              </div>
            </form>
            <h3 className="share-alternatives-heading">{t.otherShareOptions}</h3>
            <p className="share-help">{t.boardShareAccessNote}</p>
            <div className="share-email-options">
              <a className="secondary-button share-option" href={boardShareGmail} target="_blank" rel="noopener noreferrer">{t.openGmailDraft}</a>
              <a className="secondary-button share-option" href={boardShareOutlook} target="_blank" rel="noopener noreferrer">{t.openOutlookDraft}</a>
              <a className="secondary-button share-option" href={boardShareMailto}>{t.openEmailApp}</a>
            </div>
            <p className="share-help">{t.boardShareDraftNote}</p>
            <button className="secondary-button" type="button" disabled={eventsLoading || printing}
              onClick={() => { setBoardShareOpen(false); setPrinting(true) }}>{t.saveBoardPdf}</button>
            <p className="share-help">{t.attachPdfNote}</p>
            <label className="form-field share-link-field">
              <span>{t.boardLink}</span>
              <input ref={boardShareInput} type="text" value={boardShareUrl.toString()} readOnly onFocus={(event) => event.currentTarget.select()} />
            </label>
            {boardShareIsLocal && <p className="future-note">{t.boardLocalLinkNote}</p>}
            <div className="dialog-actions">
              <button className="primary-button" type="button" onClick={() => void copyBoardShareUrl()}>{t.copyBoardLink}</button>
              <button className="secondary-button" type="button" disabled={boardShareSending} onClick={() => setBoardShareOpen(false)}>{t.close}</button>
            </div>
          </section>
        </div>
      )}

      {sharedEvent && (
        <div className="modal-backdrop" onClick={(event) => { if (event.target === event.currentTarget) setSharedEvent(null) }}>
          <section className="dialog-card share-dialog" role="dialog" aria-modal="true" aria-labelledby="shareDialogTitle">
            <h2 id="shareDialogTitle">{t.shareTitle}</h2>
            <p className="share-summary">{sharedEvent.title} · {formatCalendarDate(fromDateKey(sharedEvent.date), calendarSystem, language)} · {displayTime(sharedEvent.startTime)}–{displayTime(sharedEvent.endTime)}</p>
            <label className="form-field"><span>{t.shareRecipients}</span><input type="text" placeholder={t.shareRecipientPlaceholder} disabled /></label>
            <p className="future-note">{t.shareFutureNote}</p>
            <div className="dialog-actions">
              <button className="primary-button" type="button" disabled>{t.sendEmail}</button>
              <button className="secondary-button" type="button" onClick={() => setSharedEvent(null)}>{t.close}</button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

function MembersPanel({
  members,
  loading,
  t,
}: {
  members: BoardMember[]
  loading: boolean
  t: Dictionary
}) {
  return (
    <section className="members-panel" aria-labelledby="membersPageTitle">
      <header>
        <h1 id="membersPageTitle">{t.members}</h1>
        <p>{t.membersDescription}</p>
      </header>
      {loading ? <p>{t.loading}</p> : members.length === 0 ? <p>{t.noBoardMembers}</p> : (
        <div className="board-members-list">
          {members.map((member) => (
            <article className="board-member-card" key={member.id} style={getPersonColor(member.id, member.displayName)}>
              <span className="board-member-avatar" aria-hidden="true">{member.displayName.slice(0, 1)}</span>
              <div>
                <strong>{member.displayName}</strong>
                <span>@{member.username}</span>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}

function LanguageButton({ language, onChange }: { language: Language; onChange: (language: Language) => void }) {
  return (
    <button className="secondary-button language-button" type="button" onClick={() => onChange(language === 'he' ? 'en' : 'he')}>
      {language === 'he' ? 'English' : 'עברית'}
    </button>
  )
}

function LoginScreen({
  language,
  onLanguageChange,
  error,
  onSubmit,
}: {
  language: Language
  onLanguageChange: (language: Language) => void
  error: string
  onSubmit: (username: string, pin: string) => Promise<void>
}) {
  const t = copy[language]
  const [username, setUsername] = useState('')
  const [pin, setPin] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitting(true)
    await onSubmit(username.trim(), pin)
    setSubmitting(false)
  }

  return (
    <main className="auth-page">
      <section className="auth-card" dir={language === 'he' ? 'rtl' : 'ltr'}>
        <div className="auth-topline">
          <span className="brand-mark" aria-hidden="true">מ</span>
          <LanguageButton language={language} onChange={onLanguageChange} />
        </div>
        <h1>{t.signInTitle}</h1>
        <p className="auth-help">{t.signInHelp}</p>
        <form onSubmit={submit}>
          <label className="form-field"><span>{t.username}</span><input autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} required maxLength={30} /></label>
          <label className="form-field"><span>{t.pin}</span><input type="password" inputMode="numeric" pattern="[0-9]{4}" autoComplete="current-password" value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, '').slice(0, 4))} required /></label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="primary-button auth-submit" type="submit" disabled={submitting}>{submitting ? t.loading : t.signIn}</button>
        </form>
      </section>
    </main>
  )
}

function ChangePinScreen({
  language,
  onLanguageChange,
  error,
  onSubmit,
  onLogout,
}: {
  language: Language
  onLanguageChange: (language: Language) => void
  error: string
  onSubmit: (currentPin: string, newPin: string) => Promise<void>
  onLogout: () => Promise<void>
}) {
  const t = copy[language]
  const [currentPin, setCurrentPin] = useState('')
  const [newPin, setNewPin] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitting(true)
    await onSubmit(currentPin, newPin)
    setSubmitting(false)
  }

  return (
    <main className="auth-page">
      <section className="auth-card" dir={language === 'he' ? 'rtl' : 'ltr'}>
        <div className="auth-topline"><span className="brand-mark" aria-hidden="true">מ</span><LanguageButton language={language} onChange={onLanguageChange} /></div>
        <h1>{t.pinChangeTitle}</h1>
        <p className="auth-help">{t.pinChangeHelp}</p>
        <form onSubmit={submit}>
          <label className="form-field"><span>{t.currentPin}</span><input type="password" inputMode="numeric" pattern="[0-9]{4}" autoComplete="current-password" value={currentPin} onChange={(event) => setCurrentPin(event.target.value.replace(/\D/g, '').slice(0, 4))} required /></label>
          <label className="form-field"><span>{t.newPin}</span><input type="password" inputMode="numeric" pattern="[0-9]{4}" autoComplete="new-password" value={newPin} onChange={(event) => setNewPin(event.target.value.replace(/\D/g, '').slice(0, 4))} required /></label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="dialog-actions">
            <button className="primary-button" type="submit" disabled={submitting}>{submitting ? t.loading : t.changePin}</button>
            <button className="secondary-button" type="button" onClick={() => void onLogout()}>{t.signOut}</button>
          </div>
        </form>
      </section>
    </main>
  )
}

function EventCard({
  event,
  isOwner,
  language,
  members,
  onEdit,
  onEditOccurrence,
  onDelete,
  onDeleteOccurrence,
  onAssign,
  onShare,
}: {
  event: CalendarEvent
  isOwner: boolean
  language: Language
  members: BoardMember[]
  onEdit: () => void
  onEditOccurrence: () => void
  onDelete: () => void
  onDeleteOccurrence: () => void
  onAssign: (assignedUserId: string | null) => void
  onShare: () => void
}) {
  const t = copy[language]
  return (
    <article className={`event-card${event.color ? ' has-event-color' : ''}`} style={event.color ? { '--event-color': event.color } as CSSProperties : undefined}>
      <div className="event-meta"><span className="event-creator" style={getPersonColor(event.creatorId, event.creatorName)}>{event.creatorName}</span><span className="event-time">{displayTime(event.startTime)}–{displayTime(event.endTime)}</span></div>
      {event.recurrence && (
        <span className="duty-badge">
          {event.recurrence === 'daily' ? t.dailyDuty : t.weeklyDuty}
        </span>
      )}
      {event.recurrence && (
        <label
          className="event-assignee"
          style={event.assignedUserId
            ? getPersonColor(
                event.assignedUserId,
                members.find((member) => member.id === event.assignedUserId)?.displayName,
              )
            : undefined}
        >
          {event.assignedUserId && (
            <span className="event-responsible-name print-only-assignee">
              {members.find((member) => member.id === event.assignedUserId)?.displayName ?? event.assignedUserName}
            </span>
          )}
          <select
            value={event.assignedUserId ?? ''}
            onChange={(change) => onAssign(change.target.value || null)}
            aria-label={`${t.responsiblePerson}: ${event.title}`}
          >
            <option value="">{t.unassigned}</option>
            {members.map((member) => (
              <option value={member.id} key={member.id}>{member.displayName}</option>
            ))}
          </select>
        </label>
      )}
      <p className="event-title">{event.title}</p>
      <div className="event-actions">
        <button className="text-action share-action" type="button" onClick={onShare} aria-label={t.shareEvent} title={t.shareEvent}>✉ <span>{t.shareEvent}</span></button>
        {event.recurrence && <button className="text-action" type="button" onClick={onEditOccurrence}>{t.editThisDay}</button>}
        {isOwner && <>
          <button className="text-action" type="button" onClick={onEdit} aria-label={`${t.edit}: ${event.title}`}>{t.edit}</button>
          {event.recurrence && <button className="text-action delete-action" type="button" onClick={onDeleteOccurrence}>{t.deleteOccurrence}</button>}
          <button className="text-action delete-action" type="button" onClick={onDelete} aria-label={`${t.delete}: ${event.title}`}>{t.delete}</button>
        </>}
      </div>
    </article>
  )
}

function AdminPanel({ language, t, currentUserId, onUsersChanged, onBoardCreated }: { language: Language; t: Dictionary; currentUserId: string; onUsersChanged: () => void; onBoardCreated: (board: Board) => void }) {
  const [boards, setBoards] = useState<Board[]>([])
  const [users, setUsers] = useState<ManagedAccount[]>([])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(true)
  const [username, setUsername] = useState('')
  const [newBoardName, setNewBoardName] = useState('')
  const [creatingBoard, setCreatingBoard] = useState(false)
  const [displayName, setDisplayName] = useState('')
  const [initialPin, setInitialPin] = useState('')
  const [selectedBoards, setSelectedBoards] = useState<string[]>(['family'])
  const [submitting, setSubmitting] = useState(false)

  async function reload() {
    setLoading(true)
    setError('')
    try {
      const [availableBoards, managedUsers] = await Promise.all([api.adminBoards(), api.adminUsers()])
      setBoards(availableBoards)
      setUsers(managedUsers)
    } catch (loadError) {
      setError(messageFromError(loadError, t.requestFailed))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void reload() }, [])

  async function createBoard(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setCreatingBoard(true)
    setError('')
    try {
      const board = await api.createBoard(newBoardName.trim())
      setNewBoardName('')
      onBoardCreated(board)
      await reload()
    } catch (createError) {
      setError(messageFromError(createError, t.requestFailed))
    } finally {
      setCreatingBoard(false)
    }
  }

  async function createUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitting(true)
    setError('')
    setNotice('')
    try {
      await api.createUser({ username: username.trim(), displayName: displayName.trim(), initialPin, boardKeys: selectedBoards })
      setUsername('')
      setDisplayName('')
      setInitialPin('')
      setSelectedBoards(['family'])
      setNotice(t.accountCreated)
      await reload()
      onUsersChanged()
    } catch (createError) {
      setError(messageFromError(createError, t.requestFailed))
    } finally {
      setSubmitting(false)
    }
  }

  function toggleBoard(boardKey: string) {
    setSelectedBoards((current) => current.includes(boardKey)
      ? current.filter((key) => key !== boardKey)
      : [...current, boardKey])
  }

  return (
    <section className="admin-panel" aria-labelledby="adminPanelTitle">
      <h2 id="adminPanelTitle">{t.manageUsers}</h2>
      <form className="admin-create-form" onSubmit={(event) => void createBoard(event)}>
        <h3>{t.createBoard}</h3>
        <label className="form-field"><span>{t.boardName}</span><input value={newBoardName} onChange={(event) => setNewBoardName(event.target.value)} maxLength={100} required /></label>
        <button className="secondary-button" type="submit" disabled={creatingBoard || !newBoardName.trim()}>{t.createBoard}</button>
      </form>
      <form className="admin-create-form" onSubmit={createUser}>
        <h3>{t.createUser}</h3>
        <p className="auth-help">{t.createUserHelp}</p>
        <div className="admin-form-grid">
          <label className="form-field"><span>{t.username}</span><input value={username} onChange={(event) => setUsername(event.target.value)} minLength={3} maxLength={30} pattern="[a-zA-Z0-9._-]{3,30}" required /></label>
          <label className="form-field"><span>{t.userName}</span><input value={displayName} onChange={(event) => setDisplayName(event.target.value)} maxLength={80} required /></label>
          <label className="form-field"><span>{t.initialPin}</span><input type="password" inputMode="numeric" pattern="[0-9]{4}" value={initialPin} onChange={(event) => setInitialPin(event.target.value.replace(/\D/g, '').slice(0, 4))} required /></label>
        </div>
        <fieldset className="board-grants">
          <legend>{t.grantBoards}</legend>
          {boards.map((board) => (
            <label key={board.id}>
              <input type="checkbox" checked={selectedBoards.includes(board.key)} onChange={() => toggleBoard(board.key)} />
              {board.key === 'family' ? t.boardFamily : board.key === 'private' ? t.boardPrivate : board.name}
            </label>
          ))}
        </fieldset>
        {error && <p className="form-error" role="alert">{error}</p>}
        {notice && <p className="success-note" role="status">{notice}</p>}
        <button className="primary-button" type="submit" disabled={submitting || selectedBoards.length === 0}>{submitting ? t.loading : t.createUser}</button>
      </form>

      <div className="managed-users">
        <h3>{t.users}</h3>
        {loading ? <p>{t.loading}</p> : users.length === 0 ? <p>{t.noUsers}</p> : users.map((user) => (
          <ManagedUserRow key={user.id} user={user} boards={boards} language={language} t={t}
            isCurrentUser={user.id === currentUserId}
            onSaved={async () => { await reload(); onUsersChanged() }}
            onDeleted={() => setNotice(t.userDeleted)}
            onError={setError} />
        ))}
        {error && <p className="form-error" role="alert">{error}</p>}
      </div>
    </section>
  )
}

function ManagedUserRow({
  user,
  boards,
  isCurrentUser,
  t,
  onSaved,
  onDeleted,
  onError,
}: {
  user: ManagedAccount
  boards: Board[]
  language: Language
  isCurrentUser: boolean
  t: Dictionary
  onSaved: () => Promise<void>
  onDeleted: () => void
  onError: (message: string) => void
}) {
  const [selectedBoards, setSelectedBoards] = useState(user.boards.map((board) => board.key))
  const [resetPin, setResetPin] = useState('')
  const [username, setUsername] = useState(user.username)
  const [displayName, setDisplayName] = useState(user.displayName)
  const [admin, setAdmin] = useState(user.admin)
  const [working, setWorking] = useState(false)

  function toggleBoard(boardKey: string) {
    setSelectedBoards((current) => current.includes(boardKey)
      ? current.filter((key) => key !== boardKey)
      : [...current, boardKey])
  }

  async function perform(action: () => Promise<unknown>) {
    setWorking(true)
    onError('')
    try {
      await action()
      await onSaved()
    } catch (error) {
      onError(messageFromError(error, t.requestFailed))
    } finally {
      setWorking(false)
    }
  }

  return (
    <article className={`managed-user${user.enabled ? '' : ' is-disabled'}`}>
      <div className="managed-user-heading">
        <div><strong>{user.displayName}</strong><span>@{user.username}</span></div>
        {!user.enabled && <span className="status-badge">{t.accountDisabled}</span>}
      </div>
      <form className="managed-user-profile-form" onSubmit={(event) => {
        event.preventDefault()
        void perform(() => api.updateUserProfile(user.id, { username, displayName, admin }))
      }}>
        <label className="form-field"><span>{t.username}</span><input value={username} onChange={(event) => setUsername(event.target.value)} minLength={3} maxLength={30} pattern="[a-zA-Z0-9._-]{3,30}" required disabled={working || isCurrentUser} /></label>
        <label className="form-field"><span>{t.userName}</span><input value={displayName} onChange={(event) => setDisplayName(event.target.value)} maxLength={80} required disabled={working} /></label>
        <label className="managed-admin-toggle"><input type="checkbox" checked={admin} onChange={(event) => setAdmin(event.target.checked)} disabled={working || isCurrentUser} />{t.adminRole}</label>
        <button className="secondary-button" type="submit" disabled={working}>{t.saveUser}</button>
      </form>
      <fieldset className="board-grants" disabled={working}>
        <legend>{t.userAccess}</legend>
        {boards.map((board) => (
          <label key={board.id}>
            <input type="checkbox" checked={selectedBoards.includes(board.key)} onChange={() => toggleBoard(board.key)} />
            {board.key === 'family' ? t.boardFamily : board.key === 'private' ? t.boardPrivate : board.name}
          </label>
        ))}
      </fieldset>
      <button className="secondary-button" type="button" disabled={working} onClick={() => void perform(() => api.updateUserBoards(user.id, selectedBoards))}>{t.saveAccess}</button>
      <form className="reset-pin-form" onSubmit={(event) => {
        event.preventDefault()
        if (!/^\d{4}$/.test(resetPin)) return
        void perform(async () => {
          const result = await api.resetPin(user.id, resetPin)
          setResetPin('')
          return result
        })
      }}>
        <label className="visually-hidden" htmlFor={`reset-pin-${user.id}`}>{t.initialPin}</label>
        <input id={`reset-pin-${user.id}`} type="password" inputMode="numeric" pattern="[0-9]{4}" value={resetPin} onChange={(event) => setResetPin(event.target.value.replace(/\D/g, '').slice(0, 4))} placeholder={t.initialPin} required disabled={working || isCurrentUser} />
        <button className="secondary-button" type="submit" disabled={working || isCurrentUser}>{t.resetUserPin}</button>
      </form>
      <button className="text-action" type="button" disabled={working || isCurrentUser} onClick={() => void perform(() => api.updateUserStatus(user.id, !user.enabled))}>
        {user.enabled ? t.disableUser : t.enableUser}
      </button>
      <button className="text-action delete-user-action" type="button" disabled={working || isCurrentUser} onClick={() => {
        if (window.confirm(t.deleteUserConfirm)) {
          void perform(async () => {
            await api.deleteUser(user.id)
            onDeleted()
          })
        }
      }}>{t.deleteUser}</button>
    </article>
  )
}

export default App
