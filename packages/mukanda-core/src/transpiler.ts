import type { Expr, ProgramAST, Stmt, TypeAnnotation } from './ast.js';
import type { ExportResult, ProgrammingLanguageId } from './types.js';

function stripExt(name: string): string {
  return name.replace(/\.[^.]+$/, '');
}

type SimpleExprType = 'int' | 'double' | 'string' | 'bool' | 'list' | 'var';

const BUILTIN_RETURN_TYPES: Record<string, SimpleExprType> = {
  raiz: 'double',
  potencia: 'double',
  absoluto: 'double',
  arredondar: 'double',
  minimo: 'double',
  maximo: 'double',
  aleatorio: 'int',
  tamanho_texto: 'int',
  maiusculas: 'string',
  minusculas: 'string',
  contem_texto: 'bool',
  substituir_texto: 'string',
  tamanho_lista: 'int',
  ordenar_lista: 'list',
  inverter_lista: 'list',
  texto: 'string',
  numero: 'double',
};

const VISUALG_SUPPORTED_BUILTINS = new Set(['raiz', 'absoluto']);

const CS_RESERVED_WORDS = new Set([
  'abstract', 'as', 'base', 'bool', 'break', 'byte', 'case', 'catch', 'char', 'checked',
  'class', 'const', 'continue', 'decimal', 'default', 'delegate', 'do', 'double', 'else',
  'enum', 'event', 'explicit', 'extern', 'false', 'finally', 'fixed', 'float', 'for',
  'foreach', 'goto', 'if', 'implicit', 'in', 'int', 'interface', 'internal', 'is', 'lock',
  'long', 'namespace', 'new', 'null', 'object', 'operator', 'out', 'override', 'params',
  'private', 'protected', 'public', 'readonly', 'ref', 'return', 'sbyte', 'sealed', 'short',
  'sizeof', 'stackalloc', 'static', 'string', 'struct', 'switch', 'this', 'throw', 'true',
  'try', 'typeof', 'uint', 'ulong', 'unchecked', 'unsafe', 'ushort', 'using', 'virtual',
  'void', 'volatile', 'while',
]);

const CS_NAMESPACE_COLLISIONS = new Set([
  'Program', 'System', 'Console', 'Math', 'List', 'String', 'Object', 'Random', 'Convert',
  'Enumerable', 'IEnumerable',
]);

function createWarnOnce(warnings: string[]): (msg: string) => void {
  const seen = new Set<string>();
  return (msg: string) => {
    if (!seen.has(msg)) {
      seen.add(msg);
      warnings.push(msg);
    }
  };
}

function binaryPrecedence(op: string): number {
  if (op === '||') return 1;
  if (op === '&&') return 2;
  if (op === '==' || op === '!=') return 3;
  if (op === '<' || op === '<=' || op === '>' || op === '>=') return 4;
  if (op === '+' || op === '-') return 5;
  if (op === '*' || op === '/' || op === '%') return 6;
  return 7;
}

function formatBinaryOperand(
  operand: Expr,
  parentOp: string,
  side: 'left' | 'right',
  emitExpr: (e: Expr) => string
): string {
  const text = emitExpr(operand);
  if (operand.kind !== 'Binary') return text;
  const parentPrec = binaryPrecedence(parentOp);
  const childPrec = binaryPrecedence(operand.op);
  if (
    childPrec < parentPrec ||
    (side === 'right' && childPrec === parentPrec && (parentOp === '-' || parentOp === '/' || parentOp === '%'))
  ) {
    return `(${text})`;
  }
  return text;
}

function inferExprType(
  expr: Expr | null,
  env?: Map<string, SimpleExprType>,
  funcReturnTypes?: Map<string, SimpleExprType>
): SimpleExprType {
  if (!expr) return 'var';
  if (expr.kind === 'Literal') {
    if (typeof expr.value === 'number') return Number.isInteger(expr.value) ? 'int' : 'double';
    if (typeof expr.value === 'string') return 'string';
    if (typeof expr.value === 'boolean') return 'bool';
  }
  if (expr.kind === 'Ident') {
    return env?.get(expr.name) ?? 'var';
  }
  if (expr.kind === 'List') return 'list';
  if (expr.kind === 'Input') return 'string';
  if (expr.kind === 'Unary') {
    if (expr.op === '!') return 'bool';
    const inner = inferExprType(expr.operand, env, funcReturnTypes);
    return inner === 'double' ? 'double' : 'int';
  }
  if (expr.kind === 'Call') {
    if (expr.callee in BUILTIN_RETURN_TYPES) {
      return BUILTIN_RETURN_TYPES[expr.callee];
    }
    if (funcReturnTypes?.has(expr.callee)) {
      return funcReturnTypes.get(expr.callee)!;
    }
    return 'var';
  }
  if (expr.kind === 'Binary') {
    if (['==', '!=', '<', '<=', '>', '>=', '&&', '||'].includes(expr.op)) return 'bool';
    if (expr.op === '+') {
      const l = inferExprType(expr.left, env, funcReturnTypes);
      const r = inferExprType(expr.right, env, funcReturnTypes);
      if (l === 'string' || r === 'string') return 'string';
    }
    if (['+', '-', '*', '/', '%'].includes(expr.op)) {
      const l = inferExprType(expr.left, env, funcReturnTypes);
      const r = inferExprType(expr.right, env, funcReturnTypes);
      if (l === 'double' || r === 'double' || expr.op === '/') return 'double';
      if (l === 'int' && r === 'int') return 'int';
      if (l === 'int' || r === 'int') return 'double';
    }
  }
  return 'var';
}

function inferListElementType(
  elements: Expr[],
  lang: ProgrammingLanguageId
): string {
  let hasDouble = false;
  let hasInt = false;
  let hasString = false;
  let hasBool = false;
  for (const el of elements) {
    const t = inferExprType(el);
    if (t === 'string') hasString = true;
    else if (t === 'double') hasDouble = true;
    else if (t === 'int') hasInt = true;
    else if (t === 'bool') hasBool = true;
  }
  if (lang === 'portugol') {
    if (hasString) return 'cadeia';
    if (hasDouble) return 'real';
    if (hasInt) return 'inteiro';
    if (hasBool) return 'logico';
    return 'cadeia';
  }
  if (lang === 'visualg') {
    if (hasString) return 'caracter';
    if (hasDouble) return 'real';
    if (hasInt) return 'inteiro';
    if (hasBool) return 'logico';
    return 'real';
  }
  return 'var';
}

function mapTypeAnnotation(
  ann: TypeAnnotation,
  init: Expr | null,
  lang: ProgrammingLanguageId
): string {
  const inferred = ann
    ? ann === 'numero'
      ? init && inferExprType(init) === 'double'
        ? 'double'
        : 'int'
      : ann === 'texto'
        ? 'string'
        : 'bool'
    : inferExprType(init);

  if (lang === 'visualg') {
    if (inferred === 'int') return 'inteiro';
    if (inferred === 'double') return 'real';
    if (inferred === 'string') return 'caracter';
    if (inferred === 'bool') return 'logico';
    return 'real';
  }
  if (lang === 'portugol') {
    if (inferred === 'int') return 'inteiro';
    if (inferred === 'double') return 'real';
    if (inferred === 'string') return 'cadeia';
    if (inferred === 'bool') return 'logico';
    return 'cadeia';
  }
  if (lang === 'csharp') {
    if (inferred === 'int') return 'int';
    if (inferred === 'double') return 'double';
    if (inferred === 'string') return 'string';
    if (inferred === 'bool') return 'bool';
    if (inferred === 'list') return 'var';
    return 'var';
  }
  return '';
}

