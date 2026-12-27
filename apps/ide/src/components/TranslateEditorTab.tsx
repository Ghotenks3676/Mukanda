import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  Languages,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  CONCEPT_DESCRIPTIONS,
  CONCEPT_SYNTAX_MAP,
  cloneVariantInPack,
  convertSourceToTarget,
  exportToLanguage,
  parseSource,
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
import { ProgressBar } from './ui/Controls';

const CATEGORY_LABELS: Record<'all' | TermCategory, string> = {
  all: 'Todas',
  estrutura: 'Estrutura',
  entrada_saida: 'Entrada / Saída',
  dados: 'Dados e Tipos',
  controlo: 'Controlo',
  ciclos: 'Ciclos',
  funcoes: 'Funções',
  logica: 'Lógica',
  modulos: 'Módulos',
};

const LANG_LABEL: Record<ProgrammingLanguageId, string> = {
  python: 'Python',
  csharp: 'C#',
  visualg: 'VisuAlg',
  portugol: 'Portugol',
};

interface Props {
  packs: NationalLanguagePack[];
  activePack: NationalLanguagePack;
  activeVariant: NationalLanguageVariant;
  activeProgrammingLanguage: ProgrammingLanguageId;
  activeFileContent: string | null;
  activeFileName: string | null;
  onSelectPackVariant: (packId: string, variantId: string) => void;
  onChangeProgrammingLanguage: (lang: ProgrammingLanguageId) => void;
  onUpdatePacks: (nextPacks: NationalLanguagePack[]) => void;
  onApplyCodeToEditor: (nextCode: string) => void;
  onInsertSnippet: (snippet: string) => void;
}

