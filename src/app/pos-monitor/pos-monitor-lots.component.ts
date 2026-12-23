import { Component, computed, inject, input, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { PosMonitorService } from './pos-monitor.service';
import { TPosMonitorScope } from './pos-monitor.types';
import { loadOnScope } from './pos-monitor.util';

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
  readonly plan = signal<'' | 'FIX' | 'REVIEW'>('')
  readonly goods = computed(() =>
    (this.lots().data?.goods ?? []).filter(g => !this.plan() || g.plan === this.plan()))
}