function escapeStr(s: string): string {
  return JSON.stringify(s);
}

function analyzeReturns(stmts: Stmt[]): {
  hasValue: boolean;
  hasBare: boolean;
  alwaysReturns: boolean;
} {
  let hasValue = false;
  let hasBare = false;
  let alwaysReturns = false;

  for (const s of stmts) {
    if (s.kind === 'FuncDecl') continue;
    if (s.kind === 'Return') {
      if (s.value !== null) hasValue = true;
      else hasBare = true;
      alwaysReturns = true;
      break;
    }
    if (s.kind === 'If') {
      let allBranchesReturn = Boolean(s.elseBody);
      for (const b of s.branches) {
        const res = analyzeReturns(b.body);
        if (res.hasValue) hasValue = true;
        if (res.hasBare) hasBare = true;
        if (!res.alwaysReturns) allBranchesReturn = false;
      }
      if (s.elseBody) {
        const elseRes = analyzeReturns(s.elseBody);
        if (elseRes.hasValue) hasValue = true;
        if (elseRes.hasBare) hasBare = true;
        if (!elseRes.alwaysReturns) allBranchesReturn = false;
      }
      if (allBranchesReturn) {
        alwaysReturns = true;
        break;
      }
    } else if (s.kind === 'While' || s.kind === 'For') {
      const res = analyzeReturns(s.body);
      if (res.hasValue) hasValue = true;
      if (res.hasBare) hasBare = true;
    }
  }

  return { hasValue, hasBare, alwaysReturns };
}

function blockHasReturnWithValue(stmts: Stmt[]): boolean {
  return analyzeReturns(stmts).hasValue;
}

function isStaticStepZero(step: Expr | null): boolean {
  if (!step) return false;
  if (step.kind === 'Literal' && typeof step.value === 'number') {
    return step.value === 0;
  }
  if (
    step.kind === 'Unary' &&
    step.op === '-' &&
    step.operand.kind === 'Literal' &&
    typeof step.operand.value === 'number'
  ) {
    return step.operand.value === 0;
  }
  return false;
}

function getStaticStepSign(step: Expr | null): 'positive' | 'negative' | 'unknown' {
  if (!step) return 'positive';
  if (step.kind === 'Literal' && typeof step.value === 'number') {
    return step.value < 0 ? 'negative' : 'positive';
  }
  if (
    step.kind === 'Unary' &&
    step.op === '-' &&
    step.operand.kind === 'Literal' &&
    typeof step.operand.value === 'number'
  ) {
    return step.operand.value > 0 ? 'negative' : 'positive';
  }
  return 'unknown';
}

function sanitizeCSharpIdentifier(
  raw: string,
  fallback = 'MukandaApp',
  isNamespace = false
): string {
  const withoutAccents = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  let cleaned = withoutAccents.replace(/[^a-zA-Z0-9_]+/g, '_').replace(/^_+|_+$/g, '');
  if (!cleaned) return fallback;
  if (/^\d/.test(cleaned)) {
    cleaned = `_${cleaned}`;
  }
  if (isNamespace) {
    if (CS_RESERVED_WORDS.has(cleaned.toLowerCase()) || CS_NAMESPACE_COLLISIONS.has(cleaned)) {
      cleaned = `${cleaned}Ns`;
    }
    return cleaned;
  }
  if (CS_RESERVED_WORDS.has(cleaned)) {
    return `@${cleaned}`;
  }
  return cleaned;
}

function portugolTypeToSimple(pType: string): SimpleExprType {
  if (pType === 'inteiro') return 'int';
  if (pType === 'real') return 'double';
  if (pType === 'logico') return 'bool';
  if (pType === 'cadeia') return 'string';
  return 'var';
}

function simpleToPortugolType(t: SimpleExprType): string {
  if (t === 'int') return 'inteiro';
  if (t === 'double') return 'real';
  if (t === 'bool') return 'logico';
  return 'cadeia';
}

function inferPortugolReturnType(
  body: Stmt[],
  paramTypes: Map<string, 'inteiro' | 'real' | 'logico' | 'cadeia'>,
  funcReturnTypes?: Map<string, SimpleExprType>
): string {
  if (!blockHasReturnWithValue(body)) return 'vazio';
  const env = new Map<string, SimpleExprType>();
  for (const [k, v] of paramTypes.entries()) {
    env.set(k, portugolTypeToSimple(v));
  }

  let found: SimpleExprType | null = null;
  const mergeType = (t: SimpleExprType) => {
    if (t === 'var' || t === 'list') return;
    if (t === 'string') {
      found = 'string';
    } else if (t === 'double') {
      if (found !== 'string') found = 'double';
    } else if (t === 'int') {
      if (!found) found = 'int';
    } else if (t === 'bool') {
      if (!found) found = 'bool';
    }
  };

  const scan = (stmts: Stmt[], localEnv: Map<string, SimpleExprType>) => {
    for (const s of stmts) {
      if (s.kind === 'FuncDecl') continue;
      if (s.kind === 'VarDecl') {
        const annType: SimpleExprType =
          s.typeAnnotation === 'numero'
            ? s.init && inferExprType(s.init, localEnv, funcReturnTypes) === 'double'
              ? 'double'
              : 'int'
            : s.typeAnnotation === 'texto'
              ? 'string'
              : s.typeAnnotation === 'logico'
                ? 'bool'
                : inferExprType(s.init, localEnv, funcReturnTypes);
        localEnv.set(s.name, annType);
      } else if (s.kind === 'Assign') {
        if (!s.index && !localEnv.has(s.name)) {
          localEnv.set(s.name, inferExprType(s.value, localEnv, funcReturnTypes));
        }
      } else if (s.kind === 'Return' && s.value) {
        mergeType(inferExprType(s.value, localEnv, funcReturnTypes));
      } else if (s.kind === 'If') {
        s.branches.forEach((b) => scan(b.body, new Map(localEnv)));
        if (s.elseBody) scan(s.elseBody, new Map(localEnv));
      } else if (s.kind === 'While') {
        scan(s.body, new Map(localEnv));
      } else if (s.kind === 'For') {
        const inner = new Map(localEnv);
        inner.set(s.varName, 'int');
        scan(s.body, inner);
      }
    }
  };
  scan(body, env);
  return found ? simpleToPortugolType(found) : 'cadeia';
}

