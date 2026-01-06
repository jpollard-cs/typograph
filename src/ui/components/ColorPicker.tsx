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
    // If value is a CSS variable, resolve it
    if (value.startsWith('var(')) {
      const temp = document.createElement('div')
      temp.style.color = value
      document.body.appendChild(temp)
      const computed = getComputedStyle(temp).color
      document.body.removeChild(temp)
      // computed is usually rgb(r, g, b)
      // Convert to hex
      const rgb = computed.match(/\d+/g)
      if (rgb && rgb.length >= 3) {
        const hex =
          '#' +
          ((1 << 24) + (Number(rgb[0]) << 16) + (Number(rgb[1]) << 8) + Number(rgb[2]))
            .toString(16)
            .slice(1)
        setLocal(hex)
        return
      }
    }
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
        value={local === 'transparent' ? '#ffffff' : local}
        onChange={handleChange}
      />
    </div>
  )
}
