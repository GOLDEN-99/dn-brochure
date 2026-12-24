import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { environment } from '../../../../../../environments/environment';
import { OtherIncomeEmplAuthService } from '../../../../../other-income/shared/services/other-income-empl-auth.service';
import { TPoEmailRow, TPoEmailSendConfig, TPoEmailSendRes, TPoEmailText } from '../../../../shared/types/po-email.type';
import { DocumentTabService } from '../../../services/document-tab.service';
import { PoEmailListPageComponent } from './po-email-list-page.component';

const BASE = `${environment.oi}/inbound-outbound/po-emails`
const SEND = `${BASE}/HU/231028/send`
const PAGE = '/inbound-outbound/purchasing/po-emails'

const row = (over: Partial<TPoEmailRow> = {}): TPoEmailRow => ({
  compType: 'HU', orderNumb: '231028', orderDate: '2026-12-24', compCode: '1008', compName: 'ผู้ขายทดสอบ',
  recipients: ['sales@supplier.co.th'], badRecipients: [], orderStat: '1', approval: 'ready', allTotal: 10,
  emailSent: false, booked: false, lastSend: null,
  ...over,
})

const REDIRECT: TPoEmailSendConfig = {
  mode: 'redirect', redirectTo: ['qa@healthupgroup.com'], allowedDomains: ['healthupgroup.com', 'drugnetcenter.com'],
  testSuppliers: ['HU:1008', 'DN:788'],
}
const LIVE: TPoEmailSendConfig = { mode: 'live', redirectTo: [], allowedDomains: [], testSuppliers: null }

const sent = (over: Partial<TPoEmailSendRes> = {}): TPoEmailSendRes => ({
  logId: 3, mode: 'redirect', sentTo: ['qa@healthupgroup.com'], intendedTo: ['sales@supplier.co.th'],
  linkExpiresAt: '2027-01-23T10:00:00+07:00', emailSentMarked: true, ...over,
})

const text = (over: Partial<TPoEmailText> = {}): TPoEmailText => ({
  compType: 'HU', text: null, updatedBy: null, updatedAt: null,
  legacyText: 'สถานที่จัดส่ง เดิม\nhttps://sites.google.com/view/hbooking/', links: ['https://sites.google.com/view/hbooking/'],
  ...over,
})

