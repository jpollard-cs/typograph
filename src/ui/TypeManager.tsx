import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'

import { resolveNodeTypeStyle } from '../core/nodeTypeStyles'
import {
  collectPackOwnedTypeIds,
  pickTypographTypePackFile,
  readTypeSystemExtension,
} from '../core/typeSystem'
import { MAX_QUICK_ACTION_TYPES, sanitizeQuickActionTypeIds } from './utils/quickActionTypes'

import type { TGraphDoc } from '../core/graphSchema'

type Props = {
  doc: TGraphDoc
  onClose: () => void
  onAddType: (typeDef: {
    type: string
    label: string
    style: { bgColor: string; textColor: string }
    icon?: string
    remoteIcon?: string
  }) => void
  onDeleteType: (typeId: string) => void
  onImportTypePack?: (file: File) => void
  onRemoveTypePack?: (packId: string) => void
  onTogglePackType?: (typeId: string, disabled: boolean) => void
  onExportPackOverlay?: (packId?: string) => void
  onSetQuickActionTypes?: (typeIds: string[]) => void
}

export function TypeManager({
  doc,
  onClose,
  onAddType,
  onDeleteType,
  onImportTypePack,
  onRemoveTypePack,
  onTogglePackType,
  onExportPackOverlay,
  onSetQuickActionTypes,
}: Props) {
  const [label, setLabel] = useState('')
  const [bgColor, setBgColor] = useState('#ffffff')
  const [textColor, setTextColor] = useState('#000000')
  const [icon, setIcon] = useState('📦')
  const [remoteIcon, setRemoteIcon] = useState('')
  const [editingType, setEditingType] = useState<string | null>(null)

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmedLabel = label.trim()
    if (!trimmedLabel) return

    // If editing, keep the original type ID, otherwise generate new one
    const typeId = editingType || trimmedLabel.toLowerCase().replace(/[^a-z0-9]/g, '_')

    // Check for duplicates if creating new
    if (!editingType && doc.configuration?.nodeTypes?.some((t) => t.type === typeId)) {
      alert(`A type with ID "${typeId}" already exists. Please choose a different label.`)
      return
    }

    onAddType({
      type: typeId,
      label: trimmedLabel,
      style: { bgColor, textColor },
      icon,
      remoteIcon: remoteIcon.trim() || undefined,
    })
    // Keep the modal open so multiple edits can be applied in one session.
    // Normalize local fields to what was persisted (dialog stays open).
    setLabel(trimmedLabel)
    setRemoteIcon(remoteIcon.trim())
    setEditingType(typeId)
  }

  const previewLabel = label.trim() || (editingType ? 'Selected type' : 'New type')
  const previewIcon = icon || '📦'

  const handleEdit = (t: {
    type: string
    label: string
    style?: { bgColor?: string; textColor?: string; borderColor?: string }
    icon?: string
    remoteIcon?: string
  }) => {
    setLabel(t.label)
    setBgColor(t.style?.bgColor || '#ffffff')
    setTextColor(t.style?.textColor || '#000000')
    setIcon(t.icon || '')
    setRemoteIcon(t.remoteIcon || '')
    setEditingType(t.type)
  }

  const handleReset = () => {
    setLabel('')
    setBgColor('#ffffff')
    setTextColor('#000000')
    setIcon('📦')
    setRemoteIcon('')
    setEditingType(null)
  }

  const allTypes = useMemo(() => doc.configuration?.nodeTypes || [], [doc.configuration?.nodeTypes])
  const typeSystem = useMemo(() => readTypeSystemExtension(doc.extensions), [doc.extensions])
  const attachedPacks = useMemo(() => typeSystem?.packs ?? [], [typeSystem])
  const packOwnedTypeIds = useMemo(
    () => (typeSystem ? collectPackOwnedTypeIds(typeSystem.packs) : new Set<string>()),
    [typeSystem]
  )
  const disabledTypeIds = useMemo(
    () => new Set(typeSystem?.overlay.disabledTypeIds ?? []),
    [typeSystem]
  )
  const overrideTypeIds = useMemo(
    () => new Set(Object.keys(typeSystem?.overlay.typeOverrides ?? {})),
    [typeSystem]
  )
  const [selectedPackId, setSelectedPackId] = useState<string | null>(null)
  const selectedPack = useMemo(
    () => attachedPacks.find((pack) => pack.id === selectedPackId) ?? attachedPacks[0] ?? null,
    [attachedPacks, selectedPackId]
  )
  const defaultQuickActionTypeIds = useMemo(
    () => allTypes.slice(0, MAX_QUICK_ACTION_TYPES).map((typeDef) => typeDef.type),
    [allTypes]
  )
  const configuredQuickActionTypeIds = useMemo(() => {
    const configured = sanitizeQuickActionTypeIds(doc.configuration?.quickActionTypes, allTypes)
    return configured.length > 0 ? configured : defaultQuickActionTypeIds
  }, [doc.configuration?.quickActionTypes, allTypes, defaultQuickActionTypeIds])
  const [quickActionTypeIds, setQuickActionTypeIds] = useState(configuredQuickActionTypeIds)

  const COMMON_ICONS = [
    // Generic / Abstract
    'fa-solid fa-cube',
    'fa-solid fa-cubes',
    'fa-solid fa-layer-group',
    'fa-solid fa-shapes',
    'fa-solid fa-circle-nodes',
    'fa-solid fa-diagram-project',
    'fa-solid fa-sitemap',
    'fa-solid fa-network-wired',

    // Infrastructure & Hardware
    'fa-solid fa-server',
    'fa-solid fa-database',
    'fa-solid fa-hard-drive',
    'fa-solid fa-memory',
    'fa-solid fa-microchip',
    'fa-solid fa-desktop',
    'fa-solid fa-mobile-screen',
    'fa-solid fa-tower-broadcast',
    'fa-solid fa-satellite-dish',
    'fa-solid fa-plug',
    'fa-solid fa-power-off',
    'fa-solid fa-fan',

    // Cloud & Network
    'fa-solid fa-cloud',
    'fa-solid fa-cloud-arrow-up',
    'fa-solid fa-cloud-arrow-down',
    'fa-solid fa-wifi',
    'fa-solid fa-globe',
    'fa-solid fa-earth-americas',
    'fa-solid fa-signal',
    'fa-solid fa-route',
    'fa-solid fa-bridge',
    'fa-solid fa-building-shield',

    // Security
    'fa-solid fa-lock',
    'fa-solid fa-unlock',
    'fa-solid fa-key',
    'fa-solid fa-shield-halved',
    'fa-solid fa-user-shield',
    'fa-solid fa-fingerprint',
    'fa-solid fa-id-card',
    'fa-solid fa-passport',
    'fa-solid fa-file-shield',
    'fa-solid fa-bug',

    // Development & Code
    'fa-solid fa-code',
    'fa-solid fa-code-branch',
    'fa-solid fa-terminal',
    'fa-solid fa-keyboard',
    'fa-solid fa-laptop-code',
    'fa-solid fa-file-code',
    'fa-solid fa-bug-slash',
    'fa-solid fa-gears',
    'fa-solid fa-wrench',
    'fa-solid fa-toolbox',
    'fa-solid fa-screwdriver-wrench',
    'fa-solid fa-hammer',

    // Data & Files
    'fa-solid fa-file',
    'fa-solid fa-file-lines',
    'fa-solid fa-folder',
    'fa-solid fa-folder-open',
    'fa-solid fa-box-archive',
    'fa-solid fa-box',
    'fa-solid fa-boxes-stacked',
    'fa-solid fa-clipboard',
    'fa-solid fa-copy',
    'fa-solid fa-paste',
    'fa-solid fa-floppy-disk',
    'fa-solid fa-trash',

    // Communication & Users
    'fa-solid fa-user',
    'fa-solid fa-users',
    'fa-solid fa-user-gear',
    'fa-solid fa-user-tie',
    'fa-solid fa-envelope',
    'fa-solid fa-paper-plane',
    'fa-solid fa-comment',
    'fa-solid fa-comments',
    'fa-solid fa-bell',
    'fa-solid fa-bullhorn',
    'fa-solid fa-headset',
    'fa-solid fa-address-book',

    // Analytics & Monitoring
    'fa-solid fa-chart-simple',
    'fa-solid fa-chart-line',
    'fa-solid fa-chart-pie',
    'fa-solid fa-chart-area',
    'fa-solid fa-magnifying-glass',
    'fa-solid fa-magnifying-glass-chart',
    'fa-solid fa-eye',
    'fa-solid fa-gauge',
    'fa-solid fa-gauge-high',
    'fa-solid fa-stopwatch',
    'fa-solid fa-clock',
    'fa-solid fa-calendar',

    // Brands & Logos
    'fa-brands fa-aws',
    'fa-brands fa-docker',
    'fa-brands fa-github',
    'fa-brands fa-gitlab',
    'fa-brands fa-bitbucket',
    'fa-brands fa-jira',
    'fa-brands fa-confluence',
    'fa-brands fa-slack',
    'fa-brands fa-discord',
    'fa-brands fa-google',
    'fa-brands fa-microsoft',
    'fa-brands fa-apple',
    'fa-brands fa-android',
    'fa-brands fa-linux',
    'fa-brands fa-ubuntu',
    'fa-brands fa-redhat',
    'fa-brands fa-fedora',
    'fa-brands fa-suse',
    'fa-brands fa-centos',
    'fa-brands fa-freebsd',
    'fa-brands fa-python',
    'fa-brands fa-js',
    'fa-brands fa-node',
    'fa-brands fa-react',
    'fa-brands fa-vuejs',
    'fa-brands fa-angular',
    'fa-brands fa-html5',
    'fa-brands fa-css3-alt',
    'fa-brands fa-sass',
    'fa-brands fa-less',
    'fa-brands fa-bootstrap',
    'fa-brands fa-wordpress',
    'fa-brands fa-php',
    'fa-brands fa-java',
    'fa-brands fa-rust',
    'fa-brands fa-golang',
    'fa-brands fa-swift',
    'fa-brands fa-kotlin',
    'fa-brands fa-r-project',
    'fa-brands fa-dev',
  ]

  const [iconFilter, setIconFilter] = useState('')
  const filteredIcons = COMMON_ICONS.filter((ic) => ic.includes(iconFilter.toLowerCase()))
  const hasQuickActionChanges =
    JSON.stringify(quickActionTypeIds) !== JSON.stringify(configuredQuickActionTypeIds)

  const toggleQuickActionType = (typeId: string) => {
    setQuickActionTypeIds((current) => {
      if (current.includes(typeId)) {
        return current.filter((id) => id !== typeId)
      }
      if (current.length >= MAX_QUICK_ACTION_TYPES) {
        return current
      }
      return [...current, typeId]
    })
  }

  const handleSaveQuickActions = () => {
    onSetQuickActionTypes?.(quickActionTypeIds)
  }

  // Use portal to render modal at document root (avoids z-index issues with mobile sheet)
  return createPortal(
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Manage Node Types</h3>
          <button onClick={onClose} className="close-btn" aria-label="Close">
            ×
          </button>
        </div>

        <div className="modal-body">
          {(onImportTypePack || attachedPacks.length > 0) && (
            <div className="existing-types" style={{ marginBottom: 16 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  gap: 12,
                }}
              >
                <div>
                  <h4 style={{ margin: 0 }}>Type packs</h4>
                  <p style={{ margin: '4px 0 0', fontSize: 13, opacity: 0.8 }}>
                    Add a type pack to this document. Packs stay as references; you can turn types
                    off and override appearance.
                  </p>
                  <p style={{ margin: '6px 0 0', fontSize: 12, opacity: 0.75 }}>
                    {attachedPacks.length > 0
                      ? `${attachedPacks.length} pack${attachedPacks.length === 1 ? '' : 's'} attached`
                      : 'No type packs yet.'}
                  </p>
                </div>
                {onImportTypePack && (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      void (async () => {
                        try {
                          const file = await pickTypographTypePackFile()
                          if (file) onImportTypePack(file)
                        } catch (err) {
                          if (err instanceof DOMException && err.name === 'AbortError') return
                          console.error('Import type pack failed:', err)
                          window.alert(err instanceof Error ? err.message : String(err))
                        }
                      })()
                    }}
                  >
                    Import pack…
                  </button>
                )}
              </div>

              {attachedPacks.length > 0 && (
                <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {attachedPacks.map((pack) => {
                    const packDisabled = pack.pack.types.filter((typeDef) =>
                      disabledTypeIds.has(`${pack.id}/${typeDef.id}`)
                    ).length
                    const packOverrides = pack.pack.types.filter((typeDef) =>
                      overrideTypeIds.has(`${pack.id}/${typeDef.id}`)
                    ).length
                    const selected = selectedPack?.id === pack.id
                    return (
                      <button
                        key={pack.id}
                        type="button"
                        onClick={() => setSelectedPackId(pack.id)}
                        style={{
                          textAlign: 'left',
                          padding: '10px 12px',
                          borderRadius: 8,
                          border: selected
                            ? '1px solid var(--accent, #333)'
                            : '1px solid var(--border)',
                          background: selected ? 'var(--bg-subtle)' : 'var(--panel)',
                          color: 'var(--ink)',
                          cursor: 'pointer',
                        }}
                      >
                        <div style={{ fontWeight: 600, fontSize: 13 }}>{pack.id}</div>
                        <div style={{ fontSize: 12, opacity: 0.75, marginTop: 2 }}>
                          v{pack.version} · {pack.pack.types.length} types
                          {packDisabled > 0 ? ` · ${packDisabled} disabled` : ''}
                          {packOverrides > 0 ? ` · has overrides` : ''}
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}

              {selectedPack && (
                <div style={{ marginTop: 14 }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                      marginBottom: 8,
                    }}
                  >
                    <h4 style={{ margin: 0, fontSize: 13 }}>{selectedPack.id}</h4>
                    <div style={{ display: 'flex', gap: 8 }}>
                      {onExportPackOverlay && (
                        <button
                          type="button"
                          className="btn-link"
                          onClick={() => onExportPackOverlay(selectedPack.id)}
                        >
                          Export modifications…
                        </button>
                      )}
                      {onRemoveTypePack && (
                        <button
                          type="button"
                          className="btn-link"
                          onClick={() => onRemoveTypePack(selectedPack.id)}
                        >
                          Remove pack
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="type-grid">
                    {selectedPack.pack.types.map((typeDef) => {
                      const fqId = `${selectedPack.id}/${typeDef.id}`
                      const disabled = disabledTypeIds.has(fqId)
                      const hasOverride = overrideTypeIds.has(fqId)
                      const effective = allTypes.find((entry) => entry.type === fqId)
                      const icon = effective?.icon ?? typeDef.appearance?.icon
                      const label = effective?.label ?? typeDef.label
                      return (
                        <div
                          key={fqId}
                          className={`type-card custom${editingType === fqId ? ' selected-type' : ''}`}
                          style={{
                            opacity: disabled ? 0.45 : 1,
                            backgroundColor:
                              effective?.style?.bgColor ||
                              typeDef.appearance?.style?.bgColor ||
                              'var(--bg-subtle)',
                            color:
                              effective?.style?.textColor ||
                              typeDef.appearance?.style?.textColor ||
                              'var(--ink)',
                            border: hasOverride ? '2px solid #059669' : '1px solid var(--border)',
                            cursor: 'pointer',
                          }}
                          onClick={() => {
                            if (disabled) return
                            handleEdit({
                              type: fqId,
                              label,
                              style: {
                                bgColor:
                                  effective?.style?.bgColor ||
                                  typeDef.appearance?.style?.bgColor ||
                                  '#ffffff',
                                textColor:
                                  effective?.style?.textColor ||
                                  typeDef.appearance?.style?.textColor ||
                                  '#000000',
                              },
                              icon: icon || '',
                            })
                          }}
                          title={hasOverride ? 'Has appearance override' : undefined}
                        >
                          {onTogglePackType && (
                            <button
                              type="button"
                              className="delete-type-btn"
                              style={{
                                opacity: 1,
                                transform: 'scale(1)',
                                background: disabled ? '#059669' : '#ff5252',
                              }}
                              onClick={(e) => {
                                e.stopPropagation()
                                onTogglePackType(fqId, !disabled)
                              }}
                              title={disabled ? 'Enable type' : 'Disable type'}
                            >
                              {disabled ? '+' : '×'}
                            </button>
                          )}
                          <span className="type-icon">
                            {icon?.startsWith('fa') ? (
                              <i className={icon} aria-hidden="true" />
                            ) : (
                              icon || '🔹'
                            )}
                          </span>
                          <span className="type-label">{label}</span>
                          {disabled && <span style={{ fontSize: 10, opacity: 0.8 }}>Disabled</span>}
                          {hasOverride && !disabled && (
                            <span style={{ fontSize: 10, opacity: 0.8 }}>Override</span>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="existing-types">
            <h4>Existing Types</h4>
            <div className="type-grid">
              {allTypes.map((t) => {
                const effectiveStyle = resolveNodeTypeStyle(allTypes, t.type, doc.theme)
                const fromPack = packOwnedTypeIds.has(t.type)
                return (
                  <div
                    key={t.type}
                    className={`type-card custom${editingType === t.type ? ' selected-type' : ''}`}
                    style={{
                      backgroundColor: effectiveStyle?.bgColor || t.style?.bgColor,
                      color: effectiveStyle?.textColor || t.style?.textColor,
                      border: `1px solid ${effectiveStyle?.borderColor || t.style?.borderColor || 'transparent'}`,
                    }}
                    onClick={() => handleEdit(t)}
                  >
                    <button
                      className="delete-type-btn"
                      onClick={(e) => {
                        e.stopPropagation()
                        if (fromPack) {
                          if (confirm(`Disable pack type "${t.label}"?`)) {
                            onDeleteType(t.type)
                            if (editingType === t.type) handleReset()
                          }
                          return
                        }
                        if (confirm(`Delete type "${t.label}"?`)) {
                          onDeleteType(t.type)
                          setQuickActionTypeIds((current) =>
                            current.filter((typeId) => typeId !== t.type)
                          )
                          if (editingType === t.type) handleReset()
                        }
                      }}
                    >
                      ×
                    </button>
                    <span className="type-icon">
                      {t.icon?.startsWith('fa') ? (
                        <i className={t.icon} aria-hidden="true" />
                      ) : (
                        t.icon || '🔹'
                      )}
                    </span>
                    <span className="type-label">{t.label}</span>
                    {fromPack && <span style={{ fontSize: 10, opacity: 0.75 }}>Pack</span>}
                  </div>
                )
              })}
            </div>
          </div>

          {onSetQuickActionTypes && (
            <div className="quick-actions-config">
              <div className="quick-actions-header">
                <h4>Quick Actions Types</h4>
                <span className="quick-actions-count">
                  {quickActionTypeIds.length}/{MAX_QUICK_ACTION_TYPES}
                </span>
              </div>
              <p className="quick-actions-help">
                Select up to 4 types for quick-add menus. Referenced Graph remains a separate
                special action. If no types are explicitly selected, the first 4 types are used.
              </p>
              <div className="quick-actions-grid">
                {allTypes.map((t) => {
                  const selectedQuickType = quickActionTypeIds.includes(t.type)
                  const disabled =
                    !selectedQuickType && quickActionTypeIds.length >= MAX_QUICK_ACTION_TYPES

                  return (
                    <button
                      key={`quick-${t.type}`}
                      type="button"
                      className={`quick-action-chip ${selectedQuickType ? 'selected' : ''}`}
                      onClick={() => toggleQuickActionType(t.type)}
                      disabled={disabled}
                      title={
                        disabled
                          ? `Maximum of ${MAX_QUICK_ACTION_TYPES} quick actions reached`
                          : undefined
                      }
                    >
                      <span className="quick-action-icon">
                        {t.icon?.startsWith('fa') ? (
                          <i className={t.icon} aria-hidden="true" />
                        ) : (
                          t.icon || '🔹'
                        )}
                      </span>
                      <span className="quick-action-label">{t.label}</span>
                    </button>
                  )
                })}
              </div>
              <div className="quick-actions-controls">
                <button
                  type="button"
                  className="btn primary"
                  onClick={handleSaveQuickActions}
                  disabled={!hasQuickActionChanges}
                >
                  Save Quick Actions
                </button>
              </div>
            </div>
          )}

          <div className="divider" />

          <form onSubmit={handleSubmit} className="add-type-form">
            <div className="form-header-row">
              <h4>
                {editingType
                  ? packOwnedTypeIds.has(editingType)
                    ? 'Override Pack Type'
                    : 'Edit Type'
                  : 'Add New Type'}
              </h4>
              {editingType && (
                <button type="button" className="btn-link" onClick={handleReset}>
                  Cancel Edit
                </button>
              )}
            </div>

            <div
              className="type-live-preview"
              style={{ backgroundColor: bgColor, color: textColor }}
              aria-live="polite"
            >
              <span className="type-live-preview-icon">
                {previewIcon.startsWith('fa') ? (
                  <i className={previewIcon} aria-hidden="true" />
                ) : (
                  previewIcon
                )}
              </span>
              <div className="type-live-preview-copy">
                <strong>{previewLabel}</strong>
                <span>
                  {editingType
                    ? `Editing ${editingType}`
                    : 'Live preview — apply keeps this dialog open'}
                </span>
              </div>
            </div>

            <div className="form-group">
              <label>Label</label>
              <input
                className="input-field"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g. Database, API Gateway..."
                autoFocus
              />
            </div>

            <div className="row">
              <div className="col form-group">
                <label>Background</label>
                <input
                  type="color"
                  className="input-field color-input"
                  value={bgColor}
                  onChange={(e) => setBgColor(e.target.value)}
                />
              </div>
              <div className="col form-group">
                <label>Text Color</label>
                <input
                  type="color"
                  className="input-field color-input"
                  value={textColor}
                  onChange={(e) => setTextColor(e.target.value)}
                />
              </div>
            </div>

            <div className="form-group">
              <label>Icon</label>
              <div className="icon-input-wrapper">
                <input
                  className="input-field"
                  value={icon}
                  onChange={(e) => setIcon(e.target.value)}
                  placeholder="Selected icon class (e.g. fa-solid fa-database)"
                />
                <div className="icon-preview">
                  {icon?.startsWith('fa') ? (
                    <i className={icon} aria-hidden="true" />
                  ) : (
                    icon || '🔹'
                  )}
                </div>
              </div>

              <div className="icon-picker">
                <div className="icon-search-row">
                  <label className="sub-label">Common Icons</label>
                  <div className="search-input-wrapper">
                    <i className="fa-solid fa-magnifying-glass search-icon" aria-hidden="true" />
                    <input
                      className="icon-search-input"
                      placeholder="Search icons..."
                      value={iconFilter}
                      onChange={(e) => setIconFilter(e.target.value)}
                    />
                  </div>
                </div>
                <div className="icon-grid">
                  {filteredIcons.map((ic) => (
                    <button
                      key={ic}
                      type="button"
                      className={`icon-option ${icon === ic ? 'selected' : ''}`}
                      onClick={() => setIcon(ic)}
                      title={ic}
                    >
                      <i className={ic} aria-hidden="true" />
                    </button>
                  ))}
                  {filteredIcons.length === 0 && <div className="no-icons">No icons found</div>}
                </div>
              </div>
            </div>

            <div className="form-group">
              <label>Remote Icon (Optional)</label>
              <div className="icon-input-wrapper">
                <input
                  className="input-field"
                  value={remoteIcon}
                  onChange={(e) => setRemoteIcon(e.target.value)}
                  placeholder="Optional icon for remote references of this type"
                />
                <div className="icon-preview">
                  {remoteIcon?.startsWith('fa') ? (
                    <i className={remoteIcon} aria-hidden="true" />
                  ) : (
                    remoteIcon || '↗'
                  )}
                </div>
              </div>
            </div>

            <div className="form-actions">
              <button type="button" onClick={onClose} className="btn">
                Close
              </button>
              <button type="submit" className="btn primary" disabled={!label.trim()}>
                {editingType
                  ? packOwnedTypeIds.has(editingType)
                    ? 'Apply Override'
                    : 'Apply Changes'
                  : 'Create Type'}
              </button>
            </div>
          </form>
        </div>
      </div>
      <style>{`
                .modal-overlay {
                    position: fixed; top: 0; left: 0; right: 0; bottom: 0;
                    background: rgba(0,0,0,0.5);
                    display: flex; align-items: center; justify-content: center;
                    z-index: 10000; /* Must be above MobileBottomSheet (9999) */
                    backdrop-filter: blur(2px);
                }
                .modal-content {
                    background: var(--panel);
                    width: 500px; max-height: 80vh;
                    border-radius: 12px; display: flex; flex-direction: column;
                    box-shadow: 0 10px 40px rgba(0,0,0,0.2);
                    border: 1px solid var(--border);
                }
                .modal-header {
                    padding: 16px 20px;
                    border-bottom: 1px solid var(--border);
                    display: flex; justify-content: space-between; align-items: center;
                }
                .modal-header h3 { margin: 0; font-size: 16px; color: var(--ink); font-weight: 600; }
                .close-btn { 
                    background: transparent; border: 1px solid var(--border); 
                    width: 28px; height: 28px; border-radius: 50%;
                    font-size: 18px; line-height: 1; cursor: pointer; color: var(--muted);
                    display: flex; align-items: center; justify-content: center;
                    transition: all 0.2s;
                }
                .close-btn:hover { background: var(--bg-subtle); color: var(--ink); }
                
                .modal-body { padding: 20px; overflow-y: auto; color: var(--ink); }
                
                .type-grid {
                    display: grid; grid-template-columns: repeat(auto-fill, minmax(100px, 1fr));
                    gap: 12px; margin-top: 12px;
                }
                .quick-actions-config {
                    margin-top: 16px;
                    padding: 14px;
                    border: 1px solid var(--border);
                    border-radius: 10px;
                    background: var(--bg-subtle);
                }
                .quick-actions-header {
                    display: flex;
                    align-items: baseline;
                    justify-content: space-between;
                    gap: 12px;
                }
                .quick-actions-header h4 {
                    margin: 0;
                }
                .quick-actions-count {
                    font-size: 12px;
                    font-weight: 600;
                    color: var(--muted);
                }
                .quick-actions-help {
                    margin: 8px 0 12px;
                    font-size: 12px;
                    line-height: 1.4;
                    color: var(--muted);
                }
                .quick-actions-grid {
                    display: grid;
                    grid-template-columns: repeat(auto-fill, minmax(130px, 1fr));
                    gap: 8px;
                }
                .quick-action-chip {
                    display: flex;
                    align-items: center;
                    gap: 8px;
                    width: 100%;
                    border-radius: 8px;
                    border: 1px solid var(--border);
                    padding: 8px 10px;
                    background: var(--panel);
                    color: var(--ink);
                    cursor: pointer;
                    transition: all 0.15s ease;
                    text-align: left;
                }
                .quick-action-chip:hover:not(:disabled) {
                    border-color: var(--accent);
                    transform: translateY(-1px);
                }
                .quick-action-chip.selected {
                    border-color: #059669;
                    background: linear-gradient(135deg, rgba(16, 185, 129, 0.16), rgba(5, 150, 105, 0.08));
                }
                .quick-action-chip:disabled {
                    opacity: 0.55;
                    cursor: not-allowed;
                }
                .quick-action-icon {
                    width: 18px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    font-size: 14px;
                    flex-shrink: 0;
                }
                .quick-action-label {
                    font-size: 12px;
                    font-weight: 500;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    white-space: nowrap;
                }
                .quick-actions-controls {
                    display: flex;
                    justify-content: flex-end;
                    gap: 8px;
                    margin-top: 12px;
                }
                .type-card {
                    padding: 12px; border-radius: 8px; font-size: 12px;
                    display: flex; flex-direction: column; align-items: center; gap: 8px;
                    text-align: center;
                    box-shadow: 0 1px 2px rgba(0,0,0,0.05);
                    position: relative;
                    cursor: pointer;
                    border: 2px solid transparent;
                    transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
                }
                .type-card:hover {
                    transform: translateY(-2px);
                    box-shadow: 0 4px 12px rgba(0,0,0,0.1);
                }
                .type-card.selected-type {
                    outline: 2px solid var(--accent, #2563eb);
                    outline-offset: 1px;
                }
                .type-live-preview {
                    display: flex;
                    align-items: center;
                    gap: 12px;
                    padding: 12px 14px;
                    border-radius: 10px;
                    border: 1px solid var(--border);
                    box-shadow: inset 0 0 0 1px rgba(255,255,255,0.04);
                }
                .type-live-preview-icon {
                    width: 36px;
                    height: 36px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    font-size: 18px;
                    border-radius: 8px;
                    background: rgba(0,0,0,0.06);
                    flex-shrink: 0;
                }
                .type-live-preview-copy {
                    display: flex;
                    flex-direction: column;
                    gap: 2px;
                    min-width: 0;
                }
                .type-live-preview-copy strong {
                    font-size: 14px;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    white-space: nowrap;
                }
                .type-live-preview-copy span {
                    font-size: 11px;
                    opacity: 0.8;
                }
                .type-card.theme-default {
                    background: var(--bg-subtle);
                    color: var(--ink);
                    border: 1px dashed var(--border);
                }
                
                .delete-type-btn {
                    position: absolute;
                    top: -6px;
                    right: -6px;
                    width: 20px;
                    height: 20px;
                    border-radius: 50%;
                    background: #ff5252;
                    color: white;
                    border: 2px solid var(--panel);
                    font-size: 10px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    opacity: 0;
                    transform: scale(0.8);
                    transition: all 0.2s;
                    z-index: 10;
                }
                .type-card:hover .delete-type-btn {
                    opacity: 1;
                    transform: scale(1);
                }
                
                .type-icon { font-size: 20px; margin-bottom: 2px; }
                .divider { height: 1px; background: var(--border); margin: 24px 0; }
                
                .add-type-form { display: flex; flex-direction: column; gap: 16px; }
                .form-header-row { display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px; }
                .form-header-row h4 { margin: 0; color: var(--ink); font-size: 14px; }
                .btn-link { background: none; border: none; color: #3b82f6; cursor: pointer; font-size: 12px; font-weight: 500; }
                .btn-link:hover { text-decoration: underline; }
                
                .form-group { display: flex; flex-direction: column; gap: 8px; }
                .form-group label { font-size: 12px; font-weight: 600; color: var(--muted); text-transform: uppercase; letter-spacing: 0.05em; }
                .sub-label { font-size: 11px; color: var(--muted); margin-bottom: 6px; display: block; }
                
                .input-field {
                    padding: 10px 12px; 
                    border: 1px solid var(--border); 
                    background: var(--bg);
                    color: var(--ink);
                    border-radius: 8px; 
                    font-size: 14px;
                    transition: border-color 0.2s;
                }
                .input-field:focus { 
                    border-color: var(--accent, #333); 
                    outline: none; 
                    box-shadow: 0 0 0 2px var(--accent-soft, rgba(0,0,0,0.05));
                }
                
                .icon-input-wrapper { display: flex; gap: 10px; align-items: center; }
                .icon-input-wrapper .input-field { flex: 1; }
                .icon-preview { 
                    width: 42px; height: 42px; 
                    display: flex; align-items: center; justify-content: center;
                    background: var(--bg-subtle); 
                    border: 1px solid var(--border);
                    border-radius: 8px; font-size: 18px;
                    color: var(--ink);
                }
                
                .icon-picker {
                    background: var(--bg-subtle); 
                    padding: 12px; 
                    border-radius: 8px; 
                    border: 1px solid var(--border);
                }
                .icon-search-row {
                    display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;
                }
                .search-input-wrapper {
                    position: relative; width: 220px;
                }
                .search-icon {
                    position: absolute; left: 10px; top: 50%; transform: translateY(-50%);
                    color: var(--muted); font-size: 12px; pointer-events: none;
                }
                .icon-search-input {
                    padding: 6px 10px 6px 30px; 
                    border: 1px solid var(--border); 
                    background: var(--panel);
                    color: var(--ink);
                    border-radius: 16px;
                    font-size: 12px; width: 100%; box-sizing: border-box; transition: all 0.2s;
                }
                .icon-search-input:focus {
                    border-color: #3b82f6; box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.1); outline: none;
                }
                
                .icon-grid {
                    display: grid; grid-template-columns: repeat(auto-fill, minmax(36px, 1fr));
                    gap: 6px; max-height: 160px; overflow-y: auto; padding-right: 4px;
                }
                .icon-option {
                    width: 36px; height: 36px; display: flex; align-items: center; justify-content: center;
                    background: var(--panel); 
                    border: 1px solid var(--border); 
                    border-radius: 6px;
                    cursor: pointer; font-size: 14px; 
                    color: var(--muted); 
                    flex-shrink: 0;
                    transition: all 0.15s;
                }
                .icon-option:hover { 
                    background: var(--bg); 
                    border-color: var(--accent); 
                    color: var(--ink); 
                    transform: scale(1.1);
                }
                .icon-option.selected { 
                    background: var(--ink); 
                    border-color: var(--ink); 
                    color: var(--bg); 
                }
                
                .no-icons { grid-column: 1 / -1; text-align: center; color: var(--muted); font-size: 12px; padding: 12px; }
                
                .color-input { height: 42px; padding: 2px; width: 100%; cursor: pointer; background: var(--panel); }
                
                .row { display: flex; gap: 16px; }
                .col { flex: 1; }
                
                .form-actions { display: flex; justify-content: flex-end; gap: 12px; margin-top: 12px; padding-top: 16px; border-top: 1px solid var(--border); }
                .btn {
                    padding: 10px 18px; border-radius: 8px; border: 1px solid var(--border);
                    background: var(--panel); color: var(--ink);
                    cursor: pointer; font-size: 13px; font-weight: 500;
                    transition: all 0.2s;
                }
                .btn:hover { background: var(--bg-subtle); }
                
                .btn.primary { 
                    background: var(--ink); 
                    color: var(--bg); 
                    border-color: var(--ink); 
                }
                .btn.primary:hover {
                    opacity: 0.9;
                    box-shadow: 0 2px 8px rgba(0,0,0,0.15);
                }
                .btn:disabled { 
                    opacity: 0.5; cursor: not-allowed; 
                    background: var(--bg-subtle); color: var(--muted); border-color: var(--border);
                }
                
                @media (max-width: 768px) {
                    .modal-content {
                        width: 100%;
                        height: 100%;
                        max-width: 100%;
                        max-height: 100%;
                        border-radius: 0;
                        border: none;
                    }
                    .modal-body {
                        padding-bottom: 100px;
                    }
                    .close-btn {
                        width: 44px;
                        height: 44px;
                        font-size: 20px;
                        border: none;
                    }
                    .form-actions {
                        position: fixed;
                        bottom: 0;
                        left: 0;
                        right: 0;
                        padding: 16px;
                        background: var(--panel);
                        border-top: 1px solid var(--border);
                        box-shadow: 0 -2px 10px rgba(0,0,0,0.05);
                        z-index: 10;
                    }
                    .form-actions .btn {
                        min-height: 44px;
                        flex: 1;
                    }
                }
            `}</style>
    </div>,
    document.body
  )
}
