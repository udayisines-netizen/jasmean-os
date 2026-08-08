import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { LoadingState } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Card, CardContent } from '@/components/ui/card'
import { financeService } from '@/services/finance.service'
import { formatCurrencyCents } from '@/lib/format'

const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December']

export function PreAccountingPage() {
  const now = new Date()
  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth() + 1)

  const { data: summary, isLoading } = useQuery({
    queryKey: ['pre-accounting', year, month],
    queryFn: () => financeService.getPreAccountingSummary(year, month),
  })

  const exportCsv = () => {
    const rows = [
      ['Metric', 'Amount'],
      ['Income', String((summary?.income_cents ?? 0) / 100)],
      ['Expenses', String((summary?.expense_cents ?? 0) / 100)],
      ['VAT collected (estimate)', String((summary?.collected_vat_cents ?? 0) / 100)],
      ['VAT deductible (estimate)', String((summary?.deductible_vat_cents ?? 0) / 100)],
      ['Net VAT (estimate)', String((summary?.net_vat_cents ?? 0) / 100)],
    ]
    const csv = rows.map((r) => r.join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `pre-accounting-${year}-${String(month).padStart(2, '0')}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pre-accounting"
        description="Estimated monthly summary for accountant handoff — not statutory accounting"
        actions={<Button variant="outline" onClick={exportCsv}><Download className="mr-1.5 h-4 w-4" /> Export CSV</Button>}
      />

      <div className="flex items-center gap-2">
        <Select value={String(month)} onValueChange={(v) => setMonth(Number(v))}>
          <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
          <SelectContent>{MONTHS.map((m, idx) => <SelectItem key={m} value={String(idx + 1)}>{m}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
          <SelectTrigger className="w-24"><SelectValue /></SelectTrigger>
          <SelectContent>
            {[now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map((y) => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <LoadingState label="Calculating summary..." />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <StatCard label="Income" value={formatCurrencyCents(summary?.income_cents ?? 0)} />
            <StatCard label="Expenses" value={formatCurrencyCents(summary?.expense_cents ?? 0)} />
            <StatCard label="Net VAT (estimate)" value={formatCurrencyCents(summary?.net_vat_cents ?? 0)} />
          </div>
          <Card className="border-border/60">
            <CardContent className="grid grid-cols-2 gap-4 p-5 sm:grid-cols-2">
              <div><p className="text-xs text-muted-foreground">VAT collected (estimate)</p><p className="text-lg font-semibold text-foreground">{formatCurrencyCents(summary?.collected_vat_cents ?? 0)}</p></div>
              <div><p className="text-xs text-muted-foreground">VAT deductible (estimate)</p><p className="text-lg font-semibold text-foreground">{formatCurrencyCents(summary?.deductible_vat_cents ?? 0)}</p></div>
            </CardContent>
          </Card>
          <p className="text-xs text-muted-foreground">
            These figures are estimates derived from invoice and expense tax lines for reconciliation and
            accountant handoff. They are not a certified general ledger, FEC export, or statutory tax filing.
          </p>
        </>
      )}
    </div>
  )
}
