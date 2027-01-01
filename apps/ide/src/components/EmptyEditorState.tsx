import React from 'react';
import { Code2, FilePlus2, FolderOpen, FolderPlus, GraduationCap } from 'lucide-react';

interface Props {
  isMobile?: boolean;
  onShowCommands: () => void;
  onOpenRecent: () => void;
  onOpenFile: () => void;
  onOpenFolder: () => void;
  onNewFile: () => void;
  onOpenLearn?: () => void;
}

export const EmptyEditorState: React.FC<Props> = ({
  isMobile = false,
  onShowCommands,
  onOpenRecent,
  onOpenFile,
  onOpenFolder,
  onNewFile,
  onOpenLearn,
}) => {
  if (isMobile) {
    return (
      <div className="vsc-empty-editor mobile-empty">
        <div className="mobile-empty-mark" aria-hidden="true">
          <Code2 size={36} strokeWidth={1.6} />
        </div>
        <div className="mobile-empty-title">Pronto para programar</div>
        <p className="mobile-empty-desc">
          Abra uma pasta do telemóvel, crie um novo ficheiro ou explore os exemplos guiados.
        </p>
        <div className="mobile-empty-actions">
          <button type="button" className="vsc-primary-btn" onClick={onOpenFolder}>
            <FolderOpen size={15} /> Abrir Pasta
          </button>
          <button type="button" className="vsc-secondary-btn" onClick={onNewFile}>
            <FolderPlus size={15} /> Nova Pasta / Ficheiro
          </button>
          <button type="button" className="vsc-secondary-btn" onClick={onOpenFile}>
            <FilePlus2 size={15} /> Abrir Ficheiro
          </button>
          {onOpenLearn && (
            <button type="button" className="vsc-secondary-btn" onClick={onOpenLearn}>
              <GraduationCap size={15} /> Centro de Aprendizagem
            </button>
          )}
        </div>
      </div>
    );
  }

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
        <Code2 size={124} strokeWidth={1.1} />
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
