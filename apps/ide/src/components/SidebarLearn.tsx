import React, { useState } from 'react';
import {
  AlertCircle,
  Award,
  BookOpen,
  CheckCircle2,
  Code2,
  GraduationCap,
  Play,
} from 'lucide-react';
import {
  CODE_EXAMPLES,
  ERROR_GUIDE,
  MukandaVM,
  PROGRAMMING_DICTIONARY,
  TUTORIALS,
  EXERCISES,
  parseSource,
} from '@mukanda/core';
import type {
  CodeExample,
  NationalLanguageVariant,
  ProgrammingExercise,
  ProgrammingLanguageId,
} from '@mukanda/core';
import type { LearningProgress } from '../types/ide';
import { ProgressBar } from './ui/Controls';

export type LearnTab = 'examples' | 'tutorials' | 'exercises' | 'dictionary' | 'errors' | 'progress';

interface Props {
  activeSubTab: LearnTab;
  focusedErrorCode: string | null;
  currentEditorCode: string;
  variant: NationalLanguageVariant;
  programmingLanguage: ProgrammingLanguageId;
  progress: LearningProgress;
  onChangeSubTab: (tab: LearnTab) => void;
  onOpenExampleInEditor: (example: CodeExample) => void;
  onLoadStarterInEditor: (fileName: string, code: string) => void;
  onMarkTutorialDone: (tutorialId: string) => void;
  onMarkExerciseDone: (exerciseId: string) => void;
}

