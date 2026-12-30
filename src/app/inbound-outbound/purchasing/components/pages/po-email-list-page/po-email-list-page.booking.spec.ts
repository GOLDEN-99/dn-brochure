import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { environment } from '../../../../../../environments/environment';
import { OtherIncomeEmplAuthService } from '../../../../../other-income/shared/services/other-income-empl-auth.service';
import { TPoBookingInfo } from '../../../../shared/types/po-booking.type';
import { TPoEmailRow } from '../../../../shared/types/po-email.type';
import { TSupplierCurrentBooking } from '../../../../shared/types/supplier.type';
import { DocumentTabService } from '../../../services/document-tab.service';
import { PoEmailListPageComponent } from './po-email-list-page.component';

const BASE = `${environment.oi}/inbound-outbound/po-emails`
const BOOKING = `${BASE}/HU/PO2600001/booking`
const PAGE = '/inbound-outbound/purchasing/po-emails'

const row = (over: Partial<TPoEmailRow> = {}): TPoEmailRow => ({
  compType: 'HU', orderNumb: 'PO2600001', orderDate: '2026-12-01', compCode: 'S01', compName: 'ซัพ หนึ่ง',
  recipients: ['a@x.com'], badRecipients: [], orderStat: '1', approval: 'ready', allTotal: 10, emailSent: false, booked: false,
  ...over,
})

const current = (over: Partial<TSupplierCurrentBooking> = {}): TSupplierCurrentBooking => ({
  visitId: 7, visitDate: '2026-12-22', windowId: 2, windowLabel: '13:00-17:00', status: 'BOOKED', billCount: 3, sizeClass: 'S',
  orders: [{ compType: 'HU', orderNumb: 'PO2600001' }],
  ...over,
})

const info = (over: Partial<TPoBookingInfo> = {}): TPoBookingInfo => ({
  supplierName: 'ซัพ หนึ่ง', compType: 'HU', orderNumb: 'PO2600001', orderDate: '2026-12-01', poOpen: true,
  warehouseCode: 'BMS', warehouseName: 'คลังสินค้าบางนา', sizeMMinBills: 6, sizeLMinBills: 16,
  bookableFrom: '2026-12-21', bookableTo: '2027-02-19',
  windows: [
    { id: 1, label: '08:00-12:00', startMinute: 480, endMinute: 720 },
    { id: 2, label: '13:00-17:00', startMinute: 780, endMinute: 1020 },
  ],
  currentBooking: null, fallbackDaysAhead: 1, fallbackTries: 3,
  ...over,
})

const availability = [
  { windowId: 1, label: '08:00-12:00', capacityUnits: 10, usedUnits: 10, remainingUnits: 0 },
  { windowId: 2, label: '13:00-17:00', capacityUnits: 10, usedUnits: 4, remainingUnits: 6 },
]

