import { useState, useEffect, useCallback, useRef } from 'react'

import { MenuToggle } from './components/MenuToggle'
import { SettingSelect } from './components/SettingSelect'
import { preferencesService, type UserPreferences } from '../services/preferences'

import type { TLayoutAlgorithm, TLayoutDirection, TEdgeRouting } from '../core/graphSchema'

// Algorithm metadata - which settings apply to each algorithm
const ALGORITHM_INFO: Record<
  TLayoutAlgorithm,
  {
    label: string
    description: string
    supportsDirection: boolean
    supportsEdgeRouting: boolean
    supportsLayerSpacing: boolean
    additionalSettings?: string[]
    maxNodes?: number // Limit for slow algorithms
  }
> = {
  layered: {
    label: 'Layered (Hierarchical)',
    description: 'Best for directed flows like pipelines, DAGs, and hierarchies',
    supportsDirection: true,
    supportsEdgeRouting: true,
    supportsLayerSpacing: true,
  },
  tree: {
    label: 'Tree',
    description: 'Classic tree layout, good for single-root hierarchies',
    supportsDirection: true,
    supportsEdgeRouting: true,
    supportsLayerSpacing: true,
  },
  mrtree: {
    label: 'Multi-Root Tree',
    description: 'Tree layout supporting multiple root nodes',
    supportsDirection: true,
    supportsEdgeRouting: true,
    supportsLayerSpacing: true,
  },
  force: {
    label: 'Force (Network)',
    description: 'Physics-based layout, good for interconnected networks',
    supportsDirection: false,
    supportsEdgeRouting: false,
    supportsLayerSpacing: false,
    additionalSettings: ['repulsion'],
    maxNodes: 50,
  },
  radial: {
    label: 'Radial (Hub)',
    description: 'Circular layout with central hub, good for star topologies',
    supportsDirection: false,
    supportsEdgeRouting: false,
    supportsLayerSpacing: false,
    maxNodes: 20, // Radial can hang with complex graphs
  },
  stress: {
    label: 'Stress',
    description: 'Stress-minimization layout, preserves edge lengths',
    supportsDirection: false,
    supportsEdgeRouting: false,
    supportsLayerSpacing: false,
    maxNodes: 30,
  },
  box: {
    label: 'Box',
    description: 'Compact packing layout, good for space efficiency',
    supportsDirection: false,
    supportsEdgeRouting: false,
    supportsLayerSpacing: false,
  },
}

type AllAlgorithmSettings = UserPreferences['layoutDefaults']

async function loadSettings(): Promise<AllAlgorithmSettings> {
  const prefs = await preferencesService.load()
  return prefs.layoutDefaults
}

function saveSettings(settings: AllAlgorithmSettings) {
  void preferencesService.save({ layoutDefaults: settings })
}

interface Props {
  algorithm: TLayoutAlgorithm
  direction: TLayoutDirection
  edgeRouting: TEdgeRouting
  nodeSpacing?: number
  layerSpacing?: number
  nodeCount?: number // Current number of nodes in graph
  onAlgorithmChange: (algo: TLayoutAlgorithm) => void
  onDirectionChange: (dir: TLayoutDirection) => void
  onEdgeRoutingChange: (routing: TEdgeRouting) => void
  onNodeSpacingChange?: (spacing: number) => void
  onLayerSpacingChange?: (spacing: number) => void
  onAutoLayoutOnGroupChange?: (enabled: boolean) => void
  autoLayoutOnGroup?: boolean
  onApplyLayout: () => void
  compact?: boolean // For mobile view
}

