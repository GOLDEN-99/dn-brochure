// Calendar days of `yyyy-MM-dd` strings and the weekdays the warehouse does not receive on.

/** 0 = Sunday … 6 = Saturday, as `closedWeekdays` of the API numbers them. */
const WEEKDAY_LABEL = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์']

/** yyyy-MM-dd plus whole days, in UTC so the browser's time zone and daylight saving cannot shift it. */
export function addDays(date: string, days: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (!m) return date
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) + days * 86_400_000
  return new Date(t).toISOString().slice(0, 10)
}

/** NaN for anything that is not a date; a bare `yyyy-MM-dd` is read as UTC. */
const weekdayOf = (isoDate: string) => new Date(isoDate).getUTCDay()

/** `closedWeekdays` is missing from an older API: nothing is closed then. */
export function isClosedDay(isoDate: string, closedWeekdays: number[] = []): boolean {
  return closedWeekdays.includes(weekdayOf(isoDate))
}

/** The first open day from `isoDate` to `lastIsoDate`, both included; null when there is none. */
export function nextOpenDay(isoDate: string, closedWeekdays: number[] | undefined, lastIsoDate: string): string | null {
  for (let day = isoDate; day <= lastIsoDate; day = addDays(day, 1)) {
    if (!isClosedDay(day, closedWeekdays)) return day
  }
  return null
}

/** Shown in place of the windows while the chosen date is closed. */
export function closedDayText(isoDate: string): string {
  return `คลังไม่รับสินค้าวัน${WEEKDAY_LABEL[weekdayOf(isoDate)]} กรุณาเลือกวันอื่น`
}

/** The line under the date input; null when no weekday is closed. */
export function closedWeekdaysNote(closedWeekdays: number[] = []): string | null {
  const days = closedWeekdays.filter(d => WEEKDAY_LABEL[d]).map(d => 'วัน' + WEEKDAY_LABEL[d])
  return days.length ? `คลังปิดรับสินค้าทุก${days.join(' และ')}` : null
}
