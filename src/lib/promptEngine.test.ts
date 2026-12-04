import assert from 'node:assert/strict'
import test from 'node:test'
import {
  analyzeMissingInformation,
  classifyRiskLevel,
  renderPromptSections,
  runPromptQualityChecks,
} from './promptEngine.ts'
import type { PromptSections } from '../types/prompt.ts'

test('classifyRiskLevel detects critical, high, medium, and low risk', () => {
  assert.equal(
    classifyRiskLevel('production_maintenance', 'delete production records'),
    'critical',
  )
  assert.equal(
    classifyRiskLevel('bug_fixing', 'My payment checkout is failing'),
    'high',
  )
  assert.equal(
    classifyRiskLevel('feature_development', 'Add dark mode toggle'),
    'medium',
  )
  assert.equal(
    classifyRiskLevel('documentation', 'Update README instructions'),
    'low',
  )
})

test('analyzeMissingInformation flags brief requests and missing project', () => {
  const analysis = analyzeMissingInformation({
    project: null,
    contextItems: [],
    userRequest: 'Fix bug',
    taskCategory: 'bug_fixing',
  })
  assert.ok(analysis.missingInformation.length >= 2)
  assert.ok(analysis.clarifyingQuestions.length >= 2)
})

test('renderPromptSections includes all 12 sections and agent header', () => {
  const sections: PromptSections = {
    projectBackground: 'Demo app',
    taskObjective: 'Investigate payment failure',
    currentSituation: 'Checkout throws 500',
    technicalContext: 'Confirmed: Stripe SDK v14',
    investigationInstructions: 'Read-only inspect webhooks',
    implementationInstructions: 'Wait for approval',
    scopeAndComponents: 'src/payments/*',
    restrictions: 'Do not touch production DB',
    riskAndApproval: 'Explicit approval required',
    expectedDeliverables: 'Root cause report',
    testingCriteria: 'Run unit tests',
    reportingFormat: 'Markdown summary',
  }

  const rendered = renderPromptSections('Fix payment 500', sections, 'cursor')
  assert.ok(rendered.includes('Cursor Agent Task Specification'))
  assert.ok(rendered.includes('1. Project Background'))
  assert.ok(rendered.includes('12. Final Reporting Format'))

  const checks = runPromptQualityChecks(sections, 'high')
  assert.equal(checks.length, 8)
  assert.ok(checks.every((c) => c.passed))
})