function inferPortugolParamTypes(
  params: string[],
  body: Stmt[]
): Map<string, 'inteiro' | 'real' | 'logico' | 'cadeia'> {
  const paramSet = new Set(params);
  const hints = new Map<string, Set<'int' | 'num' | 'bool' | 'text'>>();
  for (const p of params) hints.set(p, new Set());

  const mark = (expr: Expr | null, kind: 'int' | 'num' | 'bool' | 'text') => {
    if (!expr) return;
    if (expr.kind === 'Ident' && paramSet.has(expr.name)) {
      hints.get(expr.name)!.add(kind);
    }
  };

  const walkExpr = (e: Expr | null) => {
    if (!e) return;
    if (e.kind === 'Unary') {
      if (e.op === '-') mark(e.operand, 'num');
      if (e.op === '!') mark(e.operand, 'bool');
      walkExpr(e.operand);
    } else if (e.kind === 'Binary') {
      if (['-', '*', '/', '%'].includes(e.op)) {
        mark(e.left, 'num');
        mark(e.right, 'num');
      } else if (['&&', '||'].includes(e.op)) {
        mark(e.left, 'bool');
        mark(e.right, 'bool');
      } else if (['<', '<=', '>', '>='].includes(e.op)) {
        mark(e.left, 'num');
        mark(e.right, 'num');
      } else if (e.op === '+') {
        const lt = inferExprType(e.left);
        const rt = inferExprType(e.right);
        if (lt === 'string' || rt === 'string') {
          mark(e.left, 'text');
          mark(e.right, 'text');
        } else if (lt === 'int' || lt === 'double' || rt === 'int' || rt === 'double') {
          mark(e.left, 'num');
          mark(e.right, 'num');
        }
      }
      walkExpr(e.left);
      walkExpr(e.right);
    } else if (e.kind === 'Call') {
      if (['raiz', 'potencia', 'absoluto', 'arredondar', 'minimo', 'maximo', 'aleatorio'].includes(e.callee)) {
        e.args.forEach((a) => mark(a, 'num'));
      } else if (['tamanho_texto', 'maiusculas', 'minusculas', 'substituir_texto', 'contem_texto'].includes(e.callee)) {
        e.args.forEach((a) => mark(a, 'text'));
      }
      e.args.forEach(walkExpr);
    } else if (e.kind === 'Index') {
      mark(e.index, 'int');
      walkExpr(e.target);
      walkExpr(e.index);
    } else if (e.kind === 'List') {
      e.elements.forEach(walkExpr);
    } else if (e.kind === 'Input') {
      walkExpr(e.prompt);
    }
  };

  const walkStmts = (stmts: Stmt[]) => {
    for (const s of stmts) {
      if (s.kind === 'FuncDecl') continue;
      if (s.kind === 'VarDecl') walkExpr(s.init);
      else if (s.kind === 'Assign') {
        mark(s.index, 'int');
        walkExpr(s.index);
        walkExpr(s.value);
      } else if (s.kind === 'Output') s.args.forEach(walkExpr);
      else if (s.kind === 'InputStmt') walkExpr(s.prompt);
      else if (s.kind === 'If') {
        s.branches.forEach((b) => {
          mark(b.condition, 'bool');
          walkExpr(b.condition);
          walkStmts(b.body);
        });
        if (s.elseBody) walkStmts(s.elseBody);
      } else if (s.kind === 'While') {
        mark(s.condition, 'bool');
        walkExpr(s.condition);
        walkStmts(s.body);
      } else if (s.kind === 'For') {
        mark(s.start, 'int');
        mark(s.end, 'int');
        mark(s.step, 'int');
        walkExpr(s.start);
        walkExpr(s.end);
        walkExpr(s.step);
        walkStmts(s.body);
      } else if (s.kind === 'Return') walkExpr(s.value);
      else if (s.kind === 'ExprStmt') walkExpr(s.expr);
    }
  };

  walkStmts(body);

  const result = new Map<string, 'inteiro' | 'real' | 'logico' | 'cadeia'>();
  for (const p of params) {
    const h = hints.get(p)!;
    // Prioridade numérica para não deixar `"Idade: " + idade` forçar cadeia sobre aritmética
    if (h.has('num')) result.set(p, 'real');
    else if (h.has('int') && !h.has('text')) result.set(p, 'inteiro');
    else if (h.has('bool') && !h.has('text')) result.set(p, 'logico');
    else if (h.has('text')) result.set(p, 'cadeia');
    else if (h.has('int')) result.set(p, 'inteiro');
    else result.set(p, 'cadeia');
  }
  return result;
}

function collectUsedBuiltins(stmts: Stmt[]): Set<string> {
  const used = new Set<string>();
  const walkExpr = (e: Expr | null) => {
    if (!e) return;
    if (e.kind === 'Call') {
      used.add(e.callee);
      e.args.forEach(walkExpr);
    } else if (e.kind === 'Binary') {
      walkExpr(e.left);
      walkExpr(e.right);
    } else if (e.kind === 'Unary') {
      walkExpr(e.operand);
    } else if (e.kind === 'Index') {
      walkExpr(e.target);
      walkExpr(e.index);
    } else if (e.kind === 'List') {
      e.elements.forEach(walkExpr);
    } else if (e.kind === 'Input') {
      walkExpr(e.prompt);
    }
  };
  const walkStmts = (list: Stmt[]) => {
    for (const s of list) {
      if (s.kind === 'VarDecl') walkExpr(s.init);
      else if (s.kind === 'Assign') {
        walkExpr(s.index);
        walkExpr(s.value);
      } else if (s.kind === 'Output') s.args.forEach(walkExpr);
      else if (s.kind === 'InputStmt') walkExpr(s.prompt);
      else if (s.kind === 'If') {
        s.branches.forEach((b) => {
          walkExpr(b.condition);
          walkStmts(b.body);
        });
        if (s.elseBody) walkStmts(s.elseBody);
      } else if (s.kind === 'While') {
        walkExpr(s.condition);
        walkStmts(s.body);
      } else if (s.kind === 'For') {
        walkExpr(s.start);
        walkExpr(s.end);
        walkExpr(s.step);
        walkStmts(s.body);
      } else if (s.kind === 'FuncDecl') walkStmts(s.body);
      else if (s.kind === 'Return') walkExpr(s.value);
      else if (s.kind === 'ExprStmt') walkExpr(s.expr);
    }
  };
  walkStmts(stmts);
  return used;
}

export function exportToLanguage(
  ast: ProgramAST,
  targetLanguage: ProgrammingLanguageId,
  sourceFileName = 'programa.muk'
): ExportResult {
  const baseName = stripExt(sourceFileName);
  const warnings: string[] = [];
  const usedBuiltins = collectUsedBuiltins(ast.statements);

  if (targetLanguage === 'python') {
    const code = exportPython(ast, usedBuiltins);
    return {
      targetLanguage,
      suggestedFileName: `${baseName}.py`,
      code,
      warnings,
      supported: true,
    };
  }
  if (targetLanguage === 'csharp') {
    const code = exportCSharp(ast, usedBuiltins, warnings);
    return {
      targetLanguage,
      suggestedFileName: `${baseName}.cs`,
      code,
      warnings,
      supported: true,
    };
  }
  if (targetLanguage === 'visualg') {
    const code = exportVisuAlg(ast, usedBuiltins, warnings);
    return {
      targetLanguage,
      suggestedFileName: `${baseName}.alg`,
      code,
      warnings,
      supported: true,
    };
  }
  const code = exportPortugol(ast, usedBuiltins, warnings);
  return {
    targetLanguage,
    suggestedFileName: `${baseName}.por`,
    code,
    warnings,
    supported: true,
  };
}

