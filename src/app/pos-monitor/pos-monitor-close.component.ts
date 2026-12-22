import { Component, computed, inject, input } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { PosMonitorService } from './pos-monitor.service';
import { TPosMonitorScope } from './pos-monitor.types';
import { loadOnScope, programLabel } from './pos-monitor.util';

/** Day closes, members left at LINE type, and what LINE CRM or e-Tax did not take. Each part loads by itself. */
@Component({
  selector: 'app-pos-monitor-close',
  imports: [DatePipe, DecimalPipe],
  templateUrl: './pos-monitor-close.component.html',
})
export class PosMonitorCloseComponent {
  private readonly service = inject(PosMonitorService)
  readonly scope = input.required<TPosMonitorScope>()
  readonly programLabel = programLabel

  readonly closes = loadOnScope(this.scope, s => this.service.closes(s))
  readonly members = loadOnScope(this.scope, s => this.service.members(s))
  readonly sends = loadOnScope(this.scope, s => this.service.sends(s))

  readonly sendGroups = computed(() => {
    const data = this.sends().data
    return data ? [{ title: 'แต้ม LINE CRM', group: data.crm }, { title: 'e-Tax', group: data.etax }] : []
  })
}