describe('PoEmailListPageComponent arrival memo', () => {
  let http: HttpTestingController
  let harness: RouterTestingHarness

  const el = () => harness.routeNativeElement as HTMLElement
  const q = <T extends Element = HTMLElement>(sel: string) => el().querySelector<T>(sel)
  const text = (sel: string) => q(sel)?.textContent?.replace(/\s+/g, ' ').trim() ?? null
  const settle = async () => { await harness.fixture.whenStable(); harness.detectChanges() }
  const click = async (sel: string) => { q(sel)!.click(); await settle() }
  const type = async (sel: string, value: string) => {
    const input = q<HTMLInputElement>(sel)!
    input.value = value
    input.dispatchEvent(new Event('input'))
    input.dispatchEvent(new Event('change'))
    await settle()
  }
  const flush = async (req: TestRequest, body: any, opts?: { status: number, statusText: string }) => {
    req.flush(body, opts)
    await settle()
  }

  const openList = async (rows: TPoEmailRow[]) => {
    harness = await RouterTestingHarness.create()
    await harness.navigateByUrl(PAGE, PoEmailListPageComponent)
    http.expectOne(`${BASE}/send-config`).flush({ mode: 'off', redirectTo: [], allowedDomains: [], testSuppliers: null })
    http.expectOne(r => r.url === BASE).flush(rows)
    await settle()
  }

  /** Opens the list with one row, clicks its booking button, answers GET booking and GET availability. */
  const openPanel = async (rows: TPoEmailRow[], bookingInfo: TPoBookingInfo) => {
    await openList(rows)
    await click('[data-test="open-booking"]')
    await flush(http.expectOne(BOOKING), bookingInfo)
    if (!bookingInfo.currentBooking) {
      await flush(http.expectOne(r => r.url === `${BOOKING}/availability`), availability)
    }
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: OtherIncomeEmplAuthService, useValue: { employee: signal({ emplCode: '4065', emplName: 'ผู้ทดสอบ' }) } },
        { provide: DocumentTabService, useValue: jasmine.createSpyObj('DocumentTabService', ['open']) },
        provideRouter([{ path: 'inbound-outbound/purchasing/po-emails', component: PoEmailListPageComponent }]),
      ],
    })
    http = TestBed.inject(HttpTestingController)
  })
  afterEach(() => http.verify())

  it('opens the panel for the row with the header and the no-window option chosen first', async () => {
    await openPanel([row()], info())

    expect(text('[data-test="booking-supplier"]')).toBe('ซัพ หนึ่ง')
    expect(text('[data-test="booking-panel"]')).toContain('PO2600001')
    expect(text('[data-test="booking-panel"]')).toContain('คลังสินค้าบางนา')
    const none = q('[data-test="window-none"]')!
    expect(none.textContent).toContain('ไม่ระบุช่วงเวลา (ระบบจองช่วงสุดท้ายของวัน)')
    expect(none.getAttribute('aria-pressed')).toBe('true')
    // default date = bookableFrom + fallbackDaysAhead, hint says which day and that a full day moves on
    expect(q<HTMLInputElement>('[data-test="booking-date"]')!.value).toBe('2026-12-22')
    expect(text('[data-test="window-hint"]')).toContain('22/12/2569')
    expect(text('[data-test="window-hint"]')).toContain('เลื่อนไปวันเปิดรับถัดไป')
    // a full window is not selectable, a free one shows its units
    expect(q<HTMLButtonElement>('[data-test="window-1"]')!.disabled).toBeTrue()
    expect(text('[data-test="window-2"]')).toContain('ว่าง 6')
  })

  it('submits no window and the staff code, shows what the system chose, and flips the row to booked', async () => {
    await openPanel([row()], info())

    await click('[data-test="booking-submit"]')
    const post = http.expectOne(BOOKING)
    expect(post.request.method).toBe('POST')
    expect(post.request.body).toEqual({
      visitDate: null, windowId: null, billCount: 1, extraOrders: null, note: null, createdBy: '4065',
    })
    await flush(post, { booking: current({ visitDate: '2026-12-23', windowLabel: '13:00-17:00' }), fallbackUsed: true }, { status: 201, statusText: 'Created' })

    expect(text('[data-test="fallback-notice"]')).toContain('ระบบเลือกช่วงเวลาให้')
    expect(text('[data-test="fallback-notice"]')).toContain('23/12/2569')
    expect(text('[data-test="booked-window"]')).toBe('13:00-17:00')
    expect(text('[data-cell="booking"]')).toContain('จองแล้ว')
    expect(text('[data-test="open-booking"]')).toBe('ดูการจอง')
  })

  it('sends the chosen window, date, bill count, extra POs and note', async () => {
    await openPanel([row()], info())

    await click('[data-test="window-2"]')
    expect(q('[data-test="window-hint"]')).toBeNull()
    await type('[data-test="booking-bills"]', '8')
    expect(text('[data-test="size-preview"]')).toContain('กลาง')
    await click('[data-test="extra-add"]')
    await type('[data-test="extra-numb-0"]', 'PO77')
    await type('[data-test="booking-note"]', 'โทรก่อน')
    await click('[data-test="booking-submit"]')

    const post = http.expectOne(BOOKING)
    expect(post.request.body).toEqual({
      visitDate: '2026-12-22', windowId: 2, billCount: 8, extraOrders: [{ compType: 'HU', orderNumb: 'PO77' }],
      note: 'โทรก่อน', createdBy: '4065',
    })
    await flush(post, { booking: current(), fallbackUsed: false }, { status: 201, statusText: 'Created' })
    expect(q('[data-test="fallback-notice"]')).toBeNull()
    expect(text('[data-test="booking-booked"]')).toContain('จองคิวเรียบร้อยแล้ว')
  })

  it('shows the server message on a 409 and keeps the form filled', async () => {
    await openPanel([row()], info())

    await type('[data-test="booking-bills"]', '5')
    await type('[data-test="booking-note"]', 'โน้ต')
    await click('[data-test="booking-submit"]')
    await flush(http.expectOne(BOOKING), { error: 'ช่วงเวลานี้เต็มแล้ว' }, { status: 409, statusText: 'Conflict' })
    // a 409 means the screen was stale: availability is read again
    await flush(http.expectOne(r => r.url === `${BOOKING}/availability`), availability)

    expect(text('[data-test="booking-error"]')).toBe('ช่วงเวลานี้เต็มแล้ว')
    expect(q<HTMLInputElement>('[data-test="booking-bills"]')!.value).toBe('5')
    expect(q<HTMLTextAreaElement>('[data-test="booking-note"]')!.value).toBe('โน้ต')
    expect(text('[data-test="open-booking"]')).toBe('จองคิว')
    // an old API sends no code: a 409 means the window filled, so nothing is chosen any more
    expect(q('[data-test="window-none"]')!.getAttribute('aria-pressed')).toBe('false')
    expect(q<HTMLButtonElement>('[data-test="booking-submit"]')!.disabled).toBeTrue()
  })

  it('does not post when the bill count is not a number', async () => {
    await openPanel([row()], info())

    await type('[data-test="booking-bills"]', 'abc')
    await click('[data-test="booking-submit"]')

    http.expectNone(BOOKING)
    expect(text('[data-test="booking-error"]')).toContain('จำนวนบิล')
  })

  it('shows an active booking and cancels it in two clicks, then offers the form again', async () => {
    await openPanel([row({ booked: true })], info({ currentBooking: current() }))

    expect(text('[data-test="open-booking"]')).toBe('ดูการจอง')
    expect(text('[data-test="booked-date"]')).toBe('22/12/2569')
    expect(text('[data-test="booked-status"]')).toBe('จองแล้ว')
    expect(text('[data-test="booking-booked"]')).not.toContain('จองคิวเรียบร้อยแล้ว')
    expect(text('[data-test="booked-orders"]')).toContain('HU PO2600001')

    await click('[data-test="booking-cancel"]')
    http.expectNone(`${BOOKING}/cancel`)
    expect(text('[data-test="booking-cancel"]')).toBe('กดอีกครั้งเพื่อยืนยันการยกเลิก')

    await click('[data-test="booking-cancel"]')
    const cancel = http.expectOne(`${BOOKING}/cancel`)
    expect(cancel.request.body).toEqual({ cancelledBy: '4065', visitId: 7 })
    await flush(cancel, null, { status: 204, statusText: 'No Content' })
    await flush(http.expectOne(BOOKING), info())
    await flush(http.expectOne(r => r.url === `${BOOKING}/availability`), availability)

    expect(q('[data-test="booking-submit"]')).not.toBeNull()
    expect(text('[data-test="open-booking"]')).toBe('จองคิว')
  })

  it('disables cancel with the reason when the truck is no longer BOOKED', async () => {
    await openPanel([row({ booked: true })], info({ currentBooking: current({ status: 'UNLOADING' }) }))

    expect(q<HTMLButtonElement>('[data-test="booking-cancel"]')!.disabled).toBeTrue()
    expect(text('[data-test="cancel-blocked"]')).toContain('กำลังลงสินค้า')
  })

  it('shows the cancel refusal text and keeps the booking on screen', async () => {
    await openPanel([row({ booked: true })], info({ currentBooking: current() }))

    await click('[data-test="booking-cancel"]')
    await click('[data-test="booking-cancel"]')
    await flush(http.expectOne(`${BOOKING}/cancel`), { error: 'รถมาถึงแล้ว ยกเลิกไม่ได้' }, { status: 409, statusText: 'Conflict' })
    await flush(http.expectOne(BOOKING), info({ currentBooking: current({ status: 'WAITING' }) }))

    expect(text('[data-test="cancel-error"]')).toBe('รถมาถึงแล้ว ยกเลิกไม่ได้')
    expect(text('[data-test="booked-status"]')).toContain('รอเรียก')
  })

  it('shows the not-found text when the PO has no booking info', async () => {
    await openList([row()])
    await click('[data-test="open-booking"]')
    await flush(http.expectOne(BOOKING), { error: 'ไม่พบใบสั่งซื้อ' }, { status: 404, statusText: 'Not Found' })

    expect(text('[data-test="booking-load-error"]')).toContain('ไม่พบใบสั่งซื้อ')
  })

  const paste = async (sel: string, pasted: string) => {
    const clipboardData = new DataTransfer()
    clipboardData.setData('text/plain', pasted)
    q(sel)!.dispatchEvent(new ClipboardEvent('paste', { clipboardData, cancelable: true }))
    await settle()
  }

  it('caps free-text fields at the API limit and counts the note near it', async () => {
    await openPanel([row()], info())
    await click('[data-test="extra-add"]')

    expect(q<HTMLInputElement>('[data-test="extra-numb-0"]')!.maxLength).toBe(30)
    expect(q<HTMLTextAreaElement>('[data-test="booking-note"]')!.maxLength).toBe(500)
    expect(q('[data-test="note-count"]')).toBeNull()
    await type('[data-test="booking-note"]', 'x'.repeat(460))
    expect(text('[data-test="note-count"]')).toBe('460/500')
  })

  it('splits pasted PO numbers into extra rows and posts each one', async () => {
    await openPanel([row()], info())
    await click('[data-test="extra-add"]')

    await paste('[data-test="extra-numb-0"]', 'PO71, PO72\nPO73')
    await click('[data-test="booking-submit"]')

    const post = http.expectOne(BOOKING)
    expect(post.request.body.extraOrders).toEqual(['PO71', 'PO72', 'PO73'].map(orderNumb => ({ compType: 'HU', orderNumb })))
    await flush(post, { booking: current(), fallbackUsed: false }, { status: 201, statusText: 'Created' })
  })

  it('names the pasted PO numbers that did not fit', async () => {
    await openPanel([row()], info())
    await click('[data-test="extra-add"]')

    await paste('[data-test="extra-numb-0"]', Array.from({ length: 31 }, (_, i) => 'P' + (i + 1)).join(' '))

    expect(el().querySelectorAll('[data-test^="extra-numb-"]').length).toBe(30)
    expect(text('[data-test="booking-error"]')).toContain('P31')
  })

  for (const [status, code, message] of [
    [503, 'BUSY_RETRY', 'ระบบกำลังบันทึกรายการอื่นอยู่ กรุณาลองอีกครั้ง'],
    [500, 'INTERNAL', 'เกิดข้อผิดพลาดในระบบ กรุณาลองอีกครั้ง'],
  ] as const) {
    it(`${code} on save shows the server text, keeps the form and can be pressed again`, async () => {
      await openPanel([row()], info())
      await click('[data-test="window-2"]')
      await type('[data-test="booking-note"]', 'โน้ต')
      await click('[data-test="booking-submit"]')
      await flush(http.expectOne(BOOKING), { error: message, code }, { status, statusText: 'Error' })

      expect(text('[data-test="booking-error"]')).toBe(message)
      expect(q<HTMLTextAreaElement>('[data-test="booking-note"]')!.value).toBe('โน้ต')
      expect(q('[data-test="window-2"]')!.getAttribute('aria-pressed')).toBe('true')
      expect(q<HTMLButtonElement>('[data-test="booking-submit"]')!.disabled).toBeFalse()
    })
  }

  describe('closed weekdays', () => {
    // 2026-12-26 is a Saturday, so the default (the day after) is Sunday the 27th.
    const closed = info({ bookableFrom: '2026-12-26', closedWeekdays: [0] })
    const DATE = '[data-test="booking-date"]'
    const submit = () => q<HTMLButtonElement>('[data-test="booking-submit"]')!
    const isAvailability = (r: { url: string }) => r.url === `${BOOKING}/availability`

    it('starts on the first open day, names it in the hint and posts no date of its own', async () => {
      await openList([row()])
      await click('[data-test="open-booking"]')
      await flush(http.expectOne(BOOKING), closed)
      const read = http.expectOne(isAvailability)
      expect(read.request.params.get('date')).toBe('2026-12-28')
      await flush(read, availability)

      expect(q<HTMLInputElement>(DATE)!.value).toBe('2026-12-28')
      expect(text('[data-test="booking-closed-days"]')).toBe('คลังปิดรับสินค้าทุกวันอาทิตย์')
      expect(text('[data-test="window-hint"]')).toContain('28/12/2569')
      expect(text('[data-test="window-hint"]')).toContain('เลื่อนไปวันเปิดรับถัดไป')

      await click('[data-test="booking-submit"]')
      const post = http.expectOne(BOOKING)
      expect(post.request.body.visitDate).toBeNull()
      await flush(post, { booking: current({ visitDate: '2026-12-28' }), fallbackUsed: true })
    })

    it('on a picked Sunday says so, reads no availability and cannot be saved', async () => {
      await openPanel([row()], closed)

      await type(DATE, '2027-01-03')

      expect(text('[data-test="booking-closed-day"]')).toBe('คลังไม่รับสินค้าวันอาทิตย์ กรุณาเลือกวันอื่น')
      expect(q('[data-test="window-none"]')).toBeNull()
      expect(q('[data-test="window-2"]')).toBeNull()
      expect(submit().disabled).toBeTrue()
      http.expectNone(isAvailability)
    })

    it('shows a CLOSED_DAY refusal of a stale panel and keeps the form', async () => {
      await openPanel([row()], info())
      await type('[data-test="booking-bills"]', '4')
      await click('[data-test="booking-submit"]')
      await flush(http.expectOne(BOOKING), { error: 'คลังไม่รับสินค้าวันอังคาร', code: 'CLOSED_DAY' },
        { status: 400, statusText: 'Bad Request' })

      expect(text('[data-test="booking-error"]')).toBe('คลังไม่รับสินค้าวันอังคาร')
      expect(q<HTMLInputElement>('[data-test="booking-bills"]')!.value).toBe('4')
      expect(submit().disabled).toBeFalse()
    })

    it('shows a CLOSED_DAY refusal of the availability read', async () => {
      await openPanel([row()], info())

      await type(DATE, '2026-12-23')
      // `type` fires input and change; the panel reads on change only.
      await flush(http.expectOne(isAvailability), { error: 'คลังไม่รับสินค้าวันพุธ', code: 'CLOSED_DAY' },
        { status: 400, statusText: 'Bad Request' })

      expect(text('[data-test="availability-error"]')).toBe('คลังไม่รับสินค้าวันพุธ')
    })
  })

  describe('window choice', () => {
    const availabilityReq = () => http.expectOne(r => r.url === `${BOOKING}/availability`)
    const full2 = [availability[0], { ...availability[1], usedUnits: 10, remainingUnits: 0 }]
    const pressed = (sel: string) => q(sel)!.getAttribute('aria-pressed')
    const submit = () => q<HTMLButtonElement>('[data-test="booking-submit"]')!

    const chooseWindow2 = async () => {
      await openPanel([row()], info())
      await click('[data-test="window-2"]')
    }

    it('keeps the chosen window when the new date still has room', async () => {
      await chooseWindow2()
      await type('[data-test="booking-date"]', '2026-12-28')
      await flush(availabilityReq(), availability)

      expect(pressed('[data-test="window-2"]')).toBe('true')
      await click('[data-test="booking-submit"]')
      const post = http.expectOne(BOOKING)
      expect(post.request.body).toEqual(jasmine.objectContaining({ visitDate: '2026-12-28', windowId: 2 }))
      await flush(post, { booking: current(), fallbackUsed: false }, { status: 201, statusText: 'Created' })
    })

    it('leaves nothing chosen when the new date has no room, until staff pick again', async () => {
      await chooseWindow2()
      await type('[data-test="booking-date"]', '2026-12-28')
      await flush(availabilityReq(), full2)

      expect(pressed('[data-test="window-none"]')).toBe('false')
      expect(text('[data-test="window-unset"]')).toContain('13:00-17:00')
      expect(q('[data-test="window-hint"]')).toBeNull()
      expect(submit().disabled).toBeTrue()
      await click('[data-test="booking-submit"]')
      http.expectNone(BOOKING)

      await click('[data-test="window-none"]')
      expect(q('[data-test="window-unset"]')).toBeNull()
      await click('[data-test="booking-submit"]')
      const post = http.expectOne(BOOKING)
      expect(post.request.body).toEqual(jasmine.objectContaining({ visitDate: '2026-12-28', windowId: null }))
      await flush(post, { booking: current(), fallbackUsed: true }, { status: 201, statusText: 'Created' })
    })

    it('leaves nothing chosen when the new date cannot be checked', async () => {
      await chooseWindow2()
      await type('[data-test="booking-date"]', '2026-12-28')
      await flush(availabilityReq(), null, { status: 500, statusText: 'Server Error' })

      expect(q('[data-test="window-unset"]')).not.toBeNull()
      expect(submit().disabled).toBeTrue()
    })

    it('never books "no window" by itself after a WINDOW_FULL refusal', async () => {
      await chooseWindow2()
      await click('[data-test="booking-submit"]')
      await flush(http.expectOne(BOOKING), { error: 'ช่วงเวลานี้เต็มแล้ว', code: 'WINDOW_FULL' }, { status: 409, statusText: 'Conflict' })
      await flush(availabilityReq(), full2)

      expect(pressed('[data-test="window-none"]')).toBe('false')
      expect(q('[data-test="window-unset"]')).not.toBeNull()
      await click('[data-test="booking-submit"]')
      http.expectNone(BOOKING)
    })

    it('keeps the chosen window on a refusal that is not about the window', async () => {
      await chooseWindow2()
      await click('[data-test="booking-submit"]')
      await flush(http.expectOne(BOOKING), { error: 'PO นี้มีการจองอยู่แล้ว', code: 'ORDER_ALREADY_BOOKED' }, { status: 409, statusText: 'Conflict' })

      expect(text('[data-test="booking-error"]')).toBe('PO นี้มีการจองอยู่แล้ว')
      expect(pressed('[data-test="window-2"]')).toBe('true')
      expect(submit().disabled).toBeFalse()
    })
  })

  it('keeps the form filled when an extra PO is closed', async () => {
    await openPanel([row()], info())
    await click('[data-test="extra-add"]')
    await type('[data-test="extra-numb-0"]', 'PO77')
    await click('[data-test="booking-submit"]')
    await flush(http.expectOne(BOOKING), { error: 'ใบสั่งซื้อ PO77 ปิดแล้ว', code: 'PO_CLOSED' }, { status: 400, statusText: 'Bad Request' })

    expect(text('[data-test="booking-error"]')).toBe('ใบสั่งซื้อ PO77 ปิดแล้ว')
    expect(q<HTMLInputElement>('[data-test="extra-numb-0"]')!.value).toBe('PO77')
  })

  describe('cancel refused', () => {
    const cancelTwice = async () => {
      await openPanel([row({ booked: true })], info({ currentBooking: current() }))
      await click('[data-test="booking-cancel"]')
      await click('[data-test="booking-cancel"]')
    }

    it('shows the newer booking and cancels nothing when the booking changed', async () => {
      await cancelTwice()
      await flush(http.expectOne(`${BOOKING}/cancel`), { error: 'การจองเปลี่ยนไปแล้ว', code: 'BOOKING_CHANGED' }, { status: 409, statusText: 'Conflict' })
      await flush(http.expectOne(BOOKING), info({ currentBooking: current({ visitId: 8, visitDate: '2026-12-24' }) }))

      expect(text('[data-test="cancel-error"]')).toBe('การจองเปลี่ยนไปแล้ว')
      expect(text('[data-test="booked-date"]')).toBe('24/12/2569')
      expect(text('[data-test="booking-cancel"]')).toBe('ยกเลิกการจอง')
      expect(text('[data-test="booking-booked"]')).not.toContain('จองคิวเรียบร้อยแล้ว')
      http.expectNone(`${BOOKING}/cancel`)
    })

    const expectFreshForm = async (message: string) => {
      await flush(http.expectOne(BOOKING), info())
      await flush(http.expectOne(r => r.url === `${BOOKING}/availability`), availability)

      expect(text('[data-test="booking-error"]')).toBe(message)
      expect(q<HTMLInputElement>('[data-test="booking-date"]')!.value).toBe('2026-12-22')
      expect(text('[data-test="window-hint"]')).toContain('22/12/2569')
      expect(text('[data-test="window-2"]')).toContain('ว่าง 6')
      expect(text('[data-test="open-booking"]')).toBe('จองคิว')
    }

    it('says so and starts a fresh form when the booking is already gone', async () => {
      await cancelTwice()
      await flush(http.expectOne(`${BOOKING}/cancel`), { error: 'ไม่มีการจองที่ใช้งานอยู่', code: 'BOOKING_GONE' }, { status: 404, statusText: 'Not Found' })
      await expectFreshForm('ไม่มีการจองที่ใช้งานอยู่')
    })

    it('does the same for an old API that answers a bare 404', async () => {
      await cancelTwice()
      await flush(http.expectOne(`${BOOKING}/cancel`), null, { status: 404, statusText: 'Not Found' })
      await expectFreshForm('การจองนี้ถูกยกเลิกไปแล้ว')
    })
  })

  it('shows the server text of a refused booking read', async () => {
    await openList([row()])
    await click('[data-test="open-booking"]')
    await flush(http.expectOne(BOOKING), { error: 'ไม่พบ PO ในระบบ', code: 'PO_NOT_FOUND' }, { status: 404, statusText: 'Not Found' })

    expect(text('[data-test="booking-load-error"]')).toContain('ไม่พบ PO ในระบบ')
  })

  it('closes the panel with its button and gives every button an accessible name', async () => {
    await openPanel([row()], info())

    const nameless = Array.from(el().querySelectorAll('table button, [data-test="booking-panel"] button')).filter(b => !(b.textContent?.trim() || b.getAttribute('aria-label')))
    expect(nameless.length).toBe(0)
    await click('[data-test="booking-close"]')
    expect(q('[data-test="booking-panel"]')).toBeNull()
  })
})
