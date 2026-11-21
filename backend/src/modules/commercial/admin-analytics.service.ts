import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";
import { DRIZZLE_DATABASE } from "../../infrastructure/database/database.tokens.js";
import type { ApplicationDatabase } from "../../infrastructure/database/database.module.js";

export interface AdminOrdersQuery {
  status?: "PENDING_PAYMENT" | "PAID" | "EXPIRED" | "CANCELLED";
  targetKind?: "MOVIE" | "SERIES" | "SEASON" | "EPISODE" | "CATALOG";
  customerId?: string;
  limit?: number;
}

export interface AdminOrderView {
  id: string;
  customerId: string;
  customerEmail: string;
  offerId: string;
  offerCode: string;
  offerName: string;
  planName: string;
  status: string;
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

const VALID_ORDER_STATUSES = new Set([
  "PENDING_PAYMENT",
  "PAID",
  "EXPIRED",
  "CANCELLED",
]);
const VALID_TARGET_KINDS = new Set([
  "MOVIE",
  "SERIES",
  "SEASON",
  "EPISODE",
  "CATALOG",
]);

@Injectable()
export class AdminAnalyticsService {
  constructor(
    @Inject(DRIZZLE_DATABASE)
    private readonly db: ApplicationDatabase,
  ) {}

  async listAdminOrders(query: AdminOrdersQuery = {}): Promise<AdminOrderView[]> {
    const conditions = [sql`TRUE`];

    if (query.status) {
      if (!VALID_ORDER_STATUSES.has(query.status)) {
        throw new BadRequestException(
          "status must be PENDING_PAYMENT, PAID, EXPIRED, or CANCELLED.",
        );
      }
      conditions.push(sql`o.status = ${query.status}::order_status`);
    }

    if (query.targetKind) {
      if (!VALID_TARGET_KINDS.has(query.targetKind)) {
        throw new BadRequestException(
          "targetKind must be MOVIE, SERIES, SEASON, EPISODE, or CATALOG.",
        );
      }
      conditions.push(sql`o.target_kind = ${query.targetKind}::commercial_target_kind`);
    }

    if (query.customerId) {
      conditions.push(sql`o.customer_id = ${query.customerId}::uuid`);
    }

    const limit = Math.min(Math.max(Number(query.limit ?? 100) || 100, 1), 200);
    const whereClause = sql.join(conditions, sql` AND `);

    const rowsRes = await this.db.execute<{
      id: string;
      customer_id: string;
      customer_email: string;
      offer_id: string;
      offer_code: string;
      offer_name: string;
      plan_name: string;
      status: string;
      target_kind: string;
      target_movie_content_id: string | null;
      target_series_content_id: string | null;
      target_season_id: string | null;
      target_episode_id: string | null;
      amount_tzs: number;
      duration_value: number;
      duration_unit: string;
      created_at: Date | string;
      updated_at: Date | string;
      pa_id: string | null;
      pa_status: string | null;
      pa_provider_name: string | null;
      pa_provider_reference: string | null;
      pa_amount_tzs: number | null;
      f_status: string | null;
      f_completed_at: Date | string | null;
    }>(sql`
      SELECT
        o.id,
        o.customer_id,
        u.email AS customer_email,
        o.offer_id,
        off.code AS offer_code,
        off.name AS offer_name,
        ap.name AS plan_name,
        o.status,
        o.target_kind,
        o.target_movie_content_id,
        o.target_series_content_id,
        o.target_season_id,
        o.target_episode_id,
        o.amount_tzs,
        o.duration_value,
        o.duration_unit,
        o.created_at,
        o.updated_at,
        pa.id AS pa_id,
        pa.status AS pa_status,
        pa.provider_name AS pa_provider_name,
        pa.provider_reference AS pa_provider_reference,
        pa.amount_tzs AS pa_amount_tzs,
        f.status AS f_status,
        f.completed_at AS f_completed_at
      FROM orders o
      INNER JOIN users u ON u.id = o.customer_id
      INNER JOIN offers off ON off.id = o.offer_id
      INNER JOIN plan_versions pv ON pv.id = o.plan_version_id
      INNER JOIN access_plans ap ON ap.id = pv.access_plan_id
      LEFT JOIN LATERAL (
        SELECT id, status, provider_name, provider_reference, amount_tzs
        FROM payment_attempts
        WHERE order_id = o.id
        ORDER BY attempt_number DESC, created_at DESC
        LIMIT 1
      ) pa ON TRUE
      LEFT JOIN fulfillments f ON f.order_id = o.id
      WHERE ${whereClause}
      ORDER BY o.created_at DESC, o.id DESC
      LIMIT ${limit}
    `);

    return (rowsRes.rows ?? []).map((row) => ({
      id: row.id,
      customerId: row.customer_id,
      customerEmail: row.customer_email,
      offerId: row.offer_id,
      offerCode: row.offer_code,
      offerName: row.offer_name,
      planName: row.plan_name,
      status: row.status,
      targetKind: row.target_kind,
      targetMovieContentId: row.target_movie_content_id,
      targetSeriesContentId: row.target_series_content_id,
      targetSeasonId: row.target_season_id,
      targetEpisodeId: row.target_episode_id,
      amountTzs: Number(row.amount_tzs),
      durationValue: Number(row.duration_value),
      durationUnit: row.duration_unit,
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
      paymentAttempt: row.pa_id
        ? {
            id: row.pa_id,
            status: row.pa_status ?? "PENDING",
            providerName: row.pa_provider_name ?? "unknown",
            providerReference: row.pa_provider_reference,
            amountTzs: Number(row.pa_amount_tzs ?? row.amount_tzs),
          }
        : null,
      fulfillment: row.f_status
        ? {
            status: row.f_status,
            completedAt: row.f_completed_at
              ? new Date(row.f_completed_at).toISOString()
              : null,
          }
        : null,
    }));
  }

