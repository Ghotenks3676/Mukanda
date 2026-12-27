import React, { useEffect, useImperativeHandle, useRef } from 'react';
import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completionKeymap,
  type Completion,
  type CompletionContext,
} from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import {
  HighlightStyle,
  StreamLanguage,
  bracketMatching,
  indentOnInput,
  syntaxHighlighting,
} from '@codemirror/language';
import { forceLinting, linter, type Diagnostic as CmDiagnostic } from '@codemirror/lint';
import { highlightSelectionMatches, openSearchPanel, search, searchKeymap } from '@codemirror/search';
import { Compartment, EditorState, RangeSetBuilder, StateEffect, StateField } from '@codemirror/state';
import {
  Decoration,
  type DecorationSet,
  EditorView,
  GutterMarker,
  gutter,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from '@codemirror/view';
import { tags } from '@lezer/highlight';
import {
  BUILTIN_LIBRARIES,
  buildKeywordMap,
  getTargetLanguageGrammar,
  normalizeKeyword,
} from '@mukanda/core';
import type { Diagnostic, NationalLanguageVariant, ProgrammingLanguageId } from '@mukanda/core';
import { getFileExtension, isMukandaFile } from '../utils/fileTypes';

export interface MukandaEditorHandle {
  insertAtCursor: (text: string, cursorOffsetBack?: number) => void;
  revealLine: (line: number) => void;
  openSearch: () => void;
  focus: () => void;
}

interface Props {
  value: string;
  fileName?: string;
  variant: NationalLanguageVariant;
  programmingLanguage: ProgrammingLanguageId;
  diagnostics: Diagnostic[];
  breakpoints: number[];
  activeDebugLine: number | null;
  activeDependencies: string[];
  fontSize: number;
  tabSize: number;
  wordWrap?: boolean;
  showLineNumbers?: boolean;
  themeId: 'kisoneku-dark' | 'mukanda-oled' | 'luanda-light';
  onChange: (nextValue: string) => void;
  onToggleBreakpoint: (line: number) => void;
  onCursorChange?: (line: number, col: number) => void;
  onSaveShortcut?: () => void;
  onRunShortcut?: () => void;
  onFormatShortcut?: () => void;
}

const setDebugLineEffect = StateEffect.define<number | null>();
const setBreakpointsEffect = StateEffect.define<number[]>();

class BreakpointMarker extends GutterMarker {
  readonly active: boolean;
  constructor(active: boolean) {
    super();
    this.active = active;
  }
  toDOM() {
    const span = document.createElement('span');
    span.className = this.active ? 'cm-breakpoint-dot' : 'cm-breakpoint-empty';
    span.title = this.active ? 'Remover ponto de paragem' : 'Activar ponto de paragem';
    return span;
  }
}

const debugLineField = StateField.define<DecorationSet>({
  create() {
    return Decoration.none;
  },
  update(decos, tr) {
    for (const eff of tr.effects) {
      if (eff.is(setDebugLineEffect)) {
        if (eff.value === null || eff.value < 1 || eff.value > tr.state.doc.lines) {
          return Decoration.none;
        }
        const lineObj = tr.state.doc.line(eff.value);
        return Decoration.set([
          Decoration.line({ class: 'cm-debug-line' }).range(lineObj.from),
        ]);
      }
    }
    return decos.map(tr.changes);
  },
  provide: (f) => EditorView.decorations.from(f),
});

const mukandaHighlightDark = HighlightStyle.define([
  { tag: tags.keyword, color: '#79B2FF', fontWeight: '600' },
  { tag: tags.controlKeyword, color: '#9CC7FF', fontWeight: '600' },
  { tag: tags.typeName, color: '#6AC4B2' },
  { tag: tags.bool, color: '#E2AC6B', fontWeight: '600' },
  { tag: tags.string, color: '#8CCAA5' },
  { tag: tags.number, color: '#E2AC6B' },
  { tag: tags.comment, color: '#6F7A8B', fontStyle: 'italic' },
  { tag: tags.operator, color: '#A6B8D0' },
  { tag: tags.variableName, color: '#E6EAF0' },
]);

const mukandaHighlightLight = HighlightStyle.define([
  { tag: tags.keyword, color: '#2563EB', fontWeight: '600' },
  { tag: tags.controlKeyword, color: '#1D4ED8', fontWeight: '600' },
  { tag: tags.typeName, color: '#0F766E' },
  { tag: tags.bool, color: '#B45309', fontWeight: '600' },
  { tag: tags.string, color: '#15803D' },
  { tag: tags.number, color: '#B45309' },
  { tag: tags.comment, color: '#707B8C', fontStyle: 'italic' },
  { tag: tags.operator, color: '#475569' },
  { tag: tags.variableName, color: '#14181F' },
]);

function createMukandaStreamLanguage(
  variant: NationalLanguageVariant,
  programmingLanguage: ProgrammingLanguageId
) {
  const kwMap = buildKeywordMap(variant);
  const grammar = getTargetLanguageGrammar(programmingLanguage);
  const supportedConcepts = new Set(grammar.supportedConcepts);
  const nativeTypesSet = new Set(grammar.nativeTypes.map(normalizeKeyword));
  const nativeKwSet =
    programmingLanguage === 'csharp'
      ? new Set(grammar.nativeKeywords.map(normalizeKeyword))
      : new Set<string>();
  const stdlibSet =
    programmingLanguage === 'csharp'
      ? new Set(grammar.stdlibIdentifiers.map(normalizeKeyword))
      : new Set<string>();
  const csControlSet = new Set(['if', 'else', 'for', 'foreach', 'while', 'do', 'switch', 'case', 'break', 'continue', 'return']);

  return StreamLanguage.define({
    token(stream) {
      if (stream.eatSpace()) return null;
      if (programmingLanguage === 'python' && stream.match(/^#.*/)) return 'comment';
      if (programmingLanguage !== 'python' && stream.match(/^\/\/.*/)) return 'comment';
      if (programmingLanguage === 'csharp' && stream.match(/^\$"(?:[^"\\]|\\.)*"?/)) {
        return 'string';
      }
      if (stream.match(/^"(?:[^"\\]|\\.)*"?/) || stream.match(/^'(?:[^'\\]|\\.)*'?/)) {
        return 'string';
      }
      if (stream.match(/^[0-9]+(?:\.[0-9]+)?/)) return 'number';
      if (stream.match(/^(==|!=|<=|>=|&&|\|\||\.\.|\+\+|--|\+=|-=|\*=|\/=|[+\-*/%=<>!])/)) return 'operator';
      if (stream.match(/^[\p{L}_][\p{L}\p{N}_]*/u)) {
        const word = normalizeKeyword(stream.current());
        if (programmingLanguage === 'csharp') {
          if (word === 'true' || word === 'false') return 'bool';
          if (nativeTypesSet.has(word)) return 'typeName';
          if (csControlSet.has(word)) return 'controlKeyword';
          if (nativeKwSet.has(word) || stdlibSet.has(word)) return 'keyword';
        }
        const concept = kwMap.get(word);
        if (concept && supportedConcepts.has(concept)) {
          if (concept === 'TRUE' || concept === 'FALSE') return 'bool';
          if (concept === 'TYPE_NUM' || concept === 'TYPE_TEXT' || concept === 'TYPE_BOOL') return 'typeName';
          if (['IF', 'ELIF', 'ELSE', 'WHILE', 'FOR', 'BREAK', 'CONTINUE', 'RETURN'].includes(concept)) {
            return 'controlKeyword';
          }
          return 'keyword';
        }
        if (nativeTypesSet.has(word)) return 'typeName';
        return 'variableName';
      }
      stream.next();
      return null;
    },
  });
}

function createSimpleTextLanguage(ext: string) {
  if (ext === 'json' || ext === 'jsonc') {
    return StreamLanguage.define({
      token(stream) {
        if (stream.eatSpace()) return null;
        if (stream.match(/^"(?:[^"\\]|\\.)*"(?=\s*:)/)) return 'keyword';
        if (stream.match(/^"(?:[^"\\]|\\.)*"?/)) return 'string';
        if (stream.match(/^-?[0-9]+(?:\.[0-9]+)?/)) return 'number';
        if (stream.match(/^(true|false|null)\b/)) return 'bool';
        if (stream.match(/^\/\/.*/)) return 'comment';
        stream.next();
        return null;
      },
    });
  }
  if (ext === 'md' || ext === 'mdx') {
    return StreamLanguage.define({
      token(stream) {
        if (stream.sol() && stream.match(/^#{1,6}\s.*/)) return 'keyword';
        if (stream.match(/^`[^`]+`/)) return 'string';
        if (stream.match(/^\*\*[^*]+\*\*/)) return 'controlKeyword';
        stream.next();
        return null;
      },
    });
  }
  return StreamLanguage.define({
    token(stream) {
      stream.skipToEnd();
      return null;
    },
  });
}

export const MukandaCodeEditor = React.forwardRef<MukandaEditorHandle, Props>(function MukandaCodeEditor(
  {
    value,
    fileName = '',
    variant,
    programmingLanguage,
    diagnostics,
    breakpoints,
    activeDebugLine,
    activeDependencies,
    fontSize,
    tabSize,
    wordWrap = false,
    showLineNumbers = true,
    themeId,
    onChange,
    onToggleBreakpoint,
    onCursorChange,
    onSaveShortcut,
    onRunShortcut,
    onFormatShortcut,
  },
  ref
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);

  const langCompartment = useRef(new Compartment());
  const themeCompartment = useRef(new Compartment());
  const completionCompartment = useRef(new Compartment());
  const lintCompartment = useRef(new Compartment());
  const tabCompartment = useRef(new Compartment());
  const wrapCompartment = useRef(new Compartment());
  const lineNumCompartment = useRef(new Compartment());

  const callbacksRef = useRef({
    onChange,
    onToggleBreakpoint,
    onCursorChange,
    onSaveShortcut,
    onRunShortcut,
    onFormatShortcut,
  });
  callbacksRef.current = {
    onChange,
    onToggleBreakpoint,
    onCursorChange,
    onSaveShortcut,
    onRunShortcut,
    onFormatShortcut,
  };

  const isMukFile = !fileName || isMukandaFile(fileName);
  const fileExt = getFileExtension(fileName);

  const diagnosticsRef = useRef<Diagnostic[]>(isMukFile ? diagnostics : []);
  diagnosticsRef.current = isMukFile ? diagnostics : [];

  const breakpointsRef = useRef<number[]>(breakpoints);
  breakpointsRef.current = breakpoints;

  const makeLanguageExtension = (
    muk: boolean,
    ext: string,
    v: NationalLanguageVariant,
    lang: ProgrammingLanguageId
  ) => (muk ? createMukandaStreamLanguage(v, lang) : createSimpleTextLanguage(ext));

  const makeCompletionExtension = (
    muk: boolean,
    v: NationalLanguageVariant,
    lang: ProgrammingLanguageId,
    deps: string[]
  ) => {
    if (!muk) {
      return [];
    }
    const grammar = getTargetLanguageGrammar(lang);
    const supported = new Set(grammar.supportedConcepts);

    const buildSnippet = (concept: string, keyword: string): string => {
      const semi = lang === 'csharp' ? ';' : '';
      if (concept === 'IF') {
        if (lang === 'python') return `${keyword} condicao:\n  `;
        if (lang === 'visualg') return `${keyword} condicao kuyantika\n  \nkuzuba`;
        return lang === 'csharp' ? `${keyword} (condicao) {\n  \n}` : `${keyword} (condicao) {\n  \n}`;
      }
      if (concept === 'WHILE') {
        if (lang === 'python') return `${keyword} condicao:\n  `;
        if (lang === 'visualg') return `${keyword} condicao kuyantika\n  \nkuzuba`;
        return `${keyword} (condicao) {\n  \n}`;
      }
      if (concept === 'FOR') {
        if (lang === 'python') return `${keyword} i = 1..5:\n  `;
        if (lang === 'visualg') return `${keyword} i = 1..5 kuyantika\n  \nkuzuba`;
        return `${keyword} i = 1..5 {\n  \n}`;
      }
      if (concept === 'FUNC') {
        if (lang === 'python') return `${keyword} nome():\n  `;
        if (lang === 'visualg') return `${keyword} nome() kuyantika\n  \nkuzuba`;
        return `${keyword} nome() {\n  \n}`;
      }
      if (concept === 'OUTPUT') return `${keyword}("...")${semi}`;
      if (concept === 'VAR' && lang !== 'python') return `${keyword} nome = 0${semi}`;
      return keyword;
    };

    const completionSource = (context: CompletionContext) => {
      const word = context.matchBefore(/[\p{L}_][\p{L}\p{N}_]*/u);
      if (!word && !context.explicit) return null;

      const options: Completion[] =
        lang === 'csharp'
          ? (() => {
              const kw = (c: string) => v.terms.find((t) => t.concept === c)?.keyword ?? c.toLowerCase();
              const tNum = kw('TYPE_NUM');
              const tText = kw('TYPE_TEXT');
              const tBool = kw('TYPE_BOOL');
              return [
                { label: kw('OUTPUT'), apply: `${kw('OUTPUT')}($"");`, type: 'function', detail: 'Escrever (C#)', boost: 4 },
                { label: kw('INPUT'), apply: `${kw('INPUT')}("")`, type: 'function', detail: 'Ler (C#)', boost: 3 },
                { label: kw('IMPORT'), apply: `${kw('IMPORT')} "System";`, type: 'keyword', detail: 'Importar namespace (C#)', boost: 3 },
                { label: kw('PROGRAM'), apply: `${kw('PROGRAM')} "MeuApp"\n{\n  \n}`, type: 'keyword', detail: 'Bloco principal (C#)', boost: 3 },
                { label: kw('IF'), apply: `${kw('IF')} (condicao)\n{\n  \n}`, type: 'keyword', detail: 'Condição (C#)', boost: 3 },
                { label: kw('ELIF'), apply: `${kw('ELIF')} (condicao)\n{\n  \n}`, type: 'keyword', detail: 'Alternativa (C#)', boost: 2 },
                { label: kw('ELSE'), apply: `${kw('ELSE')}\n{\n  \n}`, type: 'keyword', detail: 'Caso contrário (C#)', boost: 2 },
                { label: kw('FOR'), apply: `${kw('FOR')} (${tNum} i = 1; i <= 5; i++)\n{\n  \n}`, type: 'keyword', detail: 'Ciclo 3 partes (C#)', boost: 3 },
                { label: kw('WHILE'), apply: `${kw('WHILE')} (condicao)\n{\n  \n}`, type: 'keyword', detail: 'Ciclo enquanto (C#)', boost: 2 },
                { label: kw('FUNC'), apply: `${kw('FUNC')} ${tNum} Nome(${tNum} a)\n{\n  ${kw('RETURN')} a;\n}`, type: 'keyword', detail: 'Método tipado (C#)', boost: 3 },
                { label: kw('CONST'), apply: `${kw('CONST')} ${tNum} MAX = 10;`, type: 'keyword', detail: 'Constante (C#)', boost: 2 },
                { label: kw('VAR'), apply: `${kw('VAR')} nome = 0;`, type: 'keyword', detail: 'Variável (C#)', boost: 2 },
                { label: tNum, apply: `${tNum} x = 0;`, type: 'type', detail: 'Tipo numérico (C#)', boost: 3 },
                { label: tText, apply: `${tText} texto = "";`, type: 'type', detail: 'Tipo texto (C#)', boost: 3 },
                { label: tBool, apply: `${tBool} ok = ${kw('TRUE')};`, type: 'type', detail: 'Tipo lógico (C#)', boost: 2 },
                { label: kw('RETURN'), apply: `${kw('RETURN')} `, type: 'keyword', detail: 'Retornar (C#)', boost: 2 },
                { label: kw('BREAK'), apply: `${kw('BREAK')};`, type: 'keyword', detail: 'Interromper (C#)', boost: 2 },
                { label: kw('CONTINUE'), apply: `${kw('CONTINUE')};`, type: 'keyword', detail: 'Continuar (C#)', boost: 2 },
                { label: kw('TRUE'), type: 'keyword', detail: 'Verdadeiro (C#)', boost: 2 },
                { label: kw('FALSE'), type: 'keyword', detail: 'Falso (C#)', boost: 2 },
                { label: 'Math.Sqrt', apply: 'Math.Sqrt(x)', type: 'function', detail: 'Raiz quadrada (.NET)', boost: 1 },
                { label: 'Math.Pow', apply: 'Math.Pow(a, b)', type: 'function', detail: 'Potência (.NET)', boost: 1 },
              ];
            })()
          : v.terms
              .filter((t) => supported.has(t.concept))
              .map((t) => ({
                label: t.keyword,
                apply: buildSnippet(t.concept, t.keyword),
                type: 'keyword',
                detail: `${t.meaningPt} · ${grammar.name}`,
                info: `${t.example} (${t.validationStatus === 'verified' ? 'Verificado' : 'Proposto'})`,
                boost: 2,
              }));

      if (lang !== 'visualg') {
        for (const lib of BUILTIN_LIBRARIES) {
          const active = deps.includes(lib.id);
          for (const fn of lib.functions) {
            options.push({
              label: fn.name,
              type: 'function',
              detail: `${lib.id}${active ? '' : ' (requer importar)'}`,
              info: `${fn.signature} — ${fn.description}`,
              boost: active ? 1 : -1,
            });
          }
        }
      }

      // Also collect variables/functions declared in current document
      const text = context.state.doc.toString();
      const identMatches = new Set<string>();
      const regex = /\b[\p{L}_][\p{L}\p{N}_]{1,32}\b/gu;
      let m: RegExpExecArray | null;
      while ((m = regex.exec(text)) !== null) {
        identMatches.add(m[0]);
      }
      for (const id of identMatches) {
        if (!v.terms.some((t) => t.keyword === id)) {
          options.push({ label: id, type: 'variable', detail: 'no ficheiro' });
        }
      }

      return {
        from: word ? word.from : context.pos,
        options,
      };
    };

    return autocompletion({
      override: [completionSource],
      activateOnTyping: true,
    });
  };

  const makeThemeExtension = (size: number, tId: Props['themeId']) => {
    const isLight = tId === 'luanda-light';
    return [
      EditorView.theme(
        {
          '&': { fontSize: `${size}px` },
          '.cm-scroller': { fontFamily: 'var(--font-mono)', lineHeight: '1.6' },
          '.cm-content': { caretColor: 'var(--accent)', padding: '12px 0' },
          '.cm-cursor': { borderLeftColor: 'var(--accent)', borderLeftWidth: '2px' },
          '.cm-selectionBackground, ::selection': {
            backgroundColor: 'var(--accent-soft) !important',
          },
          '.cm-tooltip.cm-tooltip-autocomplete': {
            backgroundColor: 'var(--bg-elevated)',
            border: '1px solid var(--border-strong)',
            color: 'var(--text-primary)',
            borderRadius: '6px',
          },
        },
        { dark: !isLight }
      ),
      syntaxHighlighting(isLight ? mukandaHighlightLight : mukandaHighlightDark),
    ];
  };

  useEffect(() => {
    if (!containerRef.current) return;

    const breakpointField = StateField.define<number[]>({
      create: () => breakpointsRef.current,
      update(val, tr) {
        for (const eff of tr.effects) {
          if (eff.is(setBreakpointsEffect)) return eff.value;
        }
        return val;
      },
    });

    const bpGutter = gutter({
      class: 'cm-breakpoints-gutter',
      markers: (view) => {
        const bps = new Set(view.state.field(breakpointField));
        const builder = new RangeSetBuilder<GutterMarker>();
        for (let ln = 1; ln <= view.state.doc.lines; ln++) {
          const lineInfo = view.state.doc.line(ln);
          builder.add(lineInfo.from, lineInfo.from, new BreakpointMarker(bps.has(ln)));
        }
        return builder.finish();
      },
      domEventHandlers: {
        mousedown(view, line) {
          const ln = view.state.doc.lineAt(line.from).number;
          callbacksRef.current.onToggleBreakpoint(ln);
          return true;
        },
      },
    });

    const lintSource = linter((view) => {
      const cmDiags: CmDiagnostic[] = [];
      for (const d of diagnosticsRef.current) {
        const ln = Math.min(Math.max(1, d.line), view.state.doc.lines);
        const lineObj = view.state.doc.line(ln);
        const from = Math.min(lineObj.from + Math.max(0, d.column - 1), lineObj.to);
        const to = Math.min(
          Math.max(from + 1, lineObj.from + Math.max(d.column, d.endColumn - 1)),
          lineObj.to
        );
        cmDiags.push({
          from: Math.min(from, to),
          to: Math.max(from, to),
          severity: d.severity,
          message: `${d.message}\n${d.suggestion}`,
        });
      }
      return cmDiags;
    });

    const customKeymap = keymap.of([
      {
        key: 'Mod-s',
        run: () => {
          callbacksRef.current.onSaveShortcut?.();
          return true;
        },
      },
      {
        key: 'F5',
        run: () => {
          callbacksRef.current.onRunShortcut?.();
          return true;
        },
      },
      {
        key: 'Shift-Alt-f',
        run: () => {
          callbacksRef.current.onFormatShortcut?.();
          return true;
        },
      },
      indentWithTab,
      ...closeBracketsKeymap,
      ...defaultKeymap,
      ...historyKeymap,
      ...searchKeymap,
      ...completionKeymap,
    ]);

    const state = EditorState.create({
      doc: value,
      extensions: [
        breakpointField,
        bpGutter,
        lineNumCompartment.current.of(showLineNumbers ? lineNumbers() : []),
        wrapCompartment.current.of(wordWrap ? EditorView.lineWrapping : []),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        history(),
        indentOnInput(),
        bracketMatching(),
        closeBrackets(),
        highlightSelectionMatches(),
        search({ top: true }),
        debugLineField,
        tabCompartment.current.of(EditorState.tabSize.of(tabSize)),
        langCompartment.current.of(makeLanguageExtension(isMukFile, fileExt, variant, programmingLanguage)),
        completionCompartment.current.of(
          makeCompletionExtension(isMukFile, variant, programmingLanguage, activeDependencies)
        ),
        themeCompartment.current.of(makeThemeExtension(fontSize, themeId)),
        lintCompartment.current.of(lintSource),
        customKeymap,
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            callbacksRef.current.onChange(update.state.doc.toString());
          }
          if (update.selectionSet || update.docChanged) {
            const head = update.state.selection.main.head;
            const ln = update.state.doc.lineAt(head);
            callbacksRef.current.onCursorChange?.(ln.number, head - ln.from + 1);
          }
        }),
      ],
    });

    const view = new EditorView({
      state,
      parent: containerRef.current,
    });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, []);

  // Sync external document value changes (tab switches, formatting, restore history)
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const currentText = view.state.doc.toString();
    if (currentText !== value) {
      view.dispatch({
        changes: { from: 0, to: currentText.length, insert: value },
      });
    }
  }, [value]);

  // Reconfigure language, autocomplete & force lint refresh when file type, target language, variant or deps change
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: [
        langCompartment.current.reconfigure(
          makeLanguageExtension(isMukFile, fileExt, variant, programmingLanguage)
        ),
        completionCompartment.current.reconfigure(
          makeCompletionExtension(isMukFile, variant, programmingLanguage, activeDependencies)
        ),
      ],
    });
    forceLinting(view);
  }, [isMukFile, fileExt, variant, programmingLanguage, activeDependencies]);

  // Force lint refresh immediately whenever diagnostics change (e.g. after switching language)
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    forceLinting(view);
  }, [diagnostics]);

  // Reconfigure font size, theme, tabSize, wordWrap, and lineNumbers
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: [
        themeCompartment.current.reconfigure(makeThemeExtension(fontSize, themeId)),
        tabCompartment.current.reconfigure(EditorState.tabSize.of(tabSize)),
        wrapCompartment.current.reconfigure(wordWrap ? EditorView.lineWrapping : []),
        lineNumCompartment.current.reconfigure(showLineNumbers ? lineNumbers() : []),
      ],
    });
  }, [fontSize, themeId, tabSize, wordWrap, showLineNumbers]);

  // Update active debug line highlight
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: setDebugLineEffect.of(activeDebugLine),
    });
    if (activeDebugLine !== null && activeDebugLine >= 1 && activeDebugLine <= view.state.doc.lines) {
      const lineObj = view.state.doc.line(activeDebugLine);
      view.dispatch({
        effects: EditorView.scrollIntoView(lineObj.from, { y: 'center' }),
      });
    }
  }, [activeDebugLine]);

  // Update breakpoints gutter
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: setBreakpointsEffect.of(breakpoints),
    });
  }, [breakpoints]);

  useImperativeHandle(ref, () => ({
    insertAtCursor(text: string, cursorOffsetBack = 0) {
      const view = viewRef.current;
      if (!view) return;
      const { from, to } = view.state.selection.main;
      const nextPos = Math.max(from, from + text.length - cursorOffsetBack);
      view.dispatch({
        changes: { from, to, insert: text },
        selection: { anchor: nextPos },
      });
      view.focus();
    },
    revealLine(line: number) {
      const view = viewRef.current;
      if (!view) return;
      const safeLine = Math.min(Math.max(1, line), view.state.doc.lines);
      const lineObj = view.state.doc.line(safeLine);
      view.dispatch({
        selection: { anchor: lineObj.from },
        effects: EditorView.scrollIntoView(lineObj.from, { y: 'center' }),
      });
      view.focus();
    },
    openSearch() {
      const view = viewRef.current;
      if (!view) return;
      openSearchPanel(view);
    },
    focus() {
      viewRef.current?.focus();
    },
  }));

  return <div className="editor-mount" ref={containerRef} />;
});
