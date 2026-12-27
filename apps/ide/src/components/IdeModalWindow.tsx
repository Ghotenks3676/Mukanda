import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface IdeModalWindowProps {
  open: boolean;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  maxWidth?: number;
  maxHeight?: string;
  onClose: () => void;
  children: React.ReactNode;
  headerRight?: React.ReactNode;
}

export const IdeModalWindow: React.FC<IdeModalWindowProps> = ({
  open,
  title,
  subtitle,
  icon,
  maxWidth = 1120,
  maxHeight = '88vh',
  onClose,
  children,
  headerRight,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="ide-popup-backdrop" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="ide-popup-window"
        style={{ width: `min(${maxWidth}px, 94vw)`, height: `min(820px, ${maxHeight})` }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ide-popup-header">
          <div className="ide-popup-title-group">
            {icon && <span className="ide-popup-icon">{icon}</span>}
            <div style={{ minWidth: 0 }}>
              <div className="ide-popup-title">{title}</div>
              {subtitle && <div className="ide-popup-subtitle">{subtitle}</div>}
            </div>
          </div>
          <div className="ide-popup-header-right">
            {headerRight}
            <button
              type="button"
              className="ide-popup-close"
              onClick={onClose}
              title="Fechar janela (Esc)"
              aria-label="Fechar janela"
            >
              <X size={16} />
            </button>
          </div>
        </div>
        <div className="ide-popup-body">{children}</div>
      </div>
    </div>
  );
};
