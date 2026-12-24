import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { finalize } from 'rxjs';
import { SupplierBookingApiService } from '../../../services/supplier-booking-api.service';
import { apiErrorCode, apiErrorMessage, classifyBills, isRefusal, parseBillCount, SIZE_LABEL } from '../../../../shared/libs/receiving.util';
import {
  cleanExtraOrders,
  COMP_LABEL,
  isWindowFull,
  MAX_EXTRA_ORDERS,
  orderPaste,
  orderRefLabel,
  thaiDateLabel,
  viewForInfo,
  viewForLoadError,
} from '../../../../shared/libs/supplier-booking.util';
import { closedDayText, closedWeekdaysNote, isClosedDay, nextOpenDay } from '../../../../shared/libs/open-days.util';
import { FIELD_MAX, noteCounter } from '../../../../shared/libs/field-limits';
import { BOOKING_GONE_TEXT } from '../../../../shared/libs/po-booking.util';
import { TCompType } from '../../../../shared/types/receiving.type';
import {
  TExtraOrderRow,
  TSupplierAvailability,
  TSupplierBookingInfo,
  TSupplierBookingView,
} from '../../../../shared/types/supplier.type';

/**
 * The supplier's booking page, opened from the PO e-mail link or from the entry page with `?t=<token>`.
 * The token lives in the URL only: it is never logged or stored. One discriminated `view` signal says
 * which of loading / invalid link / unavailable / closed PO / form / booked is on screen.
 */
@Component({
  selector: 'app-supplier-booking-page',
  imports: [RouterLink],
  templateUrl: './supplier-booking-page.component.html',
  styleUrl: '../supplier-entry-page/supplier-entry-page.component.scss',
})
export class SupplierBookingPageComponent {
  private readonly api = inject(SupplierBookingApiService)
  private readonly token = inject(ActivatedRoute).snapshot.queryParamMap.get('t') ?? ''

  readonly maxExtraOrders = MAX_EXTRA_ORDERS
  readonly fieldMax = FIELD_MAX
  readonly noteCounter = noteCounter
  readonly compLabel = COMP_LABEL
  readonly compTypes: TCompType[] = ['HU', 'DN']
  readonly sizeLabel = SIZE_LABEL
  readonly dateLabel = thaiDateLabel
  readonly refLabel = orderRefLabel
  readonly closedWeekdaysNote = closedWeekdaysNote

  readonly view = signal<TSupplierBookingView>({ kind: 'loading' })

  // form state
  readonly date = signal('')
  readonly availability = signal<TSupplierAvailability[]>([])
  readonly availabilityLoading = signal(false)
  /** Why the windows of the chosen date could not be read; empty when they were. */
  readonly availabilityError = signal('')
  readonly windowId = signal<number | null>(null)
  readonly billCount = signal('1')
  readonly extraRows = signal<TExtraOrderRow[]>([])
  readonly driverPhone = signal('')
  readonly note = signal('')
  readonly submitting = signal(false)
  readonly error = signal('')
  readonly cancelArmed = signal(false)
  readonly cancelling = signal(false)
  readonly cancelError = signal('')

  private nextRowId = 1

  /** The info of the current form state (the form is only rendered then). */
  readonly formInfo = computed<TSupplierBookingInfo | null>(() => {
    const v = this.view()
    return v.kind === 'form' ? v.info : null
  })

  /** Windows of the API config joined with the remaining capacity of the chosen date. */
  readonly choices = computed(() => {
    const info = this.formInfo()
    if (!info) return []
    const byId = new Map(this.availability().map(a => [a.windowId, a]))
    return info.windows.map(w => {
      const a = byId.get(w.id)
      return { id: w.id, label: w.label, remaining: a?.remainingUnits ?? 0, full: isWindowFull(a), known: !!a }
    })
  })

  /** Why the chosen date cannot be booked, when it is a closed weekday. */
  readonly closedDay = computed(() => {
    const info = this.formInfo()
    return info && isClosedDay(this.date(), info.closedWeekdays) ? closedDayText(this.date()) : null
  })

  readonly sizePreview = computed(() => {
    const info = this.formInfo()
    const n = parseBillCount(this.billCount())
    return info && n !== null ? SIZE_LABEL[classifyBills(n, info)] : null
  })

  constructor() {
    this.load()
  }

