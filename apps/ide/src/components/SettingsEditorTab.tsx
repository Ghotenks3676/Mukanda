import React, { useMemo, useState } from 'react';
import { ExternalLink, FileJson, RefreshCw, RotateCcw, Search } from 'lucide-react';
import type { NationalLanguagePack, ProgrammingLanguageId } from '@mukanda/core';
import { DEFAULT_PREFS } from '../services/workspaceStorage';
import { APP_VERSION, RELEASES_PAGE_URL, openExternalUrl, type UpdateCheckResult } from '../services/updater';
import { IDE_THEMES, getIdeTheme } from '../themes/ideThemes';
import type { CustomThemeColors, HostToolchainInfo, IdePreferences } from '../types/ide';

type SettingsScope = 'user' | 'workspace';
type SettingsCategory = 'commonly-used' | 'editor' | 'workbench' | 'execution' | 'languages' | 'updates' | 'environment';

interface Props {
  prefs: IdePreferences;
  hasWorkspace: boolean;
  workspaceName?: string;
  programmingLanguage: ProgrammingLanguageId;
  nationalLanguageId: string;
  variantId: string;
  packs: NationalLanguagePack[];
  hostInfo: HostToolchainInfo;
  appVersion?: string;
  updateState?: UpdateCheckResult | null;
  checkingUpdates?: boolean;
  onCheckUpdates?: () => void;
  onUpdatePrefs: (patch: Partial<IdePreferences>) => void;
  onResetPrefs: () => void;
  onChangeProgrammingLanguage: (lang: ProgrammingLanguageId) => void;
  onSelectPackVariant: (packId: string, variantId: string) => void;
}

const CATEGORIES: { id: SettingsCategory; label: string }[] = [
  { id: 'commonly-used', label: 'Mais Usadas' },
  { id: 'editor', label: 'Editor de Texto' },
  { id: 'workbench', label: 'Bancada (Aparência)' },
  { id: 'execution', label: 'Execução e Validação' },
  { id: 'languages', label: 'Linguagem & Língua Nacional' },
  { id: 'updates', label: 'Actualizações' },
  { id: 'environment', label: 'Ambiente & Ferramentas' },
];

