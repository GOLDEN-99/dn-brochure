import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { MasterOptionsPageComponent } from './master-options-page.component';
import { ApiService } from '../../../../../shared/services/api.service';
import { environment } from '../../../../../../environments/environment';
import { TContractLabel, TIncomeLabel } from '../../../../shared/types/other-income.type';

const EVENTS_URL = `${environment.oi}/v2/master/events`
const INCOMES_URL = `${environment.oi}/v2/master/incomes`

describe('MasterOptionsPageComponent', () => {
  let fixture: ComponentFixture<MasterOptionsPageComponent>;
  let apiSpy: jasmine.SpyObj<ApiService>;
  let events: TContractLabel[];
  let incomes: TIncomeLabel[];

  const el = (): HTMLElement => fixture.nativeElement;
  const section = (key: 'event' | 'income') => el().querySelector(`[data-section="${key}"]`) as HTMLElement;
  const texts = (root: Element, selector: string) =>
    Array.from(root.querySelectorAll(selector)).map(n => n.textContent!.replace(/\s+/g, ' ').trim());
  const activeNames = (key: 'event' | 'income', type: string) =>
    texts(section(key).querySelector(`[data-group="${type}"]`)!, '[data-row="active"] > span:first-child');
  const hiddenNames = (key: 'event' | 'income', type: string) =>
    texts(section(key).querySelector(`[data-group="${type}"]`)!, '[data-row="hidden"]');

  const render = () => {
    fixture.detectChanges();
    return fixture.whenStable().then(() => fixture.detectChanges());
  };

  const typeName = async (key: 'event' | 'income', name: string, type?: string) => {
    const input = section(key).querySelector('input[name="name"]') as HTMLInputElement;
    input.value = name;
    input.dispatchEvent(new Event('input'));
    if (type) {
      const select = section(key).querySelector('select[name="type"]') as HTMLSelectElement;
      const index = Array.from(select.options).findIndex(o => o.textContent!.trim() === type);
      select.selectedIndex = index;
      select.dispatchEvent(new Event('change'));
    }
    await render();
  };

  const submit = async (key: 'event' | 'income') => {
    (section(key).querySelector('button[type="submit"]') as HTMLButtonElement).click();
    await render();
  };

  beforeEach(async () => {
    events = [
      { id: 1, eventName: 'DC Support', eventType: 'ORDER', isActive: true },
      { id: 2, eventName: 'Rebate เก่า', eventType: 'ORDER', isActive: false },
      { id: 3, eventName: 'Light Box', eventType: 'BRANCH', isActive: true },
    ];
    incomes = [
      { id: 10, incomeName: 'จ่ายเป็นเช็ค', incomeType: 'Invoice', isActive: true },
      { id: 11, incomeName: 'CN ลดมากับบิล', incomeType: 'Bill', isActive: true },
    ];
    apiSpy = jasmine.createSpyObj('ApiService', ['get', 'post', 'delete']);
    apiSpy.get.and.callFake(((url: string) => of(url === EVENTS_URL ? events : incomes)) as any);

    await TestBed.configureTestingModule({
      imports: [MasterOptionsPageComponent],
      providers: [{ provide: ApiService, useValue: apiSpy }],
    }).compileComponents();

    fixture = TestBed.createComponent(MasterOptionsPageComponent);
    await render();
  });

  it('groups activity names by contract type, with hidden ones apart', () => {
    expect(texts(section('event'), '[data-group] h3')).toEqual([
      jasmine.stringMatching(/^DC Rebate/),
      jasmine.stringMatching(/^Light Box/),
      jasmine.stringMatching(/^อื่นๆ/),
    ]);
    expect(activeNames('event', 'ORDER')).toEqual(['DC Support']);
    expect(hiddenNames('event', 'ORDER')).toEqual(['Rebate เก่า']);
    expect(activeNames('event', 'BRANCH')).toEqual(['Light Box']);
  });

  it('groups settlement methods by income type in Bill, FreeItem, Invoice, CreditNote order', () => {
    expect(texts(section('income'), '[data-group] h3')).toEqual([
      jasmine.stringMatching(/^CN มากับบิล/),
      jasmine.stringMatching(/^สินค้าแถม/),
      jasmine.stringMatching(/^ใบแจ้งหนี้/),
      jasmine.stringMatching(/^CN/),
    ]);
    expect(activeNames('income', 'Invoice')).toEqual(['จ่ายเป็นเช็ค']);
    expect(activeNames('income', 'Bill')).toEqual(['CN ลดมากับบิล']);
  });

  it('rejects a blank name without calling the API', async () => {
    await typeName('event', '   ');
    await submit('event');

    expect(apiSpy.post).not.toHaveBeenCalled();
    expect(section('event').textContent).toContain('กรุณากรอกชื่อ');
  });

  it('rejects a name longer than 255 characters without calling the API', async () => {
    await typeName('income', 'ก'.repeat(256));
    await submit('income');

    expect(apiSpy.post).not.toHaveBeenCalled();
    expect(section('income').textContent).toContain('ไม่เกิน 255');
  });

  it('adds a trimmed name under the chosen type and shows it in that group', async () => {
    apiSpy.post.and.callFake(((_url: string, body: any) => {
      const created = { id: 4, ...body, isActive: true };
      events = [...events, created];
      return of(created);
    }) as any);

    await typeName('event', '  Product Push  ', 'อื่นๆ');
    await submit('event');

    expect(apiSpy.post).toHaveBeenCalledWith(EVENTS_URL, { eventName: 'Product Push', eventType: 'PROMO' });
    expect(activeNames('event', 'PROMO')).toEqual(['Product Push']);
    expect((section('event').querySelector('input[name="name"]') as HTMLInputElement).value).toBe('');
  });

  it("shows the API's 400 error text when an add is rejected", async () => {
    apiSpy.post.and.returnValue(throwError(() => ({ status: 400, error: { error: 'มีชื่อนี้อยู่แล้ว' } })));

    await typeName('income', 'จ่ายเป็นเช็ค', 'ใบแจ้งหนี้');
    await submit('income');

    expect(apiSpy.post).toHaveBeenCalledWith(INCOMES_URL, { incomeName: 'จ่ายเป็นเช็ค', incomeType: 'Invoice' });
    expect(section('income').querySelector('.alert-danger')!.textContent).toContain('มีชื่อนี้อยู่แล้ว');
  });

  it('hides a row only after the user confirms, then lists it as hidden', async () => {
    apiSpy.delete.and.callFake((() => {
      events = events.map(e => (e.id === 1 ? { ...e, isActive: false } : e));
      return of(undefined);
    }) as any);
    const orderGroup = () => section('event').querySelector('[data-group="ORDER"]')!;

    (orderGroup().querySelector('[data-action="hide"]') as HTMLButtonElement).click();
    await render();
    expect(apiSpy.delete).not.toHaveBeenCalled();

    (orderGroup().querySelector('[data-action="confirm-hide"]') as HTMLButtonElement).click();
    await render();

    expect(apiSpy.delete).toHaveBeenCalledWith(`${EVENTS_URL}/1`);
    expect(activeNames('event', 'ORDER')).toEqual([]);
    expect(hiddenNames('event', 'ORDER')).toEqual(['DC Support', 'Rebate เก่า']);
  });

  it('cancelling the confirm step leaves the row active', async () => {
    const orderGroup = () => section('event').querySelector('[data-group="ORDER"]')!;

    (orderGroup().querySelector('[data-action="hide"]') as HTMLButtonElement).click();
    await render();
    (Array.from(orderGroup().querySelectorAll('button')).find(b => b.textContent!.trim() === 'ยกเลิก')!).click();
    await render();

    expect(apiSpy.delete).not.toHaveBeenCalled();
    expect(orderGroup().querySelector('[data-action="hide"]')).not.toBeNull();
  });

  it('offers no hide button on hidden rows (no restore either)', () => {
    const hiddenGroup = section('event').querySelector('[data-group="ORDER"] details')!;
    expect(hiddenGroup.querySelectorAll('button').length).toBe(0);
  });
});
