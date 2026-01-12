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
      </div>
      <style>{`
        .setting-group {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        .setting-label {
          font-size: 13px;
          font-weight: 600;
          color: var(--muted, #374151);
          letter-spacing: -0.1px;
        }
        .select-wrapper {
          position: relative;
          width: 100%;
        }
        .setting-select {
          width: 100%;
          padding: 10px 14px;
          padding-right: 36px;
          border: 1px solid var(--border, #e5e7eb);
          border-radius: 10px;
          background-color: var(--panel, white);
          color: var(--ink, #374151);
          font-size: 14px;
          font-weight: 500;
          cursor: pointer;
          box-shadow: 0 1px 2px rgba(0,0,0,0.04);
          transition: all 0.15s ease;
          -webkit-appearance: none;
          appearance: none;
          box-sizing: border-box;
          background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%236b7280' stroke-width='2'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E");
          background-repeat: no-repeat;
          background-position: right 12px center;
        }
        .setting-select:focus {
          outline: none;
          border-color: var(--accent, #16a34a);
          box-shadow: 0 0 0 3px rgba(22, 163, 74, 0.12);
        }
        .setting-select.over-limit {
          border-color: #f59e0b;
          background-color: #fffbeb;
        }
      `}</style>
    </div>
  )
}
