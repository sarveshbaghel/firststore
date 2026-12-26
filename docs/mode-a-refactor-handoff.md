# FirstStore Mode A refactor handoff

This guide is for the teammate and AI agent taking over the unified FirstStore deployment. It describes the local implementation, the reasons for the architecture, what was verified, and the steps to review and deploy it.

## Start here

| Item | State at handoff |
| --- | --- |
| Repository | `sarveshbaghel/firststore` |
| Application baseline | `4b757c2` |
| Published documentation commit | `eaf7ea0`, which adds only the cloud VM deployment guide |
| Mode A application changes | Included in the refactor commit that adds this handoff |
| Deployment | The unified app has been run locally. A production host and cutover still need approval. |
| Android | Two initial debug apps were built locally. Firebase device sign-in still needs configuration and testing. |

**A checkout at `eaf7ea0` contains the old application architecture.** Use the commit that adds this handoff to review and build the refactor. Run `git diff --stat eaf7ea0 HEAD` to see the committed changes, including the new web and Android projects and the legacy app deletions. Keep secrets, private uploads, dependencies, build output and APK binaries out of Git.

## Why we chose Mode A

FirstStore previously used separate Next.js apps for landing, customer, partner, rider and admin, alongside an Express API. Multiple origins meant separate build settings and frontend URLs, more CORS configuration, and different origins for HTTP and real-time connections.

The team chose a long-running custom Node server. FirstStore uses Socket.IO to send rider offers, location updates and order events. It also schedules offer expiry in memory and writes private files to disk. Hosting the existing code on one persistent instance preserves those behaviors and lets all portals use the same HTTPS origin. A migration to a stateless platform would require explicit decisions about persistent storage, shared event delivery and scheduling.

## What changed

### Runtime and routes

```text
Browser or Android client
  -> one HTTPS origin
  -> reverse proxy
  -> apps/api/src/server.ts
       /v1/*, /health, /ready -> Express and MongoDB
       /socket.io/*          -> Socket.IO
       all other paths       -> Next.js in apps/web
```

The server connects to MongoDB and waits for the rider model's indexes before starting the scheduler. Express body parsing and API middleware stay on the API path. The root npm workspaces now build shared code, the API and the unified web app. The legacy frontend directories were removed after local verification. `packages/shared` remains the common types and rules package.

| Portal | New path |
| --- | --- |
| Landing | `/` |
| Customer | `/shop`, with paths such as `/shop/cart` and `/shop/orders/:id` |
| Partner | `/partner` and `/partner/login` |
| Rider | `/rider` and `/rider/login` |
| Admin | `/admin` and `/admin/login` |

`apps/web` uses Next.js App Router route groups. Portal navigation and API requests were updated for the new paths. Admin uses its Espresso palette, customer retains its Emerald palette, and the dark landing styles are scoped to the landing page. Firebase and Socket.IO client setup were consolidated. GA4 initialization occurs once. The customer and rider app manifests are separate. The rider service worker is served at `/rider/sw.js` and scoped to `/rider`. Next.js adds browser security headers and private cache directives. The CSP allows inline scripts for the current Next.js setup, so use a production browser pass to check real integrations.

### Authentication and API behavior

- Browser sessions use independent `fs_<role>_access` and `fs_<role>_refresh` HttpOnly cookies for customer, partner, rider and admin. This lets one browser hold all four sessions. Browser mutations that use these cookies require a matching origin and CSRF token.
- Native clients retain Bearer authentication, Firebase token exchange and rotating refresh tokens. Socket.IO supports Bearer credentials for native clients and role-specific cookies for the browser. Room joins are checked against role and order ownership where applicable. Customer tracking rejoins its room on reconnect.
- The Next.js route guard checks cookie presence for private portals. Express performs authoritative JWT and permission checks. Production startup requires distinct strong JWT secrets and disabled development OTP. Admin access rejects tokens issued only for a pending verification challenge.
- Duplicate customer auth routes were consolidated. A packing bug was fixed so partners can pick items after accepting an order. The COD regression covers order placement, partner packing, a live rider offer, rider GPS and OTP delivery, and deposit visibility for admin.

### Android

