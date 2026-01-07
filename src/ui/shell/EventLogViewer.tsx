import { formatDistanceToNow } from 'date-fns'
import { motion, AnimatePresence } from 'framer-motion'
import { X, RotateCcw, Activity } from 'lucide-react'

import { getEventDescription } from './eventUtils'
import { GraphDomainEvent } from '../../modules/diagram/domain/events/GraphDomainEvent'

interface EventLogViewerProps {
  events: GraphDomainEvent[]
  currentIndex?: number
  onClose: () => void
  onRestore: (eventId: string) => void
}

export function EventLogViewer({ events, currentIndex, onClose, onRestore }: EventLogViewerProps) {
  // Reverse events to show newest first
  const displayEvents = [...events].reverse()

  return (
    <div className="fixed top-16 left-4 z-[5000] w-80 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border border-zinc-200 dark:border-zinc-800 rounded-lg shadow-xl flex flex-col max-h-[calc(100vh-120px)] overflow-hidden">
      <div className="flex items-center justify-between p-3 border-b border-zinc-200 dark:border-zinc-800">
        <div className="flex items-center gap-2">
          <Activity size={16} className="text-blue-500" />
          <h3 className="font-medium text-sm text-zinc-900 dark:text-zinc-100">Event Log</h3>
          <span className="text-xs text-zinc-500 dark:text-zinc-400">({events.length})</span>
        </div>
        <button
          onClick={onClose}
          className="p-1 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded text-zinc-500 transition-colors"
        >
          <X size={14} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-2 min-h-0">
        <AnimatePresence initial={false}>
          {displayEvents.map((event, idx) => {
            // Index in original array
            const originalIndex = events.length - 1 - idx
            const isActiveState = currentIndex !== undefined && originalIndex === currentIndex

            return (
              <motion.div
                key={event.id}
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, height: 0 }}
                className={`group p-2.5 rounded border transition-colors ${
                  isActiveState
                    ? 'bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800'
                    : 'bg-zinc-50 dark:bg-zinc-800/50 border-zinc-100 dark:border-zinc-800 hover:border-blue-200 dark:hover:border-blue-900'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="text-[10px] uppercase tracking-wider font-semibold text-zinc-400 dark:text-zinc-500">
                        {event.type}
                      </span>
                      <span className="text-[10px] text-zinc-400">
                        {formatDistanceToNow(new Date(event.timestamp), { addSuffix: true })}
                      </span>
                    </div>
                    {isActiveState && (
                      <span className="ml-2 px-1 rounded bg-blue-500 text-[8px] text-white font-bold uppercase">
                        Current
                      </span>
                    )}
                    <div className="text-xs text-zinc-600 dark:text-zinc-300 truncate font-mono">
                      {getEventDescription(event)}
                    </div>
                  </div>

                  <button
                    onClick={() => onRestore(event.id)}
                    className={`p-1 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded transition-all ${
                      isActiveState
                        ? 'text-blue-500 opacity-100'
                        : 'text-zinc-400 hover:text-blue-500 opacity-0 group-hover:opacity-100'
                    }`}
                    title="Restore state to this event"
                  >
                    <RotateCcw size={12} />
                  </button>
                </div>
              </motion.div>
            )
          })}
        </AnimatePresence>

        {events.length === 0 && (
          <div className="text-center py-8 text-zinc-400 text-xs">No events recorded yet</div>
        )}
      </div>
    </div>
  )
}
