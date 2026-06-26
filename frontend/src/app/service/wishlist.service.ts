import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../environments/environment';

export type WishlistItem = {
  _id: string;
  title: string;
  description: string;
  imageUrl: string;
  price?: number;
  currentBid?: number;
  auctionId?: string | { _id: string };
  createdAt?: string | null;
};

export type WishlistEntry = {
  _id: string;
  title: string;
  description: string;
  imageUrl: string;
  notes: string;
  desiredPrice: number | null;
  createdAt?: string | null;
  updatedAt?: string | null;
};

export type WishlistResponse = {
  email: string;
  entries: WishlistEntry[];
};

export type CreateWishlistEntryInput = {
  title: string;
  description?: string;
  imageUrl?: string;
  notes?: string;
  desiredPrice?: number | null;
};

@Injectable({ providedIn: 'root' })
export class WishlistService {
  private readonly apiOrigin = (environment.apiUrl || '').replace(/\/$/, '');
  private readonly API = this.apiOrigin ? `${this.apiOrigin}/api` : '/api';

  private buildHeaders(emailOverride?: string) {
    const email = String(emailOverride || '').trim().toLowerCase();
    return email ? new HttpHeaders({ 'x-user-email': email }) : new HttpHeaders();
  }

  constructor(private http: HttpClient) {}

  getWishlist(emailOverride?: string): Observable<WishlistResponse> {
    return this.http.get<WishlistResponse>(`${this.API}/wishlist`, {
      headers: this.buildHeaders(emailOverride)
    }).pipe(map((response) => this.normalizeWishlistResponse(response)));
  }

  createWishlistEntry(input: CreateWishlistEntryInput, emailOverride?: string) {
    return this.http.post<WishlistResponse & { entry: WishlistEntry; message: string }>(
      `${this.API}/wishlist/entries`,
      input,
      { headers: this.buildHeaders(emailOverride) }
    ).pipe(map((response) => this.normalizeWishlistResponse(response)));
  }

  deleteWishlistEntry(entryId: string, emailOverride?: string) {
    return this.http.delete<WishlistResponse & { message: string }>(`${this.API}/wishlist/entries/${entryId}`, {
      headers: this.buildHeaders(emailOverride)
    }).pipe(map((response) => this.normalizeWishlistResponse(response)));
  }

  private normalizeWishlistResponse<T extends WishlistResponse>(response: T): T {
    return {
      ...response,
      entries: Array.isArray(response?.entries)
        ? response.entries
            .map((entry) => ({
              ...entry,
              _id: String((entry as any)?._id || (entry as any)?.id || '')
            }))
            .filter((entry) => !!entry._id)
        : []
    };
  }
}
