import { useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Plus, Trash2, CreditCard } from 'lucide-react'
import { PageHeader } from '@/components/shared/page-header'
import { StatusBadge } from '@/components/shared/status-badge'
import { LoadingState, ErrorState } from '@/components/shared/states'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { FormDrawer } from '@/components/shared/form-drawer'
import { financeService, type LineItemInput } from '@/services/finance.service'
import { usePermissions } from '@/hooks/use-permissions'
import { useToast } from '@/hooks/use-toast'
import { formatCurrencyCents, formatDate } from '@/lib/format'
import type { InvoiceStatus, PaymentMethod } from '@/types'

const STATUSES: InvoiceStatus[] = ['draft', 'sent', 'partially_paid', 'paid', 'overdue', 'cancelled', 'void']
const METHODS: PaymentMethod[] = ['bank_transfer', 'card', 'cash', 'check', 'other']

export function InvoiceDetailPage() {
  const { id } = useParams<{ id: string }>()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const { can } = usePermissions()
  const canManage = can('finance.manage')

  const [items, setItems] = useState<LineItemInput[] | null>(null)
  const [saving, setSaving] = useState(false)
  const [paymentOpen, setPaymentOpen] = useState(false)
  const [paymentAmount, setPaymentAmount] = useState('')
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('bank_transfer')
  const [paymentRef, setPaymentRef] = useState('')

  const { data: invoice, isLoading, isError } = useQuery({
    queryKey: ['invoice', id],
    queryFn: () => financeService.getInvoice(id!),
    enabled: !!id,
  })

  const { data: payments = [] } = useQuery({
    queryKey: ['invoice-payments', id],
    queryFn: () => financeService.listPayments(id!),
    enabled: !!id,
  })

  const editableItems = items ?? (invoice?.items ?? []).map((i) => ({ description: i.description, quantity: i.quantity, unit_price_cents: i.unit_price_cents, tax_rate: i.tax_rate }))

  if (isLoading) return <LoadingState label="Loading invoice..." />
  if (isError || !invoice) return <ErrorState message="Failed to load invoice" />

  const updateItem = (idx: number, patch: Partial<LineItemInput>) => {
    const next = [...editableItems]
    next[idx] = { ...next[idx], ...patch }
    setItems(next)
  }
  const addItem = () => setItems([...editableItems, { description: '', quantity: 1, unit_price_cents: 0, tax_rate: 0 }])
  const removeItem = (idx: number) => setItems(editableItems.filter((_, i) => i !== idx))

  const saveItems = async () => {
    setSaving(true)
    try {
      await financeService.setInvoiceItems(invoice.id, invoice.organization_id, editableItems.filter((i) => i.description.trim()))
      toast({ title: 'Line items saved' })
      setItems(null)
      queryClient.invalidateQueries({ queryKey: ['invoice', id] })
    } catch {
      toast({ title: 'Failed to save line items', variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  const changeStatus = async (status: InvoiceStatus) => {
    try {
      await financeService.updateInvoice(invoice.id, { status })
      queryClient.invalidateQueries({ queryKey: ['invoice', id] })
    } catch {
      toast({ title: 'Failed to update status', variant: 'destructive' })
    }
  }

  const recordPayment = async () => {
    const amount = Math.round(Number(paymentAmount) * 100)
    if (!amount || amount <= 0) {
      toast({ title: 'Enter a valid amount', variant: 'destructive' })
      return
    }
    try {
      await financeService.recordPayment({ invoice_id: invoice.id, amount_cents: amount, method: paymentMethod, reference: paymentRef || null })
      toast({ title: 'Payment recorded' })
      setPaymentOpen(false)
      setPaymentAmount('')
      setPaymentRef('')
      queryClient.invalidateQueries({ queryKey: ['invoice', id] })
      queryClient.invalidateQueries({ queryKey: ['invoice-payments', id] })
    } catch {
      toast({ title: 'Failed to record payment', variant: 'destructive' })
    }
  }

  return (
    <div className="space-y-6">
      <Link to="/finance/invoices" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Back to invoices
      </Link>

      <PageHeader
        title={invoice.invoice_number}
        description={`${invoice.company?.name ?? '—'} · issued ${formatDate(invoice.issue_date)}${invoice.due_date ? ` · due ${formatDate(invoice.due_date)}` : ''}`}
        actions={
          canManage ? (
            <div className="flex items-center gap-2">
              <Select value={invoice.status} onValueChange={(v) => changeStatus(v as InvoiceStatus)}>
                <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {STATUSES.map((s) => <SelectItem key={s} value={s}>{s.replace('_', ' ')}</SelectItem>)}
                </SelectContent>
              </Select>
              <Button onClick={() => setPaymentOpen(true)}><CreditCard className="mr-1.5 h-4 w-4" /> Record payment</Button>
            </div>
          ) : <StatusBadge>{invoice.status}</StatusBadge>
        }
      />

      <Card className="border-border/60">
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle className="text-sm">Line items</CardTitle>
          {canManage && <Button size="sm" variant="outline" onClick={addItem}><Plus className="mr-1 h-3.5 w-3.5" /> Add item</Button>}
        </CardHeader>
        <CardContent className="space-y-3">
          {editableItems.length === 0 && <p className="text-sm text-muted-foreground">No line items yet.</p>}
          {editableItems.map((item, idx) => (
            <div key={idx} className="grid grid-cols-12 items-center gap-2">
              <Input className="col-span-5" placeholder="Description" value={item.description} disabled={!canManage} onChange={(e) => updateItem(idx, { description: e.target.value })} />
              <Input className="col-span-2" type="number" placeholder="Qty" value={item.quantity} disabled={!canManage} onChange={(e) => updateItem(idx, { quantity: Number(e.target.value) })} />
              <Input className="col-span-2" type="number" placeholder="Unit price (cents)" value={item.unit_price_cents} disabled={!canManage} onChange={(e) => updateItem(idx, { unit_price_cents: Number(e.target.value) })} />
              <Input className="col-span-2" type="number" placeholder="Tax %" value={item.tax_rate} disabled={!canManage} onChange={(e) => updateItem(idx, { tax_rate: Number(e.target.value) })} />
              {canManage && (
                <Button variant="ghost" size="icon" className="col-span-1 h-8 w-8" onClick={() => removeItem(idx)}>
                  <Trash2 className="h-3.5 w-3.5 text-destructive" />
                </Button>
              )}
            </div>
          ))}
          {canManage && items !== null && (
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" size="sm" onClick={() => setItems(null)}>Discard</Button>
              <Button size="sm" onClick={saveItems} disabled={saving}>Save items</Button>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <Card className="border-border/60"><CardContent className="p-4"><p className="text-xs text-muted-foreground">Total</p><p className="text-lg font-semibold text-foreground">{formatCurrencyCents(invoice.total_cents, invoice.currency)}</p></CardContent></Card>
        <Card className="border-border/60"><CardContent className="p-4"><p className="text-xs text-muted-foreground">Paid</p><p className="text-lg font-semibold text-success">{formatCurrencyCents(invoice.amount_paid_cents, invoice.currency)}</p></CardContent></Card>
        <Card className="border-border/60"><CardContent className="p-4"><p className="text-xs text-muted-foreground">Remaining</p><p className="text-lg font-semibold text-foreground">{formatCurrencyCents(invoice.amount_remaining_cents, invoice.currency)}</p></CardContent></Card>
        <Card className="border-border/60"><CardContent className="p-4"><p className="text-xs text-muted-foreground">Tax</p><p className="text-lg font-semibold text-foreground">{formatCurrencyCents(invoice.tax_cents, invoice.currency)}</p></CardContent></Card>
      </div>

      <Card className="border-border/60">
        <CardHeader><CardTitle className="text-sm">Payments</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {payments.length === 0 && <p className="text-sm text-muted-foreground">No payments recorded yet.</p>}
          {payments.map((p) => (
            <div key={p.id} className="flex items-center justify-between text-sm border-b border-border/40 pb-2 last:border-0">
              <div>
                <p className="font-medium text-foreground">{formatCurrencyCents(p.amount_cents, invoice.currency)}</p>
                <p className="text-xs text-muted-foreground">{p.method.replace('_', ' ')} · {formatDate(p.payment_date)}{p.reference ? ` · ${p.reference}` : ''}</p>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <FormDrawer open={paymentOpen} onOpenChange={setPaymentOpen} title="Record payment" onSubmit={recordPayment} submitLabel="Record">
        <div className="space-y-4">
          <div className="space-y-2">
            <label className="text-sm text-muted-foreground">Amount ({invoice.currency})</label>
            <Input type="number" step="0.01" value={paymentAmount} onChange={(e) => setPaymentAmount(e.target.value)} placeholder="0.00" />
          </div>
          <div className="space-y-2">
            <label className="text-sm text-muted-foreground">Method</label>
            <Select value={paymentMethod} onValueChange={(v) => setPaymentMethod(v as PaymentMethod)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {METHODS.map((m) => <SelectItem key={m} value={m}>{m.replace('_', ' ')}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <label className="text-sm text-muted-foreground">Reference</label>
            <Input value={paymentRef} onChange={(e) => setPaymentRef(e.target.value)} placeholder="Optional reference" />
          </div>
        </div>
      </FormDrawer>
    </div>
  )
}
