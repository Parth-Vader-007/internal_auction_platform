import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService, ItemDto, NotificationDto } from '../../service/api.service';
import { UserNavbarComponent } from '../../components/user-navbar/user-navbar.component';
import {
  CreateWishlistEntryInput,
  WishlistEntry,
  WishlistResponse,
  WishlistService
} from '../../service/wishlist.service';

@Component({
  selector: 'app-wishlist',
  standalone: true,
  imports: [CommonModule, UserNavbarComponent],
  template: `
    <app-user-navbar *ngIf="authRole() === 'user'" activePage="wishlist"></app-user-navbar>

    <div class="page">
      <div class="hero">
        <div class="hero__row">
          <div>
            <h1>Wishlist</h1>
            <p *ngIf="!viewingAsAdmin()">Create wishlist items and save them to your account.</p>
            <p *ngIf="viewingAsAdmin()">Viewing wishlist items for {{ currentWishlistEmail() }}.</p>
          </div>
          <div class="hero__actions">
            <div class="notification-shell" *ngIf="authRole() === 'user' && userEmail()">
              <button
                class="ghost-button notification-bell"
                type="button"
                (click)="toggleNotificationsPanel()"
                [attr.aria-expanded]="notificationsPanelOpen()"
                aria-controls="wishlist-notifications-popover"
              >
                <span class="notification-bell__label">Notifications</span>
                <span class="notification-bell__count" *ngIf="notificationUnreadCount() > 0">
                  {{ notificationUnreadCount() }}
                </span>
              </button>

              <div
                class="notification-popover"
                id="wishlist-notifications-popover"
                *ngIf="notificationsPanelOpen()"
              >
                <div class="notification-popover__head">
                  <h3>Recent notifications</h3>
                  <button
                    class="link-button"
                    type="button"
                    [disabled]="notificationUnreadCount() === 0"
                    (click)="markAllNotificationsRead()"
                  >
                    Mark all read
                  </button>
                </div>

                <p class="notification-popover__state" *ngIf="notificationsLoading()">Loading notifications...</p>
                <p
                  class="notification-popover__state notification-popover__state--error"
                  *ngIf="!notificationsLoading() && notificationsError()"
                >
                  {{ notificationsError() }}
                </p>
                <p
                  class="notification-popover__state"
                  *ngIf="!notificationsLoading() && !notificationsError() && notifications().length === 0"
                >
                  No notifications yet.
                </p>

                <div class="notification-popover__list" *ngIf="!notificationsLoading() && notifications().length > 0">
                  <article
                    class="notification-popover__item"
                    *ngFor="let notification of notifications()"
                    [class.notification-popover__item--unread]="!notification.read"
                  >
                    <div class="notification-popover__item-main">
                      <p class="notification-popover__item-title">{{ notification.title }}</p>
                      <p class="notification-popover__item-message">{{ notification.message }}</p>
                      <p class="notification-popover__item-time">{{ notification.createdAt | date : 'short' }}</p>
                    </div>
                    <button
                      class="ghost-button notification-popover__action"
                      type="button"
                      *ngIf="!notification.read"
                      (click)="markNotificationRead(notification._id)"
                    >
                      Mark read
                    </button>
                  </article>
                </div>
              </div>
            </div>
            <button class="ghost-button" type="button" *ngIf="authRole() === 'admin'" (click)="goBack()">Back to homepage</button>
          </div>
        </div>
      </div>

      <div class="status" *ngIf="loading()">Loading wishlist...</div>
      <div class="status error" *ngIf="errorMsg()">{{ errorMsg() }}</div>
      <div class="status" *ngIf="successMsg()">{{ successMsg() }}</div>

      <section class="section" *ngIf="!viewingAsAdmin()">
        <div class="section__header">
          <div>
            <h2>My wishlist items</h2>
          </div>
          <div class="section__actions">
            <button class="primary-button" type="button" (click)="toggleCreateForm()">
              Create a new item
            </button>
            <button class="ghost-button" type="button" (click)="toggleSuggestedItemsModal()">
              Items from past auctions
            </button>
          </div>
        </div>

        <div class="form-modal" *ngIf="showCreateForm()" (click)="toggleCreateForm()">
          <div class="form-modal__dialog" (click)="$event.stopPropagation()">
            <div class="form-modal__header">
              <div>
                <p class="section__eyebrow">Create item</p>
                <h2>Add a wishlist item</h2>
              </div>
              <button class="ghost-button form-modal__close" type="button" (click)="toggleCreateForm()">Close</button>
            </div>

            <form class="entry-form entry-form--modal" (submit)="$event.preventDefault()">
              <label class="field">
                <span>Title</span>
                <input
                  type="text"
                  placeholder="MacBook Pro, concert ticket, desk chair..."
                  [value]="entryTitle()"
                  (input)="entryTitle.set(($any($event.target).value || '').trimStart())"
                />
              </label>

              <div class="grid-two">
                <label class="field">
                  <span>Desired price</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="Optional"
                    [value]="entryDesiredPrice()"
                    (input)="entryDesiredPrice.set($any($event.target).value)"
                  />
                </label>

                <label class="field">
                  <span>Image URL</span>
                  <input
                    type="url"
                    placeholder="https://..."
                    [value]="entryImageUrl()"
                    (input)="entryImageUrl.set(($any($event.target).value || '').trim())"
                  />
                </label>
              </div>

              <label class="field">
                <span>Description</span>
                <input
                  type="text"
                  placeholder="What are you looking for?"
                  [value]="entryDescription()"
                  (input)="entryDescription.set(($any($event.target).value || '').trimStart())"
                />
              </label>

              <label class="field">
                <span>Notes</span>
                <input
                  type="text"
                  placeholder="Color, model, seller notes, timing..."
                  [value]="entryNotes()"
                  (input)="entryNotes.set(($any($event.target).value || '').trimStart())"
                />
              </label>

              <div class="form-actions">
                <button class="primary-button" type="button" (click)="createEntry()">
                  {{ creatingEntry() ? 'Saving...' : 'Add to wishlist' }}
                </button>
                <button class="ghost-button" type="button" (click)="resetForm()">Clear</button>
              </div>
            </form>
          </div>
        </div>

        <div class="form-modal" *ngIf="showSuggestedItemsModal()" (click)="toggleSuggestedItemsModal()">
          <div class="form-modal__dialog form-modal__dialog--wide" (click)="$event.stopPropagation()">
            <div class="form-modal__header">
              <div>
                <p class="section__eyebrow">Past auction items</p>
                <h2>Quick add wishlist items</h2>
              </div>
              <button class="ghost-button form-modal__close" type="button" (click)="toggleSuggestedItemsModal()">
                Close
              </button>
            </div>

            <aside class="picker-panel picker-panel--modal">
              <div class="picker-panel__header">
                <div>
                  <p class="section__eyebrow">Quick add</p>
                  <h3>Past auction items</h3>
                </div>
                <p class="section__meta" *ngIf="suggestedItemsLoading()">Loading items...</p>
              </div>

              <div class="filter-bar" *ngIf="suggestedItems().length > 0">
                <label class="field">
                  <span>Filter by category</span>
                  <select
                    [value]="selectedCategory()"
                    (change)="selectedCategory.set(($any($event.target).value || 'all').trim())"
                  >
                    <option value="all">All categories</option>
                    <option value="__uncategorized__" *ngIf="hasUncategorizedSuggestedItems()">
                      Uncategorized
                    </option>
                    <option *ngFor="let category of suggestedCategories()" [value]="category">
                      {{ category }}
                    </option>
                  </select>
                </label>

                <label class="field">
                  <span>Sort</span>
                  <select
                    [value]="selectedSortOrder()"
                    (change)="selectedSortOrder.set(($any($event.target).value || 'newest').trim())"
                  >
                    <option value="newest">Newest to oldest</option>
                    <option value="oldest">Oldest to newest</option>
                  </select>
                </label>
              </div>

              <div class="status error" *ngIf="suggestedItemsError()">{{ suggestedItemsError() }}</div>

              <div class="suggested-row" *ngIf="filteredSuggestedItems().length > 0; else emptySuggestedItems">
                <article class="suggested-card" *ngFor="let item of filteredSuggestedItems()">
                  <img class="suggested-card__img" [src]="item.imageUrl || fallbackImage" [alt]="item.title" />
                  <div class="suggested-card__content">
                    <h4>{{ item.title }}</h4>
                    <p>{{ item.description || 'No description provided.' }}</p>
                    <p class="suggested-card__meta" *ngIf="item.category">Category: {{ item.category }}</p>
                    <button
                      class="primary-button"
                      type="button"
                      [disabled]="isAddingSuggestedItem(item) || isItemAlreadyInWishlist(item)"
                      (click)="addSuggestedItem(item)"
                    >
                      {{
                        isItemAlreadyInWishlist(item)
                          ? 'Already added'
                          : isAddingSuggestedItem(item)
                            ? 'Adding...'
                            : 'Add to wishlist'
                      }}
                    </button>
                  </div>
                </article>
              </div>
            </aside>
          </div>
        </div>
      </section>

      <section class="section">
        <div class="section__header">
          <div *ngIf="viewingAsAdmin()">
            <h2>User wishlist items</h2>
          </div>
          <p class="section__meta">{{ entries().length }} items</p>
        </div>

        <div class="grid" *ngIf="entries().length > 0; else emptyEntries">
          <article class="card" *ngFor="let entry of entries()">
            <img class="img" [src]="entry.imageUrl || fallbackImage" [alt]="entry.title" />
            <div class="content">
              <div class="card__body">
                <h3>{{ entry.title }}</h3>
                <p class="desc">{{ entry.description || 'No description provided.' }}</p>
                <p class="meta meta--price" *ngIf="entry.desiredPrice !== null">
                  Desired price: {{ entry.desiredPrice }}
                </p>
                <p class="notes" *ngIf="entry.notes">{{ entry.notes }}</p>
              </div>
              <div class="card__footer">
              <div class="row">
                <span class="meta meta--date">Added {{ formatDate(entry.createdAt) }}</span>
                <button
                  class="ghost-button"
                  type="button"
                  *ngIf="!viewingAsAdmin()"
                  [disabled]="isRemovingEntry(entry._id)"
                  (click)="removeEntry(entry._id)"
                >
                  {{ isRemovingEntry(entry._id) ? 'Removing...' : 'Remove' }}
                </button>
              </div>
              </div>
            </div>
          </article>
        </div>
      </section>
    </div>

    <ng-template #emptyEntries>
      <p class="empty-state">No wishlist items yet.</p>
    </ng-template>

    <ng-template #emptySuggestedItems>
      <p class="empty-state" *ngIf="!suggestedItemsLoading() && !suggestedItemsError()">
        {{ suggestedItems().length > 0 ? 'No items match the selected category.' : 'No past auction items available.' }}
      </p>
    </ng-template>
  `,
  styleUrls: ['../../app.css', './wishlist.component.css']
})
export class WishlistComponent implements OnInit, OnDestroy {
  private readonly ws = inject(WishlistService);
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly adminRefreshMs = 1000;
  private refreshInterval: ReturnType<typeof setInterval> | null = null;
  private notificationRefreshInterval: ReturnType<typeof setInterval> | null = null;
  private loadRequestId = 0;
  private pendingEntries = new Map<string, WishlistEntry>();
  private cancelledPendingEntryIds = new Set<string>();
  private removingEntryIds = new Set<string>();
  private adminViewRequested = false;

