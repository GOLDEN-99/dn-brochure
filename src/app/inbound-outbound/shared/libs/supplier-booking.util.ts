import { HttpErrorResponse } from '@angular/common/http';
import { TCompType } from '../types/receiving.type';
import {
  TExtraOrderRow,
  TSupplierAvailability,
  TSupplierBookingInfo,
  TSupplierBookingView,
  TSupplierOrderRef,
} from '../types/supplier.type';

export const MAX_EXTRA_ORDERS = 30
export const COMP_LABEL: Record<TCompType, string> = { HU: 'HealthUp', DN: 'Drug Net Center' }

/** One text for "no such PO" and "the total does not match": the page must not reveal which POs exist. */
export const SESSION_NOT_FOUND_TEXT = 'ไม่พบใบสั่งซื้อ หรือข้อมูลไม่ตรงกับใบสั่งซื้อ กรุณาตรวจสอบเลขที่และยอดรวมอีกครั้ง'

/** "1,234.50" or "1234" typed by a person → baht, else null. */
export function parseBaht(raw: string | null | undefined): number | null {
  const text = (raw ?? '').replace(/[,\s฿]/g, '')
  if (!/^\d+(\.\d{1,4})?$/.test(text)) return null
  const n = Number(text)
  return Number.isFinite(n) ? n : null
}

/** Which page state a failed booking-info request means. 401 is the link; anything else is "try again later". */
export function viewForLoadError(err: unknown): TSupplierBookingView {
  return (err as HttpErrorResponse | undefined)?.status === 401 ? { kind: 'invalidLink' } : { kind: 'unavailable' }
}

export function viewForInfo(info: TSupplierBookingInfo): TSupplierBookingView {
  if (info.currentBooking) return { kind: 'booked', info, booking: info.currentBooking }
  return info.poOpen ? { kind: 'form', info } : { kind: 'closedPo', info }
}

/** A full window cannot be picked; the API still has the last word (409). */
export function isWindowFull(a: Pick<TSupplierAvailability, 'remainingUnits'> | undefined): boolean {
  return !a || a.remainingUnits <= 0
}

const PO_SEPARATORS = /[\s,/]+/

/**
 * A paste of several PO numbers into one extra-PO field, spread over one row each (the field's `maxlength`
 * would otherwise cut them into a wrong number). Anything already typed and not selected stays its own
 * number. Null leaves the paste to the browser: it held no more than one number.
 */
export function orderPaste(
  event: ClipboardEvent,
  rows: TExtraOrderRow[],
  rowId: number,
  newId: () => number,
): { rows: TExtraOrderRow[], message: string } | null {
  const pasted = (event.clipboardData?.getData('text') ?? '').trim()
  const at = rows.findIndex(r => r.id === rowId)
  if (at < 0 || !PO_SEPARATORS.test(pasted)) return null
  const input = event.target as HTMLInputElement
  const before = input.value.slice(0, input.selectionStart ?? input.value.length)
  const after = input.value.slice(input.selectionEnd ?? input.value.length)
  const numbers = `${before} ${pasted} ${after}`.split(PO_SEPARATORS).filter(Boolean)
  if (numbers.length < 2) return null
  event.preventDefault()
  const fit = 1 + Math.max(0, MAX_EXTRA_ORDERS - rows.length)
  const [first, ...more] = numbers.slice(0, fit)
  const dropped = numbers.slice(fit)
  return {
    rows: [
      ...rows.slice(0, at),
      { ...rows[at], orderNumb: first },
      ...more.map(orderNumb => ({ id: newId(), compType: rows[at].compType, orderNumb })),
      ...rows.slice(at + 1),
    ],
    message: dropped.length ? `เพิ่มใบสั่งซื้อได้ไม่เกิน ${MAX_EXTRA_ORDERS} ใบ ยังไม่ได้เพิ่ม: ${dropped.join(', ')}` : '',
  }
}

export type TExtraOrdersResult =
  | { ok: true, orders: TSupplierOrderRef[] }
  | { ok: false, message: string }

/** Blank rows are dropped; a repeated PO, or the token's own PO, is refused before it reaches the API. */
export function cleanExtraOrders(rows: TExtraOrderRow[], own: TSupplierOrderRef): TExtraOrdersResult {
  const seen = new Set<string>([`${own.compType}|${own.orderNumb.trim()}`])
  const orders: TSupplierOrderRef[] = []
  for (const row of rows) {
    const orderNumb = row.orderNumb.trim()
    if (!orderNumb) continue
    const key = `${row.compType}|${orderNumb}`
    if (seen.has(key)) return { ok: false, message: `เลขที่ใบสั่งซื้อ ${orderNumb} ซ้ำ` }
    seen.add(key)
    orders.push({ compType: row.compType, orderNumb })
  }
  if (orders.length > MAX_EXTRA_ORDERS) return { ok: false, message: `เพิ่มใบสั่งซื้อได้ไม่เกิน ${MAX_EXTRA_ORDERS} ใบ` }
  return { ok: true, orders }
}

/** yyyy-MM-dd → dd/MM/yyyy (Buddhist year), read as written so the browser's time zone cannot shift it. */
export function thaiDateLabel(date: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(date ?? '')
  return m ? `${m[3]}/${m[2]}/${Number(m[1]) + 543}` : '-'
}

/** "HU 1234" for the confirmation list. */
export function orderRefLabel(o: TSupplierOrderRef): string {
  return `${o.compType} ${o.orderNumb}`
}
