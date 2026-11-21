import { Inject, Injectable } from "@nestjs/common";
import { and, desc, eq, inArray, or, sql } from "drizzle-orm";
import { DRIZZLE_DATABASE } from "../../infrastructure/database/database.tokens.js";
import type { ApplicationDatabase } from "../../infrastructure/database/database.module.js";
import {
  catalogGrantRevocationsTable,
  catalogGrantsTable,
  commercialPolicySnapshotContentsTable,
  commercialPolicySnapshotsTable,
  entitlementsTable,
  ordersTable,
} from "../../infrastructure/database/schemas/commercial.schema.js";
import { contentTable } from "../../infrastructure/database/schemas/content.schema.js";
import { seasonsTable } from "../../infrastructure/database/schemas/seasons.schema.js";
import { episodesTable } from "../../infrastructure/database/schemas/episodes.schema.js";
import { usersTable } from "../../infrastructure/database/schemas/users.schema.js";

export interface AccessTargetQuery {
  contentId?: string;
  seasonId?: string;
  episodeId?: string;
}

export type PolicyTierCode =
  | "EXACT_TARGET"
  | "INHERITED_PARENT"
  | "INHERITED_GRANDPARENT"
  | "CATALOG_CONTENT_SET"
  | "CATALOG_CATEGORY_SET"
  | "CATALOG_ALL_CATALOG";

export interface AccessDecision {
  granted: boolean;
  reason?: string;
  grantType?: "EXACT_ENTITLEMENT" | "CATALOG_GRANT";
  targetKind?: string;
  entitlementId?: string;
  orderId?: string;
  policyType?: string;
  expiresAt?: Date;
  tier?: 1 | 2 | 3 | 4 | 5 | 6;
  tierCode?: PolicyTierCode;
}

export interface CustomerLibraryItem {
  id: string;
  targetKind: "MOVIE" | "SERIES" | "SEASON" | "EPISODE" | "CATALOG";
  targetMovieContentId: string | null;
  targetSeriesContentId: string | null;
  targetSeasonId: string | null;
  targetEpisodeId: string | null;
  status: "ACTIVE" | "EXPIRED" | "REVOKED";
  startsAt: Date;
  expiresAt: Date;
}

export interface CustomerCatalogGrantItem {
  id: string;
  orderId: string;
  validFrom: Date;
  validUntil: Date;
  policyType: string;
  status: "ACTIVE" | "SCHEDULED" | "EXPIRED" | "REVOKED";
  revocationReason?: string | null;
}

export interface CustomerLibraryResponse {
  customerId: string;
  exactEntitlements: CustomerLibraryItem[];
  catalogGrants: CustomerCatalogGrantItem[];
  hasActiveCatalogAccess: boolean;
}

@Injectable()
export class CommercialAccessService {
  constructor(
    @Inject(DRIZZLE_DATABASE)
    private readonly db: ApplicationDatabase,
  ) {}

