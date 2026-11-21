# GIFTEDproMovies3 — Non-Functional Verification Report (Stage 2)

- **Mission ID:** `GPM-INDEPENDENT-ENTERPRISE-AUDIT`
- **Stage:** Stage 2 — Non-Functional Verification
- **Participating Analytical Workstreams:**
  - Department 4: PostgreSQL Database Engineering
  - Department 5: Application Security and Penetration Testing
  - Department 6: Performance and Reliability Engineering
  - Department 7: Code Quality and Maintainability
  - Department 9: DevOps, Infrastructure and Observability
  - Department 10: Privacy, Legal and Compliance Review

---

## 6.1 Application Security and Penetration Testing

### 6.1.1 Security Controls Verified (`PASS`)

1. **Password Hashing & Timing-Safe Authentication (`IdentityModule`):**
   - Passwords are hashed with **Argon2id** (`memoryCost: 65536` [64 MiB], `timeCost: 3`, `parallelism: 4`) via `argon2` ([auth.service.ts:15-20](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/backend/src/modules/identity/services/auth.service.ts#L15-L20)).
   - Login against a non-existent email or OAuth-only user executes `argon2.verify(DUMMY_ARGON2_HASH, dto.password)` ([auth.service.ts:251](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/backend/src/modules/identity/services/auth.service.ts#L251)) to mitigate timing-based account enumeration.
2. **Session & Token Storage (`sessions`, `auth_tokens`):**
   - Raw session tokens and one-time verification/reset tokens (`32` cryptographic random bytes via `randomBytes(32)`) are never stored in plaintext in PostgreSQL; only their SHA-256 digests (`token_hash`) are persisted.
   - Session cookies (`gp_session`) are issued with `httpOnly: true`, `sameSite: "lax"`, `path: "/"`, and `secure: true` in production (`SESSION_COOKIE_SECURE`).
3. **Email Outbox Payload Encryption (`EmailOutboxService`):**
   - Sensitive email payloads (containing raw verification and password reset URLs/tokens) are encrypted at rest in `email_outbox` using **AES-256-GCM** with a unique 12-byte IV (`payload_iv`) and 16-byte authentication tag (`payload_tag`) ([email-crypto.service.ts](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/backend/src/modules/email/email-crypto.service.ts)).
4. **SQL Injection & Mass Assignment Prevention:**
   - All database queries use Drizzle ORM parameterized builders or `sql` tagged templates with bound parameters.
   - Global `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })` rejects unexpected properties on all DTO-bound endpoints.
5. **Fail-Closed Financial & Media Security Audit Logging:**
   - Critical commercial, authentication, and media supersession actions invoke `auditService.recordEvent({ ..., failClosed: true })`, ensuring the surrounding operation aborts if audit persistence fails.

### 6.1.2 Security Vulnerabilities & Weaknesses Identified

| Finding ID | Threat Category | Technical Evidence | Severity |
| :--- | :--- | :--- | :---: |
| **FND-003** | Webhook Signature Verification Over Re-serialized JSON & Hardcoded Non-Prod Secrets | 1. `CommercialWebhooksController.handlePalmPesaWebhook` ([commercial-webhooks.controller.ts:55](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/backend/src/modules/commercial/controllers/commercial-webhooks.controller.ts#L55)) passes `request.body ?? dto` (parsed JS object) to `PaymentService.processPalmPesaWebhook`, which calls `JSON.stringify(rawPayload)` ([payment.service.ts:1455](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/backend/src/modules/commercial/services/payment.service.ts#L1455)) instead of verifying the HMAC over the raw HTTP request bytes.<br>2. `MediaService.processTranscodeWebhook` ([media.service.ts:301](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/backend/src/modules/media/media.service.ts#L301)) verifies HMAC over `JSON.stringify(dto)`.<br>3. Both `processClickPesaWebhook` (`payment.service.ts:1175`) and `processTranscodeWebhook` (`media.service.ts:288`) fall back to hardcoded secrets (`"test-clickpesa-webhook-secret-32-chars-minimum"`, `"test-transcode-webhook-secret-32-chars-min"`) whenever `APP_ENV !== "production"` (including `staging` or `development`). | **HIGH** |
| **FND-011** | OAuth State Signing Key Coupling & Predictable Fallback Secret | `GoogleAuthService.getStateSigningSecret` ([google-auth.service.ts:58-60](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/backend/src/modules/identity/services/google-auth.service.ts#L58-L60)) constructs its HMAC key via `` `${this.config.databaseUrl}:${this.config.googleClientSecret || "gp_dev_state_secret"}` ``, coupling cryptographic state signing to the database connection string and using a static fallback secret in non-production environments. | **MEDIUM** |
| **FND-013** | Replay of Failed `PalmPesa` Webhooks Emits Unbounded Audit Events | `PaymentService.processPalmPesaWebhook` ([payment.service.ts:1768-1802](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/backend/src/modules/commercial/services/payment.service.ts#L1768-L1802)) does not check whether `attempt.status` is already terminal (`FAILED`/`CANCELLED`/`EXPIRED`) before updating `payment_attempts` and inserting a `PAYMENT_WEBHOOK_FAILURE` row into `audit_events`. | **MEDIUM** |

---

## 6.2 PostgreSQL Database Engineering (Verified on PostgreSQL 18.6)

All 14 frozen SQL migrations (`0000`–`0013`) were applied to an isolated PostgreSQL 18.6 database (`giftedpro_audit_test` on port `5433`), seeded with representative data (`500` users, `500` published movies, `500` movie editions, `1,000` orders, `1,000` payment attempts, `50` download attempts, `500` email outbox rows), and analyzed via `ANALYZE` and `EXPLAIN (ANALYZE, BUFFERS)`.

### 6.2.1 Live PostgreSQL 18.6 `EXPLAIN (ANALYZE, BUFFERS)` Results

| Query ID | Workload / Service Method | Observed PostgreSQL 18.6 Execution Plan | Buffers | Planning / Execution Time | Assessment |
| :--- | :--- | :--- | :---: | :---: | :---: |
| **EXPLAIN 1** | Customer Catalog Listing (`CustomerCatalogService.listTitles`) | `Limit` → `Incremental Sort (Sort Key: published_at DESC, id DESC; Presorted Key: published_at)` → `Index Scan Backward using content_published_at_idx on content c` | `shared hit=3` | `5.353 ms` / **`0.068 ms`** | **GOOD** (Uses index scan backward + incremental sort) |
| **EXPLAIN 2** | Customer Full-Text Search (`CustomerCatalogService.searchTitles`) | `Limit` → `Sort (top-N heapsort)` → **`Seq Scan on content c`** (`Filter: status = 'published' AND (to_tsvector('simple', ...) @@ '''action'''::tsquery OR title ILIKE '%Action%' OR original_title ILIKE '%Action%')`) | `shared hit=23` | `3.299 ms` / **`11.429 ms`** | **DEFECT (`FND-006`)**: **168x slower** than catalog listing on just 500 rows due to row-by-row `to_tsvector` computation with no GIN index. |
| **EXPLAIN 3** | Customer Title Detail by Slug (`CustomerCatalogService.getTitleBySlug`) | `Index Scan using content_slug_unique_idx on content c (Index Cond: lower(slug) = 'movie-slug-10')` | `shared hit=3` | `0.221 ms` / **`0.039 ms`** | **EXCELLENT** (Expression unique index `lower(slug)`) |
| **EXPLAIN 4** | Customer Orders Keyset Pagination (`OrderService.listCustomerOrders`) | `Limit` → `Incremental Sort` → **`Index Scan Backward using orders_created_at_idx on orders o` (`Filter: customer_id = ...`)** | `shared hit=6` | `9.120 ms` / **`0.095 ms`** | **DEFECT (`FND-010`)**: Lacks composite index `(customer_id, created_at DESC, id DESC)`. When a customer owns a small fraction of global orders, scanning `orders_created_at_idx` filters out all other customers' orders! |
| **EXPLAIN 5** | Download Quota Count Check (`MediaService.calculateQuotaRemaining`) | `Aggregate` → **`Seq Scan on download_attempts da`** (`Filter: status = ANY('{PENDING,COMPLETED}') AND order_id = $1 AND content_id = $2`) | `shared hit=28` | `3.481 ms` / **`0.151 ms`** | **DEFECT (`FND-010`)**: `download_attempts` has `(customer_id, order_id)` where `customer_id` is leading, so `WHERE order_id = $1` forces a sequential scan or full `content_id` scan. |
| **EXPLAIN 6** | Email Outbox Worker Claim (`EmailOutboxWorker`) | `Limit` → `LockRows` → `Index Scan using email_outbox_status_available_at_idx on email_outbox` (`FOR UPDATE SKIP LOCKED`) | `shared hit=12` | `3.095 ms` / **`0.048 ms`** | **EXCELLENT** |
| **EXPLAIN 7** | Payment Reconciliation Stale Pending Scan (`PaymentReconciliationWorker`) | `Limit` → **`Sort (Sort Key: created_at)`** → `Index Scan using payment_attempts_status_idx on payment_attempts pa` (`Filter: created_at <= now() - '00:02:00'::interval`) | `shared hit=2` | `3.750 ms` / **`0.035 ms`** | **SUBOPTIMAL (`FND-010`)**: Single-column index `(status)` requires filtering and sorting by `created_at` instead of an index range scan on `(status, created_at)`. |

### 6.2.2 Unindexed Foreign Keys & Schema-to-Migration Drift (`FND-010`, `FND-014`)

Cross-checking `pg_constraint` (`contype = 'f'`) against `pg_index` on PostgreSQL 18.6 revealed **12 foreign key columns without a leading index**:

| Table | Constraint Name | Unindexed Foreign Key Column | Referenced Table (`ON DELETE`) | Impact |
| :--- | :--- | :--- | :--- | :--- |
| `auth_tokens` | `auth_tokens_user_id_users_id_fk` | `user_id` | `users(id)` (`RESTRICT`) | **Schema Drift (`FND-014`):** `auth-tokens.schema.ts:30` declares `auth_tokens_user_type_idx` on `(user_id, token_type, consumed_at)`, which was never emitted in `0000_hard_exiles.sql`! Every `auth_tokens` lookup by `user_id` (`auth.service.ts:96,177`) performs a **full sequential scan** of `auth_tokens`! |
| `download_attempts` | `download_attempts_order_id_fk` | `order_id` | `orders(id)` (`RESTRICT`) | Only `(customer_id, order_id)` exists; `WHERE order_id = $1` in `calculateQuotaRemaining` cannot use it as leading column. |
| `download_attempts` | `download_attempts_entitlement_id_fk` | `entitlement_id` | `entitlements(id)` (`RESTRICT`) | Unindexed FK; sequential scan on entitlement FK checks or joins. |
| `download_attempts` | `download_attempts_plan_version_id_fk` | `plan_version_id` | `plan_versions(id)` (`RESTRICT`) | Unindexed FK. |
| `download_attempts` | `download_attempts_edition_id_fk` | `edition_id` | `movie_editions(id)` (`SET NULL`) | Unindexed FK; deleting a `movie_edition` requires a full table scan of `download_attempts`. |
| `download_attempts` | `download_attempts_episode_id_fk` | `episode_id` | `episodes(id)` (`SET NULL`) | Unindexed FK; deleting an `episode` requires a full table scan of `download_attempts`. |
| `content` | `content_submitted_by_users_id_fk` | `submitted_by` | `users(id)` (`SET NULL`) | Unindexed FK. |
| `content` | `content_approved_by_users_id_fk` | `approved_by` | `users(id)` (`SET NULL`) | Unindexed FK. |
| `series_metadata` | `series_metadata_lead_dj_id_dj_voice_artists_id_fk` | `lead_dj_id` | `dj_voice_artists(id)` (`SET NULL`) | Unindexed FK. |
| `entitlements` | `entitlements_revoked_by_users_id_fk` | `revoked_by` | `users(id)` (`SET NULL`) | Unindexed FK. |
| `catalog_grant_revocations` | `catalog_grant_revocations_revoked_by_users_id_fk` | `revoked_by` | `users(id)` (`SET NULL`) | Unindexed FK. |
| `user_capabilities` | `user_capabilities_granted_by_users_id_fk` | `granted_by` | `users(id)` (`SET NULL`) | Unindexed FK. |

### 6.2.3 PostgreSQL Trigger & Constraint Verification (`PASS`)

All 26 database triggers were verified on PostgreSQL 18.6, including live negative tests:
- **Trigger Test 1 (`trg_movie_editions_supersession_guard` from Migration `0013`):** Direct `UPDATE movie_editions SET download_file_key = 'tampered.mp4'` on a `ready` movie edition with an active entitlement was **blocked** with:
  `DIRECT_SQL_MUTATION_DENIED: Cannot mutate ready media asset with active commercial entitlements without registering media_asset_supersessions`
- **Trigger Test 2 (`settlements_immutability_trigger` from Migration `0008`):** Direct `UPDATE settlements SET amount_tzs = 100` was **blocked** with:
  `Settlement records are immutable; mutation or deletion is forbidden on settlements`
- **Trigger Test 3 (`plan_versions_immutability_trigger` from Migration `0005`):** Direct `UPDATE plan_versions SET duration_value = 999` was **blocked** with:
  `Plan versions are immutable; mutations or deletions are forbidden on plan_versions`

---

## 6.3 Performance and Latency Analysis

1. **Full-Table Scan on `catalog_grant_revocations` (`FND-008`):**
   - `CommercialAccessService.getCustomerLibrary` ([commercial-access.service.ts:418](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/backend/src/modules/commercial/services/commercial-access.service.ts#L418)) loads the entire `catalog_grant_revocations` table into Node.js memory on every customer library call instead of filtering `WHERE order_id IN (...)`.
2. **Row-by-Row `to_tsvector` Computation on Search (`FND-006`):**
   - `CustomerCatalogService.searchTitles` computes `to_tsvector` twice per row (once in `WHERE`, once in `SELECT ts_rank(...)`) alongside two `ILIKE '%...%'` predicates without a GIN or trigram index.
3. **Database Connection Pool Sizing:**
   - [database.module.ts:28-33](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/backend/src/infrastructure/database/database.module.ts#L28-L33) configures `pg.Pool` with `max: 20`, `idleTimeoutMillis: 30000`, `connectionTimeoutMillis: 5000`, and implements `OnModuleDestroy` (`await this.pool.end()`).

---

## 6.4 Code Quality and Maintainability

1. **Test Suite Blind Spot on Commercial Fulfillment (`FND-001`):**
   - `backend/tests/phase4/fulfillment-and-entitlements.integration.test.ts` tested `PaymentService` and `FulfillmentService` in isolation by manually calling `fulfillmentService.processFulfillmentForOrder(order.id)` in the test file after payment settlement, masking the fact that no production code or background worker ever triggers fulfillment!
2. **Weak Schema Alignment Verification Script (`FND-014`):**
   - [backend/scripts/verify-schema-alignment.mjs](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/backend/scripts/verify-schema-alignment.mjs) only compares table names (`pgTable("name")` regex vs `information_schema.tables`), completely missing missing indexes (`auth_tokens_user_type_idx`) and column type mismatches (`plan_versions.download_limit_type` defined as `varchar` in Drizzle vs `enum` in SQL).
3. **Cross-Platform Build/Test Portability Defects (`FND-016`):**
   - `backend/package.json:14` uses Unix `cp -R`, and `backend/scripts/run-tests.mjs:15` hardcodes `pnpm.cmd` on Windows.

---

## 6.5 Reliability and Operational Readiness

1. **Health Endpoints (`HealthController`):**
   - `GET /health/live` returns process uptime; `GET /health/ready` executes `SELECT 1` against PostgreSQL and returns `HTTP 503` if the database is unreachable.
2. **Graceful Shutdown:**
   - `main.ts:15` calls `app.enableShutdownHooks()`, and `DatabaseModule`, `EmailOutboxWorker`, and `PaymentReconciliationWorker` implement `OnModuleDestroy`.
3. **Missing Fulfillment Worker (`FND-001`):**
   - While `EmailOutboxWorker` and `PaymentReconciliationWorker` exist, there is no `FulfillmentWorker` to process `PENDING` or `FAILED_RETRYABLE` rows in `fulfillments`.
4. **Operational Runbooks:**
   - `docs/operations/BACKUP-RESTORE-DR-RUNBOOK.md` and `backend/docs/operations/EMAIL_OUTBOX_OPERATIONS.md` are well-structured, though `backend/README.md` and `backend/docs/PROJECT_STATE.md` are severely outdated (`FND-016`).

---

## 6.6 Privacy, Accessibility and Legal Compliance

1. **Missing Server-Side Persistence & Validation of 18+ Age & Terms Consent (`FND-015`):**
   - `docs/legal/LEGAL_REQUIREMENTS_AND_OPEN_DECISIONS.md` and `RegisterForm.tsx` require users to declare they are 18+ (`isAgeDeclared`) and accept the Terms of Service & Privacy Policy (`isTermsAccepted`). However, `RegisterForm.tsx` only validates these checkboxes in browser state and sends `{ email, password }` to `POST /api/v1/auth/register`. Neither `RegisterDto` nor the `users` table validates or records consent timestamps.
2. **Broken Self-Service Account Deletion Flow (`FND-015`):**
   - `/account-deletion` ([src/app/account-deletion/page.tsx:90-93](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/src/app/account-deletion/page.tsx#L90-L93)) instructs customers to navigate to `/account/security`, scroll to the Danger Zone, re-enter their password, and click "Delete My Account".
   - However, `/account/security` ([src/app/account/security/page.tsx:316-322](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/src/app/account/security/page.tsx#L316-L322)) contains no deletion form or modal—only a link pointing back to `/account-deletion`! And no customer self-service deletion endpoint exists in `IdentityModule`.
3. **Unresolved Legal Placeholders in Drafts (`docs/legal/*`):**
   - `docs/legal/LEGAL_REQUIREMENTS_AND_OPEN_DECISIONS.md` explicitly notes that `[COMPANY_LEGAL_NAME]`, `[REGISTRATION_NUMBER]`, and `[DPO_CONTACT_EMAIL]` remain open Product Owner / Legal Counsel items prior to public commercial launch.
