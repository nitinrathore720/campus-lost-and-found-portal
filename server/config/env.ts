import 'dotenv/config';

export interface ServerEnv {
  nodeEnv: string;
  isProduction: boolean;
  port: number;
  frontendUrl: string;
  geminiApiKey: string;
}

export function loadServerEnv(): ServerEnv {
  const nodeEnv = (process.env.NODE_ENV || 'development').trim();
  const isProduction = nodeEnv === 'production';
  const port = Number(process.env.PORT || 3000) || 3000;
  const frontendUrl = (process.env.FRONTEND_URL || process.env.APP_URL || 'http://localhost:3000').trim();
  const geminiApiKey = (process.env.GEMINI_API_KEY || '').trim();

  const isPlaceholder = (val: string) =>
    !val || val.startsWith('MY_') || val.includes('your-project') || val.includes('placeholder');

  return {
    nodeEnv,
    isProduction,
    port,
    frontendUrl,
    geminiApiKey: isPlaceholder(geminiApiKey) ? '' : geminiApiKey,
  };
}

export const serverEnv = loadServerEnv();
