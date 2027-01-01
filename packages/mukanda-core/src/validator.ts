import { DEFAULT_NATIONAL_LANGUAGES, findVariant, normalizeKeyword } from './lexicon.js';
import { tokenize } from './lexer.js';
import { parseSource } from './parser.js';
import { getTargetLanguageGrammar } from './profiles.js';
import type {
  Diagnostic,
  LexiconTerm,
  NationalLanguagePack,
  NationalLanguageVariant,
  ProgrammingLanguageId,
  SemanticConcept,
  Token,
} from './types.js';
import type { ProgramAST } from './ast.js';

export interface ProfileValidationResult {
  tokens: Token[];
  program: ProgramAST | null;
  diagnostics: Diagnostic[];
  profileLabel: string;
}

function getNationalLanguageAndVariant(
  nationalLanguageId: string,
  variantId: string,
  packs: NationalLanguagePack[] = DEFAULT_NATIONAL_LANGUAGES
): { language: NationalLanguagePack; variant: NationalLanguageVariant } {
  const language =
    packs.find((l) => l.id === nationalLanguageId) ??
    packs[0] ??
    DEFAULT_NATIONAL_LANGUAGES[0];
  const found = findVariant(packs, language.id, variantId);
  const variant = found ? found.variant : language.variants[0];
  return { language, variant };
}

/**
 * Builds a lookup map of keywords belonging to OTHER national languages or variants
 * so we can detect accidental mixing of national language vocabularies.
 */
function findForeignNationalKeyword(
  identValue: string,
  activeLangId: string,
  activeVariantId: string,
  packs: NationalLanguagePack[] = DEFAULT_NATIONAL_LANGUAGES
): { langName: string; variantName: string; concept: SemanticConcept; activeEquivalent?: string } | null {
  const norm = normalizeKeyword(identValue);
  const active = getNationalLanguageAndVariant(activeLangId, activeVariantId, packs);
  const activeKeywords = new Set(
    active.variant.terms.flatMap((t: LexiconTerm) => [
      normalizeKeyword(t.keyword),
      ...t.aliases.map(normalizeKeyword),
    ])
  );

  // If it's valid in the active variant, it's not foreign.
  if (activeKeywords.has(norm)) {
    return null;
  }

  for (const pack of packs) {
    for (const variant of pack.variants) {
      if (pack.id === activeLangId && variant.id === activeVariantId) continue;
      for (const term of variant.terms) {
        const matches =
          normalizeKeyword(term.keyword) === norm ||
          term.aliases.some((a: string) => normalizeKeyword(a) === norm);
        if (matches) {
          const activeTerm = active.variant.terms.find((t: LexiconTerm) => t.concept === term.concept);
          return {
            langName: pack.name,
            variantName: variant.name,
            concept: term.concept,
            activeEquivalent: activeTerm?.keyword,
          };
        }
      }
    }
  }
  return null;
}

/**
 * Validates source code against the active composite profile:
 * (ProgrammingLanguageId + NationalLanguage + Variant).
 *
 * - Tokenizes with the active national language variant.
 * - Rejects constructs exclusive to other target programming languages.
 * - Rejects keywords from other national languages/variants.
 * - Runs the Múkanda AST parser and merges all diagnostics with line/column/suggestion.
 */