`apps/android` is a separate Gradle project. Its Kotlin and Compose customer and rider flavors provide initial sign-in and profile screens, live order events and rider foreground GPS. Use the web portals for the full shopping, dispatch and settlement workflows. Debug assembly replaces the corresponding root-level `app-customer-debug.apk` and `app-rider-debug.apk`. Both APKs are ignored by Git. Build for the chosen HTTPS origin and configure Firebase for the app IDs and signing fingerprints before device testing. See [the native contract and setup](mobile.md).

## Verification already completed

| Check | Local result |
| --- | --- |
| Shared build and workspace typecheck | Passed |
| API suite with temporary MongoDB | 37 tests passed across 11 suites |
| Next.js production build | Passed, with 41 static pages generated |
| Production browser smoke test | All five portal entry pages loaded on one origin and four simultaneous role sessions worked. Customer refresh and logout preserved the other sessions. |
| Real-time and PWA | WebSocket upgrade, rider worker scope, Leaflet rendering, and simulated browser geolocation passed |
| COD regression | Passed with real Socket.IO connections and temporary test data |
| Android debug build | Both APKs built. A rebuild replaced both root files and left no duplicate APKs under the Android project. |

These are historical local results. The smoke test used a simulated Firebase identity and GPS coordinates. Live Firebase sign-in, payment webhooks, production uploads, and actual Android device behavior still need verification on the chosen host.

## Reproduce after receiving the refactor

Use Node.js 24.12+ and npm. Copy `.env.example` to `.env` and configure a disposable MongoDB database. For local browser testing, use the same origin in both environment variables and visit `http://localhost:3000` consistently. The API integration suite uses a temporary MongoDB binary and may need network access on the first run.

```bash
npm ci --include=dev
npm run build:shared
npm run typecheck
npm run test:api
npm run build
npm run dev
```

Use `npm start` after a production build. Production startup applies the secret requirements even when testing over loopback. Run `npm run seed` only against a disposable development database.

## Next steps in order

1. **Review the refactor commit.** Review the new web and Android trees, the API changes, the lockfile, the legacy app deletions and the test results. Confirm which revision your team intends to deploy.
2. **Identify the current production services.** In Render, check which service hosts the API, where private uploads live, and whether the service is sleeping, suspended or failing startup. Record existing configuration and the active deployment for rollback. Check whether obsolete services still track the deployment branch and disable their auto-deploy when approved.
3. **Choose a host and origin.** Use one long-running Render Node Web Service or one VM. For Render, use the repository root, Node 24.12+, build command `npm ci --include=dev && npm run build`, start command `npm start`, and health check `/ready`. Use one instance and persistent storage at `apps/api/private-uploads` relative to the checkout. Render Free is suitable for testing with idle sleep and ephemeral storage. See [the cloud VM guide](cloud-vm-deployment.md) for Azure, AWS and Google Cloud setup.
4. **Prepare production configuration.** Set `APP_ORIGIN` and `NEXT_PUBLIC_APP_ORIGIN` to the final HTTPS origin before building. Leave `NEXT_PUBLIC_API_ORIGIN`, `NEXT_PUBLIC_SOCKET_URL`, and `SPLIT_API_ORIGIN` unset for the unified deployment. Configure MongoDB, Firebase, payments and analytics as needed using the environment settings in [the repository template](../.env.example). Preserve `DATA_ENCRYPTION_KEY`. If the old deployment used the JWT access secret as its encryption fallback, preserve that old value as `DATA_ENCRYPTION_KEY` before changing JWT secrets. Back up the database and private uploads.
5. **Validate before cutover.** Deploy the candidate against a separate database while the old service handles production. Check `/health`, `/ready`, all portals, real Firebase sign-in, cookie isolation, WebSocket traffic, an upload and retrieval, and a complete COD workflow. If Razorpay is enabled, verify the provider's webhook delivery on the candidate endpoint.
6. **Switch traffic with one active production scheduler.** Stop the old dispatcher before starting the new runtime against the live database. Migrate private uploads, change DNS and the Razorpay webhook as needed, and check logs and readiness. Register the production hostname in Firebase Authentication. Rebuild and test both APK flavors with the production URL. Keep the old deployment and backups available until the team accepts the cutover.

If a rollback is needed, stop the new scheduler before restoring the former runtime, DNS and webhook routing. Keep the exact prior deployment and its configuration recorded so this can be done without guessing.
