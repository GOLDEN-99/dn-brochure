import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { apiErrorMessage } from '../../shared/libs/receiving.util';
import { PoEmailApiService } from './po-email-api.service';

describe('PoEmailApiService', () => {
  let svc: PoEmailApiService
  let http: HttpTestingController
  const base = `${environment.oi}/inbound-outbound/po-emails`

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] })
    svc = TestBed.inject(PoEmailApiService)
    http = TestBed.inject(HttpTestingController)
  })
  afterEach(() => http.verify())

  it('lists with the filter as query parameters', () => {
    svc.list({ compType: 'HU', from: '2026-12-01', to: '2026-12-10', state: 'unsent' }).subscribe()
    const req = http.expectOne(r => r.url === base)
    expect(req.request.method).toBe('GET')
    expect(req.request.params.get('compType')).toBe('HU')
    expect(req.request.params.get('state')).toBe('unsent')
    req.flush([])
  })

  it('reads the document as a blob from an encoded path', async () => {
    const result = firstValueFrom(svc.getDocument('HU', 'PO 26/001'))
    const req = http.expectOne(`${base}/HU/PO%2026%2F001/document`)
    expect(req.request.method).toBe('GET')
    expect(req.request.responseType).toBe('blob')
    expect(req.request.headers.has('Authorization')).toBeFalse()
    const pdf = new Blob(['%PDF-1.7'], { type: 'application/pdf' })
    req.flush(pdf)

    expect(await result).toBe(pdf)
  })

  it('parses the JSON { error } out of a blob error body', async () => {
    const result = firstValueFrom(svc.getDocument('DN', 'DN2600002')).catch(e => e)
    http.expectOne(`${base}/DN/DN2600002/document`).flush(
      new Blob([JSON.stringify({ error: 'ไม่พบใบสั่งซื้อ' })], { type: 'application/json' }),
      { status: 404, statusText: 'Not Found' },
    )

    const err = await result
    expect(err).toEqual(jasmine.any(HttpErrorResponse))
    expect(err.status).toBe(404)
    expect(apiErrorMessage(err)).toBe('ไม่พบใบสั่งซื้อ')
  })

  it('leaves no message when the error body is not JSON', async () => {
    const result = firstValueFrom(svc.getDocument('HU', 'PO1')).catch(e => e)
    http.expectOne(`${base}/HU/PO1/document`).flush(new Blob(['<html>bad gateway</html>']), { status: 502, statusText: 'Bad Gateway' })

    const err = await result
    expect(err.status).toBe(502)
    expect(apiErrorMessage(err)).toBeNull()
  })
  describe('arrival memo', () => {
    const booking = `${base}/HU/PO%2026%2F001/booking`

    it('reads the booking of a PO from an encoded path', () => {
      svc.getBooking('HU', 'PO 26/001').subscribe()
      const req = http.expectOne(booking)
      expect(req.request.method).toBe('GET')
      req.flush({})
    })

    it('reads availability with the date as a query parameter', () => {
      svc.getAvailability('HU', 'PO 26/001', '2026-12-24').subscribe()
      const req = http.expectOne(r => r.url === `${booking}/availability`)
      expect(req.request.method).toBe('GET')
      expect(req.request.params.get('date')).toBe('2026-12-24')
      req.flush([])
    })

    it('posts the booking body as given', () => {
      const body = { visitDate: null, windowId: null, billCount: 1, extraOrders: null, note: null, createdBy: '4065' }
      svc.book('HU', 'PO 26/001', body).subscribe()
      const req = http.expectOne(booking)
      expect(req.request.method).toBe('POST')
      expect(req.request.body).toEqual(body)
      req.flush({}, { status: 201, statusText: 'Created' })
    })

    it('posts the cancel to /cancel with who cancelled', () => {
      svc.cancelBooking('HU', 'PO 26/001', { cancelledBy: '4065', visitId: 7 }).subscribe()
      const req = http.expectOne(`${booking}/cancel`)
      expect(req.request.method).toBe('POST')
      expect(req.request.body).toEqual({ cancelledBy: '4065', visitId: 7 })
      req.flush(null, { status: 204, statusText: 'No Content' })
    })
  })

  describe('e-mail', () => {
    it('reads the send mode', () => {
      svc.getSendConfig().subscribe()
      const req = http.expectOne(`${base}/send-config`)
      expect(req.request.method).toBe('GET')
      req.flush({ mode: 'off', redirectTo: [], allowedDomains: [], testSuppliers: null })
    })

    it('reads and saves the standing text of one company', () => {
      svc.getText('DN').subscribe()
      const get = http.expectOne(`${base}/texts/DN`)
      expect(get.request.method).toBe('GET')
      get.flush({})
      svc.saveText('HU', 'สถานที่จัดส่ง', '4065').subscribe()
      const put = http.expectOne(`${base}/texts/HU`)
      expect(put.request.method).toBe('PUT')
      expect(put.request.body).toEqual({ text: 'สถานที่จัดส่ง', updatedBy: '4065' })
      put.flush({})
    })

    it('posts a send to an encoded path', () => {
      svc.send('HU', 'PO 26/001', { sentBy: '4065', to: null, resend: false, note: null }).subscribe()
      const req = http.expectOne(`${base}/HU/PO%2026%2F001/send`)
      expect(req.request.method).toBe('POST')
      expect(req.request.body).toEqual({ sentBy: '4065', to: null, resend: false, note: null })
      req.flush({})
    })
  })
})
