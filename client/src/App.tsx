import { BoardChat } from './BoardChat'
import { flushSync } from 'react-dom'
import { BoardAnimal, useBoardDisplay } from './BoardDisplay'
import { StickerBoard } from './StickerBoard'
import { TaskList } from './TaskList'
import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import { api, ApiError, type Account, type Board, type BoardMember, type DutyTemplate, type ManagedAccount } from './api'
import { copy, type Dictionary } from './copy'
import {
  addDays,
  calendarMonth,
  formatCalendarDate,
  fromDateKey,
  getWeekStart,
  toDateKey,
  weekdayDateFrom,
  type CalendarSystem,
  type Language,
} from './dateUtils'
import type { BoardId, CalendarEvent, EventConflict, PeriodKey } from './storage'
import './App.css'

interface EventDraft {
  title: string
  date: string
  startTime: string
  endTime: string
  period: PeriodKey
  duty: boolean
  recurrence: 'none' | 'daily' | 'weekly' | 'range'
  endDate: string
  templateId: string
  assignedUserId: string | null
  participantIds: string[]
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
  const location = window.location
  const requested = new URLSearchParams(location.protocol === 'file:' ? location.hash.slice(1) : location.search).get('board')
  return availableBoards.find((board) => board.id === requested)?.id ?? availableBoards[0]?.id ?? ''
}