function exportPython(ast: ProgramAST, used: Set<string>): string {
  const lines: string[] = [];
  const needsMath = ['raiz', 'potencia', 'absoluto', 'arredondar', 'minimo', 'maximo'].some((f) => used.has(f));
  const needsRandom = used.has('aleatorio');
  if (ast.programName) {
    lines.push(`# Programa: ${ast.programName} (exportado da Kisonéku IDE / Múkanda)`);
  }
  if (needsMath) lines.push('import math');
  if (needsRandom) lines.push('import random');
  if (needsMath || needsRandom) lines.push('');

  const emitExpr = (e: Expr): string => {
    switch (e.kind) {
      case 'Literal':
        if (e.value === null) return 'None';
        if (typeof e.value === 'boolean') return e.value ? 'True' : 'False';
        if (typeof e.value === 'string') return escapeStr(e.value);
        return String(e.value);
      case 'Ident':
        return e.name;
      case 'List':
        return `[${e.elements.map(emitExpr).join(', ')}]`;
      case 'Index':
        return `${emitExpr(e.target)}[${emitExpr(e.index)}]`;
      case 'Input':
        return `input(${e.prompt ? emitExpr(e.prompt) : ''})`;
      case 'Unary':
        return e.op === '!' ? `not (${emitExpr(e.operand)})` : `-${emitExpr(e.operand)}`;
      case 'Binary': {
        const op = e.op === '&&' ? 'and' : e.op === '||' ? 'or' : e.op;
        const left = formatBinaryOperand(e.left, e.op, 'left', emitExpr);
        const right = formatBinaryOperand(e.right, e.op, 'right', emitExpr);
        return `${left} ${op} ${right}`;
      }
      case 'Call': {
        const args = e.args.map(emitExpr);
        switch (e.callee) {
          case 'raiz': return `math.sqrt(${args[0] ?? '0'})`;
          case 'potencia': return `math.pow(${args[0] ?? '0'}, ${args[1] ?? '1'})`;
          case 'absoluto': return `abs(${args[0] ?? '0'})`;
          case 'arredondar': return `round(${args[0] ?? '0'})`;
          case 'minimo': return `min(${args.join(', ')})`;
          case 'maximo': return `max(${args.join(', ')})`;
          case 'aleatorio': return `random.randint(${args[0] ?? '0'}, ${args[1] ?? '10'})`;
          case 'tamanho_texto': return `len(str(${args[0] ?? '""'}))`;
          case 'maiusculas': return `str(${args[0] ?? '""'}).upper()`;
          case 'minusculas': return `str(${args[0] ?? '""'}).lower()`;
          case 'contem_texto': return `(${args[1] ?? '""'} in str(${args[0] ?? '""'}))`;
          case 'substituir_texto': return `str(${args[0] ?? '""'}).replace(${args[1] ?? '""'}, ${args[2] ?? '""'})`;
          case 'tamanho_lista': return `len(${args[0] ?? '[]'})`;
          case 'adicionar_item': return `${args[0] ?? '[]'}.append(${args[1] ?? 'None'})`;
          case 'ordenar_lista': return `sorted(${args[0] ?? '[]'})`;
          case 'inverter_lista': return `list(reversed(${args[0] ?? '[]'}))`;
          case 'texto': return `str(${args[0] ?? '""'})`;
          case 'numero': return `float(${args[0] ?? '0'})`;
          default: return `${e.callee}(${args.join(', ')})`;
        }
      }
    }
  };

  const emitBlock = (stmts: Stmt[], indent: string) => {
    if (stmts.length === 0) {
      lines.push(`${indent}pass`);
      return;
    }
    for (const s of stmts) {
      if (s.kind === 'Import' || s.kind === 'ProgramHeader') continue;
      if (s.kind === 'VarDecl') {
        lines.push(`${indent}${s.name} = ${s.init ? emitExpr(s.init) : 'None'}`);
      } else if (s.kind === 'Assign') {
        const lhs = s.index ? `${s.name}[${emitExpr(s.index)}]` : s.name;
        lines.push(`${indent}${lhs} = ${emitExpr(s.value)}`);
      } else if (s.kind === 'Output') {
        lines.push(`${indent}print(${s.args.map(emitExpr).join(', ')})`);
      } else if (s.kind === 'InputStmt') {
        lines.push(`${indent}${s.target} = input(${s.prompt ? emitExpr(s.prompt) : ''})`);
      } else if (s.kind === 'If') {
        s.branches.forEach((b, i) => {
          lines.push(`${indent}${i === 0 ? 'if' : 'elif'} ${emitExpr(b.condition)}:`);
          emitBlock(b.body, indent + '    ');
        });
        if (s.elseBody) {
          lines.push(`${indent}else:`);
          emitBlock(s.elseBody, indent + '    ');
        }
      } else if (s.kind === 'While') {
        lines.push(`${indent}while ${emitExpr(s.condition)}:`);
        emitBlock(s.body, indent + '    ');
      } else if (s.kind === 'For') {
        const start = emitExpr(s.start);
        const end = emitExpr(s.end);
        const step = s.step ? `, ${emitExpr(s.step)}` : '';
        lines.push(`${indent}for ${s.varName} in range(${start}, (${end}) + 1${step}):`);
        emitBlock(s.body, indent + '    ');
      } else if (s.kind === 'FuncDecl') {
        lines.push(`${indent}def ${s.name}(${s.params.join(', ')}):`);
        emitBlock(s.body, indent + '    ');
        lines.push('');
      } else if (s.kind === 'Return') {
        lines.push(`${indent}return${s.value ? ' ' + emitExpr(s.value) : ''}`);
      } else if (s.kind === 'Break') {
        lines.push(`${indent}break`);
      } else if (s.kind === 'Continue') {
        lines.push(`${indent}continue`);
      } else if (s.kind === 'ExprStmt') {
        lines.push(`${indent}${emitExpr(s.expr)}`);
      }
    }
  };

  emitBlock(ast.statements, '');
  return lines.join('\n').trimEnd() + '\n';
}

