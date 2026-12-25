import type { MukCodeFile, MukProjFile } from '@mukanda/core';

export interface FileHistoryEntry {
  id: string;
  filePath: string;
  timestamp: string;
  label: string;
  content: string;
}

export interface ProjectBundle {
  project: MukProjFile;
  files: MukCodeFile[];
  /** Absolute disk path when opened directly from device storage (Tauri / desktop-server). */
  rootPath?: string;
  /** Storage source indicator. */
  storageMode?: 'disk' | 'managed' | 'browser-handle' | 'local';
}

export interface RecentWorkspaceEntry {
  id: string;
  name: string;
  path: string;
  source: 'disk' | 'managed' | 'local';
  lastOpenedAt: string;
  programmingLanguage?: string;
}

export interface LearningProgress {
  completedExercises: string[];
  completedTutorials: string[];
  totalRuns: number;
  lastActivityAt: string;
}

export interface IdePreferences {
  theme: 'kisoneku-dark' | 'mukanda-oled' | 'luanda-light';
  platformMode: 'auto' | 'windows' | 'android';
  fontSize: number;
  tabSize: number;
  autoFormatOnSave: boolean;
  showInlineHints: boolean;
  showWelcomeOnStartup?: boolean;
  autoSave?: boolean;
  wordWrap?: boolean;
  showLineNumbers?: boolean;
  minimap?: boolean;
  autoOpenConsoleOnRun?: boolean;
  autoOpenProblemsOnError?: boolean;
  sidebarOpen: boolean;
  sidebarWidth: number;
  bottomOpen: boolean;
  bottomHeight: number;
}

export interface HostToolchainInfo {
  serverOnline: boolean;
  isTauri: boolean;
  platform: string;
  workspaceRoot: string | null;
  dotnetVersion: string | null;
  pythonVersion: string | null;
}

export type ActivityViewId =
  | 'explorer'
  | 'search'
  | 'debug'
  | 'lexicon'
  | 'libraries'
  | 'learn'
  | 'settings';

export type BottomDockTab = 'console' | 'problems' | 'inspector' | 'history';
