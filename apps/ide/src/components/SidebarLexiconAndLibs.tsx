import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Languages,
  Package,
  Plus,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import {
  BUILTIN_LIBRARIES,
  CONCEPT_DESCRIPTIONS,
  cloneVariantInPack,
  updateTermValidation,
  validateLexiconVariant,
} from '@mukanda/core';
import type {
  NationalLanguagePack,
  NationalLanguageVariant,
  ProgrammingLanguageId,
  SemanticConcept,
  ValidationStatus,
} from '@mukanda/core';
import { downloadTextFile } from '../services/workspaceStorage';

interface LexiconProps {
  packs: NationalLanguagePack[];
  activePack: NationalLanguagePack;
  activeVariant: NationalLanguageVariant;
  onSelectPackVariant: (packId: string, variantId: string) => void;
  onUpdatePacks: (nextPacks: NationalLanguagePack[]) => void;
  onInsertSnippet: (snippet: string) => void;
}

export const SidebarLexicon: React.FC<LexiconProps> = ({
  packs,
  activePack,
  activeVariant,
  onSelectPackVariant,
  onUpdatePacks,
  onInsertSnippet,
}) => {
  const [filterText, setFilterText] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ValidationStatus>('all');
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
      if (!q) return true;
      return (
        t.keyword.toLowerCase().includes(q) ||
        t.meaningPt.toLowerCase().includes(q) ||
        t.concept.toLowerCase().includes(q) ||
        t.aliases.some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [activeVariant, filterText, statusFilter]);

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

  return (
    <>
      <div className="sidebar-header">
        <span>Línguas & Vocabulários</span>
        <Languages size={14} color="var(--accent-cyan)" />
      </div>

      <div className="sidebar-content">
        <div className="panel-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Língua nacional e variante</span>
            <div style={{ display: 'flex', gap: 4 }}>
              <button className="tab-close" title="Nova língua nacional" onClick={() => setShowNewLang((v) => !v)}>
                <Plus size={12} /> Língua
              </button>
              <button className="tab-close" title="Nova variante" onClick={() => setShowNewVariant((v) => !v)}>
                <Plus size={12} /> Var.
              </button>
            </div>
          </div>

          <select
            className="select-control"
            style={{ maxWidth: '100%' }}
            value={`${activePack.id}::${activeVariant.id}`}
            onChange={(e) => {
              const [pId, vId] = e.target.value.split('::');
              onSelectPackVariant(pId, vId);
            }}
          >
            {packs.map((pack) =>
              pack.variants.map((v) => (
                <option key={`${pack.id}::${v.id}`} value={`${pack.id}::${v.id}`}>
                  {pack.name} — {v.name}
                </option>
              ))
            )}
          </select>

          <div style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.4 }}>
            {activeVariant.orthographyNote}
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <span className="pill pill-verified">{report.stats.verified} verificados</span>
            <span className="pill pill-proposed">{report.stats.proposed} por validar</span>
            {report.stats.custom > 0 && <span className="pill pill-custom">{report.stats.custom} personalizado(s)</span>}
          </div>

          {!report.valid && (
            <div style={{ fontSize: 11, color: 'var(--status-err)' }}>
              {report.errors.map((err, i) => (
                <div key={i}>• {err}</div>
              ))}
            </div>
          )}

          <div style={{ display: 'flex', gap: 6 }}>
            <button
              className="btn"
              style={{ flex: 1 }}
              onClick={() => downloadTextFile(`${activePack.id}.muklex.json`, JSON.stringify(activePack, null, 2))}
            >
              <Download size={12} /> Exportar léxico
            </button>
            <label className="btn" style={{ flex: 1, cursor: 'pointer' }}>
              <Upload size={12} /> Importar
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
          <form onSubmit={handleCreateLanguage} className="panel-card">
            <div style={{ fontSize: 11.5, fontWeight: 600 }}>Adicionar nova língua nacional</div>
            <input
              className="field-input"
              placeholder="Nome (ex: Umbundu, Kikongo...)"
              value={newLangName}
              onChange={(e) => setNewLangName(e.target.value)}
            />
            <input
              className="field-input"
              placeholder="Código ISO (opcional, ex: umb)"
              value={newLangIso}
              onChange={(e) => setNewLangIso(e.target.value)}
            />
            <button type="submit" className="btn btn-primary">Criar língua</button>
          </form>
        )}

        {showNewVariant && (
          <form onSubmit={handleCreateVariant} className="panel-card">
            <div style={{ fontSize: 11.5, fontWeight: 600 }}>Clonar variante actual</div>
            <input
              className="field-input"
              placeholder="Nome da variante..."
              value={newVariantName}
              onChange={(e) => setNewVariantName(e.target.value)}
            />
            <input
              className="field-input"
              placeholder="Região / nota..."
              value={newVariantRegion}
              onChange={(e) => setNewVariantRegion(e.target.value)}
            />
            <button type="submit" className="btn btn-primary">Criar variante</button>
          </form>
        )}

        <div style={{ display: 'flex', gap: 6 }}>
          <input
            className="field-input"
            placeholder="Filtrar palavra ou conceito..."
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
          />
          <select
            className="select-control"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | ValidationStatus)}
          >
            <option value="all">Todos</option>
            <option value="verified">Verificados</option>
            <option value="proposed">Por validar</option>
            <option value="custom">Personalizados</option>
          </select>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {filteredTerms.map((term) => {
            const isEditing = editingConcept === term.concept;
            const meta = CONCEPT_DESCRIPTIONS[term.concept];
            return (
              <div key={term.concept} className="panel-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <button
                    style={{
                      background: 'none',
                      border: 'none',
                      padding: 0,
                      fontFamily: 'var(--font-mono)',
                      fontWeight: 700,
                      fontSize: 13,
                      color: 'var(--accent-cyan)',
                      cursor: 'pointer',
                    }}
                    title="Inserir exemplo no editor"
                    onClick={() => onInsertSnippet(term.example)}
                  >
                    {term.keyword}
                  </button>
                  <span
                    className={`pill ${
                      term.validationStatus === 'verified'
                        ? 'pill-verified'
                        : term.validationStatus === 'proposed'
                          ? 'pill-proposed'
                          : 'pill-custom'
                    }`}
                  >
                    {term.validationStatus === 'verified' && <CheckCircle2 size={11} />}
                    {term.validationStatus === 'proposed' && <AlertTriangle size={11} />}
                    {term.validationStatus === 'verified'
                      ? 'Verificado'
                      : term.validationStatus === 'proposed'
                        ? 'Por validar'
                        : 'Personalizado'}
                  </span>
                </div>

                <div style={{ fontSize: 11.5, color: 'var(--text-primary)' }}>
                  <strong>{meta.label}:</strong> {term.meaningPt}
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.4 }}>
                  {term.sourceNote}
                </div>

                {isEditing ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4 }}>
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
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        className="btn btn-primary"
                        onClick={() => handleSaveTermEdit(term.concept, 'verified')}
                      >
                        Guardar & Validar
                      </button>
                      <button
                        className="btn"
                        onClick={() => handleSaveTermEdit(term.concept, 'custom')}
                      >
                        Guardar
                      </button>
                      <button className="btn" onClick={() => setEditingConcept(null)}>
                        Cancelar
                      </button>
                    </div>
                  </div>
                ) : (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 2 }}>
                    <button
                      className="btn"
                      style={{ padding: '3px 8px', fontSize: 11 }}
                      onClick={() => {
                        setEditingConcept(term.concept);
                        setEditKeyword(term.keyword);
                        setEditAliases(term.aliases.join(', '));
                        setEditMeaning(term.meaningPt);
                      }}
                    >
                      Editar termo
                    </button>
                    {term.validationStatus !== 'verified' && (
                      <button
                        className="btn"
                        style={{ padding: '3px 8px', fontSize: 11 }}
                        onClick={() => handleMarkStatus(term.concept, 'verified')}
                      >
                        <ShieldCheck size={11} /> Validar
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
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
  return (
    <>
      <div className="sidebar-header">
        <span>Bibliotecas & Módulos</span>
        <Package size={14} color="var(--accent-cyan)" />
      </div>
      <div className="sidebar-content">
        <div style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.45 }}>
          Active bibliotecas nas dependências do projecto (.mukproj) ou importe directamente com{' '}
          <code>kuzombela</code>.
        </div>

        {BUILTIN_LIBRARIES.map((lib) => {
          const isEnabled = activeDependencies.includes(lib.id);
          const support = lib.languageSupport[programmingLanguage];
          return (
            <div key={lib.id} className="panel-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                <strong style={{ fontSize: 12.5 }}>{lib.name}</strong>
                <span className="pill">v{lib.version}</span>
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                {lib.description}
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                Suporte em <strong>{programmingLanguage}</strong>:{' '}
                <span style={{ color: support === 'total' ? 'var(--status-ok)' : 'var(--status-warn)' }}>
                  {support}
                </span>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  className={`btn ${isEnabled ? 'btn-primary' : ''}`}
                  style={{ flex: 1 }}
                  onClick={() => onToggleDependency(lib.id)}
                >
                  {isEnabled ? 'Activa no projecto' : 'Activar módulo'}
                </button>
                <button className="btn" onClick={() => onInsertImport(lib.id)}>
                  Importar
                </button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 3, marginTop: 4 }}>
                {lib.functions.map((fn) => (
                  <div key={fn.name} style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    <code style={{ color: 'var(--accent-cyan)' }}>{fn.signature}</code> — {fn.description}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
};