  readonly authRole = signal(localStorage.getItem('authRole') || 'user');
  readonly userEmail = signal(localStorage.getItem('authEmail') || '');

  readonly currentWishlistEmail = signal('');
  readonly loading = signal(true);
  readonly creatingEntry = signal(false);
  readonly errorMsg = signal('');
  readonly successMsg = signal('');
  readonly entries = signal<WishlistEntry[]>([]);

  // Notifications (user-only)
  readonly notifications = signal<NotificationDto[]>([]);
  readonly notificationUnreadCount = signal(0);
  readonly notificationsLoading = signal(false);
  readonly notificationsError = signal('');
  readonly notificationsPanelOpen = signal(false);

  readonly suggestedItems = signal<ItemDto[]>([]);
  readonly suggestedItemsLoading = signal(false);
  readonly suggestedItemsError = signal('');
  readonly selectedCategory = signal('all');
  readonly selectedSortOrder = signal<'newest' | 'oldest'>('newest');
  fallbackImage =
    'https://images.unsplash.com/photo-1516321497487-e288fb19713f?w=900&q=80&auto=format&fit=crop';
  readonly showCreateForm = signal(false);
  readonly showSuggestedItemsModal = signal(false);

  readonly entryTitle = signal('');
  readonly entryDescription = signal('');
  readonly entryImageUrl = signal('');
  readonly entryNotes = signal('');
  readonly entryDesiredPrice = signal('');
  readonly addingSuggestedItemId = signal<string | null>(null);

