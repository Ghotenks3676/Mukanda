import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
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
  MukandaVM,
  findVariant,
  formatMukandaCode,
  formatRuntimeValue,
  getKeywordForConcept,
  getLanguageProfile,
  parseSource,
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
import { ExportModal } from './components/ExportModal';
import { MenuBar, type MenuDefinition } from './components/MenuBar';
import { MukandaCodeEditor, type MukandaEditorHandle } from './components/MukandaCodeEditor';
import { NewFileDialog, NewProjectDialog } from './components/ProjectDialogs';
import { SidebarExplorer } from './components/SidebarExplorer';
import { SidebarLearn, type LearnTab } from './components/SidebarLearn';
import { SidebarLexicon, SidebarLibraries } from './components/SidebarLexiconAndLibs';
import {
  SidebarDebug,
  SidebarSearch,
  translateExecutionStatus,
} from './components/SidebarSearchAndDebug';
import { SidebarSettings } from './components/SidebarSettings';
import { SelectMenu } from './components/ui/Controls';
import {
  deleteProjectOnServer,
  downloadTextFile,
  loadActiveProjectId,
  loadHistory,
  loadLexicons,
  loadPrefs,
  loadProgress,
  loadProjects,
  persistProjectsLocal,
  probeHostServer,
  saveActiveProjectId,
  saveHistory,
  saveLexicons,
  savePrefs,
  saveProgress,
  saveProjectToServer,
} from './services/workspaceStorage';
import type {
  ActivityViewId,
  BottomDockTab,
  FileHistoryEntry,
  HostToolchainInfo,
  IdePreferences,
  LearningProgress,
  ProjectBundle,
} from './types/ide';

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
  const [activeProjectId, setActiveProjectId] = useState<string>('');
  const [openTabs, setOpenTabs] = useState<string[]>([]);
  const [activeFilePath, setActiveFilePath] = useState<string>('');
  const [dirtyFiles, setDirtyFiles] = useState<Set<string>>(new Set());
  const [breakpointsByFile, setBreakpointsByFile] = useState<Record<string, number[]>>({});

  const [activityView, setActivityView] = useState<ActivityViewId>('explorer');
  const [learnSubTab, setLearnSubTab] = useState<LearnTab>('examples');
  const [focusedErrorCode, setFocusedErrorCode] = useState<string | null>(null);
  const [bottomTab, setBottomTab] = useState<BottomDockTab>('console');
  const [androidPane, setAndroidPane] = useState<'files' | 'editor' | 'console' | 'debug' | 'learn' | 'extra'>('editor');
  const [androidMenuOpen, setAndroidMenuOpen] = useState(false);
  const [targetPopoverOpen, setTargetPopoverOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState('');
  const [aboutOpen, setAboutOpen] = useState(false);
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
  const fileUploadRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', prefs.theme);
  }, [prefs.theme]);

  useEffect(() => {
    const closePopovers = (e: MouseEvent) => {
      if (targetPopoverRef.current && !targetPopoverRef.current.contains(e.target as Node)) {
        setTargetPopoverOpen(false);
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
      const targetProj = loaded.find((p) => p.project.id === savedActive) ?? loaded[0];
      setActiveProjectId(targetProj.project.id);
      const entry =
        targetProj.files.find((f) => f.path === targetProj.project.entryFile) ?? targetProj.files[0];
      if (entry) {
        setOpenTabs([entry.path]);
        setActiveFilePath(entry.path);
      }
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
    () => projects.find((p) => p.project.id === activeProjectId) ?? projects[0],
    [projects, activeProjectId]
  );

  const activeFile = useMemo(
    () => activeBundle?.files.find((f) => f.path === activeFilePath) ?? activeBundle?.files[0],
    [activeBundle, activeFilePath]
  );

  const { pack: activePack, variant: activeVariant } = useMemo(() => {
    if (!activeBundle) return findVariant(packs, 'kimbundu', 'kimbundu-luanda');
    return findVariant(packs, activeBundle.project.nationalLanguageId, activeBundle.project.variantId);
  }, [packs, activeBundle]);

  const parseOutput = useMemo(() => {
    if (!activeFile || !activeBundle) {
      return { ast: { programName: null, imports: [], statements: [] }, diagnostics: [] as Diagnostic[], tokens: [] };
    }
    return parseSource(
      activeFile.content,
      activeVariant,
      activeBundle.project.programmingLanguage,
      activeBundle.project.dependencies
    );
  }, [activeFile, activeBundle, activeVariant]);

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
    setTimeout(() => {
      setStatusBanner((curr) => (curr === msg ? null : curr));
    }, 2800);
  }, []);

  useEffect(() => {
    if (!draggingResizer) return;
    const onMove = (e: MouseEvent) => {
      if (draggingResizer === 'sidebar') {
        const nextW = Math.min(440, Math.max(210, e.clientX - 10));
        updatePrefs({ sidebarWidth: nextW, sidebarOpen: true });
      } else if (draggingResizer === 'bottom') {
        const nextH = Math.min(440, Math.max(120, window.innerHeight - e.clientY - 30));
        updatePrefs({ bottomHeight: nextH, bottomOpen: true });
      }
    };
    const onUp = () => setDraggingResizer(null);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [draggingResizer, updatePrefs]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setPrefs((p) => {
          const next = { ...p, sidebarOpen: !p.sidebarOpen };
          savePrefs(next);
          return next;
        });
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        setPrefs((p) => {
          const next = { ...p, bottomOpen: !p.bottomOpen };
          savePrefs(next);
          return next;
        });
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        setPaletteQuery('');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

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

  const handleCreateProject = (opts: {
    name: string;
    description?: string;
    programmingLanguage?: ProgrammingLanguageId;
    nationalLanguageId?: string;
    variantId?: string;
  }) => {
    const now = new Date().toISOString();
    const cleanId = `proj-${opts.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString().slice(-4)}`;
    const natLangId = opts.nationalLanguageId ?? activePack.id;
    const varId = opts.variantId ?? activeVariant.id;
    const { variant: chosenVariant } = findVariant(packs, natLangId, varId);
    const newProj: MukProjFile = {
      format: 'mukproj',
      version: '1.0',
      id: cleanId,
      name: opts.name,
      description: opts.description ?? `Projecto ${opts.name} na Kisonéku IDE`,
      programmingLanguage: opts.programmingLanguage ?? activeBundle?.project.programmingLanguage ?? 'python',
      nationalLanguageId: natLangId,
      variantId: varId,
      entryFile: 'principal.muk',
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
      files: [
        {
          path: 'principal.muk',
          name: 'principal.muk',
          updatedAt: now,
          content: `mukanda "${opts.name}"\n${getKeywordForConcept(chosenVariant, 'OUTPUT')}("Olá mundo!")\n`,
        },
      ],
    };
    setProjects((prev) => {
      const next = [...prev, bundle];
      persistProjectsLocal(next);
      return next;
    });
    if (hostInfo.serverOnline) void saveProjectToServer(bundle);
    setActiveProjectId(cleanId);
    saveActiveProjectId(cleanId);
    setOpenTabs(['principal.muk']);
    setActiveFilePath('principal.muk');
    showToast(`Projecto "${opts.name}" criado.`);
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

  const handleCreateFile = (rawName: string) => {
    if (!activeBundle) return;
    const fileName = rawName.endsWith('.muk') ? rawName : `${rawName}.muk`;
    if (activeBundle.files.some((f) => f.path === fileName)) {
      showToast(`O ficheiro "${fileName}" já existe.`);
      return;
    }
    const now = new Date().toISOString();
    const newFile: MukCodeFile = {
      path: fileName,
      name: fileName,
      updatedAt: now,
      content: `mukanda "${fileName.replace(/\.muk$/, '')}"\n`,
    };
    updateProjectBundle({
      ...activeBundle,
      project: { ...activeBundle.project, updatedAt: now },
      files: [...activeBundle.files, newFile],
    });
    handleSelectFile(fileName);
  };

  const handleRenameFile = (oldPath: string, rawNewName: string) => {
    if (!activeBundle) return;
    const newName = rawNewName.endsWith('.muk') ? rawNewName : `${rawNewName}.muk`;
    if (activeBundle.files.some((f) => f.path === newName)) return;
    const now = new Date().toISOString();
    updateProjectBundle({
      ...activeBundle,
      project: {
        ...activeBundle.project,
        entryFile: activeBundle.project.entryFile === oldPath ? newName : activeBundle.project.entryFile,
        updatedAt: now,
      },
      files: activeBundle.files.map((f) =>
        f.path === oldPath ? { ...f, path: newName, name: newName, updatedAt: now } : f
      ),
    });
    setOpenTabs((prev) => prev.map((t) => (t === oldPath ? newName : t)));
    if (activeFilePath === oldPath) setActiveFilePath(newName);
  };

  const handleDuplicateFile = (path: string) => {
    if (!activeBundle) return;
    const src = activeBundle.files.find((f) => f.path === path);
    if (!src) return;
    const base = src.name.replace(/\.muk$/, '');
    let copyName = `${base}_copia.muk`;
    let idx = 2;
    while (activeBundle.files.some((f) => f.path === copyName)) {
      copyName = `${base}_copia${idx++}.muk`;
    }
    const now = new Date().toISOString();
    updateProjectBundle({
      ...activeBundle,
      files: [...activeBundle.files, { path: copyName, name: copyName, content: src.content, updatedAt: now }],
    });
    handleSelectFile(copyName);
  };

  const handleDeleteFile = (path: string) => {
    if (!activeBundle || activeBundle.files.length <= 1) return;
    const remaining = activeBundle.files.filter((f) => f.path !== path);
    updateProjectBundle({
      ...activeBundle,
      project: {
        ...activeBundle.project,
        entryFile: activeBundle.project.entryFile === path ? remaining[0].path : activeBundle.project.entryFile,
        updatedAt: new Date().toISOString(),
      },
      files: remaining,
    });
    const nextTabs = openTabs.filter((t) => t !== path);
    setOpenTabs(nextTabs.length > 0 ? nextTabs : [remaining[0].path]);
    if (activeFilePath === path) {
      setActiveFilePath(nextTabs[0] ?? remaining[0].path);
    }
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
  };

  const handleSaveFile = (pathToSave?: string) => {
    if (!activeBundle) return;
    const targetPath = pathToSave ?? activeFile?.path;
    if (!targetPath) return;
    let bundleToSave = activeBundle;
    const targetFile = activeBundle.files.find((f) => f.path === targetPath);
    if (!targetFile) return;

    if (prefs.autoFormatOnSave) {
      const formatted = formatMukandaCode(targetFile.content, activeVariant, prefs.tabSize);
      bundleToSave = {
        ...activeBundle,
        files: activeBundle.files.map((f) =>
          f.path === targetPath ? { ...f, content: formatted, updatedAt: new Date().toISOString() } : f
        ),
      };
    }

    updateProjectBundle(bundleToSave, true);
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
    recordHistory(activeFile.path, activeFile.content, 'Antes da formatação');
    const formatted = formatMukandaCode(activeFile.content, activeVariant, prefs.tabSize);
    handleEditorChange(formatted);
    showToast('Código formatado.');
  };

  const handleImportFiles = (fileList: FileList) => {
    if (!activeBundle) return;
    Array.from(fileList).forEach((file) => {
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
        const safeName = file.name.endsWith('.muk') ? file.name : `${file.name}.muk`;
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
    if (!activeBundle) return;
    updateProjectBundle({
      ...activeBundle,
      project: { ...activeBundle.project, programmingLanguage: lang, updatedAt: new Date().toISOString() },
    });
  };

  const handleSelectPackVariant = (packId: string, variantId: string) => {
    if (!activeBundle) return;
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

  const ensureVM = (): MukandaVM | null => {
    if (!activeBundle || !activeFile) return null;
    const syntaxErrors = parseOutput.diagnostics.filter((d) => d.severity === 'error');
    if (syntaxErrors.length > 0) {
      if (isAndroidLayout) setAndroidPane('console');
      else {
        updatePrefs({ bottomOpen: true });
        setBottomTab('problems');
      }
      setSnapshot({
        ...INITIAL_SNAPSHOT,
        status: 'error',
        error: syntaxErrors[0],
      });
      return null;
    }
    const vm = new MukandaVM(parseOutput.ast, activeBundle.project.dependencies);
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
      updatePrefs({ bottomOpen: true });
      setBottomTab('console');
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

  const handleOpenExample = (ex: CodeExample) => {
    if (!activeBundle) return;
    const fileName = `${ex.id}.muk`;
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

  const handleLoadStarter = (fileName: string, code: string) => {
    if (!activeBundle) return;
    const now = new Date().toISOString();
    const exists = activeBundle.files.some((f) => f.path === fileName);
    const nextFiles = exists
      ? activeBundle.files.map((f) => (f.path === fileName ? { ...f, content: code, updatedAt: now } : f))
      : [...activeBundle.files, { path: fileName, name: fileName, content: code, updatedAt: now }];
    updateProjectBundle({ ...activeBundle, files: nextFiles });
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
    if (!activeBundle || !activeFile) return [];
    return [
      {
        id: 'file',
        label: 'Ficheiro',
        items: [
          {
            id: 'new-file',
            label: 'Novo ficheiro (.muk)...',
            icon: <FilePlus2 size={13} />,
            onSelect: () => setNewFileDialogOpen(true),
          },
          {
            id: 'new-proj',
            label: 'Novo projecto (.mukproj)...',
            icon: <FolderPlus size={13} />,
            onSelect: () => setNewProjDialogOpen(true),
          },
          {
            id: 'open-disk',
            label: 'Abrir do dispositivo...',
            onSelect: () => fileUploadRef.current?.click(),
          },
          {
            id: 'save',
            label: 'Guardar ficheiro',
            icon: <Save size={13} />,
            shortcut: 'Ctrl+S',
            separatorBefore: true,
            onSelect: () => handleSaveFile(),
          },
          {
            id: 'export',
            label: 'Exportar programa...',
            icon: <FileOutput size={13} />,
            onSelect: () => setExportOpen(true),
          },
          {
            id: 'download-muk',
            label: 'Guardar cópia (.muk)',
            onSelect: () => downloadTextFile(activeFile.name, activeFile.content),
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
            onSelect: () => editorRef.current?.openSearch(),
          },
          {
            id: 'format',
            label: 'Formatar código',
            icon: <Sparkles size={13} />,
            shortcut: 'Shift+Alt+F',
            onSelect: handleFormat,
          },
          {
            id: 'palette',
            label: 'Navegação rápida',
            icon: <Search size={13} />,
            shortcut: 'Ctrl+K',
            separatorBefore: true,
            onSelect: () => {
              setPaletteOpen(true);
              setPaletteQuery('');
            },
          },
          {
            id: 'search-proj',
            label: 'Pesquisar em todo o projecto',
            onSelect: () => openSidebarPanel('search'),
          },
        ],
      },
      {
        id: 'view',
        label: 'Ver',
        items: [
          {
            id: 'toggle-side',
            label: prefs.sidebarOpen ? 'Recolher painel lateral' : 'Mostrar painel lateral',
            icon: <PanelLeft size={13} />,
            shortcut: 'Ctrl+B',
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
            label: prefs.theme === 'luanda-light' ? 'Mudar para tema escuro' : 'Mudar para tema claro',
            icon: prefs.theme === 'luanda-light' ? <Moon size={13} /> : <Sun size={13} />,
            separatorBefore: true,
            onSelect: () =>
              updatePrefs({ theme: prefs.theme === 'luanda-light' ? 'kisoneku-dark' : 'luanda-light' }),
          },
          {
            id: 'toggle-android',
            label: isAndroidLayout ? 'Mudar para vista Windows' : 'Pré-visualizar vista Android',
            icon: <Smartphone size={13} />,
            onSelect: () => updatePrefs({ platformMode: isAndroidLayout ? 'windows' : 'android' }),
          },
          {
            id: 'open-settings',
            label: 'Configurações da IDE',
            icon: <Settings size={13} />,
            separatorBefore: true,
            onSelect: () => openSidebarPanel('settings'),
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
            onSelect: handleRun,
          },
          {
            id: 'step-over',
            label: 'Passo seguinte',
            icon: <SkipForward size={13} />,
            shortcut: 'F10',
            onSelect: handleStepOver,
          },
          {
            id: 'step-into',
            label: 'Entrar na função',
            icon: <CornerDownRight size={13} />,
            shortcut: 'F11',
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
            onSelect: handleRestart,
          },
          {
            id: 'toggle-bp',
            label: 'Alternar ponto de paragem',
            separatorBefore: true,
            onSelect: () => toggleBreakpoint(cursorPos.line),
          },
        ],
      },
      {
        id: 'project',
        label: 'Projecto',
        items: [
          {
            id: 'open-lexicon',
            label: 'Línguas nacionais e variantes',
            icon: <Languages size={13} />,
            onSelect: () => openSidebarPanel('lexicon'),
          },
          {
            id: 'open-libs',
            label: 'Bibliotecas e módulos',
            icon: <Package size={13} />,
            onSelect: () => openSidebarPanel('libraries'),
          },
          {
            id: 'dup-proj',
            label: 'Duplicar projecto actual',
            separatorBefore: true,
            onSelect: () => handleDuplicateProject(activeBundle.project.id),
          },
          {
            id: 'dl-proj',
            label: 'Descarregar ficheiro .mukproj',
            onSelect: () =>
              downloadTextFile(`${activeBundle.project.name}.mukproj`, JSON.stringify(activeBundle.project, null, 2)),
          },
        ],
      },
      {
        id: 'learn',
        label: 'Aprender',
        items: [
          {
            id: 'learn-ex',
            label: 'Biblioteca de exemplos',
            icon: <BookOpen size={13} />,
            onSelect: () => {
              setLearnSubTab('examples');
              openSidebarPanel('learn');
            },
          },
          {
            id: 'learn-tut',
            label: 'Tutoriais guiados',
            onSelect: () => {
              setLearnSubTab('tutorials');
              openSidebarPanel('learn');
            },
          },
          {
            id: 'learn-exer',
            label: 'Exercícios práticos',
            onSelect: () => {
              setLearnSubTab('exercises');
              openSidebarPanel('learn');
            },
          },
          {
            id: 'learn-dict',
            label: 'Dicionário de programação',
            separatorBefore: true,
            onSelect: () => {
              setLearnSubTab('dictionary');
              openSidebarPanel('learn');
            },
          },
          {
            id: 'learn-err',
            label: 'Explicação de erros',
            onSelect: () => {
              setLearnSubTab('errors');
              openSidebarPanel('learn');
            },
          },
        ],
      },
      {
        id: 'help',
        label: 'Ajuda',
        items: [
          {
            id: 'about',
            label: 'Sobre a Kisonéku IDE',
            icon: <Info size={13} />,
            onSelect: () => setAboutOpen(true),
          },
        ],
      },
    ];
  }, [activeBundle, activeFile, prefs, isAndroidLayout, snapshot.status, cursorPos.line, projects.length]);

  const renderSidebarContent = (view: ActivityViewId) => {
    if (!activeBundle || !activeFile) return null;
    switch (view) {
      case 'explorer':
        return (
          <SidebarExplorer
            projects={projects}
            activeProject={activeBundle}
            activeFilePath={activeFile.path}
            dirtyFiles={dirtyFiles}
            onSelectProject={handleSelectProject}
            onOpenNewProjectDialog={() => setNewProjDialogOpen(true)}
            onDuplicateProject={handleDuplicateProject}
            onDeleteProject={handleDeleteProject}
            onSelectFile={handleSelectFile}
            onOpenNewFileDialog={() => setNewFileDialogOpen(true)}
            onRenameFile={handleRenameFile}
            onDuplicateFile={handleDuplicateFile}
            onDeleteFile={handleDeleteFile}
            onSaveFile={handleSaveFile}
            onSetEntryFile={handleSetEntryFile}
            onDownloadFile={(f) => downloadTextFile(f.name, f.content)}
            onDownloadProjectFile={() =>
              downloadTextFile(`${activeBundle.project.name}.mukproj`, JSON.stringify(activeBundle.project, null, 2))
            }
            onImportFiles={handleImportFiles}
          />
        );
      case 'search':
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
            activeFilePath={activeFile.path}
            onRun={handleRun}
            onStepOver={handleStepOver}
            onStepInto={handleStepInto}
            onStop={handleStop}
            onToggleBreakpoint={toggleBreakpoint}
            onJumpToLine={(ln) => {
              if (isAndroidLayout) setAndroidPane('editor');
              editorRef.current?.revealLine(ln);
            }}
          />
        );
      case 'lexicon':
        return (
          <SidebarLexicon
            packs={packs}
            activePack={activePack}
            activeVariant={activeVariant}
            onSelectPackVariant={handleSelectPackVariant}
            onUpdatePacks={(next) => {
              setPacks(next);
              saveLexicons(next);
            }}
            onInsertSnippet={(snippet) => {
              if (isAndroidLayout) setAndroidPane('editor');
              editorRef.current?.insertAtCursor(snippet + '\n');
            }}
          />
        );
      case 'libraries':
        return (
          <SidebarLibraries
            activeDependencies={activeBundle.project.dependencies}
            programmingLanguage={activeBundle.project.programmingLanguage}
            onToggleDependency={handleToggleDependency}
            onInsertImport={handleInsertImport}
          />
        );
      case 'learn':
        return (
          <SidebarLearn
            activeSubTab={learnSubTab}
            focusedErrorCode={focusedErrorCode}
            currentEditorCode={activeFile.content}
            variant={activeVariant}
            programmingLanguage={activeBundle.project.programmingLanguage}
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
          />
        );
      case 'settings':
        return (
          <SidebarSettings
            prefs={prefs}
            programmingLanguage={activeBundle.project.programmingLanguage}
            hostInfo={hostInfo}
            onUpdatePrefs={updatePrefs}
          />
        );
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
            Prima Executar (F5) para correr "{activeFile?.name}".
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
                setLearnSubTab('errors');
                if (isAndroidLayout) setAndroidPane('learn');
                else openSidebarPanel('learn');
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
          <CheckCircle2 size={14} /> Sem erros nem avisos em "{activeFile?.name}".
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
                  setLearnSubTab('errors');
                  if (isAndroidLayout) setAndroidPane('learn');
                  else openSidebarPanel('learn');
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

  if (!activeBundle || !activeFile) {
    return (
      <div className="ide-shell" style={{ alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ color: 'var(--text-muted)' }}>A inicializar Kisonéku IDE...</div>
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
  const isDirtyActive = dirtyFiles.has(activeFile.path);
  const langProfile = getLanguageProfile(activeBundle.project.programmingLanguage);

  const openEditorContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    setContextMenu({
      x: e.clientX,
      y: e.clientY,
      items: [
        { id: 'ctx-run', label: 'Executar ficheiro', icon: <Play size={13} />, shortcut: 'F5', onSelect: handleRun },
        { id: 'ctx-step', label: 'Depurar passo a passo', icon: <SkipForward size={13} />, shortcut: 'F10', onSelect: handleStepOver },
        { id: 'ctx-fmt', label: 'Formatar código', icon: <Sparkles size={13} />, shortcut: 'Shift+Alt+F', separatorBefore: true, onSelect: handleFormat },
        { id: 'ctx-find', label: 'Localizar e substituir', icon: <Search size={13} />, shortcut: 'Ctrl+F', onSelect: () => editorRef.current?.openSearch() },
        { id: 'ctx-bp', label: `Ponto de paragem na linha ${cursorPos.line}`, separatorBefore: true, onSelect: () => toggleBreakpoint(cursorPos.line) },
        { id: 'ctx-exp', label: 'Exportar código...', icon: <FileOutput size={13} />, onSelect: () => setExportOpen(true) },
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
    <input
      ref={fileUploadRef}
      type="file"
      accept=".muk,.mukproj,.json"
      multiple
      style={{ display: 'none' }}
      onChange={(e) => {
        if (e.target.files && e.target.files.length > 0) {
          handleImportFiles(e.target.files);
          e.target.value = '';
        }
      }}
    />
  );

  const renderEditor = () => (
    <div className="editor-sheet" onContextMenu={openEditorContextMenu}>
      <MukandaCodeEditor
        ref={editorRef}
        value={activeFile.content}
        variant={activeVariant}
        diagnostics={allDiagnostics}
        breakpoints={activeBreakpoints}
        activeDebugLine={snapshot.currentLine}
        activeDependencies={activeBundle.project.dependencies}
        fontSize={prefs.fontSize}
        tabSize={prefs.tabSize}
        themeId={prefs.theme}
        onChange={handleEditorChange}
        onToggleBreakpoint={toggleBreakpoint}
        onCursorChange={(line, col) => setCursorPos({ line, col })}
        onSaveShortcut={() => handleSaveFile()}
        onRunShortcut={handleRun}
        onFormatShortcut={handleFormat}
      />
    </div>
  );

  const renderBrowserTabs = (compact = false) => (
    <div style={{ display: 'flex', alignItems: 'flex-end', flex: 1, minWidth: 0 }}>
      <div className="browser-tabs">
        {openTabs.map((tabPath) => {
          const fileObj = activeBundle.files.find((f) => f.path === tabPath);
          if (!fileObj) return null;
          const isActive = tabPath === activeFile.path;
          const isDirty = dirtyFiles.has(tabPath);
          return (
            <div
              key={tabPath}
              className={`browser-tab ${isActive ? 'active' : ''} ${isDirty ? 'dirty' : ''}`}
              onClick={() => setActiveFilePath(tabPath)}
              onContextMenu={(e) => {
                e.preventDefault();
                setContextMenu({
                  x: e.clientX,
                  y: e.clientY,
                  items: [
                    { id: 'tab-save', label: 'Guardar', icon: <Save size={13} />, onSelect: () => handleSaveFile(tabPath) },
                    {
                      id: 'tab-exp',
                      label: 'Exportar...',
                      icon: <FileOutput size={13} />,
                      onSelect: () => {
                        setActiveFilePath(tabPath);
                        setExportOpen(true);
                      },
                    },
                    {
                      id: 'tab-close',
                      label: 'Fechar separador',
                      disabled: openTabs.length <= 1,
                      separatorBefore: true,
                      onSelect: () => {
                        const next = openTabs.filter((t) => t !== tabPath);
                        setOpenTabs(next);
                        if (activeFilePath === tabPath) setActiveFilePath(next[0]);
                      },
                    },
                    {
                      id: 'tab-close-others',
                      label: 'Fechar outros separadores',
                      disabled: openTabs.length <= 1,
                      onSelect: () => {
                        setOpenTabs([tabPath]);
                        setActiveFilePath(tabPath);
                      },
                    },
                  ],
                });
              }}
            >
              <Code2 size={13} color={isActive ? 'var(--accent)' : 'var(--text-muted)'} style={{ flexShrink: 0 }} />
              <span className="browser-tab-title">{fileObj.name}</span>
              <span className="tab-status-slot">
                {isDirty && <span className="tab-dirty-dot" title="Alterações por guardar" />}
                {openTabs.length > 1 && (
                  <button
                    type="button"
                    className="tab-close-btn"
                    title="Fechar separador"
                    onClick={(e) => {
                      e.stopPropagation();
                      const next = openTabs.filter((t) => t !== tabPath);
                      setOpenTabs(next);
                      if (activeFilePath === tabPath) setActiveFilePath(next[0]);
                    }}
                  >
                    <X size={11} />
                  </button>
                )}
              </span>
            </div>
          );
        })}
      </div>
      {!compact && (
        <button
          type="button"
          className="browser-tab-new"
          title="Novo ficheiro (.muk)"
          onClick={() => setNewFileDialogOpen(true)}
        >
          <Plus size={14} />
        </button>
      )}
    </div>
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

            <div className="omnibar-actions" style={{ position: 'relative' }}>
              <button className="btn btn-icon" onClick={() => setExportOpen(true)} title="Exportar">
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
                      updatePrefs({ theme: prefs.theme === 'luanda-light' ? 'kisoneku-dark' : 'luanda-light' });
                      setAndroidMenuOpen(false);
                    }}
                  >
                    <span className="menu-item-label">
                      {prefs.theme === 'luanda-light' ? <Moon size={13} /> : <Sun size={13} />}
                      {prefs.theme === 'luanda-light' ? 'Tema escuro' : 'Tema claro'}
                    </span>
                  </button>
                  <div className="menu-separator" />
                  <button
                    className="menu-item"
                    onClick={() => {
                      setActivityView('lexicon');
                      setAndroidPane('extra');
                      setAndroidMenuOpen(false);
                    }}
                  >
                    <span className="menu-item-label"><Languages size={13} /> Línguas e variantes</span>
                  </button>
                  <button
                    className="menu-item"
                    onClick={() => {
                      setActivityView('libraries');
                      setAndroidPane('extra');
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
                      setActivityView('settings');
                      setAndroidPane('extra');
                      setAndroidMenuOpen(false);
                    }}
                  >
                    <span className="menu-item-label"><Settings size={13} /> Configurações</span>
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
                value={activeBundle.project.programmingLanguage}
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
                options={packs.flatMap((p) =>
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
              {renderEditor()}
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
          <button className={`android-nav-btn ${androidPane === 'learn' ? 'active' : ''}`} onClick={() => setAndroidPane('learn')}>
            <GraduationCap size={18} />
            <span>Aprender</span>
          </button>
        </nav>

        <ExportModal
          open={exportOpen}
          sourceCode={activeFile.content}
          sourceFileName={activeFile.name}
          defaultTarget={activeBundle.project.programmingLanguage}
          variant={activeVariant}
          dependencies={activeBundle.project.dependencies}
          hostInfo={hostInfo}
          onClose={() => setExportOpen(false)}
        />

        <NewProjectDialog
          open={newProjDialogOpen}
          defaultProgLang={activeBundle.project.programmingLanguage}
          defaultNationalLangId={activePack.id}
          defaultVariantId={activeVariant.id}
          packs={packs}
          onClose={() => setNewProjDialogOpen(false)}
          onCreate={handleCreateProject}
        />

        <NewFileDialog
          open={newFileDialogOpen}
          existingNames={activeBundle.files.map((f) => f.name)}
          onClose={() => setNewFileDialogOpen(false)}
          onCreate={handleCreateFile}
        />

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

  // Desktop / Windows Browser-Inspired Layout
  const railItems: { id: ActivityViewId; label: string; icon: React.ReactNode }[] = [
    { id: 'explorer', label: 'Ficheiros', icon: <FolderTree size={15} /> },
    { id: 'search', label: 'Pesquisar', icon: <Search size={15} /> },
    { id: 'debug', label: 'Depurador', icon: <Bug size={15} /> },
    { id: 'lexicon', label: 'Línguas', icon: <Languages size={15} /> },
    { id: 'libraries', label: 'Módulos', icon: <Package size={15} /> },
    { id: 'learn', label: 'Aprender', icon: <GraduationCap size={15} /> },
    { id: 'settings', label: 'Configurações', icon: <Settings size={15} /> },
  ];

  const paletteMatches = activeBundle.files.filter((f) =>
    f.name.toLowerCase().includes(paletteQuery.trim().toLowerCase())
  );

  return (
    <div className="ide-shell" data-platform="windows">
      {hiddenFileInput}

      {/* Browser-Inspired 2-Row Top Chrome */}
      <header className="browser-chrome">
        {/* Row 1: Compact Menus + Integrated Browser Tabs + Window Controls */}
        <div className="tabstrip-row">
          <div className="tabstrip-left">
            {brandMark}
            <MenuBar menus={topMenus} />
            {renderBrowserTabs(false)}
          </div>

          <div className="tabstrip-right">
            <button
              className={`btn btn-ghost btn-icon ${prefs.sidebarOpen ? 'active' : ''}`}
              onClick={() => updatePrefs({ sidebarOpen: !prefs.sidebarOpen })}
              title="Mostrar/recolher painel lateral (Ctrl+B)"
            >
              <PanelLeft size={15} />
            </button>
            <button
              className={`btn btn-ghost btn-icon ${prefs.bottomOpen ? 'active' : ''}`}
              onClick={() => updatePrefs({ bottomOpen: !prefs.bottomOpen })}
              title="Mostrar/recolher painel inferior (Ctrl+J)"
            >
              <PanelBottom size={15} />
            </button>
            <button
              className="btn btn-ghost btn-icon"
              onClick={() =>
                updatePrefs({ theme: prefs.theme === 'luanda-light' ? 'kisoneku-dark' : 'luanda-light' })
              }
              title={prefs.theme === 'luanda-light' ? 'Mudar para tema escuro' : 'Mudar para tema claro'}
            >
              {prefs.theme === 'luanda-light' ? <Moon size={15} /> : <Sun size={15} />}
            </button>
            <button
              className="btn btn-ghost btn-icon"
              onClick={() => updatePrefs({ platformMode: 'android' })}
              title="Pré-visualizar vista Android"
            >
              <Smartphone size={15} />
            </button>
          </div>
        </div>

        {/* Row 2: Browser Omnibar + Execution Cluster */}
        <div className="omnibar-row">
          <div className="omnibar-nav">
            <button
              className="btn btn-ghost btn-icon"
              onClick={() => openSidebarPanel('explorer')}
              title={`Projecto activo: ${activeBundle.project.name}`}
            >
              <FolderOpen size={15} color="var(--text-muted)" />
            </button>
          </div>

          {/* Unified Múkanda Omnibox */}
          <div className="omnibox" ref={targetPopoverRef} style={{ position: 'relative' }}>
            <button
              type="button"
              className="omnibox-path"
              title="Navegação rápida de ficheiros (Ctrl+K)"
              onClick={() => {
                setPaletteOpen(true);
                setPaletteQuery('');
              }}
            >
              <span style={{ color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                {activeBundle.project.name} /
              </span>
              <span className="omnibox-path-file">{activeFile.name}</span>
            </button>

            <div className="omnibox-chips">
              <button
                type="button"
                className="omni-chip"
                title="Configurar linguagem de programação e língua nacional"
                onClick={() => setTargetPopoverOpen((v) => !v)}
              >
                <span>{langProfile.name}</span>
                <span style={{ color: 'var(--text-muted)' }}>·</span>
                <span>{activePack.name}</span>
                <ChevronDown size={11} />
              </button>
              <button
                type="button"
                className="tab-close"
                title="Pesquisar em todo o projecto"
                onClick={() => openSidebarPanel('search')}
              >
                <Search size={13} />
              </button>
            </div>

            {targetPopoverOpen && (
              <div className="target-popover">
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)' }}>
                  Configuração do Projecto
                </div>
                <div className="form-field">
                  <label className="form-label">Linguagem de programação alvo</label>
                  <SelectMenu<ProgrammingLanguageId>
                    value={activeBundle.project.programmingLanguage}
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
                    options={packs.flatMap((p) =>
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

          <div className="omnibar-actions">
            <div className="exec-cluster">
              <button className="exec-btn run" onClick={handleRun} title="Executar programa (F5)">
                <Play size={13} /> {snapshot.status === 'paused' ? 'Continuar' : 'Executar'}
              </button>
              <button className="exec-btn" onClick={handleStepOver} title="Passo seguinte (F10)">
                <SkipForward size={13} /> Passo
              </button>
              <button className="exec-btn" onClick={handleStepInto} title="Entrar na função (F11)">
                <CornerDownRight size={13} />
              </button>
              <button
                className="exec-btn stop"
                disabled={snapshot.status === 'idle'}
                onClick={handleStop}
                title="Parar execução"
              >
                <Square size={12} />
              </button>
              <button className="exec-btn" onClick={handleRestart} title="Reiniciar execução">
                <RotateCcw size={12} />
              </button>
            </div>

            <button
              className={`btn ${isDirtyActive ? 'btn-primary' : ''}`}
              onClick={() => handleSaveFile()}
              title="Guardar ficheiro (Ctrl+S)"
            >
              <Save size={13} /> Guardar
            </button>
            <button className="btn" onClick={() => setExportOpen(true)} title="Pré-visualizar e exportar">
              <FileOutput size={13} /> Exportar
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace Canvas */}
      <div className="workspace-body">
        {prefs.sidebarOpen && (
          <>
            <aside className="sidebar" style={{ width: prefs.sidebarWidth }}>
              <div className="sidebar-rail">
                {railItems.map((item) => (
                  <button
                    key={item.id}
                    className={`rail-btn ${activityView === item.id ? 'active' : ''}`}
                    title={item.label}
                    onClick={() => setActivityView(item.id)}
                  >
                    {item.icon}
                  </button>
                ))}
              </div>
              {renderSidebarContent(activityView)}
            </aside>
            <div
              className={`splitter-v ${draggingResizer === 'sidebar' ? 'dragging' : ''}`}
              title="Arrastar para redimensionar painel lateral"
              onMouseDown={() => setDraggingResizer('sidebar')}
            />
          </>
        )}

        <main className="editor-column">
          {renderEditor()}

          {prefs.bottomOpen && (
            <>
              <div
                className={`splitter-h ${draggingResizer === 'bottom' ? 'dragging' : ''}`}
                title="Arrastar para redimensionar painel inferior"
                onMouseDown={() => setDraggingResizer('bottom')}
              />
              <section className="bottom-dock" style={{ height: prefs.bottomHeight }}>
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
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <button
                      className="tab-close"
                      title="Recolher painel inferior (Ctrl+J)"
                      onClick={() => updatePrefs({ bottomOpen: false })}
                    >
                      <X size={13} />
                    </button>
                  </div>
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

      {/* Subtle Bottom Status Strip with Quick Dock Toggles */}
      <footer className="statusbar">
        <div className="statusbar-group">
          <button
            className={`status-dock-pill ${prefs.bottomOpen && bottomTab === 'console' ? 'active' : ''}`}
            onClick={() => openBottomDockTab('console')}
          >
            <Terminal size={12} /> Consola
          </button>
          <button
            className={`status-dock-pill ${prefs.bottomOpen && bottomTab === 'problems' ? 'active' : ''}`}
            onClick={() => openBottomDockTab('problems')}
          >
            <AlertTriangle size={12} /> {errorCount} erro(s) · {warnCount} aviso(s)
          </button>
          <button
            className={`status-dock-pill ${prefs.bottomOpen && bottomTab === 'inspector' ? 'active' : ''}`}
            onClick={() => openBottomDockTab('inspector')}
          >
            <Bug size={12} /> Inspector
          </button>
          <span>Estado: {translateExecutionStatus(snapshot.status)}</span>
        </div>

        <div className="statusbar-group">
          <span>{activePack.name} · {activeVariant.region}</span>
          <span>
            Lin {cursorPos.line}, Col {cursorPos.col}
          </span>
          <span>{prefs.fontSize}px</span>
          <span>
            {hostInfo.isTauri
              ? 'Tauri 2'
              : hostInfo.serverOnline
                ? 'Disco local'
                : 'Autónomo'}
          </span>
        </div>
      </footer>

      <ExportModal
        open={exportOpen}
        sourceCode={activeFile.content}
        sourceFileName={activeFile.name}
        defaultTarget={activeBundle.project.programmingLanguage}
        variant={activeVariant}
        dependencies={activeBundle.project.dependencies}
        hostInfo={hostInfo}
        onClose={() => setExportOpen(false)}
      />

      {/* Quick Omnibox / File Switcher Modal (Ctrl+K) */}
      {paletteOpen && (
        <div className="modal-backdrop" onClick={() => setPaletteOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            className="modal-panel"
            style={{ maxWidth: 480, marginBottom: '20vh' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ padding: '12px 14px', borderBottom: '1px solid var(--border-hairline)' }}>
              <input
                className="field-input"
                placeholder="Ir para ficheiro no projecto..."
                value={paletteQuery}
                onChange={(e) => setPaletteQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setPaletteOpen(false);
                }}
                autoFocus
              />
            </div>
            <div style={{ padding: 8, maxHeight: 280, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 2 }}>
              {paletteMatches.map((f) => (
                <button
                  key={f.path}
                  className={`file-row ${f.path === activeFile.path ? 'active' : ''}`}
                  style={{ border: 'none', width: '100%', textAlign: 'left' }}
                  onClick={() => {
                    handleSelectFile(f.path);
                    setPaletteOpen(false);
                  }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Code2 size={14} color="var(--accent)" /> {f.name}
                  </span>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {f.path === activeBundle.project.entryFile ? 'Principal' : '.muk'}
                  </span>
                </button>
              ))}
              {paletteMatches.length === 0 && (
                <div style={{ padding: 12, fontSize: 12, color: 'var(--text-muted)' }}>
                  Nenhum ficheiro encontrado.
                </div>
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
                <strong style={{ color: 'var(--text-primary)' }}>Kisonéku IDE</strong> integra o{' '}
                <strong style={{ color: 'var(--accent)' }}>Projecto Múkanda</strong>, permitindo programar com
                palavras-chave de línguas nacionais angolanas em VisuAlg, Portugol Studio, Python e C#.
              </p>
              <p style={{ margin: 0 }}>
                Formato de código: <code>.muk</code> · Ficheiro de projecto: <code>.mukproj</code> · Multiplataforma
                nativa (Windows e Android via Tauri 2).
              </p>
            </div>
            <div className="modal-footer">
              <button className="btn btn-primary" onClick={() => setAboutOpen(false)}>
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      <NewProjectDialog
        open={newProjDialogOpen}
        defaultProgLang={activeBundle.project.programmingLanguage}
        defaultNationalLangId={activePack.id}
        defaultVariantId={activeVariant.id}
        packs={packs}
        onClose={() => setNewProjDialogOpen(false)}
        onCreate={handleCreateProject}
      />

      <NewFileDialog
        open={newFileDialogOpen}
        existingNames={activeBundle.files.map((f) => f.name)}
        onClose={() => setNewFileDialogOpen(false)}
        onCreate={handleCreateFile}
      />

      {statusBanner && <div className="toast-banner">{statusBanner}</div>}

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
