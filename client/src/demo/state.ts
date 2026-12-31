import { ApiError, type Account, type Board, type BoardTask, type DutyTemplate, type Sticker } from '../api'
import { getWeekStart, toDateKey } from '../dateUtils'
import type { EventWrite } from '../storage'

export type DemoUser = Omit<Account, 'boards'> & { boardKeys: string[]; pinDigest?: string }
export type DemoEvent = EventWrite & {
  id: string
  creatorId: string
  overrides: Record<string, Partial<Pick<EventWrite, 'title' | 'startTime' | 'endTime' | 'period' | 'color' | 'assignedUserId'>> | null>
}

interface DemoBoard extends Omit<Board, 'owner'> {
  ownerId: string
  events: DemoEvent[]
  tasks: (BoardTask & { week: string; removed?: boolean })[]
  stickers: (Sticker & { week: string })[]
  templates: DutyTemplate[]
}

interface DemoState {
  signedInId: string | null
  nextId: number
  users: DemoUser[]
  boards: DemoBoard[]
}

const storageKey = 'weekly-board.demo.v1'
const ownerId = 'demo-owner'
export const newId = () => 'demo-' + state.nextId++

export function emptyBoard(id: string, key: string, name: string, ownerId: string): DemoBoard {
  return { id, key, name, privateBoard: key === 'private', ownerId, events: [], tasks: [], stickers: [], templates: [] }
}

function seed(): DemoState {
  const family = emptyBoard('demo-family', 'family', 'Matityahu Family Board', ownerId)
  const personal = emptyBoard('demo-private', 'private', 'Private Board', ownerId)
  const people = [['demo', 'דנה'], ['dad', 'אבא'], ['mom', 'אמא'], ['yael', 'יעל'],
    ['ayala', 'אילה'], ['david', 'דוד'], ['yehudit', 'יהודית'], ['yosef', 'יוסף']]
  const users = people.map(([username, displayName], index) => ({
    id: index ? 'demo-' + username : ownerId, username, displayName, admin: index === 0,
    enabled: true, pinChangeRequired: false, boardKeys: index ? ['family'] : ['family', 'private'],
  }))
  const today = toDateKey(new Date())
  const week = toDateKey(getWeekStart(new Date()))
  const base: DemoEvent = {
    id: 'demo-library', title: 'ביקור בספרייה', date: today, startTime: '10:00', endTime: '11:00',
    period: 'morning', creatorId: ownerId, participantIds: ['demo-yosef'], color: null,
    duty: false, recurrence: null, endDate: null, weekdays: [], assignedUserId: null, overrides: {},
  }
  family.events.push(base, {
    ...base, id: 'demo-pickup', title: 'מי לוקח את יוסף', date: week, startTime: '16:00', endTime: '16:30',
    period: 'lunch', recurrence: 'daily', duty: true, participantIds: [], assignedUserId: 'demo-david', overrides: {},
  }, {
    ...base, id: 'demo-supper', title: 'ארוחה משפחתית', date: week, startTime: '18:00', endTime: '19:00',
    period: 'evening', recurrence: 'weekly', weekdays: ['THURSDAY'], creatorId: 'demo-ayala', overrides: {},
  })
  personal.events.push({ ...base, id: 'demo-reading', title: 'זמן לקריאה', participantIds: [], overrides: {} })
  family.tasks.push({ id: 'demo-groceries', title: 'להכין רשימת קניות', week, recurring: true,
    assigneeId: 'demo-ayala', done: false, completedWeeks: [] })

  function template(key: string, title: string, options: Partial<DutyTemplate> = {}) {
    family.templates.push({ id: 'demo-' + key, key, title, recurrence: 'weekly', weekday: null,
      weekdays: [], startTime: null, endTime: null, period: null, defaultAssigneeId: null,
      defaultAssigneeName: null, ...options })
  }
  template('yosef-pickup', 'מי לוקח את יוסף', { recurrence: 'daily', startTime: '16:00', endTime: '16:30', period: 'lunch' })
  template('vegetables-tuesday', 'ירקות מליפנר', { weekday: 'tuesday' })
  template('eggs-wednesday', 'ביצים', { weekday: 'wednesday' })
  template('wash-friday', 'שטיפה', { weekday: 'friday', startTime: '13:00', endTime: '14:00', period: 'lunch', defaultAssigneeId: 'demo-yehudit' })
  template('wash-motzaei-shabbat', 'שטיפה', { weekday: 'saturday', startTime: '20:00', endTime: '21:00', period: 'evening', defaultAssigneeId: 'demo-ayala' })
  template('ironing', 'גיהוץ')
  template('hang-laundry', 'תליית כביסה')
  return { signedInId: ownerId, nextId: 1, users, boards: [family, personal] }
}

function load(): DemoState {
  try {
    const saved = sessionStorage.getItem(storageKey)
    if (saved) return JSON.parse(saved)
  } catch { /* Storage can be unavailable when opening a downloaded file. */ }
  return seed()
}

export const state = load()
export function save<T>(value: T): T {
  try { sessionStorage.setItem(storageKey, JSON.stringify(state)) } catch { /* The board still works in memory. */ }
  return structuredClone(value)
}
save(undefined)

export function resetDemo() {
  try {
    sessionStorage.removeItem(storageKey)
    for (const key of Object.keys(sessionStorage)) {
      if (key.startsWith('board-display:demo-')) sessionStorage.removeItem(key)
    }
  } catch { /* Reload also clears in-memory state. */ }
  const url = new URL(location.href)
  if (url.protocol !== 'file:') url.searchParams.delete('board')
  url.hash = ''
  history.replaceState(null, '', url)
  location.reload()
}

export function currentUser() {
  const user = state.users.find(item => item.id === state.signedInId && item.enabled)
  if (!user) throw new ApiError(401, 'Sign in to the demo.')
  return user
}

export function boardView(board: DemoBoard, user: DemoUser): Board {
  return { id: board.id, key: board.key, name: board.name, privateBoard: board.privateBoard, owner: board.ownerId === user.id }
}

export function accountView(user: DemoUser): Account {
  const { id, username, displayName, admin, enabled, pinChangeRequired } = user
  const boards = state.boards.filter(board => user.boardKeys.includes(board.key)).map(board => boardView(board, user))
  return { id, username, displayName, admin, enabled, pinChangeRequired, boards }
}

export function findItem<T extends { id: string }>(items: T[], id: string): T {
  const item = items.find(item => item.id === id)
  if (!item) throw new ApiError(404, 'Item not found.')
  return item
}

export function boardFor(id: string) {
  const board = findItem(state.boards, id)
  if (!currentUser().boardKeys.includes(board.key)) throw new ApiError(403, 'This board is private.')
  return board
}

export function memberName(id: string | null) {
  return state.users.find(user => user.id === id)?.displayName ?? null
}
