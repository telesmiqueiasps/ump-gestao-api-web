import { useRef, useState, useEffect } from 'react'
import {
  X,
  List,
  ChevronRight,
  ListOrdered,
  Pilcrow,
  Save,
  Loader2,
} from 'lucide-react'

interface TextSectionModalProps {
  title: string
  subtitle?: string
  placeholder?: string
  initialValue: string
  readOnly?: boolean
  saving?: boolean
  showNumbered?: boolean
  onSave: (value: string) => void
  onClose: () => void
  extraFields?: React.ReactNode
}

export function TextSectionModal({
  title,
  subtitle,
  placeholder,
  initialValue,
  readOnly = false,
  saving = false,
  showNumbered = true,
  onSave,
  onClose,
  extraFields,
}: TextSectionModalProps) {
  const [value, setValue] = useState(initialValue)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)

  useEffect(() => {
    setValue(initialValue)
  }, [initialValue])

  const insertAtCursor = (buildPrefix: (before: string, full: string) => string) => {
    const ta = textareaRef.current
    if (!ta || readOnly) return
    const start = ta.selectionStart ?? value.length
    const end = ta.selectionEnd ?? value.length
    const before = value.slice(0, start)
    const after = value.slice(end)
    const prefix = buildPrefix(before, value)
    const next = before + prefix + after
    setValue(next)
    window.requestAnimationFrame(() => {
      ta.focus()
      const cursor = start + prefix.length
      ta.setSelectionRange(cursor, cursor)
    })
  }

  const handleInsertTopic = () => {
    insertAtCursor((before) => (before.length > 0 && !before.endsWith('\n') ? '\n• ' : '• '))
  }

  const handleInsertSubtopic = () => {
    insertAtCursor((before) => (before.length > 0 && !before.endsWith('\n') ? '\n  - ' : '  - '))
  }

  const handleInsertNumbered = () => {
    insertAtCursor((before, full) => {
      const numberedCount = full.split('\n').filter((l) => /^\d+\./.test(l.trim())).length
      const nextNum = numberedCount + 1
      return before.length > 0 && !before.endsWith('\n') ? `\n${nextNum}. ` : `${nextNum}. `
    })
  }

  const handleInsertParagraph = () => {
    insertAtCursor((before) => {
      if (before.length === 0) return ''
      if (before.endsWith('\n\n')) return ''
      if (before.endsWith('\n')) return '\n'
      return '\n\n'
    })
  }

  const lineCount = value ? value.split('\n').length : 0

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 backdrop-blur-[1px] sm:p-5"
      onClick={onClose}
    >
      <div
        className="flex h-[84vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold text-slate-900">{title}</h2>
            {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Extra fields (optional) */}
        {extraFields && (
          <div className="border-b border-slate-100 bg-slate-50/70 px-6 py-3.5">{extraFields}</div>
        )}

        {/* Formatting Toolbar */}
        {!readOnly && (
          <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-100 bg-slate-50 px-6 py-2.5">
            <button
              type="button"
              onClick={handleInsertParagraph}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
              title="Inserir novo parágrafo"
            >
              <Pilcrow className="h-3.5 w-3.5" />
              <span>Parágrafo</span>
            </button>
            <button
              type="button"
              onClick={handleInsertTopic}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
              title="Inserir tópico (• )"
            >
              <List className="h-3.5 w-3.5" />
              <span>Tópico</span>
            </button>
            <button
              type="button"
              onClick={handleInsertSubtopic}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
              title="Inserir sub-tópico (  - )"
            >
              <ChevronRight className="h-3.5 w-3.5" />
              <span>Sub-tópico</span>
            </button>
            {showNumbered && (
              <button
                type="button"
                onClick={handleInsertNumbered}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                title="Inserir item numerado (1., 2., ...)"
              >
                <ListOrdered className="h-3.5 w-3.5" />
                <span>Numerado</span>
              </button>
            )}
          </div>
        )}

        {/* Spacious Textarea */}
        <div className="flex flex-1 flex-col overflow-hidden p-5 sm:p-6">
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            disabled={readOnly}
            placeholder={placeholder || 'Digite o conteúdo desta seção...'}
            className="h-full w-full flex-1 resize-none rounded-xl border border-slate-200 bg-white p-4 text-[15px] leading-relaxed text-slate-800 outline-none focus:border-blue-500 disabled:bg-slate-50"
          />
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-6 py-3.5">
          <span className="text-xs text-slate-400">
            {value.length} caracteres • {lineCount} {lineCount === 1 ? 'linha' : 'linhas'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              {readOnly ? 'Fechar' : 'Cancelar'}
            </button>
            {!readOnly && (
              <button
                type="button"
                disabled={saving}
                onClick={() => onSave(value)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1a2a6c] px-4 py-2 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-60"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                <span>Salvar Seção</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
