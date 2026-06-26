import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ApiService, AdminUserDto, AuctionDto } from '../../service/api.service';
import { AdminNavbarComponent } from '../../components/admin-navbar/admin-navbar.component';

@Component({
  selector: 'app-admin-auctions',
  standalone: true,
  imports: [CommonModule, AdminNavbarComponent],
  template: `
    <app-admin-navbar activePage="auctions"></app-admin-navbar>
    <main class="page">

      <section class="hero">
        <div>
          <h1>Auctions</h1>
          <p>Create and manage all auctions from one place.</p>
        </div>
        <div class="hero-actions">
          <button class="primary-button" type="button" (click)="openAuctionModal()">Create auction</button>
        </div>
      </section>

      <div class="tabs">
        <button class="tab" [class.active]="statusFilter() === 'all'" (click)="setStatus('all')">All</button>
        <button class="tab" [class.active]="statusFilter() === 'live'" (click)="setStatus('live')">Live</button>
        <button class="tab" [class.active]="statusFilter() === 'scheduled'" (click)="setStatus('scheduled')">Scheduled</button>
        <button class="tab" [class.active]="statusFilter() === 'closed'" (click)="setStatus('closed')">Closed</button>
      </div>

      <p class="status" *ngIf="loading()">Loading auctions...</p>
      <p class="status error" *ngIf="!loading() && errorMessage()">{{ errorMessage() }}</p>
      <p class="status" *ngIf="!loading() && !errorMessage() && auctions().length === 0">No auctions found.</p>

      <section class="grid" *ngIf="!loading() && !errorMessage() && auctions().length > 0">
        <article class="card" *ngFor="let auction of auctions()">
          <img class="img" [src]="auction.imageUrl || fallbackImage" [alt]="auction.title" />
          <div class="content">
            <h3>{{ auction.title }}</h3>
            <p class="desc">{{ auction.description || 'No description provided.' }}</p>
            <p class="meta">
              <span class="badge" [class.badge--live]="auction.auctionStatus === 'live'" [class.badge--scheduled]="auction.auctionStatus === 'scheduled'" [class.badge--closed]="auction.auctionStatus === 'closed'">
                {{ auction.auctionStatus | titlecase }}
              </span>
              <span>{{ formatWindow(auction) }}</span>
            </p>
            <div class="row">
              <p class="items">{{ auction.itemCount || 0 }} items</p>
              <button class="primary-button" type="button" [disabled]="auction.auctionStatus === 'closed'" (click)="goToAuctionItems(auction)">
                Manage items
              </button>
            </div>

            <div class="actions">
              <button class="ghost-button" type="button" [disabled]="auction.auctionStatus === 'closed'" (click)="openAuctionModal(auction)">Edit</button>
              <button class="ghost-button" type="button" [disabled]="auction.auctionStatus === 'closed'" (click)="openInviteModal(auction)">Invite reps</button>
              <button class="ghost-button" type="button" [disabled]="auction.auctionStatus === 'closed'" (click)="openAddItemModal(auction)">Add item</button>
              <button class="ghost-button" type="button" (click)="openAnnouncementModal(auction)">
                Announce
              </button>
              <button class="ghost-button" type="button" (click)="goToAuctionReport(auction)">
                View report
              </button>
              <button class="primary-button" type="button" [disabled]="auction.auctionStatus !== 'scheduled' || actionLoadingId() === auction._id" (click)="launchAuction(auction)">
                Launch
              </button>
              <button class="ghost-button" type="button" [disabled]="auction.auctionStatus !== 'live' || actionLoadingId() === auction._id" (click)="closeAuction(auction)">
                Close
              </button>
            </div>
          </div>
        </article>
      </section>

      <p class="status" [class.error]="statusMessage().toLowerCase().includes('fail') || statusMessage().toLowerCase().includes('invalid')">
        {{ statusMessage() }}
      </p>
    </main>

    <div class="modal-backdrop" *ngIf="showAuctionModal()" (click)="closeAuctionModal()">
      <div class="modal" (click)="$event.stopPropagation()">
        <div class="modal-header">
          <h2>{{ editingAuctionId() ? 'Edit auction schedule' : 'Create auction' }}</h2>
          <button class="link-button" type="button" (click)="closeAuctionModal()">Close</button>
        </div>

        <form
          class="panel-form"
          (submit)="submitAuctionForm($event, auctionTitle.value, auctionDescription.value, auctionImage.value, auctionStart.value, auctionEnd.value)"
        >
          <label class="field field--row">
            <span>Title <span class="required-indicator" aria-hidden="true">*</span></span>
            <input
              #auctionTitle
              [value]="auctionFormTitle()"
              type="text"
              name="auctionTitle"
              placeholder="Q2 Electronics Event"
              [class.field-input--error]="!!auctionFieldErrors().title"
              [attr.aria-invalid]="auctionFieldErrors().title ? 'true' : null"
              [attr.aria-describedby]="auctionFieldErrors().title ? 'auctionTitleError' : null"
              (input)="clearAuctionFieldError('title')"
            />
            <p id="auctionTitleError" class="form-error" *ngIf="auctionFieldErrors().title">{{ auctionFieldErrors().title }}</p>
          </label>

          <label class="field field--row">
            <span>Description <span class="required-indicator" aria-hidden="true">*</span></span>
            <input
              #auctionDescription
              [value]="auctionFormDescription()"
              type="text"
              name="auctionDescription"
              placeholder="Quarterly featured devices and bundles"
              [class.field-input--error]="!!auctionFieldErrors().description"
              [attr.aria-invalid]="auctionFieldErrors().description ? 'true' : null"
              [attr.aria-describedby]="auctionFieldErrors().description ? 'auctionDescriptionError' : null"
              (input)="clearAuctionFieldError('description')"
            />
            <p id="auctionDescriptionError" class="form-error" *ngIf="auctionFieldErrors().description">{{ auctionFieldErrors().description }}</p>
          </label>

          <label class="field field--row">
            <span>Image URL</span>
            <input #auctionImage [value]="auctionFormImageUrl()" type="url" name="auctionImageUrl" placeholder="https://..." />
          </label>

          <label class="field field--row">
            <span>Starts at <span class="required-indicator" aria-hidden="true">*</span></span>
            <input
              #auctionStart
              [value]="auctionFormStart()"
              type="datetime-local"
              name="auctionStart"
              [class.field-input--error]="!!auctionFieldErrors().start"
              [attr.aria-invalid]="auctionFieldErrors().start ? 'true' : null"
              [attr.aria-describedby]="auctionFieldErrors().start ? 'auctionStartError' : null"
              (input)="clearAuctionFieldError('start')"
            />
            <p id="auctionStartError" class="form-error" *ngIf="auctionFieldErrors().start">{{ auctionFieldErrors().start }}</p>
          </label>

          <label class="field field--row">
            <span>Ends at <span class="required-indicator" aria-hidden="true">*</span></span>
            <input
              #auctionEnd
              [value]="auctionFormEnd()"
              type="datetime-local"
              name="auctionEnd"
              [class.field-input--error]="!!auctionFieldErrors().end"
              [attr.aria-invalid]="auctionFieldErrors().end ? 'true' : null"
              [attr.aria-describedby]="auctionFieldErrors().end ? 'auctionEndError' : null"
              (input)="clearAuctionFieldError('end')"
            />
            <p id="auctionEndError" class="form-error" *ngIf="auctionFieldErrors().end">{{ auctionFieldErrors().end }}</p>
          </label>

          <div class="modal-actions">
            <button
              class="primary-button"
              type="submit"
              [disabled]="savingAuction()"
            >
              {{ savingAuction() ? 'Saving...' : editingAuctionId() ? 'Save schedule' : 'Create auction' }}
            </button>
            <button class="link-button" type="button" (click)="closeAuctionModal()">Cancel</button>
          </div>

          <p *ngIf="auctionModalStatus()" class="status" [class.error]="auctionModalStatus().toLowerCase().includes('please') || auctionModalStatus().toLowerCase().includes('invalid') || auctionModalStatus().toLowerCase().includes('failed')">
            {{ auctionModalStatus() }}
          </p>
        </form>
      </div>
    </div>

    <div class="modal-backdrop" *ngIf="showAddItemModal()" (click)="closeAddItemModal()">
      <div class="modal modal--narrow" (click)="$event.stopPropagation()">
        <div class="modal-header">
          <h2>Add item to auction</h2>
          <button class="link-button" type="button" (click)="closeAddItemModal()">Close</button>
        </div>

        <form
          class="panel-form"
          (submit)="submitAddItemForm($event, itemTitle.value, itemCategory.value, itemType.value, itemDescription.value, itemImage.value, itemEstimatedValue.value)"
        >
          <p class="status">Auction: <strong>{{ addItemAuctionTitle() }}</strong></p>

          <label class="field field--row">
            <span>Item title <span class="required-indicator" aria-hidden="true">*</span></span>
            <input
              #itemTitle
              type="text"
              name="itemTitle"
              placeholder="MacBook Pro M3"
              [class.field-input--error]="!!addItemFieldErrors().title"
              (input)="clearAddItemFieldError('title')"
            />
            <p class="form-error" *ngIf="addItemFieldErrors().title">{{ addItemFieldErrors().title }}</p>
          </label>

          <label class="field field--row">
            <span>Description <span class="required-indicator" aria-hidden="true">*</span></span>
            <input
              #itemDescription
              type="text"
              name="itemDescription"
              placeholder="14-inch, 16GB RAM, 512GB SSD"
              [class.field-input--error]="!!addItemFieldErrors().description"
              (input)="clearAddItemFieldError('description')"
            />
            <p class="form-error" *ngIf="addItemFieldErrors().description">{{ addItemFieldErrors().description }}</p>
          </label>

          <label class="field field--row">
            <span>Category</span>
            <input #itemCategory type="text" placeholder="Laptops" />
          </label>

          <label class="field field--row">
            <span>Type</span>
            <select #itemType class="field-input" (change)="clearAddItemFieldError('type')" name="itemType" aria-label="Item type">
              <option value="" disabled selected>Select type</option>
              <option value="physical">Physical</option>
              <option value="digital">Digital</option>
            </select>
            <p class="form-error" *ngIf="addItemFieldErrors().type">{{ addItemFieldErrors().type }}</p>
          </label>

          <label class="field field--row">
            <span>Image URL</span>
            <input #itemImage type="url" name="itemImageUrl" placeholder="https://..." />
          </label>

          <label class="field field--row">
            <span>Estimated value</span>
            <input
              #itemEstimatedValue
              type="number"
              name="itemEstimatedValue"
              min="0"
              step="0.01"
              placeholder="250"
              [class.field-input--error]="!!addItemFieldErrors().estimatedValue"
              (input)="clearAddItemFieldError('estimatedValue')"
            />
            <p class="form-error" *ngIf="addItemFieldErrors().estimatedValue">
              {{ addItemFieldErrors().estimatedValue }}
            </p>
          </label>

          <div class="modal-actions">
            <button class="primary-button" type="submit" [disabled]="itemSaving()">
              {{ itemSaving() ? 'Saving...' : 'Add item' }}
            </button>
            <button class="link-button" type="button" (click)="closeAddItemModal()">Cancel</button>
          </div>
        </form>
      </div>
    </div>

    <div class="modal-backdrop" *ngIf="showInviteModal()" (click)="closeInviteModal()">
      <div class="modal" (click)="$event.stopPropagation()">
        <div class="modal-header">
          <h2>Invite reps to auction</h2>
          <button class="link-button" type="button" (click)="closeInviteModal()">Close</button>
        </div>

        <form class="panel-form" (submit)="$event.preventDefault()">
          <p class="status">Auction: <strong>{{ inviteAuctionTitle() }}</strong></p>
          <label class="field field--row">
            <span>Search reps</span>
            <input
              type="text"
              [value]="inviteSearch()"
              (input)="inviteSearch.set(($any($event.target).value || '').trim().toLowerCase())"
              placeholder="Search by name or email"
            />
          </label>

          <p class="status" *ngIf="filteredInviteUsers().length === 0">No matching users to invite.</p>
          <div class="invite-list" *ngIf="filteredInviteUsers().length > 0">
            <div class="invite-row invite-row--header">
              <span>Available reps</span>
              <span>Actions</span>
            </div>
            <div class="invite-row" *ngFor="let user of filteredInviteUsers()">
              <span>{{ user.firstName || '' }} {{ user.lastName || '' }} ({{ user.email }})</span>
              <span><button class="primary-button" type="button" [disabled]="inviteSaving()" (click)="addInvitedRep(user.email)">Add</button></span>
            </div>
          </div>

          <p class="status" *ngIf="invitedReps().length === 0">No invited reps yet.</p>
          <div class="invite-list" *ngIf="invitedReps().length > 0">
            <div class="invite-row invite-row--header">
              <span>Email</span>
              <span>Actions</span>
            </div>
            <div class="invite-row" *ngFor="let email of invitedReps()">
              <span>{{ email }}</span>
              <span><button class="link-button" type="button" [disabled]="inviteSaving()" (click)="removeInvitedRep(email)">Remove</button></span>
            </div>
          </div>
        </form>
      </div>
    </div>

    <div class="modal-backdrop" *ngIf="showAnnouncementModal()" (click)="closeAnnouncementModal()">
      <div class="modal modal--narrow" (click)="$event.stopPropagation()">
        <div class="modal-header">
          <h2>Auction announcement</h2>
          <button class="link-button" type="button" (click)="closeAnnouncementModal()">Close</button>
        </div>

        <form class="panel-form" (submit)="submitAnnouncement($event)">
          <p class="status">Auction: <strong>{{ announcementAuctionTitle() }}</strong></p>
          <p class="status">Only users invited to this auction will receive this message.</p>

          <label class="field field--row field--row-top">
            <span>Message <span class="required-indicator" aria-hidden="true">*</span></span>
            <textarea
              #announcementInput
              rows="5"
              maxlength="500"
              placeholder="Example: Winners are posted. Gift card winner is Alex Chen."
              [value]="announcementMessage()"
              [disabled]="announcementSending()"
              (input)="onAnnouncementInput((announcementInput.value || '').toString())"
            ></textarea>
          </label>
          <p class="status error" *ngIf="announcementError()">{{ announcementError() }}</p>

          <div class="modal-actions">
            <button class="primary-button" type="submit" [disabled]="announcementSending() || !announcementMessage().trim()">
              {{ announcementSending() ? 'Sending...' : 'Send' }}
            </button>
            <button class="link-button" type="button" (click)="closeAnnouncementModal()">Cancel</button>
          </div>
        </form>
      </div>
    </div>
  `,
  styleUrls: ['../../app.css', './admin-auctions.component.css']
})
export class AdminAuctionsComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);

  protected readonly auctions = signal<AuctionDto[]>([]);
  protected readonly loading = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly statusMessage = signal('');
  protected readonly actionLoadingId = signal<string | null>(null);
  protected readonly statusFilter = signal<'all' | 'scheduled' | 'live' | 'closed'>('all');

  protected readonly showAuctionModal = signal(false);
  protected readonly editingAuctionId = signal<string | null>(null);
  protected readonly savingAuction = signal(false);
  protected readonly auctionModalStatus = signal('');
  protected readonly auctionFormTitle = signal('');
  protected readonly auctionFormDescription = signal('');
  protected readonly auctionFormImageUrl = signal('');
  protected readonly auctionFormStart = signal('');
  protected readonly auctionFormEnd = signal('');
  protected readonly auctionFieldErrors = signal<{ title: string; description: string; start: string; end: string }>({
    title: '',
    description: '',
    start: '',
    end: ''
  });

  protected readonly showInviteModal = signal(false);
  protected readonly inviteAuctionId = signal('');
  protected readonly inviteAuctionTitle = signal('');
  protected readonly inviteSearch = signal('');
  protected readonly invitedReps = signal<string[]>([]);
  protected readonly inviteSaving = signal(false);
  protected readonly users = signal<AdminUserDto[]>([]);

  protected readonly showAnnouncementModal = signal(false);
  protected readonly announcementAuctionId = signal('');
  protected readonly announcementAuctionTitle = signal('');
  protected readonly announcementMessage = signal('');
  protected readonly announcementError = signal('');
  protected readonly announcementSending = signal(false);

  protected readonly showAddItemModal = signal(false);
  protected readonly addItemAuctionId = signal('');
  protected readonly addItemAuctionTitle = signal('');
  protected readonly itemSaving = signal(false);
  protected readonly addItemFieldErrors = signal<{ title: string; description: string; estimatedValue: string; type: string }>({
    title: '',
    description: '',
    estimatedValue: '',
    type: ''
  });

  protected readonly fallbackImage =
    'https://images.unsplash.com/photo-1516321497487-e288fb19713f?w=900&q=80&auto=format&fit=crop';

  ngOnInit(): void {
    if (localStorage.getItem('authRole') !== 'admin' || !localStorage.getItem('authToken')) {
      this.router.navigateByUrl('/');
      return;
    }
    this.loadAuctions();
    this.loadUsers();
  }

  setStatus(status: 'all' | 'scheduled' | 'live' | 'closed') {
    if (this.statusFilter() === status) return;
    this.statusFilter.set(status);
    this.loadAuctions();
  }

  loadAuctions() {
    this.loading.set(true);
    this.errorMessage.set('');
    this.api.listAuctionsAsAdmin(this.statusFilter()).subscribe({
      next: (res) => {
        this.auctions.set(res.auctions || []);
        this.loading.set(false);
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.message || 'Failed to load auctions.');
        this.loading.set(false);
      }
    });
  }

  loadUsers() {
    this.api.listUsersAsAdmin().subscribe({
      next: (res) => this.users.set(res.users || []),
      error: () => this.users.set([])
    });
  }

  formatWindow(auction: AuctionDto): string {
    const start = auction.auctionStartTime ? new Date(auction.auctionStartTime) : null;
    const end = auction.auctionEndTime ? new Date(auction.auctionEndTime) : null;
    if (!start || !end || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      return 'No schedule';
    }
    return `${start.toLocaleString()} - ${end.toLocaleString()}`;
  }

  openAuctionModal(auction?: AuctionDto) {
    this.auctionModalStatus.set('');
    this.resetAuctionErrors();
    if (auction) {
      this.editingAuctionId.set(auction._id);
      this.auctionFormTitle.set(auction.title || '');
      this.auctionFormDescription.set(auction.description || '');
      this.auctionFormImageUrl.set(auction.imageUrl || '');
      this.auctionFormStart.set(this.toDatetimeLocal(auction.auctionStartTime));
      this.auctionFormEnd.set(this.toDatetimeLocal(auction.auctionEndTime));
    } else {
      this.editingAuctionId.set(null);
      this.auctionFormTitle.set('');
      this.auctionFormDescription.set('');
      this.auctionFormImageUrl.set('');
      this.auctionFormStart.set('');
      this.auctionFormEnd.set('');
    }
    this.showAuctionModal.set(true);
  }

  closeAuctionModal() {
    this.showAuctionModal.set(false);
    this.editingAuctionId.set(null);
    this.savingAuction.set(false);
    this.auctionModalStatus.set('');
    this.resetAuctionErrors();
  }

  submitAuctionForm(
    event: Event,
    title: string,
    description: string,
    imageUrl: string,
    auctionStartTime: string,
    auctionEndTime: string
  ) {
    event.preventDefault();
    if (this.savingAuction()) {
      return;
    }

    this.saveAuction(title, description, imageUrl, auctionStartTime, auctionEndTime);
  }

  clearAuctionFieldError(field: 'title' | 'description' | 'start' | 'end') {
    const current = this.auctionFieldErrors();
    if (!current[field]) {
      return;
    }

    const next = { ...current };
    next[field] = '';
    this.auctionFieldErrors.set(next);
  }

  saveAuction(
    title: string,
    description: string,
    imageUrl: string,
    auctionStartTime: string,
    auctionEndTime: string
  ) {
    this.auctionModalStatus.set('');
    this.resetAuctionErrors();

    const trimmedTitle = title.trim();
    const trimmedDescription = description.trim();
    const trimmedImageUrl = imageUrl.trim();

    const errors = {
      title: '',
      description: '',
      start: '',
      end: ''
    };

    if (!trimmedTitle) {
      errors.title = 'Title is required.';
    }

    if (!trimmedDescription) {
      errors.description = 'Description is required.';
    }

    if (!auctionStartTime) {
      errors.start = 'Start time is required.';
    }

    if (!auctionEndTime) {
      errors.end = 'End time is required.';
    }

    const startIso = auctionStartTime ? this.datetimeLocalToIso(auctionStartTime) : '';
    const endIso = auctionEndTime ? this.datetimeLocalToIso(auctionEndTime) : '';

    if (auctionStartTime && !startIso) {
      errors.start = 'Start time is invalid.';
    }

    if (auctionEndTime && !endIso) {
      errors.end = 'End time is invalid.';
    }

    if (startIso && endIso && new Date(endIso).getTime() <= new Date(startIso).getTime()) {
      errors.end = 'End time must be after start time.';
    }

    if (errors.title || errors.description || errors.start || errors.end) {
      this.auctionFieldErrors.set(errors);
      this.auctionModalStatus.set('Please fix the highlighted fields.');
      return;
    }

    this.savingAuction.set(true);
    this.auctionModalStatus.set(this.editingAuctionId() ? 'Saving schedule...' : 'Creating auction...');

    const editingId = this.editingAuctionId();
    if (editingId) {
      this.api
        .rescheduleAuctionAsAdmin(editingId, {
          title: trimmedTitle,
          description: trimmedDescription,
          imageUrl: trimmedImageUrl,
          auctionStartTime: startIso,
          auctionEndTime: endIso
        })
        .subscribe({
        next: () => {
          this.savingAuction.set(false);
          this.closeAuctionModal();
          this.statusMessage.set('Auction updated.');
          this.loadAuctions();
        },
        error: (err: any) => {
          this.auctionModalStatus.set(err?.error?.message || 'Failed to update auction.');
          this.savingAuction.set(false);
        }
        });
      return;
    }

    this.api
      .createAuctionAsAdmin({
        title: trimmedTitle,
        description: trimmedDescription,
        imageUrl: imageUrl.trim(),
        auctionStartTime: startIso,
        auctionEndTime: endIso
      })
      .subscribe({
        next: () => {
          this.savingAuction.set(false);
          this.closeAuctionModal();
          this.statusMessage.set('Auction created.');
          this.loadAuctions();
        },
        error: (err: any) => {
          this.auctionModalStatus.set(err?.error?.message || 'Failed to create auction.');
          this.savingAuction.set(false);
        }
      });
  }

  private resetAuctionErrors() {
    this.auctionFieldErrors.set({
      title: '',
      description: '',
      start: '',
      end: ''
    });
  }

  launchAuction(auction: AuctionDto) {
    this.actionLoadingId.set(auction._id);
    this.statusMessage.set('Launching auction...');
    this.api.launchAuctionAsAdmin(auction._id).subscribe({
      next: () => {
        this.actionLoadingId.set(null);
        this.statusMessage.set(`Auction "${auction.title}" is now live.`);
        this.loadAuctions();
      },
      error: (err: any) => {
        this.actionLoadingId.set(null);
        this.statusMessage.set(err?.error?.message || 'Failed to launch auction.');
      }
    });
  }

  closeAuction(auction: AuctionDto) {
    this.actionLoadingId.set(auction._id);
    this.statusMessage.set('Closing auction...');
    this.api.closeAuctionAsAdmin(auction._id).subscribe({
      next: () => {
        this.actionLoadingId.set(null);
        this.statusMessage.set(`Auction "${auction.title}" was closed.`);
        this.loadAuctions();
      },
      error: (err: any) => {
        this.actionLoadingId.set(null);
        this.statusMessage.set(err?.error?.message || 'Failed to close auction.');
      }
    });
  }

  goToAuctionItems(auction: AuctionDto) {
    if (auction.auctionStatus === 'closed') {
      return;
    }
    this.router.navigateByUrl(`/admin-auction-items/${auction._id}`);
  }

  goToAuctionReport(auction: AuctionDto) {
    this.router.navigateByUrl(`/admin-auction-report/${auction._id}`);
  }

  openAddItemModal(auction: AuctionDto) {
    if (auction.auctionStatus === 'closed') {
      return;
    }
    this.addItemAuctionId.set(auction._id);
    this.addItemAuctionTitle.set(auction.title);
    this.resetAddItemErrors();
    this.statusMessage.set('');
    this.showAddItemModal.set(true);
  }

  closeAddItemModal() {
    this.showAddItemModal.set(false);
    this.itemSaving.set(false);
    this.addItemAuctionId.set('');
    this.addItemAuctionTitle.set('');
    this.resetAddItemErrors();
  }

  clearAddItemFieldError(field: 'title' | 'description' | 'estimatedValue' | 'type') {
    const current = this.addItemFieldErrors();
    if (!current[field]) {
      return;
    }

    const next = { ...current };
    next[field] = '';
    this.addItemFieldErrors.set(next);
  }

  submitAddItemForm(
    event: Event,
    title: string,
    category: string,
    type: string,
    description: string,
    imageUrl: string,
    estimatedValueRaw: string
  ) {
    event.preventDefault();
    if (this.itemSaving()) {
      return;
    }

    this.addItemToAuction(title, category, type, description, imageUrl, estimatedValueRaw);
  }

  addItemToAuction(
    title: string,
    category: string,
    type: string,
    description: string,
    imageUrl: string,
    estimatedValueRaw: string
  ) {
    const auctionId = this.addItemAuctionId();
    const trimmedTitle = title.trim();
    const trimmedCategory = category.trim();
    const trimmedDescription = description.trim();
    const estimatedValueInput = String(estimatedValueRaw || '').trim();
    const rawType = String(type || 'physical').trim().toLowerCase();
    const normalizedType = rawType === 'digital' ? 'digital' : rawType === 'physical' ? 'physical' : ('invalid' as string);

    this.resetAddItemErrors();

    if (!auctionId) {
      this.statusMessage.set('Select an auction first.');
      return;
    }

    const errors = {
      title: '',
      description: '',
      estimatedValue: '',
      type: ''
    };

    if (!trimmedTitle) {
      errors.title = 'Item title is required.';
    }

    if (!trimmedDescription) {
      errors.description = 'Description is required.';
    }

    if (normalizedType !== 'physical' && normalizedType !== 'digital') {
      errors.type = 'Item type must be physical or digital.';
    }

    const estimatedValue =
      estimatedValueInput === '' ? null : Number(estimatedValueInput);

    if (estimatedValueInput !== '' && (Number.isNaN(estimatedValue) || (estimatedValue as number) < 0)) {
      errors.estimatedValue = 'Estimated value must be a valid non-negative number.';
    }

    if (errors.title || errors.description || errors.estimatedValue || errors.type) {
      this.addItemFieldErrors.set(errors);
      return;
    }

    this.itemSaving.set(true);
    this.statusMessage.set('Adding item...');
    this.api
      .addItemToAuctionAsAdmin(auctionId, {
        title: trimmedTitle,
        category: trimmedCategory || undefined,
        type: normalizedType as 'physical' | 'digital',
        description: trimmedDescription,
        imageUrl: imageUrl.trim(),
        price: 0,
        estimatedValue
      })
      .subscribe({
        next: () => {
          this.itemSaving.set(false);
          this.closeAddItemModal();
          this.statusMessage.set('Item added to auction.');
          this.loadAuctions();
        },
        error: (err: any) => {
          this.itemSaving.set(false);
          this.statusMessage.set(err?.error?.message || 'Failed to add item.');
        }
      });
  }

  private resetAddItemErrors() {
    this.addItemFieldErrors.set({
      title: '',
      description: '',
      estimatedValue: '',
      type: ''
    });
  }

  openInviteModal(auction: AuctionDto) {
    if (auction.auctionStatus === 'closed') {
      return;
    }
    this.inviteAuctionId.set(auction._id);
    this.inviteAuctionTitle.set(auction.title);
    this.invitedReps.set([...(auction.invitedRepEmails || [])]);
    this.inviteSearch.set('');
    this.showInviteModal.set(true);
  }

  closeInviteModal() {
    this.showInviteModal.set(false);
    this.inviteSaving.set(false);
    this.inviteAuctionId.set('');
    this.inviteAuctionTitle.set('');
    this.invitedReps.set([]);
    this.inviteSearch.set('');
  }

  filteredInviteUsers() {
    const query = this.inviteSearch();
    const alreadyInvited = new Set(this.invitedReps().map((email) => email.toLowerCase()));

    return this.users().filter((user) => {
      const email = String(user.email || '').trim().toLowerCase();
      if (!email || alreadyInvited.has(email)) {
        return false;
      }

      const fullName = `${user.firstName || ''} ${user.lastName || ''}`.trim().toLowerCase();
      if (!query) return true;
      return email.includes(query) || fullName.includes(query);
    });
  }

  addInvitedRep(email: string) {
    const auctionId = this.inviteAuctionId();
    const normalizedEmail = String(email || '').trim().toLowerCase();
    if (!auctionId || !normalizedEmail) {
      return;
    }

    this.inviteSaving.set(true);
    this.statusMessage.set('Saving invited reps...');
    this.api.addInvitedRepsAsAdmin(auctionId, [normalizedEmail]).subscribe({
      next: (res) => {
        this.inviteSaving.set(false);
        this.invitedReps.set([...(res.auction?.invitedRepEmails || [])]);
        this.auctions.set(this.auctions().map((a) => (a._id === res.auction._id ? res.auction : a)));
        this.statusMessage.set('Invited reps updated.');
      },
      error: (err: any) => {
        this.inviteSaving.set(false);
        this.statusMessage.set(err?.error?.message || 'Failed to add invited reps.');
      }
    });
  }

  removeInvitedRep(email: string) {
    const auctionId = this.inviteAuctionId();
    if (!auctionId || !email) {
      return;
    }

    this.inviteSaving.set(true);
    this.statusMessage.set('Removing invited rep...');
    this.api.removeInvitedRepAsAdmin(auctionId, email).subscribe({
      next: (res) => {
        this.inviteSaving.set(false);
        this.invitedReps.set([...(res.auction?.invitedRepEmails || [])]);
        this.auctions.set(this.auctions().map((a) => (a._id === res.auction._id ? res.auction : a)));
        this.statusMessage.set('Invited rep removed.');
      },
      error: (err: any) => {
        this.inviteSaving.set(false);
        this.statusMessage.set(err?.error?.message || 'Failed to remove invited rep.');
      }
    });
  }

  openAnnouncementModal(auction: AuctionDto) {
    this.announcementAuctionId.set(auction._id);
    this.announcementAuctionTitle.set(auction.title || 'Selected auction');
    this.announcementMessage.set('');
    this.announcementError.set('');
    this.announcementSending.set(false);
    this.showAnnouncementModal.set(true);
  }

  closeAnnouncementModal() {
    this.showAnnouncementModal.set(false);
    this.announcementAuctionId.set('');
    this.announcementAuctionTitle.set('');
    this.announcementMessage.set('');
    this.announcementError.set('');
    this.announcementSending.set(false);
  }

  onAnnouncementInput(rawValue: string) {
    this.announcementMessage.set(rawValue.trimStart());
    if (this.announcementError()) {
      this.announcementError.set('');
    }
  }

  submitAnnouncement(event: Event) {
    event.preventDefault();
    if (this.announcementSending()) {
      return;
    }

    const auctionId = this.announcementAuctionId();
    const message = this.announcementMessage().trim();

    if (!auctionId) {
      this.announcementError.set('Select an auction first.');
      return;
    }

    if (!message) {
      this.announcementError.set('Announcement message is required.');
      return;
    }

    if (message.length > 500) {
      this.announcementError.set('Announcement must be 500 characters or fewer.');
      return;
    }

    this.announcementSending.set(true);
    this.announcementError.set('');
    this.statusMessage.set('Sending announcement...');
    this.api.announceAuctionAsAdmin(auctionId, message).subscribe({
      next: (res) => {
        this.announcementSending.set(false);
        this.closeAnnouncementModal();
        this.statusMessage.set(res?.message || 'Announcement sent.');
      },
      error: (err: any) => {
        this.announcementSending.set(false);
        this.announcementError.set(err?.error?.message || 'Failed to send announcement.');
      }
    });
  }

  private toDatetimeLocal(value?: string) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    const offsetMs = date.getTimezoneOffset() * 60_000;
    return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
  }

  private datetimeLocalToIso(value: string) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return date.toISOString();
  }
}

