import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { environment } from '../../environments/environment';

export type AdminUserDto = {
  id: string;
  firstName?: string;
  lastName?: string;
  email: string;
  kogbucks?: number;
  hold?: boolean;
  createdAt?: string;
  wishlistItems?: {
    _id: string;
    title: string;
    description?: string;
    imageUrl?: string;
    notes?: string;
    desiredPrice?: number | null;
    createdAt?: string | null;
    updatedAt?: string | null;
  }[];
};

export type KogbucksTransactionDto = {
  _id?: string;
  email: string;
  type: 'credit' | 'debit';
  amount: number;
  description?: string;
  balanceAfter: number;
  createdAt: string;
};

export type UserInfoPayload = {
  email: string;
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  kogbucks?: number;
  hold?: boolean;
};

export type AuctionStatus = 'scheduled' | 'live' | 'closed';

export type AuctionPrizeDrawDto = {
  winnerEmail?: string | null;
  winnerName?: string | null;
} | null;

export type AuctionDto = {
  _id: string;
  title: string;
  description: string;
  imageUrl: string;
  invitedRepEmails?: string[];
  latestWinnerEmail?: string | null;
  latestWinnerName?: string | null;
  auctionStartTime?: string;
  auctionEndTime?: string;
  auctionStatus: AuctionStatus;
  itemCount?: number;
  createdAt?: string;
  updatedAt?: string;
  prizeDraw?: AuctionPrizeDrawDto;
};

export type ItemDto = {
  _id: string;
  title: string;
  category?: string;
  description: string;
  imageUrl: string;
  price: number;
  type?: 'physical' | 'digital';
  estimatedValue?: number | null;
  currentBid?: number;
  currentBidderEmail?: string | null;
  currentBidderName?: string | null;
  winnerEmail?: string | null;
  winnerName?: string | null;
  auctionId?: string | { _id: string };
  auctionStatus?: AuctionStatus;
  createdAt?: string;
  updatedAt?: string;
};

export type AuctionChatMessageDto = {
  _id: string;
  auctionId: string;
  senderEmail: string;
  senderName: string;
  message: string;
  createdAt: string;
};

export type AuctionDirectChatContactDto = {
  email: string;
  name: string;
  role: 'admin' | 'user';
  hasHistory: boolean;
  lastMessage: string;
  lastMessageAt: string | null;
};

export type AuctionDirectChatMessageDto = {
  _id: string;
  auctionId: string;
  senderEmail: string;
  senderName: string;
  recipientEmail: string;
  recipientName: string;
  message: string;
  createdAt: string;
};
export type AuctionReportMetricsDto = {
  totalItems: number;
  soldItems: number;
  totalRevenue: number;
  highestBid: number;
};

export type AuctionReportRepDto = {
  email: string;
  name?: string | null;
  kogbucks: number;
  invited: boolean;
  participated: boolean;
};

export type AuctionReportDto = {
  auction: AuctionDto;
  metrics: AuctionReportMetricsDto;
  items: ItemDto[];
  reps: AuctionReportRepDto[];
};
export type NotificationType = 'OUTBID' | 'WINNER' | 'INVITE' | 'GIFT_CARD_WINNER' | 'AUCTION_ANNOUNCEMENT';

export type NotificationDto = {
  _id: string;
  userEmail: string;
  type: NotificationType;
  title: string;
  message: string;
  auctionId?: string | null;
  itemId?: string | null;
  read: boolean;
  createdAt: string;
  updatedAt?: string;
};

