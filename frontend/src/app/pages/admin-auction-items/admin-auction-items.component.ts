import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ApiService, AuctionDto } from '../../service/api.service';
import { AdminNavbarComponent } from '../../components/admin-navbar/admin-navbar.component';

@Component({
  selector: 'app-admin-auction-items',
  standalone: true,
  imports: [CommonModule, AdminNavbarComponent],
  template: `
    <app-admin-navbar activePage="auctions"></app-admin-navbar>

    <div class="page">
      <div class="hero">
        <div class="hero__row">
          <div>
            <h1>Auction Items</h1>
            <p>View all items inside each auction.</p>
          </div>
        </div>
      </div>

      <p class="status" *ngIf="loadingAuctions()">Loading auctions...</p>
      <p class="status error" *ngIf="!loadingAuctions() && auctionsError()">{{ auctionsError() }}</p>
      <p class="status" *ngIf="!loadingAuctions() && !auctionsError() && auctions().length === 0">No auctions found.</p>

      <section class="auction-list" *ngIf="!loadingAuctions() && !auctionsError() && auctions().length > 0">
        <article class="auction-card" *ngFor="let auction of auctions()">
          <div class="auction-head">
            <div>
              <h2>{{ auction.title }}</h2>
              <p class="meta">
                <span class="badge" [class.badge--live]="auction.auctionStatus === 'live'" [class.badge--scheduled]="auction.auctionStatus === 'scheduled'" [class.badge--closed]="auction.auctionStatus === 'closed'">
                  {{ auction.auctionStatus | titlecase }}
                </span>
                <span>{{ formatWindow(auction) }}</span>
                <span>{{ auction.itemCount || 0 }} items</span>
              </p>
            </div>
            <button class="ghost-button" type="button" (click)="openAuctionItems(auction)">
              Show items
            </button>
          </div>
        </article>
      </section>
    </div>
  `,
  styleUrls: ['../../app.css', './admin-auction-items.component.css']
})
export class AdminAuctionItemsComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);

  protected readonly auctions = signal<AuctionDto[]>([]);
  protected readonly loadingAuctions = signal(false);
  protected readonly auctionsError = signal('');

  ngOnInit(): void {
    if (localStorage.getItem('authRole') !== 'admin' || !localStorage.getItem('authToken')) {
      this.router.navigateByUrl('/');
      return;
    }
    this.loadAuctions();
  }

  loadAuctions() {
    this.loadingAuctions.set(true);
    this.auctionsError.set('');
    this.api.listAuctionsAsAdmin('all').subscribe({
      next: (res) => {
        this.auctions.set(res.auctions || []);
        this.loadingAuctions.set(false);
      },
      error: (err) => {
        this.auctionsError.set(err?.error?.message || 'Failed to load auctions.');
        this.loadingAuctions.set(false);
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

  openAuctionItems(auction: AuctionDto) {
    this.router.navigateByUrl(`/admin-auction-items/${auction._id}`);
  }
}
