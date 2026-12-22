# Firebase Phone Auth Setup Guide (`firststore-f2a00`)

## 1. Enable Phone Sign-In & India SMS Region
1. Open [Firebase Console](https://console.firebase.google.com/) and select project **`firststore-f2a00`**.
2. Go to **Authentication → Sign-in method → Add new provider → Phone** and enable it.
3. Upgrade the project to the **Blaze (pay-as-you-go)** billing plan (required by Firebase for live SMS OTPs; Firebase still includes a free tier of SMS verifications).
4. Under **Authentication → Settings → SMS region policy**, set the policy to **Allow** and select **India (+91)** to prevent SMS abuse from other countries.

## 2. Authorized Domains (Dev & Production)
- Firebase Phone Auth + reCAPTCHA does **not** allow `localhost` in some environments. In local development, open Partner and Rider using `127.0.0.1`:
  - Partner: `http://127.0.0.1:3002/login`
  - Rider: `http://127.0.0.1:3003/login`
- Under **Authentication → Settings → Authorized domains**, ensure:
  - `127.0.0.1`
  - `localhost`
  - Your Vercel domains (`firststore-partner.vercel.app`, `firststore-rider.vercel.app`, etc.)

## 3. Firebase Test Phone Numbers (No Real SMS Spent)
Under **Authentication → Sign-in method → Phone → Phone numbers for testing**, add test pairs such as:
- `+919600000001` → OTP `123456` (Seeded Partner Owner)
- `+919700000001` → OTP `123456` (Seeded Approved Rider)

## 4. Environment Variables
- **Frontends (`apps/partner`, `apps/rider`):** `NEXT_PUBLIC_FIREBASE_*` keys in `.env.local` / Vercel Environment Variables.
- **Backend (`apps/api`):**
  - `FIREBASE_PROJECT_ID=firststore-f2a00`
  - `FIREBASE_SERVICE_ACCOUNT_JSON` (optional JSON string from **Project Settings → Service accounts → Generate new private key**; **never** commit this key to Git).
