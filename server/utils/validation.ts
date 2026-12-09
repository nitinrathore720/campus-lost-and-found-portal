import { z } from 'zod';
import { AppError } from './responses';

export const registerSchema = z.object({
  full_name: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(120),
  college_email: z.string().trim().email('Please provide a valid college email address.').max(180),
  student_id: z.string().trim().min(4, 'Student ID must be at least 4 characters.').max(64),
  department: z.string().trim().min(2, 'Department must be at least 2 characters.').max(120),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
});

export const loginSchema = z.object({
  college_email: z.string().trim().email('Please provide a valid college email address.'),
  password: z.string().min(6, 'Password must be at least 6 characters.').max(128),
  remember_me: z.boolean().optional(),
});

export const forgotPasswordSchema = z.object({
  college_email: z.string().trim().email('Please provide a valid college email address.'),
});

export const changePasswordSchema = z.object({
  current_password: z.string().min(6, 'Current password is required.'),
  new_password: z.string().min(8, 'New password must be at least 8 characters.').max(128),
});

export const createItemSchema = z.object({
  type: z.enum(['lost', 'found']),
  category: z.string().trim().min(2).max(80),
  title: z.string().trim().min(3, 'Item title must be at least 3 characters.').max(140),
  location: z.string().trim().min(2).max(100),
  description: z.string().trim().min(10, 'Description must be at least 10 characters.').max(1500),
  date_event: z.string().trim().max(32).optional(),
  distinguishing_note: z.string().trim().max(300).optional(),
});

export const updateItemSchema = z.object({
  title: z.string().trim().min(3).max(140).optional(),
  category: z.string().trim().min(2).max(80).optional(),
  location: z.string().trim().min(2).max(100).optional(),
  description: z.string().trim().min(10).max(1500).optional(),
  status: z.enum(['active', 'matched', 'claimed', 'returned', 'closed']).optional(),
});

export const uploadPhotosBase64Schema = z.object({
  photos: z.array(z.string().min(20)).min(1).max(4),
});

export const createClaimSchema = z.object({
  private_proof: z
    .string()
    .trim()
    .min(15, 'Please provide at least 15 characters of private identifying proof.')
    .max(1200),
  supporting_file_name: z.string().trim().max(180).optional(),
  supporting_file_data: z.string().max(6_000_000).optional(),
});

export const claimDecisionSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  reviewer_note: z.string().trim().max(500).optional(),
});

export const handoverVerifySchema = z.object({
  handover_code: z
    .string()
    .trim()
    .min(4, 'Verification code is required.')
    .max(32)
    .regex(/^CLF-[A-Z0-9-]+$/i, 'Invalid handover code format.'),
});

export const createIssueSchema = z.object({
  reason: z.string().trim().min(2).max(120),
  details: z.string().trim().min(3).max(1000),
});

export const notificationPrefsSchema = z.object({
  matching_items: z.boolean(),
  claim_updates: z.boolean(),
  handover_reminders: z.boolean(),
  email_digest: z.boolean(),
});

export const aiDescribeSchema = z.object({
  prompt: z.string().trim().min(3, 'Please enter a short description to refine.').max(600),
  type: z.enum(['lost', 'found']).default('lost'),
});

export const aiMatchSchema = z.object({
  query: z.string().trim().min(2, 'Please enter a search question or description.').max(500),
});

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export interface ParsedImageUpload {
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  extension: 'jpg' | 'png' | 'webp';
  buffer: Buffer;
}

export function detectImageSignature(buffer: Buffer): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (buffer.length < 12) return null;
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return 'image/png';
  }
  // WEBP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

export function validateImageBuffer(buffer: Buffer, declaredMime?: string): ParsedImageUpload {
  if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) {
    throw new AppError(400, 'INVALID_IMAGE_SIZE', 'Image must be between 1 byte and 5 MB.');
  }

  const normalizedMime = declaredMime === 'image/jpg' ? 'image/jpeg' : declaredMime;
  if (normalizedMime && !ALLOWED_IMAGE_MIMES.has(normalizedMime)) {
    throw new AppError(400, 'INVALID_IMAGE_TYPE', 'Only JPG, PNG, and WEBP images are allowed.');
  }

  const detected = detectImageSignature(buffer);
  if (!detected) {
    throw new AppError(400, 'INVALID_IMAGE_SIGNATURE', 'Uploaded file content is not a valid JPG, PNG, or WEBP image.');
  }

  const extension = detected === 'image/jpeg' ? 'jpg' : detected === 'image/png' ? 'png' : 'webp';
  return { mimeType: detected, extension, buffer };
}

export function parseBase64ImageDataUrl(dataUrl: string): ParsedImageUpload {
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
  if (!match) {
    throw new AppError(400, 'INVALID_IMAGE_DATA', 'Images must be base64-encoded JPG, PNG, or WEBP data URLs.');
  }
  const declaredMime = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
  const buffer = Buffer.from(match[2], 'base64');
  return validateImageBuffer(buffer, declaredMime);
}

export function sanitizeFilename(name: string): string {
  const base = name.split(/[/\\]/).pop() || 'upload';
  return base.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
}
