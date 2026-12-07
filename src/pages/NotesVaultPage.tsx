import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  Check,
  Copy,
  Edit3,
  Folder,
  FolderPlus,
  Lock,
  Plus,
  Search,
  StickyNote,
  Trash2,
  Unlock,
} from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { LoadingScreen } from '@/components/ui/LoadingScreen'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { SheruPopup } from '@/components/ui/SheruPopup'
import { useAuth } from '@/context/useAuth'
import {
  createNoteFolder,
  deleteNoteFolder,
  deleteVaultNote,
  getVaultPasswordHash,
  hashSecretPassword,
  listNoteFolders,
  listVaultNotes,
  saveVaultNote,
  setVaultPassword,
  type NoteFolder,
  type VaultNote,
} from '@/lib/notesVaultStore'

const UNLOCKED_SESSION_PREFIX = 'projectpilot:notes_unlocked:'

/** Password-protected Notes Vault with folders, search, and Sheru Bhai security gate. */
export function NotesVaultPage() {
  const { user } = useAuth()

  const [checkingLock, setCheckingLock] = useState(true)
  const [existingHash, setExistingHash] = useState<string | null>(null)
  const [unlocked, setUnlocked] = useState(false)

  // Password gate state
  const [passwordFocused, setPasswordFocused] = useState(false)
  const [secretInput, setSecretInput] = useState('')
  const [confirmSecretInput, setConfirmSecretInput] = useState('')
  const [authError, setAuthError] = useState<string | null>(null)
  const [unlocking, setUnlocking] = useState(false)

  // Vault data state
  const [loadingData, setLoadingData] = useState(false)
  const [folders, setFolders] = useState<NoteFolder[]>([])
  const [notes, setNotes] = useState<VaultNote[]>([])
  const [activeFolderId, setActiveFolderId] = useState<string>('all')

  // Search
  const [searchDraft, setSearchDraft] = useState('')
  const [searchQuery, setSearchQuery] = useState('')

  // Folder & Note editors
  const [showNewFolder, setShowNewFolder] = useState(false)
  const [newFolderName, setNewFolderName] = useState('')
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null)
  const [noteTitle, setNoteTitle] = useState('')
  const [noteFolderId, setNoteFolderId] = useState<string>('')
  const [noteContent, setNoteContent] = useState('')
  const [savingNote, setSavingNote] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [showSavedPopup, setShowSavedPopup] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadVaultData = useCallback(async () => {
    if (!user) return
    setLoadingData(true)
    setError(null)
    try {
      const [folderList, noteList] = await Promise.all([
        listNoteFolders(user.id),
        listVaultNotes(user.id),
      ])
      setFolders(folderList)
      setNotes(noteList)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load notes.')
    } finally {
      setLoadingData(false)
    }
  }, [user])

  useEffect(() => {
    if (!user) return
    let active = true

    async function checkLock() {
      if (!user) return
      setCheckingLock(true)
      try {
        const hash = await getVaultPasswordHash(user.id)
        if (!active) return
        setExistingHash(hash)
        const sessionOk =
          sessionStorage.getItem(`${UNLOCKED_SESSION_PREFIX}${user.id}`) ===
          '1'
        if (hash && sessionOk) {
          setUnlocked(true)
        } else {
          setUnlocked(false)
        }
      } finally {
        if (active) setCheckingLock(false)
      }
    }

    void checkLock()
    return () => {
      active = false
    }
  }, [user])

  useEffect(() => {
    if (!unlocked || !user) return
    let active = true
    async function initData() {
      if (!user) return
      try {
        const [folderList, noteList] = await Promise.all([
          listNoteFolders(user.id),
          listVaultNotes(user.id),
        ])
        if (!active) return
        setFolders(folderList)
        setNotes(noteList)
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load notes.')
        }
      } finally {
        if (active) setLoadingData(false)
      }
    }
    void initData()
    return () => {
      active = false
    }
  }, [unlocked, user])

  const handleUnlockSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!user || !secretInput.trim()) return
    setUnlocking(true)
    setAuthError(null)
    try {
      if (!existingHash) {
        if (secretInput.trim().length < 4) {
          setAuthError('Password must be at least 4 characters.')
          return
        }
        if (secretInput !== confirmSecretInput) {
          setAuthError('Passwords do not match.')
          return
        }
        await setVaultPassword(user.id, secretInput)
        const nextHash = await hashSecretPassword(secretInput)
        setExistingHash(nextHash)
        sessionStorage.setItem(`${UNLOCKED_SESSION_PREFIX}${user.id}`, '1')
        setUnlocked(true)
        setSecretInput('')
        setConfirmSecretInput('')
      } else {
        const enteredHash = await hashSecretPassword(secretInput)
        if (enteredHash !== existingHash) {
          setAuthError('Incorrect secret password.')
          return
        }
        sessionStorage.setItem(`${UNLOCKED_SESSION_PREFIX}${user.id}`, '1')
        setUnlocked(true)
        setSecretInput('')
      }
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Could not unlock notes.',
      )
    } finally {
      setUnlocking(false)
    }
  }

  const handleLockVault = () => {
    if (!user) return
    sessionStorage.removeItem(`${UNLOCKED_SESSION_PREFIX}${user.id}`)
    setUnlocked(false)
    setSecretInput('')
    setAuthError(null)
  }

  const handleCreateFolder = async (e: FormEvent) => {
    e.preventDefault()
    if (!user || !newFolderName.trim()) return
    setError(null)
    try {
      const folder = await createNoteFolder(user.id, newFolderName)
      setNewFolderName('')
      setShowNewFolder(false)
      setNoteFolderId(folder.id)
      await loadVaultData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create folder.')
    }
  }

  const handleDeleteFolder = async (folderId: string) => {
    if (!user) return
    await deleteNoteFolder(user.id, folderId)
    if (activeFolderId === folderId) setActiveFolderId('all')
    if (noteFolderId === folderId) setNoteFolderId('')
    await loadVaultData()
  }

  const handleSaveNote = async (e: FormEvent) => {
    e.preventDefault()
    if (!user || !noteTitle.trim() || !noteContent.trim()) return
    setSavingNote(true)
    setError(null)
    try {
      await saveVaultNote(user.id, {
        id: editingNoteId ?? undefined,
        folderId: noteFolderId || null,
        title: noteTitle,
        content: noteContent,
      })
      setEditingNoteId(null)
      setNoteTitle('')
      setNoteContent('')
      setShowSavedPopup(true)
      await loadVaultData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save note.')
    } finally {
      setSavingNote(false)
    }
  }

  const handleEditNote = (note: VaultNote) => {
    setEditingNoteId(note.id)
    setNoteTitle(note.title)
    setNoteFolderId(note.folderId ?? '')
    setNoteContent(note.content)
  }

  const handleDeleteNote = async (noteId: string) => {
    if (!user) return
    await deleteVaultNote(user.id, noteId)
    if (editingNoteId === noteId) {
      setEditingNoteId(null)
      setNoteTitle('')
      setNoteContent('')
    }
    await loadVaultData()
  }

  const handleCopyNote = async (note: VaultNote) => {
    await navigator.clipboard.writeText(note.content)
    setCopiedId(note.id)
    setTimeout(() => setCopiedId(null), 1800)
  }

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault()
    setSearchQuery(searchDraft)
  }

  if (checkingLock) {
    return <LoadingScreen label="Checking Notes vault..." />
  }

  // Sheru Bhai Password Protection Gate
  if (!unlocked) {
    return (
      <div className="flex min-h-[calc(100vh-8rem)] items-center justify-center py-6">
        <div className="animate-pop-in flex w-full max-w-md flex-col items-center">
          <div className="relative z-10 -mb-5 h-52 w-52">
            <img
              src="/assets/sheru/sheru-lord-greet.png"
              alt="Sheru Bhai guarding notes"
              className={`absolute inset-0 h-full w-full select-none object-contain transition-all duration-300 ease-out ${
                passwordFocused ? 'scale-95 opacity-0' : 'scale-100 opacity-100'
              }`}
            />
            <img
              src="/assets/sheru/sheru-auth-privacy.png"
              alt="Sheru Bhai covering eyes"
              className={`absolute inset-0 h-full w-full select-none object-contain transition-all duration-300 ease-out ${
                passwordFocused
                  ? 'translate-y-0 scale-100 opacity-100'
                  : 'translate-y-4 scale-95 opacity-0'
              }`}
            />
          </div>

          <Card className="relative z-20 w-full border-2 border-indigo-500 p-6 shadow-xl">
            <span className="absolute -top-3.5 left-5 inline-flex items-center gap-1 rounded-full bg-indigo-600 px-3 py-1 text-xs font-bold text-white shadow-xs">
              <Lock className="h-3 w-3" />
              Sheru Bhai
            </span>

            <h1 className="mt-1 text-lg font-semibold tracking-tight">
              {existingHash
                ? 'Enter your secret password to enter'
                : 'Set a secret password for Notes'}
            </h1>

            {authError && (
              <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-950 dark:text-rose-300">
                {authError}
              </p>
            )}

            <form onSubmit={handleUnlockSubmit} className="mt-4 space-y-3">
              <input
                type="password"
                required
                autoFocus
                value={secretInput}
                onChange={(e) => setSecretInput(e.target.value)}
                onFocus={() => setPasswordFocused(true)}
                onBlur={() => setPasswordFocused(false)}
                placeholder={
                  existingHash ? 'Secret password...' : 'Create secret password...'
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
              />

              {!existingHash && (
                <input
                  type="password"
                  required
                  value={confirmSecretInput}
                  onChange={(e) => setConfirmSecretInput(e.target.value)}
                  onFocus={() => setPasswordFocused(true)}
                  onBlur={() => setPasswordFocused(false)}
                  placeholder="Confirm secret password..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                />
              )}

              <Button
                type="submit"
                className="w-full rounded-xl py-2.5"
                disabled={unlocking}
              >
                <Unlock className="h-4 w-4" />
                {unlocking
                  ? 'Checking...'
                  : existingHash
                    ? 'Unlock Notes'
                    : 'Lock & Enter Notes'}
              </Button>
            </form>
          </Card>
        </div>
      </div>
    )
  }

  if (loadingData) {
    return <LoadingScreen label="Loading notes..." />
  }

  const folderNameMap = new Map(folders.map((f) => [f.id, f.name]))
  const q = searchQuery.trim().toLowerCase()

  const filteredNotes = notes.filter((note) => {
    if (activeFolderId !== 'all') {
      if (activeFolderId === 'unfiled' && note.folderId !== null) return false
      if (activeFolderId !== 'unfiled' && note.folderId !== activeFolderId) {
        return false
      }
    }
    if (!q) return true
    const folderLabel = note.folderId
      ? (folderNameMap.get(note.folderId) ?? '').toLowerCase()
      : ''
    return (
      note.title.toLowerCase().includes(q) ||
      note.content.toLowerCase().includes(q) ||
      folderLabel.includes(q)
    )
  })

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="animate-fade-up flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Notes</h1>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
            Save, group in folders, and search your private notes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setShowNewFolder((v) => !v)}
          >
            <FolderPlus className="h-4 w-4" />
            New Folder
          </Button>
          <Button size="sm" variant="secondary" onClick={handleLockVault}>
            <Lock className="h-4 w-4" />
            Lock
          </Button>
        </div>
      </div>

      {/* Search Bar + Search Button */}
      <form
        onSubmit={handleSearchSubmit}
        className="animate-fade-up flex flex-wrap items-center gap-2"
      >
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={searchDraft}
            onChange={(e) => {
              setSearchDraft(e.target.value)
              setSearchQuery(e.target.value)
            }}
            placeholder="Search notes by title, content, or folder..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900"
          />
        </div>
        <Button type="submit">
          <Search className="h-4 w-4" />
          Search
        </Button>
      </form>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-950 dark:text-rose-300">
          {error}
        </div>
      )}

      {showNewFolder && (
        <Card className="animate-fade-up">
          <form
            onSubmit={handleCreateFolder}
            className="flex flex-wrap items-center gap-2"
          >
            <input
              type="text"
              required
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="Folder name (e.g., API Keys, Ideas, Prompts)..."
              className="min-w-[220px] flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
            />
            <Button type="submit" size="sm">
              <Plus className="h-4 w-4" />
              Create Folder
            </Button>
          </form>
        </Card>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-12">
        {/* Left: Folders + Note Editor */}
        <div className="space-y-4 lg:col-span-5">
          {/* Folders */}
          <Card className="animate-fade-up space-y-2.5 p-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Folders
            </h2>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setActiveFolderId('all')}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  activeFolderId === 'all'
                    ? 'border-indigo-600 bg-indigo-600 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                All ({notes.length})
              </button>
              {folders.map((folder) => {
                const count = notes.filter(
                  (n) => n.folderId === folder.id,
                ).length
                return (
                  <div
                    key={folder.id}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                      activeFolderId === folder.id
                        ? 'border-indigo-600 bg-indigo-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveFolderId(folder.id)}
                      className="inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Folder className="h-3 w-3" />
                      {folder.name} ({count})
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteFolder(folder.id)}
                      aria-label={`Delete ${folder.name}`}
                      className="ml-1 opacity-70 hover:opacity-100 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                )
              })}
            </div>
          </Card>

          {/* Create / Edit Note */}
          <Card className="animate-fade-up space-y-3 p-4">
            <h2 className="text-sm font-semibold">
              {editingNoteId ? 'Edit Note' : 'New Note'}
            </h2>
            <form onSubmit={handleSaveNote} className="space-y-3">
              <div>
                <label className="block text-xs font-medium">Title *</label>
                <input
                  type="text"
                  required
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="Note title..."
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium">
                  Folder
                </label>
                <SearchableSelect
                  compact
                  ariaLabel="Note Folder"
                  searchPlaceholder="Search folders..."
                  value={noteFolderId}
                  onChange={setNoteFolderId}
                  options={[
                    { value: '', label: 'No folder' },
                    ...folders.map((f) => ({
                      value: f.id,
                      label: f.name,
                    })),
                  ]}
                />
              </div>

              <div>
                <label className="block text-xs font-medium">Content *</label>
                <textarea
                  rows={5}
                  required
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  placeholder="Write your note..."
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div className="flex justify-end gap-2">
                {editingNoteId && (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setEditingNoteId(null)
                      setNoteTitle('')
                      setNoteContent('')
                    }}
                  >
                    Cancel
                  </Button>
                )}
                <Button type="submit" disabled={savingNote}>
                  <Plus className="h-4 w-4" />
                  {savingNote
                    ? 'Saving...'
                    : editingNoteId
                      ? 'Update Note'
                      : 'Save Note'}
                </Button>
              </div>
            </form>
          </Card>
        </div>

        {/* Right: Saved Notes List */}
        <div className="space-y-3 lg:col-span-7">
          {filteredNotes.length === 0 ? (
            <Card className="animate-fade-up py-12 text-center">
              <StickyNote className="mx-auto h-8 w-8 text-slate-400" />
              <p className="mt-3 text-sm font-medium">No notes found</p>
            </Card>
          ) : (
            filteredNotes.map((note, idx) => {
              const folderLabel = note.folderId
                ? folderNameMap.get(note.folderId)
                : null
              return (
                <Card
                  key={note.id}
                  style={{ animationDelay: `${idx * 40}ms` }}
                  className="animate-fade-up space-y-2 transition-all duration-150 hover:border-indigo-300 dark:hover:border-indigo-500"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold">{note.title}</h3>
                      {folderLabel && (
                        <Badge tone="indigo">
                          <Folder className="h-3 w-3" />
                          {folderLabel}
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleEditNote(note)}
                        aria-label="Edit note"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => void handleCopyNote(note)}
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
                        onClick={() => void handleDeleteNote(note.id)}
                        aria-label="Delete note"
                      >
                        <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                      </Button>
                    </div>
                  </div>
                  <p className="whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-300">
                    {note.content}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Updated {new Date(note.updatedAt).toLocaleString()}
                  </p>
                </Card>
              )
            })
          )}
        </div>
      </div>

      <SheruPopup
        pose={showSavedPopup ? 'thinking' : null}
        onClose={() => setShowSavedPopup(false)}
      />
    </div>
  )
}
