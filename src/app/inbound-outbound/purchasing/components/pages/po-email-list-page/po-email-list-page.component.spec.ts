import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, throwError } from 'rxjs';
import { ApiService } from '../../../../../shared/services/api.service';
import { ToastService } from '../../../../../service/toast/toast.service';
import { environment } from '../../../../../../environments/environment';
import { TPoEmailRow, TPoEmailSendConfig } from '../../../../shared/types/po-email.type';
import { DocumentTabService, TDocumentTab } from '../../../services/document-tab.service';
import { PoEmailListPageComponent } from './po-email-list-page.component';

const URL = `${environment.oi}/inbound-outbound/po-emails`
const HINT = 'สร้างจากข้อมูลปัจจุบัน อาจต่างจากฉบับที่ส่งไปแล้ว'
const PAGE = '/inbound-outbound/purchasing/po-emails'
const LIVE: TPoEmailSendConfig = { mode: 'live', redirectTo: [], allowedDomains: [], testSuppliers: null }

const row = (over: Partial<TPoEmailRow> = {}): TPoEmailRow => ({
  compType: 'HU', orderNumb: 'PO2600001', orderDate: '2026-12-01', compCode: 'S01', compName: 'ซัพ หนึ่ง',
  recipients: ['a@x.com', 'b@x.com'], badRecipients: [], orderStat: '1', approval: 'ready', allTotal: 1234.5,
  emailSent: false, booked: false,
  ...over,
})

