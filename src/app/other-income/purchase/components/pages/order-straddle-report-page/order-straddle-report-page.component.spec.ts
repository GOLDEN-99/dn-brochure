import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, throwError } from 'rxjs';
import { OrderStraddleReportPageComponent } from './order-straddle-report-page.component';
import { ApiService } from '../../../../../shared/services/api.service';
import { environment } from '../../../../../../environments/environment';
import { TOrderStraddleContract } from '../../../../shared/types/other-income.type';

const URL = `${environment.oi}/v2/report/order-straddle`
const PAGE = '/v2/other-income/purchase/report/order-straddle'

const contracts: TOrderStraddleContract[] = [
  {
    contractId: 4,
    compCode: '1234',
    compName: 'Some Supplier',
    compType: 'HU',
    contractLabelId: 3,
    contractLabelName: 'DC',
    settlementPeriod: 3,
    startDate: '2026-01-01',
    endDate: '2026-12-31',
    totalAmount: 450000,
    crossesSettlementAmount: 300000,
    crossesContractEndAmount: 0,
    openPeriodAmount: 150000,
    crossedSettlements: [
      { settlementId: 12, periodName: 'Q1-2026', endDate: '2026-03-31', straddleAmount: 300000, manualCorrectionOrderAmount: 0, lagCorrectionOrderAmount: 0 },
    ],
    receipts: [
      { receNumb: 'R2600123', orderNumb: 'PO2600045', billNumb: 'INV-889', billDate: '2026-03-30', receDate: '2026-04-02', amount: 300000, status: 'CrossesSettlement', settlementId: 12 },
      { receNumb: 'R2600200', orderNumb: 'PO2600050', billNumb: null, billDate: '2026-05-30', receDate: '2026-06-02', amount: 150000, status: 'OpenPeriod', settlementId: null },
    ],
  },
  {
    contractId: 9,
    compCode: '5678',
    compName: null,
    compType: 'DN',
    contractLabelId: 4,
    contractLabelName: 'Rebate',
    settlementPeriod: 1,
    startDate: '2026-02-01',
    endDate: '2026-06-30',
    totalAmount: 1000,
    crossesSettlementAmount: 0,
    crossesContractEndAmount: 1000,
    openPeriodAmount: 0,
    crossedSettlements: [],
    receipts: [
      { receNumb: 'R2600300', orderNumb: 'PO2600060', billNumb: 'INV-1', billDate: '2026-06-29', receDate: '2026-07-01', amount: 1000, status: 'CrossesContractEnd', settlementId: null },
    ],
  },
]

describe('OrderStraddleReportPageComponent', () => {
  let apiSpy: jasmine.SpyObj<ApiService>;
  let harness: RouterTestingHarness;

  const el = () => harness.routeNativeElement as HTMLElement
  const contractRows = () => Array.from(el().querySelectorAll('[data-row="contract"]'))
  const text = (n: Element) => n.textContent!.replace(/\s+/g, ' ').trim()

  const open = async (query = '') => {
    harness = await RouterTestingHarness.create()
    await harness.navigateByUrl(PAGE + query, OrderStraddleReportPageComponent)
    harness.detectChanges()
  }

  beforeEach(() => {
    apiSpy = jasmine.createSpyObj('ApiService', ['get'])
    apiSpy.get.and.returnValue(of(contracts) as any)
    TestBed.configureTestingModule({
      providers: [
        { provide: ApiService, useValue: apiSpy },
        provideRouter([
          { path: 'v2/other-income/purchase/report/order-straddle', component: OrderStraddleReportPageComponent },
          { path: 'v2/other-income/purchase/order/:id', children: [] },
        ]),
      ],
    })
  })

  it('requests the report with the query params and omits compType when "all"', async () => {
    await open('?billDateFrom=2026-01-01&billDateTo=2026-06-30&compCode=%201234%20')

    const [url, options] = apiSpy.get.calls.mostRecent().args as [string, { params: Record<string, unknown> }]
    expect(url).toBe(URL)
    expect(options.params).toEqual({ billDateFrom: '2026-01-01', billDateTo: '2026-06-30', compCode: '1234' })
    expect('compType' in options.params).toBeFalse()
  })

  it('sends compType when DN or HU is chosen', async () => {
    await open('?billDateFrom=2026-01-01&billDateTo=2026-06-30&compType=HU')

    const [, options] = apiSpy.get.calls.mostRecent().args as [string, { params: Record<string, unknown> }]
    expect(options.params['compType']).toBe('HU')
  })

  it('renders one row per contract with its totals and a summary', async () => {
    await open()

    expect(contractRows().length).toBe(2)
    expect(text(contractRows()[0])).toContain('Some Supplier')
    expect(text(contractRows()[0])).toContain('300,000.00')
    expect(text(contractRows()[1])).toContain('-')
    expect(text(el().querySelector('[data-test="summary"]')!)).toContain('2 สัญญา')
    expect(text(el().querySelector('[data-test="summary"]')!)).toContain('451,000.00')
  })

  it('links the contract id to the purchase contract detail page', async () => {
    await open()

    const link = contractRows()[0].querySelector('a') as HTMLAnchorElement
    expect(link.getAttribute('href')).toBe('/v2/other-income/purchase/order/4')
  })

  it('expands a contract to show its receipts with Thai status labels and collapses it again', async () => {
    await open()
    expect(el().querySelector('[data-row="detail"]')).toBeNull()

    ;(contractRows()[0].querySelector('[data-test="toggle"]') as HTMLButtonElement).click()
    harness.detectChanges()

    const detail = el().querySelector('[data-row="detail"]')!
    expect(text(detail.querySelector('[data-table="settlements"]')!)).toContain('Q1-2026')
    const receipts = Array.from(detail.querySelectorAll('[data-table="receipts"] tbody tr')).map(text)
    expect(receipts.length).toBe(2)
    expect(receipts[0]).toContain('R2600123')
    expect(receipts[0]).toContain('รับหลังปิดงวด')
    expect(receipts[1]).toContain('งวดยังไม่ปิด')

    ;(contractRows()[0].querySelector('[data-test="toggle"]') as HTMLButtonElement).click()
    harness.detectChanges()
    expect(el().querySelector('[data-row="detail"]')).toBeNull()
  })

  it('omits the settlements table for a contract that crossed none', async () => {
    await open()

    ;(contractRows()[1].querySelector('[data-test="toggle"]') as HTMLButtonElement).click()
    harness.detectChanges()

    const detail = el().querySelector('[data-row="detail"]')!
    expect(detail.querySelector('[data-table="settlements"]')).toBeNull()
    expect(text(detail)).toContain('รับหลังสัญญาสิ้นสุด')
  })

  it("shows the API's error string when the request is rejected", async () => {
    apiSpy.get.and.returnValue(throwError(() => ({ status: 400, error: { error: 'billDateFrom and billDateTo are required' } })))
    await open()

    expect(text(el().querySelector('[data-test="error"]')!)).toBe('billDateFrom and billDateTo are required')
    expect(contractRows().length).toBe(0)
  })

  it('falls back to the generic message when the error has no body string', async () => {
    apiSpy.get.and.returnValue(throwError(() => ({ status: 500 })))
    await open()

    expect(text(el().querySelector('[data-test="error"]')!)).toBe('โหลดข้อมูลไม่สำเร็จ')
  })
})
