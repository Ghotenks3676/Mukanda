import React from 'react';
import {
  Code2,
  Cpu,
  Download,
  Keyboard,
  Monitor,
  Palette,
  RefreshCw,
  RotateCcw,
  Settings,
  Smartphone,
  Terminal,
} from 'lucide-react';
import { getLanguageProfile } from '@mukanda/core';
import type { NationalLanguagePack, ProgrammingLanguageId } from '@mukanda/core';
import type { HostToolchainInfo, IdePreferences } from '../types/ide';
import { SelectMenu, ToggleSwitch } from './ui/Controls';

interface Props {
  prefs: IdePreferences;
  programmingLanguage: ProgrammingLanguageId;
  hostInfo: HostToolchainInfo;
  packs?: NationalLanguagePack[];
  activePackId?: string;
  activeVariantId?: string;
  projectName?: string;
  onUpdatePrefs: (patch: Partial<IdePreferences>) => void;
  onChangeProgrammingLanguage?: (lang: ProgrammingLanguageId) => void;
  onSelectPackVariant?: (packId: string, variantId: string) => void;
  onConvertActiveFile?: () => void;
  onExportProjectBackup?: () => void;
  onResetPrefs?: () => void;
}

const SHORTCUTS: { keys: string; desc: string }[] = [
  { keys: 'F5', desc: 'Executar / Continuar' },
  { keys: 'F10', desc: 'Passo seguinte (Debug)' },
  { keys: 'F11', desc: 'Entrar na função' },
  { keys: 'Ctrl+S', desc: 'Guardar ficheiro' },
  { keys: 'Ctrl+K', desc: 'Abrir ficheiro rápido' },
  { keys: 'Ctrl+B', desc: 'Mostrar/ocultar barra lateral' },
  { keys: 'Ctrl+J', desc: 'Mostrar/ocultar consola' },
  { keys: 'Shift+Alt+F', desc: 'Formatar código' },
];

