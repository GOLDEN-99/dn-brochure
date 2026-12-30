import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { OtherIncomeEmplAuthService } from '../other-income/shared/services/other-income-empl-auth.service';
import { PosMonitorCloseComponent } from './pos-monitor-close.component';
import { PosMonitorLotsComponent } from './pos-monitor-lots.component';
import { PosMonitorOverviewComponent } from './pos-monitor-overview.component';
import { PosMonitorReceiptsComponent } from './pos-monitor-receipts.component';
import { PosMonitorService } from './pos-monitor.service';
import { TPosMonitorBranch, TPosMonitorScope, TPosMonitorTab } from './pos-monitor.types';
import { PosMonitorTransfersComponent } from './pos-monitor-transfers.component';
import { PosMonitorUsageComponent } from './pos-monitor-usage.component';
import { defaultRange, groupByZone, posMonitorErrorMessage, queryState, validateRange } from './pos-monitor.util';

/**
 * What went wrong at a DrugPOS pilot branch, on which day, and what to do next. Read only.
 * The address holds the tab, branch and dates, so a link opens the same view; each tab loads its own rows from the scope.
 * Contract: other-income-api docs/pos-monitor.md.
 */
@Component({
  selector: 'app-pos-monitor-page',
  imports: [DatePipe, RouterLink, PosMonitorOverviewComponent, PosMonitorUsageComponent, PosMonitorLotsComponent, PosMonitorReceiptsComponent, PosMonitorTransfersComponent, PosMonitorCloseComponent],
  templateUrl: './pos-monitor-page.component.html',
})
export class PosMonitorPageComponent {
  private readonly service = inject(PosMonitorService)
  private readonly router = inject(Router)
  private readonly route = inject(ActivatedRoute)
  readonly employee = inject(OtherIncomeEmplAuthService).employee

  readonly tabs: { key: TPosMonitorTab; label: string }[] = [
    { key: 'overview', label: 'ภาพรวม' },
    { key: 'usage', label: 'ใช้ 2 โปรแกรม' },
    { key: 'lots', label: 'สต๊อกกับล็อต' },
    { key: 'receipt', label: 'รับสินค้า' },
    { key: 'transfer', label: 'โอนสาขา' },
    { key: 'close', label: 'ปิดยอดและส่งข้อมูล' },
  ]
  /** From the address. A tab this page does not know opens the overview. */
  readonly tabParam = input('', { alias: 'tab' })
  readonly tab = computed<TPosMonitorTab>(() => this.tabs.find(t => t.key === this.tabParam())?.key ?? 'overview')

  readonly loading = signal(true)
  readonly error = signal('')
  readonly branches = signal<TPosMonitorBranch[]>([])
  readonly zones = computed(() => groupByZone(this.branches()))

  private readonly defaults = defaultRange()
  private readonly branchParam = queryState('branch').value
  private readonly fromParam = queryState('from').value
  private readonly toParam = queryState('to').value

  /** What the address asks for, with the defaults filled in. */
  private readonly shownBranch = computed(() => this.branchParam() || (this.zones()[0]?.branches[0].branchCode ?? ''))
  private readonly shownFrom = computed(() => this.fromParam() || this.defaults.from)
  private readonly shownTo = computed(() => this.toParam() || this.defaults.to)
  /** For links to another tab: leaves out the filters that belong to this one. */
  readonly shownParams = computed(() => ({ branch: this.shownBranch(), from: this.shownFrom(), to: this.shownTo() }))

  /** The form. It reaches the address only through apply(), so half-typed dates load nothing. */
  readonly branchCode = linkedSignal(() => this.shownBranch())
  readonly from = linkedSignal(() => this.shownFrom())
  readonly to = linkedSignal(() => this.shownTo())
  readonly rangeError = computed(() => validateRange(this.from(), this.to()))

  readonly branch = computed(() => this.branches().find(b => b.branchCode === this.shownBranch()) ?? null)
  /** A shared link can name a branch outside this employee's zones. Say so; another branch's figures would mislead. */
  readonly missingBranch = computed(() => (this.branch() ? '' : this.shownBranch()))

  private readonly refreshes = signal(0)
  /** What the tabs show. null while the address names a branch or dates that cannot be loaded. */
  readonly scope = computed<TPosMonitorScope | null>(() => {
    this.refreshes()
    const branch = this.branch(), from = this.shownFrom(), to = this.shownTo()
    if (!branch || validateRange(from, to)) return null
    return { emplCode: this.employee()?.emplCode ?? '', branchCode: branch.branchCode, from, to }
  })

  constructor() {
    this.loadBranches()
  }

  loadBranches() {
    this.loading.set(true)
    this.error.set('')
    this.service.branches(this.employee()?.emplCode ?? '').subscribe({
      next: branches => {
        this.branches.set(branches)
        this.loading.set(false)
        this.makeShareable()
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

  /** Also the refresh button: with nothing changed, it loads the same scope again. */
  apply() {
    if (!this.branchCode() || this.rangeError()) return
    const next = { branch: this.branchCode(), from: this.from(), to: this.to() }, shown = this.shownParams()
    if (next.branch === shown.branch && next.from === shown.from && next.to === shown.to) {
      this.refreshes.update(n => n + 1)
      return
    }
    void this.router.navigate([], { relativeTo: this.route, queryParams: next })
  }

  /**
   * Writes the defaults into the address, so a copied link still means the same dates next week. Takes out
   * emplCode, which would sign the receiver in as the sender; the employee gate has stored it by now.
   */
  private makeShareable() {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { ...this.shownParams(), branch: this.shownBranch() || null, emplCode: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    })
  }
}
