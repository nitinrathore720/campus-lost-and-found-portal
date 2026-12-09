import {
  CAMPUS_LOCATIONS,
  ITEM_CATEGORIES,
  PublicItem,
} from '../types/models';
import { findSimilarItems } from '../utils/itemLogic';
import { apiRequest } from './apiClient';
import { itemService } from './itemService';

export interface DescribeSuggestion {
  improved_title: string;
  improved_description: string;
  suggested_category: string;
  suggested_location: string;
  source_mode: 'api' | 'fallback';
}

export interface MatchSuggestionResponse {
  answer: string;
  matches: PublicItem[];
  source_mode: 'api' | 'fallback';
}

const KEYWORD_TO_CATEGORY: Array<{ keywords: string[]; category: string }> = [
  { keywords: ['phone', 'laptop', 'headphone', 'earbud', 'charger', 'usb', 'tablet', 'watch', 'airpods'], category: 'Electronics' },
  { keywords: ['notebook', 'pen', 'pencil', 'calculator', 'sketchbook', 'marker', 'ruler', 'stationery'], category: 'Stationery' },
  { keywords: ['bag', 'backpack', 'tote', 'pouch', 'sling', 'luggage', 'duffel'], category: 'Bags' },
  { keywords: ['id', 'card', 'passport', 'license', 'certificate', 'document', 'wallet'], category: 'Documents & ID Cards' },
  { keywords: ['hoodie', 'jacket', 'shirt', 'cap', 'scarf', 'sweater', 'coat'], category: 'Clothing' },
  { keywords: ['bottle', 'glasses', 'spectacles', 'key', 'keys', 'ring', 'bracelet', 'lanyard'], category: 'Accessories' },
  { keywords: ['book', 'textbook', 'novel', 'manual', 'edition'], category: 'Books' },
  { keywords: ['racket', 'ball', 'bat', 'helmet', 'jersey', 'badminton', 'tennis'], category: 'Sports Equipment' },
];

const KEYWORD_TO_LOCATION: Array<{ keywords: string[]; location: string }> = [
  { keywords: ['library', 'reading', 'carrel', 'study', 'book'], location: 'Library' },
  { keywords: ['cafe', 'cafeteria', 'canteen', 'lunch', 'coffee', 'dining'], location: 'Cafeteria' },
  { keywords: ['lab', 'chemistry', 'physics', 'bio', 'science'], location: 'Science Building' },
  { keywords: ['computer', 'coding', 'workstation', 'terminal', 'server'], location: 'Computer Center' },
  { keywords: ['court', 'gym', 'bleachers', 'badminton', 'sports', 'field'], location: 'Sports Complex' },
  { keywords: ['seminar', 'auditorium', 'stage', 'row'], location: 'Auditorium' },
  { keywords: ['union', 'courtyard', 'club', 'student center'], location: 'Student Union' },
  { keywords: ['hostel', 'dorm', 'lobby', 'room'], location: 'Hostel Block' },
  { keywords: ['lecture', 'classroom', 'main block', 'hall'], location: 'Main Block' },
];

function inferCategory(text: string): string {
  const lower = text.toLowerCase();
  for (const entry of KEYWORD_TO_CATEGORY) {
    if (entry.keywords.some((kw) => lower.includes(kw))) {
      return entry.category;
    }
  }
  return ITEM_CATEGORIES[8];
}

function inferLocation(text: string): string {
  const lower = text.toLowerCase();
  for (const entry of KEYWORD_TO_LOCATION) {
    if (entry.keywords.some((kw) => lower.includes(kw))) {
      return entry.location;
    }
  }
  return CAMPUS_LOCATIONS[0];
}

export const aiService = {
  async describeItem(promptText: string, type: 'lost' | 'found' = 'lost'): Promise<DescribeSuggestion> {
    try {
      const result = await apiRequest<Omit<DescribeSuggestion, 'source_mode'> & { source_mode?: string }>(
        '/api/v1/ai/describe',
        {
          method: 'POST',
          body: JSON.stringify({ prompt: promptText, type }),
        }
      );
      return {
        improved_title: result.improved_title,
        improved_description: result.improved_description,
        suggested_category: result.suggested_category,
        suggested_location: result.suggested_location,
        source_mode: 'api',
      };
    } catch {
      const clean = promptText.trim();
      const category = inferCategory(clean);
      const location = inferLocation(clean);

      const words = clean.split(/\s+/).filter(Boolean);
      const titleWords = words.slice(0, 6).join(' ');
      const improved_title =
        titleWords.length > 0
          ? titleWords.charAt(0).toUpperCase() + titleWords.slice(1)
          : `Reported ${category} Item`;

      const improved_description =
        `${type === 'found' ? 'Found' : 'Lost'} ${category.toLowerCase()} item near ${location}: ${clean}. ` +
        'Please avoid sharing personal phone numbers or student ID numbers publicly; ownership is verified privately through the Campus Help-Desk claim process.';

      return {
        improved_title,
        improved_description,
        suggested_category: category,
        suggested_location: location,
        source_mode: 'fallback',
      };
    }
  },

  async findMatchesFromQuery(query: string): Promise<MatchSuggestionResponse> {
    const allItems = await itemService.listItems({});
    const snapshot = allItems.slice(0, 50).map((it) => ({
      id: it.id,
      type: it.type,
      category: it.category.slice(0, 60),
      title: it.title.slice(0, 140),
      location: it.location.slice(0, 100),
      description: it.description.slice(0, 500),
      status: it.status,
      reporter_id: it.reporter_id,
      reporter_label: it.reporter_label,
      created_at: it.created_at,
      updated_at: it.updated_at,
      active_claims_count: it.active_claims_count,
      photos: it.photos.slice(0, 2),
    }));

    try {
      const result = await apiRequest<Omit<MatchSuggestionResponse, 'source_mode'> & { source_mode?: string }>(
        '/api/v1/ai/match',
        {
          method: 'POST',
          body: JSON.stringify({ query, items: snapshot }),
        }
      );
      return {
        answer: result.answer,
        matches: result.matches,
        source_mode: 'api',
      };
    } catch {
      const lower = query.toLowerCase();

      if (lower.includes('how') && (lower.includes('claim') || lower.includes('handover') || lower.includes('work'))) {
        return {
          answer:
            'How verified claiming works: (1) Open a Found item and click "Claim Item". (2) Enter private identifying proof (serial number, stickers, inner contents) visible only to Help-Desk staff. (3) Once approved, you receive a one-time handover code (e.g., CLF-4829) to collect your item securely without exposing your email or phone publicly.',
          matches: [],
          source_mode: 'fallback',
        };
      }

      const inferredCategory = inferCategory(query);
      const inferredLocation = inferLocation(query);

      const pseudoTarget = {
        id: '__ai_query__',
        type: (lower.includes('found') ? 'lost' : 'found') as 'lost' | 'found',
        category: inferredCategory,
        title: query,
        location: inferredLocation,
        description: query,
      };

      const scored = findSimilarItems(pseudoTarget, allItems, 3);
      const matches = scored.map((s) => s.item);

      if (matches.length === 0) {
        return {
          answer:
            'I checked all currently active Firestore records and found no close matches yet. You can submit a Lost/Found report so you receive automatic match notifications when a similar item is logged.',
          matches: [],
          source_mode: 'fallback',
        };
      }

      return {
        answer: `Based strictly on active Firestore records, I found ${matches.length} matching item${matches.length === 1 ? '' : 's'} (suggested category: ${inferredCategory}, location hint: ${inferredLocation}):`,
        matches,
        source_mode: 'fallback',
      };
    }
  },
};
