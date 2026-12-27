import { Component, inject, input } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { PosMonitorService } from './pos-monitor.service';
import { TPosMonitorScope } from './pos-monitor.types';
import { CHECK_INFO, loadOnScope } from './pos-monitor.util';

/** Documents received in DrugFront whose goods still wait for lots. The branch enters them in DrugPOS. */
@Component({
  selector: 'app-pos-monitor-receipts',
  imports: [DatePipe, DecimalPipe],
  templateUrl: './pos-monitor-receipts.component.html',
})
export class PosMonitorReceiptsComponent {
  private readonly service = inject(PosMonitorService)
  readonly scope = input.required<TPosMonitorScope>()

  readonly next = CHECK_INFO.RECEIPT.next
  readonly receipts = loadOnScope(this.scope, s => this.service.receipts(s))
}
