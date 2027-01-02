import { invoke } from '@tauri-apps/api/core';
import type { MukCodeFile, MukProjFile, NationalLanguagePack, ProgrammingLanguageId } from '@mukanda/core';
import { DEFAULT_NATIONAL_LANGUAGES } from '@mukanda/core';
import type {
  FileHistoryEntry,
  HostToolchainInfo,
  IdePreferences,
  LearningProgress,
  ProjectBundle,
  RecentWorkspaceEntry,
} from '../types/ide';

const LS_PROJECTS_KEY = 'kisoneku.projects.v2';
const LS_ACTIVE_PROJECT_KEY = 'kisoneku.activeProjectId.v2';
const LS_DIR_PREFS_KEY = 'kisoneku.dirPrefs.v1';
const LS_RECENTS_KEY = 'kisoneku.recents.v1';
const LS_LEXICONS_KEY = 'kisoneku.lexicons.v1';
const LS_PREFS_KEY = 'kisoneku.prefs.v2';
const LS_PROGRESS_KEY = 'kisoneku.progress.v1';
const LS_HISTORY_KEY = 'kisoneku.history.v1';

// In-memory FileSystemDirectoryHandle map for File System Access API (Chrome/Edge web mode)
const browserDirHandles = new Map<string, FileSystemDirectoryHandle>();

export const DEFAULT_PREFS: IdePreferences = {
  theme: 'kisoneku-dark',
  customColors: {},
  compactMode: false,
  platformMode: 'auto',
  fontSize: 14,
  tabSize: 2,
  autoFormatOnSave: false,
  showInlineHints: true,
  showWelcomeOnStartup: true,
  autoSave: false,
  wordWrap: false,
  showLineNumbers: true,
  minimap: false,
  autoOpenConsoleOnRun: true,
  autoOpenProblemsOnError: true,
  autoCheckUpdates: true,
  autoUpdate: false,
  sidebarOpen: true,
  sidebarWidth: 268,
  bottomOpen: false,
  bottomHeight: 210,
};

export const DEFAULT_PROGRESS: LearningProgress = {
  completedExercises: [],
  completedTutorials: [],
  totalRuns: 0,
  lastActivityAt: new Date().toISOString(),
};

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export function supportsBrowserDirPicker(): boolean {
  return typeof window !== 'undefined' && typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';
}

export async function probeHostServer(): Promise<HostToolchainInfo> {
  if (isTauriRuntime()) {
    try {
      const info = await invoke<{
        platform: string;
        workspaceRoot: string;
        dotnetVersion: string | null;
        pythonVersion: string | null;
      }>('get_host_info');
      return {
        serverOnline: true,
        isTauri: true,
        platform: info.platform,
        workspaceRoot: info.workspaceRoot,
        dotnetVersion: info.dotnetVersion,
        pythonVersion: info.pythonVersion,
      };
    } catch {
      return {
        serverOnline: true,
        isTauri: true,
        platform: typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent) ? 'android' : 'windows',
        workspaceRoot: null,
        dotnetVersion: null,
        pythonVersion: null,
      };
    }
  }

  try {
    const res = await fetch('/api/health', { signal: AbortSignal.timeout(2500) });
    if (!res.ok) throw new Error('offline');
    const data = await res.json();
    return {
      serverOnline: true,
      isTauri: false,
      platform: data.platform ?? 'win32',
      workspaceRoot: data.workspaceRoot ?? null,
      dotnetVersion: data.dotnetVersion ?? null,
      pythonVersion: data.pythonVersion ?? null,
    };
  } catch {
    return {
      serverOnline: false,
      isTauri: false,
      platform: typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent) ? 'android' : 'browser',
      workspaceRoot: null,
      dotnetVersion: null,
      pythonVersion: null,
    };
  }
}

/**
 * Loads only REAL user-created/opened workspaces.
 * Never injects fake/starter demo projects — starts blank like VS Code!
 */
