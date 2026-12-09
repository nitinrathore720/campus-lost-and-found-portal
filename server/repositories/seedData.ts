import { serverEnv } from '../config/env';
import {
  encryptHandoverCode,
  hashPassword,
  hashVerificationCode,
} from '../utils/crypto';
import type {
  ActivityLog,
  Claim,
  IssueReport,
  Item,
  NotificationItem,
  NotificationPreferences,
  Photo,
} from '../../src/types/models';
import type { HandoverRecord, ProfileRecord } from './types';

export interface LocalPreviewState {
  profiles: ProfileRecord[];
  items: Item[];
  photos: Photo[];
  claims: Claim[];
  handovers: HandoverRecord[];
  notifications: NotificationItem[];
  issueReports: IssueReport[];
  activityLogs: ActivityLog[];
  preferencesByUser: Record<string, NotificationPreferences>;
  uploadedFiles: Map<string, { buffer: Buffer; mimeType: string }>;
}

export const DEMO_USERS_SEED = [
  {
    id: '11111111-1111-4111-8111-111111111101',
    full_name: 'Aarav Sharma',
    college_email: 'aarav.sharma@campus.edu',
    student_id: 'STU-2026-0412',
    department: 'Computer Science & Engineering',
    role: 'student' as const,
    password: 'DemoStudent123!',
  },
  {
    id: '11111111-1111-4111-8111-111111111102',
    full_name: 'Priya Nair',
    college_email: 'priya.staff@campus.edu',
    student_id: 'STF-2026-0104',
    department: 'Campus Student Services',
    role: 'staff' as const,
    password: 'DemoStaff123!',
  },
  {
    id: '11111111-1111-4111-8111-111111111103',
    full_name: 'Dr. Vikram Rao',
    college_email: 'admin.helpdesk@campus.edu',
    student_id: 'ADM-2026-0008',
    department: 'Campus Administration',
    role: 'admin' as const,
    password: 'DemoAdmin123!',
  },
  {
    id: '11111111-1111-4111-8111-111111111104',
    full_name: 'Meera Kapoor',
    college_email: 'meera.kapoor@campus.edu',
    student_id: 'STU-2026-0891',
    department: 'Electronics & Communication',
    role: 'student' as const,
    password: 'DemoStudent123!',
  },
];

