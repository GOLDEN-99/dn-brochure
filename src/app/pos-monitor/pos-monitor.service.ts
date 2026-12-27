import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../service/api/api.service';
import { environment } from '../../environments/environment';
import {
  TPosMonitorAppUsage,
  TPosMonitorBranch,
  TPosMonitorClose,
  TPosMonitorLots,
  TPosMonitorMember,
  TPosMonitorReceipt,
  TPosMonitorScope,
  TPosMonitorSends,
  TPosMonitorSummary,
  TPosMonitorTransfer,
} from './pos-monitor.types';

/** other-income-api `/pos-monitor`: read only. The API keeps each answer for a minute. */
@Injectable({ providedIn: 'root' })
export class PosMonitorService {
  private readonly api = inject(ApiService)
  private readonly url = `${environment.oi}/pos-monitor`

  branches(emplCode: string): Observable<TPosMonitorBranch[]> {
    return this.api.get<TPosMonitorBranch[]>(`${this.url}/branches`, { params: { emplCode } })
  }

  summary(scope: TPosMonitorScope): Observable<TPosMonitorSummary> {
    return this.api.get<TPosMonitorSummary>(`${this.url}/summary`, { params: { ...scope } })
  }

  appUsage(scope: TPosMonitorScope): Observable<TPosMonitorAppUsage> {
    return this.api.get<TPosMonitorAppUsage>(`${this.url}/app-usage`, { params: { ...scope } })
  }

  /** Lots are compared as they are now, so there is no date range. */
  lots({ emplCode, branchCode }: TPosMonitorScope): Observable<TPosMonitorLots> {
    return this.api.get<TPosMonitorLots>(`${this.url}/lots`, { params: { emplCode, branchCode } })
  }

  /** Every receipt still waiting for lots, so there is no date range. */
  receipts({ emplCode, branchCode }: TPosMonitorScope): Observable<TPosMonitorReceipt[]> {
    return this.api.get<TPosMonitorReceipt[]>(`${this.url}/receipts`, { params: { emplCode, branchCode } })
  }

  /** Transfers in the range, plus every open one whatever its date. */
  transfers(scope: TPosMonitorScope): Observable<TPosMonitorTransfer[]> {
    return this.api.get<TPosMonitorTransfer[]>(`${this.url}/transfers`, { params: { ...scope } })
  }

  closes(scope: TPosMonitorScope): Observable<TPosMonitorClose[]> {
    return this.api.get<TPosMonitorClose[]>(`${this.url}/closes`, { params: { ...scope } })
  }

  members(scope: TPosMonitorScope): Observable<TPosMonitorMember[]> {
    return this.api.get<TPosMonitorMember[]>(`${this.url}/members`, { params: { ...scope } })
  }

  sends(scope: TPosMonitorScope): Observable<TPosMonitorSends> {
    return this.api.get<TPosMonitorSends>(`${this.url}/sends`, { params: { ...scope } })
  }
}
