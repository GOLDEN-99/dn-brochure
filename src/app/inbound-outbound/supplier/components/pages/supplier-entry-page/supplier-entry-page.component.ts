import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { finalize } from 'rxjs';
import { SupplierBookingApiService } from '../../../services/supplier-booking-api.service';
import { apiErrorMessage } from '../../../../shared/libs/receiving.util';
import { COMP_LABEL, parseBaht, SESSION_NOT_FOUND_TEXT } from '../../../../shared/libs/supplier-booking.util';
import { FIELD_MAX } from '../../../../shared/libs/field-limits';
import { TCompType } from '../../../../shared/types/receiving.type';

export const SUPPLIER_BOOKING_PATH = '/inbound-outbound/supplier/booking'

/**
 * Supplier fallback when there is no e-mail link: company + PO number + PO total (whole baht)
 * proves the supplier holds the PO. Mobile first, no employee chrome.
 */
@Component({
  selector: 'app-supplier-entry-page',
  templateUrl: './supplier-entry-page.component.html',
  styleUrl: './supplier-entry-page.component.scss',
})
export class SupplierEntryPageComponent {
  private readonly api = inject(SupplierBookingApiService)
  private readonly router = inject(Router)

  readonly companies: TCompType[] = ['HU', 'DN']
  readonly compLabel = COMP_LABEL
  readonly fieldMax = FIELD_MAX

  readonly compType = signal<TCompType | null>(null)
  readonly orderNumb = signal('')
  readonly total = signal('')
  readonly submitting = signal(false)
  readonly error = signal('')

  submit() {
    const compType = this.compType()
    const orderNumb = this.orderNumb().trim()
    const totalAmount = parseBaht(this.total())
    if (!compType) return this.error.set('เลือกบริษัทที่ออกใบสั่งซื้อ')
    if (!orderNumb) return this.error.set('กรอกเลขที่ใบสั่งซื้อ')
    if (totalAmount === null) return this.error.set('กรอกยอดรวมของใบสั่งซื้อเป็นตัวเลข')

    this.error.set('')
    this.submitting.set(true)
    this.api.createSession({ compType, orderNumb, totalAmount })
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: res => void this.router.navigate([SUPPLIER_BOOKING_PATH], { queryParams: { t: res.token } }),
        error: (err: HttpErrorResponse) => this.error.set(this.messageFor(err)),
      })
  }

  private messageFor(err: HttpErrorResponse): string {
    if (err.status === 404) return SESSION_NOT_FOUND_TEXT
    if (err.status === 429) return apiErrorMessage(err) ?? 'ลองหลายครั้งเกินไป กรุณารอสักครู่แล้วลองใหม่'
    if (err.status === 400) return apiErrorMessage(err) ?? 'ข้อมูลไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง'
    return 'ระบบจองคิวยังไม่พร้อมให้บริการ กรุณาลองใหม่ภายหลัง'
  }
}
