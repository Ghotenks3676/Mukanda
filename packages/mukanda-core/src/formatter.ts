import { buildKeywordMap, normalizeKeyword } from './lexicon.js';
import type { NationalLanguageVariant } from './types.js';

/**
 * Strips quoted string literals and line comments (`#` or `//`) so block-delimiter
 * checks never get fooled by punctuation like `kusoneka("nota:")` or `// abre {`.
 */
function stripStringsAndComments(line: string): string {
  let out = '';
  let inQuote: '"' | "'" | null = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuote) {
      if (ch === '\\') {
        i++;
        continue;
      }
      if (ch === inQuote) {
        inQuote = null;
        out += '""';
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      inQuote = ch;
      continue;
    }
    if (ch === '#' || (ch === '/' && line[i + 1] === '/')) {
      break;
    }
    out += ch;
  }
  return out.trim();
}

/**
 * Formats Múkanda source code cleanly respecting both brace blocks ({ ... })
 * and national-language keyword blocks (kuyantika ... kuzuba, mbe ... mukua ... kuzuba).
 */
export function formatMukandaCode(
  source: string,
  variant: NationalLanguageVariant,
  tabSize = 2
): string {
  const kwMap = buildKeywordMap(variant);
  const indentUnit = ' '.repeat(tabSize);
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let depth = 0;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (trimmed === '') {
      if (out.length > 0 && out[out.length - 1] !== '') {
        out.push('');
      }
      continue;
    }

    const codeOnly = stripStringsAndComments(trimmed);
    const firstWordMatch = codeOnly.match(/^[\p{L}_][\p{L}\p{N}_]*/u);
    const firstWord = firstWordMatch ? normalizeKeyword(firstWordMatch[0]) : '';
    const firstConcept = firstWord ? kwMap.get(firstWord) : undefined;

    const startsWithCloseBrace = codeOnly.startsWith('}');
    const isMiddleOrEnd =
      startsWithCloseBrace ||
      firstConcept === 'END' ||
      firstConcept === 'ELSE' ||
      firstConcept === 'ELIF';

    if (isMiddleOrEnd) {
      depth = Math.max(0, depth - 1);
    }

    out.push(indentUnit.repeat(depth) + trimmed);

    // Determine whether this line opens a block using code without strings/comments
    const endsWithOpenBrace = codeOnly.endsWith('{');
    const lastWordMatch = codeOnly.match(/([\p{L}_][\p{L}\p{N}_]*)\s*$/u);
    const lastWord = lastWordMatch ? normalizeKeyword(lastWordMatch[1]) : '';
    const lastConcept = lastWord ? kwMap.get(lastWord) : undefined;

    const opensBlock =
      endsWithOpenBrace ||
      lastConcept === 'START' ||
      codeOnly.endsWith(':') ||
      (firstConcept === 'ELSE' && !startsWithCloseBrace && codeOnly !== '');

    if (opensBlock) {
      depth++;
    }
  }

  while (out.length > 0 && out[out.length - 1] === '') {
    out.pop();
  }
  return out.join('\n') + '\n';
}
