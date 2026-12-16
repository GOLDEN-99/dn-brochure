import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { of, throwError } from 'rxjs';
import { OtherIncomeEmplAuthService } from '../other-income/shared/services/other-income-empl-auth.service';
import { ToastService } from '../service/toast/toast.service';
import { PosCardInfoPageComponent } from './pos-card-info-page.component';
import { PosCardInfoService } from './pos-card-info.service';
import { TPosCardInfo, TPosCardInfoLog } from './pos-card-info.types';

const card = (cardCode: string, over: Partial<TPosCardInfo> = {}): TPosCardInfo => ({
  cardCode, cardName: 'บัตร ' + cardCode, showCard: '1', cardType: 'CD', cardOrder: 1, showOffline: '1',
  reqRefNumb: '0', sapCode: 20, perCreditCharge: 0, settleMode: 'CASH', custTypeCount: 2, ...over,
})
const logRow = (id: number): TPosCardInfoLog => ({
  id, cardCode: '1', oldSettleMode: null, newSettleMode: 'CASH', emplCode: '4065', emplName: 'ไอที', changedAt: '2026-12-16T09:00:00',
})

describe('PosCardInfoPageComponent', () => {
  let fixture: ComponentFixture<PosCardInfoPageComponent>
  let service: jasmine.SpyObj<PosCardInfoService>
  let toast: jasmine.SpyObj<ToastService>

  const create = async (rows: TPosCardInfo[]) => {
    service = jasmine.createSpyObj<PosCardInfoService>('PosCardInfoService', ['list', 'log', 'setSettleMode'])
    service.list.and.returnValue(of(rows))
    service.log.and.returnValue(of([logRow(1)]))
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'danger'])
    await TestBed.configureTestingModule({
      imports: [PosCardInfoPageComponent],
      providers: [
        { provide: PosCardInfoService, useValue: service },
        { provide: ToastService, useValue: toast },
        { provide: OtherIncomeEmplAuthService, useValue: { employee: signal({ emplCode: '4065', emplName: 'ไอที' }) } },
      ],
    }).compileComponents()
    fixture = TestBed.createComponent(PosCardInfoPageComponent)
    fixture.detectChanges()
  }

  const el = () => fixture.nativeElement as HTMLElement
  const text = () => el().textContent ?? ''
  const bodyCodes = () => Array.from(el().querySelectorAll('tbody tr td:first-child')).map(td => td.textContent?.trim())
  const typeInto = (selector: string, value: string, event = 'input') => {
    const input = el().querySelector<HTMLInputElement | HTMLSelectElement>(selector)!
    input.value = value
    input.dispatchEvent(new Event(event))
    fixture.detectChanges()
  }
  const openRow = (code: string) => {
    const tr = Array.from(el().querySelectorAll('tbody tr')).find(r => !r.classList.contains('pos-card-info__editor') && r.querySelector('td')?.textContent?.trim() === code)!
    tr.querySelector('button')!.click()
    fixture.detectChanges()
  }
  const saveButton = () => Array.from(el().querySelectorAll<HTMLButtonElement>('.pos-card-info__editor button')).find(b => /บันทึก/.test(b.textContent ?? ''))!

  it('lists every tender with its mode badge, and "not set" as a warning', async () => {
    await create([card('0'), card('7', { settleMode: null }), card('9', { settleMode: 'NOCHG' })])
    expect(bodyCodes()).toEqual(['0', '7', '9'])
    expect(text()).toContain('เงินสด')
    expect(text()).toContain('ยังไม่กำหนด')
    expect(el().querySelector('tbody .badge.text-bg-warning')?.textContent).toContain('ยังไม่กำหนด')
  })

  it('filters by keyword and by mode', async () => {
    await create([card('0'), card('1', { cardName: 'Visa', settleMode: 'INTEG' }), card('7', { settleMode: null })])
    typeInto('input[type=search]', 'visa')
    expect(bodyCodes()).toEqual(['1'])
    typeInto('input[type=search]', '')
    typeInto('select[aria-label="กรองด้วยวิธีรับชำระ"]', 'UNSET', 'change')
    expect(bodyCodes()).toEqual(['7'])
  })

  it('shows an empty state and a load error', async () => {
    await create([])
    expect(text()).toContain('ไม่พบรายการ')
    service.list.and.returnValue(throwError(() => new HttpErrorResponse({ status: 503, error: { message: 'ยังไม่ได้ติดตั้งตาราง' } })))
    fixture.componentInstance.load()
    fixture.detectChanges()
    expect(el().querySelector('.alert-danger')?.textContent).toContain('ยังไม่ได้ติดตั้งตาราง')
  })

  it('opens one editor at a time with the row history, Save disabled until the mode differs', async () => {
    await create([card('0'), card('1', { settleMode: 'INTEG' })])
    openRow('0')
    expect(service.log).toHaveBeenCalledOnceWith('0')
    expect(el().querySelectorAll('.pos-card-info__editor').length).toBe(1)
    expect(text()).toContain('ประวัติการแก้ไข')
    expect(saveButton().disabled).toBeTrue()

    typeInto('select[aria-label="วิธีรับชำระ"]', 'MANUAL', 'change')
    expect(saveButton().disabled).toBeFalse()
    typeInto('select[aria-label="วิธีรับชำระ"]', 'CASH', 'change')
    expect(saveButton().disabled).toBeTrue()

    openRow('1')
    expect(el().querySelectorAll('.pos-card-info__editor').length).toBe(1)
    expect(service.log).toHaveBeenCalledWith('1')
  })

  it('warns that the till refuses an INTEG tender no provider claims', async () => {
    await create([card('0')])
    openRow('0')
    expect(el().querySelector('.alert-warning')).toBeNull()
    typeInto('select[aria-label="วิธีรับชำระ"]', 'INTEG', 'change')
    expect(el().querySelector('.alert-warning')?.textContent).toContain('ปฏิเสธ')
  })

  it('does not warn on a tender that is already INTEG, and says why Save is off', async () => {
    await create([card('25', { settleMode: 'INTEG' })])
    openRow('25')
    expect(el().querySelector('.alert-warning')).toBeNull()
    expect(text()).toContain('เลือกวิธีรับชำระที่ต่างจากปัจจุบันก่อน')

    typeInto('select[aria-label="วิธีรับชำระ"]', 'MANUAL', 'change')
    expect(text()).not.toContain('เลือกวิธีรับชำระที่ต่างจากปัจจุบันก่อน')
    typeInto('select[aria-label="วิธีรับชำระ"]', 'INTEG', 'change')
    expect(el().querySelector('.alert-warning')).toBeNull()
  })

  it('needs two clicks to save, sends one PUT with the opened employee, swaps the row and reloads history', async () => {
    await create([card('0')])
    service.setSettleMode.and.returnValue(of(card('0', { settleMode: 'MANUAL' })))
    openRow('0')
    typeInto('select[aria-label="วิธีรับชำระ"]', 'MANUAL', 'change')

    saveButton().click()
    fixture.detectChanges()
    expect(service.setSettleMode).not.toHaveBeenCalled()
    expect(saveButton().textContent).toContain('ยืนยันบันทึก')

    saveButton().click()
    fixture.detectChanges()
    expect(service.setSettleMode).toHaveBeenCalledOnceWith({ cardCode: '0', settleMode: 'MANUAL', emplCode: '4065' })
    expect(service.log).toHaveBeenCalledTimes(2)
    expect(toast.success).toHaveBeenCalled()
    expect(el().querySelector('tbody tr .badge')?.textContent).toContain('คีย์มือ')
    expect(saveButton().disabled).toBeTrue()
  })

  it('changing the choice after arming disarms the save', async () => {
    await create([card('0')])
    openRow('0')
    typeInto('select[aria-label="วิธีรับชำระ"]', 'MANUAL', 'change')
    saveButton().click()
    fixture.detectChanges()
    typeInto('select[aria-label="วิธีรับชำระ"]', 'NOCHG', 'change')
    expect(saveButton().textContent).not.toContain('ยืนยันบันทึก')
    expect(service.setSettleMode).not.toHaveBeenCalled()
  })

  it('shows the API error text in the editor and keeps the row unchanged', async () => {
    await create([card('0')])
    service.setSettleMode.and.returnValue(throwError(() => new HttpErrorResponse({ status: 403, error: { message: 'พนักงานไม่อยู่ในสถานะใช้งาน' } })))
    openRow('0')
    typeInto('select[aria-label="วิธีรับชำระ"]', 'MANUAL', 'change')
    saveButton().click()
    saveButton().click()
    fixture.detectChanges()

    expect(el().querySelector('.pos-card-info__editor .alert-danger')?.textContent).toContain('พนักงานไม่อยู่ในสถานะใช้งาน')
    expect(toast.danger).toHaveBeenCalled()
    expect(el().querySelector('tbody tr .badge')?.textContent).toContain('เงินสด')
  })
})
