import { motion, AnimatePresence } from 'framer-motion'
import { Plus, Trash2, Link, Group, X } from 'lucide-react'
import React, { useState } from 'react'

import type { GraphDocument } from '../../modules/diagram/domain/models/GraphDocument'

// Safe type access
type NodeTypes = NonNullable<GraphDocument['configuration']>['nodeTypes']

interface QuickActionsFabProps {
  nodeTypes: NodeTypes
  onAddNode: (type: string) => void
  onDeleteSelected: () => void
  selectionCount: number
  onConnect: () => void
  linkMode: boolean
  onLinkModeChange: (active: boolean) => void
  groupMode?: boolean
  onGroupModeChange?: (active: boolean) => void
  groupModeSelectionCount?: number
  onConfirmGroup?: () => void
}

export function QuickActionsFab({
  nodeTypes,
  onAddNode,
  onDeleteSelected,
  selectionCount,
  onConnect,
  linkMode,
  onLinkModeChange,
  groupMode = false,
  onGroupModeChange,
  groupModeSelectionCount = 0,
  onConfirmGroup,
}: QuickActionsFabProps) {
  const [isOpen, setIsOpen] = useState(false)
  const safeNodeTypes = nodeTypes || []

  // We only show this on Desktop (md+)
  // The MobileControlBar handles mobile
  // But we utilize tailwind utilities to hide/show

  return (
    <div className="absolute bottom-6 left-6 z-50 hidden md:flex flex-col gap-2 items-start pointer-events-none">
      <div className="pointer-events-auto flex flex-col gap-2">
        {/* Expanded Actions */}
        <AnimatePresence>
          {isOpen && (
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.9 }}
              className="flex flex-col gap-2 mb-2 origin-bottom-left"
            >
              {/* Node Types List */}
              <div className="bg-white dark:bg-zinc-800 rounded-xl shadow-xl border border-zinc-200 dark:border-zinc-700 p-2 min-w-[200px]">
                <div className="text-xs font-semibold text-zinc-400 px-2 py-1 uppercase tracking-wider mb-1">
                  Add Node
                </div>
                <div className="flex flex-col gap-1">
                  {safeNodeTypes.map((type) => (
                    <button
                      key={type.type}
                      onClick={() => {
                        onAddNode(type.type)
                        setIsOpen(false)
                      }}
                      className="flex items-center gap-2 px-3 py-2 text-sm text-left rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-700/50 transition-colors text-zinc-700 dark:text-zinc-200"
                    >
                      <div className="w-2 h-2 rounded-full bg-blue-500/50" />
                      {type.label || type.type}
                    </button>
                  ))}
                </div>
              </div>

              {/* Quick Tools */}
              <div className="fab-actions-list bg-white dark:bg-zinc-800 rounded-xl shadow-xl border border-zinc-200 dark:border-zinc-700 p-1 flex gap-1">
                <button
                  onClick={onConnect}
                  className="fab-action-item p-2 rounded-lg hover:bg-blue-50 text-zinc-600 hover:text-blue-600 transition-colors"
                  title="Connect Nodes (L)"
                >
                  <Link size={18} />
                </button>
                <button
                  onClick={() => {
                    onGroupModeChange?.(true)
                    setIsOpen(false)
                  }}
                  className="fab-action-item p-2 rounded-lg hover:bg-zinc-100 text-zinc-600 transition-colors"
                  title="Group Selection (G)"
                >
                  <Group size={18} />
                </button>
                <div className="w-px bg-zinc-200 dark:bg-zinc-700 my-1" />
                <button
                  onClick={onDeleteSelected}
                  className="fab-action-item p-2 rounded-lg hover:bg-red-50 text-zinc-600 hover:text-red-600 transition-colors"
                  title="Delete Selection (Del)"
                >
                  <Trash2 size={18} />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* FAB Trigger */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsOpen(!isOpen)}
            className={`
                fab-toggle
                h-14 w-14 rounded-full shadow-lg flex items-center justify-center transition-all duration-300
                ${
                  isOpen
                    ? 'bg-zinc-800 text-white rotate-90'
                    : 'bg-blue-600 hover:bg-blue-700 text-white'
                }
            `}
          >
            {isOpen ? <X size={24} /> : <Plus size={28} />}
          </button>

          {/* Context Sensitive FABs could appear here */}
          {linkMode && (
            <motion.div
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="bg-blue-500 text-white px-4 py-2 rounded-full shadow-lg text-sm font-medium flex items-center gap-2"
            >
              <Link size={16} />
              Link Mode Active
              <button
                onClick={() => onLinkModeChange(false)}
                className="ml-2 hover:bg-blue-600 rounded-full p-1"
              >
                <X size={14} />
              </button>
            </motion.div>
          )}

          {groupMode && (
            <motion.div
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="bg-purple-600 text-white px-4 py-2 rounded-full shadow-lg text-sm font-medium flex items-center gap-2"
            >
              <Group size={16} />
              {groupModeSelectionCount > 0 ? `${groupModeSelectionCount} Selected` : 'Select Nodes'}
              {groupModeSelectionCount >= 2 && onConfirmGroup && (
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    onConfirmGroup()
                  }}
                  className="group-mode-action-btn confirm ml-2 bg-white text-purple-600 px-3 py-1 rounded-full text-xs font-bold hover:bg-purple-50 shadow-sm"
                >
                  Create
                </button>
              )}
              <button
                onClick={() => onGroupModeChange?.(false)}
                className="ml-2 hover:bg-purple-700 rounded-full p-1"
              >
                <X size={14} />
              </button>
            </motion.div>
          )}
        </div>
      </div>
    </div>
  )
}
