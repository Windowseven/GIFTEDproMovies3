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
import { ENVIRONMENT_CONFIG } from "../src/config/tokens.js";
import type { EnvironmentConfig } from "../src/config/environment.js";
import { decryptOutboxPayload } from "../src/infrastructure/email/outbox-crypto.js";
import { generateSecureToken, hashToken } from "../src/modules/identity/utils/token.utils.js";
import { PasswordHasherService } from "../src/modules/identity/services/password-hasher.service.js";
import type { CustomerOfferView } from "../src/modules/commercial/commercial.repository.js";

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

test("Phase A Customer Journey: Authenticated Offers, Self-Service Deletion (ADR-027), Verification & Password Reset", async (t) => {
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

  const config = app.get<EnvironmentConfig>(ENVIRONMENT_CONFIG);
  const passwordHasher = app.get(PasswordHasherService);

  t.after(async () => {
    await app.close();
    await pool.end();
  });

  // Seed admin + customer + media_team users
  const adminId = randomUUID();
  const staffId = randomUUID();
  const browseCustomerId = randomUUID();
  await pool.query(
    `INSERT INTO users (id, email, password_hash, role, status, email_verified_at)
     VALUES ($1, $2, 'hash', 'admin', 'active', NOW()),
            ($3, $4, 'hash', 'media_team', 'active', NOW()),
            ($5, $6, 'hash', 'customer', 'active', NOW())`,
    [
      adminId,
      `admin-pa-${adminId.slice(0, 8)}@giftedpro.test`,
      staffId,
      `staff-pa-${staffId.slice(0, 8)}@giftedpro.test`,
      browseCustomerId,
      `cust-pa-${browseCustomerId.slice(0, 8)}@giftedpro.test`,
    ],
  );

  // Seed catalog content hierarchy: 1 Movie + 1 Series -> 1 Season -> 1 Episode
  const movieId = randomUUID();
  const otherMovieId = randomUUID();
  const seriesId = randomUUID();
  const seasonId = randomUUID();
  const episodeId = randomUUID();

  await pool.query(
    `INSERT INTO content (id, code_id, content_type, title, slug, release_year, status, published_at, created_by)
     VALUES ($1, 'MOV-PA-01', 'movie', 'Phase A Movie', 'phase-a-movie', 2026, 'published', NOW(), $4),
            ($2, 'MOV-PA-02', 'movie', 'Other Movie', 'other-movie-pa', 2026, 'published', NOW(), $4),
            ($3, 'SER-PA-01', 'series', 'Phase A Series', 'phase-a-series', 2026, 'published', NOW(), $4)`,
    [movieId, otherMovieId, seriesId, adminId],
  );

  await pool.query(
    `INSERT INTO seasons (id, series_id, season_number, title, is_active)
     VALUES ($1, $2, 1, 'Season 1', true)`,
    [seasonId, seriesId],
  );
  await pool.query(
    `INSERT INTO episodes (id, season_id, episode_number, title, status, is_available)
     VALUES ($1, $2, 1, 'Pilot Episode', 'published', true)`,
    [episodeId, seasonId],
  );

  // Seed access plans + plan versions + offers (active, draft, inactive, expired, future)
  const planMovieId = randomUUID();
  const planVipId = randomUUID();
  const pv48hId = randomUUID();
  const pv30dId = randomUUID();

  await pool.query(
    `INSERT INTO access_plans (id, code, name)
     VALUES ($1, 'PA_SINGLE', 'Single Title Download'),
            ($2, 'PA_VIP_30D', 'VIP 30-Day Catalog Pass')`,
    [planMovieId, planVipId],
  );
  await pool.query(
    `INSERT INTO plan_versions (id, access_plan_id, version_number, duration_value, duration_unit, download_limit, download_limit_type, device_limit, concurrent_stream_limit)
     VALUES ($1, $2, 1, 48, 'HOUR', 2, 'UNIQUE_TITLES', 2, 1),
            ($3, $4, 1, 30, 'DAY', 50, 'UNIQUE_TITLES', 3, 2)`,
    [pv48hId, planMovieId, pv30dId, planVipId],
  );

  const activeMovieOfferId = randomUUID();
  const draftMovieOfferId = randomUUID();
  const expiredMovieOfferId = randomUUID();
  const futureMovieOfferId = randomUUID();
  const activeSeriesOfferId = randomUUID();
  const activeSeasonOfferId = randomUUID();
  const activeEpisodeOfferId = randomUUID();
  const activeCatalogOfferId = randomUUID();

  await pool.query(
    `INSERT INTO offers (id, code, name, status, starts_at, ends_at, target_kind, target_movie_content_id, target_series_content_id, target_season_id, target_episode_id, plan_version_id, price_tzs, catalog_policy_type)
     VALUES
       ($1, 'PA_MOV_ACTIVE', 'Phase A Movie Pass', 'active', NOW() - INTERVAL '1 hour', NULL, 'MOVIE', $9, NULL, NULL, NULL, $13, 2500, NULL),
       ($2, 'PA_MOV_DRAFT', 'Draft Movie Pass', 'draft', NOW() - INTERVAL '1 hour', NULL, 'MOVIE', $9, NULL, NULL, NULL, $13, 1500, NULL),
       ($3, 'PA_MOV_EXPIRED', 'Expired Movie Pass', 'active', NOW() - INTERVAL '2 days', NOW() - INTERVAL '1 hour', 'MOVIE', $9, NULL, NULL, NULL, $13, 1200, NULL),
       ($4, 'PA_MOV_FUTURE', 'Future Movie Pass', 'active', NOW() + INTERVAL '2 days', NULL, 'MOVIE', $9, NULL, NULL, NULL, $13, 1900, NULL),
       ($5, 'PA_SER_ACTIVE', 'Full Series Pass', 'active', NOW() - INTERVAL '1 hour', NULL, 'SERIES', NULL, $10, NULL, NULL, $14, 6000, NULL),
       ($6, 'PA_SEA_ACTIVE', 'Season 1 Pass', 'active', NOW() - INTERVAL '1 hour', NULL, 'SEASON', NULL, NULL, $11, NULL, $13, 3500, NULL),
       ($7, 'PA_EP_ACTIVE', 'Episode 1 Pass', 'active', NOW() - INTERVAL '1 hour', NULL, 'EPISODE', NULL, NULL, NULL, $12, $13, 1000, NULL),
       ($8, 'PA_CAT_VIP30', 'VIP 30 Days', 'active', NOW() - INTERVAL '1 hour', NULL, 'CATALOG', NULL, NULL, NULL, NULL, $14, 15000, 'ALL_CATALOG')`,
    [
      activeMovieOfferId,
      draftMovieOfferId,
      expiredMovieOfferId,
      futureMovieOfferId,
      activeSeriesOfferId,
      activeSeasonOfferId,
      activeEpisodeOfferId,
      activeCatalogOfferId,
      movieId,
      seriesId,
      seasonId,
      episodeId,
      pv48hId,
      pv30dId,
    ],
  );

  const customerCookie = await makeSessionCookie(pool, browseCustomerId);
  const staffCookie = await makeSessionCookie(pool, staffId);

  await t.test("PA-01: GET /api/v1/commercial/offers requires authentication and returns only active in-window offers", async () => {
    const guestRes = await app.inject({
      method: "GET",
      url: "/api/v1/commercial/offers",
    });
    assert.equal(guestRes.statusCode, 401);

    const authRes = await app.inject({
      method: "GET",
      url: "/api/v1/commercial/offers",
      headers: { cookie: customerCookie },
    });
    assert.equal(authRes.statusCode, 200);
    const body = authRes.json() as { success: boolean; data: CustomerOfferView[] };
    assert.equal(body.success, true);
    const offers = body.data;
    const ids = new Set(offers.map((o) => o.id));

    assert.ok(ids.has(activeMovieOfferId));
    assert.ok(ids.has(activeSeriesOfferId));
    assert.ok(ids.has(activeSeasonOfferId));
    assert.ok(ids.has(activeEpisodeOfferId));
    assert.ok(ids.has(activeCatalogOfferId));
    assert.ok(!ids.has(draftMovieOfferId), "Draft offer must never leak to customers");
    assert.ok(!ids.has(expiredMovieOfferId), "Expired offer must never leak to customers");
    assert.ok(!ids.has(futureMovieOfferId), "Future-scheduled offer must never leak to customers");

    const vipOffer = offers.find((o) => o.id === activeCatalogOfferId)!;
    assert.equal(vipOffer.priceTzs, 15000);
    assert.equal(vipOffer.currency, "TZS");
    assert.equal(vipOffer.durationValue, 30);
    assert.equal(vipOffer.durationUnit, "DAY");
    assert.equal(vipOffer.downloadLimit, 50);
    assert.equal(vipOffer.deviceLimit, 3);
    assert.equal(vipOffer.planCode, "PA_VIP_30D");
  });

  await t.test("PA-02: GET /api/v1/commercial/offers filters by targetKind, contentId hierarchy, seasonId, episodeId and rejects invalid input", async () => {
    const catalogRes = await app.inject({
      method: "GET",
      url: "/api/v1/commercial/offers?targetKind=CATALOG",
      headers: { cookie: customerCookie },
    });
    assert.equal(catalogRes.statusCode, 200);
    const catOffers = (catalogRes.json() as { success: boolean; data: CustomerOfferView[] }).data;
    assert.deepEqual(catOffers.map((o) => o.id), [activeCatalogOfferId]);

    const movieRes = await app.inject({
      method: "GET",
      url: `/api/v1/commercial/offers?contentId=${movieId}`,
      headers: { cookie: customerCookie },
    });
    assert.equal(movieRes.statusCode, 200);
    assert.deepEqual(
      (movieRes.json() as { success: boolean; data: CustomerOfferView[] }).data.map((o) => o.id),
      [activeMovieOfferId],
    );

    const seriesHierarchyRes = await app.inject({
      method: "GET",
      url: `/api/v1/commercial/offers?contentId=${seriesId}`,
      headers: { cookie: customerCookie },
    });
    assert.equal(seriesHierarchyRes.statusCode, 200);
    const hierarchyIds = new Set(
      (seriesHierarchyRes.json() as { success: boolean; data: CustomerOfferView[] }).data.map((o) => o.id),
    );
    assert.equal(hierarchyIds.size, 3);
    assert.ok(hierarchyIds.has(activeSeriesOfferId));
    assert.ok(hierarchyIds.has(activeSeasonOfferId));
    assert.ok(hierarchyIds.has(activeEpisodeOfferId));

    const episodeRes = await app.inject({
      method: "GET",
      url: `/api/v1/commercial/offers?episodeId=${episodeId}`,
      headers: { cookie: customerCookie },
    });
    assert.equal(episodeRes.statusCode, 200);
    assert.deepEqual(
      (episodeRes.json() as { success: boolean; data: CustomerOfferView[] }).data.map((o) => o.id),
      [activeEpisodeOfferId],
    );

    const invalidKindRes = await app.inject({
      method: "GET",
      url: "/api/v1/commercial/offers?targetKind=INVALID",
      headers: { cookie: customerCookie },
    });
    assert.equal(invalidKindRes.statusCode, 400);

    const invalidUuidRes = await app.inject({
      method: "GET",
      url: "/api/v1/commercial/offers?contentId=not-a-uuid",
      headers: { cookie: customerCookie },
    });
    assert.equal(invalidUuidRes.statusCode, 400);
  });

  await t.test("PA-03: POST /api/v1/auth/delete-account validates credentials, blocks staff, anonymizes PII, revokes sessions/devices, and preserves commercial ledger (ADR-027)", async () => {
    const deleteUserId = randomUUID();
    const originalEmail = `erase-me-${deleteUserId.slice(0, 8)}@giftedpro.test`;
    const password = "DeletePass123!";
    const passwordHash = await passwordHasher.hashPassword(password);

    await pool.query(
      `INSERT INTO users (id, email, password_hash, role, status, email_verified_at)
       VALUES ($1, $2, $3, 'customer', 'active', NOW())`,
      [deleteUserId, originalEmail, passwordHash],
    );

    // Attach device, OAuth identity, notification, order, and entitlement
    const deviceId = randomUUID();
    await pool.query(
      `INSERT INTO devices (id, user_id, device_identifier, device_name, device_type)
       VALUES ($1, $2, 'dev-erase-01', 'Pixel 9', 'mobile')`,
      [deviceId, deleteUserId],
    );
    await pool.query(
      `INSERT INTO user_identities (id, user_id, provider, provider_subject, email_at_link_time)
       VALUES ($1, $2, 'google', $3, $4)`,
      [randomUUID(), deleteUserId, `google-sub-${deleteUserId}`, originalEmail],
    );
    await pool.query(
      `INSERT INTO notifications (id, user_id, type, title, message)
       VALUES ($1, $2, 'system', 'Welcome', 'Hello')`,
      [randomUUID(), deleteUserId],
    );

    const orderId = randomUUID();
    const entitlementId = randomUUID();
    await pool.query(
      `INSERT INTO orders (id, customer_id, offer_id, status, target_kind, target_movie_content_id, plan_version_id, amount_tzs, duration_value, duration_unit, idempotency_key)
       VALUES ($1, $2, $3, 'PAID', 'MOVIE', $4, $5, 2500, 48, 'HOUR', $6)`,
      [orderId, deleteUserId, activeMovieOfferId, movieId, pv48hId, `idem-erase-${orderId}`],
    );
    await pool.query(
      `INSERT INTO entitlements (id, customer_id, target_kind, target_movie_content_id, status, starts_at, expires_at)
       VALUES ($1, $2, 'MOVIE', $3, 'ACTIVE', NOW(), NOW() + INTERVAL '2 days')`,
      [entitlementId, deleteUserId, movieId],
    );

    const deleteSessionCookie = await makeSessionCookie(pool, deleteUserId);

    // 1. Staff account self-deletion is blocked (403)
    const staffDeleteRes = await app.inject({
      method: "POST",
      url: "/api/v1/auth/delete-account",
      headers: { cookie: staffCookie },
      payload: {
        confirmationText: "DELETE MY ACCOUNT",
        currentPassword: "any",
      },
    });
    assert.equal(staffDeleteRes.statusCode, 403);

    // 2. Wrong confirmation phrase is rejected (400)
    const badConfirmRes = await app.inject({
      method: "POST",
      url: "/api/v1/auth/delete-account",
      headers: { cookie: deleteSessionCookie },
      payload: {
        confirmationText: "delete my account",
        currentPassword: password,
      },
    });
    assert.equal(badConfirmRes.statusCode, 400);

    // 3. Wrong password is rejected (401) without mutating account
    const badPassRes = await app.inject({
      method: "POST",
      url: "/api/v1/auth/delete-account",
      headers: { cookie: deleteSessionCookie },
      payload: {
        confirmationText: "DELETE MY ACCOUNT",
        currentPassword: "WrongPassword99!",
      },
    });
    assert.equal(badPassRes.statusCode, 401);

    // 4. Valid deletion succeeds (200) and clears cookie
    const okRes = await app.inject({
      method: "POST",
      url: "/api/v1/auth/delete-account",
      headers: { cookie: deleteSessionCookie },
      payload: {
        confirmationText: "DELETE MY ACCOUNT",
        currentPassword: password,
      },
    });
    assert.equal(okRes.statusCode, 200);

    // Verify anonymized user record
    const userRow = (
      await pool.query(
        `SELECT email, password_hash, status, email_verified_at FROM users WHERE id = $1`,
        [deleteUserId],
      )
    ).rows[0] as {
      email: string;
      password_hash: string | null;
      status: string;
      email_verified_at: Date | null;
    };
    assert.ok(userRow.email.startsWith("deleted-"));
    assert.ok(userRow.email.endsWith("@anonymized.local"));
    assert.notEqual(userRow.email, originalEmail);
    assert.equal(userRow.password_hash, null);
    assert.equal(userRow.status, "deactivated");
    assert.equal(userRow.email_verified_at, null);

    // Verify devices, OAuth identities, and notifications were deleted
    const devicesCount = Number(
      (await pool.query(`SELECT COUNT(*)::int AS c FROM devices WHERE user_id = $1`, [deleteUserId])).rows[0].c,
    );
    const identitiesCount = Number(
      (await pool.query(`SELECT COUNT(*)::int AS c FROM user_identities WHERE user_id = $1`, [deleteUserId])).rows[0].c,
    );
    const notifCount = Number(
      (await pool.query(`SELECT COUNT(*)::int AS c FROM notifications WHERE user_id = $1`, [deleteUserId])).rows[0].c,
    );
    assert.equal(devicesCount, 0);
    assert.equal(identitiesCount, 0);
    assert.equal(notifCount, 0);

    // Verify previous session cookie is rejected immediately
    const postMeRes = await app.inject({
      method: "GET",
      url: "/api/v1/auth/me",
      headers: { cookie: deleteSessionCookie },
    });
    assert.equal(postMeRes.statusCode, 401);

    // Verify login with original email/password fails
    const postLoginRes = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: { email: originalEmail, password },
    });
    assert.equal(postLoginRes.statusCode, 401);

    // Verify ADR-027 7-year financial/entitlement ledger preservation
    const preservedOrders = Number(
      (await pool.query(`SELECT COUNT(*)::int AS c FROM orders WHERE id = $1 AND customer_id = $2`, [orderId, deleteUserId])).rows[0].c,
    );
    const preservedEntitlements = Number(
      (await pool.query(`SELECT COUNT(*)::int AS c FROM entitlements WHERE id = $1 AND customer_id = $2`, [entitlementId, deleteUserId])).rows[0].c,
    );
    assert.equal(preservedOrders, 1);
    assert.equal(preservedEntitlements, 1);

    // Verify fail-closed audit event contains NO raw email PII
    const auditRow = (
      await pool.query(
        `SELECT action, metadata FROM audit_events WHERE resource_id = $1 AND action = 'auth.account.deleted' LIMIT 1`,
        [deleteUserId],
      )
    ).rows[0] as { action: string; metadata: Record<string, unknown> };
    assert.ok(auditRow);
    assert.ok(!JSON.stringify(auditRow.metadata).includes(originalEmail));
  });

  await t.test("PA-04: Google-only customer (passwordHash IS NULL) can delete account via confirmEmail + DELETE MY ACCOUNT", async () => {
    const googleUserId = randomUUID();
    const googleEmail = `google-only-${googleUserId.slice(0, 8)}@giftedpro.test`;

    await pool.query(
      `INSERT INTO users (id, email, password_hash, role, status, email_verified_at)
       VALUES ($1, $2, NULL, 'customer', 'active', NOW())`,
      [googleUserId, googleEmail],
    );
    await pool.query(
      `INSERT INTO user_identities (id, user_id, provider, provider_subject, email_at_link_time)
       VALUES ($1, $2, 'google', $3, $4)`,
      [randomUUID(), googleUserId, `sub-only-${googleUserId}`, googleEmail],
    );

    const googleCookie = await makeSessionCookie(pool, googleUserId);

    const wrongEmailRes = await app.inject({
      method: "POST",
      url: "/api/v1/auth/delete-account",
      headers: { cookie: googleCookie },
      payload: {
        confirmationText: "DELETE MY ACCOUNT",
        confirmEmail: "someone-else@giftedpro.test",
      },
    });
    assert.equal(wrongEmailRes.statusCode, 401);

    const okGoogleRes = await app.inject({
      method: "POST",
      url: "/api/v1/auth/delete-account",
      headers: { cookie: googleCookie },
      payload: {
        confirmationText: "DELETE MY ACCOUNT",
        confirmEmail: googleEmail.toUpperCase(),
      },
    });
    assert.equal(okGoogleRes.statusCode, 200);

    const remainingIdentities = Number(
      (await pool.query(`SELECT COUNT(*)::int AS c FROM user_identities WHERE user_id = $1`, [googleUserId])).rows[0].c,
    );
    assert.equal(remainingIdentities, 0);
  });

  await t.test("PA-05: Register -> Verify Email -> Login -> Request Password Reset -> Reset Password -> Login works end-to-end", async () => {
    const email = `journey-${randomUUID().slice(0, 8)}@giftedpro.test`;
    const initialPassword = "InitialPass1!";
    const nextPassword = "UpdatedPass2!";

    // 1. Register
    const regRes = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: { email, password: initialPassword },
    });
    assert.equal(regRes.statusCode, 201);

    // 2. Decrypt verification token from outbox and call POST /api/v1/auth/verify-email
    const verifyOutbox = (
      await pool.query(
        `SELECT encrypted_payload, payload_iv, payload_tag FROM email_outbox
         WHERE recipient = $1 AND event_type = 'email_verification'
         ORDER BY created_at DESC LIMIT 1`,
        [email],
      )
    ).rows[0] as { encrypted_payload: string; payload_iv: string; payload_tag: string };
    assert.ok(verifyOutbox);

    const { rawToken: verifyToken } = decryptOutboxPayload<{ rawToken: string }>(
      {
        ciphertext: verifyOutbox.encrypted_payload,
        iv: verifyOutbox.payload_iv,
        tag: verifyOutbox.payload_tag,
      },
      config.emailOutboxEncryptionKey,
    );

    const verifyRes = await app.inject({
      method: "POST",
      url: "/api/v1/auth/verify-email",
      payload: { token: verifyToken },
    });
    assert.equal(verifyRes.statusCode, 200);

    // 3. Login succeeds after verification
    const loginRes = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: { email, password: initialPassword },
    });
    assert.equal(loginRes.statusCode, 200);
    const setCookieHeader = loginRes.headers["set-cookie"];
    const firstSessionCookie = (Array.isArray(setCookieHeader) ? setCookieHeader[0] : setCookieHeader)?.split(";")[0] ?? "";
    assert.ok(firstSessionCookie.startsWith("gifted_session="));

    // 4. Request password reset & decrypt token
    const reqResetRes = await app.inject({
      method: "POST",
      url: "/api/v1/auth/request-password-reset",
      payload: { email },
    });
    assert.equal(reqResetRes.statusCode, 200);

    const resetOutbox = (
      await pool.query(
        `SELECT encrypted_payload, payload_iv, payload_tag FROM email_outbox
         WHERE recipient = $1 AND event_type = 'password_reset'
         ORDER BY created_at DESC LIMIT 1`,
        [email],
      )
    ).rows[0] as { encrypted_payload: string; payload_iv: string; payload_tag: string };
    assert.ok(resetOutbox);

    const { rawToken: resetToken } = decryptOutboxPayload<{ rawToken: string }>(
      {
        ciphertext: resetOutbox.encrypted_payload,
        iv: resetOutbox.payload_iv,
        tag: resetOutbox.payload_tag,
      },
      config.emailOutboxEncryptionKey,
    );

    // 5. Reset password
    const resetRes = await app.inject({
      method: "POST",
      url: "/api/v1/auth/reset-password",
      payload: { token: resetToken, newPassword: nextPassword },
    });
    assert.equal(resetRes.statusCode, 200);

    // 6. Prior session is revoked immediately
    const oldMeRes = await app.inject({
      method: "GET",
      url: "/api/v1/auth/me",
      headers: { cookie: firstSessionCookie },
    });
    assert.equal(oldMeRes.statusCode, 401);

    // 7. Login with new password succeeds
    const nextLoginRes = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: { email, password: nextPassword },
    });
    assert.equal(nextLoginRes.statusCode, 200);
  });
});
