import { createContext, useContext } from 'react'
import type { UserProfile } from '@/types/project'

export interface AuthContextValue {
  user: UserProfile | null
  loading: boolean
  isDemoMode: boolean
  signIn: (email: string, password: string) => Promise<void>
  signUp: (email: string, password: string, displayName: string) => Promise<void>
  signOut: () => Promise<void>
  enterDemoMode: () => void
  updateProfile: (
    updates: Partial<Pick<UserProfile, 'displayName' | 'experienceMode' | 'defaultAgent'>>,
  ) => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined)

/** Access authenticated user profile and auth actions. */
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return ctx
}
