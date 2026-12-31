import { createClient } from '@supabase/supabase-js';
import { authStorageKey, clearStoredAuth } from './session-recovery.js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const sessionStorageKey = url ? authStorageKey(url) : null;
export function clearLocalAuth(){
  try{return clearStoredAuth(window.localStorage,sessionStorageKey)}catch{return false}
}
export const supabase = url && key ? createClient(url, key, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey:sessionStorageKey }
}) : null;

