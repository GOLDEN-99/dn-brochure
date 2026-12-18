import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { finalize } from 'rxjs';
import { OtherIncomeEmplAuthService } from '../other-income/shared/services/other-income-empl-auth.service';
import { ToastService } from '../service/toast/toast.service';
import { PosTerminalService } from './pos-terminal.service';
import {
  BRANCH_CODE_MAX_LENGTH,
  DECLARATION_REF_MAX_LENGTH,
  NOTE_MAX_LENGTH,
  POS_NUMBER_MAX_LENGTH,
  REJECT_REASON_MAX_LENGTH,
  TPosTerminal,
  TPosTerminalFinding,
  TPosTerminalStateFilter,
} from './pos-terminal.types';
import {
  drugFrontWarning,
  EMPTY_CONFIRM_DRAFT,
  filterTerminals,
  posTerminalErrorMessage,
  stateLabel,
  TConfirmDraft,
  TConfirmField,
  validateConfirm,
  validateFindingRange,
  validateRejectReason,
} from './pos-terminal.util';

type TTab = 'terminals' | 'findings'
type TPermission = 'loading' | 'allowed' | 'denied' | 'unknown'

/**
 * IT page that confirms each new POS till before it may sell. A first-login till gets an UNCONFIRMED
 * row and is refused; its refusal screen shows branch, terminal digit and POSNumber, and IT types those
 * three values as read on the till (the server compares them with the row and refuses a difference).
 * Contract: other-income-api `/pos-terminal`; rules: HUGInHouseApi docs/pos-terminal.md.
 *
 * IT can instead reject a wrong request with a reason: the row is closed, the till shows its registration
 * step again and the branch sends a corrected request.
 *
 * One till is open at a time, as an editor row under its table row -- no modal.
 */
@Component({
  selector: 'app-pos-terminal-page',
  imports: [DatePipe],
  templateUrl: './pos-terminal-page.component.html',
  styleUrl: './pos-terminal-page.component.scss',
})
export class PosTerminalPageComponent {
  private readonly service = inject(PosTerminalService)
  private readonly auth = inject(OtherIncomeEmplAuthService)
  private readonly toast = inject(ToastService)

  readonly maxLength = {
    branchCode: BRANCH_CODE_MAX_LENGTH,
    posNumber: POS_NUMBER_MAX_LENGTH,
    declarationRef: DECLARATION_REF_MAX_LENGTH,
    note: NOTE_MAX_LENGTH,
    rejectReason: REJECT_REASON_MAX_LENGTH,
  }
  readonly stateLabel = stateLabel
  readonly drugFrontWarning = drugFrontWarning

  readonly employee = this.auth.employee
  readonly tab = signal<TTab>('terminals')

  // ── permission ──
  readonly permission = signal<TPermission>('loading')
  /** Why Confirm is disabled, or null when it is not. */
  readonly permissionReason = computed(() => {
    switch (this.permission()) {
      case 'loading': return 'กำลังตรวจสอบสิทธิ์...'
      case 'denied': return 'ผู้ทำรายการไม่มีสิทธิ์ยืนยันเครื่อง POS'
      case 'unknown': return 'ตรวจสอบสิทธิ์ไม่สำเร็จ'
      default: return null
    }
  })

  // ── terminals ──
  readonly loading = signal(true)
  readonly error = signal('')
  readonly rows = signal<TPosTerminal[]>([])
  readonly branchCode = signal('')
  readonly state = signal<TPosTerminalStateFilter>('UNCONFIRMED')
  readonly keyword = signal('')
  readonly visible = computed(() => filterTerminals(this.rows(), this.keyword()))

  // ── confirm editor (one till at a time) ──
  readonly openId = signal<number | null>(null)
  readonly open = computed(() => this.rows().find(r => r.id === this.openId()) ?? null)
  readonly draft = signal<TConfirmDraft>({ ...EMPTY_CONFIRM_DRAFT })
  readonly submitted = signal(false)
  readonly busy = signal(false)
  readonly editorError = signal('')
  readonly fieldErrors = computed(() => {
    const result = validateConfirm(this.openId() ?? 0, this.draft())
    return this.submitted() && !result.ok ? result.errors : {}
  })

  // ── reject (same open till, same busy flag) ──
  readonly rejectReason = signal('')
  readonly rejectSubmitted = signal(false)
  readonly rejectReasonError = computed(() =>
    this.rejectSubmitted() ? validateRejectReason(this.rejectReason()) : null)

  // ── findings ──
  readonly findingsLoading = signal(false)
  readonly findingsError = signal('')
  readonly findingsLoaded = signal(false)
  readonly findings = signal<TPosTerminalFinding[]>([])
  readonly findingBranch = signal('')
  readonly findingKind = signal('')
  readonly findingFrom = signal('')
  readonly findingTo = signal('')
  readonly findingRangeError = computed(() => validateFindingRange(this.findingFrom(), this.findingTo()))

