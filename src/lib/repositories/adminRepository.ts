import {
  AdminKPIs,
  RevenueMixItem,
  AdminOrder,
  AdminPaymentRecord,
  TransactionRecord,
  AdminMovie,
  AdminSeries,
  AdminEpisode,
  AdminCategory,
  AdminCountry,
  AdminDJ,
  FeaturedItem,
  TrendingItem,
  AdminCustomer,
  MediaTeamStaff,
  SubscriptionPlanConfig,
  PPVRateTier,
  SalesTrend,
  MonthSalesData,
  ContentPerformance,
  AttentionItem,
  AdminPlatformSettings,
  AudienceAnalytics,
  ContentAnalytics,
  CustomerStatus,
  ContentPublishStatus,
  PaymentMethod,
  PurchaseType,
  TelcoGateway,
  SystemPolicySettings,
  MasterPlatformControls,
  DJRoyaltyConfig,
  MediaAuditLog,
} from '@/types/admin';
import { catalogApi } from '@/lib/api/catalogApi';
import {
  staffCatalogApi,
  type StaffCatalogItemRecord,
} from '@/lib/api/staffCatalogApi';
import {
  adminApi,
  type AccessPlanRecord,
  type AdminAnalyticsSummary,
  type AdminOrderView,
  type AdminUserSummary,
  type AuditEventItem,
  type OfferRecord,
} from '@/lib/api/adminApi';
import type { CustomerTitleCard } from '@/lib/api/types';

function mapStaffStatusToAdmin(status: StaffCatalogItemRecord['status']): ContentPublishStatus {
  switch (status) {
    case 'published':
      return 'published';
    case 'pending_review':
      return 'pending_review';
    case 'archived':
      return 'archived';
    default:
      return 'draft';
  }
}

function mapStaffMovieToAdmin(item: StaffCatalogItemRecord): AdminMovie {
  const editions = item.editions || [];
  const hasStreamReady = editions.some((e) => e.streamingStatus === 'ready');
  const hasDownloadReady = editions.some((e) => e.downloadStatus === 'ready');

  return {
    id: item.id,
    title: item.title,
    originalTitle: item.originalTitle || item.title,
    slug: item.slug,
    releaseYear: item.releaseYear || new Date().getFullYear(),
    durationMinutes: item.durationMinutes || 0,
    posterUrl: item.posterUrl || '/images/placeholders/movie_card_empty.svg',
    backdropUrl: item.backdropUrl || item.posterUrl || '/images/placeholders/movie_card_empty.svg',
    trailerUrl: item.trailerUrl || undefined,
    description: item.description || '',
    genres: (item.categories || []).map((c) => c.name),
    countries: (item.countries || []).map((c) => c.name),
    ageRating: '18+',
    rating: 0,
    streamingStatus: hasStreamReady ? 'streaming_ready' : 'processing',
    downloadStatus: hasDownloadReady ? 'download_ready' : 'unavailable',
    status: mapStaffStatusToAdmin(item.status),
    isFeatured: item.isFeatured,
    isTrending: item.isTrending,
    versions: editions.map((ed) => ({
      id: ed.id,
      djId: ed.djId,
      djName: ed.djStageName || ed.djName,
      streamingPriceTsh: 0,
      downloadPriceTsh: 0,
      accessDurationHours: 0,
      streamingStatus: ed.streamingStatus === 'ready' ? 'streaming_ready' : 'processing',
      downloadStatus: ed.downloadStatus === 'ready' ? 'download_ready' : 'unavailable',
      isDefault: ed.isDefault,
    })),
    viewsCount: 0,
    purchasesCount: 0,
    downloadsCount: 0,
    publishedAt: item.publishedAt || item.updatedAt,
  };
}

function mapPublicTitleToAdminMovie(t: CustomerTitleCard): AdminMovie {
  return {
    id: t.id,
    title: t.title,
    originalTitle: t.originalTitle || t.title,
    slug: t.slug,
    releaseYear: t.releaseYear || new Date().getFullYear(),
    durationMinutes: t.durationMinutes || 0,
    posterUrl: t.posterUrl || '/images/placeholders/movie_card_empty.svg',
    backdropUrl: t.backdropUrl || t.posterUrl || '/images/placeholders/movie_card_empty.svg',
    trailerUrl: t.trailerUrl || undefined,
    description: t.description || '',
    genres: (t.categories || []).map((c) => c.name),
    countries: (t.countries || []).map((c) => c.name),
    ageRating: '18+',
    rating: 0,
    streamingStatus: 'streaming_ready',
    downloadStatus: 'download_ready',
    status: 'published',
    isFeatured: false,
    isTrending: false,
    versions: [],
    viewsCount: 0,
    purchasesCount: 0,
    downloadsCount: 0,
    publishedAt: t.publishedAt,
  };
}

function mapStaffSeriesToAdmin(item: StaffCatalogItemRecord): AdminSeries {
  const seasons = (item.seasons || []).map((s) => ({
    id: s.id,
    seasonNumber: s.seasonNumber,
    title: s.title || `Season ${s.seasonNumber}`,
    seasonPassPriceTsh: 0,
    episodes: (s.episodes || []).map((ep) => ({
      id: ep.id,
      episodeNumber: ep.episodeNumber,
      title: ep.title,
      durationMinutes: ep.durationMinutes || 0,
      description: ep.description || '',
      thumbnailUrl: ep.thumbnailUrl || undefined,
      streamPriceTsh: 0,
      downloadPriceTsh: 0,
      streamingStatus:
        ep.streamingStatus === 'ready' ? ('streaming_ready' as const) : ('processing' as const),
      downloadStatus:
        ep.downloadStatus === 'ready' ? ('download_ready' as const) : ('unavailable' as const),
      status: ep.status === 'published' ? ('published' as const) : ('draft' as const),
    })),
  }));

  return {
    id: item.id,
    title: item.title,
    slug: item.slug,
    releaseYear: item.releaseYear || new Date().getFullYear(),
    posterUrl: item.posterUrl || '/images/placeholders/movie_card_empty.svg',
    backdropUrl: item.backdropUrl || item.posterUrl || '/images/placeholders/movie_card_empty.svg',
    genres: (item.categories || []).map((c) => c.name),
    countries: (item.countries || []).map((c) => c.name),
    pricingModel: 'combination',
    seasonsCount: seasons.length,
    episodesCount: seasons.reduce((sum, s) => sum + s.episodes.length, 0),
    status: mapStaffStatusToAdmin(item.status),
    isFeatured: item.isFeatured,
    isTrending: item.isTrending,
    totalStreams: 0,
    publishedAt: item.publishedAt || item.updatedAt,
    seasons,
  };
}

