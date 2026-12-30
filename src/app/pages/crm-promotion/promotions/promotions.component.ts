import { Component, computed, DestroyRef, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, debounceTime, EMPTY, Subject, switchMap, tap } from 'rxjs';
import { CrmPromotionService } from '../../../service/crm-promotion/crm-promotion.service';
import { PromotionSourcePipe } from '../../../lib/crm-promotion/promotion-source.pipe';
import { resolvePromotionSource } from '../../../lib/crm-promotion/resolve-promotion-source';
import { describePromotion, PromotionDescription, PromotionSection } from '../../../lib/crm-promotion/describe-promotion';
import { TPromotionListDetail, TPromotionPage, TPromotionPageQuery } from '../../../types/crm-promotion.type';

type SectionKey = PromotionSection | 'OTHER'

// The legacy F11 tabs, in their order (CRM-PROMOTIONS.md §3a "What the legacy cashier saw").
// OTHER only appears for a promotionType the vocabulary does not know.
const SECTIONS: { key: SectionKey, label: string, legacy: string }[] = [
  { key: 'GOODS', label: 'โปรสินค้า', legacy: 'เดิม: โปรโมชั่นสินค้า' },
  { key: 'SPEND', label: 'โปรซื้อครบยอดกลุ่มสินค้า', legacy: 'เดิม: โปรโมชั่นบริษัท' },
  { key: 'BILL', label: 'โปรท้ายบิล', legacy: 'เดิม: โปรโมชั่นทั่วไป' },
  { key: 'OTHER', label: 'ตรวจสอบ', legacy: 'ประเภทที่ระบบไม่รู้จัก' },
]

export const PAGE_SIZE = 25
const SEARCH_DEBOUNCE_MS = 300

export type PromotionRow = {
  item: TPromotionListDetail
  description: PromotionDescription
  source: string
}

/**
 * The API filters, counts and pages; this page only words the rows it is given. The URL query
 * string is the one copy of the filter state, so Back and a shared link reopen the same view.
 */
@Component({
  selector: 'app-promotions',
  imports: [DatePipe, FormsModule, PromotionSourcePipe],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './promotions.component.html',
})
export class PromotionsComponent {
  private readonly service = inject(CrmPromotionService)
  private readonly router = inject(Router)
  private readonly route = inject(ActivatedRoute)
  private readonly destroyRef = inject(DestroyRef)

  private readonly params = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  })

  readonly statusFilter = computed(() => this.params().get('status') ?? '')
  // 'yyyy-MM' from <input type="month">, '' = every month
  readonly monthFilter = computed(() => {
    const m = this.params().get('month') ?? ''
    return MONTH.test(m) ? m : ''
  })
  readonly query = computed(() => this.params().get('q') ?? '')
  readonly activeSection = computed<SectionKey>(() =>
    SECTIONS.find(s => s.key === this.params().get('section'))?.key ?? 'GOODS')
  readonly currentPage = computed(() => Math.max(1, Math.trunc(Number(this.params().get('page'))) || 1))

  private readonly result = signal<TPromotionPage | null>(null)
  readonly loading = signal(false)
  readonly failed = signal(false)
  private readonly attempt = signal(0)
  private readonly typed$ = new Subject<string>()

  private readonly request = computed(() => {
    this.attempt()
    const query: TPromotionPageQuery = {
      status: this.statusFilter(),
      search: this.query().trim(),
      section: this.activeSection(),
      page: this.currentPage(),
      pageSize: PAGE_SIZE,
    }
    return this.monthFilter() ? { ...query, ...monthRange(this.monthFilter()) } : query
  })

  readonly rows = computed<PromotionRow[]>(() => (this.result()?.items ?? []).map(item => ({
    item,
    description: describePromotion(item),
    source: resolvePromotionSource(item.source, item.promotionOrder),
  })))

  readonly sections = computed(() => SECTIONS
    .map(s => ({ ...s, count: this.result()?.sections[s.key] ?? 0 }))
    .filter(s => s.key !== 'OTHER' || s.count > 0))

  readonly pageCount = computed(() => Math.max(1, Math.ceil((this.result()?.total ?? 0) / PAGE_SIZE)))

  constructor() {
    toObservable(this.request).pipe(
      tap(() => {
        this.loading.set(true)
        this.failed.set(false)
      }),
      // switchMap drops the answer to a filter the user has already moved on from
      switchMap(query => this.service.getPromotionPage(query).pipe(
        catchError(() => {
          this.result.set(null)
          this.loading.set(false)
          this.failed.set(true)
          return EMPTY
        }),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(page => {
      this.result.set(page)
      this.loading.set(false)
    })

    this.typed$.pipe(debounceTime(SEARCH_DEBOUNCE_MS), takeUntilDestroyed(this.destroyRef))
      .subscribe(q => this.setParams({ q: q || null, page: null }))
  }

  selectSection(key: SectionKey) { this.setParams({ section: key, page: null }) }
  setQuery(value: string) { this.typed$.next(value) }
  setStatus(value: string) { this.setParams({ status: value || null, page: null }) }
  setMonth(value: string) { this.setParams({ month: value || null, page: null }) }
  goToPage(page: number) { this.setParams({ page: Math.max(1, Math.min(page, this.pageCount())) }) }
  retry() { this.attempt.update(n => n + 1) }

  private setParams(queryParams: Record<string, string | number | null>) {
    this.router.navigate([], { relativeTo: this.route, queryParams, queryParamsHandling: 'merge', replaceUrl: true })
  }

  onClickRow(id: number) {
    this.router.navigate(['/crm-promotion', id])
  }

  memberScope(d: TPromotionListDetail): string {
    return d.isMemberSpecific && d.members.length
      ? `เฉพาะ ${d.members.map(m => m.memberName).join('/')}`
      : 'ลูกค้าทุกประเภท'
  }

  branchScope(d: TPromotionListDetail): string {
    return d.isBranchSpecific ? `${d.branchCount} สาขา` : 'ทุกสาขา'
  }

  badgeClass(badge: string | null): string {
    if (!badge) return 'text-bg-light'
    if (badge.startsWith('โปรลดราคา') || badge === 'ลดราคาชุด') return 'bg-primary-subtle text-primary-emphasis'
    if (badge.startsWith('โปรแถม')) return 'bg-warning-subtle text-warning-emphasis'
    if (badge === 'แลกซื้อ') return 'bg-info-subtle text-info-emphasis'
    if (badge === 'ซื้อครบยอด') return 'bg-success-subtle text-success-emphasis'
    return 'bg-secondary-subtle text-secondary-emphasis'
  }
}

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/

// The API keeps promotions whose dates touch the range, so one running 15 Dec - 15 Jan is found
// under both months.
function monthRange(month: string): { activeFrom: string; activeTo: string } {
  const [year, m] = month.split('-').map(Number)
  const lastDay = new Date(year, m, 0).getDate()
  return { activeFrom: `${month}-01`, activeTo: `${month}-${lastDay}` }
}