  readonly viewingAsAdmin = computed(
    () => localStorage.getItem('authRole') === 'admin' && this.adminViewRequested && !!this.currentWishlistEmail()
  );

  readonly isAdminWithoutSelectedUser = computed(
    () => localStorage.getItem('authRole') === 'admin' && !this.currentWishlistEmail()
  );

  readonly suggestedCategories = computed(() => {
    const categories = new Set<string>();
    for (const item of this.suggestedItems()) {
      const category = String(item.category || '').trim();
      if (category) {
        categories.add(category);
      }
    }
    return Array.from(categories).sort((a, b) => a.localeCompare(b));
  });

  readonly hasUncategorizedSuggestedItems = computed(() =>
    this.suggestedItems().some((item) => !String(item.category || '').trim())
  );

  readonly filteredSuggestedItems = computed(() => {
    const category = this.selectedCategory();
    const sortOrder = this.selectedSortOrder();
    const filtered =
      category === 'all'
        ? this.suggestedItems()
        : category === '__uncategorized__'
          ? this.suggestedItems().filter((item) => !String(item.category || '').trim())
          : this.suggestedItems().filter((item) => String(item.category || '').trim() === category);

    return [...filtered].sort((a, b) => {
      const aTime = this.getSuggestedItemTime(a);
      const bTime = this.getSuggestedItemTime(b);
      return sortOrder === 'oldest' ? aTime - bTime : bTime - aTime;
    });
  });

