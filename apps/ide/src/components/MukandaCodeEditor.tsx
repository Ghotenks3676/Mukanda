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
  ViewPlugin,
  type ViewUpdate,
  WidgetType,
  gutter,
  highlightActiveLine,
  highlightActiveLineGutter,
  hoverTooltip,
  keymap,
  lineNumbers,
} from '@codemirror/view';
import { tags } from '@lezer/highlight';
import {
  BUILTIN_LIBRARIES,
  CONCEPT_DESCRIPTIONS,
  buildKeywordMap,
  getKeywordForConcept,
  getTargetLanguageGrammar,
  normalizeKeyword,
} from '@mukanda/core';
import type {
  Diagnostic,
  LexiconTerm,
  NationalLanguageVariant,
  ProgrammingLanguageId,
  SemanticConcept,
} from '@mukanda/core';
import { getFileExtension, isMukandaFile } from '../utils/fileTypes';
import { createConventionalLanguage } from '../editor/syntaxModes';
import { getIdeTheme } from '../themes/ideThemes';
import type { IdeThemeId } from '../types/ide';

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
  showInlineHints?: boolean;
  themeId: IdeThemeId;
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

const ideSyntaxHighlight = HighlightStyle.define([
  { tag: [tags.keyword, tags.definitionKeyword, tags.modifier, tags.moduleKeyword], color: 'var(--syn-keyword)', fontWeight: '500' },
  { tag: [tags.controlKeyword, tags.operatorKeyword], color: 'var(--syn-control)', fontWeight: '500' },
  { tag: [tags.typeName, tags.standard(tags.typeName)], color: 'var(--syn-type)' },
  { tag: [tags.className, tags.definition(tags.className), tags.namespace], color: 'var(--syn-class)', fontWeight: '500' },
  { tag: [tags.function(tags.variableName), tags.function(tags.propertyName), tags.definition(tags.function(tags.variableName))], color: 'var(--syn-fn)' },
  { tag: [tags.variableName, tags.definition(tags.variableName), tags.local(tags.variableName)], color: 'var(--syn-var)' },
  { tag: [tags.propertyName, tags.attributeName], color: 'var(--syn-prop)' },
  { tag: [tags.string, tags.special(tags.string), tags.docString, tags.regexp], color: 'var(--syn-string)' },
  { tag: [tags.number, tags.integer, tags.float], color: 'var(--syn-number)' },
  { tag: [tags.bool, tags.null, tags.atom], color: 'var(--syn-bool)', fontWeight: '600' },
  { tag: [tags.comment, tags.lineComment, tags.blockComment, tags.docComment], color: 'var(--syn-comment)', fontStyle: 'italic' },
  { tag: [tags.operator, tags.compareOperator, tags.arithmeticOperator, tags.logicOperator, tags.updateOperator], color: 'var(--syn-op)' },
  { tag: [tags.punctuation, tags.bracket, tags.brace, tags.paren, tags.separator], color: 'var(--syn-punct)' },
  { tag: [tags.meta, tags.annotation, tags.processingInstruction], color: 'var(--syn-meta)' },
  { tag: [tags.labelName, tags.special(tags.variableName)], color: 'var(--syn-attr)' },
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

  return StreamLanguage.define<{ inBlockComment: boolean }>({
    startState() {
      return { inBlockComment: false };
    },
    token(stream, state) {
      if (state.inBlockComment) {
        while (!stream.eol()) {
          if (stream.match('*/')) {
            state.inBlockComment = false;
            break;
          }
          stream.next();
        }
        return 'comment';
      }
      if (stream.eatSpace()) return null;
      if (programmingLanguage === 'python' && stream.match(/^#.*/)) return 'comment';
      if (programmingLanguage !== 'python' && stream.match(/^\/\/.*/)) return 'comment';
      if (programmingLanguage !== 'python' && stream.match('/*')) {
        state.inBlockComment = true;
        while (!stream.eol()) {
          if (stream.match('*/')) {
            state.inBlockComment = false;
            break;
          }
          stream.next();
        }
        return 'comment';
      }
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
        if (stream.match(/^\s*\(/, false)) return 'function';
        return 'variableName';
      }
      stream.next();
      return null;
    },
  });
}

function createSimpleTextLanguage(ext: string) {
  const mode = createConventionalLanguage(ext);
  if (mode) return mode;
  return StreamLanguage.define({
    token(stream) {
      stream.skipToEnd();
      return null;
    },
  });
}

const SHORT_CONCEPT_HINTS: Record<SemanticConcept, string> = {
  PROGRAM: 'programa',
  START: 'início',
  END: 'fim',
  VAR: 'var',
  CONST: 'const',
  OUTPUT: 'escrever',
  INPUT: 'ler',
  IF: 'se',
  ELIF: 'senão se',
  ELSE: 'senão',
  WHILE: 'enquanto',
  FOR: 'para',
  FUNC: 'função',
  RETURN: 'retornar',
  BREAK: 'parar',
  CONTINUE: 'continuar',
  TRUE: 'verdadeiro',
  FALSE: 'falso',
  AND: 'e',
  NOT: 'não',
  IMPORT: 'importar',
  TYPE_NUM: 'número',
  TYPE_TEXT: 'texto',
  TYPE_BOOL: 'lógico',
};

const MAX_VISIBLE_INLAY_HINTS = 120;
const IDENT_CHAR_RE = /[\p{L}\p{N}_]/u;
const IDENT_START_RE = /[\p{L}_]/u;

class InlayHintWidget extends WidgetType {
  readonly text: string;
  constructor(text: string) {
    super();
    this.text = text;
  }
  eq(other: InlayHintWidget) {
    return other.text === this.text;
  }
  toDOM() {
    const span = document.createElement('span');
    span.className = 'cm-muk-inlay-hint';
    span.setAttribute('aria-hidden', 'true');
    span.textContent = `→ ${this.text}`;
    return span;
  }
  ignoreEvent() {
    return true;
  }
}

interface VisibleKeywordMatch {
  from: number;
  to: number;
  word: string;
  concept: SemanticConcept;
}

function isInsideBlockCommentBefore(
  state: EditorState,
  pos: number,
  programmingLanguage: ProgrammingLanguageId
): boolean {
  if (programmingLanguage === 'python' || pos <= 0) return false;
  const prefix = state.doc.sliceString(0, Math.min(pos, 120000));
  let inBlock = false;
  let inString: '"' | "'" | null = null;
  for (let i = 0; i < prefix.length; i++) {
    const ch = prefix[i];
    const next = prefix[i + 1];
    if (inBlock) {
      if (ch === '*' && next === '/') {
        inBlock = false;
        i++;
      }
      continue;
    }
    if (inString) {
      if (ch === '\\') {
        i++;
      } else if (ch === inString || ch === '\n') {
        inString = null;
      }
      continue;
    }
    if (ch === '/' && next === '/') {
      const nl = prefix.indexOf('\n', i + 2);
      if (nl === -1) break;
      i = nl;
      continue;
    }
    if (ch === '/' && next === '*') {
      inBlock = true;
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      inString = ch;
    }
  }
  return inBlock;
}

function collectVisibleKeywords(
  state: EditorState,
  from: number,
  to: number,
  kwMap: Map<string, SemanticConcept>,
  supportedConcepts: Set<SemanticConcept>,
  programmingLanguage: ProgrammingLanguageId
): VisibleKeywordMatch[] {
  const matches: VisibleKeywordMatch[] = [];
  const text = state.doc.sliceString(from, to);
  const isPython = programmingLanguage === 'python';
  let inBlockComment = isInsideBlockCommentBefore(state, from, programmingLanguage);
  let inLineComment = false;
  let inString: '"' | "'" | null = null;

  let i = 0;
  while (i < text.length && matches.length < MAX_VISIBLE_INLAY_HINTS) {
    const ch = text[i];
    const next = text[i + 1];

    if (inLineComment) {
      if (ch === '\n') inLineComment = false;
      i++;
      continue;
    }
    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i += 2;
        continue;
      }
      i++;
      continue;
    }
    if (inString) {
      if (ch === '\\') {
        i += 2;
        continue;
      }
      if (ch === inString || ch === '\n') {
        inString = null;
      }
      i++;
      continue;
    }

    if (isPython && ch === '#') {
      inLineComment = true;
      i++;
      continue;
    }
    if (!isPython && ch === '/' && next === '/') {
      inLineComment = true;
      i += 2;
      continue;
    }
    if (!isPython && ch === '/' && next === '*') {
      inBlockComment = true;
      i += 2;
      continue;
    }
    if (ch === '"' || ch === "'") {
      inString = ch;
      i++;
      continue;
    }

    if (IDENT_START_RE.test(ch)) {
      const start = i;
      i++;
      while (i < text.length && IDENT_CHAR_RE.test(text[i])) {
        i++;
      }
      const rawWord = text.slice(start, i);
      const norm = normalizeKeyword(rawWord);
      const concept = kwMap.get(norm);
      if (concept && supportedConcepts.has(concept)) {
        matches.push({
          from: from + start,
          to: from + i,
          word: rawWord,
          concept,
        });
      }
      continue;
    }

    i++;
  }

  return matches;
}

function createInlayHintsExtension(
  muk: boolean,
  enabled: boolean,
  variant: NationalLanguageVariant,
  programmingLanguage: ProgrammingLanguageId
) {
  if (!muk || !enabled) return [];

  const kwMap = buildKeywordMap(variant);
  const grammar = getTargetLanguageGrammar(programmingLanguage);
  const supportedConcepts = new Set(grammar.supportedConcepts);

  const buildDecorations = (view: EditorView): DecorationSet => {
    const builder = new RangeSetBuilder<Decoration>();
    let total = 0;
    let lastEnd = -1;

    for (const range of view.visibleRanges) {
      if (total >= MAX_VISIBLE_INLAY_HINTS) break;
      const lineStart = view.state.doc.lineAt(range.from).from;
      const lineEnd = view.state.doc.lineAt(range.to).to;
      const start = Math.max(lineStart, lastEnd);
      if (start >= lineEnd) continue;
      const matches = collectVisibleKeywords(
        view.state,
        start,
        lineEnd,
        kwMap,
        supportedConcepts,
        programmingLanguage
      );
      lastEnd = lineEnd;
      for (const m of matches) {
        if (total >= MAX_VISIBLE_INLAY_HINTS) break;
        const hint = SHORT_CONCEPT_HINTS[m.concept];
        if (!hint) continue;
        if (normalizeKeyword(m.word) === normalizeKeyword(hint)) continue;
        builder.add(
          m.to,
          m.to,
          Decoration.widget({
            widget: new InlayHintWidget(hint),
            side: 1,
          })
        );
        total++;
      }
    }

    return builder.finish();
  };

  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      constructor(view: EditorView) {
        this.decorations = buildDecorations(view);
      }
      update(update: ViewUpdate) {
        if (update.docChanged || update.viewportChanged) {
          this.decorations = buildDecorations(update.view);
        }
      }
    },
    {
      decorations: (v) => v.decorations,
    }
  );
}

