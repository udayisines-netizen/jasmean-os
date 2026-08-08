import { useState, useEffect, useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { PageHeader } from '@/components/shared/page-header'
import { DataTable, type Column } from '@/components/shared/data-table'
import { StatusBadge } from '@/components/shared/status-badge'
import { LoadingState } from '@/components/shared/states'
import { FormDrawer } from '@/components/shared/form-drawer'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { financeService } from '@/services/finance.service'
import { companiesService } from '@/services/companies.service'
import { usePermissions } from '@/hooks/use-permissions'
import { useToast } from '@/hooks/use-toast'
import { formatCurrencyCents, formatDate } from '@/lib/format'
import type { Expense, ExpenseCategory, Company } from '@/types'

const CATEGORIES: ExpenseCategory[] = ['software', 'hosting', 'contractor', 'office', 'travel', 'marketing', 'other']

export function ExpensesPage() {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const { can } = usePermissions()
  const canManage = can('finance.manage')

  const [formOpen, setFormOpen] = useState(false)
  const [companies, setCompanies] = useState<Company[]>([])
  const [supplier, setSupplier] = useState('')
  const [category, setCategory] = useState<ExpenseCategory>('other')
  const [amount, setAmount] = useState('')
  const [tax, setTax] = useState('')
  const [description, setDescription] = useState('')
  const [companyId, setCompanyId] = useState<string>('')
  const [submitting, setSubmitting] = useState(false)

  const { data: expenses = [], isLoading } = useQuery({
    queryKey: ['expenses'],
    queryFn: () => financeService.listExpenses(),
  })

  useEffect(() => {
    if (formOpen) companiesService.list({}, 1, 100).then((r) => setCompanies(r.data))
  }, [formOpen])

  const reset = () => { setSupplier(''); setCategory('other'); setAmount(''); setTax(''); setDescription(''); setCompanyId('') }

  const handleCreate = async () => {
    const amountCents = Math.round(Number(amount) * 100)
    if (!amountCents || amountCents < 0) {
      toast({ title: 'Enter a valid amount', variant: 'destructive' })
      return
    }
    setSubmitting(true)
    try {
      await financeService.createExpense({
        supplier: supplier || null,
        category,
        description: description || null,
        amount_cents: amountCents,
        tax_cents: Math.round(Number(tax || 0) * 100),
        company_id: companyId || null,
      })
      toast({ title: 'Expense recorded' })
      queryClient.invalidateQueries({ queryKey: ['expenses'] })
      setFormOpen(false)
      reset()
    } catch {
      toast({ title: 'Failed to record expense', variant: 'destructive' })
    } finally {
      setSubmitting(false)
    }
  }

  const columns: Column<Expense>[] = useMemo(() => [
    { key: 'date', header: 'Date', render: (r) => <span className="text-muted-foreground">{formatDate(r.expense_date)}</span> },
    { key: 'supplier', header: 'Supplier', render: (r) => <span className="font-medium text-foreground">{r.supplier ?? '—'}</span> },
    { key: 'category', header: 'Category', render: (r) => <StatusBadge variant="muted">{r.category}</StatusBadge> },
    { key: 'company', header: 'Client / project', render: (r) => <span className="text-muted-foreground">{r.company?.name ?? '—'}</span> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge variant={r.status === 'reimbursed' ? 'success' : r.status === 'rejected' ? 'danger' : 'info'}>{r.status}</StatusBadge> },
    { key: 'total', header: 'Total', render: (r) => <span className="font-medium text-foreground">{formatCurrencyCents(r.total_cents, r.currency)}</span> },
  ], [])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Expenses"
        description="Track spend by category, client, and project"
        actions={canManage ? <Button onClick={() => setFormOpen(true)}><Plus className="mr-1.5 h-4 w-4" /> New expense</Button> : undefined}
      />

      {isLoading ? (
        <LoadingState label="Loading expenses..." />
      ) : (
        <DataTable columns={columns} data={expenses} rowKey={(r) => r.id} emptyTitle="No expenses yet" emptyDescription="Record your first expense." />
      )}

      <FormDrawer open={formOpen} onOpenChange={setFormOpen} title="New expense" onSubmit={handleCreate} submitting={submitting} submitLabel="Save">
        <div className="space-y-4">
          <div className="space-y-2"><Label>Supplier</Label><Input value={supplier} onChange={(e) => setSupplier(e.target.value)} /></div>
          <div className="space-y-2">
            <Label>Category</Label>
            <Select value={category} onValueChange={(v) => setCategory(v as ExpenseCategory)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-2"><Label>Description</Label><Input value={description} onChange={(e) => setDescription(e.target.value)} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2"><Label>Amount</Label><Input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
            <div className="space-y-2"><Label>Tax</Label><Input type="number" step="0.01" value={tax} onChange={(e) => setTax(e.target.value)} /></div>
          </div>
          <div className="space-y-2">
            <Label>Client (optional)</Label>
            <Select value={companyId} onValueChange={setCompanyId}>
              <SelectTrigger><SelectValue placeholder="No client" /></SelectTrigger>
              <SelectContent>{companies.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>
      </FormDrawer>
    </div>
  )
}
