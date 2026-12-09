# Campus Lost & Found Portal — API Reference

All portal authentication, CRUD operations, claims, notifications, and file uploads execute directly against **Firebase Authentication**, **Cloud Firestore**, and **Firebase Storage** via `src/services/firebasePortalService.ts`.

The Express backend (`server.ts`) provides health checks and server-side Gemini AI endpoints so `GEMINI_API_KEY` stays strictly server-side:

## Endpoints

### Health
- `GET /api/v1/health` — Returns service health and Gemini configuration status.

### AI Assistant Proxy
- `POST /api/v1/ai/describe` — Refines an item title, description, category, and location suggestion (`{ prompt, type }`).
- `POST /api/v1/ai/match` — Searches active Firestore item snapshots passed by the client and answers claim/handover workflow questions (`{ query, items }`).
