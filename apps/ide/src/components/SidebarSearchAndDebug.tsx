import React, { useMemo, useState } from 'react';
import { Bug, CornerDownRight, Play, Search, SkipForward, Square, Trash2 } from 'lucide-react';
import { formatRuntimeValue } from '@mukanda/core';
import type { ExecutionSnapshot, ExecutionStatus, MukCodeFile } from '@mukanda/core';

export function translateExecutionStatus(status: ExecutionStatus): string {
  switch (status) {
    case 'idle':
      return 'Inactivo';
    case 'running':
      return 'Em execução';
    case 'paused':
      return 'Em pausa';
    case 'waiting_input':
      return 'A aguardar entrada';
    case 'finished':
      return 'Concluído';
    case 'error':
      return 'Erro';
  }
}

interface SearchProps {
  files: MukCodeFile[];
  onJumpToMatch: (filePath: string, line: number) => void;
}

export const SidebarSearch: React.FC<SearchProps> = ({ files, onJumpToMatch }) => {
  const [query, setQuery] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);

  const matches = useMemo(() => {
    const q = query.trim();
    if (!q) return [];
    const results: { filePath: string; line: number; preview: string }[] = [];
    const needle = caseSensitive ? q : q.toLowerCase();

    for (const f of files) {
      const lines = f.content.split('\n');
      lines.forEach((lineText, idx) => {
        const hay = caseSensitive ? lineText : lineText.toLowerCase();
        if (hay.includes(needle)) {
          results.push({
            filePath: f.path,
            line: idx + 1,
            preview: lineText.trim(),
          });
        }
      });
    }
    return results;
  }, [files, query, caseSensitive]);

  return (
    <>
      <div className="sidebar-header">
        <span>Pesquisa no Projecto</span>
        <Search size={14} color="var(--accent-cyan)" />
      </div>
      <div className="sidebar-content">
        <div className="sidebar-section">
          <input
            className="field-input"
            placeholder="Pesquisar em todos os ficheiros .muk..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: 'var(--text-muted)' }}>
            <input
              type="checkbox"
              checked={caseSensitive}
              onChange={(e) => setCaseSensitive(e.target.checked)}
            />
            Distinguir maiúsculas e minúsculas
          </label>
        </div>

        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
          {query.trim()
            ? `${matches.length} correspondência(s) em ${files.length} ficheiro(s)`
            : 'Escreva um termo para pesquisar em todo o projecto.'}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {matches.slice(0, 100).map((m, idx) => (
            <button
              key={`${m.filePath}-${m.line}-${idx}`}
              className="panel-card"
              style={{ textAlign: 'left', cursor: 'pointer' }}
              onClick={() => onJumpToMatch(m.filePath, m.line)}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--accent-cyan)' }}>
                <span>{m.filePath}</span>
                <span>Linha {m.line}</span>
              </div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {m.preview}
              </div>
            </button>
          ))}
        </div>
      </div>
    </>
  );
};

interface DebugProps {
  snapshot: ExecutionSnapshot;
  breakpoints: number[];
  activeFilePath: string;
  onRun: () => void;
  onStepOver: () => void;
  onStepInto: () => void;
  onStop: () => void;
  onToggleBreakpoint: (line: number) => void;
  onJumpToLine: (line: number) => void;
}

export const SidebarDebug: React.FC<DebugProps> = ({
  snapshot,
  breakpoints,
  activeFilePath,
  onRun,
  onStepOver,
  onStepInto,
  onStop,
  onToggleBreakpoint,
  onJumpToLine,
}) => {
  return (
    <>
      <div className="sidebar-header">
        <span>Depurador</span>
        <Bug size={14} color="var(--accent-cyan)" />
      </div>
      <div className="sidebar-content">
        <div className="panel-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Estado actual</span>
            <span className="pill">{translateExecutionStatus(snapshot.status)}</span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <button className="btn btn-primary" onClick={onRun}>
              <Play size={12} /> {snapshot.status === 'paused' ? 'Continuar' : 'Executar'}
            </button>
            <button className="btn" onClick={onStepOver} title="Avançar uma linha">
              <SkipForward size={12} /> Passo
            </button>
            <button className="btn" onClick={onStepInto} title="Entrar na função">
              <CornerDownRight size={12} /> Entrar
            </button>
            <button className="btn" style={{ color: 'var(--status-err)' }} onClick={onStop}>
              <Square size={12} /> Parar
            </button>
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            Linha actual: {snapshot.currentLine ?? '—'} · Passos: {snapshot.stepsExecuted}
          </div>
        </div>

        <div className="sidebar-section">
          <div className="sidebar-section-title">
            <span>Variáveis em memória ({snapshot.variables.length})</span>
          </div>
          {snapshot.variables.length === 0 ? (
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', padding: '0 4px' }}>
              Inicie a execução passo a passo para observar variáveis.
            </div>
          ) : (
            <div className="panel-card">
              {snapshot.variables.map((v, i) => (
                <div
                  key={`${v.scope}-${v.name}-${i}`}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 8,
                    fontFamily: 'var(--font-mono)',
                    fontSize: 11.5,
                    borderBottom: i < snapshot.variables.length - 1 ? '1px solid var(--border-subtle)' : 'none',
                    paddingBottom: i < snapshot.variables.length - 1 ? 4 : 0,
                  }}
                >
                  <span style={{ color: 'var(--accent-cyan)' }}>
                    {v.name} <span style={{ color: 'var(--text-muted)' }}>({v.type})</span>
                  </span>
                  <span style={{ color: 'var(--text-primary)', wordBreak: 'break-all' }}>
                    {formatRuntimeValue(v.value)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="sidebar-section">
          <div className="sidebar-section-title">
            <span>Pilha de chamadas</span>
          </div>
          {snapshot.callStack.length === 0 ? (
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', padding: '0 4px' }}>
              Sem chamadas activas.
            </div>
          ) : (
            snapshot.callStack.map((frame, i) => (
              <button
                key={`${frame.name}-${i}`}
                className="file-row"
                style={{ border: 'none', background: 'transparent', width: '100%' }}
                onClick={() => onJumpToLine(frame.line)}
              >
                <span>{frame.name === 'principal' ? 'Programa principal' : frame.name}</span>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Linha {frame.line}</span>
              </button>
            ))
          )}
        </div>

        <div className="sidebar-section">
          <div className="sidebar-section-title">
            <span>Pontos de paragem ({activeFilePath})</span>
          </div>
          {breakpoints.length === 0 ? (
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', padding: '0 4px' }}>
              Clique à esquerda de qualquer número de linha no editor para activar um ponto de paragem.
            </div>
          ) : (
            breakpoints.map((ln) => (
              <div key={ln} className="file-row" onClick={() => onJumpToLine(ln)}>
                <span>Linha {ln}</span>
                <button
                  className="tab-close"
                  title="Remover ponto de paragem"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleBreakpoint(ln);
                  }}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </>
  );
};
