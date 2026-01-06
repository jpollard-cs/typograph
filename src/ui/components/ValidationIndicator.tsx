/**
 * ValidationIndicator - displays validation errors on nodes and edges
 *
 * Can be used in two modes:
 * 1. Floating badge on nodes/edges (shows error count)
 * 2. Panel/list view (shows all errors)
 */

import { AlertTriangle, AlertCircle, Info } from 'lucide-react'

import type { ValidationError } from '../../modules/diagram/domain/validation/ValidationService'

// ============================================================================
// Error Badge (for nodes/edges)
// ============================================================================

interface ValidationBadgeProps {
  errors: ValidationError[]
  className?: string
  onClick?: () => void
}

export function ValidationBadge({ errors, className = '', onClick }: ValidationBadgeProps) {
  if (errors.length === 0) return null

  const hasError = errors.some((e) => e.severity === 'error')
  const bgColor = hasError ? 'bg-red-500' : 'bg-yellow-500'

  return (
    <button
      className={`absolute -top-2 -right-2 ${bgColor} text-white text-xs rounded-full min-w-5 h-5 flex items-center justify-center font-medium shadow-md hover:scale-110 transition-transform ${className}`}
      onClick={onClick}
      title={`${errors.length} validation ${errors.length === 1 ? 'issue' : 'issues'}`}
    >
      {errors.length}
    </button>
  )
}

// ============================================================================
// Error List Item
// ============================================================================

interface ValidationErrorItemProps {
  error: ValidationError
  onNodeClick?: (nodeId: string) => void
  onEdgeClick?: (edgeId: string) => void
}

export function ValidationErrorItem({ error, onNodeClick, onEdgeClick }: ValidationErrorItemProps) {
  const Icon = error.severity === 'error' ? AlertCircle : AlertTriangle
  const iconColor = error.severity === 'error' ? 'text-red-500' : 'text-yellow-500'
  const bgColor = error.severity === 'error' ? 'bg-red-50' : 'bg-yellow-50'
  const borderColor = error.severity === 'error' ? 'border-red-200' : 'border-yellow-200'

  // Format message with params
  const message = formatMessage(error.messageKey, error.params)

  return (
    <div
      className={`flex items-start gap-2 p-2 ${bgColor} border ${borderColor} rounded-md text-sm`}
    >
      <Icon className={`w-4 h-4 ${iconColor} flex-shrink-0 mt-0.5`} />
      <div className="flex-1 min-w-0">
        <p className="text-gray-800">{message}</p>
        {(error.nodeIds || error.edgeIds) && (
          <div className="mt-1 flex flex-wrap gap-1">
            {error.nodeIds?.map((id) => (
              <button
                key={id}
                className="text-xs px-1.5 py-0.5 bg-white border border-gray-300 rounded hover:bg-gray-100"
                onClick={() => onNodeClick?.(id)}
              >
                {id.slice(0, 8)}...
              </button>
            ))}
            {error.edgeIds?.map((id) => (
              <button
                key={id}
                className="text-xs px-1.5 py-0.5 bg-white border border-blue-300 rounded hover:bg-blue-50"
                onClick={() => onEdgeClick?.(id)}
              >
                Edge {id.slice(0, 8)}...
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

// ============================================================================
// Error Panel
// ============================================================================

interface ValidationPanelProps {
  errors: ValidationError[]
  title?: string
  emptyMessage?: string
  onNodeClick?: (nodeId: string) => void
  onEdgeClick?: (edgeId: string) => void
  className?: string
}

export function ValidationPanel({
  errors,
  title = 'Validation Issues',
  emptyMessage = 'No validation issues',
  onNodeClick,
  onEdgeClick,
  className = '',
}: ValidationPanelProps) {
  const errorCount = errors.filter((e) => e.severity === 'error').length
  const warningCount = errors.filter((e) => e.severity === 'warning').length

  return (
    <div className={`bg-white rounded-lg border border-gray-200 ${className}`}>
      <div className="px-3 py-2 border-b border-gray-200 flex items-center justify-between">
        <h3 className="font-medium text-gray-900">{title}</h3>
        {errors.length > 0 && (
          <div className="flex items-center gap-2 text-xs">
            {errorCount > 0 && (
              <span className="flex items-center gap-1 text-red-600">
                <AlertCircle className="w-3 h-3" />
                {errorCount}
              </span>
            )}
            {warningCount > 0 && (
              <span className="flex items-center gap-1 text-yellow-600">
                <AlertTriangle className="w-3 h-3" />
                {warningCount}
              </span>
            )}
          </div>
        )}
      </div>

      <div className="p-2 max-h-64 overflow-y-auto">
        {errors.length === 0 ? (
          <div className="flex items-center gap-2 text-gray-500 text-sm py-2 px-1">
            <Info className="w-4 h-4" />
            {emptyMessage}
          </div>
        ) : (
          <div className="space-y-2">
            {errors.map((error, index) => (
              <ValidationErrorItem
                key={`${error.code}-${index}`}
                error={error}
                onNodeClick={onNodeClick}
                onEdgeClick={onEdgeClick}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

// ============================================================================
// Inline Indicator (for toolbar/status bar)
// ============================================================================

interface ValidationStatusProps {
  errors: ValidationError[]
  onClick?: () => void
  className?: string
}

export function ValidationStatus({ errors, onClick, className = '' }: ValidationStatusProps) {
  const errorCount = errors.filter((e) => e.severity === 'error').length
  const warningCount = errors.filter((e) => e.severity === 'warning').length

  if (errors.length === 0) {
    return (
      <div className={`flex items-center gap-1 text-green-600 text-sm ${className}`}>
        <span className="w-2 h-2 bg-green-500 rounded-full" />
        Valid
      </div>
    )
  }

  return (
    <button
      className={`flex items-center gap-2 text-sm hover:bg-gray-100 px-2 py-1 rounded ${className}`}
      onClick={onClick}
    >
      {errorCount > 0 && (
        <span className="flex items-center gap-1 text-red-600">
          <AlertCircle className="w-4 h-4" />
          {errorCount}
        </span>
      )}
      {warningCount > 0 && (
        <span className="flex items-center gap-1 text-yellow-600">
          <AlertTriangle className="w-4 h-4" />
          {warningCount}
        </span>
      )}
    </button>
  )
}

// ============================================================================
// Helpers
// ============================================================================

/**
 * Simple message formatter (replace {key} with params)
 * In production, this would use a proper i18n library
 */
function formatMessage(messageKey: string, params: Record<string, string>): string {
  // Fallback messages for common error codes
  const fallbackMessages: Record<string, string> = {
    'validation.graph.cycleDetected': 'Cycle detected: {path}',
    'validation.graph.invalidConnectionType': 'Invalid connection: {sourceType} → {targetType}',
    'validation.graph.maxNestingDepthExceeded':
      'Node "{nodeLabel}" exceeds max nesting depth ({currentDepth}/{maxDepth})',
  }

  let message = fallbackMessages[messageKey] || messageKey

  // Replace placeholders
  for (const [key, value] of Object.entries(params)) {
    message = message.replace(new RegExp(`\\{${key}\\}`, 'g'), value)
  }

  return message
}