export const SidebarSettings: React.FC<Props> = ({
  prefs,
  programmingLanguage,
  hostInfo,
  packs,
  activePackId,
  activeVariantId,
  projectName,
  onUpdatePrefs,
  onChangeProgrammingLanguage,
  onSelectPackVariant,
  onConvertActiveFile,
  onExportProjectBackup,
  onResetPrefs,
}) => {
  const profile = getLanguageProfile(programmingLanguage);

  return (
    <>
      <div className="sidebar-header">
        <span>Configurações</span>
        <Settings size={14} color="var(--accent)" />
      </div>

      <div className="sidebar-content">
        {/* 1. Active Project Profile */}
        <div className="sb-card">
          <div className="sb-card-header">
            <span className="sb-card-title">
              <Code2 size={13} color="var(--accent)" />
              Perfil do Projecto
            </span>
            {projectName && <span className="pill">{projectName}</span>}
          </div>

          {onChangeProgrammingLanguage && (
            <div className="form-field">
              <label className="form-label">Linguagem de destino</label>
              <SelectMenu<ProgrammingLanguageId>
                value={programmingLanguage}
                onChange={onChangeProgrammingLanguage}
                ariaLabel="Linguagem de destino"
                options={[
                  { value: 'python', label: 'Python (.py)' },
                  { value: 'csharp', label: 'C# (.cs · sintaxe .NET)' },
                  { value: 'visualg', label: 'VisuAlg (.alg)' },
                  { value: 'portugol', label: 'Portugol Studio (.por)' },
                ]}
              />
            </div>
          )}

          {packs && activePackId && activeVariantId && onSelectPackVariant && (
            <div className="form-field">
              <label className="form-label">Língua nacional e variante</label>
              <SelectMenu
                value={`${activePackId}::${activeVariantId}`}
                onChange={(val) => {
                  const [pId, vId] = val.split('::');
                  onSelectPackVariant(pId, vId);
                }}
                ariaLabel="Língua nacional e variante"
                options={packs.flatMap((p) =>
                  p.variants.map((v) => ({
                    value: `${p.id}::${v.id}`,
                    label: `${p.name} — ${v.region}`,
                    sublabel: v.name,
                  }))
                )}
              />
            </div>
          )}

          <div className="sb-muted">
            Exportação: <code>{profile.capabilities.nativeExportExtension}</code> · Tipagem:{' '}
            <strong>{profile.capabilities.dynamicTyping ? 'dinâmica' : 'estática'}</strong>
          </div>

          {onConvertActiveFile && (
            <button className="btn btn-sm" onClick={onConvertActiveFile}>
              <RefreshCw size={12} /> Converter ficheiro para {profile.name}
            </button>
          )}
        </div>

        {/* 2. Editor Settings */}
        <div className="sb-card">
          <div className="sb-card-title">
            <Terminal size={13} color="var(--accent)" />
            Editor de Código
          </div>

          <div className="form-field">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label className="form-label">Tamanho da fonte</label>
              <span style={{ fontSize: 11.5, fontWeight: 700, fontFamily: 'var(--font-mono)', color: 'var(--accent)' }}>
                {prefs.fontSize}px
              </span>
            </div>
            <input
              className="k-range"
              type="range"
              min={11}
              max={24}
              value={prefs.fontSize}
              onChange={(e) => onUpdatePrefs({ fontSize: Number(e.target.value) })}
            />
          </div>

          <div className="form-field">
            <label className="form-label">Indentação</label>
            <div className="subtab-strip">
              <button
                type="button"
                className={`subtab-btn ${prefs.tabSize === 2 ? 'active' : ''}`}
                onClick={() => onUpdatePrefs({ tabSize: 2 })}
              >
                2 espaços
              </button>
              <button
                type="button"
                className={`subtab-btn ${prefs.tabSize === 4 ? 'active' : ''}`}
                onClick={() => onUpdatePrefs({ tabSize: 4 })}
              >
                4 espaços
              </button>
            </div>
          </div>

          <ToggleSwitch
            checked={prefs.showLineNumbers !== false}
            onChange={(val) => onUpdatePrefs({ showLineNumbers: val })}
            label="Mostrar números de linha"
          />
          <ToggleSwitch
            checked={Boolean(prefs.wordWrap)}
            onChange={(val) => onUpdatePrefs({ wordWrap: val })}
            label="Quebra automática de linha"
          />
          <ToggleSwitch
            checked={prefs.autoFormatOnSave}
            onChange={(val) => onUpdatePrefs({ autoFormatOnSave: val })}
            label="Formatar ao guardar (Ctrl+S)"
          />
          <ToggleSwitch
            checked={prefs.showInlineHints}
            onChange={(val) => onUpdatePrefs({ showInlineHints: val })}
            label="Dicas rápidas de sintaxe"
          />
        </div>

        {/* 3. Execution & Validation */}
        <div className="sb-card">
          <div className="sb-card-title">
            <Cpu size={13} color="var(--accent)" />
            Execução e Validação
          </div>
          <ToggleSwitch
            checked={prefs.autoOpenConsoleOnRun !== false}
            onChange={(val) => onUpdatePrefs({ autoOpenConsoleOnRun: val })}
            label="Abrir consola ao executar"
          />
          <ToggleSwitch
            checked={prefs.autoOpenProblemsOnError !== false}
            onChange={(val) => onUpdatePrefs({ autoOpenProblemsOnError: val })}
            label="Focar Problemas se houver erro"
          />
          <div className="sb-muted">
            A validação estrita bloqueia a execução sempre que o código mistura sintaxes de linguagens diferentes.
          </div>
        </div>

        {/* 4. Appearance & Platform */}
        <div className="sb-card">
          <div className="sb-card-title">
            <Palette size={13} color="var(--accent)" />
            Aparência e Plataforma
          </div>

          <div className="sb-theme-grid">
            {([
              { id: 'kisoneku-dark', label: 'Escuro', bg: 'linear-gradient(135deg, #171a20 55%, #4c8dff)' },
              { id: 'mukanda-oled', label: 'OLED', bg: 'linear-gradient(135deg, #090a0d 55%, #5c98ff)' },
              { id: 'luanda-light', label: 'Claro', bg: 'linear-gradient(135deg, #ffffff 55%, #2563eb)' },
            ] as const).map((t) => (
              <button
                key={t.id}
                type="button"
                className={`sb-theme-card ${prefs.theme === t.id ? 'active' : ''}`}
                onClick={() => onUpdatePrefs({ theme: t.id })}
              >
                <span className="sb-theme-swatch" style={{ background: t.bg }} />
                <span>{t.label}</span>
              </button>
            ))}
          </div>

          <div className="subtab-strip">
            <button
              type="button"
              className={`subtab-btn ${prefs.platformMode === 'auto' ? 'active' : ''}`}
              onClick={() => onUpdatePrefs({ platformMode: 'auto' })}
            >
              Auto
            </button>
            <button
              type="button"
              className={`subtab-btn ${prefs.platformMode === 'windows' ? 'active' : ''}`}
              style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}
              onClick={() => onUpdatePrefs({ platformMode: 'windows' })}
            >
              <Monitor size={11} /> Desktop
            </button>
            <button
              type="button"
              className={`subtab-btn ${prefs.platformMode === 'android' ? 'active' : ''}`}
              style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}
              onClick={() => onUpdatePrefs({ platformMode: 'android' })}
            >
              <Smartphone size={11} /> Android
            </button>
          </div>
        </div>

        {/* 5. Workspace Actions */}
        {(onExportProjectBackup || onResetPrefs) && (
          <div className="sb-card">
            <div className="sb-card-title">Backup e Preferências</div>
            <div style={{ display: 'flex', gap: 6 }}>
              {onExportProjectBackup && (
                <button className="btn btn-sm" style={{ flex: 1 }} onClick={onExportProjectBackup}>
                  <Download size={12} /> Exportar .mukproj
                </button>
              )}
              {onResetPrefs && (
                <button className="btn btn-sm" style={{ flex: 1 }} onClick={onResetPrefs}>
                  <RotateCcw size={12} /> Repor padrões
                </button>
              )}
            </div>
          </div>
        )}

        {/* 6. Keyboard Shortcuts */}
        <div className="sb-card">
          <div className="sb-card-title">
            <Keyboard size={13} color="var(--accent)" />
            Atalhos Essenciais
          </div>
          <div className="sb-stack" style={{ gap: 4 }}>
            {SHORTCUTS.map((s) => (
              <div
                key={s.keys}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  fontSize: 11,
                  color: 'var(--text-secondary)',
                }}
              >
                <span>{s.desc}</span>
                <span className="sb-kbd">{s.keys}</span>
              </div>
            ))}
          </div>
        </div>

        {/* 7. Compact Toolchain Status */}
        <div className="sb-card" style={{ gap: 5 }}>
          <div className="sb-section-label" style={{ padding: 0 }}>Ambiente</div>
          <div className="kv-list">
            <div className="kv-row" style={{ fontSize: 11 }}>
              <span>Modo</span>
              <strong style={{ color: hostInfo.serverOnline ? 'var(--status-ok)' : 'var(--text-muted)' }}>
                {hostInfo.serverOnline ? 'Nativo / Disco' : 'Autónomo'}
              </strong>
            </div>
            <div className="kv-row" style={{ fontSize: 11 }}>
              <span>.NET SDK (C#)</span>
              <strong>{hostInfo.dotnetVersion ? `v${hostInfo.dotnetVersion}` : 'Não instalado'}</strong>
            </div>
            <div className="kv-row" style={{ fontSize: 11 }}>
              <span>Python</span>
              <strong>{hostInfo.pythonVersion ?? 'Motor Múkanda'}</strong>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
