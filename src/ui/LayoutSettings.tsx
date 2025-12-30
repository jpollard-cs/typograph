import { useState, useEffect, useCallback } from 'react'
import type { TLayoutAlgorithm, TLayoutDirection, TEdgeRouting } from '../core/graphSchema'

// Algorithm metadata - which settings apply to each algorithm
const ALGORITHM_INFO: Record<TLayoutAlgorithm, {
  label: string
  description: string
  supportsDirection: boolean
  supportsEdgeRouting: boolean
  supportsLayerSpacing: boolean
  additionalSettings?: string[]
  maxNodes?: number  // Limit for slow algorithms
}> = {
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
    maxNodes: 20,  // Radial can hang with complex graphs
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

// Per-algorithm settings stored in localStorage
interface AlgorithmSettings {
  direction?: TLayoutDirection
  edgeRouting?: TEdgeRouting
  nodeSpacing?: number
  layerSpacing?: number
  repulsion?: number
}

type AllAlgorithmSettings = Partial<Record<TLayoutAlgorithm, AlgorithmSettings>>

const STORAGE_KEY = 'diagram-manager.layoutSettings'

function loadSettings(): AllAlgorithmSettings {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return saved ? JSON.parse(saved) : {}
  } catch {
    return {}
  }
}

function saveSettings(settings: AllAlgorithmSettings) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
}

interface Props {
  algorithm: TLayoutAlgorithm
  direction: TLayoutDirection
  edgeRouting: TEdgeRouting
  nodeSpacing?: number
  layerSpacing?: number
  nodeCount?: number  // Current number of nodes in graph
  onAlgorithmChange: (algo: TLayoutAlgorithm) => void
  onDirectionChange: (dir: TLayoutDirection) => void
  onEdgeRoutingChange: (routing: TEdgeRouting) => void
  onNodeSpacingChange?: (spacing: number) => void
  onLayerSpacingChange?: (spacing: number) => void
  onApplyLayout: () => void
  compact?: boolean // For mobile view
}

