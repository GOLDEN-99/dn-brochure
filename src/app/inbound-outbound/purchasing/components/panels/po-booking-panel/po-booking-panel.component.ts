import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { OtherIncomeEmplAuthService } from '../../../../../other-income/shared/services/other-income-empl-auth.service';
import { apiErrorCode, apiErrorMessage, classifyBills, isRefusal, parseBillCount, SIZE_LABEL } from '../../../../shared/libs/receiving.util';
import {
  buildBookReq,
  AVAILABILITY_FAILED_TEXT,
  BOOK_FAILED_TEXT,
  BOOKING_GONE_TEXT,
  cancelBlockedText,
  CANCEL_FAILED_TEXT,
  canCancel,
  defaultVisitDate,
  fallbackNotice,
  isPoClosed,
  LOAD_BOOKING_FAILED_TEXT,
  noWindowHint,
  NO_EMPLOYEE_TEXT,
  NO_WINDOW_LABEL,
  panelForInfo,
  PO_NOT_FOUND_TEXT,
  recheckWindowChoice,
  VISIT_STATUS_LABEL,
  WINDOW_REFUSED_TEXT,
} from '../../../../shared/libs/po-booking.util';
import { closedDayText, closedWeekdaysNote, isClosedDay } from '../../../../shared/libs/open-days.util';
import { isWindowFull, MAX_EXTRA_ORDERS, orderPaste, orderRefLabel, thaiDateLabel } from '../../../../shared/libs/supplier-booking.util';
import { FIELD_MAX, noteCounter } from '../../../../shared/libs/field-limits';
import { TAvailabilityState, TPoBookingInfo, TPoBookingPanel, TPoRef, TWindowChoice } from '../../../../shared/types/po-booking.type';
import { TCompType } from '../../../../shared/types/receiving.type';
import { TExtraOrderRow, TSupplierAvailability } from '../../../../shared/types/supplier.type';
import { PoEmailApiService } from '../../../services/po-email-api.service';

/**
 * Arrival memo of one PO, opened under its row on the PO list: book a receiving window for it, see the
 * booking, or cancel it. One discriminated `panel` signal says which of loading / error / form / saving /
 * booked is on screen; the typed form fields sit beside it so a refusal leaves the form filled.
 * `bookedChange` tells the list whether the PO now has an active booking, so its row flips without a reload.
 */
