import { TVisit } from '../types/receiving.type';
import { clockMinutes, hhmm } from './receiving.util';
import { thaiDateLabel } from './supplier-booking.util';

// The API's visit times are local wall clock without offset, so minute strings `yyyy-MM-ddTHH:mm`
// compare correctly as text and are never passed through `Date`.

/** The device's local time as the API writes it, to the minute. */
export function localMinute(now: Date): string {
  const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  return `${date}T${hhmm(now.getHours() * 60 + now.getMinutes())}`
}

/** "14:05" of an API timestamp, '' when there is none. */
export function clockLabel(iso: string | null | undefined): string {
  const minutes = clockMinutes(iso)
  return minutes === null ? '' : hhmm(minutes)
}

export type TReleaseTimeCheck =
  | { ok: true, finishedAt: string }
  | { ok: false, message: string }

/** The first day a release time can fall on: the day of the gate call (the visit's date without one). */
export function callDateOf(visit: Pick<TVisit, 'visitDate' | 'calledAt'>): string {
  return (visit.calledAt ?? visit.visitDate).slice(0, 10)
}

/**
 * A typed time of day on `date` (yyyy-MM-dd, the visit's date unless staff typed one). Refused when
 * before the gate call or after `now` (a minute string); the server still has the last word.
 */
export function checkReleaseTime(
  visit: Pick<TVisit, 'visitDate' | 'calledAt'>,
  time: string,
  now: string,
  date: string = visit.visitDate.slice(0, 10),
): TReleaseTimeCheck {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, message: 'กรุณาระบุวันที่ออก' }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return { ok: false, message: 'กรุณาระบุเวลาออก' }
  const finishedAt = `${date}T${time}`
  if (visit.calledAt && finishedAt < visit.calledAt.slice(0, 16)) {
    // A call on an earlier day is named with its day and month, as the server does.
    const day = callDateOf(visit) < now.slice(0, 10) ? `${thaiDateLabel(callDateOf(visit)).slice(0, 5)} ` : ''
    return { ok: false, message: `เวลาออกต้องไม่ก่อนเวลาที่เรียกเข้าประตู (${day}${clockLabel(visit.calledAt)} น.)` }
  }
  if (finishedAt > now) return { ok: false, message: 'เวลาออกต้องไม่เกินเวลาปัจจุบัน' }
  return { ok: true, finishedAt }
}

/** Shown beside a release time somebody typed or corrected; '' for a one-press release. */
export function editedMarker(visit: Pick<TVisit, 'finishEditedBy'>): string {
  return visit.finishEditedBy ? `แก้ไขเวลาโดย ${visit.finishEditedBy}` : ''
}
