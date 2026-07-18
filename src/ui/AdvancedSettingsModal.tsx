import { useEffect, useState } from 'react'

import { SettingSelect } from './components/SettingSelect'
import { VerticalTabs } from './components/VerticalTabs'

import type { ColorVisionMode } from '../services/preferences'

export type AdvancedSettingsTab = 'accessibility' | 'view'

type Props = {
  preventBrowserZoom: boolean
  onPreventBrowserZoomChange: (enabled: boolean) => void
  reduceMotion: boolean
  onReduceMotionChange: (enabled: boolean) => void
  highContrast: boolean
  onHighContrastChange: (enabled: boolean) => void
  colorVisionMode: ColorVisionMode
  onColorVisionModeChange: (mode: ColorVisionMode) => void
  onClose: () => void
  initialTab?: AdvancedSettingsTab
}

type PreferenceToggleProps = {
  id: string
  title: string
  description: string
  checked: boolean
  onChange: (enabled: boolean) => void
}

function PreferenceToggle({ id, title, description, checked, onChange }: PreferenceToggleProps) {
  return (
    <label className="advanced-setting-row" htmlFor={id}>
      <span className="advanced-setting-main">
        <span className="advanced-setting-title">{title}</span>
        <span className="advanced-setting-description">{description}</span>
      </span>
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
    </label>
  )
}

export function AdvancedSettingsModal({
  preventBrowserZoom,
  onPreventBrowserZoomChange,
  reduceMotion,
  onReduceMotionChange,
  highContrast,
  onHighContrastChange,
  colorVisionMode,
  onColorVisionModeChange,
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
            Keep browser-level gestures from moving the app itself while preserving graph and
            Mermaid zoom controls.
          </p>
          <PreferenceToggle
            id="pref-prevent-browser-zoom"
            title="Keep zoom interactions in-app"
            description="Locks page zoom while the editor is open. Turn this off to use native browser page zoom."
            checked={preventBrowserZoom}
            onChange={onPreventBrowserZoomChange}
          />
        </div>
      )
    }

    return (
      <div className="advanced-settings-section">
        <span className="advanced-settings-kicker">Preferences</span>
        <h3>Accessibility</h3>
        <p className="advanced-settings-copy">
          Tune motion, contrast, and node color separation without changing the document itself.
        </p>

        <div className="advanced-settings-controls">
          <PreferenceToggle
            id="pref-reduce-motion"
            title="Reduce motion"
            description="Minimizes non-essential animation and transition effects."
            checked={reduceMotion}
            onChange={onReduceMotionChange}
          />
          <PreferenceToggle
            id="pref-high-contrast"
            title="Increase contrast"
            description="Strengthens borders, muted text, focus rings, and selected controls."
            checked={highContrast}
            onChange={onHighContrastChange}
          />
          <div className="advanced-setting-select">
            <SettingSelect
              id="pref-color-vision-mode"
              label="Node color separation"
              value={colorVisionMode}
              aria-describedby="pref-color-vision-description"
              onChange={(event) => {
                const mode = event.currentTarget.value
                if (mode === 'default' || mode === 'red-green' || mode === 'blue-yellow') {
                  onColorVisionModeChange(mode)
                }
              }}
            >
              <option value="default">Default palette</option>
              <option value="red-green">Separate red and green</option>
              <option value="blue-yellow">Separate blue and yellow</option>
            </SettingSelect>
            <span id="pref-color-vision-description" className="advanced-setting-description">
              Re-maps node type fills and borders while labels and icons remain unchanged.
            </span>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content advanced-settings-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="advanced-settings-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-header">
          <h2 id="advanced-settings-title">Advanced Settings</h2>
          <button
            className="close-btn"
            title="Close advanced settings"
            aria-label="Close advanced settings"
            onClick={onClose}
          >
            <i className="fa-solid fa-xmark" />
          </button>
        </div>
        <div className="modal-body advanced-settings-body">
          {isMobileViewport ? (
            <div className="advanced-settings-mobile-layout">
              <SettingSelect
                id="advanced-settings-tab-select"
                label="Section"
                value={activeTab}
                onChange={(event) => {
                  const tab = event.currentTarget.value
                  if (tab === 'view' || tab === 'accessibility') setActiveTab(tab)
                }}
              >
                {tabItems.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </SettingSelect>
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
