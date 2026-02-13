import { useEffect, useState } from 'react'

import { VerticalTabs } from './components/VerticalTabs'

export type AdvancedSettingsTab = 'accessibility' | 'view'

type Props = {
  preventBrowserZoom: boolean
  onPreventBrowserZoomChange: (enabled: boolean) => void
  onClose: () => void
  initialTab?: AdvancedSettingsTab
}

export function AdvancedSettingsModal({
  preventBrowserZoom,
  onPreventBrowserZoomChange,
  onClose,
  initialTab = 'accessibility',
}: Props) {
  const [activeTab, setActiveTab] = useState<AdvancedSettingsTab>(initialTab)
  const [isMobileViewport, setIsMobileViewport] = useState(false)
  const tabItems: Array<{ id: AdvancedSettingsTab; label: string; icon: string }> = [
    { id: 'view', label: 'View Settings', icon: 'fa-solid fa-sliders' },
    { id: 'accessibility', label: 'Accessibility', icon: 'fa-solid fa-universal-access' },
  ]

  useEffect(() => {
    setActiveTab(initialTab)
  }, [initialTab])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mediaQuery = window.matchMedia('(max-width: 768px)')

    const updateViewport = () => {
      setIsMobileViewport(mediaQuery.matches)
    }

    updateViewport()
    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', updateViewport)
      return () => mediaQuery.removeEventListener('change', updateViewport)
    }

    mediaQuery.addListener(updateViewport)
    return () => mediaQuery.removeListener(updateViewport)
  }, [])

  const renderPanel = () => {
    if (activeTab === 'view') {
      return (
        <div className="advanced-settings-section">
          <span className="advanced-settings-kicker">Preferences</span>
          <h3>View Settings</h3>
          <p className="advanced-settings-copy">
            Configure advanced zoom and gesture behavior for graph and Mermaid surfaces.
          </p>
          <p className="advanced-settings-copy">
            These controls are intended for power users and accessibility fine-tuning.
          </p>
        </div>
      )
    }

    return (
      <div className="advanced-settings-section">
        <span className="advanced-settings-kicker">Preferences</span>
        <h3>Accessibility</h3>
        <p className="advanced-settings-copy">
          You can opt out of app-managed zoom protection and use native browser zoom controls.
        </p>

        <label className="advanced-setting-row" htmlFor="pref-prevent-browser-zoom">
          <div className="advanced-setting-main">
            <span className="advanced-setting-title">Keep zoom interactions in-app</span>
            <span className="advanced-setting-description">
              When enabled, browser-level zoom shortcuts are blocked so layout stays stable.
            </span>
          </div>
          <input
            id="pref-prevent-browser-zoom"
            type="checkbox"
            checked={preventBrowserZoom}
            onChange={(event) => onPreventBrowserZoomChange(event.target.checked)}
          />
        </label>
      </div>
    )
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content advanced-settings-modal"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-header">
          <h2>Advanced Settings</h2>
          <button className="close-btn" title="Close advanced settings" onClick={onClose}>
            <i className="fa-solid fa-xmark" />
          </button>
        </div>
        <div className="modal-body advanced-settings-body">
          {isMobileViewport ? (
            <div className="advanced-settings-mobile-layout">
              <label
                htmlFor="advanced-settings-tab-select"
                className="advanced-settings-mobile-label"
              >
                Section
              </label>
              <div className="advanced-settings-mobile-select-wrap">
                <select
                  id="advanced-settings-tab-select"
                  className="advanced-settings-mobile-select"
                  value={activeTab}
                  onChange={(event) => setActiveTab(event.target.value as AdvancedSettingsTab)}
                >
                  {tabItems.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
                <i
                  className="fa-solid fa-chevron-down advanced-settings-mobile-select-icon"
                  aria-hidden="true"
                />
              </div>
              <div className="advanced-settings-mobile-panel">{renderPanel()}</div>
            </div>
          ) : (
            <VerticalTabs
              items={tabItems}
              activeTab={activeTab}
              onTabChange={setActiveTab}
              ariaLabel="Advanced settings tabs"
              className="advanced-settings-tabs"
            >
              {renderPanel()}
            </VerticalTabs>
          )}
        </div>
      </div>
    </div>
  )
}