  constructor() {
    this.loadPermission()
    this.load()
  }

  private loadPermission() {
    const emplCode = this.employee()?.emplCode
    if (!emplCode) {
      this.permission.set('denied')
      return
    }
    this.service.permission(emplCode).subscribe({
      next: p => this.permission.set(p.allowed ? 'allowed' : 'denied'),
      error: () => this.permission.set('unknown'),
    })
  }

  setTab(tab: TTab) {
    this.tab.set(tab)
    if (tab === 'findings' && !this.findingsLoaded()) this.loadFindings()
  }

  load() {
    this.loading.set(true)
    this.error.set('')
    this.service.list({ branchCode: this.branchCode().trim(), state: this.state() })
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: rows => {
          this.rows.set(rows)
          if (this.openId() !== null && !rows.some(r => r.id === this.openId())) this.openId.set(null)
        },
        error: err => {
          this.rows.set([])
          this.error.set(posTerminalErrorMessage(err) ?? 'โหลดรายการเครื่อง POS ไม่สำเร็จ')
        },
      })
  }

  toggle(row: TPosTerminal) {
    if (this.openId() === row.id) {
      this.openId.set(null)
      return
    }
    this.openId.set(row.id)
    this.resetEditor()
  }

  private resetEditor() {
    // Deliberately empty: the values must be read off the till, not prefilled from the row.
    this.draft.set({ ...EMPTY_CONFIRM_DRAFT })
    this.submitted.set(false)
    this.editorError.set('')
    this.rejectReason.set('')
    this.rejectSubmitted.set(false)
  }

  setDraft(field: TConfirmField, value: string) {
    this.draft.update(d => ({ ...d, [field]: value }))
  }

  canConfirm(row: TPosTerminal) {
    return row.state === 'UNCONFIRMED' && this.permission() === 'allowed'
  }

  confirm() {
    const row = this.open()
    const emplCode = this.employee()?.emplCode
    if (!row || !emplCode || this.busy() || !this.canConfirm(row)) return
    this.submitted.set(true)
    const checked = validateConfirm(row.id, this.draft())
    if (!checked.ok) return

    this.busy.set(true)
    this.editorError.set('')
    this.service.confirm({ ...checked.request, emplCode })
      .pipe(finalize(() => this.busy.set(false)))
      .subscribe({
        next: confirmed => {
          this.toast.success(`ยืนยันเครื่อง POS สาขา ${confirmed.branchCode} หลัก ${confirmed.terminalDigit} แล้ว`)
          this.openId.set(null)
          this.load()
        },
        error: err => {
          this.editorError.set(posTerminalErrorMessage(err) ?? 'ยืนยันเครื่อง POS ไม่สำเร็จ')
          this.toast.danger('ยืนยันเครื่อง POS ไม่สำเร็จ')
          // Without the permission the form can never succeed; a 409 means the row changed under us.
          if (err?.status === 403) this.permission.set('denied')
          if (err?.status === 409) this.load()
        },
      })
  }

  reject() {
    const row = this.open()
    const emplCode = this.employee()?.emplCode
    if (!row || !emplCode || this.busy() || !this.canConfirm(row)) return
    this.rejectSubmitted.set(true)
    if (validateRejectReason(this.rejectReason())) return

    this.busy.set(true)
    this.editorError.set('')
    this.service.reject({ id: row.id, reason: this.rejectReason().trim(), emplCode })
      .pipe(finalize(() => this.busy.set(false)))
      .subscribe({
        next: () => {
          this.toast.success(`ปฏิเสธคำขอเครื่อง POS สาขา ${row.branchCode} หลัก ${row.terminalDigit} แล้ว — แจ้งสาขาให้ส่งคำขอใหม่`)
          this.openId.set(null)
          this.load()
        },
        error: err => {
          this.editorError.set(posTerminalErrorMessage(err) ?? 'ปฏิเสธเครื่อง POS ไม่สำเร็จ')
          this.toast.danger('ปฏิเสธเครื่อง POS ไม่สำเร็จ')
          if (err?.status === 403) this.permission.set('denied')
          if (err?.status === 409) this.load()
        },
      })
  }

  loadFindings() {
    if (this.findingRangeError()) return
    this.findingsLoading.set(true)
    this.findingsError.set('')
    this.service.findings({
      branchCode: this.findingBranch().trim(),
      kind: this.findingKind().trim(),
      from: this.findingFrom(),
      to: this.findingTo(),
    })
      .pipe(finalize(() => this.findingsLoading.set(false)))
      .subscribe({
        next: rows => {
          this.findings.set(rows)
          this.findingsLoaded.set(true)
        },
        error: err => {
          this.findings.set([])
          this.findingsError.set(posTerminalErrorMessage(err) ?? 'โหลดรายการที่ตรวจพบไม่สำเร็จ')
        },
      })
  }
}
