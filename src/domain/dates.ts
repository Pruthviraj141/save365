const LOCAL_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

export function daysInMonth(year: number, month1Based: number): number {
  switch (month1Based) {
    case 2:
      return isLeapYear(year) ? 29 : 28
    case 4:
    case 6:
    case 9:
    case 11:
      return 30
    default:
      return 31
  }
}

export function parseLocalDate(
  value: string,
): { year: number; month: number; day: number } | null {
  const match = LOCAL_DATE_RE.exec(value)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (month < 1 || month > 12) return null
  if (day < 1 || day > daysInMonth(year, month)) return null
  return { year, month, day }
}

export function isValidLocalDate(value: unknown): value is string {
  return typeof value === 'string' && parseLocalDate(value) !== null
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

export function formatLocalDateParts(
  year: number,
  month: number,
  day: number,
): string {
  return `${String(year).padStart(4, '0')}-${pad2(month)}-${pad2(day)}`
}

export function getLocalDateString(date: Date = new Date()): string {
  return formatLocalDateParts(
    date.getFullYear(),
    date.getMonth() + 1,
    date.getDate(),
  )
}

/**
 * Pure Gregorian calendar day number (Howard Hinnant algorithm).
 * Avoids floating-point millisecond division and DST anomalies.
 */
export function toCivilDayNumber(localDate: string): number {
  const parsed = parseLocalDate(localDate)
  if (!parsed) throw new Error(`Invalid local date: ${localDate}`)
  let { year: y } = parsed
  const { month: m, day: d } = parsed
  y -= m <= 2 ? 1 : 0
  const era = Math.floor((y >= 0 ? y : y - 399) / 400)
  const yoe = y - era * 400
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy
  return era * 146097 + doe - 719468
}

export function fromCivilDayNumber(z: number): string {
  const shifted = z + 719468
  const era = Math.floor((shifted >= 0 ? shifted : shifted - 146096) / 146097)
  const doe = shifted - era * 146097
  const yoe = Math.floor(
    (doe -
      Math.floor(doe / 1460) +
      Math.floor(doe / 36524) -
      Math.floor(doe / 146096)) /
      365,
  )
  let y = yoe + era * 400
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100))
  const mp = Math.floor((5 * doy + 2) / 153)
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1
  const m = mp + (mp < 10 ? 3 : -9)
  if (m <= 2) y += 1
  return formatLocalDateParts(y, m, d)
}

export function addCalendarDays(localDate: string, deltaDays: number): string {
  return fromCivilDayNumber(toCivilDayNumber(localDate) + deltaDays)
}

export function diffCalendarDays(fromDate: string, toDate: string): number {
  return toCivilDayNumber(toDate) - toCivilDayNumber(fromDate)
}

export function isValidIsoTimestamp(value: unknown): value is string {
  if (typeof value !== 'string' || value.length < 10) return false
  const parsed = Date.parse(value)
  return Number.isFinite(parsed)
}

export function formatReadableDate(localDate: string): string {
  const parsed = parseLocalDate(localDate)
  if (!parsed) return localDate
  const date = new Date(parsed.year, parsed.month - 1, parsed.day)
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

export function formatReadableDateTime(savedAtIso: string, localDate: string): string {
  const date = new Date(savedAtIso)
  if (!Number.isFinite(date.getTime())) {
    return formatReadableDate(localDate)
  }
  const timePart = new Intl.DateTimeFormat('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date)
  return `${formatReadableDate(localDate)} · ${timePart}`
}

export function formatMonthShort(yearMonth: string): string {
  const [yStr, mStr] = yearMonth.split('-')
  const y = Number(yStr)
  const m = Number(mStr)
  if (!Number.isInteger(y) || !Number.isInteger(m) || m < 1 || m > 12) {
    return yearMonth
  }
  const date = new Date(y, m - 1, 1)
  return new Intl.DateTimeFormat('en-IN', {
    month: 'short',
    year: '2-digit',
  }).format(date)
}

export function formatMonthLong(yearMonth: string): string {
  const [yStr, mStr] = yearMonth.split('-')
  const y = Number(yStr)
  const m = Number(mStr)
  if (!Number.isInteger(y) || !Number.isInteger(m) || m < 1 || m > 12) {
    return yearMonth
  }
  const date = new Date(y, m - 1, 1)
  return new Intl.DateTimeFormat('en-IN', {
    month: 'long',
    year: 'numeric',
  }).format(date)
}

