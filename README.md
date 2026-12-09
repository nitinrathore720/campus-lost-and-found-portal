# Campus Lost & Found Portal
**Tagline:** Find · Return · Reconnect

A full-stack, privacy-first web application enabling campus members and Help-Desk staff to report lost or found belongings, discover matching items, submit confidential claim proofs, and complete one-time-code verified handovers without exposing private contact details.

---

## Architecture Overview

- **Frontend**: React 19 + TypeScript + Tailwind CSS + Framer Motion + Three.js (`src/`)
- **Backend**: Node.js + Express + TypeScript + Zod + Helmet + CORS + Rate Limiting (`server/`, root `server.ts`)
- **Database, Auth & Storage**: Supabase PostgreSQL + Supabase Auth + Supabase Storage (`supabase/migrations/`) with an automatic non-production local preview repository fallback (`LocalDevRepository`) when Supabase credentials are not yet configured. In `NODE_ENV=production`, Supabase credentials are strictly required.
- **AI Assistant**: Server-side `@google/genai` (`gemini-4-hydrogen`) grounded strictly in real portal database records, with a clearly labelled fallback matcher when `GEMINI_API_KEY` is omitted.

---

## Quick Start

1. **Install dependencies**
   ```bash
   npm install
   ```
2. **Configure environment variables**
   Copy `.env.example` to `.env` and fill in your Supabase & Gemini credentials:
   ```env
   PORT=3000
   FRONTEND_URL=http://localhost:3000
   SUPABASE_URL=https://your-project.supabase.co
   SUPABASE_ANON_KEY=your-anon-key
   SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
   SUPABASE_JWT_SECRET=your-jwt-secret
   GEMINI_API_KEY=your-gemini-key
   VITE_DATA_MODE=api
   VITE_API_BASE_URL=
   ```
3. **Run database migrations & seed Supabase** (see [docs/DATABASE_SETUP.md](docs/DATABASE_SETUP.md))
   ```bash
   npm run seed:supabase
   ```
4. **Start the full-stack server (port 3000)**
   ```bash
   npm run dev
   ```
5. **Run automated tests**
   ```bash
   npm run test:backend
   npm run test:unit
   ```
6. **Build for production**
   ```bash
   npm run lint
   npm run build
   npm start
   ```

---

## Storage, Privacy & Permissions Model

- **`profiles`**: `id, full_name, college_email, student_id, department, role ('student' | 'staff' | 'admin')`. Public registration strictly assigns `student`; staff/admin promotions happen only via database administration or service-role provisioning.
- **`items`**: Public-safe item listings (`id, reporter_id, type, category, title, location, description, status`). Sanitized DTOs omit reporter emails, phone numbers, and student IDs.
- **`photos`**: Stores public URLs/paths referencing the Supabase Storage `item-photos` bucket (validated JPG/PNG/WEBP magic bytes, max 5 MB).
- **`claims`**: Confidential `private_proof` and optional `claim-proofs` bucket path. Strict RLS and API authorization ensure only the claimant and `staff`/`admin` reviewers can view a claim's `private_proof`.
- **`handovers`**: Separate verification table storing `verification_code_hash` (SHA-256), `expires_at`, `verified_at`, `verified_by`, and `status`. Handover completion checks expiry, single-use status, and `crypto.timingSafeEqual` hash verification atomically.

---

## Frontend Adjustments Made for Backend Integration

All existing UI pages, components, and visual styling were preserved. Only minimal service/context wiring updates were applied:

1. **`src/services/config.ts`**: Switched default `dataMode` to `'api'` and `apiBaseUrl` to `''` (same-origin `/api/v1/*` on port 3000).
2. **`src/services/apiClient.ts`**: Moved auth Bearer token to in-memory storage + `credentials: 'include'` (`HttpOnly` cookie session) with `X-Requested-With: XMLHttpRequest`, and added automatic unwrapping of `{ success: true, data, message }` envelopes.
3. **`src/services/authService.ts` & `src/context/AuthContext.tsx`**: Added `forgotPassword` and `changePassword` API methods and derived `isDemo` dynamically from `isDemoMode()`.
4. **`src/services/itemService.ts` & `src/services/notificationService.ts`**: Connected issue reporting, moderation logs, read-all notifications, and notification preferences to `/api/v1/*` endpoints.
5. **`src/components/layout/AppShell.tsx`, `src/pages/AuthPage.tsx`, `src/pages/AdminPanelPage.tsx`, `src/pages/SettingsPage.tsx`, `src/pages/ReportItemPage.tsx`, `src/components/ai/FloatingAIAssistant.tsx`**: Conditionally hid local-demo-only role switching/reset buttons when running in API mode and updated status copy to reflect server-side enforcement.

---

## Verified Test Results

- **`npm run test:backend`** (`server/tests/api.test.ts` — 6/6 passing):
  1. Student registration (enforces `student` role even if `role: 'admin'` is injected), login, `/auth/me`, and `401` on invalid credentials.
  2. Item creation & magic-byte image validation (accepts valid PNG, rejects spoofed non-image bytes).
  3. Browse filtering (`Found + Stationery + Library`) with zero leakage of emails, student IDs, private proofs, or handover codes.
  4. Confidential claim submission & duplicate active claim prevention (`409 Conflict`).
  5. Role & ownership authorization (`403 Forbidden` when students access `/api/v1/claims`, another student's claim, `/decision`, or `/admin/logs`).
  6. Verified handover lifecycle: staff approves -> hashed code stored -> claimant sees code in My Claims -> wrong code rejected (`400`) -> valid code completes claim & marks item `returned` -> code reuse rejected (`400`).
- **`npm run test:unit`** (`src/utils/itemLogic.test.ts` — 5/5 passing): Filtering, similarity matching, DTO sanitization, claim state machine, and image validation helpers.

See [docs/API.md](docs/API.md) for the complete endpoint reference.
