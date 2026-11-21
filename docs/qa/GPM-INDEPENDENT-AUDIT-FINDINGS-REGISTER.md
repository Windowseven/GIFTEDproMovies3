# GIFTEDproMovies3 — Independent Audit Findings Register (Stage 3)

- **Mission ID:** `GPM-INDEPENDENT-ENTERPRISE-AUDIT`
- **Stage:** Stage 3 — Findings Consolidation (Up to Mandatory Human Review Gate in Section 8)
- **Audit Lead Consolidation Note:** All findings below have been cross-examined across the 11 analytical workstreams, deduplicated, grouped by root cause, and ranked by severity. No application source code, database migration, or configuration has been modified prior to Product Owner review.

---

## 1. Executive Summary Table of Findings

| Finding ID | Severity | Category | Confidence | Department | Title | Frozen Invariant Impact? |
| :--- | :---: | :---: | :---: | :--- | :--- | :---: |
| **FND-001** | **CRITICAL** | `FUNCTIONAL` / `RELIABILITY` | `CONFIRMED` | Dept 3 (Backend/API) & Dept 2 (Functional QA) | Payment Settlement Enqueues `PENDING` Fulfillment But Never Executes Fulfillment or Emits `PaymentSettledEvent` in Runtime | No (Code-level fix in `CommercialModule`) |
| **FND-002** | **CRITICAL** | `FRONTEND` / `FUNCTIONAL` | `CONFIRMED` | Dept 8 (Frontend QA) & Dept 2 (Functional QA) | `LipaModal.tsx` Checkout Selects First Arbitrary Active Offer and Falsely Declares `"Payment Confirmed!"` on Polling Timeout | No (Code-level fix in `src/`) |
| **FND-003** | **HIGH** | `SECURITY` / `FUNCTIONAL` | `CONFIRMED` | Dept 5 (AppSec) & Dept 3 (Backend/API) | Webhook HMAC Signatures Computed Over Re-serialized `JSON.stringify(...)` Instead of Raw Request Bytes + Hardcoded Non-Prod Secrets | No (Code-level fix in `CommercialModule` / `MediaModule`) |
| **FND-004** | **HIGH** | `FRONTEND` / `FUNCTIONAL` | `CONFIRMED` | Dept 8 (Frontend QA) & Dept 11 (Release Assurance) | 15 Frontend Pages/Components Still Import Static Mock Data (`customerData.ts`, `mediaTeamData.ts`) and Use Fake Upload Progress Bars | No (Code-level fix in `src/`) |
| **FND-005** | **HIGH** | `FUNCTIONAL` / `FRONTEND` | `CONFIRMED` | Dept 3 (Backend/API) & Dept 8 (Frontend QA) | Missing Backend Staff Catalog Listing Endpoint Causes `draft`/`pending_review` Movies to Disappear in Admin & Media Team Studio + Broken `/admin/pricing` Filter | No (Code-level fix in `CatalogModule` & `src/`) |
| **FND-006** | **HIGH** | `DATABASE` / `FUNCTIONAL` | `CONFIRMED` | Dept 4 (PostgreSQL Eng) & Dept 2 (Functional QA) | Full-Text Search (`searchTitles`) Keyset Cursor Omits `rank` (Skipping Results Across Pages) and Performs `Seq Scan` (`11.43 ms` on 500 rows) | **Yes** for GIN index (Migrations `0000`–`0013` frozen); **No** for cursor logic fix |
| **FND-007** | **MEDIUM** | `FRONTEND` / `SECURITY` | `CONFIRMED` | Dept 8 (Frontend QA) & Dept 5 (AppSec) | `AuthContext.register` Falsely Sets Frontend `status = 'AUTHENTICATED'` for Unverified Accounts Without a Server Session | No (Code-level fix in `AuthContext.tsx`) |
| **FND-008** | **MEDIUM** | `PERFORMANCE` / `DATABASE` | `CONFIRMED` | Dept 6 (Performance) & Dept 4 (PostgreSQL Eng) | Unfiltered Full-Table Scan on `catalog_grant_revocations` in `CommercialAccessService.getCustomerLibrary` | No (Code-level query fix) |
| **FND-009** | **MEDIUM** | `FUNCTIONAL` | `CONFIRMED` | Dept 3 (Backend/API) & Dept 2 (Functional QA) | `MediaService.getDownloadLicenses` Returns Duplicate `CATALOG` License Rows After Subscription Renewals | No (Code-level query fix) |
| **FND-010** | **MEDIUM** | `DATABASE` / `PERFORMANCE` | `CONFIRMED` | Dept 4 (PostgreSQL Eng) & Dept 6 (Performance) | 12 Unindexed Foreign Key Columns (`auth_tokens.user_id`, `download_attempts.order_id`, etc.) and Missing Composite Indexes Verified on PostgreSQL 18.6 | **Yes** (Migrations `0000`–`0013` are frozen; requires PO decision) |
| **FND-011** | **MEDIUM** | `SECURITY` / `FUNCTIONAL` | `CONFIRMED` | Dept 5 (AppSec) & Dept 8 (Frontend QA) | Google OAuth Error Redirect Targets Non-Existent `/auth/login` Route (`404`) and State HMAC Key Concatenates `databaseUrl` with Static Fallback | No (Code-level fix in `GoogleAuthService`) |
| **FND-012** | **MEDIUM** | `FUNCTIONAL` / `MAINTAINABILITY` | `CONFIRMED` | Dept 3 (Backend/API) | `AccountController.getUser` Throws Generic `Error("User not found")`, Returning HTTP `500 INTERNAL_ERROR` Instead of `404` | No (Code-level fix in `account.controller.ts`) |
| **FND-013** | **MEDIUM** | `RELIABILITY` / `SECURITY` | `CONFIRMED` | Dept 3 (Backend/API) & Dept 5 (AppSec) | `PalmPesa` Failure Webhook Collapses `CANCELLED`/`EXPIRED` Statuses to `FAILED` and Emits Duplicate Audit Events on Replay | No (Code-level fix in `payment.service.ts`) |
| **FND-014** | **MEDIUM** | `DATABASE` / `MAINTAINABILITY` | `CONFIRMED` | Dept 4 (PostgreSQL Eng) & Dept 7 (Code Quality) | Drizzle Schema vs. Frozen SQL Migration Drift (`auth_tokens_user_type_idx`, `plan_versions.download_limit_type`) Masked by Table-Name-Only Verifier | **Yes** if altering migrations; **No** if aligning Drizzle schema & verifier |
| **FND-015** | **MEDIUM** | `COMPLIANCE` / `FUNCTIONAL` | `CONFIRMED` | Dept 10 (Privacy/Legal) & Dept 8 (Frontend QA) | Client-Only 18+ Age & Terms Consent Check (Not Validated or Recorded by Backend) & Circular `/account-deletion` ↔ `/account/security` Loop | Depends on whether DB columns or `audit_events` metadata is used |
| **FND-016** | **LOW** | `MAINTAINABILITY` / `OPERATIONS` | `CONFIRMED` | Dept 9 (DevOps) & Dept 7 (Code Quality) | Windows Cross-Platform Build/Test Script Failures (`cp -R`, `pnpm.cmd`) & Outdated `backend/README.md` / `PROJECT_STATE.md` | No (Script & doc fix) |

---

## 2. Inter-Department Challenge & Debate Records

