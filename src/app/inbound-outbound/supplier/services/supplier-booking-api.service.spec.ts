import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '../../../../environments/environment';
import { SupplierBookingApiService } from './supplier-booking-api.service';

describe('SupplierBookingApiService', () => {
  let svc: SupplierBookingApiService
  let http: HttpTestingController
  const base = `${environment.oi}/inbound-outbound/supplier`

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] })
    svc = TestBed.inject(SupplierBookingApiService)
    http = TestBed.inject(HttpTestingController)
  })
  afterEach(() => http.verify())

  it('posts the session request', () => {
    svc.createSession({ compType: 'HU', orderNumb: 'PO1', totalAmount: 1200 }).subscribe()
    const req = http.expectOne(`${base}/session`)
    expect(req.request.method).toBe('POST')
    expect(req.request.body).toEqual({ compType: 'HU', orderNumb: 'PO1', totalAmount: 1200 })
    req.flush({ token: 'x', expiresAt: '' })
  })

  it('sends the token as a query parameter on the booking read', () => {
    svc.getBooking('tok').subscribe()
    const req = http.expectOne(r => r.url === `${base}/booking`)
    expect(req.request.method).toBe('GET')
    expect(req.request.params.get('token')).toBe('tok')
    req.flush({})
  })

  it('reads availability for a date', () => {
    svc.getAvailability('tok', '2026-12-02').subscribe()
    const req = http.expectOne(r => r.url === `${base}/availability`)
    expect(req.request.params.get('token')).toBe('tok')
    expect(req.request.params.get('date')).toBe('2026-12-02')
    req.flush([])
  })

  it('posts a booking and a cancel with the token in the body', () => {
    const body = {
      token: 'tok', visitDate: '2026-12-02', windowId: 1, billCount: 2, extraOrders: [], driverPhone: null, note: null,
    }
    svc.book(body).subscribe()
    const book = http.expectOne(`${base}/booking`)
    expect(book.request.method).toBe('POST')
    expect(book.request.body).toEqual(body)
    book.flush({})

    svc.cancel('tok', 9).subscribe()
    const cancel = http.expectOne(`${base}/booking/cancel`)
    expect(cancel.request.body).toEqual({ token: 'tok', visitId: 9 })
    cancel.flush(null, { status: 204, statusText: 'No Content' })
  })
})
