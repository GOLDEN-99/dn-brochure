import { Component } from '@angular/core';
import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Observable, of, Subject, throwError } from 'rxjs';
import { CrmPromotionService } from '../../../service/crm-promotion/crm-promotion.service';
import { TPromotionListDetail, TPromotionPage, TPromotionPageQuery } from '../../../types/crm-promotion.type';
import { PAGE_SIZE, PromotionsComponent } from './promotions.component';

const promo = (id: number, over: Partial<TPromotionListDetail> = {}): TPromotionListDetail => ({
  id, promotionName: `promo ${id}`, promotionDesc: '', promotionType: 'ITEM', source: 'HU', action: 'ITEMPRICE',
  thresholdType: 'ITEMEXIST', isRepeat: true, promotionStatus: 'ACTIVE', isBranchSpecific: false, isMemberSpecific: false,
  startdate: '2026-10-01', enddate: '2026-10-31', limitTime: false, startTime: '', endTime: '', activeDays: '1111111',
  promotionPriority: 0, promotionOrder: 0, tiers: [{ thresholdValue: 0, rewardValue: 89 }],
  filterList: [{ filterType: 'EXIST', filterValue: 1, productList: [{ goodCode: `G${id}`, goodName: 'Vida C', sku: `S${id}` }] }],
  rewardPool: [], members: [], branchCount: 0,
  ...over,
});

const pageOf = (items: TPromotionListDetail[], over: Partial<TPromotionPage> = {}): TPromotionPage => ({
  items, page: 1, pageSize: PAGE_SIZE, total: items.length,
  sections: { GOODS: items.length, SPEND: 0, BILL: 0, OTHER: 0 }, ...over,
});

@Component({ template: '' })
class StubDetailPage {}

