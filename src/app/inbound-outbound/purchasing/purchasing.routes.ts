import { Route } from '@angular/router';
import { handleLazyLoadError } from '../../utils/lazy-load-error-handler';

/** Purchasing role: the list of open POs to e-mail to suppliers. */
export const PURCHASING_ROUTES: Route = {
  path: 'purchasing',
  children: [
    {
      path: '',
      redirectTo: 'po-emails',
      pathMatch: 'full',
    },
    {
      path: 'po-emails',
      title: 'ส่งอีเมลใบสั่งซื้อ',
      loadComponent: () => import('./components/pages/po-email-list-page/po-email-list-page.component')
        .then(c => c.PoEmailListPageComponent)
        .catch(handleLazyLoadError('inbound-outbound purchasing po-emails')),
    },
  ],
}
