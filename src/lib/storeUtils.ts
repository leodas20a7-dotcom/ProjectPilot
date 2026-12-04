import { isSupabaseConfigured, supabase } from '@/lib/supabase'

/** Safely read a typed array from localStorage. */
export function readLocalList<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T[]) : []
  } catch {
    return []
  }
}

/** Write a typed array to localStorage. */
export function writeLocalList<T>(key: string, items: T[]): void {
  localStorage.setItem(key, JSON.stringify(items))
}

/** Determine whether a store operation should use Supabase instead of local preview storage. */
export function shouldUseRemote(userId: string): boolean {
  return isSupabaseConfigured && Boolean(supabase) && userId !== 'demo-user-local'
}