export function createInitialSeedState(): LocalPreviewState {
  const now = Date.now();
  const hoursAgo = (h: number) => new Date(now - h * 3600 * 1000).toISOString();
  const futureDays = (d: number) => new Date(now + d * 24 * 3600 * 1000).toISOString();

  const profiles: ProfileRecord[] = DEMO_USERS_SEED.map((u) => ({
    id: u.id,
    full_name: u.full_name,
    college_email: u.college_email,
    student_id: u.student_id,
    department: u.department,
    role: u.role,
    password_hash: hashPassword(u.password),
    created_at: hoursAgo(120),
    updated_at: hoursAgo(120),
  }));

  const items: Item[] = [
    {
      id: '22222222-2222-4222-8222-222222222101',
      reporter_id: DEMO_USERS_SEED[1].id,
      type: 'found',
      category: 'Stationery',
      title: 'Blue Spiral Lecture Notebook & Gel Pen',
      location: 'Library',
      description:
        'Royal blue spiral-bound notebook with a black gel pen tucked inside. Left on the second-floor quiet reading table near the east windows.',
      status: 'active',
      date_event: hoursAgo(2).slice(0, 10),
      distinguishing_note: 'Has handwritten calculus formulas on the inner cover.',
      created_at: hoursAgo(2),
      updated_at: hoursAgo(2),
    },
    {
      id: '22222222-2222-4222-8222-222222222102',
      reporter_id: DEMO_USERS_SEED[3].id,
      type: 'lost',
      category: 'Electronics',
      title: 'Matte Black Wireless Over-Ear Headphones',
      location: 'Main Block',
      description:
        'Matte black Bluetooth over-ear headphones lost after the morning Algorithms lecture in Room 204.',
      status: 'active',
      date_event: hoursAgo(3).slice(0, 10),
      created_at: hoursAgo(3),
      updated_at: hoursAgo(3),
    },
    {
      id: '22222222-2222-4222-8222-222222222103',
      reporter_id: DEMO_USERS_SEED[1].id,
      type: 'found',
      category: 'Accessories',
      title: 'Brushed Stainless Steel Water Bottle',
      location: 'Cafeteria',
      description:
        '750ml brushed stainless steel insulated bottle with a matte black loop cap found by the window booths.',
      status: 'active',
      date_event: hoursAgo(5).slice(0, 10),
      created_at: hoursAgo(5),
      updated_at: hoursAgo(5),
    },
    {
      id: '22222222-2222-4222-8222-222222222104',
      reporter_id: DEMO_USERS_SEED[1].id,
      type: 'found',
      category: 'Stationery',
      title: 'Casio Scientific Calculator & Drafting Pencil Set',
      location: 'Library',
      description:
        'Dark charcoal Casio fx-991EX scientific calculator with a silver mechanical pencil and brown leather pouch found at Library Carrel 18.',
      status: 'active',
      date_event: hoursAgo(7).slice(0, 10),
      distinguishing_note: 'Tiny initials engraved on the back of the calculator cover.',
      created_at: hoursAgo(7),
      updated_at: hoursAgo(7),
    },
    {
      id: '22222222-2222-4222-8222-222222222105',
      reporter_id: DEMO_USERS_SEED[0].id,
      type: 'lost',
      category: 'Stationery',
      title: 'Scientific Calculator (Charcoal Grey)',
      location: 'Library',
      description:
        'Misplaced my charcoal scientific calculator and silver drafting pencil during exam prep in the Central Library.',
      status: 'matched',
      date_event: hoursAgo(9).slice(0, 10),
      created_at: hoursAgo(9),
      updated_at: hoursAgo(8),
    },
    {
      id: '22222222-2222-4222-8222-222222222106',
      reporter_id: DEMO_USERS_SEED[1].id,
      type: 'found',
      category: 'Bags',
      title: 'Deep Navy University Crest Backpack',
      location: 'Student Union',
      description:
        'Structured navy canvas backpack with gold zippers turned in at the Student Union courtyard bench.',
      status: 'claimed',
      date_event: hoursAgo(14).slice(0, 10),
      created_at: hoursAgo(14),
      updated_at: hoursAgo(10),
    },
    {
      id: '22222222-2222-4222-8222-222222222107',
      reporter_id: DEMO_USERS_SEED[3].id,
      type: 'found',
      category: 'Accessories',
      title: 'Slate Hard-Shell Eyeglasses Case & Brass Keys',
      location: 'Science Building',
      description:
        'Dark slate hard-shell glasses case together with a brass key clip and three keys left outside Chemistry Lab 3.',
      status: 'active',
      date_event: hoursAgo(18).slice(0, 10),
      created_at: hoursAgo(18),
      updated_at: hoursAgo(18),
    },
    {
      id: '22222222-2222-4222-8222-222222222108',
      reporter_id: DEMO_USERS_SEED[1].id,
      type: 'found',
      category: 'Stationery',
      title: 'Hardbound Grid Sketchbook & Fineliners',
      location: 'Library',
      description:
        'Black A5 dotted grid notebook with three technical fineliner pens found near the Library Reference Desk.',
      status: 'active',
      date_event: hoursAgo(22).slice(0, 10),
      created_at: hoursAgo(22),
      updated_at: hoursAgo(22),
    },
    {
      id: '22222222-2222-4222-8222-222222222109',
      reporter_id: DEMO_USERS_SEED[3].id,
      type: 'lost',
      category: 'Documents & ID Cards',
      title: 'Campus Smart ID Card in Clear Sleeve',
      location: 'Computer Center',
      description:
        'Lost my university smart ID card in a clear lanyard holder near Lab B workstations.',
      status: 'active',
      date_event: hoursAgo(28).slice(0, 10),
      created_at: hoursAgo(28),
      updated_at: hoursAgo(28),
    },
    {
      id: '22222222-2222-4222-8222-222222222110',
      reporter_id: DEMO_USERS_SEED[1].id,
      type: 'found',
      category: 'Books',
      title: 'Introduction to Algorithms (4th Ed.) Textbook',
      location: 'Library',
      description:
        'Hardcover computer science textbook left on the 3rd-floor study desk with sticky tabs inside.',
      status: 'active',
      date_event: hoursAgo(36).slice(0, 10),
      created_at: hoursAgo(36),
      updated_at: hoursAgo(36),
    },
    {
      id: '22222222-2222-4222-8222-222222222111',
      reporter_id: DEMO_USERS_SEED[0].id,
      type: 'lost',
      category: 'Clothing',
      title: 'Charcoal Zip-Up Varsity Hoodie (Size M)',
      location: 'Sports Complex',
      description:
        'Left a charcoal grey cotton zip-up hoodie on the indoor basketball bleachers after evening practice.',
      status: 'active',
      date_event: hoursAgo(48).slice(0, 10),
      created_at: hoursAgo(48),
      updated_at: hoursAgo(48),
    },
    {
      id: '22222222-2222-4222-8222-222222222112',
      reporter_id: DEMO_USERS_SEED[1].id,
      type: 'found',
      category: 'Sports Equipment',
      title: 'Graphite Badminton Racket in Black Cover',
      location: 'Sports Complex',
      description:
        'Lightweight graphite badminton racket inside a zippered black sleeve left near Court 2.',
      status: 'returned',
      date_event: hoursAgo(72).slice(0, 10),
      created_at: hoursAgo(72),
      updated_at: hoursAgo(24),
    },
    {
      id: '22222222-2222-4222-8222-222222222113',
      reporter_id: DEMO_USERS_SEED[3].id,
      type: 'found',
      category: 'Electronics',
      title: '65W USB-C Laptop Power Adapter',
      location: 'Auditorium',
      description:
        'Compact white 65W USB-C charger with braided cable found in Auditorium row G after the seminar.',
      status: 'active',
      date_event: hoursAgo(90).slice(0, 10),
      created_at: hoursAgo(90),
      updated_at: hoursAgo(90),
    },
    {
      id: '22222222-2222-4222-8222-222222222114',
      reporter_id: DEMO_USERS_SEED[1].id,
      type: 'found',
      category: 'Other',
      title: 'Compact Matte Navy Folding Umbrella',
      location: 'Hostel Block',
      description:
        'Windproof folding navy umbrella left at the Hostel Block A reception lobby.',
      status: 'active',
      date_event: hoursAgo(110).slice(0, 10),
      created_at: hoursAgo(110),
      updated_at: hoursAgo(110),
    },
  ];

  const photos: Photo[] = [
    {
      id: '33333333-3333-4333-8333-333333333101',
      item_id: items[0].id,
      storage_path: '/src/assets/images/item_blue_notebook_1796795757615.jpg',
      created_at: hoursAgo(2),
    },
    {
      id: '33333333-3333-4333-8333-333333333102',
      item_id: items[1].id,
      storage_path: '/src/assets/images/item_wireless_headphones_1796795757753.jpg',
      created_at: hoursAgo(3),
    },
    {
      id: '33333333-3333-4333-8333-333333333103',
      item_id: items[2].id,
      storage_path: '/src/assets/images/item_water_bottle_1796795757548.jpg',
      created_at: hoursAgo(5),
    },
    {
      id: '33333333-3333-4333-8333-333333333104',
      item_id: items[3].id,
      storage_path: '/src/assets/images/item_library_stationery_1796795757507.jpg',
      created_at: hoursAgo(7),
    },
    {
      id: '33333333-3333-4333-8333-333333333106',
      item_id: items[5].id,
      storage_path: '/src/assets/images/item_campus_backpack_1796795758223.jpg',
      created_at: hoursAgo(14),
    },
    {
      id: '33333333-3333-4333-8333-333333333107',
      item_id: items[6].id,
      storage_path: '/src/assets/images/item_glasses_keys_1796795758720.jpg',
      created_at: hoursAgo(18),
    },
  ];

  const claimApprovedId = '44444444-4444-4444-8444-444444444201';
  const claimPendingId = '44444444-4444-4444-8444-444444444202';
  const claimCompletedId = '44444444-4444-4444-8444-444444444203';
  const claimRejectedId = '44444444-4444-4444-8444-444444444204';

  const claims: Claim[] = [
    {
      id: claimApprovedId,
      item_id: items[5].id,
      claimant_id: DEMO_USERS_SEED[0].id,
      private_proof:
        'Inside the front zippered pocket there is a silver flash drive with a blue lanyard and a sticker reading CS-302 inside the laptop sleeve.',
      status: 'approved',
      reviewer_note: 'Verified inner compartment contents match item on shelf B-12.',
      reviewed_by: 'Priya Nair',
      created_at: hoursAgo(11),
      updated_at: hoursAgo(9),
    },
    {
      id: claimPendingId,
      item_id: items[0].id,
      claimant_id: DEMO_USERS_SEED[0].id,
      private_proof:
        'Page 12 contains a red ink diagram for Differential Equations Week 4, and my initials A.S. are written in the bottom corner of the back inside cover.',
      status: 'pending',
      created_at: hoursAgo(1.5),
      updated_at: hoursAgo(1.5),
    },
    {
      id: claimCompletedId,
      item_id: items[11].id,
      claimant_id: DEMO_USERS_SEED[0].id,
      private_proof:
        'Neon yellow overgrip tape wrapped over the handle and small scuff on the top frame edge.',
      status: 'completed',
      reviewer_note: 'Handover confirmed at Sports Complex desk with ID verification.',
      reviewed_by: 'Priya Nair',
      created_at: hoursAgo(60),
      updated_at: hoursAgo(24),
    },
    {
      id: claimRejectedId,
      item_id: items[2].id,
      claimant_id: DEMO_USERS_SEED[3].id,
      private_proof: 'Bottle has a small dent near the base and a green mountain sticker.',
      status: 'rejected',
      reviewer_note: 'Found bottle has no stickers or dents on the base.',
      reviewed_by: 'Priya Nair',
      created_at: hoursAgo(4),
      updated_at: hoursAgo(3),
    },
  ];

  const handovers: HandoverRecord[] = [
    {
      id: '55555555-5555-4555-8555-555555555301',
      claim_id: claimApprovedId,
      item_id: items[5].id,
      verification_code_hash: hashVerificationCode('CLF-4829'),
      encrypted_code_token: encryptHandoverCode('CLF-4829', serverEnv.handoverEncryptionSecret),
      status: 'pending',
      expires_at: futureDays(7),
      created_at: hoursAgo(9),
      updated_at: hoursAgo(9),
    },
    {
      id: '55555555-5555-4555-8555-555555555303',
      claim_id: claimCompletedId,
      item_id: items[11].id,
      verification_code_hash: hashVerificationCode('CLF-1934'),
      encrypted_code_token: null,
      status: 'completed',
      expires_at: hoursAgo(12),
      verified_at: hoursAgo(24),
      verified_by: DEMO_USERS_SEED[1].id,
      created_at: hoursAgo(48),
      updated_at: hoursAgo(24),
    },
  ];

  const notifications: NotificationItem[] = [
    {
      id: '66666666-6666-4666-8666-666666666401',
      user_id: DEMO_USERS_SEED[0].id,
      type: 'claim_approved',
      title: 'Claim Approved — Handover Code Ready',
      message:
        'Your claim for "Deep Navy University Crest Backpack" was approved. Present code CLF-4829 at the Main Help-Desk to collect it.',
      related_item_id: items[5].id,
      related_claim_id: claimApprovedId,
      is_read: false,
      created_at: hoursAgo(9),
    },
    {
      id: '66666666-6666-4666-8666-666666666402',
      user_id: DEMO_USERS_SEED[0].id,
      type: 'matching_item_found',
      title: 'Potential Match Found at Library',
      message:
        'A found Stationery item ("Casio Scientific Calculator & Drafting Pencil Set") at Library matches your lost calculator report.',
      related_item_id: items[3].id,
      is_read: false,
      created_at: hoursAgo(7),
    },
    {
      id: '66666666-6666-4666-8666-666666666403',
      user_id: DEMO_USERS_SEED[0].id,
      type: 'claim_submitted',
      title: 'Claim Submitted for Review',
      message:
        'Your verification proof for "Blue Spiral Lecture Notebook & Gel Pen" has been securely queued for Help-Desk review.',
      related_item_id: items[0].id,
      related_claim_id: claimPendingId,
      is_read: false,
      created_at: hoursAgo(1.5),
    },
    {
      id: '66666666-6666-4666-8666-666666666404',
      user_id: DEMO_USERS_SEED[0].id,
      type: 'handover_completed',
      title: 'Handover Completed',
      message:
        'Verified handover completed for "Graphite Badminton Racket in Black Cover".',
      related_item_id: items[11].id,
      related_claim_id: claimCompletedId,
      is_read: true,
      created_at: hoursAgo(24),
    },
    {
      id: '66666666-6666-4666-8666-666666666405',
      user_id: DEMO_USERS_SEED[1].id,
      type: 'claim_submitted',
      title: 'New Claim Pending Verification',
      message:
        'A student submitted private proof for "Blue Spiral Lecture Notebook & Gel Pen". Review proof in the Admin Panel.',
      related_item_id: items[0].id,
      related_claim_id: claimPendingId,
      is_read: false,
      created_at: hoursAgo(1.5),
    },
    {
      id: '66666666-6666-4666-8666-666666666406',
      user_id: DEMO_USERS_SEED[2].id,
      type: 'claim_submitted',
      title: 'New Claim Pending Verification',
      message:
        'A student submitted private proof for "Blue Spiral Lecture Notebook & Gel Pen".',
      related_item_id: items[0].id,
      related_claim_id: claimPendingId,
      is_read: false,
      created_at: hoursAgo(1.5),
    },
  ];

  const issueReports: IssueReport[] = [
    {
      id: '77777777-7777-4777-8777-777777777501',
      item_id: items[12].id,
      reporter_id: DEMO_USERS_SEED[0].id,
      reason: 'Incorrect location tag',
      details: 'This seminar happened in Main Block Auditorium Wing B rather than Main Auditorium.',
      status: 'open',
      created_at: hoursAgo(12),
    },
  ];

  const activityLogs: ActivityLog[] = [
    {
      id: '88888888-8888-4888-8888-888888888601',
      actor_name: 'Priya Nair',
      actor_role: 'staff',
      action: 'Approved claim & issued encrypted handover verification token',
      target_label: 'Deep Navy University Crest Backpack',
      created_at: hoursAgo(9),
    },
    {
      id: '88888888-8888-4888-8888-888888888602',
      actor_name: 'Priya Nair',
      actor_role: 'staff',
      action: 'Confirmed verified handover completion',
      target_label: 'Graphite Badminton Racket in Black Cover',
      created_at: hoursAgo(24),
    },
    {
      id: '88888888-8888-4888-8888-888888888603',
      actor_name: 'Priya Nair',
      actor_role: 'staff',
      action: 'Rejected mismatched claim',
      target_label: 'Brushed Stainless Steel Water Bottle',
      created_at: hoursAgo(3),
    },
  ];

  const preferencesByUser: Record<string, NotificationPreferences> = {};
  for (const u of DEMO_USERS_SEED) {
    preferencesByUser[u.id] = {
      matching_items: true,
      claim_updates: true,
      handover_reminders: true,
      email_digest: false,
    };
  }

  return {
    profiles,
    items,
    photos,
    claims,
    handovers,
    notifications,
    issueReports,
    activityLogs,
    preferencesByUser,
    uploadedFiles: new Map(),
  };
}
