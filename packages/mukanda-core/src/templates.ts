import type { Expr, ProgramAST, Stmt } from './ast.js';
import { getKeywordForConcept } from './lexicon.js';
import { parseSource } from './parser.js';
import type { NationalLanguageVariant, ProgrammingLanguageId } from './types.js';

/**
 * Generates an idiomatic localized starter program tailored to BOTH the
 * target programming language grammar and the active national language variant.
 */
export function generateStarterCode(
  programmingLanguage: ProgrammingLanguageId,
  variant: NationalLanguageVariant,
  projectName = 'SaudacaoMukanda'
): string {
  const kw = (c: Parameters<typeof getKeywordForConcept>[1]) => getKeywordForConcept(variant, c);

  const out = kw('OUTPUT');
  const v = kw('VAR');
  const prog = kw('PROGRAM');
  const start = kw('START');
  const end = kw('END');
  const ifKw = kw('IF');
  const elseKw = kw('ELSE');
  const tText = kw('TYPE_TEXT');
  const tNum = kw('TYPE_NUM');

  switch (programmingLanguage) {
    case 'python':
      return `# Perfil activo: Python (${variant.name})
${out}("Olá mundo! Bem-vindo à Kisonéku IDE.")

nome = "Luanda"
nota = 16

${ifKw} nota >= 14:
  ${out}("Excelente desempenho em", nome)
${elseKw}:
  ${out}("Continue a praticar!")
`;

    case 'csharp': {
      const safeNs = projectName.replace(/[^\p{L}\p{N}_]/gu, '') || 'SaudacaoMukanda';
      return `// Perfil activo: C# em língua nacional (${variant.name})
${kw('IMPORT')} "System";

${prog} "${safeNs}"
{
  ${out}("Olá mundo! Bem-vindo à Kisonéku IDE.");

  ${tText} nome = "Luanda";
  ${tNum} nota = 16;

  ${ifKw} (nota >= 14)
  {
    ${out}($"Excelente desempenho em {nome}");
  }
  ${elseKw}
  {
    ${out}("Continue a praticar!");
  }
}
`;
    }

    case 'visualg':
      return `// Perfil activo: VisuAlg (${variant.name})
${prog} "${projectName}"

${v} nome: ${tText} = "Luanda"
${v} nota: ${tNum} = 16

${start}
  ${out}("Olá mundo! Bem-vindo à Kisonéku IDE.")

  ${ifKw} nota >= 14 ${start}
    ${out}("Excelente desempenho em", nome)
  ${elseKw} ${start}
    ${out}("Continue a praticar!")
  ${end}
${end}
`;

    case 'portugol':
      return `// Perfil activo: Portugol Studio (${variant.name})
${prog} "${projectName}" {
  ${v} nome: ${tText} = "Luanda"
  ${v} nota: ${tNum} = 16

  ${out}("Olá mundo! Bem-vindo à Kisonéku IDE.")

  ${ifKw} (nota >= 14) {
    ${out}("Excelente desempenho em", nome)
  } ${elseKw} {
    ${out}("Continue a praticar!")
  }
}
`;
  }
}

/**
 * Generates a minimal "Hello World" program in the exact grammar of the selected target language.
 */
export function generateMinimalStarterCode(
  programmingLanguage: ProgrammingLanguageId,
  variant: NationalLanguageVariant,
  projectName = 'MeuPrograma'
): string {
  const out = getKeywordForConcept(variant, 'OUTPUT');
  const prog = getKeywordForConcept(variant, 'PROGRAM');
  const start = getKeywordForConcept(variant, 'START');
  const end = getKeywordForConcept(variant, 'END');

  switch (programmingLanguage) {
    case 'python':
      return `# Perfil: Python\n${out}("Olá mundo!")\n`;
    case 'csharp': {
      const safeNs = projectName.replace(/[^\p{L}\p{N}_]/gu, '') || 'MeuPrograma';
      return `// Perfil: C# (${variant.name})\n${getKeywordForConcept(variant, 'IMPORT')} "System";\n\n${prog} "${safeNs}"\n{\n  ${out}("Olá mundo!");\n}\n`;
    }
    case 'visualg':
      return `// Perfil: VisuAlg\n${prog} "${projectName}"\n${start}\n  ${out}("Olá mundo!")\n${end}\n`;
    case 'portugol':
      return `// Perfil: Portugol Studio\n${prog} "${projectName}" {\n  ${out}("Olá mundo!")\n}\n`;
  }
}

