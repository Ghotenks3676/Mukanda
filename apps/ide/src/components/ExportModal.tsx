import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, Copy, Download, FileOutput, Hammer, X } from 'lucide-react';
import { exportToLanguage, parseSource } from '@mukanda/core';
import type { NationalLanguageVariant, ProgrammingLanguageId } from '@mukanda/core';
import {
  downloadTextFile,
  saveExportedFileNative,
  verifyCSharpNative,
} from '../services/workspaceStorage';
import type { HostToolchainInfo } from '../types/ide';
import { SelectMenu } from './ui/Controls';

interface Props {
  open: boolean;
  sourceCode: string;
  sourceFileName: string;
  sourceLanguage?: ProgrammingLanguageId;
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
  sourceLanguage,
  defaultTarget,
  variant,
  dependencies,
  hostInfo,
  onClose,
}) => {
  const [target, setTarget] = useState<ProgrammingLanguageId>(defaultTarget);
  const [copied, setCopied] = useState(false);
  const [saveNotice, setSaveNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [dotnetCheck, setDotnetCheck] = useState<{
    loading: boolean;
    message: string | null;
    ok: boolean | null;
  }>({
    loading: false,
    message: null,
    ok: null,
  });

  useEffect(() => {
    if (open) {
      setTarget(defaultTarget);
      setSaveNotice(null);
      setDotnetCheck({ loading: false, message: null, ok: null });
    }
  }, [open, defaultTarget]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const exportPreview = useMemo(() => {
    const parseLang = sourceLanguage ?? defaultTarget;
    const { ast, diagnostics } = parseSource(sourceCode, variant, parseLang, dependencies);
    const result = exportToLanguage(ast, target, sourceFileName);
    const errors = diagnostics.filter((d) => d.severity === 'error');
    return { result, errors };
  }, [sourceCode, variant, sourceLanguage, defaultTarget, target, dependencies, sourceFileName]);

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
        setSaveNotice({
          ok: true,
          message: `Ficheiro guardado em disco: ${saved.savedPath}`,
        });
        return;
      }
      setSaveNotice({
        ok: false,
        message: 'Não foi possível guardar no disco. A iniciar transferência pelo navegador...',
      });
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
      <div role="dialog" aria-modal="true" className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <FileOutput size={16} color="var(--accent)" />
            Exportar Programa (Pré-visualização)
          </span>
          <button className="tab-close" onClick={onClose} aria-label="Fechar">
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 260 }}>
              <span style={{ fontSize: 12, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>Destino:</span>
              <SelectMenu<ProgrammingLanguageId>
                value={target}
                onChange={(val) => {
                  setTarget(val);
                  setDotnetCheck({ loading: false, message: null, ok: null });
                }}
                ariaLabel="Linguagem de destino"
                options={[
                  { value: 'python', label: 'Python (.py)' },
                  { value: 'csharp', label: 'C# (.cs)' },
                  { value: 'visualg', label: 'VisuAlg (.alg)' },
                  { value: 'portugol', label: 'Portugol Studio (.por)' },
                ]}
              />
            </div>
            <span className="pill">
              Original preservado: <strong>{sourceFileName}</strong>
            </span>
          </div>

          {exportPreview.errors.length > 0 && (
            <div className="notice-banner err">
              Existem {exportPreview.errors.length} erro(s) de sintaxe no ficheiro original. A exportação pode ficar incompleta.
            </div>
          )}

          {exportPreview.result.warnings.length > 0 && (
            <div className="notice-banner warn">
              {exportPreview.result.warnings.map((w, i) => (
                <div key={i} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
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

          {saveNotice && (
            <div className={`notice-banner ${saveNotice.ok ? 'ok' : 'warn'}`}>
              {saveNotice.message}
            </div>
          )}

          {dotnetCheck.message && (
            <div className={`notice-banner ${dotnetCheck.ok === true ? 'ok' : dotnetCheck.ok === false ? 'err' : ''}`}>
              {dotnetCheck.message}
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
