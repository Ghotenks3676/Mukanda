import React from 'react';
import {
  BookText,
  Database,
  File,
  FileCode2,
  FileImage,
  FileJson,
  FileSliders,
  FileSpreadsheet,
  FileTerminal,
  FileText,
  Folder,
  FolderCode,
  FolderCog,
  FolderGit2,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  TestTube2,
} from 'lucide-react';
import { getFileExtension, isDotfile } from '../utils/fileTypes';

interface FileIconProps {
  fileName: string;
  size?: number;
  active?: boolean;
}

const BADGE_STYLE_BASE: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  borderRadius: 4,
  fontFamily: 'var(--font-mono)',
  fontWeight: 700,
  letterSpacing: '-0.03em',
  flexShrink: 0,
  lineHeight: 1,
};

export const FileTypeIcon: React.FC<FileIconProps> = ({ fileName, size = 15, active = false }) => {
  const lower = (fileName.split(/[\\/]/).pop() ?? fileName).toLowerCase();
  const ext = getFileExtension(lower);

  // Special named files
  if (lower === 'readme.md' || lower === 'readme') {
    return <BookText size={size} color="#60a5fa" style={{ flexShrink: 0 }} />;
  }
  if (lower === 'license' || lower === 'license.md' || lower === 'license.txt') {
    return <FileText size={size} color="#fbbf24" style={{ flexShrink: 0 }} />;
  }
  if (isDotfile(lower)) {
    return <FileSliders size={size} color="#94a3b8" style={{ flexShrink: 0 }} />;
  }

  // Múkanda (.muk or extensionless code file)
  if (ext === 'muk' || ext === '') {
    return (
      <span
        style={{
          ...BADGE_STYLE_BASE,
          width: size + 1,
          height: size + 1,
          fontSize: Math.max(8, Math.round(size * 0.56)),
          background: active ? 'rgba(76, 141, 255, 0.24)' : 'rgba(76, 141, 255, 0.14)',
          color: active ? '#8ab8ff' : '#5b9dff',
          border: '1px solid rgba(76, 141, 255, 0.3)',
        }}
        title="Ficheiro Múkanda"
      >
        M
      </span>
    );
  }

  // Compact language badges
  const badgeMap: Record<string, { label: string; color: string; bg: string; border: string }> = {
    py: { label: 'Py', color: '#60a5fa', bg: 'rgba(59, 130, 246, 0.15)', border: 'rgba(59, 130, 246, 0.35)' },
    cs: { label: 'C#', color: '#c084fc', bg: 'rgba(168, 85, 247, 0.16)', border: 'rgba(168, 85, 247, 0.35)' },
    alg: { label: 'Vg', color: '#34d399', bg: 'rgba(52, 211, 153, 0.15)', border: 'rgba(52, 211, 153, 0.35)' },
    por: { label: 'Pt', color: '#2dd4bf', bg: 'rgba(45, 212, 191, 0.15)', border: 'rgba(45, 212, 191, 0.35)' },
    js: { label: 'JS', color: '#facc15', bg: 'rgba(250, 204, 21, 0.14)', border: 'rgba(250, 204, 21, 0.35)' },
    mjs: { label: 'JS', color: '#facc15', bg: 'rgba(250, 204, 21, 0.14)', border: 'rgba(250, 204, 21, 0.35)' },
    jsx: { label: 'JX', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.15)', border: 'rgba(56, 189, 248, 0.35)' },
    ts: { label: 'TS', color: '#3b82f6', bg: 'rgba(59, 130, 246, 0.16)', border: 'rgba(59, 130, 246, 0.35)' },
    tsx: { label: 'TX', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.16)', border: 'rgba(56, 189, 248, 0.35)' },
    html: { label: 'H', color: '#fb923c', bg: 'rgba(251, 146, 60, 0.15)', border: 'rgba(251, 146, 60, 0.35)' },
    htm: { label: 'H', color: '#fb923c', bg: 'rgba(251, 146, 60, 0.15)', border: 'rgba(251, 146, 60, 0.35)' },
    css: { label: '#', color: '#60a5fa', bg: 'rgba(96, 165, 250, 0.15)', border: 'rgba(96, 165, 250, 0.35)' },
    rs: { label: 'Rs', color: '#f97316', bg: 'rgba(249, 115, 22, 0.15)', border: 'rgba(249, 115, 22, 0.35)' },
    c: { label: 'C', color: '#93c5fd', bg: 'rgba(147, 197, 253, 0.15)', border: 'rgba(147, 197, 253, 0.35)' },
    cpp: { label: 'C+', color: '#818cf8', bg: 'rgba(129, 140, 248, 0.15)', border: 'rgba(129, 140, 248, 0.35)' },
    java: { label: 'Jv', color: '#f87171', bg: 'rgba(248, 113, 113, 0.15)', border: 'rgba(248, 113, 113, 0.35)' },
  };

  if (badgeMap[ext]) {
    const b = badgeMap[ext];
    return (
      <span
        style={{
          ...BADGE_STYLE_BASE,
          width: size + 2,
          height: size + 1,
          fontSize: Math.max(7.5, Math.round(size * 0.5)),
          background: b.bg,
          color: b.color,
          border: `1px solid ${b.border}`,
        }}
      >
        {b.label}
      </span>
    );
  }

  switch (ext) {
    case 'json':
    case 'jsonc':
      return <FileJson size={size} color="#fbbf24" style={{ flexShrink: 0 }} />;
    case 'md':
    case 'mdx':
      return <BookText size={size} color="#60a5fa" style={{ flexShrink: 0 }} />;
    case 'txt':
    case 'log':
      return <FileText size={size} color="#94a3b8" style={{ flexShrink: 0 }} />;
    case 'toml':
    case 'yaml':
    case 'yml':
    case 'ini':
    case 'cfg':
    case 'conf':
    case 'xml':
      return <FileSliders size={size} color="#fb923c" style={{ flexShrink: 0 }} />;
    case 'csv':
    case 'tsv':
      return <FileSpreadsheet size={size} color="#4ade80" style={{ flexShrink: 0 }} />;
    case 'sql':
    case 'db':
    case 'sqlite':
      return <Database size={size} color="#38bdf8" style={{ flexShrink: 0 }} />;
    case 'sh':
    case 'bash':
    case 'zsh':
    case 'cmd':
    case 'bat':
    case 'ps1':
      return <FileTerminal size={size} color="#22d3ee" style={{ flexShrink: 0 }} />;
    case 'png':
    case 'jpg':
    case 'jpeg':
    case 'gif':
    case 'svg':
    case 'webp':
    case 'ico':
      return <FileImage size={size} color="#e879f9" style={{ flexShrink: 0 }} />;
    case 'pdf':
      return <FileText size={size} color="#f87171" style={{ flexShrink: 0 }} />;
    case 'zip':
    case 'tar':
    case 'gz':
    case '7z':
      return <Layers size={size} color="#f59e0b" style={{ flexShrink: 0 }} />;
    case 'mukproj':
      return <FileCode2 size={size} color="#8bc34a" style={{ flexShrink: 0 }} />;
    default:
      return <File size={size} color="#8b95a5" style={{ flexShrink: 0 }} />;
  }
};