function mapUserToAdminCustomer(u: AdminUserSummary): AdminCustomer {
  const statusMap: Record<AdminUserSummary['status'], CustomerStatus> = {
    active: 'active',
    suspended: 'suspended',
    deactivated: 'suspended',
    pending_verification: 'active',
  };

  return {
    id: u.id,
    name: u.email.split('@')[0] || u.email,
    phone: '—',
    email: u.email,
    avatarUrl: undefined,
    vipTier: u.hasActiveCatalogPass ? 'VIP Catalog Pass' : 'Free User',
    isVip: u.hasActiveCatalogPass,
    totalSpentTsh: u.totalSpentTzs,
    moviesPurchasedCount: u.paidOrdersCount,
    ordersCount: u.ordersCount,
    registeredDateFormatted: new Date(u.createdAt).toLocaleDateString(),
    lastActiveFormatted: new Date(u.updatedAt).toLocaleDateString(),
    status: statusMap[u.status] || 'active',
    primaryPaymentMethod: 'mpesa',
    devices: (u.devices || []).map((d) => ({
      id: d.id,
      deviceName: d.deviceName,
      deviceType:
        d.deviceType === 'mobile' ||
        d.deviceType === 'tablet' ||
        d.deviceType === 'desktop' ||
        d.deviceType === 'tv'
          ? d.deviceType
          : 'desktop',
      lastActive: new Date(d.lastUsedAt).toLocaleString(),
      isCurrent: false,
    })),
    purchasedMovieIds: [],
  };
}

function mapOrderStatus(status: AdminOrderView['status']): AdminOrder['status'] {
  switch (status) {
    case 'PAID':
      return 'completed';
    case 'PENDING_PAYMENT':
      return 'pending';
    default:
      return 'cancelled';
  }
}

function mapOrderStatusLabel(status: AdminOrder['status']): string {
  switch (status) {
    case 'completed':
      return 'Completed';
    case 'pending':
      return 'Pending Payment';
    case 'processing':
      return 'Processing';
    default:
      return 'Cancelled';
  }
}

function mapProviderToPaymentMethod(providerName?: string | null): PaymentMethod {
  const lower = (providerName || '').toLowerCase();
  if (lower.includes('tigo') || lower.includes('yas') || lower.includes('mixx')) return 'tigo';
  if (lower.includes('airtel')) return 'airtel';
  if (lower.includes('halo')) return 'halopesa';
  if (lower.includes('card')) return 'card';
  return 'mpesa';
}

function mapPaymentMethodLabel(method: PaymentMethod): string {
  switch (method) {
    case 'tigo':
      return 'Mixx by Yas / Tigo Pesa';
    case 'airtel':
      return 'Airtel Money';
    case 'halopesa':
      return 'HaloPesa';
    case 'card':
      return 'Card';
    default:
      return 'M-Pesa / PalmPesa';
  }
}

function mapTargetKindToPurchaseType(targetKind: string): {
  type: PurchaseType;
  label: string;
} {
  switch (targetKind) {
    case 'CATALOG':
      return { type: 'vip_pass', label: 'VIP Catalog Pass' };
    case 'MOVIE':
      return { type: 'ppv_download', label: 'Movie Download Pass' };
    case 'SEASON':
      return { type: 'series_season', label: 'Season Pass' };
    case 'EPISODE':
      return { type: 'series_episode', label: 'Episode Pass' };
    default:
      return { type: 'series_bundle', label: 'Series Bundle' };
  }
}

function mapOrderToAdminOrder(o: AdminOrderView): AdminOrder {
  const method = mapProviderToPaymentMethod(o.paymentAttempt?.providerName);
  const status = mapOrderStatus(o.status);
  const purchase = mapTargetKindToPurchaseType(o.targetKind);

  return {
    id: o.id,
    orderNumber: o.id.slice(0, 8).toUpperCase(),
    customerId: o.customerId,
    customerName: o.customerEmail.split('@')[0] || o.customerEmail,
    customerEmail: o.customerEmail,
    customerPhoneMasked: o.customerEmail,
    itemType: purchase.type,
    purchaseTypeLabel: purchase.label,
    itemTitle: `${o.offerName} (${o.planName})`,
    amountTsh: o.amountTzs,
    paymentMethod: method,
    paymentMethodLabel: mapPaymentMethodLabel(method),
    status,
    statusLabel: mapOrderStatusLabel(status),
    createdAt: o.createdAt,
  };
}

class AdminRepository {
  private analyticsSummaryCache: { data: AdminAnalyticsSummary; expiresAt: number } | null = null;
  private analyticsSummaryInFlight: Promise<AdminAnalyticsSummary> | null = null;

  private async getAnalyticsSummaryCached(): Promise<AdminAnalyticsSummary> {
    const now = Date.now();
    if (this.analyticsSummaryCache && this.analyticsSummaryCache.expiresAt > now) {
      return this.analyticsSummaryCache.data;
    }
    if (this.analyticsSummaryInFlight) {
      return this.analyticsSummaryInFlight;
    }
    const req = adminApi
      .getAnalyticsSummary()
      .then((data) => {
        this.analyticsSummaryCache = { data, expiresAt: Date.now() + 5_000 };
        this.analyticsSummaryInFlight = null;
        return data;
      })
      .catch((err) => {
        this.analyticsSummaryInFlight = null;
        throw err;
      });
    this.analyticsSummaryInFlight = req;
    return req;
  }

  private platformSettings: AdminPlatformSettings = {
    platformName: 'GIFTEDproMovies',
    supportEmail: 'support@giftedpromovies.com',
    supportPhone: '+255 700 000 000',
    defaultCurrency: 'TZS',
    maintenanceMode: false,
    maintenanceMessage: 'System maintenance in progress. Please check back shortly.',
    defaultStreamingPriceTsh: 0,
    defaultDownloadPriceTsh: 0,
    defaultAccessDurationHours: 48,
    maxActiveDevicesPerUser: 3,
    publishingRequiresApproval: true,
    allowOfflineDownloads: true,
  };

  private systemPolicies: SystemPolicySettings = {
    paywallEnforced: true,
    promoCodesActive: false,
    activePromoCampaignsCount: 0,
    allowOfflineDownloads: true,
    publishingRequiresApproval: true,
    traVat18AutoDeduction: false,
    botComplianceActive: true,
    sslEncrypted: true,
    lastSyncSecondsAgo: 0,
  };

  private masterControls: MasterPlatformControls = {
    maintenanceMode: false,
    globalPaywall: true,
    systemName: 'GIFTEDproMovies',
    systemCurrency: 'TZS',
    traAutoFiscalization: false,
    widevineDrmL1: false,
    dynamicWatermarking: false,
    freeTrialAllocatedCount: 0,
  };

  // 1. Overview & Live KPIs (PostgreSQL Aggregates — Decision A2)
  async getKPIs(): Promise<AdminKPIs> {
    try {
      const [summary, taxRes] = await Promise.all([
        this.getAnalyticsSummaryCached(),
        staffCatalogApi.listTaxonomies().catch(() => ({
          categories: [],
          countries: [],
          voiceArtists: [],
        })),
      ]);

      const successRate =
        summary.commerce.totalOrders > 0
          ? Math.round((summary.commerce.paidOrders / summary.commerce.totalOrders) * 100)
          : 0;

      const latestMonthRevenue = summary.commerce.monthlyRevenue[0]?.revenueTzs ?? 0;

      return {
        revenueToday: 0,
        revenueTodayGrowthPercent: 0,
        revenueThisMonth: latestMonthRevenue,
        revenueThisMonthGrowthPercent: 0,
        revenueMonthlyTarget: 0,
        monthlyTargetPercent: 0,
        totalOrders: summary.commerce.totalOrders,
        orderSuccessRatePercent: successRate,
        activeSubscriptions: summary.commerce.activeCatalogGrants,
        totalCustomers: summary.users.customers,
        totalMovies: summary.catalog.totalMovies,
        totalSeries: summary.catalog.totalSeries,
        totalDjs: (taxRes.voiceArtists || []).length,
        totalViews: 0,
        totalDownloads: summary.downloads.completedDownloads,
        successfulTransactions: summary.commerce.paidOrders,
        successRatePercent: successRate,
        pendingSettlementAmount: Math.max(
          0,
          summary.commerce.grossRevenueTzs - summary.commerce.settledRevenueTzs,
        ),
        totalDjTracks: (taxRes.voiceArtists || []).filter((d) => d.isActive).length,
      };
    } catch {
      return {
        revenueToday: 0,
        revenueTodayGrowthPercent: 0,
        revenueThisMonth: 0,
        revenueThisMonthGrowthPercent: 0,
        revenueMonthlyTarget: 0,
        monthlyTargetPercent: 0,
        totalOrders: 0,
        orderSuccessRatePercent: 0,
        activeSubscriptions: 0,
        totalCustomers: 0,
        totalMovies: 0,
        totalSeries: 0,
        totalDjs: 0,
        totalViews: 0,
        totalDownloads: 0,
      };
    }
  }

