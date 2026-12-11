import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { NgbDateStruct } from '@ng-bootstrap/ng-bootstrap';
import { map, Observable, of, switchMap } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { DatePickerComponent } from '../../../../../shared/components/date-picker/date-picker.component';
import { isoToNgbDate, ngbDateToIso } from '../../../../../other-income/shared/libs/date-time';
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
} from '../../../../shared/libs/po-email.util';
import { TPoEmailFilter, TPoEmailState, TPoEmailView } from '../../../../shared/types/po-email.type';
import { PoEmailApiService } from '../../../services/po-email-api.service';

const LOAD_FAILED = 'โหลดรายการใบสั่งซื้อไม่สำเร็จ'

/**
 * Open HU and DN purchase orders that purchasing will e-mail to suppliers. Read-only: the send button
 * waits for the e-mail format (SUPPLIER-PO-EMAIL-PLAN.md, step 3). Filters live in the URL query, next
 * to `emplCode`, so a filtered list can be bookmarked and shared.
 */
@Component({
  selector: 'app-po-email-list-page',
  imports: [DatePipe, DecimalPipe, FormsModule, DatePickerComponent],
  templateUrl: './po-email-list-page.component.html',
  styleUrl: './po-email-list-page.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class PoEmailListPageComponent {
  private readonly api = inject(PoEmailApiService)
  private readonly route = inject(ActivatedRoute)
  private readonly router = inject(Router)

  readonly approvalLabel = PO_APPROVAL_LABEL
  readonly orderStatLabel = PO_ORDER_STAT_LABEL
  readonly stateLabel = PO_EMAIL_STATE_LABEL
  readonly stateOptions = Object.keys(PO_EMAIL_STATE_LABEL) as TPoEmailState[]
  readonly sentLabel = sentLabel
  readonly isWaitingApproval = isWaitingApproval

  readonly view = signal<TPoEmailView>({ kind: 'loading' })

  private readonly queryParamMap = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  })

  readonly filter = computed(() => filterFromQuery(this.queryParamMap()))
  readonly fromDate = computed<NgbDateStruct>(() => isoToNgbDate(this.filter().from))
  readonly toDate = computed<NgbDateStruct>(() => isoToNgbDate(this.filter().to))

  constructor() {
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

  /** Shows the spinner first, then the rows, or the API's own `{ error }` text when it refused the filter. */
  private load(filter: TPoEmailFilter): Observable<TPoEmailView> {
    this.view.set({ kind: 'loading' })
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