  /**
   * Evaluates authoritative access decision for a customer to a specified media content.
   * Single-point policy evaluation engine implementing:
   * - Fail-closed security on invalid customer or content
   * - Exact-target active entitlement evaluation
   * - Scope-aware series hierarchy inheritance (SERIES -> SEASON -> EPISODE)
   * - Per-snapshot CATALOG grant evaluation (ALL_CATALOG, CATEGORY_SET, CONTENT_SET)
   * - Revocation enforcement and non-reactivation
   * - Future-scheduled and expired grant boundary checks
   */
  async canAccess(customerId: string, target: AccessTargetQuery): Promise<AccessDecision> {
    if (!customerId) {
      return { granted: false, reason: "INVALID_CUSTOMER" };
    }

    return await this.db.transaction(async (tx) => {
      // 1. Verify customer status: fail-closed if non-active or suspended
      const [customer] = await tx
        .select({ id: usersTable.id, status: usersTable.status })
        .from(usersTable)
        .where(eq(usersTable.id, customerId))
        .limit(1);

      if (!customer || customer.status !== "active") {
        return { granted: false, reason: "CUSTOMER_NOT_ACTIVE" };
      }

      // 2. Resolve content hierarchy and candidate target identifiers
      let requestedKind: "MOVIE" | "SERIES" | "SEASON" | "EPISODE";
      let targetMovieContentId: string | null = null;
      let targetSeriesContentId: string | null = null;
      let targetSeasonId: string | null = target.seasonId ?? null;
      const targetEpisodeId: string | null = target.episodeId ?? null;
      let rootContentId: string | null = target.contentId ?? null;

      if (targetEpisodeId) {
        requestedKind = "EPISODE";
        const [episode] = await tx
          .select({
            id: episodesTable.id,
            seasonId: episodesTable.seasonId,
          })
          .from(episodesTable)
          .where(eq(episodesTable.id, targetEpisodeId))
          .limit(1);

        if (!episode) {
          return { granted: false, reason: "EPISODE_NOT_FOUND" };
        }

        if (target.seasonId && target.seasonId !== episode.seasonId) {
          return { granted: false, reason: "TARGET_HIERARCHY_MISMATCH" };
        }

        targetSeasonId = episode.seasonId;
        const [season] = await tx
          .select({
            id: seasonsTable.id,
            seriesId: seasonsTable.seriesId,
          })
          .from(seasonsTable)
          .where(eq(seasonsTable.id, episode.seasonId))
          .limit(1);

        if (!season) {
          return { granted: false, reason: "SEASON_NOT_FOUND" };
        }

        if (target.contentId && target.contentId !== season.seriesId) {
          return { granted: false, reason: "TARGET_HIERARCHY_MISMATCH" };
        }

        targetSeriesContentId = season.seriesId;
        rootContentId = season.seriesId;
      } else if (targetSeasonId) {
        requestedKind = "SEASON";
        const [season] = await tx
          .select({
            id: seasonsTable.id,
            seriesId: seasonsTable.seriesId,
          })
          .from(seasonsTable)
          .where(eq(seasonsTable.id, targetSeasonId))
          .limit(1);

        if (!season) {
          return { granted: false, reason: "SEASON_NOT_FOUND" };
        }

        if (target.contentId && target.contentId !== season.seriesId) {
          return { granted: false, reason: "TARGET_HIERARCHY_MISMATCH" };
        }

        targetSeriesContentId = season.seriesId;
        rootContentId = season.seriesId;
      } else if (rootContentId) {
        const [content] = await tx
          .select({
            id: contentTable.id,
            contentType: contentTable.contentType,
          })
          .from(contentTable)
          .where(eq(contentTable.id, rootContentId))
          .limit(1);

        if (!content) {
          return { granted: false, reason: "CONTENT_NOT_FOUND" };
        }

        if (content.contentType === "movie") {
          requestedKind = "MOVIE";
          targetMovieContentId = content.id;
        } else {
          requestedKind = "SERIES";
          targetSeriesContentId = content.id;
        }
      } else {
        return { granted: false, reason: "MISSING_TARGET_PARAMETER" };
      }

      // 3. Exact & inherited hierarchy entitlements scoped to this target hierarchy
      const targetMatchPredicates = [];
      if (targetMovieContentId) {
        targetMatchPredicates.push(
          and(
            eq(entitlementsTable.targetKind, "MOVIE"),
            eq(entitlementsTable.targetMovieContentId, targetMovieContentId),
          ),
        );
      }
      if (targetSeriesContentId) {
        targetMatchPredicates.push(
          and(
            eq(entitlementsTable.targetKind, "SERIES"),
            eq(entitlementsTable.targetSeriesContentId, targetSeriesContentId),
          ),
        );
      }
      if (targetSeasonId) {
        targetMatchPredicates.push(
          and(
            eq(entitlementsTable.targetKind, "SEASON"),
            eq(entitlementsTable.targetSeasonId, targetSeasonId),
          ),
        );
      }
      if (targetEpisodeId) {
        targetMatchPredicates.push(
          and(
            eq(entitlementsTable.targetKind, "EPISODE"),
            eq(entitlementsTable.targetEpisodeId, targetEpisodeId),
          ),
        );
      }

      const matchingEntitlements =
        targetMatchPredicates.length > 0
          ? await tx
              .select()
              .from(entitlementsTable)
              .where(
                and(
                  eq(entitlementsTable.customerId, customerId),
                  sql`${entitlementsTable.status} <> 'REVOKED'`,
                  sql`${entitlementsTable.startsAt} <= transaction_timestamp()`,
                  sql`${entitlementsTable.expiresAt} > transaction_timestamp()`,
                  or(...targetMatchPredicates),
                ),
              )
          : [];

      if (matchingEntitlements.length > 0) {
        const rankedEntitlements = matchingEntitlements
          .map((ent) => {
            const { tier, tierCode } = this.classifyHierarchyTier(
              requestedKind,
              ent.targetKind,
            );
            return {
              ent,
              tier,
              tierCode,
              expiresAt: new Date(ent.expiresAt),
            };
          })
          .sort((a, b) => {
            if (a.tier !== b.tier) return a.tier - b.tier;
            const expDiff = b.expiresAt.getTime() - a.expiresAt.getTime();
            if (expDiff !== 0) return expDiff;
            return a.ent.id.localeCompare(b.ent.id);
          });

        const winner = rankedEntitlements[0]!;
        return {
          granted: true,
          grantType: "EXACT_ENTITLEMENT",
          targetKind: winner.ent.targetKind,
          entitlementId: winner.ent.id,
          expiresAt: winner.expiresAt,
          tier: winner.tier,
          tierCode: winner.tierCode,
        };
      }

      // 4. Multi-Tier Catalog Grants Evaluation
      const [anchor] = await tx
        .select({
          id: entitlementsTable.id,
          status: entitlementsTable.status,
        })
        .from(entitlementsTable)
        .where(
          and(
            eq(entitlementsTable.customerId, customerId),
            eq(entitlementsTable.targetKind, "CATALOG"),
          ),
        )
        .limit(1);

      if (!anchor || anchor.status === "REVOKED") {
        return { granted: false, reason: "NO_ACTIVE_ENTITLEMENT" };
      }

      // Single indexed query for active, unrevoked, snapshot-covering catalog grants
      const coveredCatalogGrants = await tx
        .select({
          id: catalogGrantsTable.id,
          orderId: catalogGrantsTable.orderId,
          validFrom: catalogGrantsTable.validFrom,
          validUntil: catalogGrantsTable.validUntil,
          policyType: commercialPolicySnapshotsTable.policyType,
        })
        .from(catalogGrantsTable)
        .innerJoin(ordersTable, eq(ordersTable.id, catalogGrantsTable.orderId))
        .innerJoin(
          commercialPolicySnapshotsTable,
          eq(commercialPolicySnapshotsTable.id, ordersTable.catalogPolicySnapshotId),
        )
        .where(
          and(
            eq(catalogGrantsTable.entitlementId, anchor.id),
            sql`${catalogGrantsTable.validFrom} <= transaction_timestamp()`,
            sql`${catalogGrantsTable.validUntil} > transaction_timestamp()`,
            sql`NOT EXISTS (
              SELECT 1 FROM ${catalogGrantRevocationsTable} cgr
              WHERE cgr.order_id = ${catalogGrantsTable.orderId}
            )`,
            rootContentId
              ? sql`(
                  ${commercialPolicySnapshotsTable.policyType} = 'ALL_CATALOG'
                  OR (
                    ${commercialPolicySnapshotsTable.policyType} IN ('CONTENT_SET', 'CATEGORY_SET')
                    AND EXISTS (
                      SELECT 1 FROM ${commercialPolicySnapshotContentsTable} cpsc
                      WHERE cpsc.snapshot_id = ${commercialPolicySnapshotsTable.id}
                        AND cpsc.content_id = ${rootContentId}::uuid
                    )
                  )
                )`
              : eq(commercialPolicySnapshotsTable.policyType, "ALL_CATALOG"),
          ),
        );

      if (coveredCatalogGrants.length === 0) {
        return { granted: false, reason: "NO_ACTIVE_ENTITLEMENT" };
      }

      const rankedCatalogGrants = coveredCatalogGrants
        .map((grant) => {
          const { tier, tierCode } = this.classifyCatalogPolicyTier(grant.policyType);
          return {
            grant,
            tier,
            tierCode,
            validFrom: new Date(grant.validFrom),
            validUntil: new Date(grant.validUntil),
          };
        })
        .sort((a, b) => {
          if (a.tier !== b.tier) return a.tier - b.tier;
          const expDiff = b.validUntil.getTime() - a.validUntil.getTime();
          if (expDiff !== 0) return expDiff;
          const actDiff = b.validFrom.getTime() - a.validFrom.getTime();
          if (actDiff !== 0) return actDiff;
          return a.grant.id.localeCompare(b.grant.id);
        });

      const winningCatalogGrant = rankedCatalogGrants[0]!;
      return {
        granted: true,
        grantType: "CATALOG_GRANT",
        policyType: winningCatalogGrant.grant.policyType,
        orderId: winningCatalogGrant.grant.orderId,
        entitlementId: anchor.id,
        expiresAt: winningCatalogGrant.validUntil,
        tier: winningCatalogGrant.tier,
        tierCode: winningCatalogGrant.tierCode,
      };
    });
  }

