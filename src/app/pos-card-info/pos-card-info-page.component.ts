import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { finalize } from 'rxjs';
import { OtherIncomeEmplAuthService } from '../other-income/shared/services/other-income-empl-auth.service';
import { ToastService } from '../service/toast/toast.service';
import { PosCardInfoService } from './pos-card-info.service';
import {
  SETTLE_MODES,
  TPosCardInfo,
  TPosCardInfoLog,
  TSettleFilter,
  UNSET,
  UNSET_EXPLAIN,
  UNSET_LABEL,
} from './pos-card-info.types';
import {
  filterCards,
  isChanged,
  isSettleMode,
  posCardInfoErrorMessage,
  settleExplain,
  settleLabel,
  settleModeInfo,
  summarize,
} from './pos-card-info.util';

/**
 * Sets CardInfo.settleMode, the one column that tells the new DrugPOSApp tills how to settle each tender.
 * Contract: other-income-api `/pos-card-info`. Every other CardInfo column is read-only here.
 * One row is open at a time, as an editor row under its table row -- no modal. Saving takes two clicks
 * (arm, then confirm) because it changes how every till takes payment.
 */
@Component({
  selector: 'app-pos-card-info-page',
  imports: [DatePipe],
  templateUrl: './pos-card-info-page.component.html',
  styleUrl: './pos-card-info-page.component.scss',
})
export class PosCardInfoPageComponent {
  private readonly service = inject(PosCardInfoService)
  private readonly auth = inject(OtherIncomeEmplAuthService)
  private readonly toast = inject(ToastService)

  readonly modes = SETTLE_MODES
  readonly unset = UNSET
  readonly unsetLabel = UNSET_LABEL
  readonly unsetExplain = UNSET_EXPLAIN
  readonly settleLabel = settleLabel
  readonly settleModeInfo = settleModeInfo

  readonly employee = this.auth.employee

  readonly loading = signal(true)
  readonly error = signal('')
  readonly rows = signal<TPosCardInfo[]>([])
  readonly keyword = signal('')
  readonly modeFilter = signal<TSettleFilter>('')
  readonly visible = computed(() => filterCards(this.rows(), this.keyword(), this.modeFilter()))
  readonly summary = computed(() => summarize(this.rows()))
  readonly summaryCount = (filter: string) => this.summary().find(s => s.filter === filter)?.count ?? 0

  // ── editor (one row at a time) ──
  readonly openCode = signal<string | null>(null)
  readonly open = computed(() => this.rows().find(r => r.cardCode === this.openCode()) ?? null)
  /** The select's value; '' = nothing picked (the row has no mode yet). */
  readonly draft = signal('')
  readonly armed = signal(false)
  readonly busy = signal(false)
  readonly editorError = signal('')
  readonly changed = computed(() => {
    const row = this.open()
    return !!row && isChanged(row.settleMode, this.draft())
  })
  readonly draftInfo = computed(() => settleModeInfo(this.draft()))
  readonly history = signal<TPosCardInfoLog[]>([])
  readonly historyLoading = signal(false)
  readonly historyError = signal('')

  constructor() {
    this.load()
  }

  load() {
    this.loading.set(true)
    this.error.set('')
    this.service.list()
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: rows => {
          this.rows.set(rows)
          if (this.openCode() !== null && !rows.some(r => r.cardCode === this.openCode())) this.openCode.set(null)
        },
        error: err => {
          this.rows.set([])
          this.error.set(posCardInfoErrorMessage(err) ?? 'โหลดรายการวิธีรับชำระไม่สำเร็จ')
        },
      })
  }

  toggle(row: TPosCardInfo) {
    if (this.openCode() === row.cardCode) {
      this.openCode.set(null)
      return
    }
    this.openCode.set(row.cardCode)
    this.resetEditor(row)
    this.loadHistory(row.cardCode)
  }

  private resetEditor(row: TPosCardInfo) {
    this.draft.set(row.settleMode && isSettleMode(row.settleMode) ? row.settleMode : '')
    this.armed.set(false)
    this.editorError.set('')
  }

  setDraft(value: string) {
    this.draft.set(value)
    this.armed.set(false)
    this.editorError.set('')
  }

  private loadHistory(cardCode: string) {
    this.historyLoading.set(true)
    this.historyError.set('')
    this.history.set([])
    this.service.log(cardCode)
      .pipe(finalize(() => {
        if (this.openCode() === cardCode) this.historyLoading.set(false)
      }))
      .subscribe({
        next: rows => {
          if (this.openCode() === cardCode) this.history.set(rows)
        },
        error: err => {
          if (this.openCode() === cardCode) this.historyError.set(posCardInfoErrorMessage(err) ?? 'โหลดประวัติการแก้ไขไม่สำเร็จ')
        },
      })
  }

  /** First click arms, second click sends. */
  save() {
    const row = this.open()
    const emplCode = this.employee()?.emplCode
    const mode = this.draft()
    if (!row || !emplCode || this.busy() || !this.changed() || !isSettleMode(mode)) return
    if (!this.armed()) {
      this.armed.set(true)
      return
    }

    this.busy.set(true)
    this.editorError.set('')
    this.service.setSettleMode({ cardCode: row.cardCode, settleMode: mode, emplCode })
      .pipe(finalize(() => this.busy.set(false)))
      .subscribe({
        next: saved => {
          this.rows.update(rows => rows.map(r => r.cardCode === saved.cardCode ? saved : r))
          if (this.openCode() === saved.cardCode) {
            this.resetEditor(saved)
            this.loadHistory(saved.cardCode)
          }
          this.toast.success(`บันทึกวิธีรับชำระ ${saved.cardCode} เป็น "${settleLabel(saved.settleMode)}" แล้ว`)
        },
        error: err => {
          this.armed.set(false)
          this.editorError.set(posCardInfoErrorMessage(err) ?? 'บันทึกวิธีรับชำระไม่สำเร็จ')
          this.toast.danger('บันทึกวิธีรับชำระไม่สำเร็จ')
        },
      })
  }
}
