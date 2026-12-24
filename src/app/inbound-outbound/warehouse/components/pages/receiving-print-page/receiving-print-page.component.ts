import { ChangeDetectorRef, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin, map, Observable, of, startWith, Subject, switchMap, combineLatest } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { ReceivingApiService } from '../../../services/receiving-api.service';
import { addDays } from '../../../../shared/libs/po-booking.util';
import { buildPrintRows, TPrintRow } from '../../../../shared/libs/print-list.util';
import { apiErrorMessage } from '../../../../shared/libs/receiving.util';
import { clockLabel, localMinute } from '../../../../shared/libs/release-time.util';
import { thaiDateLabel } from '../../../../shared/libs/supplier-booking.util';
import { WAREHOUSE_CODE } from '../receiving-board-page/receiving-board-page.component';

export const PRINT_LOAD_FAILED = 'โหลดรายการคิวไม่สำเร็จ'

type TPrintView =
  | { kind: 'loading' }
  | { kind: 'error', message: string }
  | { kind: 'loaded', warehouseName: string, asOf: string, rows: TPrintRow[], trucks: number, bills: number }

/** A real `yyyy-MM-dd`, else null. */
function validDate(value: string | null): string | null {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) && addDays(value, 0) === value ? value : null
}

/** "วันพุธที่ 25 พฤศจิกายน พ.ศ. 2569" */
function thaiLongDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
}

/**
 * The paper queue of one day (default tomorrow): printed at the end of the day, reprinted as trucks come,
 * and the fallback when the screen is down, so unknown times are left as boxes to write in.
 */
@Component({
  selector: 'app-receiving-print-page',
  imports: [RouterLink],
  templateUrl: './receiving-print-page.component.html',
  styleUrl: './receiving-print-page.component.scss',
  host: { '(window:beforeprint)': 'stampPrintTime()' },
})
export class ReceivingPrintPageComponent {
  private readonly api = inject(ReceivingApiService)
  private readonly route = inject(ActivatedRoute)
  private readonly router = inject(Router)
  private readonly changes = inject(ChangeDetectorRef)

  private readonly reload = new Subject<void>()

  readonly view = signal<TPrintView>({ kind: 'loading' })
  readonly date = signal('')
  readonly dateLabel = computed(() => this.date() ? thaiLongDate(this.date()) : '')
  readonly printedAt = signal('')

  constructor() {
    combineLatest([this.route.queryParamMap, this.reload.pipe(startWith(undefined))]).pipe(
      map(([params]) => validDate(params.get('date')) ?? addDays(localMinute(new Date()).slice(0, 10), 1)),
      switchMap(date => this.load(date)),
      takeUntilDestroyed(),
    ).subscribe(view => this.view.set(view))
  }

  setDate(value: string) {
    if (!validDate(value)) return
    this.router.navigate([], { relativeTo: this.route, queryParams: { date: value }, queryParamsHandling: 'merge' })
  }

  refresh() {
    this.reload.next()
  }

  /** Runs for the button and for the browser's own print command; renders before the page is captured. */
  stampPrintTime() {
    this.printedAt.set(this.nowLabel())
    this.changes.detectChanges()
  }

  print() {
    window.print()
  }

  private nowLabel(): string {
    const now = localMinute(new Date())
    return `${thaiDateLabel(now)} ${now.slice(11)}`
  }

  private load(date: string): Observable<TPrintView> {
    this.date.set(date)
    this.view.set({ kind: 'loading' })
    return forkJoin([this.api.getConfig(WAREHOUSE_CODE), this.api.getBoard(WAREHOUSE_CODE, date)]).pipe(
      map(([config, board]): TPrintView => {
        this.printedAt.set(this.nowLabel())
        const rows = buildPrintRows(board)
        const coming = rows.filter(r => r.group !== 'cancelled')
        return {
          kind: 'loaded',
          warehouseName: config.settings.warehouseName,
          asOf: clockLabel(board.serverNow),
          rows,
          trucks: coming.length,
          bills: coming.reduce((sum, r) => sum + r.billCount, 0),
        }
      }),
      catchError(err => of<TPrintView>({ kind: 'error', message: apiErrorMessage(err) ?? PRINT_LOAD_FAILED })),
    )
  }
}