export function LayoutSettings({
  algorithm,
  direction,
  edgeRouting,
  nodeSpacing = 80,
  layerSpacing = 100,
  nodeCount = 0,
  onAlgorithmChange,
  onDirectionChange,
  onEdgeRoutingChange,
  onNodeSpacingChange,
  onLayerSpacingChange,
  onApplyLayout,
  compact = false,
}: Props) {
  const [savedSettings, setSavedSettings] = useState<AllAlgorithmSettings>(loadSettings)
  const [showAdvanced, setShowAdvanced] = useState(false)
  
  const info = ALGORITHM_INFO[algorithm]
  
  // Check if this algorithm has a node limit and if we exceed it
  const isOverLimit = Boolean(info.maxNodes && nodeCount > info.maxNodes)
  const nodeWarning = isOverLimit 
    ? `⚠️ Limited to ${info.maxNodes} nodes (you have ${nodeCount})`
    : info.maxNodes 
      ? `Best for ≤${info.maxNodes} nodes`
      : null
  
  // When algorithm changes, restore its saved settings
  useEffect(() => {
    const settings = savedSettings[algorithm]
    if (settings) {
      if (settings.direction && info.supportsDirection) {
        onDirectionChange(settings.direction)
      }
      if (settings.edgeRouting && info.supportsEdgeRouting) {
        onEdgeRoutingChange(settings.edgeRouting)
      }
      if (settings.nodeSpacing && onNodeSpacingChange) {
        onNodeSpacingChange(settings.nodeSpacing)
      }
      if (settings.layerSpacing && info.supportsLayerSpacing && onLayerSpacingChange) {
        onLayerSpacingChange(settings.layerSpacing)
      }
    }
  }, [algorithm]) // Only run when algorithm changes
  
  // Save current settings when they change
  const saveCurrentSettings = useCallback(() => {
    const newSettings: AllAlgorithmSettings = {
      ...savedSettings,
      [algorithm]: {
        direction: info.supportsDirection ? direction : undefined,
        edgeRouting: info.supportsEdgeRouting ? edgeRouting : undefined,
        nodeSpacing,
        layerSpacing: info.supportsLayerSpacing ? layerSpacing : undefined,
      }
    }
    setSavedSettings(newSettings)
    saveSettings(newSettings)
  }, [algorithm, direction, edgeRouting, nodeSpacing, layerSpacing, savedSettings, info])
  
  // Auto-save when settings change
  useEffect(() => {
    const timeoutId = setTimeout(saveCurrentSettings, 500)
    return () => clearTimeout(timeoutId)
  }, [direction, edgeRouting, nodeSpacing, layerSpacing])
  
  const handleAlgorithmChange = (newAlgo: TLayoutAlgorithm) => {
    // Save current settings before switching
    saveCurrentSettings()
    onAlgorithmChange(newAlgo)
  }

  return (
    <div className={`layout-settings ${compact ? 'compact' : ''}`}>
      {/* Algorithm Selection */}
      <div className="setting-group">
        <label className="setting-label">Algorithm</label>
        <select
          className={`setting-select ${isOverLimit ? 'over-limit' : ''}`}
          value={algorithm}
          onChange={e => handleAlgorithmChange(e.target.value as TLayoutAlgorithm)}
        >
          {Object.entries(ALGORITHM_INFO).map(([key, algoInfo]) => (
            <option key={key} value={key}>
              {algoInfo.label}
              {algoInfo.maxNodes ? ` (≤${algoInfo.maxNodes} nodes)` : ''}
            </option>
          ))}
        </select>
        {!compact && (
          <p className="setting-description">{info.description}</p>
        )}
        {nodeWarning && (
          <p className={`setting-warning ${isOverLimit ? 'error' : 'info'}`}>
            {nodeWarning}
          </p>
        )}
      </div>
      
      {/* Direction - only for hierarchical algorithms */}
      {info.supportsDirection && (
        <div className="setting-group">
          <label className="setting-label">Direction</label>
          <select
            className="setting-select"
            value={direction}
            onChange={e => onDirectionChange(e.target.value as TLayoutDirection)}
          >
            <option value="RIGHT">Left → Right</option>
            <option value="DOWN">Top → Bottom</option>
            <option value="LEFT">Right → Left</option>
            <option value="UP">Bottom → Top</option>
          </select>
        </div>
      )}
      
      {/* Edge Routing - only for hierarchical algorithms */}
      {info.supportsEdgeRouting && (
        <div className="setting-group">
          <label className="setting-label">Edge Routing</label>
          <select
            className="setting-select"
            value={edgeRouting}
            onChange={e => onEdgeRoutingChange(e.target.value as TEdgeRouting)}
          >
            <option value="ORTHOGONAL">Orthogonal (Right angles)</option>
            <option value="POLYLINE">Polyline (Straight)</option>
            <option value="SPLINES">Splines (Curves)</option>
          </select>
        </div>
      )}
      
      {/* Advanced Settings Toggle */}
      <button 
        className="advanced-toggle"
        onClick={() => setShowAdvanced(!showAdvanced)}
      >
        {showAdvanced ? '▼' : '▶'} Advanced Settings
      </button>
      
      {showAdvanced && (
        <div className="advanced-settings">
          {/* Node Spacing - all algorithms */}
          <div className="setting-group">
            <label className="setting-label">
              Node Spacing: {nodeSpacing}px
            </label>
            <input
              type="range"
              min="40"
              max="200"
              value={nodeSpacing}
              onChange={e => onNodeSpacingChange?.(Number(e.target.value))}
              className="setting-slider"
            />
          </div>
          
          {/* Layer Spacing - only for hierarchical algorithms */}
          {info.supportsLayerSpacing && (
            <div className="setting-group">
              <label className="setting-label">
                Layer Spacing: {layerSpacing}px
              </label>
              <input
                type="range"
                min="60"
                max="250"
                value={layerSpacing}
                onChange={e => onLayerSpacingChange?.(Number(e.target.value))}
                className="setting-slider"
              />
            </div>
          )}
        </div>
      )}
      
      {/* Apply Button */}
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
          gap: 16px;
          padding: 8px 0;
        }
        
        .layout-settings.compact {
          gap: 12px;
          padding: 4px 0;
        }
        
        .setting-group {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        
        .setting-label {
          font-size: 13px;
          font-weight: 600;
          color: #374151;
          letter-spacing: -0.1px;
        }
        
        .setting-description {
          font-size: 12px;
          color: #6b7280;
          margin: 0;
          line-height: 1.5;
        }
        
        .setting-select {
          padding: 10px 14px;
          border: 1px solid #e5e7eb;
          border-radius: 10px;
          background: white;
          color: #374151;
          font-size: 14px;
          font-weight: 500;
          cursor: pointer;
          box-shadow: 0 1px 2px rgba(0,0,0,0.04);
          transition: all 0.15s ease;
          -webkit-appearance: none;
          appearance: none;
          background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%236b7280' stroke-width='2'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E");
          background-repeat: no-repeat;
          background-position: right 12px center;
          padding-right: 36px;
        }
        
        .setting-select:focus {
          outline: none;
          border-color: #16a34a;
          box-shadow: 0 0 0 3px rgba(22, 163, 74, 0.12);
        }
        
        .setting-slider {
          width: 100%;
          height: 6px;
          cursor: pointer;
          accent-color: #16a34a;
          border-radius: 3px;
        }
        
        .advanced-toggle {
          background: none;
          border: none;
          color: #6b7280;
          font-size: 13px;
          font-weight: 500;
          cursor: pointer;
          text-align: left;
          padding: 8px 0;
          display: flex;
          align-items: center;
          gap: 6px;
          transition: color 0.15s ease;
        }
        
        .advanced-toggle:hover {
          color: #374151;
        }
        
        .advanced-settings {
          display: flex;
          flex-direction: column;
          gap: 14px;
          padding: 14px;
          background: linear-gradient(to bottom, #f9fafb, #f3f4f6);
          border-radius: 12px;
          border: 1px solid rgba(0,0,0,0.04);
        }
        
        .apply-layout-btn {
          padding: 10px 18px;
          background: #18181b;
          color: white;
          border: none;
          border-radius: 8px;
          font-size: 13px;
          font-weight: 500;
          cursor: pointer;
          transition: all 0.15s ease;
          box-shadow: 0 1px 2px rgba(0,0,0,0.1);
          letter-spacing: 0.01em;
        }
        
        .apply-layout-btn:hover {
          background: #27272a;
          box-shadow: 0 2px 8px rgba(0,0,0,0.15);
        }
        
        .apply-layout-btn:active {
          transform: scale(0.98);
          box-shadow: 0 1px 2px rgba(0,0,0,0.1);
        }
        
        .apply-layout-btn.disabled,
        .apply-layout-btn:disabled {
          background: #d4d4d8;
          color: #a1a1aa;
          cursor: not-allowed;
          box-shadow: none;
          transform: none;
        }
        
        .setting-select.over-limit {
          border-color: #f59e0b;
          background: linear-gradient(to bottom, #fffbeb, #fef3c7);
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
          
          .setting-select {
            font-size: 16px;
            padding: 14px 16px;
            border-radius: 12px;
            padding-right: 40px;
          }
          
          .apply-layout-btn {
            padding: 16px;
            font-size: 16px;
            border-radius: 14px;
            margin-top: 8px;
          }
          
          .advanced-toggle {
            font-size: 14px;
            padding: 12px 0;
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
