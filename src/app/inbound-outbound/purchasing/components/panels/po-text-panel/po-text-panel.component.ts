import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { OtherIncomeEmplAuthService } from '../../../../../other-income/shared/services/other-income-empl-auth.service';
import { FIELD_MAX, lengthCounter } from '../../../../shared/libs/field-limits';
import { NO_EMPLOYEE_TEXT } from '../../../../shared/libs/po-booking.util';
import { linksIn, sendTimeLabel } from '../../../../shared/libs/po-email-send.util';
import { apiErrorMessage } from '../../../../shared/libs/receiving.util';
import { TPoEmailText, TPoTextPanel } from '../../../../shared/types/po-email.type';
import { TCompType } from '../../../../shared/types/receiving.type';
import { PoEmailApiService } from '../../../services/po-email-api.service';

const LOAD_FAILED = 'โหลดข้อความประจำไม่สำเร็จ'
const SAVE_FAILED = 'บันทึกข้อความประจำไม่สำเร็จ'

/**
 * The standing text of HU or DN: what every PO e-mail of that company carries under the booking link.
 * The legacy app's default is shown as a starting point only; it is never written back.
 */
@Component({
  selector: 'app-po-text-panel',
  templateUrl: './po-text-panel.component.html',
  styleUrl: './po-text-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class PoTextPanelComponent implements OnInit {
  private readonly api = inject(PoEmailApiService)
  private readonly auth = inject(OtherIncomeEmplAuthService)

  readonly initialCompType = input<TCompType>('HU')
  readonly closed = output<void>()

  readonly compTypes: TCompType[] = ['HU', 'DN']
  readonly fieldMax = FIELD_MAX
  readonly counter = lengthCounter
  readonly timeLabel = sendTimeLabel

  readonly compType = signal<TCompType>('HU')
  readonly panel = signal<TPoTextPanel>({ kind: 'loading' })
  readonly draft = signal('')

  readonly links = computed(() => linksIn(this.draft()))
  readonly dirty = computed(() => {
    const p = this.panel()
    return p.kind === 'ready' && this.draft() !== (p.saved.text ?? '')
  })

  ngOnInit() {
    this.pick(this.initialCompType())
  }

  /** Another company drops an unsaved draft: the editor holds one company at a time. */
  pick(compType: TCompType) {
    this.compType.set(compType)
    this.panel.set({ kind: 'loading' })
    this.api.getText(compType).subscribe({
      next: saved => this.enter(saved, false),
      error: (err: HttpErrorResponse) => {
        if (this.compType() === compType) this.panel.set({ kind: 'error', message: apiErrorMessage(err) ?? LOAD_FAILED })
      },
    })
  }

  private enter(saved: TPoEmailText, justSaved: boolean) {
    if (saved.compType !== this.compType()) return
    this.panel.set({ kind: 'ready', saved, error: null, justSaved })
    this.draft.set(saved.text ?? '')
  }

  useLegacy() {
    const p = this.panel()
    if (p.kind === 'ready' && p.saved.legacyText) this.draft.set(p.saved.legacyText)
  }

  setDraft(value: string) {
    this.draft.set(value)
    this.panel.update(p => p.kind === 'ready' ? { ...p, justSaved: false } : p)
  }

  save() {
    const p = this.panel()
    if (p.kind !== 'ready') return
    const updatedBy = this.auth.employee()?.emplCode
    if (!updatedBy) return this.panel.set({ ...p, error: NO_EMPLOYEE_TEXT, justSaved: false })
    this.panel.set({ kind: 'saving', saved: p.saved })
    this.api.saveText(p.saved.compType, this.draft(), updatedBy).subscribe({
      next: saved => this.enter(saved, true),
      error: (err: HttpErrorResponse) =>
        this.panel.set({ kind: 'ready', saved: p.saved, error: apiErrorMessage(err) ?? SAVE_FAILED, justSaved: false }),
    })
  }
}
