import React, { useMemo, useState } from 'react';
import { AlertTriangle, Check, Copy, Download, FileOutput, Hammer, X } from 'lucide-react';
import { exportToLanguage, parseSource } from '@mukanda/core';
import type { NationalLanguageVariant, ProgrammingLanguageId } from '@mukanda/core';
import {
  downloadTextFile,
  saveExportedFileNative,
  verifyCSharpNative,
} from '../services/workspaceStorage';
import type { HostToolchainInfo } from '../types/ide';

interface Props {
  open: boolean;
  sourceCode: string;
  sourceFileName: string;
  defaultTarget: ProgrammingLanguageId;
  variant: NationalLanguageVariant;
  dependencies: string[];
  hostInfo: HostToolchainInfo;
  onClose: () => void;
}

export const ExportModal: React.FC<Props> = ({
  open,
  sourceCode,
  sourceFileName,
  defaultTarget,
  variant,
  dependencies,
  hostInfo,
  onClose,
}) => {
  const [target, setTarget] = useState<ProgrammingLanguageId>(defaultTarget);
  const [copied, setCopied] = useState(false);
  const [dotnetCheck, setDotnetCheck] = useState<{
    loading: boolean;
    message: string | null;
    ok: boolean | null;
  }>({
    loading: false,
    message: null,
    ok: null,
  });

  const exportPreview = useMemo(() => {
    const { ast, diagnostics } = parseSource(sourceCode, variant, target, dependencies);
    const result = exportToLanguage(ast, target, sourceFileName);
    const errors = diagnostics.filter((d) => d.severity === 'error');
    return { result, errors };
  }, [sourceCode, variant, target, dependencies, sourceFileName]);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(exportPreview.result.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard blocked
    }
  };

  const handleSaveExport = async () => {
    if (hostInfo.serverOnline) {
      const saved = await saveExportedFileNative(
        exportPreview.result.suggestedFileName,
        exportPreview.result.code
      );
      if (saved.ok && saved.savedPath) {
        setDotnetCheck({
          loading: false,
          ok: true,
          message: `Ficheiro guardado em disco: ${saved.savedPath}`,
        });
        return;
      }
    }
    downloadTextFile(exportPreview.result.suggestedFileName, exportPreview.result.code);
  };

  const handleVerifyCSharp = async () => {
    setDotnetCheck({ loading: true, message: 'A compilar código C# exportado com .NET...', ok: null });
    const res = await verifyCSharpNative(exportPreview.result.code);
    setDotnetCheck({
      loading: false,
      ok: res.ok,
      message: res.message,
    });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <FileOutput size={16} color="var(--accent-cyan)" />
            Exportar Programa (Pré-visualização)
          </span>
          <button className="tab-close" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Linguagem de destino:</span>
              <select
                className="select-control"
                style={{ width: 190 }}
                value={target}
                onChange={(e) => {
                  setTarget(e.target.value as ProgrammingLanguageId);
                  setDotnetCheck({ loading: false, message: null, ok: null });
                }}
              >
                <option value="python">Python (.py)</option>
                <option value="csharp">C# (.cs)</option>
                <option value="visualg">VisuAlg (.alg)</option>
                <option value="portugol">Portugol Studio (.por)</option>
              </select>
            </div>
            <span className="pill">
              Original preservado: <strong>{sourceFileName}</strong>
            </span>
          </div>

          {exportPreview.errors.length > 0 && (
            <div className="panel-card" style={{ borderColor: 'var(--status-err)' }}>
              <div style={{ fontSize: 12, color: 'var(--status-err)', fontWeight: 600 }}>
                Existem {exportPreview.errors.length} erro(s) de sintaxe no ficheiro original. A exportação pode ficar incompleta.
              </div>
            </div>
          )}

          {exportPreview.result.warnings.length > 0 && (
            <div className="panel-card" style={{ borderColor: 'var(--status-warn)' }}>
              {exportPreview.result.warnings.map((w, i) => (
                <div key={i} style={{ fontSize: 11.5, color: 'var(--status-warn)', display: 'flex', gap: 6, alignItems: 'center' }}>
                  <AlertTriangle size={13} /> {w}
                </div>
              ))}
            </div>
          )}

          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
            Ficheiro de saída sugerido: <code>{exportPreview.result.suggestedFileName}</code>
          </div>

          <pre className="code-preview" style={{ maxHeight: 340 }}>
            {exportPreview.result.code}
          </pre>

          {dotnetCheck.message && (
            <div
              className="panel-card"
              style={{
                borderColor:
                  dotnetCheck.ok === true
                    ? 'var(--status-ok)'
                    : dotnetCheck.ok === false
                      ? 'var(--status-err)'
                      : 'var(--border-subtle)',
              }}
            >
              <div style={{ fontSize: 12 }}>{dotnetCheck.message}</div>
            </div>
          )}
        </div>

        <div className="modal-footer">
          {target === 'csharp' && hostInfo.serverOnline && hostInfo.dotnetVersion && (
            <button
              className="btn"
              disabled={dotnetCheck.loading}
              onClick={handleVerifyCSharp}
            >
              <Hammer size={13} /> Validar com .NET {hostInfo.dotnetVersion}
            </button>
          )}
          <button className="btn" onClick={handleCopy}>
            {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? 'Copiado' : 'Copiar código'}
          </button>
          <button
            className="btn"
            onClick={() => downloadTextFile(exportPreview.result.suggestedFileName, exportPreview.result.code)}
          >
            <Download size={13} /> Descarregar {exportPreview.result.suggestedFileName}
          </button>
          {hostInfo.serverOnline && (
            <button className="btn btn-primary" onClick={handleSaveExport}>
              Guardar em exports/
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
