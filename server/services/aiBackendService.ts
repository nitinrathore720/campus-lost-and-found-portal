import { GoogleGenAI, Type } from '@google/genai';
import { z } from 'zod';
import {
  CAMPUS_LOCATIONS,
  ITEM_CATEGORIES,
  type PublicItem,
} from '../../src/types/models';
import { findSimilarItems } from '../../src/utils/itemLogic';
import { serverEnv } from '../config/env';

export interface DescribeSuggestion {
  improved_title: string;
  improved_description: string;
  suggested_category: string;
  suggested_location: string;
  source_mode: 'api' | 'demo_mock';
}

export interface MatchSuggestionResponse {
  answer: string;
  matches: PublicItem[];
  source_mode: 'api' | 'demo_mock';
}

const describeOutputSchema = z.object({
  improved_title: z.string().min(2).max(120),
  improved_description: z.string().min(10).max(600),
  suggested_category: z.string().min(2),
  suggested_location: z.string().min(2),
});

const matchOutputSchema = z.object({
  answer: z.string().min(5).max(800),
  matched_item_ids: z.array(z.string()).max(3),
});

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

function getGeminiClient(): GoogleGenAI | null {
  if (!serverEnv.geminiApiKey) return null;
  return new GoogleGenAI({
    apiKey: serverEnv.geminiApiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function fallbackDescribe(promptText: string, type: 'lost' | 'found'): DescribeSuggestion {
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
    'Note: Fallback rule-based draft (configure GEMINI_API_KEY for live Gemini AI refinement). Never publish phone numbers or student IDs publicly.';

  return {
    improved_title,
    improved_description,
    suggested_category: category,
    suggested_location: location,
    source_mode: 'demo_mock',
  };
}

function fallbackMatch(query: string, allItems: PublicItem[]): MatchSuggestionResponse {
  const lower = query.toLowerCase();

  if (lower.includes('how') && (lower.includes('claim') || lower.includes('handover') || lower.includes('work'))) {
    return {
      answer:
        'How verified claiming works: (1) Open a Found item and click "Claim Item". (2) Enter private identifying proof visible only to Help-Desk staff. (3) Once approved, your one-time handover code appears in My Claims for secure pickup without exposing private contact details.',
      matches: [],
      source_mode: 'demo_mock',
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
        'Fallback record search found no close matches in the active portal database yet. Submit a report to receive automatic match alerts when a matching item arrives.',
      matches: [],
      source_mode: 'demo_mock',
    };
  }

  return {
    answer: `Based strictly on active portal database records (Fallback matcher — suggested category: ${inferredCategory}, location: ${inferredLocation}), I found ${matches.length} matching item${matches.length === 1 ? '' : 's'}:`,
    matches,
    source_mode: 'demo_mock',
  };
}

export async function generateItemDescriptionSuggestion(
  promptText: string,
  type: 'lost' | 'found'
): Promise<DescribeSuggestion> {
  const ai = getGeminiClient();
  if (!ai) {
    return fallbackDescribe(promptText, type);
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: [
        `You assist students and staff writing a privacy-safe ${type} item listing for Campus Lost & Found Portal.`,
        `Valid categories: ${ITEM_CATEGORIES.join(', ')}.`,
        `Valid campus locations: ${CAMPUS_LOCATIONS.join(', ')}.`,
        'Rules: Keep the title concise (3-8 words). Make the description clear and helpful without including phone numbers, personal emails, or student IDs. Choose the closest category and campus location from the valid lists.',
        `User input: ${promptText}`,
      ].join('\n'),
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            improved_title: { type: Type.STRING },
            improved_description: { type: Type.STRING },
            suggested_category: { type: Type.STRING },
            suggested_location: { type: Type.STRING },
          },
          required: [
            'improved_title',
            'improved_description',
            'suggested_category',
            'suggested_location',
          ],
        },
      },
    });

    const parsed = describeOutputSchema.parse(JSON.parse(response.text || '{}'));
    const validCategory = ITEM_CATEGORIES.includes(parsed.suggested_category as (typeof ITEM_CATEGORIES)[number])
      ? parsed.suggested_category
      : inferCategory(promptText);
    const validLocation = CAMPUS_LOCATIONS.includes(parsed.suggested_location as (typeof CAMPUS_LOCATIONS)[number])
      ? parsed.suggested_location
      : inferLocation(promptText);

    return {
      improved_title: parsed.improved_title,
      improved_description: parsed.improved_description,
      suggested_category: validCategory,
      suggested_location: validLocation,
      source_mode: 'api',
    };
  } catch {
    return fallbackDescribe(promptText, type);
  }
}

export async function findGroundedMatchesWithAi(
  query: string,
  allItems: PublicItem[]
): Promise<MatchSuggestionResponse> {
  const ai = getGeminiClient();
  if (!ai) {
    return fallbackMatch(query, allItems);
  }

  try {
    const catalogSummary = allItems
      .filter((item) => item.status !== 'closed' && item.status !== 'returned')
      .slice(0, 40)
      .map((item) => ({
        id: item.id,
        type: item.type,
        category: item.category,
        location: item.location,
        title: item.title,
        description: item.description.slice(0, 180),
        status: item.status,
      }));

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: [
        'You are the Campus Lost & Found Assistant.',
        'CRITICAL GROUNDING RULE: You must ONLY reference item IDs that appear verbatim in the JSON catalog below. Never invent items, locations, or contact details.',
        'If the user asks how claims or handovers work, explain the private proof & one-time handover code workflow concisely and leave matched_item_ids empty.',
        `Active Public Item Catalog: ${JSON.stringify(catalogSummary)}`,
        `User Query: ${query}`,
      ].join('\n\n'),
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            answer: { type: Type.STRING },
            matched_item_ids: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ['answer', 'matched_item_ids'],
        },
      },
    });

    const parsed = matchOutputSchema.parse(JSON.parse(response.text || '{}'));
    const byId = new Map(allItems.map((i) => [i.id, i]));
    const verifiedMatches = parsed.matched_item_ids
      .map((id) => byId.get(id))
      .filter((item): item is PublicItem => Boolean(item))
      .slice(0, 3);

    return {
      answer: parsed.answer,
      matches: verifiedMatches,
      source_mode: 'api',
    };
  } catch {
    return fallbackMatch(query, allItems);
  }
}