export const SettingsEditorTab: React.FC<Props> = ({
  prefs,
  hasWorkspace,
  workspaceName,
  programmingLanguage,
  nationalLanguageId,
  variantId,
  packs,
  hostInfo,
  appVersion = APP_VERSION,
  updateState,
  checkingUpdates = false,
  onCheckUpdates,
  onUpdatePrefs,
  onResetPrefs,
  onChangeProgrammingLanguage,
  onSelectPackVariant,
}) => {
  const [scope, setScope] = useState<SettingsScope>('user');
  const [category, setCategory] = useState<SettingsCategory>('commonly-used');
  const [query, setQuery] = useState('');
  const [jsonMode, setJsonMode] = useState(false);
  const [jsonDraft, setJsonDraft] = useState('');
  const [jsonError, setJsonError] = useState<string | null>(null);

  const openJsonMode = () => {
    if (!jsonMode) {
      setJsonDraft(JSON.stringify(prefs, null, 2));
      setJsonError(null);
    }
    setJsonMode((v) => !v);
  };

  const applyJsonDraft = () => {
    try {
      const parsed = JSON.parse(jsonDraft) as Partial<IdePreferences>;
      onUpdatePrefs(parsed);
      setJsonError(null);
    } catch (err) {
      setJsonError(`JSON inválido: ${String(err)}`);
    }
  };

  const q = query.trim().toLowerCase();

  const matchesSearch = (title: string, desc: string, keyName: string) => {
    if (!q) return true;
    return (
      title.toLowerCase().includes(q) ||
      desc.toLowerCase().includes(q) ||
      keyName.toLowerCase().includes(q)
    );
  };

  const isModified = <K extends keyof IdePreferences>(key: K) =>
    prefs[key] !== DEFAULT_PREFS[key];

  const show = (cat: SettingsCategory | SettingsCategory[], title: string, desc: string, keyName: string) => {
    if (q) return matchesSearch(title, desc, keyName);
    if (category === 'commonly-used') return true;
    const list = Array.isArray(cat) ? cat : [cat];
    return list.includes(category);
  };

  const filteredCats = useMemo(() => CATEGORIES, []);

  return (
    <div className="vsc-settings-tab">
      {/* Top Search Bar + JSON Toggle (exact VS Code header) */}
      <div className="vsc-settings-topbar">
        <div className="vsc-settings-search-wrap">
          <Search size={14} className="vsc-settings-search-icon" />
          <input
            className="vsc-settings-search"
            placeholder="Pesquisar definições..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            className="vsc-action-btn"
            style={{ width: 'auto', padding: '0 8px', gap: 5, fontSize: 11.5 }}
            onClick={openJsonMode}
            title="Abrir Definições (JSON)"
          >
            <FileJson size={14} />
            <span>{jsonMode ? 'Vista UI' : 'settings.json'}</span>
          </button>
          <button
            type="button"
            className="vsc-action-btn"
            style={{ width: 'auto', padding: '0 8px', gap: 5, fontSize: 11.5 }}
            onClick={onResetPrefs}
            title="Repor todas as definições para os valores padrão"
          >
            <RotateCcw size={13} />
            <span>Repor</span>
          </button>
        </div>
      </div>

      {/* User / Workspace tabs */}
      <div className="vsc-settings-scopes">
        <button
          type="button"
          className={`vsc-scope-tab ${scope === 'user' ? 'active' : ''}`}
          onClick={() => setScope('user')}
        >
          Utilizador
        </button>
        {hasWorkspace && (
          <button
            type="button"
            className={`vsc-scope-tab ${scope === 'workspace' ? 'active' : ''}`}
            onClick={() => setScope('workspace')}
          >
            Espaço de trabalho{workspaceName ? `: ${workspaceName}` : ''}
          </button>
        )}
      </div>

      {jsonMode ? (
        <div className="vsc-settings-json-pane">
          <textarea
            className="vsc-settings-json-area"
            value={jsonDraft}
            onChange={(e) => setJsonDraft(e.target.value)}
            spellCheck={false}
          />
          <div className="vsc-settings-json-bar">
            <span style={{ fontSize: 11.5, color: jsonError ? 'var(--status-err)' : 'var(--text-muted)' }}>
              {jsonError ?? 'Edite o JSON acima e clique em Aplicar para actualizar a IDE imediatamente.'}
            </span>
            <button type="button" className="btn btn-sm btn-primary" onClick={applyJsonDraft}>
              Aplicar JSON
            </button>
          </div>
        </div>
      ) : (
        <div className="vsc-settings-body">
          {/* Left Category Tree */}
          <nav className="vsc-settings-nav" aria-label="Categorias de definições">
            {filteredCats.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`vsc-settings-nav-item ${!q && category === c.id ? 'active' : ''}`}
                onClick={() => {
                  setQuery('');
                  setCategory(c.id);
                }}
              >
                {c.label}
              </button>
            ))}
          </nav>

          {/* Right Settings List */}
          <div className="vsc-settings-list">
            {show('workbench', 'Tema de Cores', 'Define o tema visual da bancada e do editor.', 'workbench.colorTheme') && (
              <div className={`vsc-setting-row ${isModified('theme') ? 'modified' : ''}`}>
                <div className="vsc-setting-head">
                  <span className="vsc-setting-cat">Bancada:</span>
                  <strong>Tema de Cores</strong>
                </div>
                <p className="vsc-setting-desc">Escolha um tema estilo VS Code para a interface e o realce de sintaxe.</p>
                <div className="theme-preset-grid">
                  {IDE_THEMES.map((t) => {
                    const active = prefs.theme === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        className={`theme-preset-card ${active ? 'active' : ''}`}
                        onClick={() => onUpdatePrefs({ theme: t.id })}
                        title={t.description}
                      >
                        <span
                          className="theme-preset-preview"
                          style={{ background: t.bgCanvas, borderColor: t.borderStrong }}
                        >
                          <span
                            className="theme-preset-sidebar"
                            style={{ background: t.bgSurfaceMuted, borderColor: t.borderHairline }}
                          />
                          <span className="theme-preset-editor" style={{ background: t.bgSurface }}>
                            <span style={{ background: t.syntax.keyword, width: '52%' }} />
                            <span style={{ background: t.syntax.fn, width: '74%' }} />
                            <span style={{ background: t.syntax.string, width: '44%' }} />
                          </span>
                          <span className="theme-preset-accent" style={{ background: t.accent }} />
                        </span>
                        <span className="theme-preset-meta">
                          <span className="theme-preset-name">{t.name}</span>
                          <span className="theme-preset-kind">{t.kind === 'light' ? 'Claro' : 'Escuro'}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {show('workbench', 'Personalizar Cores do Tema', 'Ajuste manualmente cores de destaque, fundos e texto.', 'workbench.colorCustomizations') && (() => {
              const activePalette = getIdeTheme(prefs.theme);
              const custom = prefs.customColors ?? {};
              const hasCustom = Object.values(custom).some(Boolean);
              const fields: { key: keyof CustomThemeColors; label: string; fallback: string }[] = [
                { key: 'accent', label: 'Cor de destaque', fallback: activePalette.accent },
                { key: 'bgCanvas', label: 'Fundo principal', fallback: activePalette.bgCanvas },
                { key: 'bgSurfaceMuted', label: 'Barra lateral', fallback: activePalette.bgSurfaceMuted },
                { key: 'bgSurface', label: 'Fundo do editor', fallback: activePalette.bgSurface },
                { key: 'textPrimary', label: 'Texto principal', fallback: activePalette.textPrimary },
              ];
              return (
                <div className={`vsc-setting-row ${hasCustom ? 'modified' : ''}`}>
                  <div className="vsc-setting-head" style={{ justifyContent: 'space-between', width: '100%' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <span className="vsc-setting-cat">Bancada:</span>
                      <strong>Personalizar Cores</strong>
                    </span>
                    {hasCustom && (
                      <button
                        type="button"
                        className="btn btn-sm btn-ghost"
                        onClick={() => onUpdatePrefs({ customColors: {} })}
                      >
                        <RotateCcw size={12} /> Repor cores
                      </button>
                    )}
                  </div>
                  <p className="vsc-setting-desc">Sobrescreva cores do tema activo em tempo real (aplica-se imediatamente).</p>
                  <div className="theme-custom-grid">
                    {fields.map((f) => {
                      const val = custom[f.key] || f.fallback;
                      return (
                        <label key={f.key} className="theme-color-field">
                          <span className="theme-color-label">{f.label}</span>
                          <span className="theme-color-control">
                            <input
                              type="color"
                              value={val}
                              onChange={(e) =>
                                onUpdatePrefs({
                                  customColors: {
                                    ...custom,
                                    [f.key]: e.target.value,
                                  },
                                })
                              }
                            />
                            <code>{val.toUpperCase()}</code>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {show('workbench', 'Modo Compacto', 'Alterna entre espaçamento confortável (padrão) e layout compacto.', 'workbench.compactMode') && (
              <div className={`vsc-setting-row ${isModified('compactMode') ? 'modified' : ''}`}>
                <div className="vsc-setting-head">
                  <span className="vsc-setting-cat">Bancada:</span>
                  <strong>Modo Compacto</strong>
                </div>
                <p className="vsc-setting-desc">Por omissão a IDE utiliza um espaçamento confortável e mais arejado. Active se preferir maior densidade de informação.</p>
                <label className="vsc-setting-check">
                  <input
                    type="checkbox"
                    checked={Boolean(prefs.compactMode)}
                    onChange={(e) => onUpdatePrefs({ compactMode: e.target.checked })}
                  />
                  <span>Activar modo compacto (barras, abas e árvore mais estreitas).</span>
                </label>
              </div>
            )}

            {show('editor', 'Tamanho da Fonte', 'Controla o tamanho da fonte do editor em píxeis.', 'editor.fontSize') && (
              <div className={`vsc-setting-row ${isModified('fontSize') ? 'modified' : ''}`}>
                <div className="vsc-setting-head">
                  <span className="vsc-setting-cat">Editor:</span>
                  <strong>Tamanho da Fonte</strong>
                </div>
                <p className="vsc-setting-desc">Define o tamanho da fonte em píxeis (11 a 28).</p>
                <input
                  type="number"
                  min={11}
                  max={28}
                  className="vsc-setting-input"
                  value={prefs.fontSize}
                  onChange={(e) => {
                    const n = Math.min(28, Math.max(11, Number(e.target.value) || 14));
                    onUpdatePrefs({ fontSize: n });
                  }}
                />
              </div>
            )}

            {show('editor', 'Tamanho da Tabulação', 'Número de espaços por nível de indentação.', 'editor.tabSize') && (
              <div className={`vsc-setting-row ${isModified('tabSize') ? 'modified' : ''}`}>
                <div className="vsc-setting-head">
                  <span className="vsc-setting-cat">Editor:</span>
                  <strong>Tamanho da Tabulação</strong>
                </div>
                <p className="vsc-setting-desc">Número de espaços equivalentes a uma tabulação.</p>
                <select
                  className="vsc-setting-select"
                  value={String(prefs.tabSize)}
                  onChange={(e) => onUpdatePrefs({ tabSize: Number(e.target.value) })}
                >
                  <option value="2">2 espaços</option>
                  <option value="4">4 espaços</option>
                </select>
              </div>
            )}

            {show('editor', 'Quebra de Linha Automática', 'Controla como as linhas longas são quebradas.', 'editor.wordWrap') && (
              <div className={`vsc-setting-row ${isModified('wordWrap') ? 'modified' : ''}`}>
                <div className="vsc-setting-head">
                  <span className="vsc-setting-cat">Editor:</span>
                  <strong>Quebra de Linha</strong>
                </div>
                <label className="vsc-setting-check">
                  <input
                    type="checkbox"
                    checked={Boolean(prefs.wordWrap)}
                    onChange={(e) => onUpdatePrefs({ wordWrap: e.target.checked })}
                  />
                  <span>Activar quebra automática de linhas longas no editor.</span>
                </label>
              </div>
            )}

            {show('editor', 'Números de Linha', 'Controla a exibição da numeração de linhas na margem esquerda.', 'editor.lineNumbers') && (
              <div className={`vsc-setting-row ${isModified('showLineNumbers') ? 'modified' : ''}`}>
                <div className="vsc-setting-head">
                  <span className="vsc-setting-cat">Editor:</span>
                  <strong>Números de Linha</strong>
                </div>
                <label className="vsc-setting-check">
                  <input
                    type="checkbox"
                    checked={prefs.showLineNumbers !== false}
                    onChange={(e) => onUpdatePrefs({ showLineNumbers: e.target.checked })}
                  />
                  <span>Mostrar números de linha à esquerda do código.</span>
                </label>
              </div>
            )}

            {show('editor', 'Dicas inline bilíngues', 'Mostra traduções curtas em português junto às palavras-chave da variante activa.', 'editor.inlayHints') && (
              <div className={`vsc-setting-row ${isModified('showInlineHints') ? 'modified' : ''}`}>
                <div className="vsc-setting-head">
                  <span className="vsc-setting-cat">Editor:</span>
                  <strong>Dicas inline bilíngues</strong>
                </div>
                <p className="vsc-setting-desc">Apresenta dicas subtis em português junto às palavras-chave em ficheiros Múkanda.</p>
                <label className="vsc-setting-check">
                  <input
                    type="checkbox"
                    checked={Boolean(prefs.showInlineHints)}
                    onChange={(e) => onUpdatePrefs({ showInlineHints: e.target.checked })}
                  />
                  <span>Activar dicas inline bilíngues no editor.</span>
                </label>
              </div>
            )}

            {show('editor', 'Formatar ao Guardar', 'Formata automaticamente o ficheiro ao guardar.', 'editor.formatOnSave') && (
              <div className={`vsc-setting-row ${isModified('autoFormatOnSave') ? 'modified' : ''}`}>
                <div className="vsc-setting-head">
                  <span className="vsc-setting-cat">Editor:</span>
                  <strong>Formatar ao Guardar</strong>
                </div>
                <label className="vsc-setting-check">
                  <input
                    type="checkbox"
                    checked={prefs.autoFormatOnSave}
                    onChange={(e) => onUpdatePrefs({ autoFormatOnSave: e.target.checked })}
                  />
                  <span>Aplica indentação automática ao guardar ficheiros (Ctrl+S).</span>
                </label>
              </div>
            )}

            {show('editor', 'Guardar Automaticamente', 'Grava alterações no dispositivo automaticamente.', 'files.autoSave') && (
              <div className={`vsc-setting-row ${isModified('autoSave') ? 'modified' : ''}`}>
                <div className="vsc-setting-head">
                  <span className="vsc-setting-cat">Ficheiros:</span>
                  <strong>Auto Save</strong>
                </div>
                <label className="vsc-setting-check">
                  <input
                    type="checkbox"
                    checked={Boolean(prefs.autoSave)}
                    onChange={(e) => onUpdatePrefs({ autoSave: e.target.checked })}
                  />
                  <span>Guarda automaticamente no disco após alterações.</span>
                </label>
              </div>
            )}

            {show('workbench', 'Página de Boas-vindas', 'Controla se o separador Bem-vindo abre ao iniciar sem pasta.', 'workbench.startupEditor') && (
              <div className={`vsc-setting-row ${isModified('showWelcomeOnStartup') ? 'modified' : ''}`}>
                <div className="vsc-setting-head">
                  <span className="vsc-setting-cat">Bancada:</span>
                  <strong>Editor Inicial</strong>
                </div>
                <label className="vsc-setting-check">
                  <input
                    type="checkbox"
                    checked={prefs.showWelcomeOnStartup !== false}
                    onChange={(e) => onUpdatePrefs({ showWelcomeOnStartup: e.target.checked })}
                  />
                  <span>Mostrar página de boas-vindas ao iniciar a aplicação.</span>
                </label>
              </div>
            )}

            {show('workbench', 'Modo de Plataforma', 'Alterna entre ambiente Desktop e modo tátil Android.', 'workbench.platformMode') && (
              <div className={`vsc-setting-row ${isModified('platformMode') ? 'modified' : ''}`}>
                <div className="vsc-setting-head">
                  <span className="vsc-setting-cat">Bancada:</span>
                  <strong>Layout de Plataforma</strong>
                </div>
                <p className="vsc-setting-desc">No modo Automático, adapta-se à largura do ecrã e ao dispositivo.</p>
                <select
                  className="vsc-setting-select"
                  value={prefs.platformMode}
                  onChange={(e) => onUpdatePrefs({ platformMode: e.target.value as IdePreferences['platformMode'] })}
                >
                  <option value="auto">Automático</option>
                  <option value="windows">Desktop (Windows / Linux)</option>
                  <option value="android">Móvel (Android)</option>
                </select>
              </div>
            )}

            {show('execution', 'Abrir Consola ao Executar', 'Abre automaticamente o painel inferior na consola ao premir F5.', 'execution.openConsole') && (
              <div className={`vsc-setting-row ${isModified('autoOpenConsoleOnRun') ? 'modified' : ''}`}>
                <div className="vsc-setting-head">
                  <span className="vsc-setting-cat">Execução:</span>
                  <strong>Abrir Consola ao Executar</strong>
                </div>
                <label className="vsc-setting-check">
                  <input
                    type="checkbox"
                    checked={prefs.autoOpenConsoleOnRun !== false}
                    onChange={(e) => onUpdatePrefs({ autoOpenConsoleOnRun: e.target.checked })}
                  />
                  <span>Mostra o separador Consola automaticamente quando o programa é executado.</span>
                </label>
              </div>
            )}

            {show('execution', 'Focar Problemas em Erro', 'Abre o painel de Problemas quando existem erros de sintaxe ou compatibilidade.', 'execution.focusProblems') && (
              <div className={`vsc-setting-row ${isModified('autoOpenProblemsOnError') ? 'modified' : ''}`}>
                <div className="vsc-setting-head">
                  <span className="vsc-setting-cat">Validação:</span>
                  <strong>Focar Problemas em Erro</strong>
                </div>
                <label className="vsc-setting-check">
                  <input
                    type="checkbox"
                    checked={prefs.autoOpenProblemsOnError !== false}
                    onChange={(e) => onUpdatePrefs({ autoOpenProblemsOnError: e.target.checked })}
                  />
                  <span>Mostra os diagnósticos detalhados caso a execução seja bloqueada.</span>
                </label>
              </div>
            )}

            {show('languages', 'Linguagem de Programação de Destino', 'Define a gramática, validação, execução e exportação.', 'mukanda.targetLanguage') && (
              <div className="vsc-setting-row">
                <div className="vsc-setting-head">
                  <span className="vsc-setting-cat">Múkanda:</span>
                  <strong>Linguagem de Destino</strong>
                </div>
                <p className="vsc-setting-desc">
                  {hasWorkspace
                    ? 'Controla estritamente a sintaxe, os erros e a exportação do espaço de trabalho aberto.'
                    : 'Predefinição utilizada para novos projectos criados.'}
                </p>
                <select
                  className="vsc-setting-select"
                  value={programmingLanguage}
                  onChange={(e) => onChangeProgrammingLanguage(e.target.value as ProgrammingLanguageId)}
                >
                  <option value="python">Python (.py)</option>
                  <option value="csharp">C# (.cs — estrutura .NET)</option>
                  <option value="visualg">VisuAlg (.alg)</option>
                  <option value="portugol">Portugol Studio (.por)</option>
                </select>
              </div>
            )}

            {show('languages', 'Língua Nacional e Variante', 'Define o vocabulário utilizado nas palavras-chave.', 'mukanda.nationalLanguage') && (
              <div className="vsc-setting-row">
                <div className="vsc-setting-head">
                  <span className="vsc-setting-cat">Múkanda:</span>
                  <strong>Língua Nacional e Variante</strong>
                </div>
                <p className="vsc-setting-desc">Actualiza o reconhecimento de palavras-chave, realce e autocompletar.</p>
                <select
                  className="vsc-setting-select"
                  value={`${nationalLanguageId}::${variantId}`}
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
              </div>
            )}

            {show('updates', 'Actualizações da Aplicação', 'Verifica e instala novas versões directamente do GitHub.', 'app.updates') && (
              <div className="vsc-setting-row">
                <div className="vsc-setting-head" style={{ justifyContent: 'space-between', width: '100%' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <span className="vsc-setting-cat">Actualizações:</span>
                    <strong>Versões no GitHub</strong>
                  </span>
                  <span className="pill" style={{ height: 22, fontSize: 11 }}>
                    Versão actual: v{appVersion}
                  </span>
                </div>
                <p className="vsc-setting-desc">
                  Verifique se existe uma nova versão publicada no GitHub sem precisar de abrir o navegador.
                </p>

                <label className="vsc-setting-check" style={{ marginBottom: 4 }}>
                  <input
                    type="checkbox"
                    checked={prefs.autoCheckUpdates !== false}
                    onChange={(e) => onUpdatePrefs({ autoCheckUpdates: e.target.checked })}
                  />
                  <span>Verificar automaticamente novas versões ao iniciar a IDE.</span>
                </label>

                <label className="vsc-setting-check" style={{ marginBottom: 10 }}>
                  <input
                    type="checkbox"
                    checked={Boolean(prefs.autoUpdate)}
                    onChange={(e) => onUpdatePrefs({ autoUpdate: e.target.checked })}
                  />
                  <span>Actualizar automaticamente no Windows quando houver nova versão (sem pedir confirmação).</span>
                </label>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  {onCheckUpdates && (
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      disabled={checkingUpdates}
                      onClick={onCheckUpdates}
                    >
                      <RefreshCw size={12} className={checkingUpdates ? 'spin-icon' : undefined} />
                      {checkingUpdates ? 'A verificar...' : 'Verificar actualizações'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => void openExternalUrl(RELEASES_PAGE_URL)}
                  >
                    <ExternalLink size={12} /> Ver Releases no GitHub
                  </button>
                </div>

                {updateState && (
                  <div
                    className={`notice-banner ${
                      updateState.status === 'update-available'
                        ? 'ok'
                        : updateState.status === 'error'
                          ? 'err'
                          : ''
                    }`}
                    style={{ marginTop: 8 }}
                  >
                    {updateState.status === 'update-available'
                      ? `Nova versão disponível: v${updateState.latestVersion}. Clique em "Verificar actualizações" para abrir o instalador.`
                      : updateState.status === 'up-to-date'
                        ? `Está a utilizar a versão mais recente (v${updateState.currentVersion}).`
                        : `Não foi possível verificar: ${updateState.errorMessage}`}
                  </div>
                )}
              </div>
            )}

            {show('environment', 'Informações do Ambiente', 'Ferramentas detectadas no dispositivo.', 'system.toolchain') && (
              <div className="vsc-setting-row">
                <div className="vsc-setting-head">
                  <span className="vsc-setting-cat">Sistema:</span>
                  <strong>Ferramentas e Armazenamento</strong>
                </div>
                <div className="kv-list" style={{ maxWidth: 420, marginTop: 6 }}>
                  <div className="kv-row">
                    <span>Execução</span>
                    <strong>{hostInfo.isTauri ? `Tauri 2 (${hostInfo.platform})` : hostInfo.serverOnline ? 'Servidor local' : 'Web / Navegador'}</strong>
                  </div>
                  <div className="kv-row">
                    <span>.NET SDK (C#)</span>
                    <strong>{hostInfo.dotnetVersion ? `v${hostInfo.dotnetVersion}` : 'Não detectado'}</strong>
                  </div>
                  <div className="kv-row">
                    <span>Python</span>
                    <strong>{hostInfo.pythonVersion ?? 'Motor Múkanda integrado'}</strong>
                  </div>
                  {hostInfo.workspaceRoot && (
                    <div className="kv-row">
                      <span>Pasta de dados</span>
                      <code style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{hostInfo.workspaceRoot}</code>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