export const SidebarLearn: React.FC<Props> = ({
  activeSubTab,
  focusedErrorCode,
  currentEditorCode,
  variant,
  programmingLanguage,
  progress,
  onChangeSubTab,
  onOpenExampleInEditor,
  onLoadStarterInEditor,
  onMarkTutorialDone,
  onMarkExerciseDone,
}) => {
  const [exerciseFeedback, setExerciseFeedback] = useState<
    Record<string, { ok: boolean; message: string }>
  >({});

  const verifyExercise = (ex: ProgrammingExercise) => {
    const { ast, diagnostics } = parseSource(currentEditorCode, variant, programmingLanguage);
    const errors = diagnostics.filter((d) => d.severity === 'error');
    if (errors.length > 0) {
      setExerciseFeedback((prev) => ({
        ...prev,
        [ex.id]: {
          ok: false,
          message: `Erro de sintaxe na linha ${errors[0].line}: ${errors[0].message}`,
        },
      }));
      return;
    }

    const vm = new MukandaVM(ast);
    let snap = vm.run();
    const inputs = [...(ex.inputs ?? [])];
    let guard = 0;
    while (snap.status === 'waiting_input' && guard < 20) {
      const nextInput = inputs.shift() ?? '';
      snap = vm.provideInput(nextInput);
      guard++;
    }

    if (snap.status === 'error' && snap.error) {
      setExerciseFeedback((prev) => ({
        ...prev,
        [ex.id]: {
          ok: false,
          message: `Erro de execução: ${snap.error!.message}`,
        },
      }));
      return;
    }

    const actual = snap.output.map((l) => l.trim());
    const expected = ex.expectedOutputLines.map((l) => l.trim());
    const matches =
      actual.length === expected.length && actual.every((line, i) => line === expected[i]);

    if (matches) {
      onMarkExerciseDone(ex.id);
      setExerciseFeedback((prev) => ({
        ...prev,
        [ex.id]: {
          ok: true,
          message: 'Solução correcta! Exercício registado no seu histórico de aprendizagem.',
        },
      }));
    } else {
      setExerciseFeedback((prev) => ({
        ...prev,
        [ex.id]: {
          ok: false,
          message: `Saída esperada: [${expected.join(' | ')}], obtida: [${actual.join(' | ')}]`,
        },
      }));
    }
  };

  return (
    <>
      <div className="sidebar-header">
        <span>Centro de Aprendizagem</span>
        <GraduationCap size={14} color="var(--accent)" />
      </div>

      <div className="sidebar-content">
        <div className="subtab-grid" role="tablist" aria-label="Secções de aprendizagem">
          {(
            [
              ['examples', 'Exemplos'],
              ['tutorials', 'Tutoriais'],
              ['exercises', 'Exercícios'],
              ['dictionary', 'Dicionário'],
              ['errors', 'Erros'],
              ['progress', 'Histórico'],
            ] as [LearnTab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeSubTab === id}
              className={`subtab-btn ${activeSubTab === id ? 'active' : ''}`}
              onClick={() => onChangeSubTab(id)}
            >
              {label}
            </button>
          ))}
        </div>

        {activeSubTab === 'examples' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {CODE_EXAMPLES.map((ex) => (
              <div key={ex.id} className="clean-item">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <strong style={{ fontSize: 12.5 }}>{ex.title}</strong>
                  <span className="pill">{ex.difficulty}</span>
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{ex.description}</div>
                <pre className="code-preview" style={{ fontSize: 11.5, maxHeight: 116 }}>
                  {ex.code}
                </pre>
                <button className="btn btn-sm btn-primary" onClick={() => onOpenExampleInEditor(ex)}>
                  <Code2 size={12} /> Abrir exemplo no editor
                </button>
              </div>
            ))}
          </div>
        )}

        {activeSubTab === 'tutorials' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {TUTORIALS.map((tut) => {
              const done = progress.completedTutorials.includes(tut.id);
              return (
                <div key={tut.id} className="clean-item">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <strong style={{ fontSize: 12.5 }}>{tut.title}</strong>
                    <span className={`pill ${done ? 'pill-verified' : ''}`}>
                      {done ? 'Concluído' : `${tut.difficulty} · ${tut.durationMin}m`}
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{tut.summary}</div>
                  {tut.steps.map((st, idx) => (
                    <div
                      key={idx}
                      style={{
                        borderTop: '1px solid var(--border-hairline)',
                        paddingTop: 8,
                        marginTop: 2,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 5,
                      }}
                    >
                      <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--accent)' }}>
                        {st.heading}
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                        {st.body}
                      </div>
                      {st.codeSnippet && (
                        <>
                          <pre className="code-preview" style={{ fontSize: 11.5 }}>
                            {st.codeSnippet}
                          </pre>
                          <button
                            className="btn btn-sm"
                            style={{ alignSelf: 'flex-start' }}
                            onClick={() => onLoadStarterInEditor(`tutorial_${tut.id}.muk`, st.codeSnippet!)}
                          >
                            <Play size={11} /> Testar no editor
                          </button>
                        </>
                      )}
                    </div>
                  ))}
                  {!done && (
                    <button className="btn btn-sm" onClick={() => onMarkTutorialDone(tut.id)}>
                      <CheckCircle2 size={12} /> Marcar tutorial como concluído
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {activeSubTab === 'exercises' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', padding: '0 4px 6px' }}>
              Carregue o código inicial, complete a solução no editor e clique em <strong>Verificar solução</strong>.
            </div>
            {EXERCISES.map((ex) => {
              const done = progress.completedExercises.includes(ex.id);
              const fb = exerciseFeedback[ex.id];
              return (
                <div key={ex.id} className="clean-item">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <strong style={{ fontSize: 12.5 }}>{ex.title}</strong>
                    <span className={`pill ${done ? 'pill-verified' : ''}`}>
                      {done ? 'Resolvido' : ex.difficulty}
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', whiteSpace: 'pre-line', lineHeight: 1.5 }}>
                    {ex.prompt}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                    <strong>Dica:</strong> {ex.hint}
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      className="btn btn-sm"
                      style={{ flex: 1 }}
                      onClick={() => onLoadStarterInEditor(`${ex.id}.muk`, ex.starterCode)}
                    >
                      Carregar código
                    </button>
                    <button
                      className="btn btn-sm btn-primary"
                      style={{ flex: 1 }}
                      onClick={() => verifyExercise(ex)}
                    >
                      Verificar solução
                    </button>
                  </div>
                  {fb && (
                    <div className={`notice-banner ${fb.ok ? 'ok' : 'err'}`}>
                      {fb.message}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {activeSubTab === 'dictionary' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {PROGRAMMING_DICTIONARY.map((item) => (
              <div key={item.term} className="clean-item">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <strong style={{ fontSize: 12.5 }}>{item.term}</strong>
                  <span className="pill">{item.category}</span>
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                  {item.definition}
                </div>
                {item.kimbunduKeyword && (
                  <div style={{ fontSize: 11.5, color: 'var(--accent)' }}>
                    Kimbundu: <code>{item.kimbunduKeyword}</code>
                  </div>
                )}
                <pre className="code-preview" style={{ fontSize: 11.5 }}>{item.example}</pre>
              </div>
            ))}
          </div>
        )}

        {activeSubTab === 'errors' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {ERROR_GUIDE.map((err) => {
              const highlighted = focusedErrorCode === err.code;
              return (
                <div
                  key={err.code}
                  className="clean-item"
                  style={highlighted ? { background: 'var(--accent-soft)' } : undefined}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <strong style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 5 }}>
                      <AlertCircle size={13} color="var(--status-err)" /> {err.title}
                    </strong>
                    <span className="pill">{err.code}</span>
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                    <strong>Causa:</strong> {err.cause}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-primary)' }}>
                    <strong>Como resolver:</strong> {err.howToFix}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--status-err)', fontWeight: 600 }}>Incorrecto:</div>
                  <pre className="code-preview" style={{ fontSize: 11.5 }}>{err.badExample}</pre>
                  <div style={{ fontSize: 11, color: 'var(--status-ok)', fontWeight: 600 }}>Correcto:</div>
                  <pre className="code-preview" style={{ fontSize: 11.5 }}>{err.goodExample}</pre>
                </div>
              );
            })}
          </div>
        )}

        {activeSubTab === 'progress' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="panel-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 600, fontSize: 12.5 }}>
                <Award size={15} color="var(--accent)" /> Progresso de Aprendizagem
              </div>

              <ProgressBar
                value={progress.completedExercises.length}
                max={EXERCISES.length}
                label="Exercícios resolvidos"
              />
              <ProgressBar
                value={progress.completedTutorials.length}
                max={TUTORIALS.length}
                label="Tutoriais concluídos"
              />

              <div className="kv-list" style={{ marginTop: 4 }}>
                <div className="kv-row">
                  <span>Execuções realizadas</span>
                  <strong>{progress.totalRuns}</strong>
                </div>
                <div className="kv-row">
                  <span>Última actividade</span>
                  <strong>{new Date(progress.lastActivityAt).toLocaleString()}</strong>
                </div>
              </div>
            </div>

            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', display: 'flex', gap: 6, alignItems: 'center', padding: '0 4px' }}>
              <BookOpen size={13} /> Documentação integrada disponível nos separadores acima.
            </div>
          </div>
        )}
      </div>
    </>
  );
};