  private getWishlistEmailOverride() {
    return this.viewingAsAdmin() ? this.currentWishlistEmail() : this.userEmail();
  }

  ngOnInit(): void {
    this.route.queryParamMap.subscribe((params) => {
      const queryEmail = String(params.get('email') || '')
        .trim()
        .toLowerCase();
      const stateEmail = String(history.state?.wishlistData?.email || '')
        .trim()
        .toLowerCase();
      this.currentWishlistEmail.set(queryEmail || stateEmail);
      this.adminViewRequested = localStorage.getItem('authRole') === 'admin' && !!queryEmail;
      const preloadedWishlist = this.getPreloadedAdminWishlist();
      if (preloadedWishlist) {
        this.applyWishlist(preloadedWishlist);
        this.loading.set(false);
        this.loadWishlist({ silent: true });
      } else {
        this.loadWishlist();
      }
      this.loadSuggestedItems();
      this.configureAutoRefresh();
      this.loadNotifications();
      this.startNotificationAutoRefresh();
    });
  }

  ngOnDestroy(): void {
    if (this.refreshInterval) {
      clearInterval(this.refreshInterval);
      this.refreshInterval = null;
    }

    this.stopNotificationAutoRefresh();
  }

  loadWishlist(options: { silent?: boolean } = {}) {
    const { silent = false } = options;
    const requestId = ++this.loadRequestId;
    if (!silent) {
      this.loading.set(true);
    }
    this.errorMsg.set('');

    if (this.isAdminWithoutSelectedUser()) {
      this.entries.set([]);
      this.errorMsg.set('Select a user from Admin Home to view a wishlist.');
      this.loading.set(false);
      return;
    }

    this.ws.getWishlist(this.getWishlistEmailOverride()).subscribe({
      next: (wishlist) => {
        if (requestId !== this.loadRequestId) {
          return;
        }
        this.applyWishlist(wishlist);
        this.loading.set(false);
      },
      error: (err) => {
        if (requestId !== this.loadRequestId) {
          return;
        }
        this.errorMsg.set(this.getErrorMessage(err, 'Could not load wishlist.'));
        this.loading.set(false);
      }
    });
  }

