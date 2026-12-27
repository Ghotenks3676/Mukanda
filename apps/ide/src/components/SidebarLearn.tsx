import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Code2,
  Copy,
  GraduationCap,
  HelpCircle,
  Lightbulb,
  Play,
  RotateCcw,
  Search,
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
  NationalLanguageVariant,
  ProgrammingExercise,
  ProgrammingLanguageId,
} from '@mukanda/core';
import type { LearningProgress } from '../types/ide';
import { ProgressBar } from './ui/Controls';

export type LearnTab = 'examples' | 'tutorials' | 'exercises' | 'dictionary' | 'errors' | 'progress';

const LANG_LABEL: Record<ProgrammingLanguageId, string> = {
  python: 'Python',
  csharp: 'C#',
  visualg: 'VisuAlg',
  portugol: 'Portugol',
};

const ALL_LANGS: ProgrammingLanguageId[] = ['python', 'csharp', 'visualg', 'portugol'];

interface Props {
  activeSubTab: LearnTab;
  focusedErrorCode: string | null;
  currentEditorCode: string;
  nationalLanguageId?: string;
  variant: NationalLanguageVariant;
  programmingLanguage: ProgrammingLanguageId;
  progress: LearningProgress;
  onChangeSubTab: (tab: LearnTab) => void;
  onOpenExampleInEditor: (example: CodeExample) => void;
  onLoadStarterInEditor: (fileName: string, code: string, targetLang?: ProgrammingLanguageId) => void;
  onMarkTutorialDone: (tutorialId: string) => void;
  onMarkExerciseDone: (exerciseId: string) => void;
  onResetProgress?: () => void;
  onOpenFullTab?: () => void;
}

