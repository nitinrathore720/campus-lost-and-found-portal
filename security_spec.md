# Campus Lost & Found Portal — Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Strict PII Isolation**: Public `/lost_items/{itemId}` and `/found_items/{itemId}` records never store reporter emails, phone numbers, student IDs, or confidential claim proofs. User PII lives strictly in `/users/{userId}` and `/claims/{claimId}`, readable only by the document owner (`uid == userId` / `claimantId == uid`) or verified Help-Desk Staff/Admin.
2. **Self-Assigned Role Prevention**: Public users creating `/users/{userId}` may only set `role == 'student'` (unless verified as a bootstrapped admin email). Users cannot write to `/admins/{userId}` or `/staff/{userId}` or elevate their own `role` during updates.
3. **Referential Integrity & Master Gate**: Every `/claims/{claimId}` write verifies the referenced parent `/found_items/{itemId}` exists and is not terminal (`returned`/`closed`). Every `/reports/{reportId}` write verifies the referenced `/lost_items/{itemId}` or `/found_items/{itemId}` exists via `exists(...)`.
4. **Action-Based Updates & Terminal Locking**: Claims move strictly through controlled states (`pending -> withdrawn` by claimant; `pending -> approved/rejected` and `approved -> completed` by staff/admin). Once `rejected`, `completed`, or `withdrawn`, non-admin updates are denied.
5. **Atomicity Guarantee**: Approving a claim and issuing a handover record in `/handovers/{claimId}`, or completing a handover, enforces `existsAfter(...)` / `getAfter(...)` consistency across `/claims/{claimId}` and `/handovers/{claimId}`.
6. **Temporal & Immutable Field Integrity**: `createdAt` and `updatedAt` must equal `request.time`; owner/parent IDs (`uid`, `reporterId`, `claimantId`, `itemId`, `createdAt`) cannot be reassigned on update.

## 2. The "Dirty Dozen" Attack Payloads
1. **Privilege Escalation on Signup**: `create /users/{uid}` with `role: "admin"` by non-admin student -> **DENIED**.
2. **Profile Role Tampering**: `update /users/{uid}` changing `role: "staff"` -> **DENIED**.
3. **Shadow Ghost Field Injection**: `create /lost_items/{itemId}` or `/found_items/{itemId}` with extra field `isFeaturedAdmin: true` -> **DENIED**.
4. **ID Poisoning**: `create /found_items/<250-char junk ID>` -> **DENIED**.
5. **Identity Spoofing on Item Creation**: `create /lost_items/{itemId}` with `reporterId: "other-student-uid"` -> **DENIED**.
6. **Email Spoofing Admin Bypass**: Request claiming admin email with `request.auth.token.email_verified == false` -> **DENIED**.
7. **Cross-User PII Read**: Authenticated student reading another student's `/users/{otherUid}` or `/claims/{otherClaimId}` -> **DENIED**.
8. **Orphaned Claim / Orphaned Report**: `create /claims/{claimId}` or `/reports/{reportId}` referencing non-existent `itemId: "missing-item"` -> **DENIED**.
9. **Student Self-Approval**: Claimant updating own `/claims/{claimId}` with `status: "approved"` -> **DENIED**.
10. **Terminal State Replay**: Re-opening a `completed` or `withdrawn` claim as claimant -> **DENIED**.
11. **Unbounded Array / Resource Exhaustion**: `create /found_items/{itemId}` with `photoUrls` containing > 4 elements or `description` > 1200 chars -> **DENIED**.
12. **Client Timestamp Forgery**: `create /lost_items/{itemId}` with backdated `createdAt` not matching `request.time` -> **DENIED**.
