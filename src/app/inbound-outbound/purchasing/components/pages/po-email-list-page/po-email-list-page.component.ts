import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { NgbDateStruct } from '@ng-bootstrap/ng-bootstrap';
import { finalize, map, Observable, of, switchMap } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { DatePickerComponent } from '../../../../../shared/components/date-picker/date-picker.component';
import { isoToNgbDate, ngbDateToIso } from '../../../../../other-income/shared/libs/date-time';
import { ToastService } from '../../../../../service/toast/toast.service';
import { apiErrorMessage } from '../../../../shared/libs/receiving.util';
import {
  filterFromQuery,
  filterToApiParams,
  filterToQuery,
  isWaitingApproval,
  PO_APPROVAL_LABEL,
  PO_EMAIL_STATE_LABEL,
  PO_ORDER_STAT_LABEL,
  sentLabel,
  wasEmailed,
} from '../../../../shared/libs/po-email.util';
import { CONFIG_FAILED_TEXT, lastSendLabel, rowAfterSend, sendBlockedReason, sendModeNotice } from '../../../../shared/libs/po-email-send.util';
import {
  TPoEmailFilter,
  TPoEmailRow,
  TPoEmailSendConfig,
  TPoEmailSendRes,
  TPoEmailState,
  TPoEmailView,
} from '../../../../shared/types/po-email.type';
import { DocumentTabService } from '../../../services/document-tab.service';
import { PoEmailApiService } from '../../../services/po-email-api.service';
import { PoBookingPanelComponent } from '../../panels/po-booking-panel/po-booking-panel.component';
import { PoSendPanelComponent } from '../../panels/po-send-panel/po-send-panel.component';
import { PoTextPanelComponent } from '../../panels/po-text-panel/po-text-panel.component';

const LOAD_FAILED = 'โหลดรายการใบสั่งซื้อไม่สำเร็จ'
const DOCUMENT_FAILED = 'เปิดใบสั่งซื้อไม่สำเร็จ'
const DOCUMENT_TAB_BLOCKED = 'เบราว์เซอร์บล็อกแท็บใหม่ กรุณาอนุญาตป๊อปอัปสำหรับเว็บนี้แล้วกดอีกครั้ง'

const poKey = (row: Pick<TPoEmailRow, 'compType' | 'orderNumb'>) => `${row.compType}:${row.orderNumb}`

/** The one panel open under a row: the arrival memo or the e-mail, never both. */
type TRowPanel = { kind: 'booking' | 'send', key: string }

/** `failed` keeps the send buttons on: the server still refuses what the page cannot check. */
type TSendConfigState =
  | { kind: 'loading' }
  | { kind: 'ready', config: TPoEmailSendConfig }
  | { kind: 'failed' }

/**
 * Open HU and DN purchase orders that purchasing e-mails to suppliers. Each row opens its PO document, its
 * arrival memo or its send panel; the company's standing text is edited above the list. The server's send
 * mode (off / test inbox / live) is read once and shown as a banner.
 * Filters live in the URL query, next to `emplCode`, so a filtered list can be bookmarked and shared.
 */