  async getRevenueMix(): Promise<RevenueMixItem[]> {
    try {
      const summary = await this.getAnalyticsSummaryCached();
      const total = summary.commerce.revenueByTargetKind.reduce(
        (sum, r) => sum + r.revenueTzs,
        0,
      );
      const colors = ['#E50914', '#D6A84F', '#3B82F6', '#10B981', '#8B5CF6'];
      return summary.commerce.revenueByTargetKind.map((item, idx) => ({
        key: item.targetKind.toLowerCase(),
        label: item.targetKind,
        amountTsh: item.revenueTzs,
        percent: total > 0 ? Math.round((item.revenueTzs / total) * 100) : 0,
        colorHex: colors[idx % colors.length]!,
      }));
    } catch {
      return [];
    }
  }

  async getAttentionItems(): Promise<AttentionItem[]> {
    try {
      const pendingItems = await staffCatalogApi.listCatalog({
        status: 'pending_review',
        limit: 20,
      });
      return pendingItems.map((item) => ({
        id: `pending-${item.id}`,
        title: `Pending Review: ${item.title}`,
        description: `${item.contentType.toUpperCase()} (${item.codeId}) awaiting Admin publishing review.`,
        type: 'warning' as const,
        actionLabel: 'Review Content',
        actionHref: item.contentType === 'movie' ? '/admin/movies' : '/admin/series',
        timestamp: new Date(item.updatedAt).toLocaleString(),
      }));
    } catch {
      return [];
    }
  }

  // 2. Live Orders, Payments & Transactions (PostgreSQL orders + payment_attempts)
  async getOrders(filter?: {
    status?: string;
    type?: string;
    paymentMethod?: string;
    query?: string;
  }): Promise<AdminOrder[]> {
    try {
      const rows = await adminApi.listOrders({ limit: 100 });
      let orders = rows.map(mapOrderToAdminOrder);

      if (filter?.status && filter.status !== 'all') {
        orders = orders.filter((o) => o.status === filter.status);
      }
      if (filter?.type && filter.type !== 'all') {
        orders = orders.filter((o) => o.itemType === filter.type);
      }
      if (filter?.paymentMethod && filter.paymentMethod !== 'all') {
        orders = orders.filter((o) => o.paymentMethod === filter.paymentMethod);
      }
      if (filter?.query && filter.query.trim()) {
        const q = filter.query.toLowerCase().trim();
        orders = orders.filter(
          (o) =>
            o.orderNumber.toLowerCase().includes(q) ||
            o.customerName.toLowerCase().includes(q) ||
            o.itemTitle.toLowerCase().includes(q),
        );
      }
      return orders;
    } catch {
      return [];
    }
  }

  async getPayments(filter?: {
    status?: string;
    method?: string;
    query?: string;
  }): Promise<AdminPaymentRecord[]> {
    try {
      const rows = await adminApi.listOrders({ limit: 100 });
      let records: AdminPaymentRecord[] = rows
        .filter((o) => o.paymentAttempt !== null)
        .map((o) => {
          const method = mapProviderToPaymentMethod(o.paymentAttempt!.providerName);
          const status: AdminPaymentRecord['status'] =
            o.paymentAttempt!.status === 'SUCCEEDED'
              ? 'successful'
              : o.paymentAttempt!.status === 'PENDING' || o.paymentAttempt!.status === 'UNKNOWN'
                ? 'pending'
                : 'failed';
          return {
            id: o.paymentAttempt!.id,
            referenceNo: o.paymentAttempt!.providerReference || o.id.slice(0, 8).toUpperCase(),
            orderNumber: o.id.slice(0, 8).toUpperCase(),
            customerName: o.customerEmail.split('@')[0] || o.customerEmail,
            customerPhoneMasked: o.customerEmail,
            method,
            methodLabel: mapPaymentMethodLabel(method),
            amountTsh: o.paymentAttempt!.amountTzs,
            status,
            statusLabel:
              status === 'successful' ? 'Successful' : status === 'pending' ? 'Pending' : 'Failed',
            timestamp: o.createdAt,
          };
        });

      if (filter?.status && filter.status !== 'all') {
        records = records.filter((r) => r.status === filter.status);
      }
      if (filter?.method && filter.method !== 'all') {
        records = records.filter((r) => r.method === filter.method);
      }
      if (filter?.query && filter.query.trim()) {
        const q = filter.query.toLowerCase().trim();
        records = records.filter(
          (r) =>
            r.referenceNo.toLowerCase().includes(q) ||
            r.customerName.toLowerCase().includes(q) ||
            r.orderNumber.toLowerCase().includes(q),
        );
      }
      return records;
    } catch {
      return [];
    }
  }

  async getTransactions(filter?: {
    status?: string;
    provider?: string;
    query?: string;
  }): Promise<TransactionRecord[]> {
    try {
      const rows = await adminApi.listOrders({ limit: 100 });
      let records: TransactionRecord[] = rows.map((o) => {
        const provider = mapProviderToPaymentMethod(o.paymentAttempt?.providerName);
        const purchase = mapTargetKindToPurchaseType(o.targetKind);
        const status: TransactionRecord['status'] =
          o.status === 'PAID'
            ? 'completed'
            : o.status === 'PENDING_PAYMENT'
              ? 'pending'
              : 'failed';
        return {
          id: o.paymentAttempt?.id || o.id,
          referenceNo: o.paymentAttempt?.providerReference || o.id.slice(0, 10).toUpperCase(),
          customerName: o.customerEmail.split('@')[0] || o.customerEmail,
          customerPhoneMasked: o.customerEmail,
          contentTitle: `${o.offerName} (${o.planName})`,
          purchaseType: purchase.type,
          purchaseTypeName: purchase.label,
          amountTsh: o.amountTzs,
          provider,
          providerName: mapPaymentMethodLabel(provider),
          status,
          statusText:
            status === 'completed' ? 'Completed' : status === 'pending' ? 'Pending' : 'Failed',
          timestampFormatted: new Date(o.createdAt).toLocaleString(),
        };
      });

      if (filter?.status && filter.status !== 'all') {
        records = records.filter((r) => r.status === filter.status);
      }
      if (filter?.provider && filter.provider !== 'all') {
        records = records.filter((r) => r.provider === filter.provider);
      }
      if (filter?.query && filter.query.trim()) {
        const q = filter.query.toLowerCase().trim();
        records = records.filter(
          (r) =>
            r.referenceNo.toLowerCase().includes(q) ||
            (r.customerName || '').toLowerCase().includes(q) ||
            (r.contentTitle || '').toLowerCase().includes(q),
        );
      }
      return records;
    } catch {
      return [];
    }
  }

