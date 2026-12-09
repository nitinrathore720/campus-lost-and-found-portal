import assert from 'node:assert/strict';
import http from 'node:http';
import test, { after, before, beforeEach } from 'node:test';
import { createApiApp } from '../app';
import { setRepositoryForTesting } from '../repositories';
import { LocalDevRepository } from '../repositories/localDevRepository';
import { DEMO_USERS_SEED } from '../repositories/seedData';

let server: http.Server;
let baseUrl: string;
let repo: LocalDevRepository;

// Minimal valid 1x1 transparent PNG bytes
const VALID_PNG_BASE64 =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

async function apiFetch<T = unknown>(
  path: string,
  options: {
    method?: string;
    token?: string;
    body?: unknown;
  } = {}
): Promise<{ status: number; json: { success: boolean; data: T; message: string; code?: string }; rawText: string }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const rawText = await res.text();
  const json = JSON.parse(rawText);
  return { status: res.status, json, rawText };
}

before(async () => {
  repo = new LocalDevRepository();
  setRepositoryForTesting(repo);
  const app = createApiApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

beforeEach(() => {
  repo.resetForTests();
});

after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

test('1. Authentication: student registration forces student role, login works, invalid password rejected', async () => {
  const regRes = await apiFetch<{ user: { role: string; college_email: string }; token: string }>(
    '/api/v1/auth/register',
    {
      method: 'POST',
      body: {
        full_name: 'Riya Verma',
        college_email: 'riya.verma@campus.edu',
        student_id: 'STU-2026-9910',
        department: 'Information Technology',
        password: 'StrongPassword123!',
        role: 'admin', // Privilege escalation attempt must be ignored
      },
    }
  );

  assert.equal(regRes.status, 201);
  assert.equal(regRes.json.success, true);
  assert.equal(regRes.json.data.user.role, 'student');
  assert.ok(regRes.json.data.token.length > 20);

  const meRes = await apiFetch<{ college_email: string; role: string }>('/api/v1/auth/me', {
    token: regRes.json.data.token,
  });
  assert.equal(meRes.status, 200);
  assert.equal(meRes.json.data.college_email, 'riya.verma@campus.edu');

  const badLogin = await apiFetch('/api/v1/auth/login', {
    method: 'POST',
    body: {
      college_email: 'riya.verma@campus.edu',
      password: 'WrongPassword!',
    },
  });
  assert.equal(badLogin.status, 401);
  assert.equal(badLogin.json.success, false);
});

test('2. Item Reporting: student creates Lost/Found report & validates magic-byte photo upload', async () => {
  const loginRes = await apiFetch<{ token: string }>('/api/v1/auth/login', {
    method: 'POST',
    body: {
      college_email: DEMO_USERS_SEED[0].college_email,
      password: DEMO_USERS_SEED[0].password,
    },
  });
  const token = loginRes.json.data.token;

  const createRes = await apiFetch<{ id: string; title: string; status: string }>('/api/v1/items', {
    method: 'POST',
    token,
    body: {
      type: 'found',
      category: 'Stationery',
      title: 'Teal Fountain Pen & Case',
      location: 'Library',
      description: 'Found a teal metal fountain pen inside a slim felt sleeve on Floor 2.',
    },
  });

  assert.equal(createRes.status, 201);
  assert.equal(createRes.json.data.status, 'active');

  // Valid PNG upload succeeds
  const validUpload = await apiFetch<{ photos: Array<{ storage_path: string }> }>(
    `/api/v1/items/${createRes.json.data.id}/photos`,
    {
      method: 'POST',
      token,
      body: { photos: [VALID_PNG_BASE64] },
    }
  );
  assert.equal(validUpload.status, 201);
  assert.equal(validUpload.json.data.photos.length, 1);

  // Spoofed PNG (non-image payload) is rejected
  const spoofedUpload = await apiFetch(`/api/v1/items/${createRes.json.data.id}/photos`, {
    method: 'POST',
    token,
    body: {
      photos: [`data:image/png;base64,${Buffer.from('not-actually-a-png-file').toString('base64')}`],
    },
  });
  assert.equal(spoofedUpload.status, 400);
});

test('3. Browse & Filtering: Found + Stationery + Library returns matching records with zero private PII', async () => {
  const res = await apiFetch<Array<{ type: string; category: string; location: string; title: string }>>(
    '/api/v1/items?type=found&category=Stationery&location=Library'
  );

  assert.equal(res.status, 200);
  assert.equal(res.json.success, true);
  assert.ok(res.json.data.length >= 2);
  for (const item of res.json.data) {
    assert.equal(item.type, 'found');
    assert.equal(item.category, 'Stationery');
    assert.equal(item.location, 'Library');
  }

  // Zero-Exposure Policy check on serialized public JSON
  assert.equal(res.rawText.includes('@campus.edu'), false);
  assert.equal(res.rawText.includes('STU-2026'), false);
  assert.equal(res.rawText.includes('private_proof'), false);
  assert.equal(res.rawText.includes('CLF-4829'), false);
});

test('4. Claim Submission: student submits confidential claim and duplicate active claims are blocked', async () => {
  const loginRes = await apiFetch<{ token: string }>('/api/v1/auth/login', {
    method: 'POST',
    body: {
      college_email: DEMO_USERS_SEED[0].college_email,
      password: DEMO_USERS_SEED[0].password,
    },
  });
  const token = loginRes.json.data.token;
  const targetItemId = '22222222-2222-4222-8222-222222222104'; // Casio calculator in Library

  const claimRes = await apiFetch<{ id: string; status: string }>(
    `/api/v1/items/${targetItemId}/claims`,
    {
      method: 'POST',
      token,
      body: {
        private_proof: 'Engraved initials A.S. on the back battery cover and brown leather case.',
      },
    }
  );
  assert.equal(claimRes.status, 201);
  assert.equal(claimRes.json.data.status, 'pending');

  // Duplicate active claim must fail with 409 Conflict
  const dupRes = await apiFetch(`/api/v1/items/${targetItemId}/claims`, {
    method: 'POST',
    token,
    body: {
      private_proof: 'Submitting a second overlapping claim for the same item.',
    },
  });
  assert.equal(dupRes.status, 409);
});

test('5. Authorization: students cannot access staff claims queue, other private proofs, or approve claims', async () => {
  const studentLogin = await apiFetch<{ token: string }>('/api/v1/auth/login', {
    method: 'POST',
    body: {
      college_email: DEMO_USERS_SEED[0].college_email,
      password: DEMO_USERS_SEED[0].password,
    },
  });
  const otherStudentLogin = await apiFetch<{ token: string }>('/api/v1/auth/login', {
    method: 'POST',
    body: {
      college_email: DEMO_USERS_SEED[3].college_email,
      password: DEMO_USERS_SEED[3].password,
    },
  });

  const studentToken = studentLogin.json.data.token;
  const otherToken = otherStudentLogin.json.data.token;
  const pendingClaimId = '44444444-4444-4444-8444-444444444202';

  // Student cannot list all claims
  const allClaimsRes = await apiFetch('/api/v1/claims', { token: studentToken });
  assert.equal(allClaimsRes.status, 403);

  // Other student cannot read Aarav's private_proof claim
  const otherReadRes = await apiFetch(`/api/v1/claims/${pendingClaimId}`, { token: otherToken });
  assert.equal(otherReadRes.status, 403);

  // Student cannot approve claims
  const selfApproveRes = await apiFetch(`/api/v1/claims/${pendingClaimId}/decision`, {
    method: 'PATCH',
    token: studentToken,
    body: { decision: 'approved' },
  });
  assert.equal(selfApproveRes.status, 403);

  // Student cannot inspect admin audit logs
  const logsRes = await apiFetch('/api/v1/admin/logs', { token: studentToken });
  assert.equal(logsRes.status, 403);
});

test('6. Verified Handover: staff approves claim -> claimant gets one-time code -> handover completes & rejects reuse', async () => {
  const studentLogin = await apiFetch<{ token: string }>('/api/v1/auth/login', {
    method: 'POST',
    body: {
      college_email: DEMO_USERS_SEED[0].college_email,
      password: DEMO_USERS_SEED[0].password,
    },
  });
  const staffLogin = await apiFetch<{ token: string }>('/api/v1/auth/login', {
    method: 'POST',
    body: {
      college_email: DEMO_USERS_SEED[1].college_email,
      password: DEMO_USERS_SEED[1].password,
    },
  });

  const studentToken = studentLogin.json.data.token;
  const staffToken = staffLogin.json.data.token;
  const pendingClaimId = '44444444-4444-4444-8444-444444444202';

  // Staff approves claim
  const approveRes = await apiFetch<{ id: string; status: string; handover_code: string; item: { id: string; status: string } }>(
    `/api/v1/claims/${pendingClaimId}/decision`,
    {
      method: 'PATCH',
      token: staffToken,
      body: { decision: 'approved', reviewer_note: 'Notebook diagram verified at desk.' },
    }
  );
  assert.equal(approveRes.status, 200);
  assert.equal(approveRes.json.data.status, 'approved');
  assert.equal(approveRes.json.data.item.status, 'claimed');
  assert.match(approveRes.json.data.handover_code, /^CLF-[A-Z0-9]+$/);

  const issuedCode = approveRes.json.data.handover_code;

  // Claimant sees approved code in My Claims
  const myClaims = await apiFetch<Array<{ id: string; handover_code?: string }>>('/api/v1/claims/my', {
    token: studentToken,
  });
  const foundMine = myClaims.json.data.find((c) => c.id === pendingClaimId);
  assert.equal(foundMine?.handover_code, issuedCode);

  // Wrong handover code is rejected
  const wrongHandover = await apiFetch(`/api/v1/claims/${pendingClaimId}/handover`, {
    method: 'POST',
    token: staffToken,
    body: { handover_code: 'CLF-WRONG1' },
  });
  assert.equal(wrongHandover.status, 400);

  // Valid handover code succeeds -> claim completed, item returned
  const validHandover = await apiFetch<{ status: string; item: { status: string } }>(
    `/api/v1/claims/${pendingClaimId}/handover`,
    {
      method: 'POST',
      token: staffToken,
      body: { handover_code: issuedCode },
    }
  );
  assert.equal(validHandover.status, 200);
  assert.equal(validHandover.json.data.status, 'completed');
  assert.equal(validHandover.json.data.item.status, 'returned');

  // Re-using the same code fails
  const reuseHandover = await apiFetch(`/api/v1/claims/${pendingClaimId}/handover`, {
    method: 'POST',
    token: staffToken,
    body: { handover_code: issuedCode },
  });
  assert.equal(reuseHandover.status, 400);
});
