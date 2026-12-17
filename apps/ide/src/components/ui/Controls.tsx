import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  sublabel?: string;
}

interface SelectMenuProps<T extends string = string> {
  value: T;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  ariaLabel?: string;
  compact?: boolean;
  align?: 'left' | 'right';
}

export function SelectMenu<T extends string = string>({
  value,
  options,
  onChange,
  ariaLabel,
  compact = false,
  align = 'left',
}: SelectMenuProps<T>) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const current = options.find((o) => o.value === value) ?? options[0];

  return (
    <div className="k-select-wrap" ref={wrapRef}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        className={`k-select-trigger ${compact ? 'compact' : ''} ${open ? 'open' : ''}`}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="k-select-label">{current?.label ?? ''}</span>
        <ChevronDown size={13} className={`k-select-chevron ${open ? 'rotated' : ''}`} />
      </button>

      {open && (
        <div
          role="listbox"
          className="k-select-menu"
          style={align === 'right' ? { right: 0, left: 'auto' } : undefined}
        >
          {options.map((opt) => {
            const selected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={selected}
                className={`k-select-option ${selected ? 'selected' : ''}`}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
              >
                <span className="k-select-option-text">
                  <span>{opt.label}</span>
                  {opt.sublabel && <span className="k-select-option-sub">{opt.sublabel}</span>}
                </span>
                {selected && <Check size={13} color="var(--accent)" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
}

export const ToggleSwitch: React.FC<SwitchProps> = ({ checked, onChange, label, description }) => {
  return (
    <label className="k-switch-row">
      <span className="k-switch-copy">
        <span className="k-switch-label">{label}</span>
        {description && <span className="k-switch-desc">{description}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        className={`k-switch ${checked ? 'checked' : ''}`}
        onClick={() => onChange(!checked)}
      >
        <span className="k-switch-thumb" />
      </button>
    </label>
  );
};

interface ProgressBarProps {
  value: number;
  max: number;
  label?: string;
}

export const ProgressBar: React.FC<ProgressBarProps> = ({ value, max, label }) => {
  const pct = max > 0 ? Math.min(100, Math.max(0, Math.round((value / max) * 100))) : 0;
  return (
    <div className="k-progress-wrap">
      {label && (
        <div className="k-progress-meta">
          <span>{label}</span>
          <span>
            {value}/{max} ({pct}%)
          </span>
        </div>
      )}
      <div className="k-progress-track">
        <div className="k-progress-fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
};