  // 3. Movies Catalog (Staff all-status read with public storefront fallback)
  async getMovies(filter?: {
    status?: string;
    genre?: string;
    query?: string;
  }): Promise<AdminMovie[]> {
    try {
      let items: AdminMovie[];
      try {
        const staffRows = await staffCatalogApi.listCatalog({
          contentType: 'movie',
          limit: 200,
        });
        items = staffRows.map(mapStaffMovieToAdmin);
      } catch {
        const pubRes = await catalogApi.listTitles({ type: 'movie', limit: 100 });
        items = (pubRes.items || []).map(mapPublicTitleToAdminMovie);
      }

      if (filter?.status && filter.status !== 'all') {
        items = items.filter((m) => m.status === filter.status);
      }
      if (filter?.genre && filter.genre !== 'all') {
        items = items.filter((m) =>
          m.genres.some((g) => g.toLowerCase() === filter.genre?.toLowerCase()),
        );
      }
      if (filter?.query && filter.query.trim()) {
        const q = filter.query.toLowerCase().trim();
        items = items.filter(
          (m) =>
            m.title.toLowerCase().includes(q) ||
            m.originalTitle.toLowerCase().includes(q),
        );
      }
      return items;
    } catch {
      return [];
    }
  }

  async getMovieById(id: string): Promise<AdminMovie | null> {
    try {
      const record = await staffCatalogApi.getCatalogItem(id);
      if (record.contentType === 'movie') {
        return mapStaffMovieToAdmin(record);
      }
      return null;
    } catch {
      const movies = await this.getMovies();
      return movies.find((m) => m.id === id || m.slug === id) || null;
    }
  }

  async addMovie(movie: Omit<AdminMovie, 'id'>): Promise<AdminMovie> {
    const slug =
      movie.slug ||
      `${movie.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${Date.now().toString(36)}`;
    const created = await staffCatalogApi.createContent({
      contentType: 'movie',
      title: movie.title,
      originalTitle: movie.originalTitle,
      slug,
      releaseYear: movie.releaseYear,
      description: movie.description,
      posterUrl: movie.posterUrl,
      backdropUrl: movie.backdropUrl,
      trailerUrl: movie.trailerUrl,
      durationMinutes: movie.durationMinutes,
    });
    const hydrated = await staffCatalogApi.getCatalogItem(created.id);
    return mapStaffMovieToAdmin(hydrated);
  }

  async updateMovie(id: string, updates: Partial<AdminMovie>): Promise<AdminMovie> {
    await staffCatalogApi.updateContent(id, {
      title: updates.title,
      originalTitle: updates.originalTitle,
      slug: updates.slug,
      releaseYear: updates.releaseYear,
      description: updates.description,
      posterUrl: updates.posterUrl,
      backdropUrl: updates.backdropUrl,
      trailerUrl: updates.trailerUrl,
      durationMinutes: updates.durationMinutes,
    });
    if (updates.status === 'published') {
      await staffCatalogApi.publishContent(id);
    } else if (updates.status === 'archived') {
      await staffCatalogApi.archiveContent(id);
    } else if (updates.status === 'pending_review') {
      await staffCatalogApi.submitForReview(id);
    }
    const hydrated = await staffCatalogApi.getCatalogItem(id);
    return mapStaffMovieToAdmin(hydrated);
  }

  async deleteMovie(id: string): Promise<void> {
    await staffCatalogApi.archiveContent(id);
  }

  // 4. Series Catalog (Live PostgreSQL)
  async getSeries(filter?: {
    status?: string;
    query?: string;
  }): Promise<AdminSeries[]> {
    try {
      let items: AdminSeries[];
      try {
        const staffRows = await staffCatalogApi.listCatalog({
          contentType: 'series',
          limit: 200,
        });
        items = staffRows.map(mapStaffSeriesToAdmin);
      } catch {
        const pubRes = await catalogApi.listTitles({ type: 'series', limit: 100 });
        items = (pubRes.items || []).map((t) => ({
          id: t.id,
          title: t.title,
          slug: t.slug,
          releaseYear: t.releaseYear || new Date().getFullYear(),
          posterUrl: t.posterUrl || '/images/placeholders/movie_card_empty.svg',
          backdropUrl: t.backdropUrl || t.posterUrl || '/images/placeholders/movie_card_empty.svg',
          genres: (t.categories || []).map((c) => c.name),
          countries: (t.countries || []).map((c) => c.name),
          pricingModel: 'combination' as const,
          seasonsCount: 0,
          episodesCount: 0,
          status: 'published' as const,
          isFeatured: false,
          isTrending: false,
          totalStreams: 0,
          publishedAt: t.publishedAt,
          seasons: [],
        }));
      }

      if (filter?.status && filter.status !== 'all') {
        items = items.filter((s) => s.status === filter.status);
      }
      if (filter?.query && filter.query.trim()) {
        const q = filter.query.toLowerCase().trim();
        items = items.filter((s) => s.title.toLowerCase().includes(q));
      }
      return items;
    } catch {
      return [];
    }
  }

  async addSeries(
    item: Omit<AdminSeries, 'id' | 'totalStreams' | 'publishedAt'>,
  ): Promise<AdminSeries> {
    const slug =
      item.slug ||
      `${item.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${Date.now().toString(36)}`;
    const created = await staffCatalogApi.createContent({
      contentType: 'series',
      title: item.title,
      slug,
      releaseYear: item.releaseYear,
      posterUrl: item.posterUrl,
      backdropUrl: item.backdropUrl,
    });
    const hydrated = await staffCatalogApi.getCatalogItem(created.id);
    return mapStaffSeriesToAdmin(hydrated);
  }

  async updateSeries(id: string, updates: Partial<AdminSeries>): Promise<AdminSeries> {
    await staffCatalogApi.updateContent(id, {
      title: updates.title,
      slug: updates.slug,
      releaseYear: updates.releaseYear,
      posterUrl: updates.posterUrl,
      backdropUrl: updates.backdropUrl,
    });
    if (updates.status === 'published') {
      await staffCatalogApi.publishContent(id);
    } else if (updates.status === 'archived') {
      await staffCatalogApi.archiveContent(id);
    }
    const hydrated = await staffCatalogApi.getCatalogItem(id);
    return mapStaffSeriesToAdmin(hydrated);
  }

  async deleteSeries(id: string): Promise<void> {
    await staffCatalogApi.archiveContent(id);
  }

  async getSeriesById(id: string): Promise<AdminSeries | null> {
    try {
      const record = await staffCatalogApi.getCatalogItem(id);
      if (record.contentType !== 'series') return null;
      return mapStaffSeriesToAdmin(record);
    } catch {
      return null;
    }
  }

