import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpCircle,
  BookOpen,
  Bug,
  CheckCircle2,
  ChevronDown,
  Code2,
  CornerDownRight,
  FileOutput,
  FilePlus2,
  FolderOpen,
  FolderPlus,
  FolderTree,
  GraduationCap,
  History,
  Info,
  Languages,
  Moon,
  MoreVertical,
  Package,
  PanelBottom,
  PanelLeft,
  Play,
  Plus,
  RotateCcw,
  Save,
  Search,
  Settings,
  SkipForward,
  Smartphone,
  Sparkles,
  Square,
  Sun,
  Terminal,
  X,
} from 'lucide-react';
import {
  DEFAULT_NATIONAL_LANGUAGES,
  MukandaVM,
  convertSourceToTarget,
  findVariant,
  formatMukandaCode,
  formatRuntimeValue,
  generateStarterCode,
  getKeywordForConcept,
  getLanguageProfile,
  validateForProfile,
} from '@mukanda/core';
import type {
  CodeExample,
  Diagnostic,
  ExecutionSnapshot,
  MukCodeFile,
  MukProjFile,
  NationalLanguagePack,
  ProgrammingLanguageId,
} from '@mukanda/core';
import { ContextMenu, type ContextMenuItem } from './components/ContextMenu';
import { EmptyEditorState } from './components/EmptyEditorState';
import { ExportModal } from './components/ExportModal';
import { FileTypeIcon } from './components/FileTypeIcon';
import { IdeModalWindow } from './components/IdeModalWindow';
import { LearnEditorTab } from './components/LearnEditorTab';
import { LibrariesModalContent } from './components/LibrariesModalContent';
import { MenuBar, type MenuDefinition } from './components/MenuBar';
import { MukandaCodeEditor, type MukandaEditorHandle } from './components/MukandaCodeEditor';
import { NewFileDialog, NewProjectDialog } from './components/ProjectDialogs';
import { SettingsEditorTab } from './components/SettingsEditorTab';
import { SidebarExplorer } from './components/SidebarExplorer';
import { type LearnTab } from './components/SidebarLearn';
import {
  SidebarDebug,
  SidebarSearch,
  translateExecutionStatus,
} from './components/SidebarSearchAndDebug';
import { TranslateEditorTab } from './components/TranslateEditorTab';
import { UpdateModal } from './components/UpdateModal';
import { WelcomeTab } from './components/WelcomeTab';
import { SelectMenu } from './components/ui/Controls';
import { getIdeTheme, hexToRgba } from './themes/ideThemes';
import {
  APP_VERSION,
  checkForUpdates,
  downloadAndInstallUpdate,
  getCurrentAppVersion,
  type UpdateCheckResult,
} from './services/updater';
import {
  buildDuplicateFileName,
  getFileTypeLabel,
  isMukandaFile,
} from './utils/fileTypes';
import {
  DEFAULT_PREFS,
  DEFAULT_PROGRESS,
  createSubfolderOnDevice,
  createWorkspaceOnDisk,
  deleteEntryOnDevice,
  deleteProjectOnServer,
  downloadTextFile,
  isTauriRuntime,
  loadActiveProjectId,
  loadHistory,
  loadLexicons,
  loadPrefs,
  loadProgress,
  loadProjects,
  loadRecentWorkspaces,
  openDirectoryAtPath,
  persistProjectsLocal,
  pickDirectoryBrowser,
  pickFolderNative,
  probeHostServer,
  recordRecentWorkspace,
  removeRecentWorkspace,
  renameEntryOnDevice,
  saveActiveProjectId,
  saveFileToDevice,
  saveHistory,
  saveLexicons,
  savePrefs,
  saveProgress,
  saveProjectToServer,
  supportsBrowserDirPicker,
} from './services/workspaceStorage';
import type {
  ActivityViewId,
  BottomDockTab,
  FileHistoryEntry,
  HostToolchainInfo,
  IdePreferences,
  LearningProgress,
  ProjectBundle,
  RecentWorkspaceEntry,
} from './types/ide';

const WELCOME_TAB = '__welcome__';
const SETTINGS_TAB = '__settings__';
const LEARN_TAB = '__learn__';
const TRANSLATE_TAB = '__translate__';

const isSpecialTabId = (p: string) =>
  p === WELCOME_TAB || p === SETTINGS_TAB || p === LEARN_TAB || p === TRANSLATE_TAB;

const INITIAL_SNAPSHOT: ExecutionSnapshot = {
  status: 'idle',
  currentLine: null,
  output: [],
  inputPrompt: null,
  variables: [],
  callStack: [],
  stepsExecuted: 0,
  error: null,
};

