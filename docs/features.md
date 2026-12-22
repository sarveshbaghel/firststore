# FirstStore — Production Readiness Feature Audit (`docs/features.md`)

Status legend: **Done** | **Partial** | **Broken** | **Missing**

---

## A. Fix the Foundation

| Item | Status | Evidence & Notes |
| :--- | :--- | :--- |
| Audit every endpoint & socket event (auth, role, ownership, validation, caller) | **Done** | `docs/audit.md` + `apps/api/src/realtime/socket.ts` + `apps/api/src/middleware/auth.ts` |
| Atomic stock reservation inside MongoDB replica-set transactions; release on cancel/reject/fail | **Partial** | `apps/api/src/modules/customer-api/customer.routes.ts` uses atomic `findOneAndUpdate` + `rollbackReserved()` on checkout failure, and `partner.routes.ts` releases on reject, but not yet wrapped in `mongoose.startSession()` multi-document transactions. |
| Idempotency for orders, payments, refunds, and deposits | **Partial** | `apps/api/src/middleware/idempotency.ts` (`IdempotencyRecord`) is applied on `POST /v1/customer/orders`, `POST /v1/orders`, `POST /v1/refunds`; missing on Razorpay payment verification, rider `POST /v1/rider/cod-deposit`, and partner/admin deposit confirm. |
| Integer paise; append-only COD & earnings ledgers | **Partial** | `RiderEarning` and `CodLedgerEntry` (`apps/api/src/models/RiderOps.ts`) are append-only, **but** all amounts across `Order.bill`, `Product.sellingPrice`, `Rider.cashHeld`, `Settlement` are stored in **rupees (INR)**, not integer paise. |
| One order status state machine; atomic rider offer acceptance | **Partial** | `ALLOWED_ORDER_TRANSITIONS` (`packages/shared/src/constants/statuses.ts`) and `assertTransition` (`apps/api/src/services/riderDispatch.ts`) both exist as separate transition maps; atomic `findOneAndUpdate` offer accept is **Done** (`rider.routes.ts`). |

---

## B. Customer App (`apps/customer`)

| Item | Status | Evidence & Notes |
| :--- | :--- | :--- |
| Live ETA and tracking map | **Partial** | `apps/customer/src/app/orders/[id]/page.tsx` shows live status + `rider:location` coordinates; no visual map widget (Leaflet/Mapbox) yet. |
| Scheduled delivery slots | **Missing** | Orders default to immediate 10–15 min `etaAt`. |
| Cancellation policy shown before ordering; refund status | **Partial** | Cancel allowed until `packed` (`customer.routes.ts`); policy text & dedicated refund status tracker UI on order detail need expansion. |
| Online payments with retry & pending state; refund to source; store credit; tokenized saved cards | **Partial** | Razorpay order creation + HMAC signature verification (`customer.routes.ts` + `checkout/page.tsx`) & `walletBalance` (`Customer.ts`) exist; retry/pending state, Razorpay refund API, and tokenized saved cards are **Missing**. |
| Help centre, support ticket per order with photo upload, in-app chat | **Partial** | `POST /v1/customer/orders/:id/issue` (`SupportTicket`) exists (`customer.routes.ts` + `orders/[id]/page.tsx`); photo upload, dedicated help centre, and live in-app chat are **Missing**. |
| Product reviews and ratings | **Partial** | Order-level delivery/item rating exists (`POST /orders/:id/rate`); per-product reviews are **Missing**. |
| Out-of-stock handling; substitution approval | **Partial** | `Out of stock` + `Notify me` (`ProductCard.tsx`) exist; live substitution approval is **Missing**. |
| Typo-tolerant & Hindi search; recommendations; buy-again; referrals; membership | **Partial** | Basic regex search (`customer.routes.ts`), `referralCode` on `Customer`, EN/HI UI (`i18n.ts`) exist; typo-tolerant search, buy-again, recommendations, referral rewards, and membership are **Missing**. |
| GST invoice, terms, privacy & refund policy, seller & licence details | **Partial** | Printable order view (`orders/[id]/page.tsx`) and `AppConfig.termsText`/`privacyText` exist; formal GST invoice breakdown & seller/FSSAI details are **Missing**. |

---

## C. Partner Store App (`apps/partner`)

