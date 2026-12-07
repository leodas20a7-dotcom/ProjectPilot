import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  Check,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  Folder,
  FolderPlus,
  KeyRound,
  Lock,
  Pin,
  Plus,
  Search,
  StickyNote,
  Trash2,
  Unlock,
  X,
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
  decryptVaultPayload,
  deleteNoteFolder,
  deleteVaultNote,
  deriveVaultKey,
  encryptVaultPayload,
  exportVaultKey,
  getVaultPasswordHash,
  hashSecretPassword,
  importVaultKey,
  listNoteFolders,
  listVaultNotes,
  saveVaultNote,
  setVaultPassword,
  type LoginEntry,
  type NoteFolder,
  type NotePayload,
  type VaultNote,
} from '@/lib/notesVaultStore'

const VAULT_KEY_SESSION_PREFIX = 'projectpilot:notes_vault_key:'
const AUTO_LOCK_MS = 5 * 60 * 1000

interface DecryptedVaultItem {
  note: VaultNote
  payload: NotePayload
  encrypted: boolean
  decryptError?: boolean
}

function createEmptyLoginRow(): LoginEntry {
  return {
    id: crypto.randomUUID(),
    service: '',
    username: '',
    password: '',
  }
}

/** Password-protected Notes & Logins Vault with AES-GCM encryption, folders, search, and Sheru Bhai gate. */
export function NotesVaultPage() {
  const { user } = useAuth()

  const [checkingLock, setCheckingLock] = useState(true)
  const [existingHash, setExistingHash] = useState<string | null>(null)
  const [vaultKey, setVaultKey] = useState<CryptoKey | null>(null)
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
  const [items, setItems] = useState<DecryptedVaultItem[]>([])
  const [activeFolderId, setActiveFolderId] = useState<string>('all')

  // Search
  const [searchDraft, setSearchDraft] = useState('')
  const [searchQuery, setSearchQuery] = useState('')

  // Folder creator
  const [showNewFolder, setShowNewFolder] = useState(false)
  const [newFolderName, setNewFolderName] = useState('')

  // Modal editor state
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null)
  const [entryKind, setEntryKind] = useState<'logins' | 'note'>('logins')
  const [noteTitle, setNoteTitle] = useState('')
  const [noteFolderId, setNoteFolderId] = useState<string>('')
  const [notePinned, setNotePinned] = useState(false)
  const [loginRows, setLoginRows] = useState<LoginEntry[]>([
    createEmptyLoginRow(),
  ])
  const [extraNotes, setExtraNotes] = useState('')
  const [noteContent, setNoteContent] = useState('')
  const [showEditorPasswords, setShowEditorPasswords] = useState<
    Record<string, boolean>
  >({})
  const [savingNote, setSavingNote] = useState(false)

  // Card UI state
  const [revealedPasswords, setRevealedPasswords] = useState<
    Record<string, boolean>
  >({})
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [viewingItem, setViewingItem] = useState<DecryptedVaultItem | null>(
    null,
  )
  const [pendingDelete, setPendingDelete] = useState<{
    type: 'note' | 'folder'
    id: string
    label: string
  } | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [showSavedPopup, setShowSavedPopup] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleLockVault = useCallback(() => {
    if (user) {
      sessionStorage.removeItem(`${VAULT_KEY_SESSION_PREFIX}${user.id}`)
    }
    setVaultKey(null)
    setUnlocked(false)
    setItems([])
    setRevealedPasswords({})
    setViewingItem(null)
    setPendingDelete(null)
    setEditorOpen(false)
    setSecretInput('')
    setAuthError(null)
  }, [user])

  const loadVaultData = useCallback(
    async (keyOverride?: CryptoKey | null) => {
      if (!user) return
      const activeKey = keyOverride ?? vaultKey
      setLoadingData(true)
      setError(null)
      try {
        const [folderList, rawNotes] = await Promise.all([
          listNoteFolders(user.id),
          listVaultNotes(user.id),
        ])
        const decrypted = await Promise.all(
          rawNotes.map(async (note) => {
            const res = await decryptVaultPayload(note.content, activeKey)
            return {
              note,
              payload: res.payload,
              encrypted: res.encrypted,
              decryptError: res.decryptError,
            }
          }),
        )
        setFolders(folderList)
        setItems(decrypted)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load notes.')
      } finally {
        setLoadingData(false)
      }
    },
    [user, vaultKey],
  )

  // Check lock status & restore session key if available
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

        const storedKey = sessionStorage.getItem(
          `${VAULT_KEY_SESSION_PREFIX}${user.id}`,
        )
        if (hash && storedKey) {
          const imported = await importVaultKey(storedKey)
          if (!active) return
          setLoadingData(true)
          setVaultKey(imported)
          setUnlocked(true)
        } else {
          setVaultKey(null)
          setUnlocked(false)
        }
      } catch {
        if (active) {
          setVaultKey(null)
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

  // Load & decrypt vault data once unlocked
  useEffect(() => {
    if (!unlocked || !user || !vaultKey) return
    let active = true
    const currentUser = user
    const activeKey = vaultKey

    async function initVaultData() {
      try {
        const [folderList, rawNotes] = await Promise.all([
          listNoteFolders(currentUser.id),
          listVaultNotes(currentUser.id),
        ])
        const decrypted = await Promise.all(
          rawNotes.map(async (note) => {
            const res = await decryptVaultPayload(note.content, activeKey)
            return {
              note,
              payload: res.payload,
              encrypted: res.encrypted,
              decryptError: res.decryptError,
            }
          }),
        )
        if (!active) return
        setFolders(folderList)
        setItems(decrypted)
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load notes.')
        }
      } finally {
        if (active) setLoadingData(false)
      }
    }

    void initVaultData()
    return () => {
      active = false
    }
  }, [unlocked, user, vaultKey])

  // Auto-lock after 5 minutes of inactivity
  useEffect(() => {
    if (!unlocked) return
    let timer = window.setTimeout(() => {
      handleLockVault()
    }, AUTO_LOCK_MS)

    const resetTimer = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        handleLockVault()
      }, AUTO_LOCK_MS)
    }

    const events = ['mousemove', 'keydown', 'click', 'scroll'] as const
    events.forEach((evt) => window.addEventListener(evt, resetTimer))
    return () => {
      window.clearTimeout(timer)
      events.forEach((evt) => window.removeEventListener(evt, resetTimer))
    }
  }, [unlocked, handleLockVault])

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
      } else {
        const enteredHash = await hashSecretPassword(secretInput)
        if (enteredHash !== existingHash) {
          setAuthError('Incorrect secret password.')
          return
        }
      }

      const derived = await deriveVaultKey(secretInput, user.id)
      const exported = await exportVaultKey(derived)
      sessionStorage.setItem(`${VAULT_KEY_SESSION_PREFIX}${user.id}`, exported)
      setLoadingData(true)
      setVaultKey(derived)
      setUnlocked(true)
      setSecretInput('')
      setConfirmSecretInput('')
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Could not unlock notes.',
      )
    } finally {
      setUnlocking(false)
    }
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

  const openNewEditor = (kind: 'logins' | 'note' = 'logins') => {
    setEditingNoteId(null)
    setEntryKind(kind)
    setNoteTitle('')
    setNoteFolderId(
      activeFolderId !== 'all' && activeFolderId !== 'pinned'
        ? activeFolderId
        : '',
    )
    setNotePinned(false)
    setLoginRows([createEmptyLoginRow()])
    setExtraNotes('')
    setNoteContent('')
    setShowEditorPasswords({})
    setEditorOpen(true)
  }

  const openEditEditor = (item: DecryptedVaultItem) => {
    if (item.decryptError) {
      setError('Cannot edit an entry that failed to decrypt.')
      return
    }
    setEditingNoteId(item.note.id)
    setNoteTitle(item.note.title)
    setNoteFolderId(item.note.folderId ?? '')
    setNotePinned(Boolean(item.payload.pinned))
    setShowEditorPasswords({})

    if (item.payload.kind === 'logins') {
      setEntryKind('logins')
      setLoginRows(
        item.payload.logins.length > 0
          ? item.payload.logins
          : [createEmptyLoginRow()],
      )
      setExtraNotes(item.payload.notes ?? '')
      setNoteContent('')
    } else {
      setEntryKind('note')
      setNoteContent(item.payload.text)
      setLoginRows([createEmptyLoginRow()])
      setExtraNotes('')
    }
    setEditorOpen(true)
  }

  const handleSaveEntry = async (e: FormEvent) => {
    e.preventDefault()
    if (!user || !vaultKey || !noteTitle.trim()) return

    let payload: NotePayload
    if (entryKind === 'logins') {
      const cleanedRows = loginRows.filter(
        (r) => r.service.trim() || r.username.trim() || r.password.trim(),
      )
      if (cleanedRows.length === 0 && !extraNotes.trim()) {
        setError('Add at least one login row or extra note.')
        return
      }
      payload = {
        kind: 'logins',
        logins: cleanedRows.map((r) => ({
          id: r.id,
          service: r.service.trim(),
          username: r.username.trim(),
          password: r.password,
        })),
        notes: extraNotes.trim() || undefined,
        pinned: notePinned,
      }
    } else {
      if (!noteContent.trim()) {
        setError('Please enter note content.')
        return
      }
      payload = {
        kind: 'note',
        text: noteContent.trim(),
        pinned: notePinned,
      }
    }

    setSavingNote(true)
    setError(null)
    try {
      const encryptedContent = await encryptVaultPayload(payload, vaultKey)
      await saveVaultNote(user.id, {
        id: editingNoteId ?? undefined,
        folderId: noteFolderId || null,
        title: noteTitle,
        content: encryptedContent,
      })
      setEditorOpen(false)
      setEditingNoteId(null)
      setShowSavedPopup(true)
      await loadVaultData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save entry.')
    } finally {
      setSavingNote(false)
    }
  }

  const handleTogglePin = async (item: DecryptedVaultItem) => {
    if (!user || !vaultKey) return
    const nextPayload: NotePayload = {
      ...item.payload,
      pinned: !item.payload.pinned,
    }
    try {
      const encryptedContent = await encryptVaultPayload(nextPayload, vaultKey)
      await saveVaultNote(user.id, {
        id: item.note.id,
        folderId: item.note.folderId,
        title: item.note.title,
        content: encryptedContent,
      })
      await loadVaultData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update pin.')
    }
  }

  const handleConfirmDelete = async () => {
    if (!user || !pendingDelete) return
    setDeleting(true)
    setError(null)
    try {
      if (pendingDelete.type === 'folder') {
        await deleteNoteFolder(user.id, pendingDelete.id)
        if (activeFolderId === pendingDelete.id) setActiveFolderId('all')
        if (noteFolderId === pendingDelete.id) setNoteFolderId('')
      } else {
        await deleteVaultNote(user.id, pendingDelete.id)
        if (editingNoteId === pendingDelete.id) {
          setEditorOpen(false)
          setEditingNoteId(null)
        }
        if (viewingItem?.note.id === pendingDelete.id) {
          setViewingItem(null)
        }
      }
      setPendingDelete(null)
      await loadVaultData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete.')
    } finally {
      setDeleting(false)
    }
  }

  const handleCopyText = async (key: string, value: string) => {
    if (!value) return
    await navigator.clipboard.writeText(value)
    setCopiedKey(key)
    window.setTimeout(() => {
      setCopiedKey((curr) => (curr === key ? null : curr))
    }, 1800)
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
              src="/assets/sheru/sheru-vault-guard.png"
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
                value={secretInput}
                onChange={(e) => setSecretInput(e.target.value)}
                onFocus={() => setPasswordFocused(true)}
                onBlur={() => setPasswordFocused(false)}
                placeholder={existingHash ? 'Password' : 'Create password'}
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
                  placeholder="Confirm password"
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
                  ? 'Unlocking...'
                  : existingHash
                    ? 'Unlock'
                    : 'Set Password'}
              </Button>
            </form>
          </Card>
        </div>
      </div>
    )
  }

  if (loadingData) {
    return <LoadingScreen label="Decrypting vault..." />
  }

  const folderNameMap = new Map(folders.map((f) => [f.id, f.name]))
  const q = searchQuery.trim().toLowerCase()
  const pinnedCount = items.filter((item) => item.payload.pinned).length

  const filteredItems = items
    .filter((item) => {
      if (activeFolderId === 'pinned' && !item.payload.pinned) return false
      if (
        activeFolderId !== 'all' &&
        activeFolderId !== 'pinned' &&
        item.note.folderId !== activeFolderId
      ) {
        return false
      }
      if (!q) return true
      const folderLabel = item.note.folderId
        ? (folderNameMap.get(item.note.folderId) ?? '').toLowerCase()
        : ''
      if (
        item.note.title.toLowerCase().includes(q) ||
        folderLabel.includes(q)
      ) {
        return true
      }
      if (item.payload.kind === 'logins') {
        const loginMatch = item.payload.logins.some(
          (l) =>
            l.service.toLowerCase().includes(q) ||
            l.username.toLowerCase().includes(q),
        )
        const noteMatch = (item.payload.notes ?? '').toLowerCase().includes(q)
        return loginMatch || noteMatch
      }
      return item.payload.text.toLowerCase().includes(q)
    })
    .sort((a, b) => {
      const pinDiff = Number(Boolean(b.payload.pinned)) - Number(Boolean(a.payload.pinned))
      if (pinDiff !== 0) return pinDiff
      return b.note.updatedAt.localeCompare(a.note.updatedAt)
    })

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="animate-fade-up flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <img
            src="/assets/sheru/sheru-vault-unlock.png"
            alt="Sheru Bhai holding vault key"
            className="hidden h-11 w-11 shrink-0 select-none rounded-xl border border-indigo-200 bg-indigo-50 object-contain p-0.5 sm:block dark:border-indigo-500/30 dark:bg-indigo-950"
          />
          <h1 className="text-2xl font-semibold tracking-tight">Notes</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={() => openNewEditor('logins')}>
            <Plus className="h-4 w-4" />
            New Entry
          </Button>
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

      {/* Search Bar + Folder Pills */}
      <div className="animate-fade-up space-y-3">
        <form
          onSubmit={handleSearchSubmit}
          className="flex flex-wrap items-center gap-2"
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
              placeholder="Search..."
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <Button type="submit">
            <Search className="h-4 w-4" />
            Search
          </Button>
        </form>

        {/* Horizontal Folder Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveFolderId('all')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              activeFolderId === 'all'
                ? 'border-indigo-600 bg-indigo-600 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            All ({items.length})
          </button>

          {pinnedCount > 0 && (
            <button
              type="button"
              onClick={() => setActiveFolderId('pinned')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                activeFolderId === 'pinned'
                  ? 'border-amber-500 bg-amber-500 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              <Pin className="h-3 w-3" />
              Pinned ({pinnedCount})
            </button>
          )}

          {folders.map((folder) => {
            const count = items.filter(
              (item) => item.note.folderId === folder.id,
            ).length
            return (
              <div
                key={folder.id}
                className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                  activeFolderId === folder.id
                    ? 'border-indigo-600 bg-indigo-600 text-white'
                    : 'border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActiveFolderId(folder.id)}
                  className="inline-flex cursor-pointer items-center gap-1.5"
                >
                  <Folder className="h-3 w-3" />
                  {folder.name} ({count})
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPendingDelete({
                      type: 'folder',
                      id: folder.id,
                      label: folder.name,
                    })
                  }
                  aria-label={`Delete ${folder.name}`}
                  className="ml-1 cursor-pointer opacity-70 hover:opacity-100"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            )
          })}
        </div>
      </div>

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
              autoFocus
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="Folder name"
              className="min-w-[220px] flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
            />
            <Button type="submit" size="sm">
              <Plus className="h-4 w-4" />
              Create Folder
            </Button>
          </form>
        </Card>
      )}

      {/* 2-Column Vault Grid */}
      {filteredItems.length === 0 ? (
        <Card className="animate-fade-up py-12 text-center">
          <StickyNote className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-3 text-sm font-medium">No entries found</p>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredItems.map((item, idx) => {
            const { note, payload } = item
            const folderLabel = note.folderId
              ? folderNameMap.get(note.folderId)
              : null

            return (
              <Card
                key={note.id}
                style={{ animationDelay: `${idx * 35}ms` }}
                className={`animate-fade-up flex flex-col justify-between space-y-3 transition-all duration-150 hover:border-indigo-300 dark:hover:border-indigo-500 ${
                  payload.pinned ? 'border-amber-300 dark:border-amber-500/50' : ''
                }`}
              >
                <div className="space-y-2">
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold tracking-tight">
                        {note.title}
                      </h3>
                      {folderLabel && (
                        <Badge tone="indigo">
                          <Folder className="h-3 w-3" />
                          {folderLabel}
                        </Badge>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => void handleTogglePin(item)}
                        aria-label={payload.pinned ? 'Unpin' : 'Pin to top'}
                      >
                        <Pin
                          className={`h-3.5 w-3.5 ${
                            payload.pinned
                              ? 'fill-amber-500 text-amber-500'
                              : 'text-slate-400'
                          }`}
                        />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => openEditEditor(item)}
                        aria-label="Edit entry"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          setPendingDelete({
                            type: 'note',
                            id: note.id,
                            label: note.title,
                          })
                        }
                        aria-label="Delete entry"
                      >
                        <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                      </Button>
                    </div>
                  </div>

                  {/* 2-3 Line Preview */}
                  {payload.kind === 'logins' ? (
                    <div className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                      {payload.logins.slice(0, 2).map((row) => (
                        <p key={row.id} className="truncate">
                          <span className="font-medium text-slate-800 dark:text-slate-200">
                            {row.service || 'Login'}
                          </span>
                          {row.username ? ` — ${row.username}` : ''}
                        </p>
                      ))}
                      {payload.logins.length > 2 && (
                        <p className="text-[11px] text-slate-400">
                          +{payload.logins.length - 2} more
                        </p>
                      )}
                      {payload.logins.length === 0 && payload.notes && (
                        <p className="line-clamp-2 whitespace-pre-wrap">
                          {payload.notes}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="line-clamp-3 whitespace-pre-wrap text-sm text-slate-600 dark:text-slate-300">
                      {payload.text}
                    </p>
                  )}
                </div>

                <div className="flex justify-end pt-1">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setViewingItem(item)}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    View
                  </Button>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      {/* User-Friendly View Popup Overlay Window Card */}
      {viewingItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
          onClick={() => setViewingItem(null)}
        >
          <div
            className="animate-pop-in max-h-[88vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold tracking-tight">
                  {viewingItem.note.title}
                </h2>
                {viewingItem.note.folderId &&
                  folderNameMap.get(viewingItem.note.folderId) && (
                    <Badge tone="indigo">
                      <Folder className="h-3 w-3" />
                      {folderNameMap.get(viewingItem.note.folderId)}
                    </Badge>
                  )}
              </div>

              <button
                type="button"
                onClick={() => setViewingItem(null)}
                aria-label="Close"
                className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {viewingItem.payload.kind === 'logins' ? (
                <>
                  {viewingItem.payload.logins.map((row) => {
                    const rowPwdKey = `${viewingItem.note.id}:${row.id}:pwd`
                    const rowUserKey = `${viewingItem.note.id}:${row.id}:user`
                    const isRevealed = Boolean(revealedPasswords[rowPwdKey])
                    return (
                      <div
                        key={row.id}
                        className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950"
                      >
                        <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-400">
                          <KeyRound className="h-3.5 w-3.5" />
                          {row.service || 'Login'}
                        </div>

                        {row.username && (
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="truncate font-mono text-slate-700 dark:text-slate-300">
                              {row.username}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopyText(rowUserKey, row.username)
                              }
                              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-200 dark:text-slate-400 dark:hover:bg-slate-800"
                            >
                              {copiedKey === rowUserKey ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-500" />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" />
                                  Copy
                                </>
                              )}
                            </button>
                          </div>
                        )}

                        {row.password && (
                          <div className="mt-1.5 flex items-center justify-between gap-2 text-xs">
                            <span className="truncate font-mono text-slate-700 dark:text-slate-300">
                              {isRevealed ? row.password : '••••••••••••'}
                            </span>
                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  setRevealedPasswords((prev) => ({
                                    ...prev,
                                    [rowPwdKey]: !prev[rowPwdKey],
                                  }))
                                }
                                aria-label={
                                  isRevealed ? 'Hide password' : 'Show password'
                                }
                                className="cursor-pointer rounded p-1 text-slate-500 hover:bg-slate-200 dark:text-slate-400 dark:hover:bg-slate-800"
                              >
                                {isRevealed ? (
                                  <EyeOff className="h-3.5 w-3.5" />
                                ) : (
                                  <Eye className="h-3.5 w-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleCopyText(rowPwdKey, row.password)
                                }
                                className="inline-flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-200 dark:text-slate-400 dark:hover:bg-slate-800"
                              >
                                {copiedKey === rowPwdKey ? (
                                  <>
                                    <Check className="h-3 w-3 text-emerald-500" />
                                    Copied
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3 w-3" />
                                    Copy
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  })}

                  {viewingItem.payload.notes && (
                    <p className="whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                      {viewingItem.payload.notes}
                    </p>
                  )}
                </>
              ) : (
                <div className="space-y-3">
                  <div className="max-h-[50vh] overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950">
                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                      {viewingItem.payload.text}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      void handleCopyText(
                        `view:${viewingItem.note.id}`,
                        viewingItem.payload.kind === 'note'
                          ? viewingItem.payload.text
                          : '',
                      )
                    }
                  >
                    {copiedKey === `view:${viewingItem.note.id}` ? (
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
                </div>
              )}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
              <span className="text-[11px] text-slate-400">
                Updated {new Date(viewingItem.note.updatedAt).toLocaleString()}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    const target = viewingItem
                    setViewingItem(null)
                    openEditEditor(target)
                  }}
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit
                </Button>
                <Button size="sm" onClick={() => setViewingItem(null)}>
                  Close
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Spacious Modal Editor */}
      {editorOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4">
          <div className="animate-pop-in max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">
                {editingNoteId ? 'Edit Entry' : 'New Entry'}
              </h2>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                aria-label="Close editor"
                className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Type Switcher */}
            <div className="mt-4 inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-950">
              <button
                type="button"
                onClick={() => setEntryKind('logins')}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  entryKind === 'logins'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <KeyRound className="h-3.5 w-3.5" />
                Project Logins
              </button>
              <button
                type="button"
                onClick={() => setEntryKind('note')}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  entryKind === 'note'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <StickyNote className="h-3.5 w-3.5" />
                Quick Note
              </button>
            </div>

            <form onSubmit={handleSaveEntry} className="mt-4 space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium">Title *</label>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                    placeholder="Title"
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
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={notePinned}
                  onChange={(e) => setNotePinned(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                />
                <Pin className="h-3.5 w-3.5 text-amber-500" />
                Pin this entry to the top
              </label>

              {entryKind === 'logins' ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Login Credentials
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        setLoginRows((rows) => [...rows, createEmptyLoginRow()])
                      }
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Row
                    </Button>
                  </div>

                  <div className="space-y-2.5">
                    {loginRows.map((row) => {
                      const showPwd = Boolean(showEditorPasswords[row.id])
                      return (
                        <div
                          key={row.id}
                          className="grid gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-12 dark:border-slate-800 dark:bg-slate-950"
                        >
                          <div className="sm:col-span-3">
                            <input
                              type="text"
                              value={row.service}
                              onChange={(e) =>
                                setLoginRows((prev) =>
                                  prev.map((r) =>
                                    r.id === row.id
                                      ? { ...r, service: e.target.value }
                                      : r,
                                  ),
                                )
                              }
                              placeholder="Service"
                              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900"
                            />
                          </div>
                          <div className="sm:col-span-4">
                            <input
                              type="text"
                              value={row.username}
                              onChange={(e) =>
                                setLoginRows((prev) =>
                                  prev.map((r) =>
                                    r.id === row.id
                                      ? { ...r, username: e.target.value }
                                      : r,
                                  ),
                                )
                              }
                              placeholder="Username"
                              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900"
                            />
                          </div>
                          <div className="relative sm:col-span-4">
                            <input
                              type={showPwd ? 'text' : 'password'}
                              value={row.password}
                              onChange={(e) =>
                                setLoginRows((prev) =>
                                  prev.map((r) =>
                                    r.id === row.id
                                      ? { ...r, password: e.target.value }
                                      : r,
                                  ),
                                )
                              }
                              placeholder="Password"
                              className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-2.5 pr-8 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setShowEditorPasswords((prev) => ({
                                  ...prev,
                                  [row.id]: !prev[row.id],
                                }))
                              }
                              aria-label={
                                showPwd ? 'Hide password' : 'Show password'
                              }
                              className="absolute right-2 top-1.5 cursor-pointer text-slate-400 hover:text-slate-600"
                            >
                              {showPwd ? (
                                <EyeOff className="h-3.5 w-3.5" />
                              ) : (
                                <Eye className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                          <div className="flex items-center justify-end sm:col-span-1">
                            <button
                              type="button"
                              disabled={loginRows.length === 1}
                              onClick={() =>
                                setLoginRows((prev) =>
                                  prev.filter((r) => r.id !== row.id),
                                )
                              }
                              aria-label="Remove row"
                              className="cursor-pointer rounded p-1 text-slate-400 hover:text-rose-500 disabled:opacity-30"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>

                  <div>
                    <label className="block text-xs font-medium">Notes</label>
                    <textarea
                      rows={3}
                      value={extraNotes}
                      onChange={(e) => setExtraNotes(e.target.value)}
                      placeholder="Notes"
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium">Content *</label>
                  <textarea
                    rows={8}
                    required
                    value={noteContent}
                    onChange={(e) => setNoteContent(e.target.value)}
                    placeholder="Write note..."
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setEditorOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={savingNote}>
                  {savingNote ? 'Saving...' : 'Save'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Yes / No Modal */}
      {pendingDelete && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/75 p-4"
          onClick={() => !deleting && setPendingDelete(null)}
        >
          <div
            className="animate-pop-in w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-semibold tracking-tight">
              Delete &ldquo;{pendingDelete.label}&rdquo;?
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              {pendingDelete.type === 'folder'
                ? 'Are you sure? Notes inside will remain unfiled.'
                : 'Are you sure you want to delete this entry?'}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={deleting}
                onClick={() => setPendingDelete(null)}
              >
                No
              </Button>
              <Button
                type="button"
                size="sm"
                variant="danger"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
              >
                {deleting ? 'Deleting...' : 'Yes'}
              </Button>
            </div>
          </div>
        </div>
      )}

      <SheruPopup
        pose={showSavedPopup ? 'thinking' : null}
        onClose={() => setShowSavedPopup(false)}
      />
    </div>
  )
}
