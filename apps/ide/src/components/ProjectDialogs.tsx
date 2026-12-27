import React, { useEffect, useState } from 'react';
import { ChevronDown, FilePlus2, FolderPlus, SlidersHorizontal, X } from 'lucide-react';
import type { NationalLanguagePack, ProgrammingLanguageId } from '@mukanda/core';
import { getLanguageProfile } from '@mukanda/core';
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
  const [progLang, setProgLang] = useState<ProgrammingLanguageId>(defaultProgLang);
  const [variantKey, setVariantKey] = useState(`${defaultNationalLangId}::${defaultVariantId}`);
  const [showProfile, setShowProfile] = useState(false);

  useEffect(() => {
    if (open) {
      setName('');
      setProgLang(defaultProgLang);
      setVariantKey(`${defaultNationalLangId}::${defaultVariantId}`);
      setShowProfile(false);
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

  const [currPackId] = variantKey.split('::');
  const currPack = packs.find((p) => p.id === currPackId) ?? packs[0];
  const currLangName = getLanguageProfile(progLang).name;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) return;
    const [nationalLanguageId, variantId] = variantKey.split('::');
    onCreate({
      name: clean,
      description: '',
      programmingLanguage: progLang,
      nationalLanguageId,
      variantId,
    });
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        className="modal-panel compact-prompt"
        style={{ maxWidth: 380 }}
        onClick={(e) => e.stopPropagation()}
      >
        <form onSubmit={submit} className="compact-prompt-form">
          <div className="compact-prompt-head">
            <span className="compact-prompt-title">
              <span className="compact-prompt-icon">
                <FolderPlus size={15} />
              </span>
              Nova Pasta
            </span>
            <button type="button" className="tab-close" onClick={onClose} aria-label="Fechar">
              <X size={15} />
            </button>
          </div>

          <div className="compact-prompt-body">
            <input
              className="field-input compact-prompt-input"
              placeholder="Nome da pasta (ex: meu-projecto)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
              required
            />

            <div className="compact-prompt-meta">
              <button
                type="button"
                className={`compact-profile-toggle ${showProfile ? 'open' : ''}`}
                onClick={() => setShowProfile((v) => !v)}
              >
                <SlidersHorizontal size={11} />
                <span>
                  {currLangName} · {currPack?.name ?? 'Kimbundu'}
                </span>
                <ChevronDown size={11} className={showProfile ? 'rot-180' : ''} />
              </button>
            </div>

            {showProfile && (
              <div className="compact-profile-drawer">
                <div className="form-field">
                  <label className="form-label">Linguagem alvo</label>
                  <SelectMenu<ProgrammingLanguageId>
                    compact
                    value={progLang}
                    onChange={setProgLang}
                    options={[
                      { value: 'python', label: 'Python' },
                      { value: 'visualg', label: 'VisuAlg' },
                      { value: 'portugol', label: 'Portugol Studio' },
                      { value: 'csharp', label: 'C#' },
                    ]}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Língua nacional</label>
                  <SelectMenu
                    compact
                    value={variantKey}
                    onChange={setVariantKey}
                    options={variantOptions}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="compact-prompt-foot">
            <button type="button" className="btn btn-sm btn-ghost" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-sm btn-primary" disabled={!name.trim()}>
              Criar pasta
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
      <div
        role="dialog"
        aria-modal="true"
        className="modal-panel compact-prompt"
        style={{ maxWidth: 370 }}
        onClick={(e) => e.stopPropagation()}
      >
        <form onSubmit={submit} className="compact-prompt-form">
          <div className="compact-prompt-head">
            <span className="compact-prompt-title">
              <span className="compact-prompt-icon">
                <FilePlus2 size={15} />
              </span>
              Novo Ficheiro
            </span>
            <button type="button" className="tab-close" onClick={onClose} aria-label="Fechar">
              <X size={15} />
            </button>
          </div>

          <div className="compact-prompt-body">
            <div className="compact-input-row">
              <FileTypeIcon fileName={normalized || 'ficheiro'} size={15} />
              <input
                className="field-input compact-prompt-input"
                style={{ flex: 1 }}
                placeholder="ex: teste, notas.txt, app.muk"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoFocus
                required
              />
            </div>
            {normalized && (
              <span
                className="compact-prompt-hint"
                style={{ color: alreadyExists ? 'var(--status-err)' : 'var(--text-muted)' }}
              >
                {alreadyExists
                  ? `Já existe "${normalized}" nesta pasta.`
                  : isMuk
                    ? `${normalized} · ${getFileTypeLabel(normalized)} (criado vazio)`
                    : `${normalized} · ${getFileTypeLabel(normalized)}`}
              </span>
            )}
          </div>

          <div className="compact-prompt-foot">
            <button type="button" className="btn btn-sm btn-ghost" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-sm btn-primary" disabled={!normalized || alreadyExists}>
              Criar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
