import React, { useMemo, useState } from 'react';
import { Check, Copy, Package, Plus, Search } from 'lucide-react';
import { BUILTIN_LIBRARIES } from '@mukanda/core';
import type { ProgrammingLanguageId } from '@mukanda/core';
import { ToggleSwitch } from './ui/Controls';

const LANG_LABEL: Record<ProgrammingLanguageId, string> = {
  python: 'Python',
  csharp: 'C#',
  visualg: 'VisuAlg',
  portugol: 'Portugol',
};

interface Props {
  activeDependencies: string[];
  programmingLanguage: ProgrammingLanguageId;
  hasActiveFile: boolean;
  onToggleDependency: (libId: string) => void;
  onInsertImport: (libId: string) => void;
}

export const LibrariesModalContent: React.FC<Props> = ({
  activeDependencies,
  programmingLanguage,
  hasActiveFile,
  onToggleDependency,
  onInsertImport,
}) => {
  const [query, setQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'active' | 'available'>('all');
  const [selectedId, setSelectedId] = useState<string>(BUILTIN_LIBRARIES[0]?.id ?? '');
  const [copiedFn, setCopiedFn] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return BUILTIN_LIBRARIES.filter((lib) => {
      const enabled = activeDependencies.includes(lib.id);
      if (filterMode === 'active' && !enabled) return false;
      if (filterMode === 'available' && enabled) return false;
      if (!q) return true;
      return (
        lib.name.toLowerCase().includes(q) ||
        lib.id.toLowerCase().includes(q) ||
        lib.description.toLowerCase().includes(q) ||
        lib.functions.some(
          (f) => f.name.toLowerCase().includes(q) || f.description.toLowerCase().includes(q)
        )
      );
    });
  }, [activeDependencies, query, filterMode]);

  const selectedLib =
    filtered.find((l) => l.id === selectedId) ??
    BUILTIN_LIBRARIES.find((l) => l.id === selectedId) ??
    filtered[0] ??
    null;

  const handleCopy = (text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedFn(text);
    setTimeout(() => setCopiedFn(null), 1300);
  };

  return (
    <div className="libs-modal-layout">
      {/* Left list */}
      <div className="libs-modal-list-col">
        <div className="ex-search-wrap">
          <Search size={14} className="ex-search-icon" />
          <input
            className="field-input"
            placeholder="Pesquisar biblioteca ou função..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <div className="sb-chip-row" style={{ marginTop: 2 }}>
          {(
            [
              ['all', 'Todas'],
              ['active', `Activas (${activeDependencies.length})`],
              ['available', 'Disponíveis'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`sb-chip ${filterMode === id ? 'active' : ''}`}
              onClick={() => setFilterMode(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="libs-modal-cards">
          {filtered.length === 0 ? (
            <div style={{ padding: 18, fontSize: 12.5, color: 'var(--text-muted)', textAlign: 'center' }}>
              Nenhuma biblioteca encontrada.
            </div>
          ) : (
            filtered.map((lib) => {
              const enabled = activeDependencies.includes(lib.id);
              const isSelected = selectedLib?.id === lib.id;
              return (
                <button
                  key={lib.id}
                  type="button"
                  className={`libs-modal-card ${isSelected ? 'active' : ''}`}
                  onClick={() => setSelectedId(lib.id)}
                >
                  <div className="libs-modal-card-top">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                      <Package size={15} color={enabled ? 'var(--accent)' : 'var(--text-muted)'} />
                      <span className="libs-modal-card-name">{lib.name}</span>
                    </div>
                    <span
                      className="pill"
                      style={{
                        height: 20,
                        fontSize: 10.5,
                        background: enabled ? 'rgba(52, 199, 137, 0.14)' : 'var(--bg-hover)',
                        color: enabled ? 'var(--status-ok)' : 'var(--text-muted)',
                      }}
                    >
                      {enabled ? 'Activa' : `v${lib.version}`}
                    </span>
                  </div>
                  <div className="libs-modal-card-id">{lib.id}</div>
                  <div className="libs-modal-card-desc">{lib.description}</div>
                  <div className="libs-modal-card-meta">
                    <span>{lib.functions.length} função(ões)</span>
                    <span>·</span>
                    <span>Suporte {LANG_LABEL[programmingLanguage]}: {lib.languageSupport[programmingLanguage]}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right detail pane */}
      <div className="libs-modal-detail-col">
        {!selectedLib ? (
          <div style={{ color: 'var(--text-muted)', fontSize: 13, padding: 24 }}>
            Seleccione uma biblioteca à esquerda para explorar as funções e documentação.
          </div>
        ) : (
          <>
            <div className="libs-detail-header">
              <div>
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 600, color: 'var(--text-primary)' }}>
                  {selectedLib.name}
                </h3>
                <code style={{ fontSize: 12, color: 'var(--accent)' }}>
                  {selectedLib.id} · v{selectedLib.version}
                </code>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <ToggleSwitch
                  checked={activeDependencies.includes(selectedLib.id)}
                  onChange={() => onToggleDependency(selectedLib.id)}
                  label={activeDependencies.includes(selectedLib.id) ? 'Activada' : 'Inactiva'}
                />
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={programmingLanguage === 'visualg' || !hasActiveFile}
                  title={
                    programmingLanguage === 'visualg'
                      ? 'VisuAlg não suporta importações de módulos.'
                      : !hasActiveFile
                        ? 'Abra um ficheiro Múkanda no editor para inserir a importação.'
                        : `Inserir importação de ${selectedLib.id} no editor`
                  }
                  onClick={() => onInsertImport(selectedLib.id)}
                >
                  <Plus size={14} /> Inserir importação
                </button>
              </div>
            </div>

            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
              {selectedLib.description}
            </p>

            {/* Support matrix */}
            <div className="libs-support-grid">
              {(['python', 'csharp', 'visualg', 'portugol'] as const).map((lang) => {
                const status = selectedLib.languageSupport[lang];
                const isCurr = lang === programmingLanguage;
                const color =
                  status === 'total'
                    ? 'var(--status-ok)'
                    : status === 'parcial'
                      ? 'var(--status-warn)'
                      : 'var(--text-muted)';
                return (
                  <div
                    key={lang}
                    className={`libs-support-pill ${isCurr ? 'current' : ''}`}
                  >
                    <span style={{ fontSize: 11.5, color: 'var(--text-secondary)', fontWeight: 500 }}>
                      {LANG_LABEL[lang]}
                    </span>
                    <span style={{ fontSize: 11, fontWeight: 700, color, textTransform: 'capitalize' }}>
                      {status}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Functions list */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-primary)' }}>
                Funções disponíveis ({selectedLib.functions.length})
              </div>
              <div className="libs-fn-grid">
                {selectedLib.functions.map((fn) => {
                  const isCopied = copiedFn === fn.example;
                  return (
                    <div key={fn.name} className="libs-fn-card">
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <code style={{ color: 'var(--accent)', fontSize: 12.5, fontWeight: 600 }}>
                          {fn.signature}
                        </code>
                        <button
                          type="button"
                          className="btn btn-sm btn-ghost"
                          onClick={() => handleCopy(fn.example)}
                          title="Copiar exemplo"
                        >
                          {isCopied ? <Check size={13} color="var(--status-ok)" /> : <Copy size={13} />}
                          <span>{isCopied ? 'Copiado' : 'Copiar'}</span>
                        </button>
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                        {fn.description}
                      </div>
                      <code className="libs-fn-example">{fn.example}</code>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
