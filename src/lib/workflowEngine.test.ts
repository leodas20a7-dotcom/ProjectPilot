import assert from 'node:assert/strict'
import test from 'node:test'
import {
  suggestIssueCategory,
  suggestIssueSeverity,
  validateStageTransition,
} from './workflowEngine.ts'

test('validateStageTransition blocks implementation without explicit approval', () => {
  const res = validateStageTransition({
    currentStage: 'user_approval',
    targetStage: 'implementation_prompt',
    hasExplicitApproval: false,
    verificationPassed: false,
  })
  assert.equal(res.allowed, false)
  assert.ok(res.reason?.includes('approval'))
})

test('validateStageTransition allows implementation after explicit approval', () => {
  const res = validateStageTransition({
    currentStage: 'user_approval',
    targetStage: 'implementation_prompt',
    hasExplicitApproval: true,
    verificationPassed: false,
  })
  assert.equal(res.allowed, true)
})

test('validateStageTransition blocks skipping stages', () => {
  const res = validateStageTransition({
    currentStage: 'request_submitted',
    targetStage: 'investigation_prompt',
    hasExplicitApproval: false,
    verificationPassed: false,
  })
  assert.equal(res.allowed, false)
})

test('validateStageTransition blocks completion without verification', () => {
  const res = validateStageTransition({
    currentStage: 'verification_results',
    targetStage: 'completed',
    hasExplicitApproval: true,
    verificationPassed: false,
  })
  assert.equal(res.allowed, false)
})

test('validateStageTransition allows rollback from failed verification', () => {
  const res = validateStageTransition({
    currentStage: 'verification_results',
    targetStage: 'investigation_prompt',
    hasExplicitApproval: true,
    verificationPassed: false,
  })
  assert.equal(res.allowed, true)
})

test('suggestIssueCategory & suggestIssueSeverity classify payment issue as critical integration', () => {
  const cat = suggestIssueCategory('My payment system is failing on webhook')
  assert.equal(cat, 'integration')
  const sev = suggestIssueSeverity(cat, 'My payment system is failing')
  assert.equal(sev, 'critical')
})
