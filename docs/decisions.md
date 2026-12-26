# FirstStore — Architecture & Product Decisions

This document records sensible defaults and clarifications made where the PRD leaves an item open or marked *Assumption*.

## 1. Technology Stack (Team Mandate)
- Next.js 15 in `apps/web` serves the landing page, shop, partner, rider and admin route groups.
- The Node entry in `apps/api` serves Next.js, Express at `/v1` and Socket.IO on port 3000 by default.
- Kotlin and Compose clients in `apps/android` share the versioned API.
- **Database:** MongoDB (Mongoose ODM) with `2dsphere` geospatial indexes for store serviceability, nearest-store selection, and rider matching (adapting the PRD Section 15.1 PostgreSQL/PostGIS assumption to the mandated MongoDB stack).

## 2. Design System
- **Primary Brand Colour Palette (from Brand Swatch):**
  - Espresso Dark: `#3E362E` (primary dark surface, sidebar, headings, high-contrast buttons)
  - Caramel Bronze (Primary): `#865D36` (primary CTAs, active tabs, badges, highlights)
  - Warm Taupe: `#93785B` (secondary accents, muted labels, borders)
  - Latte Sand: `#AC8968` (soft accent pills, secondary highlights)
  - Warm Cream Canvas: `#FAF7F4` (page background) & `#FFFFFF` (elevated cards)
- **Spacing & Geometry:** 8-point spacing scale, rounded cards (`rounded-xl` / `rounded-2xl`), clean tabular data grids, and consistent status badges.
- **Locale & Formatting:** IST (`Asia/Kolkata`), `DD MMM YYYY`, 12-hour clock, and `₹` with Indian digit grouping (`en-IN`).

## 3. PRD Assumptions Adopted as Defaults (Phase 1)
- **Refund Approval Limits (PRD 11.10):** Support up to `₹300`, Operations up to `₹1,000`, Finance above `₹1,000` (Super Admin can approve any amount).
- **Settlement Cycle (PRD 11.14):** Weekly settlement batches. Franchise payout = gross sales − platform fee − refunds − penalties/adjustments + incentives.
- **COD Cap (PRD 12.10):** `₹2,000` maximum order value for Cash on Delivery; Rider daily cash held limit `₹5,000` (PRD 18.6).
- **Fee & Pricing Rules (PRD 17.5):** Minimum order value `₹99`, delivery fee `₹25` below `₹199` (free at/above `₹199`), handling fee `₹5` flat.
- **Store Go-Live Checklist (PRD 16.4):** Minimum 1,000 active SKUs in production; seeded pilot stores start active with 300+ catalogue SKUs for development/QA.
- **2-Step Verification (PRD 11.3):** Mandatory 6-digit OTP step after email/password sign-in. In `development` mode, `devOtp` (`123456`) is returned by `/v1/auth/login` for local testing; in `production`, OTP is dispatched via SMS/authenticator.

## Unified Node host

Mode A keeps HTTP, WebSocket upgrades, dispatch timers and private files on a single long-lived host. Scale-out requires shared event delivery, coordinated scheduling and shared storage. The request dispatcher bypasses Express body parsers for Next pages and assets. Browser sessions have separate cookie names per role. Native clients use the same endpoints with Bearer credentials. Route middleware only checks cookie presence. Express verifies credentials and permissions.
