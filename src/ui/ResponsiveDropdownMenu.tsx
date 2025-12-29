import React, { useState, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { X, ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface MenuItem {
  label: string
  icon?: React.ReactNode
  onClick?: () => void
  shortcut?: string
  disabled?: boolean
  checked?: boolean
}

export interface MenuSection {
  title?: string
  items: MenuItem[]
}

interface ResponsiveDropdownMenuProps {
  trigger: React.ReactNode
  triggerLabel: string
  sections: MenuSection[]
  className?: string
  align?: 'left' | 'right'
}

export function ResponsiveDropdownMenu({
  trigger,
  triggerLabel,
  sections,
  className = '',
  align = 'left',
}: ResponsiveDropdownMenuProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [isMobile, setIsMobile] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768)
    }
    
    checkMobile()
    window.addEventListener('resize', checkMobile)
    
    return () => window.removeEventListener('resize', checkMobile)
  }, [])

  useEffect(() => {
    if (isOpen && isMobile) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = ''
    }
    
    return () => {
      document.body.style.overflow = ''
    }
  }, [isOpen, isMobile])

  // Click outside handler for desktop
  useEffect(() => {
    if (!isMobile && isOpen) {
      const handleClickOutside = (e: MouseEvent) => {
        if (
          menuRef.current && 
          !menuRef.current.contains(e.target as Node) &&
          triggerRef.current &&
          !triggerRef.current.contains(e.target as Node)
        ) {
          setIsOpen(false)
        }
      }
      document.addEventListener('mousedown', handleClickOutside)
      return () => document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [isMobile, isOpen])

  const handleItemClick = (item: MenuItem) => {
    if (item.disabled) return
    if (item.onClick) {
      item.onClick()
    }
    setIsOpen(false)
  }

  const renderMenuContent = () => (
    <div className={isMobile ? 'space-y-1' : 'space-y-0.5'}>
      {sections.map((section, sectionIndex) => (
        <div key={sectionIndex}>
          {section.title && (
            <div className={cn(
              "px-3 py-1.5 text-xs font-semibold text-neutral-500 uppercase tracking-wider",
              isMobile && "text-sm px-4 py-2"
            )}>
              {section.title}
            </div>
          )}
          <div className={isMobile ? 'space-y-0.5' : ''}>
            {section.items.map((item, itemIndex) => (
              <button
                key={itemIndex}
                onClick={() => handleItemClick(item)}
                disabled={item.disabled}
                className={cn(
                  "w-full flex items-center gap-3 text-left transition-colors",
                  isMobile
                    ? "px-4 py-3.5 min-h-[44px] text-base hover:bg-neutral-100 active:bg-neutral-200"
                    : "px-3 py-2 text-sm hover:bg-neutral-100 rounded-md",
                  item.disabled && "opacity-50 cursor-not-allowed",
                  "text-neutral-900"
                )}
              >
                {item.icon && (
                  <span className="text-neutral-500 shrink-0">
                    {item.icon}
                  </span>
                )}
                <span className="flex-1">{item.label}</span>
                {item.checked !== undefined && (
                  <span className={cn(
                    "shrink-0",
                    item.checked ? "text-green-600" : "text-transparent"
                  )}>
                    ✓
                  </span>
                )}
                {item.shortcut && (
                  <span className="text-xs text-neutral-400 shrink-0">
                    {item.shortcut}
                  </span>
                )}
              </button>
            ))}
          </div>
          {sectionIndex < sections.length - 1 && (
            <div className={cn(
              "border-b border-neutral-200",
              isMobile ? "my-2" : "my-1"
            )} />
          )}
        </div>
      ))}
    </div>
  )

  return (
    <div className={cn("relative", className)}>
      <div
        ref={triggerRef}
        onClick={() => setIsOpen(!isOpen)}
        onMouseEnter={() => !isMobile && setIsOpen(true)}
        onMouseLeave={() => !isMobile && setIsOpen(false)}
        className="cursor-pointer"
      >
        {trigger}
      </div>

      <AnimatePresence>
        {isOpen && (
          <>
            {isMobile ? (
              <>
                {/* Mobile backdrop */}
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="fixed inset-0 bg-black/40 z-[9998]"
                  onClick={() => setIsOpen(false)}
                />
                {/* Mobile full-screen menu */}
                <motion.div
                  initial={{ opacity: 0, y: -20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -20 }}
                  transition={{ type: 'spring', damping: 30, stiffness: 400 }}
                  className="fixed inset-x-0 top-12 bottom-0 z-[9999] bg-white overflow-y-auto"
                >
                  {/* Mobile header */}
                  <div className="sticky top-0 bg-white border-b border-neutral-200 px-4 py-3 flex items-center justify-between z-10">
                    <h2 className="text-lg font-semibold text-neutral-900">{triggerLabel}</h2>
                    <button
                      onClick={() => setIsOpen(false)}
                      className="p-2 -mr-2 hover:bg-neutral-100 rounded-full transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
                      aria-label="Close menu"
                    >
                      <X className="w-5 h-5 text-neutral-600" />
                    </button>
                  </div>
                  <div className="py-2 pb-safe">
                    {renderMenuContent()}
                  </div>
                </motion.div>
              </>
            ) : (
              /* Desktop dropdown */
              <div
                ref={menuRef}
                onMouseEnter={() => setIsOpen(true)}
                onMouseLeave={() => setIsOpen(false)}
              >
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.12 }}
                  className={cn(
                    "absolute top-full mt-1 w-56 bg-white border border-neutral-200 rounded-lg shadow-lg overflow-hidden z-[9999]",
                    align === 'right' ? 'right-0' : 'left-0'
                  )}
                >
                  <div className="py-1">
                    {renderMenuContent()}
                  </div>
                </motion.div>
              </div>
            )}
          </>
        )}
      </AnimatePresence>
    </div>
  )
}
