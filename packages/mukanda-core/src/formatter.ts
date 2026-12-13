import { buildKeywordMap, normalizeKeyword } from './lexicon.js';
import type { NationalLanguageVariant } from './types.js';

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
      // Avoid multiple consecutive blank lines
      if (out.length > 0 && out[out.length - 1] !== '') {
        out.push('');
      }
      continue;
    }

    const firstWordMatch = trimmed.match(/^[\p{L}_][\p{L}\p{N}_]*/u);
    const firstWord = firstWordMatch ? normalizeKeyword(firstWordMatch[0]) : '';
    const firstConcept = firstWord ? kwMap.get(firstWord) : undefined;

    const startsWithCloseBrace = trimmed.startsWith('}');
    const isMiddleOrEnd =
      startsWithCloseBrace ||
      firstConcept === 'END' ||
      firstConcept === 'ELSE' ||
      firstConcept === 'ELIF';

    if (isMiddleOrEnd) {
      depth = Math.max(0, depth - 1);
    }

    out.push(indentUnit.repeat(depth) + trimmed);

    // Determine whether this line opens a block
    const endsWithOpenBrace = trimmed.endsWith('{');
    const lastWordMatch = trimmed.match(/([\p{L}_][\p{L}\p{N}_]*)\s*$/u);
    const lastWord = lastWordMatch ? normalizeKeyword(lastWordMatch[1]) : '';
    const lastConcept = lastWord ? kwMap.get(lastWord) : undefined;

    const opensBlock =
      endsWithOpenBrace ||
      lastConcept === 'START' ||
      trimmed.endsWith(':') ||
      (firstConcept === 'ELSE' && !startsWithCloseBrace);

    if (opensBlock) {
      depth++;
    }
  }

  while (out.length > 0 && out[out.length - 1] === '') {
    out.pop();
  }
  return out.join('\n') + '\n';
}
