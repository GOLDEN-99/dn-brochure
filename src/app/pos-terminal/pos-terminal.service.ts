import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../service/api/api.service';
import { environment } from '../../environments/environment';
import {
  TPosTerminal,
  TPosTerminalConfirmRequest,
  TPosTerminalFinding,
  TPosTerminalFindingQuery,
  TPosTerminalListQuery,
  TPosTerminalPermission,
  TPosTerminalRejected,
  TPosTerminalRejectRequest,
} from './pos-terminal.types';

/**
 * other-income-api `/pos-terminal`. Confirm carries `emplCode` (the signed-in employee the page was
 * opened with) and returns the till's new CONFIRMED row; reject carries it too and closes the open row.
 */
@Injectable({ providedIn: 'root' })
export class PosTerminalService {
  private readonly api = inject(ApiService)
  private readonly url = `${environment.oi}/pos-terminal`

  list(query: TPosTerminalListQuery): Observable<TPosTerminal[]> {
    return this.api.get<TPosTerminal[]>(this.url, { params: { ...query } })
  }

  findings(query: TPosTerminalFindingQuery): Observable<TPosTerminalFinding[]> {
    return this.api.get<TPosTerminalFinding[]>(`${this.url}/findings`, { params: { ...query } })
  }

  permission(emplCode: string): Observable<TPosTerminalPermission> {
    return this.api.get<TPosTerminalPermission>(`${this.url}/permission`, { params: { emplCode } })
  }

  confirm(request: TPosTerminalConfirmRequest): Observable<TPosTerminal> {
    return this.api.post<TPosTerminal>(`${this.url}/confirm`, request)
  }

  reject(request: TPosTerminalRejectRequest): Observable<TPosTerminalRejected> {
    return this.api.post<TPosTerminalRejected>(`${this.url}/reject`, request)
  }
}
