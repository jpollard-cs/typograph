import { ChevronDown } from 'lucide-react'
import React from 'react'

interface SettingSelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string
  containerStyle?: React.CSSProperties
}

export function SettingSelect({
  label,
  containerStyle,
  className,
  id,
  ...props
}: SettingSelectProps) {
  const uniqueId = React.useId()
  const selectId = id || uniqueId

  return (
    <div className="setting-group" style={containerStyle}>
      {label && (
        <label htmlFor={selectId} className="setting-label">
          {label}
        </label>
      )}
      <div className="select-wrapper">
        <select id={selectId} className={`setting-select ${className || ''}`} {...props} />
        <ChevronDown className="select-chevron" size={17} aria-hidden="true" />
      </div>
    </div>
  )
}
