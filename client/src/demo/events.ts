import { ApiError, type api } from '../api'
import { addDays, fromDateKey, toDateKey } from '../dateUtils'
import type { CalendarEvent, EventWrite } from '../storage'
import { boardFor, currentUser, findItem, memberName, newId, save, type DemoEvent } from './state'

const weekdays = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY']
const shiftDate = (key: string, days: number) => toDateKey(addDays(fromDateKey(key), days))

function occurs(event: DemoEvent, date: string) {
  if (date < event.date || event.endDate && date > event.endDate || event.overrides[date] === null) return false
  if (!event.recurrence) return event.date === date
  const day = fromDateKey(date).getDay()
  if (event.weekdays.length) return event.weekdays.includes(weekdays[day])
  if (event.recurrence === 'daily') return day !== 6
  return event.recurrence === 'range' || fromDateKey(event.date).getDay() === day
}

function occurrence(boardId: string, series: DemoEvent, date: string): CalendarEvent {
  const event = { ...series, ...series.overrides[date] }
  const { id, title, startTime, endTime, period, recurrence, duty, endDate, weekdays, color, creatorId, assignedUserId } = event
  return { id, boardId, date, title, startTime, endTime, period, recurrence, duty, endDate, weekdays, color,
    creatorId, creatorName: memberName(creatorId)!, assignedUserId, assignedUserName: memberName(assignedUserId),
    seriesStartDate: series.date, seriesAssigneeId: series.assignedUserId, conflict: null,
    participants: series.participantIds.map(id => ({ id, displayName: memberName(id)! })) }
}

function people(event: CalendarEvent) {
  const ids = event.participants.map(person => person.id)
  if (event.assignedUserId) ids.push(event.assignedUserId)
  if (!event.duty || !ids.length) ids.push(event.creatorId)
  return ids
}

function overlap(event: CalendarEvent, other: CalendarEvent) {
  if (event.id === other.id || event.startTime >= other.endTime || other.startTime >= event.endTime) return null
  const others = people(other)
  const shared = people(event).find(id => others.includes(id))
  return shared ? { date: event.date, userName: memberName(shared)!, title: other.title } : null
}

export function schedule(boardId: string, start: string, end: string) {
  const board = boardFor(boardId)
  const result: CalendarEvent[] = []
  for (let date = start; date <= end; date = shiftDate(date, 1)) {
    const day = board.events.filter(e => occurs(e, date)).map(e => occurrence(boardId, e, date))
    for (const event of day) {
      event.conflict = day.map(other => overlap(event, other)).find(Boolean) ?? null
      result.push(event)
    }
  }
  return result
}

function savedEvent(boardId: string, series: DemoEvent, date?: string) {
  const result = occurrence(boardId, series, date ?? series.date)
  for (const other of boardFor(boardId).events) {
    if (other.id === series.id) continue
    const first = date ?? (other.date > series.date ? other.date : series.date)
    // Recheck the weekly pattern after each exception when saving a whole series.
    const starts = date ? [date] : [first, ...Object.keys(series.overrides), ...Object.keys(other.overrides)]
    for (const start of starts) {
      if (start < first) continue
      const count = !date && series.recurrence && other.recurrence ? 8 : 1
      for (let offset = 0; offset < count; offset++) {
        const day = shiftDate(start, offset)
        if (!occurs(series, day) || !occurs(other, day)) continue
        const conflict = overlap(occurrence(boardId, series, day), occurrence(boardId, other, day))
        if (conflict && (!result.conflict || conflict.date < result.conflict.date)) result.conflict = conflict
      }
    }
  }
  return save(result)
}

function ownedEvent(boardId: string, id: string) {
  const event = findItem(boardFor(boardId).events, id)
  if (event.creatorId !== currentUser().id) throw new ApiError(403, 'Only the creator can edit this event.')
  return event
}

function validate(input: EventWrite) {
  if (!input.title.trim() || input.endTime <= input.startTime || input.endDate && input.endDate < input.date) {
    throw new ApiError(400, 'Check the event title, dates and times.')
  }
}

type EventMethods = 'events' | 'createEvent' | 'updateEvent' | 'assignEventOccurrence' | 'updateEventOccurrence' |
  'moveEventOccurrence' | 'deleteEventOccurrence' | 'deleteEvent'

export const eventApi: Pick<typeof api, EventMethods> = {
  events: async (board, start, end, signal) => {
    signal?.throwIfAborted()
    return schedule(board, start, end)
  },
  createEvent: async (boardId, input) => {
    validate(input)
    const series = { ...input, id: newId(), creatorId: currentUser().id, overrides: {} }
    boardFor(boardId).events.push(series)
    return savedEvent(boardId, series)
  },
  updateEvent: async input => {
    validate(input)
    const series = ownedEvent(input.boardId, input.id)
    if (series.date !== input.date || series.recurrence !== input.recurrence || series.weekdays.join() !== input.weekdays.join()) series.overrides = {}
    Object.assign(series, input)
    return savedEvent(input.boardId, series)
  },
  assignEventOccurrence: async (boardId, id, date, assignedUserId) => {
    const series = findItem(boardFor(boardId).events, id)
    if (series.recurrence) series.overrides[date] = { ...series.overrides[date], assignedUserId }
    else series.assignedUserId = assignedUserId
    return savedEvent(boardId, series, date)
  },
  updateEventOccurrence: async input => {
    const { boardId, id, date, title, startTime, endTime, period, color, assignedUserId } = input
    const series = ownedEvent(boardId, id)
    series.overrides[date] = { title, startTime, endTime, period, color, assignedUserId }
    return savedEvent(boardId, series, date)
  },
  moveEventOccurrence: async (event, targetDate) => {
    const series = ownedEvent(event.boardId, event.id)
    const moved = { ...series, ...series.overrides[event.date], date: targetDate, id: newId(),
      recurrence: null, endDate: null, weekdays: [], overrides: {} }
    series.overrides[event.date] = null
    boardFor(event.boardId).events.push(moved)
    return savedEvent(event.boardId, moved)
  },
  deleteEvent: async event => {
    const board = boardFor(event.boardId)
    const series = ownedEvent(board.id, event.id)
    board.events = board.events.filter(item => item !== series)
    save(undefined)
  },
  deleteEventOccurrence: async (event, fromThisDay) => {
    const series = ownedEvent(event.boardId, event.id)
    if (fromThisDay) series.endDate = shiftDate(event.date, -1)
    else series.overrides[event.date] = null
    save(undefined)
  },
}
