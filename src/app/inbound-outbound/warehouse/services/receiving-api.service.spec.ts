import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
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
})
