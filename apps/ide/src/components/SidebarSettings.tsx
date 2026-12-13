import React from 'react';
import { Monitor, Settings, Smartphone } from 'lucide-react';
import { getLanguageProfile } from '@mukanda/core';
import type { ProgrammingLanguageId } from '@mukanda/core';
import type { HostToolchainInfo, IdePreferences } from '../types/ide';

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
        <Settings size={14} color="var(--accent-cyan)" />
      </div>
      <div className="sidebar-content">
        <div className="panel-card">
          <div style={{ fontSize: 12, fontWeight: 600 }}>Aparência e Editor</div>
          <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>Tema visual</label>
          <select
            className="select-control"
            style={{ maxWidth: '100%' }}
            value={prefs.theme}
            onChange={(e) => onUpdatePrefs({ theme: e.target.value as IdePreferences['theme'] })}
          >
            <option value="kisoneku-dark">Kisonéku Escuro (Azul/Ciano)</option>
            <option value="mukanda-oled">Múkanda Noite Profunda</option>
            <option value="luanda-light">Luanda Dia (Claro)</option>
          </select>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
            <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>Tamanho da fonte</label>
            <span style={{ fontSize: 12, fontWeight: 600 }}>{prefs.fontSize}px</span>
          </div>
          <input
            type="range"
            min={11}
            max={24}
            value={prefs.fontSize}
            onChange={(e) => onUpdatePrefs({ fontSize: Number(e.target.value) })}
          />

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>Indentação (espaços)</label>
            <select
              className="select-control"
              value={prefs.tabSize}
              onChange={(e) => onUpdatePrefs({ tabSize: Number(e.target.value) })}
            >
              <option value={2}>2 espaços</option>
              <option value={4}>4 espaços</option>
            </select>
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5 }}>
            <input
              type="checkbox"
              checked={prefs.autoFormatOnSave}
              onChange={(e) => onUpdatePrefs({ autoFormatOnSave: e.target.checked })}
            />
            Formatar código ao guardar
          </label>
        </div>

        <div className="panel-card">
          <div style={{ fontSize: 12, fontWeight: 600 }}>Adaptação de Plataforma</div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            Alterne entre o modo Windows (multi-painéis) e o modo Android (barra de símbolos e toque).
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              className={`btn ${prefs.platformMode === 'auto' ? 'btn-primary' : ''}`}
              style={{ flex: 1 }}
              onClick={() => onUpdatePrefs({ platformMode: 'auto' })}
            >
              Automático
            </button>
            <button
              className={`btn ${prefs.platformMode === 'windows' ? 'btn-primary' : ''}`}
              style={{ flex: 1 }}
              onClick={() => onUpdatePrefs({ platformMode: 'windows' })}
            >
              <Monitor size={12} /> Windows
            </button>
            <button
              className={`btn ${prefs.platformMode === 'android' ? 'btn-primary' : ''}`}
              style={{ flex: 1 }}
              onClick={() => onUpdatePrefs({ platformMode: 'android' })}
            >
              <Smartphone size={12} /> Android
            </button>
          </div>
        </div>

        <div className="panel-card">
          <div style={{ fontSize: 12, fontWeight: 600 }}>Capacidades da Linguagem ({profile.name})</div>
          <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            <div>Tipagem dinâmica: <strong>{profile.capabilities.dynamicTyping ? 'Sim' : 'Não (estática)'}</strong></div>
            <div>Declaração explícita: <strong>{profile.capabilities.requiresExplicitVarDecl ? 'Recomendada' : 'Opcional'}</strong></div>
            <div>Funções e ciclos: <strong>Suportados</strong></div>
            <div>Depuração passo a passo: <strong>Activa (Motor Múkanda)</strong></div>
            <div>Exportação nativa: <strong>{profile.capabilities.nativeExportExtension}</strong></div>
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{profile.runtimeNote}</div>
        </div>

        <div className="panel-card">
          <div style={{ fontSize: 12, fontWeight: 600 }}>Componentes do Sistema</div>
          <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
            <div>
              Armazenamento local:{' '}
              <strong style={{ color: hostInfo.serverOnline ? 'var(--status-ok)' : 'var(--text-muted)' }}>
                {hostInfo.serverOnline ? 'Ligado (nativo/disco)' : 'Modo autónomo (navegador)'}
              </strong>
            </div>
            <div>
              .NET SDK (C#):{' '}
              <strong>{hostInfo.dotnetVersion ? `v${hostInfo.dotnetVersion}` : 'Não detectado'}</strong>
            </div>
            <div>
              Python externo:{' '}
              <strong>{hostInfo.pythonVersion ?? 'Não instalado (execução via Motor Múkanda)'}</strong>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