export async function loadProjects(serverOnline: boolean): Promise<ProjectBundle[]> {
  if (isTauriRuntime()) {
    try {
      const list = await invoke<ProjectBundle[]>('list_projects');
      if (Array.isArray(list)) {
        return list;
      }
    } catch {
      // fall through
    }
  } else if (serverOnline) {
    try {
      const res = await fetch('/api/projects');
      if (res.ok) {
        const list = (await res.json()) as ProjectBundle[];
        if (Array.isArray(list)) {
          return list;
        }
      }
    } catch {
      // fall through
    }
  }

  try {
    const raw = localStorage.getItem(LS_PROJECTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ProjectBundle[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore corrupt cache
  }
  return [];
}

/**
 * Opens native OS folder picker (Tauri desktop) and returns the selected absolute path.
 */
export async function pickFolderNative(title = 'Abrir Pasta'): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  try {
    const picked = await invoke<string | null>('pick_folder_dialog', { title });
    return picked ?? null;
  } catch {
    return null;
  }
}

interface StoredDirPrefs {
  programmingLanguage: ProgrammingLanguageId;
  nationalLanguageId: string;
  variantId: string;
  entryFile?: string;
  dependencies?: string[];
}

export function loadDirPrefs(rootKey: string): StoredDirPrefs | null {
  try {
    const raw = localStorage.getItem(LS_DIR_PREFS_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, StoredDirPrefs>;
    return map[rootKey] ?? null;
  } catch {
    return null;
  }
}

export function saveDirPrefs(rootKey: string, prefs: StoredDirPrefs) {
  try {
    const raw = localStorage.getItem(LS_DIR_PREFS_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, StoredDirPrefs>) : {};
    map[rootKey] = prefs;
    localStorage.setItem(LS_DIR_PREFS_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function applyStoredDirPrefs(bundle: ProjectBundle): ProjectBundle {
  const key = bundle.rootPath || bundle.project.rootPath;
  if (!key) return bundle;
  const saved = loadDirPrefs(key);
  if (!saved) return bundle;
  return {
    ...bundle,
    project: {
      ...bundle.project,
      programmingLanguage: saved.programmingLanguage ?? bundle.project.programmingLanguage,
      nationalLanguageId: saved.nationalLanguageId ?? bundle.project.nationalLanguageId,
      variantId: saved.variantId ?? bundle.project.variantId,
      entryFile: saved.entryFile ?? bundle.project.entryFile,
      dependencies: saved.dependencies ?? bundle.project.dependencies,
    },
  };
}

/**
 * Opens a real directory path on disk (Tauri desktop or desktop-server).
 */
export async function openDirectoryAtPath(
  dirPath: string,
  serverOnline: boolean
): Promise<ProjectBundle> {
  if (isTauriRuntime()) {
    const bundle = await invoke<ProjectBundle>('open_directory', { path: dirPath });
    return applyStoredDirPrefs(bundle);
  }
  if (serverOnline) {
    const res = await fetch('/api/fs/open-dir', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: dirPath }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? 'Falha ao abrir pasta.');
    return applyStoredDirPrefs(data as ProjectBundle);
  }
  throw new Error('Acesso directo por caminho não disponível neste navegador.');
}

async function readBrowserDirectoryRecursive(
  dirHandle: FileSystemDirectoryHandle,
  prefix = '',
  files: MukCodeFile[] = [],
  folders: string[] = []
): Promise<{ files: MukCodeFile[]; folders: string[]; mukproj: MukProjFile | null }> {
  let mukproj: MukProjFile | null = null;
  const IGNORED = new Set(['.git', 'node_modules', 'target', 'dist', '.vite', '.gradle', 'build', '__pycache__']);
  const ALLOWED = new Set([
    'muk', 'py', 'cs', 'alg', 'por', 'txt', 'md', 'json', 'toml', 'yaml', 'yml', 'xml', 'csv',
    'js', 'jsx', 'ts', 'tsx', 'html', 'css', 'sql', 'sh', 'cmd', 'bat', 'ps1', 'log', 'ini', 'rs',
  ]);

  const iter = (dirHandle as unknown as {
    values: () => AsyncIterable<FileSystemHandle>;
  }).values();

  for await (const entry of iter) {
    if (files.length >= 400) break;
    if (entry.kind === 'directory') {
      if (IGNORED.has(entry.name)) continue;
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      folders.push(rel);
      const sub = await readBrowserDirectoryRecursive(
        entry as FileSystemDirectoryHandle,
        rel,
        files,
        folders
      );
      if (sub.mukproj && !mukproj) mukproj = sub.mukproj;
    } else if (entry.kind === 'file') {
      const fh = entry as FileSystemFileHandle;
      if (entry.name.endsWith('.mukproj')) {
        if (!prefix) {
          try {
            const text = await (await fh.getFile()).text();
            mukproj = JSON.parse(text) as MukProjFile;
          } catch {
            // ignore
          }
        }
        continue;
      }
      const dot = entry.name.lastIndexOf('.');
      const ext = dot > 0 ? entry.name.slice(dot + 1).toLowerCase() : '';
      // Allow extensionless files (e.g. `teste`) and supported text extensions
      if (ext && !ALLOWED.has(ext)) continue;
      try {
        const f = await fh.getFile();
        if (f.size > 2 * 1024 * 1024) continue;
        const content = await f.text();
        if (content.slice(0, 512).includes('\0')) continue;
        const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
        files.push({
          path: rel,
          name: entry.name,
          content,
          updatedAt: new Date(f.lastModified).toISOString(),
        });
      } catch {
        // ignore unreadable
      }
    }
  }
  return { files, folders, mukproj };
}

/**
 * Opens a real directory from the user's device using File System Access API (Web/Chromium).
 */
export async function pickDirectoryBrowser(): Promise<ProjectBundle | null> {
  if (!supportsBrowserDirPicker()) return null;
  const picker = (window as unknown as {
    showDirectoryPicker: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<FileSystemDirectoryHandle>;
  }).showDirectoryPicker;
  const handle = await picker({ mode: 'readwrite' });
  const { files, folders, mukproj } = await readBrowserDirectoryRecursive(handle);
  const now = new Date().toISOString();
  const id = mukproj?.id ?? `browser-${handle.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  browserDirHandles.set(id, handle);

  const project: MukProjFile = mukproj ?? {
    format: 'mukproj',
    version: '1.0',
    id,
    name: handle.name,
    description: `Pasta aberta do dispositivo: ${handle.name}`,
    programmingLanguage: 'python',
    nationalLanguageId: 'kimbundu',
    variantId: 'kimbundu-luanda',
    entryFile: files.find((f) => f.name.endsWith('.muk'))?.path ?? files[0]?.path ?? '',
    folders,
    dependencies: [],
    settings: { fontSize: 14, tabSize: 2, autoFormatOnSave: false, showInlineHints: true },
    createdAt: now,
    updatedAt: now,
  };
  project.folders = Array.from(new Set([...(project.folders ?? []), ...folders])).sort();

  return {
    project,
    files: files.sort((a, b) => a.path.localeCompare(b.path)),
    rootPath: handle.name,
    storageMode: 'browser-handle',
  };
}

/**
 * Writes a single file directly to the real device directory handle (Chromium Web).
 */
async function writeBrowserFile(projectId: string, relPath: string, content: string): Promise<boolean> {
  const rootHandle = browserDirHandles.get(projectId);
  if (!rootHandle) return false;
  try {
    const parts = relPath.replace(/\\/g, '/').split('/').filter(Boolean);
    const fileName = parts.pop();
    if (!fileName) return false;
    let dir = rootHandle;
    for (const seg of parts) {
      dir = await dir.getDirectoryHandle(seg, { create: true });
    }
    const fh = await dir.getFileHandle(fileName, { create: true });
    const writable = await fh.createWritable();
    await writable.write(content);
    await writable.close();
    return true;
  } catch {
    return false;
  }
}

export async function createWorkspaceOnDisk(opts: {
  parentPath: string;
  folderName: string;
  programmingLanguage: ProgrammingLanguageId;
  nationalLanguageId: string;
  variantId: string;
  starterFileName?: string;
  starterContent?: string;
}): Promise<ProjectBundle> {
  const now = new Date().toISOString();
  const slug = opts.folderName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const project: MukProjFile = {
    format: 'mukproj',
    version: '1.0',
    id: `proj-${slug}-${Date.now().toString().slice(-4)}`,
    name: opts.folderName,
    description: `Projecto ${opts.folderName} criado na Kisonéku IDE.`,
    programmingLanguage: opts.programmingLanguage,
    nationalLanguageId: opts.nationalLanguageId,
    variantId: opts.variantId,
    entryFile: opts.starterFileName ?? '',
    folders: [],
    dependencies: ['mukanda.matematica'],
    settings: { fontSize: 14, tabSize: 2, autoFormatOnSave: false, showInlineHints: true },
    createdAt: now,
    updatedAt: now,
  };

  return await invoke<ProjectBundle>('create_workspace_folder', {
    parentPath: opts.parentPath,
    folderName: opts.folderName,
    project,
    starterFileName: opts.starterFileName ?? null,
    starterContent: opts.starterContent ?? null,
    writeManifest: false,
  });
}

export async function saveFileToDevice(
  bundle: ProjectBundle,
  relPath: string,
  content: string,
  serverOnline: boolean
): Promise<boolean> {
  if (bundle.storageMode === 'browser-handle') {
    return writeBrowserFile(bundle.project.id, relPath, content);
  }
  if (bundle.rootPath) {
    if (isTauriRuntime()) {
      try {
        await invoke('save_directory_file', { rootPath: bundle.rootPath, relPath, content });
        return true;
      } catch {
        return false;
      }
    }
    if (serverOnline) {
      try {
        const res = await fetch('/api/fs/save-file', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rootPath: bundle.rootPath, relPath, content }),
        });
        return res.ok;
      } catch {
        return false;
      }
    }
  }
  return saveProjectToServer(bundle);
}

export async function createSubfolderOnDevice(
  bundle: ProjectBundle,
  relPath: string,
  serverOnline: boolean
): Promise<boolean> {
  if (bundle.storageMode === 'browser-handle') {
    const rootHandle = browserDirHandles.get(bundle.project.id);
    if (!rootHandle) return false;
    try {
      let dir = rootHandle;
      for (const seg of relPath.split('/').filter(Boolean)) {
        dir = await dir.getDirectoryHandle(seg, { create: true });
      }
      return true;
    } catch {
      return false;
    }
  }
  if (bundle.rootPath) {
    if (isTauriRuntime()) {
      try {
        await invoke('create_directory_entry', { rootPath: bundle.rootPath, relPath });
        return true;
      } catch {
        return false;
      }
    }
    if (serverOnline) {
      try {
        const res = await fetch('/api/fs/mkdir', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rootPath: bundle.rootPath, relPath }),
        });
        return res.ok;
      } catch {
        return false;
      }
    }
  }
  return false;
}

export async function renameEntryOnDevice(
  bundle: ProjectBundle,
  oldRel: string,
  newRel: string,
  serverOnline: boolean
): Promise<boolean> {
  if (bundle.rootPath) {
    if (isTauriRuntime()) {
      try {
        await invoke('rename_directory_entry', { rootPath: bundle.rootPath, oldRel, newRel });
        return true;
      } catch {
        return false;
      }
    }
    if (serverOnline) {
      try {
        const res = await fetch('/api/fs/rename', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rootPath: bundle.rootPath, oldRel, newRel }),
        });
        return res.ok;
      } catch {
        return false;
      }
    }
  }
  return false;
}

export async function deleteEntryOnDevice(
  bundle: ProjectBundle,
  relPath: string,
  serverOnline: boolean
): Promise<boolean> {
  if (bundle.rootPath) {
    if (isTauriRuntime()) {
      try {
        await invoke('delete_directory_entry', { rootPath: bundle.rootPath, relPath });
        return true;
      } catch {
        return false;
      }
    }
    if (serverOnline) {
      try {
        const res = await fetch('/api/fs/delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rootPath: bundle.rootPath, relPath }),
        });
        return res.ok;
      } catch {
        return false;
      }
    }
  }
  return false;
}

export async function saveProjectToServer(bundle: ProjectBundle): Promise<boolean> {
  // For real user folders on disk or browser directory handles, store language/profile prefs
  // inside the IDE storage without creating an unwanted .mukproj file inside the user's folder.
  if (bundle.storageMode === 'disk' || bundle.storageMode === 'browser-handle' || bundle.rootPath) {
    const key = bundle.rootPath || bundle.project.rootPath;
    if (key) {
      saveDirPrefs(key, {
        programmingLanguage: bundle.project.programmingLanguage,
        nationalLanguageId: bundle.project.nationalLanguageId,
        variantId: bundle.project.variantId,
        entryFile: bundle.project.entryFile,
        dependencies: bundle.project.dependencies,
      });
    }
    return true;
  }
  if (isTauriRuntime()) {
    try {
      await invoke('save_project', { bundle });
      return true;
    } catch {
      return false;
    }
  }
  try {
    const res = await fetch(`/api/projects/${encodeURIComponent(bundle.project.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bundle),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function deleteProjectOnServer(projectId: string): Promise<void> {
  if (isTauriRuntime()) {
    try {
      await invoke('delete_project', { projectId });
    } catch {
      // ignore
    }
    return;
  }
  try {
    await fetch(`/api/projects/${encodeURIComponent(projectId)}`, { method: 'DELETE' });
  } catch {
    // ignore
  }
}

export async function saveExportedFileNative(
  fileName: string,
  code: string
): Promise<{ ok: boolean; savedPath?: string }> {
  if (isTauriRuntime()) {
    try {
      const savedPath = await invoke<string>('save_exported_file', { fileName, code });
      return { ok: true, savedPath };
    } catch {
      return { ok: false };
    }
  }
  try {
    const res = await fetch('/api/export-save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileName, code }),
    });
    if (!res.ok) return { ok: false };
    const data = await res.json();
    return { ok: true, savedPath: data.savedPath };
  } catch {
    return { ok: false };
  }
}

export async function verifyCSharpNative(
  code: string
): Promise<{ ok: boolean; message: string }> {
  if (isTauriRuntime()) {
    try {
      return await invoke<{ ok: boolean; message: string }>('verify_csharp_code', { code });
    } catch (err) {
      return { ok: false, message: String(err) };
    }
  }
  try {
    const res = await fetch('/api/toolchain/verify-csharp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    });
    const data = await res.json();
    return {
      ok: Boolean(data.ok),
      message: data.message ?? (data.ok ? 'Compilação C# concluída sem erros.' : 'Falha na compilação.'),
    };
  } catch {
    return {
      ok: false,
      message: 'Não foi possível contactar o servidor local para validação .NET.',
    };
  }
}

export function persistProjectsLocal(bundles: ProjectBundle[]) {
  try {
    localStorage.setItem(LS_PROJECTS_KEY, JSON.stringify(bundles));
  } catch {
    // quota exceeded
  }
}

export function loadActiveProjectId(): string | null {
  return localStorage.getItem(LS_ACTIVE_PROJECT_KEY);
}

export function saveActiveProjectId(id: string | null) {
  if (!id) localStorage.removeItem(LS_ACTIVE_PROJECT_KEY);
  else localStorage.setItem(LS_ACTIVE_PROJECT_KEY, id);
}

export function loadRecentWorkspaces(): RecentWorkspaceEntry[] {
  try {
    const raw = localStorage.getItem(LS_RECENTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as RecentWorkspaceEntry[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

export function recordRecentWorkspace(entry: RecentWorkspaceEntry): RecentWorkspaceEntry[] {
  const existing = loadRecentWorkspaces().filter(
    (r) => !(r.path === entry.path && r.id === entry.id)
  );
  const next = [entry, ...existing].slice(0, 12);
  localStorage.setItem(LS_RECENTS_KEY, JSON.stringify(next));
  return next;
}

export function removeRecentWorkspace(id: string): RecentWorkspaceEntry[] {
  const next = loadRecentWorkspaces().filter((r) => r.id !== id);
  localStorage.setItem(LS_RECENTS_KEY, JSON.stringify(next));
  return next;
}

export function loadLexicons(): NationalLanguagePack[] {
  try {
    const raw = localStorage.getItem(LS_LEXICONS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as NationalLanguagePack[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  return DEFAULT_NATIONAL_LANGUAGES;
}

export function saveLexicons(packs: NationalLanguagePack[]) {
  localStorage.setItem(LS_LEXICONS_KEY, JSON.stringify(packs));
}

export function loadPrefs(): IdePreferences {
  try {
    const raw = localStorage.getItem(LS_PREFS_KEY);
    if (raw) return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
  } catch {
    // ignore
  }
  return DEFAULT_PREFS;
}

export function savePrefs(prefs: IdePreferences) {
  localStorage.setItem(LS_PREFS_KEY, JSON.stringify(prefs));
}

export function loadProgress(): LearningProgress {
  try {
    const raw = localStorage.getItem(LS_PROGRESS_KEY);
    if (raw) return { ...DEFAULT_PROGRESS, ...JSON.parse(raw) };
  } catch {
    // ignore
  }
  return DEFAULT_PROGRESS;
}

export function saveProgress(progress: LearningProgress) {
  localStorage.setItem(LS_PROGRESS_KEY, JSON.stringify(progress));
}

export function loadHistory(): FileHistoryEntry[] {
  try {
    const raw = localStorage.getItem(LS_HISTORY_KEY);
    if (raw) return JSON.parse(raw) as FileHistoryEntry[];
  } catch {
    // ignore
  }
  return [];
}

export function saveHistory(entries: FileHistoryEntry[]) {
  localStorage.setItem(LS_HISTORY_KEY, JSON.stringify(entries.slice(0, 80)));
}

export function downloadTextFile(fileName: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}