  async toggleEpisodeStatus(
    seriesId: string,
    seasonNumber: number,
    episodeId: string,
  ): Promise<AdminSeries> {
    void seriesId;
    void seasonNumber;
    void episodeId;
    throw new Error('Manage episode status directly in Media Studio Series Editor.');
  }

  async updateEpisodePrice(
    seriesId: string,
    seasonNumber: number,
    episodeId: string,
    streamPriceTsh: number,
    downloadPriceTsh: number,
  ): Promise<AdminSeries> {
    void seriesId;
    void seasonNumber;
    void episodeId;
    void streamPriceTsh;
    void downloadPriceTsh;
    throw new Error('Episode pricing is governed via Commercial Offers (/admin/pricing & /admin/subscriptions).');
  }

  async addEpisodeToSeason(
    seriesId: string,
    seasonNumber: number,
    episodeData: Partial<AdminEpisode> & { title: string },
  ): Promise<AdminSeries> {
    const item = await staffCatalogApi.getCatalogItem(seriesId);
    let season = (item.seasons || []).find((s) => s.seasonNumber === seasonNumber);
    if (!season) {
      const createdSeason = await staffCatalogApi.createSeason(seriesId, {
        seasonNumber,
        title: `Season ${seasonNumber}`,
        isActive: true,
      });
      season = {
        id: createdSeason.id,
        seasonNumber: createdSeason.seasonNumber,
        title: createdSeason.title || `Season ${seasonNumber}`,
        isActive: true,
        episodes: [],
      };
    }

    await staffCatalogApi.createEpisode(season.id, {
      episodeNumber: episodeData.episodeNumber ?? season.episodes.length + 1,
      title: episodeData.title,
      durationMinutes: episodeData.durationMinutes,
      description: episodeData.description,
      thumbnailUrl: episodeData.thumbnailUrl,
    });

    const refreshed = await staffCatalogApi.getCatalogItem(seriesId);
    return mapStaffSeriesToAdmin(refreshed);
  }

  async updateSeasonPassPrice(
    seriesId: string,
    seasonNumber: number,
    newPriceTsh: number,
  ): Promise<AdminSeries> {
    void seriesId;
    void seasonNumber;
    void newPriceTsh;
    throw new Error('Season pass pricing is governed via Commercial Offers (SEASON target offers).');
  }

  // 5. Categories & Countries (Admin-only writes per ARCH-03)
  async getCategories(): Promise<AdminCategory[]> {
    try {
      try {
        const staffTax = await staffCatalogApi.listTaxonomies();
        return (staffTax.categories || []).map((c) => ({
          id: c.id,
          name: c.name,
          slug: c.slug,
          description: c.description || '',
          displayOrder: c.displayOrder,
          contentCount: 0,
          isActive: c.isActive,
        }));
      } catch {
        const tax = await catalogApi.getTaxonomies();
        return (tax.categories || []).map((c, idx) => ({
          id: c.id,
          name: c.name,
          slug: c.slug,
          description: c.description || `${c.name} content collection`,
          displayOrder: idx + 1,
          contentCount: 0,
          isActive: true,
        }));
      }
    } catch {
      return [];
    }
  }

  async addCategory(cat: Omit<AdminCategory, 'id'>): Promise<AdminCategory> {
    const res = (await staffCatalogApi.createCategory({
      name: cat.name,
      slug: cat.slug || cat.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      description: cat.description,
      displayOrder: cat.displayOrder,
    })) as { id: string };
    return { ...cat, id: res.id };
  }

  async updateCategory(id: string, updates: Partial<AdminCategory>): Promise<AdminCategory> {
    const res = (await staffCatalogApi.updateCategory(id, {
      name: updates.name,
      slug: updates.slug,
      description: updates.description,
      displayOrder: updates.displayOrder,
    })) as Partial<AdminCategory>;
    return {
      id,
      name: res.name || updates.name || '',
      slug: res.slug || updates.slug || '',
      description: res.description || updates.description || '',
      displayOrder: res.displayOrder ?? updates.displayOrder ?? 1,
      contentCount: 0,
      isActive: res.isActive !== undefined ? res.isActive : true,
    };
  }

  async deleteCategory(id: string): Promise<void> {
    await staffCatalogApi.deleteCategory(id);
  }

  async toggleCategoryStatus(id: string): Promise<AdminCategory> {
    await staffCatalogApi.deactivateCategory(id);
    const cats = await this.getCategories();
    const found = cats.find((c) => c.id === id);
    if (!found) throw new Error('Category not found');
    return found;
  }

  async getCountries(): Promise<AdminCountry[]> {
    try {
      try {
        const staffTax = await staffCatalogApi.listTaxonomies();
        return (staffTax.countries || []).map((c) => ({
          id: c.id,
          code: c.code,
          name: c.name,
          flagEmoji: c.flagEmoji || '🌍',
          contentCount: 0,
          isActive: c.isActive,
        }));
      } catch {
        const tax = await catalogApi.getTaxonomies();
        return (tax.countries || []).map((c) => ({
          id: c.id,
          code: c.code,
          name: c.name,
          flagEmoji: c.flagEmoji || '🌍',
          contentCount: 0,
          isActive: true,
        }));
      }
    } catch {
      return [];
    }
  }

  async addCountry(country: Omit<AdminCountry, 'id'>): Promise<AdminCountry> {
    const res = (await staffCatalogApi.createCountry({
      code: country.code.toUpperCase(),
      name: country.name,
      flagEmoji: country.flagEmoji,
    })) as { id: string };
    return { ...country, id: res.id };
  }

  async deleteCountry(id: string): Promise<void> {
    await staffCatalogApi.deleteCountry(id);
  }

  async toggleCountryStatus(id: string): Promise<AdminCountry> {
    await staffCatalogApi.deactivateCountry(id);
    const countries = await this.getCountries();
    const found = countries.find((c) => c.id === id);
    if (!found) throw new Error('Country not found');
    return found;
  }

  // 6. DJs & Translators Roster (Live PostgreSQL dj_voice_artists)
  async getDJs(): Promise<AdminDJ[]> {
    try {
      try {
        const staffTax = await staffCatalogApi.listTaxonomies();
        return (staffTax.voiceArtists || []).map((d) => ({
          id: d.id,
          name: d.name,
          stageName: d.stageName,
          slug: d.slug,
          avatarUrl: d.avatarUrl || '/images/placeholders/movie_card_empty.svg',
          bio: d.bio || 'Approved Swahili translation voice artist.',
          tier: 'Standard',
          contractType: 'Standard',
          activeTitlesCount: 0,
          totalStreams: 0,
          status: d.isActive ? 'active' : 'inactive',
          colorHex: d.colorHex || '#D6A84F',
        }));
      } catch {
        const tax = await catalogApi.getTaxonomies();
        return (tax.voiceArtists || []).map((d) => ({
          id: d.id,
          name: d.stageName,
          stageName: d.stageName,
          slug: d.slug,
          avatarUrl: d.avatarUrl || '/images/placeholders/movie_card_empty.svg',
          bio: 'Approved Swahili translation voice artist.',
          tier: 'Standard',
          contractType: 'Standard',
          activeTitlesCount: 0,
          totalStreams: 0,
          status: 'active',
          colorHex: '#D6A84F',
        }));
      }
    } catch {
      return [];
    }
  }