@Component({
  selector: 'app-po-booking-panel',
  imports: [NgTemplateOutlet],
  templateUrl: './po-booking-panel.component.html',
  styleUrl: './po-booking-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class PoBookingPanelComponent implements OnInit {
  private readonly api = inject(PoEmailApiService)
  private readonly auth = inject(OtherIncomeEmplAuthService)

  readonly po = input.required<TPoRef>()
  readonly bookedChange = output<boolean>()
  readonly closed = output<void>()

  readonly maxExtraOrders = MAX_EXTRA_ORDERS
  readonly fieldMax = FIELD_MAX
  readonly noteCounter = noteCounter
  readonly compTypes: TCompType[] = ['HU', 'DN']
  readonly noWindowLabel = NO_WINDOW_LABEL
  readonly sizeLabel = SIZE_LABEL
  readonly statusLabel = VISIT_STATUS_LABEL
  readonly dateLabel = thaiDateLabel
  readonly refLabel = orderRefLabel
  readonly canCancel = canCancel
  readonly cancelBlockedText = cancelBlockedText
  readonly isPoClosed = isPoClosed
  readonly fallbackNotice = fallbackNotice
  readonly closedWeekdaysNote = closedWeekdaysNote

  readonly panel = signal<TPoBookingPanel>({ kind: 'loading', ref: { compType: 'HU', orderNumb: '' } })

  readonly date = signal('')
  readonly windowChoice = signal<TWindowChoice>({ kind: 'auto' })
  readonly billCount = signal('1')
  readonly extraRows = signal<TExtraOrderRow[]>([])
  readonly note = signal('')

  private nextRowId = 1

  private readonly formView = computed(() => {
    const p = this.panel()
    return p.kind === 'form' || p.kind === 'saving' ? p : null
  })

  /** Real windows joined with the free units of the chosen date; a full or unknown window is not selectable. */
  readonly choices = computed(() => {
    const f = this.formView()
    if (!f) return []
    const rows = f.availability.kind === 'ready' ? f.availability.rows : []
    const byId = new Map(rows.map(a => [a.windowId, a]))
    return f.info.windows.map(w => {
      const a = byId.get(w.id)
      return { id: w.id, label: w.label, remaining: a?.remainingUnits ?? 0, full: isWindowFull(a) }
    })
  })

  readonly sizePreview = computed(() => {
    const f = this.formView()
    const n = parseBillCount(this.billCount())
    return f && n !== null ? SIZE_LABEL[classifyBills(n, f.info)] : null
  })

  /** Why the chosen date cannot be booked, when it is a closed weekday. */
  readonly closedDay = computed(() => {
    const f = this.formView()
    return f && isClosedDay(this.date(), f.info.closedWeekdays) ? closedDayText(this.date()) : null
  })

  /** With the date left empty the API picks its own day, so the hint names that one. */
  readonly hint = computed(() => {
    const f = this.formView()
    return f && this.windowChoice().kind === 'auto'
      ? noWindowHint(this.date() || defaultVisitDate(f.info), f.info.fallbackTries)
      : null
  })

  ngOnInit() {
    this.load()
  }

  /** `notice` is why the panel is being read again (a refused cancel); it stays on the screen that follows. */
  load(notice: string | null = null) {
    const ref = this.po()
    this.panel.set({ kind: 'loading', ref })
    this.api.getBooking(ref.compType, ref.orderNumb).subscribe({
      next: info => this.enter(info, notice),
      error: (err: HttpErrorResponse) => this.panel.set({
        kind: 'error',
        ref,
        message: notice ?? apiErrorMessage(err) ?? (err.status === 404 ? PO_NOT_FOUND_TEXT : LOAD_BOOKING_FAILED_TEXT),
      }),
    })
  }

  /** The one place the panel starts from booking info: the booking, or a fresh form with its default date. */
  private enter(info: TPoBookingInfo, notice: string | null) {
    const next = panelForInfo(info)
    if (next.kind === 'booked') this.panel.set({ ...next, cancelError: notice })
    if (next.kind === 'form') this.panel.set({ ...next, error: notice })
    this.bookedChange.emit(next.kind === 'booked')
    if (next.kind === 'form') {
      this.windowChoice.set({ kind: 'auto' })
      this.billCount.set('1')
      this.extraRows.set([])
      this.note.set('')
      this.setDate(defaultVisitDate(info))
    }
  }

  onDateInput(value: string) {
    this.setDate(value)
  }

  private setDate(date: string) {
    this.date.set(date)
    this.loadAvailability(date)
  }

  private loadAvailability(date: string) {
    this.setAvailability({ kind: 'loading' })
    if (!date || this.closedDay()) return
    const ref = this.po()
    this.api.getAvailability(ref.compType, ref.orderNumb, date).subscribe({
      next: rows => {
        if (this.date() !== date) return
        this.setAvailability({ kind: 'ready', rows })
        this.recheckChoice(rows, date)
      },
      error: (err: HttpErrorResponse) => {
        if (this.date() !== date) return
        const refusal = apiErrorCode(err) === 'CLOSED_DAY' ? apiErrorMessage(err) : null
        this.setAvailability({ kind: 'failed', message: refusal ?? AVAILABILITY_FAILED_TEXT })
        this.recheckChoice(null, date)
      },
    })
  }

  private recheckChoice(rows: TSupplierAvailability[] | null, date: string) {
    const windows = this.formView()?.info.windows ?? []
    this.windowChoice.update(choice => recheckWindowChoice(choice, rows, windows, date))
  }

  private setAvailability(availability: TAvailabilityState) {
    this.panel.update(p => p.kind === 'form' || p.kind === 'saving' ? { ...p, availability } : p)
  }

  /** `null` is "no window": the first option, and the default. */
  pickWindow(id: number | null) {
    if (id === null) return this.windowChoice.set({ kind: 'auto' })
    const c = this.choices().find(x => x.id === id)
    if (c && !c.full) this.windowChoice.set({ kind: 'window', id })
  }

  addExtra() {
    if (this.extraRows().length >= MAX_EXTRA_ORDERS) return
    this.extraRows.update(rows => [...rows, { id: this.nextRowId++, compType: 'HU', orderNumb: '' }])
  }

  removeExtra(id: number) {
    this.extraRows.update(rows => rows.filter(r => r.id !== id))
  }

  patchExtra(id: number, patch: Partial<Pick<TExtraOrderRow, 'compType' | 'orderNumb'>>) {
    this.extraRows.update(rows => rows.map(r => r.id === id ? { ...r, ...patch } : r))
  }

  pasteExtra(id: number, event: ClipboardEvent) {
    const pasted = orderPaste(event, this.extraRows(), id, () => this.nextRowId++)
    if (!pasted) return
    this.extraRows.set(pasted.rows)
    const p = this.panel()
    if (pasted.message && p.kind === 'form') this.panel.set({ ...p, error: pasted.message })
  }

  submit() {
    const p = this.panel()
    if (p.kind !== 'form') return
    const built = buildBookReq({
      date: this.date(),
      window: this.windowChoice(),
      billCount: this.billCount(),
      extraRows: this.extraRows(),
      note: this.note(),
    }, p.info, this.auth.employee()?.emplCode ?? null)
    if (!built.ok) return this.panel.set({ ...p, error: built.message })

    this.panel.set({ kind: 'saving', info: p.info, availability: p.availability })
    this.api.book(p.info.compType, p.info.orderNumb, built.req).subscribe({
      next: res => {
        this.panel.set({
          kind: 'booked', info: p.info, booking: res.booking, saved: { fallbackUsed: res.fallbackUsed }, cancel: 'idle', cancelError: null,
        })
        this.bookedChange.emit(true)
      },
      error: (err: HttpErrorResponse) => {
        // availability may have arrived while saving, so keep the current one rather than the one at submit
        const now = this.panel()
        const availability = now.kind === 'saving' ? now.availability : p.availability
        this.panel.set({ kind: 'form', info: p.info, availability, error: apiErrorMessage(err) ?? BOOK_FAILED_TEXT })
        if (isRefusal(err, 'WINDOW_FULL', 409)) {
          this.windowChoice.set({ kind: 'unset', reason: WINDOW_REFUSED_TEXT })
          this.loadAvailability(this.date())
        }
      },
    })
  }

  /** Two clicks, no modal: the first arms the button, the second sends. */
  cancel() {
    const p = this.panel()
    if (p.kind !== 'booked' || p.cancel === 'sending' || !canCancel(p.booking.status)) return
    if (p.cancel === 'idle') return this.panel.set({ ...p, cancel: 'armed', cancelError: null })
    const cancelledBy = this.auth.employee()?.emplCode
    if (!cancelledBy) return this.panel.set({ ...p, cancel: 'idle', cancelError: NO_EMPLOYEE_TEXT })
    this.panel.set({ ...p, cancel: 'sending', cancelError: null })
    this.api.cancelBooking(p.info.compType, p.info.orderNumb, { cancelledBy, visitId: p.booking.visitId })
      .subscribe({
        next: () => this.load(),
        error: (err: HttpErrorResponse) => {
          if (isRefusal(err, 'BOOKING_GONE', 404)) return this.load(apiErrorMessage(err) ?? BOOKING_GONE_TEXT)
          const message = apiErrorMessage(err) ?? CANCEL_FAILED_TEXT
          // 409: the booking changed or the truck checked in, so what the screen showed is stale.
          if (err.status === 409) return this.load(message)
          this.panel.set({ ...p, cancel: 'idle', cancelError: message })
        },
      })
  }
}
