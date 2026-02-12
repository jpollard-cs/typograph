import { useId } from 'react'

import type { ReactNode } from 'react'

type VerticalTabItem<T extends string> = {
  id: T
  label: string
  icon?: string
}

type Props<T extends string> = {
  items: VerticalTabItem<T>[]
  activeTab: T
  onTabChange: (tab: T) => void
  ariaLabel: string
  className?: string
  children: ReactNode
}

export function VerticalTabs<T extends string>({
  items,
  activeTab,
  onTabChange,
  ariaLabel,
  className,
  children,
}: Props<T>) {
  const idPrefix = useId()

  return (
    <div className={`vertical-tabs ${className ?? ''}`.trim()}>
      <div className="vertical-tabs-nav" role="tablist" aria-label={ariaLabel}>
        {items.map((item) => {
          const tabId = `${idPrefix}-${item.id}-tab`
          const panelId = `${idPrefix}-${item.id}-panel`
          const isActive = activeTab === item.id
          return (
            <button
              key={item.id}
              id={tabId}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-controls={panelId}
              className={`vertical-tabs-tab ${isActive ? 'active' : ''}`}
              onClick={() => onTabChange(item.id)}
            >
              {item.icon ? <i className={item.icon} aria-hidden="true" /> : null}
              <span>{item.label}</span>
            </button>
          )
        })}
      </div>
      <div
        id={`${idPrefix}-${activeTab}-panel`}
        role="tabpanel"
        aria-labelledby={`${idPrefix}-${activeTab}-tab`}
        className="vertical-tabs-panel"
      >
        {children}
      </div>
    </div>
  )
}
