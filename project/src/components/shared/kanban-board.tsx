import { useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { formatCurrency } from '@/lib/format'

export interface KanbanColumn<T> {
  id: string
  title: string
  color?: string | null
  items: T[]
}

export interface KanbanBoardProps<T> {
  columns: KanbanColumn<T>[]
  getItemId: (item: T) => string
  renderItem: (item: T) => ReactNode
  onMove: (itemId: string, fromColumnId: string, toColumnId: string) => void
  renderColumnFooter?: (column: KanbanColumn<T>) => ReactNode
}

export function KanbanBoard<T>({
  columns,
  getItemId,
  renderItem,
  onMove,
  renderColumnFooter,
}: KanbanBoardProps<T>) {
  const [draggedId, setDraggedId] = useState<string | null>(null)
  const [dragOverColumn, setDragOverColumn] = useState<string | null>(null)

  const handleDragStart = (e: React.DragEvent, itemId: string, columnId: string) => {
    setDraggedId(itemId)
    e.dataTransfer.setData('text/plain', JSON.stringify({ itemId, fromColumnId: columnId }))
    e.dataTransfer.effectAllowed = 'move'
  }

  const handleDragOver = (e: React.DragEvent, columnId: string) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    setDragOverColumn(columnId)
  }

  const handleDrop = (e: React.DragEvent, toColumnId: string) => {
    e.preventDefault()
    setDragOverColumn(null)
    const data = e.dataTransfer.getData('text/plain')
    if (!data) return
    try {
      const { itemId, fromColumnId } = JSON.parse(data) as { itemId: string; fromColumnId: string }
      if (fromColumnId !== toColumnId) {
        onMove(itemId, fromColumnId, toColumnId)
      }
    } catch {
      // ignore
    }
    setDraggedId(null)
  }

  return (
    <div className="flex gap-3 overflow-x-auto pb-4">
      {columns.map((column) => (
        <div
          key={column.id}
          onDragOver={(e) => handleDragOver(e, column.id)}
          onDrop={(e) => handleDrop(e, column.id)}
          onDragLeave={() => setDragOverColumn(null)}
          className={cn(
            'flex w-72 shrink-0 flex-col rounded-xl border border-border bg-secondary/30 transition-colors',
            dragOverColumn === column.id && 'border-primary/50 bg-primary/5'
          )}
        >
          {/* Column header */}
          <div className="flex items-center justify-between px-3 py-2.5">
            <div className="flex items-center gap-2">
              {column.color && (
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: column.color }} />
              )}
              <span className="text-sm font-medium text-foreground">{column.title}</span>
              <span className="text-xs text-muted-foreground">{column.items.length}</span>
            </div>
          </div>

          {/* Items */}
          <div className="flex-1 space-y-2 overflow-y-auto scrollbar-thin px-2 pb-2 min-h-[100px]">
            {column.items.map((item) => {
              const id = getItemId(item)
              return (
                <div
                  key={id}
                  draggable
                  onDragStart={(e) => handleDragStart(e, id, column.id)}
                  onDragEnd={() => setDraggedId(null)}
                  className={cn(
                    'cursor-grab transition-opacity active:cursor-grabbing',
                    draggedId === id && 'opacity-40'
                  )}
                >
                  {renderItem(item)}
                </div>
              )
            })}
            {column.items.length === 0 && (
              <div className="flex h-20 items-center justify-center rounded-lg border border-dashed border-border/60 text-xs text-muted-foreground">
                Drop here
              </div>
            )}
          </div>

          {/* Footer */}
          {renderColumnFooter && (
            <div className="border-t border-border/60 px-3 py-2">
              {renderColumnFooter(column)}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