function exportCSharp(ast: ProgramAST, used: Set<string>, warnings: string[]): string {
  const warnOnce = createWarnOnce(warnings);
  const safeNamespace = sanitizeCSharpIdentifier(ast.programName ?? 'MukandaApp', 'MukandaApp', true);
  const lines: string[] = [
    'using System;',
    'using System.Collections.Generic;',
    'using System.Linq;',
    '',
    `namespace ${safeNamespace}`,
    '{',
    '    internal class Program',
    '    {',
  ];

  const funcDecls = ast.statements.filter((s): s is Extract<Stmt, { kind: 'FuncDecl' }> => s.kind === 'FuncDecl');
  const mainStmts = ast.statements.filter((s) => s.kind !== 'FuncDecl' && s.kind !== 'Import' && s.kind !== 'ProgramHeader');

  const funcNameMap = new Map<string, string>();
  for (const fn of funcDecls) {
    funcNameMap.set(fn.name, sanitizeCSharpIdentifier(fn.name, 'Funcao', false));
  }
  const csVar = (raw: string): string => sanitizeCSharpIdentifier(raw, '_v', false);

  const emitExpr = (e: Expr): string => {
    switch (e.kind) {
      case 'Literal':
        if (e.value === null) return 'null';
        if (typeof e.value === 'boolean') return e.value ? 'true' : 'false';
        if (typeof e.value === 'string') return escapeStr(e.value);
        return String(e.value);
      case 'Ident':
        return csVar(e.name);
      case 'List':
        return `new List<object> { ${e.elements.map(emitExpr).join(', ')} }`;
      case 'Index':
        return `${emitExpr(e.target)}[${emitExpr(e.index)}]`;
      case 'Input':
        return e.prompt
          ? `((Func<string>)(() => { Console.Write(${emitExpr(e.prompt)}); return Console.ReadLine() ?? ""; }))()`
          : '(Console.ReadLine() ?? "")';
      case 'Unary':
        return `${e.op}${e.operand.kind === 'Binary' ? `(${emitExpr(e.operand)})` : emitExpr(e.operand)}`;
      case 'Binary': {
        const left = formatBinaryOperand(e.left, e.op, 'left', emitExpr);
        const right = formatBinaryOperand(e.right, e.op, 'right', emitExpr);
        return `${left} ${e.op} ${right}`;
      }
      case 'Call': {
        const args = e.args.map(emitExpr);
        switch (e.callee) {
          case 'raiz': return `Math.Sqrt(${args[0] ?? '0'})`;
          case 'potencia': return `Math.Pow(${args[0] ?? '0'}, ${args[1] ?? '1'})`;
          case 'absoluto': return `Math.Abs(${args[0] ?? '0'})`;
          case 'arredondar': return `Math.Round((double)(${args[0] ?? '0'}))`;
          case 'minimo': return `Math.Min(${args[0] ?? '0'}, ${args[1] ?? '0'})`;
          case 'maximo': return `Math.Max(${args[0] ?? '0'}, ${args[1] ?? '0'})`;
          case 'aleatorio': return `Random.Shared.Next((int)(${args[0] ?? '0'}), (int)(${args[1] ?? '10'}) + 1)`;
          case 'tamanho_texto': return `(${args[0] ?? '""'}).ToString()!.Length`;
          case 'maiusculas': return `(${args[0] ?? '""'}).ToString()!.ToUpper()`;
          case 'minusculas': return `(${args[0] ?? '""'}).ToString()!.ToLower()`;
          case 'contem_texto': return `(${args[0] ?? '""'}).ToString()!.Contains((${args[1] ?? '""'}).ToString()!)`;
          case 'substituir_texto': return `(${args[0] ?? '""'}).ToString()!.Replace((${args[1] ?? '""'}).ToString()!, (${args[2] ?? '""'}).ToString()!)`;
          case 'tamanho_lista': return `(${args[0] ?? 'new List<object>()'}).Count`;
          case 'adicionar_item': return `${args[0]}.Add(${args[1] ?? 'null'})`;
          case 'ordenar_lista': return `((IEnumerable<object>)(${args[0] ?? 'new List<object>()'})).OrderBy(x => Convert.ToDouble(x)).ToList()`;
          case 'inverter_lista': return `((IEnumerable<object>)(${args[0] ?? 'new List<object>()'})).Reverse().ToList()`;
          case 'texto': return `Convert.ToString(${args[0] ?? '""'})`;
          case 'numero': return `Convert.ToDouble(${args[0] ?? '0'})`;
          default: {
            const calleeName = funcNameMap.get(e.callee) ?? sanitizeCSharpIdentifier(e.callee, 'Funcao', false);
            return `${calleeName}(${args.join(', ')})`;
          }
        }
      }
    }
  };

  if (used.has('ordenar_lista') || used.has('inverter_lista')) {
    warnOnce('ordenar_lista/inverter_lista foram mapeadas via LINQ (OrderBy/Reverse + ToList()); confirme os tipos dos elementos em C#.');
  }

  let dynamicLoopCounter = 0;

  const emitBlock = (
    stmts: Stmt[],
    indent: string,
    declared: Set<string>,
    inValueFunc: boolean
  ) => {
    for (const s of stmts) {
      if (s.kind === 'VarDecl') {
        const name = csVar(s.name);
        const csType = mapTypeAnnotation(s.typeAnnotation, s.init, 'csharp');
        declared.add(s.name);
        if (s.isConst && csType !== 'var') {
          lines.push(`${indent}const ${csType} ${name} = ${s.init ? emitExpr(s.init) : 'null'};`);
        } else {
          lines.push(`${indent}${csType === 'var' && !s.init ? 'object?' : csType} ${name}${s.init ? ' = ' + emitExpr(s.init) : ''};`);
        }
      } else if (s.kind === 'Assign') {
        const name = csVar(s.name);
        if (!s.index && !declared.has(s.name)) {
          declared.add(s.name);
          lines.push(`${indent}var ${name} = ${emitExpr(s.value)};`);
        } else {
          const lhs = s.index ? `${name}[${emitExpr(s.index)}]` : name;
          lines.push(`${indent}${lhs} = ${emitExpr(s.value)};`);
        }
      } else if (s.kind === 'Output') {
        if (s.args.length <= 1) {
          lines.push(`${indent}Console.WriteLine(${s.args[0] ? emitExpr(s.args[0]) : ''});`);
        } else {
          lines.push(`${indent}Console.WriteLine(string.Join(" ", new object?[] { ${s.args.map(emitExpr).join(', ')} }));`);
        }
      } else if (s.kind === 'InputStmt') {
        const target = csVar(s.target);
        if (s.prompt) lines.push(`${indent}Console.Write(${emitExpr(s.prompt)});`);
        if (!declared.has(s.target)) {
          declared.add(s.target);
          lines.push(`${indent}var ${target} = Console.ReadLine() ?? "";`);
        } else {
          lines.push(`${indent}${target} = Console.ReadLine() ?? "";`);
        }
      } else if (s.kind === 'If') {
        s.branches.forEach((b, i) => {
          lines.push(`${indent}${i === 0 ? 'if' : 'else if'} (${emitExpr(b.condition)})`);
          lines.push(`${indent}{`);
          emitBlock(b.body, indent + '    ', new Set(declared), inValueFunc);
          lines.push(`${indent}}`);
        });
        if (s.elseBody) {
          lines.push(`${indent}else`);
          lines.push(`${indent}{`);
          emitBlock(s.elseBody, indent + '    ', new Set(declared), inValueFunc);
          lines.push(`${indent}}`);
        }
      } else if (s.kind === 'While') {
        lines.push(`${indent}while (${emitExpr(s.condition)})`);
        lines.push(`${indent}{`);
        emitBlock(s.body, indent + '    ', new Set(declared), inValueFunc);
        lines.push(`${indent}}`);
      } else if (s.kind === 'For') {
        const loopVar = csVar(s.varName);
        const startExpr = emitExpr(s.start);
        const endExpr = emitExpr(s.end);
        const stepExpr = s.step ? emitExpr(s.step) : '1';
        const stepSign = getStaticStepSign(s.step);
        if (isStaticStepZero(s.step)) {
          warnOnce(`O ciclo "for (${s.varName})" tem passo 0 em C#, o que causaria um ciclo infinito.`);
        }
        const usesDouble =
          inferExprType(s.start) === 'double' ||
          inferExprType(s.end) === 'double' ||
          inferExprType(s.step) === 'double';
        const counterType = usesDouble ? 'double' : 'int';
        const alreadyDeclared = declared.has(s.varName);
        const initClause = alreadyDeclared ? `${loopVar} = ${startExpr}` : `${counterType} ${loopVar} = ${startExpr}`;
        const inner = new Set(declared);
        inner.add(s.varName);
        if (stepSign === 'unknown') {
          const id = ++dynamicLoopCounter;
          const endVar = `__end${id}`;
          const stepVar = `__step${id}`;
          lines.push(`${indent}{`);
          lines.push(`${indent}    var ${endVar} = ${endExpr};`);
          lines.push(`${indent}    var ${stepVar} = ${stepExpr};`);
          lines.push(`${indent}    for (${initClause}; ${stepVar} >= 0 ? ${loopVar} <= ${endVar} : ${loopVar} >= ${endVar}; ${loopVar} += ${stepVar})`);
          lines.push(`${indent}    {`);
          emitBlock(s.body, indent + '        ', inner, inValueFunc);
          lines.push(`${indent}    }`);
          lines.push(`${indent}}`);
        } else {
          const cmp = stepSign === 'negative' ? '>=' : '<=';
          lines.push(`${indent}for (${initClause}; ${loopVar} ${cmp} ${endExpr}; ${loopVar} += ${stepExpr})`);
          lines.push(`${indent}{`);
          emitBlock(s.body, indent + '    ', inner, inValueFunc);
          lines.push(`${indent}}`);
        }
      } else if (s.kind === 'Return') {
        if (s.value) {
          lines.push(`${indent}return ${emitExpr(s.value)};`);
        } else if (inValueFunc) {
          lines.push(`${indent}return null;`);
        } else {
          lines.push(`${indent}return;`);
        }
      } else if (s.kind === 'Break') {
        lines.push(`${indent}break;`);
      } else if (s.kind === 'Continue') {
        lines.push(`${indent}continue;`);
      } else if (s.kind === 'ExprStmt') {
        lines.push(`${indent}${emitExpr(s.expr)};`);
      }
    }
  };

  for (const fn of funcDecls) {
    const retInfo = analyzeReturns(fn.body);
    const fnName = funcNameMap.get(fn.name) ?? sanitizeCSharpIdentifier(fn.name, 'Funcao', false);
    const retType = retInfo.hasValue ? 'dynamic' : 'void';
    if (retInfo.hasValue && retInfo.hasBare) {
      warnOnce(`A função "${fn.name}" possui retornos mistos (com e sem valor) em C#; os retornos vazios foram convertidos para "return null;".`);
    }
    const params = fn.params.map((p) => `dynamic ${csVar(p)}`).join(', ');
    lines.push(`        static ${retType} ${fnName}(${params})`);
    lines.push('        {');
    emitBlock(fn.body, '            ', new Set(fn.params), retInfo.hasValue);
    if (retInfo.hasValue && !retInfo.alwaysReturns) {
      warnOnce(`A função "${fn.name}" pode terminar sem retorno explícito em C#; foi adicionado "return null;" no final.`);
      lines.push('            return null;');
    }
    lines.push('        }');
    lines.push('');
  }

  lines.push('        static void Main(string[] args)');
  lines.push('        {');
  emitBlock(mainStmts, '            ', new Set(), false);
  lines.push('        }');
  lines.push('    }');
  lines.push('}');
  return lines.join('\n') + '\n';
}

