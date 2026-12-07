import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  BookmarkPlus,
  Check,
  Copy,
  History,
  Plus,
  Save,
  Sparkles,
  StickyNote,
  Trash2,
} from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ConfirmDeleteModal } from '@/components/ui/ConfirmDeleteModal'
import { LoadingScreen } from '@/components/ui/LoadingScreen'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { SheruMascot } from '@/components/ui/SheruMascot'
import { useAuth } from '@/context/useAuth'
import { useWorkspace } from '@/context/useWorkspace'
import { getRiskTone } from '@/lib/badgeTones'
import { listProjectContext, listProjects } from '@/lib/projectStore'
import {
  analyzeMissingInformation,
  generateStructuredPrompt,
  runPromptQualityChecks,
} from '@/lib/promptEngine'
import {
  deletePromptNote,
  listPromptNotes,
  savePromptNote,
} from '@/lib/promptNotesStore'
import {
  addPromptVersion,
  listPromptVersions,
  listSavedPrompts,
  saveNewPrompt,
} from '@/lib/promptStore'
import type { Project, ProjectContextItem } from '@/types/project'
import {
  TARGET_AGENTS,
  TASK_CATEGORIES,
  type GeneratedPromptResult,
  type PromptNote,
  type PromptVersion,
  type SavedPrompt,
  type TaskCategory,
} from '@/types/prompt'
import type { TargetAgent } from '@/types/workspace'

