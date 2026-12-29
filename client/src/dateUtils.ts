export type Language = 'he' | 'en'
export type CalendarSystem = 'hebrew' | 'gregorian'

export function addDays(date: Date, amount: number): Date {
  const result = new Date(date)
  result.setDate(result.getDate() + amount)
  return result
}

export function getWeekStart(date: Date): Date {
  const result = new Date(date)
  result.setHours(0, 0, 0, 0)
  result.setDate(result.getDate() - result.getDay())
  return result
}

export function toDateKey(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function fromDateKey(value: string): Date {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day)
}

export function weekdayDateFrom(dateKey: string, weekday: string): string {
  const weekdayIndex: Record<string, number> = {
    sunday: 0,
    monday: 1,
    tuesday: 2,
    wednesday: 3,
    thursday: 4,
    friday: 5,
    saturday: 6,
  }
  const target = weekdayIndex[weekday.toLowerCase()]
  if (target === undefined) {
    throw new Error(`Unsupported weekday: ${weekday}`)
  }
  const date = fromDateKey(dateKey)
  return toDateKey(addDays(date, (target - date.getDay() + 7) % 7))
}

function hebrewDayNumber(value: number): string {
  if (value === 15) return 'ט״ו'
  if (value === 16) return 'ט״ז'

  const tens = ['', 'י', 'כ', 'ל']
  const units = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט']
  const letters = `${tens[Math.floor(value / 10)]}${units[value % 10]}`
  return letters.length === 1 ? `${letters}׳` : `${letters.slice(0, -1)}״${letters.slice(-1)}`
}

const hebrewDate = new Intl.DateTimeFormat('he-IL-u-ca-hebrew', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

function hebrewParts(date: Date) {
  const parts = hebrewDate.formatToParts(date)
  const day = parts.find((part) => part.type === 'day')
  const month = parts.find((part) => part.type === 'month')
  const year = parts.find((part) => part.type === 'year')
  if (!day || !month || !year) throw new Error('The browser could not format the Hebrew calendar date.')
  return { day: Number(day.value), month: month.value, year: year.value }
}

export function calendarMonth(date: Date, system: CalendarSystem, language: Language) {
  const dayNumber = (day: Date) => system === 'hebrew' ? hebrewParts(day).day : day.getDate()
  const first = addDays(date, 1 - dayNumber(date))
  const days = [first]
  let next = addDays(first, 1)
  while (dayNumber(next) !== 1) {
    days.push(next)
    next = addDays(next, 1)
  }
  const title = new Intl.DateTimeFormat(language === 'he' ? 'he-IL' : 'en-US', {
    calendar: system === 'hebrew' ? 'hebrew' : 'gregory',
    month: 'long',
    year: 'numeric',
  }).format(first)
  return {
    title,
    previous: addDays(first, -1),
    next,
    days: days.map((day, index) => ({
      date: day,
      label: system === 'hebrew' ? hebrewDayNumber(index + 1) : String(index + 1),
    })),
  }
}

export function formatCalendarDate(
  date: Date,
  system: CalendarSystem,
  language: Language,
  includeYear = false,
): string {
  if (system === 'hebrew') {
    const { day, month, year } = hebrewParts(date)
    return `${hebrewDayNumber(day)} ב${month}${includeYear ? ` ${year}` : ''}`
  }

  const locale = language === 'he' ? 'he-IL-u-ca-gregory' : 'en-US-u-ca-gregory'
  const options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }
  if (includeYear) options.year = 'numeric'
  return new Intl.DateTimeFormat(locale, options).format(date)
}
