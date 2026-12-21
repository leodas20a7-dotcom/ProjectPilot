import { lazy, Suspense, useState } from 'react'
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useNavigate,
} from 'react-router-dom'
import { AppShell } from '@/components/layout/AppShell'
import { LoadingScreen } from '@/components/ui/LoadingScreen'
import { SheruNicknameCutscene } from '@/components/ui/SheruNicknameCutscene'
import { AuthProvider } from '@/context/AuthContext'
import { useAuth } from '@/context/useAuth'
import { WorkspaceProvider } from '@/context/WorkspaceContext'
import { AuthPage } from '@/pages/AuthPage'
import type { UserProfile } from '@/types/project'

const DashboardPage = lazy(() =>
  import('@/pages/DashboardPage').then((m) => ({ default: m.DashboardPage })),
)
const ProjectsPage = lazy(() =>
  import('@/pages/ProjectsPage').then((m) => ({ default: m.ProjectsPage })),
)
const CreateProjectPage = lazy(() =>
  import('@/pages/CreateProjectPage').then((m) => ({
    default: m.CreateProjectPage,
  })),
)
const ProjectDetailPage = lazy(() =>
  import('@/pages/ProjectDetailPage').then((m) => ({
    default: m.ProjectDetailPage,
  })),
)
const WorkflowsPage = lazy(() =>
  import('@/pages/WorkflowsPage').then((m) => ({ default: m.WorkflowsPage })),
)
const WorkflowDetailPage = lazy(() =>
  import('@/pages/WorkflowDetailPage').then((m) => ({
    default: m.WorkflowDetailPage,
  })),
)
const PromptStudioPage = lazy(() =>
  import('@/pages/PromptStudioPage').then((m) => ({
    default: m.PromptStudioPage,
  })),
)
const IssuesPage = lazy(() =>
  import('@/pages/IssuesPage').then((m) => ({ default: m.IssuesPage })),
)
const IssueDetailPage = lazy(() =>
  import('@/pages/IssueDetailPage').then((m) => ({
    default: m.IssueDetailPage,
  })),
)
const QualitySecurityPage = lazy(() =>
  import('@/pages/QualitySecurityPage').then((m) => ({
    default: m.QualitySecurityPage,
  })),
)
const CommunityChatPage = lazy(() =>
  import('@/pages/CommunityChatPage').then((m) => ({
    default: m.CommunityChatPage,
  })),
)
const NotesVaultPage = lazy(() =>
  import('@/pages/NotesVaultPage').then((m) => ({
    default: m.NotesVaultPage,
  })),
)
const PendingImplementationPage = lazy(() =>
  import('@/pages/PendingImplementationPage').then((m) => ({
    default: m.PendingImplementationPage,
  })),
)
const ImplementationHistoryPage = lazy(() =>
  import('@/pages/ImplementationHistoryPage').then((m) => ({
    default: m.ImplementationHistoryPage,
  })),
)
const SettingsPage = lazy(() =>
  import('@/pages/SettingsPage').then((m) => ({ default: m.SettingsPage })),
)

const ONBOARDED_PREFIX = 'projectpilot:onboarded:'

function AuthenticatedShell({
  user,
  updateProfile,
}: {
  user: UserProfile
  updateProfile: (
    updates: Partial<
      Pick<UserProfile, 'displayName' | 'experienceMode' | 'defaultAgent'>
    >,
  ) => Promise<void>
}) {
  const navigate = useNavigate()
  const [cutsceneDismissed, setCutsceneDismissed] = useState(false)
  const [awaitingWelcome, setAwaitingWelcome] = useState(false)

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
      <Suspense fallback={<LoadingScreen fullScreen label="Loading page..." />}>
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
            <Route path="/notes" element={<NotesVaultPage />} />
            <Route path="/pending" element={<PendingImplementationPage />} />
            <Route path="/history" element={<ImplementationHistoryPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Route>
        </Routes>
      </Suspense>
    </>
  )
}

function AuthenticatedRoutes() {
  const { user, loading, updateProfile } = useAuth()

  if (loading) {
    return <LoadingScreen fullScreen label="Starting ProjectPilot..." />
  }

  if (!user) {
    return <AuthPage />
  }

  return (
    <AuthenticatedShell
      key={user.id}
      user={user}
      updateProfile={updateProfile}
    />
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
