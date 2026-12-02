import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { OtherIncomeIncomeService } from './other-income-income.service';
import { ApiService } from '../../../shared/services/api.service';
import { environment } from '../../../../environments/environment';

const URL = `${environment.oi}/v2/master/incomes`

describe('OtherIncomeIncomeService', () => {
  let apiSpy: jasmine.SpyObj<ApiService>;

  const create = () => {
    TestBed.configureTestingModule({ providers: [{ provide: ApiService, useValue: apiSpy }] });
    return TestBed.inject(OtherIncomeIncomeService);
  };

  beforeEach(() => {
    apiSpy = jasmine.createSpyObj('ApiService', ['get', 'post', 'delete']);
  });

  it('treats a row without isActive as active (prod before the API deploy)', () => {
    apiSpy.get.and.returnValue(of([
      { id: 1, incomeName: 'จ่ายเป็นเช็ค', incomeType: 'Invoice' },
      { id: 2, incomeName: 'จ่ายเป็นทองคำ', incomeType: 'Invoice', isActive: false },
    ]));

    const service = create();

    expect(service.income()).toEqual([
      { id: 1, incomeName: 'จ่ายเป็นเช็ค', incomeType: 'Invoice', isActive: true },
      { id: 2, incomeName: 'จ่ายเป็นทองคำ', incomeType: 'Invoice', isActive: false },
    ]);
  });

  it('starts empty when the first load fails', () => {
    apiSpy.get.and.returnValue(throwError(() => new Error('down')));
    expect(create().income()).toEqual([]);
  });

  it('reload() refetches and replaces the list', () => {
    apiSpy.get.and.returnValue(of([{ id: 1, incomeName: 'จ่ายเป็นเช็ค', incomeType: 'Invoice' }]));
    const service = create();

    apiSpy.get.and.returnValue(of([{ id: 1, incomeName: 'จ่ายเป็นเช็ค', incomeType: 'Invoice', isActive: false }]));
    service.reload();

    expect(service.income()[0].isActive).toBeFalse();
  });

  it('keeps the last list when a reload fails', () => {
    apiSpy.get.and.returnValue(of([{ id: 1, incomeName: 'จ่ายเป็นเช็ค', incomeType: 'Invoice' }]));
    const service = create();

    apiSpy.get.and.returnValue(throwError(() => new Error('down')));
    service.reload();

    expect(service.income().map(i => i.id)).toEqual([1]);
  });

  it('create() posts the name and type, then reloads the list', () => {
    apiSpy.get.and.returnValue(of([]));
    const service = create();
    const created = { id: 9, incomeName: 'โอนเงิน', incomeType: 'Bill' as const, isActive: true };
    apiSpy.post.and.returnValue(of(created));
    apiSpy.get.and.returnValue(of([created]));

    let result: unknown;
    service.create({ incomeName: 'โอนเงิน', incomeType: 'Bill' }).subscribe(r => (result = r));

    expect(apiSpy.post).toHaveBeenCalledWith(URL, { incomeName: 'โอนเงิน', incomeType: 'Bill' });
    expect(result).toEqual(created);
    expect(service.income()).toEqual([created]);
  });

  it('create() does not reload when the API rejects it', () => {
    apiSpy.get.and.returnValue(of([]));
    const service = create();
    apiSpy.post.and.returnValue(throwError(() => ({ status: 400, error: { error: 'duplicate' } })));

    service.create({ incomeName: 'โอนเงิน', incomeType: 'Bill' }).subscribe({ error: () => {} });

    expect(apiSpy.get).toHaveBeenCalledTimes(1);
  });

  it('remove() deletes by id, then reloads so the row comes back hidden', () => {
    apiSpy.get.and.returnValue(of([{ id: 4, incomeName: 'จ่ายเป็นเช็ค', incomeType: 'Invoice' }]));
    const service = create();
    const deleted = new Subject<void>();
    apiSpy.delete.and.returnValue(deleted);
    apiSpy.get.and.returnValue(of([{ id: 4, incomeName: 'จ่ายเป็นเช็ค', incomeType: 'Invoice', isActive: false }]));

    service.remove(4).subscribe();
    expect(apiSpy.delete).toHaveBeenCalledWith(`${URL}/4`);
    expect(service.income()[0].isActive).toBeTrue();

    deleted.next();
    expect(service.income()[0].isActive).toBeFalse();
  });
});
