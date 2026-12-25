import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Copy,
  CopyMinus,
  Download,
  FileCode2,
  FileJson,
  FilePlus,
  Folder,
  FolderOpen,
  FolderPlus,
  MoreHorizontal,
  Pencil,
  Play,
  RotateCw,
  Save,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import type { MukCodeFile } from '@mukanda/core';
import type { ProjectBundle, RecentWorkspaceEntry } from '../types/ide';
import { ContextMenu, type ContextMenuItem } from './ContextMenu';

interface Props {
  projects: ProjectBundle[];
  activeProject: ProjectBundle | null;
  recents?: RecentWorkspaceEntry[];
  activeFilePath: string;
  dirtyFiles: Set<string>;
  onSelectProject: (projectId: string) => void;
  onOpenFolder?: () => void;
  onCreateWorkspaceFolder?: () => void;
  onCloseFolder?: () => void;
  onOpenRecent?: (entry: RecentWorkspaceEntry) => void;
  onDuplicateProject: (projectId: string) => void;
  onDeleteProject: (projectId: string) => void;
  onSelectFile: (path: string) => void;
  onCreateFile: (name: string, parentFolder?: string) => void;
  onCreateFolder: (name: string, parentFolder?: string) => void;
  onRenameFolder: (oldPath: string, newName: string) => void;
  onDeleteFolder: (folderPath: string) => void;
  onRenameFile: (oldPath: string, newName: string) => void;
  onDuplicateFile: (path: string) => void;
  onDeleteFile: (path: string) => void;
  onSaveFile: (path: string) => void;
  onSetEntryFile: (path: string) => void;
  onDownloadFile: (file: MukCodeFile) => void;
  onDownloadProjectFile: () => void;
  onImportFiles: (files: FileList) => void;
  onRefresh: () => void;
}

interface FolderNode {
  kind: 'folder';
  name: string;
  path: string;
  children: TreeNode[];
}

interface FileNode {
  kind: 'file';
  name: string;
  path: string;
  file: MukCodeFile;
}

type TreeNode = FolderNode | FileNode;

function buildTree(files: MukCodeFile[], explicitFolders: string[]): TreeNode[] {
  const rootFolders = new Map<string, FolderNode>();
  const allFolders = new Map<string, FolderNode>();
  const rootFiles: FileNode[] = [];

  const ensureFolder = (folderPath: string): FolderNode => {
    const existing = allFolders.get(folderPath);
    if (existing) return existing;
    const parts = folderPath.split('/');
    const name = parts[parts.length - 1];
    const node: FolderNode = { kind: 'folder', name, path: folderPath, children: [] };
    allFolders.set(folderPath, node);
    if (parts.length === 1) {
      rootFolders.set(name, node);
    } else {
      const parentPath = parts.slice(0, -1).join('/');
      const parent = ensureFolder(parentPath);
      if (!parent.children.some((c) => c.kind === 'folder' && c.path === folderPath)) {
        parent.children.push(node);
      }
    }
    return node;
  };

  for (const f of explicitFolders) {
    const clean = f.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
    if (clean) ensureFolder(clean);
  }

  for (const file of files) {
    const rel = (file.path || file.name).replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
    const parts = rel.split('/');
    const fileName = parts[parts.length - 1];
    const fileNode: FileNode = { kind: 'file', name: fileName, path: rel, file };
    if (parts.length === 1) {
      rootFiles.push(fileNode);
    } else {
      const parentPath = parts.slice(0, -1).join('/');
      const parent = ensureFolder(parentPath);
      parent.children.push(fileNode);
    }
  }

  const sortNodes = (nodes: TreeNode[]): TreeNode[] => {
    nodes.sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === 'folder' ? -1 : 1;
      return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    });
    for (const n of nodes) {
      if (n.kind === 'folder') sortNodes(n.children);
    }
    return nodes;
  };

  return sortNodes([...rootFolders.values(), ...rootFiles]);
}

