import React, { useEffect, useState } from 'react';
import { FilePlus2, FolderPlus, X } from 'lucide-react';
import type { NationalLanguagePack, ProgrammingLanguageId } from '@mukanda/core';
import { SelectMenu } from './ui/Controls';
import { getFileTypeLabel, isMukandaFile } from '../utils/fileTypes';
import { FileTypeIcon } from './FileTypeIcon';

interface NewProjectDialogProps {
  open: boolean;
  defaultProgLang: ProgrammingLanguageId;
  defaultNationalLangId: string;
  defaultVariantId: string;
  packs: NationalLanguagePack[];
  onClose: () => void;
  onCreate: (opts: {
    name: string;
    description: string;
    programmingLanguage: ProgrammingLanguageId;
    nationalLanguageId: string;
    variantId: string;
  }) => void;
}

export const NewProjectDialog: React.FC<NewProjectDialogProps> = ({
  open,
  defaultProgLang,
  defaultNationalLangId,
  defaultVariantId,
  packs,
  onClose,
  onCreate,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [progLang, setProgLang] = useState<ProgrammingLanguageId>(defaultProgLang);
  const [variantKey, setVariantKey] = useState(`${defaultNationalLangId}::${defaultVariantId}`);

  useEffect(() => {
    if (open) {
      setName('');
      setDescription('');
      setProgLang(defaultProgLang);
      setVariantKey(`${defaultNationalLangId}::${defaultVariantId}`);
    }
  }, [open, defaultProgLang, defaultNationalLangId, defaultVariantId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const variantOptions = packs.flatMap((p) =>
    p.variants.map((v) => ({
      value: `${p.id}::${v.id}`,
      label: `${p.name} — ${v.region}`,
      sublabel: v.name,
    }))
  );

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) return;
    const [nationalLanguageId, variantId] = variantKey.split('::');
    onCreate({
      name: clean,
      description: description.trim() || `Projecto ${clean} na Kisonéku IDE`,
      programmingLanguage: progLang,
      nationalLanguageId,
      variantId,
    });
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div role="dialog" aria-modal="true" className="modal-panel" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <FolderPlus size={16} color="var(--accent)" />
            Nova Pasta de Projecto
          </span>
          <button type="button" className="tab-close" onClick={onClose} aria-label="Fechar">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={submit}>
          <div className="modal-body">
            <div className="form-field">
              <label className="form-label">Nome do projecto</label>
              <input
                className="field-input"
                placeholder="ex: CalculadoraKimbundu"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoFocus
                required
              />
            </div>

            <div className="form-field">
              <label className="form-label">Descrição (opcional)</label>
              <input
                className="field-input"
                placeholder="Breve descrição do objectivo do projecto..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label className="form-label">Linguagem de programação alvo</label>
              <SelectMenu<ProgrammingLanguageId>
                value={progLang}
                onChange={setProgLang}
                options={[
                  { value: 'python', label: 'Python', sublabel: 'Tipagem dinâmica' },
                  { value: 'visualg', label: 'VisuAlg', sublabel: 'Algoritmos didácticos' },
                  { value: 'portugol', label: 'Portugol Studio', sublabel: 'Blocos estruturados' },
                  { value: 'csharp', label: 'C#', sublabel: 'Plataforma .NET' },
                ]}
              />
            </div>

            <div className="form-field">
              <label className="form-label">Língua nacional e variante</label>
              <SelectMenu
                value={variantKey}
                onChange={setVariantKey}
                options={variantOptions}
              />
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={!name.trim()}>
              Criar projecto
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface NewFileDialogProps {
  open: boolean;
  existingNames: string[];
  onClose: () => void;
  onCreate: (fileName: string) => void;
}

export const NewFileDialog: React.FC<NewFileDialogProps> = ({
  open,
  existingNames,
  onClose,
  onCreate,
}) => {
  const [name, setName] = useState('');

  useEffect(() => {
    if (open) setName('');
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const normalized = name.trim().replace(/[\\/]+/g, '');
  const alreadyExists = normalized !== '' && existingNames.includes(normalized);
  const isMuk = normalized ? isMukandaFile(normalized) : false;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!normalized || alreadyExists) return;
    onCreate(normalized);
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div role="dialog" aria-modal="true" className="modal-panel" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <FilePlus2 size={16} color="var(--accent)" />
            Novo Ficheiro
          </span>
          <button type="button" className="tab-close" onClick={onClose} aria-label="Fechar">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={submit}>
          <div className="modal-body">
            <div className="form-field">
              <label className="form-label">Nome do ficheiro</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <FileTypeIcon fileName={normalized || 'ficheiro'} size={16} />
                <input
                  className="field-input"
                  style={{ flex: 1 }}
                  placeholder="ex: teste, notas.txt, media.muk"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoFocus
                  required
                />
              </div>
              {normalized && (
                <span style={{ fontSize: 11.5, color: alreadyExists ? 'var(--status-err)' : 'var(--text-muted)' }}>
                  {alreadyExists
                    ? `Já existe um ficheiro chamado "${normalized}" neste projecto.`
                    : isMuk
                      ? `Será criado vazio como "${normalized}" (tipo ${getFileTypeLabel(normalized)}, sem adicionar extensão).`
                      : `Será criado vazio como "${normalized}" (tipo ${getFileTypeLabel(normalized)}).`}
                </span>
              )}
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={!normalized || alreadyExists}>
              Criar ficheiro
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
