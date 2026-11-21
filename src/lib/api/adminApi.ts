import { apiFetch } from './client';

export interface AuditEventItem {
  id: string;
  actorId: string | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
}

export interface PaginatedAuditEventsResponse {
  items: AuditEventItem[];
  nextCursor: string | null;
}

export interface QueryAuditEventsParams {
  limit?: number;
  cursor?: string;
  actorId?: string;
  action?: string;
  resourceType?: string;
}

export interface AccessPlanRecord {
  id: string;
  code: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface PlanVersionRecord {
  id: string;
  accessPlanId: string;
  versionNumber: number;
  durationValue: number;
  durationUnit: 'HOUR' | 'DAY';
  downloadLimit?: number;
  downloadLimitType?: string;
  deviceLimit?: number;
  concurrentStreamLimit?: number;
  createdAt: string;
}

export interface OfferRecord {
  id: string;
  code: string;
  name: string;
  status: 'draft' | 'active' | 'inactive' | 'archived';
  startsAt: string;
  endsAt?: string | null;
  targetKind: 'MOVIE' | 'SERIES' | 'SEASON' | 'EPISODE' | 'CATALOG';
  targetMovieContentId?: string | null;
  planVersionId: string;
  priceTzs: number;
  catalogPolicyType?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminUserSummary {
  id: string;
  email: string;
  role: 'customer' | 'media_team' | 'admin';
  status: 'active' | 'pending_verification' | 'suspended' | 'deactivated';
  emailVerifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
  capabilities: string[];
  devices: {
    id: string;
    deviceName: string;
    deviceType: string;
    lastUsedAt: string;
  }[];
  ordersCount: number;
  paidOrdersCount: number;
  totalSpentTzs: number;
  hasActiveCatalogPass: boolean;
}

export interface AdminOrderView {
  id: string;
  customerId: string;
  customerEmail: string;
  offerId: string;
  offerCode: string;
  offerName: string;
  planName: string;
  status: 'PENDING_PAYMENT' | 'PAID' | 'EXPIRED' | 'CANCELLED';
  targetKind: string;
  targetMovieContentId: string | null;
  targetSeriesContentId: string | null;
  targetSeasonId: string | null;
  targetEpisodeId: string | null;
  amountTzs: number;
  durationValue: number;
  durationUnit: string;
  createdAt: string;
  updatedAt: string;
  paymentAttempt: {
    id: string;
    status: string;
    providerName: string;
    providerReference: string | null;
    amountTzs: number;
  } | null;
  fulfillment: {
    status: string;
    completedAt: string | null;
  } | null;
}

export interface AdminAnalyticsSummary {
  users: {
    total: number;
    customers: number;
    activeCustomers: number;
    mediaTeam: number;
    admins: number;
  };
  catalog: {
    totalMovies: number;
    publishedMovies: number;
    totalSeries: number;
    publishedSeries: number;
    draftCount: number;
    pendingReviewCount: number;
  };
  commerce: {
    totalOrders: number;
    paidOrders: number;
    pendingOrders: number;
    cancelledOrExpiredOrders: number;
    grossRevenueTzs: number;
    settledRevenueTzs: number;
    activeCatalogGrants: number;
    activeExactEntitlements: number;
    revenueByTargetKind: { targetKind: string; orderCount: number; revenueTzs: number }[];
    revenueByProvider: { providerName: string; attemptsCount: number; revenueTzs: number }[];
    monthlyRevenue: { month: string; paidOrders: number; revenueTzs: number }[];
  };
  downloads: {
    totalAttempts: number;
    completedDownloads: number;
  };
  devices: {
    totalDevices: number;
    byType: { deviceType: string; count: number }[];
  };
}

export const adminApi = {
  // Audit Logs
  async getAuditEvents(params: QueryAuditEventsParams = {}): Promise<PaginatedAuditEventsResponse> {
    const qs = new URLSearchParams();
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.cursor) qs.set('cursor', params.cursor);
    if (params.actorId) qs.set('actorId', params.actorId);
    if (params.action) qs.set('action', params.action);
    if (params.resourceType) qs.set('resourceType', params.resourceType);

    const queryStr = qs.toString();
    return apiFetch<PaginatedAuditEventsResponse>(`/admin/audit${queryStr ? `?${queryStr}` : ''}`);
  },