| Item | Status | Evidence & Notes |
| :--- | :--- | :--- |
| New-order sound alert & accept timer | **Done** | `apps/partner/src/lib/partner-context.tsx` + `PartnerShell.tsx` (Web Audio chime + 60s countdown modal). |
| Picking checklist, barcode scanning, pick-path sorting, substitution, partial fulfilment | **Partial** | Picklist tick + mark unavailable + SLA timer + `Mark Packed` exist (`apps/partner/src/app/page.tsx`); barcode scan, aisle/bin sorting, substitution, and partial fulfilment are **Missing**. |
| Bulk stock upload, low-stock alerts, adjustment history with reason, batch expiry, reorder suggestions, POs | **Partial** | Low/Out filters, Stock In (batch & expiry), Cycle Count, Wastage (`inventory/page.tsx`) exist; bulk CSV upload, expiry alerts, adjustment history log, reorder suggestions, and POs are **Missing**. |
| Opening hours, pause orders, holiday closure, hourly capacity limit | **Partial** | Open / Busy (+10m) / Closed toggle (`PartnerShell.tsx`) & `maxOrdersAtOnce` (`Store.ts`) exist; weekday opening hours, holiday closure, and hourly capacity UI are **Missing**. |
| Settlement statement download, deduction disputes, sales trends | **Partial** | Totals, order breakup & settlements list (`earnings/page.tsx`) exist; PDF/CSV download, deduction disputes, and sales trend charts are **Missing**. |

---

## D. Rider App (`apps/rider`)

| Item | Status | Evidence & Notes |
| :--- | :--- | :--- |
| Push offers with countdown, navigation link, batched orders | **Partial** | Socket `order:offer` + server `expiresAt` countdown + Google Maps deep link (`RiderShell.tsx`, `page.tsx`); Web Push & batched orders are **Missing**. |
| Customer-unreachable & failed-delivery flows | **Done** | `POST /v1/rider/orders/:orderId/fail` + UI reason picker (`apps/rider/src/app/page.tsx`). |
| Masked calling & in-app chat | **Partial** | Direct `tel:` link exists (`apps/rider/src/app/page.tsx`); masked proxy calling & in-app chat are **Missing**. |
| COD limit stops new offers, deposit proof, UPI deposit matching | **Partial** | COD limit blocks online & dispatch (`rider.routes.ts`, `riderDispatch.ts`), `POST /cod-deposit` logs requests; deposit photo proof & UPI matching are **Missing**. |
| Per-trip pay breakdown, payout status, incentives, shift booking | **Partial** | `GET /v1/rider/earnings` + `earnings/page.tsx` show fee/tip/incentive & trips; shift booking is **Missing**. |
| SOS escalation with a named responder | **Partial** | Hold-2s SOS + `SosIncident` + Admin SOS Inbox (`acknowledgedBy`, `resolvedBy`) exist; escalation SLA timer is **Missing**. |
| Offline & app-restart recovery; demand heatmap | **Partial** | Offline GPS ping queue + `/active-delivery` & `/offers` restore on refresh (`rider-context.tsx`); demand heatmap is **Missing**. |
| Reliable background location (Capacitor vs React Native) | **Missing** | PWA `watchPosition` throttles in background; requires user approval between Capacitor & React Native. |

---

## E. Admin Panel (`apps/admin`)

| Item | Status | Evidence & Notes |
| :--- | :--- | :--- |
| Support ticket queue, refund approval, full order timeline, response-time dashboard | **Partial** | `refunds/page.tsx` & `orders/page.tsx` exist; response-time SLA dashboard is **Missing**. |
| Manual rider assignment, force cancel, pause store/city, surge & delivery-fee rules | **Partial** | `POST /v1/riders/orders/:orderId/assign`, `orders.routes.ts`, `stores.routes.ts`, `settings/page.tsx` exist; Admin UI button for manual rider assign & city-wide pause need wiring. |
| Payment, COD & settlement reconciliation with mismatch list; accounting export | **Partial** | `payouts/page.tsx` & `riders/page.tsx` COD tab exist; automated mismatch list & Tally/accounting CSV export are **Missing**. |
| Map-based service zones & delivery radius; demand forecasting | **Partial** | `deliveryRadiusKm` (`Store.ts`) exists; interactive map polygon/radius editor & forecasting are **Missing**. |
| Coupon abuse limits, repeat COD refusal limits, fraud scoring | **Partial** | `Coupon` (`Promotion.ts`) has `usageLimit`/`perUserLimit`; COD refusal limits & fraud scoring are **Missing**. |
| Two-factor login for admins, maker-checker approval for large refunds/payouts, custom roles | **Partial** | 2-step Admin OTP login (`auth.routes.ts`) & refund approval thresholds (`refunds.routes.ts`) exist; maker-checker two-person signoff & custom roles are **Missing**. |

