import type { BoardId, CalendarEvent, EventWrite } from './storage'

export interface Board {
  id: BoardId
  key: string
  name: string
  privateBoard: boolean
  owner: boolean
}

export interface BoardMember {
  id: string
  displayName: string
  username: string
}

export interface DutyTemplate {
  id: string
  key: string
  title: string
  recurrence: 'daily' | 'weekly'
  weekday: string | null
  weekdays: string[]
  startTime: string | null
  endTime: string | null
  period: CalendarEvent['period'] | null
  defaultAssigneeId: string | null
  defaultAssigneeName: string | null
}

export interface Account {
  id: string
  username: string
  displayName: string
  admin: boolean
  enabled: boolean
  pinChangeRequired: boolean
  boards: Board[]
}

export type ManagedAccount = Account

export class ApiError extends Error {
  public readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

let csrfToken: string | null = null

async function getCsrfToken(): Promise<string> {
  if (csrfToken) return csrfToken
  const response = await fetch('/api/auth/csrf', { credentials: 'same-origin' })
  if (!response.ok) throw new ApiError(response.status, 'Could not initialize a secure session.')
  const body: { token: string } = await response.json()
  csrfToken = body.token
  return csrfToken
}

async function requestJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? 'GET').toUpperCase()
  const headers = new Headers(init.headers)
  if (init.body !== undefined) headers.set('Content-Type', 'application/json')
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    headers.set('X-XSRF-TOKEN', await getCsrfToken())
  }

  const response = await fetch(path, {
    ...init,
    headers,
    credentials: 'same-origin',
  })

  if (!response.ok) {
    const body: { message?: string } = await response.json().catch(() => ({}))
    throw new ApiError(response.status, body.message || `Request failed (${response.status}).`)
  }
  return response.json() as Promise<T>
}

async function requestVoid(path: string, init: RequestInit = {}): Promise<void> {
  const method = (init.method ?? 'GET').toUpperCase()
  const headers = new Headers(init.headers)
  if (init.body !== undefined) headers.set('Content-Type', 'application/json')
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    headers.set('X-XSRF-TOKEN', await getCsrfToken())
  }

  const response = await fetch(path, { ...init, headers, credentials: 'same-origin' })
  if (!response.ok) {
    const body: { message?: string } = await response.json().catch(() => ({}))
    throw new ApiError(response.status, body.message || `Request failed (${response.status}).`)
  }
}

function jsonBody(value: unknown): string {
  return JSON.stringify(value)
}

export interface ChatTurn { role: 'user' | 'assistant'; content: string }
export interface ChatDraft {
  title: string
  date: string
  startTime: string
  endTime: string
  weekly: boolean
}

