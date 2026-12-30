import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { catchError, from, Observable, switchMap, throwError } from 'rxjs';
import { ApiService } from '../../../shared/services/api.service';
import { environment } from '../../../../environments/environment';
import { TPoBookingInfo, TPoBookReq, TPoBookRes, TPoCancelReq } from '../../shared/types/po-booking.type';
import {
  TPoEmailApiParams,
  TPoEmailRow,
  TPoEmailSendConfig,
  TPoEmailSendReq,
  TPoEmailSendRes,
  TPoEmailText,
} from '../../shared/types/po-email.type';
import { TCompType } from '../../shared/types/receiving.type';
import { TSupplierAvailability } from '../../shared/types/supplier.type';

/** other-income-api `/inbound-outbound/po-emails`: open HU and DN POs, their document, booking and e-mail. */
@Injectable({ providedIn: 'root' })
export class PoEmailApiService {
  private readonly api = inject(ApiService)
  /** `ApiService` has no `responseType`; the PDF call goes to `HttpClient` directly (same interceptors). */
  private readonly http = inject(HttpClient)
  private readonly url = `${environment.oi}/inbound-outbound/po-emails`

  list(params: TPoEmailApiParams): Observable<TPoEmailRow[]> {
    return this.api.get<TPoEmailRow[]>(this.url, { params: { ...params } })
  }

  /**
   * The PO as a PDF, rendered from the live PO data. A refusal (400, 404) comes back with its `{ error }`
   * body already parsed out of the Blob, so `apiErrorMessage` reads it like any other call.
   */
  getDocument(compType: TCompType, orderNumb: string): Observable<Blob> {
    const url = `${this.url}/${encodeURIComponent(compType)}/${encodeURIComponent(orderNumb)}/document`
    return this.http.get(url, { responseType: 'blob' }).pipe(
      catchError(err => from(withJsonErrorBody(err)).pipe(switchMap(parsed => throwError(() => parsed)))),
    )
  }

  /** What this server does with a send: off, to the test inbox, or to the supplier. */
  getSendConfig(): Observable<TPoEmailSendConfig> {
    return this.api.get<TPoEmailSendConfig>(`${this.url}/send-config`)
  }

  getText(compType: TCompType): Observable<TPoEmailText> {
    return this.api.get<TPoEmailText>(`${this.url}/texts/${encodeURIComponent(compType)}`)
  }

  /** An empty text clears it. */
  saveText(compType: TCompType, text: string, updatedBy: string): Observable<TPoEmailText> {
    return this.api.put<TPoEmailText>(`${this.url}/texts/${encodeURIComponent(compType)}`, { text, updatedBy })
  }

  send(compType: TCompType, orderNumb: string, req: TPoEmailSendReq): Observable<TPoEmailSendRes> {
    return this.api.post<TPoEmailSendRes>(`${this.url}/${encodeURIComponent(compType)}/${encodeURIComponent(orderNumb)}/send`, req)
  }

  /** The arrival memo of one PO: segments are encoded, so a PO number with a slash or a space cannot change the route. */
  private bookingUrl(compType: TCompType, orderNumb: string): string {
    return `${this.url}/${encodeURIComponent(compType)}/${encodeURIComponent(orderNumb)}/booking`
  }

  getBooking(compType: TCompType, orderNumb: string): Observable<TPoBookingInfo> {
    return this.api.get<TPoBookingInfo>(this.bookingUrl(compType, orderNumb))
  }

  getAvailability(compType: TCompType, orderNumb: string, date: string): Observable<TSupplierAvailability[]> {
    return this.api.get<TSupplierAvailability[]>(`${this.bookingUrl(compType, orderNumb)}/availability`, { params: { date } })
  }

  book(compType: TCompType, orderNumb: string, req: TPoBookReq): Observable<TPoBookRes> {
    return this.api.post<TPoBookRes>(this.bookingUrl(compType, orderNumb), req)
  }

  cancelBooking(compType: TCompType, orderNumb: string, req: TPoCancelReq): Observable<void> {
    return this.api.post<void>(`${this.bookingUrl(compType, orderNumb)}/cancel`, req)
  }
}

/** With `responseType: 'blob'` the error body is a Blob too; swap in its JSON (or null when it is not JSON). */
async function withJsonErrorBody(err: unknown): Promise<unknown> {
  if (!(err instanceof HttpErrorResponse) || !(err.error instanceof Blob)) return err
  let body: unknown = null
  try {
    body = JSON.parse(await err.error.text())
  } catch {
    body = null
  }
  return new HttpErrorResponse({
    error: body,
    headers: err.headers,
    status: err.status,
    statusText: err.statusText,
    url: err.url ?? undefined,
  })
}
