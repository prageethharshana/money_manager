import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { CircleAlert, CircleCheck, ImagePlus, LoaderCircle, ScanText, X } from 'lucide-react'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { Alert } from '@/components/ui/Alert'
import { EmptyState } from '@/components/ui/EmptyState'
import { useUser } from '@/features/auth/useAuth'
import { useAccounts } from '@/features/accounts/api'
import { useCategories } from '@/features/categories/api'
import {
  findDuplicates,
  ImportError,
  uploadAndParse,
  useSaveImport,
  type ParsedTransaction,
  type ReviewRow,
} from '@/features/import/api'
import { ReviewCard } from '@/features/import/ReviewCard'

const STORAGE_KEY = 'mm-import-review'
const LAST_ACCOUNT_KEY = 'mm-last-account'
const MAX_FILES = 10

interface FileJob {
  key: string
  name: string
  preview: string
  status: 'waiting' | 'working' | 'done' | 'error'
  message?: string
  count?: number
}

function loadSaved(): ReviewRow[] {
  try {
    return JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '[]')
  } catch {
    return []
  }
}

export function ImportPage() {
  const user = useUser()
  const navigate = useNavigate()
  const { data: accounts = [] } = useAccounts()
  const { data: categories = [] } = useCategories()
  const save = useSaveImport()
  const fileInput = useRef<HTMLInputElement>(null)

  const [jobs, setJobs] = useState<FileJob[]>([])
  const [rows, setRows] = useState<ReviewRow[]>(loadSaved)
  const [busy, setBusy] = useState(false)
  const activeAccounts = useMemo(() => accounts.filter((a) => !a.archived), [accounts])

  // Keep the review list if the user switches tabs or the app is backgrounded.
  useEffect(() => {
    if (rows.length) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(rows))
    else sessionStorage.removeItem(STORAGE_KEY)
  }, [rows])

  useEffect(() => () => jobs.forEach((j) => URL.revokeObjectURL(j.preview)), [jobs])

  const defaultAccountFor = useCallback(
    (currency: string | null) => {
      const last = localStorage.getItem(LAST_ACCOUNT_KEY)
      const pool = currency ? activeAccounts.filter((a) => a.currency === currency) : []
      const candidates = pool.length ? pool : activeAccounts
      return candidates.find((a) => a.id === last)?.id ?? candidates[0]?.id ?? ''
    },
    [activeAccounts],
  )

  async function processFiles(files: File[]) {
    const list = files.slice(0, MAX_FILES)
    const newJobs: FileJob[] = list.map((f, i) => ({
      key: `${Date.now()}-${i}`,
      name: f.name,
      preview: URL.createObjectURL(f),
      status: 'waiting',
    }))
    setJobs(newJobs)
    setBusy(true)

    const collected: ReviewRow[] = []
    for (let i = 0; i < list.length; i++) {
      const key = newJobs[i].key
      const update = (patch: Partial<FileJob>) => setJobs((js) => js.map((j) => (j.key === key ? { ...j, ...patch } : j)))
      update({ status: 'working' })
      try {
        const { batchId, rows: parsed } = await uploadAndParse(list[i], user.id)
        collected.push(
          ...parsed.map((p: ParsedTransaction) => ({
            ...p,
            batch_id: batchId,
            selected: true,
            account_id: defaultAccountFor(p.currency),
            suggested_category_id: p.category_id,
            remember: false,
            duplicate_of: null,
          })),
        )
        update({ status: 'done', count: parsed.length })
      } catch (e) {
        const message = e instanceof ImportError || e instanceof Error ? e.message : 'Something went wrong.'
        update({ status: 'error', message })
        if (e instanceof ImportError && e.code === 'rate_limited') {
          // No point trying the remaining images right now.
          setJobs((js) => js.map((j) => (j.status === 'waiting' ? { ...j, status: 'error', message: 'Skipped (limit reached)' } : j)))
          break
        }
      }
    }

    try {
      const withDupes = await findDuplicates([...rows, ...collected])
      setRows(withDupes)
    } catch {
      setRows((r) => [...r, ...collected])
    }
    setBusy(false)
  }

  const onChange = useCallback((id: string, patch: Partial<ReviewRow>) => {
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)))
  }, [])

  const selected = rows.filter((r) => r.selected)
  const invalid = selected.filter((r) => !r.account_id || !(Number(r.amount) > 0) || !r.date)

  function onSave() {
    if (invalid.length) return
    save.mutate(rows, {
      onSuccess: () => {
        setRows([])
        setJobs([])
        navigate('/transactions')
      },
    })
  }

  function discard() {
    if (!confirm('Discard these extracted transactions? Nothing has been saved.')) return
    setRows([])
    setJobs([])
  }

  const allSelected = rows.length > 0 && rows.every((r) => r.selected)

  return (
    <>
      <PageHeader
        title={rows.length ? 'Review' : 'Import'}
        subtitle={rows.length ? `${rows.length} transactions found — nothing is saved yet` : 'From screenshot or photo'}
        action={
          rows.length > 0 && (
            <Button variant="ghost" className="min-h-10 px-2" onClick={discard}>
              <X className="size-4" aria-hidden /> Discard
            </Button>
          )
        }
      />

      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          const files = Array.from(e.target.files ?? [])
          e.target.value = ''
          if (files.length) processFiles(files)
        }}
      />

      {jobs.length > 0 && (
        <ul className="mb-4 flex flex-col gap-2" aria-live="polite">
          {jobs.map((j) => (
            <li key={j.key} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-2">
              <img src={j.preview} alt="" className="size-12 rounded-lg object-cover" />
              <span className="min-w-0 flex-1 text-sm">
                <span className="block truncate font-medium">{j.name || 'Image'}</span>
                <span className="block text-muted">
                  {j.status === 'waiting' && 'Waiting…'}
                  {j.status === 'working' && 'Reading with AI…'}
                  {j.status === 'done' && `${j.count} transaction${j.count === 1 ? '' : 's'} found`}
                  {j.status === 'error' && j.message}
                </span>
              </span>
              {j.status === 'working' && <LoaderCircle className="size-5 animate-spin text-brand" aria-hidden />}
              {j.status === 'done' && <CircleCheck className="size-5 text-good" aria-hidden />}
              {j.status === 'error' && <CircleAlert className="size-5 text-bad" aria-hidden />}
            </li>
          ))}
        </ul>
      )}

      {rows.length === 0 ? (
        !busy && (
          <div className="flex flex-col gap-4">
            <EmptyState icon={ScanText} title="Import from a screenshot">
              Bank statement, SMS alert or receipt. You'll review every transaction before anything is saved.
            </EmptyState>
            <Button block onClick={() => fileInput.current?.click()} disabled={activeAccounts.length === 0}>
              <ImagePlus className="size-5" aria-hidden /> Choose or take photos
            </Button>
            <p className="text-center text-xs text-muted">Up to {MAX_FILES} images at a time. Images are stored privately in your account and deleted after 30 days.</p>
          </div>
        )
      ) : (
        <>
          <div className="mb-3 flex items-center justify-between px-1 text-sm">
            <button type="button" className="font-semibold text-brand" onClick={() => setRows((rs) => rs.map((r) => ({ ...r, selected: !allSelected })))}>
              {allSelected ? 'Untick all' : 'Tick all'}
            </button>
            <button type="button" className="font-semibold text-brand disabled:opacity-40" disabled={busy} onClick={() => fileInput.current?.click()}>
              + Add more images
            </button>
          </div>

          <ul className="flex flex-col gap-3 pb-24">
            {rows.map((r) => (
              <ReviewCard key={r.id} row={r} categories={categories} accounts={activeAccounts} onChange={onChange} />
            ))}
          </ul>

          <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-40 px-4 pb-3">
            <div className="mx-auto max-w-lg rounded-2xl border border-line bg-surface p-2 shadow-xl">
              {save.error && (
                <div className="mb-2">
                  <Alert tone="error">{save.error.message}</Alert>
                </div>
              )}
              {invalid.length > 0 && <p className="mb-2 px-1 text-xs text-bad">{invalid.length} ticked row(s) need an amount, date and account.</p>}
              <Button block loading={save.isPending} disabled={busy || selected.length === 0 || invalid.length > 0} onClick={onSave}>
                Save selected ({selected.length})
              </Button>
            </div>
          </div>
        </>
      )}

      {activeAccounts.length === 0 && rows.length === 0 && (
        <Alert tone="info">Add an account first (Settings → Accounts).</Alert>
      )}
    </>
  )
}
