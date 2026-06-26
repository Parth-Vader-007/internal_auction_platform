import { CommonModule } from '@angular/common';
import { Component, Input, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

type AdminActivePage = 'dashboard' | 'chats' | 'auctions';
type DashboardQuickAction = 'add-user' | 'manage-kogbucks' | 'check-wishlist';

@Component({
  selector: 'app-admin-navbar',
  standalone: true,
  imports: [CommonModule],
  template: `
    <nav class="admin-nav" aria-label="Primary">
      <div class="admin-nav__inner">
        <button class="admin-nav__brand" type="button" (click)="goHome()">
          <img class="admin-nav__brand-logo" src="kogblock.png" alt="Kogblock logo" />
        </button>

        <div class="admin-nav__account">
          <div class="admin-nav__links" aria-label="Admin pages">
            <button
              class="admin-nav__link admin-nav__link--menu"
              type="button"
              aria-haspopup="menu"
              [attr.aria-expanded]="dashboardMenuOpen()"
              [class.admin-nav__link--active]="activePage === 'dashboard'"
              (click)="toggleDashboardMenu()"
            >
              Dashboard
              <span class="admin-nav__link-chevron" aria-hidden="true">▾</span>
            </button>
            <button
              class="admin-nav__link"
              type="button"
              [class.admin-nav__link--active]="activePage === 'chats'"
              (click)="goToChats()"
            >
              Chats
            </button>
            <button
              class="admin-nav__link"
              type="button"
              [class.admin-nav__link--active]="activePage === 'auctions'"
              (click)="goToAuctions()"
            >
              Manage Auctions
            </button>
          </div>

          <div class="admin-nav__submenu" *ngIf="dashboardMenuOpen()" role="menu" aria-label="Dashboard actions">
            <button class="admin-nav__submenu-item" type="button" (click)="goHome()">Open Dashboard</button>
            <button class="admin-nav__submenu-item" type="button" (click)="openDashboardAction('add-user')">Add user</button>
            <button class="admin-nav__submenu-item" type="button" (click)="openDashboardAction('manage-kogbucks')">Manage KogBucks</button>
            <button class="admin-nav__submenu-item" type="button" (click)="openDashboardAction('check-wishlist')">Check Wishlist</button>
          </div>

          <button
            class="admin-nav__profile"
            type="button"
            aria-haspopup="menu"
            [attr.aria-expanded]="profileMenuOpen()"
            (click)="toggleProfileMenu()"
          >
            <span class="admin-nav__avatar" aria-hidden="true">{{ adminInitials() }}</span>
            <span class="admin-nav__profile-text">{{ adminDisplayName() }}</span>
            <span class="admin-nav__chevron" aria-hidden="true">▾</span>
          </button>

          <div class="admin-nav__menu" *ngIf="profileMenuOpen()" role="menu" aria-label="Account">
            <div class="admin-nav__menu-header">
              <p class="admin-nav__menu-name">{{ adminDisplayName() }}</p>
              <p class="admin-nav__menu-email">{{ adminEmail() || 'No email set' }}</p>
            </div>

            <div class="admin-nav__menu-actions">
              <button class="admin-nav__menu-logout" type="button" (click)="logout()">
                Log out
              </button>
            </div>
          </div>
        </div>
      </div>
    </nav>

    <div
      class="admin-nav__backdrop"
      *ngIf="profileMenuOpen() || dashboardMenuOpen()"
      aria-hidden="true"
      (click)="closeAllMenus()"
    ></div>
  `,
  styles: [`
    :host {
      display: block;
    }

    .admin-nav {
      position: sticky;
      top: 0;
      z-index: 20;
      background: #134b93;
      border-bottom: 1px solid #134b93;
    }

    .admin-nav__inner {
      max-width: 1640px;
      margin: 0 auto;
      padding: 0.85rem clamp(1rem, 2.2vw, 2.5rem);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
    }

    .admin-nav__brand {
      border: none;
      background: transparent;
      padding: 0;
      display: inline-flex;
      align-items: center;
      cursor: pointer;
      color: #f2f7ff;
      font-weight: 900;
      letter-spacing: 0.02em;
    }

    .admin-nav__brand-logo {
      height: 44px;
      width: auto;
      display: block;
    }

    .admin-nav__links {
      display: flex;
      align-items: center;
      gap: 0.25rem;
    }

    .admin-nav__link {
      border: none;
      background: transparent;
      display: inline-flex;
      align-items: center;
      flex: 0 0 auto;
      cursor: pointer;
      color: #dbe8fb;
      font-weight: 800;
      line-height: 1.1;
      white-space: nowrap;
      padding: 0.45rem 0.6rem;
      border-radius: 12px;
    }

    .admin-nav__link--menu {
      gap: 0.3rem;
    }

    .admin-nav__link-chevron {
      font-size: 0.72rem;
      line-height: 1;
      transform: translateY(1px);
    }

    .admin-nav__link:hover {
      text-decoration-line: underline;
      text-decoration-color: #ffffff;
      text-decoration-thickness: 2px;
      text-underline-offset: 6px;
    }

    .admin-nav__link--active {
      color: #ffffff;
      background: rgba(255, 255, 255, 0.14);
      box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.18);
      text-decoration: none;
    }

    .admin-nav__account {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 0.45rem;
    }

    .admin-nav__submenu {
      position: absolute;
      top: calc(100% + 0.55rem);
      left: 0;
      width: min(250px, 92vw);
      border: 1px solid #c4d4ea;
      background: #f9fbff;
      border-radius: 14px;
      padding: 0.4rem;
      z-index: 21;
      box-shadow: 0 12px 28px rgba(16, 53, 101, 0.15);
    }

    .admin-nav__submenu-item {
      width: 100%;
      text-align: left;
      border: 1px solid transparent;
      border-radius: 10px;
      background: transparent;
      color: #134b93;
      font-weight: 800;
      padding: 0.55rem 0.62rem;
      cursor: pointer;
      transition: background-color 0.18s ease, border-color 0.18s ease, color 0.18s ease;
    }

    .admin-nav__submenu-item:hover {
      background: #edf4ff;
      border-color: #c5d8f1;
      color: #0f3f7e;
    }

    .admin-nav__profile {
      border: 1px solid #b9cae3;
      background: #f6f9ff;
      cursor: pointer;
      border-radius: 999px;
      padding: 0.35rem 0.65rem 0.35rem 0.35rem;
      display: inline-flex;
      align-items: center;
      gap: 0.55rem;
      color: #27323b;
    }

    .admin-nav__avatar {
      width: 34px;
      height: 34px;
      border-radius: 999px;
      background: #1b3f6f;
      color: #fafafa;
      display: grid;
      place-items: center;
      font-weight: 900;
      font-size: 0.82rem;
      letter-spacing: 0.08em;
    }

    .admin-nav__profile-text {
      font-weight: 900;
      font-size: 0.9rem;
      max-width: 150px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .admin-nav__chevron {
      color: #7e7e7e;
      font-size: 0.85rem;
    }

    .admin-nav__menu {
      position: absolute;
      right: 0;
      top: calc(100% + 0.6rem);
      width: min(320px, 92vw);
      border: 1px solid #c4d4ea;
      background: #f9fbff;
      border-radius: 14px;
      padding: 0.95rem;
      z-index: 21;
      box-shadow: 0 12px 28px rgba(16, 53, 101, 0.15);
    }

    .admin-nav__menu-header {
      padding-bottom: 0.75rem;
      margin-bottom: 0.75rem;
      border-bottom: 1px solid #d9d9d9;
    }

    .admin-nav__menu-name {
      margin: 0;
      color: #27323b;
      font-weight: 900;
    }

    .admin-nav__menu-email {
      margin: 0.25rem 0 0;
      color: #7e7e7e;
      font-size: 0.85rem;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .admin-nav__menu-actions {
      display: flex;
      justify-content: flex-end;
    }

    .admin-nav__menu-logout {
      border-radius: 12px;
      padding: 0.65rem 0.85rem;
      font-weight: 900;
      border: 1px solid #9fb9dc;
      background: #f7fafe;
      color: #134b93;
      cursor: pointer;
      transition: background-color 0.18s ease, border-color 0.18s ease, color 0.18s ease, box-shadow 0.18s ease;
      white-space: nowrap;
    }

    .admin-nav__menu-logout:hover {
      background: #edf4ff;
      border-color: #7f9fc8;
      color: #0f3f7e;
      box-shadow: 0 2px 8px rgba(19, 75, 147, 0.12);
    }

    .admin-nav__backdrop {
      position: fixed;
      inset: 0;
      z-index: 19;
      background: transparent;
    }

    @media (max-width: 760px) {
      .admin-nav__inner {
        flex-wrap: wrap;
        align-items: flex-start;
        gap: 0.75rem;
      }

      .admin-nav__links {
        width: 100%;
        flex-wrap: nowrap;
        justify-content: flex-start;
        overflow-x: auto;
        -webkit-overflow-scrolling: touch;
        padding-bottom: 0.15rem;
      }

      .admin-nav__link {
        padding: 0.4rem 0.55rem;
        font-size: 0.83rem;
      }

      .admin-nav__account {
        width: 100%;
        justify-content: space-between;
      }

      .admin-nav__profile {
        margin-left: auto;
      }

      .admin-nav__submenu {
        left: 0;
        width: min(280px, 94vw);
      }
    }

    @media (max-width: 640px) {
      .admin-nav__profile-text {
        max-width: 96px;
      }

      .admin-nav__menu-actions {
        flex-direction: column;
        align-items: stretch;
      }
    }
  `]
})
export class AdminNavbarComponent {
  private readonly router = inject(Router);

  @Input() activePage: AdminActivePage = 'dashboard';

  protected readonly profileMenuOpen = signal(false);
  protected readonly dashboardMenuOpen = signal(false);
  protected readonly adminDisplayName = signal(localStorage.getItem('authName') || 'Admin');
  protected readonly adminEmail = signal(localStorage.getItem('authEmail') || '');

  toggleProfileMenu() {
    this.dashboardMenuOpen.set(false);
    this.profileMenuOpen.update((open) => !open);
  }

  toggleDashboardMenu() {
    this.profileMenuOpen.set(false);
    this.dashboardMenuOpen.update((open) => !open);
  }

  closeProfileMenu() {
    this.profileMenuOpen.set(false);
  }

  closeAllMenus() {
    this.profileMenuOpen.set(false);
    this.dashboardMenuOpen.set(false);
  }

  adminInitials() {
    const parts = this.adminDisplayName().trim().split(/\s+/).filter(Boolean);
    if (!parts.length) {
      return 'AD';
    }

    const first = parts[0][0] || 'A';
    const last = parts.length > 1 ? parts[parts.length - 1][0] || '' : '';
    return `${first}${last}`.toUpperCase();
  }

  goHome() {
    this.closeAllMenus();
    this.router.navigateByUrl('/admin-home');
  }

  goToChats() {
    this.closeAllMenus();
    this.router.navigateByUrl('/admin-chats');
  }

  goToAuctions() {
    this.closeAllMenus();
    this.router.navigateByUrl('/admin-auctions');
  }

  openDashboardAction(action: DashboardQuickAction) {
    this.closeAllMenus();
    this.router.navigate(['/admin-home'], { queryParams: { adminAction: action } });
  }

  logout() {
    this.closeAllMenus();
    localStorage.removeItem('authToken');
    localStorage.removeItem('authRole');
    localStorage.removeItem('authEmail');
    localStorage.removeItem('authName');
    this.router.navigateByUrl('/');
  }
}
