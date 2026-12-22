# Firebase Authentication Setup (Partner & Rider)

FirstStore uses **Firebase Authentication (Sign in with Google + Email & Password)** for **Partner** (`apps/partner`) and **Rider** (`apps/rider`), verified on the backend (`apps/api`) via `firebase-admin`.

> Customer OTP/auth and Admin 2FA auth remain unchanged. Partner 4-digit PIN login also remains available.

---

## 1. Firebase Console Setup

1. Open [Firebase Console](https://console.firebase.google.com/) and select project **`firststore-f2a00`**.
2. Go to **Authentication -> Sign-in method**:
   - Enable **Email/Password**.
   - Enable **Google** (choose a project support email and save).
3. Go to **Authentication -> Settings -> Authorized domains**:
   - Ensure `localhost` and `127.0.0.1` are present for local development.
   - Add your deployed Vercel domains (e.g. `firststorepartner.vercel.app`, `firststorerider.vercel.app`).

---

## 2. Backend Service Account (Required for `apps/api`)

1. In Firebase Console, open **Project Settings -> Service accounts**.
2. Click **Generate new private key** and download the JSON file (never commit it to git).
3. Set **`FIREBASE_SERVICE_ACCOUNT_JSON`** (single-line JSON string) in:
   - Local: `apps/api/.env`
   - Production: Render -> Environment Variables
   - Alternative: set `GOOGLE_APPLICATION_CREDENTIALS=/path/to/serviceAccountKey.json`.

---

## 3. Frontend Environment Variables (Optional Overrides)

Both `apps/partner` and `apps/rider` ship with the `firststore-f2a00` Web SDK defaults in `src/lib/firebase.ts`, and support overriding via:

```env
NEXT_PUBLIC_FIREBASE_API_KEY=...
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=...
NEXT_PUBLIC_FIREBASE_PROJECT_ID=...
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=...
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=...
NEXT_PUBLIC_FIREBASE_APP_ID=...
```