function exportVisuAlg(ast: ProgramAST, used: Set<string>, warnings: string[]): string {
  const warnOnce = createWarnOnce(warnings);
  const varsMap = new Map<string, string>();
  const collectVars = (stmts: Stmt[]) => {
    for (const s of stmts) {
      if (s.kind === 'VarDecl') {
        if (s.init?.kind === 'List') {
          warnOnce(`A lista "${s.name}" foi convertida para vetor no VisuAlg; confirme o tamanho fixo.`);
          const elemType = inferListElementType(s.init.elements, 'visualg');
          varsMap.set(s.name, `vetor [0..${Math.max(0, s.init.elements.length - 1)}] de ${elemType}`);
        } else {
          varsMap.set(s.name, mapTypeAnnotation(s.typeAnnotation, s.init, 'visualg'));
        }
      } else if (s.kind === 'Assign' && !varsMap.has(s.name)) {
        varsMap.set(s.name, mapTypeAnnotation(null, s.value, 'visualg'));
      } else if (s.kind === 'For') {
        if (!varsMap.has(s.varName)) {
          varsMap.set(s.varName, 'inteiro');
        }
        collectVars(s.body);
      } else if (s.kind === 'InputStmt' && !varsMap.has(s.target)) {
        varsMap.set(s.target, 'caracter');
      } else if (s.kind === 'If') {
        s.branches.forEach((b) => collectVars(b.body));
        if (s.elseBody) collectVars(s.elseBody);
      } else if (s.kind === 'While') {
        collectVars(s.body);
      }
    }
  };
  collectVars(ast.statements);

  const unsupportedBuiltins = [...used].filter((fn) => !VISUALG_SUPPORTED_BUILTINS.has(fn));
  if (unsupportedBuiltins.length > 0) {
    warnOnce(`O VisuAlg possui suporte limitado para funções externas (${unsupportedBuiltins.join(', ')}).`);
  }

  const emitExpr = (e: Expr): string => {
    switch (e.kind) {
      case 'Literal':
        if (typeof e.value === 'boolean') return e.value ? 'verdadeiro' : 'falso';
        if (typeof e.value === 'string') return escapeStr(e.value);
        return String(e.value ?? 0);
      case 'Ident':
        return e.name;
      case 'List':
        warnOnce('Literal de lista em expressão não é directamente suportado no VisuAlg; declare como vetor estático na secção var.');
        return `[${e.elements.map(emitExpr).join(', ')}]`;
      case 'Index':
        return `${emitExpr(e.target)}[${emitExpr(e.index)}]`;
      case 'Input':
        warnOnce('A leitura de dados como expressão não é compatível com o VisuAlg; substitua por uma instrução leia(variavel) separada.');
        return 'leia()';
      case 'Unary':
        return e.op === '!' ? `nao (${emitExpr(e.operand)})` : `-${e.operand.kind === 'Binary' ? `(${emitExpr(e.operand)})` : emitExpr(e.operand)}`;
      case 'Binary': {
        const op =
          e.op === '==' ? '=' : e.op === '!=' ? '<>' : e.op === '&&' ? 'e' : e.op === '||' ? 'ou' : e.op;
        const left = formatBinaryOperand(e.left, e.op, 'left', emitExpr);
        const right = formatBinaryOperand(e.right, e.op, 'right', emitExpr);
        return `${left} ${op} ${right}`;
      }
      case 'Call': {
        const args = e.args.map(emitExpr);
        if (e.callee === 'raiz') return `raizq(${args[0] ?? '0'})`;
        if (e.callee === 'absoluto') return `abs(${args[0] ?? '0'})`;
        return `${e.callee}(${args.join(', ')})`;
      }
    }
  };

  const lines: string[] = [`algoritmo "${ast.programName ?? 'ProgramaMukanda'}"`, 'var'];
  for (const [vName, vType] of varsMap.entries()) {
    lines.push(`   ${vName}: ${vType}`);
  }
  lines.push('inicio');

  const emitBlock = (stmts: Stmt[], indent: string) => {
    for (const s of stmts) {
      if (s.kind === 'ProgramHeader' || s.kind === 'Import') continue;
      if (s.kind === 'VarDecl') {
        if (s.init && s.init.kind !== 'List') {
          lines.push(`${indent}${s.name} <- ${emitExpr(s.init)}`);
        }
      } else if (s.kind === 'Assign') {
        const lhs = s.index ? `${s.name}[${emitExpr(s.index)}]` : s.name;
        lines.push(`${indent}${lhs} <- ${emitExpr(s.value)}`);
      } else if (s.kind === 'Output') {
        lines.push(`${indent}escreval(${s.args.map(emitExpr).join(', ')})`);
      } else if (s.kind === 'InputStmt') {
        if (s.prompt) lines.push(`${indent}escreva(${emitExpr(s.prompt)})`);
        lines.push(`${indent}leia(${s.target})`);
      } else if (s.kind === 'If') {
        const first = s.branches[0];
        if (first) {
          lines.push(`${indent}se ${emitExpr(first.condition)} entao`);
          emitBlock(first.body, indent + '   ');
        }
        if (s.branches.length > 1 || s.elseBody) {
          lines.push(`${indent}senao`);
          if (s.branches.length > 1) {
            // Nested se inside senao
            const restIf: Stmt = {
              kind: 'If',
              branches: s.branches.slice(1),
              elseBody: s.elseBody,
              span: s.span,
            };
            emitBlock([restIf], indent + '   ');
          } else if (s.elseBody) {
            emitBlock(s.elseBody, indent + '   ');
          }
        }
        lines.push(`${indent}fimse`);
      } else if (s.kind === 'While') {
        lines.push(`${indent}enquanto ${emitExpr(s.condition)} faca`);
        emitBlock(s.body, indent + '   ');
        lines.push(`${indent}fimenquanto`);
      } else if (s.kind === 'For') {
        const stepPart = s.step ? ` passo ${emitExpr(s.step)}` : '';
        lines.push(`${indent}para ${s.varName} de ${emitExpr(s.start)} ate ${emitExpr(s.end)}${stepPart} faca`);
        emitBlock(s.body, indent + '   ');
        lines.push(`${indent}fimpara`);
      } else if (s.kind === 'Break') {
        lines.push(`${indent}interrompa`);
      } else if (s.kind === 'Continue') {
        warnOnce('A instrução "continue" não possui equivalente directo no VisuAlg; adapte a lógica do ciclo com uma condição "se".');
        lines.push(`${indent}// continue nao suportado diretamente no VisuAlg`);
      } else if (s.kind === 'Return') {
        warnOnce('A instrução "retorne" exige declaração formal dentro de um bloco funcao acima de inicio no VisuAlg 3.0.');
        lines.push(`${indent}// retorne${s.value ? ' ' + emitExpr(s.value) : ''}`);
      } else if (s.kind === 'FuncDecl') {
        warnOnce(`A função "${s.name}" foi exportada como bloco comentada; ajuste para funcao/procedimento acima de inicio no VisuAlg 3.0.`);
        lines.push(`${indent}// funcao ${s.name}(${s.params.join(', ')})`);
      } else if (s.kind === 'ExprStmt') {
        lines.push(`${indent}${emitExpr(s.expr)}`);
      }
    }
  };

  emitBlock(ast.statements, '   ');
  lines.push('fimalgoritmo');
  return lines.join('\n') + '\n';
}