function inferLocalizedCSharpType(
  expr: Expr | null,
  ann: 'numero' | 'texto' | 'logico' | null,
  variant: NationalLanguageVariant
): string {
  const tNum = getKeywordForConcept(variant, 'TYPE_NUM');
  const tText = getKeywordForConcept(variant, 'TYPE_TEXT');
  const tBool = getKeywordForConcept(variant, 'TYPE_BOOL');
  if (ann === 'texto') return tText;
  if (ann === 'logico') return tBool;
  if (ann === 'numero') return tNum;
  if (expr?.kind === 'Literal') {
    if (typeof expr.value === 'string') return tText;
    if (typeof expr.value === 'boolean') return tBool;
    if (typeof expr.value === 'number') return tNum;
  }
  if (expr?.kind === 'Input') return tText;
  return getKeywordForConcept(variant, 'VAR');
}

function formatExprForTarget(
  expr: Expr,
  variant: NationalLanguageVariant,
  targetLanguage: ProgrammingLanguageId
): string {
  switch (expr.kind) {
    case 'Literal':
      if (typeof expr.value === 'string') return JSON.stringify(expr.value);
      if (expr.value === true) return getKeywordForConcept(variant, 'TRUE');
      if (expr.value === false) return getKeywordForConcept(variant, 'FALSE');
      return String(expr.value);
    case 'Ident':
      return expr.name;
    case 'Unary': {
      const op = expr.op === '!' ? (targetLanguage === 'csharp' ? '!' : `${getKeywordForConcept(variant, 'NOT')} `) : '-';
      return `${op}${formatExprForTarget(expr.operand, variant, targetLanguage)}`;
    }
    case 'Binary': {
      const op = expr.op === '&&' ? (targetLanguage === 'csharp' ? '&&' : getKeywordForConcept(variant, 'AND')) : expr.op;
      return `${formatExprForTarget(expr.left, variant, targetLanguage)} ${op} ${formatExprForTarget(expr.right, variant, targetLanguage)}`;
    }
    case 'Call':
      return `${expr.callee}(${expr.args.map((a) => formatExprForTarget(a, variant, targetLanguage)).join(', ')})`;
    case 'List':
      return `[${expr.elements.map((e) => formatExprForTarget(e, variant, targetLanguage)).join(', ')}]`;
    case 'Index':
      return `${formatExprForTarget(expr.target, variant, targetLanguage)}[${formatExprForTarget(expr.index, variant, targetLanguage)}]`;
    case 'Input': {
      const inp = getKeywordForConcept(variant, 'INPUT');
      return expr.prompt ? `${inp}(${formatExprForTarget(expr.prompt, variant, targetLanguage)})` : `${inp}()`;
    }
  }
}

function formatExpr(expr: Expr, variant: NationalLanguageVariant): string {
  return formatExprForTarget(expr, variant, 'visualg');
}

/**
 * Emits localized source code from an AST tailored to the target language grammar.
 */
