import React, { useMemo, useState } from 'react';
import {
  Bug,
  Copy,
  CornerDownRight,
  Layers,
  MapPin,
  Play,
  RotateCcw,
  Search,
  SkipForward,
  Square,
  Trash2,
} from 'lucide-react';
import { formatRuntimeValue } from '@mukanda/core';
import type { ExecutionSnapshot, ExecutionStatus, MukCodeFile } from '@mukanda/core';
import { ToggleSwitch } from './ui/Controls';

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
        <Search size={14} color="var(--accent)" />
      </div>
      <div className="sidebar-content">
        <div className="sb-card">
          <input
            className="field-input"
            placeholder="Pesquisar em todos os ficheiros..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <ToggleSwitch
            checked={caseSensitive}
            onChange={setCaseSensitive}
            label="Distinguir maiúsculas"
          />
        </div>

        <div className="sb-section-label">
          <span>
            {query.trim()
              ? `${matches.length} resultado(s)`
              : `${files.length} ficheiro(s) no projecto`}
          </span>
        </div>

        {!query.trim() ? (
          <div className="sb-empty">
            <Search size={18} />
            <span>Escreva uma variável, função ou texto para localizar em todo o projecto.</span>
          </div>
        ) : matches.length === 0 ? (
          <div className="sb-empty">
            <span>Nenhuma ocorrência encontrada para “{query.trim()}”.</span>
          </div>
        ) : (
          <div className="sb-stack">
            {matches.slice(0, 100).map((m, idx) => (
              <button
                key={`${m.filePath}-${m.line}-${idx}`}
                className="sb-card"
                style={{ textAlign: 'left', cursor: 'pointer', gap: 4, padding: '8px 10px' }}
                onClick={() => onJumpToMatch(m.filePath, m.line)}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--accent)', fontWeight: 600 }}>
                  <span>{m.filePath}</span>
                  <span>L{m.line}</span>
                </div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {m.preview}
                </div>
              </button>
            ))}
          </div>
        )}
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
  onRestart?: () => void;
  onToggleBreakpoint: (line: number) => void;
  onClearBreakpoints?: () => void;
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
  onRestart,
  onToggleBreakpoint,
  onClearBreakpoints,
  onJumpToLine,
}) => {
  const [varFilter, setVarFilter] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const filteredVars = useMemo(() => {
    const q = varFilter.trim().toLowerCase();
    if (!q) return snapshot.variables;
    return snapshot.variables.filter(
      (v) => v.name.toLowerCase().includes(q) || v.scope.toLowerCase().includes(q)
    );
  }, [snapshot.variables, varFilter]);

  const handleCopy = (key: string, val: string) => {
    navigator.clipboard?.writeText(val).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1200);
  };

  return (
    <>
      <div className="sidebar-header">
        <span>Depuração</span>
        <Bug size={14} color="var(--accent)" />
      </div>
      <div className="sidebar-content">
        {/* Live execution status & playback */}
        <div className="sb-card">
          <div className="sb-status-banner">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className={`sb-status-dot ${snapshot.status}`} />
              <div>
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)' }}>
                  {translateExecutionStatus(snapshot.status)}
                </div>
                <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                  {activeFilePath || 'Nenhum ficheiro aberto'}
                </div>
              </div>
            </div>
            {snapshot.currentLine !== null && (
              <span className="pill pill-custom">Linha {snapshot.currentLine}</span>
            )}
          </div>

          <div className="sb-debug-controls">
            <button className="btn btn-sm btn-primary" disabled={!activeFilePath} onClick={onRun} title="Executar / Continuar (F5)">
              <Play size={12} /> {snapshot.status === 'paused' ? 'Continuar' : 'Executar'}
              <span className="sb-kbd" style={{ marginLeft: 'auto', opacity: 0.85, color: '#fff', background: 'rgba(255,255,255,0.16)', borderColor: 'transparent' }}>F5</span>
            </button>
            <button className="btn btn-sm" disabled={!activeFilePath} onClick={onStepOver} title="Avançar uma linha (F10)">
              <SkipForward size={12} /> Passo
              <span className="sb-kbd" style={{ marginLeft: 'auto' }}>F10</span>
            </button>
            <button className="btn btn-sm" disabled={!activeFilePath} onClick={onStepInto} title="Entrar na função (F11)">
              <CornerDownRight size={12} /> Entrar
              <span className="sb-kbd" style={{ marginLeft: 'auto' }}>F11</span>
            </button>
            <button
              className="btn btn-sm"
              style={{ color: snapshot.status === 'idle' ? 'var(--text-muted)' : 'var(--status-err)' }}
              disabled={snapshot.status === 'idle'}
              onClick={onStop}
            >
              <Square size={12} /> Parar
            </button>
          </div>

          {onRestart && (
            <button className="btn btn-sm" disabled={!activeFilePath} onClick={onRestart} style={{ width: '100%' }}>
              <RotateCcw size={12} /> Reiniciar sessão de depuração
            </button>
          )}

          <div className="sb-kpi-grid">
            <div className="sb-kpi">
              <span className="sb-kpi-label">Linha</span>
              <span className="sb-kpi-value">{snapshot.currentLine ?? '—'}</span>
            </div>
            <div className="sb-kpi">
              <span className="sb-kpi-label">Passos</span>
              <span className="sb-kpi-value">{snapshot.stepsExecuted}</span>
            </div>
            <div className="sb-kpi">
              <span className="sb-kpi-label">Variáveis</span>
              <span className="sb-kpi-value">{snapshot.variables.length}</span>
            </div>
            <div className="sb-kpi">
              <span className="sb-kpi-label">Pausas</span>
              <span className="sb-kpi-value">{breakpoints.length}</span>
            </div>
          </div>
        </div>

        {/* Variables Inspector */}
        <div className="sb-section-label">
          <span>Variáveis em memória</span>
          <span className="pill">{filteredVars.length}</span>
        </div>

        {snapshot.variables.length === 0 ? (
          <div className="sb-empty">
            <Bug size={18} />
            <span>
              Clique em <strong>Passo (F10)</strong> para iniciar linha a linha e inspeccionar os valores na memória.
            </span>
          </div>
        ) : (
          <div className="sb-card" style={{ gap: 6 }}>
            {snapshot.variables.length > 3 && (
              <input
                className="field-input"
                placeholder="Filtrar variável..."
                value={varFilter}
                onChange={(e) => setVarFilter(e.target.value)}
                style={{ height: 28, fontSize: 11.5 }}
              />
            )}
            <div className="sb-stack" style={{ gap: 5 }}>
              {filteredVars.map((v, i) => {
                const formatted = formatRuntimeValue(v.value);
                const key = `${v.scope}-${v.name}-${i}`;
                return (
                  <div key={key} className="sb-var-row">
                    <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                        <span style={{ color: 'var(--accent)', fontWeight: 600 }}>{v.name}</span>
                        {v.isConst && <span className="pill pill-proposed" style={{ height: 15, fontSize: 9 }}>const</span>}
                      </div>
                      <span style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>
                        {v.type} · {v.scope}
                      </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
                      <span style={{ color: 'var(--text-primary)', wordBreak: 'break-all', textAlign: 'right' }}>
                        {formatted}
                      </span>
                      <button
                        type="button"
                        className="tab-close"
                        title="Copiar valor"
                        onClick={() => handleCopy(key, formatted)}
                      >
                        <Copy size={11} color={copiedKey === key ? 'var(--status-ok)' : undefined} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Call stack */}
        <div className="sb-section-label">
          <span>Pilha de chamadas</span>
          <Layers size={12} />
        </div>
        {snapshot.callStack.length === 0 ? (
          <div className="sb-empty">Sem chamadas de função activas neste momento.</div>
        ) : (
          <div className="sb-stack" style={{ gap: 4 }}>
            {snapshot.callStack.map((frame, i) => (
              <button
                key={`${frame.name}-${i}`}
                className="sb-fn-row"
                onClick={() => onJumpToLine(frame.line)}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span className="pill pill-custom" style={{ height: 18, fontSize: 10 }}>#{snapshot.callStack.length - i}</span>
                  <strong style={{ fontSize: 12 }}>
                    {frame.name === 'principal' ? 'Programa principal' : frame.name}
                  </strong>
                </div>
                <span style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                  L{frame.line}
                </span>
              </button>
            ))}
          </div>
        )}

        {/* Breakpoints */}
        <div className="sb-section-label">
          <span>Pontos de paragem</span>
          {breakpoints.length > 0 && onClearBreakpoints && (
            <button
              type="button"
              className="tab-close"
              style={{ width: 'auto', padding: '0 6px', fontSize: 10.5, gap: 3 }}
              onClick={onClearBreakpoints}
              title="Limpar todos os pontos de paragem"
            >
              <Trash2 size={11} /> Limpar
            </button>
          )}
        </div>
        {breakpoints.length === 0 ? (
          <div className="sb-empty">
            <MapPin size={16} />
            <span>
              Clique à esquerda de qualquer número de linha no editor para adicionar um ponto de paragem vermelho.
            </span>
          </div>
        ) : (
          <div className="sb-stack" style={{ gap: 4 }}>
            {breakpoints.map((ln) => (
              <div key={ln} className="sb-var-row" style={{ cursor: 'pointer' }} onClick={() => onJumpToLine(ln)}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--status-err)', display: 'inline-block' }} />
                  <span>
                    <strong>Linha {ln}</strong>{' '}
                    {activeFilePath && (
                      <span style={{ color: 'var(--text-muted)', fontSize: 10.5 }}>({activeFilePath})</span>
                    )}
                  </span>
                </div>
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
            ))}
          </div>
        )}
      </div>
    </>
  );
};
