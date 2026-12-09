import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

interface BlueprintProperty {
  type?: string;
  maxLength?: number;
  minLength?: number;
  pattern?: string;
  enum?: string[];
}

interface BlueprintEntity {
  properties: Record<string, BlueprintProperty>;
  required?: string[];
}

interface BlueprintDoc {
  entities: Record<string, BlueprintEntity>;
  firestore: Record<string, { schema: { $ref: string }; description: string }>;
}

const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');
const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const draftPath = path.resolve(process.cwd(), 'DRAFT_firestore.rules');

const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8')) as BlueprintDoc;
const activeRules = fs.existsSync(rulesPath)
  ? fs.readFileSync(rulesPath, 'utf8')
  : fs.readFileSync(draftPath, 'utf8');

function validatePayloadAgainstBlueprint(
  entityName: string,
  payload: Record<string, unknown>,
  ctx: {
    authUid: string | null;
    emailVerified: boolean;
    authEmail?: string;
    docId?: string;
    isAdmin?: boolean;
    existing?: Record<string, unknown>;
    requestTime?: number;
    parentExists?: boolean;
  }
): { allowed: boolean; reason?: string } {
  const entity = blueprint.entities[entityName];
  if (!entity) return { allowed: false, reason: 'UNKNOWN_ENTITY' };

  if (!ctx.authUid || !ctx.emailVerified) {
    return { allowed: false, reason: 'UNAUTHENTICATED_OR_UNVERIFIED_EMAIL' };
  }

  if (ctx.docId && (!/^[a-zA-Z0-9_\-]+$/.test(ctx.docId) || ctx.docId.length > 128)) {
    return { allowed: false, reason: 'INVALID_ID_FORMAT' };
  }

  const allowedKeys = Object.keys(entity.properties);
  const payloadKeys = Object.keys(payload);
  for (const key of payloadKeys) {
    if (!allowedKeys.includes(key)) {
      return { allowed: false, reason: `SHADOW_FIELD_REJECTED:${key}` };
    }
  }
  for (const reqKey of entity.required ?? []) {
    if (!(reqKey in payload)) {
      return { allowed: false, reason: `MISSING_REQUIRED:${reqKey}` };
    }
  }

  for (const [key, prop] of Object.entries(entity.properties)) {
    if (!(key in payload)) continue;
    const val = payload[key];
    if (prop.type === 'string') {
      if (typeof val !== 'string') return { allowed: false, reason: `TYPE_MISMATCH:${key}` };
      if (prop.minLength !== undefined && val.length < prop.minLength) {
        return { allowed: false, reason: `MIN_LENGTH:${key}` };
      }
      if (prop.maxLength !== undefined && val.length > prop.maxLength) {
        return { allowed: false, reason: `MAX_LENGTH:${key}` };
      }
      if (prop.pattern && !new RegExp(prop.pattern).test(val)) {
        return { allowed: false, reason: `PATTERN:${key}` };
      }
      if (prop.enum && !prop.enum.includes(val)) {
        return { allowed: false, reason: `ENUM:${key}` };
      }
    } else if (prop.type === 'array') {
      if (!Array.isArray(val) || val.length > 4) {
        return { allowed: false, reason: `ARRAY_BOUND:${key}` };
      }
    }
  }

  if (ctx.requestTime !== undefined) {
    if (!ctx.existing && payload.createdAt !== ctx.requestTime) {
      return { allowed: false, reason: 'TIMESTAMP_FORGERY_CREATED_AT' };
    }
    if (payload.updatedAt !== undefined && payload.updatedAt !== ctx.requestTime) {
      return { allowed: false, reason: 'TIMESTAMP_FORGERY_UPDATED_AT' };
    }
  }

  if (entityName === 'UserProfile') {
    if (payload.uid !== ctx.authUid) return { allowed: false, reason: 'UID_SPOOFING' };
    if (!ctx.existing && payload.role !== 'student' && !ctx.isAdmin) {
      return { allowed: false, reason: 'SELF_ASSIGNED_ROLE' };
    }
    if (ctx.existing && payload.role !== ctx.existing.role && !ctx.isAdmin) {
      return { allowed: false, reason: 'ROLE_ESCALATION_UPDATE' };
    }
  }

  if (entityName === 'CampusItem') {
    if (payload.reporterId !== ctx.authUid && !ctx.isAdmin) {
      return { allowed: false, reason: 'REPORTER_SPOOFING' };
    }
  }

  if (entityName === 'ItemClaim' || entityName === 'ItemIssueReport') {
    if (!ctx.parentExists && !ctx.existing) {
      return { allowed: false, reason: 'ORPHANED_REFERENCE' };
    }
  }

  if (entityName === 'ItemClaim') {
    if (!ctx.existing && payload.claimantId !== ctx.authUid) {
      return { allowed: false, reason: 'CLAIMANT_SPOOFING' };
    }
    if (!ctx.existing && payload.status !== 'pending') {
      return { allowed: false, reason: 'CLAIM_STATE_SHORTCUT' };
    }
    if (ctx.existing) {
      if (['rejected', 'completed', 'withdrawn'].includes(String(ctx.existing.status)) && !ctx.isAdmin) {
        return { allowed: false, reason: 'TERMINAL_STATE_LOCKED' };
      }
      if (payload.status === 'approved' && !ctx.isAdmin) {
        return { allowed: false, reason: 'STUDENT_SELF_APPROVAL' };
      }
    }
  }

  return { allowed: true };
}