describe('PoEmailListPageComponent e-mail', () => {
  let http: HttpTestingController
  let harness: RouterTestingHarness
  let employee: ReturnType<typeof signal<{ emplCode: string, emplName: string } | null>>

  const el = () => harness.routeNativeElement as HTMLElement
  const q = <T extends Element = HTMLElement>(sel: string) => el().querySelector<T>(sel)
  const all = (sel: string) => Array.from(el().querySelectorAll<HTMLElement>(sel))
  const textOf = (sel: string) => q(sel)?.textContent?.replace(/\s+/g, ' ').trim() ?? null
  const settle = async () => { await harness.fixture.whenStable(); harness.detectChanges() }
  const click = async (sel: string) => { q(sel)!.click(); await settle() }
  const type = async (sel: string, value: string) => {
    const input = q<HTMLInputElement | HTMLTextAreaElement>(sel)!
    input.value = value
    input.dispatchEvent(new Event('input'))
    await settle()
  }
  const flush = async (req: TestRequest, body: unknown, opts?: { status: number, statusText: string }) => {
    req.flush(body as any, opts)
    await settle()
  }

  const openList = async (rows: TPoEmailRow[], config: TPoEmailSendConfig | 'fail' = REDIRECT) => {
    harness = await RouterTestingHarness.create()
    await harness.navigateByUrl(PAGE, PoEmailListPageComponent)
    const cfg = http.expectOne(`${BASE}/send-config`)
    if (config === 'fail') cfg.flush(null, { status: 500, statusText: 'Error' })
    else cfg.flush(config)
    http.expectOne(r => r.url === BASE).flush(rows)
    await settle()
  }

  beforeEach(() => {
    employee = signal<{ emplCode: string, emplName: string } | null>({ emplCode: '4065', emplName: 'ผู้ทดสอบ' })
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: OtherIncomeEmplAuthService, useValue: { employee } },
        { provide: DocumentTabService, useValue: jasmine.createSpyObj('DocumentTabService', ['open']) },
        provideRouter([{ path: 'inbound-outbound/purchasing/po-emails', component: PoEmailListPageComponent }]),
      ],
    })
    http = TestBed.inject(HttpTestingController)
  })
  afterEach(() => http.verify())

  describe('send mode', () => {
    it('warns that the test server mails the test inbox, and only test suppliers can be sent', async () => {
      await openList([row(), row({ orderNumb: '231029', compCode: '2001' })])

      expect(textOf('[data-test="send-mode"]')).toContain('qa@healthupgroup.com')
      const buttons = all('[data-test="open-send"]') as HTMLButtonElement[]
      expect(buttons[0].disabled).toBeFalse()
      expect(buttons[1].disabled).toBeTrue()
      expect(all('[data-test="send-blocked"]')[0].textContent).toContain('ผู้จำหน่ายทดสอบ')
    })

    it('turns every send button off when the server does not send', async () => {
      await openList([row()], { ...LIVE, mode: 'off' })

      expect(textOf('[data-test="send-mode"]')).toContain('ปิดการส่งอีเมล')
      expect(q<HTMLButtonElement>('[data-test="open-send"]')!.disabled).toBeTrue()
    })

    it('says nothing when live', async () => {
      await openList([row()], LIVE)
      expect(q('[data-test="send-mode"]')).toBeNull()
    })

    it('keeps sending possible when the setting cannot be read', async () => {
      await openList([row()], 'fail')
      expect(textOf('[data-test="send-mode"]')).toContain('อ่านการตั้งค่าการส่งอีเมลไม่สำเร็จ')
      expect(q<HTMLButtonElement>('[data-test="open-send"]')!.disabled).toBeFalse()
    })
  })

  describe('send panel', () => {
    it('shows where the mail goes on the test server and posts the note and tester address', async () => {
      await openList([row()])
      await click('[data-test="open-send"]')

      expect(textOf('[data-test="send-target"]')).toContain('qa@healthupgroup.com')
      expect(textOf('[data-test="send-intended"]')).toContain('sales@supplier.co.th')
      await type('[data-test="send-to"]', ' me@healthupgroup.com ')
      await type('[data-test="send-note"]', 'ขอเลื่อนส่งเป็นวันอังคาร')
      await click('[data-test="send-submit"]')

      const post = http.expectOne(SEND)
      expect(post.request.method).toBe('POST')
      expect(post.request.body).toEqual({ sentBy: '4065', to: 'me@healthupgroup.com', resend: false, note: 'ขอเลื่อนส่งเป็นวันอังคาร' })
      expect(q<HTMLButtonElement>('[data-test="send-submit"]')!.disabled).toBeTrue()
      await flush(post, sent())

      expect(textOf('[data-test="send-done"]')).toContain('qa@healthupgroup.com')
      expect(textOf('[data-test="send-done-redirect"]')).toContain('ไม่ได้ส่งถึงผู้จำหน่าย')
      expect(textOf('[data-test="send-done"]')).toContain('23/01/2570')
      expect(q('[data-test="send-done-flag"]')).not.toBeNull()
      // the row flips without a reload, and the panel stays to show what happened
      expect(textOf('[data-test="sent-label"]')).toBe('ส่งทดสอบแล้ว')
      expect(textOf('[data-test="last-send"]')).toContain('โดย 4065')
      expect(textOf('[data-test="open-send"]')).toBe('ส่งอีกครั้ง')
    })

    it('lists the supplier addresses when live and has no tester field', async () => {
      await openList([row()], LIVE)
      await click('[data-test="open-send"]')

      expect(textOf('[data-test="send-target"]')).toBe('sales@supplier.co.th')
      expect(q('[data-test="send-to"]')).toBeNull()
      await click('[data-test="send-submit"]')
      const post = http.expectOne(SEND)
      expect(post.request.body).toEqual({ sentBy: '4065', to: null, resend: false, note: null })
      await flush(post, sent({ mode: 'live', sentTo: ['sales@supplier.co.th'] }))
      expect(q('[data-test="send-done-redirect"]')).toBeNull()
      expect(textOf('[data-test="sent-label"]')).toBe('ส่งแล้ว')
    })

    it('warns before sending a PO that already went out', async () => {
      await openList([row({ lastSend: { at: '2026-12-24T11:33:28', by: '2678', mode: 'redirect', count: 2 } })])
      expect(textOf('[data-test="last-send"]')).toBe('24/12/2569 11:33 น. โดย 2678 (2 ครั้ง)')
      await click('[data-test="open-send"]')
      expect(textOf('[data-test="send-already"]')).toContain('24/12/2569 11:33 น.')
    })

    it('offers the resend confirmation after "just sent", and it posts resend', async () => {
      await openList([row()])
      await click('[data-test="open-send"]')
      await type('[data-test="send-note"]', 'หมายเหตุ')
      await click('[data-test="send-submit"]')
      const message = 'เพิ่งส่งอีเมลใบสั่งซื้อนี้เมื่อ 11:33 น. หากต้องการส่งอีกครั้ง ให้ยืนยันการส่งซ้ำ'
      await flush(http.expectOne(SEND), { error: message, code: 'PO_EMAIL_JUST_SENT' }, { status: 409, statusText: 'Conflict' })

      expect(textOf('[data-test="send-error"]')).toBe(message)
      expect(q<HTMLTextAreaElement>('[data-test="send-note"]')!.value).toBe('หมายเหตุ')
      await click('[data-test="send-resend"]')
      const again = http.expectOne(SEND)
      expect(again.request.body).toEqual(jasmine.objectContaining({ resend: true, note: 'หมายเหตุ' }))
      await flush(again, sent())
      expect(q('[data-test="send-done"]')).not.toBeNull()
    })

    it('never offers to send again when the mail went out but was not recorded', async () => {
      await openList([row()])
      await click('[data-test="open-send"]')
      await click('[data-test="send-submit"]')
      const message = 'ส่งอีเมลแล้ว แต่บันทึกประวัติไม่สำเร็จ อย่ากดส่งซ้ำ กรุณาแจ้งฝ่าย IT'
      await flush(http.expectOne(SEND), { error: message, code: 'PO_EMAIL_NOT_RECORDED' }, { status: 500, statusText: 'Error' })

      expect(textOf('[data-test="send-stuck"]')).toBe(message)
      expect(q('[data-test="send-submit"]')).toBeNull()
      expect(q('[data-test="send-resend"]')).toBeNull()
    })

    it('shows the server text on any other refusal and can be pressed again', async () => {
      await openList([row()])
      await click('[data-test="open-send"]')
      await click('[data-test="send-submit"]')
      await flush(http.expectOne(SEND), { error: 'ส่งอีเมลไม่สำเร็จ กรุณาลองใหม่อีกครั้ง', code: 'PO_EMAIL_SEND_FAILED' }, { status: 502, statusText: 'Bad Gateway' })

      expect(textOf('[data-test="send-error"]')).toBe('ส่งอีเมลไม่สำเร็จ กรุณาลองใหม่อีกครั้ง')
      expect(q<HTMLButtonElement>('[data-test="send-submit"]')!.disabled).toBeFalse()
    })

    it('sends nothing without a staff code', async () => {
      employee.set(null)
      await openList([row()])
      await click('[data-test="open-send"]')
      await click('[data-test="send-submit"]')

      http.expectNone(SEND)
      expect(textOf('[data-test="send-error"]')).toContain('ไม่พบรหัสพนักงาน')
    })

    it('caps the note at the API limit and counts it near the limit', async () => {
      await openList([row()])
      await click('[data-test="open-send"]')
      expect(q('[data-test="send-note"]')!.getAttribute('maxlength')).toBe('1000')
      expect(q('[data-test="send-to"]')!.getAttribute('maxlength')).toBe('254')
      await type('[data-test="send-note"]', 'ก'.repeat(960))
      expect(textOf('[data-test="send-note-counter"]')).toBe('960/1000')
    })

    it('shares the one row panel with the arrival memo', async () => {
      await openList([row()])
      await click('[data-test="open-send"]')
      expect(q('[data-test="send-panel"]')).not.toBeNull()
      await click('[data-test="open-booking"]')
      http.expectOne(`${BASE}/HU/231028/booking`)
      expect(q('[data-test="send-panel"]')).toBeNull()
    })
  })

  describe('standing text', () => {
    const openText = async (saved: TPoEmailText) => {
      await openList([row()])
      await click('[data-test="open-text"]')
      await flush(http.expectOne(`${BASE}/texts/HU`), saved)
    }

    it('starts from the legacy text on request and saves the draft with the staff code', async () => {
      await openText(text())

      expect(textOf('[data-test="text-saved-by"]')).toContain('ยังไม่ได้ตั้งข้อความประจำ')
      expect(q<HTMLButtonElement>('[data-test="text-save"]')!.disabled).toBeTrue()
      await click('[data-test="text-use-legacy"]')
      expect(q<HTMLTextAreaElement>('[data-test="text-draft"]')!.value).toBe('สถานที่จัดส่ง เดิม\nhttps://sites.google.com/view/hbooking/')
      expect(textOf('[data-test="text-links"]')).toContain('https://sites.google.com/view/hbooking/')

      await type('[data-test="text-draft"]', 'สถานที่จัดส่ง คลังบุญมีทรัพย์')
      expect(q('[data-test="text-links"]')).toBeNull()
      await click('[data-test="text-save"]')
      const put = http.expectOne(`${BASE}/texts/HU`)
      expect(put.request.method).toBe('PUT')
      expect(put.request.body).toEqual({ text: 'สถานที่จัดส่ง คลังบุญมีทรัพย์', updatedBy: '4065' })
      await flush(put, text({ text: 'สถานที่จัดส่ง คลังบุญมีทรัพย์', updatedBy: '4065', updatedAt: '2026-12-24T13:34:23' }))

      expect(q('[data-test="text-saved"]')).not.toBeNull()
      expect(textOf('[data-test="text-saved-by"]')).toBe('บันทึกล่าสุด 24/12/2569 13:34 น. โดย 4065')
      expect(q<HTMLButtonElement>('[data-test="text-save"]')!.disabled).toBeTrue()
    })

    it('shows the refusal and keeps the draft', async () => {
      await openText(text({ text: 'เดิม', updatedBy: '1', updatedAt: '2026-12-20T08:00:00' }))
      await type('[data-test="text-draft"]', 'ใหม่')
      await click('[data-test="text-save"]')
      await flush(http.expectOne(`${BASE}/texts/HU`), { error: 'ข้อความประจำยาวเกิน 2000 ตัวอักษร', code: 'FIELD_TOO_LONG' }, { status: 400, statusText: 'Bad Request' })

      expect(textOf('[data-test="text-error"]')).toBe('ข้อความประจำยาวเกิน 2000 ตัวอักษร')
      expect(q<HTMLTextAreaElement>('[data-test="text-draft"]')!.value).toBe('ใหม่')
    })

    it('switches company and ignores an answer that arrives for the other one', async () => {
      await openList([row()])
      await click('[data-test="open-text"]')
      const hu = http.expectOne(`${BASE}/texts/HU`)
      await click('[data-test="text-comp-DN"]')
      const dn = http.expectOne(`${BASE}/texts/DN`)
      await flush(dn, text({ compType: 'DN', text: 'ข้อความ DN' }))
      await flush(hu, text({ text: 'ข้อความ HU' }))

      expect(q<HTMLTextAreaElement>('[data-test="text-draft"]')!.value).toBe('ข้อความ DN')
      expect(q('[data-test="text-draft"]')!.getAttribute('maxlength')).toBe('2000')
    })
  })
})
