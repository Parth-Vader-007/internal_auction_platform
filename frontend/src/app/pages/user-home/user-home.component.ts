import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { ApiService, NotificationDto, UserInfoPayload } from '../../service/api.service';
import { UserNavbarComponent } from '../../components/user-navbar/user-navbar.component';

@Component({
  selector: 'app-user-home',
  standalone: true,
  imports: [CommonModule, UserNavbarComponent],
  template: `
    <div class="user-home">
      <app-user-navbar activePage="dashboard"></app-user-navbar>

      <main class="dashboard">
        <div class="dashboard__container">
          <header class="dashboard__header">
        <div>
          <p class="dashboard__kicker">User dashboard</p>
          <h1>Welcome back, {{ displayName() }}</h1>
          <p class="dashboard__subtitle">
            Manage your profile details and keep track of your latest notifications.
          </p>
        </div>
      </header>

      <section class="dashboard__grid dashboard__grid--studio">
        <section class="profile-studio" aria-labelledby="profile-title">
          <header class="profile-studio__head">
            <div class="profile-studio__identity">
              <span class="profile-studio__avatar" aria-hidden="true">{{ avatarInitials() }}</span>
              <div>
                <p class="profile-studio__kicker">Profile workspace</p>
                <h2 id="profile-title">{{ displayName() }}</h2>
                <p class="profile-studio__email">{{ email() || 'Email not set' }}</p>
              </div>
            </div>

            <button class="primary-button profile-studio__head-action" type="button" *ngIf="!isEditing()" (click)="isEditing.set(true)">
              Edit profile
            </button>
          </header>

          <div *ngIf="!isEditing()" class="profile-studio__grid">
            <article class="profile-stat">
              <p class="profile-stat__label">Full name</p>
              <p class="profile-stat__value">{{ displayName() }}</p>
            </article>
            <article class="profile-stat">
              <p class="profile-stat__label">Account email</p>
              <p class="profile-stat__value">{{ email() || 'Not set' }}</p>
            </article>
            <article class="profile-stat">
              <p class="profile-stat__label">Date of birth</p>
              <p class="profile-stat__value">{{ formattedDob() }}</p>
            </article>
            <article class="profile-stat">
              <p class="profile-stat__label">Kogbucks</p>
              <p class="profile-stat__value">
                {{ kogbucks() }}
                <span class="hold-badge" *ngIf="hold()">On Hold</span>
              </p>
            </article>
          </div>

          <form *ngIf="isEditing()" class="profile-form profile-form--studio" (submit)="$event.preventDefault()">
            <label class="field">
              <span>Email</span>
              <input type="email" [value]="email()" disabled />
            </label>

            <div class="grid-two">
              <label class="field">
                <span>First name</span>
                <input
                  type="text"
                  placeholder="First name"
                  [value]="firstName()"
                  (input)="firstName.set(($any($event.target).value || '').trim())"
                />
              </label>

              <label class="field">
                <span>Last name</span>
                <input
                  type="text"
                  placeholder="Last name"
                  [value]="lastName()"
                  (input)="lastName.set(($any($event.target).value || '').trim())"
                />
              </label>
            </div>

            <div class="grid-two">
              <label class="field">
                <span>Date of birth</span>
                <input
                  type="date"
                  [value]="dateOfBirth()"
                  (input)="dateOfBirth.set($any($event.target).value)"
                />
              </label>

              <label class="field">
                <span>Kogbucks balance</span>
                <input type="number" [value]="kogbucks()" disabled />
                <span class="hold-badge" *ngIf="hold()">On Hold</span>
              </label>
            </div>

            <div class="form-actions">
              <button class="primary-button" type="button" [disabled]="loading()" (click)="saveProfile()">
                {{ loading() ? 'Saving...' : 'Save changes' }}
              </button>
              <button class="ghost-button" type="button" (click)="cancelEdit()">Cancel</button>
            </div>

            <p class="status" [class.status--error]="statusKind() === 'error'">
              {{ statusMessage() }}
            </p>
          </form>
        </section>

        <section class="inbox-studio" aria-labelledby="inbox-title">
          <header class="inbox-studio__head">
            <div>
              <h2 id="inbox-title">Notification inbox</h2>
              <p class="inbox-studio__subtitle">Real-time updates for bids, wins, and invites.</p>
            </div>

            <div class="inbox-studio__meta">
              <span class="pill" *ngIf="notificationUnreadCount() > 0">{{ notificationUnreadCount() }} unread</span>
              <span class="pill pill--soft" *ngIf="notificationsTotal() > 0">{{ notificationsTotal() }} total</span>
              <button
                class="ghost-button inbox-header-button"
                type="button"
                [disabled]="notificationUnreadCount() === 0"
                (click)="markAllNotificationsRead()"
              >
                Mark all read
              </button>
            </div>
          </header>

          <div class="notification-settings inbox-studio__settings">
            <div class="notification-settings__row">
              <label style="display: flex; align-items: center; gap: 0.5em;">
                <span>Email notifications</span>
                <button
                  class="notification-settings__toggle"
                  type="button"
                  role="switch"
                  [class.notification-settings__toggle--on]="notificationEmailEnabled()"
                  [attr.aria-checked]="notificationEmailEnabled()"
                  [disabled]="notificationSettingsLoading()"
                  [attr.aria-label]="notificationEmailEnabled() ? 'Email notifications enabled' : 'Email notifications disabled'"
                  (click)="updateEmailNotificationSetting(!notificationEmailEnabled())"
                >
                  <span class="notification-settings__toggle-mark notification-settings__toggle-mark--i">I</span>
                  <span class="notification-settings__toggle-mark notification-settings__toggle-mark--o">O</span>
                  <span class="notification-settings__toggle-thumb" aria-hidden="true"></span>
                </button>
              </label>
            </div>
            <p><strong>Select which notifications you want to receive (in-app always, email only if enabled above):</strong></p>
            <div class="notification-settings__row">
              <label>
                <input type="checkbox"
                  [checked]="notificationOutbidEnabled()"
                  [disabled]="notificationSettingsLoading()"
                  (change)="updateNotificationSetting('OUTBID', $any($event.target).checked)"
                />
                Outbid notifications
              </label>
            </div>
            <div class="notification-settings__row">
              <label>
                <input type="checkbox"
                  [checked]="notificationWinnerEnabled()"
                  [disabled]="notificationSettingsLoading()"
                  (change)="updateNotificationSetting('WINNER', $any($event.target).checked)"
                />
                Winner notifications
              </label>
            </div>
            <div class="notification-settings__row">
              <label>
                <input type="checkbox"
                  [checked]="notificationInviteEnabled()"
                  [disabled]="notificationSettingsLoading()"
                  (change)="updateNotificationSetting('INVITE', $any($event.target).checked)"
                />
                Invite notifications
              </label>
            </div>
            <div class="notification-settings__row">
              <label>
                <input type="checkbox"
                  [checked]="notificationGiftCardWinnerEnabled()"
                  [disabled]="notificationSettingsLoading()"
                  (change)="updateNotificationSetting('GIFT_CARD_WINNER', $any($event.target).checked)"
                />
                Gift card winner notifications
              </label>
            </div>
            <div class="form-actions" style="margin-top: 0.6rem;">
              <button
                class="primary-button"
                type="button"
                [disabled]="notificationSettingsLoading() || !notificationSettingsDirty()"
                (click)="saveNotificationPreferences()"
              >
                {{ notificationSettingsLoading() ? 'Saving...' : 'Save preferences' }}
              </button>
            </div>
            <p class="notification-settings__hint">
              {{ notificationSettingsLoading() ? 'Saving preference...' : notificationSettingsDirty() ? 'You have unsaved changes.' : 'Your preferences are saved.' }}
            </p>
            <p class="status" *ngIf="notificationSettingsSavedMessage()">
              {{ notificationSettingsSavedMessage() }}
            </p>
            <p class="status status--error" *ngIf="notificationSettingsError()">
              {{ notificationSettingsError() }}
            </p>
          </div>

          <p class="status" *ngIf="notificationsLoading()">Loading notifications...</p>
          <p class="status status--error" *ngIf="!notificationsLoading() && notificationsError()">
            {{ notificationsError() }}
          </p>
          <div class="notification-empty" *ngIf="!notificationsLoading() && !notificationsError() && notifications().length === 0">
            <p class="notification-empty__title">No notifications yet</p>
            <p class="notification-empty__subtitle">Once bids, wins, invites, and announcements happen, they will show up here.</p>
          </div>

          <div class="notification-list notification-stream" *ngIf="!notificationsLoading() && notifications().length > 0">
            <article
              class="notification-item"
              *ngFor="let notification of notifications()"
              [class.notification-item--outbid]="notification.type === 'OUTBID'"
              [class.notification-item--winner]="notification.type === 'WINNER' || notification.type === 'GIFT_CARD_WINNER'"
              [class.notification-item--invite]="notification.type === 'INVITE' || notification.type === 'AUCTION_ANNOUNCEMENT'"
              [class.notification-item--unread]="!notification.read"
              [class.notification-item--read]="notification.read"
            >
              <div class="notification-item__content">
                <div class="notification-item__meta">
                  <span
                    class="notification-type"
                    [class.notification-type--outbid]="notification.type === 'OUTBID'"
                    [class.notification-type--winner]="notification.type === 'WINNER' || notification.type === 'GIFT_CARD_WINNER'"
                    [class.notification-type--invite]="notification.type === 'INVITE' || notification.type === 'AUCTION_ANNOUNCEMENT'"
                  >
                    {{ notification.type === 'OUTBID' ? 'Outbid' : notification.type === 'WINNER' ? 'Winner' : notification.type === 'GIFT_CARD_WINNER' ? 'Gift card winner' : notification.type === 'AUCTION_ANNOUNCEMENT' ? 'Announcement' : 'Invite' }}
                  </span>
                  <span class="notification-item__dot" *ngIf="!notification.read"></span>
                  <p class="notification-item__time">{{ notification.createdAt | date : 'short' }}</p>
                </div>
                <p class="notification-item__title">{{ notification.title }}</p>
                <p class="notification-item__message">{{ notification.message }}</p>
              </div>

              <button
                class="ghost-button notification-item__action"
                type="button"
                [disabled]="notification.read"
                (click)="markNotificationRead(notification._id)"
              >
                {{ notification.read ? 'Read' : 'Mark read' }}
              </button>
            </article>

            <div class="notification-list__more" *ngIf="notificationsHasMore()">
              <button
                class="ghost-button notification-load-more"
                type="button"
                [disabled]="notificationsLoadingMore()"
                (click)="loadMoreNotifications()"
              >
                {{ notificationsLoadingMore() ? 'Loading...' : 'Load more' }}
              </button>
            </div>
          </div>
        </section>
      </section>
        </div>
      </main>
    </div>
  `,
  styleUrls: ['../../app.css', './user-home.component.css']
})
export class UserHomeComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private notificationsInterval: ReturnType<typeof setInterval> | null = null;

  protected readonly displayName = signal(localStorage.getItem('authName') || 'User');
  protected readonly email = signal(localStorage.getItem('authEmail') || '');
  protected readonly firstName = signal('');
  protected readonly lastName = signal('');
  protected readonly dateOfBirth = signal('');
  protected readonly kogbucks = signal(0);
  protected readonly hold = signal(false);
  protected readonly isEditing = signal(false);
  protected readonly statusMessage = signal('');
  protected readonly statusKind = signal<'success' | 'error' | 'info'>('info');
  protected readonly loading = signal(false);

  protected readonly notifications = signal<NotificationDto[]>([]);
  protected readonly notificationUnreadCount = signal(0);
  protected readonly notificationsLoading = signal(false);
  protected readonly notificationsError = signal('');
  protected readonly notificationEmailEnabled = signal(false);
  protected readonly notificationOutbidEnabled = signal(true);
  protected readonly notificationWinnerEnabled = signal(true);
  protected readonly notificationInviteEnabled = signal(true);
  protected readonly notificationGiftCardWinnerEnabled = signal(true);
  protected readonly notificationSettingsLoading = signal(false);
  protected readonly notificationSettingsError = signal('');
  protected readonly notificationSettingsSavedMessage = signal('');
  protected readonly notificationSettingsDirty = signal(false);
  protected readonly notificationsTotal = signal(0);
  protected readonly notificationsHasMore = signal(false);
  protected readonly notificationsLoadingMore = signal(false);

  constructor() {
    this.loadFromLocal();
    this.refreshFromServer();
  }

  ngOnInit() {
    this.loadNotificationSettings();
    this.loadNotifications();
    this.startNotificationsPolling();
  }

  ngOnDestroy() {
    this.stopNotificationsPolling();
  }

  formattedDob() {
    const value = this.dateOfBirth();
    if (!value) {
      return 'Not provided';
    }
    const [year, month, day] = value.split('-').map((part) => parseInt(part, 10));
    if (!year || !month || !day) {
      return value;
    }
    const localDate = new Date(year, month - 1, day);
    return localDate.toLocaleDateString();
  }

  loadFromLocal() {
    const raw = localStorage.getItem('userProfile');
    if (!raw) {
      this.statusMessage.set('Add your details to personalize your dashboard.');
      this.statusKind.set('info');
      return;
    }

    try {
      const parsed = JSON.parse(raw) as Partial<UserInfoPayload>;
      if (parsed.email && this.email() && parsed.email !== this.email()) {
        return;
      }
      this.firstName.set(parsed.firstName || '');
      this.lastName.set(parsed.lastName || '');
      this.syncDisplayName(parsed.firstName, parsed.lastName);
      this.dateOfBirth.set(this.normalizeDate(parsed.dateOfBirth));
      this.kogbucks.set(typeof parsed.kogbucks === 'number' ? parsed.kogbucks : 0);
      this.statusMessage.set('Draft restored from your last session.');
      this.statusKind.set('info');
    } catch {
      this.statusMessage.set('Add your details to personalize your dashboard.');
      this.statusKind.set('info');
    }
  }

  cancelEdit() {
    this.isEditing.set(false);
    this.statusMessage.set('Review your info before saving changes.');
    this.statusKind.set('info');
  }

  saveProfile() {
    if (!this.email()) {
      this.statusMessage.set('No account email found. Please sign in again.');
      this.statusKind.set('error');
      return;
    }

    if (!this.firstName() || !this.lastName() || !this.dateOfBirth()) {
      this.statusMessage.set('First name, last name, and date of birth are required.');
      this.statusKind.set('error');
      return;
    }

    const payload: UserInfoPayload = {
      email: this.email().toLowerCase(),
      firstName: this.firstName(),
      lastName: this.lastName(),
      dateOfBirth: this.dateOfBirth()
    };

    this.loading.set(true);
    this.statusMessage.set('Saving your profile...');
    this.statusKind.set('info');

    this.api.upsertUserInfo(payload).subscribe({
      next: (res: any) => {
        localStorage.setItem('userProfile', JSON.stringify(res.user));
        this.syncDisplayName(res.user.firstName, res.user.lastName);
        this.isEditing.set(false);
        this.statusMessage.set(res.message || 'Profile updated.');
        this.statusKind.set('success');
        this.loading.set(false);
      },
      error: (err: any) => {
        const message = err?.error?.message || 'Unable to save profile. Try again.';
        this.statusMessage.set(message);
        this.statusKind.set('error');
        this.loading.set(false);
      }
    });
  }

  avatarInitials() {
    const first = (this.firstName() || this.displayName() || 'User').trim();
    const last = (this.lastName() || '').trim();

    const firstInitial = first ? first[0] : 'U';
    const lastInitial = last ? last[0] : '';
    return (firstInitial + lastInitial).toUpperCase();
  }

  loadNotificationSettings() {
    this.notificationSettingsLoading.set(true);
    this.notificationSettingsError.set('');

    this.api.getNotificationSettings().subscribe({
      next: (res: any) => {
        this.notificationEmailEnabled.set(res?.emailNotificationsEnabled ?? this.notificationEmailEnabled());
        this.notificationOutbidEnabled.set(res?.outbidNotificationsEnabled ?? this.notificationOutbidEnabled());
        this.notificationWinnerEnabled.set(res?.winnerNotificationsEnabled ?? this.notificationWinnerEnabled());
        this.notificationInviteEnabled.set(res?.inviteNotificationsEnabled ?? this.notificationInviteEnabled());
        this.notificationGiftCardWinnerEnabled.set(
          res?.giftCardWinnerNotificationsEnabled ?? this.notificationGiftCardWinnerEnabled()
        );
        this.notificationSettingsDirty.set(false);
        this.notificationSettingsSavedMessage.set('');
        this.notificationSettingsLoading.set(false);
      },
      error: () => {
        this.notificationSettingsError.set('Failed to load notification settings.');
        this.notificationSettingsLoading.set(false);
      }
    });
  }

  updateEmailNotificationSetting(nextValue: boolean) {
    if (this.notificationSettingsLoading()) {
      return;
    }

    this.notificationEmailEnabled.set(nextValue);
    this.notificationSettingsDirty.set(true);
    this.notificationSettingsError.set('');
    this.notificationSettingsSavedMessage.set('');
  }

  updateNotificationSetting(type: 'OUTBID' | 'WINNER' | 'INVITE' | 'GIFT_CARD_WINNER', nextValue: boolean) {
    if (this.notificationSettingsLoading()) {
      return;
    }

    if (type === 'OUTBID') this.notificationOutbidEnabled.set(nextValue);
    if (type === 'WINNER') this.notificationWinnerEnabled.set(nextValue);
    if (type === 'INVITE') this.notificationInviteEnabled.set(nextValue);
    if (type === 'GIFT_CARD_WINNER') this.notificationGiftCardWinnerEnabled.set(nextValue);

    this.notificationSettingsDirty.set(true);
    this.notificationSettingsError.set('');
    this.notificationSettingsSavedMessage.set('');
  }

  saveNotificationPreferences() {
    if (this.notificationSettingsLoading() || !this.notificationSettingsDirty()) {
      return;
    }

    this.notificationSettingsLoading.set(true);
    this.notificationSettingsError.set('');
    this.notificationSettingsSavedMessage.set('');

    this.api.updateNotificationSettings({
      emailNotificationsEnabled: this.notificationEmailEnabled(),
      outbidNotificationsEnabled: this.notificationOutbidEnabled(),
      winnerNotificationsEnabled: this.notificationWinnerEnabled(),
      inviteNotificationsEnabled: this.notificationInviteEnabled(),
      giftCardWinnerNotificationsEnabled: this.notificationGiftCardWinnerEnabled(),
    }).subscribe({
      next: (res: any) => {
        this.notificationEmailEnabled.set(res?.emailNotificationsEnabled ?? this.notificationEmailEnabled());
        this.notificationOutbidEnabled.set(res?.outbidNotificationsEnabled ?? this.notificationOutbidEnabled());
        this.notificationWinnerEnabled.set(res?.winnerNotificationsEnabled ?? this.notificationWinnerEnabled());
        this.notificationInviteEnabled.set(res?.inviteNotificationsEnabled ?? this.notificationInviteEnabled());
        this.notificationGiftCardWinnerEnabled.set(
          res?.giftCardWinnerNotificationsEnabled ?? this.notificationGiftCardWinnerEnabled()
        );
        this.notificationSettingsDirty.set(false);
        this.notificationSettingsSavedMessage.set('Notification preferences saved.');
        this.notificationSettingsLoading.set(false);
      },
      error: () => {
        this.notificationSettingsError.set('Failed to save notification preferences.');
        this.notificationSettingsLoading.set(false);
      }
    });
  }

  loadMoreNotifications() {
    if (this.notificationsLoading() || this.notificationsLoadingMore() || !this.notificationsHasMore()) {
      return;
    }

    this.loadNotifications({ append: true, limit: 5 });
  }

  loadNotifications(options: { silent?: boolean; append?: boolean; limit?: number } = {}) {
    const { silent = false, append = false, limit } = options;
    const email = (this.email() || '').trim().toLowerCase();

    if (!email) {
      this.notifications.set([]);
      this.notificationUnreadCount.set(0);
      this.notificationsError.set('');
      this.notificationsTotal.set(0);
      this.notificationsHasMore.set(false);
      this.notificationsLoadingMore.set(false);
      return;
    }

    if (append) {
      this.notificationsLoadingMore.set(true);
      this.notificationsError.set('');
    } else if (!silent) {
      this.notificationsLoading.set(true);
      this.notificationsError.set('');
    }

    const currentCount = this.notifications().length;
    const requestLimit =
      typeof limit === 'number'
        ? limit
        : append
          ? 5
          : Math.max(currentCount, 10);
    const requestSkip = append ? currentCount : 0;

    this.api.getMyNotifications({ unreadOnly: false, limit: requestLimit, skip: requestSkip }).subscribe({
      next: (res) => {
        const incoming = res.notifications || [];

        if (append) {
          this.notifications.update((current) => [...current, ...incoming]);
        } else {
          this.notifications.set(incoming);
        }

        const total =
          typeof res.total === 'number'
            ? res.total
            : this.notifications().length;

        this.notificationsTotal.set(total);
        this.notificationsHasMore.set(this.notifications().length < total);
        this.notificationUnreadCount.set(
          typeof res.unreadCount === 'number'
            ? res.unreadCount
            : this.notifications().filter((entry) => !entry.read).length
        );
        this.notificationsError.set('');

        if (append) {
          this.notificationsLoadingMore.set(false);
        }

        if (!silent && !append) {
          this.notificationsLoading.set(false);
        }
      },
      error: () => {
        if (append) {
          this.notificationsLoadingMore.set(false);
          this.notificationsError.set('Failed to load more notifications.');
        }

        if (!silent && !append) {
          this.notificationsError.set('Failed to load notifications.');
          this.notificationsLoading.set(false);
        }
      }
    });
  }

  markNotificationRead(notificationId: string) {
    if (!notificationId) {
      return;
    }

    this.api.markNotificationRead(notificationId).subscribe({
      next: () => {
        this.loadNotifications({ silent: true });
      },
      error: () => {
        this.notificationsError.set('Failed to update notification.');
      }
    });
  }

  markAllNotificationsRead() {
    if (this.notificationUnreadCount() === 0) {
      return;
    }

    this.api.markAllNotificationsRead().subscribe({
      next: () => {
        this.notifications.update((current) => current.map((entry) => ({ ...entry, read: true })));
        this.notificationUnreadCount.set(0);
        this.loadNotifications({ silent: true });
      },
      error: () => {
        this.notificationsError.set('Failed to update notifications.');
      }
    });
  }

  private startNotificationsPolling() {
    this.stopNotificationsPolling();

    if (!this.email()) {
      return;
    }

    this.notificationsInterval = setInterval(() => {
      this.loadNotifications({ silent: true });
    }, 8000);
  }

  private stopNotificationsPolling() {
    if (this.notificationsInterval) {
      clearInterval(this.notificationsInterval);
      this.notificationsInterval = null;
    }
  }

  private refreshFromServer() {
    const email = (this.email() || '').trim().toLowerCase();
    if (!email) {
      return;
    }

    this.api.getUserInfoByEmail(email).subscribe({
      next: (res: any) => {
        const user = res?.user;
        if (!user) {
          return;
        }

        localStorage.setItem('userProfile', JSON.stringify(user));
        this.firstName.set(user.firstName || '');
        this.lastName.set(user.lastName || '');
        this.syncDisplayName(user.firstName, user.lastName);
        this.dateOfBirth.set(this.normalizeDate(user.dateOfBirth));
        this.kogbucks.set(typeof user.kogbucks === 'number' ? user.kogbucks : 0);
        this.hold.set(!!(user as any).hold);
      },
      error: () => {
        // If the profile isn't created yet or auth fails, keep local cached values.
      }
    });
  }

  private normalizeDate(value?: string) {
    if (!value) {
      return '';
    }
    if (value.includes('T')) {
      return value.split('T')[0];
    }
    return value;
  }

  private syncDisplayName(firstName?: string, lastName?: string) {
    const nextDisplayName = [firstName, lastName].filter(Boolean).join(' ').trim();
    if (!nextDisplayName) {
      return;
    }

    this.displayName.set(nextDisplayName);
    localStorage.setItem('authName', nextDisplayName);
  }
}

