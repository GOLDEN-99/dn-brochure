import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { SupplierBookingApiService } from '../../../services/supplier-booking-api.service';
import {
  TSupplierAvailability,
  TSupplierBookingInfo,
  TSupplierCurrentBooking,
} from '../../../../shared/types/supplier.type';
import { SupplierBookingPageComponent } from './supplier-booking-page.component';

const INFO: TSupplierBookingInfo = {
  supplierName: 'บริษัท ตัวอย่าง', compType: 'HU', orderNumb: 'PO1', orderDate: '2026-11-30', poOpen: true,
  warehouseCode: 'BMS', warehouseName: 'คลังบุญมีทรัพย์', sizeMMinBills: 2, sizeLMinBills: 6,
  bookableFrom: '2026-12-02', bookableTo: '2026-12-15',
  windows: [
    { id: 1, label: '08:00–10:00', startMinute: 480, endMinute: 600 },
    { id: 2, label: '10:00–12:00', startMinute: 600, endMinute: 720 },
  ],
  currentBooking: null,
}

const AVAIL: TSupplierAvailability[] = [
  { windowId: 1, label: '08:00–10:00', capacityUnits: 6, usedUnits: 6, remainingUnits: 0 },
  { windowId: 2, label: '10:00–12:00', capacityUnits: 6, usedUnits: 1, remainingUnits: 5 },
]

const BOOKING: TSupplierCurrentBooking = {
  visitId: 9, visitDate: '2026-12-02', windowId: 2, windowLabel: '10:00–12:00', status: 'BOOKED', billCount: 3,
  sizeClass: 'M', orders: [{ compType: 'HU', orderNumb: 'PO1' }, { compType: 'DN', orderNumb: 'D7' }],
}

