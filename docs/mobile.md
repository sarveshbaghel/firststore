# Native client setup

Open apps/android in Android Studio with JDK 17, Gradle 8.13 and Android SDK 36. Register the single unified app `in.firststore.mobile` with the `firststore-f2a00` Firebase project and add the signing SHA-1 and SHA-256 fingerprints. Place `google-services.json` in `app/` before building. Without it, Firebase sign-in is unavailable. Enable email/password sign-in and use an existing linked account.

The default Gradle origin is `https://firststore.cv`. Override it with `./gradlew assembleDebug -PfirstStoreOrigin=https://your-host.example` from `apps/android`. Running `./gradlew assembleDebug` builds one unified APK and moves it to the repository root as `firststore-debug.apk`.

For local signing fingerprints run `./gradlew :app:signingReport`. Each machine may have a different debug certificate. Always verify the signing identity before adding it to Firebase. Configure release signing independently.

Inside the unified app (matching the website's portal structure, with independent encrypted sessions per role):
- **Landing**: Dark-green hero with quick navigation to Customer Shop, Partner Store, and Rider Delivery.
- **Customer**: Store home, category filters, product search, cart with coupons and tips, COD checkout, saved addresses, order history, cancellation, and live Socket.IO order tracking.
- **Partner**: Shift and store status controls, order accept/reject/item picking/packing with handover code, inventory stock-in/availability toggles, new product listing, and earnings summary.
- **Rider**: Online/offline duty toggle, foreground GPS tracking (`TrackingService`) + OpenStreetMap view, live delivery offers (accept/reject), step-by-step pickup/handover/geofence/delivery OTP flow, earnings, and COD ledger/deposit recording.

## JSON over HTTPS

Use /v1/customer or /v1/rider as the base. All protected calls carry Authorization Bearer followed by the access token. Do not send browser cookies. Errors include code and message. IDs are strings. Ignore extra response fields.

| Method and suffix | Request | Success |
| --- | --- | --- |
| POST /auth/firebase | {idToken: string} from Firebase | {accessToken: string, refreshToken: string} and role profile |
| POST /auth/refresh | {refreshToken: string} | new token pair, replace both before retrying |
| POST /auth/logout | {refreshToken: string} with Bearer | {ok: true} |
| GET /profile (customer) | none | {customer: {name, phone, ...}} |
| GET /me (rider) | none | {rider: {id, name, isOnline, ...}} |
| POST /location (rider) | {lat: number, lng: number}, optional accuracy, heading, speed, batteryPct and ts | JSON acknowledgement |
| GET /offers (rider) | none | {items: array} |
| GET /orders (customer) | none | order history |

Serialize rotation on 401. Refresh reuse revokes the token family. Socket.IO connects to the origin at /socket.io with auth.token or an Authorization header. Riders join their own room automatically. Customers emit join:order with the MongoDB order ID after each connection. Listen for order:updated, rider:location, order:offer and order:offer_expired. Reconnect after rotation. Browser clients instead send auth.role and the matching HttpOnly access cookie. Browser mutations require the same origin and X-CSRF-Token from the readable CSRF cookie issued by GET /v1/csrf.
