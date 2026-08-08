import { useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Plus, Trash2, FileText } from 'lucide-react'
import { PageHeader } from '@/components/shared/page-header'
import { StatusBadge } from '@/components/shared/status-badge'
import { LoadingState, ErrorState } from '@/components/shared/states'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { financeService, type LineItemInput } from '@/services/finance.service'
import { usePermissions } from '@/hooks/use-permissions'
import { useToast } from '@/hooks/use-toast'
import { formatCurrencyCents, formatDate } from '@/lib/format'
import type { QuoteStatus } from '@/types'

const STATUSES: QuoteStatus[] = ['draft', 'sent', 'accepted', 'rejected', 'expired', 'cancelled']

export function QuoteDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const { can } = usePermissions()
  const canManage = can('finance.manage')

  const [items, setItems] = useState<LineItemInput[] | null>(null)
  const [saving, setSaving] = useState(false)

  const { data: quote, isLoading, isError } = useQuery({
    queryKey: ['quote', id],
    queryFn: () => financeService.getQuote(id!),
    enabled: !!id,
  })

  const editableItems = items ?? (quote?.items ?? []).map((i) => ({ description: i.description, quantity: i.quantity, unit_price_cents: i.unit_price_cents, tax_rate: i.tax_rate }))

  if (isLoading) return <LoadingState label="Loading quote..." />
  if (isError || !quote) return <ErrorState message="Failed to load quote" />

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
      await financeService.setQuoteItems(quote.id, quote.organization_id, editableItems.filter((i) => i.description.trim()))
      toast({ title: 'Line items saved' })
      setItems(null)
      queryClient.invalidateQueries({ queryKey: ['quote', id] })
    } catch {
      toast({ title: 'Failed to save line items', variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  const changeStatus = async (status: QuoteStatus) => {
    try {
      await financeService.updateQuote(quote.id, { status })
      toast({ title: 'Status updated' })
      queryClient.invalidateQueries({ queryKey: ['quote', id] })
    } catch {
      toast({ title: 'Failed to update status', variant: 'destructive' })
    }
  }

  const convertToInvoice = async () => {
    try {
      const invoiceId = await financeService.convertQuoteToInvoice(quote.id)
      toast({ title: 'Invoice created from quote' })
      navigate(`/finance/invoices/${invoiceId}`)
    } catch {
      toast({ title: 'Failed to convert quote', variant: 'destructive' })
    }
  }

  return (
    <div className="space-y-6">
      <Link to="/finance/quotes" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Back to quotes
      </Link>

      <PageHeader
        title={quote.quote_number}
        description={`${quote.company?.name ?? '—'} · issued ${formatDate(quote.issue_date)}`}
        actions={
          canManage ? (
            <div className="flex items-center gap-2">
              <Select value={quote.status} onValueChange={(v) => changeStatus(v as QuoteStatus)}>
                <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
              {quote.status === 'accepted' && (
                <Button onClick={convertToInvoice}><FileText className="mr-1.5 h-4 w-4" /> Convert to invoice</Button>
              )}
            </div>
          ) : <StatusBadge>{quote.status}</StatusBadge>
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

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="border-border/60"><CardContent className="p-4"><p className="text-xs text-muted-foreground">Subtotal</p><p className="text-lg font-semibold text-foreground">{formatCurrencyCents(quote.subtotal_cents, quote.currency)}</p></CardContent></Card>
        <Card className="border-border/60"><CardContent className="p-4"><p className="text-xs text-muted-foreground">Tax</p><p className="text-lg font-semibold text-foreground">{formatCurrencyCents(quote.tax_cents, quote.currency)}</p></CardContent></Card>
        <Card className="border-border/60"><CardContent className="p-4"><p className="text-xs text-muted-foreground">Total</p><p className="text-lg font-semibold text-foreground">{formatCurrencyCents(quote.total_cents, quote.currency)}</p></CardContent></Card>
      </div>

      <Card className="border-border/60">
        <CardHeader><CardTitle className="text-sm">Notes & terms</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <Textarea placeholder="Notes" defaultValue={quote.notes ?? ''} disabled={!canManage} onBlur={(e) => financeService.updateQuote(quote.id, { notes: e.target.value })} />
          <Textarea placeholder="Terms" defaultValue={quote.terms ?? ''} disabled={!canManage} onBlur={(e) => financeService.updateQuote(quote.id, { terms: e.target.value })} />
        </CardContent>
      </Card>
    </div>
  )
}