  /** `notice` is why the booking is being read again (a refused cancel); it stays on the screen that follows. */
  load(notice = '') {
    if (!this.token) return this.view.set({ kind: 'invalidLink' })
    this.view.set({ kind: 'loading' })
    this.api.getBooking(this.token).subscribe({
      next: info => this.enter(info, notice),
      error: err => this.view.set(viewForLoadError(err)),
    })
  }

  private enter(info: TSupplierBookingInfo, notice: string) {
    const next = viewForInfo(info)
    this.view.set(next)
    this.cancelArmed.set(false)
    this.cancelError.set(next.kind === 'booked' ? notice : '')
    if (next.kind === 'form') {
      this.windowId.set(null)
      this.error.set(notice)
      this.setDate(nextOpenDay(info.bookableFrom, info.closedWeekdays, info.bookableTo) ?? info.bookableFrom)
    }
  }

  onDateInput(value: string) {
    this.setDate(value)
  }

  private setDate(date: string) {
    this.date.set(date)
    this.windowId.set(null)
    this.availability.set([])
    this.availabilityLoading.set(false)
    this.availabilityError.set('')
    if (date) this.loadAvailability(date)
  }

  private loadAvailability(date: string) {
    if (this.closedDay()) return
    this.availabilityLoading.set(true)
    this.api.getAvailability(this.token, date)
      .pipe(finalize(() => { if (this.date() === date) this.availabilityLoading.set(false) }))
      .subscribe({
        next: rows => { if (this.date() === date) this.availability.set(rows) },
        error: (err: HttpErrorResponse) => {
          if (this.date() !== date) return
          if (err.status === 401) return this.view.set({ kind: 'invalidLink' })
          const refusal = apiErrorCode(err) === 'CLOSED_DAY' ? apiErrorMessage(err) : null
          this.availabilityError.set(refusal ?? 'โหลดช่วงเวลาไม่สำเร็จ กรุณาเลือกวันที่อีกครั้ง')
        },
      })
  }

  pickWindow(id: number) {
    const c = this.choices().find(x => x.id === id)
    if (c && !c.full) this.windowId.set(id)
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
    if (pasted.message) this.error.set(pasted.message)
  }

  submit() {
    const info = this.formInfo()
    const windowId = this.windowId()
    const billCount = parseBillCount(this.billCount())
    if (!info) return
    if (!this.date()) return this.error.set('เลือกวันที่จะนำสินค้ามาส่ง')
    if (windowId === null) return this.error.set('เลือกช่วงเวลาที่จะมาถึง')
    if (billCount === null) return this.error.set('กรอกจำนวนบิลเป็นตัวเลข 1–200')
    const extra = cleanExtraOrders(this.extraRows(), { compType: info.compType, orderNumb: info.orderNumb })
    if (!extra.ok) return this.error.set(extra.message)

    this.error.set('')
    this.submitting.set(true)
    this.api.book({
      token: this.token,
      visitDate: this.date(),
      windowId,
      billCount,
      extraOrders: extra.orders,
      driverPhone: this.driverPhone().trim() || null,
      note: this.note().trim() || null,
    }).pipe(finalize(() => this.submitting.set(false))).subscribe({
      next: booking => {
        this.cancelArmed.set(false)
        this.cancelError.set('')
        this.view.set({ kind: 'booked', info, booking })
      },
      error: (err: HttpErrorResponse) => {
        if (err.status === 401) return this.view.set({ kind: 'invalidLink' })
        this.error.set(apiErrorMessage(err) ?? 'จองไม่สำเร็จ กรุณาลองใหม่อีกครั้ง')
        if (err.status === 409) {
          this.windowId.set(null)
          this.loadAvailability(this.date())
        }
      },
    })
  }

  /** Two clicks, no modal: the first arms the button, the second sends. */
  cancel() {
    const v = this.view()
    if (v.kind !== 'booked') return
    if (!this.cancelArmed()) return this.cancelArmed.set(true)
    this.cancelling.set(true)
    this.cancelError.set('')
    this.api.cancel(this.token, v.booking.visitId).pipe(finalize(() => this.cancelling.set(false))).subscribe({
      next: () => this.load(),
      error: (err: HttpErrorResponse) => {
        this.cancelArmed.set(false)
        if (err.status === 401) return this.view.set({ kind: 'invalidLink' })
        if (isRefusal(err, 'BOOKING_GONE', 404)) return this.load(apiErrorMessage(err) ?? BOOKING_GONE_TEXT)
        const message = apiErrorMessage(err) ?? 'ยกเลิกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง'
        if (err.status === 409) return this.load(message)
        this.cancelError.set(message)
      },
    })
  }
}
