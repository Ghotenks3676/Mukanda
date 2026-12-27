import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Copy,
  Download,
  Languages,
  Package,
  Plus,
  Search,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import {
  BUILTIN_LIBRARIES,
  CONCEPT_DESCRIPTIONS,
  CONCEPT_SYNTAX_MAP,
  cloneVariantInPack,
  updateTermValidation,
  validateLexiconVariant,
} from '@mukanda/core';
import type {
  NationalLanguagePack,
  NationalLanguageVariant,
  ProgrammingLanguageId,
  SemanticConcept,
  TermCategory,
  ValidationStatus,
} from '@mukanda/core';
import { downloadTextFile } from '../services/workspaceStorage';
import { ProgressBar, SelectMenu, ToggleSwitch } from './ui/Controls';

const CATEGORY_LABELS: Record<'all' | TermCategory, string> = {
  all: 'Todas',
  estrutura: 'Estrutura',
  entrada_saida: 'E/S',
  dados: 'Dados',
  controlo: 'Controlo',
  ciclos: 'Ciclos',
  funcoes: 'Funções',
  logica: 'Lógica',
  modulos: 'Módulos',
};

const LANG_SHORT: Record<ProgrammingLanguageId, string> = {
  python: 'Python',
  csharp: 'C#',
  visualg: 'VisuAlg',
  portugol: 'Portugol',
};

interface LexiconProps {
  packs: NationalLanguagePack[];
  activePack: NationalLanguagePack;
  activeVariant: NationalLanguageVariant;
  activeProgrammingLanguage?: ProgrammingLanguageId;
  onSelectPackVariant: (packId: string, variantId: string) => void;
  onUpdatePacks: (nextPacks: NationalLanguagePack[]) => void;
  onInsertSnippet: (snippet: string) => void;
  onOpenFullTab?: () => void;
}

