import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { OtherIncomeEmplAuthService } from '../other-income/shared/services/other-income-empl-auth.service';
import { PosMonitorCloseComponent } from './pos-monitor-close.component';
import { PosMonitorLotsComponent } from './pos-monitor-lots.component';
import { PosMonitorOverviewComponent } from './pos-monitor-overview.component';
import { PosMonitorReceiptsComponent } from './pos-monitor-receipts.component';
import { PosMonitorService } from './pos-monitor.service';
import { TPosMonitorBranch, TPosMonitorScope, TPosMonitorTab } from './pos-monitor.types';
import { PosMonitorTransfersComponent } from './pos-monitor-transfers.component';
import { PosMonitorUsageComponent } from './pos-monitor-usage.component';
import { defaultRange, groupByZone, posMonitorErrorMessage, validateRange } from './pos-monitor.util';

/**
 * What went wrong at a DrugPOS pilot branch, on which day, and what to do next. Read only.
 * The shell owns branch and dates; each tab loads its own rows from the scope.
 * Contract: other-income-api docs/pos-monitor.md.
 */
@Component({
  selector: 'app-pos-monitor-page',
  imports: [DatePipe, PosMonitorOverviewComponent, PosMonitorUsageComponent, PosMonitorLotsComponent, PosMonitorReceiptsComponent, PosMonitorTransfersComponent, PosMonitorCloseComponent],
  templateUrl: './pos-monitor-page.component.html',
})
export class PosMonitorPageComponent {
  private readonly service = inject(PosMonitorService)
  readonly employee = inject(OtherIncomeEmplAuthService).employee

  readonly tabs: { key: TPosMonitorTab; label: string }[] = [
    { key: 'overview', label: 'ภาพรวม' },
    { key: 'usage', label: 'ใช้ 2 โปรแกรม' },
    { key: 'lots', label: 'สต๊อกกับล็อต' },
    { key: 'receipt', label: 'รับสินค้า' },
    { key: 'transfer', label: 'โอนสาขา' },
    { key: 'close', label: 'ปิดยอดและส่งข้อมูล' },
  ]
  readonly tab = signal<TPosMonitorTab>('overview')

  readonly loading = signal(true)
  readonly error = signal('')
  readonly branches = signal<TPosMonitorBranch[]>([])
  readonly zones = computed(() => groupByZone(this.branches()))
  readonly branchCode = signal('')
  readonly from = signal(defaultRange().from)
  readonly to = signal(defaultRange().to)
  readonly rangeError = computed(() => validateRange(this.from(), this.to()))

  /** What the tabs show. Set only by apply(), so half-typed dates load nothing. */
  readonly scope = signal<TPosMonitorScope | null>(null)
  readonly branch = computed(() => this.branches().find(b => b.branchCode === this.scope()?.branchCode) ?? null)

  constructor() {
    this.loadBranches()
  }

  loadBranches() {
    this.loading.set(true)
    this.error.set('')
    this.service.branches(this.employee()?.emplCode ?? '').subscribe({
      next: branches => {
        this.branches.set(branches)
        this.branchCode.set(this.zones()[0]?.branches[0].branchCode ?? '')
        this.loading.set(false)
        this.apply()
      },
      error: err => {
        this.error.set(posMonitorErrorMessage(err))
        this.loading.set(false)
      },
    })
  }

  selectBranch(branchCode: string) {
    this.branchCode.set(branchCode)
    this.apply()
  }

  /** Also the refresh button: a new scope object loads again. */
  apply() {
    if (!this.branchCode() || this.rangeError()) return
    this.scope.set({
      emplCode: this.employee()?.emplCode ?? '',
      branchCode: this.branchCode(),
      from: this.from(),
      to: this.to(),
    })
  }
}
