import { useState, type ReactNode } from 'react'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Checkbox } from '@/components/ui/checkbox'
import { Skeleton } from '@/components/ui/skeleton'
import { Button } from '@/components/ui/button'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { EmptyState } from '@/components/shared/empty-state'
import { cn } from '@/lib/utils'

export interface Column<T> {
  key: string
  header: string
  render: (row: T) => ReactNode
  className?: string
  width?: string
}

export interface DataTableProps<T> {
  columns: Column<T>[]
  data: T[]
  loading?: boolean
  rowKey: (row: T) => string
  onRowClick?: (row: T) => void
  selectedIds?: Set<string>
  onSelectionChange?: (ids: Set<string>) => void
  page?: number
  pageSize?: number
  total?: number
  onPageChange?: (page: number) => void
  emptyTitle?: string
  emptyDescription?: string
  emptyIcon?: typeof EmptyState extends never ? never : React.ComponentType<{ className?: string }>
}

export function DataTable<T>({
  columns,
  data,
  loading,
  rowKey,
  onRowClick,
  selectedIds,
  onSelectionChange,
  page = 1,
  pageSize = 20,
  total = 0,
  onPageChange,
  emptyTitle = 'No data',
  emptyDescription,
}: DataTableProps<T>) {
  const [internalPage, setInternalPage] = useState(1)
  const currentPage = page || internalPage
  const totalPages = Math.ceil(total / pageSize) || 1

  const allSelected = data.length > 0 && selectedIds && data.every((row) => selectedIds.has(rowKey(row)))
  const someSelected = selectedIds && data.some((row) => selectedIds.has(rowKey(row)))

  const toggleAll = () => {
    if (!onSelectionChange || !selectedIds) return
    const next = new Set(selectedIds)
    if (allSelected) {
      data.forEach((row) => next.delete(rowKey(row)))
    } else {
      data.forEach((row) => next.add(rowKey(row)))
    }
    onSelectionChange(next)
  }

  const toggleRow = (id: string) => {
    if (!onSelectionChange || !selectedIds) return
    const next = new Set(selectedIds)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    onSelectionChange(next)
  }

  const handlePageChange = (p: number) => {
    const newPage = Math.max(1, Math.min(totalPages, p))
    if (onPageChange) onPageChange(newPage)
    else setInternalPage(newPage)
  }

  if (loading) {
    return (
      <div className="space-y-2">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-12 w-full" />
        ))}
      </div>
    )
  }

  if (data.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />
  }

  return (
    <div className="space-y-3">
      <div className="rounded-lg border border-border">
        <Table>
          <TableHeader>
            <TableRow>
              {onSelectionChange && (
                <TableHead className="w-10 pl-4">
                  <Checkbox
                    checked={allSelected ? true : someSelected ? 'indeterminate' : false}
                    onCheckedChange={toggleAll}
                  />
                </TableHead>
              )}
              {columns.map((col) => (
                <TableHead key={col.key} className={cn(col.className)} style={col.width ? { width: col.width } : undefined}>
                  {col.header}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((row) => {
              const id = rowKey(row)
              const isSelected = selectedIds?.has(id)
              return (
                <TableRow
                  key={id}
                  className={cn(
                    onRowClick && 'cursor-pointer',
                    isSelected && 'bg-secondary/40'
                  )}
                  onClick={() => onRowClick?.(row)}
                >
                  {onSelectionChange && (
                    <TableCell className="pl-4" onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        checked={isSelected ?? false}
                        onCheckedChange={() => toggleRow(id)}
                      />
                    </TableCell>
                  )}
                  {columns.map((col) => (
                    <TableCell key={col.key} className={cn(col.className)}>
                      {col.render(row)}
                    </TableCell>
                  ))}
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>

      {total > pageSize && (
        <div className="flex items-center justify-between px-1">
          <p className="text-sm text-muted-foreground">
            Showing {((currentPage - 1) * pageSize) + 1}–{Math.min(currentPage * pageSize, total)} of {total}
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage <= 1}
              onClick={() => handlePageChange(currentPage - 1)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="text-sm text-muted-foreground">{currentPage} / {totalPages}</span>
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage >= totalPages}
              onClick={() => handlePageChange(currentPage + 1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
