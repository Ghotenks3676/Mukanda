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
        <GraduationCap size={14} color="var(--accent-cyan)" />
      </div>

      <div className="sidebar-content">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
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
              className={`btn ${activeSubTab === id ? 'btn-primary' : ''}`}
              style={{ padding: '4px 8px', fontSize: 11 }}
              onClick={() => onChangeSubTab(id)}
            >
              {label}
            </button>
          ))}
        </div>

        {activeSubTab === 'examples' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {CODE_EXAMPLES.map((ex) => (
              <div key={ex.id} className="panel-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ fontSize: 12 }}>{ex.title}</strong>
                  <span className="pill">{ex.difficulty}</span>
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{ex.description}</div>
                <pre className="code-preview" style={{ fontSize: 11, maxHeight: 110 }}>
                  {ex.code}
                </pre>
                <button className="btn btn-primary" onClick={() => onOpenExampleInEditor(ex)}>
                  <Code2 size={12} /> Abrir exemplo no editor
                </button>
              </div>
            ))}
          </div>
        )}

        {activeSubTab === 'tutorials' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {TUTORIALS.map((tut) => {
              const done = progress.completedTutorials.includes(tut.id);
              return (
                <div key={tut.id} className="panel-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <strong style={{ fontSize: 12 }}>{tut.title}</strong>
                    <span className={`pill ${done ? 'pill-verified' : ''}`}>
                      {done ? 'Concluído' : `${tut.difficulty} · ${tut.durationMin}m`}
                    </span>
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{tut.summary}</div>
                  {tut.steps.map((st, idx) => (
                    <div key={idx} style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 6 }}>
                      <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--accent-cyan)' }}>
                        {st.heading}
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                        {st.body}
                      </div>
                      {st.codeSnippet && (
                        <>
                          <pre className="code-preview" style={{ fontSize: 11, marginTop: 4 }}>
                            {st.codeSnippet}
                          </pre>
                          <button
                            className="btn"
                            style={{ marginTop: 4, fontSize: 11, padding: '3px 8px' }}
                            onClick={() => onLoadStarterInEditor(`tutorial_${tut.id}.muk`, st.codeSnippet!)}
                          >
                            <Play size={11} /> Testar no editor
                          </button>
                        </>
                      )}
                    </div>
                  ))}
                  {!done && (
                    <button className="btn" onClick={() => onMarkTutorialDone(tut.id)}>
                      <CheckCircle2 size={12} /> Marcar tutorial como concluído
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {activeSubTab === 'exercises' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              Carregue o código inicial, complete a solução no editor activo e clique em <strong>Verificar solução</strong>.
            </div>
            {EXERCISES.map((ex) => {
              const done = progress.completedExercises.includes(ex.id);
              const fb = exerciseFeedback[ex.id];
              return (
                <div key={ex.id} className="panel-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: 12 }}>{ex.title}</strong>
                    <span className={`pill ${done ? 'pill-verified' : ''}`}>
                      {done ? 'Resolvido' : ex.difficulty}
                    </span>
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', whiteSpace: 'pre-line' }}>
                    {ex.prompt}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    <strong>Dica:</strong> {ex.hint}
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      className="btn"
                      style={{ flex: 1 }}
                      onClick={() => onLoadStarterInEditor(`${ex.id}.muk`, ex.starterCode)}
                    >
                      Carregar código
                    </button>
                    <button
                      className="btn btn-primary"
                      style={{ flex: 1 }}
                      onClick={() => verifyExercise(ex)}
                    >
                      Verificar solução
                    </button>
                  </div>
                  {fb && (
                    <div
                      style={{
                        fontSize: 11.5,
                        color: fb.ok ? 'var(--status-ok)' : 'var(--status-err)',
                        lineHeight: 1.4,
                      }}
                    >
                      {fb.message}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {activeSubTab === 'dictionary' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {PROGRAMMING_DICTIONARY.map((item) => (
              <div key={item.term} className="panel-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ fontSize: 12 }}>{item.term}</strong>
                  <span className="pill">{item.category}</span>
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                  {item.definition}
                </div>
                {item.kimbunduKeyword && (
                  <div style={{ fontSize: 11, color: 'var(--accent-cyan)' }}>
                    Kimbundu: <code>{item.kimbunduKeyword}</code>
                  </div>
                )}
                <pre className="code-preview" style={{ fontSize: 11 }}>{item.example}</pre>
              </div>
            ))}
          </div>
        )}

        {activeSubTab === 'errors' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {ERROR_GUIDE.map((err) => {
              const highlighted = focusedErrorCode === err.code;
              return (
                <div
                  key={err.code}
                  className="panel-card"
                  style={highlighted ? { borderColor: 'var(--accent-cyan)' } : undefined}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 4 }}>
                      <AlertCircle size={12} color="var(--status-err)" /> {err.title}
                    </strong>
                    <span className="pill">{err.code}</span>
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                    <strong>Causa:</strong> {err.cause}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-primary)' }}>
                    <strong>Como resolver:</strong> {err.howToFix}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--status-err)' }}>Incorrecto:</div>
                  <pre className="code-preview" style={{ fontSize: 11 }}>{err.badExample}</pre>
                  <div style={{ fontSize: 11, color: 'var(--status-ok)' }}>Correcto:</div>
                  <pre className="code-preview" style={{ fontSize: 11 }}>{err.goodExample}</pre>
                </div>
              );
            })}
          </div>
        )}

        {activeSubTab === 'progress' && (
          <div className="panel-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
              <Award size={15} color="var(--accent-cyan)" /> Histórico de Aprendizagem
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.7 }}>
              <div>
                Exercícios resolvidos:{' '}
                <strong>
                  {progress.completedExercises.length} / {EXERCISES.length}
                </strong>
              </div>
              <div>
                Tutoriais concluídos:{' '}
                <strong>
                  {progress.completedTutorials.length} / {TUTORIALS.length}
                </strong>
              </div>
              <div>
                Execuções de código realizadas: <strong>{progress.totalRuns}</strong>
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                Última actividade: {new Date(progress.lastActivityAt).toLocaleString()}
              </div>
            </div>
            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 8, fontSize: 11, color: 'var(--text-muted)', display: 'flex', gap: 6, alignItems: 'center' }}>
              <BookOpen size={13} /> Documentação integrada disponível nos separadores acima.
            </div>
          </div>
        )}
      </div>
    </>
  );
};
