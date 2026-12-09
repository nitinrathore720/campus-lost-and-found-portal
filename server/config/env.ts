import crypto from 'node:crypto';
import 'dotenv/config';

const EPHEMERAL_DEV_SECRET = crypto.randomBytes(32).toString('hex');

export interface ServerEnv {
  nodeEnv: string;
  isProduction: boolean;
  port: number;
  frontendUrl: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
  supabaseServiceRoleKey: string;
  supabaseJwtSecret: string;
  geminiApiKey: string;
  handoverEncryptionSecret: string;
  devJwtSecret: string;
  hasSupabaseConfig: boolean;
}

export function loadServerEnv(): ServerEnv {
  const nodeEnv = (process.env.NODE_ENV || 'development').trim();
  const isProduction = nodeEnv === 'production';
  const port = Number(process.env.PORT || 3000) || 3000;
  const frontendUrl = (process.env.FRONTEND_URL || process.env.APP_URL || 'http://localhost:3000').trim();

  const supabaseUrl = (process.env.SUPABASE_URL || '').trim();
  const supabaseAnonKey = (process.env.SUPABASE_ANON_KEY || '').trim();
  const supabaseServiceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const supabaseJwtSecret = (process.env.SUPABASE_JWT_SECRET || '').trim();
  const geminiApiKey = (process.env.GEMINI_API_KEY || '').trim();

  const isPlaceholder = (val: string) =>
    !val || val.startsWith('MY_') || val.includes('your-project') || val.includes('placeholder');

  const hasSupabaseConfig =
    !isPlaceholder(supabaseUrl) &&
    !isPlaceholder(supabaseAnonKey) &&
    !isPlaceholder(supabaseServiceRoleKey);

  if (isProduction && !hasSupabaseConfig) {
    throw new Error(
      'FATAL: Production mode requires valid SUPABASE_URL, SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY environment variables.'
    );
  }

  const devJwtSecret =
    (!isPlaceholder(supabaseJwtSecret) ? supabaseJwtSecret : '') ||
    (process.env.DEV_JWT_SECRET || '').trim() ||
    EPHEMERAL_DEV_SECRET;

  const handoverEncryptionSecret =
    (process.env.HANDOVER_CODE_SECRET || '').trim() ||
    (!isPlaceholder(supabaseJwtSecret) ? supabaseJwtSecret : '') ||
    devJwtSecret;

  return {
    nodeEnv,
    isProduction,
    port,
    frontendUrl,
    supabaseUrl: isPlaceholder(supabaseUrl) ? '' : supabaseUrl,
    supabaseAnonKey: isPlaceholder(supabaseAnonKey) ? '' : supabaseAnonKey,
    supabaseServiceRoleKey: isPlaceholder(supabaseServiceRoleKey) ? '' : supabaseServiceRoleKey,
    supabaseJwtSecret: isPlaceholder(supabaseJwtSecret) ? '' : supabaseJwtSecret,
    geminiApiKey: isPlaceholder(geminiApiKey) ? '' : geminiApiKey,
    handoverEncryptionSecret,
    devJwtSecret,
    hasSupabaseConfig,
  };
}

export const serverEnv = loadServerEnv();
