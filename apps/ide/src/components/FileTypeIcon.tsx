import React from 'react';
import { getFileExtension, isDotfile } from '../utils/fileTypes';

interface FileIconProps {
  fileName: string;
  size?: number;
  active?: boolean;
}

const ICON_BASE = '/material-icons';

function resolveFileIconName(fileName: string): string | null {
  const lower = (fileName.split(/[\\/]/).pop() ?? fileName).toLowerCase();

  // Exact filenames (VS Code Material Icon Theme conventions)
  if (lower === 'readme.md' || lower === 'readme.txt' || lower === 'readme') return 'readme';
  if (lower === 'license' || lower === 'license.md' || lower === 'license.txt') return 'license';
  if (lower === 'package.json' || lower === 'package-lock.json') return 'nodejs';
  if (lower === 'tsconfig.json' || lower.startsWith('tsconfig.')) return 'tsconfig';
  if (lower === 'vite.config.ts' || lower === 'vite.config.js' || lower === 'vite.config.mjs') return 'vite';
  if (lower === 'tauri.conf.json' || lower === 'tauri.macos.conf.json' || lower === 'tauri.windows.conf.json') return 'tauri';
  if (lower === 'cargo.toml' || lower === 'cargo.lock') return 'rust';
  if (lower === 'dockerfile' || lower.startsWith('docker-compose')) return 'docker';
  if (lower === '.gitignore' || lower === '.gitattributes' || lower === '.gitmodules') return 'git';
  if (lower === '.env' || lower.startsWith('.env.')) return 'settings';
  if (lower === 'favicon.svg' || lower === 'favicon.ico') return 'favicon';
  if (lower === 'manifest.webmanifest' || lower === 'manifest.json') return 'tune';

  const ext = getFileExtension(lower);

  // Múkanda (.muk or extensionless code file) -> bespoke Múkanda emblem
  if (ext === 'muk' || (ext === '' && !isDotfile(lower))) return null;
  if (isDotfile(lower)) return 'settings';

  // Compound suffixes
  if (lower.endsWith('.d.ts')) return 'typescript-def';
  if (lower.endsWith('.js.map') || lower.endsWith('.ts.map')) return 'javascript-map';

  const extMap: Record<string, string> = {
    py: 'python',
    pyw: 'python',
    ipynb: 'python',
    cs: 'csharp',
    csx: 'csharp',
    csproj: 'visualstudio',
    sln: 'visualstudio',
    xaml: 'xaml',
    java: 'java',
    jar: 'java',
    kt: 'kotlin',
    kts: 'kotlin',
    swift: 'swift',
    dart: 'dart',
    lua: 'lua',
    pl: 'perl',
    r: 'r',
    go: 'go',
    php: 'php',
    rb: 'ruby',
    rs: 'rust',
    c: 'c',
    h: 'c',
    cpp: 'cpp',
    cc: 'cpp',
    cxx: 'cpp',
    hpp: 'hpp',
    js: 'javascript',
    mjs: 'javascript',
    cjs: 'javascript',
    jsx: 'react',
    ts: 'typescript',
    mts: 'typescript',
    cts: 'typescript',
    tsx: 'react_ts',
    vue: 'vue',
    svelte: 'svelte',
    html: 'html',
    htm: 'html',
    css: 'css',
    scss: 'sass',
    sass: 'sass',
    less: 'css',
    json: 'json',
    jsonc: 'json',
    json5: 'json',
    webmanifest: 'tune',
    yaml: 'yaml',
    yml: 'yaml',
    toml: 'toml',
    xml: 'xml',
    ini: 'settings',
    cfg: 'settings',
    conf: 'settings',
    properties: 'settings',
    md: 'markdown',
    mdx: 'markdown',
    txt: 'document',
    log: 'log',
    csv: 'table',
    tsv: 'table',
    sql: 'database',
    db: 'database',
    sqlite: 'database',
    sh: 'console',
    bash: 'console',
    zsh: 'console',
    fish: 'console',
    cmd: 'console',
    bat: 'console',
    ps1: 'powershell',
    psm1: 'powershell',
    psd1: 'powershell',
    png: 'image',
    jpg: 'image',
    jpeg: 'image',
    gif: 'image',
    webp: 'image',
    bmp: 'image',
    ico: 'image',
    svg: 'svg',
    mp4: 'video',
    webm: 'video',
    mkv: 'video',
    mov: 'video',
    mp3: 'audio',
    wav: 'audio',
    ogg: 'audio',
    flac: 'audio',
    pdf: 'pdf',
    doc: 'word',
    docx: 'word',
    ppt: 'powerpoint',
    pptx: 'powerpoint',
    zip: 'zip',
    rar: 'zip',
    '7z': 'zip',
    tar: 'zip',
    gz: 'zip',
    exe: 'exe',
    msi: 'exe',
    dll: 'dll',
    apk: 'android',
    aab: 'android',
    gradle: 'gradle',
    mukproj: 'tune',
  };

  return extMap[ext] ?? 'file';
}