  createEntry() {
    this.errorMsg.set('');
    this.successMsg.set('');
    this.creatingEntry.set(true);

    if (this.viewingAsAdmin()) {
      this.errorMsg.set('Admins can only view wishlist items.');
      this.creatingEntry.set(false);
      return;
    }

    const title = this.entryTitle().trim();
    if (!title) {
      this.errorMsg.set('Title is required.');
      this.creatingEntry.set(false);
      return;
    }

    const desiredPrice = this.entryDesiredPrice().trim();
    const payload: CreateWishlistEntryInput = {
      title,
      description: this.entryDescription().trim(),
      imageUrl: this.entryImageUrl().trim(),
      notes: this.entryNotes().trim(),
      desiredPrice: desiredPrice ? Number(desiredPrice) : null
    };

    if (payload.desiredPrice !== null && Number.isNaN(payload.desiredPrice)) {
      this.errorMsg.set('Desired price must be a number.');
      this.creatingEntry.set(false);
      return;
    }

    const tempId = `temp-${Date.now()}`;
    const optimisticEntry: WishlistEntry = {
      _id: tempId,
      title: payload.title,
      description: payload.description || '',
      imageUrl: payload.imageUrl || '',
      notes: payload.notes || '',
      desiredPrice: payload.desiredPrice ?? null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    this.pendingEntries.set(tempId, optimisticEntry);
    this.entries.update((entries) => [optimisticEntry, ...entries]);
    this.resetForm();

    this.ws.createWishlistEntry(payload, this.getWishlistEmailOverride()).subscribe({
      next: (wishlist: any) => {
        if (this.cancelledPendingEntryIds.has(tempId)) {
          this.cancelledPendingEntryIds.delete(tempId);
          this.pendingEntries.delete(tempId);

          const createdEntryId = String(wishlist?.entry?._id || wishlist?.entry?.id || '');
          if (createdEntryId) {
            this.removePersistedEntry(createdEntryId, false);
          } else {
            this.loadWishlist({ silent: true });
          }
          return;
        }

        this.pendingEntries.delete(tempId);
        this.applyWishlist(wishlist);
        this.successMsg.set('Wishlist item added.');
        this.showCreateForm.set(false);
      },
      error: (err) => {
        this.pendingEntries.delete(tempId);
        this.entries.update((entries) => entries.filter((entry) => entry._id !== tempId));
        this.errorMsg.set(this.getErrorMessage(err, 'Failed to create wishlist item.'));
        this.successMsg.set('');
      }
    }).add(() => {
      this.creatingEntry.set(false);
    });
  }

  addSuggestedItem(item: ItemDto) {
    if (this.viewingAsAdmin() || this.isItemAlreadyInWishlist(item)) {
      return;
    }

    const payload: CreateWishlistEntryInput = {
      title: String(item.title || '').trim(),
      description: String(item.description || '').trim(),
      imageUrl: String(item.imageUrl || '').trim(),
      desiredPrice: this.getSuggestedPrice(item)
    };

    if (!payload.title) {
      this.errorMsg.set('This auction item is missing a title and cannot be added.');
      return;
    }

    this.errorMsg.set('');
    this.successMsg.set('');
    this.addingSuggestedItemId.set(item._id);

    this.ws.createWishlistEntry(payload, this.getWishlistEmailOverride()).subscribe({
      next: (wishlist) => {
        this.applyWishlist(wishlist);
        this.successMsg.set(`"${payload.title}" added to wishlist.`);
        this.showSuggestedItemsModal.set(false);
      },
      error: (err) => {
        this.errorMsg.set(this.getErrorMessage(err, 'Failed to add item to wishlist.'));
      }
    }).add(() => {
      this.addingSuggestedItemId.set(null);
    });
  }

  toggleCreateForm() {
    this.showCreateForm.update((show) => !show);
  }

  toggleSuggestedItemsModal() {
    this.showSuggestedItemsModal.update((show) => !show);
  }

  removeEntry(entryId: string) {
    if (this.removingEntryIds.has(entryId)) {
      return;
    }

    if (this.pendingEntries.has(entryId)) {
      this.errorMsg.set('');
      this.successMsg.set('Wishlist item removed.');
      this.cancelledPendingEntryIds.add(entryId);
      this.pendingEntries.delete(entryId);
      this.entries.update((entries) => entries.filter((entry) => entry._id !== entryId));
      return;
    }

    this.removePersistedEntry(entryId, true);
  }

  isRemovingEntry(entryId: string) {
    return this.removingEntryIds.has(entryId);
  }

  isAddingSuggestedItem(item: ItemDto) {
    return this.addingSuggestedItemId() === item._id;
  }

  isItemAlreadyInWishlist(item: ItemDto) {
    const targetTitle = String(item.title || '').trim().toLowerCase();
    if (!targetTitle) {
      return false;
    }

    return this.entries().some((entry) => String(entry.title || '').trim().toLowerCase() === targetTitle);
  }

  resetForm() {
    this.entryTitle.set('');
    this.entryDescription.set('');
    this.entryImageUrl.set('');
    this.entryNotes.set('');
    this.entryDesiredPrice.set('');
  }

  goBack() {
    this.router.navigateByUrl(this.viewingAsAdmin() ? '/admin-home' : '/user-home');
  }

  toggleNotificationsPanel() {
    const shouldOpen = !this.notificationsPanelOpen();
    this.notificationsPanelOpen.set(shouldOpen);

    if (shouldOpen) {
      this.loadNotifications();
    }
  }

  loadNotifications(options: { silent?: boolean } = {}) {
    const { silent = false } = options;

    if (this.authRole() !== 'user') {
      this.notifications.set([]);
      this.notificationUnreadCount.set(0);
      this.notificationsError.set('');
      return;
    }

    const email = (this.userEmail() || '').trim().toLowerCase();
    if (!email) {
      this.notifications.set([]);
      this.notificationUnreadCount.set(0);
      this.notificationsError.set('');
      return;
    }

    if (!silent) {
      this.notificationsLoading.set(true);
      this.notificationsError.set('');
    }

    this.api.getMyNotifications({ unreadOnly: false, limit: 12, skip: 0 }).subscribe({
      next: (res) => {
        this.notifications.set(res.notifications || []);
        this.notificationUnreadCount.set(
          typeof res.unreadCount === 'number' ? res.unreadCount : (res.notifications || []).length
        );
        this.notificationsError.set('');
        if (!silent) {
          this.notificationsLoading.set(false);
        }
      },
      error: () => {
        if (!silent) {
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
        this.notifications.update((entries) =>
          entries.map((entry) =>
            entry._id === notificationId ? { ...entry, read: true } : entry
          )
        );
        this.notificationUnreadCount.set(Math.max(0, this.notificationUnreadCount() - 1));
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
        this.notifications.update((entries) => entries.map((entry) => ({ ...entry, read: true })));
        this.notificationUnreadCount.set(0);
        this.loadNotifications({ silent: true });
      },
      error: () => {
        this.notificationsError.set('Failed to update notifications.');
      }
    });
  }

  formatDate(value?: string | null) {
    if (!value) {
      return '';
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return '';
    }
    return date.toLocaleDateString();
  }

  getSuggestedItemMeta(item: ItemDto) {
    if (item.auctionStatus) {
      return `Auction ${item.auctionStatus}`;
    }
    return 'Past auction item';
  }

  private applyWishlist(wishlist: WishlistResponse) {
    const persistedEntries = (wishlist.entries || [])
      .map((entry) => ({
        ...entry,
        _id: String((entry as any)?._id || (entry as any)?.id || ''),
        title: String(entry?.title || '').trim(),
        description: String(entry?.description || '').trim(),
        imageUrl: String(entry?.imageUrl || '').trim(),
        notes: String(entry?.notes || '').trim(),
        desiredPrice: typeof entry?.desiredPrice === 'number' ? entry.desiredPrice : null
      }))
      .filter(
        (entry) =>
          !!entry._id &&
          !!(
            entry.title ||
            entry.description ||
            entry.imageUrl ||
            entry.notes ||
            entry.desiredPrice !== null
          )
      )
      .map((entry) => ({
        ...entry,
        title: entry.title || 'Untitled wishlist item'
      }));

    this.entries.set([...this.pendingEntries.values(), ...persistedEntries]);
  }

  private loadSuggestedItems() {
    if (this.viewingAsAdmin()) {
      this.suggestedItems.set([]);
      this.suggestedItemsLoading.set(false);
      this.suggestedItemsError.set('');
      return;
    }

    this.suggestedItemsLoading.set(true);
    this.suggestedItemsError.set('');

    this.api.listItems('all').subscribe({
      next: (items) => {
        const uniqueItems = new Map<string, ItemDto>();
        for (const item of items || []) {
          const id = String(item?._id || '').trim();
          const title = String(item?.title || '').trim();
          if (!id || !title || uniqueItems.has(id)) {
            continue;
          }
          uniqueItems.set(id, item);
        }

        this.suggestedItems.set(Array.from(uniqueItems.values()));
        this.selectedCategory.set('all');
        this.selectedSortOrder.set('newest');
        this.suggestedItemsLoading.set(false);
      },
      error: (err) => {
        this.suggestedItems.set([]);
        this.suggestedItemsError.set(this.getErrorMessage(err, 'Could not load past auction items.'));
        this.suggestedItemsLoading.set(false);
      }
    });
  }

  private getSuggestedPrice(item: ItemDto) {
    const candidate = typeof item.currentBid === 'number' && item.currentBid > 0 ? item.currentBid : item.price;
    return typeof candidate === 'number' && Number.isFinite(candidate) ? candidate : null;
  }

  protected getSuggestedItemTime(item: ItemDto) {
    const value = item.createdAt ? new Date(item.createdAt).getTime() : 0;
    return Number.isFinite(value) ? value : 0;
  }

  private removePersistedEntry(entryId: string, optimistic: boolean) {
    this.errorMsg.set('');
    this.successMsg.set('');
    const previousEntries = [...this.entries()];
    this.removingEntryIds.add(entryId);

    if (optimistic) {
      this.entries.update((entries) => entries.filter((entry) => entry._id !== entryId));
    }

    this.ws.deleteWishlistEntry(entryId, this.getWishlistEmailOverride()).subscribe({
      next: (wishlist) => {
        this.applyWishlist(wishlist);
        this.successMsg.set('Wishlist item removed.');
      },
      error: (err) => {
        if (optimistic) {
          this.entries.set(previousEntries);
        }
        this.errorMsg.set(this.getErrorMessage(err, 'Failed to remove wishlist item.'));
      }
    }).add(() => {
      this.removingEntryIds.delete(entryId);
    });
  }

  private getErrorMessage(err: any, fallback: string) {
    return String(err?.error?.error || err?.error?.message || err?.message || fallback);
  }

  private getPreloadedAdminWishlist(): WishlistResponse | null {
    const state = (history.state?.wishlistData || null) as any;
    if (!state) {
      return null;
    }

    const email = String(state.email || '').trim().toLowerCase();
    if (!email || email !== this.currentWishlistEmail()) {
      return null;
    }

    return {
      email,
      entries: Array.isArray(state.wishlistItems)
        ? state.wishlistItems.map((entry: any) => ({
            ...entry,
            _id: String(entry?._id || entry?.id || '')
          }))
        : []
    };
  }

  private configureAutoRefresh() {
    if (this.refreshInterval) {
      clearInterval(this.refreshInterval);
      this.refreshInterval = null;
    }

    if (!this.viewingAsAdmin()) {
      return;
    }

    this.refreshInterval = setInterval(() => {
      if (this.creatingEntry() || this.removingEntryIds.size > 0) {
        return;
      }
      this.loadWishlist({ silent: true });
    }, this.adminRefreshMs);
  }

  private startNotificationAutoRefresh() {
    this.stopNotificationAutoRefresh();

    if (this.authRole() !== 'user' || !this.userEmail()) {
      return;
    }

    this.notificationRefreshInterval = setInterval(() => {
      this.loadNotifications({ silent: true });
    }, 6000);
  }

  private stopNotificationAutoRefresh() {
    if (this.notificationRefreshInterval) {
      clearInterval(this.notificationRefreshInterval);
      this.notificationRefreshInterval = null;
    }
  }
}
