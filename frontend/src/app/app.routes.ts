import { Routes } from '@angular/router';
import { WishlistComponent } from './pages/wishlist/wishlist.component';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/login/login.component').then((m) => m.LoginComponent)
  },
  {
    path: 'user',
    redirectTo: '',
    pathMatch: 'full'
  },
  {
    path: 'admin-home',
    loadComponent: () => import('./pages/admin-home/admin-home.component').then((m) => m.AdminHomeComponent)
  },
  {
    path: 'admin-auction-items',
    loadComponent: () =>
      import('./pages/admin-auction-items/admin-auction-items.component').then(
        (m) => m.AdminAuctionItemsComponent
      )
  },
  {
    path: 'admin-auctions',
    loadComponent: () =>
      import('./pages/admin-auctions/admin-auctions.component').then(
        (m) => m.AdminAuctionsComponent
      )
  },
  {
    path: 'admin-auction-items/:auctionId',
    loadComponent: () =>
      import('./pages/admin-auction-items/admin-auction-items-detail.component').then(
        (m) => m.AdminAuctionItemsDetailComponent
      )
  },
  {
    path: 'admin-chats',
    loadComponent: () => import('./pages/admin-chats/admin-chats.component').then((m) => m.AdminChatsComponent)
  },
  {
    path: 'admin-auction-report/:auctionId',
    loadComponent: () =>
      import('./pages/admin-auction-report/admin-auction-report.component').then(
        (m) => m.AdminAuctionReportComponent
      )
  },
  {
    path: 'user-home',
    loadComponent: () => import('./pages/user-home/user-home.component').then((m) => m.UserHomeComponent)
  },
  { path: 'wishlist', component: WishlistComponent },
  {
    path: 'auctions',
    loadComponent: () => import('./pages/auctions/auctions.component').then((m) => m.AuctionsComponent)
  },
  {
    path: 'auctions/:id',
    loadComponent: () => import('./pages/auctions/auctions.component').then((m) => m.AuctionsComponent)
  }
];
