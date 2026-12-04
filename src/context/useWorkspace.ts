import { createContext, useContext } from 'react'
import type { ExperienceMode, ThemeMode } from '@/types/workspace'

export interface WorkspaceContextValue {
  mode: ExperienceMode
  setMode: (mode: ExperienceMode) => void
  theme: ThemeMode
  toggleTheme: () => void
  sidebarOpen: boolean
  setSidebarOpen: (open: boolean) => void
}

export const WorkspaceContext = createContext<
  WorkspaceContextValue | undefined
>(undefined)

/** Access workspace-wide mode, theme, and layout state. */
export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext)
  if (!ctx) {
    throw new Error('useWorkspace must be used within a WorkspaceProvider')
  }
  return ctx
}
