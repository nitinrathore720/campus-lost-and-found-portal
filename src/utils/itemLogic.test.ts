import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canUserTransitionClaim,
  computeDashboardStats,
  filterAndSortItems,
  findSimilarItems,
  generateHandoverCode,
  sanitizePublicItem,
  validateImageFile,
} from './itemLogic';
import { Claim, Item, Photo, PublicItem } from '../types/models';

const NOW = new Date('2026-12-08T12:00:00.000Z').getTime();

const SAMPLE_ITEMS: PublicItem[] = [
  {
    id: 'item-1',
    reporter_id: 'user-staff-1',
    type: 'found',
    category: 'Stationery',
    title: 'Blue Spiral Notebook',
    location: 'Library',
    description: 'Royal blue spiral lecture notebook with black gel pen left on 2nd floor reading table.',
    status: 'active',
    created_at: '2026-12-08T10:00:00.000Z',
    updated_at: '2026-12-08T10:00:00.000Z',
    photos: [],
    reporter_label: 'Campus Help-Desk Staff',
    active_claims_count: 1,
  },
  {
    id: 'item-2',
    reporter_id: 'user-student-2',
    type: 'found',
    category: 'Stationery',
    title: 'Casio Scientific Calculator & Pencil Pouch',
    location: 'Library',
    description: 'Dark charcoal scientific calculator with silver mechanical pencil near study carrels.',
    status: 'active',
    created_at: '2026-12-08T08:00:00.000Z',
    updated_at: '2026-12-08T08:00:00.000Z',
    photos: [],
    reporter_label: 'Verified Student Member',
    active_claims_count: 0,
  },
  {
    id: 'item-3',
    reporter_id: 'user-student-3',
    type: 'lost',
    category: 'Stationery',
    title: 'Lost Scientific Calculator',
    location: 'Library',
    description: 'Lost my charcoal Casio scientific calculator in the Library reading room.',
    status: 'active',
    created_at: '2026-12-08T09:00:00.000Z',
    updated_at: '2026-12-08T09:00:00.000Z',
    photos: [],
    reporter_label: 'Verified Student Member',
    active_claims_count: 0,
  },
  {
    id: 'item-4',
    reporter_id: 'user-student-4',
    type: 'found',
    category: 'Electronics',
    title: 'Wireless Headphones',
    location: 'Main Block',
    description: 'Matte black over-ear wireless headphones left in Lecture Hall 204.',
    status: 'active',
    created_at: '2026-12-01T10:00:00.000Z',
    updated_at: '2026-12-01T10:00:00.000Z',
    photos: [],
    reporter_label: 'Verified Student Member',
    active_claims_count: 0,
  },
];

test('mandatory demo filter: Found + Stationery + Library returns exact library stationery found items', () => {
  const results = filterAndSortItems(
    SAMPLE_ITEMS,
    {
      type: 'found',
      category: 'Stationery',
      location: 'Library',
      sort: 'newest',
    },
    NOW
  );

  assert.equal(results.length, 2);
  assert.equal(results[0].id, 'item-1');
  assert.equal(results[1].id, 'item-2');
  assert.ok(results.every((r) => r.type === 'found' && r.category === 'Stationery' && r.location === 'Library'));
});

test('smart matching finds real opposite-type portal records and never invents items', () => {
  const lostCalc = SAMPLE_ITEMS[2];
  const matches = findSimilarItems(lostCalc, SAMPLE_ITEMS, 3);

  assert.ok(matches.length >= 1);
  assert.equal(matches[0].item.id, 'item-2');
  assert.ok(matches[0].reasons.some((r) => r.includes('Stationery')));
});

test('sanitizePublicItem hides private student_id and college_email', () => {
  const rawItem: Item = {
    id: 'item-99',
    reporter_id: 'u-1',
    type: 'found',
    category: 'Bags',
    title: 'Navy Backpack',
    location: 'Cafeteria',
    description: 'Found near seating',
    status: 'active',
    created_at: '2026-12-08T10:00:00.000Z',
    updated_at: '2026-12-08T10:00:00.000Z',
  };
  const photos: Photo[] = [
    { id: 'p-1', item_id: 'item-99', storage_path: '/img/bag.jpg', created_at: '2026-12-08T10:00:00.000Z' },
  ];
  const pub = sanitizePublicItem(rawItem, photos, { id: 'u-1', role: 'student' });

  assert.equal(pub.reporter_label, 'Verified Student Member');
  assert.equal('college_email' in pub, false);
  assert.equal('student_id' in pub, false);
  assert.equal(pub.photos.length, 1);
});

test('claim verification state machine enforces role permissions', () => {
  assert.equal(canUserTransitionClaim('student', 'pending', 'approve'), false);
  assert.equal(canUserTransitionClaim('student', 'pending', 'withdraw'), true);
  assert.equal(canUserTransitionClaim('staff', 'pending', 'approve'), true);
  assert.equal(canUserTransitionClaim('admin', 'approved', 'complete_handover'), true);
  assert.equal(canUserTransitionClaim('staff', 'rejected', 'complete_handover'), false);

  const code = generateHandoverCode(4242);
  assert.match(code, /^CLF-\d{4}$/);
});

test('dashboard stats and image validation behave accurately', () => {
  const claims: Claim[] = [
    {
      id: 'c-1',
      item_id: 'item-1',
      claimant_id: 'u-stu',
      private_proof: 'Has my initials inside cover',
      status: 'pending',
      created_at: '2026-12-08T11:00:00.000Z',
      updated_at: '2026-12-08T11:00:00.000Z',
    },
  ];
  const stats = computeDashboardStats(SAMPLE_ITEMS, claims, 'u-stu');
  assert.equal(stats.total_items, 4);
  assert.equal(stats.found_items, 3);
  assert.equal(stats.lost_items, 1);
  assert.equal(stats.my_active_claims, 1);

  assert.equal(validateImageFile({ name: 'ok.jpg', type: 'image/jpeg', size: 1024 }).valid, true);
  assert.equal(validateImageFile({ name: 'bad.pdf', type: 'application/pdf', size: 1024 }).valid, false);
  assert.equal(validateImageFile({ name: 'huge.png', type: 'image/png', size: 8 * 1024 * 1024 }).valid, false);
});
