import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, throwError } from 'rxjs';
import { ApiService } from '../../../../../shared/services/api.service';
import { environment } from '../../../../../../environments/environment';
import { TPoEmailRow } from '../../../../shared/types/po-email.type';
import { PoEmailListPageComponent } from './po-email-list-page.component';

const URL = `${environment.oi}/inbound-outbound/po-emails`
const PAGE = '/inbound-outbound/purchasing/po-emails'

const row = (over: Partial<TPoEmailRow> = {}): TPoEmailRow => ({
  compType: 'HU', orderNumb: 'PO2600001', orderDate: '2026-12-01', compCode: 'S01', compName: 'ซัพ หนึ่ง',
  recipients: ['a@x.com', 'b@x.com'], badRecipients: [], orderStat: '1', approval: 'ready', allTotal: 1234.5,
  emailSent: false, booked: false,
  ...over,
})

describe('PoEmailListPageComponent', () => {
  let apiSpy: jasmine.SpyObj<ApiService>
  let harness: RouterTestingHarness

  const el = () => harness.routeNativeElement as HTMLElement
  const rows = () => Array.from(el().querySelectorAll('[data-row="po"]'))
  const text = (n: Element) => n.textContent!.replace(/\s+/g, ' ').trim()

  const open = async (query = '') => {
    harness = await RouterTestingHarness.create()
    await harness.navigateByUrl(PAGE + query, PoEmailListPageComponent)
    harness.detectChanges()
  }

  beforeEach(() => {
    apiSpy = jasmine.createSpyObj('ApiService', ['get'])
    apiSpy.get.and.returnValue(of([
      row(),
      row({ compType: 'DN', orderNumb: 'DN2600002', recipients: ['c@y.com'], badRecipients: ['not-mail'], approval: 'waitApprove', orderStat: '2', allTotal: null, emailSent: null, booked: true }),
    ]) as any)
    TestBed.configureTestingModule({
      providers: [
        { provide: ApiService, useValue: apiSpy },
        provideRouter([{ path: 'inbound-outbound/purchasing/po-emails', component: PoEmailListPageComponent }]),
      ],
    })
  })

  it('loads the list and shows every recipient, the flags and the row count', async () => {
    await open()

    expect(rows().length).toBe(2)
    expect(text(rows()[0])).toContain('a@x.com')
    expect(text(rows()[0])).toContain('b@x.com')
    expect(text(rows()[0])).toContain('ยังไม่ส่ง')
    expect(text(rows()[1])).toContain('c@y.com')
    expect(text(rows()[1])).toContain('not-mail')
    expect(rows()[1].querySelector('[data-test="bad-recipient"]')).not.toBeNull()
    expect(rows()[1].querySelector('[data-test="waiting"]')!.textContent).toContain('รออนุมัติ')
    expect(rows()[0].querySelector('[data-test="waiting"]')).toBeNull()
    expect(text(rows()[1])).toContain('รับบางส่วน')
    expect(text(rows()[1])).toContain('ไม่ได้บันทึก (DN)')
    expect(text(el().querySelector('[data-test="count"]')!)).toBe('2 รายการ')
    expect(el().querySelector('button:not(.bi-calendar3)')).toBeNull()
  })

  it('sends the default filter to the API when the URL has none', async () => {
    await open()

    const [url, opt] = apiSpy.get.calls.mostRecent().args as [string, { params: Record<string, string> }]
    expect(url).toBe(URL)
    expect(Object.keys(opt.params).sort()).toEqual(['from', 'state', 'to'])
    expect(opt.params['state']).toBe('unsent')
  })

  it('sends the filters from the URL query to the API', async () => {
    await open('?compType=DN&from=2026-12-01&to=2026-12-10&compCode=S77&state=all&emplCode=4065')

    expect(apiSpy.get).toHaveBeenCalledWith(URL, {
      params: { compType: 'DN', from: '2026-12-01', to: '2026-12-10', compCode: 'S77', state: 'all' },
    })
  })

  it('writes a changed filter to the URL, keeps emplCode, and reloads', async () => {
    await open('?emplCode=4065')
    const select = el().querySelector('select[name="state"]') as HTMLSelectElement
    select.value = 'sent'
    select.dispatchEvent(new Event('change'))
    await harness.fixture.whenStable()

    const router = TestBed.inject(Router)
    expect(router.parseUrl(router.url).queryParams['emplCode']).toBe('4065')
    expect(router.parseUrl(router.url).queryParams['state']).toBe('sent')
    expect(apiSpy.get.calls.mostRecent().args[1]).toEqual(jasmine.objectContaining({
      params: jasmine.objectContaining({ state: 'sent' }),
    }))
  })

  it('shows the API error text on a 400', async () => {
    apiSpy.get.and.returnValue(throwError(() => new HttpErrorResponse({ status: 400, error: { error: 'range is over 180 days' } })))
    await open()

    expect(text(el().querySelector('[data-test="error"]')!)).toBe('range is over 180 days')
    expect(rows().length).toBe(0)
  })

  it('shows a generic text when the failure has no { error } body', async () => {
    apiSpy.get.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500, error: 'boom' })))
    await open()

    expect(text(el().querySelector('[data-test="error"]')!)).toBe('โหลดรายการใบสั่งซื้อไม่สำเร็จ')
  })

  it('shows an empty-state row when nothing matches', async () => {
    apiSpy.get.and.returnValue(of([]) as any)
    await open()

    expect(text(el())).toContain('ไม่พบข้อมูล')
    expect(text(el().querySelector('[data-test="count"]')!)).toBe('0 รายการ')
  })
})
