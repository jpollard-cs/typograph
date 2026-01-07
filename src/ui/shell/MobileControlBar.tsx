import { motion, AnimatePresence } from 'framer-motion'
import { Plus, Trash2, Link, Group, Settings2, MoreHorizontal } from 'lucide-react'
import React, { useState } from 'react'

import { ResponsiveDropdownMenu } from '../ResponsiveDropdownMenu'

import type { GraphDocument } from '../../modules/diagram/domain/models/GraphDocument'

// Safe type access
type NodeTypes = NonNullable<GraphDocument['configuration']>['nodeTypes']

interface MobileControlBarProps {
  nodeTypes: NodeTypes
  onAddNode: (type: string) => void
  onDeleteSelected: () => void
  selectionCount: number
  panelMode: 'hidden' | 'half' | 'full'
  onPanelModeChange: (mode: 'hidden' | 'half' | 'full') => void
  linkMode: boolean
  onConnect: () => void
}

export function MobileControlBar({
  nodeTypes,
  onAddNode,
  onDeleteSelected,
  selectionCount,
  panelMode,
  onPanelModeChange,
  linkMode,
  onConnect,
}: MobileControlBarProps) {
  const [showNodeTypes, setShowNodeTypes] = useState(false)

  const safeNodeTypes = nodeTypes || []

  return (
    <div className="fixed bottom-0 inset-x-0 z-50 p-4 pb-safe pointer-events-none md:hidden">
      <div className="pointer-events-auto">
        {/* Node Types Menu */}
        <AnimatePresence>
          {showNodeTypes && (
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.95 }}
              className="absolute bottom-20 left-4 right-4 bg-white dark:bg-zinc-800 rounded-xl shadow-xl border border-zinc-200 dark:border-zinc-700 p-2 grid grid-cols-2 gap-2"
            >
              {safeNodeTypes.map((type) => (
                <button
                  key={type.type}
                  onClick={() => {
                    onAddNode(type.type)
                    setShowNodeTypes(false)
                  }}
                  className="px-4 py-3 text-sm font-medium bg-zinc-50 dark:bg-zinc-700/50 hover:bg-zinc-100 dark:hover:bg-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 border border-zinc-100 dark:border-zinc-600 transition-colors"
                >
                  {type.label || type.type}
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Main Bar */}
        <div className="flex items-center justify-between gap-3 bg-white/90 dark:bg-zinc-900/90 backdrop-blur-lg border border-zinc-200 dark:border-zinc-800 p-2 rounded-2xl shadow-lg shadow-zinc-200/50 dark:shadow-black/50">
          {/* Add Button */}
          <button
            onClick={() => setShowNodeTypes(!showNodeTypes)}
            className={`p-3 rounded-xl transition-all ${
              showNodeTypes
                ? 'bg-blue-500 text-white shadow-md shadow-blue-500/20'
                : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 hover:bg-zinc-200'
            }`}
          >
            <Plus
              size={24}
              className={showNodeTypes ? 'rotate-45 transition-transform' : 'transition-transform'}
            />
          </button>

          <div className="w-px h-8 bg-zinc-200 dark:bg-zinc-800" />

          {/* Context Actions */}
          <div className="flex items-center gap-1 flex-1 justify-center">
            <button
              onClick={onConnect}
              disabled={selectionCount === 0 && !linkMode}
              className={`p-3 rounded-xl transition-all ${
                linkMode
                  ? 'bg-blue-500 text-white'
                  : selectionCount > 0
                    ? 'text-zinc-900 dark:text-zinc-100'
                    : 'text-zinc-300 dark:text-zinc-600'
              }`}
            >
              <Link size={20} />
            </button>

            <button
              // Grouping not fully implemented on mobile yet
              disabled={selectionCount < 2}
              className={`p-3 rounded-xl transition-all ${
                selectionCount >= 2
                  ? 'text-zinc-900 dark:text-zinc-100'
                  : 'text-zinc-300 dark:text-zinc-600'
              }`}
            >
              <Group size={20} />
            </button>

            <button
              onClick={onDeleteSelected}
              disabled={selectionCount === 0}
              className={`p-3 rounded-xl transition-all ${
                selectionCount > 0
                  ? 'text-red-500 bg-red-50 dark:bg-red-900/10'
                  : 'text-zinc-300 dark:text-zinc-600'
              }`}
            >
              <Trash2 size={20} />
            </button>
          </div>

          <div className="w-px h-8 bg-zinc-200 dark:bg-zinc-800" />

          {/* Panel Toggle */}
          <button
            onClick={() => onPanelModeChange(panelMode === 'hidden' ? 'half' : 'hidden')}
            className={`p-3 rounded-xl transition-all ${
              panelMode !== 'hidden'
                ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100'
                : 'text-zinc-500 dark:text-zinc-400'
            }`}
          >
            <Settings2 size={20} />
          </button>

          <ResponsiveDropdownMenu
            trigger={
              <button className="p-3 text-zinc-500 dark:text-zinc-400">
                <MoreHorizontal size={20} />
              </button>
            }
            triggerLabel="More"
            sections={[
              {
                items: [
                  { label: 'Export JSON', onClick: () => {} }, // Todo: wire up
                  { label: 'Theme Settings', onClick: () => {} },
                  { label: 'Reset Layout', onClick: () => {} },
                ],
              },
            ]}
          />
        </div>
      </div>
    </div>
  )
}
