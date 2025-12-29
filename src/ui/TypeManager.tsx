import * as React from 'react'
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { DEFAULT_CONFIG } from '../core/config'
import type { TGraphDoc } from '../core/graphSchema'

type Props = {
    doc: TGraphDoc
    onClose: () => void
    onAddType: (typeDef: { type: string, label: string, style: { bgColor: string, textColor: string }, icon?: string }) => void
    onDeleteType: (typeId: string) => void
}

export function TypeManager({ doc, onClose, onAddType, onDeleteType }: Props) {
    const [label, setLabel] = useState('')
    const [bgColor, setBgColor] = useState('#ffffff')
    const [textColor, setTextColor] = useState('#000000')
    const [icon, setIcon] = useState('📦')
    const [editingType, setEditingType] = useState<string | null>(null)

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault()
        if (!label) return

        // If editing, keep the original type ID, otherwise generate new one
        const typeId = editingType || label.toLowerCase().replace(/[^a-z0-9]/g, '_')

        // Check for duplicates if creating new
        if (!editingType && doc.configuration?.nodeTypes?.some(t => t.type === typeId)) {
            alert(`A type with ID "${typeId}" already exists. Please choose a different label.`)
            return
        }

        onAddType({
            type: typeId,
            label,
            style: { bgColor, textColor },
            icon
        })
        onClose()
    }

    const handleEdit = (t: any) => {
        setLabel(t.label)
        setBgColor(t.style?.bgColor || '#ffffff')
        setTextColor(t.style?.textColor || '#000000')
        setIcon(t.icon || '')
        setEditingType(t.type)
    }

    const handleReset = () => {
        setLabel('')
        setBgColor('#ffffff')
        setTextColor('#000000')
        setIcon('📦')
        setEditingType(null)
    }

    const allTypes = doc.configuration?.nodeTypes || []

    const COMMON_ICONS = [
        // Generic / Abstract
        'fa-solid fa-cube', 'fa-solid fa-cubes', 'fa-solid fa-layer-group', 'fa-solid fa-shapes',
        'fa-solid fa-circle-nodes', 'fa-solid fa-diagram-project', 'fa-solid fa-sitemap', 'fa-solid fa-network-wired',

        // Infrastructure & Hardware
        'fa-solid fa-server', 'fa-solid fa-database', 'fa-solid fa-hard-drive', 'fa-solid fa-memory',
        'fa-solid fa-microchip', 'fa-solid fa-desktop', 'fa-solid fa-mobile-screen', 'fa-solid fa-tower-broadcast',
        'fa-solid fa-satellite-dish', 'fa-solid fa-plug', 'fa-solid fa-power-off', 'fa-solid fa-fan',

        // Cloud & Network
        'fa-solid fa-cloud', 'fa-solid fa-cloud-arrow-up', 'fa-solid fa-cloud-arrow-down', 'fa-solid fa-wifi',
        'fa-solid fa-globe', 'fa-solid fa-earth-americas', 'fa-solid fa-signal', 'fa-solid fa-route',
        'fa-solid fa-bridge', 'fa-solid fa-building-shield',

        // Security
        'fa-solid fa-lock', 'fa-solid fa-unlock', 'fa-solid fa-key', 'fa-solid fa-shield-halved',
        'fa-solid fa-user-shield', 'fa-solid fa-fingerprint', 'fa-solid fa-id-card', 'fa-solid fa-passport',
        'fa-solid fa-file-shield', 'fa-solid fa-bug',

        // Development & Code
        'fa-solid fa-code', 'fa-solid fa-code-branch', 'fa-solid fa-terminal', 'fa-solid fa-keyboard',
        'fa-solid fa-laptop-code', 'fa-solid fa-file-code', 'fa-solid fa-bug-slash', 'fa-solid fa-gears',
        'fa-solid fa-wrench', 'fa-solid fa-toolbox', 'fa-solid fa-screwdriver-wrench', 'fa-solid fa-hammer',

        // Data & Files
        'fa-solid fa-file', 'fa-solid fa-file-lines', 'fa-solid fa-folder', 'fa-solid fa-folder-open',
        'fa-solid fa-box-archive', 'fa-solid fa-box', 'fa-solid fa-boxes-stacked', 'fa-solid fa-clipboard',
        'fa-solid fa-copy', 'fa-solid fa-paste', 'fa-solid fa-floppy-disk', 'fa-solid fa-trash',

        // Communication & Users
        'fa-solid fa-user', 'fa-solid fa-users', 'fa-solid fa-user-gear', 'fa-solid fa-user-tie',
        'fa-solid fa-envelope', 'fa-solid fa-paper-plane', 'fa-solid fa-comment', 'fa-solid fa-comments',
        'fa-solid fa-bell', 'fa-solid fa-bullhorn', 'fa-solid fa-headset', 'fa-solid fa-address-book',

        // Analytics & Monitoring
        'fa-solid fa-chart-simple', 'fa-solid fa-chart-line', 'fa-solid fa-chart-pie', 'fa-solid fa-chart-area',
        'fa-solid fa-magnifying-glass', 'fa-solid fa-magnifying-glass-chart', 'fa-solid fa-eye', 'fa-solid fa-gauge',
        'fa-solid fa-gauge-high', 'fa-solid fa-stopwatch', 'fa-solid fa-clock', 'fa-solid fa-calendar',

        // Brands & Logos
        'fa-brands fa-aws', 'fa-brands fa-docker', 'fa-brands fa-github', 'fa-brands fa-gitlab',
        'fa-brands fa-bitbucket', 'fa-brands fa-jira', 'fa-brands fa-confluence', 'fa-brands fa-slack',
        'fa-brands fa-discord', 'fa-brands fa-google', 'fa-brands fa-microsoft', 'fa-brands fa-apple',
        'fa-brands fa-android', 'fa-brands fa-linux', 'fa-brands fa-ubuntu', 'fa-brands fa-redhat',
        'fa-brands fa-fedora', 'fa-brands fa-suse', 'fa-brands fa-centos', 'fa-brands fa-freebsd',
        'fa-brands fa-python', 'fa-brands fa-js', 'fa-brands fa-node', 'fa-brands fa-react',
        'fa-brands fa-vuejs', 'fa-brands fa-angular', 'fa-brands fa-html5', 'fa-brands fa-css3-alt',
        'fa-brands fa-sass', 'fa-brands fa-less', 'fa-brands fa-bootstrap', 'fa-brands fa-wordpress',
        'fa-brands fa-php', 'fa-brands fa-java', 'fa-brands fa-rust', 'fa-brands fa-golang',
        'fa-brands fa-swift', 'fa-brands fa-kotlin', 'fa-brands fa-r-project', 'fa-brands fa-dev'
    ]

    const [iconFilter, setIconFilter] = useState('')
    const filteredIcons = COMMON_ICONS.filter(ic => ic.includes(iconFilter.toLowerCase()))

    // Use portal to render modal at document root (avoids z-index issues with mobile sheet)
    return createPortal(
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content" onClick={e => e.stopPropagation()}>
                <div className="modal-header">
                    <h3>Manage Node Types</h3>
                    <button onClick={onClose} className="close-btn" aria-label="Close">×</button>
                </div>

                <div className="modal-body">
                    <div className="existing-types">
                        <h4>Existing Types</h4>
                        <div className="type-grid">
                            {allTypes.map(t => {
                                return (
                                    <div
                                        key={t.type}
                                        className="type-card custom"
                                        style={{ backgroundColor: t.style?.bgColor, color: t.style?.textColor, border: `1px solid ${t.style?.borderColor || 'transparent'}` }}
                                        onClick={() => handleEdit(t)}
                                    >
                                        <button
                                            className="delete-type-btn"
                                            onClick={(e) => {
                                                e.stopPropagation()
                                                if (confirm(`Delete type "${t.label}"?`)) {
                                                    onDeleteType(t.type)
                                                    if (editingType === t.type) handleReset()
                                                }
                                            }}
                                        >×</button>
                                        <span className="type-icon">
                                            {t.icon?.startsWith('fa') ? <i className={t.icon} /> : (t.icon || '🔹')}
                                        </span>
                                        <span className="type-label">{t.label}</span>
                                    </div>
                                )
                            })}
                        </div>
                    </div>

                    <div className="divider" />

                    <form onSubmit={handleSubmit} className="add-type-form">
                        <div className="form-header-row">
                            <h4>{editingType ? 'Edit Type' : 'Add New Type'}</h4>
                            {editingType && <button type="button" className="btn-link" onClick={handleReset}>Cancel Edit</button>}
                        </div>

                        <div className="form-group">
                            <label>Label</label>
                            <input
                                className="input-field"
                                value={label}
                                onChange={e => setLabel(e.target.value)}
                                placeholder="e.g. Database, API Gateway..."
                                autoFocus
                            />
                        </div>

                        <div className="row">
                            <div className="col form-group">
                                <label>Background</label>
                                <input type="color" className="input-field color-input" value={bgColor} onChange={e => setBgColor(e.target.value)} />
                            </div>
                            <div className="col form-group">
                                <label>Text Color</label>
                                <input type="color" className="input-field color-input" value={textColor} onChange={e => setTextColor(e.target.value)} />
                            </div>
                        </div>

                        <div className="form-group">
                            <label>Icon</label>
                            <div className="icon-input-wrapper">
                                <input
                                    className="input-field"
                                    value={icon}
                                    onChange={e => setIcon(e.target.value)}
                                    placeholder="Selected icon class (e.g. fa-solid fa-database)"
                                />
                                <div className="icon-preview">
                                    {icon?.startsWith('fa') ? <i className={icon} /> : (icon || '🔹')}
                                </div>
                            </div>

                            <div className="icon-picker">
                                <div className="icon-search-row">
                                    <label className="sub-label">Common Icons</label>
                                    <div className="search-input-wrapper">
                                        <i className="fa-solid fa-magnifying-glass search-icon" />
                                        <input
                                            className="icon-search-input"
                                            placeholder="Search icons..."
                                            value={iconFilter}
                                            onChange={e => setIconFilter(e.target.value)}
                                        />
                                    </div>
                                </div>
                                <div className="icon-grid">
                                    {filteredIcons.map(ic => (
                                        <button
                                            key={ic}
                                            type="button"
                                            className={`icon-option ${icon === ic ? 'selected' : ''}`}
                                            onClick={() => setIcon(ic)}
                                            title={ic}
                                        >
                                            <i className={ic} />
                                        </button>
                                    ))}
                                    {filteredIcons.length === 0 && <div className="no-icons">No icons found</div>}
                                </div>
                            </div>
                        </div>

                        <div className="form-actions">
                            <button type="button" onClick={onClose} className="btn">Cancel</button>
                            <button type="submit" className="btn primary" disabled={!label}>
                                {editingType ? 'Update Type' : 'Create Type'}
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
                }
                .modal-content {
                    background: white; width: 500px; max-height: 80vh;
                    border-radius: 8px; display: flex; flex-direction: column;
                    box-shadow: 0 4px 20px rgba(0,0,0,0.2);
                }
                .modal-header {
                    padding: 16px; border-bottom: 1px solid #eee;
                    display: flex; justify-content: space-between; align-items: center;
                }
                .modal-header h3 { margin: 0; font-size: 16px; }
                .close-btn { background: none; border: none; font-size: 24px; cursor: pointer; color: #666; }
                .modal-body { padding: 16px; overflow-y: auto; }
                .type-grid {
                    display: grid; grid-template-columns: repeat(auto-fill, minmax(100px, 1fr));
                    gap: 8px; margin-top: 8px;
                }
                .type-card {
                    padding: 8px; border-radius: 4px; font-size: 12px;
                    display: flex; flex-direction: column; align-items: center; gap: 4px;
                    text-align: center;
                    box-shadow: 0 1px 2px rgba(0,0,0,0.1);
                    position: relative;
                    cursor: pointer;
                    border: 2px solid transparent;
                    transition: transform 0.1s;
                }
                .type-card:hover {
                    transform: translateY(-1px);
                    box-shadow: 0 2px 4px rgba(0,0,0,0.15);
                }
                .type-card.custom {
                    /* specific styles for custom types if needed */
                }
                .delete-type-btn {
                    position: absolute;
                    top: -4px;
                    right: -4px;
                    width: 16px;
                    height: 16px;
                    border-radius: 50%;
                    background: #ff5252;
                    color: white;
                    border: none;
                    font-size: 10px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    opacity: 0;
                    transition: opacity 0.2s;
                }
                .type-card:hover .delete-type-btn {
                    opacity: 1;
                }
                .type-icon { font-size: 16px; }
                .divider { height: 1px; background: #eee; margin: 20px 0; }
                .add-type-form { display: flex; flex-direction: column; gap: 12px; }
                .form-header-row { display: flex; justify-content: space-between; align-items: center; }
                .form-header-row h4 { margin: 0; }
                .btn-link { background: none; border: none; color: #0d47a1; cursor: pointer; font-size: 12px; text-decoration: underline; }
                .form-group { display: flex; flex-direction: column; gap: 6px; }
                .form-group label { font-size: 13px; font-weight: 500; color: #333; }
                .sub-label { font-size: 11px; color: #666; margin-top: 4px; }
                .input-field {
                    padding: 8px; border: 1px solid #ddd; border-radius: 4px; font-size: 14px;
                }
                .icon-input-wrapper { display: flex; gap: 8px; align-items: center; }
                .icon-input-wrapper .input-field { flex: 1; }
                .icon-preview { 
                    width: 32px; height: 32px; display: flex; align-items: center; justify-content: center;
                    background: #f5f5f5; border-radius: 4px; font-size: 16px;
                }
                .icon-picker {
                    background: #f9f9f9; padding: 8px; border-radius: 4px; border: 1px solid #eee;
                }
                .icon-search-row {
                    display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;
                }
                .search-input-wrapper {
                    position: relative; width: 180px;
                }
                .search-icon {
                    position: absolute; left: 8px; top: 50%; transform: translateY(-50%);
                    color: #999; font-size: 12px; pointer-events: none;
                }
                .icon-search-input {
                    padding: 6px 8px 6px 26px; border: 1px solid #ddd; border-radius: 16px;
                    font-size: 12px; width: 100%; box-sizing: border-box; transition: all 0.2s;
                }
                .icon-search-input:focus {
                    border-color: #0d47a1; box-shadow: 0 0 0 2px rgba(13, 71, 161, 0.1); outline: none;
                }
                .icon-grid {
                    display: grid; grid-template-columns: repeat(auto-fill, minmax(32px, 1fr));
                    gap: 4px; max-height: 160px; overflow-y: auto; padding-right: 4px;
                }
                .icon-option {
                    width: 32px; height: 32px; display: flex; align-items: center; justify-content: center;
                    background: white; border: 1px solid #ddd; border-radius: 4px;
                    cursor: pointer; font-size: 14px; color: #555; flex-shrink: 0;
                }
                .icon-option:hover { background: #e3f2fd; border-color: #bbdefb; color: #0d47a1; }
                .icon-option.selected { background: #0d47a1; border-color: #0d47a1; color: white; }
                .no-icons { grid-column: 1 / -1; text-align: center; color: #999; font-size: 12px; padding: 12px; }
                .color-input { height: 36px; padding: 2px; width: 100%; cursor: pointer; }
                .row { display: flex; gap: 12px; }
                .col { flex: 1; }
                .form-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 8px; }
                .btn {
                    padding: 8px 16px; border-radius: 4px; border: 1px solid #ddd;
                    background: white; cursor: pointer; font-size: 14px;
                }
                .btn.primary { background: #0d47a1; color: white; border: none; }
                .btn:disabled { opacity: 0.5; cursor: not-allowed; }
                
                @media (max-width: 768px) {
                    .modal-content {
                        width: 100%;
                        height: 100%;
                        max-width: 100%;
                        max-height: 100%;
                        border-radius: 0;
                    }
                    .modal-body {
                        padding-bottom: 100px;
                    }
                    .close-btn {
                        width: 44px;
                        height: 44px;
                        font-size: 20px;
                    }
                    .form-actions {
                        position: fixed;
                        bottom: 0;
                        left: 0;
                        right: 0;
                        padding: 16px;
                        background: white;
                        border-top: 1px solid #eee;
                        box-shadow: 0 -2px 10px rgba(0,0,0,0.1);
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
