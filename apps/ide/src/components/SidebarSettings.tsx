import React from 'react';
import { Monitor, Settings, Smartphone } from 'lucide-react';
import { getLanguageProfile } from '@mukanda/core';
import type { ProgrammingLanguageId } from '@mukanda/core';
import type { HostToolchainInfo, IdePreferences } from '../types/ide';
import { SelectMenu, ToggleSwitch } from './ui/Controls';

interface Props {
  prefs: IdePreferences;
  programmingLanguage: ProgrammingLanguageId;
  hostInfo: HostToolchainInfo;
  onUpdatePrefs: (patch: Partial<IdePreferences>) => void;
}

export const SidebarSettings: React.FC<Props> = ({
  prefs,
  programmingLanguage,
  hostInfo,
  onUpdatePrefs,
}) => {
  const profile = getLanguageProfile(programmingLanguage);

  return (
    <>
      <div className="sidebar-header">
        <span>Configurações da IDE</span>
        <Settings size={14} color="var(--accent)" />
      </div>
      <div className="sidebar-content">
        <div className="clean-item">
          <div style={{ fontSize: 12, fontWeight: 600 }}>Aparência e Editor</div>

          <div className="form-field">
            <label className="form-label">Tema visual</label>
            <SelectMenu<IdePreferences['theme']>
              value={prefs.theme}
              onChange={(val) => onUpdatePrefs({ theme: val })}
              ariaLabel="Tema visual"
              options={[
                { value: 'kisoneku-dark', label: 'Escuro Neutro (Padrão)' },
                { value: 'mukanda-oled', label: 'Noite Profunda' },
                { value: 'luanda-light', label: 'Claro Papel' },
              ]}
            />
          </div>

          <div className="form-field">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label className="form-label">Tamanho da fonte</label>
              <span style={{ fontSize: 12, fontWeight: 600, fontFamily: 'var(--font-mono)' }}>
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
            <SelectMenu<'2' | '4'>
              value={String(prefs.tabSize) as '2' | '4'}
              onChange={(v) => onUpdatePrefs({ tabSize: Number(v) })}
              ariaLabel="Tamanho da indentação"
              options={[
                { value: '2', label: '2 espaços' },
                { value: '4', label: '4 espaços' },
              ]}
            />
          </div>

          <ToggleSwitch
            checked={prefs.autoFormatOnSave}
            onChange={(val) => onUpdatePrefs({ autoFormatOnSave: val })}
            label="Formatar código ao guardar"
            description="Aplica indentação automática ao premir Ctrl+S"
          />
        </div>

        <div className="clean-item">
          <div style={{ fontSize: 12, fontWeight: 600 }}>Adaptação de Plataforma</div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
            Alterne entre o ambiente desktop (Windows) e o ambiente tátil (Android).
          </div>
          <div className="subtab-strip">
            <button
              className={`subtab-btn ${prefs.platformMode === 'auto' ? 'active' : ''}`}
              onClick={() => onUpdatePrefs({ platformMode: 'auto' })}
            >
              Automático
            </button>
            <button
              className={`subtab-btn ${prefs.platformMode === 'windows' ? 'active' : ''}`}
              style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}
              onClick={() => onUpdatePrefs({ platformMode: 'windows' })}
            >
              <Monitor size={12} /> Windows
            </button>
            <button
              className={`subtab-btn ${prefs.platformMode === 'android' ? 'active' : ''}`}
              style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}
              onClick={() => onUpdatePrefs({ platformMode: 'android' })}
            >
              <Smartphone size={12} /> Android
            </button>
          </div>
        </div>

        <div className="clean-item">
          <div style={{ fontSize: 12, fontWeight: 600 }}>Capacidades ({profile.name})</div>
          <div className="kv-list">
            <div className="kv-row">
              <span>Tipagem dinâmica</span>
              <strong>{profile.capabilities.dynamicTyping ? 'Sim' : 'Não (estática)'}</strong>
            </div>
            <div className="kv-row">
              <span>Declaração explícita</span>
              <strong>{profile.capabilities.requiresExplicitVarDecl ? 'Recomendada' : 'Opcional'}</strong>
            </div>
            <div className="kv-row">
              <span>Depuração passo a passo</span>
              <strong>Activa (Motor Múkanda)</strong>
            </div>
            <div className="kv-row">
              <span>Exportação nativa</span>
              <strong>{profile.capabilities.nativeExportExtension}</strong>
            </div>
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{profile.runtimeNote}</div>
        </div>

        <div className="clean-item">
          <div style={{ fontSize: 12, fontWeight: 600 }}>Componentes do Sistema</div>
          <div className="kv-list">
            <div className="kv-row">
              <span>Armazenamento</span>
              <strong style={{ color: hostInfo.serverOnline ? 'var(--status-ok)' : 'var(--text-muted)' }}>
                {hostInfo.serverOnline ? 'Ligado (nativo/disco)' : 'Modo autónomo'}
              </strong>
            </div>
            <div className="kv-row">
              <span>.NET SDK (C#)</span>
              <strong>{hostInfo.dotnetVersion ? `v${hostInfo.dotnetVersion}` : 'Não detectado'}</strong>
            </div>
            <div className="kv-row">
              <span>Python externo</span>
              <strong>{hostInfo.pythonVersion ?? 'Motor Múkanda integrado'}</strong>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
