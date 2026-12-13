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