export const App: React.FC = () => {
  const [prefs, setPrefs] = useState<IdePreferences>(() => loadPrefs());
  const [packs, setPacks] = useState<NationalLanguagePack[]>(() => loadLexicons());
  const [progress, setProgress] = useState<LearningProgress>(() => loadProgress());
  const [historyEntries, setHistoryEntries] = useState<FileHistoryEntry[]>(() => loadHistory());
  const [projects, setProjects] = useState<ProjectBundle[]>([]);
  const [recents, setRecents] = useState<RecentWorkspaceEntry[]>(() => loadRecentWorkspaces());
  const [activeProjectId, setActiveProjectId] = useState<string>('');
  const [openTabs, setOpenTabs] = useState<string[]>(() =>
    loadPrefs().showWelcomeOnStartup !== false ? [WELCOME_TAB] : []
  );
  const [activeFilePath, setActiveFilePath] = useState<string>(() =>
    loadPrefs().showWelcomeOnStartup !== false ? WELCOME_TAB : ''
  );
  const [defaultLang, setDefaultLang] = useState<ProgrammingLanguageId>('python');
  const [defaultNatLang, setDefaultNatLang] = useState<{ packId: string; variantId: string }>({
    packId: 'kimbundu',
    variantId: 'kimbundu-luanda',
  });
  const [dirtyFiles, setDirtyFiles] = useState<Set<string>>(new Set());
  const [breakpointsByFile, setBreakpointsByFile] = useState<Record<string, number[]>>({});
  const [ready, setReady] = useState(false);

  const [activityView, setActivityView] = useState<ActivityViewId>('explorer');
  const [activeModal, setActiveModal] = useState<'lexicon' | 'libraries' | 'learn' | 'settings' | null>(null);
  const [learnSubTab, setLearnSubTab] = useState<LearnTab>('examples');
  const [focusedErrorCode, setFocusedErrorCode] = useState<string | null>(null);
  const [bottomTab, setBottomTab] = useState<BottomDockTab>('console');
  const [androidPane, setAndroidPane] = useState<'files' | 'editor' | 'console' | 'debug' | 'learn' | 'extra'>('editor');
  const [androidMenuOpen, setAndroidMenuOpen] = useState(false);
  const [targetPopoverOpen, setTargetPopoverOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState('');
  const [aboutOpen, setAboutOpen] = useState(false);
  const [appVersion, setAppVersion] = useState<string>(APP_VERSION);
  const [updateState, setUpdateState] = useState<UpdateCheckResult | null>(null);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [installingUpdate, setInstallingUpdate] = useState(false);
  const [updateInstallMsg, setUpdateInstallMsg] = useState<string | null>(null);
  const [updateInstallErr, setUpdateInstallErr] = useState<string | null>(null);
  const updateAutoCheckedRef = useRef(false);
  const [newProjDialogOpen, setNewProjDialogOpen] = useState(false);
  const [newFileDialogOpen, setNewFileDialogOpen] = useState(false);
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280
  );

  const [cursorPos, setCursorPos] = useState<{ line: number; col: number }>({ line: 1, col: 1 });
  const [snapshot, setSnapshot] = useState<ExecutionSnapshot>(INITIAL_SNAPSHOT);
  const [consoleInput, setConsoleInput] = useState('');
  const [exportOpen, setExportOpen] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    items: ContextMenuItem[];
  } | null>(null);
  const [draggingResizer, setDraggingResizer] = useState<'sidebar' | 'bottom' | null>(null);
  const [hostInfo, setHostInfo] = useState<HostToolchainInfo>({
    serverOnline: false,
    isTauri: false,
    platform: 'browser',
    workspaceRoot: null,
    dotnetVersion: null,
    pythonVersion: null,
  });

  const editorRef = useRef<MukandaEditorHandle | null>(null);
  const vmRef = useRef<MukandaVM | null>(null);
  const consoleInputRef = useRef<HTMLInputElement | null>(null);
  const targetPopoverRef = useRef<HTMLDivElement | null>(null);
  const androidMenuRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const autoSaveTimerRef = useRef<number | null>(null);
  const fileUploadRef = useRef<HTMLInputElement | null>(null);
  const folderUploadRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const palette = getIdeTheme(prefs.theme);
    const custom = prefs.customColors ?? {};
    const root = document.documentElement;
    root.setAttribute(
      'data-theme',
      palette.kind === 'light'
        ? 'luanda-light'
        : palette.id === 'mukanda-oled'
          ? 'mukanda-oled'
          : 'kisoneku-dark'
    );
    root.setAttribute('data-theme-id', palette.id);
    root.setAttribute('data-theme-kind', palette.kind);
    root.setAttribute('data-density', prefs.compactMode ? 'compact' : 'comfortable');

    const accent = custom.accent || palette.accent;
    const bgCanvas = custom.bgCanvas || palette.bgCanvas;
    const bgSurface = custom.bgSurface || palette.bgSurface;
    const bgSurfaceMuted = custom.bgSurfaceMuted || palette.bgSurfaceMuted;
    const textPrimary = custom.textPrimary || palette.textPrimary;

    const vars: Record<string, string> = {
      '--bg-canvas': bgCanvas,
      '--bg-surface': bgSurface,
      '--bg-surface-muted': bgSurfaceMuted,
      '--bg-elevated': palette.bgElevated,
      '--bg-hover': palette.bgHover,
      '--bg-active': palette.bgActive,
      '--border-hairline': palette.borderHairline,
      '--border-subtle': palette.borderHairline,
      '--border-strong': palette.borderStrong,
      '--text-primary': textPrimary,
      '--text-secondary': palette.textSecondary,
      '--text-muted': palette.textMuted,
      '--accent': accent,
      '--accent-soft': hexToRgba(accent, palette.kind === 'light' ? 0.14 : 0.18),
      '--accent-ink': palette.accentInk,
      '--status-ok': palette.statusOk,
      '--status-warn': palette.statusWarn,
      '--status-err': palette.statusErr,
      '--syn-keyword': palette.syntax.keyword,
      '--syn-control': palette.syntax.control,
      '--syn-type': palette.syntax.type,
      '--syn-class': palette.syntax.className,
      '--syn-fn': palette.syntax.fn,
      '--syn-var': palette.syntax.variable,
      '--syn-prop': palette.syntax.property,
      '--syn-string': palette.syntax.string,
      '--syn-number': palette.syntax.number,
      '--syn-bool': palette.syntax.bool,
      '--syn-comment': palette.syntax.comment,
      '--syn-op': palette.syntax.operator,
      '--syn-punct': palette.syntax.punctuation,
      '--syn-attr': palette.syntax.attribute,
      '--syn-meta': palette.syntax.meta,
    };
    for (const [k, v] of Object.entries(vars)) {
      root.style.setProperty(k, v);
    }
  }, [prefs.theme, prefs.customColors, prefs.compactMode]);

  useEffect(() => {
    const closePopovers = (e: MouseEvent) => {
      if (targetPopoverRef.current && !targetPopoverRef.current.contains(e.target as Node)) {
        setTargetPopoverOpen(false);
      }
      if (androidMenuRef.current && !androidMenuRef.current.contains(e.target as Node)) {
        setAndroidMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', closePopovers);
    return () => window.removeEventListener('mousedown', closePopovers);
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const info = await probeHostServer();
      if (!mounted) return;
      setHostInfo(info);
      const loaded = await loadProjects(info.serverOnline);
      if (!mounted) return;
      setProjects(loaded);
      const savedActive = loadActiveProjectId();
      const targetProj = savedActive ? loaded.find((p) => p.project.id === savedActive) : undefined;
      if (targetProj) {
        setActiveProjectId(targetProj.project.id);
        const entry =
          targetProj.files.find((f) => f.path === targetProj.project.entryFile) ?? targetProj.files[0];
        if (entry) {
          setOpenTabs([entry.path]);
          setActiveFilePath(entry.path);
        } else if (loadPrefs().showWelcomeOnStartup !== false) {
          setOpenTabs([WELCOME_TAB]);
          setActiveFilePath(WELCOME_TAB);
        }
      }
      setReady(true);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const isAndroidLayout = useMemo(() => {
    if (prefs.platformMode === 'android') return true;
    if (prefs.platformMode === 'windows') return false;
    const isTouchUa = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
    return viewportWidth < 820 || isTouchUa;
  }, [prefs.platformMode, viewportWidth]);

  const activeBundle = useMemo(
    () => (activeProjectId ? projects.find((p) => p.project.id === activeProjectId) ?? null : null),
    [projects, activeProjectId]
  );

  const activeCodeFile = useMemo(
    () =>
      activeFilePath && !isSpecialTabId(activeFilePath)
        ? activeBundle?.files.find((f) => f.path === activeFilePath) ?? null
        : null,
    [activeBundle, activeFilePath]
  );

  // Alias preserved for existing handlers while supporting Welcome/Settings tabs safely
  const activeFile = activeCodeFile;

  const safePacks = useMemo(() => {
    const nonEmpty = packs.filter((p) => p.variants.length > 0);
    return nonEmpty.length > 0 ? nonEmpty : DEFAULT_NATIONAL_LANGUAGES;
  }, [packs]);

  const { pack: activePack, variant: activeVariant } = useMemo(() => {
    const reqPackId = activeBundle?.project.nationalLanguageId ?? defaultNatLang.packId;
    const reqVariantId = activeBundle?.project.variantId ?? defaultNatLang.variantId;
    const resolved = findVariant(safePacks, reqPackId, reqVariantId);
    if (!resolved?.pack || !resolved?.variant) {
      return findVariant(DEFAULT_NATIONAL_LANGUAGES, 'kimbundu', 'kimbundu-luanda');
    }
    return resolved;
  }, [safePacks, activeBundle, defaultNatLang]);

  const activeProgLang: ProgrammingLanguageId =
    activeBundle?.project.programmingLanguage ?? defaultLang;
  const isLightTheme = getIdeTheme(prefs.theme).kind === 'light';
  const toggleLightDarkTheme = () =>
    updatePrefs({ theme: isLightTheme ? 'kisoneku-dark' : 'luanda-light' });

  const parseOutput = useMemo(() => {
    if (!activeFile || !activeBundle || !isMukandaFile(activeFile.name)) {
      return { ast: { programName: null, imports: [], statements: [] }, diagnostics: [] as Diagnostic[], tokens: [] };
    }
    const res = validateForProfile(
      activeFile.content,
      activeBundle.project.programmingLanguage,
      activeBundle.project.nationalLanguageId,
      activeBundle.project.variantId,
      activeBundle.project.dependencies,
      safePacks
    );
    return {
      ast: res.program ?? { programName: null, imports: [], statements: [] },
      diagnostics: res.diagnostics,
      tokens: res.tokens,
    };
  }, [activeFile, activeBundle, safePacks]);

  const allDiagnostics = useMemo(() => {
    const list = [...parseOutput.diagnostics];
    if (snapshot.error && !list.some((d) => d.code === snapshot.error?.code && d.line === snapshot.error?.line)) {
      list.push(snapshot.error);
    }
    return list;
  }, [parseOutput.diagnostics, snapshot.error]);

  const activeBreakpoints = useMemo(
    () => (activeFile ? breakpointsByFile[activeFile.path] ?? [] : []),
    [breakpointsByFile, activeFile]
  );

  const updatePrefs = useCallback((patch: Partial<IdePreferences>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePrefs(next);
      return next;
    });
  }, []);

  useEffect(() => {
    if (snapshot.status === 'waiting_input') {
      if (isAndroidLayout) setAndroidPane('console');
      else {
        updatePrefs({ bottomOpen: true });
        setBottomTab('console');
      }
      setTimeout(() => consoleInputRef.current?.focus(), 40);
    }
  }, [snapshot.status, isAndroidLayout, updatePrefs]);

  const showToast = useCallback((msg: string) => {
    setStatusBanner(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setStatusBanner((curr) => (curr === msg ? null : curr));
      toastTimerRef.current = null;
    }, 2800);
  }, []);

  const handleInstallUpdate = useCallback(
    async (targetResult?: UpdateCheckResult | null, silent = false) => {
      const current = targetResult ?? updateState;
      if (!current?.asset) return;
      setInstallingUpdate(true);
      setUpdateInstallMsg(null);
      setUpdateInstallErr(null);
      try {
        const res = await downloadAndInstallUpdate(current.asset, {
          silent,
          platformHint: hostInfo.platform,
        });
        setUpdateInstallMsg(res.message);
        showToast(res.mode === 'installed' ? 'Actualização iniciada.' : `A transferir ${current.asset.name}...`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setUpdateInstallErr(msg);
        showToast('Falha ao transferir actualização.');
      } finally {
        setInstallingUpdate(false);
      }
    },
    [updateState, hostInfo.platform, showToast]
  );

  const handleCheckUpdates = useCallback(
    async (opts?: { silent?: boolean; allowAutoInstall?: boolean }) => {
      const silent = Boolean(opts?.silent);
      setCheckingUpdates(true);
      setUpdateInstallMsg(null);
      setUpdateInstallErr(null);
      if (!silent) {
        setUpdateModalOpen(true);
      }
      const res = await checkForUpdates(hostInfo.platform);
      setUpdateState(res);
      setAppVersion(res.currentVersion);
      setCheckingUpdates(false);

      if (res.status === 'update-available') {
        const isWinDesktop = hostInfo.isTauri && hostInfo.platform === 'windows';
        if (opts?.allowAutoInstall && prefs.autoUpdate && isWinDesktop && res.asset) {
          showToast(`Nova versão v${res.latestVersion} detectada. A actualizar automaticamente...`);
          setUpdateModalOpen(true);
          void handleInstallUpdate(res, true);
        } else if (silent) {
          showToast(`Nova versão disponível: v${res.latestVersion}`);
          setUpdateModalOpen(true);
        }
      } else if (res.status === 'up-to-date' && !silent) {
        showToast(`Já está na versão mais recente (v${res.currentVersion}).`);
      }
    },
    [hostInfo.platform, hostInfo.isTauri, prefs.autoUpdate, showToast, handleInstallUpdate]
  );

  useEffect(() => {
    void getCurrentAppVersion().then(setAppVersion);
  }, []);

  useEffect(() => {
    if (!ready || updateAutoCheckedRef.current) return;
    if (prefs.autoCheckUpdates === false) return;
    updateAutoCheckedRef.current = true;
    const timer = window.setTimeout(() => {
      void handleCheckUpdates({ silent: true, allowAutoInstall: true });
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [ready, prefs.autoCheckUpdates, handleCheckUpdates]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (autoSaveTimerRef.current !== null) window.clearTimeout(autoSaveTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!draggingResizer) {
      document.body.classList.remove('resizing-col', 'resizing-row');
      return;
    }
    document.body.classList.add(draggingResizer === 'sidebar' ? 'resizing-col' : 'resizing-row');
    const onMove = (e: MouseEvent) => {
      if (draggingResizer === 'sidebar') {
        const nextW = Math.min(440, Math.max(200, e.clientX - 44));
        updatePrefs({ sidebarWidth: nextW, sidebarOpen: true });
      } else if (draggingResizer === 'bottom') {
        const nextH = Math.min(440, Math.max(120, window.innerHeight - e.clientY - 24));
        updatePrefs({ bottomHeight: nextH, bottomOpen: true });
      }
    };
    const onUp = () => setDraggingResizer(null);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      document.body.classList.remove('resizing-col', 'resizing-row');
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [draggingResizer, updatePrefs]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (mod && key === 'b') {
        e.preventDefault();
        setPrefs((p) => {
          const next = { ...p, sidebarOpen: !p.sidebarOpen };
          savePrefs(next);
          return next;
        });
      } else if (mod && key === 'j') {
        e.preventDefault();
        setPrefs((p) => {
          const next = { ...p, bottomOpen: !p.bottomOpen };
          savePrefs(next);
          return next;
        });
      } else if (mod && e.shiftKey && key === 'p') {
        e.preventDefault();
        setPaletteOpen(true);
        setPaletteQuery('>');
      } else if (mod && (key === 'k' || key === 'p')) {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        setPaletteQuery('');
      } else if (mod && key === ',') {
        e.preventDefault();
        setActiveModal((m) => (m === 'settings' ? null : 'settings'));
      } else if (mod && key === 'n') {
        e.preventDefault();
        if (activeProjectId) setNewFileDialogOpen(true);
        else setNewProjDialogOpen(true);
      } else if (mod && key === 'o') {
        e.preventDefault();
        fileUploadRef.current?.click();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeProjectId]);

  const updateProjectBundle = useCallback(
    (bundle: ProjectBundle, syncServer = true) => {
      setProjects((prev) => {
        const next = prev.map((b) => (b.project.id === bundle.project.id ? bundle : b));
        persistProjectsLocal(next);
        return next;
      });
      if (syncServer && hostInfo.serverOnline) {
        void saveProjectToServer(bundle);
      }
    },
    [hostInfo.serverOnline]
  );

  const recordHistory = useCallback((filePath: string, content: string, label: string) => {
    const entry: FileHistoryEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      filePath,
      timestamp: new Date().toISOString(),
      label,
      content,
    };
    setHistoryEntries((prev) => {
      const next = [entry, ...prev].slice(0, 80);
      saveHistory(next);
      return next;
    });
  }, []);

  const openSettingsTab = useCallback(() => {
    setActiveModal('settings');
  }, []);

  const openLearnTab = useCallback((subTab?: LearnTab) => {
    if (subTab) setLearnSubTab(subTab);
    setActiveModal('learn');
  }, []);

  const openTranslateTab = useCallback(() => {
    setActiveModal('lexicon');
  }, []);

  const openLibrariesModal = useCallback(() => {
    setActiveModal('libraries');
  }, []);

  const openWelcomeTab = useCallback(() => {
    setOpenTabs((prev) => (prev.includes(WELCOME_TAB) ? prev : [...prev, WELCOME_TAB]));
    setActiveFilePath(WELCOME_TAB);
  }, []);

  const closeTab = useCallback(
    (tabPath: string) => {
      setOpenTabs((prev) => {
        const next = prev.filter((t) => t !== tabPath);
        if (activeFilePath === tabPath) {
          setActiveFilePath(next[next.length - 1] ?? '');
        }
        return next;
      });
    },
    [activeFilePath]
  );

  const registerOpenedBundle = useCallback(
    (bundle: ProjectBundle) => {
      setProjects((prev) => {
        const exists = prev.some((p) => p.project.id === bundle.project.id);
        const next = exists
          ? prev.map((p) => (p.project.id === bundle.project.id ? bundle : p))
          : [...prev, bundle];
        persistProjectsLocal(next);
        return next;
      });
      setActiveProjectId(bundle.project.id);
      saveActiveProjectId(bundle.project.id);
      const entry =
        bundle.files.find((f) => f.path === bundle.project.entryFile) ?? bundle.files[0];
      if (entry) {
        setOpenTabs([entry.path]);
        setActiveFilePath(entry.path);
      } else {
        setOpenTabs([]);
        setActiveFilePath('');
      }
      setActivityView('explorer');
      if (!prefs.sidebarOpen) updatePrefs({ sidebarOpen: true });
      const rec = recordRecentWorkspace({
        id: bundle.project.id,
        name: bundle.project.name,
        path: bundle.rootPath ?? bundle.project.rootPath ?? `Armazenamento interno / ${bundle.project.name}`,
        source: bundle.rootPath ? 'disk' : hostInfo.isTauri ? 'managed' : 'local',
        lastOpenedAt: new Date().toISOString(),
        programmingLanguage: bundle.project.programmingLanguage,
      });
      setRecents(rec);
      vmRef.current = null;
      setSnapshot(INITIAL_SNAPSHOT);
    },
    [hostInfo.isTauri, prefs.sidebarOpen, updatePrefs]
  );

  const handleOpenFolder = useCallback(async () => {
    try {
      if (isTauriRuntime() && hostInfo.platform !== 'android') {
        const pickedPath = await pickFolderNative('Abrir Pasta');
        if (!pickedPath) return;
        const bundle = await openDirectoryAtPath(pickedPath, true);
        registerOpenedBundle(bundle);
        showToast(`Pasta "${bundle.project.name}" aberta.`);
        return;
      }
      if (supportsBrowserDirPicker() && hostInfo.platform !== 'android') {
        const bundle = await pickDirectoryBrowser();
        if (!bundle) return;
        registerOpenedBundle(bundle);
        showToast(`Pasta "${bundle.project.name}" aberta.`);
        return;
      }
      // Fallback (Android WebView, Firefox, Safari): open a real DIRECTORY picker via webkitdirectory
      if (folderUploadRef.current) {
        folderUploadRef.current.click();
        return;
      }
      showToast('Use "Criar Nova Pasta" neste dispositivo.');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      showToast(`Não foi possível abrir a pasta: ${String(err)}`);
    }
  }, [hostInfo.platform, registerOpenedBundle, showToast]);

  const handleOpenRecent = useCallback(
    async (entry: RecentWorkspaceEntry) => {
      const existing = projects.find((p) => p.project.id === entry.id);
      if (existing && (!entry.path || entry.source !== 'disk')) {
        handleSelectProject(existing.project.id);
        return;
      }
      if (entry.source === 'disk' && (isTauriRuntime() || hostInfo.serverOnline)) {
        try {
          const bundle = await openDirectoryAtPath(entry.path, hostInfo.serverOnline);
          registerOpenedBundle(bundle);
          showToast(`Pasta "${bundle.project.name}" reaberta.`);
          return;
        } catch {
          showToast(`Pasta não encontrada em "${entry.path}".`);
          setRecents(removeRecentWorkspace(entry.id));
          return;
        }
      }
      if (existing) {
        handleSelectProject(existing.project.id);
      } else {
        showToast('Reabra a pasta através do selector do dispositivo.');
      }
    },
    [projects, hostInfo.serverOnline, registerOpenedBundle, showToast]
  );

  const handleCloseFolder = useCallback(() => {
    setActiveProjectId('');
    saveActiveProjectId(null);
    setOpenTabs(prefs.showWelcomeOnStartup !== false ? [WELCOME_TAB] : []);
    setActiveFilePath(prefs.showWelcomeOnStartup !== false ? WELCOME_TAB : '');
    vmRef.current = null;
    setSnapshot(INITIAL_SNAPSHOT);
    showToast('Pasta fechada.');
  }, [prefs.showWelcomeOnStartup, showToast]);

  const handleSelectProject = (projectId: string) => {
    const target = projects.find((p) => p.project.id === projectId);
    if (!target) return;
    setActiveProjectId(projectId);
    saveActiveProjectId(projectId);
    const entry = target.files.find((f) => f.path === target.project.entryFile) ?? target.files[0];
    setOpenTabs(entry ? [entry.path] : []);
    setActiveFilePath(entry?.path ?? '');
    vmRef.current = null;
    setSnapshot(INITIAL_SNAPSHOT);
  };

  const handleCreateProject = async (opts: {
    name: string;
    description?: string;
    programmingLanguage?: ProgrammingLanguageId;
    nationalLanguageId?: string;
    variantId?: string;
  }) => {
    const now = new Date().toISOString();
    const natLangId = opts.nationalLanguageId ?? activePack.id;
    const varId = opts.variantId ?? activeVariant.id;
    const { variant: _chosenVariant } = findVariant(safePacks, natLangId, varId);
    const chosenProgLang = opts.programmingLanguage ?? activeProgLang;

    // On Tauri desktop (Windows / Linux), ask where on disk to create the new folder!
    if (isTauriRuntime() && hostInfo.platform !== 'android') {
      try {
        const parentPath = await pickFolderNative(`Escolher local para criar "${opts.name}"`);
        if (!parentPath) return;
        const bundle = await createWorkspaceOnDisk({
          parentPath,
          folderName: opts.name,
          programmingLanguage: chosenProgLang,
          nationalLanguageId: natLangId,
          variantId: varId,
        });
        registerOpenedBundle(bundle);
        showToast(`Pasta "${opts.name}" criada em ${bundle.rootPath}.`);
        return;
      } catch (err) {
        showToast(`Erro ao criar pasta no disco: ${String(err)}`);
        return;
      }
    }

    const cleanId = `proj-${opts.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString().slice(-4)}`;
    const newProj: MukProjFile = {
      format: 'mukproj',
      version: '1.0',
      id: cleanId,
      name: opts.name,
      description: opts.description ?? `Projecto ${opts.name} na Kisonéku IDE`,
      programmingLanguage: chosenProgLang,
      nationalLanguageId: natLangId,
      variantId: varId,
      entryFile: '',
      folders: [],
      dependencies: ['mukanda.matematica'],
      settings: {
        fontSize: prefs.fontSize,
        tabSize: prefs.tabSize,
        autoFormatOnSave: prefs.autoFormatOnSave,
        showInlineHints: prefs.showInlineHints,
      },
      createdAt: now,
      updatedAt: now,
    };
    const bundle: ProjectBundle = {
      project: newProj,
      storageMode: hostInfo.isTauri ? 'managed' : 'local',
      files: [],
    };
    if (hostInfo.serverOnline) void saveProjectToServer(bundle);
    registerOpenedBundle(bundle);
    showToast(`Pasta "${opts.name}" criada.`);
  };

  const handleDuplicateProject = (projectId: string) => {
    const src = projects.find((p) => p.project.id === projectId);
    if (!src) return;
    const now = new Date().toISOString();
    const copyId = `${src.project.id}-copia-${Date.now().toString().slice(-4)}`;
    const copyBundle: ProjectBundle = {
      project: {
        ...src.project,
        id: copyId,
        name: `${src.project.name} (Cópia)`,
        createdAt: now,
        updatedAt: now,
      },
      files: src.files.map((f) => ({ ...f, updatedAt: now })),
    };
    setProjects((prev) => {
      const next = [...prev, copyBundle];
      persistProjectsLocal(next);
      return next;
    });
    if (hostInfo.serverOnline) void saveProjectToServer(copyBundle);
    handleSelectProject(copyId);
    showToast('Projecto duplicado.');
  };

  const handleDeleteProject = (projectId: string) => {
    if (projects.length <= 1) return;
    const next = projects.filter((p) => p.project.id !== projectId);
    setProjects(next);
    persistProjectsLocal(next);
    if (hostInfo.serverOnline) void deleteProjectOnServer(projectId);
    handleSelectProject(next[0].project.id);
    showToast('Projecto eliminado.');
  };

  const handleSelectFile = (path: string) => {
    setActiveFilePath(path);
    setOpenTabs((prev) => (prev.includes(path) ? prev : [...prev, path]));
    if (isAndroidLayout) setAndroidPane('editor');
  };

  const handleCreateFile = (rawName: string, parentFolder = '') => {
    if (!activeBundle) return;
    const cleanLeaf = rawName.trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
    if (!cleanLeaf) return;
    // Never force or append `.muk` — preserve exact name typed by the user (`teste`, `teste.txt`, `app.muk`).
    // Extensionless files are still recognized internally as Múkanda code files.
    const fullPath = parentFolder ? `${parentFolder}/${cleanLeaf}` : cleanLeaf;
    const leafName = fullPath.split('/').pop() ?? cleanLeaf;
    if (activeBundle.files.some((f) => f.path === fullPath)) {
      showToast(`O ficheiro "${fullPath}" já existe.`);
      return;
    }
    const parentParts = fullPath.split('/').slice(0, -1);
    const derivedFolders: string[] = [];
    for (let i = 0; i < parentParts.length; i++) {
      derivedFolders.push(parentParts.slice(0, i + 1).join('/'));
    }
    const nextFolders = Array.from(
      new Set([...(activeBundle.project.folders ?? []), ...derivedFolders])
    ).sort();
    const now = new Date().toISOString();
    // New files always start completely empty.
    const newFile: MukCodeFile = {
      path: fullPath,
      name: leafName,
      updatedAt: now,
      content: '',
    };
    const nextBundle: ProjectBundle = {
      ...activeBundle,
      project: {
        ...activeBundle.project,
        entryFile: activeBundle.project.entryFile || (isMukandaFile(leafName) ? fullPath : ''),
        folders: nextFolders,
        updatedAt: now,
      },
      files: [...activeBundle.files, newFile],
    };
    updateProjectBundle(nextBundle);
    void saveFileToDevice(nextBundle, fullPath, '', hostInfo.serverOnline);
    handleSelectFile(fullPath);
  };

  const handleCreateFolder = (rawName: string, parentFolder = '') => {
    if (!activeBundle) return;
    const clean = rawName.trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
    if (!clean) return;
    const fullPath = parentFolder ? `${parentFolder}/${clean}` : clean;
    const existing = activeBundle.project.folders ?? [];
    if (existing.includes(fullPath)) {
      showToast(`A pasta "${fullPath}" já existe.`);
      return;
    }
    const parts = fullPath.split('/');
    const toAdd: string[] = [];
    for (let i = 0; i < parts.length; i++) {
      toAdd.push(parts.slice(0, i + 1).join('/'));
    }
    const nextFolders = Array.from(new Set([...existing, ...toAdd])).sort();
    updateProjectBundle({
      ...activeBundle,
      project: { ...activeBundle.project, folders: nextFolders, updatedAt: new Date().toISOString() },
    });
    void createSubfolderOnDevice(activeBundle, fullPath, hostInfo.serverOnline);
    showToast(`Pasta "${fullPath}" criada.`);
  };

  const handleRenameFolder = (oldPath: string, rawNewName: string) => {
    if (!activeBundle) return;
    const cleanLeaf = rawNewName.trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
    if (!cleanLeaf) return;
    const parent = oldPath.includes('/') ? oldPath.slice(0, oldPath.lastIndexOf('/')) : '';
    const newPath = parent ? `${parent}/${cleanLeaf}` : cleanLeaf;
    if (newPath === oldPath) return;
    const existingFolders = activeBundle.project.folders ?? [];
    if (existingFolders.includes(newPath)) {
      showToast(`A pasta "${newPath}" já existe.`);
      return;
    }
    const remap = (p: string) =>
      p === oldPath ? newPath : p.startsWith(`${oldPath}/`) ? `${newPath}${p.slice(oldPath.length)}` : p;
    const now = new Date().toISOString();
    updateProjectBundle({
      ...activeBundle,
      project: {
        ...activeBundle.project,
        folders: existingFolders.map(remap).sort(),
        entryFile: remap(activeBundle.project.entryFile),
        updatedAt: now,
      },
      files: activeBundle.files.map((f) => ({ ...f, path: remap(f.path), updatedAt: f.updatedAt })),
    });
    setOpenTabs((prev) => prev.map(remap));
    if (activeFilePath === oldPath || activeFilePath.startsWith(`${oldPath}/`)) {
      setActiveFilePath(remap(activeFilePath));
    }
    void renameEntryOnDevice(activeBundle, oldPath, newPath, hostInfo.serverOnline);
  };

  const handleDeleteFolder = (folderPath: string) => {
    if (!activeBundle) return;
    const remainingFiles = activeBundle.files.filter(
      (f) => f.path !== folderPath && !f.path.startsWith(`${folderPath}/`)
    );
    if (remainingFiles.length === 0) {
      showToast('Não é possível eliminar a única pasta com ficheiros do projecto.');
      return;
    }
    const remainingFolders = (activeBundle.project.folders ?? []).filter(
      (d) => d !== folderPath && !d.startsWith(`${folderPath}/`)
    );
    const entryRemoved =
      activeBundle.project.entryFile === folderPath ||
      activeBundle.project.entryFile.startsWith(`${folderPath}/`);
    updateProjectBundle({
      ...activeBundle,
      project: {
        ...activeBundle.project,
        folders: remainingFolders,
        entryFile: entryRemoved ? remainingFiles[0].path : activeBundle.project.entryFile,
        updatedAt: new Date().toISOString(),
      },
      files: remainingFiles,
    });
    const nextTabs = openTabs.filter((t) => t !== folderPath && !t.startsWith(`${folderPath}/`));
    setOpenTabs(nextTabs.length > 0 ? nextTabs : [remainingFiles[0].path]);
    if (activeFilePath === folderPath || activeFilePath.startsWith(`${folderPath}/`)) {
      setActiveFilePath(nextTabs[0] ?? remainingFiles[0].path);
    }
    void deleteEntryOnDevice(activeBundle, folderPath, hostInfo.serverOnline);
    showToast(`Pasta "${folderPath}" eliminada.`);
  };

  const handleRenameFile = (oldPath: string, rawNewName: string) => {
    if (!activeBundle) return;
    const cleanLeaf = rawNewName.trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
    if (!cleanLeaf) return;
    const newLeaf = cleanLeaf;
    const parent = oldPath.includes('/') ? oldPath.slice(0, oldPath.lastIndexOf('/')) : '';
    const newPath = parent ? `${parent}/${newLeaf}` : newLeaf;
    if (activeBundle.files.some((f) => f.path === newPath)) return;
    const now = new Date().toISOString();
    updateProjectBundle({
      ...activeBundle,
      project: {
        ...activeBundle.project,
        entryFile: activeBundle.project.entryFile === oldPath ? newPath : activeBundle.project.entryFile,
        updatedAt: now,
      },
      files: activeBundle.files.map((f) =>
        f.path === oldPath ? { ...f, path: newPath, name: newLeaf, updatedAt: now } : f
      ),
    });
    setOpenTabs((prev) => prev.map((t) => (t === oldPath ? newPath : t)));
    if (activeFilePath === oldPath) setActiveFilePath(newPath);
    void renameEntryOnDevice(activeBundle, oldPath, newPath, hostInfo.serverOnline);
  };

  const handleDuplicateFile = (path: string) => {
    if (!activeBundle) return;
    const src = activeBundle.files.find((f) => f.path === path);
    if (!src) return;
    const parent = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
    let copyLeaf = buildDuplicateFileName(src.name, '_copia');
    let copyPath = parent ? `${parent}/${copyLeaf}` : copyLeaf;
    let idx = 2;
    while (activeBundle.files.some((f) => f.path === copyPath)) {
      copyLeaf = buildDuplicateFileName(src.name, `_copia${idx++}`);
      copyPath = parent ? `${parent}/${copyLeaf}` : copyLeaf;
    }
    const now = new Date().toISOString();
    updateProjectBundle({
      ...activeBundle,
      files: [...activeBundle.files, { path: copyPath, name: copyLeaf, content: src.content, updatedAt: now }],
    });
    handleSelectFile(copyPath);
  };

  const handleDeleteFile = (path: string) => {
    if (!activeBundle) return;
    const remaining = activeBundle.files.filter((f) => f.path !== path);
    updateProjectBundle({
      ...activeBundle,
      project: {
        ...activeBundle.project,
        entryFile: activeBundle.project.entryFile === path ? (remaining[0]?.path ?? '') : activeBundle.project.entryFile,
        updatedAt: new Date().toISOString(),
      },
      files: remaining,
    });
    const nextTabs = openTabs.filter((t) => t !== path);
    setOpenTabs(nextTabs);
    if (activeFilePath === path) {
      setActiveFilePath(nextTabs[nextTabs.length - 1] ?? remaining[0]?.path ?? '');
    }
    void deleteEntryOnDevice(activeBundle, path, hostInfo.serverOnline);
  };

  const handleSetEntryFile = (path: string) => {
    if (!activeBundle) return;
    updateProjectBundle({
      ...activeBundle,
      project: { ...activeBundle.project, entryFile: path, updatedAt: new Date().toISOString() },
    });
    showToast(`"${path}" definido como ficheiro principal.`);
  };

  const handleEditorChange = (nextContent: string) => {
    if (!activeBundle || !activeFile) return;
    const now = new Date().toISOString();
    const nextBundle: ProjectBundle = {
      ...activeBundle,
      project: { ...activeBundle.project, updatedAt: now },
      files: activeBundle.files.map((f) =>
        f.path === activeFile.path ? { ...f, content: nextContent, updatedAt: now } : f
      ),
    };
    setDirtyFiles((prev) => new Set(prev).add(activeFile.path));
    updateProjectBundle(nextBundle, false);
    if (prefs.autoSave) {
      const savedPath = activeFile.path;
      const savedContent = nextContent;
      if (autoSaveTimerRef.current !== null) {
        window.clearTimeout(autoSaveTimerRef.current);
      }
      autoSaveTimerRef.current = window.setTimeout(() => {
        void saveProjectToServer(nextBundle);
        void saveFileToDevice(nextBundle, savedPath, savedContent, hostInfo.serverOnline);
        setDirtyFiles((prev) => {
          const next = new Set(prev);
          next.delete(savedPath);
          return next;
        });
        autoSaveTimerRef.current = null;
      }, 450);
    }
  };

  const handleSaveFile = (pathToSave?: string) => {
    if (!activeBundle) return;
    const targetPath = pathToSave ?? activeFile?.path;
    if (!targetPath) return;
    let bundleToSave = activeBundle;
    const targetFile = activeBundle.files.find((f) => f.path === targetPath);
    if (!targetFile) return;

    if (prefs.autoFormatOnSave && isMukandaFile(targetFile.name)) {
      const formatted = formatMukandaCode(targetFile.content, activeVariant, prefs.tabSize);
      bundleToSave = {
        ...activeBundle,
        files: activeBundle.files.map((f) =>
          f.path === targetPath ? { ...f, content: formatted, updatedAt: new Date().toISOString() } : f
        ),
      };
    }

    updateProjectBundle(bundleToSave, true);
    const updatedTarget = bundleToSave.files.find((f) => f.path === targetPath);
    if (updatedTarget) {
      void saveFileToDevice(bundleToSave, targetPath, updatedTarget.content, hostInfo.serverOnline);
    }
    recordHistory(targetPath, targetFile.content, 'Guardado');
    setDirtyFiles((prev) => {
      const next = new Set(prev);
      next.delete(targetPath);
      return next;
    });
    showToast(`"${targetPath}" guardado.`);
  };

  const handleFormat = () => {
    if (!activeBundle || !activeFile) return;
    if (!isMukandaFile(activeFile.name)) {
      showToast('A formatação automática aplica-se apenas a ficheiros Múkanda.');
      return;
    }
    recordHistory(activeFile.path, activeFile.content, 'Antes da formatação');
    const formatted = formatMukandaCode(activeFile.content, activeVariant, prefs.tabSize);
    handleEditorChange(formatted);
    showToast('Código formatado.');
  };

  const handleImportFolderFiles = async (fileList: FileList) => {
    const rawFiles = Array.from(fileList);
    if (rawFiles.length === 0) return;

    const IGNORED = new Set(['.git', 'node_modules', 'target', 'dist', '.vite', '.gradle', 'build', '__pycache__']);
    const firstRel = (rawFiles[0] as File & { webkitRelativePath?: string }).webkitRelativePath || rawFiles[0].name;
    const rootFolderName = firstRel.includes('/') ? firstRel.split('/')[0] : 'Pasta';
    const now = new Date().toISOString();
    const collectedFiles: MukCodeFile[] = [];
    const folderSet = new Set<string>();

    for (const file of rawFiles) {
      if (collectedFiles.length >= 400) break;
      const fullRel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
      const parts = fullRel.replace(/\\/g, '/').split('/').filter(Boolean);
      const relParts = parts.length > 1 && parts[0] === rootFolderName ? parts.slice(1) : parts;
      if (relParts.length === 0) continue;
      if (relParts.some((seg) => IGNORED.has(seg))) continue;
      const leaf = relParts[relParts.length - 1];
      if (leaf.toLowerCase().endsWith('.mukproj')) continue;
      if (file.size > 2 * 1024 * 1024) continue;
      for (let i = 0; i < relParts.length - 1; i++) {
        folderSet.add(relParts.slice(0, i + 1).join('/'));
      }
      try {
        const text = await file.text();
        if (text.slice(0, 512).includes('\0')) continue;
        const relPath = relParts.join('/');
        collectedFiles.push({
          path: relPath,
          name: leaf,
          content: text,
          updatedAt: new Date(file.lastModified || Date.now()).toISOString(),
        });
      } catch {
        // skip unreadable file
      }
    }

    collectedFiles.sort((a, b) => a.path.localeCompare(b.path));
    const folders = Array.from(folderSet).sort();
    const slug = rootFolderName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const entryFile = collectedFiles.find((f) => isMukandaFile(f.name))?.path ?? collectedFiles[0]?.path ?? '';
    const bundle: ProjectBundle = {
      project: {
        format: 'mukproj',
        version: '1.0',
        id: `folder-${slug}-${Date.now().toString().slice(-4)}`,
        name: rootFolderName,
        description: '',
        programmingLanguage: activeProgLang,
        nationalLanguageId: activePack.id,
        variantId: activeVariant.id,
        entryFile,
        folders,
        dependencies: [],
        settings: {
          fontSize: prefs.fontSize,
          tabSize: prefs.tabSize,
          autoFormatOnSave: prefs.autoFormatOnSave,
          showInlineHints: prefs.showInlineHints,
        },
        createdAt: now,
        updatedAt: now,
      },
      storageMode: 'local',
      files: collectedFiles,
    };
    registerOpenedBundle(bundle);
    showToast(`Pasta "${rootFolderName}" aberta (${collectedFiles.length} ficheiro(s)).`);
  };

  const handleImportFiles = (fileList: FileList) => {
    const items = Array.from(fileList);
    if (items.length === 0) return;
    // Detect directory selection passed through webkitRelativePath
    if (items.some((f) => Boolean((f as File & { webkitRelativePath?: string }).webkitRelativePath?.includes('/')))) {
      void handleImportFolderFiles(fileList);
      return;
    }
    if (!activeBundle) {
      const now = new Date().toISOString();
      Promise.all(
        items.map(async (f) => ({
          path: f.name,
          name: f.name,
          content: await f.text(),
          updatedAt: new Date(f.lastModified || Date.now()).toISOString(),
        }))
      ).then((importedFiles) => {
        if (importedFiles.length === 0) return;
        const bundle: ProjectBundle = {
          project: {
            format: 'mukproj',
            version: '1.0',
            id: `proj-files-${Date.now().toString().slice(-5)}`,
            name: importedFiles.length === 1 ? 'Rascunho' : 'Ficheiros',
            description: '',
            programmingLanguage: activeProgLang,
            nationalLanguageId: activePack.id,
            variantId: activeVariant.id,
            entryFile: importedFiles[0].path,
            folders: [],
            dependencies: [],
            settings: {
              fontSize: prefs.fontSize,
              tabSize: prefs.tabSize,
              autoFormatOnSave: prefs.autoFormatOnSave,
              showInlineHints: prefs.showInlineHints,
            },
            createdAt: now,
            updatedAt: now,
          },
          storageMode: 'local',
          files: importedFiles,
        };
        registerOpenedBundle(bundle);
        showToast(`${importedFiles.length} ficheiro(s) aberto(s).`);
      }).catch(() => showToast('Não foi possível ler o ficheiro.'));
      return;
    }
    items.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        const text = String(reader.result ?? '');
        if (file.name.endsWith('.mukproj') || file.name.endsWith('.json')) {
          try {
            const parsed = JSON.parse(text) as MukProjFile;
            if (parsed.format === 'mukproj') {
              const id = `proj-import-${Date.now().toString().slice(-5)}`;
              const bundle: ProjectBundle = {
                project: { ...parsed, id },
                files: [
                  {
                    path: parsed.entryFile || 'principal.muk',
                    name: parsed.entryFile || 'principal.muk',
                    content: `mukanda "${parsed.name}"\n`,
                    updatedAt: new Date().toISOString(),
                  },
                ],
              };
              setProjects((prev) => {
                const next = [...prev, bundle];
                persistProjectsLocal(next);
                return next;
              });
              handleSelectProject(id);
              showToast(`Projecto "${parsed.name}" aberto.`);
            }
          } catch {
            showToast('Ficheiro .mukproj inválido.');
          }
          return;
        }
        const safeName = file.name;
        const now = new Date().toISOString();
        const exists = activeBundle.files.some((f) => f.path === safeName);
        const nextFiles = exists
          ? activeBundle.files.map((f) => (f.path === safeName ? { ...f, content: text, updatedAt: now } : f))
          : [...activeBundle.files, { path: safeName, name: safeName, content: text, updatedAt: now }];
        updateProjectBundle({ ...activeBundle, files: nextFiles });
        handleSelectFile(safeName);
        showToast(`Ficheiro "${safeName}" aberto.`);
      };
      reader.readAsText(file);
    });
  };

  const handleProgrammingLanguageChange = (lang: ProgrammingLanguageId) => {
    setDefaultLang(lang);
    if (!activeBundle) {
      showToast(`Linguagem padrão alterada para ${getLanguageProfile(lang).name}.`);
      return;
    }
    vmRef.current = null;
    setSnapshot(INITIAL_SNAPSHOT);
    updateProjectBundle({
      ...activeBundle,
      project: { ...activeBundle.project, programmingLanguage: lang, updatedAt: new Date().toISOString() },
    });
    const nextProfile = getLanguageProfile(lang);
    showToast(`Linguagem alvo alterada para ${nextProfile.name}. Código reanalisado.`);
  };

  const handleSelectPackVariant = (packId: string, variantId: string) => {
    setDefaultNatLang({ packId, variantId });
    if (!activeBundle) return;
    vmRef.current = null;
    setSnapshot(INITIAL_SNAPSHOT);
    updateProjectBundle({
      ...activeBundle,
      project: {
        ...activeBundle.project,
        nationalLanguageId: packId,
        variantId,
        updatedAt: new Date().toISOString(),
      },
    });
  };

  const handleConvertActiveFileToTarget = () => {
    if (!activeBundle || !activeFile) return;
    if (!isMukandaFile(activeFile.name)) {
      showToast('A conversão aplica-se apenas a ficheiros de código Múkanda.');
      return;
    }
    const { converted } = convertSourceToTarget(
      activeFile.content,
      activeBundle.project.programmingLanguage,
      activeVariant,
      activeBundle.project.dependencies
    );
    handleEditorChange(converted);
    showToast(`Ficheiro "${activeFile.name}" convertido para ${langProfile.name} · ${activeVariant.name}.`);
  };

  const handleApplyStarterTemplateForTarget = () => {
    if (!activeBundle || !activeFile) return;
    if (!isMukandaFile(activeFile.name)) {
      showToast('Os modelos aplicam-se apenas a ficheiros de código Múkanda.');
      return;
    }
    const nextCode = generateStarterCode(
      activeBundle.project.programmingLanguage,
      activeVariant,
      activeBundle.project.name
    );
    handleEditorChange(nextCode);
    showToast(`Modelo de ${langProfile.name} aplicado a "${activeFile.name}".`);
  };

  const ensureVM = (): MukandaVM | null => {
    if (!activeBundle || !activeFile) return null;
    if (!isMukandaFile(activeFile.name)) {
      showToast(`"${activeFile.name}" não é um ficheiro Múkanda (.muk ou sem extensão).`);
      return null;
    }
    const syntaxErrors = parseOutput.diagnostics.filter((d) => d.severity === 'error');
    if (syntaxErrors.length > 0) {
      if (isAndroidLayout) setAndroidPane('console');
      else if (prefs.autoOpenProblemsOnError !== false) {
        updatePrefs({ bottomOpen: true });
        setBottomTab('problems');
      }
      setSnapshot({
        ...INITIAL_SNAPSHOT,
        status: 'error',
        error: syntaxErrors[0],
      });
      showToast(
        `Execução bloqueada: ${syntaxErrors.length} erro(s) incompatível(eis) com ${langProfile.name}.`
      );
      return null;
    }
    const vm = new MukandaVM(parseOutput.ast, activeBundle.project.dependencies, activeVariant);
    vm.setBreakpoints(activeBreakpoints);
    vmRef.current = vm;
    return vm;
  };

  const bumpRunCount = () => {
    setProgress((prev) => {
      const next = { ...prev, totalRuns: prev.totalRuns + 1, lastActivityAt: new Date().toISOString() };
      saveProgress(next);
      return next;
    });
  };

  const handleRun = () => {
    if (!activeFile) return;
    if (snapshot.status === 'paused' && vmRef.current) {
      vmRef.current.setBreakpoints(activeBreakpoints);
      setSnapshot(vmRef.current.run());
      return;
    }
    const vm = ensureVM();
    if (!vm) return;
    bumpRunCount();
    const res = vm.run();
    setSnapshot(res);
    if (!isAndroidLayout) {
      if (res.status === 'error' && prefs.autoOpenProblemsOnError !== false) {
        updatePrefs({ bottomOpen: true });
        setBottomTab('problems');
      } else if (prefs.autoOpenConsoleOnRun !== false) {
        updatePrefs({ bottomOpen: true });
        setBottomTab('console');
      }
    } else if (res.status === 'error') {
      setAndroidPane('console');
    }
  };

  const handleStepOver = () => {
    if (snapshot.status !== 'paused' || !vmRef.current) {
      const vm = ensureVM();
      if (!vm) return;
      bumpRunCount();
      setSnapshot(vm.startPaused());
      if (!isAndroidLayout) {
        updatePrefs({ bottomOpen: true });
        setBottomTab('inspector');
      }
      return;
    }
    vmRef.current.setBreakpoints(activeBreakpoints);
    setSnapshot(vmRef.current.stepOver());
  };

  const handleStepInto = () => {
    if (snapshot.status !== 'paused' || !vmRef.current) {
      const vm = ensureVM();
      if (!vm) return;
      bumpRunCount();
      setSnapshot(vm.startPaused());
      if (!isAndroidLayout) {
        updatePrefs({ bottomOpen: true });
        setBottomTab('inspector');
      }
      return;
    }
    vmRef.current.setBreakpoints(activeBreakpoints);
    setSnapshot(vmRef.current.stepInto());
  };

  const handleStop = () => {
    if (vmRef.current) {
      setSnapshot(vmRef.current.stop());
      vmRef.current = null;
    } else {
      setSnapshot(INITIAL_SNAPSHOT);
    }
  };

  const handleRestart = () => {
    handleStop();
    setTimeout(() => {
      const vm = ensureVM();
      if (!vm) return;
      bumpRunCount();
      setSnapshot(vm.run());
    }, 10);
  };

  const handleSubmitConsoleInput = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vmRef.current || snapshot.status !== 'waiting_input') return;
    const text = consoleInput;
    setConsoleInput('');
    const nextSnap = vmRef.current.provideInput(text);
    setSnapshot({ ...nextSnap });
  };

  const toggleBreakpoint = (line: number) => {
    if (!activeFile) return;
    setBreakpointsByFile((prev) => {
      const curr = prev[activeFile.path] ?? [];
      const next = curr.includes(line) ? curr.filter((l) => l !== line) : [...curr, line].sort((a, b) => a - b);
      if (vmRef.current) vmRef.current.setBreakpoints(next);
      return { ...prev, [activeFile.path]: next };
    });
  };

  const ensureScratchWorkspace = (lang: ProgrammingLanguageId, fileName: string, content: string, deps: string[] = []) => {
    const now = new Date().toISOString();
    const id = `proj-local-${Date.now().toString().slice(-5)}`;
    const bundle: ProjectBundle = {
      project: {
        format: 'mukproj',
        version: '1.0',
        id,
        name: 'Rascunho',
        description: 'Pasta temporária de aprendizagem',
        programmingLanguage: lang,
        nationalLanguageId: activePack.id,
        variantId: activeVariant.id,
        entryFile: fileName,
        folders: [],
        dependencies: deps,
        settings: {
          fontSize: prefs.fontSize,
          tabSize: prefs.tabSize,
          autoFormatOnSave: prefs.autoFormatOnSave,
          showInlineHints: prefs.showInlineHints,
        },
        createdAt: now,
        updatedAt: now,
      },
      storageMode: 'local',
      files: [{ path: fileName, name: fileName, content, updatedAt: now }],
    };
    registerOpenedBundle(bundle);
  };

  const handleOpenExample = (ex: CodeExample) => {
    const fileName = `${ex.id}.muk`;
    if (!activeBundle) {
      ensureScratchWorkspace(ex.recommendedLang, fileName, ex.code, ex.dependencies ?? []);
      showToast(`Exemplo "${ex.title}" aberto em rascunho.`);
      return;
    }
    const now = new Date().toISOString();
    const exists = activeBundle.files.some((f) => f.path === fileName);
    const nextFiles = exists
      ? activeBundle.files.map((f) => (f.path === fileName ? { ...f, content: ex.code, updatedAt: now } : f))
      : [...activeBundle.files, { path: fileName, name: fileName, content: ex.code, updatedAt: now }];
    const deps = Array.from(new Set([...activeBundle.project.dependencies, ...(ex.dependencies ?? [])]));
    updateProjectBundle({
      ...activeBundle,
      project: { ...activeBundle.project, programmingLanguage: ex.recommendedLang, dependencies: deps },
      files: nextFiles,
    });
    handleSelectFile(fileName);
    showToast(`Exemplo "${ex.title}" carregado.`);
  };

  const handleLoadStarter = (fileName: string, code: string, targetLang?: ProgrammingLanguageId) => {
    if (!activeBundle) {
      ensureScratchWorkspace(targetLang ?? activeProgLang, fileName, code);
      showToast(`Ficheiro "${fileName}" aberto em rascunho.`);
      return;
    }
    const now = new Date().toISOString();
    const exists = activeBundle.files.some((f) => f.path === fileName);
    const nextFiles = exists
      ? activeBundle.files.map((f) => (f.path === fileName ? { ...f, content: code, updatedAt: now } : f))
      : [...activeBundle.files, { path: fileName, name: fileName, content: code, updatedAt: now }];
    const nextProject = targetLang
      ? { ...activeBundle.project, programmingLanguage: targetLang, updatedAt: now }
      : activeBundle.project;
    updateProjectBundle({ ...activeBundle, project: nextProject, files: nextFiles });
    handleSelectFile(fileName);
  };

  const handleToggleDependency = (libId: string) => {
    if (!activeBundle) return;
    const curr = activeBundle.project.dependencies;
    const next = curr.includes(libId) ? curr.filter((d) => d !== libId) : [...curr, libId];
    updateProjectBundle({
      ...activeBundle,
      project: { ...activeBundle.project, dependencies: next, updatedAt: new Date().toISOString() },
    });
  };

  const handleInsertImport = (libId: string) => {
    const impKw = getKeywordForConcept(activeVariant, 'IMPORT');
    editorRef.current?.insertAtCursor(`${impKw} "${libId}"\n`);
  };

  const openSidebarPanel = (view: ActivityViewId) => {
    setActivityView(view);
    if (!prefs.sidebarOpen) updatePrefs({ sidebarOpen: true });
  };

  const openBottomDockTab = (tab: BottomDockTab) => {
    if (prefs.bottomOpen && bottomTab === tab) {
      updatePrefs({ bottomOpen: false });
    } else {
      setBottomTab(tab);
      updatePrefs({ bottomOpen: true });
    }
  };

  const topMenus: MenuDefinition[] = useMemo(() => {
    const hasFolder = Boolean(activeBundle);
    const hasFile = Boolean(activeFile);
    return [
      {
        id: 'file',
        label: 'Ficheiro',
        items: [
          {
            id: 'new-file',
            label: 'Novo ficheiro...',
            icon: <FilePlus2 size={13} />,
            shortcut: 'Ctrl+N',
            onSelect: () => {
              if (!activeBundle) {
                setNewProjDialogOpen(true);
              } else {
                setNewFileDialogOpen(true);
              }
            },
          },
          {
            id: 'open-file',
            label: 'Abrir ficheiro...',
            shortcut: 'Ctrl+O',
            onSelect: () => fileUploadRef.current?.click(),
          },
          {
            id: 'open-folder',
            label: 'Abrir pasta...',
            icon: <FolderOpen size={13} />,
            shortcut: 'Ctrl+K Ctrl+O',
            separatorBefore: true,
            onSelect: () => void handleOpenFolder(),
          },
          {
            id: 'new-folder-proj',
            label: 'Criar nova pasta de projecto...',
            icon: <FolderPlus size={13} />,
            onSelect: () => setNewProjDialogOpen(true),
          },
          {
            id: 'save',
            label: 'Guardar ficheiro',
            icon: <Save size={13} />,
            shortcut: 'Ctrl+S',
            disabled: !hasFile,
            separatorBefore: true,
            onSelect: () => handleSaveFile(),
          },
          {
            id: 'export',
            label: 'Exportar programa...',
            icon: <FileOutput size={13} />,
            disabled: !hasFile,
            onSelect: () => setExportOpen(true),
          },
          {
            id: 'download-muk',
            label: 'Guardar cópia (.muk)',
            disabled: !hasFile,
            onSelect: () => {
              if (activeFile) downloadTextFile(activeFile.name, activeFile.content);
            },
          },
          {
            id: 'close-folder',
            label: 'Fechar pasta',
            disabled: !hasFolder,
            separatorBefore: true,
            onSelect: handleCloseFolder,
          },
        ],
      },
      {
        id: 'edit',
        label: 'Editar',
        items: [
          {
            id: 'find',
            label: 'Localizar e substituir',
            shortcut: 'Ctrl+F',
            disabled: !hasFile,
            onSelect: () => editorRef.current?.openSearch(),
          },
          {
            id: 'format',
            label: 'Formatar código',
            icon: <Sparkles size={13} />,
            shortcut: 'Shift+Alt+F',
            disabled: !hasFile,
            onSelect: handleFormat,
          },
          {
            id: 'search-proj',
            label: 'Pesquisar na pasta',
            disabled: !hasFolder,
            separatorBefore: true,
            onSelect: () => openSidebarPanel('search'),
          },
        ],
      },
      {
        id: 'view',
        label: 'Ver',
        items: [
          {
            id: 'cmd-palette',
            label: 'Paleta de Comandos...',
            icon: <Search size={13} />,
            shortcut: 'Ctrl+Shift+P',
            onSelect: () => {
              setPaletteOpen(true);
              setPaletteQuery('>');
            },
          },
          {
            id: 'open-welcome',
            label: 'Página de boas-vindas',
            onSelect: openWelcomeTab,
          },
          {
            id: 'toggle-side',
            label: prefs.sidebarOpen ? 'Recolher painel lateral' : 'Mostrar painel lateral',
            icon: <PanelLeft size={13} />,
            shortcut: 'Ctrl+B',
            separatorBefore: true,
            onSelect: () => updatePrefs({ sidebarOpen: !prefs.sidebarOpen }),
          },
          {
            id: 'toggle-bottom',
            label: prefs.bottomOpen ? 'Recolher painel inferior' : 'Mostrar painel inferior',
            icon: <PanelBottom size={13} />,
            shortcut: 'Ctrl+J',
            onSelect: () => updatePrefs({ bottomOpen: !prefs.bottomOpen }),
          },
          {
            id: 'theme-switch',
            label: isLightTheme ? 'Mudar para tema escuro' : 'Mudar para tema claro',
            icon: isLightTheme ? <Moon size={13} /> : <Sun size={13} />,
            separatorBefore: true,
            onSelect: toggleLightDarkTheme,
          },
          {
            id: 'toggle-android',
            label: isAndroidLayout ? 'Mudar para vista Desktop' : 'Pré-visualizar vista Android',
            icon: <Smartphone size={13} />,
            onSelect: () => updatePrefs({ platformMode: isAndroidLayout ? 'windows' : 'android' }),
          },
          {
            id: 'open-settings',
            label: 'Definições',
            icon: <Settings size={13} />,
            shortcut: 'Ctrl+,',
            separatorBefore: true,
            onSelect: openSettingsTab,
          },
        ],
      },
      {
        id: 'run',
        label: 'Execução',
        items: [
          {
            id: 'run-prog',
            label: snapshot.status === 'paused' ? 'Continuar execução' : 'Executar programa',
            icon: <Play size={13} />,
            shortcut: 'F5',
            disabled: !hasFile,
            onSelect: handleRun,
          },
          {
            id: 'step-over',
            label: 'Passo seguinte',
            icon: <SkipForward size={13} />,
            shortcut: 'F10',
            disabled: !hasFile,
            onSelect: handleStepOver,
          },
          {
            id: 'step-into',
            label: 'Entrar na função',
            icon: <CornerDownRight size={13} />,
            shortcut: 'F11',
            disabled: !hasFile,
            onSelect: handleStepInto,
          },
          {
            id: 'stop-prog',
            label: 'Parar execução',
            icon: <Square size={13} />,
            disabled: snapshot.status === 'idle',
            onSelect: handleStop,
          },
          {
            id: 'restart-prog',
            label: 'Reiniciar execução',
            icon: <RotateCcw size={13} />,
            disabled: !hasFile,
            onSelect: handleRestart,
          },
          {
            id: 'toggle-bp',
            label: 'Alternar ponto de paragem',
            disabled: !hasFile,
            separatorBefore: true,
            onSelect: () => toggleBreakpoint(cursorPos.line),
          },
        ],
      },
      {
        id: 'learn',
        label: 'Aprender',
        items: [
          {
            id: 'open-lexicon',
            label: 'Línguas nacionais e variantes',
            icon: <Languages size={13} />,
            onSelect: openTranslateTab,
          },
          {
            id: 'open-libs',
            label: 'Bibliotecas e módulos',
            icon: <Package size={13} />,
            onSelect: openLibrariesModal,
          },
          {
            id: 'learn-ex',
            label: 'Biblioteca de exemplos',
            icon: <BookOpen size={13} />,
            separatorBefore: true,
            onSelect: () => openLearnTab('examples'),
          },
          {
            id: 'learn-tut',
            label: 'Tutoriais guiados',
            onSelect: () => openLearnTab('tutorials'),
          },
          {
            id: 'learn-exer',
            label: 'Exercícios práticos',
            onSelect: () => openLearnTab('exercises'),
          },
          {
            id: 'learn-dict',
            label: 'Dicionário de programação',
            separatorBefore: true,
            onSelect: () => openLearnTab('dictionary'),
          },
          {
            id: 'learn-err',
            label: 'Explicação de erros',
            onSelect: () => openLearnTab('errors'),
          },
        ],
      },
      {
        id: 'help',
        label: 'Ajuda',
        items: [
          {
            id: 'welcome-help',
            label: 'Boas-vindas',
            onSelect: openWelcomeTab,
          },
          {
            id: 'check-updates',
            label: 'Verificar actualizações...',
            icon: <ArrowUpCircle size={13} />,
            onSelect: () => void handleCheckUpdates({ silent: false }),
          },
          {
            id: 'about',
            label: 'Sobre a Kisonéku IDE',
            icon: <Info size={13} />,
            separatorBefore: true,
            onSelect: () => setAboutOpen(true),
          },
        ],
      },
    ];
  }, [
    activeBundle,
    activeFile,
    prefs,
    isAndroidLayout,
    snapshot.status,
    cursorPos.line,
    handleOpenFolder,
    handleCloseFolder,
    openWelcomeTab,
    openSettingsTab,
  ]);

  const renderSidebarContent = (view: ActivityViewId) => {
    switch (view) {
      case 'explorer':
        return (
          <SidebarExplorer
            projects={projects}
            activeProject={activeBundle}
            recents={recents}
            activeFilePath={activeFile?.path ?? ''}
            dirtyFiles={dirtyFiles}
            onSelectProject={handleSelectProject}
            onOpenFolder={() => void handleOpenFolder()}
            onCreateWorkspaceFolder={() => setNewProjDialogOpen(true)}
            onCloseFolder={handleCloseFolder}
            onOpenRecent={(entry) => void handleOpenRecent(entry)}
            onDuplicateProject={handleDuplicateProject}
            onDeleteProject={handleDeleteProject}
            onSelectFile={handleSelectFile}
            onCreateFile={handleCreateFile}
            onCreateFolder={handleCreateFolder}
            onRenameFolder={handleRenameFolder}
            onDeleteFolder={handleDeleteFolder}
            onRenameFile={handleRenameFile}
            onDuplicateFile={handleDuplicateFile}
            onDeleteFile={handleDeleteFile}
            onSaveFile={handleSaveFile}
            onSetEntryFile={handleSetEntryFile}
            onDownloadFile={(f) => downloadTextFile(f.name, f.content)}
            onDownloadProjectFile={() => {
              if (!activeBundle) return;
              downloadTextFile(`${activeBundle.project.name}.mukproj`, JSON.stringify(activeBundle.project, null, 2));
            }}
            onImportFiles={handleImportFiles}
            onRefresh={async () => {
              if (activeBundle?.rootPath && (isTauriRuntime() || hostInfo.serverOnline)) {
                try {
                  const reloaded = await openDirectoryAtPath(activeBundle.rootPath, hostInfo.serverOnline);
                  registerOpenedBundle(reloaded);
                  showToast('Pasta actualizada do disco.');
                  return;
                } catch {
                  // fall back to full list reload
                }
              }
              const reloaded = await loadProjects(hostInfo.serverOnline);
              setProjects(reloaded);
              showToast('Explorador actualizado.');
            }}
          />
        );
      case 'search':
        if (!activeBundle) {
          return (
            <div className="vsc-no-folder">
              <div className="vsc-no-folder-title">Pesquisar</div>
              <p className="vsc-no-folder-desc">Abra uma pasta para pesquisar em todos os ficheiros.</p>
              <button type="button" className="vsc-primary-btn" onClick={() => void handleOpenFolder()}>
                <FolderOpen size={14} /> Abrir Pasta
              </button>
            </div>
          );
        }
        return (
          <SidebarSearch
            files={activeBundle.files}
            onJumpToMatch={(filePath, line) => {
              handleSelectFile(filePath);
              setTimeout(() => editorRef.current?.revealLine(line), 30);
            }}
          />
        );
      case 'debug':
        return (
          <SidebarDebug
            snapshot={snapshot}
            breakpoints={activeBreakpoints}
            activeFilePath={activeFile?.path ?? ''}
            onRun={handleRun}
            onStepOver={handleStepOver}
            onStepInto={handleStepInto}
            onStop={handleStop}
            onRestart={handleRestart}
            onToggleBreakpoint={toggleBreakpoint}
            onClearBreakpoints={() => {
              if (!activeFile) return;
              setBreakpointsByFile((prev) => ({ ...prev, [activeFile.path]: [] }));
              if (vmRef.current) vmRef.current.setBreakpoints([]);
            }}
            onJumpToLine={(ln) => {
              if (isAndroidLayout) setAndroidPane('editor');
              editorRef.current?.revealLine(ln);
            }}
          />
        );
      case 'lexicon':
      case 'libraries':
      case 'learn':
      case 'settings':
        return renderSidebarContent('explorer');
    }
  };

  const renderConsolePanel = () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
          {getLanguageProfile(activeBundle?.project.programmingLanguage ?? 'python').name} · {activePack.name} —{' '}
          <strong style={{ color: 'var(--text-primary)' }}>{translateExecutionStatus(snapshot.status)}</strong>
        </span>
        <button className="btn" style={{ height: 24, padding: '0 9px', fontSize: 11 }} onClick={() => setSnapshot(INITIAL_SNAPSHOT)}>
          Limpar
        </button>
      </div>

      <div className="console-output">
        {snapshot.output.length === 0 && snapshot.status === 'idle' && (
          <div style={{ color: 'var(--text-muted)' }}>
            {activeFile
              ? `Prima Executar (F5) para correr "${activeFile.name}".`
              : 'Abra ou crie um ficheiro para executar.'}
          </div>
        )}
        {snapshot.output.map((line, i) => (
          <div key={i} className="console-line">
            {line}
          </div>
        ))}
      </div>

      {snapshot.status === 'waiting_input' && (
        <form className="console-input-row" onSubmit={handleSubmitConsoleInput}>
          <span style={{ color: 'var(--accent)', fontSize: 12, fontWeight: 600 }}>
            {snapshot.inputPrompt ?? 'Entrada:'}
          </span>
          <input
            ref={consoleInputRef}
            value={consoleInput}
            onChange={(e) => setConsoleInput(e.target.value)}
            placeholder="Escreva e prima Enter..."
          />
          <button type="submit" className="btn btn-primary" style={{ height: 25, padding: '0 10px' }}>
            Enviar
          </button>
        </form>
      )}

      {snapshot.error && (
        <div className="clean-item" style={{ background: 'rgba(229, 107, 111, 0.08)', borderBottom: 'none' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <strong style={{ color: 'var(--status-err)', fontSize: 12 }}>
              [{snapshot.error.code}] Linha {snapshot.error.line}: {snapshot.error.message}
            </strong>
            <button
              className="btn"
              style={{ height: 24, padding: '0 8px', fontSize: 11 }}
              onClick={() => {
                setFocusedErrorCode(snapshot.error?.code ?? null);
                openLearnTab('errors');
              }}
            >
              Explicar erro
            </button>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{snapshot.error.explanation}</div>
          <div style={{ fontSize: 12, color: 'var(--accent)' }}>{snapshot.error.suggestion}</div>
        </div>
      )}

      {snapshot.status === 'finished' && (
        <div style={{ fontSize: 11.5, color: 'var(--status-ok)', display: 'flex', alignItems: 'center', gap: 5 }}>
          <CheckCircle2 size={13} /> Execução concluída em {snapshot.stepsExecuted} passo(s).
        </div>
      )}
    </div>
  );

  const renderProblemsPanel = () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {allDiagnostics.length === 0 ? (
        <div style={{ fontSize: 12, color: 'var(--status-ok)', display: 'flex', alignItems: 'center', gap: 6 }}>
          <CheckCircle2 size={14} />{' '}
          {activeFile
            ? `Sem erros nem avisos em "${activeFile.name}".`
            : 'Sem problemas detectados.'}
        </div>
      ) : (
        allDiagnostics.map((d) => (
          <div
            key={d.id}
            className="clean-item"
            style={{ cursor: 'pointer' }}
            onClick={() => {
              if (isAndroidLayout) setAndroidPane('editor');
              editorRef.current?.revealLine(d.line);
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 500, color: d.severity === 'error' ? 'var(--status-err)' : 'var(--status-warn)' }}>
                [{d.code}] Linha {d.line}:{d.column} — {d.message}
              </span>
              <button
                className="btn"
                style={{ height: 24, padding: '0 8px', fontSize: 11 }}
                onClick={(e) => {
                  e.stopPropagation();
                  setFocusedErrorCode(d.code);
                  openLearnTab('errors');
                }}
              >
                Explicar
              </button>
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{d.suggestion}</div>
          </div>
        ))
      )}
    </div>
  );

  const renderInspectorPanel = () => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 18 }}>
      <div>
        <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>
          Variáveis em memória
        </div>
        {snapshot.variables.length === 0 ? (
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Execute passo a passo (Passo) para observar variáveis.
          </div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Nome</th>
                <th>Tipo</th>
                <th>Valor</th>
                <th>Âmbito</th>
              </tr>
            </thead>
            <tbody>
              {snapshot.variables.map((v, i) => (
                <tr key={i}>
                  <td style={{ color: 'var(--accent)' }}>{v.name}</td>
                  <td style={{ color: 'var(--text-muted)' }}>{v.type}</td>
                  <td>{formatRuntimeValue(v.value)}</td>
                  <td style={{ color: 'var(--text-muted)' }}>
                    {v.scope === 'principal' ? 'Principal' : v.scope}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <div>
        <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>
          Pilha de chamadas
        </div>
        {snapshot.callStack.length === 0 ? (
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Sem execução activa.</div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Bloco / Função</th>
                <th>Linha</th>
              </tr>
            </thead>
            <tbody>
              {snapshot.callStack.map((f, i) => (
                <tr key={i}>
                  <td>{f.name === 'principal' ? 'Programa principal' : f.name}</td>
                  <td style={{ color: 'var(--text-muted)' }}>{f.line}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );

  const renderHistoryPanel = () => {
    const fileHist = historyEntries.filter((h) => h.filePath === activeFile?.path);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {fileHist.length === 0 ? (
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Guarde ou formate o ficheiro para registar pontos no histórico de alterações.
          </div>
        ) : (
          fileHist.map((entry) => (
            <div
              key={entry.id}
              className="clean-item"
              style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
            >
              <div>
                <div style={{ fontSize: 12, fontWeight: 500 }}>{entry.label}</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  {new Date(entry.timestamp).toLocaleString()} · {entry.content.split('\n').length} linha(s)
                </div>
              </div>
              <button
                className="btn"
                onClick={() => {
                  handleEditorChange(entry.content);
                  showToast('Versão restaurada do histórico.');
                }}
              >
                Restaurar
              </button>
            </div>
          ))
        )}
      </div>
    );
  };

  if (!ready) {
    return (
      <div className="vsc-shell" style={{ alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>A inicializar Kisonéku IDE...</div>
      </div>
    );
  }

  const androidSymbolKeys = [
    { label: '(', insert: '()', back: 1 },
    { label: ')', insert: ')', back: 0 },
    { label: '"', insert: '""', back: 1 },
    { label: '=', insert: ' = ', back: 0 },
    { label: ':', insert: ': ', back: 0 },
    { label: '..', insert: '..', back: 0 },
    { label: '+', insert: ' + ', back: 0 },
    { label: '-', insert: ' - ', back: 0 },
    { label: '*', insert: ' * ', back: 0 },
    { label: '/', insert: ' / ', back: 0 },
    { label: '<', insert: ' < ', back: 0 },
    { label: '>', insert: ' > ', back: 0 },
    { label: '{ }', insert: '{\n  \n}', back: 2 },
    { label: '[ ]', insert: '[]', back: 1 },
    { label: 'Avançar ⇥', insert: '  ', back: 0 },
  ];

  const androidKeywordKeys = [
    getKeywordForConcept(activeVariant, 'OUTPUT'),
    getKeywordForConcept(activeVariant, 'INPUT'),
    getKeywordForConcept(activeVariant, 'VAR'),
    getKeywordForConcept(activeVariant, 'IF'),
    getKeywordForConcept(activeVariant, 'START'),
    getKeywordForConcept(activeVariant, 'END'),
  ];

  const errorCount = allDiagnostics.filter((d) => d.severity === 'error').length;
  const warnCount = allDiagnostics.filter((d) => d.severity === 'warning').length;
  const isDirtyActive = activeFile ? dirtyFiles.has(activeFile.path) : false;
  const langProfile = getLanguageProfile(activeProgLang);

  const openEditorContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    const isCode = Boolean(activeFile && isMukandaFile(activeFile.name));
    setContextMenu({
      x: e.clientX,
      y: e.clientY,
      items: isCode
        ? [
            { id: 'ctx-run', label: 'Executar ficheiro', icon: <Play size={13} />, shortcut: 'F5', onSelect: handleRun },
            { id: 'ctx-step', label: 'Depurar passo a passo', icon: <SkipForward size={13} />, shortcut: 'F10', onSelect: handleStepOver },
            { id: 'ctx-fmt', label: 'Formatar código', icon: <Sparkles size={13} />, shortcut: 'Shift+Alt+F', separatorBefore: true, onSelect: handleFormat },
            { id: 'ctx-find', label: 'Localizar e substituir', icon: <Search size={13} />, shortcut: 'Ctrl+F', onSelect: () => editorRef.current?.openSearch() },
            { id: 'ctx-bp', label: `Ponto de paragem na linha ${cursorPos.line}`, separatorBefore: true, onSelect: () => toggleBreakpoint(cursorPos.line) },
            { id: 'ctx-exp', label: 'Exportar código...', icon: <FileOutput size={13} />, onSelect: () => setExportOpen(true) },
          ]
        : [
            { id: 'ctx-find', label: 'Localizar e substituir', icon: <Search size={13} />, shortcut: 'Ctrl+F', onSelect: () => editorRef.current?.openSearch() },
            { id: 'ctx-save', label: 'Guardar ficheiro', icon: <Save size={13} />, shortcut: 'Ctrl+S', separatorBefore: true, onSelect: () => handleSaveFile() },
          ],
    });
  };

  const brandMark = (
    <div className="brand-pill">
      <svg width="18" height="18" viewBox="0 0 64 64" fill="none">
        <rect width="64" height="64" rx="16" fill="var(--bg-elevated)" />
        <path d="M21 17V47" stroke="var(--accent)" strokeWidth="5.5" strokeLinecap="round" />
        <path d="M43 18L26 32L43 46" stroke="var(--text-primary)" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span>Kisonéku</span>
    </div>
  );

  const hiddenFileInput = (
    <>
      <input
        ref={fileUploadRef}
        type="file"
        multiple
        style={{ display: 'none' }}
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            handleImportFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />
      <input
        ref={(el) => {
          folderUploadRef.current = el;
          if (el) {
            el.setAttribute('webkitdirectory', '');
            el.setAttribute('directory', '');
          }
        }}
        type="file"
        multiple
        style={{ display: 'none' }}
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void handleImportFolderFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />
    </>
  );

  const renderEditor = () => {
    if (!activeFile || !activeBundle) {
      return (
        <EmptyEditorState
          isMobile={isAndroidLayout}
          onShowCommands={() => {
            setPaletteOpen(true);
            setPaletteQuery('>');
          }}
          onOpenRecent={() => {
            setPaletteOpen(true);
            setPaletteQuery('');
          }}
          onOpenFile={() => fileUploadRef.current?.click()}
          onOpenFolder={() => void handleOpenFolder()}
          onNewFile={() => {
            if (!activeBundle) setNewProjDialogOpen(true);
            else setNewFileDialogOpen(true);
          }}
          onOpenLearn={() => openLearnTab('examples')}
        />
      );
    }
    return (
    <div className="editor-sheet" style={{ display: 'flex', flexDirection: 'column' }} onContextMenu={openEditorContextMenu}>
      {errorCount > 0 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            padding: '7px 12px',
            background: 'rgba(229, 107, 111, 0.12)',
            borderBottom: '1px solid rgba(229, 107, 111, 0.35)',
            fontSize: 12,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--status-err)' }}>
            <AlertTriangle size={14} />
            <span>
              <strong>Perfil activo: {langProfile.name} · {activePack.name} · {activeVariant.name}</strong> — {errorCount} erro(s) detectado(s). Execução bloqueada até corrigir ou converter.
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={handleConvertActiveFileToTarget}
            >
              Converter para {langProfile.name}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={handleApplyStarterTemplateForTarget}
            >
              Carregar modelo {langProfile.name}
            </button>
          </div>
        </div>
      )}
      <div style={{ flex: 1, minHeight: 0, display: 'flex' }}>
        <MukandaCodeEditor
          ref={editorRef}
          value={activeFile.content}
          fileName={activeFile.name}
          variant={activeVariant}
          programmingLanguage={activeBundle.project.programmingLanguage}
          diagnostics={allDiagnostics}
          breakpoints={activeBreakpoints}
          activeDebugLine={snapshot.currentLine}
          activeDependencies={activeBundle.project.dependencies}
          fontSize={prefs.fontSize}
          tabSize={prefs.tabSize}
          wordWrap={Boolean(prefs.wordWrap)}
          showLineNumbers={prefs.showLineNumbers !== false}
          showInlineHints={Boolean(prefs.showInlineHints)}
          themeId={prefs.theme}
          onChange={handleEditorChange}
          onToggleBreakpoint={toggleBreakpoint}
          onCursorChange={(line, col) => setCursorPos({ line, col })}
          onSaveShortcut={() => handleSaveFile()}
          onRunShortcut={handleRun}
          onFormatShortcut={handleFormat}
        />
      </div>
    </div>
    );
  };

  const renderMainContentArea = () => {
    if (activeFilePath === WELCOME_TAB) {
      return (
        <WelcomeTab
          recents={recents}
          showOnStartup={prefs.showWelcomeOnStartup !== false}
          onToggleShowOnStartup={(val) => updatePrefs({ showWelcomeOnStartup: val })}
          onNewFile={() => {
            if (!activeBundle) setNewProjDialogOpen(true);
            else setNewFileDialogOpen(true);
          }}
          onOpenFile={() => fileUploadRef.current?.click()}
          onOpenFolder={() => void handleOpenFolder()}
          onCreateFolder={() => setNewProjDialogOpen(true)}
          onOpenRecent={(entry) => void handleOpenRecent(entry)}
          onRemoveRecent={(id) => setRecents(removeRecentWorkspace(id))}
          onOpenLearn={() => openLearnTab('examples')}
          onOpenLexicon={openTranslateTab}
          onOpenSettings={openSettingsTab}
        />
      );
    }
    if (activeFilePath === LEARN_TAB) {
      return (
        <LearnEditorTab
          activeSubTab={learnSubTab}
          focusedErrorCode={focusedErrorCode}
          currentEditorCode={activeBundle?.files.find((f) => f.path === activeBundle.project.entryFile)?.content ?? ''}
          pack={activePack}
          variant={activeVariant}
          programmingLanguage={activeProgLang}
          progress={progress}
          onChangeSubTab={setLearnSubTab}
          onOpenExampleInEditor={handleOpenExample}
          onLoadStarterInEditor={handleLoadStarter}
          onMarkTutorialDone={(id) => {
            setProgress((prev) => {
              const next = {
                ...prev,
                completedTutorials: prev.completedTutorials.includes(id)
                  ? prev.completedTutorials
                  : [...prev.completedTutorials, id],
                lastActivityAt: new Date().toISOString(),
              };
              saveProgress(next);
              return next;
            });
          }}
          onMarkExerciseDone={(id) => {
            setProgress((prev) => {
              const next = {
                ...prev,
                completedExercises: prev.completedExercises.includes(id)
                  ? prev.completedExercises
                  : [...prev.completedExercises, id],
                lastActivityAt: new Date().toISOString(),
              };
              saveProgress(next);
              return next;
            });
          }}
          onResetProgress={() => {
            const reset = { ...DEFAULT_PROGRESS, lastActivityAt: new Date().toISOString() };
            setProgress(reset);
            saveProgress(reset);
            showToast('Progresso de aprendizagem reposto.');
          }}
        />
      );
    }
    if (activeFilePath === TRANSLATE_TAB) {
      const targetCodeFile =
        activeBundle?.files.find((f) => f.path === activeBundle.project.entryFile) ?? activeBundle?.files[0] ?? null;
      return (
        <TranslateEditorTab
          packs={safePacks}
          activePack={activePack}
          activeVariant={activeVariant}
          activeProgrammingLanguage={activeProgLang}
          activeFileContent={targetCodeFile?.content ?? null}
          activeFileName={targetCodeFile?.name ?? null}
          onSelectPackVariant={handleSelectPackVariant}
          onChangeProgrammingLanguage={handleProgrammingLanguageChange}
          onUpdatePacks={(next) => {
            setPacks(next);
            saveLexicons(next);
          }}
          onApplyCodeToEditor={(nextCode) => {
            if (!activeBundle || !targetCodeFile) {
              ensureScratchWorkspace(activeProgLang, 'traduzido', nextCode);
              showToast('Código traduzido aberto em rascunho.');
              return;
            }
            const now = new Date().toISOString();
            updateProjectBundle({
              ...activeBundle,
              files: activeBundle.files.map((f) =>
                f.path === targetCodeFile.path ? { ...f, content: nextCode, updatedAt: now } : f
              ),
            });
            handleSelectFile(targetCodeFile.path);
            showToast(`Código traduzido aplicado em "${targetCodeFile.name}".`);
          }}
          onInsertSnippet={(snippet) => {
            if (!activeBundle || !targetCodeFile) {
              ensureScratchWorkspace(activeProgLang, 'rascunho', snippet + '\n');
              return;
            }
            handleSelectFile(targetCodeFile.path);
            setTimeout(() => editorRef.current?.insertAtCursor(snippet + '\n'), 40);
          }}
        />
      );
    }
    if (activeFilePath === SETTINGS_TAB) {
      return (
        <SettingsEditorTab
          prefs={prefs}
          hasWorkspace={Boolean(activeBundle)}
          workspaceName={activeBundle?.project.name}
          programmingLanguage={activeProgLang}
          nationalLanguageId={activePack.id}
          variantId={activeVariant.id}
          packs={safePacks}
          hostInfo={hostInfo}
          appVersion={appVersion}
          updateState={updateState}
          checkingUpdates={checkingUpdates}
          onCheckUpdates={() => void handleCheckUpdates({ silent: false })}
          onUpdatePrefs={updatePrefs}
          onResetPrefs={() => {
            setPrefs(DEFAULT_PREFS);
            savePrefs(DEFAULT_PREFS);
            showToast('Definições repostas para os valores padrão.');
          }}
          onChangeProgrammingLanguage={handleProgrammingLanguageChange}
          onSelectPackVariant={handleSelectPackVariant}
        />
      );
    }
    return renderEditor();
  };

  const renderBrowserTabs = (compact = false) => (
    <div style={{ display: 'flex', alignItems: 'flex-end', flex: 1, minWidth: 0 }}>
      <div className="browser-tabs">
        {openTabs.map((tabPath) => {
          const isSpecial = isSpecialTabId(tabPath);
          const fileObj = isSpecial ? null : activeBundle?.files.find((f) => f.path === tabPath);
          if (!isSpecial && !fileObj) return null;
          const isActive = tabPath === activeFilePath;
          const isDirty = !isSpecial && dirtyFiles.has(tabPath);
          const tabTitle =
            tabPath === WELCOME_TAB
              ? 'Bem-vindo'
              : tabPath === SETTINGS_TAB
                ? 'Definições'
                : tabPath === LEARN_TAB
                  ? 'Aprendizagem'
                  : tabPath === TRANSLATE_TAB
                    ? 'Tradução'
                    : fileObj!.name;
          return (
            <div
              key={tabPath}
              className={`browser-tab ${isActive ? 'active' : ''} ${isDirty ? 'dirty' : ''}`}
              onClick={() => setActiveFilePath(tabPath)}
            >
              {tabPath === SETTINGS_TAB ? (
                <Settings size={13} color={isActive ? 'var(--accent)' : 'var(--text-muted)'} style={{ flexShrink: 0 }} />
              ) : tabPath === LEARN_TAB ? (
                <GraduationCap size={13} color={isActive ? 'var(--accent)' : 'var(--text-muted)'} style={{ flexShrink: 0 }} />
              ) : tabPath === TRANSLATE_TAB ? (
                <Languages size={13} color={isActive ? 'var(--accent)' : 'var(--text-muted)'} style={{ flexShrink: 0 }} />
              ) : tabPath === WELCOME_TAB ? (
                <Sparkles size={13} color={isActive ? 'var(--accent)' : 'var(--text-muted)'} style={{ flexShrink: 0 }} />
              ) : (
                <FileTypeIcon fileName={fileObj!.name} size={13} active={isActive} />
              )}
              <span className="browser-tab-title">{tabTitle}</span>
              <span className="tab-status-slot">
                {isDirty && <span className="tab-dirty-dot" title="Alterações por guardar" />}
                <button
                  type="button"
                  className="tab-close-btn"
                  title="Fechar separador"
                  onClick={(e) => {
                    e.stopPropagation();
                    closeTab(tabPath);
                  }}
                >
                  <X size={11} />
                </button>
              </span>
            </div>
          );
        })}
      </div>
      {!compact && (
        <button
          type="button"
          className="browser-tab-new"
          title="Novo ficheiro"
          onClick={() => (activeBundle ? setNewFileDialogOpen(true) : setNewProjDialogOpen(true))}
        >
          <Plus size={14} />
        </button>
      )}
    </div>
  );

  const renderIdeModals = () => (
    <>
      <IdeModalWindow
        open={activeModal === 'lexicon'}
        title="Línguas Nacionais e Vocabulário"
        subtitle={`${activePack.name} · ${activeVariant.name} (${activeVariant.region})`}
        icon={<Languages size={18} color="var(--accent)" />}
        maxWidth={1180}
        onClose={() => setActiveModal(null)}
      >
        <TranslateEditorTab
          packs={safePacks}
          activePack={activePack}
          activeVariant={activeVariant}
          activeProgrammingLanguage={activeProgLang}
          activeFileContent={activeFile?.content ?? null}
          activeFileName={activeFile?.name ?? null}
          onSelectPackVariant={handleSelectPackVariant}
          onChangeProgrammingLanguage={handleProgrammingLanguageChange}
          onUpdatePacks={(next) => {
            setPacks(next);
            saveLexicons(next);
          }}
          onApplyCodeToEditor={(nextCode) => {
            if (!activeBundle || !activeFile) {
              ensureScratchWorkspace(activeProgLang, 'traduzido', nextCode);
              showToast('Código traduzido aberto em rascunho.');
              setActiveModal(null);
              return;
            }
            const now = new Date().toISOString();
            updateProjectBundle({
              ...activeBundle,
              files: activeBundle.files.map((f) =>
                f.path === activeFile.path ? { ...f, content: nextCode, updatedAt: now } : f
              ),
            });
            setActiveModal(null);
            showToast(`Código traduzido aplicado em "${activeFile.name}".`);
          }}
          onInsertSnippet={(snippet) => {
            if (!activeBundle || !activeFile) {
              ensureScratchWorkspace(activeProgLang, 'rascunho', snippet + '\n');
              setActiveModal(null);
              return;
            }
            setActiveModal(null);
            setTimeout(() => editorRef.current?.insertAtCursor(snippet + '\n'), 40);
          }}
        />
      </IdeModalWindow>

      <IdeModalWindow
        open={activeModal === 'libraries'}
        title="Bibliotecas e Módulos"
        subtitle={`${activeBundle?.project.dependencies.length ?? 0} activa(s) · Perfil ${langProfile.name}`}
        icon={<Package size={18} color="var(--accent)" />}
        maxWidth={1060}
        onClose={() => setActiveModal(null)}
      >
        <LibrariesModalContent
          activeDependencies={activeBundle?.project.dependencies ?? []}
          programmingLanguage={activeProgLang}
          hasActiveFile={Boolean(activeFile && isMukandaFile(activeFile.name))}
          onToggleDependency={handleToggleDependency}
          onInsertImport={(libId) => {
            handleInsertImport(libId);
            setActiveModal(null);
          }}
        />
      </IdeModalWindow>

      <IdeModalWindow
        open={activeModal === 'learn'}
        title="Centro de Aprendizagem"
        subtitle={`Exemplos, tutoriais, exercícios, dicionário e guia de erros · ${langProfile.name}`}
        icon={<GraduationCap size={18} color="var(--accent)" />}
        maxWidth={1180}
        onClose={() => setActiveModal(null)}
      >
        <LearnEditorTab
          activeSubTab={learnSubTab}
          focusedErrorCode={focusedErrorCode}
          currentEditorCode={activeFile?.content ?? ''}
          pack={activePack}
          variant={activeVariant}
          programmingLanguage={activeProgLang}
          progress={progress}
          onChangeSubTab={setLearnSubTab}
          onOpenExampleInEditor={(ex) => {
            handleOpenExample(ex);
            setActiveModal(null);
          }}
          onLoadStarterInEditor={(fileName, code, targetLang) => {
            handleLoadStarter(fileName, code, targetLang);
            setActiveModal(null);
          }}
          onMarkTutorialDone={(id) => {
            setProgress((prev) => {
              const next = {
                ...prev,
                completedTutorials: prev.completedTutorials.includes(id)
                  ? prev.completedTutorials
                  : [...prev.completedTutorials, id],
                lastActivityAt: new Date().toISOString(),
              };
              saveProgress(next);
              return next;
            });
          }}
          onMarkExerciseDone={(id) => {
            setProgress((prev) => {
              const next = {
                ...prev,
                completedExercises: prev.completedExercises.includes(id)
                  ? prev.completedExercises
                  : [...prev.completedExercises, id],
                lastActivityAt: new Date().toISOString(),
              };
              saveProgress(next);
              return next;
            });
          }}
          onResetProgress={() => {
            const reset = { ...DEFAULT_PROGRESS, lastActivityAt: new Date().toISOString() };
            setProgress(reset);
            saveProgress(reset);
            showToast('Progresso de aprendizagem reposto.');
          }}
        />
      </IdeModalWindow>

      <IdeModalWindow
        open={activeModal === 'settings'}
        title="Configurações"
        subtitle="Editor, aparência, execução, linguagem de destino e ambiente"
        icon={<Settings size={18} color="var(--accent)" />}
        maxWidth={980}
        onClose={() => setActiveModal(null)}
      >
        <SettingsEditorTab
          prefs={prefs}
          hasWorkspace={Boolean(activeBundle)}
          workspaceName={activeBundle?.project.name}
          programmingLanguage={activeProgLang}
          nationalLanguageId={activePack.id}
          variantId={activeVariant.id}
          packs={safePacks}
          hostInfo={hostInfo}
          appVersion={appVersion}
          updateState={updateState}
          checkingUpdates={checkingUpdates}
          onCheckUpdates={() => void handleCheckUpdates({ silent: false })}
          onUpdatePrefs={updatePrefs}
          onResetPrefs={() => {
            setPrefs(DEFAULT_PREFS);
            savePrefs(DEFAULT_PREFS);
            showToast('Definições repostas para os valores padrão.');
          }}
          onChangeProgrammingLanguage={handleProgrammingLanguageChange}
          onSelectPackVariant={handleSelectPackVariant}
        />
      </IdeModalWindow>

      <UpdateModal
        open={updateModalOpen}
        update={updateState}
        checking={checkingUpdates}
        installing={installingUpdate}
        installMessage={updateInstallMsg}
        installError={updateInstallErr}
        autoCheckUpdates={prefs.autoCheckUpdates !== false}
        autoUpdate={Boolean(prefs.autoUpdate)}
        onToggleAutoCheck={(val) => updatePrefs({ autoCheckUpdates: val })}
        onToggleAutoUpdate={(val) => updatePrefs({ autoUpdate: val })}
        onCheckAgain={() => void handleCheckUpdates({ silent: false })}
        onInstallNow={() => void handleInstallUpdate(updateState, false)}
        onClose={() => setUpdateModalOpen(false)}
      />
    </>
  );

  // Android Touch Layout
  if (isAndroidLayout) {
    const mobileShell = (
      <div className="ide-shell" data-platform="android">
        {hiddenFileInput}
        <header className="browser-chrome">
          <div className="omnibar-row" style={{ height: 48, padding: '0 10px' }}>
            {brandMark}

            <div className="exec-cluster">
              <button className="exec-btn run" onClick={handleRun} title="Executar">
                <Play size={13} /> Executar
              </button>
              <button className="exec-btn" onClick={handleStepOver} title="Passo seguinte">
                <SkipForward size={13} />
              </button>
              <button
                className="exec-btn stop"
                disabled={snapshot.status === 'idle'}
                onClick={handleStop}
                title="Parar"
              >
                <Square size={12} />
              </button>
            </div>

            <div ref={androidMenuRef} className="omnibar-actions" style={{ position: 'relative' }}>
              <button className="btn btn-icon" disabled={!activeFile || !isMukandaFile(activeFile.name)} onClick={() => setExportOpen(true)} title="Exportar">
                <FileOutput size={14} />
              </button>
              <button
                className="btn btn-icon"
                onClick={() => setAndroidMenuOpen((v) => !v)}
                title="Mais opções"
              >
                <MoreVertical size={15} />
              </button>
              {androidMenuOpen && (
                <div className="menu-dropdown" style={{ right: 0, left: 'auto' }}>
                  <button
                    className="menu-item"
                    onClick={() => {
                      handleSaveFile();
                      setAndroidMenuOpen(false);
                    }}
                  >
                    <span className="menu-item-label"><Save size={13} /> Guardar ficheiro</span>
                  </button>
                  <button
                    className="menu-item"
                    onClick={() => {
                      handleFormat();
                      setAndroidMenuOpen(false);
                    }}
                  >
                    <span className="menu-item-label"><Sparkles size={13} /> Formatar código</span>
                  </button>
                  <button
                    className="menu-item"
                    onClick={() => {
                      toggleLightDarkTheme();
                      setAndroidMenuOpen(false);
                    }}
                  >
                    <span className="menu-item-label">
                      {isLightTheme ? <Moon size={13} /> : <Sun size={13} />}
                      {isLightTheme ? 'Tema escuro' : 'Tema claro'}
                    </span>
                  </button>
                  <div className="menu-separator" />
                  <button
                    className="menu-item"
                    onClick={() => {
                      openTranslateTab();
                      setAndroidMenuOpen(false);
                    }}
                  >
                    <span className="menu-item-label"><Languages size={13} /> Línguas e variantes</span>
                  </button>
                  <button
                    className="menu-item"
                    onClick={() => {
                      openLibrariesModal();
                      setAndroidMenuOpen(false);
                    }}
                  >
                    <span className="menu-item-label"><Package size={13} /> Bibliotecas</span>
                  </button>
                  <button
                    className="menu-item"
                    onClick={() => {
                      setActivityView('search');
                      setAndroidPane('extra');
                      setAndroidMenuOpen(false);
                    }}
                  >
                    <span className="menu-item-label"><Search size={13} /> Pesquisar no projecto</span>
                  </button>
                  <button
                    className="menu-item"
                    onClick={() => {
                      openSettingsTab();
                      setAndroidMenuOpen(false);
                    }}
                  >
                    <span className="menu-item-label"><Settings size={13} /> Configurações</span>
                  </button>
                  <button
                    className="menu-item"
                    onClick={() => {
                      setAndroidMenuOpen(false);
                      void handleCheckUpdates({ silent: false });
                    }}
                  >
                    <span className="menu-item-label"><ArrowUpCircle size={13} /> Verificar actualizações</span>
                  </button>
                  <div className="menu-separator" />
                  <button
                    className="menu-item"
                    onClick={() => {
                      updatePrefs({ platformMode: 'windows' });
                      setAndroidMenuOpen(false);
                    }}
                  >
                    <span className="menu-item-label">Mudar para vista Windows</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              gap: 6,
              padding: '6px 10px',
              background: 'var(--bg-canvas)',
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <SelectMenu<ProgrammingLanguageId>
                compact
                value={activeProgLang}
                onChange={handleProgrammingLanguageChange}
                ariaLabel="Linguagem de programação alvo"
                options={[
                  { value: 'visualg', label: 'VisuAlg' },
                  { value: 'portugol', label: 'Portugol Studio' },
                  { value: 'python', label: 'Python' },
                  { value: 'csharp', label: 'C#' },
                ]}
              />
            </div>
            <div style={{ flex: 1.35, minWidth: 0 }}>
              <SelectMenu
                compact
                align="right"
                value={`${activePack.id}::${activeVariant.id}`}
                onChange={(val) => {
                  const [pId, vId] = val.split('::');
                  handleSelectPackVariant(pId, vId);
                }}
                ariaLabel="Língua nacional e variante"
                options={safePacks.flatMap((p) =>
                  p.variants.map((v) => ({
                    value: `${p.id}::${v.id}`,
                    label: `${p.name} (${v.region})`,
                    sublabel: v.name,
                  }))
                )}
              />
            </div>
          </div>
        </header>

        <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: '0 8px' }}>
          {androidPane === 'editor' && (
            <>
              <div style={{ paddingTop: 2 }}>{renderBrowserTabs(true)}</div>
              {renderMainContentArea()}
              {activeFile && (
              <div className="android-symbol-bar">
                {androidKeywordKeys.map((kw) => (
                  <button
                    key={kw}
                    className="symbol-key symbol-key-kw"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      const isOutput = kw === getKeywordForConcept(activeVariant, 'OUTPUT');
                      editorRef.current?.insertAtCursor(isOutput ? `${kw}("")` : `${kw} `, isOutput ? 2 : 0);
                    }}
                  >
                    {kw}
                  </button>
                ))}
                {androidSymbolKeys.map((sym) => (
                  <button
                    key={sym.label}
                    className="symbol-key"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      editorRef.current?.insertAtCursor(sym.insert, sym.back);
                    }}
                  >
                    {sym.label}
                  </button>
                ))}
              </div>
              )}
            </>
          )}

          {androidPane === 'files' && (
            <div className="sidebar" style={{ width: '100%', flex: 1 }}>
              {renderSidebarContent('explorer')}
            </div>
          )}

          {androidPane === 'console' && (
            <div className="editor-sheet" style={{ flex: 1, overflowY: 'auto', padding: 14, display: 'flex', flexDirection: 'column', gap: 14 }}>
              {renderConsolePanel()}
              <div style={{ borderTop: '1px solid var(--border-hairline)', paddingTop: 10 }}>
                <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
                  Problemas ({errorCount} erros, {warnCount} avisos)
                </div>
                {renderProblemsPanel()}
              </div>
            </div>
          )}

          {androidPane === 'debug' && (
            <div className="sidebar" style={{ width: '100%', flex: 1 }}>
              {renderSidebarContent('debug')}
            </div>
          )}

          {androidPane === 'learn' && (
            <div className="sidebar" style={{ width: '100%', flex: 1 }}>
              {renderSidebarContent('learn')}
            </div>
          )}

          {androidPane === 'extra' && (
            <div className="sidebar" style={{ width: '100%', flex: 1 }}>
              {renderSidebarContent(activityView)}
            </div>
          )}
        </div>

        <nav className="android-bottom-nav">
          <button className={`android-nav-btn ${androidPane === 'files' ? 'active' : ''}`} onClick={() => setAndroidPane('files')}>
            <FolderTree size={18} />
            <span>Ficheiros</span>
          </button>
          <button className={`android-nav-btn ${androidPane === 'editor' ? 'active' : ''}`} onClick={() => setAndroidPane('editor')}>
            <Code2 size={18} />
            <span>Editor</span>
          </button>
          <button className={`android-nav-btn ${androidPane === 'console' ? 'active' : ''}`} onClick={() => setAndroidPane('console')}>
            <Terminal size={18} />
            <span>Consola{errorCount > 0 ? ` (${errorCount})` : ''}</span>
          </button>
          <button className={`android-nav-btn ${androidPane === 'debug' ? 'active' : ''}`} onClick={() => setAndroidPane('debug')}>
            <Bug size={18} />
            <span>Depurar</span>
          </button>
          <button className={`android-nav-btn ${activeModal === 'learn' ? 'active' : ''}`} onClick={() => openLearnTab()}>
            <GraduationCap size={18} />
            <span>Aprender</span>
          </button>
        </nav>

        <ExportModal
          open={exportOpen && Boolean(activeFile)}
          sourceCode={activeFile?.content ?? ''}
          sourceFileName={activeFile?.name ?? 'principal.muk'}
          sourceLanguage={activeProgLang}
          defaultTarget={activeProgLang}
          variant={activeVariant}
          dependencies={activeBundle?.project.dependencies ?? []}
          hostInfo={hostInfo}
          onClose={() => setExportOpen(false)}
        />

        <NewProjectDialog
          open={newProjDialogOpen}
          defaultProgLang={activeProgLang}
          defaultNationalLangId={activePack.id}
          defaultVariantId={activeVariant.id}
          packs={safePacks}
          onClose={() => setNewProjDialogOpen(false)}
          onCreate={handleCreateProject}
        />

        <NewFileDialog
          open={newFileDialogOpen && Boolean(activeBundle)}
          existingNames={activeBundle?.files.map((f) => f.name) ?? []}
          onClose={() => setNewFileDialogOpen(false)}
          onCreate={handleCreateFile}
        />

        {renderIdeModals()}

        {statusBanner && <div className="toast-banner">{statusBanner}</div>}
      </div>
    );

    if (prefs.platformMode === 'android' && viewportWidth >= 820) {
      return (
        <div style={{ width: '100%', height: '100%', background: 'var(--bg-canvas)', display: 'flex', justifyContent: 'center' }}>
          <div className="android-preview-frame">{mobileShell}</div>
        </div>
      );
    }
    return mobileShell;
  }

  // Desktop / Windows & Linux — VS Code Dark Modern Workbench Layout
  const activityItems: { id: ActivityViewId; label: string; icon: React.ReactNode }[] = [
    { id: 'explorer', label: 'Explorador', icon: <FolderTree size={20} strokeWidth={1.6} /> },
    { id: 'search', label: 'Pesquisar', icon: <Search size={20} strokeWidth={1.6} /> },
    { id: 'debug', label: 'Execução e Depuração', icon: <Bug size={20} strokeWidth={1.6} /> },
    { id: 'lexicon', label: 'Línguas Nacionais', icon: <Languages size={20} strokeWidth={1.6} /> },
    { id: 'libraries', label: 'Bibliotecas e Módulos', icon: <Package size={20} strokeWidth={1.6} /> },
    { id: 'learn', label: 'Centro de Aprendizagem', icon: <GraduationCap size={20} strokeWidth={1.6} /> },
  ];

  const isCommandMode = paletteQuery.trimStart().startsWith('>');
  const normalizedPaletteQ = (isCommandMode ? paletteQuery.trimStart().slice(1) : paletteQuery)
    .trim()
    .toLowerCase();

  const paletteCommands: { id: string; label: string; shortcut?: string; action: () => void }[] = [
    { id: 'cmd-open-folder', label: 'Ficheiro: Abrir Pasta...', shortcut: 'Ctrl+K Ctrl+O', action: () => void handleOpenFolder() },
    { id: 'cmd-new-folder', label: 'Ficheiro: Criar Nova Pasta de Projecto...', action: () => setNewProjDialogOpen(true) },
    { id: 'cmd-new-file', label: 'Ficheiro: Novo Ficheiro...', shortcut: 'Ctrl+N', action: () => (activeBundle ? setNewFileDialogOpen(true) : setNewProjDialogOpen(true)) },
    { id: 'cmd-open-file', label: 'Ficheiro: Abrir Ficheiro...', shortcut: 'Ctrl+O', action: () => fileUploadRef.current?.click() },
    ...(activeBundle ? [{ id: 'cmd-close-folder', label: 'Ficheiro: Fechar Pasta', action: handleCloseFolder }] : []),
    ...(activeFile
      ? [
          { id: 'cmd-run', label: 'Execução: Executar Programa', shortcut: 'F5', action: handleRun },
          { id: 'cmd-step', label: 'Execução: Depurar Passo a Passo', shortcut: 'F10', action: handleStepOver },
          { id: 'cmd-format', label: 'Editor: Formatar Código', shortcut: 'Shift+Alt+F', action: handleFormat },
          { id: 'cmd-save', label: 'Ficheiro: Guardar Ficheiro', shortcut: 'Ctrl+S', action: () => handleSaveFile() },
          { id: 'cmd-export', label: 'Exportar: Converter e Exportar Código...', action: () => setExportOpen(true) },
        ]
      : []),
    { id: 'cmd-settings', label: 'Preferências: Abrir Configurações', shortcut: 'Ctrl+,', action: openSettingsTab },
    { id: 'cmd-learn', label: 'Aprender: Abrir Centro de Aprendizagem', action: () => openLearnTab() },
    { id: 'cmd-translate', label: 'Tradução: Abrir Línguas e Vocabulário', action: openTranslateTab },
    { id: 'cmd-libraries', label: 'Bibliotecas: Gerir Bibliotecas e Módulos', action: openLibrariesModal },
    { id: 'cmd-welcome', label: 'Ajuda: Boas-vindas', action: openWelcomeTab },
    { id: 'cmd-updates', label: 'Sistema: Verificar Actualizações...', action: () => void handleCheckUpdates({ silent: false }) },
    {
      id: 'cmd-theme',
      label: isLightTheme ? 'Tema: Mudar para Escuro Moderno' : 'Tema: Mudar para Claro',
      action: toggleLightDarkTheme,
    },
    { id: 'cmd-toggle-sidebar', label: 'Ver: Alternar Painel Lateral', shortcut: 'Ctrl+B', action: () => updatePrefs({ sidebarOpen: !prefs.sidebarOpen }) },
    { id: 'cmd-toggle-panel', label: 'Ver: Alternar Painel Inferior', shortcut: 'Ctrl+J', action: () => updatePrefs({ bottomOpen: !prefs.bottomOpen }) },
    { id: 'cmd-lang-py', label: 'Múkanda: Mudar Linguagem Alvo para Python', action: () => handleProgrammingLanguageChange('python') },
    { id: 'cmd-lang-cs', label: 'Múkanda: Mudar Linguagem Alvo para C#', action: () => handleProgrammingLanguageChange('csharp') },
    { id: 'cmd-lang-vg', label: 'Múkanda: Mudar Linguagem Alvo para VisuAlg', action: () => handleProgrammingLanguageChange('visualg') },
    { id: 'cmd-lang-pt', label: 'Múkanda: Mudar Linguagem Alvo para Portugol Studio', action: () => handleProgrammingLanguageChange('portugol') },
  ];

  const matchingCommands = paletteCommands.filter((c) => c.label.toLowerCase().includes(normalizedPaletteQ));
  const paletteFileMatches = (activeBundle?.files ?? []).filter((f) =>
    f.path.toLowerCase().includes(normalizedPaletteQ)
  );
  const paletteRecentMatches = recents.filter(
    (r) => r.name.toLowerCase().includes(normalizedPaletteQ) || r.path.toLowerCase().includes(normalizedPaletteQ)
  );

  return (
    <div className="vsc-shell" data-platform="windows">
      {hiddenFileInput}

      {/* VS Code Title Bar */}
      <header className="vsc-titlebar">
        <div className="vsc-titlebar-left">
          {brandMark}
          <MenuBar menus={topMenus} />
        </div>

        <button
          type="button"
          className="vsc-command-box"
          title="Paleta de Comandos e Pesquisa Rápida (Ctrl+P / Ctrl+Shift+P)"
          onClick={() => {
            setPaletteOpen(true);
            setPaletteQuery('');
          }}
        >
          <Search size={12} />
          <span>
            {activeBundle
              ? `${activeBundle.project.name}${activeFile ? ` — ${activeFile.name}` : ''}`
              : 'Kisonéku IDE — Pesquisar ficheiros ou > comandos'}
          </span>
        </button>

        <div className="vsc-titlebar-right">
          <div ref={targetPopoverRef} style={{ position: 'relative' }}>
            <button
              type="button"
              className="vsc-profile-chip"
              title="Alterar linguagem de destino e língua nacional"
              onClick={() => setTargetPopoverOpen((v) => !v)}
            >
              <span>{langProfile.name}</span>
              <span style={{ color: 'var(--text-muted)' }}>·</span>
              <span>{activePack.name}</span>
              <ChevronDown size={11} />
            </button>
            {targetPopoverOpen && (
              <div className="target-popover" style={{ right: 0, left: 'auto', top: 'calc(100% + 6px)' }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)' }}>
                  Perfil de Programação
                </div>
                <div className="form-field">
                  <label className="form-label">Linguagem de programação alvo</label>
                  <SelectMenu<ProgrammingLanguageId>
                    value={activeProgLang}
                    onChange={handleProgrammingLanguageChange}
                    ariaLabel="Linguagem de programação alvo"
                    options={[
                      { value: 'visualg', label: 'VisuAlg' },
                      { value: 'portugol', label: 'Portugol Studio' },
                      { value: 'python', label: 'Python' },
                      { value: 'csharp', label: 'C#' },
                    ]}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Língua nacional e variante</label>
                  <SelectMenu
                    value={`${activePack.id}::${activeVariant.id}`}
                    onChange={(val) => {
                      const [pId, vId] = val.split('::');
                      handleSelectPackVariant(pId, vId);
                    }}
                    ariaLabel="Língua nacional e variante"
                    options={safePacks.flatMap((p) =>
                      p.variants.map((v) => ({
                        value: `${p.id}::${v.id}`,
                        label: `${p.name} — ${v.region}`,
                        sublabel: v.name,
                      }))
                    )}
                  />
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.45 }}>
                  {langProfile.shortDesc}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            className={`btn btn-ghost btn-icon ${prefs.sidebarOpen ? 'active' : ''}`}
            onClick={() => updatePrefs({ sidebarOpen: !prefs.sidebarOpen })}
            title="Alternar painel lateral (Ctrl+B)"
          >
            <PanelLeft size={14} />
          </button>
          <button
            type="button"
            className={`btn btn-ghost btn-icon ${prefs.bottomOpen ? 'active' : ''}`}
            onClick={() => updatePrefs({ bottomOpen: !prefs.bottomOpen })}
            title="Alternar painel inferior (Ctrl+J)"
          >
            <PanelBottom size={14} />
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={toggleLightDarkTheme}
            title={isLightTheme ? 'Mudar para tema escuro' : 'Mudar para tema claro'}
          >
            {isLightTheme ? <Moon size={14} /> : <Sun size={14} />}
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={() => updatePrefs({ platformMode: 'android' })}
            title="Pré-visualizar vista Android"
          >
            <Smartphone size={14} />
          </button>
        </div>
      </header>

      {/* Main Workbench: Activity Bar + Primary Sidebar + Editor Group */}
      <div className="vsc-workbench">
        <nav className="vsc-activitybar" aria-label="Barra de actividades">
          <div className="vsc-activity-group">
            {activityItems.map((item) => {
              const isModalItem =
                item.id === 'lexicon' || item.id === 'libraries' || item.id === 'learn';
              const isActive = isModalItem
                ? activeModal === item.id
                : prefs.sidebarOpen && activityView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`vsc-activity-btn ${isActive ? 'active' : ''}`}
                  title={item.label}
                  onClick={() => {
                    if (item.id === 'lexicon' || item.id === 'libraries' || item.id === 'learn') {
                      const modalId = item.id;
                      setActiveModal((curr) => (curr === modalId ? null : modalId));
                    } else if (prefs.sidebarOpen && activityView === item.id) {
                      updatePrefs({ sidebarOpen: false });
                    } else {
                      setActivityView(item.id);
                      if (!prefs.sidebarOpen) updatePrefs({ sidebarOpen: true });
                    }
                  }}
                >
                  {item.icon}
                </button>
              );
            })}
          </div>
          <div className="vsc-activity-group">
            <button
              type="button"
              className={`vsc-activity-btn ${activeModal === 'settings' ? 'active' : ''}`}
              title="Configurações (Ctrl+,)"
              onClick={() => setActiveModal((curr) => (curr === 'settings' ? null : 'settings'))}
            >
              <Settings size={20} strokeWidth={1.6} />
            </button>
          </div>
        </nav>

        {prefs.sidebarOpen && (
          <>
            <aside className="vsc-sidebar" style={{ width: prefs.sidebarWidth }}>
              {renderSidebarContent(activityView)}
            </aside>
            <div
              className={`vsc-resizer-v ${draggingResizer === 'sidebar' ? 'dragging' : ''}`}
              title="Arrastar para redimensionar painel lateral"
              onMouseDown={() => setDraggingResizer('sidebar')}
            />
          </>
        )}

        <main className="vsc-editor-group">
          {/* VS Code Tab Bar */}
          {openTabs.length > 0 && (
            <div className="vsc-tabbar">
              <div className="vsc-tabs-scroll">
                {openTabs.map((tabPath) => {
                  const isSpecial = isSpecialTabId(tabPath);
                  const isSettings = tabPath === SETTINGS_TAB;
                  const isLearn = tabPath === LEARN_TAB;
                  const isTranslate = tabPath === TRANSLATE_TAB;
                  const fileObj = isSpecial ? null : activeBundle?.files.find((f) => f.path === tabPath);
                  if (!isSpecial && !fileObj) return null;
                  const isActive = tabPath === activeFilePath;
                  const isDirty = !isSpecial && dirtyFiles.has(tabPath);
                  const title =
                    tabPath === WELCOME_TAB
                      ? 'Bem-vindo'
                      : isSettings
                        ? 'Definições'
                        : isLearn
                          ? 'Aprendizagem'
                          : isTranslate
                            ? 'Tradução'
                            : fileObj!.name;
                  return (
                    <div
                      key={tabPath}
                      className={`vsc-tab ${isActive ? 'active' : ''}`}
                      onClick={() => setActiveFilePath(tabPath)}
                      title={isSpecial ? title : fileObj!.path}
                    >
                      {isSettings ? (
                        <Settings size={13} color={isActive ? 'var(--accent)' : 'var(--text-muted)'} />
                      ) : isLearn ? (
                        <GraduationCap size={13} color={isActive ? 'var(--accent)' : 'var(--text-muted)'} />
                      ) : isTranslate ? (
                        <Languages size={13} color={isActive ? 'var(--accent)' : 'var(--text-muted)'} />
                      ) : tabPath === WELCOME_TAB ? (
                        <Sparkles size={13} color={isActive ? 'var(--accent)' : 'var(--text-muted)'} />
                      ) : (
                        <FileTypeIcon fileName={fileObj!.name} size={13} active={isActive} />
                      )}
                      <span>{title}</span>
                      {isDirty && <span className="tab-dirty-dot" title="Alterações por guardar" />}
                      <button
                        type="button"
                        className="vsc-tab-close"
                        title="Fechar separador"
                        onClick={(e) => {
                          e.stopPropagation();
                          closeTab(tabPath);
                        }}
                      >
                        <X size={12} />
                      </button>
                    </div>
                  );
                })}
              </div>

              {activeFile && (
                <div className="vsc-tabbar-actions">
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon"
                    title="Executar programa (F5)"
                    onClick={handleRun}
                  >
                    <Play size={14} color="var(--status-ok)" />
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon"
                    title="Depurar passo a passo (F10)"
                    onClick={handleStepOver}
                  >
                    <SkipForward size={14} />
                  </button>
                  {snapshot.status !== 'idle' && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      title="Parar execução"
                      onClick={handleStop}
                    >
                      <Square size={12} color="var(--status-err)" />
                    </button>
                  )}
                  <button
                    type="button"
                    className={`btn btn-ghost btn-icon ${isDirtyActive ? 'active' : ''}`}
                    title="Guardar ficheiro (Ctrl+S)"
                    onClick={() => handleSaveFile()}
                  >
                    <Save size={14} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon"
                    title="Exportar código"
                    onClick={() => setExportOpen(true)}
                  >
                    <FileOutput size={14} />
                  </button>
                </div>
              )}
            </div>
          )}

          {activeFile && activeBundle && (
            <div className="vsc-breadcrumbs">
              <div className="vsc-breadcrumb-trail">
                <span>{activeBundle.project.name}</span>
                {activeFile.path.split('/').map((part, idx, arr) => (
                  <React.Fragment key={`${part}-${idx}`}>
                    <span style={{ opacity: 0.55 }}>&rsaquo;</span>
                    {idx === arr.length - 1 ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--text-primary)' }}>
                        <FileTypeIcon fileName={part} size={12} active />
                        {part}
                      </span>
                    ) : (
                      <span>{part}</span>
                    )}
                  </React.Fragment>
                ))}
              </div>
              <div className="vsc-breadcrumb-trail" style={{ flexShrink: 0 }}>
                <span>{getFileTypeLabel(activeFile.name)}</span>
                {isMukandaFile(activeFile.name) && (
                  <>
                    <span style={{ opacity: 0.55 }}>·</span>
                    <span>{langProfile.name}</span>
                    <span style={{ opacity: 0.55 }}>·</span>
                    <span>{activePack.name} ({activeVariant.region})</span>
                  </>
                )}
              </div>
            </div>
          )}

          <div className="vsc-editor-viewport">{renderMainContentArea()}</div>

          {prefs.bottomOpen && (
            <>
              <div
                className={`vsc-resizer-h ${draggingResizer === 'bottom' ? 'dragging' : ''}`}
                title="Arrastar para redimensionar painel inferior"
                onMouseDown={() => setDraggingResizer('bottom')}
              />
              <section className="vsc-panel" style={{ height: prefs.bottomHeight }}>
                <div className="dock-tabs">
                  <div className="dock-tab-list">
                    <button
                      className={`dock-tab-btn ${bottomTab === 'console' ? 'active' : ''}`}
                      onClick={() => setBottomTab('console')}
                    >
                      <Terminal size={13} /> Consola
                    </button>
                    <button
                      className={`dock-tab-btn ${bottomTab === 'problems' ? 'active' : ''}`}
                      onClick={() => setBottomTab('problems')}
                    >
                      <AlertTriangle size={13} /> Problemas
                      <span className={`dock-badge ${errorCount > 0 ? 'err' : ''}`}>
                        {errorCount + warnCount}
                      </span>
                    </button>
                    <button
                      className={`dock-tab-btn ${bottomTab === 'inspector' ? 'active' : ''}`}
                      onClick={() => setBottomTab('inspector')}
                    >
                      <Bug size={13} /> Inspector
                      {snapshot.variables.length > 0 && (
                        <span className="dock-badge">{snapshot.variables.length}</span>
                      )}
                    </button>
                    <button
                      className={`dock-tab-btn ${bottomTab === 'history' ? 'active' : ''}`}
                      onClick={() => setBottomTab('history')}
                    >
                      <History size={13} /> Histórico
                    </button>
                  </div>
                  <button
                    className="tab-close"
                    title="Recolher painel inferior (Ctrl+J)"
                    onClick={() => updatePrefs({ bottomOpen: false })}
                  >
                    <X size={13} />
                  </button>
                </div>

                <div className="dock-body">
                  {bottomTab === 'console' && renderConsolePanel()}
                  {bottomTab === 'problems' && renderProblemsPanel()}
                  {bottomTab === 'inspector' && renderInspectorPanel()}
                  {bottomTab === 'history' && renderHistoryPanel()}
                </div>
              </section>
            </>
          )}
        </main>
      </div>

      {/* VS Code 22px Status Bar */}
      <footer className="vsc-statusbar">
        <div className="statusbar-group">
          <button
            type="button"
            className="vsc-status-item"
            title={activeBundle ? `Pasta: ${activeBundle.rootPath ?? activeBundle.project.name}` : 'Abrir Pasta'}
            onClick={() => void handleOpenFolder()}
          >
            <FolderOpen size={12} />
            <span>{activeBundle ? activeBundle.project.name : 'Sem pasta'}</span>
          </button>
          <button
            type="button"
            className="vsc-status-item"
            onClick={() => openBottomDockTab('problems')}
            title="Abrir painel de Problemas"
          >
            <AlertTriangle size={12} />
            <span>{errorCount}</span>
            <span style={{ opacity: 0.7 }}>·</span>
            <span>{warnCount}</span>
          </button>
          <button
            type="button"
            className="vsc-status-item"
            onClick={() => openBottomDockTab('console')}
            title="Abrir Consola"
          >
            <Terminal size={12} />
            <span>{translateExecutionStatus(snapshot.status)}</span>
          </button>
        </div>

        <div className="statusbar-group">
          {activeFile && (
            <>
              <span className="vsc-status-item" style={{ cursor: 'default' }}>
                Ln {cursorPos.line}, Col {cursorPos.col}
              </span>
              <span className="vsc-status-item" style={{ cursor: 'default' }}>
                Espaços: {prefs.tabSize}
              </span>
            </>
          )}
          <button
            type="button"
            className="vsc-status-item"
            onClick={() => setTargetPopoverOpen((v) => !v)}
            title="Alterar linguagem de destino"
          >
            <span>{langProfile.name}</span>
          </button>
          <button
            type="button"
            className="vsc-status-item"
            onClick={openTranslateTab}
            title="Alterar língua nacional e variante"
          >
            <span>{activePack.name} · {activeVariant.region}</span>
          </button>
          {updateState?.status === 'update-available' && (
            <button
              type="button"
              className="vsc-status-item vsc-status-update"
              onClick={() => setUpdateModalOpen(true)}
              title={`Nova versão disponível: v${updateState.latestVersion}`}
            >
              <ArrowUpCircle size={12} />
              <span>v{updateState.latestVersion}</span>
            </button>
          )}
          <span className="vsc-status-item" style={{ cursor: 'default' }}>
            {hostInfo.isTauri ? `Tauri 2` : hostInfo.serverOnline ? 'Disco local' : 'Web'}
          </span>
        </div>
      </footer>

      <ExportModal
        open={exportOpen && Boolean(activeFile)}
        sourceCode={activeFile?.content ?? ''}
        sourceFileName={activeFile?.name ?? 'principal.muk'}
        sourceLanguage={activeProgLang}
        defaultTarget={activeProgLang}
        variant={activeVariant}
        dependencies={activeBundle?.project.dependencies ?? []}
        hostInfo={hostInfo}
        onClose={() => setExportOpen(false)}
      />

      {/* VS Code Command Palette & Quick Open (Ctrl+P / Ctrl+Shift+P) */}
      {paletteOpen && (
        <div className="modal-backdrop" onClick={() => setPaletteOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            className="modal-panel"
            style={{ maxWidth: 540, marginBottom: '22vh' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ padding: '10px 12px', borderBottom: '1px solid var(--border-hairline)' }}>
              <input
                className="field-input"
                placeholder="Digite o nome de um ficheiro ou '>' para ver comandos..."
                value={paletteQuery}
                onChange={(e) => setPaletteQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setPaletteOpen(false);
                  if (e.key === 'Enter') {
                    if (isCommandMode && matchingCommands.length > 0) {
                      matchingCommands[0].action();
                      setPaletteOpen(false);
                    } else if (!isCommandMode && paletteFileMatches.length > 0) {
                      handleSelectFile(paletteFileMatches[0].path);
                      setPaletteOpen(false);
                    } else if (!isCommandMode && !activeBundle && paletteRecentMatches.length > 0) {
                      void handleOpenRecent(paletteRecentMatches[0]);
                      setPaletteOpen(false);
                    }
                  }
                }}
                autoFocus
              />
            </div>
            <div style={{ padding: 6, maxHeight: 320, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 2 }}>
              {isCommandMode ? (
                matchingCommands.length > 0 ? (
                  matchingCommands.map((cmd) => (
                    <button
                      key={cmd.id}
                      type="button"
                      className="file-row"
                      style={{ border: 'none', width: '100%', textAlign: 'left' }}
                      onClick={() => {
                        cmd.action();
                        setPaletteOpen(false);
                      }}
                    >
                      <span style={{ fontSize: 12.5 }}>{cmd.label}</span>
                      {cmd.shortcut && <kbd className="vsc-kbd">{cmd.shortcut}</kbd>}
                    </button>
                  ))
                ) : (
                  <div style={{ padding: 12, fontSize: 12, color: 'var(--text-muted)' }}>
                    Nenhum comando encontrado.
                  </div>
                )
              ) : (
                <>
                  {paletteFileMatches.map((f) => (
                    <button
                      key={f.path}
                      type="button"
                      className={`file-row ${f.path === activeFile?.path ? 'active' : ''}`}
                      style={{ border: 'none', width: '100%', textAlign: 'left' }}
                      onClick={() => {
                        handleSelectFile(f.path);
                        setPaletteOpen(false);
                      }}
                    >
                      <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <FileTypeIcon fileName={f.name} size={14} /> {f.path}
                      </span>
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        {f.path === activeBundle?.project.entryFile ? 'Principal' : getFileTypeLabel(f.name)}
                      </span>
                    </button>
                  ))}
                  {!activeBundle && paletteRecentMatches.length > 0 && (
                    <>
                      <div style={{ padding: '4px 9px', fontSize: 10.5, textTransform: 'uppercase', color: 'var(--text-muted)', fontWeight: 700 }}>
                        Pastas Recentes
                      </div>
                      {paletteRecentMatches.map((r) => (
                        <button
                          key={`${r.id}-${r.path}`}
                          type="button"
                          className="file-row"
                          style={{ border: 'none', width: '100%', textAlign: 'left' }}
                          onClick={() => {
                            void handleOpenRecent(r);
                            setPaletteOpen(false);
                          }}
                        >
                          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <FolderOpen size={14} color="var(--accent)" /> {r.name}
                          </span>
                          <span style={{ fontSize: 11, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 220 }}>
                            {r.path}
                          </span>
                        </button>
                      ))}
                    </>
                  )}
                  {paletteFileMatches.length === 0 && (!activeBundle ? paletteRecentMatches.length === 0 : true) && (
                    <div style={{ padding: 12, fontSize: 12, color: 'var(--text-muted)' }}>
                      {activeBundle
                        ? 'Nenhum ficheiro encontrado.'
                        : 'Nenhuma pasta aberta. Digite ">" para ver todos os comandos.'}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {aboutOpen && (
        <div className="modal-backdrop" onClick={() => setAboutOpen(false)}>
          <div role="dialog" aria-modal="true" className="modal-panel" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <span>Sobre a Kisonéku IDE</span>
              <button className="tab-close" onClick={() => setAboutOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <div className="modal-body" style={{ fontSize: 12.5, lineHeight: 1.6, color: 'var(--text-secondary)' }}>
              <p style={{ margin: 0 }}>
                <strong style={{ color: 'var(--text-primary)' }}>Kisonéku IDE v{appVersion}</strong> integra o{' '}
                <strong style={{ color: 'var(--accent)' }}>Projecto Múkanda</strong>, permitindo programar com
                palavras-chave de línguas nacionais angolanas em VisuAlg, Portugol Studio, Python e C#.
              </p>
              <p style={{ margin: 0 }}>
                Multiplataforma nativa (Windows e Android via Tauri 2).
              </p>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setAboutOpen(false);
                  void handleCheckUpdates({ silent: false });
                }}
              >
                <ArrowUpCircle size={13} /> Verificar actualizações
              </button>
              <button className="btn btn-primary" onClick={() => setAboutOpen(false)}>
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      <NewProjectDialog
        open={newProjDialogOpen}
        defaultProgLang={activeProgLang}
        defaultNationalLangId={activePack.id}
        defaultVariantId={activeVariant.id}
        packs={safePacks}
        onClose={() => setNewProjDialogOpen(false)}
        onCreate={handleCreateProject}
      />

      <NewFileDialog
        open={newFileDialogOpen && Boolean(activeBundle)}
        existingNames={activeBundle?.files.map((f) => f.name) ?? []}
        onClose={() => setNewFileDialogOpen(false)}
        onCreate={handleCreateFile}
      />

      {statusBanner && <div className="toast-banner">{statusBanner}</div>}

      {renderIdeModals()}

      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          items={contextMenu.items}
          onClose={() => setContextMenu(null)}
        />
      )}
    </div>
  );
};
