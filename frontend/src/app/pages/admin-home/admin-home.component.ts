import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService, AdminUserDto, AuctionDto, KogbucksTransactionDto } from '../../service/api.service';
import { AdminNavbarComponent } from '../../components/admin-navbar/admin-navbar.component';

@Component({
  selector: 'app-admin-home',
  standalone: true,
  imports: [CommonModule, AdminNavbarComponent],
  template: `
    <main class="home">
      <app-admin-navbar activePage="dashboard"></app-admin-navbar>

      <div class="home__card">
        <header class="home__header">
          <div>
            <p class="home__kicker">Admin dashboard</p>
            <h1>Welcome to Kognitive Sales Auction</h1>
            <p class="home__subtitle">You are signed in as an admin. Monitor auctions, users, and balances from one workspace.</p>
          </div>
        </header>

        <section class="admin-section">
          <h2 class="admin-title">Auctions</h2>

          <p class="muted" *ngIf="auctionLoading()">Loading auctions...</p>
          <p class="muted" *ngIf="!auctionLoading() && auctions().length === 0">No auctions found.</p>

          <div class="admin-list auction-summary-list" *ngIf="!auctionLoading() && auctions().length > 0">
            <div class="admin-row admin-row--header admin-row--auction">
              <span>Auction</span>
              <span>Status</span>
              <span>Winner</span>
              <span>Report</span>
              <span>Items</span>
              <span>Date</span>
            </div>

            <div class="admin-row admin-row--auction" *ngFor="let a of auctions()">
              <span>{{ a.title }}</span>
              <span>
                <span class="status-pill" [class]="'status-pill status-pill--' + a.auctionStatus">
                  {{ a.auctionStatus | titlecase }}
                </span>
              </span>
              <span>{{ a.latestWinnerName || 'No winner yet' }}</span>
              <span>
                <button class="link-button" type="button" (click)="viewAuctionReport(a._id)">View Report</button>
              </span>
              <span>{{ a.itemCount || 0 }}</span>
              <span>{{ formatAuctionDate(a) }}</span>
            </div>
          </div>
        </section>

        <section class="admin-section">
          <h2 class="admin-title">Users</h2>

          <p class="muted" *ngIf="loading()">Loading users...</p>
          <p class="muted" *ngIf="!loading() && users().length === 0">No users found.</p>

          <div class="admin-list user-summary-list" *ngIf="!loading() && users().length > 0">
            <div class="admin-row admin-row--header admin-row--users">
              <span>First Name</span>
              <span>Last Name</span>
              <span>Email</span>
              <span>Wishlist</span>
              <span>Created</span>
            </div>
            <div class="admin-row admin-row--users" *ngFor="let u of users()">
              <span>{{ u.firstName || '—' }}</span>
              <span>{{ u.lastName || '—' }}</span>
              <span>{{ u.email }}</span>
              <span>{{ u.wishlistItems?.length || 0 }}</span>
              <span>{{ u.createdAt ? (u.createdAt | date : 'medium') : '-' }}</span>
            </div>
          </div>
        </section>

        <p
          class="status"
          [class.status--error]="status().toLowerCase().includes('fail') || status().toLowerCase().includes('invalid')"
        >
          {{ status() }}
        </p>

        <div class="modal-backdrop" *ngIf="showWishlistLookupModal()" (click)="closeWishlistLookupModal()">
          <div class="modal wishlist-lookup-modal" (click)="$event.stopPropagation()">
            <div class="modal-header">
              <h2 class="admin-title admin-title--modal">Check wishlist</h2>
              <button class="link-button" type="button" (click)="closeWishlistLookupModal()">Close</button>
            </div>

            <form class="panel-form" (submit)="$event.preventDefault(); submitWishlistLookup()">
              <label class="field">
                <span>Search user by email or full name</span>
                <input
                  type="text"
                  [value]="wishlistLookupQuery()"
                  (input)="onWishlistLookupInput(($any($event.target).value || '').toString())"
                  placeholder="jane@company.com or Jane Doe"
                  autocomplete="off"
                  aria-autocomplete="list"
                />
              </label>

              <div class="wishlist-lookup-suggestions" *ngIf="wishlistLookupSuggestions().length > 0" role="listbox" aria-label="User suggestions">
                <button
                  class="wishlist-lookup-suggestion"
                  type="button"
                  *ngFor="let user of wishlistLookupSuggestions()"
                  (click)="selectWishlistLookupSuggestion(user)"
                >
                  <span class="wishlist-lookup-suggestion__name">
                    {{ ((user.firstName || '') + ' ' + (user.lastName || '')).trim() || 'Unnamed user' }}
                  </span>
                  <span class="wishlist-lookup-suggestion__email">{{ user.email }}</span>
                </button>
              </div>

              <p class="muted wishlist-lookup-modal__hint" *ngIf="wishlistLookupQuery().trim() && wishlistLookupSuggestions().length === 0">
                No matching users found in the current list.
              </p>

              <div class="admin-actions admin-actions--center wishlist-lookup-modal__actions">
                <button class="user-table__wishlist-button" type="submit">Check Wishlist</button>
              </div>

              <p class="status status--error wishlist-lookup-modal__status" *ngIf="wishlistLookupStatus()">
                {{ wishlistLookupStatus() }}
              </p>
            </form>
          </div>
        </div>

        <div class="modal-backdrop" *ngIf="showCreateModal()" (click)="closeCreateModal()">
          <div class="modal add-user-modal" (click)="$event.stopPropagation()">
            <div class="modal-header">
              <h2 class="admin-title admin-title--modal">Add user</h2>
              <button class="link-button" type="button" (click)="closeCreateModal()">Close</button>
            </div>

            <form class="panel-form" (submit)="submitCreateUserForm($event, firstNameInput.value, lastNameInput.value, emailInput.value)">

              <label class="field field--row">
                <span>First Name <span class="required-indicator" aria-hidden="true">*</span></span>
                <input
                  #firstNameInput
                  type="text"
                  name="firstName"
                  autocomplete="given-name"
                  placeholder="Jane"
                  [class.field-input--error]="!!createUserFieldErrors().firstName"
                  (input)="clearCreateUserFieldError('firstName')"
                />
                <p class="form-error" *ngIf="createUserFieldErrors().firstName">{{ createUserFieldErrors().firstName }}</p>
              </label>

              <label class="field field--row">
                <span>Last Name <span class="required-indicator" aria-hidden="true">*</span></span>
                <input
                  #lastNameInput
                  type="text"
                  name="lastName"
                  autocomplete="family-name"
                  placeholder="Doe"
                  [class.field-input--error]="!!createUserFieldErrors().lastName"
                  (input)="clearCreateUserFieldError('lastName')"
                />
                <p class="form-error" *ngIf="createUserFieldErrors().lastName">{{ createUserFieldErrors().lastName }}</p>
              </label>

              <label class="field field--row">
                <span>Email <span class="required-indicator" aria-hidden="true">*</span></span>
                <input
                  #emailInput
                  type="email"
                  name="email"
                  autocomplete="email"
                  placeholder="jane@company.com"
                  [class.field-input--error]="!!createUserFieldErrors().email"
                  (input)="clearCreateUserFieldError('email')"
                />
                <p class="form-error" *ngIf="createUserFieldErrors().email">{{ createUserFieldErrors().email }}</p>
              </label>

              <div class="admin-actions add-user-modal__actions">
                <button
                  class="primary-button add-user-modal__submit"
                  type="submit"
                  [disabled]="creating()"
                >
                  {{ creating() ? 'Creating...' : 'Create user' }}
                </button>
                <button class="add-user-modal__cancel" type="button" (click)="closeCreateModal()">Cancel</button>
              </div>
            </form>
          </div>
        </div>

        <div class="modal-backdrop" *ngIf="showAuctionModal()" (click)="closeAuctionModal()">
          <div class="modal" (click)="$event.stopPropagation()">
            <div class="modal-header">
              <h2 class="admin-title admin-title--modal">
                {{ editingAuctionId() ? 'Edit auction schedule' : 'Create auction' }}
              </h2>
              <button class="link-button" type="button" (click)="closeAuctionModal()">Close</button>
            </div>

            <form class="panel-form" (submit)="submitAuctionForm($event, auctionTitle.value, auctionDescription.value, auctionImage.value, auctionStart.value, auctionEnd.value)">
              <label class="field field--row">
                <span>Title <span class="required-indicator" aria-hidden="true">*</span></span>
                <input
                  #auctionTitle
                  [value]="auctionFormTitle()"
                  type="text"
                  name="title"
                  placeholder="Q2 Electronics Event"
                  [class.field-input--error]="!!createAuctionFieldErrors().title"
                  (input)="clearCreateAuctionFieldError('title')"
                />
                <p class="form-error" *ngIf="createAuctionFieldErrors().title">{{ createAuctionFieldErrors().title }}</p>
              </label>

              <label class="field field--row">
                <span>Description <span class="required-indicator" aria-hidden="true">*</span></span>
                <input
                  #auctionDescription
                  [value]="auctionFormDescription()"
                  type="text"
                  name="description"
                  placeholder="Quarterly featured devices and bundles"
                  [class.field-input--error]="!!createAuctionFieldErrors().description"
                  (input)="clearCreateAuctionFieldError('description')"
                />
                <p class="form-error" *ngIf="createAuctionFieldErrors().description">{{ createAuctionFieldErrors().description }}</p>
              </label>

              <label class="field field--row">
                <span>Image URL</span>
                <input
                  #auctionImage
                  [value]="auctionFormImageUrl()"
                  type="url"
                  name="imageUrl"
                  placeholder="https://..."
                />
              </label>

              <label class="field field--row">
                <span>Starts at <span class="required-indicator" aria-hidden="true">*</span></span>
                <input
                  #auctionStart
                  [value]="auctionFormStart()"
                  type="datetime-local"
                  name="auctionStartTime"
                  [class.field-input--error]="!!createAuctionFieldErrors().auctionStartTime"
                  (input)="clearCreateAuctionFieldError('auctionStartTime')"
                />
                <p class="form-error" *ngIf="createAuctionFieldErrors().auctionStartTime">{{ createAuctionFieldErrors().auctionStartTime }}</p>
              </label>

              <label class="field field--row">
                <span>Ends at <span class="required-indicator" aria-hidden="true">*</span></span>
                <input
                  #auctionEnd
                  [value]="auctionFormEnd()"
                  type="datetime-local"
                  name="auctionEndTime"
                  [class.field-input--error]="!!createAuctionFieldErrors().auctionEndTime"
                  (input)="clearCreateAuctionFieldError('auctionEndTime')"
                />
                <p class="form-error" *ngIf="createAuctionFieldErrors().auctionEndTime">{{ createAuctionFieldErrors().auctionEndTime }}</p>
              </label>

              <div class="admin-actions">
                <button
                  class="primary-button"
                  type="submit"
                  [disabled]="auctionSaving()"
                >
                  {{ auctionSaving() ? 'Saving...' : editingAuctionId() ? 'Save schedule' : 'Create auction' }}
                </button>
                <button class="link-button" type="button" (click)="closeAuctionModal()">Cancel</button>
              </div>

              <p
                *ngIf="auctionModalStatus()"
                class="status"
                [class.status--error]="
                  auctionModalStatus().toLowerCase().includes('please') ||
                  auctionModalStatus().toLowerCase().includes('required') ||
                  auctionModalStatus().toLowerCase().includes('invalid') ||
                  auctionModalStatus().toLowerCase().includes('after') ||
                  auctionModalStatus().toLowerCase().includes('failed')
                "
              >
                {{ auctionModalStatus() }}
              </p>
            </form>
          </div>
        </div>

        <div class="modal-backdrop" *ngIf="showKogbucksModal()" (click)="closeKogbucksModal()">
          <div class="modal add-user-modal manage-kogbucks-modal" (click)="$event.stopPropagation()">
            <div class="modal-header">
              <h2 class="admin-title admin-title--modal">Manage KogBucks</h2>
              <button class="link-button" type="button" (click)="closeKogbucksModal()">Close</button>
            </div>

            <form class="panel-form" (submit)="$event.preventDefault(); searchKogbucks()">
              <label class="field">
                <span>Search user by email or full name</span>
                <input
                  type="text"
                  autocomplete="off"
                  [value]="kogEmailInput()"
                  (input)="onKogLookupInput(($any($event.target).value || '').toString())"
                  placeholder="user@kognitive.com or Jane Doe"
                  aria-autocomplete="list"
                />
              </label>

              <div class="wishlist-lookup-suggestions" *ngIf="kogLookupSuggestions().length > 0" role="listbox" aria-label="KogBucks user suggestions">
                <button
                  class="wishlist-lookup-suggestion"
                  type="button"
                  *ngFor="let user of kogLookupSuggestions()"
                  (click)="selectKogLookupSuggestion(user)"
                >
                  <span class="wishlist-lookup-suggestion__name">
                    {{ ((user.firstName || '') + ' ' + (user.lastName || '')).trim() || 'Unnamed user' }}
                  </span>
                  <span class="wishlist-lookup-suggestion__email">
                    {{ user.email }} · {{ user.kogbucks ?? 0 }} KB<span *ngIf="user.hold"> · On Hold</span>
                  </span>
                </button>
              </div>

              <p class="muted wishlist-lookup-modal__hint" *ngIf="kogEmailInput().trim() && kogLookupSuggestions().length === 0">
                No matching users found in the current list.
              </p>

              <div class="admin-actions add-user-modal__actions manage-kogbucks-modal__actions">
                <button
                  class="primary-button add-user-modal__submit"
                  type="submit"
                  [disabled]="kogLoading() || kogUpdating()"
                >
                  {{ kogLoading() ? 'Searching...' : 'Search user' }}
                </button>
              </div>

              <p class="muted" *ngIf="kogEmail()">Selected: <strong>{{ kogEmail() }}</strong></p>
              <p class="muted" *ngIf="kogBalance() !== null">
                Current balance: <strong>{{ kogBalance() }} KB</strong>
                <span class="status-pill status-pill--scheduled status-pill--hold" *ngIf="kogHold()">On Hold</span>
              </p>

              <label class="field field--row">
                <span>Amount <span class="required-indicator" aria-hidden="true">*</span></span>
                <input
                  #kbAmount
                  type="number"
                  min="1"
                  step="1"
                  placeholder="25"
                  [class.field-input--error]="!!kogAmountError()"
                  (input)="onKogAmountInput(kbAmount)"
                />
                <p class="form-error" *ngIf="kogAmountError()">{{ kogAmountError() }}</p>
              </label>

              <label class="field field--row">
                <span>Description</span>
                <input #kbDesc type="text" placeholder="Manual adjustment" />
              </label>

              <div class="admin-actions add-user-modal__actions manage-kogbucks-modal__actions">
                <button
                  class="primary-button add-user-modal__submit"
                  type="button"
                  [disabled]="kogUpdating()"
                  (click)="creditKogbucks(kbAmount, kbDesc)"
                >
                  {{ kogUpdating() ? 'Updating...' : 'Credit' }}
                </button>

                <button
                  class="primary-button add-user-modal__submit"
                  type="button"
                  [disabled]="kogUpdating()"
                  (click)="debitKogbucks(kbAmount, kbDesc)"
                >
                  {{ kogUpdating() ? 'Updating...' : 'Debit' }}
                </button>
              </div>

              <p
                *ngIf="kogStatus()"
                class="status"
                [class.status--error]="kogStatusIsError()"
              >
                {{ kogStatus() }}
              </p>

              <section class="admin-section admin-section--modal">
                <h2 class="admin-title">Transaction log</h2>

                <p class="muted" *ngIf="kogTxLoading()">Loading transactions...</p>
                <p class="muted" *ngIf="!kogTxLoading() && kogTransactions().length === 0">No transactions found.</p>

                <div class="admin-list kog-tx-list" *ngIf="!kogTxLoading() && kogTransactions().length > 0">
                  <div class="admin-row admin-row--header admin-row--tx">
                    <span>Type</span>
                    <span>Amount</span>
                    <span>After Balance</span>
                    <span>Description</span>
                    <span>When</span>
                  </div>
                  <div class="admin-row admin-row--tx" *ngFor="let t of kogTransactions()">
                    <span class="text-capitalize">{{ t.type }}</span>
                    <span>{{ t.amount }}</span>
                    <span>{{ t.balanceAfter }}</span>
                    <span>{{ t.description || '-' }}</span>
                    <span>{{ t.createdAt | date : 'short' }}</span>
                  </div>
                </div>
              </section>
            </form>
          </div>
        </div>

        <div class="modal-backdrop" *ngIf="showInviteModal()" (click)="closeInviteModal()">
          <div class="modal" (click)="$event.stopPropagation()">
            <div class="modal-header">
              <h2 class="admin-title admin-title--modal">Invite reps to auction</h2>
              <button class="link-button" type="button" (click)="closeInviteModal()">Close</button>
            </div>

            <form class="panel-form" (submit)="$event.preventDefault()">
              <p class="muted muted--center">Auction: <strong>{{ inviteAuctionTitle() }}</strong></p>

              <label class="field field--row">
                <span>Search reps</span>
                <input
                  type="text"
                  [value]="inviteSearch()"
                  (input)="inviteSearch.set(($any($event.target).value || '').trim().toLowerCase())"
                  placeholder="Search by name or email"
                />
              </label>

              <p class="muted" *ngIf="filteredInviteUsers().length === 0">No matching users to invite.</p>
              <div class="admin-list" *ngIf="filteredInviteUsers().length > 0">
                <div class="admin-row admin-row--header admin-row--invite">
                  <span>Available reps</span>
                  <span>Actions</span>
                </div>
                <div class="admin-row admin-row--invite" *ngFor="let user of filteredInviteUsers()">
                  <span>{{ user.firstName || '' }} {{ user.lastName || '' }} ({{ user.email }})</span>
                  <span>
                    <button
                      class="primary-button"
                      type="button"
                      [disabled]="inviteSaving()"
                      (click)="addInvitedRep(user.email)"
                    >
                      Add
                    </button>
                  </span>
                </div>
              </div>

              <p class="muted" *ngIf="invitedReps().length === 0">No invited reps yet.</p>
              <div class="admin-list" *ngIf="invitedReps().length > 0">
                <div class="admin-row admin-row--header admin-row--invite">
                  <span>Email</span>
                  <span>Actions</span>
                </div>
                <div class="admin-row admin-row--invite" *ngFor="let email of invitedReps()">
                  <span>{{ email }}</span>
                  <span>
                    <button class="link-button" type="button" [disabled]="inviteSaving()" (click)="removeInvitedRep(email)">Remove</button>
                  </span>
                </div>
              </div>
            </form>
          </div>
        </div>
      </div>
    </main>
  `,
  styleUrls: ['./admin-home.component.css', '../../app.css']
})
export class AdminHomeComponent {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ApiService);

  protected readonly users = signal<AdminUserDto[]>([]);
  protected readonly status = signal('');
  protected readonly loading = signal(false);
  protected readonly creating = signal(false);
  protected readonly showCreateModal = signal(false);
  protected readonly showWishlistLookupModal = signal(false);
  protected readonly wishlistLookupQuery = signal('');
  protected readonly wishlistLookupStatus = signal('');
  protected readonly wishlistLookupSuggestions = computed(() => {
    const query = this.wishlistLookupQuery().trim().toLowerCase();
    if (!query) {
      return [] as AdminUserDto[];
    }

    return this.users()
      .filter((user) => {
        const email = String(user.email || '').trim().toLowerCase();
        const fullName = `${user.firstName || ''} ${user.lastName || ''}`.trim().toLowerCase();
        return email.includes(query) || fullName.includes(query);
      })
      .slice(0, 8);
  });
  protected readonly createUserFieldErrors = signal<{ firstName: string; lastName: string; email: string }>({
    firstName: '',
    lastName: '',
    email: ''
  });
  protected readonly createUserFormError = signal('');
  protected readonly showKogbucksModal = signal(false);
  protected readonly kogLookupSuggestions = computed(() => {
    const query = this.kogEmailInput().trim().toLowerCase();
    if (!query) {
      return [] as AdminUserDto[];
    }

    return this.users()
      .filter((user) => {
        const email = String(user.email || '').trim().toLowerCase();
        const fullName = `${user.firstName || ''} ${user.lastName || ''}`.trim().toLowerCase();
        return email.includes(query) || fullName.includes(query);
      })
      .slice(0, 8);
  });

  protected readonly auctions = signal<AuctionDto[]>([]);
  protected readonly auctionLoading = signal(false);
  protected readonly auctionSaving = signal(false);
  protected readonly auctionActionLoadingId = signal<string | null>(null);
  protected readonly auctionStatusMessage = signal('');
  protected readonly auctionModalStatus = signal('');
  protected readonly showAuctionModal = signal(false);
  protected readonly editingAuctionId = signal<string | null>(null);
  protected readonly auctionFormTitle = signal('');
  protected readonly auctionFormDescription = signal('');
  protected readonly auctionFormImageUrl = signal('');
  protected readonly auctionFormStart = signal('');
  protected readonly auctionFormEnd = signal('');
  protected readonly createAuctionFieldErrors = signal<{
    title: string;
    description: string;
    auctionStartTime: string;
    auctionEndTime: string;
  }>({
    title: '',
    description: '',
    auctionStartTime: '',
    auctionEndTime: ''
  });
  protected readonly showInviteModal = signal(false);
  protected readonly inviteAuctionId = signal('');
  protected readonly inviteAuctionTitle = signal('');
  protected readonly invitedReps = signal<string[]>([]);
  protected readonly inviteSaving = signal(false);
  protected readonly inviteSearch = signal('');

  protected readonly kogEmail = signal('');
  protected readonly kogEmailInput = signal('');
  protected readonly kogBalance = signal<number | null>(null);
  protected readonly kogHold = signal(false);
  protected readonly kogLoading = signal(false);
  protected readonly kogUpdating = signal(false);
  protected readonly kogStatus = signal('');
  protected readonly kogStatusIsError = signal(false);
  protected readonly kogAmountError = signal('');
  protected readonly kogTxLoading = signal(false);
  protected readonly kogTransactions = signal<KogbucksTransactionDto[]>([]);

  constructor() {
    if (!localStorage.getItem('authToken')) {
      this.router.navigateByUrl('/');
      return;
    }

    this.refresh();
    this.bindDashboardQuickActions();
  }

  refresh() {
    this.refreshUsers();
    this.refreshAuctions();
  }

  goToManageItems() {
    this.router.navigateByUrl('/admin-auction-items');
  }

  goToChats() {
    this.router.navigateByUrl('/admin-chats');
  }

  viewAuctionReport(auctionId: string) {
    if (!auctionId) {
      return;
    }
    this.router.navigate(['/admin-auction-report', auctionId]);
  }

  openWishlistLookupModal() {
    this.wishlistLookupQuery.set('');
    this.wishlistLookupStatus.set('');
    this.showWishlistLookupModal.set(true);
  }

  closeWishlistLookupModal() {
    this.wishlistLookupQuery.set('');
    this.wishlistLookupStatus.set('');
    this.showWishlistLookupModal.set(false);
  }

  onWishlistLookupInput(rawValue: string) {
    this.wishlistLookupQuery.set(rawValue);
    this.wishlistLookupStatus.set('');
  }

  selectWishlistLookupSuggestion(user: AdminUserDto) {
    this.wishlistLookupQuery.set(user.email || '');
    this.wishlistLookupStatus.set('');
    this.closeWishlistLookupModal();
    this.viewUserWishlist(user);
  }

  submitWishlistLookup() {
    const query = this.wishlistLookupQuery().trim().toLowerCase();
    if (!query) {
      this.wishlistLookupStatus.set('Enter a user email or full name.');
      return;
    }

    const matchedUser = this.users().find((user) => {
      const email = String(user.email || '').trim().toLowerCase();
      const fullName = `${user.firstName || ''} ${user.lastName || ''}`.trim().toLowerCase();
      return email === query || fullName === query || email.includes(query) || fullName.includes(query);
    });

    if (matchedUser) {
      this.closeWishlistLookupModal();
      this.viewUserWishlist(matchedUser);
      return;
    }

    if (query.includes('@')) {
      this.closeWishlistLookupModal();
      this.router.navigate(['/wishlist'], {
        queryParams: { email: query }
      });
      return;
    }

    this.wishlistLookupStatus.set('Failed to find a matching user for wishlist search.');
  }

  viewUserWishlist(user: AdminUserDto) {
    this.router.navigate(['/wishlist'], {
      queryParams: { email: user.email },
      state: { wishlistData: user }
    });
  }

  goToAuctionHub() {
    this.router.navigateByUrl('/admin-auctions');
  }

  refreshUsers() {
    this.loading.set(true);
    this.api.listUsersAsAdmin().subscribe({
      next: (res: any) => {
        this.users.set(res.users);
        this.loading.set(false);
      },
      error: (err: any) => {
        this.status.set(err?.error?.message || 'Failed to load users.');
        this.loading.set(false);
      }
    });
  }

  refreshAuctions() {
    this.auctionLoading.set(true);
    this.api.listAuctionsAsAdmin().subscribe({
      next: (res: any) => {
        this.auctions.set(res.auctions);
        this.auctionLoading.set(false);
      },
      error: (err: any) => {
        this.auctionStatusMessage.set(err?.error?.message || 'Failed to load auctions.');
        this.auctionLoading.set(false);
      }
    });
  }

  formatAuctionWindow(auction: AuctionDto) {
    const start = auction.auctionStartTime ? new Date(auction.auctionStartTime) : null;
    const end = auction.auctionEndTime ? new Date(auction.auctionEndTime) : null;
    if (!start || !end || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      return 'No schedule';
    }
    return `${start.toLocaleString()} - ${end.toLocaleString()}`;
  }

  formatAuctionDate(auction: AuctionDto) {
    const start = auction.auctionStartTime ? new Date(auction.auctionStartTime) : null;
    if (!start || Number.isNaN(start.getTime())) {
      return '-';
    }
    return start.toLocaleDateString();
  }

  openCreateModal() {
    this.status.set('');
    this.resetCreateUserErrors();
    this.showCreateModal.set(true);
  }

  closeCreateModal() {
    this.creating.set(false);
    this.resetCreateUserErrors();
    this.showCreateModal.set(false);
  }

  clearCreateUserFieldError(field: 'firstName' | 'lastName' | 'email') {
    const current = this.createUserFieldErrors();
    if (!current[field] && !this.createUserFormError()) {
      return;
    }

    const next = { ...current };
    next[field] = '';
    this.createUserFieldErrors.set(next);
    this.createUserFormError.set('');
  }

  submitCreateUserForm(event: Event, firstName: string, lastName: string, email: string) {
    event.preventDefault();
    if (this.creating()) {
      return;
    }

    this.createUser(firstName, lastName, email);
  }

  openAuctionModal(auction?: AuctionDto) {
    this.auctionStatusMessage.set('');
    this.auctionModalStatus.set('');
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
    this.auctionSaving.set(false);
    this.auctionModalStatus.set('');
  }

  clearCreateAuctionFieldError(field: 'title' | 'description' | 'auctionStartTime' | 'auctionEndTime') {
    const current = this.createAuctionFieldErrors();
    if (!current[field] && !this.auctionModalStatus()) {
      return;
    }

    const next = { ...current };
    next[field] = '';
    this.createAuctionFieldErrors.set(next);
    this.auctionModalStatus.set('');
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
    if (this.auctionSaving()) {
      return;
    }

    this.saveAuction(title, description, imageUrl, auctionStartTime, auctionEndTime);
  }

  saveAuction(
    title: string,
    description: string,
    imageUrl: string,
    auctionStartTime: string,
    auctionEndTime: string
  ) {
    const trimmedTitle = title.trim();
    const trimmedDescription = description.trim();
    const trimmedImageUrl = imageUrl.trim();

    this.resetCreateAuctionErrors();

    const errors = {
      title: '',
      description: '',
      auctionStartTime: '',
      auctionEndTime: ''
    };

    if (!trimmedTitle) {
      this.auctionModalStatus.set('Please enter an auction title.');
      return;
    }
    if (!description.trim()) {
      this.auctionModalStatus.set('Please enter a short auction description.');
      return;
    }
    if (!auctionStartTime || !auctionEndTime) {
      this.auctionModalStatus.set('Please choose both start and end date/time.');
      return;
    }

    // `datetime-local` values contain no timezone info (e.g. "2026-03-02T22:10").
    // Backend parsing will interpret them in the SERVER timezone (UTC on Cloud Run),
    // causing inconsistent schedules across environments.
    // Convert to timezone-aware ISO before sending.
    const startIso = this.datetimeLocalToIso(auctionStartTime);
    const endIso = this.datetimeLocalToIso(auctionEndTime);
    if (!startIso || !endIso) {
      this.auctionModalStatus.set('Start or end date/time is invalid.');
      return;
    }

    if (new Date(endIso).getTime() <= new Date(startIso).getTime()) {
      this.auctionModalStatus.set('End time must be after start time.');
      return;
    }

    this.auctionSaving.set(true);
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
          this.auctionSaving.set(false);
          this.closeAuctionModal();
          this.auctionStatusMessage.set('Auction updated.');
          this.refreshAuctions();
        },
        error: (err: any) => {
          this.auctionModalStatus.set(err?.error?.message || 'Failed to update auction.');
          this.auctionSaving.set(false);
        }
        });
      return;
    }

    this.api
      .createAuctionAsAdmin({
        title: trimmedTitle,
        description: trimmedDescription,
        imageUrl: trimmedImageUrl,
        auctionStartTime: startIso,
        auctionEndTime: endIso
      })
      .subscribe({
        next: () => {
          this.auctionSaving.set(false);
          this.closeAuctionModal();
          this.auctionStatusMessage.set('Auction created.');
          this.refreshAuctions();
        },
        error: (err: any) => {
          this.auctionModalStatus.set(err?.error?.message || 'Failed to create auction.');
          this.auctionSaving.set(false);
        }
      });
  }

  openInviteModal(auction: AuctionDto) {
    this.inviteAuctionId.set(auction._id);
    this.inviteAuctionTitle.set(auction.title);
    this.invitedReps.set([...(auction.invitedRepEmails || [])]);
    this.auctionStatusMessage.set('');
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
      if (!query) {
        return true;
      }
      return email.includes(query) || fullName.includes(query);
    });
  }

  addInvitedRep(email: string) {
    const auctionId = this.inviteAuctionId();
    if (!auctionId) {
      this.auctionStatusMessage.set('Select an auction first.');
      return;
    }

    const normalizedEmail = String(email || '').trim().toLowerCase();
    if (!normalizedEmail) {
      this.auctionStatusMessage.set('Select a user to invite.');
      return;
    }

    this.inviteSaving.set(true);
    this.auctionStatusMessage.set('Saving invited reps...');
    this.api.addInvitedRepsAsAdmin(auctionId, [normalizedEmail]).subscribe({
      next: (res) => {
        this.inviteSaving.set(false);
        const updated = res.auction;
        this.invitedReps.set([...(updated?.invitedRepEmails || [])]);
        this.inviteSearch.set('');
        this.auctions.set(
          this.auctions().map((a) => (a._id === updated._id ? updated : a))
        );
        this.auctionStatusMessage.set('Invited reps updated.');
      },
      error: (err: any) => {
        this.inviteSaving.set(false);
        this.auctionStatusMessage.set(err?.error?.message || 'Failed to add invited reps.');
      }
    });
  }

  removeInvitedRep(email: string) {
    const auctionId = this.inviteAuctionId();
    if (!auctionId || !email) {
      return;
    }

    this.inviteSaving.set(true);
    this.auctionStatusMessage.set('Removing invited rep...');
    this.api.removeInvitedRepAsAdmin(auctionId, email).subscribe({
      next: (res) => {
        this.inviteSaving.set(false);
        const updated = res.auction;
        this.invitedReps.set([...(updated?.invitedRepEmails || [])]);
        this.auctions.set(
          this.auctions().map((a) => (a._id === updated._id ? updated : a))
        );
        this.auctionStatusMessage.set('Invited rep removed.');
      },
      error: (err: any) => {
        this.inviteSaving.set(false);
        this.auctionStatusMessage.set(err?.error?.message || 'Failed to remove invited rep.');
      }
    });
  }

  launchAuction(auction: AuctionDto) {
    this.auctionActionLoadingId.set(auction._id);
    this.auctionStatusMessage.set('Launching auction...');
    this.api.launchAuctionAsAdmin(auction._id).subscribe({
      next: () => {
        this.auctionActionLoadingId.set(null);
        this.auctionStatusMessage.set(`Auction "${auction.title}" is now live.`);
        this.refreshAuctions();
      },
      error: (err: any) => {
        this.auctionActionLoadingId.set(null);
        this.auctionStatusMessage.set(err?.error?.message || 'Failed to launch auction.');
      }
    });
  }

  closeAuction(auction: AuctionDto) {
    this.auctionActionLoadingId.set(auction._id);
    this.auctionStatusMessage.set('Closing auction...');
    this.api.closeAuctionAsAdmin(auction._id).subscribe({
      next: () => {
        this.auctionActionLoadingId.set(null);
        this.auctionStatusMessage.set(`Auction "${auction.title}" was closed.`);
        this.refreshAuctions();
      },
      error: (err: any) => {
        this.auctionActionLoadingId.set(null);
        this.auctionStatusMessage.set(err?.error?.message || 'Failed to close auction.');
      }
    });
  }

  openKogbucksModal() {
    this.clearKogStatus();
    this.kogAmountError.set('');
    this.kogEmailInput.set(this.kogEmail());
    this.showKogbucksModal.set(true);
  }

  closeKogbucksModal() {
    this.showKogbucksModal.set(false);
    this.kogLoading.set(false);
    this.kogUpdating.set(false);
    this.kogHold.set(false);
    this.clearKogStatus();
    this.kogAmountError.set('');
    this.kogEmailInput.set('');
    this.kogBalance.set(null);
    this.kogTxLoading.set(false);
    this.kogTransactions.set([]);
  }

  onKogLookupInput(rawValue: string) {
    this.kogEmailInput.set(rawValue);
    this.clearKogStatus();
  }

  selectKogLookupSuggestion(user: AdminUserDto) {
    this.kogEmailInput.set(String(user.email || '').trim().toLowerCase());
    this.clearKogStatus();
    this.searchKogbucks();
  }

  onKogAmountInput(amountInput: HTMLInputElement) {
    const rawAmount = (amountInput.value || '').trim();
    if (!rawAmount) {
      this.kogAmountError.set('');
      return;
    }

    const parsedAmount = Number(rawAmount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      this.kogAmountError.set('Amount must be greater than 0.');
      return;
    }

    this.kogAmountError.set('');
  }

  loadTransactions(email: string) {
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail) {
      this.kogTransactions.set([]);
      return;
    }

    this.kogTxLoading.set(true);
    this.api.getKogbucksTransactions(trimmedEmail, 20, 0).subscribe({
      next: (res: any) => {
        this.kogTransactions.set(res.transactions);
        this.kogTxLoading.set(false);
      },
      error: () => {
        this.kogTransactions.set([]);
        this.kogTxLoading.set(false);
      }
    });
  }

  searchKogbucks() {
    const query = this.kogEmailInput().trim().toLowerCase();
    if (!query) {
      this.setKogStatus('Enter an email or full name to search.', true);
      return;
    }

    const matchedUser = this.users().find((user) => {
      const email = String(user.email || '').trim().toLowerCase();
      const fullName = `${user.firstName || ''} ${user.lastName || ''}`.trim().toLowerCase();
      return email === query || fullName === query || email.includes(query) || fullName.includes(query);
    });

    const trimmedEmail = String(matchedUser?.email || query).trim().toLowerCase();
    if (!trimmedEmail.includes('@')) {
      this.setKogStatus('Select a user from suggestions or enter a valid email.', true);
      return;
    }

    this.kogLoading.set(true);
    this.setKogStatus('Searching...');

    this.api.getKogbucksByEmail(trimmedEmail).subscribe({
      next: (res: any) => {
        this.kogEmail.set(res.email);
        this.kogEmailInput.set(res.email);
        this.kogBalance.set(res.kogbucks);
        this.kogHold.set(!!res.hold);
        this.syncUserKogbucks(res.email, res.kogbucks, !!res.hold);
        this.clearKogStatus();
        this.loadTransactions(res.email);
        this.kogLoading.set(false);
      },
      error: (err: any) => {
        this.kogEmail.set('');
        this.kogBalance.set(null);
        this.kogHold.set(false);
        this.kogTransactions.set([]);
        this.setKogStatus(err?.error?.message || 'User not found.', true);
        this.kogLoading.set(false);
      }
    });
  }

  creditKogbucks(amountInput: HTMLInputElement, descriptionInput: HTMLInputElement) {
    const parsedAmount = this.validateKogAmount(amountInput);
    if (parsedAmount === null) {
      return;
    }

    const trimmedEmail = (this.kogEmail() || this.kogEmailInput()).trim().toLowerCase();
    if (!trimmedEmail) {
      this.setKogStatus('Enter an email first.', true);
      return;
    }

    const description = descriptionInput.value;
    amountInput.value = '';
    descriptionInput.value = '';
    this.kogAmountError.set('');

    this.kogUpdating.set(true);
    this.setKogStatus('Adding kogbucks...');
    this.api
      .creditKogbucks({ email: trimmedEmail, amount: parsedAmount, description: description.trim() })
      .subscribe({
        next: (res: any) => {
          this.kogEmail.set(trimmedEmail);
          this.kogBalance.set(res.newBalance);
          this.syncUserKogbucks(trimmedEmail, res.newBalance, this.kogHold());
          this.setKogStatus(res.message || 'Credit successful.');
          this.loadTransactions(trimmedEmail);
          this.refreshKogHold(trimmedEmail);
          this.kogUpdating.set(false);
        },
        error: (err: any) => {
          this.setKogStatus(err?.error?.message || 'Credit failed.', true);
          this.kogUpdating.set(false);
        }
      });
  }

  debitKogbucks(amountInput: HTMLInputElement, descriptionInput: HTMLInputElement) {
    const parsedAmount = this.validateKogAmount(amountInput);
    if (parsedAmount === null) {
      return;
    }

    const trimmedEmail = (this.kogEmail() || this.kogEmailInput()).trim().toLowerCase();
    if (!trimmedEmail) {
      this.setKogStatus('Enter an email first.', true);
      return;
    }

    const description = descriptionInput.value;
    amountInput.value = '';
    descriptionInput.value = '';
    this.kogAmountError.set('');

    this.kogUpdating.set(true);
    this.setKogStatus('Deducting kogbucks...');
    this.api
      .debitKogbucks({ email: trimmedEmail, amount: parsedAmount, description: description.trim() })
      .subscribe({
        next: (res: any) => {
          this.kogEmail.set(trimmedEmail);
          this.kogBalance.set(res.newBalance);
          this.syncUserKogbucks(trimmedEmail, res.newBalance, this.kogHold());
          this.setKogStatus(res.message || 'Debit successful.');
          this.loadTransactions(trimmedEmail);
          this.refreshKogHold(trimmedEmail);
          this.kogUpdating.set(false);
        },
        error: (err: any) => {
          const msg = err?.error?.message || 'Debit failed.';
          const current = err?.error?.currentBalance;
          this.setKogStatus(current != null ? `${msg} Current balance: ${current}` : msg, true);
          this.kogUpdating.set(false);
        }
      });
  }

  private clearKogStatus() {
    this.kogStatus.set('');
    this.kogStatusIsError.set(false);
  }

  private setKogStatus(message: string, isError = false) {
    this.kogStatus.set(message);
    this.kogStatusIsError.set(isError);
  }

  private validateKogAmount(amountInput: HTMLInputElement): number | null {
    const rawAmount = (amountInput.value || '').trim();
    if (!rawAmount) {
      this.kogAmountError.set('Amount is required.');
      return null;
    }

    const parsedAmount = Number(rawAmount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      this.kogAmountError.set('Amount must be greater than 0.');
      return null;
    }

    this.kogAmountError.set('');
    return parsedAmount;
  }

  createUser(firstName: string, lastName: string, email: string) {
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedFirstName = firstName.trim();
    const trimmedLastName = lastName.trim();

    this.resetCreateUserErrors();

    const errors = {
      firstName: '',
      lastName: '',
      email: ''
    };

    if (!trimmedFirstName) {
      errors.firstName = 'First name is required.';
    }

    if (!trimmedLastName) {
      errors.lastName = 'Last name is required.';
    }

    if (!trimmedEmail) {
      errors.email = 'Email is required.';
    } else {
      const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailPattern.test(trimmedEmail)) {
        errors.email = 'Enter a valid email address (e.g. jane@company.com).';
      }
    }

    if (errors.firstName || errors.lastName || errors.email) {
      this.createUserFieldErrors.set(errors);
      this.createUserFormError.set('Please fix the highlighted fields and try again.');
      return;
    }

    this.creating.set(true);
    this.status.set('Creating user...');

    this.api
      .createUserAsAdmin({
        firstName: trimmedFirstName || undefined,
        lastName: trimmedLastName || undefined,
        email: trimmedEmail
      })
      .subscribe({
      next: () => {
        this.status.set('User created.');
        this.creating.set(false);
        this.resetCreateUserErrors();
        this.closeCreateModal();
        this.refreshUsers();
      },
      error: (err: any) => {
        const backendMessage = String(err?.error?.message || '').trim();
        const normalizedMessage = backendMessage.toLowerCase();
        const duplicateEmail =
          err?.status === 409 ||
          normalizedMessage.includes('already exists') ||
          normalizedMessage.includes('already registered') ||
          normalizedMessage.includes('duplicate') ||
          normalizedMessage.includes('e11000');

        if (duplicateEmail) {
          this.createUserFieldErrors.update((current) => ({
            ...current,
            email: 'This email already exists. Please use a different email.'
          }));
          this.createUserFormError.set('A user with this email already exists.');
        } else {
          this.createUserFormError.set(
            backendMessage || 'Unable to create user right now. Please try again.'
          );
        }

        this.status.set(backendMessage || 'Failed to create user.');
        this.creating.set(false);
      }
    });
  }

  private resetCreateUserErrors() {
    this.createUserFieldErrors.set({
      firstName: '',
      lastName: '',
      email: ''
    });
    this.createUserFormError.set('');
  }

  private resetCreateAuctionErrors() {
    this.createAuctionFieldErrors.set({
      title: '',
      description: '',
      auctionStartTime: '',
      auctionEndTime: ''
    });
  }

  private refreshKogHold(email: string) {
    this.api.getKogbucksByEmail(email).subscribe({
      next: (res: any) => {
        this.kogBalance.set(res.kogbucks);
        this.kogHold.set(!!res.hold);
        this.syncUserKogbucks(res.email || email, res.kogbucks, !!res.hold);
      },
      error: () => {}
    });
  }

  private syncUserKogbucks(email: string, kogbucks: number, hold: boolean) {
    const normalizedEmail = String(email || '').trim().toLowerCase();
    this.users.set(
      this.users().map((user) =>
        String(user.email || '').trim().toLowerCase() === normalizedEmail
          ? { ...user, kogbucks, hold }
          : user
      )
    );
  }

  private toDatetimeLocal(value?: string) {
    if (!value) {
      return '';
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return '';
    }
    const offsetMs = date.getTimezoneOffset() * 60_000;
    return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
  }

  private datetimeLocalToIso(value: string) {
    if (!value) {
      return '';
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return '';
    }
    return date.toISOString();
  }

  private bindDashboardQuickActions() {
    this.route.queryParamMap.subscribe((params) => {
      const action = String(params.get('adminAction') || '').trim().toLowerCase();
      if (!action) {
        return;
      }

      if (action === 'add-user') {
        this.openCreateModal();
      } else if (action === 'manage-kogbucks') {
        this.openKogbucksModal();
      } else if (action === 'check-wishlist') {
        this.openWishlistLookupModal();
      }

      this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { adminAction: null },
        queryParamsHandling: 'merge',
        replaceUrl: true
      });
    });
  }
}
