import { CommonModule } from '@angular/common';
import { Component, Input, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

type UserActivePage = 'dashboard' | 'auctions' | 'wishlist';

@Component({
  selector: 'app-user-navbar',
  standalone: true,
  imports: [CommonModule],
  template: `
    <nav class="user-nav" aria-label="Primary">
      <div class="user-nav__inner">
        <button class="user-nav__brand" type="button" (click)="goHome()">
          <img class="user-nav__brand-logo" src="kogblock.png" alt="Kogblock logo" />
        </button>

        <div class="user-nav__account">
          <div class="user-nav__links" aria-label="User pages">
            <button
              class="user-nav__link"
              type="button"
              [class.user-nav__link--active]="activePage === 'dashboard'"
              (click)="goHome()"
            >
              Dashboard
            </button>
            <button
              class="user-nav__link"
              type="button"
              [class.user-nav__link--active]="activePage === 'auctions'"
              (click)="goToAuctions()"
            >
              Auctions
            </button>
            <button
              class="user-nav__link"
              type="button"
              [class.user-nav__link--active]="activePage === 'wishlist'"
              (click)="goToWishlist()"
            >
              Wishlist
            </button>
          </div>

          <button
            class="user-nav__profile"
            type="button"
            aria-haspopup="menu"
            [attr.aria-expanded]="profileMenuOpen()"
            (click)="toggleProfileMenu()"
          >
            <span class="user-nav__avatar" aria-hidden="true">{{ userInitials() }}</span>
            <span class="user-nav__profile-text">{{ displayName() }}</span>
            <span class="user-nav__chevron" aria-hidden="true">▾</span>
          </button>

          <div class="user-nav__menu" *ngIf="profileMenuOpen()" role="menu" aria-label="Account">
            <div class="user-nav__menu-header">
              <p class="user-nav__menu-name">{{ displayName() }}</p>
              <p class="user-nav__menu-email">{{ email() || 'No email set' }}</p>
            </div>

            <div class="user-nav__menu-actions">
              <button class="user-nav__menu-logout" type="button" (click)="logout()">
                Log out
              </button>
            </div>
          </div>
        </div>
      </div>
    </nav>

    <div
      class="user-nav__backdrop"
      *ngIf="profileMenuOpen()"
      aria-hidden="true"
      (click)="closeProfileMenu()"
    ></div>
  `,
  styles: [`
    :host {
      display: block;
    }

    .user-nav {
      position: sticky;
      top: 0;
      z-index: 20;
      background: #134b93;
      border-bottom: 1px solid #134b93;
    }

    .user-nav__inner {
      max-width: 1640px;
      margin: 0 auto;
      padding: 0.85rem clamp(1rem, 2.2vw, 2.5rem);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
    }

    .user-nav__brand {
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

    .user-nav__brand-logo {
      height: 44px;
      width: auto;
      display: block;
    }

    .user-nav__account {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 0.45rem;
    }

    .user-nav__links {
      display: flex;
      align-items: center;
      gap: 0.25rem;
    }

    .user-nav__link {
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

    .user-nav__link:hover {
      text-decoration-line: underline;
      text-decoration-color: #ffffff;
      text-decoration-thickness: 2px;
      text-underline-offset: 6px;
    }

    .user-nav__link--active {
      color: #ffffff;
      background: rgba(255, 255, 255, 0.14);
      box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.18);
      text-decoration: none;
    }

    .user-nav__profile {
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

    .user-nav__avatar {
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

    .user-nav__profile-text {
      font-weight: 900;
      font-size: 0.9rem;
      max-width: 150px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .user-nav__chevron {
      color: #7e7e7e;
      font-size: 0.85rem;
    }

    .user-nav__menu {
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

    .user-nav__menu-header {
      padding-bottom: 0.75rem;
      margin-bottom: 0.75rem;
      border-bottom: 1px solid #d9d9d9;
    }

    .user-nav__menu-name {
      margin: 0;
      color: #27323b;
      font-weight: 900;
    }

    .user-nav__menu-email {
      margin: 0.25rem 0 0;
      color: #7e7e7e;
      font-size: 0.85rem;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .user-nav__menu-actions {
      display: flex;
      justify-content: flex-end;
    }

    .user-nav__menu-logout {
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

    .user-nav__menu-logout:hover {
      background: #edf4ff;
      border-color: #7f9fc8;
      color: #0f3f7e;
      box-shadow: 0 2px 8px rgba(19, 75, 147, 0.12);
    }

    .user-nav__backdrop {
      position: fixed;
      inset: 0;
      z-index: 19;
      background: transparent;
    }

    @media (max-width: 760px) {
      .user-nav__inner {
        flex-wrap: wrap;
        align-items: flex-start;
        gap: 0.75rem;
      }

      .user-nav__links {
        width: 100%;
        flex-wrap: nowrap;
        justify-content: flex-start;
        overflow-x: auto;
        -webkit-overflow-scrolling: touch;
        padding-bottom: 0.15rem;
      }

      .user-nav__link {
        padding: 0.4rem 0.55rem;
        font-size: 0.83rem;
      }

      .user-nav__account {
        width: 100%;
        justify-content: space-between;
      }

      .user-nav__profile {
        margin-left: auto;
      }
    }

    @media (max-width: 640px) {
      .user-nav__profile-text {
        max-width: 96px;
      }

      .user-nav__menu-actions {
        flex-direction: column;
        align-items: stretch;
      }
    }
  `]
})
export class UserNavbarComponent {
  private readonly router = inject(Router);

  @Input() activePage: UserActivePage = 'dashboard';

  protected readonly profileMenuOpen = signal(false);
  protected readonly displayName = signal(localStorage.getItem('authName') || 'User');
  protected readonly email = signal(localStorage.getItem('authEmail') || '');

  toggleProfileMenu() {
    this.syncAuthFromStorage();
    this.profileMenuOpen.update((open) => !open);
  }

  closeProfileMenu() {
    this.profileMenuOpen.set(false);
  }

  userInitials() {
    const parts = this.displayName().trim().split(/\s+/).filter(Boolean);
    if (!parts.length) {
      return 'US';
    }

    const first = parts[0][0] || 'U';
    const last = parts.length > 1 ? parts[parts.length - 1][0] || '' : '';
    return `${first}${last}`.toUpperCase();
  }

  goHome() {
    this.closeProfileMenu();
    this.router.navigateByUrl('/user-home');
  }

  goToAuctions() {
    this.closeProfileMenu();
    this.router.navigateByUrl('/auctions');
  }

  goToWishlist() {
    this.closeProfileMenu();
    this.router.navigateByUrl('/wishlist');
  }

  logout() {
    this.closeProfileMenu();
    localStorage.removeItem('authToken');
    localStorage.removeItem('authRole');
    localStorage.removeItem('authEmail');
    localStorage.removeItem('authName');
    this.router.navigateByUrl('/');
  }

  private syncAuthFromStorage() {
    this.displayName.set(localStorage.getItem('authName') || 'User');
    this.email.set(localStorage.getItem('authEmail') || '');
  }
}
