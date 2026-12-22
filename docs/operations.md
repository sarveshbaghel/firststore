# FirstStore — Operations, Compliance & Rollback Guide

## 1. National Consumer Helpline (NCH) Registration Checklist
Before enabling live NCH grievance sync, register the legal entity on the Department of Consumer Affairs NCH Convergence portal:
- Company PAN, CIN/LLPIN, and Registered Address
- Nodal Grievance Officer name, email, and toll-free number (`AppConfig.grievanceOfficer`)
- Webhook/API callback credentials (`NCH_API_KEY`, `NCH_MERCHANT_ID`)

## 2. Database Backup & Restore Drill
**Backup:**
```bash
mongodump --uri="$MONGODB_URI" --archive="backup-$(date +%F).gz" --gzip
```
**Restore (to staging or recovery DB):**
```bash
mongorestore --uri="$MONGODB_RECOVERY_URI" --archive="backup-YYYY-MM-DD.gz" --gzip --drop
```
Verify collection counts (`orders`, `riders`, `codledgerentries`, `settlements`) and `/ready` returns `200`.

## 3. Rollback Runbook
1. Revert the deployment on Render/Vercel to the previous known-good commit/release.
2. Confirm `GET /health` (`200`) and `GET /ready` (`200`, `mongoState: 1`).
3. If a schema change was additive (default across FirstStore), no DB rollback is needed; otherwise restore from the latest `mongodump` archive.