export function emitLocalizedFromAST(
  ast: ProgramAST,
  targetLanguage: ProgrammingLanguageId,
  variant: NationalLanguageVariant
): string {
  const kw = (c: Parameters<typeof getKeywordForConcept>[1]) => getKeywordForConcept(variant, c);
  const semi = targetLanguage === 'csharp' ? ';' : '';
  const indentUnit = '  ';

  const formatType = (t: 'numero' | 'texto' | 'logico' | null): string => {
    if (t === 'numero') return `: ${kw('TYPE_NUM')}`;
    if (t === 'texto') return `: ${kw('TYPE_TEXT')}`;
    if (t === 'logico') return `: ${kw('TYPE_BOOL')}`;
    return '';
  };

  const emitBlockLines = (
    stmts: Stmt[],
    level: number,
    parentDeclared: Set<string>
  ): string[] => {
    const pad = indentUnit.repeat(level);
    const lines: string[] = [];
    const declared = new Set(parentDeclared);

    for (const s of stmts) {
      switch (s.kind) {
        case 'ProgramHeader':
          break;
        case 'Import':
          if (targetLanguage !== 'visualg') {
            lines.push(`${pad}${kw('IMPORT')} ${JSON.stringify(s.moduleName)}${semi}`);
          }
          break;
        case 'VarDecl': {
          declared.add(s.name);
          const typeSuffix = formatType(s.typeAnnotation);
          const initPart = s.init ? ` = ${formatExprForTarget(s.init, variant, targetLanguage)}` : '';
          if (targetLanguage === 'python') {
            lines.push(`${pad}${s.name}${typeSuffix}${initPart || ' = 0'}`);
          } else if (targetLanguage === 'csharp') {
            const locType = inferLocalizedCSharpType(s.init, s.typeAnnotation, variant);
            const prefix = s.isConst ? `${kw('CONST')} ${locType}` : locType;
            lines.push(`${pad}${prefix} ${s.name}${initPart || ' = 0'};`);
          } else {
            const declKw = s.isConst ? kw('CONST') : kw('VAR');
            lines.push(`${pad}${declKw} ${s.name}${typeSuffix}${initPart}${semi}`);
          }
          break;
        }
        case 'Assign': {
          if (!s.index && targetLanguage === 'csharp' && !declared.has(s.name)) {
            declared.add(s.name);
            const locType = inferLocalizedCSharpType(s.value, null, variant);
            lines.push(`${pad}${locType} ${s.name} = ${formatExprForTarget(s.value, variant, targetLanguage)};`);
          } else if (!s.index && targetLanguage !== 'python' && !declared.has(s.name)) {
            declared.add(s.name);
            lines.push(`${pad}${kw('VAR')} ${s.name} = ${formatExprForTarget(s.value, variant, targetLanguage)}${semi}`);
          } else {
            const lhs = s.index ? `${s.name}[${formatExprForTarget(s.index, variant, targetLanguage)}]` : s.name;
            lines.push(`${pad}${lhs} = ${formatExprForTarget(s.value, variant, targetLanguage)}${semi}`);
          }
          break;
        }
        case 'Output':
          lines.push(
            `${pad}${kw('OUTPUT')}(${s.args.map((a) => formatExprForTarget(a, variant, targetLanguage)).join(', ')})${semi}`
          );
          break;
        case 'InputStmt': {
          if (targetLanguage !== 'python' && !declared.has(s.target)) {
            declared.add(s.target);
            const inp = s.prompt
              ? `${kw('INPUT')}(${formatExpr(s.prompt, variant)})`
              : `${kw('INPUT')}()`;
            if (targetLanguage === 'csharp') {
              lines.push(`${pad}${kw('TYPE_TEXT')} ${s.target} = ${inp};`);
            } else {
              lines.push(`${pad}${kw('VAR')} ${s.target} = ${inp}${semi}`);
            }
          } else {
            const args = s.prompt
              ? `${s.target}, ${formatExpr(s.prompt, variant)}`
              : s.target;
            lines.push(`${pad}${kw('INPUT')}(${args})${semi}`);
          }
          break;
        }
        case 'If': {
          s.branches.forEach((br, idx) => {
            const condText = formatExprForTarget(br.condition, variant, targetLanguage);
            if (targetLanguage === 'python') {
              const headKw = idx === 0 ? kw('IF') : kw('ELIF');
              lines.push(`${pad}${headKw} ${condText}:`);
              lines.push(...emitBlockLines(br.body, level + 1, declared));
            } else if (targetLanguage === 'csharp') {
              const headKw = idx === 0 ? kw('IF') : kw('ELIF');
              lines.push(`${pad}${headKw} (${condText})`);
              lines.push(`${pad}{`);
              lines.push(...emitBlockLines(br.body, level + 1, declared));
              lines.push(`${pad}}`);
            } else if (targetLanguage === 'visualg') {
              const headKw = idx === 0 ? kw('IF') : kw('ELIF');
              lines.push(`${pad}${headKw} ${condText} ${kw('START')}`);
              lines.push(...emitBlockLines(br.body, level + 1, declared));
              if (idx === s.branches.length - 1 && !s.elseBody) {
                lines.push(`${pad}${kw('END')}`);
              }
            } else {
              const headKw = idx === 0 ? kw('IF') : kw('ELIF');
              const prefix = idx === 0 ? `${pad}${headKw}` : `${pad}} ${headKw}`;
              lines.push(`${prefix} ${condText} {`);
              lines.push(...emitBlockLines(br.body, level + 1, declared));
              if (idx === s.branches.length - 1 && !s.elseBody) {
                lines.push(`${pad}}`);
              }
            }
          });
          if (s.elseBody) {
            if (targetLanguage === 'python') {
              lines.push(`${pad}${kw('ELSE')}:`);
              lines.push(...emitBlockLines(s.elseBody, level + 1, declared));
            } else if (targetLanguage === 'csharp') {
              lines.push(`${pad}${kw('ELSE')}`);
              lines.push(`${pad}{`);
              lines.push(...emitBlockLines(s.elseBody, level + 1, declared));
              lines.push(`${pad}}`);
            } else if (targetLanguage === 'visualg') {
              lines.push(`${pad}${kw('ELSE')} ${kw('START')}`);
              lines.push(...emitBlockLines(s.elseBody, level + 1, declared));
              lines.push(`${pad}${kw('END')}`);
            } else {
              lines.push(`${pad}} ${kw('ELSE')} {`);
              lines.push(...emitBlockLines(s.elseBody, level + 1, declared));
              lines.push(`${pad}}`);
            }
          }
          break;
        }
        case 'While': {
          const cond = formatExprForTarget(s.condition, variant, targetLanguage);
          if (targetLanguage === 'python') {
            lines.push(`${pad}${kw('WHILE')} ${cond}:`);
            lines.push(...emitBlockLines(s.body, level + 1, declared));
          } else if (targetLanguage === 'csharp') {
            lines.push(`${pad}${kw('WHILE')} (${cond})`);
            lines.push(`${pad}{`);
            lines.push(...emitBlockLines(s.body, level + 1, declared));
            lines.push(`${pad}}`);
          } else if (targetLanguage === 'visualg') {
            lines.push(`${pad}${kw('WHILE')} ${cond} ${kw('START')}`);
            lines.push(...emitBlockLines(s.body, level + 1, declared));
            lines.push(`${pad}${kw('END')}`);
          } else {
            lines.push(`${pad}${kw('WHILE')} ${cond} {`);
            lines.push(...emitBlockLines(s.body, level + 1, declared));
            lines.push(`${pad}}`);
          }
          break;
        }
        case 'For': {
          const loopDeclared = new Set(declared);
          loopDeclared.add(s.varName);
          if (targetLanguage === 'csharp') {
            const start = formatExprForTarget(s.start, variant, targetLanguage);
            const end = formatExprForTarget(s.end, variant, targetLanguage);
            const stepExpr = s.step ? formatExprForTarget(s.step, variant, targetLanguage) : '1';
            const stepPart = stepExpr === '1' ? `${s.varName}++` : `${s.varName} += ${stepExpr}`;
            lines.push(`${pad}${kw('FOR')} (${kw('TYPE_NUM')} ${s.varName} = ${start}; ${s.varName} <= ${end}; ${stepPart})`);
            lines.push(`${pad}{`);
            lines.push(...emitBlockLines(s.body, level + 1, loopDeclared));
            lines.push(`${pad}}`);
          } else {
            const stepPart = s.step ? `: ${formatExpr(s.step, variant)}` : '';
            const head = `${kw('FOR')} ${s.varName} = ${formatExpr(s.start, variant)}..${formatExpr(s.end, variant)}${stepPart}`;
            if (targetLanguage === 'python') {
              lines.push(`${pad}${head}:`);
              lines.push(...emitBlockLines(s.body, level + 1, loopDeclared));
            } else if (targetLanguage === 'visualg') {
              lines.push(`${pad}${head} ${kw('START')}`);
              lines.push(...emitBlockLines(s.body, level + 1, loopDeclared));
              lines.push(`${pad}${kw('END')}`);
            } else {
              lines.push(`${pad}${head} {`);
              lines.push(...emitBlockLines(s.body, level + 1, loopDeclared));
              lines.push(`${pad}}`);
            }
          }
          break;
        }
        case 'FuncDecl': {
          const fnDeclared = new Set(declared);
          s.params.forEach((p) => fnDeclared.add(p));
          if (targetLanguage === 'csharp') {
            const params = s.params.map((p) => `${kw('TYPE_NUM')} ${p}`).join(', ');
            lines.push(`${pad}${kw('FUNC')} ${s.name}(${params})`);
            lines.push(`${pad}{`);
            lines.push(...emitBlockLines(s.body, level + 1, fnDeclared));
            lines.push(`${pad}}`);
          } else {
            const head = `${kw('FUNC')} ${s.name}(${s.params.join(', ')})`;
            if (targetLanguage === 'python') {
              lines.push(`${pad}${head}:`);
              lines.push(...emitBlockLines(s.body, level + 1, fnDeclared));
            } else if (targetLanguage === 'visualg') {
              lines.push(`${pad}${head} ${kw('START')}`);
              lines.push(...emitBlockLines(s.body, level + 1, fnDeclared));
              lines.push(`${pad}${kw('END')}`);
            } else {
              lines.push(`${pad}${head} {`);
              lines.push(...emitBlockLines(s.body, level + 1, fnDeclared));
              lines.push(`${pad}}`);
            }
          }
          break;
        }
        case 'Return':
          lines.push(
            `${pad}${kw('RETURN')}${s.value ? ` ${formatExprForTarget(s.value, variant, targetLanguage)}` : ''}${semi}`
          );
          break;
        case 'Break':
          lines.push(`${pad}${kw('BREAK')}${semi}`);
          break;
        case 'Continue':
          lines.push(`${pad}${kw('CONTINUE')}${semi}`);
          break;
        case 'ExprStmt':
          lines.push(`${pad}${formatExprForTarget(s.expr, variant, targetLanguage)}${semi}`);
          break;
      }
    }
    return lines;
  };

  const progName = ast.programName ?? 'ProgramaMukanda';
  const emptyScope = new Set<string>();
  if (targetLanguage === 'python') {
    return [`# Convertido para Python (${variant.name})`, ...emitBlockLines(ast.statements, 0, emptyScope), ''].join('\n');
  }
  if (targetLanguage === 'csharp') {
    const safeNs = progName.replace(/[^\p{L}\p{N}_]/gu, '') || 'ProgramaMukanda';
    const funcStmts = ast.statements.filter((s) => s.kind === 'FuncDecl');
    const mainStmts = ast.statements.filter((s) => s.kind !== 'FuncDecl' && s.kind !== 'Import' && s.kind !== 'ProgramHeader');
    const importStmts = ast.statements.filter((s) => s.kind === 'Import');
    return [
      `// Convertido para C# em língua nacional (${variant.name})`,
      ...emitBlockLines(importStmts, 0, emptyScope),
      '',
      `${kw('PROGRAM')} ${JSON.stringify(safeNs)}`,
      '{',
      ...emitBlockLines(funcStmts, 1, emptyScope),
      ...(funcStmts.length > 0 ? [''] : []),
      ...emitBlockLines(mainStmts, 1, emptyScope),
      '}',
      '',
    ].join('\n');
  }
  if (targetLanguage === 'portugol') {
    return [
      `// Convertido para Portugol Studio (${variant.name})`,
      `${kw('PROGRAM')} ${JSON.stringify(progName)} {`,
      ...emitBlockLines(ast.statements, 1, emptyScope),
      '}',
      '',
    ].join('\n');
  }
  // VisuAlg
  return [
    `// Convertido para VisuAlg (${variant.name})`,
    `${kw('PROGRAM')} ${JSON.stringify(progName)}`,
    kw('START'),
    ...emitBlockLines(ast.statements, 1, emptyScope),
    kw('END'),
    '',
  ].join('\n');
}