export type NotificationSettingsDto = {
  emailNotificationsEnabled: boolean;
};

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  private readonly apiOrigin = (environment.apiUrl || '').replace(/\/$/, '');

  private apiUrl(path: string) {
    if (!path.startsWith('/')) {
      path = `/${path}`;
    }
    return this.apiOrigin ? `${this.apiOrigin}${path}` : path;
  }

  ping() {
    return this.http.get<{ message: string }>(this.apiUrl('/api/'));
  }

  requestOtp(email: string, purpose: string = 'login') {
    return this.http.post<{ message: string; devOtp?: string }>(this.apiUrl('/api/auth/otp/request'), { email, purpose });
  }

  verifyOtp(email: string, otp: string, purpose: string = 'login') {
    return this.http.post<
      | {
          verified: true;
          token: string;
          role: 'admin' | 'user';
          admin?: { id: string; email: string; name?: string };
          user?: { id: string; email: string; firstName?: string; lastName?: string };
        }
      | {
          verified: true;
          message: string;
        }
    >(this.apiUrl('/api/auth/otp/verify'), { email, otp, purpose });
  }

  listUsersAsAdmin() {
    return this.http.get<{ users: AdminUserDto[] }>(this.apiUrl('/api/admin/users'));
  }

  createUserAsAdmin(input: { firstName?: string; lastName?: string; email: string }) {
    return this.http.post<{ user: AdminUserDto }>(this.apiUrl('/api/admin/users'), input);
  }

  listAuctionsAsAdmin(status: 'all' | AuctionStatus = 'all') {
    return this.http.get<{ auctions: AuctionDto[] }>(this.apiUrl(`/api/admin/auctions?status=${status}`));
  }

  createAuctionAsAdmin(input: {
    title: string;
    description?: string;
    imageUrl?: string;
    auctionStartTime: string;
    auctionEndTime: string;
  }) {
    return this.http.post<{ auction: AuctionDto }>(this.apiUrl('/api/admin/auctions'), input);
  }

  rescheduleAuctionAsAdmin(
    id: string,
    input: {
      auctionStartTime: string;
      auctionEndTime: string;
      title?: string;
      description?: string;
      imageUrl?: string;
    }
  ) {
    return this.http.patch<{ auction: AuctionDto }>(this.apiUrl(`/api/admin/auctions/${id}/schedule`), input);
  }

  launchAuctionAsAdmin(id: string) {
    return this.http.post<{ auction: AuctionDto }>(this.apiUrl(`/api/admin/auctions/${id}/launch`), {});
  }

  closeAuctionAsAdmin(id: string) {
    return this.http.post<{ auction: AuctionDto }>(this.apiUrl(`/api/admin/auctions/${id}/close`), {});
  }

  announceAuctionAsAdmin(id: string, message: string) {
    return this.http.post<{ message: string; sentCount: number; recipientCount: number }>(
      this.apiUrl(`/api/admin/auctions/${id}/announce`),
      { message }
    );
  }

  addInvitedRepsAsAdmin(auctionId: string, emails: string[]) {
    return this.http.post<{ auction: AuctionDto }>(this.apiUrl(`/api/admin/auctions/${auctionId}/invited-reps`), {
      emails
    });
  }

  removeInvitedRepAsAdmin(auctionId: string, email: string) {
    return this.http.delete<{ auction: AuctionDto }>(
      this.apiUrl(`/api/admin/auctions/${auctionId}/invited-reps/${encodeURIComponent(email)}`)
    );
  }

  addItemToAuctionAsAdmin(
    auctionId: string,
    input: {
      title: string;
      category?: string;
      type?: 'physical' | 'digital';
      description?: string;
      imageUrl?: string;
      price: number;
      estimatedValue?: number | null;
    }
  ) {
    return this.http.post<{ item: ItemDto }>(this.apiUrl(`/api/admin/auctions/${auctionId}/items`), input);
  }

  getAuctionItemsAsAdmin(auctionId: string) {
    return this.http.get<{ auction: AuctionDto; items: ItemDto[] }>(
      this.apiUrl(`/api/admin/auctions/${auctionId}/items`)
    );
  }

  getAuctionReportAsAdmin(auctionId: string) {
    return this.http.get<AuctionReportDto>(this.apiUrl(`/api/admin/auctions/${auctionId}/report`));
  }

  updateItemAsAdmin(
    itemId: string,
    input: { title: string; category?: string; description?: string; imageUrl?: string; type?: 'physical' | 'digital'; estimatedValue?: number | null }
  ) {
    return this.http.patch<{ item: ItemDto; message: string }>(this.apiUrl(`/api/admin/items/${itemId}`), input);
  }

  listAuctions(status: 'all' | AuctionStatus = 'all') {
    return this.http.get<{ auctions: AuctionDto[] }>(this.apiUrl(`/api/auctions?status=${status}`));
  }

  getAuctionDetails(auctionId: string, sort?: string) {
    let url = this.apiUrl(`/api/auctions/${auctionId}`);
    if (sort) {
      url += `?sort=${encodeURIComponent(sort)}`;
    }
    return this.http.get<{ auction: AuctionDto; items: ItemDto[] }>(url);
  }

  listItems(status: 'all' | AuctionStatus = 'all', auctionId?: string) {
    const params = new URLSearchParams({ status });
    if (auctionId) {
      params.set('auctionId', auctionId);
    }
    return this.http.get<ItemDto[]>(this.apiUrl(`/api/items?${params.toString()}`));
  }

  finalizeAuctionAsAdmin(auctionId: string) {
    return this.http.post<{
      message: string;
      auctionId: string;
      prizeDraw?: AuctionPrizeDrawDto;
      finalized: { itemId: string; winnerEmail: string }[];
      noBid: { itemId: string }[];
      failed: { itemId: string; reason: string }[];
    }>(this.apiUrl(`/api/auctions/${auctionId}/close-all`), {});
  }

  placeBid(auctionId: string, itemId: string) {
    return this.http.post<{
      message: string;
      itemId: string;
      currentBid: number;
      currentBidderEmail: string;
      auctionEndTime?: string;
    }>(this.apiUrl(`/api/auctions/${auctionId}/items/${itemId}/bid`), {});
  }

  getAuctionChat(auctionId: string, limit = 50) {
    return this.http.get<{ messages: AuctionChatMessageDto[] }>(
      this.apiUrl(`/api/auctions/${auctionId}/chat?limit=${limit}`)
    );
  }

  sendAuctionChatMessage(auctionId: string, message: string) {
    return this.http.post<{ status: string; chatMessage: AuctionChatMessageDto }>(
      this.apiUrl(`/api/auctions/${auctionId}/chat`),
      { message }
    );
  }

  getAuctionDirectChatContacts(auctionId: string) {
    return this.http.get<{ contacts: AuctionDirectChatContactDto[] }>(
      this.apiUrl(`/api/auctions/${auctionId}/direct-chat/contacts`)
    );
  }

  getAuctionDirectChatMessages(auctionId: string, peerEmail: string, limit = 75) {
    return this.http.get<{ messages: AuctionDirectChatMessageDto[] }>(
      this.apiUrl(`/api/auctions/${auctionId}/direct-chat/${encodeURIComponent(peerEmail)}?limit=${limit}`)
    );
  }

  sendAuctionDirectChatMessage(auctionId: string, peerEmail: string, message: string) {
    return this.http.post<{ status: string; chatMessage: AuctionDirectChatMessageDto }>(
      this.apiUrl(`/api/auctions/${auctionId}/direct-chat/${encodeURIComponent(peerEmail)}`),
      { message }
    );
  }

  getMyNotifications(input: { unreadOnly?: boolean; limit?: number; skip?: number } = {}) {
    const unreadOnly = input.unreadOnly ? 'true' : 'false';
    const limit = input.limit ?? 20;
    const skip = input.skip ?? 0;

    return this.http.get<{
      notifications: NotificationDto[];
      total: number;
      unreadCount: number;
      limit: number;
      skip: number;
    }>(
      this.apiUrl(`/api/notifications/me?unreadOnly=${unreadOnly}&limit=${limit}&skip=${skip}`)
    );
  }

  getNotificationSettings() {
    return this.http.get<any>(this.apiUrl('/api/notifications/settings'));
  }

  updateNotificationSettings(settings: {
    outbidNotificationsEnabled: boolean;
    winnerNotificationsEnabled: boolean;
    inviteNotificationsEnabled: boolean;
    giftCardWinnerNotificationsEnabled: boolean;
    emailNotificationsEnabled?: boolean;
  }) {
    return this.http.patch<any>(
      this.apiUrl('/api/notifications/settings'),
      settings
    );
  }

  markNotificationRead(id: string) {
    return this.http.patch<{ message: string; notification: NotificationDto }>(
      this.apiUrl(`/api/notifications/${encodeURIComponent(id)}/read`),
      {}
    );
  }

  markAllNotificationsRead() {
    return this.http.patch<{ message: string; marked: number }>(
      this.apiUrl('/api/notifications/read-all'),
      {}
    );
  }

  getKogbucksByEmail(email: string) {
    return this.http.get<{ email: string; kogbucks: number }>(
      this.apiUrl(`/api/kogbucks/${encodeURIComponent(email)}`)
    );
  }

  creditKogbucks(input: { email: string; amount: number; description?: string }) {
    return this.http.post<{ message: string; newBalance: number }>(this.apiUrl(`/api/kogbucks/credit`), input);
  }

  debitKogbucks(input: { email: string; amount: number; description?: string }) {
    return this.http.post<{ message: string; newBalance: number }>(this.apiUrl(`/api/kogbucks/debit`), input);
  }

  getKogbucksTransactions(email: string, limit = 20, skip = 0) {
    const url = `/api/kogbucks/${encodeURIComponent(email)}/transactions?limit=${limit}&skip=${skip}`;
    return this.http.get<{
      transactions: KogbucksTransactionDto[];
      total: number;
      limit: number;
      skip: number;
    }>(this.apiUrl(url));
  }

  upsertUserInfo(payload: UserInfoPayload) {
    const token = localStorage.getItem('authToken');
    const headers = token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : undefined;
    return this.http.post<{ message: string; user: UserInfoPayload }>(this.apiUrl(`/api/user-info`), payload, {
      headers
    });
  }

  getUserInfoByEmail(email: string) {
    const token = localStorage.getItem('authToken');
    const headers = token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : undefined;
    return this.http.get<{ user: UserInfoPayload }>(this.apiUrl(`/api/user-info/${encodeURIComponent(email)}`), {
      headers
    });
  }
}