### Debate 1: Dept 2 (Functional QA) vs. Dept 3 (Backend Engineering) on Commercial Fulfillment (`FND-001`)
- **Initial Assumption (Dept 3):** `FulfillmentService` has complete transactional logic for both targeted entitlements (`processFulfillmentForOrder`) and catalog grants (`fulfillCatalogOrder`), and `tests/phase4/fulfillment-and-entitlements.integration.test.ts` passes.
- **Challenge (Dept 2 & Dept 11):** Passing unit/integration tests on `FulfillmentService` do not prove end-to-end runtime execution. When tracing `POST /api/v1/commercial/webhooks/palmpesa`, `POST /api/v1/commercial/webhooks/clickpesa`, and `POST /api/v1/commercial/payment-attempts/:id/simulate-confirm`, every single method stops after calling `fulfillmentService.enqueueFulfillment(tx, order.id)`. Where is the caller of `processFulfillmentForOrder` or `processPendingBatch`?
- **Audit Lead Resolution:** Confirmed `CRITICAL` defect (`FND-001`). There is zero runtime caller in `backend/src/`. Furthermore, `FulfillmentService.processNextPendingFulfillment` filters `o.target_kind IN ('MOVIE', 'SERIES', 'SEASON', 'EPISODE')`, excluding `'CATALOG'` orders!

### Debate 2: Dept 4 (PostgreSQL Engineering) vs. Dept 1 (Governance) on Missing Database Indexes (`FND-006`, `FND-010`, `FND-014`)
- **Initial Proposal (Dept 4):** Create migration `0014` to add the missing `auth_tokens_user_type_idx` index, foreign-key indexes on `download_attempts`, and a GIN index on `content` for full-text search.
- **Challenge (Dept 1 — Project Governance):** Section 3 Protected Invariant #3 explicitly states: *"Migrations 0000–0013 are frozen. Exactly 14 migration SQL files are expected. No migration 0014 is authorized."*
- **Audit Lead Resolution:** Recorded the exact trade-offs in `FND-006`, `FND-010`, and `FND-014`. Code-level query optimizations (e.g., fixing the `searchTitles` keyset cursor, filtering `catalog_grant_revocations` by `order_id`, and using existing indexes where possible) can be performed without touching migrations `0000`–`0013`, whereas any index addition requires explicit Product Owner authorization on how to handle the frozen migration invariant.

---

## 3. Detailed Findings Register (All 16 Mandatory Fields Per Finding)

---

### `FND-001` — Payment Settlement Enqueues `PENDING` Fulfillment But Never Executes Fulfillment or Emits `PaymentSettledEvent` in Runtime