function isPosInsideStringOrComment(
  state: EditorState,
  pos: number,
  programmingLanguage: ProgrammingLanguageId
): boolean {
  const isPython = programmingLanguage === 'python';
  const line = state.doc.lineAt(pos);
  const beforeOnLine = state.doc.sliceString(line.from, pos);
  let inBlock = isInsideBlockCommentBefore(state, line.from, programmingLanguage);
  let inString: '"' | "'" | null = null;
  for (let i = 0; i < beforeOnLine.length; i++) {
    const ch = beforeOnLine[i];
    const next = beforeOnLine[i + 1];
    if (inBlock) {
      if (ch === '*' && next === '/') {
        inBlock = false;
        i++;
      }
      continue;
    }
    if (inString) {
      if (ch === '\\') i++;
      else if (ch === inString) inString = null;
      continue;
    }
    if (isPython && ch === '#') return true;
    if (!isPython && ch === '/' && next === '/') return true;
    if (!isPython && ch === '/' && next === '*') {
      inBlock = true;
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      inString = ch;
    }
  }
  return inBlock || inString !== null;
}

function createBilingualHoverExtension(
  muk: boolean,
  variant: NationalLanguageVariant,
  programmingLanguage: ProgrammingLanguageId
) {
  if (!muk) return [];

  const kwMap = buildKeywordMap(variant);
  const termByConcept = new Map<SemanticConcept, LexiconTerm>();
  for (const term of variant.terms) {
    termByConcept.set(term.concept, term);
  }
  const grammar = getTargetLanguageGrammar(programmingLanguage);
  const supportedConcepts = new Set(grammar.supportedConcepts);

  return hoverTooltip(
    (view, pos) => {
      const line = view.state.doc.lineAt(pos);
      const offset = pos - line.from;
      const lineText = line.text;
      if (!lineText) return null;

      let start = offset;
      let end = offset;
      if (start > 0 && !IDENT_CHAR_RE.test(lineText[start] ?? '') && IDENT_CHAR_RE.test(lineText[start - 1] ?? '')) {
        start--;
        end--;
      }
      if (!IDENT_CHAR_RE.test(lineText[start] ?? '')) return null;
      while (start > 0 && IDENT_CHAR_RE.test(lineText[start - 1])) start--;
      while (end < lineText.length && IDENT_CHAR_RE.test(lineText[end])) end++;

      const word = lineText.slice(start, end);
      const wordFrom = line.from + start;
      const wordTo = line.from + end;
      if (isPosInsideStringOrComment(view.state, wordFrom, programmingLanguage)) {
        return null;
      }

      const concept = kwMap.get(normalizeKeyword(word));
      if (!concept || !supportedConcepts.has(concept)) return null;
      const term = termByConcept.get(concept);
      const desc = CONCEPT_DESCRIPTIONS[concept];
      if (!term || !desc) return null;

      return {
        pos: wordFrom,
        end: wordTo,
        above: true,
        create() {
          const dom = document.createElement('div');
          dom.className = 'cm-muk-hover-tooltip';

          const header = document.createElement('div');
          header.className = 'cm-muk-hover-header';

          const kwEl = document.createElement('span');
          kwEl.className = 'cm-muk-hover-kw';
          kwEl.textContent = word;
          header.appendChild(kwEl);

          const statusEl = document.createElement('span');
          const statusClass =
            term.validationStatus === 'verified'
              ? 'verified'
              : term.validationStatus === 'proposed'
                ? 'proposed'
                : 'custom';
          statusEl.className = `cm-muk-hover-badge ${statusClass}`;
          statusEl.textContent =
            term.validationStatus === 'verified'
              ? 'Verificado'
              : term.validationStatus === 'proposed'
                ? 'Proposto'
                : 'Personalizado';
          header.appendChild(statusEl);
          dom.appendChild(header);

          const conceptEl = document.createElement('div');
          conceptEl.className = 'cm-muk-hover-concept';
          conceptEl.textContent = desc.label;
          dom.appendChild(conceptEl);

          const meaningEl = document.createElement('div');
          meaningEl.className = 'cm-muk-hover-meaning';
          meaningEl.textContent = term.meaningPt;
          dom.appendChild(meaningEl);

          if (term.grammaticalNote) {
            const noteEl = document.createElement('div');
            noteEl.className = 'cm-muk-hover-note';
            noteEl.textContent = term.grammaticalNote;
            dom.appendChild(noteEl);
          }

          if (term.example) {
            const exEl = document.createElement('code');
            exEl.className = 'cm-muk-hover-example';
            exEl.textContent = term.example;
            dom.appendChild(exEl);
          }

          return { dom };
        },
      };
    },
    { hoverTime: 280 }
  );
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
    showInlineHints = true,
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
  const isExternalSyncRef = useRef(false);

  const langCompartment = useRef(new Compartment());
  const themeCompartment = useRef(new Compartment());
  const completionCompartment = useRef(new Compartment());
  const lintCompartment = useRef(new Compartment());
  const tabCompartment = useRef(new Compartment());
  const wrapCompartment = useRef(new Compartment());
  const lineNumCompartment = useRef(new Compartment());
  const inlayHintsCompartment = useRef(new Compartment());
  const hoverCompartment = useRef(new Compartment());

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

    const startKw = getKeywordForConcept(v, 'START');
    const endKw = getKeywordForConcept(v, 'END');

    const buildSnippet = (concept: string, keyword: string): string => {
      const semi = lang === 'csharp' ? ';' : '';
      if (concept === 'IF') {
        if (lang === 'python') return `${keyword} condicao:\n  `;
        if (lang === 'visualg') return `${keyword} condicao ${startKw}\n  \n${endKw}`;
        return `${keyword} (condicao) {\n  \n}`;
      }
      if (concept === 'WHILE') {
        if (lang === 'python') return `${keyword} condicao:\n  `;
        if (lang === 'visualg') return `${keyword} condicao ${startKw}\n  \n${endKw}`;
        return `${keyword} (condicao) {\n  \n}`;
      }
      if (concept === 'FOR') {
        if (lang === 'python') return `${keyword} i = 1..5:\n  `;
        if (lang === 'visualg') return `${keyword} i = 1..5 ${startKw}\n  \n${endKw}`;
        return `${keyword} i = 1..5 {\n  \n}`;
      }
      if (concept === 'FUNC') {
        if (lang === 'python') return `${keyword} nome():\n  `;
        if (lang === 'visualg') return `${keyword} nome() ${startKw}\n  \n${endKw}`;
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
      const identMatches = new Map<string, string>();
      const regex = /\b[\p{L}_][\p{L}\p{N}_]{1,32}\b/gu;
      let m: RegExpExecArray | null;
      while ((m = regex.exec(text)) !== null) {
        const norm = normalizeKeyword(m[0]);
        if (!identMatches.has(norm)) identMatches.set(norm, m[0]);
      }
      const termKeywords = new Set<string>();
      for (const t of v.terms) {
        termKeywords.add(normalizeKeyword(t.keyword));
        for (const a of t.aliases) termKeywords.add(normalizeKeyword(a));
      }
      for (const [norm, id] of identMatches.entries()) {
        if (!termKeywords.has(norm)) {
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
    const isLight = getIdeTheme(tId).kind === 'light';
    return [
      EditorView.theme(
        {
          '&': { fontSize: `${size}px`, backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' },
          '.cm-scroller': { fontFamily: 'var(--font-mono)', lineHeight: '1.6' },
          '.cm-content': { caretColor: 'var(--accent)', padding: '12px 0' },
          '.cm-gutters': {
            backgroundColor: 'var(--bg-surface)',
            color: 'var(--text-muted)',
            borderRight: '1px solid var(--border-hairline)',
          },
          '.cm-activeLine': {
            backgroundColor: isLight ? 'rgba(15, 23, 42, 0.045)' : 'rgba(255, 255, 255, 0.035)',
          },
          '.cm-activeLineGutter': {
            backgroundColor: isLight ? 'rgba(15, 23, 42, 0.045)' : 'rgba(255, 255, 255, 0.035)',
            color: 'var(--text-primary)',
          },
          '.cm-cursor': { borderLeftColor: 'var(--accent)', borderLeftWidth: '2px' },
          '.cm-selectionBackground, ::selection': {
            backgroundColor: 'var(--accent-soft) !important',
          },
          '.cm-tooltip.cm-tooltip-autocomplete': {
            backgroundColor: 'var(--bg-elevated)',
            border: '1px solid var(--border-strong)',
            color: 'var(--text-primary)',
            borderRadius: '10px',
          },
        },
        { dark: !isLight }
      ),
      syntaxHighlighting(ideSyntaxHighlight),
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
        inlayHintsCompartment.current.of(
          createInlayHintsExtension(isMukFile, showInlineHints, variant, programmingLanguage)
        ),
        hoverCompartment.current.of(
          createBilingualHoverExtension(isMukFile, variant, programmingLanguage)
        ),
        themeCompartment.current.of(makeThemeExtension(fontSize, themeId)),
        lintCompartment.current.of(lintSource),
        customKeymap,
        EditorView.updateListener.of((update) => {
          if (update.docChanged && !isExternalSyncRef.current) {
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
  // without marking newly opened/switched files as dirty!
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const normalizedValue = value.replace(/\r\n/g, '\n');
    const currentText = view.state.doc.toString();
    if (currentText !== normalizedValue) {
      isExternalSyncRef.current = true;
      try {
        view.dispatch({
          changes: { from: 0, to: currentText.length, insert: normalizedValue },
        });
      } finally {
        isExternalSyncRef.current = false;
      }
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
        hoverCompartment.current.reconfigure(
          createBilingualHoverExtension(isMukFile, variant, programmingLanguage)
        ),
      ],
    });
    forceLinting(view);
  }, [isMukFile, fileExt, variant, programmingLanguage, activeDependencies]);

  // Toggle inlay hints instantaneously via Compartment without recreating EditorView
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: inlayHintsCompartment.current.reconfigure(
        createInlayHintsExtension(isMukFile, showInlineHints, variant, programmingLanguage)
      ),
    });
  }, [isMukFile, showInlineHints, variant, programmingLanguage]);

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
