import { Component, computed, effect, ElementRef, inject, signal, viewChild } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { OtherIncomeEmplAuthService } from '../other-income/shared/services/other-income-empl-auth.service';
import { ToastService } from '../service/toast/toast.service';
import { BranchPharmacistService } from './branch-pharmacist.service';
import { PHARMACIST_GROUP_LABEL, PHARMACIST_LICENCE_NO_LENGTH, TPharmacistCandidate, TPharmacistFilter } from './branch-pharmacist.types';
import {
  apiErrorMessage, filterPharmacists, isPharmacistLicenceNo, pageOf, pharmacistLicenceDigits, summarizePharmacists,
} from './branch-pharmacist.util';

type TBusy = 'save' | 'clear' | null

/**
 * Each pharmacist's own professional licence (ภ.), printed on the drug label at the POS. It belongs to the
 * person, not the branch, so it is set here and not on the branch page. One row is edited at a time,
 * inline. ~1,200 rows are rendered a page at a time.
 */
@Component({
  selector: 'app-pharmacist-licence-page',
  imports: [DatePipe, RouterLink],
  templateUrl: './pharmacist-licence-page.component.html',
})
export class PharmacistLicencePageComponent {
  private readonly service = inject(BranchPharmacistService)
  private readonly auth = inject(OtherIncomeEmplAuthService)
  private readonly toast = inject(ToastService)

  readonly licenceLength = PHARMACIST_LICENCE_NO_LENGTH
  readonly groupLabel = PHARMACIST_GROUP_LABEL
  readonly employee = this.auth.employee

  readonly loading = signal(true)
  readonly error = signal('')
  readonly rows = signal<TPharmacistCandidate[]>([])
  readonly keyword = signal('')
  readonly filter = signal<TPharmacistFilter>('all')
  readonly pageIndex = signal(0)

  readonly summary = computed(() => summarizePharmacists(this.rows()))
  readonly filtered = computed(() => filterPharmacists(this.rows(), this.keyword(), this.filter()))
  readonly paged = computed(() => pageOf(this.filtered(), this.pageIndex()))

  // ── inline editor (one row at a time) ──
  readonly editingCode = signal<string | null>(null)
  readonly draft = signal('')
  readonly busy = signal<TBusy>(null)
  readonly rowError = signal('')
  /** Clear is two clicks: the first arms it for this pharmacist, the second sends it. */
  readonly clearArmedCode = signal<string | null>(null)

  /** Five digits typed so far, and different from what is saved: the only state บันทึก accepts. */
  readonly changed = computed(() => {
    const draft = this.draft()
    const row = this.rows().find(r => r.emplCode === this.editingCode())
    return isPharmacistLicenceNo(draft) && draft !== (row?.licenceNo ?? '')
  })
  /** Started but not five digits yet: the hint under the box turns red. */
  readonly draftIncomplete = computed(() => this.draft().length > 0 && !isPharmacistLicenceNo(this.draft()))

  /** Only one row is in edit mode, so at most one input exists. */
  private readonly licenceInput = viewChild<ElementRef<HTMLInputElement>>('licenceInput')

  constructor() {
    this.load()
    // แก้ไข puts the caret in the box, so typing and Enter work without a second click.
    effect(() => {
      const input = this.licenceInput()?.nativeElement
      input?.focus()
      input?.select()
    })
  }

  /** Always bypasses the service cache: the button is the way to see other people's edits. */
  load() {
    this.loading.set(true)
    this.error.set('')
    this.service.getCandidates(true)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: rows => this.rows.set(rows),
        error: err => this.error.set(apiErrorMessage(err) ?? 'โหลดรายชื่อเภสัชกรไม่สำเร็จ'),
      })
  }

  setFilter(filter: TPharmacistFilter) {
    this.filter.set(filter)
    this.pageIndex.set(0)
  }

  setKeyword(keyword: string) {
    this.keyword.set(keyword)
    this.pageIndex.set(0)
  }

  goTo(page: number) {
    this.pageIndex.set(page)
  }

  edit(row: TPharmacistCandidate) {
    this.editingCode.set(row.emplCode)
    this.draft.set(row.licenceNo ?? '')
    this.rowError.set('')
    this.clearArmedCode.set(null)
  }

  /** Keeps ASCII digits only, at most five, and writes the cleaned text back so the box shows it. */
  typeDraft(input: HTMLInputElement) {
    const digits = pharmacistLicenceDigits(input.value)
    if (input.value !== digits) input.value = digits
    this.draft.set(digits)
  }

  cancel() {
    if (this.busy()) return
    this.editingCode.set(null)
    this.rowError.set('')
  }

  save() {
    const code = this.editingCode()
    const emplCode = this.employee()?.emplCode
    if (!code || !emplCode || !this.changed() || this.busy()) return
    this.run('save', code, this.service.setPharmacistLicence(code, this.draft(), emplCode),
      'บันทึกเลขที่ใบอนุญาตแล้ว', 'บันทึกเลขที่ใบอนุญาตไม่สำเร็จ')
  }

  clear(row: TPharmacistCandidate) {
    const emplCode = this.employee()?.emplCode
    if (!emplCode || !row.licenceNo || this.busy()) return
    if (this.clearArmedCode() !== row.emplCode) {
      this.clearArmedCode.set(row.emplCode)
      this.editingCode.set(null)
      this.rowError.set('')
      return
    }
    this.run('clear', row.emplCode, this.service.clearPharmacistLicence(row.emplCode, emplCode),
      'ล้างเลขที่ใบอนุญาตแล้ว', 'ล้างเลขที่ใบอนุญาตไม่สำเร็จ')
  }

  private run(kind: Exclude<TBusy, null>, code: string, request: ReturnType<BranchPharmacistService['setPharmacistLicence']>,
              done: string, failed: string) {
    this.busy.set(kind)
    this.rowError.set('')
    request.pipe(finalize(() => this.busy.set(null))).subscribe({
      next: row => {
        this.rows.update(rows => rows.map(r => r.emplCode === row.emplCode ? row : r))
        this.editingCode.set(null)
        this.clearArmedCode.set(null)
        this.toast.success(done)
      },
      error: err => {
        // Keep the row where the error is shown: re-open it for a failed save, keep it armed for a failed clear.
        if (kind === 'save') this.editingCode.set(code)
        this.rowError.set(apiErrorMessage(err) ?? failed)
        this.toast.danger(failed)
      },
    })
  }
}
