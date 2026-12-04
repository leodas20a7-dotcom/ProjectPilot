import { useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { AppShell } from '@/components/layout/AppShell'
import { LoadingScreen } from '@/components/ui/LoadingScreen'
import { SheruNicknameCutscene } from '@/components/ui/SheruNicknameCutscene'
import { AuthProvider } from '@/context/AuthContext'
import { useAuth } from '@/context/useAuth'
import { WorkspaceProvider } from '@/context/WorkspaceContext'
import { AuthPage } from '@/pages/AuthPage'
import { CommunityChatPage } from '@/pages/CommunityChatPage'
import { CreateProjectPage } from '@/pages/CreateProjectPage'
import { DashboardPage } from '@/pages/DashboardPage'
import { IssueDetailPage } from '@/pages/IssueDetailPage'
import { IssuesPage } from '@/pages/IssuesPage'
import { ProjectDetailPage } from '@/pages/ProjectDetailPage'
import { ProjectsPage } from '@/pages/ProjectsPage'
import { PromptStudioPage } from '@/pages/PromptStudioPage'
import { QualitySecurityPage } from '@/pages/QualitySecurityPage'
import { SettingsPage } from '@/pages/SettingsPage'
import { WorkflowDetailPage } from '@/pages/WorkflowDetailPage'
import { WorkflowsPage } from '@/pages/WorkflowsPage'

const ONBOARDED_PREFIX = 'projectpilot:onboarded:'

function AuthenticatedRoutes() {
  const { user, loading, updateProfile } = useAuth()
  const navigate = useNavigate()
  const [cutsceneDismissed, setCutsceneDismissed] = useState(false)
  const [awaitingWelcome, setAwaitingWelcome] = useState(false)

  if (loading) {
    return <LoadingScreen fullScreen label="Starting ProjectPilot..." />
  }

  if (!user) {
    return <AuthPage />
  }

  const needsNicknameCutscene =
    !cutsceneDismissed &&
    (awaitingWelcome ||
      localStorage.getItem(`${ONBOARDED_PREFIX}${user.id}`) !== '1')

  const handleSaveNickname = async (nickname: string) => {
    setAwaitingWelcome(true)
    await updateProfile({ displayName: nickname })
    localStorage.setItem(`${ONBOARDED_PREFIX}${user.id}`, '1')
  }

  const handleContinueToDashboard = () => {
    setAwaitingWelcome(false)
    setCutsceneDismissed(true)
    navigate('/dashboard')
  }

  return (
    <>
      {needsNicknameCutscene && (
        <SheruNicknameCutscene
          onSaveNickname={handleSaveNickname}
          onContinue={handleContinueToDashboard}
        />
      )}
      <Routes>
      <Route element={<AppShell />}>
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/projects" element={<ProjectsPage />} />
        <Route path="/projects/new" element={<CreateProjectPage />} />
        <Route path="/projects/:id" element={<ProjectDetailPage />} />
        <Route path="/workflows" element={<WorkflowsPage />} />
        <Route path="/workflows/:id" element={<WorkflowDetailPage />} />
        <Route path="/prompt-studio" element={<PromptStudioPage />} />
        <Route path="/issues" element={<IssuesPage />} />
        <Route path="/issues/:id" element={<IssueDetailPage />} />
        <Route path="/quality" element={<QualitySecurityPage />} />
        <Route path="/chat" element={<CommunityChatPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Route>
    </Routes>
    </>
  )
}

/** Root application router for ProjectPilot. */
export function App() {
  return (
    <WorkspaceProvider>
      <AuthProvider>
        <BrowserRouter>
          <AuthenticatedRoutes />
        </BrowserRouter>
      </AuthProvider>
    </WorkspaceProvider>
  )
}

export default App
