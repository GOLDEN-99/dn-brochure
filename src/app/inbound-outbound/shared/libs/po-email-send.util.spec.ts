import { HttpErrorResponse } from '@angular/common/http';
import { TPoEmailRow, TPoEmailSendConfig, TPoEmailSendRes } from '../types/po-email.type';
import { NO_EMPLOYEE_TEXT } from './po-booking.util';
import {
  buildSendReq,
  lastSendLabel,
  linksIn,
  NO_RECIPIENT_TEXT,
  NOT_TEST_SUPPLIER_TEXT,
  panelForSendError,
  rowAfterSend,
  SEND_FAILED_TEXT,
  SEND_OFF_TEXT,
  sendBlockedReason,
  sendModeNotice,
  WAITING_APPROVAL_TEXT,
} from './po-email-send.util';

const config = (over: Partial<TPoEmailSendConfig> = {}): TPoEmailSendConfig =>
  ({ mode: 'live', redirectTo: [], allowedDomains: [], testSuppliers: null, ...over })

const row = (over: Partial<TPoEmailRow> = {}): TPoEmailRow => ({
  compType: 'HU', orderNumb: '231028', orderDate: '2026-12-24', compCode: '1008 ', compName: 'ทดสอบ',
  recipients: ['a@x.com'], badRecipients: [], orderStat: '1', approval: 'ready', allTotal: 1, emailSent: false, booked: false,
  ...over,
})

const res = (over: Partial<TPoEmailSendRes> = {}): TPoEmailSendRes => ({
  logId: 7, mode: 'live', sentTo: ['a@x.com'], intendedTo: ['a@x.com'], linkExpiresAt: '2027-01-23T10:00:00+07:00',
  emailSentMarked: true, ...over,
})

const refusal = (status: number, error: unknown) => new HttpErrorResponse({ status, error })

describe('po-email-send.util', () => {
  it('labels the last send with Buddhist date, time, staff and the count past one', () => {
    expect(lastSendLabel({ at: '2026-12-24T11:33:28', by: '2678', mode: 'live', count: 1 })).toBe('24/12/2569 11:33 น. โดย 2678')
    expect(lastSendLabel({ at: '2026-12-24T11:33:28', by: '2678', mode: 'live', count: 3 })).toBe('24/12/2569 11:33 น. โดย 2678 (3 ครั้ง)')
  })

  it('warns about the test inbox and the test suppliers, says when sending is off, and is quiet when live', () => {
    expect(sendModeNotice(config())).toBeNull()
    expect(sendModeNotice(config({ mode: 'off' }))!.text).toContain(SEND_OFF_TEXT)
    const n = sendModeNotice(config({ mode: 'redirect', redirectTo: ['qa@healthupgroup.com'], testSuppliers: ['HU:1008', 'DN:788'] }))!
    expect(n.tone).toBe('warning')
    expect(n.text).toContain('qa@healthupgroup.com')
    expect(n.text).toContain('ไม่ถึงผู้จำหน่าย')
    expect(n.text).toContain('HU:1008, DN:788')
    expect(sendModeNotice(config({ mode: 'redirect' }))!.text).toContain('(ยังไม่ได้ตั้งค่า)')
  })

  it('turns the send button off for what the server would refuse anyway', () => {
    expect(sendBlockedReason(row(), config())).toBeNull()
    expect(sendBlockedReason(row(), config({ mode: 'off' }))).toBe(SEND_OFF_TEXT)
    expect(sendBlockedReason(row({ approval: 'waitApprove' }), config())).toBe(WAITING_APPROVAL_TEXT)
    expect(sendBlockedReason(row({ recipients: [] }), config())).toBe(NO_RECIPIENT_TEXT)
    // the test inbox does not need the supplier's own address
    expect(sendBlockedReason(row({ recipients: [] }), config({ mode: 'redirect' }))).toBeNull()
    // test suppliers: compCode is trimmed, the company matters
    const test = config({ mode: 'redirect', testSuppliers: ['HU:1008', 'DN:788'] })
    expect(sendBlockedReason(row(), test)).toBeNull()
    expect(sendBlockedReason(row({ compType: 'DN' }), test)).toBe(NOT_TEST_SUPPLIER_TEXT)
    expect(sendBlockedReason(row({ compCode: '9999' }), test)).toBe(NOT_TEST_SUPPLIER_TEXT)
  })

  it('checks only the PO itself while the server setting is unknown', () => {
    expect(sendBlockedReason(row({ recipients: [] }), null)).toBeNull()
    expect(sendBlockedReason(row({ approval: 'waitCheck' }), null)).toBe(WAITING_APPROVAL_TEXT)
  })

  it('builds the request: staff code required, blanks become null, the tester address only on the test server', () => {
    expect(buildSendReq({ note: 'x', to: '' }, 'live', null, false)).toEqual({ ok: false, message: NO_EMPLOYEE_TEXT })
    expect(buildSendReq({ note: '  ', to: 'me@healthupgroup.com' }, 'live', '2678', false))
      .toEqual({ ok: true, req: { sentBy: '2678', to: null, resend: false, note: null } })
    expect(buildSendReq({ note: ' ขอเลื่อน\n', to: ' me@healthupgroup.com ' }, 'redirect', '2678', true))
      .toEqual({ ok: true, req: { sentBy: '2678', to: 'me@healthupgroup.com', resend: true, note: 'ขอเลื่อน' } })
  })

  it('maps refusals: "just sent" offers resend, a mail without its log row is never offered again', () => {
    expect(panelForSendError(refusal(409, { error: 'เพิ่งส่ง...', code: 'PO_EMAIL_JUST_SENT' })))
      .toEqual({ kind: 'form', error: 'เพิ่งส่ง...', offerResend: true })
    expect(panelForSendError(refusal(500, { error: 'ส่งอีเมลแล้ว แต่บันทึกประวัติไม่สำเร็จ', code: 'PO_EMAIL_NOT_RECORDED' })))
      .toEqual({ kind: 'stuck', message: 'ส่งอีเมลแล้ว แต่บันทึกประวัติไม่สำเร็จ' })
    expect(panelForSendError(refusal(503, { error: 'ปิด', code: 'PO_EMAIL_OFF' })))
      .toEqual({ kind: 'form', error: 'ปิด', offerResend: false })
    expect(panelForSendError(refusal(0, null))).toEqual({ kind: 'form', error: SEND_FAILED_TEXT, offerResend: false })
  })

  it('patches the row after a send: newest send, count up, HU flag only when the API set it', () => {
    const now = new Date(2026, 11, 24, 9, 5, 7)
    const first = rowAfterSend(row(), res(), '2678', now)
    expect(first.lastSend).toEqual({ at: '2026-12-24T09:05:07', by: '2678', mode: 'live', count: 1 })
    expect(first.emailSent).toBeTrue()
    const dn = rowAfterSend(row({ compType: 'DN', emailSent: null, lastSend: first.lastSend }), res({ emailSentMarked: false, mode: 'redirect' }), '4065', now)
    expect(dn.emailSent).toBeNull()
    expect(dn.lastSend).toEqual({ at: '2026-12-24T09:05:07', by: '4065', mode: 'redirect', count: 2 })
  })

  it('finds each link in a standing text once', () => {
    expect(linksIn('จองคิวที่ https://sites.google.com/view/hbooking/\nหรือ https://sites.google.com/view/hbooking/')).toEqual(['https://sites.google.com/view/hbooking/'])
    expect(linksIn('ไม่มีลิงก์')).toEqual([])
  })
})
