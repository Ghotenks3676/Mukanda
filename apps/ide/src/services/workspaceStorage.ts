import { invoke } from '@tauri-apps/api/core';
import type { MukCodeFile, MukProjFile, NationalLanguagePack } from '@mukanda/core';
import { DEFAULT_NATIONAL_LANGUAGES } from '@mukanda/core';
import type {
  FileHistoryEntry,
  HostToolchainInfo,
  IdePreferences,
  LearningProgress,
  ProjectBundle,
} from '../types/ide';

const LS_PROJECTS_KEY = 'kisoneku.projects.v1';
const LS_ACTIVE_PROJECT_KEY = 'kisoneku.activeProjectId.v1';
const LS_LEXICONS_KEY = 'kisoneku.lexicons.v1';
const LS_PREFS_KEY = 'kisoneku.prefs.v1';
const LS_PROGRESS_KEY = 'kisoneku.progress.v1';
const LS_HISTORY_KEY = 'kisoneku.history.v1';

export const DEFAULT_PREFS: IdePreferences = {
  theme: 'kisoneku-dark',
  platformMode: 'auto',
  fontSize: 14,
  tabSize: 2,
  autoFormatOnSave: false,
  showInlineHints: true,
  sidebarOpen: true,
  sidebarWidth: 268,
  bottomOpen: true,
  bottomHeight: 205,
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

export function createStarterProjectBundle(): ProjectBundle {
  const now = new Date().toISOString();
  const project: MukProjFile = {
    format: 'mukproj',
    version: '1.0',
    id: 'proj-mukanda-inicio',
    name: 'PrimeiroProjecto',
    description: 'Projecto inicial da Kisonéku IDE em Kimbundu.',
    programmingLanguage: 'python',
    nationalLanguageId: 'kimbundu',
    variantId: 'kimbundu-luanda',
    entryFile: 'principal.muk',
    dependencies: ['mukanda.matematica'],
    settings: {
      fontSize: 14,
      tabSize: 2,
      autoFormatOnSave: false,
      showInlineHints: true,
    },
    createdAt: now,
    updatedAt: now,
  };

  const files: MukCodeFile[] = [
    {
      path: 'principal.muk',
      name: 'principal.muk',
      updatedAt: now,
      content: `mukanda "SaudacaoMukanda"
# Escreva em língua nacional e execute sem precisar de sintaxe convencional

kusoneka("Olá mundo! Bem-vindo à Kisonéku IDE.")

kulunda nome: kizuelu = "Luanda"
kulunda nota: monde = 16

mbe nota >= 14 kuyantika
  kusoneka("Excelente desempenho em", nome)
mukua kuyantika
  kusoneka("Continue a praticar!")
kuzuba
`,
    },
    {
      path: 'tabuada.muk',
      name: 'tabuada.muk',
      updatedAt: now,
      content: `mukanda "TabuadaKimbundu"
kuzombela "mukanda.matematica"

kulunda base: monde = 5
kusoneka("Tabuada do", base)

kulandula i = 1..5 kuyantika
  kusoneka(base, "x", i, "=", base * i)
kuzuba

kusoneka("Raiz de 81 =", raiz(81))
`,
    },
  ];

  return { project, files };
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
    const res = await fetch('/api/health', { signal: AbortSignal.timeout(4000) });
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

export async function loadProjects(serverOnline: boolean): Promise<ProjectBundle[]> {
  if (isTauriRuntime()) {
    try {
      const list = await invoke<ProjectBundle[]>('list_projects');
      if (Array.isArray(list) && list.length > 0) {
        localStorage.setItem(LS_PROJECTS_KEY, JSON.stringify(list));
        return list;
      }
    } catch {
      // Fallback below
    }
  } else if (serverOnline) {
    try {
      const res = await fetch('/api/projects');
      if (res.ok) {
        const list = (await res.json()) as ProjectBundle[];
        if (Array.isArray(list) && list.length > 0) {
          localStorage.setItem(LS_PROJECTS_KEY, JSON.stringify(list));
          return list;
        }
      }
    } catch {
      // Fallback to localStorage
    }
  }

  try {
    const raw = localStorage.getItem(LS_PROJECTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ProjectBundle[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        if (serverOnline) {
          await Promise.all(parsed.map((b) => saveProjectToServer(b)));
        }
        return parsed;
      }
    }
  } catch {
    // ignore corrupt cache
  }

  const starter = [createStarterProjectBundle()];
  localStorage.setItem(LS_PROJECTS_KEY, JSON.stringify(starter));
  if (serverOnline) {
    await saveProjectToServer(starter[0]);
  }
  return starter;
}

export async function saveProjectToServer(bundle: ProjectBundle): Promise<boolean> {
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
  localStorage.setItem(LS_PROJECTS_KEY, JSON.stringify(bundles));
}

export function loadActiveProjectId(): string | null {
  return localStorage.getItem(LS_ACTIVE_PROJECT_KEY);
}

export function saveActiveProjectId(id: string) {
  localStorage.setItem(LS_ACTIVE_PROJECT_KEY, id);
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
