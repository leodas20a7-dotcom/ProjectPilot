import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  BookmarkPlus,
  Check,
  Copy,
  Eye,
  History,
  Plus,
  Save,
  Sparkles,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ConfirmDeleteModal } from '@/components/ui/ConfirmDeleteModal'
import { FormattedMarkdown } from '@/components/ui/FormattedMarkdown'
import { LoadingScreen } from '@/components/ui/LoadingScreen'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { SheruMascot } from '@/components/ui/SheruMascot'
import { useAuth } from '@/context/useAuth'
import { stripMarkdownPreview } from '@/lib/pendingImplementationStore'
import { useWorkspace } from '@/context/useWorkspace'
import { listProjectContext, listProjects } from '@/lib/projectStore'
import {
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
  const [libraryOpen, setLibraryOpen] = useState(false)
  const [libraryTab, setLibraryTab] = useState<'notes' | 'saved'>('notes')
  const [viewingNote, setViewingNote] = useState<PromptNote | null>(null)

  // Reusable note form
  const [showNewNote, setShowNewNote] = useState(false)
  const [noteTitle, setNoteTitle] = useState('')
  const [noteContent, setNoteContent] = useState('')
  const [noteHint, setNoteHint] = useState('')

  // Generator input & output
  const [userRequest, setUserRequest] = useState('')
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
        clarificationAnswers: {},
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
    setLibraryOpen(false)
    setViewingNote(null)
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
    setLibraryOpen(false)
  }

  if (initialLoading) {
    return <LoadingScreen label="Loading Prompt Studio..." />
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Prompt Studio</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setLibraryTab('notes')
              setLibraryOpen(true)
            }}
          >
            <StickyNote className="h-4 w-4" />
            My Notes ({promptNotes.length})
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setLibraryTab('saved')
              setLibraryOpen(true)
            }}
          >
            <History className="h-4 w-4" />
            Saved ({savedPrompts.length})
          </Button>
        </div>
      </div>

      {/* Crisp 2-Column Workspace */}
      <div className="grid items-start gap-4 lg:grid-cols-12">
        {/* Left: Generator */}
        <Card className="space-y-3.5 p-4 lg:col-span-5">
          <div className="grid gap-2.5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Project
              </label>
              <SearchableSelect
                compact
                ariaLabel="Project"
                searchPlaceholder="Search..."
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
                searchPlaceholder="Search..."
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
                searchPlaceholder="Search..."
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
              Prompt
            </label>
            <textarea
              rows={9}
              value={userRequest}
              onChange={(e) => setUserRequest(e.target.value)}
              placeholder="Describe task..."
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <Button
            className="w-full"
            disabled={generating || userRequest.trim().length < 3}
            onClick={() => void handleGenerate()}
          >
            <Sparkles className="h-4 w-4" />
            {generating ? 'Generating...' : 'Generate Prompt'}
          </Button>
        </Card>

        {/* Right: Generated Prompt Output */}
        <Card className="space-y-3 p-4 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold">Output</h2>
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
            placeholder="Title"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
          />

          {generating && (
            <div className="flex items-center gap-3 rounded-lg border border-indigo-200 bg-indigo-50 p-3 dark:border-indigo-500/30 dark:bg-indigo-950">
              <SheruMascot pose="done" size="sm" />
              <p className="text-xs font-medium text-indigo-700 dark:text-indigo-300">
                Generating...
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
                    className="cursor-pointer text-indigo-600 hover:underline dark:text-indigo-400"
                  >
                    Load
                  </button>
                </div>
              ))}
            </div>
          )}

          <textarea
            rows={17}
            value={editedText}
            onChange={(e) => setEditedText(e.target.value)}
            placeholder="Output..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-relaxed outline-none focus:border-indigo-500 dark:border-slate-800 dark:bg-slate-950"
          />
        </Card>
      </div>

      {/* My Notes & Saved Prompts Modal */}
      {libraryOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
          onClick={() => setLibraryOpen(false)}
        >
          <div
            className="animate-pop-in max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-800 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setLibraryTab('notes')}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-3 py-1.5 text-xs font-medium ${
                    libraryTab === 'notes'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <StickyNote className="h-3.5 w-3.5" />
                  My Notes ({promptNotes.length})
                </button>
                <button
                  type="button"
                  onClick={() => setLibraryTab('saved')}
                  className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium ${
                    libraryTab === 'saved'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Saved ({savedPrompts.length})
                </button>
              </div>

              <div className="flex items-center gap-2">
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
                <button
                  type="button"
                  onClick={() => setLibraryOpen(false)}
                  aria-label="Close"
                  className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {libraryTab === 'notes' && showNewNote && (
              <form
                onSubmit={handleCreateNote}
                className="mt-4 space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-800/40"
              >
                <input
                  type="text"
                  required
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="Title"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                />
                <textarea
                  rows={4}
                  required
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  placeholder="Write note..."
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  type="text"
                  value={noteHint}
                  onChange={(e) => setNoteHint(e.target.value)}
                  placeholder="Tag (optional)"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                />
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setShowNewNote(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" size="sm">
                    Save
                  </Button>
                </div>
              </form>
            )}

            <div className="mt-4">
              {libraryTab === 'notes' ? (
                promptNotes.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-500">
                    No notes yet.
                  </p>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {promptNotes.map((note) => (
                      <div
                        key={note.id}
                        className="flex flex-col justify-between rounded-xl border border-slate-200 p-3 dark:border-slate-800"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <p className="truncate text-sm font-semibold">
                              {note.title}
                            </p>
                            <div className="flex shrink-0 items-center gap-1">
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
                          <p className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                            {stripMarkdownPreview(note.content)}
                          </p>
                        </div>

                        <div className="mt-3 flex justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => setViewingNote(note)}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            View
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => handleUseNote(note)}
                          >
                            Use
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              ) : savedPrompts.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">
                  No saved prompts yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {savedPrompts.map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => void handleLoadSaved(sp)}
                      className={`flex w-full cursor-pointer items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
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
            </div>
          </div>
        </div>
      )}

      {/* View Note Popup */}
      {viewingNote && (
        <div
          className="fixed inset-0 z-[55] flex items-center justify-center bg-slate-950/75 p-4"
          onClick={() => setViewingNote(null)}
        >
          <div
            className="animate-pop-in max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-base font-semibold">{viewingNote.title}</h2>
              <button
                type="button"
                onClick={() => setViewingNote(null)}
                aria-label="Close"
                className="cursor-pointer rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-3 max-h-[55vh] overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
              <FormattedMarkdown content={viewingNote.content} />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  void handleCopyText(viewingNote.content, `view:${viewingNote.id}`)
                }
              >
                {copiedId === `view:${viewingNote.id}` ? (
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
              <Button size="sm" onClick={() => handleUseNote(viewingNote)}>
                Use
              </Button>
            </div>
          </div>
        </div>
      )}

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
