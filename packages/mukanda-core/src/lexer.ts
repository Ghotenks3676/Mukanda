import { buildKeywordMap, normalizeKeyword } from './lexicon.js';
import type { Diagnostic, NationalLanguageVariant, Token } from './types.js';

export interface LexResult {
  tokens: Token[];
  diagnostics: Diagnostic[];
}

const TWO_CHAR_OPS = new Set([
  '==',
  '!=',
  '<=',
  '>=',
  '&&',
  '||',
  '..',
  '++',
  '--',
  '+=',
  '-=',
  '*=',
  '/=',
]);
const ONE_CHAR_OPS = new Set(['+', '-', '*', '/', '%', '=', '<', '>', '!']);
const PUNCT_CHARS = new Set(['(', ')', '{', '}', '[', ']', ',', ':', ';', '.', '$']);

export function tokenize(source: string, variant: NationalLanguageVariant): LexResult {
  const keywordMap = buildKeywordMap(variant);
  const tokens: Token[] = [];
  const diagnostics: Diagnostic[] = [];

  let idx = 0;
  let line = 1;
  let column = 1;

  const peek = (offset = 0) => source[idx + offset] ?? '';
  const advance = () => {
    const ch = source[idx] ?? '';
    idx++;
    if (ch === '\n') {
      line++;
      column = 1;
    } else {
      column++;
    }
    return ch;
  };

  while (idx < source.length) {
    const ch = peek();

    // Spaces and tabs
    if (ch === ' ' || ch === '\t' || ch === '\r') {
      advance();
      continue;
    }

    // Newlines
    if (ch === '\n') {
      const startCol = column;
      const startLine = line;
      advance();
      tokens.push({
        type: 'NEWLINE',
        value: '\n',
        span: { line: startLine, column: startCol, endLine: startLine, endColumn: startCol + 1 },
      });
      continue;
    }

    // Line comments (# or //)
    if (ch === '#' || (ch === '/' && peek(1) === '/')) {
      const startLine = line;
      const startCol = column;
      let commentVal = '';
      while (idx < source.length && peek() !== '\n') {
        commentVal += advance();
      }
      tokens.push({
        type: 'COMMENT',
        value: commentVal,
        span: { line: startLine, column: startCol, endLine: line, endColumn: column },
      });
      continue;
    }

    // Block comments /* ... */
    if (ch === '/' && peek(1) === '*') {
      const startLine = line;
      const startCol = column;
      let commentVal = advance() + advance();
      let closed = false;
      while (idx < source.length) {
        if (peek() === '*' && peek(1) === '/') {
          commentVal += advance() + advance();
          closed = true;
          break;
        }
        commentVal += advance();
      }
      if (!closed) {
        diagnostics.push({
          id: `lex-comment-${startLine}-${startCol}`,
          severity: 'error',
          code: 'E_LEX_COMMENT',
          message: 'Comentário de bloco não foi fechado com "*/".',
          explanation: 'Um comentário iniciado com "/*" precisa terminar com "*/" antes do fim do ficheiro.',
          suggestion: 'Adicione "*/" no final do comentário.',
          line: startLine,
          column: startCol,
          endLine: line,
          endColumn: column,
        });
      } else {
        tokens.push({
          type: 'COMMENT',
          value: commentVal,
          span: { line: startLine, column: startCol, endLine: line, endColumn: column },
        });
      }
      continue;
    }

    // Strings ("..." or '...')
    if (ch === '"' || ch === "'") {
      const quote = ch;
      const startLine = line;
      const startCol = column;
      advance();
      let value = '';
      let closed = false;
      while (idx < source.length) {
        const curr = peek();
        if (curr === '\n') {
          break;
        }
        if (curr === '\\') {
          advance();
          const esc = advance();
          if (esc === 'n') value += '\n';
          else if (esc === 't') value += '\t';
          else if (esc === 'r') value += '\r';
          else value += esc;
          continue;
        }
        if (curr === quote) {
          advance();
          closed = true;
          break;
        }
        value += advance();
      }
      if (!closed) {
        diagnostics.push({
          id: `lex-str-${startLine}-${startCol}`,
          severity: 'error',
          code: 'E_LEX_STRING',
          message: `Texto iniciado com ${quote} não foi fechado antes do fim da linha.`,
          explanation: 'Toda cadeia de texto precisa de aspas de abertura e de fecho na mesma linha.',
          suggestion: `Feche o texto com ${quote} no final da frase.`,
          line: startLine,
          column: startCol,
          endLine: line,
          endColumn: column,
        });
      }
      tokens.push({
        type: 'STRING',
        value,
        span: { line: startLine, column: startCol, endLine: line, endColumn: column },
      });
      continue;
    }

    // Numbers (being careful not to swallow '..' range operator)
    if (/[0-9]/.test(ch)) {
      const startLine = line;
      const startCol = column;
      let numStr = '';
      while (idx < source.length && /[0-9]/.test(peek())) {
        numStr += advance();
      }
      if (peek() === '.' && peek(1) !== '.' && /[0-9]/.test(peek(1))) {
        numStr += advance();
        while (idx < source.length && /[0-9]/.test(peek())) {
          numStr += advance();
        }
      }
      tokens.push({
        type: 'NUMBER',
        value: numStr,
        span: { line: startLine, column: startCol, endLine: line, endColumn: column },
      });
      continue;
    }

    // Identifiers & Keywords (Unicode letters)
    if (/[\p{L}_]/u.test(ch)) {
      const startLine = line;
      const startCol = column;
      let word = '';
      while (idx < source.length && /[\p{L}\p{N}_]/u.test(peek())) {
        word += advance();
      }
      const concept = keywordMap.get(normalizeKeyword(word));
      tokens.push({
        type: concept ? 'KEYWORD' : 'IDENT',
        value: word,
        concept,
        span: { line: startLine, column: startCol, endLine: line, endColumn: column },
      });
      continue;
    }

    // Two-character operators
    const two = ch + peek(1);
    if (TWO_CHAR_OPS.has(two)) {
      const startLine = line;
      const startCol = column;
      advance();
      advance();
      tokens.push({
        type: 'OP',
        value: two,
        span: { line: startLine, column: startCol, endLine: line, endColumn: column },
      });
      continue;
    }

    // Single-character operators
    if (ONE_CHAR_OPS.has(ch)) {
      const startLine = line;
      const startCol = column;
      advance();
      tokens.push({
        type: 'OP',
        value: ch,
        span: { line: startLine, column: startCol, endLine: line, endColumn: column },
      });
      continue;
    }

    // Punctuation
    if (PUNCT_CHARS.has(ch)) {
      const startLine = line;
      const startCol = column;
      advance();
      tokens.push({
        type: 'PUNCT',
        value: ch,
        span: { line: startLine, column: startCol, endLine: line, endColumn: column },
      });
      continue;
    }

    // Unknown character
    const badLine = line;
    const badCol = column;
    const badChar = advance();
    diagnostics.push({
      id: `lex-char-${badLine}-${badCol}`,
      severity: 'error',
      code: 'E_LEX_CHAR',
      message: `Carácter inesperado "${badChar}" na linha ${badLine}.`,
      explanation: 'Este símbolo não faz parte da sintaxe reconhecida pelo motor Múkanda.',
      suggestion: 'Remova o carácter inválido ou coloque-o dentro de aspas caso seja texto.',
      line: badLine,
      column: badCol,
      endLine: badLine,
      endColumn: badCol + 1,
    });
  }

  tokens.push({
    type: 'EOF',
    value: '',
    span: { line, column, endLine: line, endColumn: column },
  });

  return { tokens, diagnostics };
}
