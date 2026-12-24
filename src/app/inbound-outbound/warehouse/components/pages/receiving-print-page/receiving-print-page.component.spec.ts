import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, throwError } from 'rxjs';
import { ReceivingApiService } from '../../../services/receiving-api.service';
import { TReceivingBoard, TReceivingConfig, TVisit } from '../../../../shared/types/receiving.type';
import { PRINT_LOAD_FAILED, ReceivingPrintPageComponent } from './receiving-print-page.component';

const visit = (id: number, over: Partial<TVisit> = {}): TVisit => ({
  id, warehouseCode: 'BMS', visitDate: '2026-11-26', queueNo: null, source: 'BOOKED', status: 'BOOKED',
  supplierName: 'ผู้ส่ง ' + id, compCode: null, compType: null, carriesDn: true, carriesHu: false,
  billCount: 3, sizeClass: 'M', units: 1, windowId: 1, windowLabel: '10:00–12:00', punctuality: null,
  hasPriority: false, queuePosition: null, truckPlate: null, driverPhone: null, note: null,
  gateId: null, gateName: null, arrivedAt: null, calledAt: null, finishedAt: null,
  waitMinutes: null, unloadMinutes: null, cancelReason: null, orders: [],
  ...over,
})

const CONFIG = { settings: { warehouseName: 'คลังบุญมีทรัพย์' }, gates: [], windows: [] } as unknown as TReceivingConfig

const board = (over: Partial<TReceivingBoard> = {}): TReceivingBoard => ({
  warehouseCode: 'BMS', visitDate: '2026-11-26', serverNow: '2026-11-25T17:00:00',
  summary: { booked: 0, waiting: 0, unloading: 0, done: 0, cancelled: 0, isBusy: false },
  queue: [], gates: [], expected: [], done: [], cancelled: [],
  ...over,
})

describe('ReceivingPrintPageComponent', () => {
  let api: jasmine.SpyObj<ReceivingApiService>
  let harness: RouterTestingHarness

  beforeEach(() => {
    jasmine.clock().install().mockDate(new Date(2026, 10, 25, 17, 0))
    api = jasmine.createSpyObj<ReceivingApiService>('ReceivingApiService', ['getConfig', 'getBoard'])
    api.getConfig.and.returnValue(of(CONFIG))
    api.getBoard.and.returnValue(of(board({ expected: [visit(1, { billCount: 4 })] })))
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'print', component: ReceivingPrintPageComponent }]),
        { provide: ReceivingApiService, useValue: api },
      ],
    })
  })

  afterEach(() => jasmine.clock().uninstall())

  const open = async (url = '/print') => {
    harness = await RouterTestingHarness.create()
    const component = await harness.navigateByUrl(url, ReceivingPrintPageComponent)
    harness.detectChanges()
    return component
  }
  const root = () => harness.routeNativeElement as HTMLElement
  const text = () => root().textContent!.replace(/\s+/g, ' ')
  const printButton = () => root().querySelector<HTMLButtonElement>('[data-testid="print-button"]')!
  const pickDate = async (value: string) => {
    const input = root().querySelector<HTMLInputElement>('#print-date')!
    input.value = value
    input.dispatchEvent(new Event('change'))
    await harness.fixture.whenStable()
    harness.detectChanges()
  }

  it('lists tomorrow by default with the warehouse, both times and the counts', async () => {
    await open()

    expect(api.getBoard).toHaveBeenCalledOnceWith('BMS', '2026-11-26')
    expect(root().querySelector<HTMLInputElement>('#print-date')!.value).toBe('2026-11-26')
    expect(text()).toContain('คิวรับสินค้า คลังบุญมีทรัพย์')
    expect(text()).toContain('พฤศจิกายน')
    expect(text()).toContain('2569')
    expect(text()).toContain('พิมพ์เมื่อ 25/11/2569 17:00')
    expect(text()).toContain('รถ 1 คัน · บิลรวม 4 บิล')
    expect(root().querySelectorAll('[data-testid="print-row"]').length).toBe(1)
  })

  it('has a phone column, filled when known and left empty to write in otherwise', async () => {
    api.getBoard.and.returnValue(of(board({ expected: [visit(1, { driverPhone: '081-234-5678' }), visit(2)] })))
    await open()

    const headers = Array.from(root().querySelectorAll('thead tr:last-child th')).map(th => th.textContent!.trim())
    const column = headers.indexOf('เบอร์โทร')
    const cells = Array.from(root().querySelectorAll('[data-testid="print-row"]')).map(tr => tr.children[column].textContent!.trim())

    expect(cells).toEqual(['081-234-5678', ''])
  })

  it('takes the date from the URL and ignores one that is not a date', async () => {
    await open('/print?date=2026-11-24')
    expect(api.getBoard).toHaveBeenCalledWith('BMS', '2026-11-24')

    await harness.navigateByUrl('/print?date=2026-02-31')
    expect(api.getBoard.calls.mostRecent().args).toEqual(['BMS', '2026-11-26'])
  })

  it('reloads with the picked date and keeps the other query params', async () => {
    await open('/print?emplCode=4065')

    await pickDate('2026-11-25')

    expect(api.getBoard.calls.mostRecent().args).toEqual(['BMS', '2026-11-25'])
    expect(TestBed.inject(Router).url).toBe('/print?emplCode=4065&date=2026-11-25')
  })

  it('says there is nothing on an empty day', async () => {
    api.getBoard.and.returnValue(of(board()))
    await open()

    expect(root().querySelector('[data-testid="print-empty"]')!.textContent).toContain('ไม่มีรายการ')
    expect(text()).toContain('รถ 0 คัน · บิลรวม 0 บิล')
  })

  it('lists cancelled trucks under their own heading and leaves them out of the counts', async () => {
    api.getBoard.and.returnValue(of(board({ cancelled: [visit(2, { status: 'CANCELLED', cancelReason: 'เลื่อนส่ง' })] })))
    await open()

    expect(text()).toContain('เหตุผลที่ยกเลิก: เลื่อนส่ง')
    expect(root().querySelector('.receiving-print__cancelled')!.textContent).toContain('ยกเลิก')
    expect(text()).toContain('รถ 0 คัน')
  })

  for (const [error, shown] of [
    [{ error: 'ไม่พบคลัง' }, 'ไม่พบคลัง'],
    [null, PRINT_LOAD_FAILED],
  ] as const) {
    it(`shows "${shown}" and cannot print when the load fails`, async () => {
      api.getBoard.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500, error })))
      await open()

      expect(text()).toContain(shown)
      expect(printButton().disabled).toBeTrue()
    })
  }

  it('prints, stamping the time of this print', async () => {
    await open()
    const print = spyOn(window, 'print')
    jasmine.clock().mockDate(new Date(2026, 10, 26, 14, 5))

    printButton().click()
    window.dispatchEvent(new Event('beforeprint'))

    expect(print).toHaveBeenCalledTimes(1)
    expect(text()).toContain('พิมพ์เมื่อ 26/11/2569 14:05')
  })
})
