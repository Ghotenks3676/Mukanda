import React from 'react';
import {
  ArrowUpCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  RELEASES_PAGE_URL,
  formatBytes,
  openExternalUrl,
  type UpdateCheckResult,
} from '../services/updater';

interface Props {
  open: boolean;
  update: UpdateCheckResult | null;
  checking: boolean;
  installing: boolean;
  installMessage: string | null;
  installError: string | null;
  autoCheckUpdates: boolean;
  autoUpdate: boolean;
  onToggleAutoCheck: (val: boolean) => void;
  onToggleAutoUpdate: (val: boolean) => void;
  onCheckAgain: () => void;
  onInstallNow: () => void;
  onClose: () => void;
}

export const UpdateModal: React.FC<Props> = ({
  open,
  update,
  checking,
  installing,
  installMessage,
  installError,
  autoCheckUpdates,
  autoUpdate,
  onToggleAutoCheck,
  onToggleAutoUpdate,
  onCheckAgain,
  onInstallNow,
  onClose,
}) => {
  if (!open) return null;

  const hasUpdate = update?.status === 'update-available';
  const isUpToDate = update?.status === 'up-to-date';
  const isError = update?.status === 'error';

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        className="modal-panel"
        style={{ maxWidth: 480 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {hasUpdate ? (
              <ArrowUpCircle size={17} color="var(--accent)" />
            ) : (
              <CheckCircle2 size={17} color={isError ? 'var(--status-err)' : 'var(--status-ok)'} />
            )}
            <span>Actualizações da Kisonéku IDE</span>
          </span>
          <button type="button" className="tab-close" onClick={onClose} aria-label="Fechar">
            <X size={16} />
          </button>
        </div>

        <div className="modal-body" style={{ gap: 12 }}>
          {checking ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--text-secondary)', fontSize: 13 }}>
              <Loader2 size={16} className="spin-icon" />
              A verificar novas versões no GitHub...
            </div>
          ) : hasUpdate && update ? (
            <>
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: 12,
                  background: 'var(--accent-soft)',
                  border: '1px solid rgba(59, 130, 246, 0.28)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                }}
              >
                <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)' }}>
                  Nova versão disponível: v{update.latestVersion}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  Versão actual: <strong>v{update.currentVersion}</strong>
                  {update.asset && (
                    <>
                      {' '}· Instalador: <code>{update.asset.name}</code> ({formatBytes(update.asset.size)})
                    </>
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)' }}>
                  Novidades desta versão
                </div>
                <pre
                  style={{
                    margin: 0,
                    whiteSpace: 'pre-wrap',
                    fontFamily: 'var(--font-ui)',
                    fontSize: 12.5,
                    lineHeight: 1.55,
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: 'var(--bg-surface-muted)',
                    border: '1px solid var(--border-hairline)',
                    color: 'var(--text-secondary)',
                    maxHeight: 180,
                    overflowY: 'auto',
                  }}
                >
                  {update.releaseNotes}
                </pre>
              </div>
            </>
          ) : isUpToDate && update ? (
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
              A sua Kisonéku IDE já está actualizada na versão mais recente (<strong>v{update.currentVersion}</strong>).
            </div>
          ) : isError && update ? (
            <div className="notice-banner err">
              Não foi possível verificar actualizações agora: {update.errorMessage}
            </div>
          ) : null}

          {installMessage && (
            <div className="notice-banner ok">{installMessage}</div>
          )}
          {installError && (
            <div className="notice-banner err">{installError}</div>
          )}

          <div
            style={{
              borderTop: '1px solid var(--border-hairline)',
              paddingTop: 10,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <label className="vsc-setting-check">
              <input
                type="checkbox"
                checked={autoCheckUpdates}
                onChange={(e) => onToggleAutoCheck(e.target.checked)}
              />
              <span>Verificar novas versões automaticamente ao abrir a IDE.</span>
            </label>
            <label className="vsc-setting-check">
              <input
                type="checkbox"
                checked={autoUpdate}
                onChange={(e) => onToggleAutoUpdate(e.target.checked)}
              />
              <span>Descarregar e instalar actualizações automaticamente no Windows (sem perguntar).</span>
            </label>
          </div>
        </div>

        <div className="modal-footer" style={{ flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => void openExternalUrl(update?.htmlUrl || RELEASES_PAGE_URL)}
          >
            <ExternalLink size={13} /> Abrir no GitHub
          </button>
          <button
            type="button"
            className="btn"
            disabled={checking || installing}
            onClick={onCheckAgain}
          >
            <RefreshCw size={13} /> Verificar
          </button>
          {hasUpdate ? (
            <>
              <button type="button" className="btn" onClick={onClose}>
                Mais tarde
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={installing || !update?.asset}
                onClick={onInstallNow}
              >
                {installing ? <Loader2 size={13} className="spin-icon" /> : <Download size={13} />}
                {installing ? 'A transferir...' : 'Actualizar agora'}
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-primary" onClick={onClose}>
              Fechar
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