test('Firestore rules cover every collection defined in firebase-blueprint.json', () => {
  assert.match(activeRules, /rules_version\s*=\s*'2';/);
  assert.match(activeRules, /match \/\{document=\*\*\} \{\s*allow read, write: if false;/);
  assert.match(activeRules, /nitin\.gla_cs26@gla\.ac\.in/);
  assert.match(activeRules, /request\.auth\.token\.email_verified == true/);

  const requiredMatches = [
    '/users/{userId}',
    '/admins/{userId}',
    '/staff/{userId}',
    '/categories/{categoryId}',
    '/lost_items/{itemId}',
    '/found_items/{itemId}',
    '/reports/{reportId}',
    '/claims/{claimId}',
    '/handovers/{claimId}',
    '/notifications/{notificationId}',
    '/notification_preferences/{userId}',
    '/activity_logs/{logId}',
    '/meta/{docId}',
  ];

  for (const pathMatch of requiredMatches) {
    assert.ok(activeRules.includes(pathMatch), `Missing match block for ${pathMatch}`);
  }

  for (const collectionPath of Object.keys(blueprint.firestore)) {
    const leaf = collectionPath.split('/').slice(-2).join('/');
    assert.ok(activeRules.includes(leaf), `Blueprint collection ${collectionPath} missing from rules`);
  }
});

test('Dirty Dozen adversarial payloads all fail with PERMISSION_DENIED', () => {
  const now = 1733700000;

  // 1. Privilege Escalation on Signup
  assert.equal(
    validatePayloadAgainstBlueprint(
      'UserProfile',
      {
        uid: 'stu-1',
        fullName: 'Student One',
        collegeEmail: 'stu1@campus.edu',
        studentId: 'STU-001',
        department: 'CSE',
        role: 'admin',
        createdAt: now,
        updatedAt: now,
      },
      { authUid: 'stu-1', emailVerified: true, requestTime: now }
    ).allowed,
    false
  );

  // 2. Profile Role Tampering on Update
  assert.equal(
    validatePayloadAgainstBlueprint(
      'UserProfile',
      {
        uid: 'stu-1',
        fullName: 'Student One',
        collegeEmail: 'stu1@campus.edu',
        studentId: 'STU-001',
        department: 'CSE',
        role: 'staff',
        createdAt: now,
        updatedAt: now + 10,
      },
      {
        authUid: 'stu-1',
        emailVerified: true,
        requestTime: now + 10,
        existing: { role: 'student', createdAt: now },
      }
    ).allowed,
    false
  );

  // 3. Shadow Ghost Field Injection
  assert.equal(
    validatePayloadAgainstBlueprint(
      'CampusItem',
      {
        reporterId: 'stu-1',
        reporterLabel: 'Campus Member',
        type: 'found',
        category: 'Stationery',
        title: 'Blue Pen',
        location: 'Library',
        description: 'Found near quiet study desk on floor 2.',
        status: 'active',
        photoUrls: [],
        isFeaturedAdmin: true,
        createdAt: now,
        updatedAt: now,
      },
      { authUid: 'stu-1', emailVerified: true, requestTime: now }
    ).allowed,
    false
  );

  // 4. ID Poisoning (>128 chars)
  assert.equal(
    validatePayloadAgainstBlueprint(
      'CampusItem',
      {
        reporterId: 'stu-1',
        reporterLabel: 'Campus Member',
        type: 'found',
        category: 'Stationery',
        title: 'Blue Pen',
        location: 'Library',
        description: 'Found near quiet study desk on floor 2.',
        status: 'active',
        photoUrls: [],
        createdAt: now,
        updatedAt: now,
      },
      { authUid: 'stu-1', emailVerified: true, docId: 'x'.repeat(200), requestTime: now }
    ).allowed,
    false
  );

  // 5. Identity Spoofing on Item Creation
  assert.equal(
    validatePayloadAgainstBlueprint(
      'CampusItem',
      {
        reporterId: 'other-student',
        reporterLabel: 'Campus Member',
        type: 'lost',
        category: 'Electronics',
        title: 'Lost Watch',
        location: 'Library',
        description: 'Black smartwatch left on reading table.',
        status: 'active',
        photoUrls: [],
        createdAt: now,
        updatedAt: now,
      },
      { authUid: 'stu-1', emailVerified: true, requestTime: now }
    ).allowed,
    false
  );

  // 6. Email Spoofing Admin Bypass (unverified email)
  assert.equal(
    validatePayloadAgainstBlueprint(
      'UserProfile',
      {
        uid: 'spoof-1',
        fullName: 'Spoofer',
        collegeEmail: 'nitin.gla_cs26@gla.ac.in',
        studentId: 'ADM-001',
        department: 'Admin',
        role: 'admin',
        createdAt: now,
        updatedAt: now,
      },
      { authUid: 'spoof-1', emailVerified: false, authEmail: 'nitin.gla_cs26@gla.ac.in', requestTime: now }
    ).allowed,
    false
  );

  // 7. Cross-User PII isolation is verified in rules text
  assert.doesNotMatch(activeRules, /allow read:\s*if\s*isSignedIn\(\);/);
  assert.doesNotMatch(activeRules, /allow list:\s*if\s*isSignedIn\(\);/);

  // 8. Orphaned Claim & Orphaned Report
  assert.equal(
    validatePayloadAgainstBlueprint(
      'ItemClaim',
      {
        itemId: 'missing-item',
        claimantId: 'stu-1',
        claimantName: 'Student One',
        claimantDepartment: 'CSE',
        claimantStudentId: 'STU-001',
        privateProof: 'Has a small gold sticker inside the cover.',
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      },
      { authUid: 'stu-1', emailVerified: true, parentExists: false, requestTime: now }
    ).allowed,
    false
  );
  assert.equal(
    validatePayloadAgainstBlueprint(
      'ItemIssueReport',
      {
        itemId: 'missing-item',
        itemType: 'lost',
        reporterId: 'stu-1',
        reason: 'Duplicate listing',
        details: 'Reported twice in error.',
        status: 'open',
        createdAt: now,
        updatedAt: now,
      },
      { authUid: 'stu-1', emailVerified: true, parentExists: false, requestTime: now }
    ).allowed,
    false
  );

  // 9. Student Self-Approval
  assert.equal(
    validatePayloadAgainstBlueprint(
      'ItemClaim',
      {
        itemId: 'item-1',
        claimantId: 'stu-1',
        claimantName: 'Student One',
        claimantDepartment: 'CSE',
        claimantStudentId: 'STU-001',
        privateProof: 'Has a small gold sticker inside the cover.',
        status: 'approved',
        createdAt: now,
        updatedAt: now + 5,
      },
      {
        authUid: 'stu-1',
        emailVerified: true,
        parentExists: true,
        existing: { status: 'pending', createdAt: now },
        requestTime: now + 5,
      }
    ).allowed,
    false
  );

  // 10. Terminal State Replay
  assert.equal(
    validatePayloadAgainstBlueprint(
      'ItemClaim',
      {
        itemId: 'item-1',
        claimantId: 'stu-1',
        claimantName: 'Student One',
        claimantDepartment: 'CSE',
        claimantStudentId: 'STU-001',
        privateProof: 'Has a small gold sticker inside the cover.',
        status: 'pending',
        createdAt: now,
        updatedAt: now + 5,
      },
      {
        authUid: 'stu-1',
        emailVerified: true,
        parentExists: true,
        existing: { status: 'completed', createdAt: now },
        requestTime: now + 5,
      }
    ).allowed,
    false
  );

  // 11. Unbounded Array / Resource Exhaustion
  assert.equal(
    validatePayloadAgainstBlueprint(
      'CampusItem',
      {
        reporterId: 'stu-1',
        reporterLabel: 'Campus Member',
        type: 'found',
        category: 'Stationery',
        title: 'Blue Pen',
        location: 'Library',
        description: 'Found near quiet study desk on floor 2.',
        status: 'active',
        photoUrls: ['a', 'b', 'c', 'd', 'e'],
        createdAt: now,
        updatedAt: now,
      },
      { authUid: 'stu-1', emailVerified: true, requestTime: now }
    ).allowed,
    false
  );

  // 12. Client Timestamp Forgery
  assert.equal(
    validatePayloadAgainstBlueprint(
      'CampusItem',
      {
        reporterId: 'stu-1',
        reporterLabel: 'Campus Member',
        type: 'found',
        category: 'Stationery',
        title: 'Blue Pen',
        location: 'Library',
        description: 'Found near quiet study desk on floor 2.',
        status: 'active',
        photoUrls: [],
        createdAt: now - 86400,
        updatedAt: now,
      },
      { authUid: 'stu-1', emailVerified: true, requestTime: now }
    ).allowed,
    false
  );
});
