import { parseBillCount } from './receiving.util';
import { cleanExtraOrders, isWindowFull, thaiDateLabel } from './supplier-booking.util';
import { TVisitStatus } from '../types/receiving.type';
import { TSupplierAvailability, TSupplierBookingInfo, TSupplierWindow } from '../types/supplier.type';
import { TPoBookingForm, TPoBookingInfo, TPoBookReqResult, TPoBookingPanel, TWindowChoice } from '../types/po-booking.type';

export const NO_WINDOW_LABEL = 'ไม่ระบุช่วงเวลา (ระบบจองช่วงสุดท้ายของวัน)'
export const NO_EMPLOYEE_TEXT = 'ไม่พบรหัสพนักงาน กรุณาเข้าสู่ระบบอีกครั้ง'
export const BOOK_FAILED_TEXT = 'จองไม่สำเร็จ กรุณาลองใหม่อีกครั้ง'
export const CANCEL_FAILED_TEXT = 'ยกเลิกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง'
export const LOAD_BOOKING_FAILED_TEXT = 'โหลดข้อมูลการจองไม่สำเร็จ'
export const PO_NOT_FOUND_TEXT = 'ไม่พบใบสั่งซื้อ'
export const BOOKING_GONE_TEXT = 'การจองนี้ถูกยกเลิกไปแล้ว'
export const WINDOW_REFUSED_TEXT = 'ช่วงเวลาที่เลือกไว้จองไม่ได้ (อาจเต็มแล้ว) กรุณาเลือกช่วงเวลาอีกครั้ง'

/** A chosen window once the free units of `date` are known; `rows` null means they could not be read. */
export function recheckWindowChoice(
  choice: TWindowChoice,
  rows: TSupplierAvailability[] | null,
  windows: TSupplierWindow[],
  date: string,
): TWindowChoice {
  if (choice.kind !== 'window') return choice
  const day = thaiDateLabel(date)
  if (!rows) return { kind: 'unset', reason: `ตรวจสอบช่วงเวลาว่างของวันที่ ${day} ไม่สำเร็จ กรุณาเลือกช่วงเวลาใหม่` }
  if (!isWindowFull(rows.find(r => r.windowId === choice.id))) return choice
  const label = windows.find(w => w.id === choice.id)?.label ?? ''
  return { kind: 'unset', reason: `ช่วง ${label} ของวันที่ ${day} เต็มแล้ว กรุณาเลือกช่วงเวลาใหม่` }
}

export const VISIT_STATUS_LABEL: Record<TVisitStatus, string> = {
  BOOKED: 'จองแล้ว',
  WAITING: 'รถมาถึงแล้ว รอเรียก',
  UNLOADING: 'กำลังลงสินค้า',
  DONE: 'รับสินค้าแล้ว',
  CANCELLED: 'ยกเลิกแล้ว',
}

/** yyyy-MM-dd plus whole days, in UTC so the browser's time zone and daylight saving cannot shift it. */
export function addDays(date: string, days: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (!m) return date
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) + days * 86_400_000
  return new Date(t).toISOString().slice(0, 10)
}

/** The day the API falls back to: `bookableFrom` + `fallbackDaysAhead`, kept inside the bookable range. */
export function defaultVisitDate(info: Pick<TPoBookingInfo, 'bookableFrom' | 'bookableTo' | 'fallbackDaysAhead'>): string {
  const wanted = addDays(info.bookableFrom, Math.max(0, info.fallbackDaysAhead))
  return wanted > info.bookableTo ? info.bookableTo : wanted
}

/** Shown under the window choice while "no window" is chosen. */
export function noWindowHint(date: string, fallbackTries: number): string {
  const day = thaiDateLabel(date)
  const tries = Math.max(1, fallbackTries)
  return tries > 1
    ? `ระบบจะจองช่วงสุดท้ายของวันที่ ${day} ถ้าวันนั้นเต็มจะเลื่อนไปวันถัดไป (ลองสูงสุด ${tries} วัน)`
    : `ระบบจะจองช่วงสุดท้ายของวันที่ ${day} (ถ้าวันนั้นเต็มจะจองไม่ได้)`
}

/** What the booked panel says about who chose the slot. */
export function fallbackNotice(date: string, windowLabel: string | null): string {
  return `ระบบเลือกช่วงเวลาให้: ${thaiDateLabel(date)} ${windowLabel ?? ''}`.trim()
}

/**
 * The POST body. With no window chosen and the default date left alone, `visitDate` is null so the API
 * applies its own fallback day; a window needs a date. Extra POs are cleaned like the supplier page does.
 */
export function buildBookReq(
  form: TPoBookingForm,
  info: Pick<TPoBookingInfo, 'compType' | 'orderNumb' | 'bookableFrom' | 'bookableTo' | 'fallbackDaysAhead'>,
  createdBy: string | null,
): TPoBookReqResult {
  if (!createdBy) return { ok: false, message: NO_EMPLOYEE_TEXT }
  if (form.window.kind === 'unset') return { ok: false, message: form.window.reason }
  const windowId = form.window.kind === 'window' ? form.window.id : null
  if (windowId !== null && !form.date) return { ok: false, message: 'เลือกวันที่จะนำสินค้ามาส่ง' }
  const billCount = parseBillCount(form.billCount)
  if (billCount === null) return { ok: false, message: 'กรอกจำนวนบิลเป็นตัวเลข 1–200' }
  const extra = cleanExtraOrders(form.extraRows, { compType: info.compType, orderNumb: info.orderNumb })
  if (!extra.ok) return { ok: false, message: extra.message }
  const useDefaultDate = windowId === null && (!form.date || form.date === defaultVisitDate(info))
  return {
    ok: true,
    req: {
      visitDate: useDefaultDate ? null : form.date,
      windowId,
      billCount,
      extraOrders: extra.orders.length ? extra.orders : null,
      note: form.note.trim() || null,
      createdBy,
    },
  }
}

/** First state after the booking info arrived: a PO with an active booking shows it; a closed PO cannot be booked. */
export function panelForInfo(info: TPoBookingInfo): TPoBookingPanel {
  if (info.currentBooking) {
    return { kind: 'booked', info, booking: info.currentBooking, fallbackUsed: false, cancel: 'idle', cancelError: null }
  }
  return { kind: 'form', info, availability: { kind: 'loading' }, error: null }
}

/** A closed PO is refused by the API (400); the form says so up front. */
export function isPoClosed(info: Pick<TSupplierBookingInfo, 'poOpen'>): boolean {
  return !info.poOpen
}

/** Only a truck that has not checked in can be cancelled; the API says 409 otherwise. */
export function canCancel(status: TVisitStatus): boolean {
  return status === 'BOOKED'
}

export function cancelBlockedText(status: TVisitStatus): string {
  return `ยกเลิกไม่ได้ เพราะสถานะคือ "${VISIT_STATUS_LABEL[status]}" (ยกเลิกได้เฉพาะรายการที่ยังไม่มีรถมาถึง)`
}
