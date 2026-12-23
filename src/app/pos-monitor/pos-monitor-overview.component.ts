import { Component, computed, inject, input, output } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { PosMonitorService } from './pos-monitor.service';
import { TPosMonitorScope, TPosMonitorTab } from './pos-monitor.types';
import { CHECK_INFO, knownChecks, loadOnScope, openChecks, stateCss, stateLabel } from './pos-monitor.util';

/** Open items with the next step, then every check by day. */
@Component({
  selector: 'app-pos-monitor-overview',
  imports: [DatePipe, DecimalPipe, RouterLink],
  templateUrl: './pos-monitor-overview.component.html',
})
export class PosMonitorOverviewComponent {
  private readonly service = inject(PosMonitorService)
  readonly scope = input.required<TPosMonitorScope>()
  readonly openTab = output<TPosMonitorTab>()

  readonly info = CHECK_INFO
  readonly stateLabel = stateLabel
  readonly stateCss = stateCss

  readonly summary = loadOnScope(this.scope, s => this.service.summary(s))
  readonly open = computed(() => openChecks(this.summary().data?.checks ?? []))
  readonly checks = computed(() => knownChecks(this.summary().data?.checks ?? []))
  /** A check that could not run has no days, so the header comes from one that did. */
  readonly dates = computed(() => this.summary().data?.checks.find(c => c.days.length)?.days.map(d => d.date) ?? [])
}
