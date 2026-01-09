'use client'

import { motion, AnimatePresence, PanInfo } from 'framer-motion'
import * as React from 'react'

export type SheetMode = 'hidden' | 'half' | 'full'

interface MobileBottomSheetProps {
  mode: SheetMode
  onModeChange: (mode: SheetMode) => void
  children?: React.ReactNode
  className?: string
}

function cn(...inputs: (string | boolean | undefined | null)[]) {
  return inputs.filter(Boolean).join(' ')
}

const CONTROL_BAR_HEIGHT = 80 // Approximate height of control bar + safe area
const TOP_MENU_HEIGHT = 48

export function MobileBottomSheet({
  mode,
  onModeChange,
  children,
  className,
}: MobileBottomSheetProps) {
  const containerRef = React.useRef<HTMLDivElement>(null)
  const [windowHeight, setWindowHeight] = React.useState(
    typeof window !== 'undefined' ? window.innerHeight : 800
  )

  React.useEffect(() => {
    const updateHeight = () => setWindowHeight(window.innerHeight)
    window.addEventListener('resize', updateHeight)
    return () => window.removeEventListener('resize', updateHeight)
  }, [])

  const getSheetHeight = (currentMode: SheetMode): number => {
    switch (currentMode) {
      case 'hidden':
        return 0
      case 'half':
        return (windowHeight - TOP_MENU_HEIGHT - CONTROL_BAR_HEIGHT) * 0.5
      case 'full':
        return windowHeight - TOP_MENU_HEIGHT - CONTROL_BAR_HEIGHT
      default:
        return 0
    }
  }

  const handleDrag = (_: unknown, _info: PanInfo) => {
    // Handle drag gestures on the drag handle
  }

  const handleDragEnd = (_: unknown, info: PanInfo) => {
    const velocity = info.velocity.y
    const offset = info.offset.y

    if (mode === 'hidden') {
      if (offset < -30 || velocity < -300) {
        onModeChange('half')
      }
    } else if (mode === 'half') {
      if (offset < -50 || velocity < -400) {
        onModeChange('full')
      } else if (offset > 50 || velocity > 400) {
        onModeChange('hidden')
      }
    } else if (mode === 'full') {
      if (offset > 50 || velocity > 400) {
        onModeChange('half')
      }
    }
  }

  const sheetHeight = getSheetHeight(mode)

  return (
    <>
      {/* Backdrop */}
      <AnimatePresence>
        {mode !== 'hidden' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.4 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 bg-black z-40"
            onClick={() => onModeChange('hidden')}
          />
        )}
      </AnimatePresence>

      {/* Sheet Container - Always at bottom */}
      <div
        style={{
          position: 'fixed',
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 9999,
          display: 'flex',
          flexDirection: 'column',
          pointerEvents: 'none',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        }}
      >
        {/* Sliding Panel Content */}
        <motion.div
          ref={containerRef}
          className={cn(
            'bg-white rounded-t-2xl shadow-2xl border-t border-neutral-200 overflow-hidden pointer-events-auto',
            className
          )}
          initial={{ height: 0 }}
          animate={{ height: sheetHeight }}
          transition={{
            type: 'spring',
            damping: 30,
            stiffness: 300,
          }}
          drag="y"
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={0.2}
          onDrag={handleDrag}
          onDragEnd={handleDragEnd}
        >
          {/* Drag Handle */}
          <div className="flex items-center justify-center py-3 cursor-grab active:cursor-grabbing shrink-0 bg-white sticky top-0 z-10">
            <div className="w-10 h-1 bg-neutral-300 rounded-full" />
          </div>

          {/* Content */}
          <div
            className="flex-1 overflow-y-auto overscroll-contain px-4"
            style={{ height: `calc(100% - 28px)` }}
          >
            {children}
          </div>
        </motion.div>

        {/* Fixed Control Bar - Always visible */}
        <div className="bg-white border-t border-neutral-200 pointer-events-auto shadow-lg">
          <div className="px-4 py-2">
            <div className="flex gap-1.5 bg-neutral-100 p-1 rounded-xl relative">
              {/* Animated background indicator */}
              <motion.div
                className="absolute bg-white rounded-lg shadow-sm"
                initial={false}
                animate={{
                  x:
                    mode === 'hidden'
                      ? 0
                      : mode === 'half'
                        ? 'calc(100% + 6px)'
                        : 'calc(200% + 12px)',
                  width: 'calc(33.333% - 4px)',
                }}
                transition={{
                  type: 'spring',
                  damping: 25,
                  stiffness: 300,
                }}
                style={{
                  height: 'calc(100% - 8px)',
                  top: '4px',
                  left: '4px',
                }}
              />
              <button
                onClick={() => onModeChange('hidden')}
                className={cn(
                  'flex-1 relative z-10 px-3 py-2 text-sm font-medium rounded-lg transition-colors duration-200 min-h-[44px]',
                  mode === 'hidden' ? 'text-neutral-900' : 'text-neutral-500 hover:text-neutral-700'
                )}
              >
                <span className="flex flex-col items-center gap-0.5">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M19 9l-7 7-7-7"
                    />
                  </svg>
                  <span className="text-xs">Hide</span>
                </span>
              </button>
              <button
                onClick={() => onModeChange('half')}
                className={cn(
                  'flex-1 relative z-10 px-3 py-2 text-sm font-medium rounded-lg transition-colors duration-200 min-h-[44px]',
                  mode === 'half' ? 'text-neutral-900' : 'text-neutral-500 hover:text-neutral-700'
                )}
              >
                <span className="flex flex-col items-center gap-0.5">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M4 12h16"
                    />
                  </svg>
                  <span className="text-xs">Half</span>
                </span>
              </button>
              <button
                onClick={() => onModeChange('full')}
                className={cn(
                  'flex-1 relative z-10 px-3 py-2 text-sm font-medium rounded-lg transition-colors duration-200 min-h-[44px]',
                  mode === 'full' ? 'text-neutral-900' : 'text-neutral-500 hover:text-neutral-700'
                )}
              >
                <span className="flex flex-col items-center gap-0.5">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M5 15l7-7 7 7"
                    />
                  </svg>
                  <span className="text-xs">Full</span>
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
