import { inject, Injectable } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ApiService } from '../../../shared/services/api.service';
import { environment } from '../../../../environments/environment';
import { TIncomeLabel, TPostIncomeLabelReq } from '../types/other-income.type';
import { BehaviorSubject, catchError, EMPTY, map, Observable, switchMap, tap } from 'rxjs';

/** Until the API ships `isActive`, prod omits it: a row without the field is active. */
type TIncomeLabelRes = Omit<TIncomeLabel, 'isActive'> & { isActive?: boolean }

@Injectable({
  providedIn: 'root',
})
export class OtherIncomeIncomeService {
  private readonly api = inject(ApiService)
  private readonly url = `${environment.oi}/v2/master/incomes`
  private readonly load$ = new BehaviorSubject<void>(undefined)
  private readonly income$ = this.load$.pipe(
    switchMap(() => this.api.get<TIncomeLabelRes[]>(this.url).pipe(
      map(rows => rows.map(row => ({ ...row, isActive: row.isActive ?? true }))),
      // A failed load keeps the last list (empty before the first success).
      catchError(() => EMPTY),
    )),
  )
  /** Every label, hidden ones included (`isActive: false`). */
  income = toSignal(this.income$, { initialValue: [] as TIncomeLabel[] })

  reload(): void {
    this.load$.next()
  }

  create(req: TPostIncomeLabelReq): Observable<TIncomeLabel> {
    return this.api.post<TIncomeLabel>(this.url, req).pipe(tap(() => this.reload()))
  }

  /** Soft delete: the API sets `isActive` false and the row stays in `income()`. */
  remove(id: number): Observable<void> {
    return this.api.delete<void>(`${this.url}/${id}`).pipe(tap(() => this.reload()))
  }
}
