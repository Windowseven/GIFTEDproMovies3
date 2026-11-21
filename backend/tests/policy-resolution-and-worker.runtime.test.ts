import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import pg from "pg";
import { Test, type TestingModule } from "@nestjs/testing";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import fastifyCookie from "@fastify/cookie";
import { AppModule } from "../src/app.module.js";
import { configureHttpApplication } from "../src/http/configure-http-application.js";
import { ApiExceptionFilter } from "../src/http/api-exception.filter.js";
import { generateSecureToken, hashToken } from "../src/modules/identity/utils/token.utils.js";
import { CommercialAccessService } from "../src/modules/commercial/commercial-access.service.js";
import { FulfillmentWorker } from "../src/modules/commercial/workers/fulfillment.worker.js";
import { FulfillmentService } from "../src/modules/commercial/fulfillment.service.js";
import { OrderService } from "../src/modules/commercial/order.service.js";
import { MediaService } from "../src/modules/media/media.service.js";
import { computePalmPesaSignature } from "../src/modules/commercial/adapters/palmpesa-signature.validator.js";
import { DRIZZLE_DATABASE } from "../src/infrastructure/database/database.tokens.js";
import type { ApplicationDatabase } from "../src/infrastructure/database/database.module.js";

const DATABASE_URL =
  process.env.PHASE1_TEST_DATABASE_URL ??
  process.env.DATABASE_URL ??
  "postgresql://tester@127.0.0.1:5433/giftedpro_phase1_test";

async function makeSessionCookie(pool: pg.Pool, userId: string): Promise<string> {
  const rawToken = generateSecureToken();
  const hash = hashToken(rawToken);
  await pool.query(
    `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at, last_active_at)
     VALUES ($1, $2, $3, NOW() + INTERVAL '1 day', NOW(), NOW())`,
    [randomUUID(), userId, hash],
  );
  return `gifted_session=${rawToken}`;
}

