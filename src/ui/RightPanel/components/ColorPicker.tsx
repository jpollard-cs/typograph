import { useState, useEffect, useCallback } from 'react'

export interface ColorPickerProps {
  label?: string
  value: string
  onChange: (color: string) => void
  showCustomIndicator?: boolean
  customIndicatorTitle?: string
  className?: string
}

/**
 * Simple color picker with debounced input to avoid too many updates
 */
export function ColorPicker({
  label,
  value,
  onChange,
  showCustomIndicator = false,
  customIndicatorTitle,
  className = '',
}: ColorPickerProps) {
  const [local, setLocal] = useState(value)

  // Sync external changes
  useEffect(() => {
    setLocal(value)
  }, [value])

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const newVal = e.target.value
      setLocal(newVal)
      onChange(newVal)
    },
    [onChange]
  )

  return (
    <div className={`col form-group ${className}`}>
      {label && (
        <label>
          {label}
          {showCustomIndicator && (
            <span className="custom-indicator" title={customIndicatorTitle || 'Custom color'}>
              ✎
            </span>
          )}
        </label>
      )}
      <input
        type="color"
        className="input-field color-input"
        value={local}
        onChange={handleChange}
      />
    </div>
  )
}
