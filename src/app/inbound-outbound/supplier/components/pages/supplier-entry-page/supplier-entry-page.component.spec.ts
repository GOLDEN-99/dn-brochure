import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { SupplierBookingApiService } from '../../../services/supplier-booking-api.service';
import { SESSION_NOT_FOUND_TEXT } from '../../../../shared/libs/supplier-booking.util';
import { SupplierEntryPageComponent } from './supplier-entry-page.component';

describe('SupplierEntryPageComponent', () => {
  let fixture: ComponentFixture<SupplierEntryPageComponent>
  let api: jasmine.SpyObj<SupplierBookingApiService>
  let router: jasmine.SpyObj<Router>

  const el = () => fixture.nativeElement as HTMLElement
  const byId = <T extends HTMLElement>(id: string) => el().querySelector<T>(`[data-testid="${id}"]`)!
  const type = (id: string, value: string) => {
    const input = byId<HTMLInputElement>(id)
    input.value = value
    input.dispatchEvent(new Event('input'))
  }
  const fill = (total = '1,200') => {
    byId('entry-comp-DN').click()
    type('entry-order-numb', ' PO9 ')
    type('entry-total', total)
    fixture.detectChanges()
  }

  beforeEach(() => {
    api = jasmine.createSpyObj<SupplierBookingApiService>('SupplierBookingApiService', ['createSession'])
    router = jasmine.createSpyObj<Router>('Router', ['navigate'])
    router.navigate.and.resolveTo(true)
    TestBed.configureTestingModule({
      providers: [
        { provide: SupplierBookingApiService, useValue: api },
        { provide: Router, useValue: router },
      ],
    })
    fixture = TestBed.createComponent(SupplierEntryPageComponent)
    fixture.detectChanges()
  })

  it('caps the PO number at the API limit', () => {
    expect(byId<HTMLInputElement>('entry-order-numb').maxLength).toBe(30)
  })

  it('opens the booking page with the token in the query string', () => {
    api.createSession.and.returnValue(of({ token: 'abc', expiresAt: '' }))
    fill()
    byId('entry-submit').click()
    expect(api.createSession).toHaveBeenCalledWith({ compType: 'DN', orderNumb: 'PO9', totalAmount: 1200 })
    expect(router.navigate).toHaveBeenCalledWith(['/inbound-outbound/supplier/booking'], { queryParams: { t: 'abc' } })
  })

  it('does not call the API until the company, PO and total are filled', () => {
    byId('entry-submit').click()
    fixture.detectChanges()
    expect(api.createSession).not.toHaveBeenCalled()
    expect(byId('entry-error').textContent).toContain('เลือกบริษัท')
  })

  it('shows one neutral message on a 404', () => {
    api.createSession.and.returnValue(throwError(() => new HttpErrorResponse({ status: 404 })))
    fill()
    byId('entry-submit').click()
    fixture.detectChanges()
    expect(byId('entry-error').textContent).toContain(SESSION_NOT_FOUND_TEXT)
    expect(router.navigate).not.toHaveBeenCalled()
  })

  it('shows the wait message of a 429', () => {
    api.createSession.and.returnValue(throwError(() => new HttpErrorResponse({
      status: 429, error: { error: 'ลองหลายครั้งเกินไป กรุณารอ 15 นาทีแล้วลองใหม่', code: 'TOO_MANY_ATTEMPTS' },
    })))
    fill()
    byId('entry-submit').click()
    fixture.detectChanges()
    expect(byId('entry-error').textContent).toContain('กรุณารอ 15 นาที')
    expect(router.navigate).not.toHaveBeenCalled()
  })

  it('says the service is not ready on a 503', () => {
    api.createSession.and.returnValue(throwError(() => new HttpErrorResponse({ status: 503 })))
    fill()
    byId('entry-submit').click()
    fixture.detectChanges()
    expect(byId('entry-error').textContent).toContain('ยังไม่พร้อม')
  })
})
