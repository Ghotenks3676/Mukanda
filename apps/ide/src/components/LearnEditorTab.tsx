import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Code2,
  Copy,
  GraduationCap,
  HelpCircle,
  Lightbulb,
  Play,
  RotateCcw,
  Search,
  Terminal,
} from 'lucide-react';
import {
  CODE_EXAMPLES,
  ERROR_GUIDE,
  EXERCISES,
  MukandaVM,
  PROGRAMMING_DICTIONARY,
  TUTORIALS,
  validateForProfile,
} from '@mukanda/core';
import type {
  CodeExample,
  NationalLanguagePack,
  NationalLanguageVariant,
  ProgrammingExercise,
  ProgrammingLanguageId,
} from '@mukanda/core';
import type { LearningProgress } from '../types/ide';
import type { LearnTab } from './SidebarLearn';
import { ProgressBar } from './ui/Controls';

const LANG_LABEL: Record<ProgrammingLanguageId, string> = {
  python: 'Python',
  csharp: 'C#',
  visualg: 'VisuAlg',
  portugol: 'Portugol Studio',
};

const ALL_LANGS: ProgrammingLanguageId[] = ['python', 'csharp', 'visualg', 'portugol'];

interface Props {
  activeSubTab: LearnTab;
  focusedErrorCode: string | null;
  currentEditorCode: string;
  pack: NationalLanguagePack;
  variant: NationalLanguageVariant;
  programmingLanguage: ProgrammingLanguageId;
  progress: LearningProgress;
  onChangeSubTab: (tab: LearnTab) => void;
  onOpenExampleInEditor: (example: CodeExample) => void;
  onLoadStarterInEditor: (fileName: string, code: string, targetLang?: ProgrammingLanguageId) => void;
  onMarkTutorialDone: (tutorialId: string) => void;
  onMarkExerciseDone: (exerciseId: string) => void;
  onResetProgress?: () => void;
}

