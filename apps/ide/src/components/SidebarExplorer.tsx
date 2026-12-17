import React, { useState } from 'react';
import {
  Copy,
  Download,
  FileCode2,
  FilePlus2,
  FolderOpen,
  FolderPlus,
  MoreVertical,
  Pencil,
  Play,
  Save,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import { getLanguageProfile } from '@mukanda/core';
import type { MukCodeFile } from '@mukanda/core';
import type { ProjectBundle } from '../types/ide';
import { ContextMenu, type ContextMenuItem } from './ContextMenu';
import { SelectMenu } from './ui/Controls';

interface Props {
  projects: ProjectBundle[];
  activeProject: ProjectBundle;
  activeFilePath: string;
  dirtyFiles: Set<string>;
  onSelectProject: (projectId: string) => void;
  onOpenNewProjectDialog: () => void;
  onDuplicateProject: (projectId: string) => void;
  onDeleteProject: (projectId: string) => void;
  onSelectFile: (path: string) => void;
  onOpenNewFileDialog: () => void;
  onRenameFile: (oldPath: string, newName: string) => void;
  onDuplicateFile: (path: string) => void;
  onDeleteFile: (path: string) => void;
  onSaveFile: (path: string) => void;
  onSetEntryFile: (path: string) => void;
  onDownloadFile: (file: MukCodeFile) => void;
  onDownloadProjectFile: () => void;
  onImportFiles: (files: FileList) => void;
}

export const SidebarExplorer: React.FC<Props> = ({
  projects,
  activeProject,
  activeFilePath,
  dirtyFiles,
  onSelectProject,
  onOpenNewProjectDialog,
  onDuplicateProject,
  onDeleteProject,
  onSelectFile,
  onOpenNewFileDialog,
  onRenameFile,
  onDuplicateFile,
  onDeleteFile,
  onSaveFile,
  onSetEntryFile,
  onDownloadFile,
  onDownloadProjectFile,
  onImportFiles,
}) => {
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; file: MukCodeFile } | null>(null);

  const commitRename = (oldPath: string) => {
    const trimmed = renameValue.trim();
    if (trimmed && trimmed !== oldPath) {
      onRenameFile(oldPath, trimmed);
    }
    setRenamingPath(null);
  };

  const openFileContextMenu = (x: number, y: number, file: MukCodeFile) => {
    setCtxMenu({ x, y, file });
  };

  const buildContextItems = (file: MukCodeFile): ContextMenuItem[] => [
    {
      id: 'open',
      label: 'Abrir no editor',
      icon: <Play size={13} />,
      onSelect: () => onSelectFile(file.path),
    },
    {
      id: 'save',
      label: 'Guardar ficheiro',
      icon: <Save size={13} />,
      shortcut: 'Ctrl+S',
      onSelect: () => onSaveFile(file.path),
    },
    {
      id: 'rename',
      label: 'Renomear',
      icon: <Pencil size={13} />,
      separatorBefore: true,
      onSelect: () => {
        setRenamingPath(file.path);
        setRenameValue(file.name);
      },
    },
    {
      id: 'duplicate',
      label: 'Duplicar ficheiro',
      icon: <Copy size={13} />,
      onSelect: () => onDuplicateFile(file.path),
    },
    {
      id: 'entry',
      label: 'Definir como ficheiro principal',
      icon: <Star size={13} />,
      disabled: activeProject.project.entryFile === file.path,
      onSelect: () => onSetEntryFile(file.path),
    },
    {
      id: 'download',
      label: 'Guardar cópia (.muk)',
      icon: <Download size={13} />,
      onSelect: () => onDownloadFile(file),
    },
    {
      id: 'delete',
      label: 'Eliminar ficheiro',
      icon: <Trash2 size={13} />,
      danger: true,
      separatorBefore: true,
      disabled: activeProject.files.length <= 1,
      onSelect: () => onDeleteFile(file.path),
    },
  ];

  const langProfile = getLanguageProfile(activeProject.project.programmingLanguage);

  return (
    <>
      <div className="sidebar-header">
        <span>Explorador</span>
        <div style={{ display: 'flex', gap: 2 }}>
          <button
            className="tab-close"
            title="Novo ficheiro (.muk)"
            onClick={onOpenNewFileDialog}
          >
            <FilePlus2 size={14} />
          </button>
          <button
            className="tab-close"
            title="Novo projecto (.mukproj)"
            onClick={onOpenNewProjectDialog}
          >
            <FolderPlus size={14} />
          </button>
        </div>
      </div>

      <div className="sidebar-content">
        <div className="sidebar-section">
          <div className="sidebar-section-title">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <FolderOpen size={12} /> Projecto activo
            </span>
            <div style={{ display: 'flex', gap: 2 }}>
              <button
                className="tab-close"
                title="Duplicar projecto"
                onClick={() => onDuplicateProject(activeProject.project.id)}
              >
                <Copy size={12} />
              </button>
              <button
                className="tab-close"
                title="Guardar cópia de .mukproj"
                onClick={onDownloadProjectFile}
              >
                <Download size={12} />
              </button>
              {projects.length > 1 && (
                <button
                  className="tab-close"
                  title="Eliminar projecto"
                  onClick={() => onDeleteProject(activeProject.project.id)}
                >
                  <Trash2 size={12} />
                </button>
              )}
            </div>
          </div>

          <SelectMenu
            value={activeProject.project.id}
            onChange={onSelectProject}
            ariaLabel="Seleccionar projecto"
            options={projects.map((b) => ({
              value: b.project.id,
              label: b.project.name,
              sublabel: `${getLanguageProfile(b.project.programmingLanguage).name} · ${b.files.length} ficheiro(s)`,
            }))}
          />
        </div>

        <div className="sidebar-section" style={{ flex: 1 }}>
          <div className="sidebar-section-title">
            <span>Ficheiros (.muk)</span>
            <label
              className="tab-close"
              title="Abrir ficheiros .muk ou .mukproj do dispositivo"
              style={{ cursor: 'pointer', fontSize: 11 }}
            >
              <Upload size={12} /> Abrir
              <input
                type="file"
                accept=".muk,.mukproj,.json"
                multiple
                style={{ display: 'none' }}
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    onImportFiles(e.target.files);
                    e.target.value = '';
                  }
                }}
              />
            </label>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {activeProject.files.map((file) => {
              const isActive = file.path === activeFilePath;
              const isDirty = dirtyFiles.has(file.path);
              const isEntry = activeProject.project.entryFile === file.path;
              return (
                <div
                  key={file.path}
                  className={`file-row ${isActive ? 'active' : ''}`}
                  onClick={() => onSelectFile(file.path)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    openFileContextMenu(e.clientX, e.clientY, file);
                  }}
                >
                  {renamingPath === file.path ? (
                    <input
                      className="field-input"
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      onBlur={() => commitRename(file.path)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitRename(file.path);
                        if (e.key === 'Escape') setRenamingPath(null);
                      }}
                      onClick={(e) => e.stopPropagation()}
                      autoFocus
                    />
                  ) : (
                    <>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                        <FileCode2 size={14} color={isActive ? 'var(--accent)' : 'var(--text-muted)'} style={{ flexShrink: 0 }} />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {file.name}
                        </span>
                        {isDirty && <span className="tab-dirty-dot" title="Alterações não guardadas" />}
                        {isEntry && (
                          <span
                            title="Ficheiro principal"
                            style={{ fontSize: 10, color: 'var(--text-muted)' }}
                          >
                            ★
                          </span>
                        )}
                      </div>
                      <div className="file-row-actions" onClick={(e) => e.stopPropagation()}>
                        {isDirty && (
                          <button
                            className="tab-close"
                            title="Guardar ficheiro"
                            onClick={() => onSaveFile(file.path)}
                          >
                            <Save size={12} />
                          </button>
                        )}
                        <button
                          className="tab-close"
                          title="Mais opções"
                          onClick={(e) => {
                            const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                            openFileContextMenu(rect.left, rect.bottom + 4, file);
                          }}
                        >
                          <MoreVertical size={13} />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="sidebar-footer">
          <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 2 }}>
            {activeProject.project.name}.mukproj
          </div>
          <div className="kv-list">
            <div className="kv-row">
              <span>Linguagem</span>
              <strong>{langProfile.name}</strong>
            </div>
            <div className="kv-row">
              <span>Dependências</span>
              <strong>{activeProject.project.dependencies.length}</strong>
            </div>
          </div>
        </div>
      </div>

      {ctxMenu && (
        <ContextMenu
          x={ctxMenu.x}
          y={ctxMenu.y}
          items={buildContextItems(ctxMenu.file)}
          onClose={() => setCtxMenu(null)}
        />
      )}
    </>
  );
};
