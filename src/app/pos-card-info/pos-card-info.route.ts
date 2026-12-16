import { Route } from '@angular/router';
import { handleLazyLoadError } from '../utils/lazy-load-error-handler';
import { OtherIncomeEmplGateComponent } from '../other-income/shared/components/other-income-empl-gate/other-income-empl-gate.component';
import { otherIncomeEmplAuthGuard } from '../other-income/shared/guards/other-income-empl-auth.guard';

/**
 * Opened as `/pos-card-info?emplCode=<emplCode>`, the same hand-over as `/pos-terminal`: the guard
 * resolves the employee, the gate blocks the page when there is none. Any employee with an emplCode
 * may use it for now; the API re-checks that the employee is active on every write.
 */
export const POS_CARD_INFO_ROUTES: Route[] = [
  {
    path: 'pos-card-info',
    title: 'ตั้งค่าวิธีรับชำระของ POS (CardInfo)',
    component: OtherIncomeEmplGateComponent,
    canActivate: [otherIncomeEmplAuthGuard],
    children: [
      {
        path: '',
        loadComponent: () => import('./pos-card-info-page.component')
          .then(r => r.PosCardInfoPageComponent)
          .catch(handleLazyLoadError('pos-card-info')),
      },
    ],
  },
];
