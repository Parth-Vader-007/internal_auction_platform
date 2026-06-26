import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, inject, signal, computed } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import {
  ApiService,
  AuctionChatMessageDto,
  AuctionDirectChatContactDto,
  AuctionDirectChatMessageDto,
  AuctionDto,
  AuctionStatus,
  ItemDto,
  NotificationDto,
} from '../../service/api.service';
import { UserNavbarComponent } from '../../components/user-navbar/user-navbar.component';

@Component({
  selector: 'app-auctions',
  standalone: true,
  imports: [CommonModule, UserNavbarComponent],
  template: `
    <app-user-navbar activePage="auctions"></app-user-navbar>

    <div class="page">
      <div class="hero" [class.hero--with-chat]="selectedAuction() && chatVisible()">
        <div style="display:flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap;">
          <div>
            <h1 *ngIf="!selectedAuction()">Auctions</h1>
            <h1 *ngIf="selectedAuction()">{{ selectedAuction()?.title }}</h1>
            <p *ngIf="!selectedAuction()">Choose an auction and enter it.</p>
            <p *ngIf="selectedAuction()">{{ selectedAuction()?.description || 'Auction items and bidding catalog.' }}</p>
          </div>
          <div style="display:flex; gap: 0.75rem; flex-wrap: wrap;">

            <button
              class="ghost-button"
              type="button"
              *ngIf="selectedAuction()"
              [disabled]="!isChatActiveForAuction()"
              (click)="toggleChatPanel()"
            >
              {{ isChatActiveForAuction() ? (chatVisible() ? 'Hide chat' : 'Show chat') : 'Chat opens when live' }}
            </button>

            <div class="notification-shell" *ngIf="userEmail()">
              <button
                class="ghost-button notification-bell"
                type="button"
                (click)="toggleNotificationsPanel()"
                [attr.aria-expanded]="notificationsPanelOpen()"
                aria-controls="auction-notifications-popover"
              >
                <span class="notification-bell__label">Notifications</span>
                <span class="notification-bell__count" *ngIf="notificationUnreadCount() > 0">
                  {{ notificationUnreadCount() }}
                </span>
              </button>

              <div
                class="notification-popover"
                id="auction-notifications-popover"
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

            <button
              class="ghost-button"
              type="button"
              *ngIf="selectedAuction()"
              (click)="backToAuctions()"
            >
              View all auctions
            </button>
          </div>
        </div>
      </div>

      <div class="tabs" *ngIf="!selectedAuction()">
        <button class="tab" [class.active]="statusFilter() === 'all'" (click)="setStatus('all')">All</button>
        <button class="tab" [class.active]="statusFilter() === 'live'" (click)="setStatus('live')">Live</button>
        <button class="tab" [class.active]="statusFilter() === 'scheduled'" (click)="setStatus('scheduled')">Scheduled</button>
        <button class="tab" [class.active]="statusFilter() === 'closed'" (click)="setStatus('closed')">Closed</button>
      </div>

      <div class="status" *ngIf="loading()">Loading...</div>
      <div class="status error" *ngIf="!loading() && errorMessage()">{{ errorMessage() }}</div>

      <section *ngIf="!loading() && !errorMessage() && !selectedAuction()">
        <div class="grid" *ngIf="auctions().length > 0; else noAuctions">
          <article class="card" *ngFor="let auction of auctions()">
            <img class="img" [src]="auction.imageUrl || fallbackImage" [alt]="auction.title" />
            <div class="content">
              <h3>{{ auction.title }}</h3>
              <p class="desc">{{ auction.description || 'No description provided.' }}</p>
              <p class="meta">
                <span class="badge" [class.badge--live]="getRealtimeStatus(auction) === 'live'" [class.badge--scheduled]="getRealtimeStatus(auction) === 'scheduled'" [class.badge--closed]="getRealtimeStatus(auction) === 'closed'">
                  {{ getRealtimeStatus(auction) | titlecase }}
                </span>
                <span>{{ formatWindow(auction) }}</span>
              </p>
              <p
                class="remaining-time"
                [class.remaining-time--placeholder]="getRealtimeStatus(auction) !== 'live'"
              >
                {{ getRealtimeStatus(auction) === 'live' ? ('Ends in: ' + remainingTime(auction)) : '\u00A0' }}
              </p>
              <div class="row">
                <span class="price">{{ auction.itemCount || 0 }} items</span>
                <button class="primary-button" type="button" (click)="enterAuction(auction._id)">
                  {{ getRealtimeStatus(auction) === 'closed' ? 'View auction' : 'Enter auction' }}
                </button>
              </div>
            </div>
          </article>
        </div>
      </section>

      <section *ngIf="!loading() && !errorMessage() && selectedAuction()">
        <div class="auction-main" [class.auction-main--with-chat]="chatVisible()">
            <div class="auction-head">
              <p class="meta">
                <span class="badge" [class.badge--live]="selectedAuction() && getRealtimeStatus(selectedAuction()!) === 'live'" [class.badge--scheduled]="selectedAuction() && getRealtimeStatus(selectedAuction()!) === 'scheduled'" [class.badge--closed]="selectedAuction() && getRealtimeStatus(selectedAuction()!) === 'closed'">
                  {{ selectedAuction() ? (getRealtimeStatus(selectedAuction()!) | titlecase) : '' }}
                </span>
                <span>{{ formatWindow(selectedAuction()!) }}</span>
                <span
                  class="remaining-time-inline"
                  *ngIf="selectedAuction() && getRealtimeStatus(selectedAuction()!) === 'live'"
                >
                  Remaining Time: {{ remainingTime(selectedAuction()!) }}
                </span>
              </p>
            </div>

            <div class="user-bar" *ngIf="userEmail()">
              <span class="user-bar__balance">
                Your balance: <strong>{{ userKogbucks() }} KogBucks</strong>
              </span>
              <span class="user-bar__hold" *ngIf="userOnHold()">
                Your KogBucks are on hold (active bid)
              </span>
            </div>

            <div class="sort-bar">
              <label class="sort-bar__label" for="itemSortSelect">Sort items by:</label>
              <select
                id="itemSortSelect"
                class="sort-select"
                [value]="itemSortBy()"
                (change)="onItemSortChanged($any($event.target).value)"
              >
                <option value="default">Default order</option>
                <option value="name-asc">Name: A-Z</option>
                <option value="name-desc">Name: Z-A</option>
                <option value="price-low">Estimated value: Low-High</option>
                <option value="price-high">Estimated value: High-Low</option>
              </select>
            </div>

            <div class="grid" *ngIf="sortedAuctionItems().length > 0; else noItems">
          <article class="card" *ngFor="let item of sortedAuctionItems()">
            <div class="card-media">
              <img class="img" [src]="item.imageUrl || fallbackImage" [alt]="item.title" />
              <button
                class="favorite-button"
                type="button"
                [class.favorite-button--active]="isFavorite(item._id)"
                [attr.aria-label]="isFavorite(item._id) ? 'Remove item from favorites' : 'Add item to favorites'"
                [attr.aria-pressed]="isFavorite(item._id)"
                (click)="toggleFavorite(item._id)"
              >
                <span class="favorite-button__icon" aria-hidden="true">
                  {{ isFavorite(item._id) ? '\u2665' : '\u2661' }}
                </span>
              </button>
            </div>
            <div class="content">
              <h3>{{ item.title }}</h3>
              <p class="desc">{{ item.description || 'No description provided.' }}</p>

              <!-- Bid info -->
              <div class="bid-info">
                <div class="bid-info__row">
                  <span class="bid-info__label">Estimated value</span>
                  <span class="bid-info__value">
                    {{
                      item.estimatedValue !== null && item.estimatedValue !== undefined
                        ? ('$' + item.estimatedValue)
                        : 'N/A'
                    }}
                  </span>
                </div>
                <div class="bid-info__row">
                  <span class="bid-info__label">Current bid</span>
                  <span class="bid-info__value bid-info__value--highlight">
                    {{ (item.currentBid || 0) > 0 ? item.currentBid + ' KB' : 'No bids yet' }}
                  </span>
                </div>
                <div class="bid-info__row">
                  <span class="bid-info__label">Highest bidder</span>
                  <span class="bid-info__value">
                    {{
                      item.currentBidderEmail
                        ? (item.currentBidderEmail === userEmail() ? 'You!' : (item.currentBidderName || item.currentBidderEmail))
                        : 'None'
                    }}
                  </span>
                </div>
              </div>

              <!-- Winner banner for closed auctions -->
              <div class="winner-banner" *ngIf="item.winnerEmail">
                <span *ngIf="item.winnerEmail === userEmail()">You won this item!</span>
                <span *ngIf="item.winnerEmail !== userEmail()">Won by {{ item.winnerName || item.winnerEmail }}</span>
              </div>

              <div class="card-actions">
                <button
                  class="primary-button bid-button"
                  type="button"
                  *ngIf="selectedAuction() && getRealtimeStatus(selectedAuction()!) === 'live'"
                  [disabled]="biddingItemId() === item._id || userOnHold() || userKogbucks() <= 0 || userKogbucks() <= (item.currentBid || 0) || item.currentBidderEmail === userEmail()"
                  (click)="placeBid(item)"
                >
                  {{ getBidButtonLabel(item) }}
                </button>
              </div>

              <!-- Bid status message per item -->
              <p class="bid-status" *ngIf="bidStatusMap()[item._id]"
                 [class.bid-status--error]="
                   bidStatusMap()[item._id]!.toLowerCase().includes('error') ||
                   bidStatusMap()[item._id]!.toLowerCase().includes('your kogbucks') ||
                   bidStatusMap()[item._id]!.toLowerCase().includes('bidding') ||
                   bidStatusMap()[item._id]!.toLowerCase().includes('did not place an initial bid') ||
                   bidStatusMap()[item._id]!.toLowerCase().includes('cannot bid')
                 "
                 [class.bid-status--success]="bidStatusMap()[item._id]!.toLowerCase().startsWith('bid placed') || bidStatusMap()[item._id]!.toLowerCase().includes('success')">
                {{ bidStatusMap()[item._id] }}
              </p>
            </div>
          </article>
            </div>
        </div>

          <aside class="chat-drawer" *ngIf="chatVisible()">
            <div class="chat-sidebar">
            <div class="chat-sidebar__header">
              <h2>Conversations</h2>
              <button class="link-button chat-sidebar__close" type="button" (click)="closeChatPanel()">Close</button>
              <p>Switch between auction chat and private messages.</p>
            </div>

            <div class="chat-sidebar__modes">
              <button
                class="tab"
                type="button"
                [class.active]="chatMode() === 'group'"
                (click)="setChatMode('group')"
              >
                Group chat
                <span class="tab-alert" *ngIf="groupChatUnreadCount() > 0">!</span>
              </button>
              <button
                class="tab"
                type="button"
                [class.active]="chatMode() === 'direct'"
                (click)="setChatMode('direct')"
              >
                Private chat
                <span class="tab-alert" *ngIf="directChatUnreadCount() > 0">!</span>
              </button>
            </div>

            <p class="chat-panel__status" *ngIf="!isChatActiveForAuction()">
              Chat is only available while this auction is live.
            </p>

            <section class="chat-panel" *ngIf="chatMode() === 'group'">
              <div class="chat-panel__header">
                <h3>Auction group</h3>
                <span class="chat-panel__meta">Messages for this auction only</span>
              </div>

              <p class="chat-panel__status" *ngIf="chatLoading()">Loading chat...</p>
              <p class="chat-panel__status chat-panel__status--error" *ngIf="chatError()">{{ chatError() }}</p>

              <div class="chat-list" *ngIf="!chatLoading() && chatMessages().length > 0">
                <article
                  class="chat-message"
                  *ngFor="let entry of chatMessages()"
                  [class.chat-message--mine]="entry.senderEmail === userEmail()"
                >
                  <div class="chat-message__head">
                    <span class="chat-message__sender">{{ entry.senderEmail === userEmail() ? 'You' : entry.senderName }}</span>
                    <time class="chat-message__time">{{ formatChatTime(entry.createdAt) }}</time>
                  </div>
                  <p class="chat-message__body">{{ entry.message }}</p>
                </article>
              </div>

              <p class="chat-panel__empty" *ngIf="!chatLoading() && chatMessages().length === 0">
                No messages yet. Start the conversation for this auction.
              </p>

              <div class="chat-compose">
                <input
                  #chatInput
                  class="chat-compose__input"
                  type="text"
                  maxlength="500"
                  [value]="chatDraft()"
                  [disabled]="!isChatActiveForAuction()"
                  placeholder="Type a message about this auction"
                  (input)="onChatDraftChanged(chatInput.value)"
                  (keydown.enter)="sendChatMessage()"
                />
                <button
                  class="primary-button chat-compose__send"
                  type="button"
                  [disabled]="!isChatActiveForAuction() || chatSending() || !chatDraft().trim()"
                  (click)="sendChatMessage()"
                >
                  {{ chatSending() ? 'Sending...' : 'Send' }}
                </button>
              </div>
            </section>

            <section class="chat-panel chat-panel--direct" *ngIf="chatMode() === 'direct'">
              <div class="chat-panel__header chat-panel__header--direct">
                <h3>Private messages</h3>
                <span class="chat-panel__meta" *ngIf="isAdminView()">Auction participants and admins</span>
                <span class="chat-panel__meta chat-panel__meta--thread" *ngIf="!isAdminView() && selectedDirectEmail()">
                  Chat with admin
                </span>
              </div>

              <p class="chat-panel__status" *ngIf="directContactsLoading()">Loading conversations...</p>
              <p class="chat-panel__status chat-panel__status--error" *ngIf="directContactsError()">{{ directContactsError() }}</p>

              <div class="direct-contacts" *ngIf="isAdminView() && directContacts().length > 0">
                <button
                  class="direct-contacts__item"
                  type="button"
                  *ngFor="let contact of directContacts()"
                  [class.direct-contacts__item--active]="selectedDirectEmail() === contact.email"
                  (click)="selectDirectContact(contact.email)"
                >
                  <div class="direct-contacts__head">
                    <span class="direct-contacts__name">{{ contact.name }}</span>
                    <span class="direct-contacts__role" [class.direct-contacts__role--admin]="contact.role === 'admin'">
                      {{ contact.role }}
                    </span>
                  </div>
                  <p class="direct-contacts__preview" *ngIf="contact.lastMessage">{{ contact.lastMessage }}</p>
                  <p class="direct-contacts__time" *ngIf="contact.lastMessageAt">{{ formatChatTime(contact.lastMessageAt) }}</p>
                </button>
              </div>

              <p class="chat-panel__empty" *ngIf="!directContactsLoading() && directContacts().length === 0">
                No private chat contacts found yet.
              </p>

              <div class="direct-thread" *ngIf="selectedDirectEmail()">
                <h4 class="direct-thread__title" *ngIf="isAdminView()">
                  {{ 'Chat with ' + directThreadDisplayName() }}
                </h4>

                <p class="chat-panel__status" *ngIf="directChatLoading()">Loading private messages...</p>
                <p class="chat-panel__status chat-panel__status--error" *ngIf="directChatError()">{{ directChatError() }}</p>

                <div class="chat-list" *ngIf="!directChatLoading() && directMessages().length > 0">
                  <article
                    class="chat-message"
                    *ngFor="let entry of directMessages()"
                    [class.chat-message--mine]="entry.senderEmail === userEmail()"
                  >
                    <div class="chat-message__head">
                      <span class="chat-message__sender">{{ entry.senderEmail === userEmail() ? 'You' : entry.senderName }}</span>
                      <time class="chat-message__time">{{ formatChatTime(entry.createdAt) }}</time>
                    </div>
                    <p class="chat-message__body">{{ entry.message }}</p>
                  </article>
                </div>

                <p class="chat-panel__empty" *ngIf="!directChatLoading() && directMessages().length === 0">
                  No private messages yet.
                </p>

                <div class="chat-compose">
                  <input
                    #directChatInput
                    class="chat-compose__input"
                    type="text"
                    maxlength="500"
                    [value]="directChatDraft()"
                    [disabled]="!isChatActiveForAuction()"
                    placeholder="Send a private message"
                    (input)="onDirectChatDraftChanged(directChatInput.value)"
                    (keydown.enter)="sendDirectChatMessage()"
                  />
                  <button
                    class="primary-button chat-compose__send"
                    type="button"
                    [disabled]="!isChatActiveForAuction() || directChatSending() || !directChatDraft().trim() || !selectedDirectEmail()"
                    (click)="sendDirectChatMessage()"
                  >
                    {{ directChatSending() ? 'Sending...' : 'Send' }}
                  </button>
                </div>
              </div>
            </section>
            </div>
          </aside>
      </section>

      <div class="chat-bottom-tab" *ngIf="selectedAuction() && isChatActiveForAuction() && !chatVisible()">
        <button class="primary-button" type="button" (click)="openChatPanel()">
          Open conversations
          <span class="chat-bottom-tab__count" *ngIf="chatUnreadCount() > 0">{{ chatUnreadCount() }}</span>
        </button>
      </div>
    </div>

    <ng-template #noAuctions>
      <p>No invited auctions available.</p>
    </ng-template>

    <ng-template #noItems>
      <p>No items in this auction yet.</p>
    </ng-template>
  `,
  styleUrls: ['../../app.css', './auctions.component.css']
})
export class AuctionsComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  private clockInterval: ReturnType<typeof setInterval> | null = null;
  private auctionRefreshInterval: ReturnType<typeof setInterval> | null = null;
  private notificationRefreshInterval: ReturnType<typeof setInterval> | null = null;
  private chatRefreshInterval: ReturnType<typeof setInterval> | null = null;
  protected readonly nowMs = signal(Date.now());

  protected readonly auctions = signal<AuctionDto[]>([]);
  protected readonly selectedAuction = signal<AuctionDto | null>(null);
  protected readonly auctionItems = signal<ItemDto[]>([]);
  protected readonly itemSortBy = signal<'default' | 'price-low' | 'price-high' | 'name-asc' | 'name-desc' | 'bid-low' | 'bid-high'>('default');
  protected readonly statusFilter = signal<'all' | 'scheduled' | 'live' | 'closed'>('all');
  protected readonly loading = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly fallbackImage = 'https://images.unsplash.com/photo-1516321497487-e288fb19713f?w=900&q=80&auto=format&fit=crop';

  // User state
  protected readonly authRole = signal(localStorage.getItem('authRole') || 'user');
  protected readonly userEmail = signal(localStorage.getItem('authEmail') || '');
  protected readonly userKogbucks = signal(0);
  protected readonly userOnHold = signal(false);

  // Notifications
  protected readonly notifications = signal<NotificationDto[]>([]);
  protected readonly notificationUnreadCount = signal(0);
  protected readonly notificationsLoading = signal(false);
  protected readonly notificationsError = signal('');
  protected readonly notificationsPanelOpen = signal(false);

  // Bidding state
  protected readonly biddingItemId = signal<string | null>(null);
  protected readonly bidStatusMap = signal<Record<string, string>>({});
  protected readonly wishlistIds = signal<Set<string>>(new Set<string>());

  // Chat state (scoped per auction)
  protected readonly chatMessages = signal<AuctionChatMessageDto[]>([]);
  protected readonly chatDraft = signal('');
  protected readonly chatLoading = signal(false);
  protected readonly chatSending = signal(false);
  protected readonly chatError = signal('');
  protected readonly chatVisible = signal(false);
  protected readonly chatMode = signal<'group' | 'direct'>('group');
  protected readonly chatUnreadCount = signal(0);
  protected readonly groupChatUnreadCount = signal(0);
  protected readonly directChatUnreadCount = signal(0);

  // Direct chat state (scoped per auction and selected peer)
  protected readonly directContacts = signal<AuctionDirectChatContactDto[]>([]);
  protected readonly selectedDirectEmail = signal('');
  protected readonly directMessages = signal<AuctionDirectChatMessageDto[]>([]);
  protected readonly directChatDraft = signal('');
  protected readonly directContactsLoading = signal(false);
  protected readonly directContactsError = signal('');
  protected readonly directChatLoading = signal(false);
  protected readonly directChatError = signal('');
  protected readonly directChatSending = signal(false);
  private groupChatLastSeenAtMs = 0;
  private directChatLastSeenAtMs = 0;
  private readonly knownGroupMessageIds = new Set<string>();
  private readonly unreadGroupMessageIds = new Set<string>();
  private readonly knownDirectMessageIds = new Set<string>();
  private readonly unreadDirectMessageIds = new Set<string>();
  private readonly initializedDirectPeers = new Set<string>();
  private hasLoadedGroupChatOnce = false;

  ngOnInit(): void {
    if (localStorage.getItem('authRole') !== 'user' || !localStorage.getItem('authToken')) {
      this.router.navigateByUrl('/');
      return;
    }
    this.loadFavoriteItems();

    this.clockInterval = setInterval(() => {
      this.nowMs.set(Date.now());
    }, 1000);

    this.route.paramMap.subscribe((params) => {
      const auctionId = params.get('id');
      if (auctionId) {
        this.resetChatTrackingState();
        this.loadAuctionDetails(auctionId);
        this.startAuctionAutoRefresh(auctionId);
        this.startChatAutoRefresh(auctionId);
        this.loadDirectContacts(auctionId);
      } else {
        this.stopAuctionAutoRefresh();
        this.stopChatAutoRefresh();
        this.selectedAuction.set(null);
        this.auctionItems.set([]);
        this.chatMessages.set([]);
        this.chatDraft.set('');
        this.chatError.set('');
        this.chatMode.set('group');
        this.directContacts.set([]);
        this.selectedDirectEmail.set('');
        this.directMessages.set([]);
        this.directChatDraft.set('');
        this.directContactsError.set('');
        this.directChatError.set('');
        this.resetChatTrackingState();
        this.loadAuctions();
      }
    });
    this.loadUserBalance();
    this.loadNotifications();
    this.startNotificationAutoRefresh();
  }

  ngOnDestroy(): void {
    if (this.clockInterval) {
      clearInterval(this.clockInterval);
      this.clockInterval = null;
    }
    this.stopAuctionAutoRefresh();
    this.stopNotificationAutoRefresh();
    this.stopChatAutoRefresh();
  }

  setStatus(status: 'all' | 'scheduled' | 'live' | 'closed') {
    if (this.statusFilter() === status) {
      return;
    }
    this.statusFilter.set(status);
    this.loadAuctions();
  }

  loadAuctions() {
    this.loading.set(true);
    this.errorMessage.set('');
    this.api.listAuctions(this.statusFilter()).subscribe({
      next: (res: any) => {
        this.auctions.set(this.sortAuctionsForDisplay(res.auctions || []));
        this.loading.set(false);
      },
      error: (err: any) => {
        if (err?.status === 401) {
          this.router.navigateByUrl('/');
          return;
        }
        this.errorMessage.set(err?.error?.message || 'Failed to load auctions.');
        this.loading.set(false);
      }
    });
  }

  private sortAuctionsForDisplay(auctions: AuctionDto[]): AuctionDto[] {
    const statusRank: Record<AuctionStatus, number> = {
      live: 0,
      scheduled: 1,
      closed: 2
    };

    return [...auctions].sort((a, b) => {
      const statusDiff = statusRank[this.getRealtimeStatus(a)] - statusRank[this.getRealtimeStatus(b)];
      if (statusDiff !== 0) {
        return statusDiff;
      }

      const aStart = a.auctionStartTime ? new Date(a.auctionStartTime).getTime() : 0;
      const bStart = b.auctionStartTime ? new Date(b.auctionStartTime).getTime() : 0;
      return bStart - aStart;
    });
  }

  setItemSort(sortBy: 'default' | 'price-low' | 'price-high' | 'name-asc' | 'name-desc') {
    this.itemSortBy.set(sortBy);
  }

  onItemSortChanged(value: string) {
    this.setItemSort(
      (value as 'default' | 'price-low' | 'price-high' | 'name-asc' | 'name-desc')
    );
  }

  protected readonly sortedAuctionItems = computed(() => {
    const items = this.auctionItems();
    const sortBy = this.itemSortBy();
    return this.sortItemsBy(items, sortBy);
  });

  private sortItemsBy(items: ItemDto[], sortBy: string): ItemDto[] {
    const itemsCopy = [...items];

    switch (sortBy) {
      case 'name-asc':
        return itemsCopy.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
      case 'name-desc':
        return itemsCopy.sort((a, b) => (b.title || '').localeCompare(a.title || ''));
      case 'price-low': {
        const av = (item: ItemDto) => (item.estimatedValue ?? item.price ?? 0);
        return itemsCopy.sort((a, b) => av(a) - av(b));
      }
      case 'price-high': {
        const av = (item: ItemDto) => (item.estimatedValue ?? item.price ?? 0);
        return itemsCopy.sort((a, b) => av(b) - av(a));
      }
      case 'default':
      default:
        return itemsCopy;
    }
  }

  loadAuctionDetails(auctionId: string, options: { silent?: boolean } = {}) {
    const { silent = false } = options;
    if (!silent) {
      this.loading.set(true);
      this.errorMessage.set('');
    }

    this.api.getAuctionDetails(auctionId).subscribe({
      next: (res: any) => {
        this.selectedAuction.set(res.auction);
        this.auctionItems.set(res.items);
        this.clearStaleHighestBidderStatus(res.items);
        if (this.getRealtimeStatus(res.auction) !== 'live') {
          this.chatVisible.set(false);
        }
        if (!silent) {
          this.loading.set(false);
        }

        // Keep local user state in sync (hold releases when outbid by another user).
        this.loadUserBalance();

        if (this.getRealtimeStatus(res.auction) === 'closed') {
          this.stopAuctionAutoRefresh();
          this.stopChatAutoRefresh();
        }
      },
      error: (err: any) => {
        if (err?.status === 401) {
          this.router.navigateByUrl('/');
          return;
        }
        if (!silent) {
          const message =
            err?.status === 403
              ? 'You are not invited to this auction.'
              : err?.error?.message || 'Failed to load auction.';
          this.errorMessage.set(message);
          this.loading.set(false);
        }
      }
    });
  }

  private startAuctionAutoRefresh(auctionId: string) {
    this.stopAuctionAutoRefresh();
    this.auctionRefreshInterval = setInterval(() => {
      if (this.biddingItemId()) {
        return;
      }
      this.loadAuctionDetails(auctionId, { silent: true });
    }, 3000);
  }

  private stopAuctionAutoRefresh() {
    if (this.auctionRefreshInterval) {
      clearInterval(this.auctionRefreshInterval);
      this.auctionRefreshInterval = null;
    }
  }

  private startNotificationAutoRefresh() {
    this.stopNotificationAutoRefresh();
    if (!this.userEmail()) {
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

  private startChatAutoRefresh(auctionId: string) {
    this.stopChatAutoRefresh();
    this.loadAuctionChat(auctionId);
    this.loadDirectContacts(auctionId, { silent: true });

    this.chatRefreshInterval = setInterval(() => {
      if (!this.isChatActiveForAuction()) {
        this.chatMessages.set([]);
        this.directContacts.set([]);
        this.directMessages.set([]);
        this.chatError.set('');
        this.directContactsError.set('');
        this.directChatError.set('');
        this.clearAllChatUnread();
        return;
      }

      this.loadAuctionChat(auctionId, { silent: true });
      this.loadDirectContacts(auctionId, { silent: true });

      const selectedPeer = this.selectedDirectEmail();
      if (selectedPeer) {
        this.loadDirectMessages(auctionId, selectedPeer, { silent: true });
      }
    }, 3000);
  }

  private stopChatAutoRefresh() {
    if (this.chatRefreshInterval) {
      clearInterval(this.chatRefreshInterval);
      this.chatRefreshInterval = null;
    }
  }

  loadAuctionChat(auctionId: string, options: { silent?: boolean } = {}) {
    if (!this.isChatActiveForAuction()) {
      this.chatMessages.set([]);
      this.chatError.set('');
      this.chatLoading.set(false);
      return;
    }

    const { silent = false } = options;

    if (!silent) {
      this.chatLoading.set(true);
      this.chatError.set('');
    }

    this.api.getAuctionChat(auctionId, 75).subscribe({
      next: (res) => {
        const messages = res.messages || [];
        this.chatMessages.set(messages);
        this.trackGroupUnread(messages);
        if (!silent) {
          this.chatLoading.set(false);
        }
      },
      error: (err: any) => {
        if (!silent) {
          this.chatError.set(err?.error?.message || 'Failed to load chat.');
          this.chatLoading.set(false);
        }
      }
    });
  }

  onChatDraftChanged(value: string) {
    this.chatDraft.set(value);
  }

  setChatMode(mode: 'group' | 'direct') {
    if (this.chatMode() === mode) {
      return;
    }

    this.chatMode.set(mode);
    if (mode === 'group') {
      this.clearGroupUnread();
    } else {
      this.clearDirectUnread();
    }
    const auctionId = this.selectedAuction()?._id;
    if (!auctionId) {
      return;
    }

    if (!this.isChatActiveForAuction()) {
      return;
    }

    if (mode === 'group') {
      this.loadAuctionChat(auctionId);
      return;
    }

    this.loadDirectContacts(auctionId);
    const selectedPeer = this.selectedDirectEmail();
    if (selectedPeer) {
      this.loadDirectMessages(auctionId, selectedPeer);
    }
  }

  sendChatMessage() {
    const auctionId = this.selectedAuction()?._id;
    const message = this.chatDraft().trim();

    if (!auctionId || !message || this.chatSending() || !this.isChatActiveForAuction()) {
      return;
    }

    this.chatSending.set(true);
    this.chatError.set('');

    this.api.sendAuctionChatMessage(auctionId, message).subscribe({
      next: () => {
        this.chatDraft.set('');
        this.chatSending.set(false);
        this.loadAuctionChat(auctionId, { silent: true });
      },
      error: (err: any) => {
        this.chatError.set(err?.error?.message || 'Failed to send message.');
        this.chatSending.set(false);
      }
    });
  }

  loadDirectContacts(auctionId: string, options: { silent?: boolean } = {}) {
    if (!this.isChatActiveForAuction()) {
      this.directContacts.set([]);
      this.selectedDirectEmail.set('');
      this.directMessages.set([]);
      this.directContactsError.set('');
      this.directContactsLoading.set(false);
      return;
    }

    const { silent = false } = options;

    if (!silent) {
      this.directContactsLoading.set(true);
      this.directContactsError.set('');
    }

    this.api.getAuctionDirectChatContacts(auctionId).subscribe({
      next: (res) => {
        const baseContacts = res.contacts || [];
        const contacts = this.isAdminView()
          ? baseContacts
          : baseContacts.filter((entry) => entry.role === 'admin');
        this.directContacts.set(contacts);

        const selected = this.selectedDirectEmail();
        if (!selected && contacts.length > 0) {
          this.selectedDirectEmail.set(contacts[0].email);
          this.loadDirectMessages(auctionId, contacts[0].email, { silent: true });
        } else if (selected && !contacts.some((entry) => entry.email === selected)) {
          const nextEmail = contacts[0]?.email || '';
          this.selectedDirectEmail.set(nextEmail);
          if (nextEmail) {
            this.loadDirectMessages(auctionId, nextEmail, { silent: true });
          } else {
            this.directMessages.set([]);
          }
        }

        if (!silent) {
          this.directContactsLoading.set(false);
        }
      },
      error: (err: any) => {
        if (!silent) {
          this.directContactsError.set(err?.error?.message || 'Failed to load direct chat contacts.');
          this.directContactsLoading.set(false);
        }
      }
    });
  }

  selectDirectContact(email: string) {
    if (!email || this.selectedDirectEmail() === email) {
      return;
    }

    this.selectedDirectEmail.set(email);
    const auctionId = this.selectedAuction()?._id;
    if (!auctionId) {
      return;
    }
    this.loadDirectMessages(auctionId, email);
  }

  selectedDirectContact() {
    const selectedEmail = this.selectedDirectEmail();
    if (!selectedEmail) {
      return null;
    }
    return this.directContacts().find((entry) => entry.email === selectedEmail) || null;
  }

  isAdminView(): boolean {
    return this.authRole() === 'admin';
  }

  directThreadDisplayName(): string {
    const selected = this.selectedDirectContact();
    if (selected?.name) {
      return selected.name;
    }
    return this.isAdminView() ? 'Recipient' : 'Admin';
  }

  loadDirectMessages(auctionId: string, peerEmail: string, options: { silent?: boolean } = {}) {
    if (!this.isChatActiveForAuction()) {
      this.directMessages.set([]);
      this.directChatError.set('');
      this.directChatLoading.set(false);
      return;
    }

    const { silent = false } = options;
    if (!peerEmail) {
      this.directMessages.set([]);
      return;
    }

    if (!silent) {
      this.directChatLoading.set(true);
      this.directChatError.set('');
    }

    this.api.getAuctionDirectChatMessages(auctionId, peerEmail, 120).subscribe({
      next: (res) => {
        const messages = res.messages || [];
        this.directMessages.set(messages);
        this.trackDirectUnread(peerEmail, messages);
        if (!silent) {
          this.directChatLoading.set(false);
        }
      },
      error: (err: any) => {
        if (!silent) {
          this.directChatError.set(err?.error?.message || 'Failed to load private messages.');
          this.directChatLoading.set(false);
        }
      }
    });
  }

  onDirectChatDraftChanged(value: string) {
    this.directChatDraft.set(value);
  }

  sendDirectChatMessage() {
    const auctionId = this.selectedAuction()?._id;
    const peerEmail = this.selectedDirectEmail();
    const message = this.directChatDraft().trim();

    if (!auctionId || !peerEmail || !message || this.directChatSending() || !this.isChatActiveForAuction()) {
      return;
    }

    this.directChatSending.set(true);
    this.directChatError.set('');

    this.api.sendAuctionDirectChatMessage(auctionId, peerEmail, message).subscribe({
      next: () => {
        this.directChatDraft.set('');
        this.directChatSending.set(false);
        this.loadDirectMessages(auctionId, peerEmail, { silent: true });
        this.loadDirectContacts(auctionId, { silent: true });
      },
      error: (err: any) => {
        this.directChatError.set(err?.error?.message || 'Failed to send private message.');
        this.directChatSending.set(false);
      }
    });
  }

  formatChatTime(value: string) {
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      return '';
    }
    return parsed.toLocaleString();
  }

  toggleChatPanel() {
    if (!this.isChatActiveForAuction()) {
      this.chatVisible.set(false);
      return;
    }
    this.chatVisible.set(!this.chatVisible());
  }

  openChatPanel() {
    if (!this.isChatActiveForAuction()) {
      this.chatVisible.set(false);
      return;
    }
    this.chatVisible.set(true);
  }

  closeChatPanel() {
    this.chatVisible.set(false);
  }

  private resetChatTrackingState() {
    this.groupChatLastSeenAtMs = this.getStoredChatLastSeenAtMs('group');
    this.directChatLastSeenAtMs = this.getStoredChatLastSeenAtMs('direct');
    this.knownGroupMessageIds.clear();
    this.unreadGroupMessageIds.clear();
    this.knownDirectMessageIds.clear();
    this.unreadDirectMessageIds.clear();
    this.initializedDirectPeers.clear();
    this.hasLoadedGroupChatOnce = false;
    this.chatUnreadCount.set(0);
    this.groupChatUnreadCount.set(0);
    this.directChatUnreadCount.set(0);
  }

  private trackGroupUnread(messages: AuctionChatMessageDto[]) {
    const currentUser = (this.userEmail() || '').trim().toLowerCase();

    if (!this.hasLoadedGroupChatOnce) {
      for (const message of messages) {
        const key = this.buildGroupMessageKey(message);
        this.knownGroupMessageIds.add(key);
        const sender = (message.senderEmail || '').trim().toLowerCase();
        const createdAtMs = this.getMessageTimeMs(message.createdAt);
        if (!this.chatVisible() && sender && sender !== currentUser && createdAtMs > this.groupChatLastSeenAtMs) {
          this.unreadGroupMessageIds.add(key);
        }
      }
      this.hasLoadedGroupChatOnce = true;
      this.syncChatUnreadCount();
      return;
    }

    if (this.chatVisible() && this.chatMode() === 'group') {
      this.clearGroupUnread();
      for (const message of messages) {
        this.knownGroupMessageIds.add(this.buildGroupMessageKey(message));
      }
      return;
    }

    for (const message of messages) {
      const key = this.buildGroupMessageKey(message);
      if (this.knownGroupMessageIds.has(key)) {
        continue;
      }
      this.knownGroupMessageIds.add(key);
      const sender = (message.senderEmail || '').trim().toLowerCase();
      if (sender && sender !== currentUser) {
        this.unreadGroupMessageIds.add(key);
      }
    }

    this.syncChatUnreadCount();
  }

  private trackDirectUnread(peerEmail: string, messages: AuctionDirectChatMessageDto[]) {
    const normalizedPeer = (peerEmail || '').trim().toLowerCase();
    const currentUser = (this.userEmail() || '').trim().toLowerCase();

    if (!normalizedPeer) {
      return;
    }

    if (!this.initializedDirectPeers.has(normalizedPeer)) {
      for (const message of messages) {
        const key = this.buildDirectMessageKey(message);
        this.knownDirectMessageIds.add(key);
        const sender = (message.senderEmail || '').trim().toLowerCase();
        const createdAtMs = this.getMessageTimeMs(message.createdAt);
        if (!this.chatVisible() && sender && sender !== currentUser && createdAtMs > this.directChatLastSeenAtMs) {
          this.unreadDirectMessageIds.add(key);
        }
      }
      this.initializedDirectPeers.add(normalizedPeer);
      this.syncChatUnreadCount();
      return;
    }

    if (this.chatVisible() && this.chatMode() === 'direct') {
      this.clearDirectUnread();
      for (const message of messages) {
        this.knownDirectMessageIds.add(this.buildDirectMessageKey(message));
      }
      return;
    }

    for (const message of messages) {
      const key = this.buildDirectMessageKey(message);
      if (this.knownDirectMessageIds.has(key)) {
        continue;
      }
      this.knownDirectMessageIds.add(key);
      const sender = (message.senderEmail || '').trim().toLowerCase();
      if (sender && sender !== currentUser) {
        this.unreadDirectMessageIds.add(key);
      }
    }

    this.syncChatUnreadCount();
  }

  private clearGroupUnread() {
    if (this.unreadGroupMessageIds.size === 0) {
      return;
    }
    this.unreadGroupMessageIds.clear();
    this.groupChatLastSeenAtMs = Date.now();
    this.storeChatLastSeenAtMs('group', this.groupChatLastSeenAtMs);
    this.syncChatUnreadCount();
  }

  private clearDirectUnread() {
    if (this.unreadDirectMessageIds.size === 0) {
      return;
    }
    this.unreadDirectMessageIds.clear();
    this.directChatLastSeenAtMs = Date.now();
    this.storeChatLastSeenAtMs('direct', this.directChatLastSeenAtMs);
    this.syncChatUnreadCount();
  }

  private clearAllChatUnread() {
    this.unreadGroupMessageIds.clear();
    this.unreadDirectMessageIds.clear();
    const now = Date.now();
    this.groupChatLastSeenAtMs = now;
    this.directChatLastSeenAtMs = now;
    this.storeChatLastSeenAtMs('group', now);
    this.storeChatLastSeenAtMs('direct', now);
    this.syncChatUnreadCount();
  }

  private syncChatUnreadCount() {
    const groupUnread = this.unreadGroupMessageIds.size;
    const directUnread = this.unreadDirectMessageIds.size;
    this.groupChatUnreadCount.set(groupUnread);
    this.directChatUnreadCount.set(directUnread);
    this.chatUnreadCount.set(groupUnread + directUnread);
  }

  private buildGroupMessageKey(message: AuctionChatMessageDto): string {
    return (
      message._id ||
      `${message.createdAt || ''}|${message.senderEmail || ''}|${message.message || ''}`
    );
  }

  private buildDirectMessageKey(message: AuctionDirectChatMessageDto): string {
    return (
      message._id ||
      `${message.createdAt || ''}|${message.senderEmail || ''}|${message.recipientEmail || ''}|${message.message || ''}`
    );
  }

  private getMessageTimeMs(value: string | undefined): number {
    if (!value) {
      return 0;
    }
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? 0 : parsed;
  }

  private getChatLastSeenStorageKey(type: 'group' | 'direct'): string {
    const auctionId = this.selectedAuction()?._id || this.route.snapshot.paramMap.get('id') || 'unknown';
    const user = (this.userEmail() || '').trim().toLowerCase() || 'unknown';
    return `auctions.chatLastSeen.${type}.${user}.${auctionId}`;
  }

  private getStoredChatLastSeenAtMs(type: 'group' | 'direct'): number {
    const raw = localStorage.getItem(this.getChatLastSeenStorageKey(type));
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) ? parsed : 0;
  }

  private storeChatLastSeenAtMs(type: 'group' | 'direct', value: number) {
    localStorage.setItem(this.getChatLastSeenStorageKey(type), String(value));
  }

  isChatActiveForAuction(): boolean {
    const auction = this.selectedAuction();
    if (!auction) {
      return false;
    }
    return this.getRealtimeStatus(auction) === 'live';
  }

  toggleNotificationsPanel() {
    const shouldOpen = !this.notificationsPanelOpen();
    this.notificationsPanelOpen.set(shouldOpen);

    if (shouldOpen) {
      this.loadNotifications();
    }
  }

  private loadFavoriteItems() {
    try {
      const raw = localStorage.getItem(this.getFavoriteItemsStorageKey());
      if (!raw) {
        this.wishlistIds.set(new Set<string>());
        return;
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        this.wishlistIds.set(new Set<string>());
        return;
      }
      const ids = parsed
        .map((entry) => String(entry || '').trim())
        .filter(Boolean);
      this.wishlistIds.set(new Set(ids));
    } catch {
      this.wishlistIds.set(new Set<string>());
    }
  }

  private persistFavoriteItems() {
    localStorage.setItem(this.getFavoriteItemsStorageKey(), JSON.stringify(Array.from(this.wishlistIds())));
  }

  private getFavoriteItemsStorageKey() {
    const email = (this.userEmail() || '').trim().toLowerCase() || 'anonymous';
    return `auctions.favoriteItems.${email}`;
  }

  isFavorite(itemId: string) {
    return this.wishlistIds().has(itemId);
  }

  toggleFavorite(itemId: string) {
    if (this.isFavorite(itemId)) {
      const next = new Set(this.wishlistIds());
      next.delete(itemId);
      this.wishlistIds.set(next);
      this.persistFavoriteItems();
      return;
    }
    const next = new Set(this.wishlistIds());
    next.add(itemId);
    this.wishlistIds.set(next);
    this.persistFavoriteItems();
  }

  formatWindow(auction: AuctionDto) {
    const start = auction.auctionStartTime ? new Date(auction.auctionStartTime) : null;
    const end = auction.auctionEndTime ? new Date(auction.auctionEndTime) : null;
    if (!start || !end || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      return 'No schedule configured';
    }
    return `${start.toLocaleString()} - ${end.toLocaleString()}`;
  }

  getRealtimeStatus(auction: AuctionDto): AuctionStatus {
    const now = new Date(this.nowMs());
    const start = auction.auctionStartTime ? new Date(auction.auctionStartTime) : null;
    const end = auction.auctionEndTime ? new Date(auction.auctionEndTime) : null;

    const startOk = !!start && !Number.isNaN(start.getTime());
    const endOk = !!end && !Number.isNaN(end.getTime());

    if (!startOk && !endOk) {
      return 'scheduled';
    }

    if (startOk && now < (start as Date)) {
      return 'scheduled';
    }

    if (endOk && now >= (end as Date)) {
      return 'closed';
    }

    return 'live';
  }

  remainingTime(auction: AuctionDto) {
    const end = auction.auctionEndTime ? new Date(auction.auctionEndTime) : null;
    if (!end || Number.isNaN(end.getTime())) {
      return '';
    }

    if (this.getRealtimeStatus(auction) == 'live'){
      const remainingSeconds = Math.max(0, Math.floor((end.getTime() - this.nowMs()) / 1000));
      const hours = Math.floor(remainingSeconds / 3600);
      const minutes = Math.floor((remainingSeconds % 3600) / 60);
      const seconds = remainingSeconds % 60;
      return `${hours}h ${minutes}m ${seconds}s`;
    }
    return '';
  }

  loadUserBalance() {
    const email = (this.userEmail() || '').trim().toLowerCase();
    if (!email) return;
    this.api.getUserInfoByEmail(email).subscribe({
      next: (res: any) => {
        const user = res?.user as any;
        this.userKogbucks.set(typeof user?.kogbucks === 'number' ? user.kogbucks : 0);
        this.userOnHold.set(!!user?.hold);
      },
      error: () => {}
    });
  }

  loadNotifications(options: { silent?: boolean } = {}) {
    const { silent = false } = options;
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

  placeBid(item: ItemDto) {
    const auction = this.selectedAuction();
    if (!auction) return;

    this.biddingItemId.set(item._id);
    this.setBidStatus(item._id, '');

    this.api.placeBid(auction._id, item._id).subscribe({
      next: (res: any) => {
        // Update the item in our list with the new bid data
        const items = this.auctionItems().map((i) =>
          i._id === item._id
            ? { ...i, currentBid: res.currentBid, currentBidderEmail: res.currentBidderEmail }
            : i
        );
        this.auctionItems.set(items);
        this.clearStaleHighestBidderStatus(items);

        // Update auction end time if it was extended
        if (res.auctionEndTime && auction) {
          this.selectedAuction.set({ ...auction, auctionEndTime: res.auctionEndTime });
        }

        // Refresh user balance (kogbucks now on hold)
        this.userOnHold.set(true);
        this.biddingItemId.set(null);
        this.setBidStatus(
          item._id,
          this.getBidButtonLabel({
            ...item,
            currentBid: res.currentBid,
            currentBidderEmail: res.currentBidderEmail
          } as ItemDto)
        );
      },
      error: (err: any) => {
        const msg = err?.error?.message || 'Failed to place bid.';
        const latestBid = err?.error?.currentBid;
        const latestBidderEmail = err?.error?.currentBidderEmail;

        if (typeof latestBid === 'number') {
          const items = this.auctionItems().map((i) =>
            i._id === item._id
              ? { ...i, currentBid: latestBid, currentBidderEmail: latestBidderEmail ?? i.currentBidderEmail }
              : i
          );
          this.auctionItems.set(items);
          this.clearStaleHighestBidderStatus(items);
        }

        this.setBidStatus(item._id, msg);
        this.biddingItemId.set(null);
        // Refresh user state in case hold changed
        this.loadUserBalance();
      }
    });
  }

  getBidButtonLabel(item: ItemDto): string {
    if (this.biddingItemId() === item._id) return 'Placing bid...';
    if (item.currentBidderEmail === this.userEmail()) return 'You are highest bidder';
    if (this.userOnHold()) return 'KogBucks on hold';
    if (this.userKogbucks() <= 0) return 'No KogBucks';
    if (this.userKogbucks() <= (item.currentBid || 0)) return 'Balance too low';
    return `Bid ${this.userKogbucks()} KB`;
  }

  private setBidStatus(itemId: string, message: string) {
    this.bidStatusMap.set({ ...this.bidStatusMap(), [itemId]: message });
  }

  private clearStaleHighestBidderStatus(items: ItemDto[]) {
    const currentStatuses = this.bidStatusMap();
    const nextStatuses = { ...currentStatuses };
    let changed = false;

    for (const item of items) {
      const status = currentStatuses[item._id];
      if (!status || status !== 'You are highest bidder') {
        continue;
      }

      if (item.currentBidderEmail !== this.userEmail()) {
        delete nextStatuses[item._id];
        changed = true;
      }
    }

    if (changed) {
      this.bidStatusMap.set(nextStatuses);
    }
  }

  enterAuction(id: string) {
    this.router.navigateByUrl(`/auctions/${id}`);
  }

  backToAuctions() {
    this.router.navigateByUrl('/auctions');
  }

  goToWishlist() {
    const auction = this.selectedAuction();
    if (!auction?._id) {
      this.router.navigateByUrl('/wishlist');
      return;
    }
    this.router.navigateByUrl(`/wishlist/${auction._id}`);
  }
}

