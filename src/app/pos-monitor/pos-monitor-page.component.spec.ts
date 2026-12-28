import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { OtherIncomeEmplAuthService } from '../other-income/shared/services/other-income-empl-auth.service';
import { PosMonitorPageComponent } from './pos-monitor-page.component';
import { PosMonitorService } from './pos-monitor.service';
import {
  TPosMonitorAppUsage, TPosMonitorBranch, TPosMonitorCheck, TPosMonitorClose, TPosMonitorLots, TPosMonitorReceipt, TPosMonitorSummary, TPosMonitorTransfer,
} from './pos-monitor.types';

const D19 = '2026-12-19T00:00:00', D20 = '2026-12-20T00:00:00'
const branch = (branchCode: string, zoneCode: string | null = '1', zoneName: string | null = 'TEAM A'): TPosMonitorBranch =>
  ({ branchCode, branchName: 'ทดสอบ', zoneCode, zoneName, startedAt: '2026-12-18T08:55:00', tills: 3 })
const check = (over: Partial<TPosMonitorCheck>): TPosMonitorCheck => ({
  key: 'APP_MIX', state: 'OK', openCount: 0, message: '', days: [{ date: D20, count: 0, total: null, state: 'OK' }], ...over,
})
const summary = (...checks: TPosMonitorCheck[]): TPosMonitorSummary =>
  ({ branchCode: '191', startedAt: null, checkedAt: '2026-12-22T10:00:00', checks })
const usage: TPosMonitorAppUsage = {
  startedAt: '2026-12-18T08:55:00',
  days: [
    { date: D19, posBills: 86, drugFrontBills: 5, drugFrontAmount: 592 },
    { date: D20, posBills: 10, drugFrontBills: 0, drugFrontAmount: 0 },
  ],
  runs: [
    { date: D19, program: 'DrugPOSApp', fromTime: '09:00', toTime: '12:00', bills: 86, amount: 1, firstBill: 'P1', lastBill: 'P2', cashCodes: [], emplCodes: [] },
    { date: D19, program: 'DrugFront', fromTime: '13:00', toTime: '13:20', bills: 5, amount: 592, firstBill: 'F1', lastBill: 'F5', cashCodes: ['11'], emplCodes: ['22', '33'] },
  ],
}
const lots: TPosMonitorLots = {
  startedAt: '2026-12-18T08:55:00', checkedAt: '2026-12-22T10:00:00', goodsOff: 2, unitsOff: 3, goodsFixable: 1, stockWithoutLot: 0,
  negativeLots: 0, ledgerMismatch: 0, fixes: [],
  goods: [
    { goodCode: 'G-REVIEW', goodName: 'ก', onhand: 5, lotSum: 4, gap: -1, drugFrontUnits: 0, plan: 'REVIEW', reason: 'ไม่มีบิล' },
    { goodCode: 'G-FIX', goodName: 'ข', onhand: 3, lotSum: 5, gap: 2, drugFrontUnits: 2, plan: 'FIX', reason: 'เท่ากัน' },
  ],
}
const transfers: TPosMonitorTransfer[] = [
  { requNumb: 'RQ65', direction: 'OUT', otherBranch: '182', otherName: 'ปลายทาง', at: '2026-12-23T11:55:00', program: 'DrugFront', status: 'OUT_NO_LOT', state: 'PROBLEM',
    goods: [{ goodCode: '11800', goodName: 'ก', qty: 2, missingLots: 2 }] },
  { requNumb: 'RQ70', direction: 'IN', otherBranch: '123', otherName: null, at: D20, program: 'DrugPOSApp', status: 'DONE', state: 'OK', goods: [] },
]
const receipts: TPosMonitorReceipt[] = [
  { docNumb: '432962', at: '2026-12-27T10:30:00', units: 9, goods: [{ goodCode: '10614', goodName: 'ก', qty: 7 }, { goodCode: '20001', goodName: 'ข', qty: 2 }] },
]
const close: TPosMonitorClose = {
  closeNumb: 'C1', closeDate: D20, closeTime: '21:00', emplCode: '11', program: 'DrugFront', cashSales: 5000, returns: 1096,
  expected: 3904, counted: 5000, difference: 1096, returnsOverCap: [{ returnNumb: 'R1', saleNumb: 'S1', amount: 1096, reRingBill: 'S2' }],
}

