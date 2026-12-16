import { Route } from '@angular/router';
import { handleLazyLoadError } from '../utils/lazy-load-error-handler';
import { OtherIncomeEmplGateComponent } from '../other-income/shared/components/other-income-empl-gate/other-income-empl-gate.component';
import { otherIncomeEmplAuthGuard } from '../other-income/shared/guards/other-income-empl-auth.guard';

/**
 * Opened by IT as `/pos-terminal?emplCode=<emplCode>`, the same hand-over as `/branch-pharmacist`:
 * the guard resolves the employee, the gate blocks the page when there is none, and the confirm
 * write records that employee. Stop-gap until HUG_Inhouse2 gets its own IT screen.
 */
export const POS_TERMINAL_ROUTES: Route[] = [
  {
    path: 'pos-terminal',
    title: 'ยืนยันเครื่อง POS',
    component: OtherIncomeEmplGateComponent,
    canActivate: [otherIncomeEmplAuthGuard],
    children: [
      {
        path: '',
        loadComponent: () => import('./pos-terminal-page.component')
          .then(r => r.PosTerminalPageComponent)
          .catch(handleLazyLoadError('pos-terminal')),
      },
    ],
  },
];
