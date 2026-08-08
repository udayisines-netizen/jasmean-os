import { useState, useRef, type KeyboardEvent } from 'react'
import { X, Plus } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import type { Tag } from '@/types'

export interface TagInputProps {
  tags: Tag[]
  allTags: Tag[]
  onAdd: (tag: Tag) => void
  onRemove: (tag: Tag) => void
  onCreate?: (name: string) => Promise<Tag>
  placeholder?: string
  className?: string
}

export function TagInput({ tags, allTags, onAdd, onRemove, onCreate, placeholder = 'Add tag...', className }: TagInputProps) {
  const [input, setInput] = useState('')
  const [showSuggestions, setShowSuggestions] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const available = allTags.filter(
    (t) => !tags.some((s) => s.id === t.id) && t.name.toLowerCase().includes(input.toLowerCase())
  )

  const handleKeyDown = async (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && input.trim()) {
      e.preventDefault()
      const existing = allTags.find((t) => t.name.toLowerCase() === input.trim().toLowerCase())
      if (existing) {
        onAdd(existing)
      } else if (onCreate) {
        const newTag = await onCreate(input.trim())
        onAdd(newTag)
      }
      setInput('')
      setShowSuggestions(false)
    } else if (e.key === 'Backspace' && input === '' && tags.length > 0) {
      onRemove(tags[tags.length - 1])
    }
  }

  return (
    <div className={cn('relative', className)}>
      <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-border bg-background px-2 py-1.5">
        {tags.map((tag) => (
          <Badge key={tag.id} variant="secondary" className="gap-1 text-xs">
            {tag.color && <span className="h-2 w-2 rounded-full" style={{ backgroundColor: tag.color }} />}
            {tag.name}
            <button
              onClick={() => onRemove(tag)}
              className="ml-0.5 rounded-full p-0.5 hover:bg-destructive/10 hover:text-destructive"
            >
              <X className="h-3 w-3" />
            </button>
          </Badge>
        ))}
        <input
          ref={inputRef}
          value={input}
          onChange={(e) => {
            setInput(e.target.value)
            setShowSuggestions(true)
          }}
          onKeyDown={handleKeyDown}
          onFocus={() => setShowSuggestions(true)}
          onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
          placeholder={tags.length === 0 ? placeholder : ''}
          className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          style={{ minWidth: '80px' }}
        />
      </div>

      {showSuggestions && input && available.length > 0 && (
        <div className="absolute z-50 mt-1 w-full rounded-lg border border-border bg-popover p-1 shadow-md">
          {available.slice(0, 5).map((tag) => (
            <button
              key={tag.id}
              onClick={() => {
                onAdd(tag)
                setInput('')
                setShowSuggestions(false)
              }}
              className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-secondary"
            >
              {tag.color && <span className="h-2 w-2 rounded-full" style={{ backgroundColor: tag.color }} />}
              {tag.name}
            </button>
          ))}
          {onCreate && !allTags.some((t) => t.name.toLowerCase() === input.trim().toLowerCase()) && (
            <button
              onClick={async () => {
                const newTag = await onCreate(input.trim())
                onAdd(newTag)
                setInput('')
                setShowSuggestions(false)
              }}
              className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-secondary"
            >
              <Plus className="h-3 w-3 text-muted-foreground" />
              Create "{input.trim()}"
            </button>
          )}
        </div>
      )}
    </div>
  )
}
