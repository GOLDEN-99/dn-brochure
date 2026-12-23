import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../../../shared/services/api.service';
import { environment } from '../../../../environments/environment';
import {
  TSupplierAvailability,
  TSupplierBookingInfo,
  TSupplierBookReq,
  TSupplierCurrentBooking,
  TSupplierSessionReq,
  TSupplierSessionRes,
} from '../../shared/types/supplier.type';

/**
 * other-income-api `/inbound-outbound/supplier`: anonymous. The token is the credential; it travels in
 * the URL / body of these calls only and is never stored or logged by this app.
 */
@Injectable({ providedIn: 'root' })
export class SupplierBookingApiService {
  private readonly api = inject(ApiService)
  private readonly url = `${environment.oi}/inbound-outbound/supplier`

  createSession(req: TSupplierSessionReq): Observable<TSupplierSessionRes> {
    return this.api.post<TSupplierSessionRes>(`${this.url}/session`, req)
  }

  getBooking(token: string): Observable<TSupplierBookingInfo> {
    return this.api.get<TSupplierBookingInfo>(`${this.url}/booking`, { params: { token } })
  }

  getAvailability(token: string, date: string): Observable<TSupplierAvailability[]> {
    return this.api.get<TSupplierAvailability[]>(`${this.url}/availability`, { params: { token, date } })
  }

  book(req: TSupplierBookReq): Observable<TSupplierCurrentBooking> {
    return this.api.post<TSupplierCurrentBooking>(`${this.url}/booking`, req)
  }

  /** `visitId` is the booking on screen; the API refuses when the PO's active booking is a different one. */
  cancel(token: string, visitId: number): Observable<void> {
    return this.api.post<void>(`${this.url}/booking/cancel`, { token, visitId })
  }
}