/**
 * Attempts to parse source code using any of the 4 target grammars and converts it
 * cleanly into the target language grammar + national language variant.
 */
export function convertSourceToTarget(
  source: string,
  targetLanguage: ProgrammingLanguageId,
  variant: NationalLanguageVariant,
  projectDependencies: string[] = []
): { converted: string; sourceLanguageDetected: ProgrammingLanguageId | null } {
  const candidates: ProgrammingLanguageId[] = ['python', 'csharp', 'visualg', 'portugol'];
  let bestAst: ProgramAST | null = null;
  let bestErrors = Number.POSITIVE_INFINITY;
  let detected: ProgrammingLanguageId | null = null;

  for (const cand of candidates) {
    const res = parseSource(source, variant, cand, projectDependencies);
    const errs = res.diagnostics.filter((d) => d.severity === 'error').length;
    if (errs < bestErrors && res.ast.statements.length > 0) {
      bestErrors = errs;
      bestAst = res.ast;
      detected = cand;
      if (errs === 0) break;
    }
  }

  if (!bestAst || bestAst.statements.length === 0) {
    return {
      converted: generateStarterCode(targetLanguage, variant),
      sourceLanguageDetected: null,
    };
  }

  return {
    converted: emitLocalizedFromAST(bestAst, targetLanguage, variant),
    sourceLanguageDetected: detected,
  };
}
