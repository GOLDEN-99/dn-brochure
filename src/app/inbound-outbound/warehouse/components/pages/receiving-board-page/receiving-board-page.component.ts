import { Component, computed, DestroyRef, inject, signal, viewChild } from '@angular/core';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { finalize, Observable } from 'rxjs';
import { OtherIncomeEmplAuthService } from '../../../../../other-income/shared/services/other-income-empl-auth.service';
import { ToastService } from '../../../../../service/toast/toast.service';
import { ReceivingApiService } from '../../../services/receiving-api.service';
import { WalkInCheckInFormComponent } from '../../forms/walk-in-check-in-form/walk-in-check-in-form.component';
import {
  apiErrorMessage,
  bookedByLabel,
  boardRefusalText,
  buildTimeline,
  busyGates,
  companiesLabel,
  freeGates,
  GATE_TYPE_LABEL,
  gateTypeOf,
  isSuggestedGate,
  preferredGateTypeOf,
  minutesLabel,
  parseBillCount,
  PUNCTUALITY_LABEL,
  SIZE_LABEL,
} from '../../../../shared/libs/receiving.util';
import {
  TCancellableStatus,
  TGateBoard,
  TLeftRow,
  TReceivingBoard,
  TReceivingSettings,
  TReceivingWindow,
  TReleaseEditor,
  TVisit,
  TWalkInDraft,
} from '../../../../shared/types/receiving.type';
import { buildLeftRows, groupLeftRows, LEFT_KIND } from '../../../../shared/libs/left-over.util';
import { orderRefLabel, thaiDateLabel } from '../../../../shared/libs/supplier-booking.util';
import { NO_EMPLOYEE_TEXT } from '../../../../shared/libs/po-booking.util';
import { callDateOf, checkReleaseTime, clockLabel, editedMarker, localMinute } from '../../../../shared/libs/release-time.util';

/** Only one warehouse receives goods today; the code is the one seeded by the API's migration. */
export const WAREHOUSE_CODE = 'BMS'
export const REFRESH_MS = 30_000

/**
 * The gate-house screen: check a truck in, see the queue in calling order, send the next truck to a
 * free gate, release it when it is done. The supplier never picks a gate — it is chosen here, when
 * the truck is called (docs: other-income-api InboundOutbound/docs/receiving-slot-design.md).
 *
 * Destructive or unusual actions (cancel, doubling up a gate) are two clicks: the first arms the
 * button, the second sends it. No modal.
 */
@Component({
  selector: 'app-receiving-board-page',
  imports: [DatePipe, NgTemplateOutlet, RouterLink, WalkInCheckInFormComponent],
  templateUrl: './receiving-board-page.component.html',
  styleUrl: './receiving-board-page.component.scss',
})
export class ReceivingBoardPageComponent {
  private readonly api = inject(ReceivingApiService)
  private readonly auth = inject(OtherIncomeEmplAuthService)
  private readonly toast = inject(ToastService)

  private readonly walkInForm = viewChild(WalkInCheckInFormComponent)

  readonly sizeLabel = SIZE_LABEL
  readonly refLabel = orderRefLabel
  readonly punctualityLabel = PUNCTUALITY_LABEL
  readonly companiesLabel = companiesLabel
  readonly minutesLabel = minutesLabel
  readonly gateTypeLabel = GATE_TYPE_LABEL
  readonly gateTypeOf = gateTypeOf
  readonly preferredGateTypeOf = preferredGateTypeOf
  readonly isSuggestedGate = isSuggestedGate
  readonly editedMarker = editedMarker
  readonly thaiDateLabel = thaiDateLabel
  readonly callDateOf = callDateOf
  readonly bookedByLabel = bookedByLabel
  readonly leftKind = LEFT_KIND

  readonly employee = this.auth.employee

  readonly loading = signal(true)
  readonly error = signal('')
  readonly settings = signal<TReceivingSettings | null>(null)
  readonly board = signal<TReceivingBoard | null>(null)
  readonly windows = signal<TReceivingWindow[]>([])

  /** The board (default) or the Bookings-style day grid. */
  readonly view = signal<'board' | 'timeline'>('board')
  readonly timeline = computed(() => {
    const b = this.board()
    return b ? buildTimeline(b, this.windows()) : null
  })

