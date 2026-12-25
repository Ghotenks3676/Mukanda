import React from 'react';
import {
  BookOpen,
  Code2,
  FilePlus,
  FolderOpen,
  FolderPlus,
  GraduationCap,
  Languages,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { RecentWorkspaceEntry } from '../types/ide';

interface Props {
  recents: RecentWorkspaceEntry[];
  showOnStartup: boolean;
  onToggleShowOnStartup: (val: boolean) => void;
  onNewFile: () => void;
  onOpenFile: () => void;
  onOpenFolder: () => void;
  onCreateFolder: () => void;
  onOpenRecent: (entry: RecentWorkspaceEntry) => void;
  onRemoveRecent: (id: string) => void;
  onOpenLearn: () => void;
  onOpenLexicon: () => void;
  onOpenSettings: () => void;
}

export const WelcomeTab: React.FC<Props> = ({
  recents,
  showOnStartup,
  onToggleShowOnStartup,
  onNewFile,
  onOpenFile,
  onOpenFolder,
  onCreateFolder,
  onOpenRecent,
  onRemoveRecent,
  onOpenLearn,
  onOpenLexicon,
  onOpenSettings,
}) => {
  return (
    <div className="vsc-welcome">
      <div className="vsc-welcome-inner">
        <header className="vsc-welcome-header">
          <h1 className="vsc-welcome-title">Kisonéku IDE</h1>
          <p className="vsc-welcome-subtitle">
            Programação localizada · Projecto Múkanda
          </p>
        </header>

        <div className="vsc-welcome-grid">
          {/* Left Column: Start & Recent */}
          <div className="vsc-welcome-col">
            <section className="vsc-welcome-section">
              <h2 className="vsc-welcome-h2">Iniciar</h2>
              <div className="vsc-welcome-links">
                <button type="button" className="vsc-welcome-link" onClick={onNewFile}>
                  <FilePlus size={15} />
                  <span>Novo Ficheiro...</span>
                </button>
                <button type="button" className="vsc-welcome-link" onClick={onOpenFile}>
                  <Code2 size={15} />
                  <span>Abrir Ficheiro...</span>
                </button>
                <button type="button" className="vsc-welcome-link" onClick={onOpenFolder}>
                  <FolderOpen size={15} />
                  <span>Abrir Pasta...</span>
                </button>
                <button type="button" className="vsc-welcome-link" onClick={onCreateFolder}>
                  <FolderPlus size={15} />
                  <span>Criar Nova Pasta de Projecto...</span>
                </button>
              </div>
            </section>

            <section className="vsc-welcome-section">
              <h2 className="vsc-welcome-h2">Recentes</h2>
              {recents.length === 0 ? (
                <p className="vsc-welcome-empty">
                  Nenhuma pasta recente. Abra ou crie uma pasta no seu dispositivo para começar.
                </p>
              ) : (
                <div className="vsc-recent-list">
                  {recents.slice(0, 7).map((entry) => (
                    <div key={`${entry.id}-${entry.path}`} className="vsc-recent-row">
                      <button
                        type="button"
                        className="vsc-recent-btn"
                        onClick={() => onOpenRecent(entry)}
                        title={entry.path}
                      >
                        <span className="vsc-recent-name">{entry.name}</span>
                        <span className="vsc-recent-path">{entry.path}</span>
                      </button>
                      <button
                        type="button"
                        className="vsc-action-btn vsc-recent-remove"
                        title="Remover dos recentes"
                        onClick={() => onRemoveRecent(entry.id)}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Right Column: Walkthroughs */}
          <div className="vsc-welcome-col">
            <section className="vsc-welcome-section">
              <h2 className="vsc-welcome-h2">Guias Rápidos</h2>
              <div className="vsc-walkthrough-list">
                <button type="button" className="vsc-walkthrough-card" onClick={onOpenSettings}>
                  <span className="vsc-walkthrough-icon accent">
                    <Sparkles size={16} />
                  </span>
                  <div className="vsc-walkthrough-text">
                    <strong>Começar com a Kisonéku IDE</strong>
                    <span>Personalize o editor, tema, fonte e preferências</span>
                  </div>
                </button>

                <button type="button" className="vsc-walkthrough-card" onClick={onOpenLexicon}>
                  <span className="vsc-walkthrough-icon">
                    <Languages size={16} />
                  </span>
                  <div className="vsc-walkthrough-text">
                    <strong>Línguas Nacionais &amp; Destinos</strong>
                    <span>Configure Kimbundu, variantes, Python, C#, VisuAlg e Portugol</span>
                  </div>
                </button>

                <button type="button" className="vsc-walkthrough-card" onClick={onOpenLearn}>
                  <span className="vsc-walkthrough-icon">
                    <GraduationCap size={16} />
                  </span>
                  <div className="vsc-walkthrough-text">
                    <strong>Aprender os Fundamentos</strong>
                    <span>Exemplos executáveis, tutoriais interactivos e desafios</span>
                  </div>
                </button>

                <button type="button" className="vsc-walkthrough-card" onClick={onOpenFolder}>
                  <span className="vsc-walkthrough-icon">
                    <BookOpen size={16} />
                  </span>
                  <div className="vsc-walkthrough-text">
                    <strong>Trabalhar com Pastas Locais</strong>
                    <span>Abra pastas do dispositivo e guarde directamente no disco</span>
                  </div>
                </button>
              </div>
            </section>
          </div>
        </div>

        <footer className="vsc-welcome-footer">
          <label className="vsc-welcome-checkbox">
            <input
              type="checkbox"
              checked={showOnStartup}
              onChange={(e) => onToggleShowOnStartup(e.target.checked)}
            />
            <span>Mostrar página de boas-vindas ao iniciar</span>
          </label>
        </footer>
      </div>
    </div>
  );
};
