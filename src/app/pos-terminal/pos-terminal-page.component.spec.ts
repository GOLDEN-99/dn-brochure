import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { of, throwError } from 'rxjs';
import { OtherIncomeEmplAuthService } from '../other-income/shared/services/other-income-empl-auth.service';
import { ToastService } from '../service/toast/toast.service';
import { PosTerminalPageComponent } from './pos-terminal-page.component';
import { PosTerminalService } from './pos-terminal.service';
import { TPosTerminal } from './pos-terminal.types';

const terminal = (id: number, over: Partial<TPosTerminal> = {}): TPosTerminal => ({
  id, registerNumb: 'REG' + id, regiNo: id, branchCode: '191', branchName: 'สาขา ทดสอบ', terminalDigit: 2,
  posNumber: 'P' + id, offlineReceipt: false, state: 'UNCONFIRMED', validFrom: '2026-12-10T09:00:00',
  openedBy: null, confirmedBy: null, declarationRef: null, note: null, drugFrontRegiStat: '2',
  ...over,
})

describe('PosTerminalPageComponent', () => {
  let fixture: ComponentFixture<PosTerminalPageComponent>
  let component: PosTerminalPageComponent
  let service: jasmine.SpyObj<PosTerminalService>
  let toast: jasmine.SpyObj<ToastService>

  const create = async (rows: TPosTerminal[], allowed: boolean | 'error' = true) => {
    service = jasmine.createSpyObj<PosTerminalService>('PosTerminalService', ['list', 'findings', 'permission', 'confirm', 'reject'])
    service.list.and.returnValue(of(rows))
    service.findings.and.returnValue(of([]))
    service.permission.and.returnValue(allowed === 'error'
      ? throwError(() => new HttpErrorResponse({ status: 503 }))
      : of({ allowed }))
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'danger'])

    await TestBed.configureTestingModule({
      imports: [PosTerminalPageComponent],
      providers: [
        { provide: PosTerminalService, useValue: service },
        { provide: ToastService, useValue: toast },
        { provide: OtherIncomeEmplAuthService, useValue: { employee: signal({ emplCode: '4065', emplName: 'ไอที' }) } },
      ],
    }).compileComponents()

    fixture = TestBed.createComponent(PosTerminalPageComponent)
    component = fixture.componentInstance
    fixture.detectChanges()
  }

  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? ''
  const fill = (over: Partial<Record<'branchCode' | 'terminalDigit' | 'posNumber', string>> = {}) => {
    component.setDraft('branchCode', over.branchCode ?? '191')
    component.setDraft('terminalDigit', over.terminalDigit ?? '2')
    component.setDraft('posNumber', over.posNumber ?? 'P1')
  }

  it('lists UNCONFIRMED tills by default and warns when DrugFront has not approved one', async () => {
    await create([terminal(1), terminal(2, { drugFrontRegiStat: null })])

    expect(service.list).toHaveBeenCalledOnceWith({ branchCode: '', state: 'UNCONFIRMED' })
    expect(service.permission).toHaveBeenCalledOnceWith('4065')
    expect(text()).toContain('ผู้ทำรายการ: 4065 ไทย'.replace('ไทย', 'ไอที'))
    expect(text()).toContain('DrugFront ไม่มีการลงทะเบียนเครื่องนี้')
    expect(text()).toContain('อนุมัติแล้ว')
  })

  it('does not prefill the till values from the row', async () => {
    const t = terminal(1)
    await create([t])
    component.toggle(t)
    expect(component.draft()).toEqual({ branchCode: '', terminalDigit: '', posNumber: '', declarationRef: '', note: '' })
  })

  it('disables confirming, with a reason, when the employee has no permission', async () => {
    const t = terminal(1)
    await create([t], false)
    fixture.detectChanges()

    expect(component.permissionReason()).toContain('ไม่มีสิทธิ์')
    expect(component.canConfirm(t)).toBeFalse()
    expect(text()).toContain('ยืนยันเครื่องไม่ได้')
    component.toggle(t)
    fill()
    component.confirm()
    expect(service.confirm).not.toHaveBeenCalled()
  })

  it('treats a failed permission check as not allowed', async () => {
    await create([terminal(1)], 'error')
    expect(component.permission()).toBe('unknown')
    expect(component.canConfirm(terminal(1))).toBeFalse()
  })

  it('does not call the API when the form is invalid and shows the field errors', async () => {
    const t = terminal(1)
    await create([t])
    component.toggle(t)
    fill({ terminalDigit: '0' })
    component.confirm()
    fixture.detectChanges()

    expect(service.confirm).not.toHaveBeenCalled()
    expect(component.fieldErrors().terminalDigit).toContain('1-9')
  })

  it('confirms with the typed values and the signed-in employee, then refreshes the list', async () => {
    const t = terminal(1)
    await create([t])
    service.confirm.and.returnValue(of(terminal(1, { state: 'CONFIRMED' })))
    component.toggle(t)
    fill({ posNumber: 'P1' })
    component.setDraft('note', 'ยืนยันแล้ว')
    component.confirm()

    expect(service.confirm).toHaveBeenCalledOnceWith({ id: 1, branchCode: '191', terminalDigit: 2, posNumber: 'P1', note: 'ยืนยันแล้ว', emplCode: '4065' })
    expect(service.list).toHaveBeenCalledTimes(2)
    expect(component.openId()).toBeNull()
    expect(toast.success).toHaveBeenCalled()
  })

  it('shows the API message on 409 and reloads the list', async () => {
    const t = terminal(1)
    await create([t])
    service.confirm.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { message: 'POSNumber ไม่ตรงกับที่เครื่องรายงาน' } })))
    component.toggle(t)
    fill()
    component.confirm()

    expect(component.editorError()).toBe('POSNumber ไม่ตรงกับที่เครื่องรายงาน')
    expect(service.list).toHaveBeenCalledTimes(2)
    expect(component.busy()).toBeFalse()
  })

  it('on 403 shows the message and locks confirming', async () => {
    const t = terminal(1)
    await create([t])
    service.confirm.and.returnValue(throwError(() => new HttpErrorResponse({ status: 403, error: { message: 'ไม่มีสิทธิ์ posterminal' } })))
    component.toggle(t)
    fill()
    component.confirm()

    expect(component.editorError()).toBe('ไม่มีสิทธิ์ posterminal')
    expect(component.permission()).toBe('denied')
  })

  it('on 503 shows the POS-tables-not-installed message', async () => {
    const t = terminal(1)
    await create([t])
    service.confirm.and.returnValue(throwError(() => new HttpErrorResponse({ status: 503 })))
    component.toggle(t)
    fill()
    component.confirm()
    expect(component.editorError()).toContain('ยังไม่ได้ติดตั้งตาราง POS')

    service.list.and.returnValue(throwError(() => new HttpErrorResponse({ status: 503, error: { message: 'ต้องรัน POS-TERMINAL.sql ก่อน' } })))
    component.load()
    expect(component.error()).toBe('ต้องรัน POS-TERMINAL.sql ก่อน')
    expect(component.rows()).toEqual([])
  })

  it('does not reject without a reason', async () => {
    const t = terminal(1)
    await create([t])
    component.toggle(t)
    component.rejectReason.set('   ')
    component.reject()
    fixture.detectChanges()

    expect(service.reject).not.toHaveBeenCalled()
    expect(component.rejectReasonError()).toContain('เหตุผล')
    expect(text()).toContain('กรอกเหตุผลที่ปฏิเสธ')
  })

  it('rejects with the reason and the signed-in employee, then refreshes the list', async () => {
    const t = terminal(1)
    await create([t])
    service.reject.and.returnValue(of({ id: 1, rejectedAt: '2026-12-18T10:00:00', rejectedBy: '4065' }))
    component.toggle(t)
    component.rejectReason.set(' ส่งหลักเครื่องผิด ')
    component.reject()

    expect(service.reject).toHaveBeenCalledOnceWith({ id: 1, reason: 'ส่งหลักเครื่องผิด', emplCode: '4065' })
    expect(service.confirm).not.toHaveBeenCalled()
    expect(service.list).toHaveBeenCalledTimes(2)
    expect(component.openId()).toBeNull()
    expect(toast.success).toHaveBeenCalled()
  })

  it('does not reject without permission', async () => {
    const t = terminal(1)
    await create([t], false)
    component.toggle(t)
    component.rejectReason.set('ส่งหลักเครื่องผิด')
    component.reject()
    expect(service.reject).not.toHaveBeenCalled()
  })

  it('shows the API message when the row moved on (409) and reloads the list', async () => {
    const t = terminal(1)
    await create([t])
    service.reject.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { message: 'เครื่องนี้ยืนยันแล้ว ปฏิเสธไม่ได้' } })))
    component.toggle(t)
    component.rejectReason.set('ส่งหลักเครื่องผิด')
    component.reject()

    expect(component.editorError()).toBe('เครื่องนี้ยืนยันแล้ว ปฏิเสธไม่ได้')
    expect(service.list).toHaveBeenCalledTimes(2)
    expect(component.busy()).toBeFalse()
  })

  it('clears the reject reason when another till is opened', async () => {
    const a = terminal(1), b = terminal(2)
    await create([a, b])
    component.toggle(a)
    component.rejectReason.set(' ')
    component.reject()
    expect(component.rejectReasonError()).not.toBeNull()
    component.toggle(b)
    expect(component.rejectReason()).toBe('')
    expect(component.rejectReasonError()).toBeNull()
  })

  it('loads findings on first visit of the tab with the typed filters', async () => {
    await create([])
    component.findingBranch.set('191')
    component.findingKind.set('BRANCH_MISMATCH')
    component.findingFrom.set('2026-12-01')
    component.setTab('findings')

    expect(service.findings).toHaveBeenCalledOnceWith({ branchCode: '191', kind: 'BRANCH_MISMATCH', from: '2026-12-01', to: '' })

    component.findingFrom.set('2026-12-20')
    component.findingTo.set('2026-12-01')
    component.loadFindings()
    expect(service.findings).toHaveBeenCalledTimes(1)
    expect(component.findingRangeError()).not.toBeNull()
  })
})
