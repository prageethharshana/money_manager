import { createBrowserRouter } from 'react-router'
import { AppShell } from '@/app/layout/AppShell'
import { NotFoundPage } from '@/app/layout/NotFoundPage'
import { GuestOnly, RequireAuth } from '@/features/auth/guards'
import { LoginPage } from '@/features/auth/LoginPage'
import { DashboardPage } from '@/features/dashboard/DashboardPage'

/** Pages other than Home and Login load on demand, keeping the first download small. */
const page = <K extends string>(load: () => Promise<Record<K, React.ComponentType>>, name: K) => ({
  lazy: async () => ({ Component: (await load())[name] }),
})

export const router = createBrowserRouter([
  {
    element: <GuestOnly />,
    children: [
      { path: 'login', element: <LoginPage /> },
      { path: 'signup', ...page(() => import('@/features/auth/SignUpPage'), 'SignUpPage') },
      { path: 'forgot-password', ...page(() => import('@/features/auth/ForgotPasswordPage'), 'ForgotPasswordPage') },
    ],
  },
  { path: 'reset-password', ...page(() => import('@/features/auth/ResetPasswordPage'), 'ResetPasswordPage') },
  {
    element: (
      <RequireAuth>
        <AppShell />
      </RequireAuth>
    ),
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'transactions', ...page(() => import('@/features/transactions/TransactionsPage'), 'TransactionsPage') },
      { path: 'budgets', ...page(() => import('@/features/budgets/BudgetsPage'), 'BudgetsPage') },
      { path: 'import', ...page(() => import('@/features/import/ImportPage'), 'ImportPage') },
      { path: 'settings', ...page(() => import('@/features/settings/SettingsPage'), 'SettingsPage') },
      { path: 'accounts', ...page(() => import('@/features/accounts/AccountsPage'), 'AccountsPage') },
      { path: 'categories', ...page(() => import('@/features/categories/CategoriesPage'), 'CategoriesPage') },
      { path: 'plan', ...page(() => import('@/features/plan/PlanHistoryPage'), 'PlanHistoryPage') },
      { path: 'investments', ...page(() => import('@/features/investments/InvestmentsPage'), 'InvestmentsPage') },
      { path: 'investments/:id', ...page(() => import('@/features/investments/InvestmentDetailPage'), 'InvestmentDetailPage') },
      { path: 'rules', ...page(() => import('@/features/rules/RulesPage'), 'RulesPage') },
      { path: 'recurring', ...page(() => import('@/features/recurring/RecurringPage'), 'RecurringPage') },
      { path: 'goals', ...page(() => import('@/features/goals/GoalsPage'), 'GoalsPage') },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