export const TranslateEditorTab: React.FC<Props> = ({
  packs,
  activePack,
  activeVariant,
  activeProgrammingLanguage,
  activeFileContent,
  activeFileName,
  onSelectPackVariant,
  onChangeProgrammingLanguage,
  onUpdatePacks,
  onApplyCodeToEditor,
  onInsertSnippet,
}) => {
  const [section, setSection] = useState<'vocab' | 'translator'>('vocab');
  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | TermCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ValidationStatus>('all');
  const [editingConcept, setEditingConcept] = useState<SemanticConcept | null>(null);
  const [editKeyword, setEditKeyword] = useState('');
  const [editAliases, setEditAliases] = useState('');
  const [editMeaning, setEditMeaning] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [showNewLang, setShowNewLang] = useState(false);
  const [newLangName, setNewLangName] = useState('');
  const [newLangIso, setNewLangIso] = useState('');

  // Live code converter / translator
  const [translatorInput, setTranslatorInput] = useState<string>(
    activeFileContent ??
      `mukanda "saudacao"\n\nkulunda nome = "Luanda"\nkusoneka("Olá " + nome)\n`
  );
  const [translatorTarget, setTranslatorTarget] = useState<ProgrammingLanguageId>(activeProgrammingLanguage);

  const report = useMemo(() => validateLexiconVariant(activeVariant), [activeVariant]);

  const filteredTerms = useMemo(() => {
    const q = query.trim().toLowerCase();
    return activeVariant.terms.filter((t) => {
      if (catFilter !== 'all' && t.category !== catFilter) return false;
      if (statusFilter !== 'all' && t.validationStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        t.keyword.toLowerCase().includes(q) ||
        t.meaningPt.toLowerCase().includes(q) ||
        CONCEPT_DESCRIPTIONS[t.concept].label.toLowerCase().includes(q) ||
        t.aliases.some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [activeVariant, query, catFilter, statusFilter]);

  const translatedOutput = useMemo(() => {
    try {
      const converted = convertSourceToTarget(translatorInput, translatorTarget, activeVariant, []);
      const parsed = parseSource(converted.converted, activeVariant, translatorTarget);
      const conventional = exportToLanguage(parsed.ast, translatorTarget);
      return { localized: converted.converted, conventional: conventional.code, error: null as string | null };
    } catch (err) {
      return { localized: '', conventional: '', error: String(err) };
    }
  }, [translatorInput, translatorTarget, activeVariant]);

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

  const handleCreateLanguage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLangName.trim()) return;
    const id = newLangName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const variantId = `${id}-padrao`;
    const newPack: NationalLanguagePack = {
      id,
      name: newLangName.trim(),
      isoCode: newLangIso.trim() || 'custom',
      description: 'Língua nacional adicionada pelo utilizador.',
      variants: [
        {
          id: variantId,
          name: `${newLangName.trim()} — Variante Inicial`,
          region: 'Personalizada',
          orthographyNote: 'Base provisória para adaptação e validação linguística.',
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

  const handleCloneVariant = () => {
    const nextName = `${activeVariant.name} (Personalizada)`;
    const id = `${activePack.id}-${Date.now().toString().slice(-4)}`;
    const nextPack = cloneVariantInPack(activePack, activeVariant.id, id, nextName, 'Personalizada');
    onUpdatePacks(packs.map((p) => (p.id === activePack.id ? nextPack : p)));
    onSelectPackVariant(activePack.id, id);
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
        // ignore malformed lexicon
      }
    };
    reader.readAsText(file);
  };

  const copyTerm = (id: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(id);
    setTimeout(() => setCopiedKey(null), 1200);
  };

  return (
    <div className="vsc-hub-tab">
      <div className="vsc-hub-header">
        <div className="vsc-hub-title-row">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="vsc-hub-badge">
              <Languages size={18} />
            </div>
            <div>
              <h1 className="vsc-hub-title">Tradução &amp; Vocabulários Nacionais</h1>
              <p className="vsc-hub-sub">
                Gerencie termos de programação em <strong>{activePack.name}</strong> ({activeVariant.name}) e traduza estruturas entre linguagens
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <select
              className="vsc-setting-select"
              style={{ width: 220, marginTop: 0 }}
              value={`${activePack.id}::${activeVariant.id}`}
              onChange={(e) => {
                const [pId, vId] = e.target.value.split('::');
                onSelectPackVariant(pId, vId);
              }}
            >
              {packs.flatMap((p) =>
                p.variants.map((v) => (
                  <option key={`${p.id}::${v.id}`} value={`${p.id}::${v.id}`}>
                    {p.name} — {v.region} ({v.name})
                  </option>
                ))
              )}
            </select>

            <select
              className="vsc-setting-select"
              style={{ width: 150, marginTop: 0 }}
              value={activeProgrammingLanguage}
              onChange={(e) => onChangeProgrammingLanguage(e.target.value as ProgrammingLanguageId)}
            >
              <option value="python">Destino: Python</option>
              <option value="csharp">Destino: C#</option>
              <option value="visualg">Destino: VisuAlg</option>
              <option value="portugol">Destino: Portugol</option>
            </select>
          </div>
        </div>
      </div>

      <div className="vsc-hub-body">
        <nav className="vsc-hub-nav" aria-label="Secções de tradução">
          <button
            type="button"
            className={`vsc-settings-nav-item ${section === 'vocab' ? 'active' : ''}`}
            onClick={() => setSection('vocab')}
          >
            Tabela de Vocabulário ({activeVariant.terms.length})
          </button>
          <button
            type="button"
            className={`vsc-settings-nav-item ${section === 'translator' ? 'active' : ''}`}
            onClick={() => setSection('translator')}
          >
            Tradutor de Código
          </button>

          <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--border-hairline)', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <ProgressBar
              value={report.stats.verified}
              max={report.stats.totalTerms}
              label={`Validados (${report.stats.verified}/${report.stats.totalTerms})`}
            />
            <button type="button" className="btn btn-sm" onClick={() => setShowNewLang((v) => !v)}>
              <Plus size={12} /> Nova Língua Nacional
            </button>
            <button type="button" className="btn btn-sm" onClick={handleCloneVariant}>
              <Plus size={12} /> Clonar Variante
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => downloadTextFile(`${activePack.id}.muklex.json`, JSON.stringify(activePack, null, 2))}
            >
              <Download size={12} /> Exportar Léxico (.json)
            </button>
            <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
              <Upload size={12} /> Importar Léxico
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
        </nav>

        <div className="vsc-hub-main">
          {showNewLang && (
            <form onSubmit={handleCreateLanguage} className="vsc-hub-card" style={{ marginBottom: 14 }}>
              <strong style={{ fontSize: 13 }}>Adicionar Nova Língua Nacional</strong>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <input
                  className="field-input"
                  style={{ flex: 1, minWidth: 180 }}
                  placeholder="Nome (ex: Umbundu, Kikongo, Cokwe...)"
                  value={newLangName}
                  onChange={(e) => setNewLangName(e.target.value)}
                  autoFocus
                />
                <input
                  className="field-input"
                  style={{ width: 140 }}
                  placeholder="ISO (opcional)"
                  value={newLangIso}
                  onChange={(e) => setNewLangIso(e.target.value)}
                />
                <button type="submit" className="btn btn-primary">Criar Língua</button>
                <button type="button" className="btn" onClick={() => setShowNewLang(false)}>Cancelar</button>
              </div>
            </form>
          )}

          {section === 'vocab' && (
            <div className="vsc-hub-stack">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                <div className="vsc-settings-search-wrap" style={{ maxWidth: 340 }}>
                  <Search size={14} className="vsc-settings-search-icon" />
                  <input
                    className="vsc-settings-search"
                    placeholder="Pesquisar palavra-chave, conceito ou sinónimo..."
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </div>

                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {(['all', 'verified', 'proposed', 'custom'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      className={`sb-chip ${statusFilter === st ? 'active' : ''}`}
                      onClick={() => setStatusFilter(st)}
                    >
                      {st === 'all' ? 'Todos' : st === 'verified' ? 'Verificados' : st === 'proposed' ? 'Provisórios' : 'Personalizados'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sb-chip-scroll">
                {(Object.keys(CATEGORY_LABELS) as ('all' | TermCategory)[]).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={`sb-chip ${catFilter === cat ? 'active' : ''}`}
                    onClick={() => setCatFilter(cat)}
                  >
                    {CATEGORY_LABELS[cat]}
                  </button>
                ))}
              </div>

              <div className="vsc-vocab-table">
                {filteredTerms.map((term) => {
                  const isEditing = editingConcept === term.concept;
                  const meta = CONCEPT_DESCRIPTIONS[term.concept];
                  const syntaxMap = CONCEPT_SYNTAX_MAP[term.concept];
                  return (
                    <div key={term.concept} className="vsc-vocab-row">
                      <div className="vsc-vocab-main">
                        <div className="vsc-vocab-kw-col">
                          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                            <code style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--accent)' }}>
                              {term.keyword}
                            </code>
                            <button
                              type="button"
                              className="vsc-action-btn"
                              title="Copiar palavra-chave"
                              onClick={() => copyTerm(term.concept, term.keyword)}
                            >
                              <Copy size={11} color={copiedKey === term.concept ? 'var(--status-ok)' : undefined} />
                            </button>
                          </div>
                          <span style={{ fontSize: 11.5, color: 'var(--text-primary)', fontWeight: 500 }}>
                            {meta.label} — {term.meaningPt}
                          </span>
                          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{term.sourceNote}</span>
                        </div>

                        <div className="vsc-vocab-targets">
                          {(['python', 'csharp', 'visualg', 'portugol'] as ProgrammingLanguageId[]).map((lang) => (
                            <div
                              key={lang}
                              className={`vsc-target-pill ${lang === activeProgrammingLanguage ? 'active' : ''}`}
                            >
                              <span className="vsc-target-pill-lbl">{LANG_LABEL[lang]}</span>
                              <code>{syntaxMap[lang]}</code>
                            </div>
                          ))}
                        </div>

                        <div className="vsc-vocab-actions">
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
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => onInsertSnippet(term.example)}
                          >
                            Inserir
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => {
                              setEditingConcept(isEditing ? null : term.concept);
                              setEditKeyword(term.keyword);
                              setEditAliases(term.aliases.join(', '));
                              setEditMeaning(term.meaningPt);
                            }}
                          >
                            Editar
                          </button>
                          {term.validationStatus !== 'verified' && (
                            <button
                              type="button"
                              className="btn btn-sm"
                              title="Marcar termo como validado"
                              onClick={() => {
                                const nextPack = updateTermValidation(activePack, activeVariant.id, term.concept, 'verified');
                                onUpdatePacks(packs.map((p) => (p.id === activePack.id ? nextPack : p)));
                              }}
                            >
                              <ShieldCheck size={12} />
                            </button>
                          )}
                        </div>
                      </div>

                      {isEditing && (
                        <div className="vsc-vocab-edit">
                          <input
                            className="field-input"
                            value={editKeyword}
                            onChange={(e) => setEditKeyword(e.target.value)}
                            placeholder="Palavra-chave"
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
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            onClick={() => handleSaveTermEdit(term.concept, 'verified')}
                          >
                            Validar e Guardar
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => handleSaveTermEdit(term.concept, 'custom')}
                          >
                            Guardar Provisório
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {section === 'translator' && (
            <div className="vsc-hub-stack">
              <div className="vsc-hub-card">
                <div className="sb-card-header" style={{ flexWrap: 'wrap', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <ArrowLeftRight size={15} color="var(--accent)" />
                    <strong style={{ fontSize: 13.5 }}>Tradutor &amp; Conversor Estrutural (AST)</strong>
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    {activeFileContent !== null && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => setTranslatorInput(activeFileContent)}
                      >
                        Importar de {activeFileName ?? 'editor'}
                      </button>
                    )}
                    <select
                      className="vsc-setting-select"
                      style={{ width: 170, marginTop: 0 }}
                      value={translatorTarget}
                      onChange={(e) => setTranslatorTarget(e.target.value as ProgrammingLanguageId)}
                    >
                      <option value="python">Para: Python</option>
                      <option value="csharp">Para: C#</option>
                      <option value="visualg">Para: VisuAlg</option>
                      <option value="portugol">Para: Portugol</option>
                    </select>
                  </div>
                </div>

                <div className="vsc-compare-grid">
                  <div className="vsc-compare-pane">
                    <div className="vsc-compare-head">
                      <span>Entrada (Código Múkanda)</span>
                    </div>
                    <textarea
                      className="vsc-translator-area"
                      value={translatorInput}
                      onChange={(e) => setTranslatorInput(e.target.value)}
                      spellCheck={false}
                    />
                  </div>

                  <div className="vsc-compare-pane">
                    <div className="vsc-compare-head">
                      <span>
                        <Sparkles size={12} color="var(--accent)" style={{ verticalAlign: 'middle', marginRight: 5 }} />
                        Perfil Localizado ({activePack.name} · {LANG_LABEL[translatorTarget]})
                      </span>
                      {activeFileContent !== null && translatedOutput.localized && (
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          style={{ height: 22, padding: '0 8px', fontSize: 11 }}
                          onClick={() => onApplyCodeToEditor(translatedOutput.localized)}
                        >
                          <Code2 size={11} /> Aplicar no Editor
                        </button>
                      )}
                    </div>
                    {translatedOutput.error ? (
                      <div className="notice-banner err" style={{ margin: 10 }}>
                        {translatedOutput.error}
                      </div>
                    ) : (
                      <pre className="vsc-code-block">{translatedOutput.localized}</pre>
                    )}
                  </div>
                </div>

                {!translatedOutput.error && translatedOutput.conventional && (
                  <div className="vsc-compare-pane">
                    <div className="vsc-compare-head">
                      <span>Equivalente Convencional ({LANG_LABEL[translatorTarget]})</span>
                      <button
                        type="button"
                        className="vsc-action-btn"
                        title="Copiar código convencional"
                        onClick={() => copyTerm('conv', translatedOutput.conventional)}
                      >
                        <Copy size={12} color={copiedKey === 'conv' ? 'var(--status-ok)' : undefined} />
                      </button>
                    </div>
                    <pre className="vsc-code-block">{translatedOutput.conventional}</pre>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