export const SidebarLearn: React.FC<Props> = ({
  activeSubTab,
  focusedErrorCode,
  currentEditorCode,
  nationalLanguageId = 'kimbundu',
  variant,
  programmingLanguage,
  progress,
  onChangeSubTab,
  onOpenExampleInEditor,
  onLoadStarterInEditor,
  onMarkTutorialDone,
  onMarkExerciseDone,
  onResetProgress,
  onOpenFullTab,
}) => {
  const [langFilter, setLangFilter] = useState<'all' | ProgrammingLanguageId>('all');
  const [expandedExampleId, setExpandedExampleId] = useState<string | null>(
    CODE_EXAMPLES.find((e) => e.recommendedLang === programmingLanguage)?.id ?? CODE_EXAMPLES[0]?.id ?? null
  );
  const [expandedExerciseId, setExpandedExerciseId] = useState<string | null>(
    EXERCISES.find((e) => e.targetLanguage === programmingLanguage)?.id ?? EXERCISES[0]?.id ?? null
  );
  const [expandedDictTerm, setExpandedDictTerm] = useState<string | null>(PROGRAMMING_DICTIONARY[0]?.term ?? null);
  const [expandedErrCode, setExpandedErrCode] = useState<string | null>(focusedErrorCode);
  const [codeViewMode, setCodeViewMode] = useState<Record<string, 'profile' | 'native'>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Interactive tutorial wizard state
  const [activeTutorialId, setActiveTutorialId] = useState<string | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});

  // Exercises state
  const [openHints, setOpenHints] = useState<Record<string, boolean>>({});
  const [exerciseFeedback, setExerciseFeedback] = useState<
    Record<string, { ok: boolean; message: string; expected?: string; actual?: string }>
  >({});

  // Search state for dictionary / errors
  const [dictQuery, setDictQuery] = useState('');
  const [errQuery, setErrQuery] = useState('');

  const filteredExamples = useMemo(
    () =>
      langFilter === 'all'
        ? CODE_EXAMPLES
        : CODE_EXAMPLES.filter((e) => e.recommendedLang === langFilter),
    [langFilter]
  );

  const filteredTutorials = useMemo(
    () =>
      langFilter === 'all'
        ? TUTORIALS
        : TUTORIALS.filter((t) => t.targetLanguage === 'all' || t.targetLanguage === langFilter),
    [langFilter]
  );

  const filteredExercises = useMemo(
    () =>
      langFilter === 'all'
        ? EXERCISES
        : EXERCISES.filter((e) => e.targetLanguage === langFilter),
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
      if (langFilter !== 'all' && err.targetLanguage !== 'all' && err.targetLanguage !== langFilter) {
        return false;
      }
      if (!q) return true;
      return (
        err.code.toLowerCase().includes(q) ||
        err.title.toLowerCase().includes(q) ||
        err.cause.toLowerCase().includes(q)
      );
    });
  }, [errQuery, langFilter]);

  const copySnippet = (id: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1200);
  };

  const verifyExercise = (ex: ProgrammingExercise) => {
    const res = validateForProfile(
      currentEditorCode,
      ex.targetLanguage,
      nationalLanguageId,
      variant.id
    );
    const errors = res.diagnostics.filter((d) => d.severity === 'error');
    if (errors.length > 0) {
      setExerciseFeedback((prev) => ({
        ...prev,
        [ex.id]: {
          ok: false,
          message: `Erro L${errors[0].line}: ${errors[0].message}`,
        },
      }));
      return;
    }

    if (!res.program) {
      setExerciseFeedback((prev) => ({
        ...prev,
        [ex.id]: { ok: false, message: 'Não foi possível analisar o programa.' },
      }));
      return;
    }

    const vm = new MukandaVM(res.program);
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
          message: `Correcto! Desafio ${LANG_LABEL[ex.targetLanguage]} concluído.`,
        },
      }));
    } else {
      setExerciseFeedback((prev) => ({
        ...prev,
        [ex.id]: {
          ok: false,
          message: 'A saída ainda não coincide com o esperado.',
          expected: expected.join(' | '),
          actual: actual.length > 0 ? actual.join(' | ') : '(sem saída)',
        },
      }));
    }
  };

  const activeTutorial = activeTutorialId
    ? TUTORIALS.find((t) => t.id === activeTutorialId) ?? null
    : null;

  const renderLangFilterBar = (totalCount: number) => (
    <div className="sb-chip-scroll">
      <button
        type="button"
        className={`sb-chip ${langFilter === 'all' ? 'active' : ''}`}
        onClick={() => setLangFilter('all')}
      >
        Todas ({totalCount})
      </button>
      {ALL_LANGS.map((lang) => (
        <button
          key={lang}
          type="button"
          className={`sb-chip ${langFilter === lang ? 'active' : ''}`}
          onClick={() => setLangFilter(lang)}
        >
          <span className={`sb-dot sb-dot-${lang}`} style={{ width: 6, height: 6 }} />
          {LANG_LABEL[lang]}
        </button>
      ))}
    </div>
  );

  return (
    <>
      <div className="sidebar-header">
        <span>Aprendizagem</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {onOpenFullTab && (
            <button
              type="button"
              className="btn btn-sm"
              style={{ height: 22, padding: '0 7px', fontSize: 10.5 }}
              onClick={onOpenFullTab}
              title="Abrir Centro de Aprendizagem em separador amplo"
            >
              Expandir
            </button>
          )}
          <GraduationCap size={14} color="var(--accent)" />
        </div>
      </div>

      <div className="sidebar-content">
        {/* Sticky Navigation + Contextual Filter */}
        <div className="sb-sticky">
          <div className="subtab-grid" role="tablist" aria-label="Secções de aprendizagem">
            {(
              [
                ['examples', 'Exemplos'],
                ['tutorials', 'Tutoriais'],
                ['exercises', 'Exercícios'],
                ['dictionary', 'Dicionário'],
                ['errors', 'Erros'],
                ['progress', 'Progresso'],
              ] as [LearnTab, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={activeSubTab === id}
                className={`subtab-btn ${activeSubTab === id ? 'active' : ''}`}
                onClick={() => {
                  onChangeSubTab(id);
                  if (id !== 'tutorials') setActiveTutorialId(null);
                }}
              >
                {label}
              </button>
            ))}
          </div>

          {activeSubTab === 'examples' && renderLangFilterBar(CODE_EXAMPLES.length)}
          {activeSubTab === 'tutorials' && !activeTutorial && renderLangFilterBar(TUTORIALS.length)}
          {activeSubTab === 'exercises' && renderLangFilterBar(EXERCISES.length)}
          {activeSubTab === 'errors' && (
            <>
              {renderLangFilterBar(ERROR_GUIDE.length)}
              <div className="ex-search-wrap">
                <Search size={12} className="ex-search-icon" />
                <input
                  className="field-input"
                  placeholder="Filtrar erro..."
                  value={errQuery}
                  onChange={(e) => setErrQuery(e.target.value)}
                />
              </div>
            </>
          )}
          {activeSubTab === 'dictionary' && (
            <div className="ex-search-wrap">
              <Search size={12} className="ex-search-icon" />
              <input
                className="field-input"
                placeholder="Pesquisar conceito..."
                value={dictQuery}
                onChange={(e) => setDictQuery(e.target.value)}
              />
            </div>
          )}
        </div>

        {/* ---- EXAMPLES (Clean Accordions, Wrapped Code, Zero Clutter) ---- */}
        {activeSubTab === 'examples' && (
          <div className="sb-stack" style={{ gap: 6 }}>
            {filteredExamples.map((ex) => {
              const isOpen = expandedExampleId === ex.id;
              const mode = codeViewMode[ex.id] ?? 'profile';
              const shownCode = mode === 'native' ? ex.conventionalCode : ex.code;
              return (
                <div key={ex.id} className={`sb-accordion ${isOpen ? 'open' : ''}`}>
                  <button
                    type="button"
                    className="sb-acc-head"
                    onClick={() => setExpandedExampleId(isOpen ? null : ex.id)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
                      <span className={`sb-dot sb-dot-${ex.recommendedLang}`} />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="sb-acc-title">{ex.title}</div>
                        <div className="sb-acc-sub">
                          {LANG_LABEL[ex.recommendedLang]} · {ex.difficulty}
                        </div>
                      </div>
                    </div>
                    <ChevronRight size={14} className={`sb-chevron ${isOpen ? 'open' : ''}`} />
                  </button>

                  {isOpen && (
                    <div className="sb-acc-body">
                      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                        {ex.description}
                      </div>

                      <div className="subtab-strip">
                        <button
                          type="button"
                          className={`subtab-btn ${mode === 'profile' ? 'active' : ''}`}
                          onClick={() => setCodeViewMode((prev) => ({ ...prev, [ex.id]: 'profile' }))}
                        >
                          Perfil IDE
                        </button>
                        <button
                          type="button"
                          className={`subtab-btn ${mode === 'native' ? 'active' : ''}`}
                          onClick={() => setCodeViewMode((prev) => ({ ...prev, [ex.id]: 'native' }))}
                        >
                          {LANG_LABEL[ex.recommendedLang]} original
                        </button>
                      </div>

                      <pre className="sb-code-wrap">{shownCode}</pre>

                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          className="btn btn-sm btn-primary sb-inline-btn"
                          style={{ flex: 1 }}
                          onClick={() => onOpenExampleInEditor(ex)}
                        >
                          <Code2 size={12} /> Abrir em {LANG_LABEL[ex.recommendedLang]}
                        </button>
                        <button
                          className="btn btn-sm sb-icon-btn"
                          title="Copiar código"
                          onClick={() => copySnippet(ex.id, shownCode)}
                        >
                          <Copy size={12} color={copiedId === ex.id ? 'var(--status-ok)' : undefined} />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* ---- DYNAMIC STEP-BY-STEP TUTORIALS ---- */}
        {activeSubTab === 'tutorials' && !activeTutorial && (
          <div className="sb-stack" style={{ gap: 6 }}>
            {filteredTutorials.map((tut) => {
              const done = progress.completedTutorials.includes(tut.id);
              const langKey = tut.targetLanguage === 'all' ? 'python' : tut.targetLanguage;
              return (
                <div key={tut.id} className="sb-card" style={{ gap: 7 }}>
                  <div className="sb-card-header">
                    <span className={`sb-lang-badge sb-lang-${langKey}`}>
                      {tut.targetLanguage === 'all' ? 'Geral' : LANG_LABEL[tut.targetLanguage]}
                    </span>
                    <span className={`pill ${done ? 'pill-verified' : ''}`} style={{ height: 18, fontSize: 9.5 }}>
                      {done ? 'Concluído' : `${tut.steps.length} passos · ${tut.durationMin}m`}
                    </span>
                  </div>
                  <strong style={{ fontSize: 12.5, color: 'var(--text-primary)' }}>{tut.title}</strong>
                  <div className="sb-muted">{tut.summary}</div>
                  <button
                    className={`btn btn-sm sb-inline-btn ${done ? '' : 'btn-primary'}`}
                    onClick={() => {
                      setActiveTutorialId(tut.id);
                      setStepIndex(0);
                    }}
                  >
                    <Play size={11} /> {done ? 'Rever tutorial' : 'Iniciar tutorial'}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {activeSubTab === 'tutorials' && activeTutorial && (() => {
          const step = activeTutorial.steps[stepIndex];
          const isLast = stepIndex === activeTutorial.steps.length - 1;
          const isFirst = stepIndex === 0;
          const qKey = `${activeTutorial.id}-${stepIndex}`;
          const picked = quizAnswers[qKey];
          const isCorrect = step.quiz ? picked === step.quiz.correctIndex : true;
          const tutDone = progress.completedTutorials.includes(activeTutorial.id);
          const targetLang = activeTutorial.targetLanguage === 'all' ? programmingLanguage : activeTutorial.targetLanguage;

          return (
            <div className="sb-stack" style={{ gap: 7 }}>
              <button
                type="button"
                className="btn btn-sm sb-inline-btn"
                style={{ alignSelf: 'flex-start' }}
                onClick={() => setActiveTutorialId(null)}
              >
                <ArrowLeft size={12} /> Voltar
              </button>

              <div className="sb-card">
                <div className="sb-card-header">
                  <span className={`sb-lang-badge sb-lang-${targetLang}`}>
                    {LANG_LABEL[targetLang]}
                  </span>
                  <span className="pill" style={{ height: 18, fontSize: 10 }}>
                    {stepIndex + 1} / {activeTutorial.steps.length}
                  </span>
                </div>

                <div className="sb-step-dots">
                  {activeTutorial.steps.map((_, i) => (
                    <button
                      key={i}
                      type="button"
                      aria-label={`Ir para passo ${i + 1}`}
                      className={`sb-step-dot ${i < stepIndex ? 'done' : i === stepIndex ? 'active' : ''}`}
                      onClick={() => setStepIndex(i)}
                    />
                  ))}
                </div>

                <strong style={{ fontSize: 13, color: 'var(--text-primary)' }}>
                  {step.heading}
                </strong>

                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  {step.body}
                </div>

                {step.codeSnippet && (
                  <>
                    <pre className="sb-code-wrap">{step.codeSnippet}</pre>
                    <button
                      className="btn btn-sm sb-inline-btn"
                      style={{ alignSelf: 'flex-start' }}
                      onClick={() =>
                        onLoadStarterInEditor(
                          `tutorial_${activeTutorial.id}_p${stepIndex + 1}.muk`,
                          step.codeSnippet!,
                          targetLang
                        )
                      }
                    >
                      <Play size={11} /> Testar no editor
                    </button>
                  </>
                )}

                {step.conventionalSnippet && (
                  <details style={{ fontSize: 11 }}>
                    <summary style={{ cursor: 'pointer', color: 'var(--accent)', fontWeight: 600 }}>
                      Ver equivalente convencional ({LANG_LABEL[targetLang]})
                    </summary>
                    <pre className="sb-code-wrap" style={{ marginTop: 6 }}>
                      {step.conventionalSnippet}
                    </pre>
                  </details>
                )}

                {step.tip && (
                  <div className="sb-hint-box" style={{ display: 'flex', gap: 6, alignItems: 'flex-start' }}>
                    <Lightbulb size={12} color="var(--status-warn)" style={{ flexShrink: 0, marginTop: 2 }} />
                    <span>{step.tip}</span>
                  </div>
                )}

                {step.quiz && (
                  <div className="sb-quiz-box">
                    <div style={{ fontSize: 11.5, fontWeight: 600, display: 'flex', gap: 5, alignItems: 'center' }}>
                      <HelpCircle size={12} color="var(--accent)" />
                      Verificação rápida
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-primary)' }}>
                      {step.quiz.question}
                    </div>
                    <div className="sb-stack" style={{ gap: 4 }}>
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
                      <div style={{ fontSize: 11, color: isCorrect ? 'var(--status-ok)' : 'var(--status-err)', lineHeight: 1.4 }}>
                        {isCorrect ? 'Correcto! ' : 'Quase! '}
                        {step.quiz.explanation}
                      </div>
                    )}
                  </div>
                )}

                <div style={{ display: 'flex', gap: 6, marginTop: 2 }}>
                  <button
                    className="btn btn-sm sb-inline-btn"
                    style={{ flex: 1 }}
                    disabled={isFirst}
                    onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                  >
                    <ArrowLeft size={12} /> Anterior
                  </button>
                  {isLast ? (
                    <button
                      className="btn btn-sm btn-primary sb-inline-btn"
                      style={{ flex: 1.3 }}
                      onClick={() => {
                        onMarkTutorialDone(activeTutorial.id);
                        setActiveTutorialId(null);
                      }}
                    >
                      <CheckCircle2 size={12} /> {tutDone ? 'Concluído' : 'Finalizar'}
                    </button>
                  ) : (
                    <button
                      className="btn btn-sm btn-primary sb-inline-btn"
                      style={{ flex: 1.3 }}
                      onClick={() => setStepIndex((i) => Math.min(activeTutorial.steps.length - 1, i + 1))}
                    >
                      Próximo <ArrowRight size={12} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        {/* ---- EXERCISES (Clean Accordions) ---- */}
        {activeSubTab === 'exercises' && (
          <div className="sb-stack" style={{ gap: 6 }}>
            {filteredExercises.map((ex) => {
              const done = progress.completedExercises.includes(ex.id);
              const isOpen = expandedExerciseId === ex.id;
              const fb = exerciseFeedback[ex.id];
              const showHint = Boolean(openHints[ex.id]);

              return (
                <div key={ex.id} className={`sb-accordion ${isOpen ? 'open' : ''}`}>
                  <button
                    type="button"
                    className="sb-acc-head"
                    onClick={() => setExpandedExerciseId(isOpen ? null : ex.id)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
                      <span className={`sb-dot ${done ? 'sb-dot-verified' : `sb-dot-${ex.targetLanguage}`}`} />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="sb-acc-title">{ex.title}</div>
                        <div className="sb-acc-sub">
                          {LANG_LABEL[ex.targetLanguage]} · {done ? 'Resolvido' : ex.difficulty}
                        </div>
                      </div>
                    </div>
                    <ChevronRight size={14} className={`sb-chevron ${isOpen ? 'open' : ''}`} />
                  </button>

                  {isOpen && (
                    <div className="sb-acc-body">
                      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', whiteSpace: 'pre-line', lineHeight: 1.5 }}>
                        {ex.prompt}
                      </div>

                      <div className="sb-var-row" style={{ fontSize: 10.5 }}>
                        <span style={{ color: 'var(--text-muted)' }}>Saída:</span>
                        <strong style={{ color: 'var(--status-ok)' }}>{ex.expectedOutputLines.join(' ↵ ')}</strong>
                      </div>

                      {showHint && (
                        <div className="sb-hint-box">
                          <code>{ex.hint}</code>
                        </div>
                      )}

                      <div style={{ display: 'flex', gap: 5 }}>
                        <button
                          className="btn btn-sm sb-inline-btn"
                          style={{ flex: 1 }}
                          onClick={() => onLoadStarterInEditor(`${ex.id}.muk`, ex.starterCode, ex.targetLanguage)}
                        >
                          Carregar
                        </button>
                        <button
                          className="btn btn-sm sb-icon-btn"
                          title={showHint ? 'Ocultar dica' : 'Mostrar dica'}
                          onClick={() => setOpenHints((prev) => ({ ...prev, [ex.id]: !showHint }))}
                        >
                          <Lightbulb size={12} color={showHint ? 'var(--status-warn)' : undefined} />
                        </button>
                        <button
                          className="btn btn-sm btn-primary sb-inline-btn"
                          style={{ flex: 1 }}
                          onClick={() => verifyExercise(ex)}
                        >
                          Verificar
                        </button>
                      </div>

                      {fb && (
                        <div className={`notice-banner ${fb.ok ? 'ok' : 'err'}`} style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: 11 }}>
                          <span>{fb.message}</span>
                          {fb.expected && (
                            <div style={{ fontSize: 10.5, fontFamily: 'var(--font-mono)' }}>
                              <div>Esperado: {fb.expected}</div>
                              <div>Obtido:   {fb.actual}</div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* ---- DICTIONARY (Clean Accordions) ---- */}
        {activeSubTab === 'dictionary' && (
          <div className="sb-stack" style={{ gap: 6 }}>
            {filteredDict.map((item) => {
              const isOpen = expandedDictTerm === item.term;
              return (
                <div key={item.term} className={`sb-accordion ${isOpen ? 'open' : ''}`}>
                  <button
                    type="button"
                    className="sb-acc-head"
                    onClick={() => setExpandedDictTerm(isOpen ? null : item.term)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0, flex: 1 }}>
                      <BookOpen size={12} color="var(--accent)" style={{ flexShrink: 0 }} />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="sb-acc-title">{item.term}</div>
                        <div className="sb-acc-sub">
                          {item.kimbunduKeyword ? `${item.kimbunduKeyword} · ` : ''}{item.category}
                        </div>
                      </div>
                    </div>
                    <ChevronRight size={14} className={`sb-chevron ${isOpen ? 'open' : ''}`} />
                  </button>

                  {isOpen && (
                    <div className="sb-acc-body">
                      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                        {item.definition}
                      </div>
                      <div className="sb-lang-grid">
                        {ALL_LANGS.map((lang) => (
                          <div
                            key={lang}
                            className={`sb-lang-cell ${lang === programmingLanguage ? 'active' : ''}`}
                            title={`${LANG_LABEL[lang]}: ${item.syntaxByLang[lang]}`}
                          >
                            <span className="sb-lang-cell-head">{LANG_LABEL[lang]}</span>
                            <code>{item.syntaxByLang[lang]}</code>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* ---- ERROR GUIDE (Clean Accordions) ---- */}
        {activeSubTab === 'errors' && (
          <div className="sb-stack" style={{ gap: 6 }}>
            {filteredErrors.map((err) => {
              const isOpen = expandedErrCode === err.code || focusedErrorCode === err.code;
              return (
                <div
                  key={err.code}
                  className={`sb-accordion ${isOpen ? 'open' : ''}`}
                >
                  <button
                    type="button"
                    className="sb-acc-head"
                    onClick={() => setExpandedErrCode(isOpen ? null : err.code)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0, flex: 1 }}>
                      <AlertCircle size={13} color="var(--status-err)" style={{ flexShrink: 0 }} />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="sb-acc-title">{err.title}</div>
                        <div className="sb-acc-sub">{err.code}</div>
                      </div>
                    </div>
                    <ChevronRight size={14} className={`sb-chevron ${isOpen ? 'open' : ''}`} />
                  </button>

                  {isOpen && (
                    <div className="sb-acc-body">
                      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                        {err.cause}
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-primary)' }}>
                        <strong>Correcção:</strong> {err.howToFix}
                      </div>
                      <pre className="sb-code-wrap sb-diff-bad">{err.badExample}</pre>
                      <pre className="sb-code-wrap sb-diff-good">{err.goodExample}</pre>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* ---- PROGRESS ---- */}
        {activeSubTab === 'progress' && (
          <div className="sb-stack">
            <div className="sb-card">
              <div className="sb-card-header">
                <span className="sb-card-title">
                  <Award size={14} color="var(--accent)" />
                  Progresso Geral
                </span>
              </div>

              <div className="sb-kpi-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
                <div className="sb-kpi">
                  <span className="sb-kpi-label">Tutoriais</span>
                  <span className="sb-kpi-value">{progress.completedTutorials.length}/{TUTORIALS.length}</span>
                </div>
                <div className="sb-kpi">
                  <span className="sb-kpi-label">Exercícios</span>
                  <span className="sb-kpi-value">{progress.completedExercises.length}/{EXERCISES.length}</span>
                </div>
                <div className="sb-kpi">
                  <span className="sb-kpi-label">Execuções</span>
                  <span className="sb-kpi-value">{progress.totalRuns}</span>
                </div>
              </div>

              <ProgressBar
                value={progress.completedTutorials.length}
                max={TUTORIALS.length}
                label="Tutoriais concluídos"
              />
              <ProgressBar
                value={progress.completedExercises.length}
                max={EXERCISES.length}
                label="Exercícios resolvidos"
              />
            </div>

            <div className="sb-card">
              <div className="sb-card-title">Por Linguagem</div>
              <div className="sb-stack" style={{ gap: 8 }}>
                {ALL_LANGS.map((lang) => {
                  const langEx = EXERCISES.filter((e) => e.targetLanguage === lang);
                  const doneCount = langEx.filter((e) => progress.completedExercises.includes(e.id)).length;
                  return (
                    <ProgressBar
                      key={lang}
                      value={doneCount}
                      max={Math.max(1, langEx.length)}
                      label={`${LANG_LABEL[lang]} (${doneCount}/${langEx.length})`}
                    />
                  );
                })}
              </div>
              {onResetProgress && (
                <button className="btn btn-sm sb-inline-btn" onClick={onResetProgress} style={{ marginTop: 4 }}>
                  <RotateCcw size={12} /> Reiniciar progresso
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </>
  );
};
