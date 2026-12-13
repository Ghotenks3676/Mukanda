import React, { useEffect, useRef, useState } from 'react';
import type { ContextMenuItem } from './ContextMenu';

export interface MenuDefinition {
  id: string;
  label: string;
  items: ContextMenuItem[];
}

interface Props {
  menus: MenuDefinition[];
}

export const MenuBar: React.FC<Props> = ({ menus }) => {
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenuId(null);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuId(null);
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, []);

  return (
    <nav className="menubar" ref={barRef} aria-label="Menu principal">
      {menus.map((menu) => {
        const isOpen = openMenuId === menu.id;
        return (
          <div key={menu.id} className="menu-trigger-wrap">
            <button
              type="button"
              className={`menu-trigger ${isOpen ? 'open' : ''}`}
              onClick={() => setOpenMenuId(isOpen ? null : menu.id)}
              onMouseEnter={() => {
                if (openMenuId !== null) setOpenMenuId(menu.id);
              }}
            >
              {menu.label}
            </button>
            {isOpen && (
              <div className="menu-dropdown">
                {menu.items.map((item) => (
                  <React.Fragment key={item.id}>
                    {item.separatorBefore && <div className="menu-separator" />}
                    <button
                      type="button"
                      className="menu-item"
                      disabled={item.disabled}
                      style={item.danger ? { color: 'var(--status-err)' } : undefined}
                      onClick={() => {
                        item.onSelect();
                        setOpenMenuId(null);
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
            )}
          </div>
        );
      })}
    </nav>
  );
};
