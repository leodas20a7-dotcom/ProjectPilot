import { useEffect, useState, type ReactNode } from 'react'
import { WorkspaceContext } from '@/context/useWorkspace'
import type { ExperienceMode, ThemeMode } from '@/types/workspace'

const MODE_STORAGE_KEY = 'projectpilot:mode'
const THEME_STORAGE_KEY = 'projectpilot:theme'

function getInitialMode(): ExperienceMode {
  const saved = localStorage.getItem(MODE_STORAGE_KEY)
  return saved === 'advanced' ? 'advanced' : 'beginner'
}

function getInitialTheme(): ThemeMode {
  const saved = localStorage.getItem(THEME_STORAGE_KEY)
  if (saved === 'dark' || saved === 'light') return saved
  return window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light'
}

/** Provides global UI mode (Beginner/Advanced), theme, and sidebar state. */
export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<ExperienceMode>(getInitialMode)
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme)
  const [sidebarOpen, setSidebarOpen] = useState(false)

  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('dark', theme === 'dark')
    localStorage.setItem(THEME_STORAGE_KEY, theme)
  }, [theme])

  const setMode = (nextMode: ExperienceMode) => {
    setModeState(nextMode)
    localStorage.setItem(MODE_STORAGE_KEY, nextMode)
  }

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
  }

  return (
    <WorkspaceContext.Provider
      value={{
        mode,
        setMode,
        theme,
        toggleTheme,
        sidebarOpen,
        setSidebarOpen,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  )
}
