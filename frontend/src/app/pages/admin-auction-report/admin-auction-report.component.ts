import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import {
  ApiService,
  AuctionDto,
  AuctionReportMetricsDto,
  AuctionReportRepDto,
  ItemDto
} from '../../service/api.service';
import { AdminNavbarComponent } from '../../components/admin-navbar/admin-navbar.component';

@Component({
  selector: 'app-admin-auction-report',
  standalone: true,
  imports: [CommonModule, AdminNavbarComponent],
  template: `
    <app-admin-navbar activePage="auctions"></app-admin-navbar>
    <main class="page">
      <section class="hero">
        <div class="hero-main">
          <h1>Auction Report</h1>
          <p class="hero-auction-title" *ngIf="auction()">{{ auction()!.title }}</p>
          <div class="hero-meta-row" *ngIf="auction()">
            <span
              class="badge"
              [class.badge--live]="auction()!.auctionStatus === 'live'"
              [class.badge--scheduled]="auction()!.auctionStatus === 'scheduled'"
              [class.badge--closed]="auction()!.auctionStatus === 'closed'"
            >
              {{ auction()!.auctionStatus | titlecase }}
            </span>
            <span class="meta">{{ formatWindow(auction()!) }}</span>
          </div>
        </div>
        <div class="hero-actions">
          <button class="ghost-button" type="button" (click)="refresh()">Refresh</button>
          <button class="ghost-button" type="button" (click)="goToAllAuctions()">Back to all auctions</button>
        </div>
      </section>

      <p class="status" *ngIf="loading()">Loading report...</p>
      <p class="status error" *ngIf="!loading() && error()">{{ error() }}</p>

      <section *ngIf="!loading() && !error() && auction()">
        <!-- High-level metrics -->
        <div class="metrics-grid">
          <div class="metric-card">
            <h3>Total items</h3>
            <p>{{ metrics().totalItems }}</p>
          </div>
          <div class="metric-card">
            <h3>Items sold</h3>
            <p>{{ metrics().soldItems }}</p>
          </div>
          <div class="metric-card">
            <h3>Total winning bid value</h3>
            <p>{{ metrics().totalRevenue | number : '1.0-0' }}</p>
          </div>
          <div class="metric-card">
            <h3>Highest bid</h3>
            <p>{{ metrics().highestBid | number : '1.0-0' }}</p>
          </div>
          <div class="metric-card">
            <h3>Sell-through rate</h3>
            <p>{{ sellThroughRate() | number : '1.0-1' }}%</p>
          </div>
          <div class="metric-card">
            <h3>Avg winning bid</h3>
            <p>{{ averageWinningBid() | number : '1.0-0' }}</p>
          </div>
        </div>
        <p class="status subtle" *ngIf="lastUpdated()">
          Last updated {{ lastUpdated() | date : 'shortTime' }}
          <span *ngIf="auction()!.auctionStatus === 'live'"></span>
        </p>

        <!-- Prize draw summary (if available) -->
        <div class="panel" *ngIf="auction()!.prizeDraw?.winnerEmail || auction()!.prizeDraw?.winnerName">
          <h2>Gift Card Winner ($25 Gift Card)</h2>
          <p>
            <strong>{{ auction()!.prizeDraw?.winnerName || auction()!.prizeDraw?.winnerEmail }}</strong>
            <span *ngIf="auction()!.prizeDraw?.winnerName && auction()!.prizeDraw?.winnerEmail">
              ({{ auction()!.prizeDraw?.winnerEmail }})
            </span>
          </p>
        </div>

        <!-- Live item statuses -->
        <section class="panel">
          <div class="panel-header">
            <h2>Item Bids & Status</h2>
            <div class="table-controls">
              <input
                class="table-search"
                type="text"
                placeholder="Search item title..."
                [value]="itemSearch()"
                (input)="itemSearch.set(($any($event.target).value || '').trim().toLowerCase())"
              />
              <button class="ghost-button compact" type="button" (click)="toggleSoldOnly()">
                {{ showSoldOnly() ? 'Showing sold only' : 'Show sold only' }}
              </button>
            </div>
          </div>

          <p class="status" *ngIf="filteredItems().length === 0">No items match your filters.</p>

          <div class="table" *ngIf="filteredItems().length > 0">
            <div class="table-row table-row--header">
              <span>Item</span>
              <span>Current bid</span>
              <span>Current bidder</span>
              <span>Final winner</span>
              <span>Status</span>
            </div>
            <div class="table-row" *ngFor="let item of filteredItems()">
              <span>{{ item.title }}</span>
              <span>{{ item.currentBid ?? 0 }}</span>
              <span>
                <ng-container *ngIf="item.currentBidderEmail; else noBidder">
                  {{ item.currentBidderName || item.currentBidderEmail }}
                </ng-container>
                <ng-template #noBidder>-</ng-template>
              </span>
              <span>
                <ng-container *ngIf="item.winnerEmail; else noWinner">
                  {{ item.winnerName || item.winnerEmail }}
                </ng-container>
                <ng-template #noWinner>-</ng-template>
              </span>
              <span>
                <span class="status-pill" [class.status-pill--live]="!item.winnerEmail && auction()!.auctionStatus === 'live'">
                  {{ itemStatusLabel(item) }}
                </span>
              </span>
            </div>
          </div>
        </section>

        <section class="panel" *ngIf="auction()!.auctionStatus === 'closed'">
          <div class="panel-header">
            <h2>Final Sale Summary</h2>
            <p class="muted">{{ soldItemsList().length }} sold item(s)</p>
          </div>

          <p class="status" *ngIf="soldItemsList().length === 0">No items sold in this auction.</p>

          <div class="table" *ngIf="soldItemsList().length > 0">
            <div class="table-row table-row--header">
              <span>Item</span>
              <span>Winning bid</span>
              <span>Winner</span>
              <span>Winner email</span>
              <span>Outcome</span>
            </div>
            <div class="table-row" *ngFor="let item of soldItemsList()">
              <span>{{ item.title }}</span>
              <span>{{ item.currentBid ?? 0 }}</span>
              <span>{{ item.winnerName || '-' }}</span>
              <span>{{ item.winnerEmail || '-' }}</span>
              <span><span class="status-pill">Sold</span></span>
            </div>
          </div>
        </section>

        <!-- Reps by bidding power -->
        <section class="panel">
          <div class="panel-header">
            <h2>Reps by bidding power</h2>
            <div class="table-controls">
              <input
                class="table-search"
                type="text"
                placeholder="Search rep..."
                [value]="repSearch()"
                (input)="repSearch.set(($any($event.target).value || '').trim().toLowerCase())"
              />
              <button class="ghost-button compact" type="button" (click)="setRepSort('kogbucks')">By KogBucks</button>
              <button class="ghost-button compact" type="button" (click)="setRepSort('wins')">By Wins</button>
              <button class="ghost-button compact" type="button" (click)="setRepSort('activity')">By Activity</button>
            </div>
          </div>

          <p class="status" *ngIf="filteredRepRows().length === 0">
            No invited or participating reps for this auction.
          </p>

          <div class="table" *ngIf="filteredRepRows().length > 0">
            <div class="table-row table-row--header">
              <span>Rep</span>
              <span>Email</span>
              <span>KogBucks</span>
              <span>Wins</span>
              <span>Activity</span>
            </div>
            <div class="table-row" *ngFor="let rep of filteredRepRows()">
              <span>{{ rep.name || '-' }}</span>
              <span>{{ rep.email }}</span>
              <span>{{ rep.kogbucks }}</span>
              <span>{{ rep.wins }}</span>
              <span>{{ rep.activity }}</span>
            </div>
          </div>
        </section>
      </section>
    </main>
  `,
  styleUrls: ['../../app.css', './admin-auction-report.component.css']
})
export class AdminAuctionReportComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly auction = signal<AuctionDto | null>(null);
  protected readonly metrics = signal<AuctionReportMetricsDto>({
    totalItems: 0,
    soldItems: 0,
    totalRevenue: 0,
    highestBid: 0
  });
  protected readonly items = signal<ItemDto[]>([]);
  protected readonly reps = signal<AuctionReportRepDto[]>([]);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly lastUpdated = signal<string>('');

  protected readonly itemSearch = signal('');
  protected readonly showSoldOnly = signal(false);
  protected readonly repSearch = signal('');
  protected readonly repSort = signal<'kogbucks' | 'wins' | 'activity'>('kogbucks');

  private pollHandle: any = null;
  private currentAuctionId = '';

  protected readonly sellThroughRate = computed(() => {
    const total = this.metrics().totalItems || 0;
    if (!total) return 0;
    return (this.metrics().soldItems / total) * 100;
  });

  protected readonly averageWinningBid = computed(() => {
    const sold = this.metrics().soldItems || 0;
    if (!sold) return 0;
    return this.metrics().totalRevenue / sold;
  });

  protected readonly soldItemsList = computed(() =>
    this.items().filter((item) => !!item.winnerEmail && (item.currentBid || 0) > 0)
  );

  protected readonly filteredItems = computed(() => {
    const query = this.itemSearch();
    const soldOnly = this.showSoldOnly();
    return this.items().filter((item) => {
      if (soldOnly && !item.winnerEmail) return false;
      if (!query) return true;
      return String(item.title || '').toLowerCase().includes(query);
    });
  });

  protected readonly filteredRepRows = computed(() => {
    const winsByEmail = new Map<string, number>();
    const activityByEmail = new Map<string, number>();

    for (const item of this.items()) {
      const winner = String(item.winnerEmail || '').trim().toLowerCase();
      const bidder = String(item.currentBidderEmail || '').trim().toLowerCase();
      if (winner) {
        winsByEmail.set(winner, (winsByEmail.get(winner) || 0) + 1);
      }
      if (bidder) {
        activityByEmail.set(bidder, (activityByEmail.get(bidder) || 0) + 1);
      }
    }

    const query = this.repSearch();
    const sortBy = this.repSort();

    const rows = this.reps()
      .map((rep) => {
        const email = String(rep.email || '').trim().toLowerCase();
        const wins = winsByEmail.get(email) || 0;
        const activity = activityByEmail.get(email) || 0;
        return {
          ...rep,
          wins,
          activity
        };
      })
      .filter((rep) => {
        if (!query) return true;
        const name = String(rep.name || '').toLowerCase();
        const email = String(rep.email || '').toLowerCase();
        return name.includes(query) || email.includes(query);
      });

    rows.sort((a, b) => {
      if (sortBy === 'wins') {
        return b.wins - a.wins || b.kogbucks - a.kogbucks;
      }
      if (sortBy === 'activity') {
        return b.activity - a.activity || b.kogbucks - a.kogbucks;
      }
      return b.kogbucks - a.kogbucks;
    });

    return rows;
  });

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
      this.currentAuctionId = auctionId;
      this.loadReport(auctionId);
    });
  }

  ngOnDestroy(): void {
    this.clearPolling();
  }

  refresh() {
    if (!this.currentAuctionId) return;
    this.loadReport(this.currentAuctionId);
  }

  toggleSoldOnly() {
    this.showSoldOnly.set(!this.showSoldOnly());
  }

  setRepSort(sortBy: 'kogbucks' | 'wins' | 'activity') {
    this.repSort.set(sortBy);
  }

  private loadReport(auctionId: string, silent = false) {
    if (!silent) {
      this.loading.set(true);
      this.error.set('');
    }
    this.clearPolling();

    this.api.getAuctionReportAsAdmin(auctionId).subscribe({
      next: (report) => {
        this.auction.set(report.auction || null);
        this.metrics.set(report.metrics || { totalItems: 0, soldItems: 0, totalRevenue: 0, highestBid: 0 });
        this.items.set(report.items || []);
        this.reps.set(report.reps || []);
        this.lastUpdated.set(new Date().toISOString());
        if (!silent) {
          this.loading.set(false);
        }
        this.maybeStartPolling(auctionId);
      },
      error: (err) => {
        if (!silent) {
          this.error.set(err?.error?.message || 'Failed to load auction report.');
          this.loading.set(false);
        }
      }
    });
  }

  private maybeStartPolling(auctionId: string) {
    const status = this.auction()?.auctionStatus;
    if (status !== 'live') {
      this.clearPolling();
      return;
    }

    this.clearPolling();
    this.pollHandle = setInterval(() => {
      this.loadReport(auctionId, true);
    }, 5000);
  }

  private clearPolling() {
    if (this.pollHandle) {
      clearInterval(this.pollHandle);
      this.pollHandle = null;
    }
  }

  goToAllAuctions() {
    this.router.navigateByUrl('/admin-auctions');
  }

  formatWindow(auction: AuctionDto): string {
    const start = auction.auctionStartTime ? new Date(auction.auctionStartTime) : null;
    const end = auction.auctionEndTime ? new Date(auction.auctionEndTime) : null;
    if (!start || !end || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      return 'No schedule';
    }
    return `${start.toLocaleString()} - ${end.toLocaleString()}`;
  }

  itemStatusLabel(item: ItemDto): string {
    const auction = this.auction();
    if (!auction) return 'Unknown';
    if (item.winnerEmail) {
      return 'Sold';
    }
    return auction.auctionStatus === 'live' ? 'Live' : 'No sale';
  }
}


