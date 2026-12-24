import { inject, Injectable } from '@angular/core';
import { catchError, forkJoin, map, Observable, of } from 'rxjs';
import { ApiService } from '../../../shared/services/api.service';
import { environment } from '../../../../environments/environment';
import {
  TBookedCheckInReq,
  TCancellableStatus,
  TCompType,
  TReceivingBoard,
  TReceivingConfig,
  TReleaseTimeReq,
  TSupplierHit,
  TVisit,
  TWalkInCheckInReq,
} from '../../shared/types/receiving.type';

/** other-income-api `/inbound-outbound`: the warehouse side (check-in, queue, gates). */
@Injectable({ providedIn: 'root' })
export class ReceivingApiService {
  private readonly api = inject(ApiService)
  private readonly url = `${environment.oi}/inbound-outbound`
  private readonly supplierUrl = `${environment.oi}/v2/master/suppliers`

  getConfig(warehouseCode: string): Observable<TReceivingConfig> {
    return this.api.get<TReceivingConfig>(`${this.url}/config`, { params: { warehouseCode } })
  }

  /** The board of `date` (yyyy-MM-dd); without it today's, and the API decides what "today" is. */
  getBoard(warehouseCode: string, date?: string): Observable<TReceivingBoard> {
    const params: Record<string, string> = date ? { warehouseCode, date } : { warehouseCode }
    return this.api.get<TReceivingBoard>(`${this.url}/visits/board`, { params })
  }

  checkInWalkIn(req: TWalkInCheckInReq): Observable<TVisit> {
    return this.api.post<TVisit>(`${this.url}/visits/check-in`, req)
  }

  checkInBooked(id: number, req: TBookedCheckInReq): Observable<TVisit> {
    return this.api.post<TVisit>(`${this.url}/visits/${id}/check-in`, req)
  }

  assignGate(id: number, gateId: number, force: boolean): Observable<TVisit> {
    return this.api.post<TVisit>(`${this.url}/visits/${id}/assign-gate`, { gateId, force })
  }

  /** Release a truck. Without `typed` the server stamps its own time. */
  finish(id: number, typed?: TReleaseTimeReq): Observable<TVisit> {
    return this.api.post<TVisit>(`${this.url}/visits/${id}/finish`, typed ?? {})
  }

  /** Correct the release time of a DONE truck. */
  finishTime(id: number, req: TReleaseTimeReq): Observable<TVisit> {
    return this.api.post<TVisit>(`${this.url}/visits/${id}/finish-time`, req)
  }

  /** `expectedStatus` is the status on screen; the API answers 409 VISIT_CHANGED when the truck has moved on. */
  cancel(id: number, reason: string | null, expectedStatus: TCancellableStatus): Observable<TVisit> {
    return this.api.post<TVisit>(`${this.url}/visits/${id}/cancel`, { reason, expectedStatus })
  }

  /** Suppliers of both companies by name. A failed lookup is an empty list: the name can still be typed. */
  searchSuppliers(compName: string, limit = 6): Observable<TSupplierHit[]> {
    const one = (compType: TCompType) =>
      this.api.get<{ compCode: string, compName: string }[]>(this.supplierUrl, { params: { compType, compName } }).pipe(
        map(rows => rows.slice(0, limit).map(r => ({ compCode: r.compCode, compName: r.compName, compType }))),
        catchError(() => of([] as TSupplierHit[])),
      )
    return forkJoin([one('DN'), one('HU')]).pipe(map(([dn, hu]) => [...dn, ...hu]))
  }
}