describe('SupplierBookingPageComponent', () => {
  let fixture: ComponentFixture<SupplierBookingPageComponent>
  let api: jasmine.SpyObj<SupplierBookingApiService>

  const el = () => fixture.nativeElement as HTMLElement
  const q = <T extends HTMLElement>(id: string) => el().querySelector<T>(`[data-testid="${id}"]`)
  const type = (id: string, value: string) => {
    const input = q<HTMLInputElement>(id)!
    input.value = value
    input.dispatchEvent(new Event('input'))
  }

  const create = (token: string | null = 'tok', info: Observable<TSupplierBookingInfo> = of(INFO)) => {
    api = jasmine.createSpyObj<SupplierBookingApiService>('SupplierBookingApiService',
      ['getBooking', 'getAvailability', 'book', 'cancel'])
    api.getBooking.and.returnValue(info)
    api.getAvailability.and.returnValue(of(AVAIL))
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: SupplierBookingApiService, useValue: api },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: new Map(token === null ? [] : [['t', token]]) } } },
      ],
    })
    fixture = TestBed.createComponent(SupplierBookingPageComponent)
    fixture.detectChanges()
  }

  it('without a token shows the invalid-link state with a way back to the entry page', () => {
    create(null)
    expect(api.getBooking).not.toHaveBeenCalled()
    expect(q('booking-invalid-link')).toBeTruthy()
    expect(q<HTMLAnchorElement>('booking-to-entry')!.getAttribute('href')).toBe('/inbound-outbound/supplier')
  })

  it('a 401 is an invalid link, a 503 is unavailable', () => {
    create('tok', throwError(() => new HttpErrorResponse({ status: 401 })))
    expect(q('booking-invalid-link')).toBeTruthy()
    TestBed.resetTestingModule()
    create('tok', throwError(() => new HttpErrorResponse({ status: 503 })))
    expect(q('booking-unavailable')).toBeTruthy()
  })

  it('a closed PO with no booking cannot be booked', () => {
    create('tok', of({ ...INFO, poOpen: false }))
    expect(q('booking-closed-po')).toBeTruthy()
    expect(q('booking-submit')).toBeNull()
  })

  it('shows the form with the first bookable date, limited by min/max, and loads its availability', () => {
    create()
    const date = q<HTMLInputElement>('booking-date')!
    expect(date.min).toBe('2026-12-02')
    expect(date.max).toBe('2026-12-15')
    expect(date.value).toBe('2026-12-02')
    expect(api.getAvailability).toHaveBeenCalledWith('tok', '2026-12-02')
    expect(q('booking-supplier')!.textContent).toContain('บริษัท ตัวอย่าง')
  })

  it('disables a full window and reloads availability when the date changes', () => {
    create()
    expect(q<HTMLButtonElement>('booking-window-1')!.disabled).toBeTrue()
    expect(q<HTMLButtonElement>('booking-window-2')!.disabled).toBeFalse()
    const date = q<HTMLInputElement>('booking-date')!
    date.value = '2026-12-03'
    date.dispatchEvent(new Event('change'))
    expect(api.getAvailability).toHaveBeenCalledWith('tok', '2026-12-03')
  })

  it('previews the size from the bill count', () => {
    create()
    expect(q('booking-size-preview')!.textContent).toContain('เล็ก')
    type('booking-bill-count', '7')
    fixture.detectChanges()
    expect(q('booking-size-preview')!.textContent).toContain('ใหญ่')
  })

  it('adds and removes extra PO rows, capped at 30', () => {
    create()
    q('booking-extra-add')!.click()
    q('booking-extra-add')!.click()
    fixture.detectChanges()
    expect(q('booking-extra-numb-1')).toBeTruthy()
    q('booking-extra-remove-0')!.click()
    fixture.detectChanges()
    expect(q('booking-extra-numb-1')).toBeNull()
    for (let i = 0; i < 40; i++) fixture.componentInstance.addExtra()
    expect(fixture.componentInstance.extraRows().length).toBe(30)
  })

  it('refuses to submit without a window and sends nothing', () => {
    create()
    q('booking-submit')!.click()
    fixture.detectChanges()
    expect(api.book).not.toHaveBeenCalled()
    expect(q('booking-error')!.textContent).toContain('ช่วงเวลา')
  })

  it('books and shows the confirmation', () => {
    create()
    api.book.and.returnValue(of(BOOKING))
    q('booking-window-2')!.click()
    type('booking-bill-count', '3')
    q('booking-extra-add')!.click()
    fixture.detectChanges()
    type('booking-extra-numb-0', ' D7 ')
    const comp = q<HTMLSelectElement>('booking-extra-comp-0')!
    comp.value = 'DN'
    comp.dispatchEvent(new Event('change'))
    type('booking-phone', '0812345678')
    q('booking-submit')!.click()
    fixture.detectChanges()

    expect(api.book).toHaveBeenCalledWith({
      token: 'tok', visitDate: '2026-12-02', windowId: 2, billCount: 3,
      extraOrders: [{ compType: 'DN', orderNumb: 'D7' }], driverPhone: '0812345678', note: null,
    })
    expect(q('booking-confirmation')).toBeTruthy()
    expect(q('booked-window')!.textContent).toContain('10:00–12:00')
    expect(q('booked-orders')!.textContent).toContain('DN D7')
  })

  it('on a 409 shows the server message and reloads availability', () => {
    create()
    api.book.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { error: 'ช่วงเวลานี้เต็มแล้ว' } })))
    q('booking-window-2')!.click()
    fixture.detectChanges()
    api.getAvailability.calls.reset()
    q('booking-submit')!.click()
    fixture.detectChanges()
    expect(q('booking-error')!.textContent).toContain('ช่วงเวลานี้เต็มแล้ว')
    expect(api.getAvailability).toHaveBeenCalledTimes(1)
    expect(fixture.componentInstance.windowId()).toBeNull()
  })

  describe('field limits', () => {
    const addRow = () => {
      q('booking-extra-add')!.click()
      fixture.detectChanges()
    }
    const paste = (id: string, text: string) => {
      const clipboardData = new DataTransfer()
      clipboardData.setData('text/plain', text)
      const event = new ClipboardEvent('paste', { clipboardData, cancelable: true })
      q<HTMLInputElement>(id)!.dispatchEvent(event)
      fixture.detectChanges()
      return event
    }
    const numbers = () => Array.from(el().querySelectorAll<HTMLInputElement>('[data-testid^="booking-extra-numb-"]')).map(i => i.value)

    it('caps every free-text field at the API limit', () => {
      create()
      addRow()
      expect(q<HTMLInputElement>('booking-phone')!.maxLength).toBe(30)
      expect(q<HTMLTextAreaElement>('booking-note')!.maxLength).toBe(500)
      expect(q<HTMLInputElement>('booking-extra-numb-0')!.maxLength).toBe(30)
    })

    it('counts the note only within 50 characters of the limit', () => {
      create()
      type('booking-note', 'x'.repeat(449))
      fixture.detectChanges()
      expect(q('booking-note-count')).toBeNull()
      type('booking-note', 'x'.repeat(450))
      fixture.detectChanges()
      expect(q('booking-note-count')!.textContent!.trim()).toBe('450/500')
    })

    it('splits several pasted PO numbers into rows of the same company', () => {
      create()
      addRow()
      const comp = q<HTMLSelectElement>('booking-extra-comp-0')!
      comp.value = 'DN'
      comp.dispatchEvent(new Event('change'))

      const event = paste('booking-extra-numb-0', ' D1, D2\nD3/D4 D5\r\n')

      expect(event.defaultPrevented).toBeTrue()
      expect(numbers()).toEqual(['D1', 'D2', 'D3', 'D4', 'D5'])
      expect(fixture.componentInstance.extraRows().map(r => r.compType)).toEqual(['DN', 'DN', 'DN', 'DN', 'DN'])
    })

    it('keeps what was already typed as its own number', () => {
      create()
      addRow()
      type('booking-extra-numb-0', 'PO10')
      fixture.detectChanges()
      const input = q<HTMLInputElement>('booking-extra-numb-0')!
      input.setSelectionRange(4, 4)

      paste('booking-extra-numb-0', 'PO11,PO12')

      expect(numbers()).toEqual(['PO10', 'PO11', 'PO12'])
    })

    it('leaves the paste of one number to the browser', () => {
      create()
      addRow()
      expect(paste('booking-extra-numb-0', 'PO77\n').defaultPrevented).toBeFalse()
      expect(numbers()).toEqual([''])
    })

    it('stops at 30 rows and names the numbers it did not add', () => {
      create()
      addRow()
      paste('booking-extra-numb-0', Array.from({ length: 32 }, (_, i) => 'P' + (i + 1)).join(','))

      expect(numbers().length).toBe(30)
      expect(numbers()[29]).toBe('P30')
      expect(q('booking-error')!.textContent).toContain('P31, P32')
    })
  })

  describe('booking the server could not save', () => {
    const save = (status: number, error: unknown) => {
      create()
      api.book.and.returnValue(throwError(() => new HttpErrorResponse({ status, error })))
      q('booking-window-2')!.click()
      type('booking-note', 'โน้ต')
      q('booking-submit')!.click()
      fixture.detectChanges()
    }

    for (const [status, code, message] of [
      [503, 'BUSY_RETRY', 'ระบบกำลังบันทึกรายการอื่นอยู่ กรุณาลองอีกครั้ง'],
      [500, 'INTERNAL', 'เกิดข้อผิดพลาดในระบบ กรุณาลองอีกครั้ง'],
    ] as const) {
      it(`${code}: shows the server text, keeps the form and can be pressed again`, () => {
        save(status, { error: message, code })

        expect(q('booking-error')!.textContent!.trim()).toBe(message)
        expect(q<HTMLTextAreaElement>('booking-note')!.value).toBe('โน้ต')
        expect(fixture.componentInstance.windowId()).toBe(2)
        expect(q<HTMLButtonElement>('booking-submit')!.disabled).toBeFalse()
      })
    }

    it('shows the generic text only when there is no body', () => {
      save(500, null)
      expect(q('booking-error')!.textContent!.trim()).toBe('จองไม่สำเร็จ กรุณาลองใหม่อีกครั้ง')
    })
  })

  describe('closed weekdays', () => {
    // 2026-12-06 is a Sunday.
    const closed: TSupplierBookingInfo = { ...INFO, bookableFrom: '2026-12-06', closedWeekdays: [0] }
    const pick = (value: string) => {
      const date = q<HTMLInputElement>('booking-date')!
      date.value = value
      date.dispatchEvent(new Event('change'))
      fixture.detectChanges()
    }

    it('starts on the first open day and names the closed one under the date', () => {
      create('tok', of(closed))

      expect(q<HTMLInputElement>('booking-date')!.value).toBe('2026-12-07')
      expect(api.getAvailability.calls.allArgs()).toEqual([['tok', '2026-12-07']])
      expect(q('booking-closed-days')!.textContent!.trim()).toBe('คลังปิดรับสินค้าทุกวันอาทิตย์')
      expect(q('booking-closed-day')).toBeNull()
    })

    it('on a picked Sunday says so, reads no availability and cannot be submitted', () => {
      create('tok', of(closed))
      q('booking-window-2')!.click()
      api.getAvailability.calls.reset()

      pick('2026-12-13')

      expect(q('booking-closed-day')!.textContent!.trim()).toBe('คลังไม่รับสินค้าวันอาทิตย์ กรุณาเลือกวันอื่น')
      expect(q('booking-window-2')).toBeNull()
      expect(q<HTMLButtonElement>('booking-submit')!.disabled).toBeTrue()
      expect(api.getAvailability).not.toHaveBeenCalled()

      pick('2026-12-14')
      expect(q('booking-closed-day')).toBeNull()
      expect(q('booking-window-2')).toBeTruthy()
      expect(q<HTMLButtonElement>('booking-submit')!.disabled).toBeFalse()
    })

    it('shows nothing about closed days for an API that does not send them', () => {
      create('tok', of({ ...INFO, bookableFrom: '2026-12-06' }))

      expect(q<HTMLInputElement>('booking-date')!.value).toBe('2026-12-06')
      expect(q('booking-closed-days')).toBeNull()
      expect(q('booking-closed-day')).toBeNull()
    })

    const refusal = () => new HttpErrorResponse({ status: 400, error: { error: 'คลังไม่รับสินค้าวันพุธ', code: 'CLOSED_DAY' } })

    it('shows a CLOSED_DAY refusal of a stale page and keeps the form', () => {
      create()
      api.book.and.returnValue(throwError(refusal))
      q('booking-window-2')!.click()
      type('booking-note', 'โน้ต')
      q('booking-submit')!.click()
      fixture.detectChanges()

      expect(q('booking-error')!.textContent!.trim()).toBe('คลังไม่รับสินค้าวันพุธ')
      expect(q<HTMLTextAreaElement>('booking-note')!.value).toBe('โน้ต')
      expect(fixture.componentInstance.windowId()).toBe(2)
    })

    it('shows a CLOSED_DAY refusal of the availability read', () => {
      create()
      api.getAvailability.and.returnValue(throwError(refusal))

      pick('2026-12-09')

      expect(q('booking-availability-error')!.textContent!.trim()).toBe('คลังไม่รับสินค้าวันพุธ')
    })
  })

  describe('booked', () => {
    beforeEach(() => create('tok', of({ ...INFO, currentBooking: BOOKING })))

    it('shows the existing booking and cancels in two clicks', () => {
      expect(q('booking-confirmation')).toBeTruthy()
      api.cancel.and.returnValue(of(undefined))
      api.getBooking.and.returnValue(of(INFO))
      q('booking-cancel')!.click()
      fixture.detectChanges()
      expect(api.cancel).not.toHaveBeenCalled()
      expect(q('booking-cancel')!.textContent).toContain('กดอีกครั้ง')
      q('booking-cancel')!.click()
      fixture.detectChanges()
      expect(api.cancel.calls.allArgs() as unknown as unknown[][]).toEqual([['tok', 9]])
      expect(q('booking-submit')).toBeTruthy()
    })
  })

  describe('cancel refused', () => {
    const refuseCancel = (status: number, error: unknown, next: TSupplierBookingInfo) => {
      create('tok', of({ ...INFO, currentBooking: BOOKING }))
      api.cancel.and.returnValue(throwError(() => new HttpErrorResponse({ status, error })))
      api.getBooking.and.returnValue(of(next))
      q('booking-cancel')!.click()
      fixture.detectChanges()
      q('booking-cancel')!.click()
      fixture.detectChanges()
    }

    it('shows the newer booking and cancels nothing when the booking changed', () => {
      refuseCancel(409, { error: 'การจองเปลี่ยนไปแล้ว', code: 'BOOKING_CHANGED' },
        { ...INFO, currentBooking: { ...BOOKING, visitId: 10, visitDate: '2026-12-05' } })

      expect(q('booking-cancel-error')!.textContent).toContain('การจองเปลี่ยนไปแล้ว')
      expect(q('booked-date')!.textContent).toContain('05/12/2569')
      expect(api.cancel).toHaveBeenCalledTimes(1)
    })

    it('says so and starts a fresh form when the booking is already gone', () => {
      refuseCancel(404, { error: 'ไม่มีการจองที่ใช้งานอยู่', code: 'BOOKING_GONE' }, INFO)

      expect(q('booking-confirmation')).toBeNull()
      expect(q('booking-error')!.textContent).toContain('ไม่มีการจองที่ใช้งานอยู่')
      expect(q<HTMLInputElement>('booking-date')!.value).toBe('2026-12-02')
      expect(q('booking-window-2')).toBeTruthy()
    })

    it('does the same for an old API that answers a bare 404', () => {
      refuseCancel(404, null, INFO)
      expect(q('booking-error')!.textContent).toContain('การจองนี้ถูกยกเลิกไปแล้ว')
    })
  })

  it('keeps the form filled when an extra PO is closed', () => {
    create()
    api.book.and.returnValue(throwError(() => new HttpErrorResponse({ status: 400, error: { error: 'ใบสั่งซื้อ D7 ปิดแล้ว', code: 'PO_CLOSED' } })))
    q('booking-window-2')!.click()
    q('booking-extra-add')!.click()
    fixture.detectChanges()
    type('booking-extra-numb-0', 'D7')
    q('booking-submit')!.click()
    fixture.detectChanges()

    expect(q('booking-error')!.textContent).toContain('ใบสั่งซื้อ D7 ปิดแล้ว')
    expect(q<HTMLInputElement>('booking-extra-numb-0')!.value).toBe('D7')
    expect(fixture.componentInstance.windowId()).toBe(2)
  })

  it('hides cancel once the truck has checked in', () => {
    create('tok', of({ ...INFO, currentBooking: { ...BOOKING, status: 'WAITING' } }))
    expect(q('booking-confirmation')).toBeTruthy()
    expect(q('booking-cancel')).toBeNull()
  })

  it('never writes the token to the console or to storage', () => {
    const log = spyOn(console, 'log')
    const error = spyOn(console, 'error')
    const setItem = spyOn(Storage.prototype, 'setItem')
    create()
    expect(log).not.toHaveBeenCalled()
    expect(error).not.toHaveBeenCalled()
    expect(setItem).not.toHaveBeenCalled()
  })
})
