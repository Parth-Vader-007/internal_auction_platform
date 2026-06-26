import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AdminNavbarComponent } from '../../components/admin-navbar/admin-navbar.component';
import {
  ApiService,
  AuctionChatMessageDto,
  AuctionDirectChatContactDto,
  AuctionDirectChatMessageDto,
  AuctionDto,
} from '../../service/api.service';

@Component({
  selector: 'app-admin-chats',
  standalone: true,
  imports: [CommonModule, AdminNavbarComponent],
  template: `
    <app-admin-navbar activePage="chats"></app-admin-navbar>

    <div class="page">
      <div class="hero">
        <div class="hero__row">
          <div>
            <h1>Admin Chats</h1>
            <p>Participate in auction group chat and direct messages with users.</p>
          </div>
        </div>
      </div>

      <div class="chat-layout">
        <section class="chat-sidebar">
          <h2>Auctions</h2>

          <p class="status" *ngIf="loadingAuctions()">Loading auctions...</p>
          <p class="status error" *ngIf="!loadingAuctions() && auctionsError()">{{ auctionsError() }}</p>

          <div class="auction-list" *ngIf="!loadingAuctions() && auctions().length > 0">
            <button
              type="button"
              class="auction-pill"
              *ngFor="let auction of auctions()"
              [class.auction-pill--active]="selectedAuctionId() === auction._id"
              (click)="selectAuction(auction._id)"
            >
              <span class="auction-pill__title">{{ auction.title }}</span>
              <span class="auction-pill__meta">{{ auction.auctionStatus | titlecase }}</span>
            </button>
          </div>
        </section>

        <section class="chat-main" *ngIf="selectedAuction(); else noAuctionSelected">
          <div class="chat-main__top">
            <h2>{{ selectedAuction()?.title }}</h2>
            <div class="chat-main__modes">
              <button class="tab" type="button" [class.active]="chatMode() === 'group'" (click)="setChatMode('group')">Group chat</button>
              <button class="tab" type="button" [class.active]="chatMode() === 'direct'" (click)="setChatMode('direct')">Direct chat</button>
            </div>
          </div>

          <p class="status" *ngIf="!isAuctionLive()">Chat opens only when this auction is live.</p>

          <div class="chat-panel" *ngIf="chatMode() === 'group'">
            <p class="status" *ngIf="groupLoading()">Loading group messages...</p>
            <p class="status error" *ngIf="groupError()">{{ groupError() }}</p>

            <div class="chat-list" *ngIf="!groupLoading() && groupMessages().length > 0">
              <article class="chat-message" *ngFor="let msg of groupMessages()" [class.chat-message--mine]="msg.senderEmail === adminEmail()">
                <div class="chat-message__head">
                  <span>{{ msg.senderEmail === adminEmail() ? 'You' : msg.senderName }}</span>
                  <time>{{ formatChatTime(msg.createdAt) }}</time>
                </div>
                <p>{{ msg.message }}</p>
              </article>
            </div>

            <p class="status" *ngIf="!groupLoading() && groupMessages().length === 0">No group messages yet.</p>

            <div class="chat-compose">
              <input
                #groupInput
                class="chat-compose__input"
                type="text"
                maxlength="500"
                [value]="groupDraft()"
                [disabled]="groupSending() || !isAuctionLive()"
                placeholder="Send message to all in this auction"
                (input)="groupDraft.set(groupInput.value)"
                (keydown.enter)="sendGroupMessage()"
              />
              <button class="primary-button" type="button" [disabled]="groupSending() || !groupDraft().trim() || !isAuctionLive()" (click)="sendGroupMessage()">
                {{ groupSending() ? 'Sending...' : 'Send' }}
              </button>
            </div>
          </div>

          <div class="chat-panel chat-panel--direct" *ngIf="chatMode() === 'direct'">
            <div class="direct-layout">
              <aside class="direct-contacts">
                <p class="status" *ngIf="directContactsLoading()">Loading contacts...</p>
                <p class="status error" *ngIf="directContactsError()">{{ directContactsError() }}</p>

                <p class="status" *ngIf="!directContactsLoading() && isAuctionLive() && directContacts().length === 0">No invited users found for this auction.</p>

                <button
                  type="button"
                  class="contact-item"
                  *ngFor="let contact of directContacts()"
                  [class.contact-item--active]="contact.email === selectedDirectEmail()"
                  (click)="selectDirectContact(contact.email)"
                >
                  <div class="contact-item__head">
                    <span>{{ contact.name }}</span>
                    <span class="contact-role" [class.contact-role--admin]="contact.role === 'admin'">{{ contact.role }}</span>
                  </div>
                  <p class="contact-item__preview" *ngIf="contact.lastMessage; else newChat">{{ contact.lastMessage }}</p>
                  <ng-template #newChat><p class="contact-item__new">New conversation</p></ng-template>
                </button>
              </aside>

              <section class="direct-thread" *ngIf="selectedDirectEmail(); else noDirectTarget">
                <h3>Chat with {{ selectedDirectContactName() }}</h3>

                <p class="status" *ngIf="directLoading()">Loading direct messages...</p>
                <p class="status error" *ngIf="directError()">{{ directError() }}</p>

                <div class="chat-list" *ngIf="!directLoading() && directMessages().length > 0">
                  <article class="chat-message" *ngFor="let msg of directMessages()" [class.chat-message--mine]="msg.senderEmail === adminEmail()">
                    <div class="chat-message__head">
                      <span>{{ msg.senderEmail === adminEmail() ? 'You' : msg.senderName }}</span>
                      <time>{{ formatChatTime(msg.createdAt) }}</time>
                    </div>
                    <p>{{ msg.message }}</p>
                  </article>
                </div>

                <p class="status" *ngIf="!directLoading() && directMessages().length === 0">No direct messages yet.</p>

                <div class="chat-compose">
                  <input
                    #directInput
                    class="chat-compose__input"
                    type="text"
                    maxlength="500"
                    [value]="directDraft()"
                    [disabled]="directSending() || !isAuctionLive()"
                    placeholder="Send direct message"
                    (input)="directDraft.set(directInput.value)"
                    (keydown.enter)="sendDirectMessage()"
                  />
                  <button class="primary-button" type="button" [disabled]="directSending() || !directDraft().trim() || !selectedDirectEmail() || !isAuctionLive()" (click)="sendDirectMessage()">
                    {{ directSending() ? 'Sending...' : 'Send' }}
                  </button>
                </div>
              </section>
            </div>
          </div>
        </section>
      </div>

      <ng-template #noAuctionSelected>
        <section class="empty-state">
          <p>Select an auction to open chats.</p>
        </section>
      </ng-template>

      <ng-template #noDirectTarget>
        <section class="empty-state">
          <p>Select a contact to start direct messaging.</p>
        </section>
      </ng-template>
    </div>
  `,
  styleUrls: ['../../app.css', './admin-chats.component.css'],
})
export class AdminChatsComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);

  private pollInterval: ReturnType<typeof setInterval> | null = null;

  protected readonly adminEmail = signal((localStorage.getItem('authEmail') || '').trim().toLowerCase());

  protected readonly auctions = signal<AuctionDto[]>([]);
  protected readonly loadingAuctions = signal(false);
  protected readonly auctionsError = signal('');
  protected readonly selectedAuctionId = signal('');

  protected readonly chatMode = signal<'group' | 'direct'>('group');

  protected readonly groupMessages = signal<AuctionChatMessageDto[]>([]);
  protected readonly groupDraft = signal('');
  protected readonly groupLoading = signal(false);
  protected readonly groupSending = signal(false);
  protected readonly groupError = signal('');

  protected readonly directContacts = signal<AuctionDirectChatContactDto[]>([]);
  protected readonly selectedDirectEmail = signal('');
  protected readonly directContactsLoading = signal(false);
  protected readonly directContactsError = signal('');

  protected readonly directMessages = signal<AuctionDirectChatMessageDto[]>([]);
  protected readonly directDraft = signal('');
  protected readonly directLoading = signal(false);
  protected readonly directSending = signal(false);
  protected readonly directError = signal('');

  ngOnInit(): void {
    if (localStorage.getItem('authRole') !== 'admin' || !localStorage.getItem('authToken')) {
      this.router.navigateByUrl('/');
      return;
    }

    this.loadAuctions();
    this.startPolling();
  }

  ngOnDestroy(): void {
    this.stopPolling();
  }

  loadAuctions() {
    this.loadingAuctions.set(true);
    this.auctionsError.set('');

    this.api.listAuctionsAsAdmin('all').subscribe({
      next: (res) => {
        const list = res.auctions || [];
        this.auctions.set(list);
        this.loadingAuctions.set(false);

        if (!this.selectedAuctionId() && list.length > 0) {
          this.selectAuction(list[0]._id);
        }
      },
      error: (err) => {
        this.auctionsError.set(err?.error?.message || 'Failed to load auctions.');
        this.loadingAuctions.set(false);
      },
    });
  }

  selectAuction(auctionId: string) {
    if (!auctionId) {
      return;
    }

    this.selectedAuctionId.set(auctionId);
    this.groupDraft.set('');
    this.directDraft.set('');
    this.groupError.set('');
    this.directError.set('');

    this.loadGroupMessages();
    this.loadDirectContacts();
  }

  selectedAuction() {
    return this.auctions().find((a) => a._id === this.selectedAuctionId()) || null;
  }

  isAuctionLive(): boolean {
    return this.selectedAuction()?.auctionStatus === 'live';
  }

  setChatMode(mode: 'group' | 'direct') {
    if (this.chatMode() === mode) {
      return;
    }

    this.chatMode.set(mode);
    if (mode === 'group') {
      this.loadGroupMessages();
      return;
    }

    this.loadDirectContacts();
    if (this.selectedDirectEmail()) {
      this.loadDirectMessages(this.selectedDirectEmail());
    }
  }

  loadGroupMessages(options: { silent?: boolean } = {}) {
    const auctionId = this.selectedAuctionId();
    if (!auctionId) {
      this.groupMessages.set([]);
      return;
    }

    if (!this.isAuctionLive()) {
      this.groupMessages.set([]);
      this.groupLoading.set(false);
      this.groupError.set('');
      return;
    }

    const { silent = false } = options;
    if (!silent) {
      this.groupLoading.set(true);
      this.groupError.set('');
    }

    this.api.getAuctionChat(auctionId, 120).subscribe({
      next: (res) => {
        this.groupMessages.set(res.messages || []);
        if (!silent) {
          this.groupLoading.set(false);
        }
      },
      error: (err) => {
        if (!silent) {
          this.groupError.set(err?.error?.message || 'Failed to load group chat.');
          this.groupLoading.set(false);
        }
      },
    });
  }

  sendGroupMessage() {
    const auctionId = this.selectedAuctionId();
    const message = this.groupDraft().trim();
    if (!auctionId || !message || this.groupSending() || !this.isAuctionLive()) {
      return;
    }

    this.groupSending.set(true);
    this.groupError.set('');

    this.api.sendAuctionChatMessage(auctionId, message).subscribe({
      next: () => {
        this.groupDraft.set('');
        this.groupSending.set(false);
        this.loadGroupMessages({ silent: true });
      },
      error: (err) => {
        this.groupError.set(err?.error?.message || 'Failed to send group message.');
        this.groupSending.set(false);
      },
    });
  }

  loadDirectContacts(options: { silent?: boolean } = {}) {
    const auctionId = this.selectedAuctionId();
    if (!auctionId) {
      this.directContacts.set([]);
      return;
    }

    if (!this.isAuctionLive()) {
      this.directContacts.set([]);
      this.selectedDirectEmail.set('');
      this.directMessages.set([]);
      this.directContactsLoading.set(false);
      this.directContactsError.set('');
      return;
    }

    const { silent = false } = options;
    if (!silent) {
      this.directContactsLoading.set(true);
      this.directContactsError.set('');
    }

    this.api.getAuctionDirectChatContacts(auctionId).subscribe({
      next: (res) => {
        const contacts = (res.contacts || []).filter((entry) => entry.email !== this.adminEmail());
        this.directContacts.set(contacts);

        const selected = this.selectedDirectEmail();
        if (!selected && contacts.length > 0) {
          this.selectedDirectEmail.set(contacts[0].email);
          this.loadDirectMessages(contacts[0].email, { silent: true });
        } else if (selected && !contacts.some((entry) => entry.email === selected)) {
          const fallback = contacts[0]?.email || '';
          this.selectedDirectEmail.set(fallback);
          if (fallback) {
            this.loadDirectMessages(fallback, { silent: true });
          } else {
            this.directMessages.set([]);
          }
        }

        if (!silent) {
          this.directContactsLoading.set(false);
        }
      },
      error: (err) => {
        if (!silent) {
          this.directContactsError.set(err?.error?.message || 'Failed to load direct contacts.');
          this.directContactsLoading.set(false);
        }
      },
    });
  }

  selectDirectContact(email: string) {
    if (!email || this.selectedDirectEmail() === email) {
      return;
    }

    this.selectedDirectEmail.set(email);
    this.loadDirectMessages(email);
  }

  selectedDirectContactName(): string {
    const selected = this.directContacts().find((entry) => entry.email === this.selectedDirectEmail());
    return selected?.name || this.selectedDirectEmail();
  }

  loadDirectMessages(peerEmail: string, options: { silent?: boolean } = {}) {
    const auctionId = this.selectedAuctionId();
    if (!auctionId || !peerEmail) {
      this.directMessages.set([]);
      return;
    }

    if (!this.isAuctionLive()) {
      this.directMessages.set([]);
      this.directLoading.set(false);
      this.directError.set('');
      return;
    }

    const { silent = false } = options;
    if (!silent) {
      this.directLoading.set(true);
      this.directError.set('');
    }

    this.api.getAuctionDirectChatMessages(auctionId, peerEmail, 150).subscribe({
      next: (res) => {
        this.directMessages.set(res.messages || []);
        if (!silent) {
          this.directLoading.set(false);
        }
      },
      error: (err) => {
        if (!silent) {
          this.directError.set(err?.error?.message || 'Failed to load direct messages.');
          this.directLoading.set(false);
        }
      },
    });
  }

  sendDirectMessage() {
    const auctionId = this.selectedAuctionId();
    const peerEmail = this.selectedDirectEmail();
    const message = this.directDraft().trim();

    if (!auctionId || !peerEmail || !message || this.directSending() || !this.isAuctionLive()) {
      return;
    }

    this.directSending.set(true);
    this.directError.set('');

    this.api.sendAuctionDirectChatMessage(auctionId, peerEmail, message).subscribe({
      next: () => {
        this.directDraft.set('');
        this.directSending.set(false);
        this.loadDirectMessages(peerEmail, { silent: true });
        this.loadDirectContacts({ silent: true });
      },
      error: (err) => {
        this.directError.set(err?.error?.message || 'Failed to send direct message.');
        this.directSending.set(false);
      },
    });
  }

  formatChatTime(value: string) {
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      return '';
    }
    return parsed.toLocaleString();
  }

  private startPolling() {
    this.stopPolling();
    this.pollInterval = setInterval(() => {
      if (!this.selectedAuctionId()) {
        return;
      }

      if (this.chatMode() === 'group') {
        this.loadGroupMessages({ silent: true });
        return;
      }

      this.loadDirectContacts({ silent: true });
      if (this.selectedDirectEmail()) {
        this.loadDirectMessages(this.selectedDirectEmail(), { silent: true });
      }
    }, 3500);
  }

  private stopPolling() {
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
  }

}
