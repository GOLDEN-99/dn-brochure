import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../../../shared/services/api.service';
import { environment } from '../../../../environments/environment';
import { TPoEmailApiParams, TPoEmailRow } from '../../shared/types/po-email.type';

/** other-income-api `/inbound-outbound/po-emails`: open HU and DN POs to e-mail to suppliers (read-only). */
@Injectable({ providedIn: 'root' })
export class PoEmailApiService {
  private readonly api = inject(ApiService)
  private readonly url = `${environment.oi}/inbound-outbound/po-emails`

  list(params: TPoEmailApiParams): Observable<TPoEmailRow[]> {
    return this.api.get<TPoEmailRow[]>(this.url, { params: { ...params } })
  }
}