describe('PoEmailListPageComponent', () => {
  let apiSpy: jasmine.SpyObj<ApiService>
  let harness: RouterTestingHarness
  let tab: jasmine.SpyObj<TDocumentTab>
  let tabs: jasmine.SpyObj<DocumentTabService>
  let toast: jasmine.SpyObj<ToastService>

  const el = () => harness.routeNativeElement as HTMLElement
  /** The list answers `list`; send-config, read once on open, answers live. */
  const listReturns = (list: unknown) => apiSpy.get.and.callFake(((url: string) =>
    url.endsWith('/send-config') ? of(LIVE) : list) as any)
  const rows = () => Array.from(el().querySelectorAll('[data-row="po"]'))
  const text = (n: Element) => n.textContent!.replace(/\s+/g, ' ').trim()

  const open = async (query = '') => {
    harness = await RouterTestingHarness.create()
    await harness.navigateByUrl(PAGE + query, PoEmailListPageComponent)
    harness.detectChanges()
  }

  beforeEach(() => {
    apiSpy = jasmine.createSpyObj('ApiService', ['get'])
    listReturns(of([
      row(),
      row({ compType: 'DN', orderNumb: 'DN2600002', recipients: ['c@y.com'], badRecipients: ['not-mail'], approval: 'waitApprove', orderStat: '2', allTotal: null, emailSent: null, booked: true }),
    ]) as any)
    tab = jasmine.createSpyObj<TDocumentTab>('TDocumentTab', ['show', 'close'])
    tabs = jasmine.createSpyObj<DocumentTabService>('DocumentTabService', ['open'])
    tabs.open.and.returnValue(tab)
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'danger'])
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ApiService, useValue: apiSpy },
        { provide: DocumentTabService, useValue: tabs },
        { provide: ToastService, useValue: toast },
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
    // Row actions: send, arrival memo, PO document. The DN row waits for approval, so its send is off.
    const buttons = Array.from(el().querySelectorAll('table button'))
    expect(buttons.length).toBe(6)
    expect(buttons.every(b => b.matches('[data-test="open-send"], [data-test="open-document"], [data-test="open-booking"]'))).toBeTrue()
    expect(rows()[0].querySelector<HTMLButtonElement>('[data-test="open-send"]')!.disabled).toBeFalse()
    expect(rows()[1].querySelector<HTMLButtonElement>('[data-test="open-send"]')!.disabled).toBeTrue()
    expect(text(rows()[0].querySelector('[data-test="open-booking"]')!)).toBe('จองคิว')
    expect(text(rows()[1].querySelector('[data-test="open-booking"]')!)).toBe('ดูการจอง')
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
    listReturns(throwError(() => new HttpErrorResponse({ status: 400, error: { error: 'range is over 180 days' } })))
    await open()

    expect(text(el().querySelector('[data-test="error"]')!)).toBe('range is over 180 days')
    expect(rows().length).toBe(0)
  })

  it('shows a generic text when the failure has no { error } body', async () => {
    listReturns(throwError(() => new HttpErrorResponse({ status: 500, error: 'boom' })))
    await open()

    expect(text(el().querySelector('[data-test="error"]')!)).toBe('โหลดรายการใบสั่งซื้อไม่สำเร็จ')
  })

  it('shows an empty-state row when nothing matches', async () => {
    listReturns(of([]) as any)
    await open()

    expect(text(el())).toContain('ไม่พบข้อมูล')
    expect(text(el().querySelector('[data-test="count"]')!)).toBe('0 รายการ')
  })

  describe('PO document', () => {
    const DOC_URL = (compType: string, orderNumb: string) => `${URL}/${compType}/${orderNumb}/document`
    const docButton = (i: number) => rows()[i].querySelector('[data-test="open-document"]') as HTMLButtonElement
    let http: HttpTestingController

    /**
     * The Blob error body is read asynchronously (`Blob.text()`), which no number of ticks bounds; wait for
     * the toast, the last thing a failed document does. Call it before the flush.
     */
    const failureShown = () => new Promise<void>(resolve => toast.danger.and.callFake(() => resolve()))

    beforeEach(() => { http = TestBed.inject(HttpTestingController) })
    afterEach(() => http.verify())

    it('opens the tab on the click and gives it the PDF when it arrives', async () => {
      await open()
      docButton(0).click()
      harness.detectChanges()

      expect(tabs.open).toHaveBeenCalledTimes(1)
      expect(tab.show).not.toHaveBeenCalled()
      const pdf = new Blob(['%PDF-1.7'], { type: 'application/pdf' })
      http.expectOne(DOC_URL('HU', 'PO2600001')).flush(pdf)
      harness.detectChanges()

      expect(tab.show).toHaveBeenCalledOnceWith(pdf)
      expect(tab.close).not.toHaveBeenCalled()
      expect(docButton(0).disabled).toBeFalse()
      expect(text(docButton(0))).toBe('ดูใบสั่งซื้อ')
    })

    it('disables only that row while it loads, so a second click fetches nothing', async () => {
      await open()
      docButton(0).click()
      harness.detectChanges()

      expect(docButton(0).disabled).toBeTrue()
      expect(text(docButton(0))).toBe('กำลังเปิด...')
      expect(docButton(1).disabled).toBeFalse()
      docButton(0).click()
      harness.detectChanges()

      expect(tabs.open).toHaveBeenCalledTimes(1)
      http.expectOne(DOC_URL('HU', 'PO2600001')).flush(new Blob(['%PDF']))
    })

    it('closes the tab and shows the API error text when the PO is not found', async () => {
      await open()
      docButton(1).click()
      const shown = failureShown()
      http.expectOne(DOC_URL('DN', 'DN2600002')).flush(
        new Blob([JSON.stringify({ error: 'ไม่พบใบสั่งซื้อ' })], { type: 'application/json' }),
        { status: 404, statusText: 'Not Found' },
      )
      await shown
      harness.detectChanges()

      expect(tab.close).toHaveBeenCalled()
      expect(tab.show).not.toHaveBeenCalled()
      expect(toast.danger).toHaveBeenCalledOnceWith('ไม่พบใบสั่งซื้อ')
      expect(docButton(1).disabled).toBeFalse()
    })

    it('shows a generic text when the failure has no { error } body', async () => {
      await open()
      docButton(0).click()
      const shown = failureShown()
      http.expectOne(DOC_URL('HU', 'PO2600001')).flush(new Blob(['boom']), { status: 500, statusText: 'Server Error' })
      await shown
      harness.detectChanges()

      expect(tab.close).toHaveBeenCalled()
      expect(toast.danger).toHaveBeenCalledOnceWith('เปิดใบสั่งซื้อไม่สำเร็จ')
    })

    it('asks to allow pop-ups and fetches nothing when the tab was blocked', async () => {
      tabs.open.and.returnValue(null)
      await open()
      docButton(0).click()
      harness.detectChanges()

      http.expectNone(DOC_URL('HU', 'PO2600001'))
      expect(toast.danger).toHaveBeenCalledOnceWith('เบราว์เซอร์บล็อกแท็บใหม่ กรุณาอนุญาตป๊อปอัปสำหรับเว็บนี้แล้วกดอีกครั้ง')
      expect(docButton(0).disabled).toBeFalse()
    })

    it('warns that the document may differ only on rows already e-mailed', async () => {
      listReturns(of([
        row({ orderNumb: 'PO1', emailSent: true }),
        row({ orderNumb: 'PO2', emailSent: false }),
        row({ compType: 'DN', orderNumb: 'DN3', emailSent: null }),
      ]) as any)
      await open()

      const hints = rows().map(r => r.querySelector('[data-test="document-hint"]'))
      expect(text(hints[0]!)).toBe(HINT)
      expect(hints[1]).toBeNull()
      expect(hints[2]).toBeNull()
    })
  })
})
