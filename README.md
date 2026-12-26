# FirstStore — Franchise Quick-Commerce Platform

Franchise-driven 10–15 minute quick-commerce platform built with:

- **Frontend:** Next.js 15 (App Router, TypeScript, Tailwind CSS)
- **Backend:** Node.js + Express.js + Socket.IO (TypeScript, REST `/v1` + real-time)
- **Database:** MongoDB (Mongoose ODM + `2dsphere` geospatial indexes)
- **Brand Theme:** Espresso (`#3E362E`), Caramel Bronze (`#865D36`), Warm Taupe (`#93785B`), Latte Sand (`#AC8968`)

## Single-origin runtime

One Node process in `apps/api` serves Express, Socket.IO, dispatch timers and Next.js from `apps/web`. The landing page is at / and the portals are at /shop, /partner, /rider and /admin. Shared types live in packages/shared.

Use Node 24.12+ and MongoDB. Set APP_ORIGIN and NEXT_PUBLIC_APP_ORIGIN to the same external URL before building. Leave NEXT_PUBLIC_API_ORIGIN and NEXT_PUBLIC_SOCKET_URL empty for same-origin requests. Production requires HTTPS outside loopback, distinct random JWT secrets of at least 32 characters and development OTP disabled. Run one instance behind one trusted reverse proxy that replaces forwarded headers and supports WebSocket upgrades. Mount persistent storage at apps/api/private-uploads. Health probes use /health and /ready.

See [Android and API contract](docs/mobile.md) for device configuration.

## Quick Start

1. **Install dependencies:**
   ```bash
   npm ci
   ```

2. **Configure environment:**
   Copy `.env.example` to `.env` and set `MONGODB_URI`.

3. **Build shared package & seed MongoDB:**
   ```bash
   npm run build:shared
   npm run seed
   ```
   Seeds **3 cities** (Jaipur, Indore, Surat), **5 franchises**, **8 stores**, **312 products** across **12 categories**, **10 riders**, **30 customers**, **100 orders** across all statuses, coupons (`WELCOME50`, `SAVE10`, `FREEDEL`), banners, refunds, support tickets, and settlements.

4. Run `npm run dev` for local development or `npm run build` followed by `npm start` in production. Only seed a disposable development database.

5. **Run Typecheck, Build & Tests:**
   ```bash
   npm run typecheck
   npm run build
   npm run test:api
   ```

## Seeded Test Accounts (Development)

### Admin Panel (`http://localhost:3000/admin/login`)
Password for all admin accounts: `FirstStore@2026` | Dev 2-step OTP: `123456`

| Role | Email |
| :--- | :--- |
| Super Admin | `admin@firststore.in` |
| Operations | `ops@firststore.in` |
| Catalogue | `catalogue@firststore.in` |
| Finance | `finance@firststore.in` |
| Support | `support@firststore.in` |
| Franchise Manager (Rajasthan) | `fm.jaipur@firststore.in` |

### Customer Web App (`http://localhost:3000/shop`)
- Any valid 10-digit Indian mobile number (e.g., `9800000001` through `9800000030`) with Dev OTP `123456`.

### Partner Store Dashboard & Picker App (`http://localhost:3000/partner/login`)
Dev OTP: `123456` or 4-digit PIN: `1234` (assigned to Malviya Nagar Store, Jaipur)

| Role | Name | Phone | PIN |
| :--- | :--- | :--- | :--- |
| Franchise Owner | Rajesh Sharma | `9600000001` | `1234` |
| Store Manager | Neha Rathore | `9600000002` | `1234` |
| Picker / Packer | Vikram Meena | `9600000003` | `1234` |

### Rider PWA (`http://localhost:3000/rider/login`)
Dev OTP: `123456`
- `9700000001` – `9700000006`: Approved & online-ready around seeded stores
- `9700000007`: KYC `under_review`
- `9700000008`: `pending_kyc` (triggers onboarding stepper)
- `9700000009`: `blocked`
- `9700000010`: Approved with `cashHeld: ₹1,850` (near ₹2,000 COD limit)

**End-to-End Walkthrough:**
1. Customer (`3001`) places a COD order → 2. Partner (`3002`) accepts and marks packed → 3. Rider `9700000001` (`3003`) receives 20s offer, accepts, marks arrived at store, enters 4-digit handover code → 4. Customer (`3001`) sees live `rider:location` & delivery OTP → 5. Rider arrives within 100m geofence, enters delivery OTP + COD amount → 6. Earnings & COD ledger update → 7. Rider logs cash deposit → 8. Admin (`3000`) confirms deposit.
- **Known PWA Limits:** Mobile browsers throttle background GPS when the screen is locked or tab is backgrounded; keep the app open during active deliveries. Dev OTP `123456` is enabled only when `NODE_ENV !== 'production'`.
