export type BoardId = string
export type PeriodKey = 'morning' | 'lunch' | 'evening'
export type DutyRecurrence = 'daily' | 'weekly'

export interface CalendarEvent {
  id: string
  boardId: BoardId
  title: string
  date: string
  startTime: string
  endTime: string
  period: PeriodKey
  recurrence: DutyRecurrence | null
  weekdays: string[]
  color: string | null
  seriesStartDate: string
  seriesAssigneeId: string | null
  assignedUserId: string | null
  assignedUserName: string | null
  creatorId: string
  creatorName: string
}
