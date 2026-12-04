// Supabase Edge Function: generate-prompt
// Keeps OPENAI_API_KEY strictly server-side and enforces deterministic safety checks.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface PromptRequestPayload {
  projectName: string
  projectDescription?: string
  techStack?: Record<string, string>
  restrictions?: string
  contextItems?: Array<{
    category: string
    title: string
    content: string
    status: string
  }>
  userRequest: string
  taskCategory: string
  targetAgent: string
  mode: 'beginner' | 'advanced'
  detailLevel: 'concise' | 'detailed'
  workflowStage?: string
  clarificationAnswers?: Record<string, string>
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    })

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()
    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Invalid session' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const payload = (await req.json()) as PromptRequestPayload
    if (!payload.userRequest || payload.userRequest.trim().length < 3) {
      return new Response(
        JSON.stringify({ error: 'Task description is required.' }),
        {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      )
    }

    const openaiKey = Deno.env.get('OPENAI_API_KEY')
    if (!openaiKey) {
      return new Response(
        JSON.stringify({ error: 'OPENAI_API_KEY is not configured on server.' }),
        {
          status: 503,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      )
    }

    const systemPrompt = `You are ProjectPilot's structured prompt architect.
Generate a JSON object with keys:
- taskTitle (string)
- riskLevel ("low" | "medium" | "high" | "critical")
- missingInformation (string[])
- clarifyingQuestions (string[])
- sections: {
    projectBackground, taskObjective, currentSituation, technicalContext,
    investigationInstructions, implementationInstructions, scopeAndComponents,
    restrictions, riskAndApproval, expectedDeliverables, testingCriteria, reportingFormat
  }
Rules:
1. Distinguish confirmed context from inferred/unverified context.
2. If workflowStage is "investigation", implementationInstructions MUST state "Read-only investigation only. Do not modify files until plan is approved."
3. Adjust explanation depth for mode="${payload.mode}" and detailLevel="${payload.detailLevel}", but NEVER remove safety or verification requirements.`

    const aiResponse = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${openaiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        response_format: { type: 'json_object' },
        temperature: 0.2,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: JSON.stringify(payload) },
        ],
      }),
    })

    if (!aiResponse.ok) {
      const errText = await aiResponse.text()
      return new Response(
        JSON.stringify({ error: `AI provider error: ${errText}` }),
        {
          status: 502,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      )
    }

    const completion = await aiResponse.json()
    const rawContent = completion.choices?.[0]?.message?.content
    const parsed = JSON.parse(rawContent)

    // Deterministic safety gate: lock implementation instructions during investigation
    if (payload.workflowStage === 'investigation' && parsed.sections) {
      parsed.sections.implementationInstructions =
        'READ-ONLY INVESTIGATION STAGE: Do not modify code, run migrations, or alter production state. Report findings and wait for explicit user approval.'
    }

    return new Response(JSON.stringify(parsed), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (err) {
    return new Response(
      JSON.stringify({
        error: err instanceof Error ? err.message : 'Unexpected server error',
      }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      },
    )
  }
})
