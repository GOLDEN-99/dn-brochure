import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { OtherIncomeEventService } from './other-income-event.service';
import { ApiService } from '../../../shared/services/api.service';
import { environment } from '../../../../environments/environment';

const URL = `${environment.oi}/v2/master/events`

describe('OtherIncomeEventService', () => {
  let apiSpy: jasmine.SpyObj<ApiService>;

  const create = () => {
    TestBed.configureTestingModule({ providers: [{ provide: ApiService, useValue: apiSpy }] });
    return TestBed.inject(OtherIncomeEventService);
  };

  beforeEach(() => {
    apiSpy = jasmine.createSpyObj('ApiService', ['get', 'post', 'delete']);
  });

  it('treats a row without isActive as active (prod before the API deploy)', () => {
    apiSpy.get.and.returnValue(of([
      { id: 1, eventName: 'DC Support', eventType: 'ORDER' },
      { id: 2, eventName: 'Rebate', eventType: 'ORDER', isActive: false },
    ]));

    const service = create();

    expect(service.event()).toEqual([
      { id: 1, eventName: 'DC Support', eventType: 'ORDER', isActive: true },
      { id: 2, eventName: 'Rebate', eventType: 'ORDER', isActive: false },
    ]);
  });

  it('starts empty when the first load fails', () => {
    apiSpy.get.and.returnValue(throwError(() => new Error('down')));
    expect(create().event()).toEqual([]);
  });

  it('reload() refetches and replaces the list', () => {
    apiSpy.get.and.returnValue(of([{ id: 1, eventName: 'DC Support', eventType: 'ORDER' }]));
    const service = create();

    apiSpy.get.and.returnValue(of([{ id: 1, eventName: 'DC Support', eventType: 'ORDER', isActive: false }]));
    service.reload();

    expect(service.event()).toEqual([{ id: 1, eventName: 'DC Support', eventType: 'ORDER', isActive: false }]);
  });

  it('keeps the last list when a reload fails', () => {
    apiSpy.get.and.returnValue(of([{ id: 1, eventName: 'DC Support', eventType: 'ORDER' }]));
    const service = create();

    apiSpy.get.and.returnValue(throwError(() => new Error('down')));
    service.reload();

    expect(service.event().map(e => e.id)).toEqual([1]);
  });

  it('create() posts the name and type, then reloads the list', () => {
    apiSpy.get.and.returnValue(of([]));
    const service = create();
    const created = { id: 9, eventName: 'Product Push', eventType: 'PROMO' as const, isActive: true };
    apiSpy.post.and.returnValue(of(created));
    apiSpy.get.and.returnValue(of([created]));

    let result: unknown;
    service.create({ eventName: 'Product Push', eventType: 'PROMO' }).subscribe(r => (result = r));

    expect(apiSpy.post).toHaveBeenCalledWith(URL, { eventName: 'Product Push', eventType: 'PROMO' });
    expect(result).toEqual(created);
    expect(service.event()).toEqual([created]);
  });

  it('create() does not reload when the API rejects it', () => {
    apiSpy.get.and.returnValue(of([]));
    const service = create();
    apiSpy.post.and.returnValue(throwError(() => ({ status: 400, error: { error: 'duplicate' } })));

    service.create({ eventName: 'DC Support', eventType: 'ORDER' }).subscribe({ error: () => {} });

    expect(apiSpy.get).toHaveBeenCalledTimes(1);
  });

  it('remove() deletes by id, then reloads so the row comes back hidden', () => {
    apiSpy.get.and.returnValue(of([{ id: 4, eventName: 'Light Box', eventType: 'BRANCH' }]));
    const service = create();
    const deleted = new Subject<void>();
    apiSpy.delete.and.returnValue(deleted);
    apiSpy.get.and.returnValue(of([{ id: 4, eventName: 'Light Box', eventType: 'BRANCH', isActive: false }]));

    service.remove(4).subscribe();
    expect(apiSpy.delete).toHaveBeenCalledWith(`${URL}/4`);
    expect(service.event()[0].isActive).toBeTrue();

    deleted.next();
    expect(service.event()).toEqual([{ id: 4, eventName: 'Light Box', eventType: 'BRANCH', isActive: false }]);
  });
});
