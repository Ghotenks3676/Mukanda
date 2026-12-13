import type { Expr, ProgramAST, Stmt, TypeAnnotation } from './ast.js';
import type { ExportResult, ProgrammingLanguageId } from './types.js';

function stripExt(name: string): string {
  return name.replace(/\.[^.]+$/, '');
}

function inferExprType(expr: Expr | null): 'int' | 'double' | 'string' | 'bool' | 'list' | 'var' {
  if (!expr) return 'var';
  if (expr.kind === 'Literal') {
    if (typeof expr.value === 'number') return Number.isInteger(expr.value) ? 'int' : 'double';
    if (typeof expr.value === 'string') return 'string';
    if (typeof expr.value === 'boolean') return 'bool';
  }
  if (expr.kind === 'List') return 'list';
  if (expr.kind === 'Input') return 'string';
  if (expr.kind === 'Binary') {
    if (['==', '!=', '<', '<=', '>', '>=', '&&', '||'].includes(expr.op)) return 'bool';
    if (expr.op === '+') {
      const l = inferExprType(expr.left);
      const r = inferExprType(expr.right);
      if (l === 'string' || r === 'string') return 'string';
    }
    if (['+', '-', '*', '/', '%'].includes(expr.op)) {
      const l = inferExprType(expr.left);
      const r = inferExprType(expr.right);
      if (l === 'double' || r === 'double' || expr.op === '/') return 'double';
      if (l === 'int' && r === 'int') return 'int';
    }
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
        return `${emitExpr(e.left)} ${op} ${emitExpr(e.right)}`;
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
  const lines: string[] = [
    'using System;',
    'using System.Collections.Generic;',
    'using System.Linq;',
    '',
    `namespace ${(ast.programName ?? 'MukandaApp').replace(/[^\p{L}\p{N}_]/gu, '') || 'MukandaApp'}`,
    '{',
    '    internal class Program',
    '    {',
  ];

  const emitExpr = (e: Expr): string => {
    switch (e.kind) {
      case 'Literal':
        if (e.value === null) return 'null';
        if (typeof e.value === 'boolean') return e.value ? 'true' : 'false';
        if (typeof e.value === 'string') return escapeStr(e.value);
        return String(e.value);
      case 'Ident':
        return e.name;
      case 'List':
        return `new List<object> { ${e.elements.map(emitExpr).join(', ')} }`;
      case 'Index':
        return `${emitExpr(e.target)}[${emitExpr(e.index)}]`;
      case 'Input':
        return e.prompt
          ? `((Func<string>)(() => { Console.Write(${emitExpr(e.prompt)}); return Console.ReadLine() ?? ""; }))()`
          : '(Console.ReadLine() ?? "")';
      case 'Unary':
        return `${e.op}${emitExpr(e.operand)}`;
      case 'Binary':
        return `${emitExpr(e.left)} ${e.op} ${emitExpr(e.right)}`;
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
          case 'texto': return `Convert.ToString(${args[0] ?? '""'})`;
          case 'numero': return `Convert.ToDouble(${args[0] ?? '0'})`;
          default: return `${e.callee}(${args.join(', ')})`;
        }
      }
    }
  };

  if (used.has('ordenar_lista') || used.has('inverter_lista')) {
    warnings.push('Funções dinâmicas de lista (ordenar_lista/inverter_lista) em C# podem exigir conversão de tipo explícita.');
  }

  const funcDecls = ast.statements.filter((s): s is Extract<Stmt, { kind: 'FuncDecl' }> => s.kind === 'FuncDecl');
  const mainStmts = ast.statements.filter((s) => s.kind !== 'FuncDecl' && s.kind !== 'Import' && s.kind !== 'ProgramHeader');

  const emitBlock = (stmts: Stmt[], indent: string, declared: Set<string>) => {
    for (const s of stmts) {
      if (s.kind === 'VarDecl') {
        const csType = mapTypeAnnotation(s.typeAnnotation, s.init, 'csharp');
        declared.add(s.name);
        if (s.isConst && csType !== 'var') {
          lines.push(`${indent}const ${csType} ${s.name} = ${s.init ? emitExpr(s.init) : 'null'};`);
        } else {
          lines.push(`${indent}${csType === 'var' && !s.init ? 'object?' : csType} ${s.name}${s.init ? ' = ' + emitExpr(s.init) : ''};`);
        }
      } else if (s.kind === 'Assign') {
        if (!s.index && !declared.has(s.name)) {
          declared.add(s.name);
          lines.push(`${indent}var ${s.name} = ${emitExpr(s.value)};`);
        } else {
          const lhs = s.index ? `${s.name}[${emitExpr(s.index)}]` : s.name;
          lines.push(`${indent}${lhs} = ${emitExpr(s.value)};`);
        }
      } else if (s.kind === 'Output') {
        if (s.args.length <= 1) {
          lines.push(`${indent}Console.WriteLine(${s.args[0] ? emitExpr(s.args[0]) : ''});`);
        } else {
          lines.push(`${indent}Console.WriteLine(string.Join(" ", new object?[] { ${s.args.map(emitExpr).join(', ')} }));`);
        }
      } else if (s.kind === 'InputStmt') {
        if (s.prompt) lines.push(`${indent}Console.Write(${emitExpr(s.prompt)});`);
        if (!declared.has(s.target)) {
          declared.add(s.target);
          lines.push(`${indent}var ${s.target} = Console.ReadLine() ?? "";`);
        } else {
          lines.push(`${indent}${s.target} = Console.ReadLine() ?? "";`);
        }
      } else if (s.kind === 'If') {
        s.branches.forEach((b, i) => {
          lines.push(`${indent}${i === 0 ? 'if' : 'else if'} (${emitExpr(b.condition)})`);
          lines.push(`${indent}{`);
          emitBlock(b.body, indent + '    ', new Set(declared));
          lines.push(`${indent}}`);
        });
        if (s.elseBody) {
          lines.push(`${indent}else`);
          lines.push(`${indent}{`);
          emitBlock(s.elseBody, indent + '    ', new Set(declared));
          lines.push(`${indent}}`);
        }
      } else if (s.kind === 'While') {
        lines.push(`${indent}while (${emitExpr(s.condition)})`);
        lines.push(`${indent}{`);
        emitBlock(s.body, indent + '    ', new Set(declared));
        lines.push(`${indent}}`);
      } else if (s.kind === 'For') {
        const step = s.step ? emitExpr(s.step) : '1';
        lines.push(`${indent}for (int ${s.varName} = ${emitExpr(s.start)}; ${s.varName} <= ${emitExpr(s.end)}; ${s.varName} += ${step})`);
        lines.push(`${indent}{`);
        const inner = new Set(declared);
        inner.add(s.varName);
        emitBlock(s.body, indent + '    ', inner);
        lines.push(`${indent}}`);
      } else if (s.kind === 'Return') {
        lines.push(`${indent}return${s.value ? ' ' + emitExpr(s.value) : ''};`);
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
    const hasReturn = JSON.stringify(fn.body).includes('"kind":"Return"');
    const retType = hasReturn ? 'dynamic' : 'void';
    const params = fn.params.map((p) => `dynamic ${p}`).join(', ');
    lines.push(`        static ${retType} ${fn.name}(${params})`);
    lines.push('        {');
    emitBlock(fn.body, '            ', new Set(fn.params));
    lines.push('        }');
    lines.push('');
  }

  lines.push('        static void Main(string[] args)');
  lines.push('        {');
  emitBlock(mainStmts, '            ', new Set());
  lines.push('        }');
  lines.push('    }');
  lines.push('}');
  return lines.join('\n') + '\n';
}

function exportVisuAlg(ast: ProgramAST, used: Set<string>, warnings: string[]): string {
  const varsMap = new Map<string, string>();
  const collectVars = (stmts: Stmt[]) => {
    for (const s of stmts) {
      if (s.kind === 'VarDecl') {
        if (s.init?.kind === 'List') {
          warnings.push(`A lista "${s.name}" foi convertida para vetor no VisuAlg; confirme o tamanho fixo.`);
          varsMap.set(s.name, `vetor [0..${Math.max(0, s.init.elements.length - 1)}] de real`);
        } else {
          varsMap.set(s.name, mapTypeAnnotation(s.typeAnnotation, s.init, 'visualg'));
        }
      } else if (s.kind === 'Assign' && !varsMap.has(s.name)) {
        varsMap.set(s.name, mapTypeAnnotation(null, s.value, 'visualg'));
      } else if (s.kind === 'For' && !varsMap.has(s.varName)) {
        varsMap.set(s.varName, 'inteiro');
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

  if (used.size > 0) {
    warnings.push('O VisuAlg possui suporte limitado para funções de bibliotecas externas (ex.: listas e texto avançado).');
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
        return `[${e.elements.map(emitExpr).join(', ')}]`;
      case 'Index':
        return `${emitExpr(e.target)}[${emitExpr(e.index)}]`;
      case 'Input':
        return 'leia()';
      case 'Unary':
        return e.op === '!' ? `nao (${emitExpr(e.operand)})` : `-${emitExpr(e.operand)}`;
      case 'Binary': {
        const op =
          e.op === '==' ? '=' : e.op === '!=' ? '<>' : e.op === '&&' ? 'e' : e.op === '||' ? 'ou' : e.op;
        return `${emitExpr(e.left)} ${op} ${emitExpr(e.right)}`;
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
      } else if (s.kind === 'FuncDecl') {
        warnings.push(`A função "${s.name}" foi exportada como bloco comentada; ajuste para funcao/procedimento acima de inicio no VisuAlg 3.0.`);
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
  const lines: string[] = ['programa', '{'];
  const needsMat = ['raiz', 'potencia', 'absoluto', 'arredondar', 'minimo', 'maximo'].some((f) => used.has(f));
  const needsTxt = ['tamanho_texto', 'maiusculas', 'minusculas', 'substituir_texto'].some((f) => used.has(f));
  const needsUtil = used.has('aleatorio');
  if (needsMat) lines.push('   inclua biblioteca Matematica --> mat');
  if (needsTxt) lines.push('   inclua biblioteca Texto --> txt');
  if (needsUtil) lines.push('   inclua biblioteca Util --> u');
  if (needsMat || needsTxt || needsUtil) lines.push('');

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
        return '/* leia no destino */ ""';
      case 'Unary':
        return e.op === '!' ? `nao (${emitExpr(e.operand)})` : `-${emitExpr(e.operand)}`;
      case 'Binary': {
        const op = e.op === '&&' ? 'e' : e.op === '||' ? 'ou' : e.op;
        return `${emitExpr(e.left)} ${op} ${emitExpr(e.right)}`;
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
          default: return `${e.callee}(${args.join(', ')})`;
        }
      }
    }
  };

  if (used.has('adicionar_item') || used.has('ordenar_lista')) {
    warnings.push('Portugol Studio utiliza vectores de tamanho fixo; operações dinâmicas de lista requerem adaptação manual.');
  }

  const funcDecls = ast.statements.filter((s): s is Extract<Stmt, { kind: 'FuncDecl' }> => s.kind === 'FuncDecl');
  const mainStmts = ast.statements.filter((s) => s.kind !== 'FuncDecl' && s.kind !== 'Import' && s.kind !== 'ProgramHeader');

  const emitBlock = (stmts: Stmt[], indent: string, declared: Set<string>) => {
    for (const s of stmts) {
      if (s.kind === 'VarDecl') {
        declared.add(s.name);
        const pType = mapTypeAnnotation(s.typeAnnotation, s.init, 'portugol');
        if (s.init?.kind === 'List') {
          lines.push(`${indent}${pType} ${s.name}[${s.init.elements.length}] = ${emitExpr(s.init)}`);
        } else {
          lines.push(`${indent}${s.isConst ? 'const ' : ''}${pType} ${s.name}${s.init ? ' = ' + emitExpr(s.init) : ''}`);
        }
      } else if (s.kind === 'Assign') {
        if (!s.index && !declared.has(s.name)) {
          declared.add(s.name);
          const pType = mapTypeAnnotation(null, s.value, 'portugol');
          lines.push(`${indent}${pType} ${s.name} = ${emitExpr(s.value)}`);
        } else {
          const lhs = s.index ? `${s.name}[${emitExpr(s.index)}]` : s.name;
          lines.push(`${indent}${lhs} = ${emitExpr(s.value)}`);
        }
      } else if (s.kind === 'Output') {
        const joined = s.args.map(emitExpr).join(', " ", ');
        lines.push(`${indent}escreva(${joined}${s.args.length > 0 ? ', "\\n"' : '"\\n"'})`);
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
        const step = s.step ? emitExpr(s.step) : '1';
        lines.push(`${indent}para (inteiro ${s.varName} = ${emitExpr(s.start)}; ${s.varName} <= ${emitExpr(s.end)}; ${s.varName} += ${step})`);
        lines.push(`${indent}{`);
        const inner = new Set(declared);
        inner.add(s.varName);
        emitBlock(s.body, indent + '   ', inner);
        lines.push(`${indent}}`);
      } else if (s.kind === 'Return') {
        lines.push(`${indent}retorne${s.value ? ' ' + emitExpr(s.value) : ''}`);
      } else if (s.kind === 'Break') {
        lines.push(`${indent}pare`);
      } else if (s.kind === 'ExprStmt') {
        lines.push(`${indent}${emitExpr(s.expr)}`);
      }
    }
  };

  for (const fn of funcDecls) {
    lines.push(`   funcao vazio ${fn.name}(${fn.params.map((p) => `cadeia ${p}`).join(', ')})`);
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
