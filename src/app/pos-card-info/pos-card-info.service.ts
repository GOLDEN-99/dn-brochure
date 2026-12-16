import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../service/api/api.service';
import { environment } from '../../environments/environment';
import { TPosCardInfo, TPosCardInfoLog, TSetSettleModeRequest } from './pos-card-info.types';

/** other-income-api `/pos-card-info`. The write carries `emplCode` (the employee the page was opened with). */
@Injectable({ providedIn: 'root' })
export class PosCardInfoService {
  private readonly api = inject(ApiService)
  private readonly url = `${environment.oi}/pos-card-info`

  list(): Observable<TPosCardInfo[]> {
    return this.api.get<TPosCardInfo[]>(this.url)
  }

  log(cardCode?: string): Observable<TPosCardInfoLog[]> {
    return this.api.get<TPosCardInfoLog[]>(`${this.url}/log`, { params: cardCode ? { cardCode } : {} })
  }

  setSettleMode(request: TSetSettleModeRequest): Observable<TPosCardInfo> {
    return this.api.put<TPosCardInfo>(`${this.url}/settle-mode`, request)
  }
}