@Component({
  selector: 'app-po-email-list-page',
  imports: [DatePipe, DecimalPipe, FormsModule, DatePickerComponent, PoBookingPanelComponent, PoSendPanelComponent, PoTextPanelComponent],
  templateUrl: './po-email-list-page.component.html',
  styleUrl: './po-email-list-page.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class PoEmailListPageComponent {
  private readonly api = inject(PoEmailApiService)
  private readonly route = inject(ActivatedRoute)
  private readonly router = inject(Router)
  private readonly documentTabs = inject(DocumentTabService)
  private readonly toast = inject(ToastService)

  readonly approvalLabel = PO_APPROVAL_LABEL
  readonly orderStatLabel = PO_ORDER_STAT_LABEL
  readonly stateLabel = PO_EMAIL_STATE_LABEL
  readonly stateOptions = Object.keys(PO_EMAIL_STATE_LABEL) as TPoEmailState[]
  readonly sentLabel = sentLabel
  readonly isWaitingApproval = isWaitingApproval
  readonly wasEmailed = wasEmailed
  readonly lastSendLabel = lastSendLabel
  readonly configFailedText = CONFIG_FAILED_TEXT

  readonly view = signal<TPoEmailView>({ kind: 'loading' })

  /** Rows whose PO document is being fetched (`compType:orderNumb`): their button is disabled. */
  readonly openingDocuments = signal<ReadonlySet<string>>(new Set())

  readonly rowPanel = signal<TRowPanel | null>(null)

  readonly textPanelOpen = signal(false)

  readonly sendConfig = signal<TSendConfigState>({ kind: 'loading' })
  readonly config = computed(() => {
    const c = this.sendConfig()
    return c.kind === 'ready' ? c.config : null
  })
  readonly modeNotice = computed(() => {
    const c = this.config()
    return c ? sendModeNotice(c) : null
  })

  private readonly queryParamMap = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  })

  readonly filter = computed(() => filterFromQuery(this.queryParamMap()))
  readonly fromDate = computed<NgbDateStruct>(() => isoToNgbDate(this.filter().from))
  readonly toDate = computed<NgbDateStruct>(() => isoToNgbDate(this.filter().to))

  constructor() {
    this.api.getSendConfig().subscribe({
      next: config => this.sendConfig.set({ kind: 'ready', config }),
      error: () => this.sendConfig.set({ kind: 'failed' }),
    })
    this.route.queryParamMap.pipe(
      map(params => filterFromQuery(params)),
      switchMap(filter => this.load(filter)),
      takeUntilDestroyed(),
    ).subscribe(view => this.view.set(view))
  }

  setCompType(value: string) { this.update({ compType: value === 'HU' || value === 'DN' ? value : '' }) }
  setFrom(date: NgbDateStruct) { this.update({ from: ngbDateToIso(date) }) }
  setTo(date: NgbDateStruct) { this.update({ to: ngbDateToIso(date) }) }
  setCompCode(value: string) { this.update({ compCode: value }) }
  setState(value: TPoEmailState) { this.update({ state: value }) }


  isPanelOpen(kind: TRowPanel['kind'], row: TPoEmailRow): boolean {
    const open = this.rowPanel()
    return open?.kind === kind && open.key === poKey(row)
  }

  /** The same button closes the panel it opened; any other row button moves the one panel there. */
  togglePanel(kind: TRowPanel['kind'], row: TPoEmailRow) {
    const key = poKey(row)
    this.rowPanel.update(open => open?.kind === kind && open.key === key ? null : { kind, key })
  }

  closePanel() {
    this.rowPanel.set(null)
  }

  sendBlocked(row: TPoEmailRow): string | null {
    return sendBlockedReason(row, this.config())
  }

  /** A send went out: patch its row (last send, HU flag) without reloading the list, so the panel stays open. */
  markSent(row: TPoEmailRow, sent: { res: TPoEmailSendRes, sentBy: string }) {
    this.view.update(v => v.kind === 'loaded'
      ? { ...v, rows: v.rows.map(r => poKey(r) === poKey(row) ? rowAfterSend(r, sent.res, sent.sentBy) : r) }
      : v)
  }

  /** The panel found out whether the PO has an active booking: flip its row without reloading the list. */
  setBooked(row: TPoEmailRow, booked: boolean) {
    this.view.update(v => v.kind === 'loaded'
      ? { ...v, rows: v.rows.map(r => poKey(r) === poKey(row) ? { ...r, booked } : r) }
      : v)
  }

  isOpeningDocument(row: TPoEmailRow): boolean {
    return this.openingDocuments().has(poKey(row))
  }

  /**
   * The tab opens inside the click (so the popup blocker allows it) and gets the PDF when it arrives;
   * on failure it is closed and the API's `{ error }` text (or a generic one) is shown as a toast.
   */
  openDocument(row: TPoEmailRow) {
    const key = poKey(row)
    if (this.openingDocuments().has(key)) return
    const tab = this.documentTabs.open()
    if (!tab) {
      this.toast.danger(DOCUMENT_TAB_BLOCKED)
      return
    }
    this.setOpening(key, true)
    this.api.getDocument(row.compType, row.orderNumb)
      .pipe(finalize(() => this.setOpening(key, false)))
      .subscribe({
        next: pdf => tab.show(pdf),
        error: err => {
          tab.close()
          this.toast.danger(apiErrorMessage(err) ?? DOCUMENT_FAILED)
        },
      })
  }

  private setOpening(key: string, opening: boolean) {
    this.openingDocuments.update(keys => {
      const next = new Set(keys)
      if (opening) next.add(key)
      else next.delete(key)
      return next
    })
  }

  /** Shows the spinner first, then the rows, or the API's own `{ error }` text when it refused the filter. */
  private load(filter: TPoEmailFilter): Observable<TPoEmailView> {
    this.view.set({ kind: 'loading' })
    this.rowPanel.set(null)
    return this.api.list(filterToApiParams(filter)).pipe(
      map((rows): TPoEmailView => ({ kind: 'loaded', rows })),
      catchError(err => of<TPoEmailView>({ kind: 'error', message: apiErrorMessage(err) ?? LOAD_FAILED })),
    )
  }

  /** `merge` keeps `emplCode`; a null value removes its key. */
  private update(patch: Partial<TPoEmailFilter>) {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: filterToQuery({ ...this.filter(), ...patch }),
      queryParamsHandling: 'merge',
      replaceUrl: true,
    })
  }
}