function exportPortugol(ast: ProgramAST, used: Set<string>, warnings: string[]): string {
  const warnOnce = createWarnOnce(warnings);
  const lines: string[] = ['programa', '{'];
  const needsMat = ['raiz', 'potencia', 'absoluto', 'arredondar', 'minimo', 'maximo'].some((f) => used.has(f));
  const needsTxt = ['tamanho_texto', 'maiusculas', 'minusculas', 'substituir_texto', 'contem_texto'].some((f) => used.has(f));
  const needsUtil = used.has('aleatorio');
  if (needsMat) lines.push('   inclua biblioteca Matematica --> mat');
  if (needsTxt) lines.push('   inclua biblioteca Texto --> txt');
  if (needsUtil) lines.push('   inclua biblioteca Util --> u');
  if (needsMat || needsTxt || needsUtil) lines.push('');

  const listSizes = new Map<string, number>();

  const emitExpr = (e: Expr): string => {
    switch (e.kind) {
      case 'Literal':
        if (typeof e.value === 'boolean') return e.value ? 'verdadeiro' : 'falso';
        if (typeof e.value === 'string') return escapeStr(e.value);
        return String(e.value ?? 0);
      case 'Ident':
        return e.name;
      case 'List':
        return `{ ${e.elements.map(emitExpr).join(', ')} }`;
      case 'Index':
        return `${emitExpr(e.target)}[${emitExpr(e.index)}]`;
      case 'Input':
        warnOnce('A leitura de dados como expressão não é compatível com o Portugol Studio; substitua por uma instrução leia(variavel) separada.');
        return '/* leia no destino */ ""';
      case 'Unary':
        return e.op === '!' ? `nao (${emitExpr(e.operand)})` : `-${e.operand.kind === 'Binary' ? `(${emitExpr(e.operand)})` : emitExpr(e.operand)}`;
      case 'Binary': {
        const op = e.op === '&&' ? 'e' : e.op === '||' ? 'ou' : e.op;
        const left = formatBinaryOperand(e.left, e.op, 'left', emitExpr);
        const right = formatBinaryOperand(e.right, e.op, 'right', emitExpr);
        return `${left} ${op} ${right}`;
      }
      case 'Call': {
        const args = e.args.map(emitExpr);
        switch (e.callee) {
          case 'raiz': return `mat.raiz(${args[0] ?? '0'}, 2.0)`;
          case 'potencia': return `mat.potencia(${args[0] ?? '0'}, ${args[1] ?? '1'})`;
          case 'absoluto': return `mat.valor_absoluto(${args[0] ?? '0'})`;
          case 'arredondar': return `mat.arredondar(${args[0] ?? '0'}, 0)`;
          case 'minimo': return `mat.menor_numero(${args[0] ?? '0'}, ${args[1] ?? '0'})`;
          case 'maximo': return `mat.maior_numero(${args[0] ?? '0'}, ${args[1] ?? '0'})`;
          case 'aleatorio': return `u.sorteia(${args[0] ?? '0'}, ${args[1] ?? '10'})`;
          case 'tamanho_texto': return `txt.numero_caracteres(${args[0] ?? '""'})`;
          case 'maiusculas': return `txt.caixa_alta(${args[0] ?? '""'})`;
          case 'minusculas': return `txt.caixa_baixa(${args[0] ?? '""'})`;
          case 'substituir_texto': return `txt.substituir(${args[0] ?? '""'}, ${args[1] ?? '""'}, ${args[2] ?? '""'})`;
          case 'contem_texto': return `(txt.posicao_texto(${args[1] ?? '""'}, ${args[0] ?? '""'}, 0) >= 0)`;
          case 'tamanho_lista': {
            const firstArg = e.args[0];
            if (firstArg?.kind === 'Ident' && listSizes.has(firstArg.name)) {
              return String(listSizes.get(firstArg.name)!);
            }
            if (firstArg?.kind === 'List') {
              return String(firstArg.elements.length);
            }
            warnOnce('tamanho_lista sem tamanho estático conhecido requer adaptação manual no Portugol Studio.');
            return `/* tamanho_lista */ ${args[0] ?? '0'}`;
          }
          case 'inverter_lista':
            warnOnce('inverter_lista não possui equivalente nativo no Portugol Studio; use um ciclo inverso sobre o vector.');
            return `/* inverter_lista(${args[0] ?? ''}) */`;
          default: return `${e.callee}(${args.join(', ')})`;
        }
      }
    }
  };

  if (used.has('adicionar_item') || used.has('ordenar_lista') || used.has('inverter_lista')) {
    warnOnce('Portugol Studio utiliza vectores de tamanho fixo; operações dinâmicas de lista requerem adaptação manual.');
  }

  let dynamicStepCounter = 0;

  const funcDecls = ast.statements.filter((s): s is Extract<Stmt, { kind: 'FuncDecl' }> => s.kind === 'FuncDecl');
  const mainStmts = ast.statements.filter((s) => s.kind !== 'FuncDecl' && s.kind !== 'Import' && s.kind !== 'ProgramHeader');

  // Pre-compute function parameter and return types so cross-calls infer accurately
  const funcParamTypes = new Map<string, Map<string, 'inteiro' | 'real' | 'logico' | 'cadeia'>>();
  const funcReturnSimple = new Map<string, SimpleExprType>();
  for (const fn of funcDecls) {
    funcParamTypes.set(fn.name, inferPortugolParamTypes(fn.params, fn.body));
  }
  for (const fn of funcDecls) {
    const ret = inferPortugolReturnType(fn.body, funcParamTypes.get(fn.name)!, funcReturnSimple);
    if (ret !== 'vazio') {
      funcReturnSimple.set(fn.name, portugolTypeToSimple(ret));
    }
  }

  const emitBlock = (stmts: Stmt[], indent: string, declared: Set<string>) => {
    for (const s of stmts) {
      if (s.kind === 'VarDecl') {
        declared.add(s.name);
        if (s.init?.kind === 'List') {
          listSizes.set(s.name, s.init.elements.length);
          const elemType = inferListElementType(s.init.elements, 'portugol');
          lines.push(`${indent}${elemType} ${s.name}[${s.init.elements.length}] = ${emitExpr(s.init)}`);
        } else {
          const pType = mapTypeAnnotation(s.typeAnnotation, s.init, 'portugol');
          lines.push(`${indent}${s.isConst ? 'const ' : ''}${pType} ${s.name}${s.init ? ' = ' + emitExpr(s.init) : ''}`);
        }
      } else if (s.kind === 'Assign') {
        if (!s.index && s.value.kind === 'List') {
          listSizes.set(s.name, s.value.elements.length);
          if (!declared.has(s.name)) {
            declared.add(s.name);
            const elemType = inferListElementType(s.value.elements, 'portugol');
            lines.push(`${indent}${elemType} ${s.name}[${s.value.elements.length}] = ${emitExpr(s.value)}`);
          } else {
            warnOnce(`Atribuição de nova lista a "${s.name}" sem tamanho estático não é suportada directamente em Portugol Studio.`);
            lines.push(`${indent}// reatribuicao de vector nao suportada: ${s.name} = ${emitExpr(s.value)}`);
          }
        } else if (!s.index && !declared.has(s.name)) {
          declared.add(s.name);
          const pType = mapTypeAnnotation(null, s.value, 'portugol');
          lines.push(`${indent}${pType} ${s.name} = ${emitExpr(s.value)}`);
        } else {
          const lhs = s.index ? `${s.name}[${emitExpr(s.index)}]` : s.name;
          lines.push(`${indent}${lhs} = ${emitExpr(s.value)}`);
        }
      } else if (s.kind === 'Output') {
        if (s.args.length === 0) {
          lines.push(`${indent}escreva("\\n")`);
        } else {
          const cleaned: string[] = [];
          for (let i = 0; i < s.args.length; i++) {
            const arg = s.args[i];
            const rendered = emitExpr(arg);
            if (i > 0) {
              const prev = s.args[i - 1];
              const prevEndsWithSpace = prev.kind === 'Literal' && typeof prev.value === 'string' && /\s$/.test(prev.value);
              const currStartsWithSpace = arg.kind === 'Literal' && typeof arg.value === 'string' && /^\s/.test(arg.value);
              if (!prevEndsWithSpace && !currStartsWithSpace) {
                cleaned.push('" "');
              }
            }
            cleaned.push(rendered);
          }
          lines.push(`${indent}escreva(${cleaned.join(', ')}, "\\n")`);
        }
      } else if (s.kind === 'InputStmt') {
        if (s.prompt) lines.push(`${indent}escreva(${emitExpr(s.prompt)})`);
        if (!declared.has(s.target)) {
          declared.add(s.target);
          lines.push(`${indent}cadeia ${s.target}`);
        }
        lines.push(`${indent}leia(${s.target})`);
      } else if (s.kind === 'If') {
        s.branches.forEach((b, i) => {
          lines.push(`${indent}${i === 0 ? 'se' : 'senao se'} (${emitExpr(b.condition)})`);
          lines.push(`${indent}{`);
          emitBlock(b.body, indent + '   ', new Set(declared));
          lines.push(`${indent}}`);
        });
        if (s.elseBody) {
          lines.push(`${indent}senao`);
          lines.push(`${indent}{`);
          emitBlock(s.elseBody, indent + '   ', new Set(declared));
          lines.push(`${indent}}`);
        }
      } else if (s.kind === 'While') {
        lines.push(`${indent}enquanto (${emitExpr(s.condition)})`);
        lines.push(`${indent}{`);
        emitBlock(s.body, indent + '   ', new Set(declared));
        lines.push(`${indent}}`);
      } else if (s.kind === 'For') {
        const startExpr = emitExpr(s.start);
        const endExpr = emitExpr(s.end);
        const stepSign = getStaticStepSign(s.step);
        const inner = new Set(declared);
        inner.add(s.varName);
        if (stepSign === 'negative' && s.step) {
          const absStep =
            s.step.kind === 'Literal' && typeof s.step.value === 'number'
              ? String(Math.abs(s.step.value))
              : s.step.kind === 'Unary' && s.step.op === '-'
                ? emitExpr(s.step.operand)
                : `(${emitExpr(s.step)}) * -1`;
          lines.push(`${indent}para (inteiro ${s.varName} = ${startExpr}; ${s.varName} >= ${endExpr}; ${s.varName} -= ${absStep})`);
        } else if (stepSign === 'unknown' && s.step) {
          const stepVar = `__passo${++dynamicStepCounter}`;
          const stepExpr = emitExpr(s.step);
          warnOnce(`O passo do ciclo "para (${s.varName})" não é constante; confirme a direcção da comparação em Portugol Studio.`);
          lines.push(`${indent}inteiro ${stepVar} = ${stepExpr}`);
          lines.push(`${indent}para (inteiro ${s.varName} = ${startExpr}; ((${stepVar} >= 0) e (${s.varName} <= ${endExpr})) ou ((${stepVar} < 0) e (${s.varName} >= ${endExpr})); ${s.varName} += ${stepVar})`);
        } else {
          const stepExpr = s.step ? emitExpr(s.step) : '1';
          lines.push(`${indent}para (inteiro ${s.varName} = ${startExpr}; ${s.varName} <= ${endExpr}; ${s.varName} += ${stepExpr})`);
        }
        lines.push(`${indent}{`);
        emitBlock(s.body, indent + '   ', inner);
        lines.push(`${indent}}`);
      } else if (s.kind === 'Return') {
        lines.push(`${indent}retorne${s.value ? ' ' + emitExpr(s.value) : ''}`);
      } else if (s.kind === 'Break') {
        lines.push(`${indent}pare`);
      } else if (s.kind === 'Continue') {
        warnOnce('A instrução "continue" não é suportada directamente no Portugol Studio; adapte o corpo do ciclo com uma condição "se".');
        lines.push(`${indent}// continue nao suportado diretamente em Portugol Studio`);
      } else if (s.kind === 'ExprStmt') {
        lines.push(`${indent}${emitExpr(s.expr)}`);
      }
    }
  };

  for (const fn of funcDecls) {
    const paramTypes = funcParamTypes.get(fn.name)!;
    const retType = inferPortugolReturnType(fn.body, paramTypes, funcReturnSimple);
    const paramList = fn.params.map((p) => `${paramTypes.get(p) ?? 'cadeia'} ${p}`).join(', ');
    lines.push(`   funcao ${retType} ${fn.name}(${paramList})`);
    lines.push('   {');
    emitBlock(fn.body, '      ', new Set(fn.params));
    lines.push('   }');
    lines.push('');
  }

  lines.push('   funcao inicio()');
  lines.push('   {');
  emitBlock(mainStmts, '      ', new Set());
  lines.push('   }');
  lines.push('}');
  return lines.join('\n') + '\n';
}
