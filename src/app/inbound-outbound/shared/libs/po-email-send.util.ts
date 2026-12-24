import { HttpErrorResponse } from '@angular/common/http';
import {
  TPoEmailLastSend,
  TPoEmailRow,
  TPoEmailSendConfig,
  TPoEmailSendReq,
  TPoEmailSendRes,
  TPoSendPanel,
} from '../types/po-email.type';
import { NO_EMPLOYEE_TEXT } from './po-booking.util';
import { apiErrorCode, apiErrorMessage } from './receiving.util';
import { thaiDateLabel } from './supplier-booking.util';

export const SEND_FAILED_TEXT = 'ส่งอีเมลไม่สำเร็จ กรุณาลองใหม่อีกครั้ง'
export const SEND_OFF_TEXT = 'เซิร์ฟเวอร์นี้ปิดการส่งอีเมลใบสั่งซื้อ'
export const CONFIG_FAILED_TEXT = 'อ่านการตั้งค่าการส่งอีเมลไม่สำเร็จ ปุ่มส่งยังใช้ได้ แต่เซิร์ฟเวอร์อาจปฏิเสธ'
export const NOT_TEST_SUPPLIER_TEXT = 'เซิร์ฟเวอร์ทดสอบส่งได้เฉพาะใบสั่งซื้อของผู้จำหน่ายทดสอบ'
export const NO_RECIPIENT_TEXT = 'ผู้จำหน่ายไม่มีอีเมลที่ใช้ได้'
export const WAITING_APPROVAL_TEXT = 'ใบสั่งซื้อนี้ยังไม่ผ่านการตรวจสอบ/อนุมัติ จึงส่งอีเมลไม่ได้'

/** "24/12/2569 11:33 น." from the database clock's `yyyy-MM-ddTHH:mm:ss`. */
export function sendTimeLabel(at: string): string {
  return `${thaiDateLabel(at.slice(0, 10))} ${at.slice(11, 16)} น.`
}

/** "24/12/2569 11:33 น. โดย 2678", plus "(3 ครั้ง)" once it went out more than once. */
export function lastSendLabel(last: TPoEmailLastSend): string {
  const times = last.count > 1 ? ` (${last.count} ครั้ง)` : ''
  return `${sendTimeLabel(last.at)} โดย ${last.by}${times}`
}

const LINK = /https?:\/\/[^\s]+/gi

/** Links written into a standing text; the mail already carries the supplier's own booking link. */
export function linksIn(text: string): string[] {
  return [...new Set(text.match(LINK) ?? [])]
}

/** The banner over the list; null when the server sends for real and there is nothing to warn about. */
export function sendModeNotice(config: TPoEmailSendConfig): { tone: 'secondary' | 'warning', text: string } | null {
  if (config.mode === 'off') return { tone: 'secondary', text: `${SEND_OFF_TEXT} ปุ่มส่งจึงใช้ไม่ได้` }
  if (config.mode === 'live') return null
  const inbox = config.redirectTo.length ? config.redirectTo.join(', ') : '(ยังไม่ได้ตั้งค่า)'
  const suppliers = config.testSuppliers?.length ? ` · ส่งได้เฉพาะผู้จำหน่ายทดสอบ ${config.testSuppliers.join(', ')}` : ''
  return { tone: 'warning', text: `เซิร์ฟเวอร์ทดสอบ: อีเมลทุกฉบับส่งไปที่ ${inbox} ไม่ถึงผู้จำหน่าย${suppliers}` }
}

/**
 * Why the row's send button is off, or null when it is on. `config` null (not read yet, or failed) leaves
 * only the PO's own check: the server still refuses what this misses.
 */
export function sendBlockedReason(
  row: Pick<TPoEmailRow, 'compType' | 'compCode' | 'approval' | 'recipients'>,
  config: TPoEmailSendConfig | null,
): string | null {
  if (config?.mode === 'off') return SEND_OFF_TEXT
  if (row.approval !== 'ready') return WAITING_APPROVAL_TEXT
  if (config?.mode === 'redirect' && config.testSuppliers?.length
    && !config.testSuppliers.some(s => s.toUpperCase() === `${row.compType}:${row.compCode.trim()}`.toUpperCase())) {
    return NOT_TEST_SUPPLIER_TEXT
  }
  if (config?.mode === 'live' && !row.recipients.length) return NO_RECIPIENT_TEXT
  return null
}

/** Trims the note and the tester address to null when blank; `to` is sent only on the test server. */
export function buildSendReq(
  form: { note: string, to: string },
  mode: TPoEmailSendConfig['mode'] | null,
  sentBy: string | null | undefined,
  resend: boolean,
): { ok: true, req: TPoEmailSendReq } | { ok: false, message: string } {
  if (!sentBy) return { ok: false, message: NO_EMPLOYEE_TEXT }
  const to = mode === 'redirect' ? form.to.trim() : ''
  return { ok: true, req: { sentBy, to: to || null, resend, note: form.note.trim() || null } }
}

/**
 * A refused or failed send. The mail that went out without its log row ends the panel: sending it again would
 * reach the supplier twice. "Just sent" offers the resend confirmation.
 */
export function panelForSendError(err: HttpErrorResponse): TPoSendPanel {
  const code = apiErrorCode(err)
  const message = apiErrorMessage(err) ?? SEND_FAILED_TEXT
  if (code === 'PO_EMAIL_NOT_RECORDED') return { kind: 'stuck', message }
  return { kind: 'form', error: message, offerResend: code === 'PO_EMAIL_JUST_SENT' }
}

const localIso = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

/** The row after a send, without reloading the list: the newest send, and HU's flag when the API set it. */
export function rowAfterSend(row: TPoEmailRow, res: TPoEmailSendRes, sentBy: string, now: Date = new Date()): TPoEmailRow {
  return {
    ...row,
    emailSent: res.emailSentMarked ? true : row.emailSent,
    lastSend: { at: localIso(now), by: sentBy, mode: res.mode, count: (row.lastSend?.count ?? 0) + 1 },
  }
}
