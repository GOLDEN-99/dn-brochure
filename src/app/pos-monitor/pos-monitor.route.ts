import { Route } from '@angular/router';
import { handleLazyLoadError } from '../utils/lazy-load-error-handler';
import { OtherIncomeEmplGateComponent } from '../other-income/shared/components/other-income-empl-gate/other-income-empl-gate.component';
import { otherIncomeEmplAuthGuard } from '../other-income/shared/guards/other-income-empl-auth.guard';

/** Opened as `/pos-monitor?emplCode=<emplCode>`, the same hand-over as `/pos-terminal`. */
export const POS_MONITOR_ROUTES: Route[] = [
  {
    path: 'pos-monitor',
    title: 'ติดตาม POS สาขานำร่อง',
    component: OtherIncomeEmplGateComponent,
    canActivate: [otherIncomeEmplAuthGuard],
    children: [
      {
        path: '',
        loadComponent: () => import('./pos-monitor-page.component')
          .then(r => r.PosMonitorPageComponent)
          .catch(handleLazyLoadError('pos-monitor')),
      },
    ],
  },
];
