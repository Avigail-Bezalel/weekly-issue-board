import type { BoardId, CalendarEvent } from './storage'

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

export const api = {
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

  boardMembers: (boardId: BoardId) =>
    requestJson<BoardMember[]>(`/api/boards/${encodeURIComponent(boardId)}/members`),

  sendBoardEmail: (boardId: BoardId, recipient: string, weekStart: string, language: 'he' | 'en') =>
    requestVoid(`/api/boards/${encodeURIComponent(boardId)}/share-email`, {
      method: 'POST', body: jsonBody({ recipient, weekStart, language }),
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

  createEvent: (boardId: BoardId, event: Omit<CalendarEvent, 'id' | 'boardId' | 'seriesStartDate' | 'seriesAssigneeId' | 'assignedUserName' | 'creatorId' | 'creatorName'>) =>
    requestJson<CalendarEvent>(`/api/boards/${encodeURIComponent(boardId)}/events`, {
      method: 'POST',
      body: jsonBody({
        title: event.title,
        date: event.date,
        startTime: event.startTime,
        endTime: event.endTime,
        period: event.period,
        recurrence: event.recurrence,
        weekdays: event.weekdays,
        assignedUserId: event.assignedUserId,
        color: event.color,
      }),
    }),

  updateEvent: (event: CalendarEvent) =>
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
          weekdays: event.weekdays,
          assignedUserId: event.seriesAssigneeId,
          color: event.color,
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

  updateEventOccurrence: (event: CalendarEvent) => requestJson<CalendarEvent>(
    `/api/boards/${encodeURIComponent(event.boardId)}/events/${encodeURIComponent(event.id)}/occurrences/${encodeURIComponent(event.date)}`,
    { method: 'PUT', body: jsonBody({
      title: event.title, date: event.date, startTime: event.startTime, endTime: event.endTime,
      period: event.period, recurrence: event.recurrence, assignedUserId: event.assignedUserId,
      color: event.color, weekdays: event.weekdays,
    }) },
  ),

  deleteEvent: (event: CalendarEvent) =>
    requestVoid(
      `/api/boards/${encodeURIComponent(event.boardId)}/events/${encodeURIComponent(event.id)}`,
      { method: 'DELETE' },
    ),

  deleteEventOccurrence: (event: CalendarEvent) => requestVoid(
    `/api/boards/${encodeURIComponent(event.boardId)}/events/${encodeURIComponent(event.id)}/occurrences/${encodeURIComponent(event.date)}`,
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
