import { RouterProvider } from 'react-router'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { router } from '@/app/routes'
import { persistOptions, queryClient } from '@/lib/queryClient'
import { ThemeProvider } from '@/app/providers/ThemeProvider'
import { AuthProvider } from '@/features/auth/AuthProvider'
import { UpdatePrompt } from '@/components/UpdatePrompt'

export function App() {
  return (
    <ThemeProvider>
      <PersistQueryClientProvider client={queryClient} persistOptions={persistOptions}>
        <AuthProvider>
          <RouterProvider router={router} />
          <UpdatePrompt />
        </AuthProvider>
      </PersistQueryClientProvider>
    </ThemeProvider>
  )
}
