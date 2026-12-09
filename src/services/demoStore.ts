import {
  ActivityLog,
  Claim,
  IssueReport,
  Item,
  NotificationItem,
  NotificationPreferences,
  Photo,
  User,
} from '../types/models';

export interface DemoAccountRecord extends User {
  demo_password: string;
}

export interface DemoDatabase {
  users: DemoAccountRecord[];
  items: Item[];
  photos: Photo[];
  claims: Claim[];
  notifications: NotificationItem[];
  issueReports: IssueReport[];
  activityLogs: ActivityLog[];
  preferencesByUser: Record<string, NotificationPreferences>;
}

const DEMO_STORAGE_KEY = 'clf_demo_database_v1';
const DEMO_CURRENT_USER_KEY = 'clf_demo_current_user_id';

export const DEMO_CREDENTIALS = [
  {
    role: 'student' as const,
    label: 'Student Account',
    email: 'aarav.sharma@campus.edu',
    password: 'DemoStudent123!',
    name: 'Aarav Sharma',
    student_id: 'STU-2026-0412',
    department: 'Computer Science & Engineering',
  },
  {
    role: 'staff' as const,
    label: 'Help-Desk Staff',
    email: 'priya.staff@campus.edu',
    password: 'DemoStaff123!',
    name: 'Priya Nair',
    student_id: 'STF-2026-0104',
    department: 'Campus Student Services',
  },
  {
    role: 'admin' as const,
    label: 'Portal Admin',
    email: 'admin.helpdesk@campus.edu',
    password: 'DemoAdmin123!',
    name: 'Dr. Vikram Rao',
    student_id: 'ADM-2026-0008',
    department: 'Campus Administration',
  },
];

