export type BoardId = string
export type PeriodKey = 'morning' | 'lunch' | 'evening'
export type DutyRecurrence = 'daily' | 'weekly'

export interface EventParticipant {
  id: string
  displayName: string
}

export interface EventConflict {
  date: string
  userName: string
  title: string
}

export interface CalendarEvent {
  id: string
  boardId: BoardId
  title: string
  date: string
  startTime: string
  endTime: string
  period: PeriodKey
  recurrence: DutyRecurrence | 'range' | null
  duty: boolean
  endDate: string | null
  weekdays: string[]
  color: string | null
  seriesStartDate: string
  seriesAssigneeId: string | null
  assignedUserId: string | null
  assignedUserName: string | null
  participants: EventParticipant[]
  conflict: EventConflict | null
  creatorId: string
  creatorName: string
}

export interface EventWrite {
  title: string
  date: string
  startTime: string
  endTime: string
  period: PeriodKey
  recurrence: CalendarEvent['recurrence']
  duty: boolean
  endDate: string | null
  weekdays: string[]
  assignedUserId: string | null
  color: string | null
  participantIds: string[]
}
