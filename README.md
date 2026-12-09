# Campus Lost & Found Portal

Privacy-first campus lost-and-found platform powered by **Google Firebase** (Authentication, Cloud Firestore, Firebase Storage) and an Express + Gemini AI server proxy.

## Architecture

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS, Motion, Three.js (`src/`)
- **Authentication**: Firebase Authentication (Email/Password with email verification, Google Sign-In, password reset, and in-app password change)
- **Database**: Cloud Firestore (`users`, `admins`, `staff`, `categories`, `lost_items`, `found_items`, `claims`, `handovers`, `reports`, `notifications`, `notification_preferences`, `activity_logs`, `meta`)
- **File Storage**: Firebase Storage (`items/` item images, `claims/` supporting verification attachments) governed by `storage.rules`
- **AI Assistant Proxy**: Express server (`server.ts`, `server/routes/aiRoutes.ts`) proxying `/api/v1/ai/describe` and `/api/v1/ai/match` to Google Gemini

## Local Development

1. Install dependencies:
   ```bash
   npm install
   ```
2. Optional server environment variables (`.env` from `.env.example`):
   ```env
   FRONTEND_URL=http://localhost:3000
   GEMINI_API_KEY=your-gemini-api-key
   ```
3. Start the dev server on port 3000:
   ```bash
   npm run dev
   ```

## Security Rules & Testing

- Lint Firestore rules:
  ```bash
  npx eslint firestore.rules
  ```
- Run Firestore Security Rules unit tests & domain logic unit tests:
  ```bash
  npm run test:rules
  npm run test:unit
  ```
