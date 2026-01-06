import React from 'react'

interface MenuToggleProps {
  label: string
  icon?: React.ReactNode
  value: boolean
  onChange: (val: boolean) => void
  variant?: 'default' | 'prominent' // Added variant
}

export function MenuToggle({
  label,
  icon,
  value,
  onChange,
  variant = 'default',
  id,
}: MenuToggleProps & { id?: string }) {
  const toggleId = id || `toggle-${label.replace(/\s+/g, '-').toLowerCase()}`

  return (
    <>
      <label htmlFor={toggleId} className={`menu-toggle ${value ? 'active' : ''} ${variant}`}>
        <div className="label-content">
          {icon && <span className="icon">{icon}</span>}
          <span className="text">{label}</span>
        </div>
        <div className={`toggle-switch ${value ? 'on' : ''}`}>
          <div className={`knob ${value ? 'on' : ''}`} />
        </div>
        <input
          id={toggleId}
          type="checkbox"
          checked={value}
          onChange={(e) => onChange(e.target.checked)}
          style={{ display: 'none' }}
        />
      </label>
      <style>{`
        .menu-toggle {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 10px 14px;
          background: #ffffff;
          border: 1px solid #d1d5db;
          border-radius: 8px;
          cursor: pointer;
          transition: all 0.2s ease;
          width: 100%;
          box-sizing: border-box;
          color: #374151;
          font-family: inherit;
          box-shadow: 0 1px 2px rgba(0,0,0,0.05);
          gap: 16px;
        }

        /* Prominent Variant (Dark) */
        .menu-toggle.prominent {
          background: #18191b; /* Dark background */
          border-color: #27272a;
          color: #ffffff;
        }
        .menu-toggle.prominent:hover {
          background: #27272a;
          border-color: #3f3f46;
        }

        /* Default Hover */
        .menu-toggle:not(.prominent):hover {
          background: #f9fafb;
          border-color: #9ca3af;
          transform: translateY(-1px);
          box-shadow: 0 2px 4px rgba(0,0,0,0.08);
        }

        .menu-toggle.active {
          /* background: #ecfdf5; Removed generic active background for consistent theme */
          /* border-color: #10b981; Keep border? */
        }
        
        /* Prominent Active: Keep Dark background, maybe subtle tint? */
        .menu-toggle.prominent.active {
            background: #18191b;
            border-color: #3f3f46;
        }

        .label-content {
          display: flex;
          align-items: center;
          gap: 8px;
          font-weight: 500;
          flex: 1;
        }

        .icon {
          display: flex;
          color: #6b7280;
        }
        
         /* Update Icon color dynamically if needed via CSS? */
         .menu-toggle.prominent .icon {
            color: #10b981;
         }

        .toggle-switch {
          width: 36px;
          height: 20px;
          background: #e5e7eb;
          border-radius: 999px;
          position: relative;
          transition: background-color 0.2s ease;
          flex-shrink: 0;
        }
        
        .toggle-switch.on {
          background: #10b981;
        }

        .knob {
          position: absolute;
          left: 2px;
          top: 2px;
          width: 16px;
          height: 16px;
          background: white;
          border-radius: 50%;
          transition: transform 0.2s cubic-bezier(0.4, 0.0, 0.2, 1);
          transform: translateX(0);
          box-shadow: 0 1px 2px rgba(0,0,0,0.1);
        }
        
        .knob.on {
          transform: translateX(16px);
        }
      `}</style>
    </>
  )
}
