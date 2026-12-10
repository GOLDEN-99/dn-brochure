import { Component, computed, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { toSignal, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgbDateStruct } from '@ng-bootstrap/ng-bootstrap';
import { EMPTY, switchMap } from 'rxjs';
import { catchError, finalize } from 'rxjs/operators';
import { OtherIncomePurchaseApiService } from '../../../services/other-income-purchase-api.service';
import { TOrderStraddleContract } from '../../../../shared/types/other-income.type';
import { COMP_TYPE_LABEL, ORDER_STRADDLE_STATUS_LABEL } from '../../../../shared/libs/settlement-labels';
import { XLSXReportService, TAoaConfig } from '../../../../../service/xlsx-report/xlsx-report.service';
import { DatePickerComponent } from '../../../../../shared/components/date-picker/date-picker.component';
import { isoToNgbDate, ngbDateToIso, startOfYearRange, toIsoDateOnly } from '../../../../shared/libs/date-time';
import { flattenOrderStraddle, TOrderStraddleFlatRow } from './order-straddle-report';

const LOAD_FAILED = 'โหลดข้อมูลไม่สำเร็จ'

export const exportConfig: TAoaConfig<TOrderStraddleFlatRow> = {
  sheetName: 'Order Straddle',
  config: [
    { header: 'เลขที่สัญญา', valueMapper: row => row.contractId },
    { header: 'กิจกรรม', valueMapper: row => row.contractLabelName },
    { header: 'บริษัท', valueMapper: row => row.compType },
    { header: 'รหัสซัพ', valueMapper: row => row.compCode },
    { header: 'ชื่อซัพ', valueMapper: row => row.compName ?? '' },
    { header: 'กิจกรรมเริ่ม', valueMapper: row => toIsoDateOnly(row.startDate) },
    { header: 'กิจกรรมจบ', valueMapper: row => toIsoDateOnly(row.endDate) },
    { header: 'เลขที่รับสินค้า', valueMapper: row => row.receNumb },
    { header: 'เลขที่สั่งซื้อ', valueMapper: row => row.orderNumb },
    { header: 'เลขที่บิล', valueMapper: row => row.billNumb ?? '' },
    { header: 'วันที่บิล', valueMapper: row => toIsoDateOnly(row.billDate) },
    { header: 'วันที่รับสินค้า', valueMapper: row => toIsoDateOnly(row.receDate) },
    { header: 'ยอดรับเข้า', valueMapper: row => row.receiptAmount },
    { header: 'สถานะ', valueMapper: row => ORDER_STRADDLE_STATUS_LABEL[row.status] },
    { header: 'เลขที่งวด', valueMapper: row => row.settlementId ?? '' },
  ],
}

@Component({
  selector: 'app-order-straddle-report-page',
  imports: [DatePipe, DecimalPipe, FormsModule, RouterLink, DatePickerComponent],
  templateUrl: './order-straddle-report-page.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './order-straddle-report-page.component.scss',
})
export class OrderStraddleReportPageComponent {
  private readonly api = inject(OtherIncomePurchaseApiService)
  private readonly route = inject(ActivatedRoute)
  private readonly router = inject(Router)
  private readonly xlsx = inject(XLSXReportService)

  readonly compTypeLabel = COMP_TYPE_LABEL
  readonly statusLabel = ORDER_STRADDLE_STATUS_LABEL

  rows = signal<TOrderStraddleContract[]>([])
  loading = signal(false)
  error = signal<string | null>(null)
  expanded = signal<ReadonlySet<number>>(new Set())

  private readonly queryParamMap = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  })

  private readonly defaultRange = startOfYearRange()

  billDateFrom = computed(() => this.queryParamMap().get('billDateFrom') ?? this.defaultRange.startDate)
  billDateTo = computed(() => this.queryParamMap().get('billDateTo') ?? this.defaultRange.endDate)
  billDateFromDate = computed<NgbDateStruct>(() => isoToNgbDate(this.billDateFrom()))
  billDateToDate = computed<NgbDateStruct>(() => isoToNgbDate(this.billDateTo()))
  compType = computed<'' | 'DN' | 'HU'>(() => {
    const raw = this.queryParamMap().get('compType')
    return raw === 'DN' || raw === 'HU' ? raw : ''
  })
  compCode = computed(() => this.queryParamMap().get('compCode') ?? '')

  totalAmount = computed(() => this.rows().reduce((sum, row) => sum + row.totalAmount, 0))
  totalCrossesSettlement = computed(() => this.rows().reduce((sum, row) => sum + row.crossesSettlementAmount, 0))
  totalCrossesContractEnd = computed(() => this.rows().reduce((sum, row) => sum + row.crossesContractEndAmount, 0))
  totalOpenPeriod = computed(() => this.rows().reduce((sum, row) => sum + row.openPeriodAmount, 0))

  constructor() {
    this.route.queryParamMap.pipe(
      switchMap(params => {
        this.loading.set(true)
        this.error.set(null)
        const compType = params.get('compType')
        return this.api.getOrderStraddleReport({
          billDateFrom: params.get('billDateFrom') || this.defaultRange.startDate,
          billDateTo: params.get('billDateTo') || this.defaultRange.endDate,
          compType: compType === 'DN' || compType === 'HU' ? compType : undefined,
          compCode: params.get('compCode')?.trim() || undefined,
        }).pipe(
          catchError(err => {
            this.rows.set([])
            this.error.set(typeof err?.error?.error === 'string' ? err.error.error : LOAD_FAILED)
            return EMPTY
          }),
          finalize(() => this.loading.set(false))
        )
      }),
      takeUntilDestroyed()
    ).subscribe(data => {
      this.expanded.set(new Set())
      this.rows.set(data)
    })
  }

  onBillDateFromChange(date: NgbDateStruct): void {
    this.setQueryParams({ billDateFrom: ngbDateToIso(date) })
  }

  onBillDateToChange(date: NgbDateStruct): void {
    this.setQueryParams({ billDateTo: ngbDateToIso(date) })
  }

  setCompType(value: string): void {
    this.setQueryParams({ compType: value || null })
  }

  setCompCode(value: string): void {
    this.setQueryParams({ compCode: value.trim() || null })
  }

  toggle(contractId: number): void {
    this.expanded.update(current => {
      const next = new Set(current)
      if (!next.delete(contractId)) next.add(contractId)
      return next
    })
  }

  exportExcel(): void {
    const mapper = this.xlsx.convertJsonToWorkbook<TOrderStraddleFlatRow>(exportConfig)
    const exporter = this.xlsx.exportWorkbook(`รายงานรับสินค้าข้ามเดือน ${new Date().toISOString().split('T')[0]}`)
    mapper(flattenOrderStraddle(this.rows())).pipe(
      switchMap(wb => exporter(wb))
    ).subscribe()
  }

  private setQueryParams(params: Record<string, string | null>): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: params,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    })
  }
}
