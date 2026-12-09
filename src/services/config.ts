export type DataMode = 'mock' | 'api';

const rawMode = (import.meta.env.VITE_DATA_MODE || 'api').toString().toLowerCase();

export const APP_CONFIG = {
  dataMode: (rawMode === 'mock' ? 'mock' : 'api') as DataMode,
  apiBaseUrl: (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, ''),
  requestTimeoutMs: 12000,
};

export function isDemoMode(): boolean {
  return APP_CONFIG.dataMode === 'mock';
}