export const SidebarExplorer: React.FC<Props> = ({
  projects,
  activeProject,
  recents = [],
  activeFilePath,
  dirtyFiles,
  onSelectProject,
  onOpenFolder,
  onCreateWorkspaceFolder,
  onCloseFolder,
  onOpenRecent,
  onDuplicateProject,
  onDeleteProject,
  onSelectFile,
  onCreateFile,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onRenameFile,
  onDuplicateFile,
  onDeleteFile,
  onSaveFile,
  onSetEntryFile,
  onDownloadFile,
  onDownloadProjectFile,
  onImportFiles,
  onRefresh,
}) => {
  const [rootExpanded, setRootExpanded] = useState(true);
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(() => new Set());
  const [selectedFolder, setSelectedFolder] = useState<string>('');
  const [creating, setCreating] = useState<{ kind: 'file' | 'folder'; parent: string } | null>(null);
  const [createValue, setCreateValue] = useState('');
  const [renaming, setRenaming] = useState<{ kind: 'file' | 'folder'; path: string } | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; items: ContextMenuItem[] } | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const tree = useMemo(
    () =>
      activeProject
        ? buildTree(activeProject.files, activeProject.project.folders ?? [])
        : [],
    [activeProject]
  );

  // Auto-expand folders containing the active file
  useEffect(() => {
    if (!activeFilePath.includes('/')) return;
    const parts = activeFilePath.split('/').slice(0, -1);
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      for (let i = 0; i < parts.length; i++) {
        next.add(parts.slice(0, i + 1).join('/'));
      }
      return next;
    });
  }, [activeFilePath]);

  // Empty "No Folder Opened" state — exact VS Code UX
  if (!activeProject) {
    return (
      <div className="vsc-explorer">
        <input
          ref={importInputRef}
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
        <div className="vsc-explorer-titlebar">
          <span>Explorador</span>
        </div>

        <div className="vsc-no-folder">
          <div className="vsc-no-folder-title">Nenhuma pasta aberta</div>
          <p className="vsc-no-folder-desc">
            Ainda não abriu nenhuma pasta no dispositivo. Abra uma pasta existente ou crie uma nova para começar.
          </p>
          <button
            type="button"
            className="vsc-primary-btn"
            onClick={() => onOpenFolder?.()}
          >
            <FolderOpen size={14} /> Abrir Pasta
          </button>
          <button
            type="button"
            className="vsc-secondary-btn"
            onClick={() => onCreateWorkspaceFolder?.()}
          >
            <FolderPlus size={14} /> Criar Nova Pasta
          </button>

          {recents.length > 0 && (
            <div className="vsc-no-folder-recents">
              <div className="vsc-no-folder-recents-title">Recentes</div>
              {recents.slice(0, 5).map((r) => (
                <button
                  key={`${r.id}-${r.path}`}
                  type="button"
                  className="vsc-no-folder-recent-item"
                  onClick={() => onOpenRecent?.(r)}
                  title={r.path}
                >
                  <Folder size={13} color="#c0a06a" />
                  <span className="vsc-recent-name">{r.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  const toggleFolder = (folderPath: string) => {
    setSelectedFolder(folderPath);
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folderPath)) next.delete(folderPath);
      else next.add(folderPath);
      return next;
    });
  };

  const startCreating = (kind: 'file' | 'folder', parent = selectedFolder) => {
    setRootExpanded(true);
    setRenaming(null);
    if (parent) {
      setExpandedFolders((prev) => new Set(prev).add(parent));
    }
    setCreating({ kind, parent });
    setCreateValue('');
  };

  const commitCreate = () => {
    if (!creating) return;
    const trimmed = createValue.trim();
    if (trimmed) {
      if (creating.kind === 'file') {
        onCreateFile(trimmed, creating.parent);
      } else {
        onCreateFolder(trimmed, creating.parent);
        const full = creating.parent ? `${creating.parent}/${trimmed}` : trimmed;
        setExpandedFolders((prev) => new Set(prev).add(full));
      }
    }
    setCreating(null);
    setCreateValue('');
  };

  const commitRename = () => {
    if (!renaming) return;
    const trimmed = renameValue.trim();
    const currentLeaf = renaming.path.split('/').pop() ?? renaming.path;
    if (trimmed && trimmed !== currentLeaf) {
      if (renaming.kind === 'file') {
        onRenameFile(renaming.path, trimmed);
      } else {
        onRenameFolder(renaming.path, trimmed);
      }
    }
    setRenaming(null);
    setRenameValue('');
  };

  const collapseAll = () => {
    setExpandedFolders(new Set());
    setSelectedFolder('');
  };

  const folderHasDirty = (folderPath: string): boolean => {
    for (const d of dirtyFiles) {
      if (d.startsWith(`${folderPath}/`)) return true;
    }
    return false;
  };

  const openOverflowMenu = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const items: ContextMenuItem[] = [
      ...(onOpenFolder
        ? [{ id: 'open-folder', label: 'Abrir outra pasta...', icon: <FolderOpen size={13} />, onSelect: onOpenFolder }]
        : []),
      ...(onCreateWorkspaceFolder
        ? [{ id: 'new-folder-ws', label: 'Criar nova pasta de projecto...', icon: <FolderPlus size={13} />, onSelect: onCreateWorkspaceFolder }]
        : []),
      {
        id: 'import',
        label: 'Abrir ficheiros do dispositivo...',
        icon: <Upload size={13} />,
        separatorBefore: Boolean(onOpenFolder || onCreateWorkspaceFolder),
        onSelect: () => importInputRef.current?.click(),
      },
      {
        id: 'dl-proj',
        label: `Guardar ${activeProject.project.name}.mukproj`,
        icon: <Download size={13} />,
        onSelect: onDownloadProjectFile,
      },
      ...(onCloseFolder
        ? [{ id: 'close-folder', label: 'Fechar pasta', icon: <Trash2 size={13} />, separatorBefore: true, onSelect: onCloseFolder }]
        : []),
      {
        id: 'dup-proj',
        label: 'Duplicar projecto actual',
        icon: <Copy size={13} />,
        onSelect: () => onDuplicateProject(activeProject.project.id),
      },
    ];
    if (projects.length > 1) {
      items.push(
        ...projects
          .filter((p) => p.project.id !== activeProject.project.id)
          .map((p, idx) => ({
            id: `switch-${p.project.id}`,
            label: `Mudar para ${p.project.name}`,
            icon: <FolderOpen size={13} />,
            separatorBefore: idx === 0,
            onSelect: () => onSelectProject(p.project.id),
          }))
      );
      items.push({
        id: 'del-proj',
        label: 'Eliminar projecto actual',
        icon: <Trash2 size={13} />,
        danger: true,
        separatorBefore: true,
        onSelect: () => onDeleteProject(activeProject.project.id),
      });
    }
    setCtxMenu({ x: rect.left - 140, y: rect.bottom + 4, items });
  };

  const buildFileContextItems = (file: MukCodeFile): ContextMenuItem[] => [
    {
      id: 'open',
      label: 'Abrir',
      icon: <Play size={13} />,
      onSelect: () => onSelectFile(file.path),
    },
    {
      id: 'save',
      label: 'Guardar',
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
        setCreating(null);
        setRenaming({ kind: 'file', path: file.path });
        setRenameValue(file.name);
      },
    },
    {
      id: 'duplicate',
      label: 'Duplicar',
      icon: <Copy size={13} />,
      onSelect: () => onDuplicateFile(file.path),
    },
    {
      id: 'entry',
      label: 'Definir como principal',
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
      label: 'Eliminar',
      icon: <Trash2 size={13} />,
      danger: true,
      separatorBefore: true,
      disabled: activeProject.files.length <= 1,
      onSelect: () => onDeleteFile(file.path),
    },
  ];

  const buildFolderContextItems = (folderPath: string, folderName: string): ContextMenuItem[] => [
    {
      id: 'new-file-in',
      label: 'Novo ficheiro...',
      icon: <FilePlus size={13} />,
      onSelect: () => startCreating('file', folderPath),
    },
    {
      id: 'new-folder-in',
      label: 'Nova pasta...',
      icon: <FolderPlus size={13} />,
      onSelect: () => startCreating('folder', folderPath),
    },
    {
      id: 'rename-folder',
      label: 'Renomear',
      icon: <Pencil size={13} />,
      separatorBefore: true,
      onSelect: () => {
        setCreating(null);
        setRenaming({ kind: 'folder', path: folderPath });
        setRenameValue(folderName);
      },
    },
    {
      id: 'delete-folder',
      label: 'Eliminar pasta',
      icon: <Trash2 size={13} />,
      danger: true,
      separatorBefore: true,
      onSelect: () => onDeleteFolder(folderPath),
    },
  ];

  const renderInlineInput = (depth: number, kind: 'file' | 'folder', value: string, onChange: (v: string) => void, onCommit: () => void, onCancel: () => void) => (
    <div
      className="vsc-tree-row vsc-tree-editing"
      style={{ paddingLeft: 10 + depth * 14 }}
      onClick={(e) => e.stopPropagation()}
    >
      <span className="vsc-row-icon">
        {kind === 'folder' ? (
          <Folder size={14} color="#dcb67a" />
        ) : (
          <FileCode2 size={14} color="#4c8dff" />
        )}
      </span>
      <input
        className="vsc-inline-input"
        placeholder={kind === 'file' ? 'nome.muk' : 'nome-da-pasta'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onCommit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') onCommit();
          if (e.key === 'Escape') onCancel();
        }}
        autoFocus
      />
    </div>
  );

  const renderNodes = (nodes: TreeNode[], depth: number, parentPath: string): React.ReactNode => {
    const items: React.ReactNode[] = [];

    // Show inline creation input at the top of this folder (VS Code behavior)
    if (creating && creating.parent === parentPath) {
      items.push(
        <React.Fragment key={`__creating_${parentPath}_${creating.kind}`}>
          {renderInlineInput(
            depth,
            creating.kind,
            createValue,
            setCreateValue,
            commitCreate,
            () => setCreating(null)
          )}
        </React.Fragment>
      );
    }

    for (const node of nodes) {
      if (node.kind === 'folder') {
        const isOpen = expandedFolders.has(node.path);
        const isSelected = selectedFolder === node.path;
        const isRenamingThis = renaming?.kind === 'folder' && renaming.path === node.path;
        const hasDirty = folderHasDirty(node.path);

        if (isRenamingThis) {
          items.push(
            <React.Fragment key={`__ren_dir_${node.path}`}>
              {renderInlineInput(depth, 'folder', renameValue, setRenameValue, commitRename, () => setRenaming(null))}
            </React.Fragment>
          );
          continue;
        }

        items.push(
          <React.Fragment key={`dir:${node.path}`}>
            <div
              className={`vsc-tree-row ${isSelected ? 'selected-folder' : ''}`}
              style={{ paddingLeft: 6 + depth * 14 }}
              onClick={() => toggleFolder(node.path)}
              onContextMenu={(e) => {
                e.preventDefault();
                setSelectedFolder(node.path);
                setCtxMenu({ x: e.clientX, y: e.clientY, items: buildFolderContextItems(node.path, node.name) });
              }}
            >
              <span className="vsc-chevron">
                {isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              </span>
              <span className="vsc-row-icon">
                {isOpen ? (
                  <FolderOpen size={14} color="#dcb67a" />
                ) : (
                  <Folder size={14} color="#c0a06a" />
                )}
              </span>
              <span className="vsc-row-label">{node.name}</span>
              {hasDirty && <span className="vsc-dirty-dot" title="Contém alterações não guardadas" />}
            </div>
            {isOpen && (
              <div className="vsc-tree-children">
                <span className="vsc-indent-guide" style={{ left: 12 + depth * 14 }} />
                {renderNodes(node.children, depth + 1, node.path)}
              </div>
            )}
          </React.Fragment>
        );
      } else {
        const isActive = node.path === activeFilePath;
        const isDirty = dirtyFiles.has(node.path);
        const isEntry = activeProject.project.entryFile === node.path;
        const isRenamingThis = renaming?.kind === 'file' && renaming.path === node.path;

        if (isRenamingThis) {
          items.push(
            <React.Fragment key={`__ren_file_${node.path}`}>
              {renderInlineInput(depth, 'file', renameValue, setRenameValue, commitRename, () => setRenaming(null))}
            </React.Fragment>
          );
          continue;
        }

        items.push(
          <div
            key={`file:${node.path}`}
            className={`vsc-tree-row ${isActive ? 'active' : ''}`}
            style={{ paddingLeft: 20 + depth * 14 }}
            onClick={() => {
              const parent = node.path.includes('/') ? node.path.slice(0, node.path.lastIndexOf('/')) : '';
              setSelectedFolder(parent);
              onSelectFile(node.path);
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              setCtxMenu({ x: e.clientX, y: e.clientY, items: buildFileContextItems(node.file) });
            }}
          >
            <span className="vsc-row-icon">
              <FileCode2 size={14} color={isActive ? '#6aa8ff' : '#4c8dff'} />
            </span>
            <span className={`vsc-row-label ${isDirty ? 'is-dirty' : ''}`}>
              {node.name}
            </span>
            {isEntry && !isDirty && (
              <span className="vsc-entry-tag" title="Ficheiro principal">M</span>
            )}
            {isDirty && <span className="vsc-dirty-dot" title="Alterações não guardadas" />}
          </div>
        );
      }
    }

    return items;
  };

  const hasRootDirty = dirtyFiles.size > 0;

  return (
    <div className="vsc-explorer">
      {/* Hidden input for importing files from overflow menu */}
      <input
        ref={importInputRef}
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

      {/* Top VS Code EXPLORER Header */}
      <div className="vsc-explorer-titlebar">
        <span>Explorador</span>
        <button
          type="button"
          className="vsc-action-btn"
          title="Mais acções"
          onClick={openOverflowMenu}
        >
          <MoreHorizontal size={15} />
        </button>
      </div>

      {/* Collapsible Root Folder Section with the 4 classic VS Code icons */}
      <div
        className="vsc-section-header"
        onClick={() => {
          setSelectedFolder('');
          setRootExpanded((v) => !v);
        }}
      >
        <div className="vsc-section-title">
          {rootExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          <span>{activeProject.project.name}</span>
          {!rootExpanded && hasRootDirty && <span className="vsc-dirty-dot" />}
        </div>

        <div className="vsc-section-actions" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            className="vsc-action-btn"
            title="Novo ficheiro..."
            onClick={() => startCreating('file', selectedFolder)}
          >
            <FilePlus size={14} />
          </button>
          <button
            type="button"
            className="vsc-action-btn"
            title="Nova pasta..."
            onClick={() => startCreating('folder', selectedFolder)}
          >
            <FolderPlus size={14} />
          </button>
          <button
            type="button"
            className="vsc-action-btn"
            title="Actualizar explorador"
            onClick={onRefresh}
          >
            <RotateCw size={13} />
          </button>
          <button
            type="button"
            className="vsc-action-btn"
            title="Recolher pastas"
            onClick={collapseAll}
          >
            <CopyMinus size={13} />
          </button>
        </div>
      </div>

      {/* Pure VS Code File & Folder Tree */}
      {rootExpanded && (
        <div
          className="vsc-tree-scroll"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedFolder('');
          }}
        >
          {renderNodes(tree, 0, '')}

          {/* Project manifest file at bottom, just like package.json in VS Code */}
          <div
            className="vsc-tree-row vsc-manifest-row"
            style={{ paddingLeft: 20 }}
            title="Configuração do projecto (clique para descarregar cópia)"
            onClick={onDownloadProjectFile}
          >
            <span className="vsc-row-icon">
              <FileJson size={14} color="#8bc34a" />
            </span>
            <span className="vsc-row-label">{activeProject.project.name}.mukproj</span>
          </div>
        </div>
      )}

      {ctxMenu && (
        <ContextMenu
          x={ctxMenu.x}
          y={ctxMenu.y}
          items={ctxMenu.items}
          onClose={() => setCtxMenu(null)}
        />
      )}
    </div>
  );
};
