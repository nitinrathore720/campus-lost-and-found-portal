# Campus Lost & Found Portal — REST API Reference

Base URL: `/api/v1`

All responses follow a standardized JSON envelope:
- **Success**: `{ "success": true, "data": <payload>, "message": "<summary>" }`
- **Error**: `{ "success": false, "data": null, "message": "<error>", "code": "<ERROR_CODE>" }`

---

## Health
- `GET /api/v1/health` — Returns API status, active database mode (`supabase` or `local_preview`), and Gemini configuration status.

## Authentication (`/api/v1/auth`)
- `POST /api/v1/auth/register` — Register a new student (`full_name`, `college_email`, `student_id`, `department`, `password`). Server strictly assigns `role: "student"`. Sets `HttpOnly` session cookie `clf_session` and returns `{ user, token, is_demo: false }`.
- `POST /api/v1/auth/login` — Authenticate with `college_email` and `password`. Sets `clf_session` cookie and returns `{ user, token, is_demo: false }`.
- `GET /api/v1/auth/session` *(Optional Auth)* — Returns the active profile or `null` (`200 OK`) for initial session hydration without triggering `401` browser errors.
- `GET /api/v1/auth/me` *(Auth)* — Returns authoritative profile from `profiles` table (`401` if unauthenticated).
- `POST /api/v1/auth/logout` — Clears `clf_session` cookie.
- `POST /api/v1/auth/forgot-password` — Initiates reset without revealing account existence.
- `POST /api/v1/auth/change-password` *(Auth)* — Updates password after verifying `current_password`.

## Items & Photos (`/api/v1/items`)
- `GET /api/v1/items` — List public-safe items (`PublicItem[]`). Supports query params: `search`, `type` (`lost`|`found`), `category`, `location`, `status`, `dateRange` (`today`|`week`|`month`), `sort` (`newest`|`oldest`). Never includes emails, student IDs, or private claim proofs.
- `GET /api/v1/items/:id` — Fetch single public-safe item.
- `POST /api/v1/items` *(Auth)* — Create Lost/Found item report. Triggers smart matching notifications on opposite-type matches.
- `PATCH /api/v1/items/:id` *(Auth: Reporter or Staff/Admin)* — Update item fields (only Staff/Admin can transition lifecycle `status`).
- `DELETE /api/v1/items/:id` *(Auth: Staff/Admin)* — Remove listing and cascade metadata.
- `POST /api/v1/items/:id/photos` *(Auth: Reporter or Staff/Admin)* — Upload up to 4 validated JPG/PNG/WEBP images (`multipart/form-data` `photos` or JSON `{ photos: string[] }` data URLs; max 5 MB each; magic-byte verified).
- `POST /api/v1/items/:id/issues` *(Auth)* — Flag listing issue for Help-Desk moderation.

## Claims & Verified Handover (`/api/v1`)
- `POST /api/v1/items/:id/claims` *(Auth)* — Submit claim with confidential `private_proof` (and optional receipt/photo). Prevents duplicate active claims (`409`).
- `GET /api/v1/claims/my` *(Auth)* — List claims belonging to authenticated user, including active `handover_code` when approved.
- `GET /api/v1/claims` *(Auth: Staff/Admin)* — Review queue with claimant summary and `private_proof`.
- `GET /api/v1/claims/:id` *(Auth: Claimant or Staff/Admin)* — Fetch single claim (`403` for any other student).
- `PATCH /api/v1/claims/:id/withdraw` *(Auth: Claimant)* — Withdraw own `pending` claim.
- `PATCH /api/v1/claims/:id/decision` *(Auth: Staff/Admin)* — `approved` or `rejected`. Approving atomically updates claim `approved`, rejects competing pending claims, marks item `claimed`, creates hashed verification record in `handovers`, and notifies claimant.
- `POST /api/v1/claims/:id/handover` *(Auth: Staff/Admin)* — Verifies `{ handover_code }` against SHA-256 hash in `handovers` (`timingSafeEqual`), enforces expiry and single-use, marks handover `completed`, claim `completed`, and item `returned`.

## Dashboard, Notifications, Admin & AI
- `GET /api/v1/dashboard/stats` *(Optional Auth)* — Returns item & claim summary counts.
- `GET /api/v1/notifications` *(Auth)* — User-scoped notifications.
- `PATCH /api/v1/notifications/:id/read` *(Auth)* / `PATCH /api/v1/notifications/read-all` *(Auth)* — Mark read.
- `GET /api/v1/notifications/preferences` & `PATCH /api/v1/notifications/preferences` *(Auth)* — Persist notification preferences.
- `GET /api/v1/admin/issues`, `PATCH /api/v1/admin/issues/:id/resolve`, `GET /api/v1/admin/logs` *(Auth: Staff/Admin)* — Moderation & audit logs.
- `POST /api/v1/ai/describe` *(Auth)* — Server-side Gemini item description & category/location assistant.
- `POST /api/v1/ai/match` — Server-side Gemini match assistant grounded strictly in active database records.
