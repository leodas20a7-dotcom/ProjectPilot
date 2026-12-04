export type VerificationCategory = 'quality' | 'security'
export type VerificationStatus = 'pass' | 'fail'

export interface VerificationResult {
  id: string
  taskId: string | null
  projectId: string | null
  userId: string
  checkName: string
  category: VerificationCategory
  expectedResult: string
  actualResult: string
  status: VerificationStatus
  evidence: string
  remainingIssues: string
  verifiedAt: string
}

export const QUALITY_CHECKS: string[] = [
  'Lint',
  'Production build',
  'Unit tests',
  'Integration tests',
  'Regression tests',
  'Type checks',
  'API validation',
  'Database consistency',
  'Authentication & authorization checks',
]

export const SECURITY_WORKFLOWS: string[] = [
  'Authentication audit',
  'Authorization and RLS audit',
  'Secrets and environment-variable review',
  'API security',
  'Database permissions',
  'Input validation',
  'Payment-flow review',
  'Storage permissions',
  'Sensitive-data handling',
]
