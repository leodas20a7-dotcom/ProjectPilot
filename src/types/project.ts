import type { ExperienceMode, TargetAgent } from './workspace'

export type ProjectType =
  | 'web_app'
  | 'mobile_app'
  | 'backend_api'
  | 'fullstack'
  | 'library_cli'

export type ProjectStatus = 'active' | 'archived'
export type ProjectHealth = 'healthy' | 'attention' | 'unverified'

export interface ProjectTechStack {
  frontend?: string
  backend?: string
  database?: string
  authentication?: string
  hosting?: string
  devEnvironment?: string
}

export interface Project {
  id: string
  userId: string
  name: string
  description: string
  projectType: ProjectType
  isExisting: boolean
  techStack: ProjectTechStack
  repoUrl?: string
  restrictions: string
  status: ProjectStatus
  healthStatus: ProjectHealth
  createdAt: string
  updatedAt: string
}

export type ContextCategory =
  | 'confirmed_architecture'
  | 'database_api'
  | 'development_conventions'
  | 'security_requirements'
  | 'business_rules'
  | 'deployment_details'
  | 'known_issues'
  | 'decisions_constraints'

export type ContextStatus = 'confirmed' | 'inferred' | 'unverified' | 'outdated'

export interface ProjectContextItem {
  id: string
  projectId: string
  userId: string
  category: ContextCategory
  title: string
  content: string
  source: string
  status: ContextStatus
  lastVerifiedAt?: string
  notes: string
  createdAt: string
  updatedAt: string
}

export interface ActivityLogItem {
  id: string
  projectId?: string
  userId: string
  entityType: string
  entityId: string
  action: string
  summary: string
  createdAt: string
}

export interface UserProfile {
  id: string
  email: string
  displayName: string
  experienceMode: ExperienceMode
  defaultAgent: TargetAgent
}

export const CONTEXT_CATEGORIES: {
  value: ContextCategory
  label: string
  description: string
}[] = [
  {
    value: 'confirmed_architecture',
    label: 'Confirmed Architecture',
    description: 'Verified system structure, modules, and data flows.',
  },
  {
    value: 'database_api',
    label: 'Database & API',
    description: 'Schema tables, endpoints, RPCs, and Edge Functions.',
  },
  {
    value: 'development_conventions',
    label: 'Development Conventions',
    description: 'Code style, folder layout, naming, and testing rules.',
  },
  {
    value: 'security_requirements',
    label: 'Security Requirements',
    description: 'Auth boundaries, RLS policies, and secret handling.',
  },
  {
    value: 'business_rules',
    label: 'Business Rules',
    description: 'Domain logic, pricing, permissions, and invariants.',
  },
  {
    value: 'deployment_details',
    label: 'Deployment Details',
    description: 'Hosting, CI/CD, environments, and release checks.',
  },
  {
    value: 'known_issues',
    label: 'Known Issues',
    description: 'Active bugs, tech debt, and fragile areas.',
  },
  {
    value: 'decisions_constraints',
    label: 'Decisions & Constraints',
    description: 'Architectural decisions and strict "do not touch" rules.',
  },
]