  /** True while a write is in flight: every action button is disabled. */
  readonly busy = signal(false)

  readonly free = computed(() => freeGates(this.board()?.gates ?? []))
  readonly occupied = computed(() => busyGates(this.board()?.gates ?? []))

  /** Bill count typed for a booked truck that is arriving, per visit id. */
  readonly arrivalBills = signal<Record<number, string>>({})

  /** `cancel:<visitId>:<status>` or `double:<visitId>:<gateId>` — the button waiting for its second click. */
  readonly armed = signal<string | null>(null)

  readonly showDone = signal(false)

  /** Visits of earlier days that are still open: never released, never called, or never arrived. */
  readonly leftRows = computed(() => buildLeftRows(this.board() ?? {}))
  readonly leftGroups = computed(() => groupLeftRows(this.leftRows()))

  readonly releaseEditor = signal<TReleaseEditor>({ kind: 'closed' })

  constructor() {
    this.api.getConfig(WAREHOUSE_CODE).subscribe({
      next: config => {
        this.settings.set(config.settings)
        this.windows.set(config.windows ?? [])
      },
      error: err => this.error.set(apiErrorMessage(err) ?? 'โหลดการตั้งค่าคลังไม่สำเร็จ'),
    })
    this.load()

    const timer = setInterval(() => { if (!this.busy()) this.load(true) }, REFRESH_MS)
    inject(DestroyRef).onDestroy(() => clearInterval(timer))
  }