  async addDJ(dj: Omit<AdminDJ, 'id' | 'activeTitlesCount' | 'totalStreams'>): Promise<AdminDJ> {
    const res = (await staffCatalogApi.createDj({
      name: dj.name,
      stageName: dj.stageName || dj.name,
      slug: dj.slug || dj.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      avatarUrl: dj.avatarUrl,
      bio: dj.bio,
      colorHex: dj.colorHex,
    })) as { id: string };
    return {
      ...dj,
      id: res.id,
      activeTitlesCount: 0,
      totalStreams: 0,
    };
  }

  async updateDJ(id: string, updates: Partial<AdminDJ>): Promise<AdminDJ> {
    await staffCatalogApi.updateDj(id, {
      name: updates.name,
      stageName: updates.stageName,
      slug: updates.slug,
      avatarUrl: updates.avatarUrl,
      bio: updates.bio,
      colorHex: updates.colorHex,
    });
    const djs = await this.getDJs();
    return djs.find((d) => d.id === id) || (updates as AdminDJ);
  }

  async deleteDJ(id: string): Promise<void> {
    await staffCatalogApi.deleteDj(id);
  }

  async getDJRoyalties(): Promise<DJRoyaltyConfig[]> {
    return [];
  }

  // 7. Discovery (Read-Only from Published Catalog; manual curation pinning deferred beyond V1)
  async getFeaturedItems(): Promise<FeaturedItem[]> {
    try {
      const movies = await this.getMovies({ status: 'published' });
      return movies
        .filter((m) => m.isFeatured)
        .map((m, idx) => ({
          id: `feat-${m.id}`,
          contentId: m.id,
          contentType: 'movie',
          title: m.title,
          backdropUrl: m.backdropUrl,
          posterUrl: m.posterUrl,
          category: m.genres[0] || 'Featured',
          displayOrder: idx + 1,
          placement: 'billboard',
          isActive: true,
          startedAt: m.publishedAt,
        }));
    } catch {
      return [];
    }
  }

  async toggleFeaturedItem(id: string): Promise<FeaturedItem> {
    void id;
    throw new Error('Manual featured-rail pinning is deferred beyond V1 (migrations 0000-0013).');
  }

  async addFeaturedItem(item: Partial<FeaturedItem>): Promise<FeaturedItem> {
    void item;
    throw new Error('Manual featured-rail pinning is deferred beyond V1 (migrations 0000-0013).');
  }

  async removeFeaturedItem(id: string): Promise<void> {
    void id;
    throw new Error('Manual featured-rail pinning is deferred beyond V1 (migrations 0000-0013).');
  }

  async moveFeaturedItem(id: string, direction: 'up' | 'down'): Promise<FeaturedItem[]> {
    void id;
    void direction;
    throw new Error('Manual featured-rail ordering is deferred beyond V1 (migrations 0000-0013).');
  }

  async getTrendingItems(): Promise<TrendingItem[]> {
    try {
      const movies = await this.getMovies({ status: 'published' });
      return movies
        .filter((m) => m.isTrending)
        .map((m, idx) => ({
          id: `tr-${m.id}`,
          contentId: m.id,
          contentType: 'movie',
          title: m.title,
          posterUrl: m.posterUrl,
          rank: idx + 1,
          viewsVelocity: 0,
          isManuallyPromoted: true,
          category: m.genres[0] || 'Trending',
        }));
    } catch {
      return [];
    }
  }

  async toggleManualTrending(id: string): Promise<TrendingItem | null> {
    void id;
    throw new Error('Manual trending promotion is deferred beyond V1 (migrations 0000-0013).');
  }

  async pinTrendingToTop(id: string): Promise<TrendingItem | null> {
    void id;
    throw new Error('Manual trending pinning is deferred beyond V1 (migrations 0000-0013).');
  }

  async moveTrendingItem(id: string, direction: 'up' | 'down'): Promise<TrendingItem[]> {
    void id;
    void direction;
    throw new Error('Manual trending ordering is deferred beyond V1 (migrations 0000-0013).');
  }

  async removeTrendingItem(id: string): Promise<boolean> {
    void id;
    throw new Error('Manual trending editing is deferred beyond V1 (migrations 0000-0013).');
  }

  async addTrendingItem(item: Partial<TrendingItem>): Promise<TrendingItem | null> {
    void item;
    throw new Error('Manual trending editing is deferred beyond V1 (migrations 0000-0013).');
  }

  // Customer Dynamic Discovery Methods (Public Storefront)
  async getHeroBillboardMovies(): Promise<AdminMovie[]> {
    return this.getMovies({ status: 'published' });
  }

  async getCustomerNewReleases(): Promise<AdminMovie[]> {
    return this.getMovies({ status: 'published' });
  }

  async getCustomerTrendingMovies(): Promise<AdminMovie[]> {
    return this.getMovies({ status: 'published' });
  }

  async getCustomerPopularMovies(): Promise<AdminMovie[]> {
    return this.getMovies({ status: 'published' });
  }

  // 8. Live Customers Administration (GET /api/v1/admin/users)
  async getCustomers(filter?: {
    vipTier?: string;
    status?: string;
    query?: string;
  }): Promise<AdminCustomer[]> {
    try {
      const users = await adminApi.listUsers({
        role: 'customer',
        search: filter?.query,
        limit: 200,
      });
      let list = users.map(mapUserToAdminCustomer);

      if (filter?.status && filter.status !== 'all') {
        list = list.filter((c) => c.status === filter.status);
      }
      if (filter?.vipTier && filter.vipTier !== 'all') {
        const wantVip = filter.vipTier.toLowerCase().includes('vip');
        list = list.filter((c) => c.isVip === wantVip);
      }
      return list;
    } catch {
      return [];
    }
  }

  async getCustomerById(id: string): Promise<AdminCustomer | null> {
    const list = await this.getCustomers();
    return list.find((c) => c.id === id) || null;
  }

  async updateCustomerStatus(id: string, status: CustomerStatus): Promise<AdminCustomer> {
    const backendStatus = status === 'suspended' ? 'suspended' : 'active';
    await adminApi.updateUserStatus(id, backendStatus);
    const refreshed = await this.getCustomerById(id);
    if (!refreshed) throw new Error('Customer not found');
    return refreshed;
  }

  async extendCustomerPass(customerId: string, days: number): Promise<AdminCustomer> {
    void customerId;
    void days;
    throw new Error(
      'Manual pass extension is deferred in V1; entitlements are granted strictly via verified orders and fulfillments.',
    );
  }

  async revokeCustomerDevice(customerId: string, deviceId: string): Promise<AdminCustomer> {
    await adminApi.revokeUserDevice(customerId, deviceId);
    const refreshed = await this.getCustomerById(customerId);
    if (!refreshed) throw new Error('Customer not found');
    return refreshed;
  }

  // 9. Live Media Team Staff Administration (GET /api/v1/admin/users?role=media_team)
  async getMediaTeamStaff(): Promise<MediaTeamStaff[]> {
    try {
      const users = await adminApi.listUsers({ role: 'media_team', limit: 200 });
      return users.map((u) => {
        const caps = new Set(u.capabilities);
        return {
          id: u.id,
          name: u.email.split('@')[0] || u.email,
          email: u.email,
          role: 'media_team',
          status: u.status === 'active' ? 'active' : 'inactive',
          assignedContentCount: 0,
          isFullAccess:
            caps.has('CONTENT_CREATE') &&
            caps.has('CONTENT_EDIT') &&
            caps.has('CONTENT_UPLOAD') &&
            caps.has('CONTENT_PUBLISH'),
          canUpload: caps.has('CONTENT_UPLOAD'),
          canEditMetadata: caps.has('CONTENT_EDIT'),
          canPublish: caps.has('CONTENT_PUBLISH'),
          lastActive: new Date(u.updatedAt).toLocaleDateString(),
        };
      });
    } catch {
      return [];
    }
  }

