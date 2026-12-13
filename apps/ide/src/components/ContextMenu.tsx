import React, { useEffect, useRef } from 'react';

export interface ContextMenuItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  shortcut?: string;
  danger?: boolean;
  disabled?: boolean;
  separatorBefore?: boolean;
  onSelect: () => void;
}

interface Props {
  x: number;
  y: number;
  items: ContextMenuItem[];
  onClose: () => void;
}

export const ContextMenu: React.FC<Props> = ({ x, y, items, onClose }) => {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const safeLeft = Math.min(x, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 210);
  const safeTop = Math.min(y, (typeof window !== 'undefined' ? window.innerHeight : 800) - items.length * 32 - 20);

  return (
    <div
      ref={ref}
      className="context-menu"
      style={{ left: Math.max(8, safeLeft), top: Math.max(8, safeTop) }}
    >
      {items.map((item) => (
        <React.Fragment key={item.id}>
          {item.separatorBefore && <div className="menu-separator" />}
          <button
            className="menu-item"
            disabled={item.disabled}
            style={item.danger ? { color: 'var(--status-err)' } : undefined}
            onClick={() => {
              item.onSelect();
              onClose();
            }}
          >
            <span className="menu-item-label">
              {item.icon}
              <span>{item.label}</span>
            </span>
            {item.shortcut && <span className="menu-shortcut">{item.shortcut}</span>}
          </button>
        </React.Fragment>
      ))}
    </div>
  );
};
