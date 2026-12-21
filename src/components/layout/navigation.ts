import {
  AlertCircle,
  FolderKanban,
  GitBranch,
  History,
  LayoutDashboard,
  ListTodo,
  MessagesSquare,
  Settings,
  ShieldCheck,
  Sparkles,
  StickyNote,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  label: string
  path: string
  icon: LucideIcon
  description: string
}

export const NAV_ITEMS: NavItem[] = [
  {
    label: 'Dashboard',
    path: '/dashboard',
    icon: LayoutDashboard,
    description: 'Overview of active projects, pending approvals, and next steps.',
  },
  {
    label: 'My Projects',
    path: '/projects',
    icon: FolderKanban,
    description: 'Manage project context, architecture memory, and constraints.',
  },
  {
    label: 'Workflows',
    path: '/workflows',
    icon: GitBranch,
    description: 'Track structured stages, agent outputs, and approval gates.',
  },
  {
    label: 'Pending',
    path: '/pending',
    icon: ListTodo,
    description: 'Track pending project implementations, review remarks, and status.',
  },
  {
    label: 'History',
    path: '/history',
    icon: History,
    description: 'Completed project implementations.',
  },
  {
    label: 'Prompt Studio',
    path: '/prompt-studio',
    icon: Sparkles,
    description: 'Generate 12-section, context-aware coding agent instructions.',
  },
  {
    label: 'Issues',
    path: '/issues',
    icon: AlertCircle,
    description: 'Systematic issue intake, root-cause investigation, and fixes.',
  },
  {
    label: 'Quality & Security',
    path: '/quality',
    icon: ShieldCheck,
    description: 'Verification records, quality checklists, and security audits.',
  },
  {
    label: 'Community Chat',
    path: '/chat',
    icon: MessagesSquare,
    description: 'Friendly group chat for all ProjectPilot members.',
  },
  {
    label: 'Notes',
    path: '/notes',
    icon: StickyNote,
    description: 'Password-protected notes organized in folders.',
  },
  {
    label: 'Settings',
    path: '/settings',
    icon: Settings,
    description: 'Workspace mode defaults, target agents, and account security.',
  },
]