  async addStaffMember(staff: Omit<MediaTeamStaff, 'id'>): Promise<MediaTeamStaff> {
    void staff;
    throw new Error(
      'Staff invitations are deferred in V1. Have the operator register an account, then promote their role to media_team via /api/v1/admin/users/:id/role.',
    );
  }

  async updateStaffMember(
    id: string,
    updates: Partial<MediaTeamStaff>,
  ): Promise<MediaTeamStaff> {
    const capMap: [keyof MediaTeamStaff, string][] = [
      ['canUpload', 'CONTENT_UPLOAD'],
      ['canEditMetadata', 'CONTENT_EDIT'],
      ['canPublish', 'CONTENT_PUBLISH'],
    ];

    for (const [field, cap] of capMap) {
      if (typeof updates[field] === 'boolean') {
        if (updates[field]) {
          await adminApi.grantCapability(id, cap);
        } else {
          await adminApi.revokeCapability(id, cap);
        }
      }
    }

    const list = await this.getMediaTeamStaff();
    const updated = list.find((s) => s.id === id);
    if (!updated) throw new Error('Staff member not found');
    return updated;
  }

  async toggleStaffStatus(id: string): Promise<MediaTeamStaff> {
    const list = await this.getMediaTeamStaff();
    const current = list.find((s) => s.id === id);
    if (!current) throw new Error('Staff member not found');
    const backendNext = current.status === 'active' ? 'suspended' : 'active';
    const uiNext: MediaTeamStaff['status'] = backendNext === 'active' ? 'active' : 'inactive';
    await adminApi.updateUserStatus(id, backendNext);
    const refreshed = await this.getMediaTeamStaff();
    return refreshed.find((s) => s.id === id) || { ...current, status: uiNext };
  }

  async deleteStaffMember(id: string): Promise<void> {
    await adminApi.updateUserStatus(id, 'deactivated');
  }

  // Live Audit Logs (PostgreSQL audit_events)
  async getMediaAuditLogs(): Promise<MediaAuditLog[]> {
    try {
      const res = await adminApi.getAuditEvents({ limit: 50 });
      return (res.items || []).map((e: AuditEventItem) => ({
        id: e.id,
        timestamp: new Date(e.createdAt).toLocaleString('en-US', {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }),
        operatorId: e.actorId || 'system',
        operatorName: e.actorId ? e.actorId.slice(0, 8) : 'System Process',
        action: 'STATUS_CHANGE',
        actionLabel: e.action,
        contentId: e.resourceId || 'system',
        contentTitle: `${e.resourceType}: ${e.action}`,
        contentType: 'movie',
        details: e.metadata
          ? JSON.stringify(e.metadata)
          : `Operation performed from ${e.ipAddress || 'internal'}`,
      }));
    } catch {
      return [];
    }
  }

  // 10. Pricing & Subscriptions (Live access_plans, plan_versions, offers)
  async getSubscriptionPlans(): Promise<SubscriptionPlanConfig[]> {
    try {
      const [plans, versions, offers] = await Promise.all([
        adminApi.listAccessPlans().catch(() => [] as AccessPlanRecord[]),
        adminApi.listPlanVersions().catch(() => []),
        adminApi.listOffers().catch(() => [] as OfferRecord[]),
      ]);

      return offers
        .filter((o) => o.targetKind === 'CATALOG')
        .map((offer) => {
          const pv = versions.find((v) => v.id === offer.planVersionId);
          const plan = pv ? plans.find((p) => p.id === pv.accessPlanId) : undefined;
          const durationDays =
            pv?.durationUnit === 'HOUR'
              ? Math.max(1, Math.round((pv.durationValue || 24) / 24))
              : pv?.durationValue || 30;
          return {
            id: offer.id,
            name: offer.name || plan?.name || offer.code,
            badge: offer.catalogPolicyType || 'CATALOG',
            durationDays,
            durationLabel: pv
              ? `${pv.durationValue} ${pv.durationUnit === 'HOUR' ? 'Hours' : 'Days'}`
              : `${durationDays} Days`,
            priceTsh: offer.priceTzs,
            isPopular: offer.catalogPolicyType === 'ALL_CATALOG' && durationDays >= 30,
            isBestValue: offer.catalogPolicyType === 'ALL_CATALOG' && durationDays >= 30,
            features: [
              pv?.downloadLimit !== undefined
                ? `Up to ${pv.downloadLimit} Offline MP4 Downloads`
                : 'Offline Mobile MP4 Downloads',
              pv?.deviceLimit !== undefined
                ? `Up to ${pv.deviceLimit} Registered Devices`
                : 'Standard Device Access',
              'One-time Mobile Money Pass (No Auto-Renewal)',
            ],
            status: offer.status === 'active' ? 'active' : 'inactive',
          };
        });
    } catch {
      return [];
    }
  }

  async getSubscriptionPasses(): Promise<SubscriptionPlanConfig[]> {
    return this.getSubscriptionPlans();
  }

  async updateSubscriptionPassPrice(
    id: string,
    newPriceTsh: number,
  ): Promise<SubscriptionPlanConfig> {
    void id;
    void newPriceTsh;
    throw new Error(
      'Offers are immutable once published. Create a new commercial offer version and transition the old offer status instead.',
    );
  }

  async getPPVRates(): Promise<PPVRateTier[]> {
    try {
      const [versions, offers] = await Promise.all([
        adminApi.listPlanVersions().catch(() => []),
        adminApi.listOffers().catch(() => [] as OfferRecord[]),
      ]);

      return offers
        .filter((o) => o.targetKind !== 'CATALOG')
        .map((offer) => {
          const pv = versions.find((v) => v.id === offer.planVersionId);
          const hours =
            pv?.durationUnit === 'DAY' ? (pv.durationValue || 1) * 24 : pv?.durationValue || 48;
          const idPrefix = offer.targetKind === 'MOVIE' ? 'ppv-movie-' : 'ppv-series-';
          return {
            id: `${idPrefix}${offer.id}`,
            categoryName: `${offer.targetKind}: ${offer.name}`,
            streamPriceTsh: 0,
            downloadPriceTsh: offer.priceTzs,
            accessDurationHours: hours,
            description: `Offer ${offer.code} (${offer.status.toUpperCase()})`,
            status: offer.status === 'active' ? 'active' : 'inactive',
          };
        });
    } catch {
      return [];
    }
  }

  async updatePPVRate(
    id: string,
    streamPriceTsh: number,
    downloadPriceTsh: number,
  ): Promise<PPVRateTier> {
    void id;
    void streamPriceTsh;
    void downloadPriceTsh;
    throw new Error(
      'Commercial offer prices are immutable once created. Create a new offer via Admin Commercial Offers instead.',
    );
  }

