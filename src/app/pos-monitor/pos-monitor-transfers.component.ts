import { Component, computed, inject, input } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { PosMonitorService } from './pos-monitor.service';
import { TPosMonitorScope } from './pos-monitor.types';
import { loadOnScope, programLabel, queryState, stateCss, TRANSFER_INFO } from './pos-monitor.util';

/** Branch transfers that are stuck or moved stock with no lot, and the ones that went through. */
@Component({
  selector: 'app-pos-monitor-transfers',
  imports: [DatePipe, DecimalPipe],
  templateUrl: './pos-monitor-transfers.component.html',
})
export class PosMonitorTransfersComponent {
  private readonly service = inject(PosMonitorService)
  readonly scope = input.required<TPosMonitorScope>()

  readonly info = TRANSFER_INFO
  readonly stateCss = stateCss
  readonly programLabel = programLabel

  readonly transfers = loadOnScope(this.scope, s => this.service.transfers(s))
  private readonly allParam = queryState('all')
  readonly showAll = computed(() => this.allParam.value() === '1')
  readonly open = computed(() => (this.transfers().data ?? []).filter(t => t.state === 'PROBLEM' || t.state === 'WARN'))
  readonly rows = computed(() => (this.showAll() ? this.transfers().data ?? [] : this.open()))

  setShowAll(showAll: boolean) {
    this.allParam.set(showAll ? '1' : null)
  }
}