describe('PosMonitorPageComponent', () => {
  let fixture: ComponentFixture<PosMonitorPageComponent>
  let component: PosMonitorPageComponent
  let service: jasmine.SpyObj<PosMonitorService>

  beforeEach(async () => {
    service = jasmine.createSpyObj<PosMonitorService>('PosMonitorService', ['branches', 'summary', 'appUsage', 'lots', 'receipts', 'transfers', 'closes', 'members', 'sends'])
    service.branches.and.returnValue(of([branch('191'), branch('192')]))
    service.summary.and.returnValue(of(summary(check({}))))
    service.appUsage.and.returnValue(of(usage))
    service.lots.and.returnValue(of(lots))
    service.receipts.and.returnValue(of(receipts))
    service.transfers.and.returnValue(of(transfers))
    service.closes.and.returnValue(of([close]))
    service.members.and.returnValue(of([]))
    service.sends.and.returnValue(of({ crm: { sent: 4, pending: 0, failed: 0, rows: [] }, etax: { sent: 0, pending: 0, failed: 0, rows: [] } }))
    await TestBed.configureTestingModule({
      imports: [PosMonitorPageComponent],
      providers: [
        provideRouter([]),
        { provide: PosMonitorService, useValue: service },
        { provide: OtherIncomeEmplAuthService, useValue: { employee: signal({ emplCode: '4065', emplName: 'ไอที' }) } },
      ],
    }).compileComponents()
  })

  const create = () => {
    fixture = TestBed.createComponent(PosMonitorPageComponent)
    component = fixture.componentInstance
    fixture.detectChanges()
    fixture.detectChanges()
  }
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? ''
  const click = (label: string) => {
    const button = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find(b => b.textContent?.trim() === label)
    if (!button) throw new Error(`no button "${label}"`)
    button.click()
    fixture.detectChanges()
    fixture.detectChanges()
  }

  it('checks the first pilot branch with the signed-in employee', () => {
    create()
    expect(service.branches).toHaveBeenCalledOnceWith('4065')
    expect(service.summary).toHaveBeenCalledOnceWith(jasmine.objectContaining({ emplCode: '4065', branchCode: '191' }))
    expect(text()).toContain('ไม่มีเรื่องค้าง')
  })

  it('groups the branch picker by zone and opens the first branch shown', () => {
    service.branches.and.returnValue(of([branch('10', null, null), branch('116', '10', 'TEAM J'), branch('191', '2', 'TEAM B'), branch('192', '2', 'TEAM B')]))
    create()
    const groups = [...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLOptGroupElement>('select[aria-label="สาขา"] optgroup')]
    expect(groups.map(g => [g.label, ...[...g.querySelectorAll('option')].map(o => o.value)]))
      .toEqual([['TEAM B', '191', '192'], ['TEAM J', '116'], ['ไม่ระบุเขต', '10']])
    expect((fixture.nativeElement as HTMLElement).querySelector<HTMLSelectElement>('select[aria-label="สาขา"]')!.value).toBe('191')
    expect(text()).toContain('เขต TEAM B')
  })

  it('tells an employee with no pilot branch in their zones so', () => {
    service.branches.and.returnValue(of([]))
    create()
    expect(text()).toContain('ไม่มีสาขาที่ใช้ DrugPOS ในเขตที่คุณดูแล')
    expect(service.summary).not.toHaveBeenCalled()
  })

  it('lists an open problem with its next step and opens its tab', () => {
    service.summary.and.returnValue(of(summary(check({ state: 'PROBLEM', openCount: 5, message: 'ขายผ่าน DrugFront 5 บิล' }))))
    create()
    expect(text()).toContain('ขายผ่าน DrugFront 5 บิล')
    expect(text()).toContain('ทำต่อ:')
    click('ดูรายการ')
    expect(component.tab()).toBe('usage')
    expect(service.appUsage).toHaveBeenCalled()
  })

  it('never calls a branch clear when a check could not run', () => {
    service.summary.and.returnValue(of(summary(check({}), check({ key: 'LOT_GAP', state: 'UNKNOWN', message: 'ตรวจไม่สำเร็จ', days: [] }))))
    create()
    expect(text()).not.toContain('ไม่มีเรื่องค้าง')
    expect(text()).toContain('ตรวจไม่ได้')
  })

  it('shows the refusal instead of an empty page', () => {
    service.branches.and.returnValue(throwError(() => new HttpErrorResponse({ status: 403, error: { message: 'ไม่มีสิทธิ์ดูหน้าติดตาม POS' } })))
    create()
    expect(text()).toContain('ไม่มีสิทธิ์ดูหน้าติดตาม POS')
    expect(service.summary).not.toHaveBeenCalled()
  })

  it('does not load a range the API would refuse', () => {
    create()
    component.from.set('2026-12-20')
    component.to.set('2026-12-01')
    component.apply()
    fixture.detectChanges()
    expect(service.summary).toHaveBeenCalledTimes(1)
    expect(text()).toContain('วันที่เริ่มต้นต้องไม่เกินวันที่สิ้นสุด')
  })

  it('drops the answer for the branch that was left', () => {
    const slow = new Subject<TPosMonitorSummary>()
    service.summary.and.callFake(s => s.branchCode === '191' ? slow : of(summary(check({ state: 'WARN', message: 'ของสาขา 192' }))))
    create()
    component.selectBranch('192')
    fixture.detectChanges()
    slow.next(summary(check({ state: 'PROBLEM', message: 'ของสาขา 191' })))
    fixture.detectChanges()
    expect(text()).toContain('ของสาขา 192')
    expect(text()).not.toContain('ของสาขา 191')
  })

  it('opens program use on the last day that used DrugFront', () => {
    create()
    click('ใช้ 2 โปรแกรม')
    expect(text()).toContain('ช่วงเวลาของวันที่ 19/12/2026')
    expect(text()).toContain('13:00–13:20')
    expect(text()).toContain('22, 33')
  })

  it('filters goods by plan and offers no fix button', () => {
    create()
    click('สต๊อกกับล็อต')
    const select = (fixture.nativeElement as HTMLElement).querySelector<HTMLSelectElement>('select[aria-label="แผน"]')!
    select.value = 'FIX'
    select.dispatchEvent(new Event('change'))
    fixture.detectChanges()
    expect(text()).toContain('G-FIX')
    expect(text()).not.toContain('G-REVIEW')
    expect(text()).toContain('แสดงแผนเท่านั้น')
  })

  it('lists DrugFront receipts waiting for lots, with their goods and the next step', () => {
    service.summary.and.returnValue(of(summary(check({ key: 'RECEIPT', state: 'PROBLEM', openCount: 1, message: 'รอระบุล็อต 1 ใบ' }))))
    create()
    click('ดูรายการ')
    expect(component.tab()).toBe('receipt')
    expect(text()).toContain('432962')
    expect(text()).toContain('27/12/2026 10:30')
    expect(text()).toContain('2 รายการ 9 ชิ้น')
    expect(text()).toContain('10614')
    expect(text()).toContain('หน้ารับสินค้าของ DrugPOS')
  })

  it('says so when no receipt waits, and never when the list could not load', () => {
    service.receipts.and.returnValue(of([]))
    create()
    click('รับสินค้า')
    expect(text()).toContain('ไม่มีใบรับจาก DrugFront ที่รอระบุล็อต')
    service.receipts.and.returnValue(throwError(() => new HttpErrorResponse({ status: 503, error: { message: 'ฐานข้อมูลตอบช้า' } })))
    component.apply()
    fixture.detectChanges()
    fixture.detectChanges()
    expect(text()).toContain('ฐานข้อมูลตอบช้า')
    expect(text()).not.toContain('ไม่มีใบรับจาก DrugFront ที่รอระบุล็อต')
  })

  it('lists open transfers with the next step, and finished ones only on request', () => {
    service.summary.and.returnValue(of(summary(check({ key: 'TRANSFER', state: 'PROBLEM', openCount: 1, message: 'ใบโอนค้าง' }))))
    create()
    click('ดูรายการ')
    expect(component.tab()).toBe('transfer')
    expect(text()).toContain('RQ65')
    expect(text()).toContain('ส่งไป 182')
    expect(text()).toContain('ไม่มีล็อต 2')
    expect(text()).toContain('ให้ IT ตัดล็อตตามใบโอน')
    expect(text()).not.toContain('RQ70')
    ;(fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('#transfers-all')!.click()
    fixture.detectChanges()
    expect(text()).toContain('RQ70')
  })

  it('still opens when a newer API sends a check it does not know', () => {
    service.summary.and.returnValue(of(summary(check({}), check({ key: 'NEW' as TPosMonitorCheck['key'], state: 'PROBLEM', message: 'ใหม่' }))))
    create()
    expect(text()).toContain('ผลตรวจรายวัน')
    expect(text()).not.toContain('ใหม่')
  })

  it('explains a return above the cap, and one failing part leaves the others', () => {
    service.members.and.returnValue(throwError(() => new HttpErrorResponse({ status: 503, error: { message: 'ฐานข้อมูลตอบช้า' } })))
    create()
    click('ปิดยอดและส่งข้อมูล')
    expect(text()).toContain('+1,096.00')
    expect(text()).toContain('S2')
    expect(text()).toContain('ฐานข้อมูลตอบช้า')
    expect(text()).toContain('ส่งแล้ว 4')
  })
})
