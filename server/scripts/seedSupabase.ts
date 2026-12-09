import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { serverEnv } from '../config/env';
import { DEMO_USERS_SEED } from '../repositories/seedData';
import { SupabaseRepository } from '../repositories/supabaseRepository';
import { encryptHandoverCode, hashVerificationCode } from '../utils/crypto';

async function seedSupabase() {
  if (!serverEnv.hasSupabaseConfig) {
    console.error(
      'Missing SUPABASE_URL, SUPABASE_ANON_KEY, or SUPABASE_SERVICE_ROLE_KEY in environment.'
    );
    process.exit(1);
  }

  const repo = new SupabaseRepository();
  const admin = repo.getAdminClient();
  const userIdsByEmail = new Map<string, string>();

  console.log('1. Seeding Supabase Auth users & profiles...');
  for (const seedUser of DEMO_USERS_SEED) {
    const existing = await repo.getProfileByEmail(seedUser.college_email);
    if (existing) {
      userIdsByEmail.set(seedUser.college_email, existing.id);
      await admin
        .from('profiles')
        .update({ role: seedUser.role, department: seedUser.department })
        .eq('id', existing.id);
      continue;
    }

    const { data, error } = await admin.auth.admin.createUser({
      email: seedUser.college_email,
      password: seedUser.password,
      email_confirm: true,
      user_metadata: {
        full_name: seedUser.full_name,
        student_id: seedUser.student_id,
        department: seedUser.department,
      },
    });

    if (error || !data.user) {
      throw new Error(`Failed creating auth user ${seedUser.college_email}: ${error?.message}`);
    }

    await admin.from('profiles').upsert(
      {
        id: data.user.id,
        full_name: seedUser.full_name,
        college_email: seedUser.college_email,
        student_id: seedUser.student_id,
        department: seedUser.department,
        role: seedUser.role,
      },
      { onConflict: 'id' }
    );

    userIdsByEmail.set(seedUser.college_email, data.user.id);
  }

  const studentId = userIdsByEmail.get('aarav.sharma@campus.edu')!;
  const staffId = userIdsByEmail.get('priya.staff@campus.edu')!;
  const meeraId = userIdsByEmail.get('meera.kapoor@campus.edu')!;

  const { count: existingItemsCount } = await admin
    .from('items')
    .select('id', { count: 'exact', head: true });

  if ((existingItemsCount || 0) > 0) {
    console.log(`Database already contains ${existingItemsCount} item records. Skipping sample items seed.`);
    return;
  }

  console.log('2. Seeding sample campus items & photos...');
  const sampleItems = [
    {
      reporter_id: staffId,
      type: 'found',
      category: 'Stationery',
      title: 'Blue Spiral Lecture Notebook & Gel Pen',
      location: 'Library',
      description:
        'Royal blue spiral-bound notebook with a black gel pen tucked inside. Left on the second-floor quiet reading table near the east windows.',
      status: 'active',
      distinguishing_note: 'Has handwritten calculus formulas on the inner cover.',
      imageFile: 'item_blue_notebook_1796795757615.jpg',
    },
    {
      reporter_id: meeraId,
      type: 'lost',
      category: 'Electronics',
      title: 'Matte Black Wireless Over-Ear Headphones',
      location: 'Main Block',
      description:
        'Matte black Bluetooth over-ear headphones lost after the morning Algorithms lecture in Room 204.',
      status: 'active',
      imageFile: 'item_wireless_headphones_1796795757753.jpg',
    },
    {
      reporter_id: staffId,
      type: 'found',
      category: 'Accessories',
      title: 'Brushed Stainless Steel Water Bottle',
      location: 'Cafeteria',
      description:
        '750ml brushed stainless steel insulated bottle with a matte black loop cap found by the window booths.',
      status: 'active',
      imageFile: 'item_water_bottle_1796795757548.jpg',
    },
    {
      reporter_id: staffId,
      type: 'found',
      category: 'Stationery',
      title: 'Casio Scientific Calculator & Drafting Pencil Set',
      location: 'Library',
      description:
        'Dark charcoal Casio fx-991EX scientific calculator with a silver mechanical pencil and brown leather pouch found at Library Carrel 18.',
      status: 'active',
      distinguishing_note: 'Tiny initials engraved on the back of the calculator cover.',
      imageFile: 'item_library_stationery_1796795757507.jpg',
    },
    {
      reporter_id: staffId,
      type: 'found',
      category: 'Bags',
      title: 'Deep Navy University Crest Backpack',
      location: 'Student Union',
      description:
        'Structured navy canvas backpack with gold zippers turned in at the Student Union courtyard bench.',
      status: 'claimed',
      imageFile: 'item_campus_backpack_1796795758223.jpg',
    },
    {
      reporter_id: meeraId,
      type: 'found',
      category: 'Accessories',
      title: 'Slate Hard-Shell Eyeglasses Case & Brass Keys',
      location: 'Science Building',
      description:
        'Dark slate hard-shell glasses case together with a brass key clip and three keys left outside Chemistry Lab 3.',
      status: 'active',
      imageFile: 'item_glasses_keys_1796795758720.jpg',
    },
    {
      reporter_id: staffId,
      type: 'found',
      category: 'Stationery',
      title: 'Hardbound Grid Sketchbook & Fineliners',
      location: 'Library',
      description:
        'Black A5 dotted grid notebook with three technical fineliner pens found near the Library Reference Desk.',
      status: 'active',
    },
  ];

  const insertedIds: string[] = [];
  for (const item of sampleItems) {
    const { imageFile, ...insertPayload } = item;
    const { data: created, error } = await admin
      .from('items')
      .insert({
        ...insertPayload,
        date_event: new Date().toISOString().slice(0, 10),
      })
      .select('id')
      .single();

    if (error || !created) {
      throw new Error(`Failed inserting item ${item.title}: ${error?.message}`);
    }
    insertedIds.push(created.id);

    if (imageFile) {
      const localPath = path.resolve(process.cwd(), 'src/assets/images', imageFile);
      if (fs.existsSync(localPath)) {
        const buffer = fs.readFileSync(localPath);
        await repo.uploadItemPhoto(created.id, buffer, 'image/jpeg', 'jpg');
      }
    }
  }

  console.log('3. Seeding sample claims & handover verification record...');
  if (insertedIds[4]) {
    const { data: approvedClaim } = await admin
      .from('claims')
      .insert({
        item_id: insertedIds[4],
        claimant_id: studentId,
        private_proof:
          'Inside the front zippered pocket there is a silver flash drive with a blue lanyard and a sticker reading CS-302 inside the laptop sleeve.',
        status: 'approved',
        reviewer_note: 'Verified inner compartment contents match item on shelf B-12.',
        reviewed_by: staffId,
      })
      .select('id')
      .single();

    if (approvedClaim) {
      await admin.from('handovers').insert({
        claim_id: approvedClaim.id,
        item_id: insertedIds[4],
        verification_code_hash: hashVerificationCode('CLF-4829'),
        encrypted_code_token: encryptHandoverCode(
          'CLF-4829',
          serverEnv.handoverEncryptionSecret
        ),
        status: 'pending',
        expires_at: new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString(),
      });
    }
  }

  if (insertedIds[0]) {
    await admin.from('claims').insert({
      item_id: insertedIds[0],
      claimant_id: studentId,
      private_proof:
        'Page 12 contains a red ink diagram for Differential Equations Week 4, and initials A.S. on the back inside cover.',
      status: 'pending',
    });
  }

  console.log('Supabase seed complete.');
}

seedSupabase().catch((err) => {
  console.error('Supabase seed failed:', err);
  process.exit(1);
});
