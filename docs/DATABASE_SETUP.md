# Supabase PostgreSQL, Auth & Storage Setup Guide

Follow these steps to connect the Campus Lost & Found Portal backend to your live Supabase project.

## 1. Create Supabase Project & Collect Credentials
1. Create a project at [supabase.com](https://supabase.com).
2. Open **Project Settings -> API** and copy:
   - `Project URL` -> `SUPABASE_URL`
   - `anon public` key -> `SUPABASE_ANON_KEY`
   - `service_role` secret key -> `SUPABASE_SERVICE_ROLE_KEY` (keep strictly server-side!)
3. Open **Project Settings -> API -> JWT Settings** and copy:
   - `JWT Secret` -> `SUPABASE_JWT_SECRET`

## 2. Apply SQL Migrations
Run the SQL files in order inside the **Supabase SQL Editor** (or via Supabase CLI):

1. **`supabase/migrations/001_initial_schema.sql`**
   - Creates `profiles`, `items`, `photos`, `claims`, `handovers`, `notifications`, `notification_preferences`, `issue_reports`, and `activity_logs`.
   - Installs `handle_new_auth_user()` trigger (forces `role = 'student'` on public signups) and atomic RPC functions `approve_claim_with_handover` and `complete_handover_verification`.
2. **`supabase/migrations/002_rls_policies.sql`**
   - Enables Row-Level Security on every table.
   - Restricts `claims.private_proof`, `handovers`, `profiles`, `issue_reports`, and `activity_logs` so public queries never leak contact details, private proofs, or handover hashes.
3. **`supabase/migrations/003_storage_setup.sql`**
   - Provisions `item-photos` (public read, 5 MB JPG/PNG/WEBP) and `claim-proofs` (private read restricted to claimant and staff/admin, 4 MB) buckets with storage RLS policies.

## 3. Configure Environment Variables & Seed Data
Set the following in your `.env` (or hosting provider secrets):
```env
PORT=3000
NODE_ENV=production
FRONTEND_URL=https://your-deployed-domain.com
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...
SUPABASE_JWT_SECRET=...
GEMINI_API_KEY=...
VITE_DATA_MODE=api
VITE_API_BASE_URL=
```

Then seed the demo student, staff, admin users, sample items, photos, and sample claims:
```bash
npm run seed:supabase
```

Verify connectivity via `GET /api/v1/health` — it will report `"database_mode": "supabase"` and `"status": "healthy"`.
