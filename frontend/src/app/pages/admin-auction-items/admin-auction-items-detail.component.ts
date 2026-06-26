import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService, AuctionDto, ItemDto } from '../../service/api.service';
import { AdminNavbarComponent } from '../../components/admin-navbar/admin-navbar.component';

@Component({
  selector: 'app-admin-auction-items-detail',
  standalone: true,
  imports: [CommonModule, FormsModule, AdminNavbarComponent],
  template: `
    <app-admin-navbar activePage="auctions"></app-admin-navbar>

    <div class="page">
      <div class="hero">
        <div class="hero__row">
          <div>
            <h1>{{ auction()?.title || 'Auction Items' }}</h1>
            <p *ngIf="auction()">
              <span class="badge" [class.badge--live]="auction()!.auctionStatus === 'live'" [class.badge--scheduled]="auction()!.auctionStatus === 'scheduled'" [class.badge--closed]="auction()!.auctionStatus === 'closed'">
                {{ auction()!.auctionStatus | titlecase }}
              </span>
              {{ formatWindow(auction()!) }} - {{ items().length }} items
            </p>
            <p *ngIf="!auction()">Items for this auction.</p>
            <p class="warning" *ngIf="auction()?.auctionStatus === 'closed'">
              Warning: this auction is closed. Items cannot be edited.
            </p>
          </div>
          <div class="hero__actions">
            <button class="ghost-button" type="button" (click)="goToAllAuctions()">Back to all auctions</button>
          </div>
        </div>
      </div>

      <p class="status" *ngIf="loading()">Loading items...</p>
      <p class="status error" *ngIf="!loading() && error()">{{ error() }}</p>

      <section *ngIf="!loading() && !error()">
        <div class="items-grid" *ngIf="items().length > 0; else noItems">
          <article class="item-card" *ngFor="let item of items()">
            <img class="img" [src]="item.imageUrl || fallbackImage" [alt]="item.title" />
            <div class="item-content">
              <h3>{{ item.title }}</h3>
              <p class="meta" *ngIf="item.category">Category: {{ item.category }}</p>
              <p class="meta">Type: {{ (item.type || 'physical') | titlecase }}</p>
              <p class="desc">{{ item.description || 'No description provided.' }}</p>
              <button 
                class="edit-button-small" 
                type="button" 
                (click)="openEditModal(item)"
                [disabled]="auction()?.auctionStatus === 'closed'"
                *ngIf="auction()?.auctionStatus !== 'closed'">
                Edit item
              </button>
            </div>
          </article>
        </div>

        <ng-template #noItems>
          <p class="status">No items in this auction.</p>
        </ng-template>
      </section>
    </div>

    <!-- Edit Modal -->
    <div class="modal-overlay" *ngIf="editingItem()" (click)="closeEditModal()">
      <div class="modal" (click)="$event.stopPropagation()">
        <div class="modal-header">
          <h2>Edit Item</h2>
          <button class="close-button" type="button" (click)="closeEditModal()">Close</button>
        </div>

        <div class="modal-body">
          <div class="edit-form">
            <label>
              <span class="label">Title *</span>
              <input 
                type="text" 
                [(ngModel)]="editForm.title"
                class="form-input"
                placeholder="Item title" />
            </label>

            <label>
              <span class="label">Category</span>
              <input 
                type="text" 
                [(ngModel)]="editForm.category"
                class="form-input"
                placeholder="Item category" />
            </label>

            <label>
              <span class="label">Type</span>
              <select [(ngModel)]="editForm.type" class="form-input">
                <option value="physical">Physical</option>
                <option value="digital">Digital</option>
              </select>
            </label>

            <label>
              <span class="label">Description</span>
              <textarea 
                [(ngModel)]="editForm.description"
                class="form-input"
                rows="4"
                placeholder="Item description"></textarea>
            </label>

            <label>
              <span class="label">Image URL</span>
              <input 
                type="text" 
                [(ngModel)]="editForm.imageUrl"
                class="form-input"
                placeholder="https://..." />
            </label>

            <label>
              <span class="label">Estimated Value</span>
              <input
                type="number"
                min="0"
                step="0.01"
                [(ngModel)]="editForm.estimatedValue"
                class="form-input"
                placeholder="250" />
            </label>

            <p class="status error" *ngIf="saveError()">
              {{ saveError() }}
            </p>
          </div>
        </div>

        <div class="modal-footer">
          <button 
            class="cancel-button" 
            type="button" 
            (click)="closeEditModal()"
            [disabled]="saving()">
            Cancel
          </button>
          <button 
            class="save-button" 
            type="button" 
            (click)="saveItem()"
            [disabled]="saving()">
            {{ saving() ? 'Saving...' : 'Save Changes' }}
          </button>
        </div>
      </div>
    </div>
  `,
  styleUrls: ['../../app.css', './admin-auction-items-detail.component.css'],
  styles: [`
    :host { background: var(--sand) !important; color: var(--ink) !important; }
    .page {
      max-width: 1640px !important;
      margin: 0 auto !important;
      padding: 1.75rem clamp(1rem, 2.2vw, 2.5rem) 3.5rem !important;
      background: var(--sand) !important;
      color: var(--ink) !important;
    }
    .hero {
      background: linear-gradient(135deg, #0f3e7f, #134b93) !important;
      border: none !important;
      box-shadow: 0 10px 30px rgba(13, 47, 85, 0.35) !important;
    }
    .hero h1, .hero p { color: #f2f7ff !important; }
    .item-card {
      background: #ffffff !important;
      border: 1px solid #d6e4f5 !important;
      box-shadow: 0 15px 35px rgba(18, 44, 88, 0.08) !important;
    }
    .item-content h3 { color: #000000 !important; }
    .meta, .desc, .status { color: #456986 !important; }
    .img { object-fit: cover !important; background: #f6f9ff !important; }
    .edit-button-small, .ghost-button, .cancel-button {
      background: #f9fbff !important;
      color: #134b93 !important;
      border: 1px solid #c5d6ec !important;
    }
    .save-button, .primary-button {
      background: linear-gradient(120deg, #0f3f7e, #134b93) !important;
      color: #ffffff !important;
      border: 1px solid #0f3f7e !important;
    }
    .modal {
      background: #ffffff !important;
      border: 1px solid #d6e4f5 !important;
      color: #27323b !important;
    }
    .modal-header h2, .label { color: #0f3f7e !important; }
    .form-input {
      background: #ffffff !important;
      border: 1px solid #c5d6ec !important;
      color: #27323b !important;
    }
  `]
})
export class AdminAuctionItemsDetailComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly auction = signal<AuctionDto | null>(null);
  protected readonly items = signal<ItemDto[]>([]);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly editingItem = signal<ItemDto | null>(null);
  protected readonly saving = signal(false);
  protected readonly saveError = signal('');
  protected editForm: {
    title: string;
    category: string;
    description: string;
    imageUrl: string;
    estimatedValue: number | null;
    type: 'physical' | 'digital';
  } = { title: '', category: '', description: '', imageUrl: '', estimatedValue: null, type: 'physical' };
  protected readonly fallbackImage =
    'https://images.unsplash.com/photo-1516321497487-e288fb19713f?w=900&q=80&auto=format&fit=crop';

  ngOnInit(): void {
    if (localStorage.getItem('authRole') !== 'admin' || !localStorage.getItem('authToken')) {
      this.router.navigateByUrl('/');
      return;
    }

    this.route.paramMap.subscribe((params) => {
      const auctionId = String(params.get('auctionId') || '').trim();
      if (!auctionId) {
        this.error.set('Invalid auction.');
        return;
      }
      this.loadAuctionItems(auctionId);
    });
  }

  loadAuctionItems(auctionId: string) {
    this.loading.set(true);
    this.error.set('');
    this.api.getAuctionItemsAsAdmin(auctionId).subscribe({
      next: (res) => {
        this.auction.set(res.auction || null);
        this.items.set(res.items || []);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err?.error?.message || 'Failed to load auction items.');
        this.loading.set(false);
      }
    });
  }

  openEditModal(item: ItemDto) {
    this.editingItem.set(item);
    this.editForm = {
      title: item.title,
      category: item.category || '',
      description: item.description || '',
      imageUrl: item.imageUrl || '',
      estimatedValue: item.estimatedValue ?? null,
      type: item.type === 'digital' ? 'digital' : 'physical'
    };
    this.saveError.set('');
  }

  closeEditModal() {
    if (this.saving()) return;
    this.editingItem.set(null);
    this.saveError.set('');
    this.editForm = { title: '', category: '', description: '', imageUrl: '', estimatedValue: null, type: 'physical' };
  }

  saveItem() {
    const item = this.editingItem();
    if (!item) return;

    this.saving.set(true);
    this.saveError.set('');

    const estimatedValue =
      this.editForm.estimatedValue === null || this.editForm.estimatedValue === undefined
        ? null
        : Number(this.editForm.estimatedValue);

    if (estimatedValue !== null && (Number.isNaN(estimatedValue) || estimatedValue < 0)) {
      this.saveError.set('Estimated value must be a non-negative number.');
      this.saving.set(false);
      return;
    }

    this.api
      .updateItemAsAdmin(item._id, {
        title: this.editForm.title,
        category: this.editForm.category,
        type: this.editForm.type,
        description: this.editForm.description,
        imageUrl: this.editForm.imageUrl,
        estimatedValue
      })
      .subscribe({
      next: (res) => {
        // Update the item in the list
        const updatedItems = this.items().map(i => 
          i._id === item._id ? { ...i, ...res.item } : i
        );
        this.items.set(updatedItems);

        this.saving.set(false);
        this.closeEditModal();
      },
      error: (err) => {
        this.saveError.set(err?.error?.message || 'Failed to save item.');
        this.saving.set(false);
      }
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

  goToAllAuctions() {
    this.router.navigateByUrl('/admin-auctions');
  }
}