---

## F. Platform

| Item | Status | Evidence & Notes |
| :--- | :--- | :--- |
| Push, SMS & email notification service, including "notify me" | **Missing** | Dev OTPs are returned in JSON; no provider adapter or "notify me" trigger job. |
| Redis + BullMQ jobs; move dispatch scheduling into a worker | **Missing** | Currently uses in-process `setTimeout`/`setInterval` (`riderDispatch.ts`). |
| Socket.IO Redis adapter; refetch after reconnect | **Partial** | Socket reconnect refetch exists in `rider-context.tsx`; `@socket.io/redis-adapter` is **Missing**. |
| Payment provider interface with signed webhooks (raw body) & daily reconciliation | **Partial** | Client-side Razorpay signature check exists (`customer.routes.ts`); raw-body webhook & daily reconciliation job are **Missing**. |
| Private object storage with expiring links for images & documents | **Missing** | Currently uses inline data-URLs / static paths. |

---

## G. Security

| Item | Status | Evidence & Notes |
| :--- | :--- | :--- |
| Short-lived access tokens, rotating refresh tokens, instant revocation | **Partial** | `JWT_ACCESS_EXPIRES_IN=15m` & `JWT_REFRESH_EXPIRES_IN=7d` exist for Admin (`auth.routes.ts`), **but** `/refresh` endpoint, rotation, revocation list, and refresh tokens for Customer/Partner/Rider are **Missing**. |
| OTP & PIN attempt limits, shared rate limits, restricted CORS, injection & mass-assignment protection | **Done** | Implemented in `auth.ts`, `rider.routes.ts`, `partner.routes.ts`, `customer.routes.ts`, `sanitize.ts`, `app.ts`, Zod `validate.ts`. |
| Encrypted identity documents with access logs; collect only what is needed | **Missing** | Documents stored as plain URLs/strings without field-level encryption or read-access audit logs. |
| Never store card numbers, expiry dates or CVVs; keep secrets out of code & logs | **Done** | Razorpay checkout only; `.gitignore` excludes `.env*`. |

---

## H. Compliance (Mechanics)

| Item | Status | Evidence & Notes |
| :--- | :--- | :--- |
| Lowest price of previous 30 days shown beside discounts; no preselected tip/dark patterns | **Missing** | Tip defaults to `0` (`customer.routes.ts`), but 30-day lowest-price tracking on `Product` is **Missing**. |
| Legal entity, contact & grievance officer details; 48h ack & 1-month resolution timers | **Partial** | `AppConfig` has `supportPhone`/`supportEmail`; grievance officer fields & SLA timers are **Missing**. |
| National Consumer Helpline (NCH) integration | **Missing** | Requires merchant API credentials & NCH registration. |
| Privacy notice, consent records, data access/erasure, retention, breach log, children's data | **Partial** | `Customer.isAnonymised` & `/delete-account` exist (`customer.routes.ts`); formal consent ledger, DPDP export, retention job, and breach log are **Missing**. |
| FSSAI licence numbers, licensed sellers only, block dispatch <30% or 45d shelf life, food/non-food separation | **Partial** | `Franchise.fssaiNumber`/`fssaiExpiry` & `Product.fssaiLicense` exist; dispatch shelf-life block & food/non-food packing split are **Missing**. |
| GST invoices & packaged-product declarations | **Partial** | `gstPercent` & `gstTotal` exist on `Order`; itemized GST tax invoice & legal metrology fields are **Missing**. |

---

## I. Experience & Operations

| Item | Status | Evidence & Notes |
| :--- | :--- | :--- |
| English & Hindi everywhere, mobile responsive, accessible | **Partial** | Customer has EN/HI (`i18n.ts`); Admin, Partner & Rider are English-only. |
| Indexes, pagination, no N+1 queries | **Partial** | Geospatial `2dsphere` and core indexes exist; some list endpoints lack cursor/page caps. |
| Supertest & Playwright tests, load test, CI, Docker, staging | **Partial** | Supertest + Vitest (`14` passing tests) exist; Playwright E2E, k6/Artillery load test, GitHub Actions CI, and `Dockerfile`/`docker-compose.yml` are **Missing**. |
| Structured logs, error tracking, health checks, backups & rollback guide | **Partial** | `GET /health` & `morgan` exist; Pino/JSON structured logger, `/ready` DB+Redis check, backup/restore script & rollback runbook are **Missing**. |
