import { ApiError, type api as serverApi } from '../api'
import { accountApi } from './accounts'
import { eventApi, schedule } from './events'
import { boardFor, findItem, memberName, newId, save, state } from './state'

export { ApiError }

// The standalone build resolves the app's API import here. Keep its full contract
// type-checked so a new board feature cannot silently call the real server.
export const api: typeof serverApi = {
  ...accountApi,
  ...eventApi,
  boardMembers: async id => {
    const board = boardFor(id)
    return state.users.filter(user => user.enabled && user.boardKeys.includes(board.key))
      .map(({ id, username, displayName }) => ({ id, username, displayName }))
  },
  dutyTemplates: async id => boardFor(id).templates.map(template => ({
    ...template, defaultAssigneeName: memberName(template.defaultAssigneeId),
  })),
  createDutyTemplate: async (boardId, input) => {
    const board = boardFor(boardId)
    if (board.templates.some(t => t.title.toLowerCase() === input.title.toLowerCase() &&
      t.recurrence === input.recurrence && t.weekdays.join() === input.weekdays.join() &&
      t.startTime === input.startTime && t.endTime === input.endTime && t.period === input.period)) {
      throw new ApiError(400, 'This duty is already in the list.')
    }
    const id = newId()
    const template = { ...input, id, key: id, defaultAssigneeName: memberName(input.defaultAssigneeId) }
    board.templates.push(template)
    return save(template)
  },
  tasks: async (board, week, signal) => {
    signal.throwIfAborted()
    return structuredClone(boardFor(board).tasks.filter(task => !task.removed &&
      (task.week === week || task.recurring && task.week <= week)))
  },
  taskTitles: async (board, signal) => {
    signal.throwIfAborted()
    return [...new Set(boardFor(board).tasks.map(task => task.title))].sort()
  },
  addTask: async (board, week, title, assigneeId, recurring) => {
    const task = { id: newId(), week, title, assigneeId, recurring, done: false, completedWeeks: [] }
    boardFor(board).tasks.push(task)
    return save(task)
  },
  renameTask: async (board, id, title, assigneeId, recurring) => {
    const task = findItem(boardFor(board).tasks, id)
    Object.assign(task, { title, assigneeId, recurring })
    return save(task)
  },
  markTask: async (board, id, week, done) => {
    const task = findItem(boardFor(board).tasks, id)
    if (task.recurring) {
      task.completedWeeks = task.completedWeeks.filter(key => key !== week)
      if (done) task.completedWeeks.push(week)
    } else task.done = done
    return save(task)
  },
  removeTask: async (board, id) => {
    findItem(boardFor(board).tasks, id).removed = true
    save(undefined)
  },
  stickers: async (board, week, signal) => {
    signal.throwIfAborted()
    return structuredClone(boardFor(board).stickers.filter(sticker => sticker.week === week))
  },
  placeSticker: async (board, week, input) => {
    const sticker = { id: newId(), week, ...input }
    boardFor(board).stickers.push(sticker)
    return save(sticker)
  },
  moveSticker: async (board, week, id, x, y) => {
    const sticker = findItem(boardFor(board).stickers.filter(s => s.week === week), id)
    return save(Object.assign(sticker, { x, y }))
  },
  deleteSticker: async (id, week, stickerId) => {
    const board = boardFor(id)
    board.stickers = board.stickers.filter(s => s.week !== week || s.id !== stickerId)
    save(undefined)
  },
  sendBoardEmail: async () => { throw new ApiError(503, 'Email delivery requires the installed board.') },
  chat: async (board, today, turns) => {
    const message = turns.at(-1)?.content.trim() ?? ''
    const he = document.documentElement.lang === 'he'
    const titlePrompt = he ? 'איזה שם לתת לאירוע לדוגמה?' : 'What title would you like for the sample event?'
    if (turns.at(-2)?.content === titlePrompt) {
      return {
        text: he ? 'הטיוטה מוכנה להיום בשעה 09:00. אפשר לשנות את הפרטים לפני השמירה.'
          : 'Your draft is set for today at 09:00. You can change the date and time before saving.',
        draft: { title: message.slice(0, 180), date: today, startTime: '09:00', endTime: '10:00', weekly: false },
      }
    }
    if (/today|היום/i.test(message)) {
      const entries = schedule(board, today, today).sort((a, b) => a.startTime.localeCompare(b.startTime))
      return { text: entries.map(e => e.startTime + '–' + e.endTime + ' · ' + e.title).join('\n') ||
        (he ? 'אין אירועים להיום בלוח הזה.' : 'There are no events today on this board.'), draft: null }
    }
    if (/^(create (an? )?event|צור (לי )?אירוע)$/i.test(message)) return { text: titlePrompt, draft: null }
    return { text: he ? 'בהדגמה אפשר לשאול ״מה מתוכנן להיום?״ או לכתוב ״צור לי אירוע״ כדי להכין טיוטה.'
      : 'In this demo, ask “What’s on today?” or type “Create an event” to prepare a draft for review.', draft: null }
  },
}