export const LearnEditorTab: React.FC<Props> = ({
  activeSubTab,
  focusedErrorCode,
  currentEditorCode,
  pack,
  variant,
  programmingLanguage,
  progress,
  onChangeSubTab,
  onOpenExampleInEditor,
  onLoadStarterInEditor,
  onMarkTutorialDone,
  onMarkExerciseDone,
  onResetProgress,
}) => {
  const [langFilter, setLangFilter] = useState<'all' | ProgrammingLanguageId>('all');
  const [selectedExId, setSelectedExId] = useState<string>(
    CODE_EXAMPLES.find((e) => e.recommendedLang === programmingLanguage)?.id ?? CODE_EXAMPLES[0]?.id ?? ''
  );
  const [activeTutorialId, setActiveTutorialId] = useState<string>(TUTORIALS[0]?.id ?? '');
  const [stepIndex, setStepIndex] = useState(0);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [dictQuery, setDictQuery] = useState('');
  const [errQuery, setErrQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sandboxOut, setSandboxOut] = useState<Record<string, string[]>>({});
  const [openHints, setOpenHints] = useState<Record<string, boolean>>({});
  const [exerciseFeedback, setExerciseFeedback] = useState<
    Record<string, { ok: boolean; message: string; expected?: string; actual?: string }>
  >({});

  const filteredExamples = useMemo(
    () => (langFilter === 'all' ? CODE_EXAMPLES : CODE_EXAMPLES.filter((e) => e.recommendedLang === langFilter)),
    [langFilter]
  );

  const selectedExample =
    filteredExamples.find((e) => e.id === selectedExId) ?? filteredExamples[0] ?? CODE_EXAMPLES[0];

  const filteredTutorials = useMemo(
    () =>
      langFilter === 'all'
        ? TUTORIALS
        : TUTORIALS.filter((t) => t.targetLanguage === 'all' || t.targetLanguage === langFilter),
    [langFilter]
  );

  const activeTutorial =
    filteredTutorials.find((t) => t.id === activeTutorialId) ?? filteredTutorials[0] ?? TUTORIALS[0];

  const filteredExercises = useMemo(
    () => (langFilter === 'all' ? EXERCISES : EXERCISES.filter((e) => e.targetLanguage === langFilter)),
    [langFilter]
  );

  const filteredDict = useMemo(() => {
    const q = dictQuery.trim().toLowerCase();
    if (!q) return PROGRAMMING_DICTIONARY;
    return PROGRAMMING_DICTIONARY.filter(
      (d) =>
        d.term.toLowerCase().includes(q) ||
        d.definition.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q) ||
        (d.kimbunduKeyword?.toLowerCase().includes(q) ?? false)
    );
  }, [dictQuery]);

  const filteredErrors = useMemo(() => {
    const q = errQuery.trim().toLowerCase();
    return ERROR_GUIDE.filter((err) => {
      if (langFilter !== 'all' && err.targetLanguage !== 'all' && err.targetLanguage !== langFilter) return false;
      if (!q) return true;
      return (
        err.code.toLowerCase().includes(q) ||
        err.title.toLowerCase().includes(q) ||
        err.cause.toLowerCase().includes(q)
      );
    });
  }, [errQuery, langFilter]);

  const copyText = (id: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1300);
  };

  const runQuickPreview = (key: string, code: string, target: ProgrammingLanguageId, deps: string[] = []) => {
    const res = validateForProfile(code, target, pack.id, variant.id, deps);
    const errors = res.diagnostics.filter((d) => d.severity === 'error');
    if (errors.length > 0 || !res.program) {
      setSandboxOut((prev) => ({
        ...prev,
        [key]: [`Erro L${errors[0]?.line ?? 1}: ${errors[0]?.message ?? 'Falha ao analisar o código.'}`],
      }));
      return;
    }
    const vm = new MukandaVM(res.program, deps);
    let snap = vm.run();
    let guard = 0;
    while (snap.status === 'waiting_input' && guard < 6) {
      snap = vm.provideInput('Kisonéku');
      guard++;
    }
    const lines = snap.output.length > 0 ? snap.output : ['(Programa concluído sem texto na consola)'];
    if (snap.error) lines.push(`Erro: ${snap.error.message}`);
    setSandboxOut((prev) => ({ ...prev, [key]: lines }));
  };

  const verifyExercise = (ex: ProgrammingExercise) => {
    const res = validateForProfile(currentEditorCode, ex.targetLanguage, pack.id, variant.id);
    const errors = res.diagnostics.filter((d) => d.severity === 'error');
    if (errors.length > 0) {
      setExerciseFeedback((prev) => ({
        ...prev,
        [ex.id]: { ok: false, message: `Erro L${errors[0].line}: ${errors[0].message}` },
      }));
      return;
    }
    if (!res.program) {
      setExerciseFeedback((prev) => ({
        ...prev,
        [ex.id]: { ok: false, message: 'Não foi possível analisar o programa aberto no editor.' },
      }));
      return;
    }
    const vm = new MukandaVM(res.program);
    let snap = vm.run();
    const inputs = [...(ex.inputs ?? [])];
    let guard = 0;
    while (snap.status === 'waiting_input' && guard < 20) {
      snap = vm.provideInput(inputs.shift() ?? '');
      guard++;
    }
    if (snap.status === 'error' && snap.error) {
      setExerciseFeedback((prev) => ({
        ...prev,
        [ex.id]: { ok: false, message: `Erro de execução: ${snap.error!.message}` },
      }));
      return;
    }
    const actual = snap.output.map((l) => l.trim());
    const expected = ex.expectedOutputLines.map((l) => l.trim());
    const matches = actual.length === expected.length && actual.every((line, i) => line === expected[i]);
    if (matches) {
      onMarkExerciseDone(ex.id);
      setExerciseFeedback((prev) => ({
        ...prev,
        [ex.id]: { ok: true, message: `Correcto! Desafio ${LANG_LABEL[ex.targetLanguage]} concluído.` },
      }));
    } else {
      setExerciseFeedback((prev) => ({
        ...prev,
        [ex.id]: {
          ok: false,
          message: 'A saída do editor ainda não coincide com o esperado.',
          expected: expected.join(' | '),
          actual: actual.length > 0 ? actual.join(' | ') : '(sem saída)',
        },
      }));
    }
  };

  const navItems: { id: LearnTab; label: string; count?: number }[] = [
    { id: 'examples', label: 'Exemplos Práticos', count: CODE_EXAMPLES.length },
    { id: 'tutorials', label: 'Tutoriais Guiados', count: TUTORIALS.length },
    { id: 'exercises', label: 'Desafios & Exercícios', count: EXERCISES.length },
    { id: 'dictionary', label: 'Dicionário Comparado', count: PROGRAMMING_DICTIONARY.length },
    { id: 'errors', label: 'Guia de Erros', count: ERROR_GUIDE.length },
    { id: 'progress', label: 'Meu Progresso' },
  ];

  return (
    <div className="vsc-hub-tab">
      {/* Header matching VS Code Settings / Walkthrough clarity */}
      <div className="vsc-hub-header">
        <div className="vsc-hub-title-row">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="vsc-hub-badge">
              <GraduationCap size={18} />
            </div>
            <div>
              <h1 className="vsc-hub-title">Centro de Aprendizagem</h1>
              <p className="vsc-hub-sub">
                Sintaxe localizada em <strong>{pack.name}</strong> ({variant.region}) comparada com código convencional
              </p>
            </div>
          </div>

          <div className="sb-chip-row">
            <button
              type="button"
              className={`sb-chip ${langFilter === 'all' ? 'active' : ''}`}
              onClick={() => setLangFilter('all')}
            >
              Todas as linguagens
            </button>
            {ALL_LANGS.map((lang) => (
              <button
                key={lang}
                type="button"
                className={`sb-chip ${langFilter === lang ? 'active' : ''}`}
                onClick={() => setLangFilter(lang)}
              >
                <span className={`sb-dot sb-dot-${lang}`} />
                {LANG_LABEL[lang]}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="vsc-hub-body">
        {/* Left Navigation Tree */}
        <nav className="vsc-hub-nav" aria-label="Secções de aprendizagem">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`vsc-settings-nav-item ${activeSubTab === item.id ? 'active' : ''}`}
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
              onClick={() => onChangeSubTab(item.id)}
            >
              <span>{item.label}</span>
              {item.count !== undefined && (
                <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{item.count}</span>
              )}
            </button>
          ))}
        </nav>

        {/* Main Content Canvas */}
        <div className="vsc-hub-main">
          {activeSubTab === 'examples' && selectedExample && (
            <div className="vsc-hub-stack">
              <div className="vsc-example-pills">
                {filteredExamples.map((ex) => (
                  <button
                    key={ex.id}
                    type="button"
                    className={`vsc-example-pill ${selectedExample.id === ex.id ? 'active' : ''}`}
                    onClick={() => setSelectedExId(ex.id)}
                  >
                    <span className={`sb-dot sb-dot-${ex.recommendedLang}`} />
                    <span>{ex.title}</span>
                    <span className="vsc-pill-meta">{LANG_LABEL[ex.recommendedLang]}</span>
                  </button>
                ))}
              </div>

              <div className="vsc-hub-card">
                <div className="sb-card-header" style={{ flexWrap: 'wrap', gap: 10 }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className={`sb-lang-badge sb-lang-${selectedExample.recommendedLang}`}>
                        {LANG_LABEL[selectedExample.recommendedLang]}
                      </span>
                      <span className="pill">{selectedExample.difficulty}</span>
                      <strong style={{ fontSize: 15, color: 'var(--text-primary)' }}>
                        {selectedExample.title}
                      </strong>
                    </div>
                    <p style={{ margin: '6px 0 0', fontSize: 12.5, color: 'var(--text-muted)' }}>
                      {selectedExample.description}
                    </p>
                  </div>

                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="btn"
                      onClick={() =>
                        runQuickPreview(
                          selectedExample.id,
                          selectedExample.code,
                          selectedExample.recommendedLang,
                          selectedExample.dependencies
                        )
                      }
                    >
                      <Play size={13} color="var(--status-ok)" /> Testar Aqui
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => onOpenExampleInEditor(selectedExample)}
                    >
                      <Code2 size={13} /> Abrir no Editor
                    </button>
                  </div>
                </div>

                <div className="vsc-compare-grid">
                  <div className="vsc-compare-pane">
                    <div className="vsc-compare-head">
                      <span>Sintaxe Múkanda ({pack.name} · {LANG_LABEL[selectedExample.recommendedLang]})</span>
                      <button
                        type="button"
                        className="vsc-action-btn"
                        title="Copiar código Múkanda"
                        onClick={() => copyText(`${selectedExample.id}-muk`, selectedExample.code)}
                      >
                        <Copy
                          size={12}
                          color={copiedId === `${selectedExample.id}-muk` ? 'var(--status-ok)' : undefined}
                        />
                      </button>
                    </div>
                    <pre className="vsc-code-block">{selectedExample.code}</pre>
                  </div>

                  <div className="vsc-compare-pane">
                    <div className="vsc-compare-head">
                      <span>Equivalente Convencional ({LANG_LABEL[selectedExample.recommendedLang]})</span>
                      <button
                        type="button"
                        className="vsc-action-btn"
                        title="Copiar código convencional"
                        onClick={() => copyText(`${selectedExample.id}-nat`, selectedExample.conventionalCode)}
                      >
                        <Copy
                          size={12}
                          color={copiedId === `${selectedExample.id}-nat` ? 'var(--status-ok)' : undefined}
                        />
                      </button>
                    </div>
                    <pre className="vsc-code-block">{selectedExample.conventionalCode}</pre>
                  </div>
                </div>

                {sandboxOut[selectedExample.id] && (
                  <div className="vsc-sandbox-out">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 600, color: 'var(--status-ok)' }}>
                      <Terminal size={12} /> Saída da execução simulada:
                    </div>
                    <pre style={{ margin: 0, fontFamily: 'var(--font-mono)', fontSize: 12 }}>
                      {sandboxOut[selectedExample.id].join('\n')}
                    </pre>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeSubTab === 'tutorials' && activeTutorial && (() => {
            const safeIdx = Math.min(stepIndex, activeTutorial.steps.length - 1);
            const step = activeTutorial.steps[safeIdx];
            const isFirst = safeIdx === 0;
            const isLast = safeIdx === activeTutorial.steps.length - 1;
            const qKey = `${activeTutorial.id}-${safeIdx}`;
            const picked = quizAnswers[qKey];
            const isCorrect = step.quiz ? picked === step.quiz.correctIndex : true;
            const targetLang =
              activeTutorial.targetLanguage === 'all' ? programmingLanguage : activeTutorial.targetLanguage;
            const done = progress.completedTutorials.includes(activeTutorial.id);

            return (
              <div className="vsc-hub-stack">
                <div className="vsc-example-pills">
                  {filteredTutorials.map((tut) => {
                    const isDone = progress.completedTutorials.includes(tut.id);
                    return (
                      <button
                        key={tut.id}
                        type="button"
                        className={`vsc-example-pill ${activeTutorial.id === tut.id ? 'active' : ''}`}
                        onClick={() => {
                          setActiveTutorialId(tut.id);
                          setStepIndex(0);
                        }}
                      >
                        <span className={`sb-dot ${isDone ? 'sb-dot-verified' : `sb-dot-${tut.targetLanguage === 'all' ? 'python' : tut.targetLanguage}`}`} />
                        <span>{tut.title}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="vsc-hub-card">
                  <div className="sb-card-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className={`sb-lang-badge sb-lang-${targetLang}`}>
                        {activeTutorial.targetLanguage === 'all' ? 'Geral' : LANG_LABEL[targetLang]}
                      </span>
                      <strong style={{ fontSize: 15, color: 'var(--text-primary)' }}>{activeTutorial.title}</strong>
                    </div>
                    <span className={`pill ${done ? 'pill-verified' : ''}`}>
                      {done ? 'Concluído' : `Passo ${safeIdx + 1} de ${activeTutorial.steps.length}`}
                    </span>
                  </div>

                  <div className="sb-step-dots">
                    {activeTutorial.steps.map((_, i) => (
                      <button
                        key={i}
                        type="button"
                        className={`sb-step-dot ${i < safeIdx ? 'done' : i === safeIdx ? 'active' : ''}`}
                        onClick={() => setStepIndex(i)}
                      />
                    ))}
                  </div>

                  <h3 style={{ margin: '4px 0 0', fontSize: 16, color: 'var(--text-primary)' }}>{step.heading}</h3>
                  <p style={{ margin: 0, fontSize: 13, lineHeight: 1.6, color: 'var(--text-secondary)' }}>
                    {step.body}
                  </p>

                  {(step.codeSnippet || step.conventionalSnippet) && (
                    <div className="vsc-compare-grid">
                      {step.codeSnippet && (
                        <div className="vsc-compare-pane">
                          <div className="vsc-compare-head">
                            <span>Código Múkanda</span>
                            <div style={{ display: 'flex', gap: 4 }}>
                              <button
                                type="button"
                                className="btn btn-sm"
                                style={{ height: 22, padding: '0 8px', fontSize: 11 }}
                                onClick={() =>
                                  runQuickPreview(`tut-${activeTutorial.id}-${safeIdx}`, step.codeSnippet!, targetLang)
                                }
                              >
                                <Play size={10} /> Executar
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn-primary"
                                style={{ height: 22, padding: '0 8px', fontSize: 11 }}
                                onClick={() =>
                                  onLoadStarterInEditor(
                                    `tutorial_${activeTutorial.id}_p${safeIdx + 1}.muk`,
                                    step.codeSnippet!,
                                    targetLang
                                  )
                                }
                              >
                                Abrir no Editor
                              </button>
                            </div>
                          </div>
                          <pre className="vsc-code-block">{step.codeSnippet}</pre>
                        </div>
                      )}
                      {step.conventionalSnippet && (
                        <div className="vsc-compare-pane">
                          <div className="vsc-compare-head">
                            <span>Equivalente {LANG_LABEL[targetLang]}</span>
                          </div>
                          <pre className="vsc-code-block">{step.conventionalSnippet}</pre>
                        </div>
                      )}
                    </div>
                  )}

                  {sandboxOut[`tut-${activeTutorial.id}-${safeIdx}`] && (
                    <div className="vsc-sandbox-out">
                      <pre style={{ margin: 0, fontFamily: 'var(--font-mono)', fontSize: 12 }}>
                        {sandboxOut[`tut-${activeTutorial.id}-${safeIdx}`].join('\n')}
                      </pre>
                    </div>
                  )}

                  {step.tip && (
                    <div className="sb-hint-box" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <Lightbulb size={15} color="var(--status-warn)" style={{ flexShrink: 0 }} />
                      <span>{step.tip}</span>
                    </div>
                  )}

                  {step.quiz && (
                    <div className="sb-quiz-box">
                      <div style={{ fontSize: 12.5, fontWeight: 600, display: 'flex', gap: 6, alignItems: 'center' }}>
                        <HelpCircle size={14} color="var(--accent)" />
                        {step.quiz.question}
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 6 }}>
                        {step.quiz.options.map((opt, idx) => {
                          const cls =
                            picked === undefined
                              ? ''
                              : idx === step.quiz!.correctIndex
                                ? 'correct'
                                : picked === idx
                                  ? 'wrong'
                                  : '';
                          return (
                            <button
                              key={idx}
                              type="button"
                              className={`sb-quiz-opt ${cls}`}
                              onClick={() => setQuizAnswers((prev) => ({ ...prev, [qKey]: idx }))}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                      {picked !== undefined && (
                        <div style={{ fontSize: 12, color: isCorrect ? 'var(--status-ok)' : 'var(--status-err)' }}>
                          {isCorrect ? 'Correcto! ' : 'Quase! '}
                          {step.quiz.explanation}
                        </div>
                      )}
                    </div>
                  )}

                  <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 6 }}>
                    <button
                      type="button"
                      className="btn"
                      disabled={isFirst}
                      onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                    >
                      <ArrowLeft size={13} /> Passo Anterior
                    </button>
                    {isLast ? (
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => onMarkTutorialDone(activeTutorial.id)}
                      >
                        <CheckCircle2 size={13} /> {done ? 'Tutorial Concluído' : 'Concluir Tutorial'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => setStepIndex((i) => Math.min(activeTutorial.steps.length - 1, i + 1))}
                      >
                        Próximo Passo <ArrowRight size={13} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

          {activeSubTab === 'exercises' && (
            <div className="vsc-hub-stack">
              {filteredExercises.map((ex) => {
                const done = progress.completedExercises.includes(ex.id);
                const fb = exerciseFeedback[ex.id];
                const showHint = Boolean(openHints[ex.id]);
                return (
                  <div key={ex.id} className="vsc-hub-card">
                    <div className="sb-card-header" style={{ flexWrap: 'wrap', gap: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span className={`sb-lang-badge sb-lang-${ex.targetLanguage}`}>
                          {LANG_LABEL[ex.targetLanguage]}
                        </span>
                        <strong style={{ fontSize: 14, color: 'var(--text-primary)' }}>{ex.title}</strong>
                        <span className={`pill ${done ? 'pill-verified' : ''}`}>
                          {done ? 'Resolvido' : ex.difficulty}
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => onLoadStarterInEditor(`${ex.id}.muk`, ex.starterCode, ex.targetLanguage)}
                        >
                          Carregar no Editor
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => setOpenHints((p) => ({ ...p, [ex.id]: !showHint }))}
                        >
                          <Lightbulb size={12} /> {showHint ? 'Ocultar Dica' : 'Dica'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() => verifyExercise(ex)}
                        >
                          Verificar Solução
                        </button>
                      </div>
                    </div>

                    <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.55, color: 'var(--text-secondary)', whiteSpace: 'pre-line' }}>
                      {ex.prompt}
                    </p>

                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      Saída esperada: <code style={{ color: 'var(--status-ok)' }}>{ex.expectedOutputLines.join(' ↵ ')}</code>
                    </div>

                    {showHint && (
                      <div className="sb-hint-box">
                        <code>{ex.hint}</code>
                      </div>
                    )}

                    {fb && (
                      <div className={`notice-banner ${fb.ok ? 'ok' : 'err'}`}>
                        <strong>{fb.message}</strong>
                        {fb.expected && (
                          <div style={{ fontSize: 11.5, fontFamily: 'var(--font-mono)' }}>
                            Esperado: {fb.expected} · Obtido: {fb.actual}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {activeSubTab === 'dictionary' && (
            <div className="vsc-hub-stack">
              <div className="vsc-settings-search-wrap" style={{ maxWidth: 420 }}>
                <Search size={14} className="vsc-settings-search-icon" />
                <input
                  className="vsc-settings-search"
                  placeholder="Pesquisar termo (variável, ciclo, Python, Kimbundu...)"
                  value={dictQuery}
                  onChange={(e) => setDictQuery(e.target.value)}
                />
              </div>

              <div className="vsc-hub-grid-2">
                {filteredDict.map((item) => (
                  <div key={item.term} className="vsc-hub-card">
                    <div className="sb-card-header">
                      <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                        <BookOpen size={14} color="var(--accent)" />
                        <strong style={{ fontSize: 13.5, color: 'var(--text-primary)' }}>{item.term}</strong>
                      </span>
                      {item.kimbunduKeyword && (
                        <code className="pill pill-custom">{item.kimbunduKeyword}</code>
                      )}
                    </div>
                    <p style={{ margin: 0, fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                      {item.definition}
                    </p>
                    <div className="sb-lang-grid">
                      {ALL_LANGS.map((lang) => (
                        <div key={lang} className={`sb-lang-cell ${lang === programmingLanguage ? 'active' : ''}`}>
                          <span className="sb-lang-cell-head">{LANG_LABEL[lang]}</span>
                          <code>{item.syntaxByLang[lang]}</code>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeSubTab === 'errors' && (
            <div className="vsc-hub-stack">
              <div className="vsc-settings-search-wrap" style={{ maxWidth: 420 }}>
                <Search size={14} className="vsc-settings-search-icon" />
                <input
                  className="vsc-settings-search"
                  placeholder="Filtrar erro por código ou mensagem..."
                  value={errQuery}
                  onChange={(e) => setErrQuery(e.target.value)}
                />
              </div>

              <div className="vsc-hub-stack">
                {filteredErrors.map((err) => (
                  <div
                    key={err.code}
                    className="vsc-hub-card"
                    style={focusedErrorCode === err.code ? { borderColor: 'var(--status-err)' } : undefined}
                  >
                    <div className="sb-card-header">
                      <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <AlertCircle size={15} color="var(--status-err)" />
                        <strong style={{ fontSize: 13.5 }}>{err.title}</strong>
                      </span>
                      <code className="pill">{err.code}</code>
                    </div>
                    <p style={{ margin: 0, fontSize: 12, color: 'var(--text-secondary)' }}>{err.cause}</p>
                    <div style={{ fontSize: 12, color: 'var(--text-primary)' }}>
                      <strong>Como corrigir:</strong> {err.howToFix}
                    </div>
                    <div className="vsc-compare-grid">
                      <pre className="vsc-code-block sb-diff-bad">{err.badExample}</pre>
                      <pre className="vsc-code-block sb-diff-good">{err.goodExample}</pre>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeSubTab === 'progress' && (
            <div className="vsc-hub-stack">
              <div className="vsc-hub-card">
                <div className="sb-card-header">
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 600 }}>
                    <Award size={16} color="var(--accent)" /> Resumo de Aprendizagem
                  </span>
                  {onResetProgress && (
                    <button type="button" className="btn btn-sm" onClick={onResetProgress}>
                      <RotateCcw size={12} /> Reiniciar Progresso
                    </button>
                  )}
                </div>
                <div className="sb-kpi-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
                  <div className="sb-kpi">
                    <span className="sb-kpi-label">Tutoriais Concluídos</span>
                    <span className="sb-kpi-value">{progress.completedTutorials.length}/{TUTORIALS.length}</span>
                  </div>
                  <div className="sb-kpi">
                    <span className="sb-kpi-label">Exercícios Resolvidos</span>
                    <span className="sb-kpi-value">{progress.completedExercises.length}/{EXERCISES.length}</span>
                  </div>
                  <div className="sb-kpi">
                    <span className="sb-kpi-label">Execuções Totais</span>
                    <span className="sb-kpi-value">{progress.totalRuns}</span>
                  </div>
                </div>
                <div className="vsc-hub-grid-2">
                  {ALL_LANGS.map((lang) => {
                    const exList = EXERCISES.filter((e) => e.targetLanguage === lang);
                    const done = exList.filter((e) => progress.completedExercises.includes(e.id)).length;
                    return (
                      <ProgressBar
                        key={lang}
                        value={done}
                        max={Math.max(1, exList.length)}
                        label={`${LANG_LABEL[lang]} (${done}/${exList.length})`}
                      />
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
