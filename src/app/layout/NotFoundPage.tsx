import { Link } from 'react-router'
import { PageHeader } from '@/components/ui/PageHeader'
import { EmptyState } from '@/components/ui/EmptyState'
import { Compass } from 'lucide-react'

export function NotFoundPage() {
  return (
    <>
      <PageHeader title="Not found" />
      <EmptyState icon={Compass} title="This page doesn't exist">
        <Link to="/" className="font-semibold text-brand">
          Go home
        </Link>
      </EmptyState>
    </>
  )
}
