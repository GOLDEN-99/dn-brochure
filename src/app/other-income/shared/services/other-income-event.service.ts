import { inject, Injectable } from '@angular/core';
import { ApiService } from '../../../shared/services/api.service';
import { environment } from '../../../../environments/environment';
import { TContractLabel, TPostContractLabelReq } from '../types/other-income.type';
import { toSignal } from '@angular/core/rxjs-interop';
import { BehaviorSubject, catchError, EMPTY, map, Observable, switchMap, tap } from 'rxjs';

/** Until the API ships `isActive`, prod omits it: a row without the field is active. */
type TContractLabelRes = Omit<TContractLabel, 'isActive'> & { isActive?: boolean }

@Injectable({
  providedIn: 'root',
})
export class OtherIncomeEventService {

  private readonly api = inject(ApiService)
  private readonly url = `${environment.oi}/v2/master/events`
  private readonly load$ = new BehaviorSubject<void>(undefined)
  private readonly event$ = this.load$.pipe(
    switchMap(() => this.api.get<TContractLabelRes[]>(this.url).pipe(
      map(rows => rows.map(row => ({ ...row, isActive: row.isActive ?? true }))),
      // A failed load keeps the last list (empty before the first success).
      catchError(() => EMPTY),
    )),
  )
  /** Every label, hidden ones included (`isActive: false`). */
  event = toSignal(this.event$, { initialValue: [] as TContractLabel[] })

  reload(): void {
    this.load$.next()
  }

  create(req: TPostContractLabelReq): Observable<TContractLabel> {
    return this.api.post<TContractLabel>(this.url, req).pipe(tap(() => this.reload()))
  }

  /** Soft delete: the API sets `isActive` false and the row stays in `event()`. */
  remove(id: number): Observable<void> {
    return this.api.delete<void>(`${this.url}/${id}`).pipe(tap(() => this.reload()))
  }
}