interface FolderIconProps {
  name: string;
  open?: boolean;
  size?: number;
}

export const FolderTypeIcon: React.FC<FolderIconProps> = ({ name, open = false, size = 15 }) => {
  const lower = name.toLowerCase();
  if (lower === 'src' || lower === 'codigo' || lower === 'código' || lower === 'lib' || lower === 'app') {
    return <FolderCode size={size} color={open ? '#60a5fa' : '#4c8dff'} style={{ flexShrink: 0 }} />;
  }
  if (lower === 'tests' || lower === 'test' || lower === 'testes') {
    return <TestTube2 size={size - 1} color="#34d399" style={{ flexShrink: 0 }} />;
  }
  if (lower === 'assets' || lower === 'images' || lower === 'imagens' || lower === 'img' || lower === 'icons') {
    return open ? (
      <FolderOpen size={size} color="#e879f9" style={{ flexShrink: 0 }} />
    ) : (
      <ImageIcon size={size - 1} color="#d946ef" style={{ flexShrink: 0 }} />
    );
  }
  if (lower === 'config' || lower === 'settings' || lower === '.github' || lower === 'scripts') {
    return <FolderCog size={size} color="#fb923c" style={{ flexShrink: 0 }} />;
  }
  if (lower === 'docs' || lower === 'doc' || lower === 'referencias') {
    return open ? (
      <FolderOpen size={size} color="#38bdf8" style={{ flexShrink: 0 }} />
    ) : (
      <FolderGit2 size={size} color="#38bdf8" style={{ flexShrink: 0 }} />
    );
  }
  return open ? (
    <FolderOpen size={size} color="#eab308" style={{ flexShrink: 0 }} />
  ) : (
    <Folder size={size} color="#d4a348" style={{ flexShrink: 0 }} />
  );
};
