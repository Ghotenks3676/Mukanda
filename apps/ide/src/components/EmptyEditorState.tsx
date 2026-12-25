import React from 'react';
import { Code2 } from 'lucide-react';

interface Props {
  onShowCommands: () => void;
  onOpenRecent: () => void;
  onOpenFile: () => void;
  onOpenFolder: () => void;
  onNewFile: () => void;
}

export const EmptyEditorState: React.FC<Props> = ({
  onShowCommands,
  onOpenRecent,
  onOpenFile,
  onOpenFolder,
  onNewFile,
}) => {
  const rows: { label: string; keys: string[]; onClick: () => void }[] = [
    { label: 'Mostrar Todos os Comandos', keys: ['Ctrl', 'Shift', 'P'], onClick: onShowCommands },
    { label: 'Ir para Ficheiro / Recente', keys: ['Ctrl', 'P'], onClick: onOpenRecent },
    { label: 'Novo Ficheiro', keys: ['Ctrl', 'N'], onClick: onNewFile },
    { label: 'Abrir Ficheiro', keys: ['Ctrl', 'O'], onClick: onOpenFile },
    { label: 'Abrir Pasta', keys: ['Ctrl', 'K', 'Ctrl', 'O'], onClick: onOpenFolder },
  ];

  return (
    <div className="vsc-empty-editor">
      <div className="vsc-empty-watermark" aria-hidden="true">
        <Code2 size={140} strokeWidth={1.1} />
      </div>

      <div className="vsc-empty-shortcuts">
        {rows.map((r) => (
          <button key={r.label} type="button" className="vsc-shortcut-row" onClick={r.onClick}>
            <span className="vsc-shortcut-label">{r.label}</span>
            <span className="vsc-shortcut-keys">
              {r.keys.map((k, idx) => (
                <React.Fragment key={idx}>
                  {idx === 2 && <span className="vsc-key-sep"> </span>}
                  <kbd className="vsc-kbd">{k}</kbd>
                  {idx < r.keys.length - 1 && idx !== 1 && <span className="vsc-key-plus">+</span>}
                </React.Fragment>
              ))}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
};
