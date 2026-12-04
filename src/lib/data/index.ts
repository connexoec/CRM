import { isSupabaseConfigured } from '@/lib/supabase';
import type { Repo } from './api';
import { demoRepo } from './demo/demoRepo';
import { supabaseRepo } from './supabase/supabaseRepo';

/** Backend activo: Supabase si hay variables de entorno; si no, demo en el navegador. */
export const repo: Repo = isSupabaseConfigured ? supabaseRepo : demoRepo;
export const isDemo = repo.mode === 'demo';