  // Commercial Access Plans
  async listAccessPlans(): Promise<AccessPlanRecord[]> {
    return apiFetch<AccessPlanRecord[]>('/admin/commercial/access-plans');
  },
  async createAccessPlan(body: { code: string; name: string }): Promise<AccessPlanRecord> {
    return apiFetch<AccessPlanRecord>('/admin/commercial/access-plans', {
      method: 'POST',
      body,
    });
  },

  // Commercial Plan Versions
  async listPlanVersions(accessPlanId?: string): Promise<PlanVersionRecord[]> {
    const query = accessPlanId ? `?accessPlanId=${encodeURIComponent(accessPlanId)}` : '';
    return apiFetch<PlanVersionRecord[]>(`/admin/commercial/plan-versions${query}`);
  },
  async createPlanVersion(body: Record<string, unknown>): Promise<PlanVersionRecord> {
    return apiFetch<PlanVersionRecord>('/admin/commercial/plan-versions', {
      method: 'POST',
      body,
    });
  },

  // Commercial Offers
  async listOffers(): Promise<OfferRecord[]> {
    return apiFetch<OfferRecord[]>('/admin/commercial/offers');
  },
  async createOffer(body: Record<string, unknown>): Promise<OfferRecord> {
    return apiFetch<OfferRecord>('/admin/commercial/offers', {
      method: 'POST',
      body,
    });
  },
  async updateOfferStatus(id: string, status: string): Promise<OfferRecord> {
    return apiFetch<OfferRecord>(`/admin/commercial/offers/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: { status },
    });
  },

  // User Administration
  async listUsers(filters?: {
    role?: 'customer' | 'media_team' | 'admin';
    status?: string;
    search?: string;
    limit?: number;
  }): Promise<AdminUserSummary[]> {
    const params = new URLSearchParams();
    if (filters?.role) params.set('role', filters.role);
    if (filters?.status) params.set('status', filters.status);
    if (filters?.search) params.set('search', filters.search);
    if (filters?.limit) params.set('limit', String(filters.limit));
    const qs = params.toString();
    return apiFetch<AdminUserSummary[]>(`/admin/users${qs ? `?${qs}` : ''}`);
  },
  async getUser(id: string) {
    return apiFetch(`/admin/users/${encodeURIComponent(id)}`);
  },
  async updateUserStatus(id: string, status: string) {
    return apiFetch(`/admin/users/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: { status },
    });
  },
  async updateUserRole(id: string, role: string) {
    return apiFetch(`/admin/users/${encodeURIComponent(id)}/role`, {
      method: 'PATCH',
      body: { role },
    });
  },
  async grantCapability(id: string, capability: string) {
    return apiFetch(`/admin/users/${encodeURIComponent(id)}/capabilities`, {
      method: 'POST',
      body: { capability },
    });
  },
  async revokeCapability(id: string, capability: string) {
    return apiFetch(
      `/admin/users/${encodeURIComponent(id)}/capabilities/${encodeURIComponent(capability)}`,
      { method: 'DELETE' },
    );
  },
  async revokeUserDevice(id: string, deviceId: string) {
    return apiFetch(
      `/admin/users/${encodeURIComponent(id)}/devices/${encodeURIComponent(deviceId)}`,
      { method: 'DELETE' },
    );
  },

  // Admin Orders & Live Analytics
  async listOrders(filters?: {
    status?: string;
    targetKind?: string;
    customerId?: string;
    limit?: number;
  }): Promise<AdminOrderView[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.set('status', filters.status);
    if (filters?.targetKind) params.set('targetKind', filters.targetKind);
    if (filters?.customerId) params.set('customerId', filters.customerId);
    if (filters?.limit) params.set('limit', String(filters.limit));
    const qs = params.toString();
    return apiFetch<AdminOrderView[]>(`/admin/orders${qs ? `?${qs}` : ''}`);
  },
  async getAnalyticsSummary(): Promise<AdminAnalyticsSummary> {
    return apiFetch<AdminAnalyticsSummary>('/admin/analytics/summary');
  },
};
