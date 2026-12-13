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
import { linter, type Diagnostic as CmDiagnostic } from '@codemirror/lint';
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
import { BUILTIN_LIBRARIES, buildKeywordMap, normalizeKeyword } from '@mukanda/core';
import type { Diagnostic, NationalLanguageVariant } from '@mukanda/core';

export interface MukandaEditorHandle {
  insertAtCursor: (text: string, cursorOffsetBack?: number) => void;
  revealLine: (line: number) => void;
  openSearch: () => void;
  focus: () => void;
}

interface Props {
  value: string;
  variant: NationalLanguageVariant;
  diagnostics: Diagnostic[];
  breakpoints: number[];
  activeDebugLine: number | null;
  activeDependencies: string[];
  fontSize: number;
  tabSize: number;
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
  { tag: tags.keyword, color: '#38BDF8', fontWeight: '600' },
  { tag: tags.controlKeyword, color: '#60A5FA', fontWeight: '600' },
  { tag: tags.typeName, color: '#2DD4BF' },
  { tag: tags.bool, color: '#F59E0B', fontWeight: '600' },
  { tag: tags.string, color: '#A7F3D0' },
  { tag: tags.number, color: '#FBBF24' },
  { tag: tags.comment, color: '#64748B', fontStyle: 'italic' },
  { tag: tags.operator, color: '#93C5FD' },
  { tag: tags.variableName, color: '#E2E8F0' },
]);

const mukandaHighlightLight = HighlightStyle.define([
  { tag: tags.keyword, color: '#0369A1', fontWeight: '600' },
  { tag: tags.controlKeyword, color: '#1D4ED8', fontWeight: '600' },
  { tag: tags.typeName, color: '#0F766E' },
  { tag: tags.bool, color: '#B45309', fontWeight: '600' },
  { tag: tags.string, color: '#047857' },
  { tag: tags.number, color: '#B45309' },
  { tag: tags.comment, color: '#64748B', fontStyle: 'italic' },
  { tag: tags.operator, color: '#1E40AF' },
  { tag: tags.variableName, color: '#0F172A' },
]);

function createMukandaStreamLanguage(variant: NationalLanguageVariant) {
  const kwMap = buildKeywordMap(variant);
  return StreamLanguage.define({
    token(stream) {
      if (stream.eatSpace()) return null;
      if (stream.match(/^#.*/) || stream.match(/^\/\/.*/)) return 'comment';
      if (stream.match(/^"(?:[^"\\]|\\.)*"?/) || stream.match(/^'(?:[^'\\]|\\.)*'?/)) {
        return 'string';
      }
      if (stream.match(/^[0-9]+(?:\.[0-9]+)?/)) return 'number';
      if (stream.match(/^(==|!=|<=|>=|&&|\|\||\.\.|[+\-*/%=<>!])/)) return 'operator';
      if (stream.match(/^[\p{L}_][\p{L}\p{N}_]*/u)) {
        const word = normalizeKeyword(stream.current());
        const concept = kwMap.get(word);
        if (!concept) return 'variableName';
        if (concept === 'TRUE' || concept === 'FALSE') return 'bool';
        if (concept === 'TYPE_NUM' || concept === 'TYPE_TEXT' || concept === 'TYPE_BOOL') return 'typeName';
        if (['IF', 'ELIF', 'ELSE', 'WHILE', 'FOR', 'BREAK', 'CONTINUE', 'RETURN'].includes(concept)) {
          return 'controlKeyword';
        }
        return 'keyword';
      }
      stream.next();
      return null;
    },
  });
}

export const MukandaCodeEditor = React.forwardRef<MukandaEditorHandle, Props>(function MukandaCodeEditor(
  {
    value,
    variant,
    diagnostics,
    breakpoints,
    activeDebugLine,
    activeDependencies,
    fontSize,
    tabSize,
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

  const diagnosticsRef = useRef<Diagnostic[]>(diagnostics);
  diagnosticsRef.current = diagnostics;

  const breakpointsRef = useRef<number[]>(breakpoints);
  breakpointsRef.current = breakpoints;

  const makeCompletionExtension = (v: NationalLanguageVariant, deps: string[]) => {
    const completionSource = (context: CompletionContext) => {
      const word = context.matchBefore(/[\p{L}_][\p{L}\p{N}_]*/u);
      if (!word && !context.explicit) return null;

      const options: Completion[] = v.terms.map((t) => ({
        label: t.keyword,
        type: 'keyword',
        detail: t.meaningPt,
        info: `${t.example} (${t.validationStatus === 'verified' ? 'Verificado' : 'Proposto'})`,
        boost: 2,
      }));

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
          '.cm-content': { caretColor: 'var(--accent-cyan)', padding: '8px 0' },
          '.cm-cursor': { borderLeftColor: 'var(--accent-cyan)', borderLeftWidth: '2px' },
          '.cm-selectionBackground, ::selection': {
            backgroundColor: 'rgba(44, 177, 216, 0.24) !important',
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
        lineNumbers(),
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
        langCompartment.current.of(createMukandaStreamLanguage(variant)),
        completionCompartment.current.of(makeCompletionExtension(variant, activeDependencies)),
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

  // Reconfigure language & autocomplete when national language variant or deps change
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: [
        langCompartment.current.reconfigure(createMukandaStreamLanguage(variant)),
        completionCompartment.current.reconfigure(makeCompletionExtension(variant, activeDependencies)),
      ],
    });
  }, [variant, activeDependencies]);

  // Reconfigure font size, theme, and tabSize
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: [
        themeCompartment.current.reconfigure(makeThemeExtension(fontSize, themeId)),
        tabCompartment.current.reconfigure(EditorState.tabSize.of(tabSize)),
      ],
    });
  }, [fontSize, themeId, tabSize]);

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
