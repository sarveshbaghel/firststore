# FirstStore — End-to-End Audit & Gap Report

## 1. Architecture & Route Map

- **API Base:** `http://localhost:5000` (`GET /`, `GET /health`, and `/v1/*` registered in `apps/api/src/app.ts`)
- **Auth Middlewares (`apps/api/src/middleware/auth.ts`):**
  - `requireAuth` + `requireModule(module, write?)` — Admin JWT (`type` unset, role checked against `RBAC_MATRIX`)
  - `requireCustomerAuth` — Customer JWT (`type: 'customer'`)
  - `requirePartnerAuth` — Partner Staff JWT (`type: 'partner'`)
  - `requireRiderAuth` — Rider JWT (`type: 'rider'`)

### Endpoint Inventory Summary

| Prefix | File | Auth / Guard | Status |
| :--- | :--- | :--- | :--- |
| `/v1/auth` | `modules/auth/auth.routes.ts` | Public login/OTP, `requireAuth` on `/me`, `/change-password` | OK |
| `/v1/dashboard` | `modules/dashboard/dashboard.routes.ts` | `requireAuth`, `requireModule('dashboard')` | OK |
| `/v1/franchises` | `modules/franchises/franchises.routes.ts` | `requireAuth`, `requireModule('franchises')` | P1: unescaped regex search |
| `/v1/stores` | `modules/stores/stores.routes.ts` | `/serviceable` public; others `requireAuth` | OK |
| `/v1/catalogue` | `modules/catalogue/catalogue.routes.ts` | Public reads; `requireAuth` writes | P1: unescaped regex search |
| `/v1/pricing` | `modules/pricing/pricing.routes.ts` | `requireAuth`, `requireModule('pricing_inventory')` | OK |
| `/v1/orders` | `modules/orders/orders.routes.ts` | `requireAuth`, `requireModule('orders')` | P1: unescaped regex search |
| `/v1/refunds` | `modules/refunds/refunds.routes.ts` | `requireAuth`, `requireModule('refunds')` | OK (checks maxAllowed) |
| `/v1/riders` | `modules/riders/riders.routes.ts` | `requireAuth`, `requireModule('riders')` | P0: double COD deposit confirm; P1: unescaped regex |
| `/v1/customers` | `modules/customers/customers.routes.ts` | `requireAuth`, `requireModule('orders')` | P1: unescaped regex search |
| `/v1/promotions` | `modules/promotions/promotions.routes.ts` | `requireAuth`, `requireModule('promotions')` | OK |
| `/v1/settlements` | `modules/settlements/settlements.routes.ts` | `requireAuth`, `requireModule('payouts')` | OK |
| `/v1/reports` | `modules/reports/reports.routes.ts` | `requireAuth`, `requireModule('reports')` | OK |
| `/v1/settings` | `modules/settings/settings.routes.ts` | `/app-config` public; others `requireAuth` | OK |
| `/v1/audit-logs` | `modules/audit-logs/auditLogs.routes.ts` | `requireAuth`, `requireModule('settings')` | OK |
| `/v1/users` | `modules/users/users.routes.ts` | `requireAuth`, `requireModule('settings')` | OK |
| `/v1/customer` | `modules/customer-api/customer.routes.ts` | `requireCustomerAuth` on profile/orders | P0: partial stock reservation leak on failed checkout |
| `/v1/partner` | `modules/partner-api/partner.routes.ts` | `requirePartnerAuth` | P0: double COD deposit confirm; P1: staff toggle missing store ownership check |
| `/v1/rider` | `modules/rider-api/rider.routes.ts` | `requireRiderAuth` | P1: `assertTransition` plain Error -> 500 instead of 409 |

### Socket.IO Events (`apps/api/src/realtime/socket.ts`)

| Event / Room | Producer | Consumer | Finding |
| :--- | :--- | :--- | :--- |
| `join:admin` (`admin`) | Admin | `customer.routes.ts`, `orders.routes.ts`, `partner.routes.ts`, `rider.routes.ts` | P0: unauthenticated socket can join `admin` |
| `join:store` (`store:<id>`) | Partner (`PartnerShell` / `partner-context.tsx`) | `customer.routes.ts`, `rider.routes.ts` | P0: unauthenticated/customer socket can join any `store:<id>` |
| `join:order` (`order:<id>`) | Customer (`orders/[id]/page.tsx`) | `partner.routes.ts`, `rider.routes.ts` | P0: unauthenticated socket can join any `order:<id>` |
| `join:rider` (`rider:<id>`) | Rider (`rider-context.tsx`) | `riderDispatch.ts` | OK (verified via `socketRiderId`) |

---

## 2. Prioritized Findings

### P0 — Security, Money, or Data Loss
1. **Double COD Deposit Confirmation (`riders.routes.ts`, `partner.routes.ts`):** `deposit_requested` entries had no atomic state transition, allowing concurrent or repeated `confirm` calls to subtract `amount` from `Rider.cashHeld` multiple times.
2. **Partial Stock Reservation Leak (`customer.routes.ts` `POST /orders`):** If item #2 in a multi-item checkout is out of stock, item #1 stays `reserved` indefinitely without rollback.
3. **Mongoose `CastError` -> `500` (`errorHandler.ts`):** Invalid ObjectIds in `:id` / `:orderId` params caused unhandled `500` instead of `400 INVALID_ID`.
4. **`assertTransition` -> `500` (`riderDispatch.ts`):** Threw plain `Error` instead of `AppError(409, 'ILLEGAL_TRANSITION', ...)`, causing `errorHandler` to return `500` instead of `409`.
5. **No MongoDB Query Operator Sanitization (`app.ts`):** Nested `$gt`/`$ne`/`$where` keys in `req.body`/`req.query` were not stripped.
6. **Socket.IO Room Authorization (`socket.ts`):** `join:admin`, `join:store`, and `join:order` did not verify JWT role/ownership (anyone could join `admin` or `store:*`).

### P1 — Broken Flow / Ownership / Validation
7. **Partner `PATCH /staff/:staffId/toggle` Missing Store Scope (`partner.routes.ts`):** Any partner manager could toggle staff belonging to a different store.
8. **Unescaped `new RegExp(q, 'i')` (`catalogue`, `customers`, `franchises`, `orders`, `riders`):** Special regex characters in search query could throw `500` or cause ReDoS.
9. **Auth Rate Limiting (`customer.routes.ts`, `partner.routes.ts`):** OTP & PIN login endpoints lacked `express-rate-limit` middleware.
10. **Customer/Partner 401 Handling (`apps/customer`, `apps/partner`, `apps/rider`):** Token expiry (`401`) on API calls should consistently clear stale tokens and redirect/prompt login.

### P2 — Edge Cases
11. **Partner Order Reject Stock Release (`partner.routes.ts`):** Ensure `POST /orders/:orderId/reject` releases reserved stock safely without going negative.
12. **Env Startup Validation (`env.ts`):** Warn/enforce `JWT_ACCESS_SECRET` & `JWT_REFRESH_SECRET` in production instead of falling back to dev defaults.
