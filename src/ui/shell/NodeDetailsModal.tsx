import { motion } from 'framer-motion'
import { X, Maximize2, Minimize2 } from 'lucide-react'
import { useState } from 'react'

import { MermaidDiagram } from '../MermaidDiagram'

interface NodeDetailsModalProps {
  title: string
  content: string
  mermaidTheme?: string
  mermaidThemeVariables?: Record<string, string>
  onClose: () => void
}

export function NodeDetailsModal({
  title,
  content,
  mermaidTheme,
  mermaidThemeVariables,
  onClose,
}: NodeDetailsModalProps) {
  const [isMaximized, setIsMaximized] = useState(false)

  // Detect if content is mermaid
  const isMermaid =
    content.trim().startsWith('graph') ||
    content.trim().startsWith('flowchart') ||
    content.trim().startsWith('sequenceDiagram')

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/20 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        className={`bg-white dark:bg-zinc-900 rounded-2xl shadow-2xl overflow-hidden flex flex-col transition-all duration-300 ${
          isMaximized ? 'w-[95vw] h-[95vh]' : 'w-full max-w-2xl max-h-[80vh]'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-zinc-100 dark:border-zinc-800 bg-white/50 dark:bg-zinc-900/50 backdrop-blur-sm">
          <h3 className="font-semibold text-lg text-zinc-900 dark:text-zinc-100">{title}</h3>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setIsMaximized(!isMaximized)}
              className="p-2 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg text-zinc-500 transition-colors"
            >
              {isMaximized ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
            </button>
            <button
              onClick={onClose}
              className="p-2 hover:bg-red-50 hover:text-red-500 rounded-lg text-zinc-500 transition-colors"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {isMermaid ? (
            <div className="flex justify-center h-full">
              <MermaidDiagram
                code={content}
                theme={mermaidTheme as any}
                themeVariables={mermaidThemeVariables}
              />
            </div>
          ) : (
            <div className="prose dark:prose-invert max-w-none">
              {/* Simple markdown-ish rendering for now */}
              {content.split('\n').map((line, i) => (
                <p key={i}>{line}</p>
              ))}
            </div>
          )}
        </div>
      </motion.div>
    </div>
  )
}