  async getAnalyticsSummary(): Promise<AdminAnalyticsSummary> {
    const [
      usersRes,
      catalogRes,
      ordersRes,
      settlementsRes,
      activeGrantsRes,
      activeEntitlementsRes,
      byTargetRes,
      byProviderRes,
      monthlyRes,
      downloadsRes,
      devicesRes,
    ] = await Promise.all([
      this.db.execute<{
        total: number;
        customers: number;
        active_customers: number;
        media_team: number;
        admins: number;
      }>(sql`
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE role = 'customer')::int AS customers,
          COUNT(*) FILTER (WHERE role = 'customer' AND status = 'active')::int AS active_customers,
          COUNT(*) FILTER (WHERE role = 'media_team')::int AS media_team,
          COUNT(*) FILTER (WHERE role = 'admin')::int AS admins
        FROM users
      `),
      this.db.execute<{
        total_movies: number;
        published_movies: number;
        total_series: number;
        published_series: number;
        draft_count: number;
        pending_review_count: number;
      }>(sql`
        SELECT
          COUNT(*) FILTER (WHERE content_type = 'movie')::int AS total_movies,
          COUNT(*) FILTER (WHERE content_type = 'movie' AND status = 'published')::int AS published_movies,
          COUNT(*) FILTER (WHERE content_type = 'series')::int AS total_series,
          COUNT(*) FILTER (WHERE content_type = 'series' AND status = 'published')::int AS published_series,
          COUNT(*) FILTER (WHERE status = 'draft')::int AS draft_count,
          COUNT(*) FILTER (WHERE status = 'pending_review')::int AS pending_review_count
        FROM content
      `),
      this.db.execute<{
        total_orders: number;
        paid_orders: number;
        pending_orders: number;
        cancelled_or_expired: number;
        gross_revenue_tzs: number;
      }>(sql`
        SELECT
          COUNT(*)::int AS total_orders,
          COUNT(*) FILTER (WHERE status = 'PAID')::int AS paid_orders,
          COUNT(*) FILTER (WHERE status = 'PENDING_PAYMENT')::int AS pending_orders,
          COUNT(*) FILTER (WHERE status IN ('CANCELLED', 'EXPIRED'))::int AS cancelled_or_expired,
          COALESCE(SUM(amount_tzs) FILTER (WHERE status = 'PAID'), 0)::bigint AS gross_revenue_tzs
        FROM orders
      `),
      this.db.execute<{ settled_revenue_tzs: number }>(sql`
        SELECT COALESCE(SUM(amount_tzs), 0)::bigint AS settled_revenue_tzs
        FROM settlements
      `),
      this.db.execute<{ active_grants: number }>(sql`
        SELECT COUNT(*)::int AS active_grants
        FROM catalog_grants cg
        INNER JOIN entitlements e ON e.id = cg.entitlement_id
        WHERE e.status = 'ACTIVE'
          AND cg.valid_from <= transaction_timestamp()
          AND cg.valid_until > transaction_timestamp()
          AND NOT EXISTS (
            SELECT 1 FROM catalog_grant_revocations cgr
            WHERE cgr.order_id = cg.order_id
          )
      `),
      this.db.execute<{ active_entitlements: number }>(sql`
        SELECT COUNT(*)::int AS active_entitlements
        FROM entitlements
        WHERE status = 'ACTIVE'
          AND target_kind <> 'CATALOG'
          AND starts_at <= transaction_timestamp()
          AND expires_at > transaction_timestamp()
      `),
      this.db.execute<{
        target_kind: string;
        order_count: number;
        revenue_tzs: number;
      }>(sql`
        SELECT
          target_kind,
          COUNT(*)::int AS order_count,
          COALESCE(SUM(amount_tzs), 0)::bigint AS revenue_tzs
        FROM orders
        WHERE status = 'PAID'
        GROUP BY target_kind
        ORDER BY revenue_tzs DESC
      `),
      this.db.execute<{
        provider_name: string;
        attempts_count: number;
        revenue_tzs: number;
      }>(sql`
        SELECT
          provider_name,
          COUNT(*)::int AS attempts_count,
          COALESCE(SUM(amount_tzs) FILTER (WHERE status = 'SUCCEEDED'), 0)::bigint AS revenue_tzs
        FROM payment_attempts
        GROUP BY provider_name
        ORDER BY revenue_tzs DESC
      `),
      this.db.execute<{
        month: string;
        paid_orders: number;
        revenue_tzs: number;
      }>(sql`
        SELECT
          TO_CHAR(date_trunc('month', created_at), 'YYYY-MM') AS month,
          COUNT(*)::int AS paid_orders,
          COALESCE(SUM(amount_tzs), 0)::bigint AS revenue_tzs
        FROM orders
        WHERE status = 'PAID'
        GROUP BY date_trunc('month', created_at)
        ORDER BY date_trunc('month', created_at) DESC
        LIMIT 12
      `),
      this.db.execute<{
        total_attempts: number;
        completed_downloads: number;
      }>(sql`
        SELECT
          COUNT(*)::int AS total_attempts,
          COUNT(*) FILTER (WHERE status = 'COMPLETED')::int AS completed_downloads
        FROM download_attempts
      `),
      this.db.execute<{
        device_type: string;
        count: number;
      }>(sql`
        SELECT device_type, COUNT(*)::int AS count
        FROM devices
        GROUP BY device_type
        ORDER BY count DESC
      `),
    ]);

    const u = usersRes.rows?.[0];
    const c = catalogRes.rows?.[0];
    const o = ordersRes.rows?.[0];
    const s = settlementsRes.rows?.[0];
    const g = activeGrantsRes.rows?.[0];
    const e = activeEntitlementsRes.rows?.[0];
    const d = downloadsRes.rows?.[0];
    const devRows = devicesRes.rows ?? [];

    return {
      users: {
        total: Number(u?.total ?? 0),
        customers: Number(u?.customers ?? 0),
        activeCustomers: Number(u?.active_customers ?? 0),
        mediaTeam: Number(u?.media_team ?? 0),
        admins: Number(u?.admins ?? 0),
      },
      catalog: {
        totalMovies: Number(c?.total_movies ?? 0),
        publishedMovies: Number(c?.published_movies ?? 0),
        totalSeries: Number(c?.total_series ?? 0),
        publishedSeries: Number(c?.published_series ?? 0),
        draftCount: Number(c?.draft_count ?? 0),
        pendingReviewCount: Number(c?.pending_review_count ?? 0),
      },
      commerce: {
        totalOrders: Number(o?.total_orders ?? 0),
        paidOrders: Number(o?.paid_orders ?? 0),
        pendingOrders: Number(o?.pending_orders ?? 0),
        cancelledOrExpiredOrders: Number(o?.cancelled_or_expired ?? 0),
        grossRevenueTzs: Number(o?.gross_revenue_tzs ?? 0),
        settledRevenueTzs: Number(s?.settled_revenue_tzs ?? 0),
        activeCatalogGrants: Number(g?.active_grants ?? 0),
        activeExactEntitlements: Number(e?.active_entitlements ?? 0),
        revenueByTargetKind: (byTargetRes.rows ?? []).map((r) => ({
          targetKind: r.target_kind,
          orderCount: Number(r.order_count),
          revenueTzs: Number(r.revenue_tzs),
        })),
        revenueByProvider: (byProviderRes.rows ?? []).map((r) => ({
          providerName: r.provider_name,
          attemptsCount: Number(r.attempts_count),
          revenueTzs: Number(r.revenue_tzs),
        })),
        monthlyRevenue: (monthlyRes.rows ?? []).map((r) => ({
          month: r.month,
          paidOrders: Number(r.paid_orders),
          revenueTzs: Number(r.revenue_tzs),
        })),
      },
      downloads: {
        totalAttempts: Number(d?.total_attempts ?? 0),
        completedDownloads: Number(d?.completed_downloads ?? 0),
      },
      devices: {
        totalDevices: devRows.reduce((sum, r) => sum + Number(r.count), 0),
        byType: devRows.map((r) => ({
          deviceType: r.device_type,
          count: Number(r.count),
        })),
      },
    };
  }
}