  private classifyHierarchyTier(
    requestedKind: "MOVIE" | "SERIES" | "SEASON" | "EPISODE",
    grantKind: string,
  ): { tier: 1 | 2 | 3; tierCode: PolicyTierCode } {
    if (requestedKind === grantKind) {
      return { tier: 1, tierCode: "EXACT_TARGET" };
    }
    if (
      (requestedKind === "EPISODE" && grantKind === "SEASON") ||
      (requestedKind === "SEASON" && grantKind === "SERIES")
    ) {
      return { tier: 2, tierCode: "INHERITED_PARENT" };
    }
    return { tier: 3, tierCode: "INHERITED_GRANDPARENT" };
  }

  private classifyCatalogPolicyTier(
    policyType: string,
  ): { tier: 4 | 5 | 6; tierCode: PolicyTierCode } {
    if (policyType === "CONTENT_SET") {
      return { tier: 4, tierCode: "CATALOG_CONTENT_SET" };
    }
    if (policyType === "CATEGORY_SET") {
      return { tier: 5, tierCode: "CATALOG_CATEGORY_SET" };
    }
    return { tier: 6, tierCode: "CATALOG_ALL_CATALOG" };
  }

  /**
   * Retrieves full customer-owned commercial access library.
   * Enforces customer ownership boundary and distinguishes active, scheduled, expired, and revoked grants.
   */
  async getCustomerLibrary(customerId: string): Promise<CustomerLibraryResponse> {
    const now = new Date();

    // 1. Direct content entitlements
    const entitlements = await this.db
      .select()
      .from(entitlementsTable)
      .where(
        and(
          eq(entitlementsTable.customerId, customerId),
          sql`${entitlementsTable.targetKind} <> 'CATALOG'`,
        ),
      )
      .orderBy(desc(entitlementsTable.createdAt));

    const exactEntitlements: CustomerLibraryItem[] = entitlements.map((ent) => {
      let derivedStatus: "ACTIVE" | "EXPIRED" | "REVOKED" = "ACTIVE";
      if (ent.status === "REVOKED") {
        derivedStatus = "REVOKED";
      } else if (new Date(ent.expiresAt).getTime() <= now.getTime()) {
        derivedStatus = "EXPIRED";
      }

      return {
        id: ent.id,
        targetKind: ent.targetKind as CustomerLibraryItem["targetKind"],
        targetMovieContentId: ent.targetMovieContentId,
        targetSeriesContentId: ent.targetSeriesContentId,
        targetSeasonId: ent.targetSeasonId,
        targetEpisodeId: ent.targetEpisodeId,
        status: derivedStatus,
        startsAt: new Date(ent.startsAt),
        expiresAt: new Date(ent.expiresAt),
      };
    });

    // 2. Catalog grants
    const [anchor] = await this.db
      .select()
      .from(entitlementsTable)
      .where(
        and(
          eq(entitlementsTable.customerId, customerId),
          eq(entitlementsTable.targetKind, "CATALOG"),
        ),
      )
      .limit(1);

    const catalogGrants: CustomerCatalogGrantItem[] = [];
    let hasActiveCatalogAccess = false;

    if (anchor) {
      const grants = await this.db
        .select()
        .from(catalogGrantsTable)
        .where(eq(catalogGrantsTable.entitlementId, anchor.id))
        .orderBy(desc(catalogGrantsTable.validUntil));

      const grantOrderIds = grants.map((g) => g.orderId);
      const revocations = grantOrderIds.length > 0
        ? await this.db
            .select()
            .from(catalogGrantRevocationsTable)
            .where(inArray(catalogGrantRevocationsTable.orderId, grantOrderIds))
        : [];
      const revocationMap = new Map(revocations.map((r) => [r.orderId, r]));

      const orders = grantOrderIds.length > 0
        ? await this.db
            .select({
              id: ordersTable.id,
              catalogPolicySnapshotId: ordersTable.catalogPolicySnapshotId,
            })
            .from(ordersTable)
            .where(inArray(ordersTable.id, grantOrderIds))
        : [];
      const orderMap = new Map(orders.map((o) => [o.id, o]));

      const snapshotIds = orders.map((o) => o.catalogPolicySnapshotId).filter((id): id is string => Boolean(id));
      const snapshots = snapshotIds.length > 0
        ? await this.db
            .select()
            .from(commercialPolicySnapshotsTable)
            .where(inArray(commercialPolicySnapshotsTable.id, snapshotIds))
        : [];
      const snapshotMap = new Map(snapshots.map((s) => [s.id, s]));

      for (const grant of grants) {
        const order = orderMap.get(grant.orderId);
        const snapshot = order?.catalogPolicySnapshotId ? snapshotMap.get(order.catalogPolicySnapshotId) : null;
        const policyType = snapshot?.policyType ?? "ALL_CATALOG";

        const validFrom = new Date(grant.validFrom);
        const validUntil = new Date(grant.validUntil);
        const revocation = revocationMap.get(grant.orderId);

        let grantStatus: "ACTIVE" | "SCHEDULED" | "EXPIRED" | "REVOKED" = "ACTIVE";
        if (anchor.status === "REVOKED" || revocation) {
          grantStatus = "REVOKED";
        } else if (now.getTime() < validFrom.getTime()) {
          grantStatus = "SCHEDULED";
        } else if (now.getTime() >= validUntil.getTime()) {
          grantStatus = "EXPIRED";
        } else {
          hasActiveCatalogAccess = true;
        }

        catalogGrants.push({
          id: grant.id,
          orderId: grant.orderId,
          validFrom,
          validUntil,
          policyType,
          status: grantStatus,
          revocationReason: revocation?.revocationReason ?? null,
        });
      }
    }

    return {
      customerId,
      exactEntitlements,
      catalogGrants,
      hasActiveCatalogAccess,
    };
  }
}