export function validateForProfile(
  source: string,
  programmingLanguage: ProgrammingLanguageId,
  nationalLanguageId: string,
  variantId: string,
  projectDependencies: string[] = [],
  packs: NationalLanguagePack[] = DEFAULT_NATIONAL_LANGUAGES
): ProfileValidationResult {
  const grammar = getTargetLanguageGrammar(programmingLanguage);
  const { language: natLang, variant } = getNationalLanguageAndVariant(
    nationalLanguageId,
    variantId,
    packs
  );

  const profileLabel = `${grammar.name} · ${natLang.name} · ${variant.name}`;
  const lexResult = tokenize(source, variant);
  const diagnostics: Diagnostic[] = [...lexResult.diagnostics];

  const forbiddenMap = new Map(
    grammar.forbiddenConstructs.map((rule) => [normalizeKeyword(rule.token), rule])
  );
  const nativeAllowed = new Set([
    ...grammar.nativeKeywords.map(normalizeKeyword),
    ...grammar.nativeTypes.map(normalizeKeyword),
    ...grammar.stdlibIdentifiers.map(normalizeKeyword),
  ]);

  let diagCounter = 0;
  const nextId = () => `prof-${++diagCounter}`;

  for (let i = 0; i < lexResult.tokens.length; i++) {
    const tok = lexResult.tokens[i];

    // 0. Check comment syntax per target language
    if (tok.type === 'COMMENT') {
      if (programmingLanguage === 'python' && (tok.value.startsWith('//') || tok.value.startsWith('/*'))) {
        diagnostics.push({
          id: nextId(),
          severity: 'error',
          code: 'CROSS_TARGET_COMMENT',
          message: 'Sintaxe de comentário incompatível com Python ("//" ou "/* */").',
          explanation: 'Em Python, comentários iniciam com "#". Comentários "//" pertencem a C#, VisuAlg ou Portugol Studio.',
          suggestion: 'Substitua "//" por "#".',
          line: tok.span.line,
          column: tok.span.column,
          endLine: tok.span.endLine,
          endColumn: tok.span.endColumn,
        });
      } else if (programmingLanguage !== 'python' && tok.value.startsWith('#')) {
        diagnostics.push({
          id: nextId(),
          severity: 'error',
          code: 'CROSS_TARGET_COMMENT',
          message: `Sintaxe de comentário "#" incompatível com ${grammar.name}.`,
          explanation: `Comentários com "#" são exclusivos de Python; em ${grammar.name} utilize "//".`,
          suggestion: 'Substitua "#" por "//".',
          line: tok.span.line,
          column: tok.span.column,
          endLine: tok.span.endLine,
          endColumn: tok.span.endColumn,
        });
      }
      continue;
    }

    // 1. Check forbidden cross-target-language constructs on IDENT tokens
    //    (Strings and comments are already excluded by the lexer)
    if (tok.type === 'IDENT') {
      const norm = normalizeKeyword(tok.value);
      const forbidden = forbiddenMap.get(norm);
      if (forbidden) {
        diagnostics.push({
          id: nextId(),
          severity: 'error',
          code: 'CROSS_TARGET_CONSTRUCT',
          message: `Instrução incompatível com ${grammar.name}: "${tok.value}".`,
          explanation: forbidden.reason,
          suggestion: forbidden.suggestion,
          line: tok.span.line,
          column: tok.span.column,
          endLine: tok.span.endLine,
          endColumn: tok.span.endColumn,
        });
        continue;
      }

      // 2. Check foreign national language / variant keywords
      //    Skip if it's a native keyword/type/stdlib of the target language
      if (!nativeAllowed.has(norm)) {
        const foreign = findForeignNationalKeyword(
          tok.value,
          natLang.id,
          variant.id,
          packs
        );
        if (foreign) {
          const equivHint = foreign.activeEquivalent
            ? ` Utilize "${foreign.activeEquivalent}" no perfil activo (${natLang.name} · ${variant.name}).`
            : '';
          diagnostics.push({
            id: nextId(),
            severity: 'error',
            code: 'FOREIGN_NATIONAL_KEYWORD',
            message: `Palavra-chave "${tok.value}" pertence a ${foreign.langName} (${foreign.variantName}), não ao perfil activo.`,
            explanation: `O perfil activo é ${profileLabel}. Misturar vocabulários de diferentes línguas nacionais ou variantes não é permitido.`,
            suggestion: `Substitua "${tok.value}" pelo termo correspondente do perfil activo.${equivHint}`,
            line: tok.span.line,
            column: tok.span.column,
            endLine: tok.span.endLine,
            endColumn: tok.span.endColumn,
          });
        }
      }
    }

    // 3. Check target-language concept support (handled cleanly, avoiding duplicate parser errors for PROGRAM/VAR/CONST/START/END/IMPORT)
    if (tok.type === 'KEYWORD' && tok.concept) {
      if (
        !grammar.supportedConcepts.includes(tok.concept) &&
        !['PROGRAM', 'VAR', 'CONST', 'START', 'END', 'IMPORT'].includes(tok.concept)
      ) {
        diagnostics.push({
          id: nextId(),
          severity: 'error',
          code: 'UNSUPPORTED_CONCEPT_IN_TARGET',
          message: `O comando "${tok.value}" (${tok.concept}) não é suportado em ${grammar.name}.`,
          explanation: `A linguagem de destino ${grammar.name} não possui suporte nativo para esta construção.`,
          suggestion: `Remova "${tok.value}" ou seleccione uma linguagem de destino que suporte esta funcionalidade (ex: Python ou C#).`,
          line: tok.span.line,
          column: tok.span.column,
          endLine: tok.span.endLine,
          endColumn: tok.span.endColumn,
        });
      }
    }

    // 4. Check VisuAlg-specific assignment operator `<-` in other languages
    //    Ensure `<` and `-` are directly adjacent on the same line so `a < -5` is never flagged!
    const nextTok = lexResult.tokens[i + 1];
    if (
      tok.type === 'OP' &&
      tok.value === '<' &&
      nextTok?.type === 'OP' &&
      nextTok?.value === '-' &&
      tok.span.endLine === nextTok.span.line &&
      tok.span.endColumn === nextTok.span.column &&
      programmingLanguage !== 'visualg'
    ) {
      diagnostics.push({
        id: nextId(),
        severity: 'error',
        code: 'VISUALG_ASSIGNMENT_IN_OTHER_TARGET',
        message: `Operador de atribuição "<-" é exclusivo de VisuAlg e inválido em ${grammar.name}.`,
        explanation: `Em ${grammar.name}, a atribuição de variáveis utiliza "=".`,
        suggestion: 'Substitua "<-" por "=".',
        line: tok.span.line,
        column: tok.span.column,
        endLine: nextTok.span.endLine,
        endColumn: nextTok.span.endColumn,
      });
    }

    // 5. Check semicolons in Python / VisuAlg
    if (
      tok.type === 'PUNCT' &&
      tok.value === ';' &&
      (programmingLanguage === 'python' || programmingLanguage === 'visualg')
    ) {
      diagnostics.push({
        id: nextId(),
        severity: 'error',
        code: 'UNEXPECTED_SEMICOLON',
        message: `Ponto e vírgula ";" não é válido em ${grammar.name}.`,
        explanation: `${grammar.name} delimita instruções por quebra de linha, não por ";".`,
        suggestion: 'Remova o ";" no final da instrução.',
        line: tok.span.line,
        column: tok.span.column,
        endLine: tok.span.endLine,
        endColumn: tok.span.endColumn,
      });
    }
  }

  // 6. Run AST parser (avoid duplicate lex diagnostics)
  const parseResult = parseSource(source, variant, programmingLanguage, projectDependencies);
  const existingKeys = new Set(diagnostics.map((d) => `${d.code}:${d.line}:${d.column}`));
  for (const d of parseResult.diagnostics) {
    const key = `${d.code}:${d.line}:${d.column}`;
    if (!existingKeys.has(key)) {
      diagnostics.push(d);
      existingKeys.add(key);
    }
  }

  return {
    tokens: lexResult.tokens,
    program: parseResult.ast,
    diagnostics,
    profileLabel,
  };
}