function App({ previewBar }: { previewBar?: (language: Language, signedOut?: boolean) => ReactNode }) {
  const [language, setLanguage] = useState<Language>('he')
  const [calendarSystem, setCalendarSystem] = useState<CalendarSystem>('hebrew')
  const [dayIndex, setDayIndex] = useState(() => new Date().getDay())
  const [weekStart, setWeekStart] = useState(() => getWeekStart(new Date()))
  const [authState, setAuthState] = useState<AuthState>('loading')
  const [authError, setAuthError] = useState('')
  const [account, setAccount] = useState<Account | null>(null)
  const [boards, setBoards] = useState<Board[]>([])
  const [boardMembers, setBoardMembers] = useState<BoardMember[]>([])
  const [membersLoading, setMembersLoading] = useState(false)
  const untimedKeys = ['ironing', 'hang-laundry', 'wash-friday', 'wash-motzaei-shabbat']
  const [dutyTemplates, setDutyTemplates] = useState<DutyTemplate[]>([])
  const [savingEvent, setSavingEvent] = useState(false)
  const saveInProgress = useRef(false)
  const saveToListOnConfirm = useRef(false)
  const [boardId, setBoardId] = useState<BoardId>('')
  const [activePage, setActivePage] = useState<'calendar' | 'members' | 'display'>('calendar')
  const { preferences, toggle } = useBoardDisplay(account?.id, Boolean(previewBar))
  const displayTitle = language === 'he' ? 'הגדרות תצוגה' : 'Display settings'
  const [events, setEvents] = useState<CalendarEvent[]>([])
  const [eventsLoading, setEventsLoading] = useState(false)
  const [eventsError, setEventsError] = useState('')
  const [saveWarning, setSaveWarning] = useState<EventConflict | null>(null)
  const [search, setSearch] = useState('')
  const [printing, setPrinting] = useState(false)
  const [eventModalOpen, setEventModalOpen] = useState(false)
  const [sabbathWarningOpen, setSabbathWarningOpen] = useState(false)
  const [editingEventId, setEditingEventId] = useState<string | null>(null)
  const [savedChatEvent, setSavedChatEvent] = useState<CalendarEvent | null>(null)
  const reviewingChat = useRef(false)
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
    duty: false,
    recurrence: 'none',
    endDate: '',
    templateId: '',
    assignedUserId: null,
    participantIds: [],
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
  const [todayKey, setTodayKey] = useState(() => toDateKey(new Date()))
  useEffect(() => {
    const refreshToday = () => setTodayKey(toDateKey(new Date()))
    const timer = window.setInterval(refreshToday, 60000)
    window.addEventListener('focus', refreshToday)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', refreshToday)
    }
  }, [])
  function goToToday() {
    const now = new Date()
    setTodayKey(toDateKey(now))
    setDayIndex(now.getDay())
    setWeekStart(getWeekStart(now))
  }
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
  const searchLocale = language === 'he' ? 'he-IL' : 'en-US'
  const normalizedSearch = search.trim().toLocaleLowerCase(searchLocale)
  const matchesSearch = (event: CalendarEvent) => {
    if (printing || normalizedSearch === '') return false
    const linkedNames = [
      event.creatorName,
      event.assignedUserName,
      ...event.participants.map(participant => participant.displayName),
      event.assignedUserId
        ? boardMembers.find(member => member.id === event.assignedUserId)?.displayName
        : null,
    ].filter((name): name is string => Boolean(name))
    return [event.title, ...linkedNames].some(value =>
      value.toLocaleLowerCase(searchLocale).includes(normalizedSearch))
  }
  const visibleEvents = weekEvents
  const rows: { key: string; label: string; period?: PeriodKey; memberId?: string; events: CalendarEvent[] }[] = []
  if (preferences.groupByUser) {
    const members = new Map(boardMembers.map(member => [member.id, member.displayName]))
    const byUser = new Map<string, CalendarEvent[]>()
    for (const event of visibleEvents) {
      const people = new Map(event.participants.map(person => [person.id, person.displayName]))
      if (event.assignedUserId) people.set(event.assignedUserId, event.assignedUserName ?? event.assignedUserId)
      if (!people.size) people.set(event.creatorId, event.creatorName)
      for (const [id, name] of people) {
        if (!members.has(id)) members.set(id, name)
        const entries = byUser.get(id) ?? []
        entries.push(event)
        byUser.set(id, entries)
      }
    }
    for (const [id, label] of members) rows.push({ key: id, label, memberId: id, events: byUser.get(id) ?? [] })
  } else {
    for (const period of periods) rows.push({ key: period, label: t.periodNames[period], period, events: visibleEvents.filter(event => event.period === period) })
  }
  const secondarySystem: CalendarSystem = calendarSystem === 'hebrew' ? 'gregorian' : 'hebrew'
  const draftWeekStart = getWeekStart(fromDateKey(draft.date))
  const startsAtWeekStart = draft.recurrence === 'none' || (draft.duty && draft.recurrence !== 'range' && !editingEventId)
  const showDateField = !!editingOccurrenceDate || !draft.date || draft.selectedDays.length <= 1 || draft.recurrence === 'range'
  const dayDates = weekdayKeys.map((weekday, index) => {
    if (!draft.date) return ''
    const date = startsAtWeekStart ? toDateKey(addDays(draftWeekStart, index)) : weekdayDateFrom(draft.date, weekday)
    return draft.recurrence !== 'none' && draft.endDate && date > draft.endDate ? '' : date
  })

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
    setSaveWarning(null)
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
      goToToday()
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
    goToToday()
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
    if (url.protocol === 'file:') {
      url.hash = new URLSearchParams({ board: nextBoardId }).toString()
      window.history.replaceState(null, '', url)
      return
    }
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
      await api.sendBoardEmail(activeBoard.id, boardShareRecipient.trim(), weekStartKey, language, preferences.hideCreators)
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
    reviewingChat.current = false
    setEventModalOpen(false)
    setSabbathWarningOpen(false)
    setEditingEventId(null)
    setEditingOccurrenceDate(null)
    setFormError('')
  }

  function openNewEvent(date = toDateKey(days[dayIndex]), period: PeriodKey = 'morning', memberId?: string) {
    const startTime = period === 'morning' ? '09:00' : period === 'lunch' ? '13:00' : '18:00'
    const endTime = period === 'morning' ? '10:00' : period === 'lunch' ? '14:00' : '19:00'
    setDraft({
      title: '',
      date,
      startTime,
      endTime,
      period,
      duty: false,
      recurrence: 'none',
      endDate: '',
      templateId: '',
      assignedUserId: null,
      participantIds: memberId ? [memberId] : [],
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
      duty: event.duty,
      recurrence: event.recurrence ?? 'none',
      endDate: event.endDate ?? '',
      templateId: '',
      assignedUserId: occurrenceOnly ? event.assignedUserId : event.seriesAssigneeId,
      participantIds: event.participants.map((participant) => participant.id),
      color: event.color,
      selectedDays: occurrenceOnly ? [fromDateKey(event.date).getDay()]
        : event.weekdays?.length ? event.weekdays.map((day) => weekdayKeys.indexOf(day))
        : event.recurrence === 'range' ? [0, 1, 2, 3, 4, 5, 6]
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
      duty: draft.duty,
      endDate: draft.recurrence === 'none' ? null : draft.endDate || null,
      assignedUserId: draft.assignedUserId,
      participantIds: draft.participantIds,
      color: draft.color,
      weekdays: draft.recurrence === 'none' ? [] : draft.selectedDays.map((day) => weekdayKeys[day]),
    }

    try {
      if (addToList && draft.duty && (draft.recurrence === 'daily' || draft.recurrence === 'weekly') && !draft.templateId) {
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
      const saved: CalendarEvent[] = []
      if (editingEventId && editingOccurrenceDate) {
        saved.push(await api.updateEventOccurrence({
          ...values, id: editingEventId, date: editingOccurrenceDate,
        }))
      } else if (draft.recurrence === 'none') {
        const selectedDates = draft.selectedDays.map((day) => dayDates[day])
        if (editingEventId) {
          const date = selectedDates.shift()!
          saved.push(await api.updateEvent({ ...values, date, id: editingEventId }))
        }
        saved.push(...await Promise.all(selectedDates.map((date) => api.createEvent(activeBoard.id, { ...values, date }))))
      } else if (editingEventId) {
        saved.push(await api.updateEvent({ ...values, id: editingEventId }))
      } else {
        saved.push(await api.createEvent(activeBoard.id, {
          ...values, date: startsAtWeekStart ? toDateKey(draftWeekStart) : draft.date,
        }))
      }
      if (reviewingChat.current) setSavedChatEvent(saved.length === 1 ? saved[0] : null)
      setSaveWarning(saved.find((event) => event.conflict)?.conflict ?? null)
      closeEventModal()
      try {
        const refreshed = await api.events(activeBoard.id, weekStartKey, weekEndKey)
        flushSync(() => setEvents(refreshed))
        const savedIds = new Set(saved.map(item => item.id))
        for (const item of refreshed) {
          if (savedIds.has(item.id) && (!editingOccurrenceDate || editingOccurrenceDate === item.date)) {
            void animateCard(item, item.id === editingEventId ? 'rainbow' : 'hang')
          }
        }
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
    const scheduledDays = editingOccurrenceDate ? draft.selectedDays : draft.selectedDays.filter((day) => dayDates[day])
    if (!scheduledDays.length) {
      setFormError(t.noDaysInRange)
      return
    }
    if (scheduledDays.includes(6) && draft.recurrence !== 'daily') {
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
      await Promise.all(events.filter(item => item.id === event.id).map(item => animateCard(item, 'eat')))
      setEvents(current => current.filter(item => item.id !== event.id))
      setSaveWarning(null)
      setEvents(await api.events(event.boardId, weekStartKey, weekEndKey))
    } catch (error) {
      setEventsError(messageFromError(error, t.requestFailed))
    }
  }

  async function moveEventToDate(event: CalendarEvent, targetDate: string) {
    if (!activeBoard || event.date === targetDate) return
    if (!window.confirm(event.recurrence ? t.moveDutyConfirm : t.moveConfirm)) return

    try {
      if (event.recurrence) {
        await api.moveEventOccurrence(event, targetDate)
      } else {
        await api.updateEvent({
          id: event.id,
          boardId: event.boardId,
          title: event.title,
          date: targetDate,
          startTime: event.startTime,
          endTime: event.endTime,
          period: event.period,
          recurrence: null,
          duty: event.duty,
          endDate: null,
          weekdays: [],
          assignedUserId: event.assignedUserId,
          color: event.color,
          participantIds: event.participants.map((participant) => participant.id),
        })
      }
      setEvents(await api.events(activeBoard.id, weekStartKey, weekEndKey))
      setSaveWarning(null)
    } catch (error) {
      setEventsError(messageFromError(error, t.moveFailed))
    }
  }

  async function deleteOccurrence(event: CalendarEvent, fromThisDay: boolean) {
    if (!window.confirm(fromThisDay ? t.stopFromDayConfirm : t.deleteOccurrenceConfirm)) return
    try {
      await api.deleteEventOccurrence(event, fromThisDay)
      const removed = (item: CalendarEvent) => item.id === event.id &&
        (fromThisDay ? item.date >= event.date : item.date === event.date)
      await Promise.all(events.filter(removed).map(item => animateCard(item, 'eat')))
      setEvents(current => current.filter(item => !removed(item)))
      setSaveWarning(null)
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
      setSaveWarning(updated.conflict)
      setEvents(await api.events(event.boardId, weekStartKey, weekEndKey))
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

  function withPreviewBar(page: ReactNode) {
    return <>{previewBar?.(language, authState === 'signed-out')}{page}</>
  }

  if (authState === 'signed-out') {
    return withPreviewBar(
      <LoginScreen
        language={language}
        onLanguageChange={setLanguage}
        error={authError}
        onSubmit={handleLogin}
      />
    )
  }

  if (account?.pinChangeRequired) {
    return withPreviewBar(
      <ChangePinScreen
        language={language}
        onLanguageChange={setLanguage}
        error={authError}
        onSubmit={handleChangePin}
        onLogout={handleLogout}
      />
    )
  }

  return withPreviewBar(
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
          <button type="button" className={`sidebar-link${activePage === 'display' ? ' active' : ''}`}
            aria-current={activePage === 'display' ? 'page' : undefined} onClick={() => setActivePage('display')}>
            <span aria-hidden="true">⚙</span>{displayTitle}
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

      {activeBoard && activePage === 'calendar' && <BoardChat key={activeBoard.id} board={activeBoard.id} boardName={getBoardName(activeBoard)} he={language === 'he'} saved={savedChatEvent} review={(event, existing) => {
        const date = fromDateKey(event.date)
        setWeekStart(getWeekStart(date))
        setDayIndex(date.getDay())
        if (existing) openEditEvent(existing)
        else {
          setSavedChatEvent(null)
          openNewEvent(event.date, periodForTime(event.startTime))
        }
        reviewingChat.current = true
        setDraft(previous => ({
          ...previous, title: event.title, date: event.date, selectedDays: [date.getDay()],
          startTime: displayTime(event.startTime), endTime: displayTime(event.endTime),
          period: periodForTime(event.startTime), recurrence: event.weekly ? 'weekly' : 'none',
        }))
      }}/>}
      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumbs">
            <span>{t.workspace}</span><span aria-hidden="true">/</span>
            <span>{activeBoard ? getBoardName(activeBoard) : t.workspace}</span>
            <span aria-hidden="true">/</span><span>{activePage === 'display' ? displayTitle : activePage === 'calendar' ? t.calendar : t.members}</span>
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
            <button className="secondary-button" type="button" onClick={goToToday}>{t.thisWeek}</button>
            <button className="secondary-button print-week-button" type="button" onClick={() => setPrinting(true)} disabled={!activeBoard || eventsLoading || printing}>{t.printWeek}</button>
          </div>
        </section>

        <section className="summary">
          <p className="summary-copy">
            <strong>{weekEvents.length}</strong> {t.eventCount}
          </p>
          <div className="summary-tools">
            <button className="secondary-button" type="button" onClick={shareBoardByEmail} disabled={!activeBoard}>{t.shareBoard}</button>
            <label className="visually-hidden" htmlFor="calendarSearch">{t.search}</label>
            <input id="calendarSearch" className="search-input" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t.search} />
          </div>
        </section>

        {saveWarning && (
          <div className="save-warning" role="status">
            <span>
              <strong>{t.savedWithConflict}</strong> · <bdi>{saveWarning.userName}</bdi> · <bdi>{saveWarning.title}</bdi> · <bdi>{formatCalendarDate(fromDateKey(saveWarning.date), calendarSystem, language)}</bdi>
            </span>
            <button className="text-action" type="button" onClick={() => setSaveWarning(null)}>{t.close}</button>
          </div>
        )}
        {eventsLoading && <p className="loading-note">{t.loading}</p>}

        <div className="day-picker" role="group" aria-label={t.calendar}>
          {days.map((date, index) => {
            const key = toDateKey(date)
            const match = weekEvents.some(event => event.date === key && matchesSearch(event))
            return (
              <button key={key} type="button" aria-pressed={index === dayIndex}
                aria-current={key === todayKey ? 'date' : undefined}
                aria-label={t.days[index] + ' ' + formatCalendarDate(date, calendarSystem, language)}
                className={match ? 'day-match' : undefined} onClick={() => setDayIndex(index)}>
                {language === 'he' ? t.days[index].replace('יום ', '') : t.days[index].slice(0, 3)}
                <strong>{date.getDate()}</strong>
              </button>
            )
          })}
        </div>
        <div className="calendar-with-tasks">
        <div className="task-calendar" dir={language === 'he' ? 'rtl' : 'ltr'}>
        <StickerBoard key={`${account?.id}-${boardId}-${weekStartKey}`} board={boardId} week={weekStartKey}
          hebrew={language === 'he'} motion={preferences.events} label={t.calendar} hideStickers={preferences.hideStickers}>
          <table className="calendar-table" dir={calendarSystem === 'gregorian' ? 'ltr' : 'rtl'}>
            <thead>
              <tr>
                <th className="period-heading" scope="col" />
                {days.map((date, index) => {
                  const isSabbath = date.getDay() === 6
                  return (
                    <th data-selected={index === dayIndex} aria-current={toDateKey(date) === todayKey ? 'date' : undefined} className={`day-heading${isSabbath ? ' sabbath-cell' : ''}`} scope="col" key={toDateKey(date)}>
                      <span className="day-name">{t.days[index]}</span>
                      <span className="day-date"><bdi>{formatCalendarDate(date, calendarSystem, language)}</bdi></span>
                      <span className="day-date-secondary"><bdi>{formatCalendarDate(date, secondarySystem, language)}</bdi></span>
                    </th>
                  )
                })}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ key, label, period, memberId, events: rowEvents }) => (
                <tr key={key}>
                  <th className="period-label" scope="row">
                    {period && <span className="period-icon" aria-hidden="true">{period === 'morning' ? '☀' : period === 'lunch' ? '◷' : '☾'}</span>}
                    <bdi>{label}</bdi>
                  </th>
                  {days.map((date) => {
                    const dateKey = toDateKey(date)
                    const cellEvents = rowEvents
                      .filter((event) => event.date === dateKey)
                      .sort((first, second) => first.startTime.localeCompare(second.startTime))
                    const isSabbath = date.getDay() === 6
                    return (
                      <td data-selected={date.getDay() === dayIndex} className={`period-cell${isSabbath ? ' sabbath-cell' : ''}`} key={`${dateKey}-${period}`}
                        data-date={dateKey}
                        onDragOver={(e) => {
                          if (e.dataTransfer.types.includes('text/plain')) e.preventDefault()
                        }}
                        onDrop={(e) => {
                          e.preventDefault()
                          const draggedCard = e.dataTransfer.getData('text/plain')
                          const event = visibleEvents.find((item) => cardId(item) === draggedCard && item.creatorId === account?.id)
                          if (event) void moveEventToDate(event, dateKey)
                        }}
                        onClick={(clickEvent) => {
                          if (!(clickEvent.target as HTMLElement).closest('.event-card, button, select')) openNewEvent(dateKey, period, memberId)
                        }}>
                        {cellEvents.length === 0
                          ? <span className="empty-cell" aria-hidden="true" />
                          : <div className="event-list">{cellEvents.map((event) => (
                            <EventCard
                              key={`${event.id}-${event.date}`}
                              event={event}
                              isSearchMatch={matchesSearch(event)}
                              isOwner={event.creatorId === account?.id}
                              hideCreators={preferences.hideCreators}
                              hideDutyFrequency={preferences.hideDutyFrequency}
                              language={language}
                              members={boardMembers}
                              onEdit={() => openEditEvent(event)}
                              onEditOccurrence={() => openEditEvent(event, true)}
                              onDelete={() => void deleteEvent(event)}
                              onDeleteOccurrence={(fromThisDay) => void deleteOccurrence(event, fromThisDay)}
                              onAssign={(assignedUserId) => void assignEventOccurrence(event, assignedUserId)}
                              onShare={() => setSharedEvent(event)}
                            />
                          ))}</div>}
                        <button className="cell-add-button" type="button" aria-label={`${t.addEvent}: ${t.days[date.getDay()]}, ${formatCalendarDate(date, calendarSystem, language)}, ${label}`}
                          onClick={() => openNewEvent(dateKey, period, memberId)}>+</button>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          {!printing && (preferences.butterflies || preferences.squirrel) &&
            <BoardAnimal key={`${preferences.butterflies}-${preferences.squirrel}`}
              butterflies={preferences.butterflies} squirrels={preferences.squirrel} />}
        </StickerBoard>
        </div>
        {activeBoard && <TaskList presets={dutyTemplates.filter(item => untimedKeys.includes(item.key))} key={`${activeBoard.id}-${weekStartKey}`} week={weekStartKey} members={boardMembers} board={activeBoard.id} he={language === 'he'} search={search} searchLocale={searchLocale} />}
        </div>
        {account?.admin && <AdminPanel language={language} t={t} currentUserId={account.id} onBoardCreated={(board) => {
          setBoards((current) => [...current, board])
          selectBoard(board.id)
        }} onUsersChanged={() => {
          if (boardId) void api.boardMembers(boardId).then(setBoardMembers).catch(() => {})
        }} />}
          </>
        ) : (
          activePage === 'members' ? <MembersPanel members={boardMembers} loading={membersLoading} t={t} /> :
          <section className="display-settings">
            <h1>{displayTitle}</h1>
            <div className="display-selectors">
              <label htmlFor="boardSelect">{t.workspace}</label>
              <select id="boardSelect" className="board-select" value={boardId} onChange={(event) => selectBoard(event.target.value)}>
                {boards.map((board) => <option value={board.id} key={board.id}>{getBoardName(board)}</option>)}
              </select>
              <label htmlFor="calendarSelect">{language === 'he' ? 'שיטת תאריך' : 'Date system'}</label>
              <select id="calendarSelect" className="board-select" value={calendarSystem} onChange={(event) => setCalendarSystem(event.target.value as CalendarSystem)}>
                <option value="hebrew">{t.hebrew}</option>
                <option value="gregorian">{t.gregorian}</option>
              </select>

              <label htmlFor="groupSelect">{language === 'he' ? 'קיבוץ שורות בלוח השבועי' : 'Weekly row grouping'}</label>
              <select id="groupSelect" className="board-select"
                value={preferences.groupByUser ? 'user' : 'period'} onChange={() => toggle('groupByUser')}>
                <option value="period">{language === 'he' ? 'לפי חלקי היום' : 'By time of day'}</option>
                <option value="user">{language === 'he' ? 'לפי משתמש' : 'By user'}</option>
              </select>
            </div>
            {([
              ['butterflies', language === 'he' ? 'פרפרים שעפים ונחים על אירועים' : 'Butterflies that land on events'],
              ['squirrel', language === 'he' ? 'סנאים שקופצים ואוספים אגוזים בין האירועים' : 'Squirrels hopping and gathering nuts between events'],
              ['events', language === 'he' ? 'הנפשות ביצירה, בעריכה ובמחיקה של אירועים' : 'Animate event creation, edits and deletion'],
              ['hideStickers', language === 'he' ? 'הסתרת מדבקות מהלוח ומהדפסה' : 'Hide stickers in the board and printout'],
              ['hideCreators', language === 'he' ? 'הסתרת שמות היוצרים של אירועים ותורנויות' : 'Hide creator names for events and duties'],
              ['hideDutyFrequency', language === 'he' ? 'הסתרת התוויות ״תורנות יומית״ ו״תורנות שבועית״' : 'Hide daily and weekly duty labels'],
            ] as const).map(([name, label]) => <label key={name}>
              <input type="checkbox" checked={preferences[name]} onChange={() => toggle(name)} />{label}
            </label>)}
          </section>
        )}
      </main>

      {eventModalOpen && (
        <div className="modal-backdrop" onClick={(event) => { if (event.target === event.currentTarget) closeEventModal() }}>
          <form className="dialog-card event-editor" role="dialog" aria-modal="true" aria-labelledby="eventDialogTitle" onSubmit={handleEventSubmit}>
            <h2 id="eventDialogTitle">{editingOccurrenceDate ? t.editThisDay : editingEventId ? t.editEvent : t.newEvent}</h2>
            {!editingOccurrenceDate && <label className="form-field">
              <span>{t.itemType}</span>
              <select
                value={draft.duty ? 'duty' : 'event'}
                onChange={(event) => setDraft((current) => ({
                  ...current,
                  duty: event.target.value === 'duty',
                  recurrence: event.target.value === 'duty' ? 'daily' : 'none',
                  endDate: '',
                  selectedDays: event.target.value === 'duty' ? [0, 1, 2, 3, 4, 5] : [fromDateKey(current.date).getDay()],
                  templateId: '',
                  assignedUserId: event.target.value === 'duty' ? current.assignedUserId : null,
                }))}
              >
                <option value="event">{t.eventType}</option>
                <option value="duty">{t.dutyType}</option>
              </select>
            </label>}
            {draft.duty && (
              <>
                {!editingEventId && (
                  <label className="form-field">
                    <span>{t.dutyTemplate}</span>
                    <select value={draft.templateId} onChange={(event) => applyDutyTemplate(event.target.value)}>
                      <option value="">{t.customDuty}</option>
                      {dutyTemplates.filter(item => !untimedKeys.includes(item.key)).map((template) => (
                        <option value={template.id} key={template.id}>
                          {template.title}{template.defaultAssigneeName ? ` · ${template.defaultAssigneeName}` : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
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
            {!editingOccurrenceDate && (
              <fieldset className="form-field event-participants-field">
                <legend>{t.eventParticipants}</legend>
                <div className="event-participant-options">
                  {boardMembers.map((member) => (
                    <label className="event-participant-option" key={member.id}>
                      <input
                        type="checkbox"
                        checked={draft.participantIds.includes(member.id)}
                        onChange={() => {
                          setDraft((current) => ({
                            ...current,
                            participantIds: current.participantIds.includes(member.id)
                              ? current.participantIds.filter((id) => id !== member.id)
                              : [...current.participantIds, member.id],
                          }))
                          setFormError('')
                        }}
                      />
                      <span>{member.displayName}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            <label className="form-field">
              <span>{t.description}</span>
              <textarea ref={descriptionInput} value={draft.title} onChange={(event) => {
                setDraft((current) => ({ ...current, title: event.target.value, templateId: '' }))
                setFormError('')
              }} maxLength={180} required />
            </label>
            {!editingOccurrenceDate && (
              <>
                <label className="repeat-switch">
                  <input type="checkbox" role="switch" checked={draft.recurrence !== 'none'}
                    onChange={(event) => updateDraft('recurrence', event.target.checked ? 'weekly' : 'none')} />
                  {t.repeatEvent}
                </label>
                {draft.recurrence !== 'none' && (
                  <label className="form-field">
                    <span>{t.dutyFrequency}</span>
                    <select value={draft.recurrence}
                      onChange={(event) => setDraft((current) => ({
                        ...current,
                        recurrence: event.target.value as 'daily' | 'weekly' | 'range',
                        endDate: event.target.value === 'range' ? current.endDate || current.date
                          : current.recurrence === 'range' ? '' : current.endDate,
                        selectedDays: event.target.value === 'daily' ? [0, 1, 2, 3, 4, 5] : current.selectedDays,
                      }))}>
                      {draft.duty && <option value="daily">{t.daily}</option>}
                      <option value="weekly">{t.weeklyEvent}</option>
                      <option value="range">{t.dateRange}</option>
                    </select>
                  </label>
                )}
              </>
            )}
            {showDateField && (
              <CalendarDateField
                label={!editingOccurrenceDate && (draft.recurrence === 'range' || (!draft.duty && draft.recurrence === 'weekly')) ? t.startDate : t.date}
                value={draft.recurrence === 'none' ? dayDates[draft.selectedDays[0]] ?? draft.date : draft.date}
                system={calendarSystem} language={language} disabled={!!editingOccurrenceDate}
                onChange={(date) => {
                  setDraft((current) => ({
                    ...current, date,
                    endDate: current.endDate && current.endDate < date ? date : current.endDate,
                    selectedDays: current.recurrence === 'none' ? [fromDateKey(date).getDay()] : current.selectedDays,
                  }))
                  setFormError('')
                }}
              />
            )}
            {!editingOccurrenceDate && draft.recurrence !== 'none' && (draft.recurrence === 'range' || draft.endDate) && (
              <CalendarDateField label={t.endDate} value={draft.endDate} min={draft.date}
                system={calendarSystem} language={language} onChange={(date) => updateDraft('endDate', date)} />
            )}
            {!editingOccurrenceDate && <fieldset className="weekday-picker">
              <legend>{t.chooseDays}</legend>
              {t.days.map((dayName, index) => <label key={index}>
                <input type="checkbox" checked={draft.selectedDays.includes(index)}
                  disabled={draft.recurrence === 'daily' && index === 6}
                  onChange={(event) => setDraft((current) => ({ ...current,
                    selectedDays: event.target.checked ? [...current.selectedDays, index].sort()
                      : current.selectedDays.filter((day) => day !== index),
                  }))} />
                <span>{dayName}</span>
                {draft.selectedDays.includes(index) && draft.date && (
                  dayDates[index] ? (
                    <time dateTime={dayDates[index]}>
                      <bdi>{formatCalendarDate(fromDateKey(dayDates[index]), calendarSystem, language)}</bdi>
                    </time>
                  ) : <span className="outside-range">{t.outsideRange}</span>
                )}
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
              {draft.duty && (draft.recurrence === 'daily' || draft.recurrence === 'weekly') && !editingEventId && !draft.templateId && <button className="secondary-button" type="submit" data-save-to-list="true" disabled={savingEvent}>{t.addDutyToList}</button>}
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
            {previewBar ? <p className="share-help">{language === 'he'
              ? 'אפשר לשמור את השבוע כקובץ PDF דרך חלון ההדפסה. שיתוף בקישור ובדוא״ל זמין בלוח המותקן.'
              : 'Save this week as a PDF using the print dialog. Email and link sharing are available on the installed board.'}</p> : <>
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
            </>}
            <button className="secondary-button" type="button" disabled={eventsLoading || printing}
              onClick={() => { setBoardShareOpen(false); setPrinting(true) }}>{t.saveBoardPdf}</button>
            {!previewBar && <>
            <p className="share-help">{t.attachPdfNote}</p>
            <label className="form-field share-link-field">
              <span>{t.boardLink}</span>
              <input ref={boardShareInput} type="text" value={boardShareUrl.toString()} readOnly onFocus={(event) => event.currentTarget.select()} />
            </label>
            {boardShareIsLocal && <p className="future-note">{t.boardLocalLinkNote}</p>}
            </>}
            <div className="dialog-actions">
              {!previewBar && <button className="primary-button" type="button" onClick={() => void copyBoardShareUrl()}>{t.copyBoardLink}</button>}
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

function CalendarDateField({ label, value, min, system, language, disabled, onChange }: {
  label: string
  value: string
  min?: string
  system: CalendarSystem
  language: Language
  disabled?: boolean
  onChange: (date: string) => void
}) {
  const t = copy[language]
  const trigger = useRef<HTMLButtonElement>(null)
  const [view, setView] = useState<Date | null>(null)
  const month = view && calendarMonth(view, system, language)
  const rtl = system === 'hebrew'
  const displayDate = formatCalendarDate(fromDateKey(value), system, language, true)

  function close() {
    setView(null)
    trigger.current?.focus()
  }

  return (
    <div className="form-field"
      onPointerDown={(event) => {
        if (event.target instanceof HTMLButtonElement) event.target.focus({ preventScroll: true })
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setView(null)
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && month) {
          event.stopPropagation()
          close()
        }
      }}
    >
      <span>{label}</span>
      <button ref={trigger} type="button" className="secondary-button date-trigger"
        aria-label={`${label} ${displayDate}`} aria-expanded={!!month} disabled={disabled}
        onClick={() => setView(month ? null : fromDateKey(value))}
      >
        <bdi>{displayDate}</bdi><span aria-hidden="true">▦</span>
      </button>
      {month && (
        <div className="month-picker" dir={rtl ? 'rtl' : 'ltr'} role="group" aria-label={label}>
          <div className="month-heading">
            <button type="button" className="icon-button" aria-label={t.previousMonth}
              disabled={!!min && toDateKey(month.previous) < min}
              onClick={() => setView(month.previous)}>{rtl ? '›' : '‹'}</button>
            <strong aria-live="polite">{month.title}</strong>
            <button type="button" className="icon-button" aria-label={t.nextMonth}
              onClick={() => setView(month.next)}>{rtl ? '‹' : '›'}</button>
          </div>
          <div className="month-days">
            {t.days.map((day) => <span key={day}>{language === 'he' ? day.replace('יום ', '') : day.slice(0, 3)}</span>)}
            {month.days.map(({ date, label: day }, index) => {
              const key = toDateKey(date)
              return (
                <button type="button" key={key} disabled={!!min && key < min}
                  aria-label={formatCalendarDate(date, system, language, true)}
                  aria-pressed={key === value}
                  style={index === 0 ? { gridColumnStart: date.getDay() + 1 } : undefined}
                  onClick={() => { onChange(key); close() }}
                >{day}</button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

function cardId(event: CalendarEvent) {
  return `event-${event.boardId}-${event.id}-${event.date}`
}

async function animateCard(event: CalendarEvent, motion: 'hang' | 'eat' | 'rainbow') {
  const card = document.getElementById(cardId(event))
  if (!card || card.closest('[data-event-motion="false"]') || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  card.dataset.motion = motion
  const animations = card.getAnimations({ subtree: true }).filter(animation =>
    animation instanceof CSSAnimation && animation.animationName.startsWith('board-'))
  await Promise.allSettled(animations.map(animation => animation.finished))
  if (card.dataset.motion === motion) delete card.dataset.motion
}

function EventCard({
  event,
  isSearchMatch,
  isOwner,
  hideCreators,
  hideDutyFrequency,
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
  isSearchMatch: boolean
  isOwner: boolean
  hideCreators: boolean
  hideDutyFrequency: boolean
  language: Language
  members: BoardMember[]
  onEdit: () => void
  onEditOccurrence: () => void
  onDelete: () => void
  onDeleteOccurrence: (fromThisDay: boolean) => void
  onAssign: (assignedUserId: string | null) => void
  onShare: () => void
}) {
  const t = copy[language]
  const menuRef = useRef<HTMLDivElement>(null)
  const hideBadge = hideDutyFrequency && event.duty && (event.recurrence === 'daily' || event.recurrence === 'weekly')
  const touchTimer = useRef<number>(undefined)
  const assigneeName = members.find((member) => member.id === event.assignedUserId)?.displayName ?? event.assignedUserName

  function openMenu(x: number, y: number) {
    const menu = menuRef.current
    if (!menu) return
    menu.showPopover()
    const { width, height } = menu.getBoundingClientRect()
    const left = language === 'he' ? x - width : x
    menu.style.left = `${Math.max(8, Math.min(left, window.innerWidth - width - 8))}px`
    menu.style.top = `${Math.max(8, Math.min(y, window.innerHeight - height - 8))}px`
    menu.querySelector<HTMLElement>('select, button')?.focus({ preventScroll: true })
  }

  function cancelTouch() {
    window.clearTimeout(touchTimer.current)
  }

  useEffect(() => () => window.clearTimeout(touchTimer.current), [])

  return (
    <article
      id={cardId(event)}
      className={`event-card${event.duty ? ' is-duty' : ''}${event.color ? ' has-event-color' : ''}${isSearchMatch ? ' search-match' : ''}${event.conflict ? ' has-conflict' : ''}`}
      style={event.color ? { '--event-color': event.color } as CSSProperties : undefined}
      tabIndex={0}
      draggable={isOwner}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move'
        e.dataTransfer.setData('text/event-id', event.id)
        e.dataTransfer.setData('text/plain', cardId(event))
      }}
      onContextMenu={(e) => {
        e.preventDefault()
        cancelTouch()
        if (menuRef.current?.contains(e.target as Node)) return
        e.currentTarget.focus({ preventScroll: true })
        openMenu(e.clientX, e.clientY)
      }}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget || !(e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10'))) return
        e.preventDefault()
        const rect = e.currentTarget.getBoundingClientRect()
        openMenu(language === 'he' ? rect.right : rect.left, rect.top)
      }}
      onPointerDown={(e) => {
        if (e.pointerType !== 'touch' || menuRef.current?.contains(e.target as Node)) return
        const { clientX, clientY } = e
        touchTimer.current = window.setTimeout(() => openMenu(clientX, clientY), 500)
      }}
      onPointerMove={cancelTouch}
      onPointerCancel={cancelTouch}
      onPointerUp={cancelTouch}
    >
      <span className="event-actor" aria-hidden="true" />
      <div className="event-meta">
        {!hideCreators && (
          <span className="event-creator" style={getPersonColor(event.creatorId, event.creatorName)}>{event.creatorName}</span>
        )}
        <span className="event-time">{displayTime(event.startTime)}–{displayTime(event.endTime)}</span>
      </div>
      {(event.duty || event.recurrence) && !hideBadge && (
        <span className="duty-badge">
          {!event.recurrence ? t.dutyType : event.recurrence === 'range' ? t.dateRange : !event.duty ? t.weeklyEvent
            : event.recurrence === 'daily' ? t.dailyDuty : t.weeklyDuty}
        </span>
      )}
      {event.participants.length > 0 && (
        <div className="event-participants-list" aria-label={t.eventParticipants}>
          {event.participants.map((participant) => (
            <span
              className="event-participant-badge"
              key={participant.id}
              style={getPersonColor(participant.id, participant.displayName)}
            >
              {participant.displayName}
            </span>
          ))}
        </div>
      )}
      {event.duty && event.assignedUserId && (
        <span className="event-responsible-name" style={getPersonColor(event.assignedUserId)}>
          {assigneeName}
        </span>
      )}
      <p className="event-title">{event.title}</p>
      {event.conflict && (
        <p className="event-conflict">
          <span aria-hidden="true">⚠ </span>{t.eventConflict} · <bdi>{event.conflict.userName}</bdi>
        </p>
      )}
      <div ref={menuRef} popover="auto" className="event-actions" role="group" aria-label={event.title}
        onClick={(e) => {
          e.stopPropagation()
          if ((e.target as HTMLElement).closest('button')) e.currentTarget.hidePopover()
        }}
      >
        {event.duty && <label className="event-assignee">
          {t.responsiblePerson}
          <select
            value={event.assignedUserId ?? ''}
            onChange={(change) => {
              menuRef.current?.hidePopover()
              onAssign(change.target.value || null)
            }}
            aria-label={`${t.responsiblePerson}: ${event.title}`}
          >
            <option value="">{t.unassigned}</option>
            {members.map((member) => (
              <option value={member.id} key={member.id}>{member.displayName}</option>
            ))}
          </select>
        </label>}
        <button className="text-action" type="button" onClick={onShare}>{t.shareEvent}</button>
        {isOwner && <>
          {event.recurrence && <button className="text-action" type="button" onClick={onEditOccurrence}>{t.editThisDay}</button>}
          <button className="text-action" type="button" onClick={onEdit} aria-label={`${t.edit}: ${event.title}`}>{t.edit}</button>
          {event.recurrence && <>
            <button className="text-action delete-action" type="button" onClick={() => onDeleteOccurrence(false)}>{t.deleteOccurrence}</button>
            <button className="text-action delete-action" type="button" onClick={() => onDeleteOccurrence(true)}>{t.stopFromDay}</button>
          </>}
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
