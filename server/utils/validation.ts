import { z } from 'zod';

export const aiDescribeSchema = z.object({
  prompt: z.string().trim().min(3, 'Please enter a short description to refine.').max(600),
  type: z.enum(['lost', 'found']).default('lost'),
});

const catalogItemSnapshotSchema = z.object({
  id: z.string().min(1).max(128),
  type: z.enum(['lost', 'found']),
  category: z.string().min(1).max(60),
  title: z.string().min(1).max(140),
  location: z.string().min(1).max(100),
  description: z.string().max(500),
  status: z.enum(['active', 'matched', 'claimed', 'returned', 'closed']),
  reporter_id: z.string().optional().default(''),
  reporter_label: z.string().optional().default('Campus Member'),
  created_at: z.string().optional().default(''),
  updated_at: z.string().optional().default(''),
  active_claims_count: z.number().optional().default(0),
  photos: z
    .array(
      z.object({
        id: z.string(),
        item_id: z.string(),
        storage_path: z.string(),
        created_at: z.string(),
      })
    )
    .optional()
    .default([]),
});

export const aiMatchSchema = z.object({
  query: z.string().trim().min(2, 'Please enter a search question or description.').max(500),
  items: z.array(catalogItemSnapshotSchema).max(50).optional().default([]),
});