export interface BoardTask { recurring: boolean | null; completedWeeks: string[]; assigneeId: string | null; id: string; title: string; done: boolean }
export const api = {
  tasks: (board: string, week: string, signal: AbortSignal) => requestJson<BoardTask[]>(`/api/boards/${board}/tasks?week=${week}`, { signal }),
  taskTitles: (board: string, signal: AbortSignal) => requestJson<string[]>(`/api/boards/${board}/tasks/titles`, { signal }),
  addTask: (board: string, week: string, title: string, assigneeId: string | null, recurring: boolean) => requestJson<BoardTask>(`/api/boards/${board}/tasks?week=${week}`, { method: 'POST', body: jsonBody({ title, assigneeId, recurring }) }),
  renameTask: (board: string, id: string, title: string, assigneeId: string | null, recurring: boolean) => requestJson<BoardTask>(`/api/boards/${board}/tasks/${id}/title`, { method: 'PUT', body: jsonBody({ title, assigneeId, recurring }) }),
  markTask: (board: string, id: string, week: string, done: boolean) => requestJson<BoardTask>(`/api/boards/${board}/tasks/${id}/status?week=${week}`, { method: 'PUT', body: jsonBody({ done }) }),
  removeTask: (board: string, id: string) => requestVoid(`/api/boards/${board}/tasks/${id}`, { method: 'DELETE' }),
  chat: (board: string, today: string, turns: ChatTurn[], previous: ChatDraft | null) =>
    requestJson<{ text: string; draft: ChatDraft | null }>(`/api/boards/${encodeURIComponent(board)}/chat`, {
      method: 'POST', body: jsonBody({ today, turns, previous }),
    }),
  me: () => requestJson<Account>('/api/auth/me'),

  login: async (username: string, pin: string) => {
    const account = await requestJson<Account>('/api/auth/login', {
      method: 'POST',
      body: jsonBody({ username, pin }),
    })
    csrfToken = null
    return account
  },

  logout: async () => {
    try {
      await requestVoid('/api/auth/logout', { method: 'POST' })
    } finally {
      csrfToken = null
    }
  },

  changePin: (currentPin: string, newPin: string) =>
    requestJson<Account>('/api/auth/change-pin', {
      method: 'POST',
      body: jsonBody({ currentPin, newPin }),
    }),

  boards: () => requestJson<Board[]>('/api/boards'),
  stickers: (board: string, week: string, signal: AbortSignal) =>
    requestJson<Sticker[]>(`/api/boards/${board}/stickers/${week}`, { signal }),
  placeSticker: (board: string, week: string, placement: Omit<Sticker, 'id'>) =>
    requestJson<Sticker>(`/api/boards/${board}/stickers/${week}`, { method: 'POST', body: JSON.stringify(placement) }),
  moveSticker: (board: string, week: string, id: string, x: number, y: number) =>
    requestJson<Sticker>(`/api/boards/${board}/stickers/${week}/${id}`, { method: 'PATCH', body: JSON.stringify({ x, y }) }),
  deleteSticker: (board: string, week: string, id: string) =>
    requestVoid(`/api/boards/${board}/stickers/${week}/${id}`, { method: 'DELETE' }),

  boardMembers: (boardId: BoardId) =>
    requestJson<BoardMember[]>(`/api/boards/${encodeURIComponent(boardId)}/members`),

  sendBoardEmail: (boardId: BoardId, recipient: string, weekStart: string, language: 'he' | 'en', hideCreators = false) =>
    requestVoid(`/api/boards/${encodeURIComponent(boardId)}/share-email`, {
      method: 'POST', body: jsonBody({ recipient, weekStart, language, hideCreators }),
    }),

  dutyTemplates: (boardId: BoardId) =>
    requestJson<DutyTemplate[]>(`/api/boards/${encodeURIComponent(boardId)}/duty-templates`),

  createDutyTemplate: (boardId: BoardId, template: {
    title: string; recurrence: 'daily' | 'weekly'; weekday: string | null; weekdays: string[];
    startTime: string; endTime: string; period: CalendarEvent['period']; defaultAssigneeId: string | null
  }) => requestJson<DutyTemplate>(`/api/boards/${encodeURIComponent(boardId)}/duty-templates`, {
    method: 'POST', body: jsonBody(template),
  }),

  events: (boardId: BoardId, start: string, end: string, signal?: AbortSignal) =>
    requestJson<CalendarEvent[]>(
      `/api/boards/${encodeURIComponent(boardId)}/events?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`,
      { signal },
    ),

  createEvent: (boardId: BoardId, event: EventWrite) =>
    requestJson<CalendarEvent>(`/api/boards/${encodeURIComponent(boardId)}/events`, {
      method: 'POST',
      body: jsonBody({
        title: event.title,
        date: event.date,
        startTime: event.startTime,
        endTime: event.endTime,
        period: event.period,
        recurrence: event.recurrence,
        duty: event.duty,
        endDate: event.endDate,
        weekdays: event.weekdays,
        assignedUserId: event.assignedUserId,
        color: event.color,
        participantIds: event.participantIds,
      }),
    }),

  updateEvent: (event: EventWrite & Pick<CalendarEvent, 'id' | 'boardId'>) =>
    requestJson<CalendarEvent>(
      `/api/boards/${encodeURIComponent(event.boardId)}/events/${encodeURIComponent(event.id)}`,
      {
        method: 'PUT',
        body: jsonBody({
          title: event.title,
          date: event.date,
          startTime: event.startTime,
          endTime: event.endTime,
          period: event.period,
          recurrence: event.recurrence,
          duty: event.duty,
          endDate: event.endDate,
          weekdays: event.weekdays,
          assignedUserId: event.assignedUserId,
          color: event.color,
          participantIds: event.participantIds,
        }),
      },
    ),

  assignEventOccurrence: (
    boardId: BoardId,
    eventId: string,
    date: string,
    assignedUserId: string | null,
  ) =>
    requestJson<CalendarEvent>(
      `/api/boards/${encodeURIComponent(boardId)}/events/${encodeURIComponent(eventId)}/occurrences/${encodeURIComponent(date)}/assignee`,
      {
        method: 'PUT',
        body: jsonBody({ assignedUserId }),
      },
    ),

  updateEventOccurrence: (event: EventWrite & Pick<CalendarEvent, 'id' | 'boardId'>) => requestJson<CalendarEvent>(
    `/api/boards/${encodeURIComponent(event.boardId)}/events/${encodeURIComponent(event.id)}/occurrences/${encodeURIComponent(event.date)}`,
    { method: 'PUT', body: jsonBody({
      title: event.title, date: event.date, startTime: event.startTime, endTime: event.endTime,
      period: event.period, recurrence: event.recurrence, assignedUserId: event.assignedUserId,
      color: event.color, weekdays: event.weekdays,
    }) },
  ),

  moveEventOccurrence: (event: CalendarEvent, targetDate: string) => requestJson<CalendarEvent>(
    `/api/boards/${encodeURIComponent(event.boardId)}/events/${encodeURIComponent(event.id)}/occurrences/${encodeURIComponent(event.date)}/move`,
    { method: 'PUT', body: jsonBody({ targetDate }) },
  ),

  deleteEvent: (event: CalendarEvent) =>
    requestVoid(
      `/api/boards/${encodeURIComponent(event.boardId)}/events/${encodeURIComponent(event.id)}`,
      { method: 'DELETE' },
    ),

  deleteEventOccurrence: (event: CalendarEvent, fromThisDay: boolean) => requestVoid(
    `/api/boards/${encodeURIComponent(event.boardId)}/events/${encodeURIComponent(event.id)}/occurrences/${encodeURIComponent(event.date)}?fromThisDay=${fromThisDay}`,
    { method: 'DELETE' },
  ),

  adminBoards: () => requestJson<Board[]>('/api/admin/boards'),
  createBoard: (name: string) => requestJson<Board>('/api/admin/boards', {
    method: 'POST', body: jsonBody({ name }),
  }),
  adminUsers: () => requestJson<ManagedAccount[]>('/api/admin/users'),

  createUser: (user: {
    username: string
    displayName: string
    initialPin: string
    boardKeys: string[]
  }) =>
    requestJson<ManagedAccount>('/api/admin/users', {
      method: 'POST',
      body: jsonBody(user),
    }),

  updateUserProfile: (userId: string, profile: {
    username: string
    displayName: string
    admin: boolean
  }) =>
    requestJson<ManagedAccount>(`/api/admin/users/${encodeURIComponent(userId)}`, {
      method: 'PUT',
      body: jsonBody(profile),
    }),

  updateUserBoards: (userId: string, boardKeys: string[]) =>
    requestJson<ManagedAccount>(`/api/admin/users/${encodeURIComponent(userId)}/boards`, {
      method: 'PUT',
      body: jsonBody({ boardKeys }),
    }),

  resetPin: (userId: string, initialPin: string) =>
    requestJson<ManagedAccount>(`/api/admin/users/${encodeURIComponent(userId)}/pin`, {
      method: 'PUT',
      body: jsonBody({ initialPin }),
    }),

  updateUserStatus: (userId: string, enabled: boolean) =>
    requestJson<ManagedAccount>(`/api/admin/users/${encodeURIComponent(userId)}/status`, {
      method: 'PUT',
      body: jsonBody({ enabled }),
    }),

  deleteUser: (userId: string) =>
    requestVoid(`/api/admin/users/${encodeURIComponent(userId)}`, { method: 'DELETE' }),
}
export interface Sticker {
  id: string
  symbol: 'smile' | 'heart' | 'like' | 'star' | 'flower' | 'sun'
  x: number
  y: number
}