export const FileTypeIcon: React.FC<FileIconProps> = ({ fileName, size = 16 }) => {
  const iconName = resolveFileIconName(fileName);

  // Bespoke vector icon for Múkanda (.muk / extensionless) files
  if (iconName === null) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        style={{ flexShrink: 0, display: 'block' }}
        aria-hidden="true"
      >
        <rect x="2" y="2" width="20" height="20" rx="5" fill="#2563EB" fillOpacity="0.18" stroke="#60A5FA" strokeWidth="1.6" />
        <path
          d="M7 16.5V7.5L12 12.6L17 7.5V16.5"
          stroke="#60A5FA"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  return (
    <img
      src={`${ICON_BASE}/${iconName}.svg`}
      alt=""
      width={size}
      height={size}
      draggable={false}
      style={{
        width: size,
        height: size,
        flexShrink: 0,
        display: 'block',
        objectFit: 'contain',
      }}
      onError={(e) => {
        const img = e.currentTarget;
        if (!img.dataset.fallback) {
          img.dataset.fallback = '1';
          img.src = `${ICON_BASE}/file.svg`;
        }
      }}
    />
  );
};

interface FolderIconProps {
  name: string;
  open?: boolean;
  size?: number;
}

function resolveFolderIconBase(name: string): string {
  const lower = name.toLowerCase().trim();
  if (lower === 'src' || lower === 'source' || lower === 'codigo' || lower === 'código') return 'folder-src';
  if (lower === 'app' || lower === 'apps') return 'folder-app';
  if (lower === 'components' || lower === 'componentes' || lower === 'ui') return 'folder-components';
  if (lower === 'test' || lower === 'tests' || lower === 'testes' || lower === '__tests__') return 'folder-test';
  if (lower === 'doc' || lower === 'docs' || lower === 'documentacao' || lower === 'referencias') return 'folder-docs';
  if (lower === 'img' || lower === 'image' || lower === 'images' || lower === 'imagens' || lower === 'assets' || lower === 'icons') return 'folder-images';
  if (lower === 'script' || lower === 'scripts' || lower === 'tools') return 'folder-scripts';
  if (lower === 'config' || lower === 'configs' || lower === 'settings' || lower === '.vscode') return 'folder-config';
  if (lower === 'lib' || lower === 'libs' || lower === 'packages') return 'folder-lib';
  if (lower === 'public' || lower === 'static') return 'folder-public';
  if (lower === 'style' || lower === 'styles' || lower === 'css') return 'folder-css';
  if (lower === 'util' || lower === 'utils' || lower === 'helpers') return 'folder-utils';
  if (lower === 'theme' || lower === 'themes' || lower === 'temas') return 'folder-theme';
  if (lower === '.github' || lower === 'github') return 'folder-github';
  if (lower === 'android') return 'folder-android';
  if (lower === 'node_modules') return 'folder-node';
  if (lower === 'dist' || lower === 'out' || lower === 'build' || lower === 'target') return 'folder-dist';
  if (lower === 'core' || lower === 'mukanda-core') return 'folder-core';
  if (lower === 'db' || lower === 'database' || lower === 'data' || lower === 'dados') return 'folder-database';
  if (lower === 'archive' || lower === 'backup' || lower === 'backups') return 'folder-archive';
  return 'folder-base';
}

export const FolderTypeIcon: React.FC<FolderIconProps> = ({ name, open = false, size = 16 }) => {
  const base = resolveFolderIconBase(name);
  const file = open ? `${base}-open.svg` : `${base}.svg`;

  return (
    <img
      src={`${ICON_BASE}/${file}`}
      alt=""
      width={size}
      height={size}
      draggable={false}
      style={{
        width: size,
        height: size,
        flexShrink: 0,
        display: 'block',
        objectFit: 'contain',
      }}
      onError={(e) => {
        const img = e.currentTarget;
        if (!img.dataset.fallback) {
          img.dataset.fallback = '1';
          img.src = `${ICON_BASE}/${open ? 'folder-base-open.svg' : 'folder-base.svg'}`;
        }
      }}
    />
  );
};