1. **Finding ID:** `FND-001`
2. **Title:** Payment Settlement Enqueues `PENDING` Fulfillment But Never Executes Fulfillment or Emits `PaymentSettledEvent` in Runtime
3. **Department:** Department 3 (Backend and API Engineering) & Department 2 (Functional Quality Assurance)
4. **Category:** `FUNCTIONAL`
5. **Severity:** `CRITICAL`
6. **Confidence:** `CONFIRMED`
7. **Affected component(s):** `PaymentService`, `FulfillmentService`, `ReconciliationService`, `CommercialModule`, `NotificationsEventListener`
8. **File path(s) and line reference(s):**
   - [backend/src/modules/commercial/services/payment.service.ts](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/backend/src/modules/commercial/services/payment.service.ts#L721) (lines `721`, `1370`, `1759`, `1958`)
   - [backend/src/modules/commercial/services/reconciliation.service.ts](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/backend/src/modules/commercial/services/reconciliation.service.ts#L545) (line `545`)
   - [backend/src/modules/commercial/services/fulfillment.service.ts](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/backend/src/modules/commercial/services/fulfillment.service.ts#L86-L185) (lines `86-185`)
   - [backend/src/modules/notifications/notifications-event.listener.ts](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/backend/src/modules/notifications/notifications-event.listener.ts#L28) (line `28`)
9. **Exact reproduction steps:**
   1. Create a customer order via `POST /api/v1/commercial/orders` and initiate a payment attempt via `POST /api/v1/commercial/orders/:orderId/payment-attempts`.
   2. Settle the payment via `POST /api/v1/commercial/payment-attempts/:attemptId/simulate-confirm` or `POST /api/v1/commercial/webhooks/palmpesa` / `clickpesa`.
   3. Query `GET /api/v1/commercial/me/entitlements` or `GET /api/v1/commercial/me/library`, and inspect `fulfillments`, `entitlements`, `catalog_grants`, and `notifications` in PostgreSQL.
10. **Expected behavior:** Settling a payment transitions `orders.status` to `'PAID'`, executes fulfillment to transition `fulfillments.status` to `'COMPLETED'`, grants the customer an `ACTIVE` row in `entitlements` (and `catalog_grants` for `CATALOG` orders), and emits `PaymentSettledEvent` so the customer receives a payment confirmation notification.
11. **Actual behavior:** `orders.status` becomes `'PAID'` and a row in `fulfillments` is created with `status = 'PENDING'`, but `fulfillmentService.processFulfillmentForOrder(...)` is never called anywhere in runtime, no background fulfillment worker exists, `processNextPendingFulfillment` (line `133`) excludes `'CATALOG'` orders (`AND o.target_kind IN ('MOVIE', 'SERIES', 'SEASON', 'EPISODE')`), and `PaymentSettledEvent` is never emitted. The customer never receives their purchased movie, series, or subscription entitlement!
12. **Root cause:** `PaymentService` only called `this.fulfillmentService.enqueueFulfillment(tx, order.id)` inside the settlement transaction, assuming either synchronous post-enqueue execution or a background worker would call `processFulfillmentForOrder`, which was never wired up. Integration tests in `tests/phase4/fulfillment-and-entitlements.integration.test.ts` masked this by manually calling `fulfillmentService.processFulfillmentForOrder(order.id)` from the test script.
13. **Business/user/security impact:** **100% of paying customers receive no access (`entitlements`/`catalog_grants`) after paying.** Complete failure of the commercial monetization pipeline.
14. **Proposed remediation options:**
    - **Option A (Recommended):** Invoke `await this.fulfillmentService.processFulfillmentForOrder(order.id)` immediately after payment settlement in `PaymentService` (`simulateConfirmPayment`, `processClickPesaWebhook`, `processPalmPesaWebhook`, `reconcilePaymentAttempt`) and `ReconciliationService.repairMissingSettlement`, emit `PaymentSettledEvent`, include `'CATALOG'` in `FulfillmentService.processNextPendingFulfillment`, and register a background `FulfillmentWorker` to retry any `PENDING` / `FAILED_RETRYABLE` fulfillments.
    - **Option B:** Rely solely on an asynchronous polling `FulfillmentWorker` (introduces polling delay between payment confirmation and library unlock).
15. **Risks and tradeoffs of remediation:** Option A provides immediate synchronous entitlement activation upon settlement while keeping the outbox/fulfillment table and background worker as a resilient retry safety net if an unexpected transient error occurs.
16. **Whether human authorization is required before fixing:** **Yes** (Mandatory Human Review Gate per Section 8).

---

### `FND-002` — `LipaModal.tsx` Checkout Selects First Arbitrary Active Offer and Falsely Declares `"Payment Confirmed!"` on Polling Timeout

1. **Finding ID:** `FND-002`
2. **Title:** `LipaModal.tsx` Checkout Selects First Arbitrary Active Offer and Falsely Declares `"Payment Confirmed!"` on Polling Timeout
3. **Department:** Department 8 (Frontend and Integration Quality Assurance) & Department 2 (Functional Quality Assurance)
4. **Category:** `FRONTEND`
5. **Severity:** `CRITICAL`
6. **Confidence:** `CONFIRMED`
7. **Affected component(s):** `LipaModal`, `CustomerContext`, Movie/Series/Subscription Purchase Flows
8. **File path(s) and line reference(s):**
   - [src/components/customer/LipaModal.tsx](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/src/components/customer/LipaModal.tsx#L97-L162) (lines `97-106`, `121`, `154-158`)
   - [src/context/CustomerContext.tsx](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/src/context/CustomerContext.tsx#L28-L55) (lines `28-55`)
9. **Exact reproduction steps:**
   1. Open any movie detail page (`/movies/[slug]`) or subscription page (`/subscriptions`) and click the purchase/rent button to open `LipaModal`.
   2. Observe that `openLipa({ title, price, type, contentId })` does not pass an `offerId`.
   3. Submit a phone number in `LipaModal`: lines `97-106` call `commercialApi.listOffers()` and select `offers.find(o => o.status === 'active')` (the first active offer in the array, regardless of `contentId` or `targetKind`).
   4. Do not approve the mobile money prompt and wait 60 seconds (`30` polling attempts × `2000ms`): at line `154` (`else if (attempts >= 30)`), `LipaModal` calls `setStep('success')`.
10. **Expected behavior:**
    - `LipaModal` must match the offer to the specific target (`targetKind === 'MOVIE' && targetMovieContentId === contentId`, or the specific subscription offer), and fail closed with a clear error if no matching active offer exists for that title.
    - When polling times out after 30 attempts without `currentOrder.status === 'PAID'`, `LipaModal` must transition to a timeout/pending or error state, never `setStep('success')`.
11. **Actual behavior:**
    - Customers are billed for and ordered the wrong product (whichever offer happens to be first in `listOffers()`).
    - Unpaid or timed-out payment attempts transition to `step === 'success'` after 60 seconds, displaying *"Payment Confirmed! Your digital access to ... has been unlocked in your library"*.
    - Line `121` reads `order.orderReference` (which does not exist on backend `OrderRecord`), always displaying `'ORD-VERIFIED'`.
12. **Root cause:** Incomplete frontend integration in `LipaModal.tsx` where fallback offer selection ignored `contentId`/`type` and polling timeout falsely triggered `setStep('success')`.
13. **Business/user/security impact:** Customers purchase the wrong title/plan and are shown fake payment confirmations when payments time out or remain pending.
14. **Proposed remediation options:**
    - Match offers by `offerId` (when explicitly provided) or by exact `targetKind` + `targetMovieContentId` / `targetSeriesContentId` / `targetSeasonId` / `targetEpisodeId` (or `CATALOG` for subscriptions), throwing a clear user-facing error if no active offer is configured for the selected item.
    - On polling timeout (`attempts >= 30`), set an explicit pending/timeout error message and keep the user on a retry/check-orders screen instead of `setStep('success')`.
    - Use `order.id` instead of non-existent `order.orderReference`.
15. **Risks and tradeoffs of remediation:** None; strictly fixes broken checkout target selection and false payment confirmation UI.
16. **Whether human authorization is required before fixing:** **Yes** (Mandatory Human Review Gate per Section 8).

---

### `FND-003` — Webhook HMAC Signatures Computed Over Re-serialized `JSON.stringify(...)` Instead of Raw Request Bytes + Hardcoded Non-Prod Secrets

1. **Finding ID:** `FND-003`
2. **Title:** Webhook HMAC Signatures Computed Over Re-serialized `JSON.stringify(...)` Instead of Raw Request Bytes + Hardcoded Non-Prod Secrets
3. **Department:** Department 5 (Application Security and Penetration Testing) & Department 3 (Backend and API Engineering)
4. **Category:** `SECURITY`
5. **Severity:** `HIGH`
6. **Confidence:** `CONFIRMED`
7. **Affected component(s):** `CommercialWebhooksController`, `PaymentService`, `StaffMediaController`, `MediaService`, `configureHttpApplication`
8. **File path(s) and line reference(s):**
   - [backend/src/modules/commercial/controllers/commercial-webhooks.controller.ts](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/backend/src/modules/commercial/controllers/commercial-webhooks.controller.ts#L50-L56) (lines `50-56`)
   - [backend/src/modules/commercial/services/payment.service.ts](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/backend/src/modules/commercial/services/payment.service.ts#L1172-L1185) (lines `1172-1185`, `1453-1459`)
   - [backend/src/modules/media/media.service.ts](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/backend/src/modules/media/media.service.ts#L285-L305) (lines `285-305`)
9. **Exact reproduction steps:**
   1. Send a valid `POST /api/v1/commercial/webhooks/palmpesa` payload formatted with pretty-printed whitespace or non-V8 key ordering signed with the valid HMAC over the raw HTTP body bytes.
   2. Fastify parses the JSON body into an object; `handlePalmPesaWebhook` passes `request.body ?? dto` to `processPalmPesaWebhook`, which calls `JSON.stringify(rawPayload)` at line `1455` and rejects the valid signature with `401 INVALID_WEBHOOK_SIGNATURE`.
   3. Inspect `payment.service.ts:1175` and `media.service.ts:288`: when `APP_ENV` is `"development"` or `"staging"` (`!== "production"`) and the secret env var is unset, the code falls back to hardcoded secrets `"test-clickpesa-webhook-secret-32-chars-minimum"` and `"test-transcode-webhook-secret-32-chars-min"`.
10. **Expected behavior:**
    - Webhook HMAC verification must use the exact raw request body string/buffer (`request.rawBody`) when available, and fallback secrets must only be permitted when `APP_ENV === "test"`.
11. **Actual behavior:**
    - `PalmPesa` and `Transcode` webhooks compute HMAC over re-serialized `JSON.stringify(...)`, breaking interoperability with real external webhook senders whose JSON formatting differs from V8's `JSON.stringify`.
    - Non-production environments (`staging`, `development`) accept webhooks signed with hardcoded source-code secrets if env vars are omitted.
12. **Root cause:** `handlePalmPesaWebhook` and `handleTranscodeWebhook` did not capture/pass `request.rawBody`, and fallback secret checks tested `this.config.appEnv === "production"` instead of `this.config.appEnv !== "test"`.
13. **Business/user/security impact:** Forged webhook risk in `staging`/`development` environments and broken real-world `PalmPesa`/`Transcode` webhook verification in production.
14. **Proposed remediation options:**
    - Preserve raw body bytes on Fastify webhook requests (or pass `request.rawBody`) and verify HMAC against the raw body string, while Restricting fallback test webhook secrets strictly to `this.config.appEnv === "test"`.
15. **Risks and tradeoffs of remediation:** Ensure existing test suites (which run with `APP_ENV=test`) continue to work seamlessly.
16. **Whether human authorization is required before fixing:** **Yes** (Mandatory Human Review Gate per Section 8).

---

### `FND-004` — 15 Frontend Pages/Components Still Import Static Mock Data (`customerData.ts`, `mediaTeamData.ts`) and Use Fake Upload Progress Bars

1. **Finding ID:** `FND-004`
2. **Title:** 15 Frontend Pages/Components Still Import Static Mock Data (`customerData.ts`, `mediaTeamData.ts`) and Use Fake Upload Progress Bars
3. **Department:** Department 8 (Frontend and Integration Quality Assurance) & Department 11 (Independent Verification and Release Assurance)
4. **Category:** `FRONTEND`
5. **Severity:** `HIGH`
6. **Confidence:** `CONFIRMED`
7. **Affected component(s):** Customer Subscriptions, Countries, Series Pages; Media Team Studio Pages & `MediaUploadModal`; `mediaTeamRepository`
8. **File path(s) and line reference(s):**
   - [src/app/subscriptions/page.tsx](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/src/app/subscriptions/page.tsx#L9) (line `9`)
   - [src/app/countries/page.tsx](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/src/app/countries/page.tsx#L10) (line `10`)
   - [src/app/countries/[slug]/page.tsx](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/src/app/countries/%5Bslug%5D/page.tsx#L12) (line `12`)
   - [src/app/series/page.tsx](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/src/app/series/page.tsx#L10) (line `10`)
   - [src/app/series/[slug]/page.tsx](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/src/app/series/%5Bslug%5D/page.tsx#L11) (line `11`)
   - [src/components/media-team/MediaUploadModal.tsx](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/src/components/media-team/MediaUploadModal.tsx#L36-L66) (lines `36-66`)
   - [src/app/media-team/movies/new/page.tsx](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/src/app/media-team/movies/new/page.tsx#L22-L26) (lines `22-26`, `411`, `477`)
   - [src/lib/repositories/mediaTeamRepository.ts](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/src/lib/repositories/mediaTeamRepository.ts#L146-L159) (lines `146-159`)
9. **Exact reproduction steps:**
   1. Open `/subscriptions`, `/countries`, `/countries/[slug]`, `/series`, or `/series/[slug]` in the customer app: observe hardcoded mock plans, mock countries, and mock series from `@/data/mock/customerData` instead of database records.
   2. Open `MediaUploadModal` in Media Team Studio and select a file: observe a fake `setInterval` progress bar (`Math.random() * 15`) with zero network calls to `/api/v1/staff/media/upload-intent`.
10. **Expected behavior:** All customer and staff pages must query live backend APIs (`catalogApi`, `commercialApi`, `staffCatalogApi`, `staffMediaApi`) and reflect actual PostgreSQL state.
11. **Actual behavior:** 15 frontend files render hardcoded mock data or simulated timers, directly contradicting `docs/qa/GPM-MOCK-ELIMINATION-VERIFICATION.md`.
12. **Root cause:** Incomplete frontend refactoring during earlier development phases; mock imports were removed from only a subset of pages while leaving 15 files bound to `src/data/mock/*`.
13. **Business/user/security impact:** Customers see nonexistent series, countries, and subscription pricing; Media Team operators believe they are uploading media files when nothing is sent to the backend.
14. **Proposed remediation options:**
    - Wire `/subscriptions` to `commercialApi.listOffers()`, `/countries` and `/countries/[slug]` to `catalogApi.getTaxonomies()` and `catalogApi.listTitles({ country })`, and `/series` and `/series/[slug]` to `catalogApi.listTitles({ contentType: 'series' })` and `catalogApi.getTitleBySlug(slug)`.
    - Wire Media Team pages to live taxonomies (`catalogApi.getTaxonomies()`), wire `mediaTeamRepository.createMovie` to persist `categoryIds`, `countryIds`, `movie_editions`, and review submission, and wire `MediaUploadModal.tsx` to `staffMediaApi.createUploadIntent` + `completeUpload`.
15. **Risks and tradeoffs of remediation:** Requires careful alignment of frontend TypeScript interfaces with backend DTO responses.
16. **Whether human authorization is required before fixing:** **Yes** (Mandatory Human Review Gate per Section 8).

---

### `FND-005` — Missing Backend Staff Catalog Listing Endpoint Causes `draft`/`pending_review` Movies to Disappear in Admin & Media Team Studio + Broken `/admin/pricing` Filter

1. **Finding ID:** `FND-005`
2. **Title:** Missing Backend Staff Catalog Listing Endpoint Causes `draft`/`pending_review` Movies to Disappear in Admin & Media Team Studio + Broken `/admin/pricing` Filter
3. **Department:** Department 3 (Backend and API Engineering) & Department 8 (Frontend and Integration Quality Assurance)
4. **Category:** `FUNCTIONAL`
5. **Severity:** `HIGH`
6. **Confidence:** `CONFIRMED`
7. **Affected component(s):** `StaffCatalogController`, `StaffCatalogService`, `staffCatalogApi`, `adminRepository`, `mediaTeamRepository`, `/admin/pricing`
8. **File path(s) and line reference(s):**
   - [backend/src/modules/catalog/controllers/staff-catalog.controller.ts](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/backend/src/modules/catalog/controllers/staff-catalog.controller.ts#L1-L265)
   - [src/lib/repositories/adminRepository.ts](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/src/lib/repositories/adminRepository.ts#L174) (lines `174`, `793-805`)
   - [src/lib/repositories/mediaTeamRepository.ts](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/src/lib/repositories/mediaTeamRepository.ts#L80) (line `80`)
   - [src/app/admin/pricing/page.tsx](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/src/app/admin/pricing/page.tsx#L60-L61) (lines `60-61`)
9. **Exact reproduction steps:**
   1. Create a new movie via `POST /api/v1/staff/catalog/movies` (which creates it with `status = 'draft'`).
   2. Navigate to `/media-team/movies` or `/admin/movies`: both call `catalogApi.listTitles()` (`GET /api/v1/catalog/titles`), which filters `WHERE status = 'published'`. The newly created `draft` movie is missing!
   3. Navigate to `/admin/pricing`: lines `60-61` filter `rates.filter(r => r.id.startsWith("ppv-movie"))` and `rates.filter(r => r.id.startsWith("ppv-series"))`, while `adminRepository.getPPVRates()` returns `id: "ppv-48h"`, resulting in 0 rate cards rendered.
10. **Expected behavior:** Staff and Admins must be able to list and inspect catalog items across all workflow statuses (`draft`, `pending_review`, `published`, `unpublished`, `archived`), and `/admin/pricing` must display and manage actual commercial offers/plans.
11. **Actual behavior:** Only `published` items are visible in staff/admin movie lists, and `/admin/pricing` renders empty PPV rate sections.
12. **Root cause:** `StaffCatalogController` only implemented `GET /api/v1/staff/catalog/review-queue` (`pending_review` only) and omitted a general staff catalog listing/detail endpoint (`GET /api/v1/staff/catalog` and `GET /api/v1/staff/catalog/:contentId`).
13. **Business/user/security impact:** Media Team and Admin operators cannot view or edit `draft`, `unpublished`, or `archived` content items from the UI.
14. **Proposed remediation options:**
    - Add `GET /api/v1/staff/catalog` and `GET /api/v1/staff/catalog/:contentId` (guarded by `SessionGuard`, `RolesGuard("admin", "media_team")`, `CapabilitiesGuard("catalog.read")`) to `StaffCatalogController` and `StaffCatalogService`, and wire `adminRepository` and `mediaTeamRepository` to use them.
    - Fix `/admin/pricing` and `adminRepository` to align PPV rate IDs and bind to live commercial offers/plans.
15. **Risks and tradeoffs of remediation:** Additive staff read endpoints do not alter database schema or public catalog invariants.
16. **Whether human authorization is required before fixing:** **Yes** (Mandatory Human Review Gate per Section 8).

---

### `FND-006` — Full-Text Search (`searchTitles`) Keyset Cursor Omits `rank` (Skipping Results Across Pages) and Performs `Seq Scan` (`11.43 ms` on 500 rows)

1. **Finding ID:** `FND-006`
2. **Title:** Full-Text Search (`searchTitles`) Keyset Cursor Omits `rank` (Skipping Results Across Pages) and Performs `Seq Scan` (`11.43 ms` on 500 rows)
3. **Department:** Department 4 (PostgreSQL Database Engineering) & Department 2 (Functional Quality Assurance)
4. **Category:** `DATABASE`
5. **Severity:** `HIGH`
6. **Confidence:** `CONFIRMED`
7. **Affected component(s):** `CustomerCatalogService.searchTitles`, `content` table indexes
8. **File path(s) and line reference(s):**
   - [backend/src/modules/catalog/services/customer-catalog.service.ts](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/backend/src/modules/catalog/services/customer-catalog.service.ts#L648-L735) (lines `648-735`)
9. **Exact reproduction steps:**
   1. Seed 500 published movies in PostgreSQL 18.6 (`giftedpro_audit_test`) and run `EXPLAIN (ANALYZE, BUFFERS)` on the `searchTitles` query (`customer-catalog.service.ts:668-695`).
   2. Observe `Seq Scan on content c (actual time=0.403..11.252 rows=500.00 loops=1)` (`Execution Time: 11.429 ms`, 168x slower than `listTitles`).
   3. Request Page 1 (`limit=10`) of a search query where item #10 has `rank = 0.09` and `published_at = 2026-01-01`, while item #11 has `rank = 0.06` and `published_at = 2026-02-01`.
   4. Pass `nextCursor` (which encodes only `publishedAt: 2026-01-01, id`) to Page 2: the `WHERE` clause filters `c.published_at < '2026-01-01'`, **skipping item #11** because its `published_at` is newer (`2026-02-01`) even though its `rank` (`0.06`) placed it on Page 2!
10. **Expected behavior:** Keyset pagination must use a cursor predicate that matches the exact `ORDER BY` tuple (`(rank DESC, published_at DESC, id DESC)` or `(published_at DESC, id DESC)`), and search should avoid unnecessary redundant `to_tsvector` evaluations.
11. **Actual behavior:** Paginated search results skip or duplicate titles across pages whenever `rank` order diverges from chronological `published_at` order, and PostgreSQL executes a full table scan.
12. **Root cause:** `searchTitles` reused `decodeCatalogCursor` / `encodeCatalogCursor` (which only store `publishedAt` and `id`) while changing the `ORDER BY` clause to `ORDER BY rank DESC, c.published_at DESC, c.id DESC`.
13. **Business/user/security impact:** Broken search pagination accuracy and O(N) CPU/IO scaling under concurrent search traffic.
14. **Proposed remediation options:**
    - **Cursor Fix (No migration needed):** Include `rank` in the search cursor payload (`(rank, publishedAt, id)`) and apply the lexicographical tuple comparison `(rank < :cursorRank OR (rank = :cursorRank AND (c.published_at < :cursorPublishedAt OR (c.published_at = :cursorPublishedAt AND c.id < :cursorId))))` in `CustomerCatalogService.searchTitles`.
    - **Index Option (Requires PO decision on frozen migrations):** If migrations `0000`–`0013` remain strictly frozen, optimize the SQL query structure using a CTE so `to_tsvector` is evaluated once per published row instead of twice; if a future migration is ever authorized by the Product Owner, add a functional GIN index on `to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(original_title, '') || ' ' || coalesce(description, ''))`.
15. **Risks and tradeoffs of remediation:** Fixing the search cursor in `CustomerCatalogService.searchTitles` is 100% self-contained in TypeScript and respects the frozen migration constraint.
16. **Whether human authorization is required before fixing:** **Yes** (Mandatory Human Review Gate per Section 8).

---

### `FND-007` — `AuthContext.register` Falsely Sets Frontend `status = 'AUTHENTICATED'` for Unverified Accounts Without a Server Session

1. **Finding ID:** `FND-007`
2. **Title:** `AuthContext.register` Falsely Sets Frontend `status = 'AUTHENTICATED'` for Unverified Accounts Without a Server Session
3. **Department:** Department 8 (Frontend and Integration Quality Assurance) & Department 5 (Application Security)
4. **Category:** `FRONTEND`
5. **Severity:** `MEDIUM`
6. **Confidence:** `CONFIRMED`
7. **Affected component(s):** `AuthContext.tsx`, `RegisterForm.tsx`
8. **File path(s) and line reference(s):**
   - [src/context/AuthContext.tsx](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/src/context/AuthContext.tsx#L106-L120) (lines `106-120`)
9. **Exact reproduction steps:**
   1. Submit the registration form on `/register`.
   2. `POST /api/v1/auth/register` returns `{ user: { status: 'pending_verification', ... }, verificationRequired: true }` and **does not** set a `gp_session` cookie.
   3. `AuthContext.register` (lines `111-112`) immediately calls `setUser(res.user); setStatus('AUTHENTICATED');`.
10. **Expected behavior:** When `res.verificationRequired` is `true` (or `res.user.status === 'pending_verification'`), `AuthContext.register` must keep `status = 'UNAUTHENTICATED'` and `user = null` until email verification and login complete.
11. **Actual behavior:** The frontend enters an `'AUTHENTICATED'` state with no backend session cookie, causing subsequent authenticated API calls (`notificationsApi`, `commercialApi`) to fail with `401 Unauthorized`.
12. **Root cause:** `AuthContext.register` treated `POST /api/v1/auth/register` as an auto-login endpoint even though the backend requires email verification before login.
13. **Business/user/security impact:** Confusing broken authenticated UI state immediately after registration.
14. **Proposed remediation options:** Do not call `setUser(res.user)` / `setStatus('AUTHENTICATED')` in `AuthContext.register` when `res.verificationRequired` is `true`.
15. **Risks and tradeoffs of remediation:** None; `RegisterForm.tsx` already displays the `"Verify Your Email"` screen upon `register()` resolution.
16. **Whether human authorization is required before fixing:** **Yes** (Mandatory Human Review Gate per Section 8).

---

### `FND-008` — Unfiltered Full-Table Scan on `catalog_grant_revocations` in `CommercialAccessService.getCustomerLibrary`

1. **Finding ID:** `FND-008`
2. **Title:** Unfiltered Full-Table Scan on `catalog_grant_revocations` in `CommercialAccessService.getCustomerLibrary`
3. **Department:** Department 6 (Performance and Reliability Engineering) & Department 4 (PostgreSQL Database Engineering)
4. **Category:** `PERFORMANCE`
5. **Severity:** `MEDIUM`
6. **Confidence:** `CONFIRMED`
7. **Affected component(s):** `CommercialAccessService.getCustomerLibrary`
8. **File path(s) and line reference(s):**
   - [backend/src/modules/commercial/services/commercial-access.service.ts](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/backend/src/modules/commercial/services/commercial-access.service.ts#L416-L420) (lines `416-420`)
9. **Exact reproduction steps:**
   1. Call `GET /api/v1/commercial/me/library` for a customer who has at least one `catalog_grants` row.
   2. Observe line `418`: `const revocations = await this.db.select().from(catalogGrantRevocationsTable);` — no `.where(...)` clause is applied!
10. **Expected behavior:** Query only revocations matching the customer's catalog grant order IDs (`inArray(catalogGrantRevocationsTable.orderId, grantOrderIds)`), which uses the unique index `catalog_grant_revocations_order_id_unique`.
11. **Actual behavior:** Loads every row in `catalog_grant_revocations` across all customers into Node.js memory and filters in JavaScript.
12. **Root cause:** Missing `.where(inArray(catalogGrantRevocationsTable.orderId, grantOrderIds))` in `getCustomerLibrary`.
13. **Business/user/security impact:** Unnecessary memory allocation and full-table scan on every customer library load.
14. **Proposed remediation options:** Add `.where(inArray(catalogGrantRevocationsTable.orderId, customerGrants.map(g => g.orderId)))` to the query at `commercial-access.service.ts:418`.
15. **Risks and tradeoffs of remediation:** Zero risk; converts a full-table scan into an indexed lookup using `catalog_grant_revocations_order_id_unique`.
16. **Whether human authorization is required before fixing:** **Yes** (Mandatory Human Review Gate per Section 8).

---

### `FND-009` — `MediaService.getDownloadLicenses` Returns Duplicate `CATALOG` License Rows After Subscription Renewals

1. **Finding ID:** `FND-009`
2. **Title:** `MediaService.getDownloadLicenses` Returns Duplicate `CATALOG` License Rows After Subscription Renewals
3. **Department:** Department 3 (Backend and API Engineering) & Department 2 (Functional Quality Assurance)
4. **Category:** `FUNCTIONAL`
5. **Severity:** `MEDIUM`
6. **Confidence:** `CONFIRMED`
7. **Affected component(s):** `MediaService.getDownloadLicenses`
8. **File path(s) and line reference(s):**
   - [backend/src/modules/media/media.service.ts](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/backend/src/modules/media/media.service.ts#L1533-L1578) (lines `1533-1578`)
9. **Exact reproduction steps:**
   1. Fulfill an initial `CATALOG` subscription order for a customer, then fulfill a renewal `CATALOG` subscription order for the same customer.
   2. The customer has 1 anchor row in `entitlements` (`target_kind = 'CATALOG'`) and 2 rows in `entitlement_order_effects` (`CREATED` and `EXTENDED`) pointing to `entitlement_id`.
   3. Call `GET /api/v1/media/me/downloads/licenses`: `getDownloadLicenses` inner-joins `entitlements` with `entitlement_order_effects` on `entitlement_id` and returns 2 duplicate `CATALOG` license entries for the same `entitlementId`.
10. **Expected behavior:** Return one active license entry per active entitlement (or per active non-revoked catalog grant), using the latest effective order/grant.
11. **Actual behavior:** Returns duplicate `CATALOG` license objects in `GET /api/v1/media/me/downloads/licenses` after every subscription renewal.
12. **Root cause:** 1-to-many join between `entitlements` and `entitlement_order_effects` without deduplicating by `entitlement.id` (choosing the latest `appliedAt` order effect).
13. **Business/user/security impact:** Duplicate subscription license cards in the customer's offline downloads view and inaccurate quota display.
14. **Proposed remediation options:** Order joined rows by `entitlementOrderEffectsTable.appliedAt DESC` and deduplicate by `entitlement.id` so only the latest governing order effect per entitlement is projected.
15. **Risks and tradeoffs of remediation:** None; preserves single-entitlement semantics per `POD-08`.
16. **Whether human authorization is required before fixing:** **Yes** (Mandatory Human Review Gate per Section 8).

---

### `FND-010` — 12 Unindexed Foreign Key Columns (`auth_tokens.user_id`, `download_attempts.order_id`, etc.) and Missing Composite Indexes Verified on PostgreSQL 18.6

1. **Finding ID:** `FND-010`
2. **Title:** 12 Unindexed Foreign Key Columns (`auth_tokens.user_id`, `download_attempts.order_id`, etc.) and Missing Composite Indexes Verified on PostgreSQL 18.6
3. **Department:** Department 4 (PostgreSQL Database Engineering) & Department 6 (Performance and Reliability Engineering)
4. **Category:** `DATABASE`
5. **Severity:** `MEDIUM`
6. **Confidence:** `CONFIRMED`
7. **Affected component(s):** `auth_tokens`, `download_attempts`, `orders`, `payment_attempts`, `content`, `series_metadata`, `entitlements`, `catalog_grant_revocations`, `user_capabilities`
8. **File path(s) and line reference(s):**
   - [backend/drizzle/migrations/0000_hard_exiles.sql](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/backend/drizzle/migrations/0000_hard_exiles.sql#L1-L72)
   - [backend/drizzle/migrations/0013_phase6_7_supersession_and_downloads.sql](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/backend/drizzle/migrations/0013_phase6_7_supersession_and_downloads.sql#L102-L143)
   - [backend/src/modules/media/media.service.ts](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/backend/src/modules/media/media.service.ts#L1304-L1314) (lines `1304-1314`)
9. **Exact reproduction steps:**
   1. Query `pg_constraint` vs `pg_index` on `giftedpro_audit_test` (PostgreSQL 18.6): 12 foreign keys lack a leading index (`auth_tokens.user_id`, `download_attempts.order_id`, `download_attempts.entitlement_id`, `download_attempts.plan_version_id`, `download_attempts.edition_id`, `download_attempts.episode_id`, `content.submitted_by`, `content.approved_by`, `series_metadata.lead_dj_id`, `entitlements.revoked_by`, `catalog_grant_revocations.revoked_by`, `user_capabilities.granted_by`).
   2. Run `EXPLAIN (ANALYZE, BUFFERS)` on `MediaService.calculateQuotaRemaining` (`SELECT COUNT(*) FROM download_attempts WHERE order_id = $1 ...`): PostgreSQL performs a `Seq Scan on download_attempts` because `download_attempts_customer_order_idx` has `customer_id` as the leading column, not `order_id`.
10. **Expected behavior:** Foreign keys and hot query predicates should be backed by leading B-Tree indexes.
11. **Actual behavior:** `calculateQuotaRemaining` omits `customer_id` from its `WHERE` clause (`WHERE order_id = ${orderId}`), preventing PostgreSQL from using `download_attempts_customer_order_idx` (`(customer_id, order_id)`), and `auth_tokens(user_id)` has no index in `0000_hard_exiles.sql`.
12. **Root cause:**
    1. `MediaService.calculateQuotaRemaining` did not pass `customerId` into its SQL `WHERE` clause (`WHERE customer_id = ${customerId} AND order_id = ${orderId}`), which would immediately allow PostgreSQL to use the existing `download_attempts_customer_order_idx` `(customer_id, order_id)` index without needing any new migration!
    2. `0000_hard_exiles.sql` omitted `CREATE INDEX "auth_tokens_user_type_idx"`.
13. **Business/user/security impact:** Sequential scans on `download_attempts` during download authorization and on `auth_tokens` during email verification cooldown checks.
14. **Proposed remediation options:**
    - **Code-Level Remediation (Zero Migration Impact — Recommended):** Update `MediaService.calculateQuotaRemaining` (`media.service.ts:1294-1318`) to accept `customerId` and filter `WHERE customer_id = ${customerId} AND order_id = ${orderId}`, immediately activating the existing `download_attempts_customer_order_idx` B-Tree index without touching frozen migration `0013`!
    - **Database Index Remediation (Requires PO Decision):** Respect Protected Invariant #3 (do not alter `0000`–`0013` or create `0014` unless explicitly authorized by the Product Owner).
15. **Risks and tradeoffs of remediation:** Passing `customerId` to `calculateQuotaRemaining` eliminates the sequential scan on `download_attempts` while 100% preserving frozen migrations `0000`–`0013`.
16. **Whether human authorization is required before fixing:** **Yes** (Mandatory Human Review Gate per Section 8).

---

### `FND-011` — Google OAuth Error Redirect Targets Non-Existent `/auth/login` Route (`404`) and State HMAC Key Concatenates `databaseUrl` with Static Fallback

1. **Finding ID:** `FND-011`
2. **Title:** Google OAuth Error Redirect Targets Non-Existent `/auth/login` Route (`404`) and State HMAC Key Concatenates `databaseUrl` with Static Fallback
3. **Department:** Department 5 (Application Security) & Department 8 (Frontend QA)
4. **Category:** `SECURITY`
5. **Severity:** `MEDIUM`
6. **Confidence:** `CONFIRMED`
7. **Affected component(s):** `GoogleAuthService`, `IdentityController`
8. **File path(s) and line reference(s):**
   - [backend/src/modules/identity/services/google-auth.service.ts](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/backend/src/modules/identity/services/google-auth.service.ts#L58-L128) (lines `58-60`, `127`)
9. **Exact reproduction steps:**
   1. Trigger an OAuth callback failure on `GET /api/v1/auth/google/callback?error=access_denied`.
   2. `GoogleAuthService.buildErrorRedirect` (`line 127`) redirects the browser to `${this.config.frontendUrl}/auth/login?error=...`.
   3. Next.js returns `404 Not Found` because the login page is at `/login` (`src/app/login/page.tsx`), not `/auth/login`.
10. **Expected behavior:** Redirect OAuth errors to `${this.config.frontendUrl}/login?error=...`, and derive the state HMAC secret from a dedicated secret (`googleClientSecret` or `emailEncryptionKeyHex`) rather than concatenating `databaseUrl`.
11. **Actual behavior:** Redirects users to a `404` page on OAuth failure and couples HMAC signing to `databaseUrl`.
12. **Root cause:** Hardcoded `/auth/login` path in `GoogleAuthService.buildErrorRedirect`.
13. **Business/user/security impact:** Broken user experience when Google OAuth fails or is cancelled.
14. **Proposed remediation options:** Change `/auth/login` to `/login` in `google-auth.service.ts:127` and use `this.config.googleClientSecret || this.config.emailEncryptionKeyHex` for HMAC state signing.
15. **Risks and tradeoffs of remediation:** Update any unit/integration test asserting `/auth/login` redirect URL if applicable.
16. **Whether human authorization is required before fixing:** **Yes** (Mandatory Human Review Gate per Section 8).

---

### `FND-012` — `AccountController.getUser` Throws Generic `Error("User not found")`, Returning HTTP `500 INTERNAL_ERROR` Instead of `404`

1. **Finding ID:** `FND-012`
2. **Title:** `AccountController.getUser` Throws Generic `Error("User not found")`, Returning HTTP `500 INTERNAL_ERROR` Instead of `404`
3. **Department:** Department 3 (Backend and API Engineering)
4. **Category:** `FUNCTIONAL`
5. **Severity:** `MEDIUM`
6. **Confidence:** `CONFIRMED`
7. **Affected component(s):** `AccountController`
8. **File path(s) and line reference(s):**
   - [backend/src/modules/identity/controllers/account.controller.ts](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/backend/src/modules/identity/controllers/account.controller.ts#L31-L34) (lines `31-34`)
9. **Exact reproduction steps:**
   1. Inspect `AccountController.getUser` (`account.controller.ts:32`): `if (!user) { throw new Error("User not found"); }`.
   2. Because `Error` is not an `HttpException`, `ApiExceptionFilter` logs it as an unhandled exception and returns `HTTP 500 INTERNAL_ERROR`.
10. **Expected behavior:** Throw `new NotFoundException({ code: "USER_NOT_FOUND", message: "User not found." })`.
11. **Actual behavior:** Throws untyped `Error`, resulting in `HTTP 500`.
12. **Root cause:** Missing `NotFoundException` use in `AccountController.getUser`.
13. **Business/user/security impact:** False `500` error alerts and improper HTTP status semantics.
14. **Proposed remediation options:** Replace `throw new Error("User not found")` with `throw new NotFoundException({ code: "USER_NOT_FOUND", message: "User not found." })`.
15. **Risks and tradeoffs of remediation:** None.
16. **Whether human authorization is required before fixing:** **Yes** (Mandatory Human Review Gate per Section 8).

---

### `FND-013` — `PalmPesa` Failure Webhook Collapses `CANCELLED`/`EXPIRED` Statuses to `FAILED` and Emits Duplicate Audit Events on Replay

1. **Finding ID:** `FND-013`
2. **Title:** `PalmPesa` Failure Webhook Collapses `CANCELLED`/`EXPIRED` Statuses to `FAILED` and Emits Duplicate Audit Events on Replay
3. **Department:** Department 3 (Backend and API Engineering) & Department 5 (Application Security)
4. **Category:** `RELIABILITY`
5. **Severity:** `MEDIUM`
6. **Confidence:** `CONFIRMED`
7. **Affected component(s):** `PaymentService.processPalmPesaWebhook`
8. **File path(s) and line reference(s):**
   - [backend/src/modules/commercial/services/payment.service.ts](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/backend/src/modules/commercial/services/payment.service.ts#L1768-L1802) (lines `1768-1802`)
9. **Exact reproduction steps:**
   1. Send a `PalmPesa` failure webhook with `paymentStatus: "CANCELLED"` or `"EXPIRED"` twice for the same `payment_attempt`.
   2. Compare `processClickPesaWebhook` (lines `1379-1427`, which maps `"CANCELLED"`/`"EXPIRED"`/`"FAILED"` accurately and returns early with `idempotentReplay: true` when `attempt.status` is already terminal) against `processPalmPesaWebhook` (lines `1768-1802`), which hardcodes `status: "FAILED"` and executes `UPDATE` + `auditService.recordEvent` on every replay.
10. **Expected behavior:** `processPalmPesaWebhook` should map `"CANCELLED"` and `"EXPIRED"` to their respective `payment_attempt_status` enum values and return `idempotentReplay: true` without writing duplicate audit events if the attempt is already in that terminal failure status.
11. **Actual behavior:** Collapses all failure statuses to `"FAILED"` and writes a new `PAYMENT_WEBHOOK_FAILURE` audit event on every webhook retry.
12. **Root cause:** Asymmetric implementation between `processClickPesaWebhook` and `processPalmPesaWebhook`.
13. **Business/user/security impact:** Inaccurate payment attempt failure states (`CANCELLED` vs `FAILED`) and audit log pollution on webhook retries.
14. **Proposed remediation options:** Align `processPalmPesaWebhook`'s failure handling with `processClickPesaWebhook` (`lines 1379-1427`).
15. **Risks and tradeoffs of remediation:** None; improves idempotency and status accuracy.
16. **Whether human authorization is required before fixing:** **Yes** (Mandatory Human Review Gate per Section 8).

---

### `FND-014` — Drizzle Schema vs. Frozen SQL Migration Drift (`auth_tokens_user_type_idx`, `plan_versions.download_limit_type`) Masked by Table-Name-Only Verifier

1. **Finding ID:** `FND-014`
2. **Title:** Drizzle Schema vs. Frozen SQL Migration Drift (`auth_tokens_user_type_idx`, `plan_versions.download_limit_type`) Masked by Table-Name-Only Verifier
3. **Department:** Department 4 (PostgreSQL Database Engineering) & Department 7 (Code Quality and Maintainability)
4. **Category:** `DATABASE`
5. **Severity:** `MEDIUM`
6. **Confidence:** `CONFIRMED`
7. **Affected component(s):** `auth-tokens.schema.ts`, `commercial.schema.ts`, `backend/scripts/verify-schema-alignment.mjs`
8. **File path(s) and line reference(s):**
   - [backend/src/infrastructure/database/schemas/auth-tokens.schema.ts](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/backend/src/infrastructure/database/schemas/auth-tokens.schema.ts#L30) (line `30`)
   - [backend/src/infrastructure/database/schemas/commercial.schema.ts](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/backend/src/infrastructure/database/schemas/commercial.schema.ts#L50) (line `50`)
   - [backend/scripts/verify-schema-alignment.mjs](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/backend/scripts/verify-schema-alignment.mjs#L1-L95)
9. **Exact reproduction steps:**
   1. Compare `auth-tokens.schema.ts:30` (`index("auth_tokens_user_type_idx").on(table.userId, table.tokenType, table.consumedAt)`) with `pg_indexes` in PostgreSQL 18.6 after applying migrations `0000`–`0013`: `auth_tokens_user_type_idx` does not exist.
   2. Compare `commercial.schema.ts:50` (`downloadLimitType: varchar("download_limit_type", { length: 32 })`) with `0005_phase4_plan_primitives.sql:10,29` (`"download_limit_type" "download_limit_type"` enum `'UNIQUE_TITLES' | 'DOWNLOAD_ACTIONS'`).
10. **Expected behavior:** Drizzle schema definitions (`*.schema.ts`) must accurately reflect the actual PostgreSQL column types, enums, and indexes created by the frozen migrations.
11. **Actual behavior:** `commercial.schema.ts` types `download_limit_type` as `varchar(32)` instead of `downloadLimitTypeEnum`, and `verify-schema-alignment.mjs` only checks table names.
12. **Root cause:** Hand-edited SQL migrations (`0005`–`0013`) were written without updating `commercial.schema.ts` to use `pgEnum("download_limit_type", ["UNIQUE_TITLES", "DOWNLOAD_ACTIONS"])`.
13. **Business/user/security impact:** TypeScript allows arbitrary strings for `downloadLimitType` at compile time that fail at runtime with PostgreSQL `invalid input value for enum download_limit_type`.
14. **Proposed remediation options:** Define `export const downloadLimitTypeEnum = pgEnum("download_limit_type", ["UNIQUE_TITLES", "DOWNLOAD_ACTIONS"])` in `commercial.schema.ts:50` and enhance `verify-schema-alignment.mjs` to inspect columns as well as tables.
15. **Risks and tradeoffs of remediation:** Aligning `commercial.schema.ts` with `0005_phase4_plan_primitives.sql` improves compile-time type safety without touching any SQL migration file.
16. **Whether human authorization is required before fixing:** **Yes** (Mandatory Human Review Gate per Section 8).

---

### `FND-015` — Client-Only 18+ Age & Terms Consent Check (Not Validated or Recorded by Backend) & Circular `/account-deletion` ↔ `/account/security` Loop

1. **Finding ID:** `FND-015`
2. **Title:** Client-Only 18+ Age & Terms Consent Check (Not Validated or Recorded by Backend) & Circular `/account-deletion` ↔ `/account/security` Loop
3. **Department:** Department 10 (Privacy, Legal and Compliance Review) & Department 8 (Frontend and Integration Quality Assurance)
4. **Category:** `COMPLIANCE`
5. **Severity:** `MEDIUM`
6. **Confidence:** `CONFIRMED`
7. **Affected component(s):** `RegisterForm.tsx`, `RegisterDto`, `AuthService.register`, `/account-deletion`, `/account/security`, `AccountController`
8. **File path(s) and line reference(s):**
   - [src/components/auth/RegisterForm.tsx](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/src/components/auth/RegisterForm.tsx#L53-L68) (lines `53-68`)
   - [backend/src/modules/identity/dto/index.ts](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/backend/src/modules/identity/dto/index.ts#L6-L13) (lines `6-13`)
   - [src/app/account-deletion/page.tsx](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/src/app/account-deletion/page.tsx#L90-L93) (lines `90-93`)
   - [src/app/account/security/page.tsx](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/src/app/account/security/page.tsx#L316-L322) (lines `316-322`)
9. **Exact reproduction steps:**
   1. Call `POST /api/v1/auth/register` with `{ "email": "user@example.com", "password": "Password123!" }` without accepting Terms or 18+ age declaration: the backend accepts the registration and records no consent evidence.
   2. Visit `/account-deletion`: Step 1 instructs the user to go to `/account/security` → Danger Zone → enter password and click "Delete My Account". Visit `/account/security`: the Danger Zone only contains a link back to `/account-deletion`!
10. **Expected behavior:**
    - `POST /api/v1/auth/register` should accept and record `termsAccepted` and `ageConfirmed` in the immutable `USER_REGISTERED` `audit_events.metadata` (requires zero database schema migration!).
    - `/account/security` and `AccountController` should provide an authenticated password-verified account deletion / deactivation endpoint (`POST /api/v1/account/delete` or `DELETE /api/v1/account`) that disables the account, revokes all active sessions, and records a fail-closed `USER_ACCOUNT_DELETION_REQUESTED` audit event.
11. **Actual behavior:** Consent is only checked in browser UI state, and customers trying to delete their account are sent in an infinite loop between `/account-deletion` and `/account/security`.
12. **Root cause:** Frontend UI copy on `/account-deletion` described a self-service deletion modal on `/account/security` that was never implemented.
13. **Business/user/security impact:** Non-compliance with documented privacy/deletion policy (`docs/legal/ACCOUNT_AND_DATA_DELETION_POLICY_DRAFT.md`) and app store / Google OAuth account deletion requirements.
14. **Proposed remediation options:**
    - Record `termsAcceptedAt` and `ageConfirmedAt` in `USER_REGISTERED` `audit_events.metadata` inside `AuthService.register` (preserving frozen schema `0000`–`0013`).
    - Implement `POST /api/v1/account/delete` (verifying current password, setting `users.status = 'disabled'`, revoking all sessions/tokens, and writing a fail-closed audit event) and wire the Danger Zone confirmation form on `/account/security`.
15. **Risks and tradeoffs of remediation:** Works within existing `users.status = 'disabled'` and `audit_events` schema without requiring any new migration.
16. **Whether human authorization is required before fixing:** **Yes** (Mandatory Human Review Gate per Section 8).

---

### `FND-016` — Windows Cross-Platform Build/Test Script Failures (`cp -R`, `pnpm.cmd`) & Outdated `backend/README.md` / `PROJECT_STATE.md`

1. **Finding ID:** `FND-016`
2. **Title:** Windows Cross-Platform Build/Test Script Failures (`cp -R`, `pnpm.cmd`) & Outdated `backend/README.md` / `PROJECT_STATE.md`
3. **Department:** Department 9 (DevOps, Infrastructure and Observability) & Department 7 (Code Quality and Maintainability)
4. **Category:** `MAINTAINABILITY`
5. **Severity:** `LOW`
6. **Confidence:** `CONFIRMED`
7. **Affected component(s):** `backend/package.json`, `backend/scripts/run-tests.mjs`, `backend/README.md`, `backend/docs/PROJECT_STATE.md`
8. **File path(s) and line reference(s):**
   - [backend/package.json](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/backend/package.json#L14) (line `14`)
   - [backend/scripts/run-tests.mjs](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/backend/scripts/run-tests.mjs#L15) (line `15`)
   - [backend/README.md](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/backend/README.md#L1-L97)
   - [backend/docs/PROJECT_STATE.md](file:///c:/Users/ENG%20ROBERT/Desktop/WINDOWSEVEN/gitedpromovies/GIFTEDproMovies3/backend/docs/PROJECT_STATE.md#L1-L82)
9. **Exact reproduction steps:**
   1. On Windows `cmd.exe`, run `backend` script `test:compile`: `cp -R tests/fixtures/migrations .test-dist/tests/fixtures/` fails because `cp` is not a native Windows `cmd.exe` command.
   2. On a machine where `pnpm` is provided via `corepack`, run `node backend/scripts/run-tests.mjs`: `spawn("pnpm.cmd", ...)` fails when standalone `pnpm.cmd` is not installed.
   3. Read `backend/README.md` and `backend/docs/PROJECT_STATE.md`: both claim only Phase 1 is implemented and instruct developers to copy a non-existent `backend/.env.example`.
10. **Expected behavior:** Build/test scripts must use cross-platform Node.js `fs.cpSync` instead of Unix `cp -R`, and documentation must accurately reflect Phases 1–7 and provide an accurate `.env.example`.
11. **Actual behavior:** Unix-only shell commands in `backend/package.json` and outdated Phase 1 documentation.
12. **Root cause:** Scripts were authored on a Unix/macOS environment and docs were not updated after Phase 1.
13. **Business/user/security impact:** Hinders developer onboarding and automated test execution on Windows environments.
14. **Proposed remediation options:** Replace `mkdir -p ... && cp -R ...` in `backend/package.json` with a cross-platform `node -e "fs.cpSync(...)"` one-liner, update `run-tests.mjs` to support `corepack pnpm` fallback, create `backend/.env.example` (with safe placeholder values only), and update `backend/README.md` and `backend/docs/PROJECT_STATE.md`.
15. **Risks and tradeoffs of remediation:** Zero runtime risk.
16. **Whether human authorization is required before fixing:** **Yes** (Mandatory Human Review Gate per Section 8).
