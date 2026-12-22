import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { ListChecks, ListOrdered, LoaderCircle, Search, SlidersHorizontal, X } from 'lucide-react'
import { PageHeader } from '@/components/ui/PageHeader'
import { EmptyState } from '@/components/ui/EmptyState'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { useAccountMap } from '@/features/accounts/api'
import { useCategories, useCategoryMap } from '@/features/categories/api'
import { useTransactions, type Transaction, type TransactionType } from '@/features/transactions/api'
import { TransactionList } from '@/features/transactions/TransactionList'
import { TransactionSheet, type TransactionSheetState } from '@/features/transactions/TransactionForm'
import { FilterSheet } from '@/features/transactions/FilterSheet'
import { BulkActions } from '@/features/transactions/BulkActions'
import { activeFilterCount, EMPTY_UI_FILTERS, toQueryFilters, type UiFilters } from '@/features/transactions/filters'

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

export function TransactionsPage() {
  const [params, setParams] = useSearchParams()
  const [filters, setFilters] = useState<UiFilters>(() => ({
    ...EMPTY_UI_FILTERS,
    accountId: params.get('account') ?? undefined,
    categoryId: params.get('category') ?? undefined,
    from: params.get('from') ?? undefined,
    to: params.get('to') ?? undefined,
  }))
  const [searchText, setSearchText] = useState('')
  const search = useDebounced(searchText, 300)
  const [filterOpen, setFilterOpen] = useState(false)
  const [sheet, setSheet] = useState<TransactionSheetState>(null)
  const [selectMode, setSelectMode] = useState(false)
  const [selected, setSelected] = useState<Map<string, Transaction>>(new Map())

  // "+" menu deep links: /transactions?new=1 or ?new=transfer
  useEffect(() => {
    const n = params.get('new')
    if (!n) return
    setSheet({ mode: 'new', type: (n === 'transfer' || n === 'income' ? n : 'expense') as TransactionType })
    const next = new URLSearchParams(params)
    next.delete('new')
    setParams(next, { replace: true })
  }, [params, setParams])

  const { data: categories = [] } = useCategories()
  const categoryMap = useCategoryMap()
  const accountMap = useAccountMap()
  const queryFilters = useMemo(() => toQueryFilters({ ...filters, search }, categories), [filters, search, categories])
  const query = useTransactions(queryFilters)
  const transactions = useMemo(() => query.data?.pages.flat() ?? [], [query.data])

  // Infinite scroll
  const sentinel = useRef<HTMLDivElement>(null)
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = query
  useEffect(() => {
    const el = sentinel.current
    if (!el || !hasNextPage) return
    const io = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting && !isFetchingNextPage) fetchNextPage()
    }, { rootMargin: '400px' })
    io.observe(el)
    return () => io.disconnect()
  }, [hasNextPage, isFetchingNextPage, fetchNextPage])

  function onPress(tx: Transaction) {
    if (!selectMode) return setSheet({ mode: 'edit', transaction: tx })
    setSelected((prev) => {
      const next = new Map(prev)
      if (next.has(tx.id)) next.delete(tx.id)
      else next.set(tx.id, tx)
      return next
    })
  }

  function exitSelect() {
    setSelectMode(false)
    setSelected(new Map())
  }

  const filterCount = activeFilterCount(filters)
  const filtering = filterCount > 0 || !!search

  return (
    <>
      <PageHeader
        title="Activity"
        action={
          transactions.length > 0 && (
            <Button variant="ghost" className="min-h-10 px-2" onClick={() => (selectMode ? exitSelect() : setSelectMode(true))}>
              {selectMode ? 'Done' : <><ListChecks className="size-5" aria-hidden /> Select</>}
            </Button>
          )
        }
      />

      <div className="sticky top-[env(safe-area-inset-top)] z-20 -mx-4 mb-3 flex gap-2 bg-bg/90 px-4 py-2 backdrop-blur">
        <label className="flex flex-1 items-center gap-2 rounded-xl border border-line bg-surface px-3">
          <Search className="size-5 text-muted" aria-hidden />
          <input
            type="search"
            placeholder="Search merchant, description, note"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            className="h-11 min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted"
            aria-label="Search transactions"
          />
        </label>
        <button
          type="button"
          onClick={() => setFilterOpen(true)}
          aria-label={`Filters${filterCount ? ` (${filterCount} active)` : ''}`}
          className={`relative flex size-11 items-center justify-center rounded-xl border ${
            filterCount ? 'border-brand bg-brand/15 text-brand' : 'border-line bg-surface text-muted'
          }`}
        >
          <SlidersHorizontal className="size-5" aria-hidden />
          {filterCount > 0 && (
            <span className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-brand text-[11px] font-bold text-white">
              {filterCount}
            </span>
          )}
        </button>
      </div>

      {filterCount > 0 && (
        <button
          type="button"
          onClick={() => setFilters({ ...EMPTY_UI_FILTERS })}
          className="mb-3 flex items-center gap-1 text-sm font-medium text-brand"
        >
          <X className="size-4" aria-hidden /> Clear filters
        </button>
      )}

      {query.error ? (
        <Alert tone="error">Couldn't load transactions: {query.error.message}</Alert>
      ) : query.isPending ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="h-16 animate-pulse rounded-2xl bg-surface" />
          ))}
        </div>
      ) : transactions.length === 0 ? (
        <EmptyState icon={ListOrdered} title={filtering ? 'No matching transactions' : 'No transactions yet'}>
          {filtering ? 'Try a different search or clear the filters.' : 'Tap + below to add your first one.'}
        </EmptyState>
      ) : (
        <>
          <TransactionList
            transactions={transactions}
            accounts={accountMap}
            categories={categoryMap}
            selectMode={selectMode}
            selected={new Set(selected.keys())}
            onPress={onPress}
          />
          <div ref={sentinel} className="flex justify-center py-6">
            {isFetchingNextPage && <LoaderCircle className="size-6 animate-spin text-muted" aria-label="Loading more" />}
          </div>
          {selectMode && <div className="h-20" />}
        </>
      )}

      {selectMode && <BulkActions selected={[...selected.values()]} onDone={exitSelect} />}
      <FilterSheet open={filterOpen} value={filters} onApply={setFilters} onClose={() => setFilterOpen(false)} />
      <TransactionSheet state={sheet} onClose={() => setSheet(null)} />
    </>
  )
}