export const SidebarLexicon: React.FC<LexiconProps> = ({
  packs,
  activePack,
  activeVariant,
  activeProgrammingLanguage = 'python',
  onSelectPackVariant,
  onUpdatePacks,
  onInsertSnippet,
  onOpenFullTab,
}) => {
  const [filterText, setFilterText] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ValidationStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | TermCategory>('all');
  const [expandedConcept, setExpandedConcept] = useState<SemanticConcept | null>('OUTPUT');
  const [editingConcept, setEditingConcept] = useState<SemanticConcept | null>(null);
  const [editKeyword, setEditKeyword] = useState('');
  const [editAliases, setEditAliases] = useState('');
  const [editMeaning, setEditMeaning] = useState('');
  const [showNewVariant, setShowNewVariant] = useState(false);
  const [newVariantName, setNewVariantName] = useState('');
  const [newVariantRegion, setNewVariantRegion] = useState('');
  const [showNewLang, setShowNewLang] = useState(false);
  const [newLangName, setNewLangName] = useState('');
  const [newLangIso, setNewLangIso] = useState('');

  const report = useMemo(() => validateLexiconVariant(activeVariant), [activeVariant]);

  const filteredTerms = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    return activeVariant.terms.filter((t) => {
      if (statusFilter !== 'all' && t.validationStatus !== statusFilter) return false;
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        t.keyword.toLowerCase().includes(q) ||
        t.meaningPt.toLowerCase().includes(q) ||
        t.concept.toLowerCase().includes(q) ||
        t.aliases.some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [activeVariant, filterText, statusFilter, categoryFilter]);

  const handleSaveTermEdit = (concept: SemanticConcept, status: ValidationStatus) => {
    const nextPack = updateTermValidation(activePack, activeVariant.id, concept, status, {
      keyword: editKeyword.trim(),
      aliases: editAliases
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      meaningPt: editMeaning.trim(),
      sourceNote: 'Editado/validado pelo utilizador na Kisonéku IDE.',
    });
    onUpdatePacks(packs.map((p) => (p.id === activePack.id ? nextPack : p)));
    setEditingConcept(null);
  };

  const handleMarkStatus = (concept: SemanticConcept, status: ValidationStatus) => {
    const nextPack = updateTermValidation(activePack, activeVariant.id, concept, status);
    onUpdatePacks(packs.map((p) => (p.id === activePack.id ? nextPack : p)));
  };

  const handleCreateVariant = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newVariantName.trim()) return;
    const id = `${activePack.id}-${Date.now()}`;
    const nextPack = cloneVariantInPack(
      activePack,
      activeVariant.id,
      id,
      newVariantName.trim(),
      newVariantRegion.trim() || 'Personalizada'
    );
    onUpdatePacks(packs.map((p) => (p.id === activePack.id ? nextPack : p)));
    onSelectPackVariant(activePack.id, id);
    setNewVariantName('');
    setNewVariantRegion('');
    setShowNewVariant(false);
  };

  const handleCreateLanguage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLangName.trim()) return;
    const id = newLangName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const variantId = `${id}-padrao`;
    const newPack: NationalLanguagePack = {
      id,
      name: newLangName.trim(),
      isoCode: newLangIso.trim() || 'custom',
      description: 'Língua nacional adicionada pelo utilizador. Valide e adapte os termos abaixo.',
      variants: [
        {
          id: variantId,
          name: `${newLangName.trim()} — Variante Inicial`,
          region: 'Personalizada',
          orthographyNote: 'Criada a partir da estrutura base; substitua os termos pelos vocábulos validados da língua.',
          terms: activeVariant.terms.map((t) => ({
            ...t,
            aliases: [...t.aliases],
            validationStatus: 'custom' as const,
            sourceNote: `Base inicial para ${newLangName.trim()} — por adaptar e validar.`,
          })),
        },
      ],
    };
    onUpdatePacks([...packs, newPack]);
    onSelectPackVariant(id, variantId);
    setNewLangName('');
    setNewLangIso('');
    setShowNewLang(false);
  };

  const handleImportLexicon = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as NationalLanguagePack;
        if (!parsed.id || !Array.isArray(parsed.variants) || parsed.variants.length === 0) return;
        const exists = packs.some((p) => p.id === parsed.id);
        const next = exists ? packs.map((p) => (p.id === parsed.id ? parsed : p)) : [...packs, parsed];
        onUpdatePacks(next);
        onSelectPackVariant(parsed.id, parsed.variants[0].id);
      } catch {
        // invalid json
      }
    };
    reader.readAsText(file);
  };

  const variantOptions = packs.flatMap((pack) =>
    pack.variants.map((v) => ({
      value: `${pack.id}::${v.id}`,
      label: `${pack.name} — ${v.region}`,
      sublabel: v.name,
    }))
  );

  return (
    <>
      <div className="sidebar-header">
        <span>Línguas & Vocabulários</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {onOpenFullTab && (
            <button
              type="button"
              className="btn btn-sm"
              style={{ height: 22, padding: '0 7px', fontSize: 10.5 }}
              onClick={onOpenFullTab}
              title="Abrir Tradutor & Vocabulário em separador amplo"
            >
              Expandir
            </button>
          )}
          <Languages size={14} color="var(--accent)" />
        </div>
      </div>

      <div className="sidebar-content">
        {/* Sticky search & category bar */}
        <div className="sb-sticky">
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <div className="ex-search-wrap" style={{ flex: 1 }}>
              <Search size={12} className="ex-search-icon" />
              <input
                className="field-input"
                placeholder="Pesquisar termo..."
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
              />
            </div>
            <div style={{ width: 96 }}>
              <SelectMenu<'all' | ValidationStatus>
                value={statusFilter}
                onChange={setStatusFilter}
                compact
                align="right"
                ariaLabel="Filtrar estado do termo"
                options={[
                  { value: 'all', label: 'Todos' },
                  { value: 'verified', label: 'Verif.' },
                  { value: 'proposed', label: 'Provis.' },
                  { value: 'custom', label: 'Custom' },
                ]}
              />
            </div>
          </div>

          <div className="sb-chip-scroll">
            {(Object.keys(CATEGORY_LABELS) as ('all' | TermCategory)[]).map((cat) => (
              <button
                key={cat}
                type="button"
                className={`sb-chip ${categoryFilter === cat ? 'active' : ''}`}
                onClick={() => setCategoryFilter(cat)}
              >
                {CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>
        </div>

        {/* Compact Active Language Card */}
        <div className="sb-card" style={{ gap: 7, padding: '10px 11px' }}>
          <div className="sb-card-header">
            <span className="sb-card-title">
              <Languages size={13} color="var(--accent)" />
              {activePack.name}
              <span className="pill" style={{ height: 16, fontSize: 9.5 }}>{activePack.isoCode}</span>
            </span>
            <div style={{ display: 'flex', gap: 3 }}>
              <button
                className="btn btn-sm sb-inline-btn"
                style={{ height: 22, padding: '0 6px', fontSize: 10 }}
                title="Adicionar nova língua nacional"
                onClick={() => {
                  setShowNewLang((v) => !v);
                  setShowNewVariant(false);
                }}
              >
                <Plus size={10} /> Língua
              </button>
              <button
                className="btn btn-sm sb-inline-btn"
                style={{ height: 22, padding: '0 6px', fontSize: 10 }}
                title="Clonar variante linguística"
                onClick={() => {
                  setShowNewVariant((v) => !v);
                  setShowNewLang(false);
                }}
              >
                <Plus size={10} /> Var.
              </button>
            </div>
          </div>

          <SelectMenu
            compact
            value={`${activePack.id}::${activeVariant.id}`}
            onChange={(val) => {
              const [pId, vId] = val.split('::');
              onSelectPackVariant(pId, vId);
            }}
            ariaLabel="Seleccionar língua nacional e variante"
            options={variantOptions}
          />

          <ProgressBar
            value={report.stats.verified}
            max={report.stats.totalTerms}
            label={`Validação (${report.stats.verified}/${report.stats.totalTerms})`}
          />

          {!report.valid && (
            <div className="notice-banner err">
              {report.errors.map((err, i) => (
                <div key={i}>• {err}</div>
              ))}
            </div>
          )}

          <div style={{ display: 'flex', gap: 6 }}>
            <button
              className="btn btn-sm sb-inline-btn"
              style={{ flex: 1, height: 24, fontSize: 10.8 }}
              onClick={() => downloadTextFile(`${activePack.id}.muklex.json`, JSON.stringify(activePack, null, 2))}
            >
              <Download size={11} /> Exportar
            </button>
            <label
              className="btn btn-sm sb-inline-btn"
              style={{ flex: 1, height: 24, fontSize: 10.8, cursor: 'pointer' }}
            >
              <Upload size={11} /> Importar
              <input
                type="file"
                accept=".json,.muklex.json"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleImportLexicon(f);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
        </div>

        {showNewLang && (
          <form onSubmit={handleCreateLanguage} className="sb-card">
            <div className="sb-card-title">Nova língua nacional</div>
            <input
              className="field-input"
              placeholder="Nome (ex: Umbundu, Kikongo...)"
              value={newLangName}
              onChange={(e) => setNewLangName(e.target.value)}
              autoFocus
            />
            <input
              className="field-input"
              placeholder="Código ISO (opcional, ex: umb)"
              value={newLangIso}
              onChange={(e) => setNewLangIso(e.target.value)}
            />
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="submit" className="btn btn-sm btn-primary" style={{ flex: 1 }}>
                Criar
              </button>
              <button type="button" className="btn btn-sm" onClick={() => setShowNewLang(false)}>
                Cancelar
              </button>
            </div>
          </form>
        )}

        {showNewVariant && (
          <form onSubmit={handleCreateVariant} className="sb-card">
            <div className="sb-card-title">Clonar variante actual</div>
            <input
              className="field-input"
              placeholder="Nome da variante..."
              value={newVariantName}
              onChange={(e) => setNewVariantName(e.target.value)}
              autoFocus
            />
            <input
              className="field-input"
              placeholder="Região / nota..."
              value={newVariantRegion}
              onChange={(e) => setNewVariantRegion(e.target.value)}
            />
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="submit" className="btn btn-sm btn-primary" style={{ flex: 1 }}>
                Criar
              </button>
              <button type="button" className="btn btn-sm" onClick={() => setShowNewVariant(false)}>
                Cancelar
              </button>
            </div>
          </form>
        )}

        <div className="sb-section-label">
          <span>Vocabulário ({filteredTerms.length})</span>
          <span className={`sb-lang-badge sb-lang-${activeProgrammingLanguage}`} style={{ height: 17, fontSize: 9.5 }}>
            {LANG_SHORT[activeProgrammingLanguage]}
          </span>
        </div>

        {/* Clean Accordion Term Rows */}
        <div className="sb-stack" style={{ gap: 6 }}>
          {filteredTerms.length === 0 ? (
            <div className="sb-empty">
              <Search size={16} />
              <span>Nenhum termo encontrado.</span>
            </div>
          ) : (
            filteredTerms.map((term) => {
              const isOpen = expandedConcept === term.concept || editingConcept === term.concept;
              const isEditing = editingConcept === term.concept;
              const meta = CONCEPT_DESCRIPTIONS[term.concept];
              const syntaxMap = CONCEPT_SYNTAX_MAP[term.concept];

              return (
                <div key={term.concept} className={`sb-accordion ${isOpen ? 'open' : ''}`}>
                  <button
                    type="button"
                    className="sb-acc-head"
                    onClick={() =>
                      setExpandedConcept((prev) => (prev === term.concept ? null : term.concept))
                    }
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
                      <span
                        className={`sb-dot sb-dot-${term.validationStatus}`}
                        title={
                          term.validationStatus === 'verified'
                            ? 'Verificado'
                            : term.validationStatus === 'proposed'
                              ? 'Provisório'
                              : 'Personalizado'
                        }
                      />
                      <code
                        style={{
                          fontWeight: 700,
                          fontSize: 12,
                          color: 'var(--accent)',
                          flexShrink: 0,
                        }}
                      >
                        {term.keyword}
                      </code>
                      <span className="sb-acc-sub" style={{ flex: 1 }}>
                        {meta.label}
                      </span>
                    </div>
                    <ChevronRight size={14} className={`sb-chevron ${isOpen ? 'open' : ''}`} />
                  </button>

                  {isOpen && (
                    <div className="sb-acc-body">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                          {term.meaningPt}
                        </span>
                        <span
                          className={`pill ${
                            term.validationStatus === 'verified'
                              ? 'pill-verified'
                              : term.validationStatus === 'proposed'
                                ? 'pill-proposed'
                                : 'pill-custom'
                          }`}
                        >
                          {term.validationStatus === 'verified' && <CheckCircle2 size={10} />}
                          {term.validationStatus === 'proposed' && <AlertTriangle size={10} />}
                          {term.validationStatus === 'verified'
                            ? 'Verificado'
                            : term.validationStatus === 'proposed'
                              ? 'Provisório'
                              : 'Custom'}
                        </span>
                      </div>

                      {term.aliases.length > 0 && (
                        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
                          <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>Sinónimos:</span>
                          {term.aliases.map((a) => (
                            <code
                              key={a}
                              style={{
                                fontSize: 10,
                                padding: '1px 5px',
                                borderRadius: 4,
                                background: 'var(--bg-surface-muted)',
                                color: 'var(--text-secondary)',
                              }}
                            >
                              {a}
                            </code>
                          ))}
                        </div>
                      )}

                      <div className="sb-lang-grid">
                        {(['python', 'csharp', 'visualg', 'portugol'] as ProgrammingLanguageId[]).map(
                          (lang) => (
                            <div
                              key={lang}
                              className={`sb-lang-cell ${lang === activeProgrammingLanguage ? 'active' : ''}`}
                              title={`${LANG_SHORT[lang]}: ${syntaxMap[lang]}`}
                            >
                              <span className="sb-lang-cell-head">{LANG_SHORT[lang]}</span>
                              <code>{syntaxMap[lang]}</code>
                            </div>
                          )
                        )}
                      </div>

                      <div className="sb-muted" style={{ fontSize: 10.5 }}>{term.sourceNote}</div>

                      {isEditing ? (
                        <div className="sb-stack" style={{ gap: 6 }}>
                          <input
                            className="field-input"
                            value={editKeyword}
                            onChange={(e) => setEditKeyword(e.target.value)}
                            placeholder="Palavra-chave principal"
                          />
                          <input
                            className="field-input"
                            value={editAliases}
                            onChange={(e) => setEditAliases(e.target.value)}
                            placeholder="Sinónimos separados por vírgula"
                          />
                          <input
                            className="field-input"
                            value={editMeaning}
                            onChange={(e) => setEditMeaning(e.target.value)}
                            placeholder="Significado em Português"
                          />
                          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                            <button
                              className="btn btn-sm btn-primary sb-inline-btn"
                              onClick={() => handleSaveTermEdit(term.concept, 'verified')}
                            >
                              Validar
                            </button>
                            <button
                              className="btn btn-sm sb-inline-btn"
                              onClick={() => handleSaveTermEdit(term.concept, 'custom')}
                            >
                              Guardar
                            </button>
                            <button
                              className="btn btn-sm sb-inline-btn"
                              onClick={() => setEditingConcept(null)}
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div style={{ display: 'flex', gap: 5 }}>
                          <button
                            className="btn btn-sm btn-primary sb-inline-btn"
                            style={{ flex: 1 }}
                            onClick={() => onInsertSnippet(term.example)}
                          >
                            Inserir exemplo
                          </button>
                          <button
                            className="btn btn-sm sb-inline-btn"
                            onClick={() => {
                              setEditingConcept(term.concept);
                              setEditKeyword(term.keyword);
                              setEditAliases(term.aliases.join(', '));
                              setEditMeaning(term.meaningPt);
                            }}
                          >
                            Editar
                          </button>
                          {term.validationStatus !== 'verified' && (
                            <button
                              className="btn btn-sm sb-icon-btn"
                              onClick={() => handleMarkStatus(term.concept, 'verified')}
                              title="Marcar como verificado"
                            >
                              <ShieldCheck size={13} />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </>
  );
};

interface LibsProps {
  activeDependencies: string[];
  programmingLanguage: ProgrammingLanguageId;
  onToggleDependency: (libId: string) => void;
  onInsertImport: (libId: string) => void;
}

export const SidebarLibraries: React.FC<LibsProps> = ({
  activeDependencies,
  programmingLanguage,
  onToggleDependency,
  onInsertImport,
}) => {
  const [query, setQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'active' | 'available'>('all');
  const [expandedId, setExpandedId] = useState<string | null>(BUILTIN_LIBRARIES[0]?.id ?? null);
  const [copiedFn, setCopiedFn] = useState<string | null>(null);

  const importHint =
    programmingLanguage === 'visualg'
      ? 'Indisponível em VisuAlg'
      : `kuzombela "modulo"${programmingLanguage === 'csharp' ? ';' : ''}`;

  const filteredLibs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return BUILTIN_LIBRARIES.filter((lib) => {
      const enabled = activeDependencies.includes(lib.id);
      if (filterMode === 'active' && !enabled) return false;
      if (filterMode === 'available' && enabled) return false;
      if (!q) return true;
      return (
        lib.name.toLowerCase().includes(q) ||
        lib.description.toLowerCase().includes(q) ||
        lib.functions.some((f) => f.name.toLowerCase().includes(q) || f.description.toLowerCase().includes(q))
      );
    });
  }, [activeDependencies, query, filterMode]);

  const handleCopyFn = (sig: string) => {
    navigator.clipboard?.writeText(sig).catch(() => {});
    setCopiedFn(sig);
    setTimeout(() => setCopiedFn(null), 1200);
  };

  return (
    <>
      <div className="sidebar-header">
        <span>Bibliotecas</span>
        <Package size={14} color="var(--accent)" />
      </div>
      <div className="sidebar-content">
        <div className="sb-sticky">
          <div className="ex-search-wrap">
            <Search size={12} className="ex-search-icon" />
            <input
              className="field-input"
              placeholder="Pesquisar módulo ou função..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
            <div className="sb-chip-row">
              {([
                ['all', 'Todas'],
                ['active', 'Activas'],
                ['available', 'Outras'],
              ] as const).map(([id, label]) => (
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
            <span className="pill pill-custom" style={{ height: 19, fontSize: 10 }}>
              {activeDependencies.length}/{BUILTIN_LIBRARIES.length}
            </span>
          </div>
        </div>

        <div className="sb-muted" style={{ padding: '0 2px', fontSize: 11 }}>
          Importar em <strong>{LANG_SHORT[programmingLanguage]}</strong>:{' '}
          <code style={{ color: 'var(--accent)' }}>{importHint}</code>
        </div>

        <div className="sb-stack" style={{ gap: 6 }}>
          {filteredLibs.length === 0 ? (
            <div className="sb-empty">
              <Package size={18} />
              <span>Nenhum módulo corresponde ao filtro.</span>
            </div>
          ) : (
            filteredLibs.map((lib) => {
              const isEnabled = activeDependencies.includes(lib.id);
              const isOpen = expandedId === lib.id;
              const sup = lib.languageSupport[programmingLanguage];
              return (
                <div key={lib.id} className={`sb-accordion ${isOpen ? 'open' : ''}`}>
                  <div
                    className="sb-acc-head"
                    style={{ cursor: 'pointer' }}
                    onClick={() => setExpandedId(isOpen ? null : lib.id)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
                      <ChevronRight size={14} className={`sb-chevron ${isOpen ? 'open' : ''}`} />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="sb-acc-title">{lib.name}</div>
                        <div className="sb-acc-sub">
                          {lib.functions.length} funções · {LANG_SHORT[programmingLanguage]}: {sup}
                        </div>
                      </div>
                    </div>
                    <div onClick={(e) => e.stopPropagation()}>
                      <ToggleSwitch
                        checked={isEnabled}
                        onChange={() => onToggleDependency(lib.id)}
                        label=""
                      />
                    </div>
                  </div>

                  {isOpen && (
                    <div className="sb-acc-body">
                      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                        {lib.description}
                      </div>

                      <div className="sb-lang-grid" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
                        {(['python', 'csharp', 'visualg', 'portugol'] as ProgrammingLanguageId[]).map((lang) => {
                          const s = lib.languageSupport[lang];
                          const color =
                            s === 'total'
                              ? 'var(--status-ok)'
                              : s === 'parcial'
                                ? 'var(--status-warn)'
                                : 'var(--text-muted)';
                          return (
                            <div
                              key={lang}
                              className={`sb-lang-cell ${lang === programmingLanguage ? 'active' : ''}`}
                              style={{ alignItems: 'center', padding: '4px 3px' }}
                            >
                              <span className="sb-lang-cell-head" style={{ fontSize: 8.5 }}>{LANG_SHORT[lang]}</span>
                              <span style={{ fontSize: 9.5, fontWeight: 700, color }}>{s}</span>
                            </div>
                          );
                        })}
                      </div>

                      <button
                        className="btn btn-sm btn-primary sb-inline-btn"
                        disabled={programmingLanguage === 'visualg'}
                        onClick={() => onInsertImport(lib.id)}
                      >
                        Inserir importação ({lib.id})
                      </button>

                      <div className="sb-stack" style={{ gap: 4 }}>
                        {lib.functions.map((fn) => (
                          <button
                            key={fn.name}
                            type="button"
                            className="sb-fn-row"
                            onClick={() => handleCopyFn(fn.example)}
                            title="Clique para copiar exemplo"
                          >
                            <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                              <code style={{ color: 'var(--accent)', fontSize: 11, fontWeight: 600 }}>
                                {fn.signature}
                              </code>
                              <span style={{ fontSize: 10.5, color: 'var(--text-muted)', lineHeight: 1.35 }}>
                                {fn.description}
                              </span>
                            </div>
                            <Copy
                              size={11}
                              style={{ flexShrink: 0, marginTop: 2 }}
                              color={copiedFn === fn.example ? 'var(--status-ok)' : 'var(--text-muted)'}
                            />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </>
  );
};
