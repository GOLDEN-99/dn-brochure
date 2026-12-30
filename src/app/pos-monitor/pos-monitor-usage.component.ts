import { Component, computed, inject, input } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { PosMonitorService } from './pos-monitor.service';
import { TPosMonitorScope } from './pos-monitor.types';
import { loadOnScope, programLabel, queryState, timeline } from './pos-monitor.util';

/** When staff switched to DrugFront, who, and how much. */
@Component({
  selector: 'app-pos-monitor-usage',
  imports: [DatePipe, DecimalPipe],
  templateUrl: './pos-monitor-usage.component.html',
  styleUrl: './pos-monitor-usage.component.scss',
})
export class PosMonitorUsageComponent {
  private readonly service = inject(PosMonitorService)
  readonly scope = input.required<TPosMonitorScope>()
  readonly programLabel = programLabel

  readonly usage = loadOnScope(this.scope, s => this.service.appUsage(s))
  readonly days = computed(() => this.usage().data?.days ?? [])

  private readonly dayParam = queryState('day')
  /** The day in the address, else the last day with a DrugFront bill, since that is what this tab is opened for. */
  readonly day = computed(() => {
    const days = this.days()
    const picked = this.dayParam.value()
    return (days.find(d => d.date.slice(0, 10) === picked) ?? days.filter(d => d.drugFrontBills > 0).at(-1) ?? days.at(-1))?.date ?? null
  })
  readonly dayRuns = computed(() => (this.usage().data?.runs ?? []).filter(r => r.date === this.day()))
  readonly frontRuns = computed(() => this.dayRuns().filter(r => r.program === 'DrugFront'))
  readonly timeline = computed(() => timeline(this.dayRuns()))

  setDay(date: string) {
    this.dayParam.set(date.slice(0, 10))
  }
}
