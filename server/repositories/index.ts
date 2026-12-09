import { serverEnv } from '../config/env';
import { LocalDevRepository } from './localDevRepository';
import { SupabaseRepository } from './supabaseRepository';
import type { PortalRepository } from './types';

let activeRepository: PortalRepository | null = null;

export function getRepository(): PortalRepository {
  if (activeRepository) return activeRepository;

  if (serverEnv.hasSupabaseConfig) {
    activeRepository = new SupabaseRepository();
  } else {
    if (serverEnv.isProduction) {
      throw new Error(
        'Cannot run without Supabase credentials in production mode.'
      );
    }
    activeRepository = new LocalDevRepository();
  }

  return activeRepository;
}

export function setRepositoryForTesting(repo: PortalRepository): void {
  activeRepository = repo;
}