export function LayoutSettings({
  algorithm,
  direction,
  edgeRouting,
  nodeSpacing = 200,
  layerSpacing = 250,
  nodeCount = 0,
  onAlgorithmChange,
  onDirectionChange,
  onEdgeRoutingChange,
  onNodeSpacingChange,
  onLayerSpacingChange,
  onAutoLayoutOnGroupChange,
  autoLayoutOnGroup = false,
  onApplyLayout,
  compact = false,
}: Props) {
  const [savedSettings, setSavedSettings] = useState<AllAlgorithmSettings>({})
  const [showAdvanced, setShowAdvanced] = useState(false)

  // Load saved settings on mount
  useEffect(() => {
    void loadSettings().then(setSavedSettings)
  }, [])

  const info = ALGORITHM_INFO[algorithm]

  // Check if this algorithm has a node limit and if we exceed it
  const isOverLimit = Boolean(info.maxNodes && nodeCount > info.maxNodes)
  const nodeWarning = isOverLimit
    ? `⚠️ Limited to ${info.maxNodes} nodes (you have ${nodeCount})`
    : info.maxNodes
      ? `Best for ≤${info.maxNodes} nodes`
      : null

  // Store callbacks in refs to avoid triggering effect on callback reference changes
  const onDirectionChangeRef = useRef(onDirectionChange)
  const onEdgeRoutingChangeRef = useRef(onEdgeRoutingChange)
  const onNodeSpacingChangeRef = useRef(onNodeSpacingChange)
  const onLayerSpacingChangeRef = useRef(onLayerSpacingChange)

  // Keep refs updated
  useEffect(() => {
    onDirectionChangeRef.current = onDirectionChange
    onEdgeRoutingChangeRef.current = onEdgeRoutingChange
    onNodeSpacingChangeRef.current = onNodeSpacingChange
    onLayerSpacingChangeRef.current = onLayerSpacingChange
  })

  // When algorithm changes, restore its saved settings
  // Only depends on algorithm - callbacks are accessed via refs
  useEffect(() => {
    const settings = savedSettings[algorithm]
    if (settings) {
      if (settings.direction && info.supportsDirection) {
        onDirectionChangeRef.current(settings.direction)
      }
      if (settings.edgeRouting && info.supportsEdgeRouting) {
        onEdgeRoutingChangeRef.current(settings.edgeRouting)
      }
      if (settings.nodeSpacing && onNodeSpacingChangeRef.current) {
        onNodeSpacingChangeRef.current(settings.nodeSpacing)
      }
      if (settings.layerSpacing && info.supportsLayerSpacing && onLayerSpacingChangeRef.current) {
        onLayerSpacingChangeRef.current(settings.layerSpacing)
      }
    }
    // Only re-run when algorithm actually changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [algorithm])

  // Save current settings when they change
  const saveCurrentSettings = useCallback(() => {
    const newSettings: AllAlgorithmSettings = {
      ...savedSettings,
      [algorithm]: {
        direction: info.supportsDirection ? direction : undefined,
        edgeRouting: info.supportsEdgeRouting ? edgeRouting : undefined,
        nodeSpacing,
        layerSpacing: info.supportsLayerSpacing ? layerSpacing : undefined,
      },
    }
    setSavedSettings(newSettings)
    saveSettings(newSettings)
  }, [
    algorithm,
    direction,
    edgeRouting,
    nodeSpacing,
    layerSpacing,
    savedSettings,
    info.supportsDirection,
    info.supportsEdgeRouting,
    info.supportsLayerSpacing,
  ])

  // Auto-save when settings change
  useEffect(() => {
    const timeoutId = setTimeout(saveCurrentSettings, 500)
    return () => clearTimeout(timeoutId)
  }, [saveCurrentSettings, direction, edgeRouting, nodeSpacing, layerSpacing])

  const handleAlgorithmChange = (newAlgo: TLayoutAlgorithm) => {
    // Save current settings before switching
    saveCurrentSettings()
    onAlgorithmChange(newAlgo)
  }

  return (
    <div className={`layout-settings ${compact ? 'compact' : ''}`}>
      {/* Algorithm Selection */}
      <SettingSelect
        label="Algorithm"
        value={algorithm}
        onChange={(e) => handleAlgorithmChange(e.target.value as TLayoutAlgorithm)}
        className={isOverLimit ? 'over-limit' : ''}
      >
        {Object.entries(ALGORITHM_INFO).map(([key, algoInfo]) => (
          <option key={key} value={key}>
            {algoInfo.label}
            {algoInfo.maxNodes ? ` (≤${algoInfo.maxNodes} nodes)` : ''}
          </option>
        ))}
      </SettingSelect>

      {!compact && <p className="setting-description">{info.description}</p>}
      {nodeWarning && (
        <p className={`setting-warning ${isOverLimit ? 'error' : 'info'}`}>{nodeWarning}</p>
      )}

      {/* Direction - only for hierarchical algorithms */}
      {info.supportsDirection && (
        <SettingSelect
          label="Direction"
          value={direction}
          onChange={(e) => onDirectionChange(e.target.value as TLayoutDirection)}
        >
          <option value="RIGHT">Left → Right</option>
          <option value="DOWN">Top → Bottom</option>
          <option value="LEFT">Right → Left</option>
          <option value="UP">Bottom → Top</option>
        </SettingSelect>
      )}

      {/* Edge Routing - only for hierarchical algorithms */}
      {info.supportsEdgeRouting && (
        <SettingSelect
          label="Edge Routing"
          value={edgeRouting}
          onChange={(e) => onEdgeRoutingChange(e.target.value as TEdgeRouting)}
        >
          <option value="ORTHOGONAL">Orthogonal (Right angles)</option>
          <option value="POLYLINE">Polyline (Straight)</option>
          <option value="SPLINES">Splines (Curves)</option>
        </SettingSelect>
      )}

      <div className={`layout-advanced ${showAdvanced ? 'open' : ''}`}>
        <button
          className="advanced-toggle"
          onClick={() => setShowAdvanced(!showAdvanced)}
          aria-expanded={showAdvanced}
        >
          <span className="advanced-toggle-label">
            <i
              className={`fa-solid fa-chevron-right advanced-toggle-icon ${showAdvanced ? 'open' : ''}`}
              aria-hidden="true"
            />
            <span>Advanced Layout Options</span>
          </span>
          <span className="advanced-toggle-state">{showAdvanced ? 'Collapse' : 'Expand'}</span>
        </button>

        {showAdvanced && (
          <div className="advanced-settings">
            {/* Node Spacing - all algorithms */}
            <div className="setting-group advanced-setting-group">
              <label className="setting-label">Node Spacing: {nodeSpacing}px</label>
              <input
                type="range"
                min="40"
                max="400"
                value={nodeSpacing}
                onChange={(e) => onNodeSpacingChange?.(Number(e.target.value))}
                className="setting-slider"
              />
            </div>

            {/* Layer Spacing - only for hierarchical algorithms */}
            {info.supportsLayerSpacing && (
              <div className="setting-group advanced-setting-group">
                <label className="setting-label">Layer Spacing: {layerSpacing}px</label>
                <input
                  type="range"
                  min="60"
                  max="500"
                  value={layerSpacing}
                  onChange={(e) => onLayerSpacingChange?.(Number(e.target.value))}
                  className="setting-slider"
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Apply Button */}
      <div className="setting-group">
        <MenuToggle
          id="toggle-auto-layout"
          label="Auto-apply layout after grouping"
          value={autoLayoutOnGroup}
          onChange={(val) => onAutoLayoutOnGroupChange?.(val)}
          variant="prominent"
        />
      </div>

      <button
        className={`apply-layout-btn ${isOverLimit ? 'disabled' : ''}`}
        onClick={onApplyLayout}
        disabled={isOverLimit}
        title={isOverLimit ? `${algorithm} is limited to ${info.maxNodes} nodes` : ''}
      >
        Apply {info.label} Layout
      </button>

      <style>{`
        .layout-settings {
          display: flex;
          flex-direction: column;
          gap: 12px;
          padding: 6px 0 8px;
        }
        
        .layout-settings.compact {
          gap: 10px;
          padding: 4px 0 8px;
        }
        
        /* Utility styles that might still be used by sliders/buttons not yet refactored */
        .setting-group {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        
        .setting-label {
          font-size: 13px;
          font-weight: 600;
          color: var(--ink, #374151);
          letter-spacing: -0.1px;
        }

        .setting-description {
          font-size: 12px;
          color: var(--muted, #6b7280);
          margin: 0;
          line-height: 1.5;
        }
        
        .setting-slider {
          width: 100%;
          height: 6px;
          cursor: pointer;
          accent-color: #16a34a;
          border-radius: 3px;
        }
        
        .advanced-toggle {
          width: 100%;
          background: transparent;
          border: none;
          color: var(--ink, #374151);
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
          text-align: left;
          padding: 12px 14px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          transition: background-color 0.15s ease;
        }

        .advanced-toggle-label {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          flex: 1;
          min-width: 0;
        }

        .advanced-toggle-icon {
          transition: transform 0.18s ease;
          color: var(--muted, #6b7280);
          font-size: 12px;
        }

        .advanced-toggle-icon.open {
          transform: rotate(90deg);
        }

        .advanced-toggle-state {
          display: inline-flex;
          align-items: center;
          justify-content: flex-end;
          flex-shrink: 0;
          margin-left: 12px;
          padding-left: 8px;
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: var(--muted, #6b7280);
        }

        .advanced-toggle:hover {
          background: var(--bg-subtle, #f9fafb);
        }

        .layout-advanced {
          border: 1px solid var(--border, #e5e7eb);
          border-radius: 12px;
          overflow: hidden;
          background: var(--panel, #fff);
        }

        .layout-advanced.open {
          border-color: var(--border-hover, #cbd5e1);
          box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.5);
        }

        .advanced-settings {
          display: flex;
          flex-direction: column;
          gap: 14px;
          padding: 12px 14px 14px;
          background: var(--bg-subtle, #f8fafc);
          border-top: 1px solid var(--border, #e5e7eb);
          margin-bottom: 0;
        }

        .advanced-setting-group {
          padding: 10px 12px;
          border: 1px solid var(--border, #e5e7eb);
          border-radius: 10px;
          background: var(--panel, #ffffff);
        }
        
        .setting-warning {
          font-size: 12px;
          margin: 4px 0 0 0;
          padding: 8px 12px;
          border-radius: 8px;
          display: flex;
          align-items: center;
          gap: 6px;
        }
        
        .setting-warning.info {
          color: #6b7280;
          background: #f3f4f6;
        }
        
        .setting-warning.error {
          color: #92400e;
          background: linear-gradient(to right, #fef3c7, #fde68a);
          border: 1px solid #fbbf24;
          font-weight: 500;
        }
        
        .apply-layout-btn {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          width: 100%;
          margin-bottom: 4px;
          padding: 12px 16px;
          background: var(--accent, #16a34a);
          color: white;
          border: none;
          border-radius: 10px;
          font-size: 14px;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.15s ease;
          box-shadow: 0 2px 4px rgba(0,0,0,0.1);
        }
        
        .apply-layout-btn:hover {
          filter: brightness(1.1);
          box-shadow: 0 4px 8px rgba(0,0,0,0.15);
        }
        
        .apply-layout-btn:active {
          transform: scale(0.98);
        }
        
        .apply-layout-btn.disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }
        
        @media (max-width: 768px) {
          .layout-settings {
            padding: 4px 12px;
          }
          
          .setting-label {
            font-size: 11px;
            font-weight: 700;
            color: #6b7280;
            text-transform: uppercase;
            letter-spacing: 0.5px;
          }
           
          .apply-layout-btn {
            padding: 16px;
            font-size: 16px;
            border-radius: 14px;
            margin-top: 8px;
          }
          
          .advanced-toggle {
            font-size: 14px;
            padding: 12px 14px;
          }
          
          .advanced-settings {
            padding: 16px;
            border-radius: 14px;
          }
          
          .setting-warning {
            font-size: 13px;
            padding: 10px 14px;
            border-radius: 10px;
          }
        }
      `}</style>
    </div>
  )
}
