import { CreateItemPayload } from '../services/itemService';
import { PublicItem } from '../types/models';

export interface DemoItemSeed extends Omit<CreateItemPayload, 'date_event'> {
  id: string;
  photo: string;
  hoursAgo: number;
}

export const DEMO_ITEM_SEEDS: DemoItemSeed[] = [
  {
    id: 'seed-found-1',
    type: 'found',
    category: 'Stationery',
    title: 'Blue Spiral Lecture Notebook & Black Gel Pen',
    location: 'Library',
    description:
      'Found on quiet study table #4 on the second floor of Central Library with handwritten calculus formulas inside.',
    distinguishing_note: 'Small university emblem sticker on inside back cover.',
    photo: '/src/assets/images/item_blue_notebook_1796795757615.jpg',
    hoursAgo: 2,
  },
  {
    id: 'seed-found-2',
    type: 'found',
    category: 'Stationery',
    title: 'Casio Scientific Calculator & Drafting Pencil Set',
    location: 'Library',
    description:
      'Turned in at the Central Library circulation counter near the reference section.',
    distinguishing_note: 'Initials etched softly near the battery cover.',
    photo: '/src/assets/images/item_library_stationery_1796795757507.jpg',
    hoursAgo: 4,
  },
  {
    id: 'seed-found-3',
    type: 'found',
    category: 'Electronics',
    title: 'Matte Black Wireless Over-Ear Headphones',
    location: 'Main Block',
    description:
      'Found neatly folded inside a fabric sleeve beside Lecture Hall B12 after the morning algorithms lecture.',
    distinguishing_note: 'Small scuff mark on the left ear cup hinge.',
    photo: '/src/assets/images/item_wireless_headphones_1796795757753.jpg',
    hoursAgo: 6,
  },
  {
    id: 'seed-found-4',
    type: 'found',
    category: 'Accessories',
    title: 'Brushed Stainless Steel Insulated Water Bottle',
    location: 'Cafeteria',
    description:
      'Left on the window counter in the Main Cafeteria during lunch break.',
    distinguishing_note: 'Dented base rim and dark matte screw cap.',
    photo: '/src/assets/images/item_water_bottle_1796795757548.jpg',
    hoursAgo: 9,
  },
  {
    id: 'seed-lost-5',
    type: 'lost',
    category: 'Bags',
    title: 'Navy Campus Backpack with Laptop Sleeve',
    location: 'Student Union',
    description:
      'Left near the Student Union lounge seating area during the afternoon club fair.',
    distinguishing_note: 'Keychain carabiner clipped to the front zipper.',
    photo: '/src/assets/images/item_campus_backpack_1796795758223.jpg',
    hoursAgo: 12,
  },
  {
    id: 'seed-found-6',
    type: 'found',
    category: 'Documents & ID Cards',
    title: 'Prescription Glasses & Dorm Keyring Set',
    location: 'Computer Center',
    description:
      'Handed to the Lab Assistant at Computer Center Terminal Room 2. Any personal ID details are kept confidential.',
    distinguishing_note: 'Tortoiseshell frame with brass tag on key ring.',
    photo: '/src/assets/images/item_glasses_keys_1796795758720.jpg',
    hoursAgo: 18,
  },
  {
    id: 'seed-lost-7',
    type: 'lost',
    category: 'Books',
    title: 'Data Structures & Algorithms Hardcover Textbook',
    location: 'Science Building',
    description:
      'Misplaced in Physics Seminar Hall C after the afternoon tutorial session.',
    distinguishing_note: 'Sticky index tabs along chapters 4 and 7.',
    photo: '/src/assets/images/item_blue_notebook_1796795757615.jpg',
    hoursAgo: 26,
  },
  {
    id: 'seed-found-8',
    type: 'found',
    category: 'Stationery',
    title: 'Zippered Canvas Pencil Case with Highlighters',
    location: 'Library',
    description:
      'Discovered beside the Library printer kiosk containing pastel highlighters and a brass ruler.',
    distinguishing_note: 'Keyring tag clipped to the zipper pull.',
    photo: '/src/assets/images/item_library_stationery_1796795757507.jpg',
    hoursAgo: 32,
  },
  {
    id: 'seed-lost-9',
    type: 'lost',
    category: 'Electronics',
    title: 'Noise-Cancelling Headphones in Travel Pouch',
    location: 'Auditorium',
    description:
      'Possibly left under row F seats following the guest engineering symposium.',
    distinguishing_note: 'Short braided USB-C cable tucked inside the mesh pocket.',
    photo: '/src/assets/images/item_wireless_headphones_1796795757753.jpg',
    hoursAgo: 44,
  },
  {
    id: 'seed-found-10',
    type: 'found',
    category: 'Bags',
    title: 'Dark Canvas Daypack with Side Bottle Pocket',
    location: 'Sports Complex',
    description:
      'Collected near the indoor badminton courts reception desk after evening practice.',
    distinguishing_note: 'Woven luggage strap tied around the top grab handle.',
    photo: '/src/assets/images/item_campus_backpack_1796795758223.jpg',
    hoursAgo: 56,
  },
];

export const DEMO_REPORTER_ID = 'demo-campus-desk';

export function buildDemoCampusItems(nowMs: number = Date.now()): PublicItem[] {
  return DEMO_ITEM_SEEDS.map((seed) => {
    const iso = new Date(nowMs - seed.hoursAgo * 60 * 60 * 1000).toISOString();
    return {
      id: seed.id,
      reporter_id: DEMO_REPORTER_ID,
      type: seed.type,
      category: seed.category,
      title: seed.title,
      location: seed.location,
      description: seed.description,
      status: 'active',
      distinguishing_note: seed.distinguishing_note,
      created_at: iso,
      updated_at: iso,
      reporter_label: 'Verified Campus Member · Help-Desk Sample',
      active_claims_count: 0,
      photos: [
        {
          id: `${seed.id}-photo-0`,
          item_id: seed.id,
          storage_path: seed.photo,
          created_at: iso,
        },
      ],
    };
  });
}

export const DEMO_CAMPUS_ITEMS: PublicItem[] = buildDemoCampusItems();
