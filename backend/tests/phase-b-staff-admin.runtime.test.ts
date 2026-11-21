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
import type { StaffCatalogItemView } from "../src/modules/catalog/services/polymorphic-catalog.service.js";
import type { AdminUserSummary } from "../src/modules/identity/services/account.service.js";
import type {
  AdminAnalyticsSummary,
  AdminOrderView,
} from "../src/modules/commercial/admin-analytics.service.js";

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

test("Phase B Staff & Admin Operations: Admin-Only Taxonomies, Staff Catalog Reads, Admin Users/Devices, Admin Orders & Live Analytics", async (t) => {
  const pool = new pg.Pool({ connectionString: DATABASE_URL, max: 10 });

  const moduleFixture: TestingModule = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  const app = moduleFixture.createNestApplication<NestFastifyApplication>(
    new FastifyAdapter({ disableRequestLogging: true }),
  );
  const fastifyInstance = app.getHttpAdapter().getInstance();
  await fastifyInstance.register(fastifyCookie);
  configureHttpApplication(app);
  app.useGlobalFilters(new ApiExceptionFilter(fastifyInstance.log));
  await app.init();
  await fastifyInstance.ready();

  t.after(async () => {
    await app.close();
    await pool.end();
  });

  const adminId = randomUUID();
  const staffId = randomUUID();
  const customerId = randomUUID();

  await pool.query(
    `INSERT INTO users (id, email, password_hash, role, status, email_verified_at)
     VALUES ($1, $2, 'hash', 'admin', 'active', NOW()),
            ($3, $4, 'hash', 'media_team', 'active', NOW()),
            ($5, $6, 'hash', 'customer', 'active', NOW())`,
    [
      adminId,
      `admin-pb-${adminId.slice(0, 8)}@giftedpro.test`,
      staffId,
      `staff-pb-${staffId.slice(0, 8)}@giftedpro.test`,
      customerId,
      `cust-pb-${customerId.slice(0, 8)}@giftedpro.test`,
    ],
  );

  // Even if staff has TAXONOMY_MANAGE granted historically, ARCH-03 requires admin role for taxonomy writes
  await pool.query(
    `INSERT INTO user_capabilities (id, user_id, capability, granted_by)
     VALUES ($1, $2, 'TAXONOMY_MANAGE', $3),
            ($4, $2, 'CONTENT_CREATE', $3),
            ($5, $2, 'CONTENT_EDIT', $3)`,
    [randomUUID(), staffId, adminId, randomUUID(), randomUUID()],
  );

  const adminCookie = await makeSessionCookie(pool, adminId);
  const staffCookie = await makeSessionCookie(pool, staffId);
  const customerCookie = await makeSessionCookie(pool, customerId);

  let categoryId = "";
  let djId = "";
  let draftMovieId = "";
  let publishedSeriesId = "";

  await t.test("PB-01: Taxonomy writes are strictly Admin-only (ARCH-03), while GET /api/v1/staff/taxonomies allows media_team and admin", async () => {
    // Media Team write -> 403
    const staffWriteCat = await app.inject({
      method: "POST",
      url: "/api/v1/staff/taxonomies/categories",
      headers: { cookie: staffCookie },
      payload: { name: "Staff Denied Cat", slug: "staff-denied-cat" },
    });
    assert.equal(staffWriteCat.statusCode, 403);

    const staffWriteDj = await app.inject({
      method: "POST",
      url: "/api/v1/staff/taxonomies/djs",
      headers: { cookie: staffCookie },
      payload: { name: "Staff Denied DJ", stageName: "DJ Denied", slug: "dj-denied" },
    });
    assert.equal(staffWriteDj.statusCode, 403);

    // Admin write -> 201
    const adminWriteCat = await app.inject({
      method: "POST",
      url: "/api/v1/staff/taxonomies/categories",
      headers: { cookie: adminCookie },
      payload: { name: "Phase B Action", slug: "pb-action" },
    });
    assert.equal(adminWriteCat.statusCode, 201);
    categoryId = (adminWriteCat.json() as { data: { id: string } }).data.id;

    const adminWriteDj = await app.inject({
      method: "POST",
      url: "/api/v1/staff/taxonomies/djs",
      headers: { cookie: adminCookie },
      payload: { name: "DJ Phase B", stageName: "DJ Phase B", slug: "dj-phase-b" },
    });
    assert.equal(adminWriteDj.statusCode, 201);
    djId = (adminWriteDj.json() as { data: { id: string } }).data.id;

    // Media Team read -> 200
    const staffReadTax = await app.inject({
      method: "GET",
      url: "/api/v1/staff/taxonomies",
      headers: { cookie: staffCookie },
    });
    assert.equal(staffReadTax.statusCode, 200);
    const taxBody = (
      staffReadTax.json() as {
        data: { categories: { id: string }[]; countries: unknown[]; voiceArtists: { id: string }[] };
      }
    ).data;
    assert.ok(taxBody.categories.some((c) => c.id === categoryId));
    assert.ok(taxBody.voiceArtists.some((d) => d.id === djId));

    // Customer read on staff taxonomies -> 403
    const custReadTax = await app.inject({
      method: "GET",
      url: "/api/v1/staff/taxonomies",
      headers: { cookie: customerCookie },
    });
    assert.equal(custReadTax.statusCode, 403);
  });

  await t.test("PB-02: GET /api/v1/staff/catalog and GET /api/v1/staff/catalog/:id return draft, pending_review, and published titles with editions/seasons/episodes", async () => {
    draftMovieId = randomUUID();
    publishedSeriesId = randomUUID();
    const seasonId = randomUUID();
    const episodeId = randomUUID();

    await pool.query(
      `INSERT INTO content (id, code_id, content_type, title, slug, release_year, status, published_at, created_by)
       VALUES ($1, 'PB-MOV-1', 'movie', 'Unpublished Draft Movie', 'pb-draft-movie', 2026, 'draft', NULL, $3),
              ($2, 'PB-SER-1', 'series', 'Published Phase B Series', 'pb-series-1', 2026, 'published', NOW(), $3)`,
      [draftMovieId, publishedSeriesId, staffId],
    );
    await pool.query(
      `INSERT INTO content_categories (content_id, category_id) VALUES ($1, $2)`,
      [draftMovieId, categoryId],
    );
    await pool.query(
      `INSERT INTO movie_editions (id, movie_id, dj_id, streaming_status, download_status, is_default, is_available)
       VALUES ($1, $2, $3, 'pending', 'ready', true, true)`,
      [randomUUID(), draftMovieId, djId],
    );
    await pool.query(
      `INSERT INTO seasons (id, series_id, season_number, title, is_active)
       VALUES ($1, $2, 1, 'Season One', true)`,
      [seasonId, publishedSeriesId],
    );
    await pool.query(
      `INSERT INTO episodes (id, season_id, episode_number, title, status, is_available)
       VALUES ($1, $2, 1, 'Ep One', 'draft', false)`,
      [episodeId, seasonId],
    );

    // Guest -> 401, Customer -> 403
    const guestRes = await app.inject({ method: "GET", url: "/api/v1/staff/catalog" });
    assert.equal(guestRes.statusCode, 401);
    const custRes = await app.inject({
      method: "GET",
      url: "/api/v1/staff/catalog",
      headers: { cookie: customerCookie },
    });
    assert.equal(custRes.statusCode, 403);

    // Media Team sees draft movie + published series with nested editions/seasons/episodes
    const staffListRes = await app.inject({
      method: "GET",
      url: "/api/v1/staff/catalog",
      headers: { cookie: staffCookie },
    });
    assert.equal(staffListRes.statusCode, 200);
    const items = (staffListRes.json() as { data: StaffCatalogItemView[] }).data;
    const draftMovie = items.find((i) => i.id === draftMovieId)!;
    const pubSeries = items.find((i) => i.id === publishedSeriesId)!;
    assert.equal(draftMovie.status, "draft");
    assert.equal(draftMovie.categories.length, 1);
    assert.equal(draftMovie.editions.length, 1);
    assert.equal(draftMovie.editions[0]!.djStageName, "DJ Phase B");
    assert.equal(pubSeries.seasons.length, 1);
    assert.equal(pubSeries.seasons[0]!.episodes.length, 1);

    // Filter by status=draft
    const draftOnlyRes = await app.inject({
      method: "GET",
      url: "/api/v1/staff/catalog?status=draft",
      headers: { cookie: staffCookie },
    });
    assert.equal(draftOnlyRes.statusCode, 200);
    const draftOnly = (draftOnlyRes.json() as { data: StaffCatalogItemView[] }).data;
    assert.ok(draftOnly.every((i) => i.status === "draft"));
    assert.ok(draftOnly.some((i) => i.id === draftMovieId));

    // Single item GET by ID
    const detailRes = await app.inject({
      method: "GET",
      url: `/api/v1/staff/catalog/${draftMovieId}`,
      headers: { cookie: staffCookie },
    });
    assert.equal(detailRes.statusCode, 200);
    assert.equal((detailRes.json() as { data: StaffCatalogItemView }).data.id, draftMovieId);
  });

  await t.test("PB-03: GET/POST /api/v1/staff/catalog/settings/publishing-requires-approval persists to PostgreSQL", async () => {
    const toggleOff = await app.inject({
      method: "POST",
      url: "/api/v1/staff/catalog/settings/publishing-requires-approval",
      headers: { cookie: adminCookie },
      payload: { enabled: false },
    });
    assert.equal(toggleOff.statusCode, 200);

    const readRes = await app.inject({
      method: "GET",
      url: "/api/v1/staff/catalog/settings/publishing-requires-approval",
      headers: { cookie: staffCookie },
    });
    assert.equal(readRes.statusCode, 200);
    assert.equal((readRes.json() as { data: { enabled: boolean } }).data.enabled, false);
  });

  await t.test("PB-04: GET /api/v1/admin/users lists sanitized users with capabilities & devices, and DELETE /api/v1/admin/users/:id/devices/:deviceId revokes device", async () => {
    const deviceId = randomUUID();
    await pool.query(
      `INSERT INTO devices (id, user_id, device_identifier, device_name, device_type)
       VALUES ($1, $2, 'pb-dev-01', 'Samsung A55', 'mobile')`,
      [deviceId, customerId],
    );

    // Media Team -> 403
    const staffUsersRes = await app.inject({
      method: "GET",
      url: "/api/v1/admin/users",
      headers: { cookie: staffCookie },
    });
    assert.equal(staffUsersRes.statusCode, 403);

    // Admin -> 200 with sanitized records (no passwordHash)
    const adminUsersRes = await app.inject({
      method: "GET",
      url: "/api/v1/admin/users",
      headers: { cookie: adminCookie },
    });
    assert.equal(adminUsersRes.statusCode, 200);
    const users = (adminUsersRes.json() as { data: AdminUserSummary[] }).data;
    const cust = users.find((u) => u.id === customerId)!;
    const staff = users.find((u) => u.id === staffId)!;
    assert.ok(!("passwordHash" in cust));
    assert.equal(cust.devices.length, 1);
    assert.equal(cust.devices[0]!.id, deviceId);
    assert.ok(staff.capabilities.includes("CONTENT_CREATE"));

    // Admin revokes customer's device
    const revokeRes = await app.inject({
      method: "DELETE",
      url: `/api/v1/admin/users/${customerId}/devices/${deviceId}`,
      headers: { cookie: adminCookie },
    });
    assert.equal(revokeRes.statusCode, 200);

    const remaining = Number(
      (await pool.query(`SELECT COUNT(*)::int AS c FROM devices WHERE id = $1`, [deviceId])).rows[0].c,
    );
    assert.equal(remaining, 0);
  });

  await t.test("PB-05: GET /api/v1/admin/orders and GET /api/v1/admin/analytics/summary return accurate live aggregates and enforce admin role", async () => {
    const planId = randomUUID();
    const pvId = randomUUID();
    const offerId = randomUUID();
    const attemptId = randomUUID();

    await pool.query(`INSERT INTO access_plans (id, code, name) VALUES ($1, 'PB_PLAN', 'PB VIP')`, [planId]);
    await pool.query(
      `INSERT INTO plan_versions (id, access_plan_id, version_number, duration_value, duration_unit, download_limit, download_limit_type)
       VALUES ($1, $2, 1, 30, 'DAY', 20, 'UNIQUE_TITLES')`,
      [pvId, planId],
    );
    await pool.query(
      `INSERT INTO offers (id, code, name, status, starts_at, target_kind, plan_version_id, price_tzs, catalog_policy_type)
       VALUES ($1, 'PB_OFFER_VIP', 'PB Monthly VIP', 'active', NOW() - INTERVAL '1 hour', 'CATALOG', $2, 12000, 'ALL_CATALOG')`,
      [offerId, pvId],
    );

    const createOrderRes = await app.inject({
      method: "POST",
      url: "/api/v1/orders",
      headers: { cookie: customerCookie },
      payload: { offerId, idempotencyKey: `idem-pb-${randomUUID()}` },
    });
    assert.equal(createOrderRes.statusCode, 201);
    const orderId = (createOrderRes.json() as { data: { id: string } }).data.id;

    await pool.query(`UPDATE orders SET status = 'PAID' WHERE id = $1`, [orderId]);
    await pool.query(
      `INSERT INTO payment_attempts (id, order_id, attempt_number, provider_name, provider_reference, provider_event_id, status, amount_tzs)
       VALUES ($1, $2, 1, 'palmpesa', 'PP-REF-1', 'PP-EVT-1', 'SUCCEEDED', 12000)`,
      [attemptId, orderId],
    );
    await pool.query(
      `INSERT INTO settlements (id, payment_attempt_id, provider_name, provider_event_id, provider_reference, amount_tzs, settled_at)
       VALUES ($1, $2, 'palmpesa', 'PP-EVT-1', 'PP-REF-1', 12000, NOW())`,
      [randomUUID(), attemptId],
    );

    // Non-admin rejected
    const staffOrdersRes = await app.inject({
      method: "GET",
      url: "/api/v1/admin/orders",
      headers: { cookie: staffCookie },
    });
    assert.equal(staffOrdersRes.statusCode, 403);

    const custAnalyticsRes = await app.inject({
      method: "GET",
      url: "/api/v1/admin/analytics/summary",
      headers: { cookie: customerCookie },
    });
    assert.equal(custAnalyticsRes.statusCode, 403);

    // Admin orders list
    const ordersRes = await app.inject({
      method: "GET",
      url: "/api/v1/admin/orders",
      headers: { cookie: adminCookie },
    });
    assert.equal(ordersRes.statusCode, 200);
    const orders = (ordersRes.json() as { data: AdminOrderView[] }).data;
    const foundOrder = orders.find((o) => o.id === orderId)!;
    assert.equal(foundOrder.amountTzs, 12000);
    assert.equal(foundOrder.offerCode, "PB_OFFER_VIP");
    assert.equal(foundOrder.paymentAttempt?.providerName, "palmpesa");

    // Admin live analytics summary
    const summaryRes = await app.inject({
      method: "GET",
      url: "/api/v1/admin/analytics/summary",
      headers: { cookie: adminCookie },
    });
    assert.equal(summaryRes.statusCode, 200);
    const summary = (summaryRes.json() as { data: AdminAnalyticsSummary }).data;
    assert.equal(summary.users.total, 3);
    assert.equal(summary.users.customers, 1);
    assert.equal(summary.catalog.totalMovies, 1);
    assert.equal(summary.catalog.draftCount, 1);
    assert.equal(summary.catalog.publishedSeries, 1);
    assert.equal(summary.commerce.paidOrders, 1);
    assert.equal(summary.commerce.grossRevenueTzs, 12000);
    assert.equal(summary.commerce.settledRevenueTzs, 12000);
  });
});