/** Clean 2-column Prompt Studio with reusable prompt notes, custom titles, and saving. */
export function PromptStudioPage() {
  const { user } = useAuth()
  const { mode } = useWorkspace()

  const [projects, setProjects] = useState<Project[]>([])
  const [selectedProjectId, setSelectedProjectId] = useState<string>('')
  const [contextItems, setContextItems] = useState<ProjectContextItem[]>([])
  const [taskCategory, setTaskCategory] = useState<TaskCategory>(
    'feature_development',
  )
  const [targetAgent, setTargetAgent] = useState<TargetAgent>(
    user?.defaultAgent ?? 'antigravity',
  )
  const [savedPrompts, setSavedPrompts] = useState<SavedPrompt[]>([])
  const [promptNotes, setPromptNotes] = useState<PromptNote[]>([])
  const [libraryTab, setLibraryTab] = useState<'notes' | 'saved'>('notes')

  // Reusable note form
  const [showNewNote, setShowNewNote] = useState(false)
  const [noteTitle, setNoteTitle] = useState('')
  const [noteContent, setNoteContent] = useState('')
  const [noteHint, setNoteHint] = useState('')

  // Generator input & output
  const [userRequest, setUserRequest] = useState('')
  const [clarificationAnswers, setClarificationAnswers] = useState<
    Record<string, string>
  >({})
  const [generating, setGenerating] = useState(false)

  const [activePromptId, setActivePromptId] = useState<string | null>(null)
  const [promptTitle, setPromptTitle] = useState('')
  const [result, setResult] = useState<GeneratedPromptResult | null>(null)
  const [editedText, setEditedText] = useState('')
  const [versions, setVersions] = useState<PromptVersion[]>([])
  const [showVersions, setShowVersions] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [pendingDeleteNote, setPendingDeleteNote] = useState<{
    id: string
    title: string
  } | null>(null)
  const [deletingNote, setDeletingNote] = useState(false)
  const [initialLoading, setInitialLoading] = useState(true)

  const selectedProject =
    projects.find((p) => p.id === selectedProjectId) ?? null

  const refreshLibrary = useCallback(async () => {
    if (!user) return
    const [promptList, notesList] = await Promise.all([
      listSavedPrompts(user.id),
      listPromptNotes(user.id),
    ])
    setSavedPrompts(promptList)
    setPromptNotes(notesList)
  }, [user])

  useEffect(() => {
    if (!user) return
    let active = true
    async function init() {
      if (!user) return
      setInitialLoading(true)
      try {
        const [projList, promptList, notesList] = await Promise.all([
          listProjects(user.id),
          listSavedPrompts(user.id),
          listPromptNotes(user.id),
        ])
        if (!active) return
        const activeProjs = projList.filter((p) => p.status === 'active')
        setProjects(activeProjs)
        if (activeProjs[0]) setSelectedProjectId(activeProjs[0].id)
        setSavedPrompts(promptList)
        setPromptNotes(notesList)
      } finally {
        if (active) setInitialLoading(false)
      }
    }
    void init()
    return () => {
      active = false
    }
  }, [user])

  useEffect(() => {
    let active = true
    async function loadCtx() {
      if (!user || !selectedProjectId) {
        if (active) setContextItems([])
        return
      }
      const items = await listProjectContext(user.id, selectedProjectId)
      if (active) setContextItems(items)
    }
    void loadCtx()
    return () => {
      active = false
    }
  }, [user, selectedProjectId])

  const liveAnalysis =
    userRequest.trim().length > 0
      ? analyzeMissingInformation({
          project: selectedProject,
          contextItems,
          userRequest,
          taskCategory,
        })
      : { missingInformation: [], clarifyingQuestions: [] }

  const handleGenerate = async () => {
    if (!userRequest.trim()) return
    setGenerating(true)
    setStatusMessage(null)
    try {
      const generated = await generateStructuredPrompt({
        project: selectedProject,
        contextItems,
        userRequest,
        taskCategory,
        targetAgent,
        mode,
        detailLevel: mode === 'beginner' ? 'detailed' : 'concise',
        clarificationAnswers,
      })
      setResult(generated)
      setPromptTitle(generated.taskTitle)
      setEditedText(generated.renderedText)
      setActivePromptId(null)
      setVersions([])
    } finally {
      setGenerating(false)
    }
  }

  const handleCopyText = async (text: string, key: string) => {
    if (!text) return
    await navigator.clipboard.writeText(text)
    setCopiedId(key)
    setTimeout(() => setCopiedId(null), 1800)
  }

  const handleSaveGenerated = async () => {
    if (!user || !result) return
    setSaving(true)
    setStatusMessage(null)
    const finalTitle = promptTitle.trim() || result.taskTitle
    try {
      if (!activePromptId) {
        const { prompt, version } = await saveNewPrompt(user.id, {
          projectId: selectedProject?.id ?? null,
          title: finalTitle,
          taskCategory,
          targetAgent,
          mode,
          riskLevel: result.riskLevel,
          sections: result.sections,
          renderedText: editedText,
          changeSummary: 'Initial save',
        })
        setActivePromptId(prompt.id)
        setVersions([version])
        setLibraryTab('saved')
        setStatusMessage('Saved (v1)')
      } else {
        const ver = await addPromptVersion(
          user.id,
          activePromptId,
          result.sections,
          editedText,
          'Edited in Prompt Studio',
        )
        const updatedVersions = await listPromptVersions(
          user.id,
          activePromptId,
        )
        setVersions(updatedVersions)
        setStatusMessage(`Saved (v${ver.versionNumber})`)
      }
      await refreshLibrary()
    } finally {
      setSaving(false)
    }
  }

  const handleSaveOutputAsNote = async () => {
    if (!user || !editedText.trim()) return
    const title = promptTitle.trim() || 'Reusable Prompt'
    await savePromptNote(user.id, {
      title,
      content: editedText,
      notes: selectedProject ? `Project: ${selectedProject.name}` : '',
    })
    setLibraryTab('notes')
    setStatusMessage('Saved to Notes')
    await refreshLibrary()
  }

  const handleCreateNote = async (e: FormEvent) => {
    e.preventDefault()
    if (!user || !noteTitle.trim() || !noteContent.trim()) return
    await savePromptNote(user.id, {
      title: noteTitle,
      content: noteContent,
      notes: noteHint,
    })
    setNoteTitle('')
    setNoteContent('')
    setNoteHint('')
    setShowNewNote(false)
    await refreshLibrary()
  }

  const handleConfirmDeleteNote = async () => {
    if (!user || !pendingDeleteNote) return
    setDeletingNote(true)
    try {
      await deletePromptNote(user.id, pendingDeleteNote.id)
      setPendingDeleteNote(null)
      await refreshLibrary()
    } finally {
      setDeletingNote(false)
    }
  }

  const handleUseNote = (note: PromptNote) => {
    setPromptTitle(note.title)
    setEditedText(note.content)
    setUserRequest(note.content)
    setStatusMessage(`Loaded "${note.title}"`)
  }

  const handleLoadSaved = async (saved: SavedPrompt) => {
    if (!user) return
    const verList = await listPromptVersions(user.id, saved.id)
    const latest = verList[0]
    if (!latest) return
    setActivePromptId(saved.id)
    setPromptTitle(saved.title)
    setVersions(verList)
    setTaskCategory(saved.taskCategory)
    setTargetAgent(saved.targetAgent)
    if (saved.projectId) setSelectedProjectId(saved.projectId)
    setResult({
      taskTitle: saved.title,
      riskLevel: saved.riskLevel,
      missingInformation: [],
      clarifyingQuestions: [],
      sections: latest.sections,
      renderedText: latest.renderedText,
      qualityChecks: runPromptQualityChecks(latest.sections, saved.riskLevel),
      sourceEngine: 'local_deterministic',
    })
    setEditedText(latest.renderedText)
    setStatusMessage(`Loaded v${latest.versionNumber}`)
  }

  if (initialLoading) {
    return <LoadingScreen label="Loading Prompt Studio..." />
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            Prompt Studio
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Generate structured prompts and save reusable prompt notes.
          </p>
        </div>
        <Badge tone={mode === 'beginner' ? 'emerald' : 'indigo'}>
          {mode === 'beginner' ? 'Beginner' : 'Advanced'}
        </Badge>
      </div>

      {/* Crisp 2-Column Workspace */}
      <div className="grid items-start gap-4 lg:grid-cols-12">
        {/* Left: Generator + Reusable Notes & Saved */}
        <div className="space-y-4 lg:col-span-5">
          <Card className="space-y-3.5 p-4">
            <div className="grid gap-2.5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Project
                </label>
                <SearchableSelect
                  compact
                  ariaLabel="Project"
                  searchPlaceholder="Search projects..."
                  value={selectedProjectId}
                  onChange={setSelectedProjectId}
                  options={[
                    { value: '', label: 'No project' },
                    ...projects.map((p) => ({
                      value: p.id,
                      label: p.name,
                    })),
                  ]}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Category
                </label>
                <SearchableSelect
                  compact
                  ariaLabel="Task Category"
                  searchPlaceholder="Search categories..."
                  value={taskCategory}
                  onChange={(val) => setTaskCategory(val as TaskCategory)}
                  options={TASK_CATEGORIES.map((cat) => ({
                    value: cat.value,
                    label: cat.label,
                  }))}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Agent
                </label>
                <SearchableSelect
                  compact
                  ariaLabel="Target Agent"
                  searchPlaceholder="Search agents..."
                  value={targetAgent}
                  onChange={(val) => setTargetAgent(val as TargetAgent)}
                  options={TARGET_AGENTS.map((a) => ({
                    value: a.value,
                    label: a.label,
                  }))}
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                What do you want to build or fix?
              </label>
              <textarea
                rows={5}
                value={userRequest}
                onChange={(e) => setUserRequest(e.target.value)}
                placeholder="e.g., Add password reset flow or investigate checkout 500 error..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            {liveAnalysis.clarifyingQuestions.length > 0 && (
              <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 dark:border-amber-500/30 dark:bg-amber-950">
                <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                  Clarify (Optional)
                </p>
                {liveAnalysis.clarifyingQuestions.slice(0, 2).map((q) => (
                  <input
                    key={q}
                    type="text"
                    value={clarificationAnswers[q] ?? ''}
                    onChange={(e) =>
                      setClarificationAnswers((prev) => ({
                        ...prev,
                        [q]: e.target.value,
                      }))
                    }
                    placeholder={q}
                    className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                  />
                ))}
              </div>
            )}

            <Button
              className="w-full"
              disabled={generating || userRequest.trim().length < 3}
              onClick={() => void handleGenerate()}
            >
              <Sparkles className="h-4 w-4" />
              {generating ? 'Generating...' : 'Generate Prompt'}
            </Button>
          </Card>

          {/* Reusable Notes & Saved Prompts Library */}
          <Card className="space-y-3 p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-800 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setLibraryTab('notes')}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                    libraryTab === 'notes'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <StickyNote className="h-3 w-3" />
                  My Notes ({promptNotes.length})
                </button>
                <button
                  type="button"
                  onClick={() => setLibraryTab('saved')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                    libraryTab === 'saved'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Saved ({savedPrompts.length})
                </button>
              </div>

              {libraryTab === 'notes' && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setShowNewNote((v) => !v)}
                >
                  <Plus className="h-3.5 w-3.5" />
                  New Note
                </Button>
              )}
            </div>

            {libraryTab === 'notes' && showNewNote && (
              <form
                onSubmit={handleCreateNote}
                className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/40"
              >
                <input
                  type="text"
                  required
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="Title (e.g., Security RLS Check)"
                  className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                />
                <textarea
                  rows={3}
                  required
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  placeholder="Write your regular prompt or reusable note..."
                  className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  type="text"
                  value={noteHint}
                  onChange={(e) => setNoteHint(e.target.value)}
                  placeholder="Short note (optional)"
                  className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                />
                <div className="flex justify-end gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setShowNewNote(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" size="sm">
                    Save Note
                  </Button>
                </div>
              </form>
            )}

            {libraryTab === 'notes' ? (
              promptNotes.length === 0 ? (
                <p className="py-3 text-center text-xs text-slate-500">
                  Save regular prompts and notes here to reuse anytime.
                </p>
              ) : (
                <div className="max-h-56 space-y-2 overflow-y-auto">
                  {promptNotes.map((note) => (
                    <div
                      key={note.id}
                      className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-800"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold">
                            {note.title}
                          </p>
                          {note.notes && (
                            <p className="truncate text-[11px] text-slate-500">
                              {note.notes}
                            </p>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => handleUseNote(note)}
                          >
                            Use
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              void handleCopyText(note.content, note.id)
                            }
                            aria-label="Copy note"
                          >
                            {copiedId === note.id ? (
                              <Check className="h-3.5 w-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              setPendingDeleteNote({
                                id: note.id,
                                title: note.title,
                              })
                            }
                            aria-label="Delete note"
                          >
                            <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                          </Button>
                        </div>
                      </div>
                      <p className="mt-1 line-clamp-2 text-[11px] text-slate-600 dark:text-slate-400">
                        {note.content}
                      </p>
                    </div>
                  ))}
                </div>
              )
            ) : savedPrompts.length === 0 ? (
              <p className="py-3 text-center text-xs text-slate-500">
                No saved generated prompts yet.
              </p>
            ) : (
              <div className="max-h-56 space-y-1.5 overflow-y-auto">
                {savedPrompts.map((sp) => (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() => void handleLoadSaved(sp)}
                    className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                      activePromptId === sp.id
                        ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/15'
                        : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <span className="truncate font-medium">{sp.title}</span>
                    <span className="ml-2 shrink-0 text-[11px] text-slate-400">
                      {sp.targetAgent}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Right: Generated Prompt Output */}
        <Card className="space-y-3 p-4 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold">Prompt Output</h2>
              {result && (
                <Badge tone={getRiskTone(result.riskLevel)}>
                  {result.riskLevel} risk
                </Badge>
              )}
              {statusMessage && (
                <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  {statusMessage}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                size="sm"
                variant="secondary"
                disabled={!editedText}
                onClick={() => void handleCopyText(editedText, 'output')}
              >
                {copiedId === 'output' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy
                  </>
                )}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={!result || saving}
                onClick={() => void handleSaveGenerated()}
              >
                <Save className="h-3.5 w-3.5" />
                {activePromptId ? 'Save Version' : 'Save'}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={!editedText}
                onClick={() => void handleSaveOutputAsNote()}
                title="Save as reusable note"
              >
                <BookmarkPlus className="h-3.5 w-3.5 text-indigo-500" />
                Save Note
              </Button>
              {versions.length > 0 && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setShowVersions((v) => !v)}
                >
                  <History className="h-3.5 w-3.5" />v
                  {versions[0]?.versionNumber}
                </Button>
              )}
            </div>
          </div>

          <input
            type="text"
            value={promptTitle}
            onChange={(e) => setPromptTitle(e.target.value)}
            placeholder="Prompt title (optional)..."
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
          />

          {generating && (
            <div className="flex items-center gap-3 rounded-lg border border-indigo-200 bg-indigo-50 p-3 dark:border-indigo-500/30 dark:bg-indigo-950">
              <SheruMascot pose="thinking" size="sm" />
              <p className="text-xs font-medium text-indigo-700 dark:text-indigo-300">
                Crafting structured prompt...
              </p>
            </div>
          )}

          {showVersions && versions.length > 0 && (
            <div className="space-y-1 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/50">
              {versions.map((v) => (
                <div
                  key={v.id}
                  className="flex items-center justify-between"
                >
                  <span>
                    v{v.versionNumber} — {v.changeSummary}
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditedText(v.renderedText)}
                    className="text-indigo-600 hover:underline dark:text-indigo-400 cursor-pointer"
                  >
                    Load
                  </button>
                </div>
              ))}
            </div>
          )}

          <textarea
            rows={18}
            value={editedText}
            onChange={(e) => setEditedText(e.target.value)}
            placeholder="Your generated or loaded prompt will appear here..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-relaxed outline-none focus:border-indigo-500 dark:border-slate-800 dark:bg-slate-950"
          />
        </Card>
      </div>
      <ConfirmDeleteModal
        open={Boolean(pendingDeleteNote)}
        title={
          pendingDeleteNote ? `Delete "${pendingDeleteNote.title}"?` : ''
        }
        description="Are you sure you want to delete this note?"
        deleting={deletingNote}
        onCancel={() => setPendingDeleteNote(null)}
        onConfirm={() => void handleConfirmDeleteNote()}
      />
    </div>
  )
}
