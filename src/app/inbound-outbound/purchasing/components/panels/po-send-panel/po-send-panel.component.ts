import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { OtherIncomeEmplAuthService } from '../../../../../other-income/shared/services/other-income-empl-auth.service';
import { FIELD_MAX, lengthCounter } from '../../../../shared/libs/field-limits';
import {
  buildSendReq,
  lastSendLabel,
  panelForSendError,
  sendTimeLabel,
} from '../../../../shared/libs/po-email-send.util';
import { TPoEmailRow, TPoEmailSendConfig, TPoEmailSendRes, TPoSendPanel } from '../../../../shared/types/po-email.type';
import { PoEmailApiService } from '../../../services/po-email-api.service';

/**
 * E-mails one PO to its supplier, opened under its row on the PO list: the PDF and the booking link are
 * added by the server; staff add an optional note. One `panel` signal says which of form / sending / sent /
 * stuck is on screen; the note and the tester address sit beside it so a refusal leaves them filled.
 */
@Component({
  selector: 'app-po-send-panel',
  templateUrl: './po-send-panel.component.html',
  styleUrl: './po-send-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class PoSendPanelComponent {
  private readonly api = inject(PoEmailApiService)
  private readonly auth = inject(OtherIncomeEmplAuthService)

  readonly po = input.required<TPoEmailRow>()
  /** null while the server's setting is unknown: the server still decides. */
  readonly config = input<TPoEmailSendConfig | null>(null)
  readonly sent = output<{ res: TPoEmailSendRes, sentBy: string }>()
  readonly closed = output<void>()

  readonly fieldMax = FIELD_MAX
  readonly counter = lengthCounter
  readonly lastSendLabel = lastSendLabel
  readonly timeLabel = sendTimeLabel

  readonly panel = signal<TPoSendPanel>({ kind: 'form', error: null, offerResend: false })
  readonly note = signal('')
  readonly to = signal('')

  /** `resend` is the confirmation after "just sent"; the first press never sets it. */
  send(resend = false) {
    if (this.panel().kind !== 'form') return
    const po = this.po()
    const built = buildSendReq({ note: this.note(), to: this.to() }, this.config()?.mode ?? null, this.auth.employee()?.emplCode, resend)
    if (!built.ok) return this.panel.set({ kind: 'form', error: built.message, offerResend: false })

    this.panel.set({ kind: 'sending' })
    this.api.send(po.compType, po.orderNumb, built.req).subscribe({
      next: res => {
        this.panel.set({ kind: 'sent', res })
        this.sent.emit({ res, sentBy: built.req.sentBy })
      },
      error: (err: HttpErrorResponse) => this.panel.set(panelForSendError(err)),
    })
  }
}
