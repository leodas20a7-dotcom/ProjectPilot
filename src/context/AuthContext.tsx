import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { AuthContext } from '@/context/useAuth'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import type { UserProfile } from '@/types/project'

const DEMO_USER_KEY = 'projectpilot:demo-user'

const DEFAULT_DEMO_USER: UserProfile = {
  id: 'demo-user-local',
  email: 'developer@projectpilot.local',
  displayName: 'Local Developer',
  experienceMode: 'beginner',
  defaultAgent: 'antigravity',
}

function loadDemoUser(): UserProfile | null {
  const raw = localStorage.getItem(DEMO_USER_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw) as UserProfile
  } catch {
    return null
  }
}

/** Provides Supabase authentication with a local preview fallback when unconfigured. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [isDemoMode, setIsDemoMode] = useState(false)

  const fetchOrCreateProfile = useCallback(
    async (userId: string, email: string): Promise<UserProfile> => {
      const fallback: UserProfile = {
        id: userId,
        email,
        displayName: email.split('@')[0] || 'Developer',
        experienceMode: 'beginner',
        defaultAgent: 'antigravity',
      }
      if (!supabase) return fallback
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('id, display_name, experience_mode, default_agent')
          .eq('id', userId)
          .maybeSingle()

        if (error || !data) return fallback

        return {
          id: data.id,
          email,
          displayName: data.display_name || fallback.displayName,
          experienceMode:
            data.experience_mode === 'advanced' ? 'advanced' : 'beginner',
          defaultAgent: data.default_agent || 'antigravity',
        }
      } catch {
        return fallback
      }
    },
    [],
  )

  useEffect(() => {
    let active = true

    async function init() {
      if (!isSupabaseConfigured || !supabase) {
        const demo = loadDemoUser()
        if (active) {
          setUser(demo)
          setIsDemoMode(Boolean(demo))
          setLoading(false)
        }
        return
      }

      const {
        data: { session },
      } = await supabase.auth.getSession()

      if (session?.user && active) {
        try {
          const profile = await fetchOrCreateProfile(
            session.user.id,
            session.user.email ?? '',
          )
          if (active) setUser(profile)
        } catch {
          if (active) setUser(null)
        }
      }

      if (active) setLoading(false)
    }

    init()

    if (!isSupabaseConfigured || !supabase) return

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return
      if (session?.user) {
        const sessionUser = session.user
        setIsDemoMode(false)
        setTimeout(() => {
          if (!active) return
          void fetchOrCreateProfile(
            sessionUser.id,
            sessionUser.email ?? '',
          ).then((profile) => {
            if (active) setUser(profile)
          })
        }, 0)
      } else {
        setUser(null)
      }
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [fetchOrCreateProfile])

  const signIn = async (email: string, password: string) => {
    if (!supabase) throw new Error('Supabase is not configured.')
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    })
    if (error) throw new Error(error.message)
    if (data.user) {
      const profile = await fetchOrCreateProfile(
        data.user.id,
        data.user.email ?? email.trim(),
      )
      setIsDemoMode(false)
      setUser(profile)
    }
  }

  const signUp = async (
    email: string,
    password: string,
    displayName: string,
  ) => {
    if (!supabase) throw new Error('Supabase is not configured.')
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { display_name: displayName.trim() } },
    })
    if (error) throw new Error(error.message)
    if (data.session && data.user) {
      const profile = await fetchOrCreateProfile(
        data.user.id,
        data.user.email ?? email.trim(),
      )
      setIsDemoMode(false)
      setUser(profile)
    }
  }

  const signOut = async () => {
    if (isDemoMode) {
      localStorage.removeItem(DEMO_USER_KEY)
      setUser(null)
      setIsDemoMode(false)
      return
    }
    if (supabase) {
      await supabase.auth.signOut()
    }
    setUser(null)
  }

  const enterDemoMode = () => {
    localStorage.setItem(DEMO_USER_KEY, JSON.stringify(DEFAULT_DEMO_USER))
    setUser(DEFAULT_DEMO_USER)
    setIsDemoMode(true)
  }

  const updateProfile = async (
    updates: Partial<
      Pick<UserProfile, 'displayName' | 'experienceMode' | 'defaultAgent'>
    >,
  ) => {
    if (!user) return
    const next: UserProfile = { ...user, ...updates }
    if (isDemoMode || !supabase) {
      localStorage.setItem(DEMO_USER_KEY, JSON.stringify(next))
      setUser(next)
      return
    }

    const { error } = await supabase
      .from('profiles')
      .upsert(
        {
          id: user.id,
          display_name: next.displayName,
          experience_mode: next.experienceMode,
          default_agent: next.defaultAgent,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' },
      )

    if (error) throw new Error(error.message)
    setUser(next)
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isDemoMode,
        signIn,
        signUp,
        signOut,
        enterDemoMode,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
