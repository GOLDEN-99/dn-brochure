import { Component, computed, inject, input } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { PosMonitorService } from './pos-monitor.service';
import { TPosMonitorScope } from './pos-monitor.types';
import { loadOnScope, queryState } from './pos-monitor.util';

/** Goods whose lots differ from stock now, what can be fixed, and the fixes already made. */
@Component({
  selector: 'app-pos-monitor-lots',
  imports: [DatePipe, DecimalPipe],
  templateUrl: './pos-monitor-lots.component.html',
})
export class PosMonitorLotsComponent {
  private readonly service = inject(PosMonitorService)
  readonly scope = input.required<TPosMonitorScope>()

  readonly lots = loadOnScope(this.scope, s => this.service.lots(s))
  private readonly planParam = queryState('plan')
  readonly plan = computed(() => {
    const plan = this.planParam.value()
    return plan === 'FIX' || plan === 'REVIEW' ? plan : ''
  })
  readonly goods = computed(() =>
    (this.lots().data?.goods ?? []).filter(g => !this.plan() || g.plan === this.plan()))

  setPlan(plan: string) {
    this.planParam.set(plan || null)
  }
}