describe('PromotionsComponent', () => {
  let harness: RouterTestingHarness;
  let component: PromotionsComponent;
  let getPromotionPage: jasmine.Spy<(q: TPromotionPageQuery) => Observable<TPromotionPage>>;

  async function open(url = '/crm-promotion', answer: (q: TPromotionPageQuery) => Observable<TPromotionPage> = () => of(pageOf([promo(1)]))) {
    getPromotionPage = jasmine.createSpy('getPromotionPage').and.callFake(answer);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'crm-promotion', component: PromotionsComponent },
          { path: 'crm-promotion/:id', component: StubDetailPage },
        ]),
        { provide: CrmPromotionService, useValue: { getPromotionPage } },
      ],
    });
    harness = await RouterTestingHarness.create();
    component = await harness.navigateByUrl(url, PromotionsComponent);
    harness.detectChanges();
  }

  const settle = async () => { await harness.fixture.whenStable(); harness.detectChanges(); };
  const lastQuery = () => getPromotionPage.calls.mostRecent().args[0];
  const text = () => harness.routeNativeElement!.textContent!;
  const button = (label: string) => [...harness.routeNativeElement!.querySelectorAll('button')]
    .find(b => (b.getAttribute('aria-label') ?? b.textContent!).trim() === label)!;

  it('asks for the first page of the goods tab, once', async () => {
    await open();
    expect(getPromotionPage).toHaveBeenCalledTimes(1);
    expect(lastQuery()).toEqual({ status: '', search: '', section: 'GOODS', page: 1, pageSize: PAGE_SIZE });
  });

  it('words each row and shows its branch scope', async () => {
    await open(undefined, () => of(pageOf([promo(1, { isBranchSpecific: true, branchCount: 81 })])));
    expect(text()).toContain('Vida C ×1 → 89.-');
    expect(text()).toContain('81 สาขา');
  });

  it('reopens the view the URL describes', async () => {
    await open('/crm-promotion?month=2026-12&status=ACTIVE&q=vida&section=SPEND&page=3');
    expect(lastQuery()).toEqual({
      status: 'ACTIVE', search: 'vida', section: 'SPEND', page: 3, pageSize: PAGE_SIZE,
      activeFrom: '2026-12-01', activeTo: '2026-12-31',
    });
  });

  it('ignores URL values it cannot use', async () => {
    await open('/crm-promotion?month=2026-13&section=NOPE&page=-2');
    expect(lastQuery()).toEqual({ status: '', search: '', section: 'GOODS', page: 1, pageSize: PAGE_SIZE });
  });

  for (const [month, lastDay] of [['2027-02', '2027-02-28'], ['2028-02', '2028-02-29'], ['2027-04', '2027-04-30']]) {
    it(`sends the real last day of ${month}`, async () => {
      await open(`/crm-promotion?month=${month}`);
      expect(lastQuery().activeTo).toBe(lastDay);
    });
  }

  it('returns to the first page when a filter or the tab changes', async () => {
    await open('/crm-promotion?page=4');
    for (const change of [() => component.setMonth('2026-12'), () => component.setStatus('INACTIVE'), () => component.selectSection('BILL')]) {
      component.goToPage(1);
      await harness.navigateByUrl('/crm-promotion?page=4');
      change();
      await settle();
      expect(lastQuery().page).toBe(1);
    }
  });

  it('clears the month', async () => {
    await open('/crm-promotion?month=2026-12');
    button('ทุกเดือน').click();
    await settle();
    expect(lastQuery().activeFrom).toBeUndefined();
  });

  it('shows the count of every tab, and the check tab only when it holds something', async () => {
    await open(undefined, () => of(pageOf([promo(1)], { sections: { GOODS: 700, SPEND: 12, BILL: 3, OTHER: 0 } })));
    expect(component.sections().map(s => [s.key, s.count])).toEqual([['GOODS', 700], ['SPEND', 12], ['BILL', 3]]);
  });

  it('pages with the total from the API', async () => {
    await open(undefined, () => of(pageOf([promo(1)], { total: PAGE_SIZE * 2 + 1 })));
    expect(text()).toContain('หน้า 1 / 3');
    expect(button('หน้าก่อน').disabled).toBeTrue();
    button('หน้าถัดไป').click();
    await settle();
    expect(lastQuery().page).toBe(2);
  });

  it('searches once typing pauses, not on every key', fakeAsync(() => {
    open();
    tick();
    getPromotionPage.calls.reset();
    for (const q of ['v', 'vi', 'vida']) { component.setQuery(q); tick(100); }
    expect(getPromotionPage).not.toHaveBeenCalled();
    tick(300);
    harness.detectChanges();
    tick();
    expect(getPromotionPage.calls.allArgs().map(a => a[0].search)).toEqual(['vida']);
  }));

  it('drops the late answer to a filter that has been replaced', async () => {
    const slow = new Subject<TPromotionPage>();
    await open(undefined, q => q.section === 'SPEND' ? slow : of(pageOf([promo(q.section === 'BILL' ? 7 : 1)])));
    component.selectSection('SPEND');
    await settle();
    expect(text()).toContain('กำลังโหลด');
    component.selectSection('BILL');
    await settle();
    slow.next(pageOf([promo(99)]));
    harness.detectChanges();
    expect(component.rows().map(r => r.item.id)).toEqual([7]);
  });

  it('says when loading fails, and retries', async () => {
    let up = false;
    await open(undefined, () => up ? of(pageOf([promo(1)])) : throwError(() => new Error('500')));
    expect(text()).toContain('โหลดรายการโปรโมชั่นไม่สำเร็จ');
    expect(text()).not.toContain('ไม่พบข้อมูล');
    up = true;
    button('ลองใหม่').click();
    await settle();
    expect(component.rows().map(r => r.item.id)).toEqual([1]);
    expect(text()).not.toContain('โหลดรายการโปรโมชั่นไม่สำเร็จ');
  });

  it('opens the detail page on row click', async () => {
    await open(undefined, () => of(pageOf([promo(42)])));
    harness.routeNativeElement!.querySelector<HTMLButtonElement>('.list-group-item')!.click();
    await settle();
    expect(TestBed.inject(Router).url).toBe('/crm-promotion/42');
  });
});
