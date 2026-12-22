import { QueryClient } from '@tanstack/react-query'
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister'
import { removeOldestQuery } from '@tanstack/react-query-persist-client'

const WEEK = 7 * 24 * 60 * 60 * 1000

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Keep data around long enough to be saved for offline use (must be >= the persist maxAge).
      gcTime: WEEK,
      retry: 1,
      refetchOnWindowFocus: true,
    },
  },
})

/**
 * Saves the query cache on this device so the app opens with your last data when offline.
 * It is cleared on sign-out (AuthProvider calls queryClient.clear()).
 */
export const persister = createSyncStoragePersister({
  storage: typeof window === 'undefined' ? undefined : window.localStorage,
  key: 'mm-query-cache',
  throttleTime: 2000,
  retry: removeOldestQuery,
})

export const persistOptions = {
  persister,
  maxAge: WEEK,
  buster: __APP_VERSION__,
}
