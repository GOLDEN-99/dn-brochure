import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ReceivingApiService } from './receiving-api.service';

describe('ReceivingApiService', () => {
  it('cancels with the status the screen showed', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] })
    const http = TestBed.inject(HttpTestingController)

    TestBed.inject(ReceivingApiService).cancel(4, null, 'BOOKED').subscribe()

    const req = http.expectOne(`${environment.oi}/inbound-outbound/visits/4/cancel`)
    expect(req.request.method).toBe('POST')
    expect(req.request.body).toEqual({ reason: null, expectedStatus: 'BOOKED' })
    http.verify()
  })

  const post = (call: (api: ReceivingApiService) => Observable<unknown>) => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] })
    const http = TestBed.inject(HttpTestingController)
    call(TestBed.inject(ReceivingApiService)).subscribe()
    const { request } = http.expectOne(() => true)
    http.verify()
    return { method: request.method, url: request.url, body: request.body }
  }
  const visits = `${environment.oi}/inbound-outbound/visits`
  const typed = { finishedAt: '2026-11-25T11:05', by: '4065' }

  it('reads today\'s board without a date and another day\'s with one', () => {
    expect(post(api => api.getBoard('BMS')).url).toBe(`${visits}/board`)
    TestBed.resetTestingModule()
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] })
    TestBed.inject(ReceivingApiService).getBoard('BMS', '2026-11-26').subscribe()
    const { request } = TestBed.inject(HttpTestingController).expectOne(() => true)
    expect(request.params.toString()).toBe('warehouseCode=BMS&date=2026-11-26')
  })

  it('releases a truck without a typed time', () => {
    expect(post(api => api.finish(3))).toEqual({ method: 'POST', url: `${visits}/3/finish`, body: {} })
  })

  it('releases a truck with the typed time and staff code', () => {
    expect(post(api => api.finish(3, typed))).toEqual({ method: 'POST', url: `${visits}/3/finish`, body: typed })
  })

  it('corrects the release time of a finished truck', () => {
    expect(post(api => api.finishTime(3, typed))).toEqual({ method: 'POST', url: `${visits}/3/finish-time`, body: typed })
  })
})
