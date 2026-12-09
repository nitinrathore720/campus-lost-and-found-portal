# Firebase Setup & Console Configuration

The application uses **Google Firebase** (`gen-lang-client-0070800808`) configured in `firebase-applet-config.json`.

## Firestore Collections
- `users/{userId}` — Member profiles (`uid`, `fullName`, `collegeEmail`, `studentId`, `department`, `role`)
- `admins/{userId}` & `staff/{userId}` — Role verification grants checked by `firestore.rules`
- `categories/{categoryId}` — Active item categories
- `lost_items/{itemId}` & `found_items/{itemId}` — Public item listings (zero personal contact info)
- `claims/{claimId}` — Private ownership claims (readable only by claimant and Help-Desk staff/admins)
- `handovers/{claimId}` — Hashed one-time handover codes (`CLF-XXXX`)
- `reports/{reportId}` — Moderation / issue reports on listings
- `notifications/{notificationId}` — Per-user real-time notifications (`onSnapshot`)
- `notification_preferences/{userId}` — Notification opt-in settings
- `activity_logs/{logId}` — Staff audit log entries

## Firebase Console Checklist
1. **Authentication -> Sign-in method**: Ensure both **Google** and **Email/Password** providers are enabled.
2. **Firestore Database**: `firestore.rules` is configured for database `ai-studio-campuslostandfou-04cb729a-ec32-4cc1-b0f2-589972da215f`.
3. **Firebase Storage**: Enable Storage in the Firebase Console and publish the rules from `/storage.rules`.