  // 11. Live Sales & Audience Analytics (Derived strictly from PostgreSQL — Decision B2)
  async getMonthlySales(): Promise<MonthSalesData[]> {
    try {
      const summary = await this.getAnalyticsSummaryCached();
      return summary.commerce.monthlyRevenue.map((m, idx) => ({
        monthId: m.month,
        monthLabel: m.month,
        isCurrent: idx === 0,
        totalIncomeTsh: m.revenueTzs,
        growthPercentVsLastMonth: 0,
        vipPassesIncomeTsh: 0,
        vipPassesPercent: 0,
        moviesIncomeTsh: 0,
        moviesPercent: 0,
        seriesIncomeTsh: 0,
        seriesPercent: 0,
        totalOrders: m.paidOrders,
        weeks: [],
      }));
    } catch {
      return [];
    }
  }

  async getSalesTrends(): Promise<SalesTrend[]> {
    try {
      const summary = await this.getAnalyticsSummaryCached();
      return summary.commerce.monthlyRevenue.map((m) => ({
        period: m.month,
        revenueTsh: m.revenueTzs,
        ordersCount: m.paidOrders,
        subscriptionRevenueTsh: 0,
        ppvRevenueTsh: m.revenueTzs,
      }));
    } catch {
      return [];
    }
  }

  async getContentPerformances(): Promise<ContentPerformance[]> {
    return [];
  }

  async getAudienceAnalytics(): Promise<AudienceAnalytics> {
    try {
      const summary = await this.getAnalyticsSummaryCached();
      const totalDevices = Math.max(1, summary.devices.totalDevices);
      const countBy = (key: string) =>
        summary.devices.byType
          .filter((d) => d.deviceType.toLowerCase().includes(key))
          .reduce((s, d) => s + d.count, 0);

      const mobileCount = countBy('mobile') + countBy('phone');
      const tabletCount = countBy('tablet');
      const tvCount = countBy('tv');
      const desktopCount = Math.max(0, summary.devices.totalDevices - mobileCount - tabletCount - tvCount);

      return {
        totalRegistered: summary.users.customers,
        activeSubscribers: summary.commerce.activeCatalogGrants,
        dailyActiveUsers: summary.users.activeCustomers,
        monthlyActiveUsers: summary.users.activeCustomers,
        churnRatePercent: 0,
        retentionRatePercent:
          summary.users.customers > 0
            ? Math.round((summary.users.activeCustomers / summary.users.customers) * 100)
            : 0,
        averageRevenuePerUserTsh:
          summary.users.customers > 0
            ? Math.round(summary.commerce.grossRevenueTzs / summary.users.customers)
            : 0,
        deviceBreakdown: {
          mobilePercent: summary.devices.totalDevices ? Math.round((mobileCount / totalDevices) * 100) : 0,
          tabletPercent: summary.devices.totalDevices ? Math.round((tabletCount / totalDevices) * 100) : 0,
          tvPercent: summary.devices.totalDevices ? Math.round((tvCount / totalDevices) * 100) : 0,
          desktopPercent: summary.devices.totalDevices ? Math.round((desktopCount / totalDevices) * 100) : 0,
        },
        growthTrend: summary.commerce.monthlyRevenue.map((m) => ({
          month: m.month,
          subscribers: summary.commerce.activeCatalogGrants,
          revenueTsh: m.revenueTzs,
        })),
      };
    } catch {
      return {
        totalRegistered: 0,
        activeSubscribers: 0,
        dailyActiveUsers: 0,
        monthlyActiveUsers: 0,
        churnRatePercent: 0,
        retentionRatePercent: 0,
        averageRevenuePerUserTsh: 0,
        deviceBreakdown: { mobilePercent: 0, tabletPercent: 0, tvPercent: 0, desktopPercent: 0 },
        growthTrend: [],
      };
    }
  }

  async getContentAnalytics(): Promise<ContentAnalytics> {
    return {
      topStreamedMovies: [],
      topDownloadedMovies: [],
      djListenershipShare: [],
    };
  }

  // 12. Settings & Policies (Live PostgreSQL publishingRequiresApproval)
  async getPlatformSettings(): Promise<AdminPlatformSettings> {
    const approvalRequired = await this.isPublishingApprovalRequired();
    return { ...this.platformSettings, publishingRequiresApproval: approvalRequired };
  }

  async updatePlatformSettings(
    settings: Partial<AdminPlatformSettings>,
  ): Promise<AdminPlatformSettings> {
    if (typeof settings.publishingRequiresApproval === 'boolean') {
      await staffCatalogApi.setPublishingRequiresApproval(settings.publishingRequiresApproval);
    }
    this.platformSettings = { ...this.platformSettings, ...settings };
    return this.getPlatformSettings();
  }

  async isPublishingApprovalRequired(): Promise<boolean> {
    try {
      const res = await staffCatalogApi.getPublishingRequiresApproval();
      this.platformSettings.publishingRequiresApproval = res.enabled;
      return res.enabled;
    } catch {
      return this.platformSettings.publishingRequiresApproval ?? true;
    }
  }

  async getSystemPolicies(): Promise<SystemPolicySettings> {
    const approvalRequired = await this.isPublishingApprovalRequired();
    return { ...this.systemPolicies, publishingRequiresApproval: approvalRequired };
  }

  async toggleSystemPolicy(key: keyof SystemPolicySettings): Promise<SystemPolicySettings> {
    if (key === 'publishingRequiresApproval') {
      const current = await this.isPublishingApprovalRequired();
      await staffCatalogApi.setPublishingRequiresApproval(!current);
      return this.getSystemPolicies();
    }
    throw new Error(`Policy toggle '${String(key)}' is managed via server environment config in V1.`);
  }

  async getMasterControls(): Promise<MasterPlatformControls> {
    return { ...this.masterControls };
  }

  async updateMasterControls(
    updates?: Partial<MasterPlatformControls>,
  ): Promise<MasterPlatformControls> {
    void updates;
    throw new Error(
      'Master platform infrastructure controls (DRM, Maintenance Mode, Paywall) are managed via production environment variables in V1.',
    );
  }

  async getGateways(): Promise<TelcoGateway[]> {
    try {
      const summary = await this.getAnalyticsSummaryCached();
      const totalVolume = summary.commerce.revenueByProvider.reduce(
        (sum, p) => sum + p.revenueTzs,
        0,
      );
      const colors = ['#E50914', '#003366', '#FF0000', '#FF8200'];
      return summary.commerce.revenueByProvider.map((p, idx) => ({
        id: `gw-${p.providerName.toLowerCase()}`,
        code: p.providerName.toUpperCase(),
        name: p.providerName,
        sharePercent: totalVolume > 0 ? Math.round((p.revenueTzs / totalVolume) * 100) : 0,
        volumeTsh: p.revenueTzs,
        status: 'online',
        statusText: `${p.attemptsCount} attempt(s)`,
        colorHex: colors[idx % colors.length]!,
      }));
    } catch {
      return [];
    }
  }

  async requestSettlement(amountTsh?: number): Promise<{
    success: boolean;
    message: string;
    remainingTsh: number;
  }> {
    void amountTsh;
    throw new Error(
      'Automated payout/settlement withdrawal requests are deferred in V1 (ADR-026 manual treasury settlement).',
    );
  }
}

export const adminRepository = new AdminRepository();
