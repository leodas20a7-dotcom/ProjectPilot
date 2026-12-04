import type { BadgeTone } from '@/components/ui/Badge'
import type { RiskLevel } from '@/types/workspace'

/** Map risk or severity levels consistently to UI badge tones. */
export function getRiskTone(risk: RiskLevel): BadgeTone {
  if (risk === 'critical' || risk === 'high') return 'rose'
  if (risk === 'medium') return 'amber'
  return 'emerald'
}