test("Policy Resolution, Multi-Tier Precedence, Fulfillment Worker & License Integrity Suite", async (t) => {
  const pool = new pg.Pool({ connectionString: DATABASE_URL, max: 20 });

  const adminId = randomUUID();
  const customerId = randomUUID();
  const customerOverlapId = randomUUID();
  const customerRenewId = randomUUID();
  const customerWorkerId = randomUUID();
  const customerLicenseId = randomUUID();

  await pool.query(
    `INSERT INTO users (id, email, password_hash, role, status, email_verified_at)
     VALUES ($1, $2, 'hash', 'admin', 'active', NOW()),
            ($3, $4, 'hash', 'customer', 'active', NOW()),
            ($5, $6, 'hash', 'customer', 'active', NOW()),
            ($7, $8, 'hash', 'customer', 'active', NOW()),
            ($9, $10, 'hash', 'customer', 'active', NOW()),
            ($11, $12, 'hash', 'customer', 'active', NOW())`,
    [
      adminId,
      `admin-prw-${adminId.slice(0, 8)}@giftedpro.test`,
      customerId,
      `cust-prw-${customerId.slice(0, 8)}@giftedpro.test`,
      customerOverlapId,
      `cust-ovl-${customerOverlapId.slice(0, 8)}@giftedpro.test`,
      customerRenewId,
      `cust-ren-${customerRenewId.slice(0, 8)}@giftedpro.test`,
      customerWorkerId,
      `cust-wrk-${customerWorkerId.slice(0, 8)}@giftedpro.test`,
      customerLicenseId,
      `cust-lic-${customerLicenseId.slice(0, 8)}@giftedpro.test`,
    ],
  );

  // Content hierarchy fixtures
  const movieDramaId = randomUUID();
  const movieSciFiId = randomUUID();
  const movieAddedLaterId = randomUUID();
  const seriesAId = randomUUID();
  const seriesBId = randomUUID();
  const seasonA1Id = randomUUID();
  const seasonA2Id = randomUUID();
  const seasonB1Id = randomUUID();
  const epA11Id = randomUUID();
  const epA12Id = randomUUID();
  const epA21Id = randomUUID();
  const epB11Id = randomUUID();

  const catDramaId = randomUUID();
  const catSciFiId = randomUUID();

  await pool.query(
    `INSERT INTO categories (id, name, slug, is_active)
     VALUES ($1, 'Drama PRW', 'drama-prw', true),
            ($2, 'SciFi PRW', 'scifi-prw', true)`,
    [catDramaId, catSciFiId],
  );

  await pool.query(
    `INSERT INTO content (id, code_id, content_type, title, slug, status, created_by, published_at)
     VALUES ($1, $2, 'movie', 'Drama Movie', $3, 'published', $11, NOW()),
            ($4, $5, 'movie', 'SciFi Movie', $6, 'published', $11, NOW()),
            ($7, $8, 'movie', 'Added Later Movie', $9, 'published', $11, NOW()),
            ($10, $12, 'series', 'Series A', $13, 'published', $11, NOW()),
            ($14, $15, 'series', 'Series B', $16, 'published', $11, NOW())`,
    [
      movieDramaId,
      `md-${movieDramaId.slice(0, 8)}`,
      `md-${movieDramaId.slice(0, 8)}`,
      movieSciFiId,
      `ms-${movieSciFiId.slice(0, 8)}`,
      `ms-${movieSciFiId.slice(0, 8)}`,
      movieAddedLaterId,
      `ml-${movieAddedLaterId.slice(0, 8)}`,
      `ml-${movieAddedLaterId.slice(0, 8)}`,
      seriesAId,
      adminId,
      `sa-${seriesAId.slice(0, 8)}`,
      `sa-${seriesAId.slice(0, 8)}`,
      seriesBId,
      `sb-${seriesBId.slice(0, 8)}`,
      `sb-${seriesBId.slice(0, 8)}`,
    ],
  );

  await pool.query(
    `INSERT INTO content_categories (content_id, category_id)
     VALUES ($1, $2), ($3, $4)`,
    [movieDramaId, catDramaId, movieSciFiId, catSciFiId],
  );

  await pool.query(
    `INSERT INTO seasons (id, series_id, season_number, title, is_active)
     VALUES ($1, $2, 1, 'A S1', true),
            ($3, $2, 2, 'A S2', true),
            ($4, $5, 1, 'B S1', true)`,
    [seasonA1Id, seriesAId, seasonA2Id, seasonB1Id, seriesBId],
  );

  await pool.query(
    `INSERT INTO episodes (id, season_id, episode_number, title, status, is_available)
     VALUES ($1, $2, 1, 'A S1E1', 'published', true),
            ($3, $2, 2, 'A S1E2', 'published', true),
            ($4, $5, 1, 'A S2E1', 'published', true),
            ($6, $7, 1, 'B S1E1', 'published', true)`,
    [epA11Id, seasonA1Id, epA12Id, epA21Id, seasonA2Id, epB11Id, seasonB1Id],
  );

  // Plan & Offers
  const planId = randomUUID();
  const planVersion7dId = randomUUID();
  const planVersion30dId = randomUUID();
  await pool.query(`INSERT INTO access_plans (id, code, name) VALUES ($1, 'PRW_PLAN', 'PRW Plan')`, [planId]);
  await pool.query(
    `INSERT INTO plan_versions (id, access_plan_id, version_number, duration_value, duration_unit, download_limit, download_limit_type)
     VALUES ($1, $3, 1, 7, 'DAY', 5, 'UNIQUE_TITLES'),
            ($2, $3, 2, 30, 'DAY', 10, 'UNIQUE_TITLES')`,
    [planVersion7dId, planVersion30dId, planId],
  );

  const offerContentSetId = randomUUID();
  const offerCategorySetId = randomUUID();
  const offerAllCatalogId = randomUUID();
  const offerExactMovieId = randomUUID();

  // Create offers + policy members atomically inside one transaction for deferred triggers
  const setupClient = await pool.connect();
  try {
    await setupClient.query("BEGIN");
    await setupClient.query(
      `INSERT INTO offers (id, code, name, status, starts_at, target_kind, catalog_policy_type, plan_version_id, price_tzs)
       VALUES ($1, 'OFF_PRW_CS', 'Content Set Offer', 'active', NOW() - INTERVAL '1 day', 'CATALOG', 'CONTENT_SET', $4, 3000),
              ($2, 'OFF_PRW_CAT', 'Category Set Offer', 'active', NOW() - INTERVAL '1 day', 'CATALOG', 'CATEGORY_SET', $4, 4000),
              ($3, 'OFF_PRW_ALL', 'All Catalog Offer', 'active', NOW() - INTERVAL '1 day', 'CATALOG', 'ALL_CATALOG', $5, 10000)`,
      [offerContentSetId, offerCategorySetId, offerAllCatalogId, planVersion7dId, planVersion30dId],
    );
    await setupClient.query(
      `INSERT INTO offers (id, code, name, status, starts_at, target_kind, target_movie_content_id, plan_version_id, price_tzs)
       VALUES ($1, 'OFF_PRW_MOV', 'Exact Movie Offer', 'active', NOW() - INTERVAL '1 day', 'MOVIE', $2, $3, 2000)`,
      [offerExactMovieId, movieDramaId, planVersion7dId],
    );
    await setupClient.query(
      `INSERT INTO offer_catalog_policy_content_members (offer_id, content_id)
       VALUES ($1, $2), ($1, $3)`,
      [offerContentSetId, movieDramaId, seriesAId],
    );
    await setupClient.query(
      `INSERT INTO offer_catalog_policy_category_members (offer_id, category_id)
       VALUES ($1, $2)`,
      [offerCategorySetId, catDramaId],
    );
    await setupClient.query("COMMIT");
  } finally {
    setupClient.release();
  }

  const palmPesaWebhookSecret = "prw-palmpesa-rawbody-signing-secret-32chars";
  process.env.DATABASE_URL = DATABASE_URL;
  process.env.APP_ENV = "test";
  process.env.PALMPESA_SIGNING_SECRET = palmPesaWebhookSecret;

  const moduleFixture: TestingModule = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  const app: NestFastifyApplication = moduleFixture.createNestApplication<NestFastifyApplication>(
    new FastifyAdapter({ disableRequestLogging: true }),
  );
  const fastifyInstance = app.getHttpAdapter().getInstance();
  await fastifyInstance.register(fastifyCookie);
  configureHttpApplication(app);
  app.useGlobalFilters(new ApiExceptionFilter(fastifyInstance.log));
  await app.init();

  const accessService = moduleFixture.get(CommercialAccessService);
  const fulfillmentWorker = moduleFixture.get(FulfillmentWorker);
  const fulfillmentService = moduleFixture.get(FulfillmentService);
  const orderService = moduleFixture.get(OrderService);
  const mediaService = moduleFixture.get(MediaService);
  const db = moduleFixture.get<ApplicationDatabase>(DRIZZLE_DATABASE);

  const adminCookie = await makeSessionCookie(pool, adminId);
  const customerCookie = await makeSessionCookie(pool, customerId);

  t.after(async () => {
    await app.close();
    await pool.end();
  });

  async function markOrderPaidAndEnqueue(orderId: string, amountTzs: number): Promise<void> {
    const attemptId = randomUUID();
    const ref = `ref-${attemptId.slice(0, 8)}`;
    const evt = `evt-${attemptId.slice(0, 8)}`;
    await pool.query(`UPDATE orders SET status = 'PAID', updated_at = NOW() WHERE id = $1`, [orderId]);
    await pool.query(
      `INSERT INTO payment_attempts (id, order_id, attempt_number, status, provider_name, provider_reference, provider_event_id, amount_tzs)
       VALUES ($1, $2, 1, 'SUCCEEDED', 'simulated', $3, $4, $5)`,
      [attemptId, orderId, ref, evt, amountTzs],
    );
    await pool.query(
      `INSERT INTO settlements (id, payment_attempt_id, provider_name, provider_event_id, provider_reference, amount_tzs, settled_at)
       VALUES ($1, $2, 'simulated', $3, $4, $5, NOW())`,
      [randomUUID(), attemptId, evt, ref, amountTzs],
    );
    await db.transaction(async (tx) => {
      await fulfillmentService.enqueueFulfillment(tx, orderId);
    });
  }

  await t.test("PRW-01: CONTENT_SET snapshot resolves covered movie and series descendants, denies uncovered items", async () => {
    const order = await orderService.createOrder(
      { offerId: offerContentSetId, idempotencyKey: `prw01-${randomUUID()}` },
      customerId,
    );
    await markOrderPaidAndEnqueue(order.id, order.amountTzs);
    const res = await fulfillmentService.processFulfillmentForOrder(order.id);
    assert.equal(res.status, "COMPLETED");

    // Covered movie -> GRANTED (Tier 4 CATALOG_CONTENT_SET)
    const movDec = await accessService.canAccess(customerId, { contentId: movieDramaId });
    assert.equal(movDec.granted, true);
    assert.equal(movDec.grantType, "CATALOG_GRANT");
    assert.equal(movDec.policyType, "CONTENT_SET");
    assert.equal(movDec.tier, 4);
    assert.equal(movDec.tierCode, "CATALOG_CONTENT_SET");

    // Covered series -> Season -> Episode via root seriesId coverage
    const epDec = await accessService.canAccess(customerId, { episodeId: epA11Id });
    assert.equal(epDec.granted, true);
    assert.equal(epDec.policyType, "CONTENT_SET");
    assert.equal(epDec.tier, 4);

    // Uncovered movie & series B -> DENIED
    const deniedMov = await accessService.canAccess(customerId, { contentId: movieSciFiId });
    assert.equal(deniedMov.granted, false);
    const deniedEpB = await accessService.canAccess(customerId, { episodeId: epB11Id });
    assert.equal(deniedEpB.granted, false);
  });

  await t.test("PRW-02: CATEGORY_SET snapshot freezes purchase-time category membership immutably", async () => {
    const custCatImmId = randomUUID();
    await pool.query(
      `INSERT INTO users (id, email, password_hash, role, status, email_verified_at)
       VALUES ($1, $2, 'hash', 'customer', 'active', NOW())`,
      [custCatImmId, `cat-imm-${custCatImmId.slice(0, 8)}@giftedpro.test`],
    );

    const order = await orderService.createOrder(
      { offerId: offerCategorySetId, idempotencyKey: `prw02-${randomUUID()}` },
      custCatImmId,
    );
    await markOrderPaidAndEnqueue(order.id, order.amountTzs);
    const res = await fulfillmentService.processFulfillmentForOrder(order.id);
    assert.equal(res.status, "COMPLETED");

    // Mutate live category membership AFTER purchase:
    // Remove Drama Movie from Drama category and add AddedLater Movie to Drama category
    await pool.query(
      `DELETE FROM content_categories WHERE content_id = $1 AND category_id = $2`,
      [movieDramaId, catDramaId],
    );
    await pool.query(
      `INSERT INTO content_categories (content_id, category_id) VALUES ($1, $2)`,
      [movieAddedLaterId, catDramaId],
    );

    // Originally purchased movieDramaId MUST remain GRANTED
    const origDec = await accessService.canAccess(custCatImmId, { contentId: movieDramaId });
    assert.equal(origDec.granted, true);
    assert.equal(origDec.policyType, "CATEGORY_SET");
    assert.equal(origDec.tier, 5);
    assert.equal(origDec.tierCode, "CATALOG_CATEGORY_SET");

    // Newly added movieAddedLaterId MUST remain DENIED (frozen snapshot never reads live categories)
    const laterDec = await accessService.canAccess(custCatImmId, { contentId: movieAddedLaterId });
    assert.equal(laterDec.granted, false);

    // Restore live category link for subsequent tests
    await pool.query(
      `INSERT INTO content_categories (content_id, category_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [movieDramaId, catDramaId],
    );
  });

  await t.test("PRW-03: Target-relative precedence ranks EXACT > PARENT > GRANDPARENT regardless of insert order", async () => {
    // Insert SERIES first (longest expiry), then SEASON, then EPISODE (shortest expiry)
    const seriesEntId = randomUUID();
    const seasonEntId = randomUUID();
    const episodeEntId = randomUUID();

    await pool.query(
      `INSERT INTO entitlements (id, customer_id, target_kind, target_series_content_id, status, starts_at, expires_at)
       VALUES ($1, $2, 'SERIES', $3, 'ACTIVE', NOW() - INTERVAL '1 hour', NOW() + INTERVAL '30 days')`,
      [seriesEntId, customerOverlapId, seriesAId],
    );
    await pool.query(
      `INSERT INTO entitlements (id, customer_id, target_kind, target_season_id, status, starts_at, expires_at)
       VALUES ($1, $2, 'SEASON', $3, 'ACTIVE', NOW() - INTERVAL '1 hour', NOW() + INTERVAL '7 days')`,
      [seasonEntId, customerOverlapId, seasonA1Id],
    );
    await pool.query(
      `INSERT INTO entitlements (id, customer_id, target_kind, target_episode_id, status, starts_at, expires_at)
       VALUES ($1, $2, 'EPISODE', $3, 'ACTIVE', NOW() - INTERVAL '1 hour', NOW() + INTERVAL '1 day')`,
      [episodeEntId, customerOverlapId, epA11Id],
    );

    // Requesting EPISODE A S1E1 -> must deterministically win with Tier 1 EPISODE (not SERIES!)
    const ep1Dec = await accessService.canAccess(customerOverlapId, { episodeId: epA11Id });
    assert.equal(ep1Dec.granted, true);
    assert.equal(ep1Dec.targetKind, "EPISODE");
    assert.equal(ep1Dec.entitlementId, episodeEntId);
    assert.equal(ep1Dec.tier, 1);
    assert.equal(ep1Dec.tierCode, "EXACT_TARGET");

    // Requesting sibling EPISODE A S1E2 -> must win with Tier 2 SEASON (not SERIES!)
    const ep2Dec = await accessService.canAccess(customerOverlapId, { episodeId: epA12Id });
    assert.equal(ep2Dec.granted, true);
    assert.equal(ep2Dec.targetKind, "SEASON");
    assert.equal(ep2Dec.entitlementId, seasonEntId);
    assert.equal(ep2Dec.tier, 2);
    assert.equal(ep2Dec.tierCode, "INHERITED_PARENT");

    // Requesting EPISODE A S2E1 -> must win with Tier 3 SERIES
    const ep3Dec = await accessService.canAccess(customerOverlapId, { episodeId: epA21Id });
    assert.equal(ep3Dec.granted, true);
    assert.equal(ep3Dec.targetKind, "SERIES");
    assert.equal(ep3Dec.entitlementId, seriesEntId);
    assert.equal(ep3Dec.tier, 3);
    assert.equal(ep3Dec.tierCode, "INHERITED_GRANDPARENT");

    // Requesting SERIES A directly -> must classify as Tier 1 EXACT_TARGET (not inherited!)
    const seriesDec = await accessService.canAccess(customerOverlapId, { contentId: seriesAId });
    assert.equal(seriesDec.granted, true);
    assert.equal(seriesDec.targetKind, "SERIES");
    assert.equal(seriesDec.tier, 1);
    assert.equal(seriesDec.tierCode, "EXACT_TARGET");
  });

  await t.test("PRW-04: Independent catalog expiry prevents cross-policy leakage (Scenario B) + policy tier precedence", async () => {
    // Customer already has active CONTENT_SET (movieDramaId) from PRW-01; add ALL_CATALOG (longer expiry)
    const allOrder = await orderService.createOrder(
      { offerId: offerAllCatalogId, idempotencyKey: `prw04-all-${randomUUID()}` },
      customerId,
    );
    await markOrderPaidAndEnqueue(allOrder.id, allOrder.amountTzs);
    await fulfillmentService.processFulfillmentForOrder(allOrder.id);

    // For movieDramaId, CONTENT_SET (Tier 4) must beat ALL_CATALOG (Tier 6) even though ALL_CATALOG expires later
    const dramaDec = await accessService.canAccess(customerId, { contentId: movieDramaId });
    assert.equal(dramaDec.granted, true);
    assert.equal(dramaDec.policyType, "CONTENT_SET");
    assert.equal(dramaDec.tier, 4);

    // Scenario B: Dedicated customer with EXPIRED ALL_CATALOG and ACTIVE CATEGORY_SET(Drama) sharing one anchor
    const scenBUserId = randomUUID();
    await pool.query(
      `INSERT INTO users (id, email, password_hash, role, status, email_verified_at)
       VALUES ($1, $2, 'hash', 'customer', 'active', NOW())`,
      [scenBUserId, `scenb-${scenBUserId.slice(0, 8)}@giftedpro.test`],
    );

    const anchorId = randomUUID();
    const expiredAllSnapId = randomUUID();
    const expiredAllOrderId = randomUUID();
    const activeCatSnapId = randomUUID();
    const activeCatOrderId = randomUUID();
    const nowMs = Date.now();
    const expiredFrom = new Date(nowMs - 31 * 86400 * 1000);
    const expiredUntil = new Date(nowMs - 1 * 86400 * 1000); // Expired yesterday
    const activeFrom = new Date(nowMs - 1 * 86400 * 1000);
    const activeUntil = new Date(nowMs + 6 * 86400 * 1000); // Expires in 6 days

    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      await c.query(
        `INSERT INTO entitlements (id, customer_id, target_kind, status, starts_at, expires_at)
         VALUES ($1, $2, 'CATALOG', 'ACTIVE', $3, $4)`,
        [anchorId, scenBUserId, expiredFrom, activeUntil],
      );
      await c.query(`INSERT INTO commercial_policy_snapshots (id, policy_type) VALUES ($1, 'ALL_CATALOG')`, [expiredAllSnapId]);
      await c.query(
        `INSERT INTO orders (id, customer_id, offer_id, plan_version_id, target_kind, catalog_policy_snapshot_id, duration_value, duration_unit, amount_tzs, status, idempotency_key)
         VALUES ($1, $2, $3, $4, 'CATALOG', $5, 30, 'DAY', 10000, 'PAID', $6)`,
        [expiredAllOrderId, scenBUserId, offerAllCatalogId, planVersion30dId, expiredAllSnapId, `scenb-all-${expiredAllOrderId}`],
      );
      await c.query(
        `INSERT INTO entitlement_order_effects (id, order_id, entitlement_id, effect_kind, applied_at, expires_at_after)
         VALUES ($1, $2, $3, 'CREATED', $4, $5)`,
        [randomUUID(), expiredAllOrderId, anchorId, expiredFrom, expiredUntil],
      );
      await c.query(
        `INSERT INTO catalog_grants (id, order_id, entitlement_id, valid_from, valid_until)
         VALUES ($1, $2, $3, $4, $5)`,
        [randomUUID(), expiredAllOrderId, anchorId, expiredFrom, expiredUntil],
      );

      await c.query(`INSERT INTO commercial_policy_snapshots (id, policy_type) VALUES ($1, 'CATEGORY_SET')`, [activeCatSnapId]);
      await c.query(`INSERT INTO commercial_policy_snapshot_categories (snapshot_id, category_id) VALUES ($1, $2)`, [activeCatSnapId, catDramaId]);
      await c.query(`INSERT INTO commercial_policy_snapshot_contents (snapshot_id, content_id) VALUES ($1, $2)`, [activeCatSnapId, movieDramaId]);
      await c.query(
        `INSERT INTO orders (id, customer_id, offer_id, plan_version_id, target_kind, catalog_policy_snapshot_id, duration_value, duration_unit, amount_tzs, status, idempotency_key)
         VALUES ($1, $2, $3, $4, 'CATALOG', $5, 7, 'DAY', 4000, 'PAID', $6)`,
        [activeCatOrderId, scenBUserId, offerCategorySetId, planVersion7dId, activeCatSnapId, `scenb-cat-${activeCatOrderId}`],
      );
      await c.query(
        `INSERT INTO entitlement_order_effects (id, order_id, entitlement_id, effect_kind, applied_at, expires_at_after)
         VALUES ($1, $2, $3, 'EXTENDED', $4, $5)`,
        [randomUUID(), activeCatOrderId, anchorId, activeFrom, activeUntil],
      );
      await c.query(
        `INSERT INTO catalog_grants (id, order_id, entitlement_id, valid_from, valid_until)
         VALUES ($1, $2, $3, $4, $5)`,
        [randomUUID(), activeCatOrderId, anchorId, activeFrom, activeUntil],
      );
      await c.query("COMMIT");
    } finally {
      c.release();
    }

    // Drama movie covered by active CATEGORY_SET -> GRANTED
    const scenBDrama = await accessService.canAccess(scenBUserId, { contentId: movieDramaId });
    assert.equal(scenBDrama.granted, true);
    assert.equal(scenBDrama.policyType, "CATEGORY_SET");

    // Unrelated SciFi movie MUST BE DENIED despite anchor expiring in 6 days!
    const scenBSciFi = await accessService.canAccess(scenBUserId, { contentId: movieSciFiId });
    assert.equal(scenBSciFi.granted, false);
    assert.equal(scenBSciFi.reason, "NO_ACTIVE_ENTITLEMENT");
  });

  await t.test("PRW-05: Same-offer renewal with differing snapshot queues future grant without leaking into current window (D-01)", async () => {
    // Ensure Drama category has ONLY movieDramaId for Order A
    await pool.query(`DELETE FROM content_categories WHERE category_id = $1`, [catDramaId]);
    await pool.query(`INSERT INTO content_categories (content_id, category_id) VALUES ($1, $2)`, [movieDramaId, catDramaId]);

    const orderA = await orderService.createOrder(
      { offerId: offerCategorySetId, idempotencyKey: `prw05-a-${randomUUID()}` },
      customerRenewId,
    );
    await markOrderPaidAndEnqueue(orderA.id, orderA.amountTzs);
    const resA = await fulfillmentService.processFulfillmentForOrder(orderA.id);
    assert.equal(resA.status, "COMPLETED");

    // Change live category so Order B captures movieSciFiId instead
    await pool.query(`DELETE FROM content_categories WHERE category_id = $1`, [catDramaId]);
    await pool.query(`INSERT INTO content_categories (content_id, category_id) VALUES ($1, $2)`, [movieSciFiId, catDramaId]);

    const orderB = await orderService.createOrder(
      { offerId: offerCategorySetId, idempotencyKey: `prw05-b-${randomUUID()}` },
      customerRenewId,
    );
    await markOrderPaidAndEnqueue(orderB.id, orderB.amountTzs);
    const resB = await fulfillmentService.processFulfillmentForOrder(orderB.id);
    assert.equal(resB.status, "COMPLETED");
    assert.equal(resB.grant?.predecessorOrderId, orderA.id);

    // During Window A: movieDramaId is granted by A; movieSciFiId (in future-scheduled B) is NOT granted yet!
    const decM1 = await accessService.canAccess(customerRenewId, { contentId: movieDramaId });
    assert.equal(decM1.granted, true);
    assert.equal(decM1.orderId, orderA.id);

    const decM2 = await accessService.canAccess(customerRenewId, { contentId: movieSciFiId });
    assert.equal(decM2.granted, false);
  });

  await t.test("PRW-06: FulfillmentWorker processes both exact-target and CATALOG queued fulfillments atomically (FND-001 / CD-6)", async () => {
    const exactOrder = await orderService.createOrder(
      { offerId: offerExactMovieId, idempotencyKey: `prw06-exact-${randomUUID()}` },
      customerWorkerId,
    );
    const catOrder = await orderService.createOrder(
      { offerId: offerAllCatalogId, idempotencyKey: `prw06-cat-${randomUUID()}` },
      customerWorkerId,
    );

    await markOrderPaidAndEnqueue(exactOrder.id, exactOrder.amountTzs);
    await markOrderPaidAndEnqueue(catOrder.id, catOrder.amountTzs);

    const cycle = await fulfillmentWorker.processPendingBatchOnce({ overrideBatchSize: 10 });
    assert.ok(cycle.completed >= 2);
    assert.equal(cycle.errors, 0);

    // Verify both exact and CATALOG orders transitioned to COMPLETED and granted access
    const fRows = await pool.query(
      `SELECT order_id, status FROM fulfillments WHERE order_id IN ($1, $2)`,
      [exactOrder.id, catOrder.id],
    );
    assert.equal(fRows.rows.length, 2);
    for (const row of fRows.rows) {
      assert.equal(row.status, "COMPLETED");
    }

    const catAccess = await accessService.canAccess(customerWorkerId, { contentId: movieSciFiId });
    assert.equal(catAccess.granted, true);
    assert.equal(catAccess.grantType, "CATALOG_GRANT");
    assert.equal(catAccess.orderId, catOrder.id);

    // Running another worker cycle when queue is empty is a clean no-op
    const emptyCycle = await fulfillmentWorker.processPendingBatchOnce();
    assert.equal(emptyCycle.processed, 0);
  });

  await t.test("PRW-07: CustomerAccessController rejects malformed UUID query params with 400 and mismatched hierarchy fails closed", async () => {
    const badSeasonRes = await app.inject({
      method: "GET",
      url: `/api/v1/commercial/me/access/${seriesAId}?seasonId=not-a-uuid`,
      headers: { cookie: customerCookie },
    });
    assert.equal(badSeasonRes.statusCode, 400);

    const badEpisodeRes = await app.inject({
      method: "GET",
      url: `/api/v1/commercial/me/access/${seriesAId}?episodeId=12345`,
      headers: { cookie: customerCookie },
    });
    assert.equal(badEpisodeRes.statusCode, 400);

    // Cross-series mismatch: Series A contentId combined with Episode from Series B
    const mismatchDec = await accessService.canAccess(customerOverlapId, {
      contentId: seriesAId,
      episodeId: epB11Id,
    });
    assert.equal(mismatchDec.granted, false);
    assert.equal(mismatchDec.reason, "TARGET_HIERARCHY_MISMATCH");
  });

  await t.test("PRW-08: MediaService.getDownloadLicenses deduplicates extended entitlements and excludes revoked catalog grants", async () => {
    // 1. Purchase exact movie twice (initial + extension -> 2 entitlement_order_effects rows on 1 entitlement)
    const ord1 = await orderService.createOrder(
      { offerId: offerExactMovieId, idempotencyKey: `prw08-m1-${randomUUID()}` },
      customerLicenseId,
    );
    await markOrderPaidAndEnqueue(ord1.id, ord1.amountTzs);
    await fulfillmentService.processFulfillmentForOrder(ord1.id);

    const ord2 = await orderService.createOrder(
      { offerId: offerExactMovieId, idempotencyKey: `prw08-m2-${randomUUID()}` },
      customerLicenseId,
    );
    await markOrderPaidAndEnqueue(ord2.id, ord2.amountTzs);
    await fulfillmentService.processFulfillmentForOrder(ord2.id);

    // 2. Purchase two distinct CATALOG orders, then revoke the first one
    const catOrd1 = await orderService.createOrder(
      { offerId: offerAllCatalogId, idempotencyKey: `prw08-c1-${randomUUID()}` },
      customerLicenseId,
    );
    await markOrderPaidAndEnqueue(catOrd1.id, catOrd1.amountTzs);
    await fulfillmentService.processFulfillmentForOrder(catOrd1.id);

    const catOrd2 = await orderService.createOrder(
      { offerId: offerContentSetId, idempotencyKey: `prw08-c2-${randomUUID()}` },
      customerLicenseId,
    );
    await markOrderPaidAndEnqueue(catOrd2.id, catOrd2.amountTzs);
    await fulfillmentService.processFulfillmentForOrder(catOrd2.id);

    await pool.query(
      `INSERT INTO catalog_grant_revocations (id, order_id, revocation_reason, revoked_by)
       VALUES ($1, $2, 'TEST_REVOKE', $3)`,
      [randomUUID(), catOrd1.id, adminId],
    );

    const { licenses } = await mediaService.getDownloadLicenses(customerLicenseId);
    const movieLicenses = licenses.filter((l) => l.targetKind === "MOVIE");
    const catalogLicenses = licenses.filter((l) => l.targetKind === "CATALOG");

    // Extended movie entitlement MUST appear exactly ONCE with latest orderId (ord2)
    assert.equal(movieLicenses.length, 1);
    assert.equal(movieLicenses[0]?.orderId, ord2.id);

    // Only unrevoked active catalog grant (catOrd2) appears — revoked catOrd1 is excluded!
    assert.equal(catalogLicenses.length, 1);
    assert.equal(catalogLicenses[0]?.orderId, catOrd2.id);
  });

  await t.test("PRW-09: AccountController GET /api/v1/admin/users/:id returns 404 Not Found for missing user (FND-012)", async () => {
    const missingUserId = randomUUID();
    const res = await app.inject({
      method: "GET",
      url: `/api/v1/admin/users/${missingUserId}`,
      headers: { cookie: adminCookie },
    });
    assert.equal(res.statusCode, 404);
    const body = JSON.parse(res.payload);
    assert.equal(body.success, false);
    assert.equal(body.error.code, "NOT_FOUND");
  });

  await t.test("PRW-10: PalmPesa webhook verifies HMAC over exact raw request bytes with non-canonical whitespace (FND-003)", async () => {
    const order = await orderService.createOrder(
      { offerId: offerExactMovieId, idempotencyKey: `prw10-${randomUUID()}` },
      customerId,
    );
    const attemptId = randomUUID();
    const txRef = `PP-RAW-${attemptId.slice(0, 8)}`;
    const providerOrderId = `PP-ORD-${attemptId.slice(0, 8)}`;
    await pool.query(
      `INSERT INTO payment_attempts (id, order_id, attempt_number, status, provider_name, provider_reference, amount_tzs)
       VALUES ($1, $2, 1, 'PENDING', 'palmpesa', $3, $4)`,
      [attemptId, order.id, txRef, order.amountTzs],
    );

    // Intentionally pretty-formatted JSON whose whitespace differs from JSON.stringify(parsed)
    const rawJson = `{\n  "event":   "payment.completed",\n  "event_id": "evt-${attemptId.slice(0, 8)}",\n  "transaction_id": "${txRef}",\n  "order_id": "${providerOrderId}",\n  "amount": ${order.amountTzs},\n  "currency": "TZS",\n  "status": "COMPLETED"\n}`;
    const ts = Math.floor(Date.now() / 1000);
    const validSig = computePalmPesaSignature(rawJson, palmPesaWebhookSecret, ts);

    // Tampered signature must fail with 401
    const badRes = await app.inject({
      method: "POST",
      url: "/api/v1/commercial/webhooks/palmpesa",
      headers: {
        "content-type": "application/json",
        "x-palmpesa-signature": "sha256=" + "0".repeat(64),
        "x-palmpesa-timestamp": String(ts),
      },
      payload: rawJson,
    });
    assert.equal(badRes.statusCode, 401);

    // Valid signature computed over raw pretty JSON bytes must succeed
    const okRes = await app.inject({
      method: "POST",
      url: "/api/v1/commercial/webhooks/palmpesa",
      headers: {
        "content-type": "application/json",
        "x-palmpesa-signature": validSig,
        "x-palmpesa-timestamp": String(ts),
      },
      payload: rawJson,
    });
    assert.equal(okRes.statusCode, 200);
    const okBody = JSON.parse(okRes.payload);
    assert.equal(okBody.data.status, "SUCCEEDED");
    assert.equal(okBody.data.idempotentReplay, false);
  });

  await t.test("PRW-11: PalmPesa CANCELLED webhook preserves CANCELLED status and avoids duplicate audit on replay (FND-013)", async () => {
    const order = await orderService.createOrder(
      { offerId: offerExactMovieId, idempotencyKey: `prw11-${randomUUID()}` },
      customerId,
    );
    const attemptId = randomUUID();
    const txRef = `PP-CAN-${attemptId.slice(0, 8)}`;
    const providerOrderId = `PP-CORD-${attemptId.slice(0, 8)}`;
    await pool.query(
      `INSERT INTO payment_attempts (id, order_id, attempt_number, status, provider_name, provider_reference, amount_tzs)
       VALUES ($1, $2, 1, 'PENDING', 'palmpesa', $3, $4)`,
      [attemptId, order.id, txRef, order.amountTzs],
    );

    const rawJson = JSON.stringify({
      event: "payment.cancelled",
      event_id: `evt-can-${attemptId.slice(0, 8)}`,
      transaction_id: txRef,
      order_id: providerOrderId,
      amount: order.amountTzs,
      currency: "TZS",
      status: "CANCELLED",
    });
    const ts = Math.floor(Date.now() / 1000);
    const sig = computePalmPesaSignature(rawJson, palmPesaWebhookSecret, ts);

    const firstRes = await app.inject({
      method: "POST",
      url: "/api/v1/commercial/webhooks/palmpesa",
      headers: {
        "content-type": "application/json",
        "x-palmpesa-signature": sig,
        "x-palmpesa-timestamp": String(ts),
      },
      payload: rawJson,
    });
    assert.equal(firstRes.statusCode, 200);
    assert.equal(JSON.parse(firstRes.payload).data.status, "CANCELLED");
    assert.equal(JSON.parse(firstRes.payload).data.idempotentReplay, false);

    // Replay same CANCELLED webhook
    const replayRes = await app.inject({
      method: "POST",
      url: "/api/v1/commercial/webhooks/palmpesa",
      headers: {
        "content-type": "application/json",
        "x-palmpesa-signature": sig,
        "x-palmpesa-timestamp": String(ts),
      },
      payload: rawJson,
    });
    assert.equal(replayRes.statusCode, 200);
    assert.equal(JSON.parse(replayRes.payload).data.status, "CANCELLED");
    assert.equal(JSON.parse(replayRes.payload).data.idempotentReplay, true);

    const attRow = await pool.query(`SELECT status FROM payment_attempts WHERE id = $1`, [attemptId]);
    assert.equal(attRow.rows[0].status, "CANCELLED");

    const auditCount = await pool.query(
      `SELECT COUNT(*)::int AS cnt FROM audit_events WHERE action = 'PAYMENT_WEBHOOK_FAILURE' AND resource_id = $1`,
      [attemptId],
    );
    assert.equal(auditCount.rows[0].cnt, 1);
  });

  await t.test("PRW-12: Full-text search keyset pagination includes rank so newer lower-rank results are never skipped (FND-006)", async () => {
    const highRankOlderId = randomUUID();
    const lowRankNewerId = randomUUID();
    await pool.query(
      `INSERT INTO content (id, code_id, content_type, title, slug, description, status, created_by, published_at)
       VALUES ($1, $2, 'movie', 'Zanzibar Zanzibar Legend', $3, 'Zanzibar adventure classic', 'published', $4, '2025-01-01T00:00:00Z'),
              ($5, $6, 'movie', 'Coastal Voyage', $7, 'A quiet tale passing through Zanzibar.', 'published', $4, '2026-06-01T00:00:00Z')`,
      [
        highRankOlderId,
        `zr1-${highRankOlderId.slice(0, 8)}`,
        `zr1-${highRankOlderId.slice(0, 8)}`,
        adminId,
        lowRankNewerId,
        `zr2-${lowRankNewerId.slice(0, 8)}`,
        `zr2-${lowRankNewerId.slice(0, 8)}`,
      ],
    );

    const page1Res = await app.inject({
      method: "GET",
      url: "/api/v1/catalog/search?q=Zanzibar&limit=1",
    });
    assert.equal(page1Res.statusCode, 200);
    const page1 = JSON.parse(page1Res.payload).data;
    assert.equal(page1.items.length, 1);
    assert.equal(page1.items[0].id, highRankOlderId);
    assert.ok(page1.nextCursor);

    const page2Res = await app.inject({
      method: "GET",
      url: `/api/v1/catalog/search?q=Zanzibar&limit=1&cursor=${encodeURIComponent(page1.nextCursor)}`,
    });
    assert.equal(page2Res.statusCode, 200);
    const page2 = JSON.parse(page2Res.payload).data;
    assert.equal(page2.items.length, 1);
    assert.equal(page2.items[0].id, lowRankNewerId);
    assert.equal(page2.nextCursor, null);
  });
});