  /** `quiet` = the background refresh: no spinner, and a failure keeps the last board on screen. */
  load(quiet = false) {
    if (!quiet) this.loading.set(true)
    this.api.getBoard(WAREHOUSE_CODE)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: board => {
          this.board.set(board)
          this.error.set('')
        },
        error: err => this.error.set(apiErrorMessage(err) ?? 'โหลดคิวรับสินค้าไม่สำเร็จ'),
      })
  }

  // ── check-in ──

  checkInWalkIn(draft: TWalkInDraft) {
    this.run(
      this.api.checkInWalkIn({ ...draft, warehouseCode: WAREHOUSE_CODE, checkedInBy: this.emplCode() }),
      visit => {
        this.walkInForm()?.reset()
        return `เช็คอินแล้ว คิวที่ ${visit.queueNo} — ${visit.supplierName}`
      },
    )
  }

  setArrivalBills(visit: TVisit, value: string) {
    this.arrivalBills.update(all => ({ ...all, [visit.id]: value }))
  }

  arrivalBillsOf(visit: TVisit): string {
    return this.arrivalBills()[visit.id] ?? String(visit.billCount)
  }

  checkInBooked(visit: TVisit) {
    const billCount = parseBillCount(this.arrivalBillsOf(visit))
    if (!billCount) {
      this.toast.danger('จำนวนบิลต้องเป็นเลข 1–200')
      return
    }
    this.run(
      this.api.checkInBooked(visit.id, { billCount, truckPlate: null, checkedInBy: this.emplCode() }),
      updated => `เช็คอินแล้ว คิวที่ ${updated.queueNo} — ${updated.supplierName}`,
    )
  }

  // ── gate ──

  assignGate(visit: TVisit, gate: TGateBoard) {
    const doubling = gate.unloading.length > 0
    const key = `double:${visit.id}:${gate.id}`
    if (doubling && this.armed() !== key) {
      this.armed.set(key)
      return
    }
    this.run(
      this.api.assignGate(visit.id, gate.id, doubling),
      updated => `คิวที่ ${updated.queueNo} เข้าประตู ${updated.gateName}`,
    )
  }

  isDoubleArmed(visit: TVisit, gate: TGateBoard): boolean {
    return this.armed() === `double:${visit.id}:${gate.id}`
  }

  finish(visit: TVisit) {
    this.run(this.api.finish(visit.id), updated => `ปล่อยรถแล้ว — ${updated.supplierName}`)
  }

  // ── typed release time ──

  openRelease(visit: TVisit) {
    this.releaseEditor.set({ kind: 'release', visitId: visit.id, time: localMinute(new Date()).slice(11), problem: null })
  }

  /** No default time: the truck left on an earlier day, so staff must say when. */
  openEarlierRelease(visit: TVisit) {
    this.releaseEditor.set({ kind: 'releaseEarlier', visitId: visit.id, date: visit.visitDate.slice(0, 10), time: '', problem: null })
  }

  openCorrection(visit: TVisit) {
    this.releaseEditor.set({ kind: 'correct', visitId: visit.id, time: clockLabel(visit.finishedAt), problem: null })
  }

  setReleaseTime(time: string) {
    this.releaseEditor.update(e => e.kind === 'closed' ? e : { ...e, time, problem: null })
  }

  setReleaseDate(date: string) {
    this.releaseEditor.update(e => e.kind === 'releaseEarlier' ? { ...e, date, problem: null } : e)
  }

  today(): string {
    return localMinute(new Date()).slice(0, 10)
  }

  closeReleaseEditor() {
    this.releaseEditor.set({ kind: 'closed' })
  }

  /** The editor stays open on a refusal so the time can be fixed; it closes once the server accepts. */
  confirmReleaseTime(visit: TVisit) {
    const editor = this.releaseEditor()
    if (editor.kind === 'closed' || editor.visitId !== visit.id) return
    const date = editor.kind === 'releaseEarlier' ? editor.date : undefined
    const check = checkReleaseTime(visit, editor.time, localMinute(new Date()), date)
    const by = this.emplCode()
    if (!check.ok || !by) {
      this.releaseEditor.set({ ...editor, problem: check.ok ? NO_EMPLOYEE_TEXT : check.message })
      return
    }
    const req = { finishedAt: check.finishedAt, by }
    const release = editor.kind !== 'correct'
    this.run(
      release ? this.api.finish(visit.id, req) : this.api.finishTime(visit.id, req),
      updated => {
        this.closeReleaseEditor()
        return `${release ? 'ปล่อยรถแล้ว' : 'แก้เวลาออกแล้ว'} — ${updated.supplierName}`
      },
    )
  }

  // ── cancel ──

  /** `shown` is the list the button sits in; a truck that moved to the other list has to be armed again. */
  cancel(visit: TVisit, shown: TCancellableStatus, reason: string | null = null) {
    const key = `cancel:${visit.id}:${shown}`
    if (this.armed() !== key) {
      this.armed.set(key)
      return
    }
    this.run(this.api.cancel(visit.id, reason, shown), updated => `ยกเลิกแล้ว — ${updated.supplierName}`)
  }

  isCancelArmed(visit: TVisit, shown: TCancellableStatus): boolean {
    return this.armed() === `cancel:${visit.id}:${shown}`
  }

  /** Close a visit of an earlier day that never unloaded, so its PO can be booked again. */
  closeLeft(row: TLeftRow) {
    if (row.kind === 'unloading') return
    const by = this.emplCode()
    if (!by) {
      this.toast.danger(NO_EMPLOYEE_TEXT)
      return
    }
    const action = LEFT_KIND[row.kind]
    this.cancel(row.visit, action.status, action.reason(by))
  }

  closeLeftName(row: TLeftRow): string {
    if (row.kind === 'unloading') return ''
    const action = LEFT_KIND[row.kind]
    const press = this.isCancelArmed(row.visit, action.status) ? 'กดอีกครั้งเพื่อยืนยัน' : action.buttonLabel
    const queue = row.visit.queueNo === null ? '' : `คิว ${row.visit.queueNo} `
    return `${press} ${queue}${row.visit.supplierName}`
  }

  private emplCode(): string | null {
    return this.employee()?.emplCode ?? null
  }

  /** One write at a time; whatever the outcome the board is reloaded, since a refusal means it was stale. */
  private run(request: Observable<TVisit>, message: (visit: TVisit) => string) {
    if (this.busy()) return
    this.busy.set(true)
    request
      .pipe(finalize(() => {
        this.busy.set(false)
        this.armed.set(null)
        this.load(true)
      }))
      .subscribe({
        next: visit => this.toast.success(message(visit)),
        error: err => this.toast.danger(boardRefusalText(apiErrorMessage(err) ?? 'ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง')),
      })
  }
}