function createSeedDatabase(): DemoDatabase {
  const now = Date.now();
  const hoursAgo = (h: number) => new Date(now - h * 3600 * 1000).toISOString();

  const users: DemoAccountRecord[] = DEMO_CREDENTIALS.map((cred, index) => ({
    id: `demo-user-${index + 1}`,
    full_name: cred.name,
    college_email: cred.email,
    student_id: cred.student_id,
    department: cred.department,
    role: cred.role,
    demo_password: cred.password,
  }));

  // Add an extra demo student who reported/claimed other items
  users.push({
    id: 'demo-user-4',
    full_name: 'Meera Kapoor',
    college_email: 'meera.kapoor@campus.edu',
    student_id: 'STU-2026-0891',
    department: 'Electronics & Communication',
    role: 'student',
    demo_password: 'DemoStudent123!',
  });

  const items: Item[] = [
    {
      id: 'item-101',
      reporter_id: 'demo-user-2',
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
      id: 'item-102',
      reporter_id: 'demo-user-4',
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
      id: 'item-103',
      reporter_id: 'demo-user-2',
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
      id: 'item-104',
      reporter_id: 'demo-user-2',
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
      id: 'item-105',
      reporter_id: 'demo-user-1',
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
      id: 'item-106',
      reporter_id: 'demo-user-2',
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
      id: 'item-107',
      reporter_id: 'demo-user-4',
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
      id: 'item-108',
      reporter_id: 'demo-user-2',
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
      id: 'item-109',
      reporter_id: 'demo-user-4',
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
      id: 'item-110',
      reporter_id: 'demo-user-2',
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
      id: 'item-111',
      reporter_id: 'demo-user-1',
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
      id: 'item-112',
      reporter_id: 'demo-user-2',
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
      id: 'item-113',
      reporter_id: 'demo-user-4',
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
      id: 'item-114',
      reporter_id: 'demo-user-2',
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
      id: 'photo-101',
      item_id: 'item-101',
      storage_path: '/src/assets/images/item_blue_notebook_1796795757615.jpg',
      created_at: hoursAgo(2),
    },
    {
      id: 'photo-102',
      item_id: 'item-102',
      storage_path: '/src/assets/images/item_wireless_headphones_1796795757753.jpg',
      created_at: hoursAgo(3),
    },
    {
      id: 'photo-103',
      item_id: 'item-103',
      storage_path: '/src/assets/images/item_water_bottle_1796795757548.jpg',
      created_at: hoursAgo(5),
    },
    {
      id: 'photo-104',
      item_id: 'item-104',
      storage_path: '/src/assets/images/item_library_stationery_1796795757507.jpg',
      created_at: hoursAgo(7),
    },
    {
      id: 'photo-106',
      item_id: 'item-106',
      storage_path: '/src/assets/images/item_campus_backpack_1796795758223.jpg',
      created_at: hoursAgo(14),
    },
    {
      id: 'photo-107',
      item_id: 'item-107',
      storage_path: '/src/assets/images/item_glasses_keys_1796795758720.jpg',
      created_at: hoursAgo(18),
    },
  ];

  const claims: Claim[] = [
    {
      id: 'claim-201',
      item_id: 'item-106',
      claimant_id: 'demo-user-1',
      private_proof:
        'Inside the front zippered pocket there is a silver flash drive with a blue lanyard and a sticker reading CS-302 inside the laptop sleeve.',
      status: 'approved',
      handover_code: 'CLF-4829',
      reviewer_note: 'Verified inner compartment contents match item on shelf B-12.',
      reviewed_by: 'Priya Nair',
      created_at: hoursAgo(11),
      updated_at: hoursAgo(9),
    },
    {
      id: 'claim-202',
      item_id: 'item-101',
      claimant_id: 'demo-user-1',
      private_proof:
        'Page 12 contains a red ink diagram for Differential Equations Week 4, and my initials A.S. are written in the bottom corner of the back inside cover.',
      status: 'pending',
      created_at: hoursAgo(1.5),
      updated_at: hoursAgo(1.5),
    },
    {
      id: 'claim-203',
      item_id: 'item-112',
      claimant_id: 'demo-user-1',
      private_proof:
        'Neon yellow overgrip tape wrapped over the handle and small scuff on the top frame edge.',
      status: 'completed',
      handover_code: 'CLF-1934',
      reviewer_note: 'Handover confirmed at Sports Complex desk with ID verification.',
      reviewed_by: 'Priya Nair',
      created_at: hoursAgo(60),
      updated_at: hoursAgo(24),
    },
    {
      id: 'claim-204',
      item_id: 'item-103',
      claimant_id: 'demo-user-4',
      private_proof: 'Bottle has a small dent near the base and a green mountain sticker.',
      status: 'rejected',
      reviewer_note: 'Found bottle has no stickers or dents on the base.',
      reviewed_by: 'Priya Nair',
      created_at: hoursAgo(4),
      updated_at: hoursAgo(3),
    },
  ];

  const notifications: NotificationItem[] = [
    {
      id: 'notif-1',
      user_id: 'demo-user-1',
      type: 'claim_approved',
      title: 'Claim Approved — Handover Code Ready',
      message:
        'Your claim for "Deep Navy University Crest Backpack" was approved. Present code CLF-4829 at the Main Help-Desk to collect it.',
      related_item_id: 'item-106',
      related_claim_id: 'claim-201',
      is_read: false,
      created_at: hoursAgo(9),
    },
    {
      id: 'notif-2',
      user_id: 'demo-user-1',
      type: 'matching_item_found',
      title: 'Potential Match Found at Library',
      message:
        'A found Stationery item ("Casio Scientific Calculator & Drafting Pencil Set") at Library matches your lost calculator report.',
      related_item_id: 'item-104',
      is_read: false,
      created_at: hoursAgo(7),
    },
    {
      id: 'notif-3',
      user_id: 'demo-user-1',
      type: 'claim_submitted',
      title: 'Claim Submitted for Review',
      message:
        'Your verification proof for "Blue Spiral Lecture Notebook & Gel Pen" has been securely queued for Help-Desk review.',
      related_item_id: 'item-101',
      related_claim_id: 'claim-202',
      is_read: false,
      created_at: hoursAgo(1.5),
    },
    {
      id: 'notif-4',
      user_id: 'demo-user-1',
      type: 'handover_completed',
      title: 'Handover Completed',
      message:
        'Verified handover completed for "Graphite Badminton Racket in Black Cover" (Code CLF-1934).',
      related_item_id: 'item-112',
      related_claim_id: 'claim-203',
      is_read: true,
      created_at: hoursAgo(24),
    },
    {
      id: 'notif-5',
      user_id: 'demo-user-2',
      type: 'claim_submitted',
      title: 'New Claim Pending Verification',
      message:
        'A student submitted private proof for "Blue Spiral Lecture Notebook & Gel Pen". Review proof in the Admin Panel.',
      related_item_id: 'item-101',
      related_claim_id: 'claim-202',
      is_read: false,
      created_at: hoursAgo(1.5),
    },
    {
      id: 'notif-6',
      user_id: 'demo-user-3',
      type: 'claim_submitted',
      title: 'New Claim Pending Verification',
      message:
        'A student submitted private proof for "Blue Spiral Lecture Notebook & Gel Pen".',
      related_item_id: 'item-101',
      related_claim_id: 'claim-202',
      is_read: false,
      created_at: hoursAgo(1.5),
    },
  ];

  const issueReports: IssueReport[] = [
    {
      id: 'issue-1',
      item_id: 'item-113',
      reporter_id: 'demo-user-1',
      reason: 'Incorrect location tag',
      details: 'This seminar happened in Main Block Auditorium Wing B rather than Main Auditorium.',
      status: 'open',
      created_at: hoursAgo(12),
    },
  ];

  const activityLogs: ActivityLog[] = [
    {
      id: 'log-1',
      actor_name: 'Priya Nair',
      actor_role: 'staff',
      action: 'Approved claim & issued code CLF-4829',
      target_label: 'Deep Navy University Crest Backpack',
      created_at: hoursAgo(9),
    },
    {
      id: 'log-2',
      actor_name: 'Priya Nair',
      actor_role: 'staff',
      action: 'Confirmed verified handover (CLF-1934)',
      target_label: 'Graphite Badminton Racket in Black Cover',
      created_at: hoursAgo(24),
    },
    {
      id: 'log-3',
      actor_name: 'Priya Nair',
      actor_role: 'staff',
      action: 'Rejected mismatched claim',
      target_label: 'Brushed Stainless Steel Water Bottle',
      created_at: hoursAgo(3),
    },
  ];

  return {
    users,
    items,
    photos,
    claims,
    notifications,
    issueReports,
    activityLogs,
    preferencesByUser: {
      'demo-user-1': {
        matching_items: true,
        claim_updates: true,
        handover_reminders: true,
        email_digest: false,
      },
    },
  };
}

export function loadDemoDb(): DemoDatabase {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (!raw) {
      const seeded = createSeedDatabase();
      saveDemoDb(seeded);
      return seeded;
    }
    const parsed = JSON.parse(raw) as DemoDatabase;
    if (!parsed || !Array.isArray(parsed.items) || !Array.isArray(parsed.users)) {
      const seeded = createSeedDatabase();
      saveDemoDb(seeded);
      return seeded;
    }
    return parsed;
  } catch {
    return createSeedDatabase();
  }
}

export function saveDemoDb(db: DemoDatabase): void {
  try {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Ignore storage limit errors
  }
}

export function resetDemoDb(): DemoDatabase {
  const fresh = createSeedDatabase();
  saveDemoDb(fresh);
  return fresh;
}

export function getDemoCurrentUserId(): string | null {
  try {
    return localStorage.getItem(DEMO_CURRENT_USER_KEY);
  } catch {
    return null;
  }
}

export function setDemoCurrentUserId(userId: string | null): void {
  try {
    if (userId) {
      localStorage.setItem(DEMO_CURRENT_USER_KEY, userId);
    } else {
      localStorage.removeItem(DEMO_CURRENT_USER_KEY);
    }
  } catch {
    // Ignore
  }
}
