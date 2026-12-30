import {
  TPoApproval,
  TPoEmailApiParams,
  TPoEmailFilter,
  TPoEmailRow,
  TPoEmailState,
  TPoOrderStat,
} from '../types/po-email.type';

/** Days in the default window. The API caps a range at 180 days and answers 400 above that. */
export const PO_EMAIL_DEFAULT_DAYS = 30

export const PO_APPROVAL_LABEL: Record<TPoApproval, string> = {
  ready: 'พร้อมส่ง',
  waitCheck: 'รอตรวจสอบ',
  waitApprove: 'รออนุมัติ',
}

export const PO_ORDER_STAT_LABEL: Record<TPoOrderStat, string> = {
  '1': 'เปิด/รอส่ง',
  '2': 'รับบางส่วน',
}

export const PO_EMAIL_STATE_LABEL: Record<TPoEmailState, string> = {
  unsent: 'ยังไม่ส่ง',
  sent: 'ส่งแล้ว',
  all: 'ทั้งหมด',
}

const PO_EMAIL_STATES = Object.keys(PO_EMAIL_STATE_LABEL) as TPoEmailState[]
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/

/**
 * A send from this page decides first (DN too, the test server's sends marked as tests). Else HU's
 * `emailSent`, which the legacy app sets; DN's legacy sends are not recorded anywhere.
 */
export function sentLabel(row: Pick<TPoEmailRow, 'emailSent' | 'lastSend'>): string {
  if (row.lastSend) return row.lastSend.mode === 'redirect' ? 'ส่งทดสอบแล้ว' : 'ส่งแล้ว'
  if (row.emailSent === null) return 'ไม่ได้บันทึก (DN)'
  return row.emailSent ? 'ส่งแล้ว' : 'ยังไม่ส่ง'
}

/** A PO that purchasing must check or approve before it goes out. */
export function isWaitingApproval(row: Pick<TPoEmailRow, 'approval'>): boolean {
  return row.approval !== 'ready'
}

/**
 * The PO was already e-mailed (HU `emailSent`, or a send from this page). The PO document is rendered from
 * live data, so the page warns that it may differ from the copy the supplier got.
 */
export function wasEmailed(row: Pick<TPoEmailRow, 'emailSent' | 'lastSend'>): boolean {
  return row.emailSent === true || !!row.lastSend
}

const isoOf = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Both companies, the 30 days ending `today`, unsent POs. `today` is a parameter so the function stays pure. */
export function defaultPoEmailFilter(today: Date = new Date()): TPoEmailFilter {
  const from = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (PO_EMAIL_DEFAULT_DAYS - 1))
  return { compType: '', from: isoOf(from), to: isoOf(today), compCode: '', state: 'unsent' }
}

function validIsoDate(value: string | null): value is string {
  const m = value ? ISO_DATE.exec(value) : null
  if (!m) return false
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return isoOf(d) === value
}

/** Anything missing or invalid falls back to the default for that field. */
export function filterFromQuery(params: { get(name: string): string | null }, today: Date = new Date()): TPoEmailFilter {
  const def = defaultPoEmailFilter(today)
  const compType = params.get('compType')
  const from = params.get('from')
  const to = params.get('to')
  const state = params.get('state')
  return {
    compType: compType === 'HU' || compType === 'DN' ? compType : def.compType,
    from: validIsoDate(from) ? from : def.from,
    to: validIsoDate(to) ? to : def.to,
    compCode: params.get('compCode')?.trim() ?? def.compCode,
    state: PO_EMAIL_STATES.find(s => s === state) ?? def.state,
  }
}

/** Query params for the page URL; empty values are dropped (so `null` clears them on `merge`). */
export function filterToQuery(filter: TPoEmailFilter): Record<string, string | null> {
  return {
    compType: filter.compType || null,
    from: filter.from || null,
    to: filter.to || null,
    compCode: filter.compCode.trim() || null,
    state: filter.state || null,
  }
}

export function filterToApiParams(filter: TPoEmailFilter): TPoEmailApiParams {
  const compCode = filter.compCode.trim()
  return {
    ...(filter.compType ? { compType: filter.compType } : {}),
    from: filter.from,
    to: filter.to,
    ...(compCode ? { compCode } : {}),
    state: filter.state,
  }
}
