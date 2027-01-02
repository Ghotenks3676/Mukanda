import type { Expr, ProgramAST, Stmt, TypeAnnotation } from './ast.js';
import { getKeywordForConcept, normalizeKeyword } from './lexicon.js';
import type {
  Diagnostic,
  ExecutionSnapshot,
  ExecutionStatus,
  NationalLanguageVariant,
  RuntimeValue,
  SourceSpan,
  StackFrame,
  ValueType,
  VariableEntry,
} from './types.js';

interface EnvVar {
  value: RuntimeValue;
  type: ValueType;
  declaredType: TypeAnnotation;
  isConst: boolean;
}

interface ScopeFrame {
  name: string;
  line: number;
  vars: Map<string, EnvVar>;
}

interface UserFunc {
  name: string;
  params: string[];
  body: Stmt[];
}

type Signal =
  | { kind: 'none' }
  | { kind: 'break' }
  | { kind: 'continue' }
  | { kind: 'return'; value: RuntimeValue };

type YieldEvent =
  | { kind: 'step'; line: number }
  | { kind: 'input'; prompt: string };

class VMRuntimeError extends Error {
  diagnostic: Diagnostic;
  constructor(
    code: string,
    message: string,
    explanation: string,
    suggestion: string,
    span: SourceSpan
  ) {
    super(message);
    this.diagnostic = {
      id: `rt-${code}-${span.line}-${span.column}`,
      severity: 'error',
      code,
      message,
      explanation,
      suggestion,
      line: span.line,
      column: span.column,
      endLine: span.endLine,
      endColumn: span.endColumn,
    };
  }
}

function inferValueType(val: RuntimeValue): ValueType {
  if (val === null) return 'nulo';
  if (typeof val === 'number') return 'numero';
  if (typeof val === 'string') return 'texto';
  if (typeof val === 'boolean') return 'logico';
  if (Array.isArray(val)) return 'lista';
  return 'funcao';
}

export function formatRuntimeValue(val: RuntimeValue): string {
  if (val === null) return 'nulo';
  if (typeof val === 'boolean') return val ? 'verdadeiro' : 'falso';
  if (Array.isArray(val)) return `[${val.map(formatRuntimeValue).join(', ')}]`;
  if (typeof val === 'object') return `<função ${val.name}>`;
  return String(val);
}

export class MukandaVM {
  private ast: ProgramAST;
  private activeLibraries: Set<string>;
  private variant?: NationalLanguageVariant;
  private breakpoints = new Set<number>();
  private scopes: ScopeFrame[] = [];
  private functions = new Map<string, UserFunc>();
  private output: string[] = [];
  private status: ExecutionStatus = 'idle';
  private currentLine: number | null = null;
  private inputPrompt: string | null = null;
  private stepsExecuted = 0;
  private error: Diagnostic | null = null;
  private gen: Generator<YieldEvent, void, string | undefined> | null = null;
  private pendingDepthLimit: number | null = null;
  private lastAction: 'run' | 'stepInto' | 'stepOver' = 'run';
  private maxStepsPerRun = 50000;

  constructor(ast: ProgramAST, projectDependencies: string[] = [], variant?: NationalLanguageVariant) {
    this.ast = ast;
    this.activeLibraries = new Set([...ast.imports, ...projectDependencies]);
    this.variant = variant;
    this.reset();
  }

  setBreakpoints(lines: number[]) {
    this.breakpoints = new Set(lines);
  }

  reset() {
    this.scopes = [{ name: 'principal', line: 1, vars: new Map() }];
    this.functions = new Map();
    for (const stmt of this.ast.statements) {
      if (stmt.kind === 'FuncDecl') {
        this.functions.set(stmt.name, {
          name: stmt.name,
          params: stmt.params,
          body: stmt.body,
        });
      }
    }
    this.output = [];
    this.status = 'idle';
    this.currentLine = null;
    this.inputPrompt = null;
    this.stepsExecuted = 0;
    this.error = null;
    this.pendingDepthLimit = null;
    this.gen = this.createExecutionGenerator();
  }

  getSnapshot(): ExecutionSnapshot {
    const variables: VariableEntry[] = [];
    for (const scope of this.scopes) {
      for (const [name, entry] of scope.vars.entries()) {
        variables.push({
          name,
          value: entry.value,
          type: entry.type,
          isConst: entry.isConst,
          scope: scope.name,
        });
      }
    }

    const callStack: StackFrame[] = this.scopes.map((s) => ({
      name: s.name,
      line: s.line,
      variables: Array.from(s.vars.entries()).map(([name, entry]) => ({
        name,
        value: entry.value,
        type: entry.type,
        isConst: entry.isConst,
        scope: s.name,
      })),
    }));

    return {
      status: this.status,
      currentLine: this.currentLine,
      output: [...this.output],
      inputPrompt: this.inputPrompt,
      variables,
      callStack,
      stepsExecuted: this.stepsExecuted,
      error: this.error,
    };
  }

  startPaused(): ExecutionSnapshot {
    this.reset();
    this.status = 'paused';
    return this.stepInto();
  }

  run(): ExecutionSnapshot {
    if (!this.gen || this.status === 'finished' || this.status === 'error') {
      this.reset();
    }
    if (this.status === 'waiting_input') {
      return this.getSnapshot();
    }
    this.lastAction = 'run';
    this.status = 'running';
    this.pendingDepthLimit = null;
    return this.pumpUntilStop(false);
  }

  stepInto(): ExecutionSnapshot {
    if (!this.gen || this.status === 'finished' || this.status === 'error') {
      this.reset();
    }
    if (this.status === 'waiting_input') {
      return this.getSnapshot();
    }
    this.lastAction = 'stepInto';
    this.status = 'paused';
    this.pendingDepthLimit = null;
    return this.pumpUntilStop(true);
  }

  stepOver(): ExecutionSnapshot {
    if (!this.gen || this.status === 'finished' || this.status === 'error') {
      this.reset();
    }
    if (this.status === 'waiting_input') {
      return this.getSnapshot();
    }
    this.lastAction = 'stepOver';
    this.status = 'paused';
    this.pendingDepthLimit = this.scopes.length;
    return this.pumpUntilStop(true);
  }

  provideInput(rawInput: string): ExecutionSnapshot {
    if (this.status !== 'waiting_input' || !this.gen) {
      return this.getSnapshot();
    }
    this.inputPrompt = null;
    try {
      const next = this.gen.next(rawInput);
      if (next.done) {
        this.status = 'finished';
        this.currentLine = null;
        return this.getSnapshot();
      }
      if (next.value.kind === 'input') {
        this.status = 'waiting_input';
        this.inputPrompt = next.value.prompt;
        return this.getSnapshot();
      }
      this.currentLine = next.value.line;
      if (this.scopes.length > 0) {
        this.scopes[this.scopes.length - 1].line = next.value.line;
      }
      this.stepsExecuted++;

      if (
        this.lastAction === 'stepInto' ||
        (this.lastAction === 'stepOver' && this.scopes.length <= (this.pendingDepthLimit ?? Infinity)) ||
        this.breakpoints.has(next.value.line)
      ) {
        this.status = 'paused';
        return this.getSnapshot();
      }
      if (this.lastAction === 'stepOver') {
        this.status = 'paused';
        return this.pumpUntilStop(true);
      }
      this.status = 'running';
      return this.pumpUntilStop(false);
    } catch (err) {
      this.handleError(err);
      return this.getSnapshot();
    }
  }

  stop(): ExecutionSnapshot {
    this.status = 'idle';
    this.currentLine = null;
    this.inputPrompt = null;
    this.gen = null;
    return this.getSnapshot();
  }

  private pumpUntilStop(singleStep: boolean): ExecutionSnapshot {
    if (!this.gen) return this.getSnapshot();
    let localSteps = 0;
    try {
      while (localSteps < this.maxStepsPerRun) {
        const res = this.gen.next();
        if (res.done) {
          this.status = 'finished';
          this.currentLine = null;
          return this.getSnapshot();
        }
        const ev = res.value;
        if (ev.kind === 'input') {
          this.status = 'waiting_input';
          this.inputPrompt = ev.prompt;
          return this.getSnapshot();
        }
        this.currentLine = ev.line;
        if (this.scopes.length > 0) {
          this.scopes[this.scopes.length - 1].line = ev.line;
        }
        this.stepsExecuted++;
        localSteps++;

        if (singleStep) {
          if (this.pendingDepthLimit !== null && this.scopes.length > this.pendingDepthLimit) {
            if (this.breakpoints.has(ev.line)) {
              this.status = 'paused';
              return this.getSnapshot();
            }
            continue;
          }
          this.status = 'paused';
          return this.getSnapshot();
        }

        if (this.breakpoints.has(ev.line)) {
          this.status = 'paused';
          return this.getSnapshot();
        }
      }

      // Guard triggered for very long / infinite loop
      this.status = 'paused';
      this.error = {
        id: `rt-loop-guard`,
        severity: 'warning',
        code: 'W_STEP_LIMIT',
        message: `Execução pausada após ${this.maxStepsPerRun} passos para proteger a interface.`,
        explanation: 'O programa pode conter um ciclo infinito ou muito longo.',
        suggestion: 'Verifique a condição de paragem do ciclo no Inspector de Variáveis ou prima Executar para continuar.',
        line: this.currentLine ?? 1,
        column: 1,
        endLine: this.currentLine ?? 1,
        endColumn: 1,
      };
      return this.getSnapshot();
    } catch (err) {
      this.handleError(err);
      return this.getSnapshot();
    }
  }

  private handleError(err: unknown) {
    this.status = 'error';
    if (err instanceof VMRuntimeError) {
      this.error = err.diagnostic;
      this.currentLine = err.diagnostic.line;
    } else {
      const msg = err instanceof Error ? err.message : String(err);
      this.error = {
        id: 'rt-unknown',
        severity: 'error',
        code: 'E_RUNTIME',
        message: msg,
        explanation: 'Ocorreu um erro inesperado durante a execução do programa.',
        suggestion: 'Reveja as instruções próximas da linha indicada.',
        line: this.currentLine ?? 1,
        column: 1,
        endLine: this.currentLine ?? 1,
        endColumn: 1,
      };
    }
  }

  private lookupVar(name: string): EnvVar | undefined {
    for (let i = this.scopes.length - 1; i >= 0; i--) {
      const found = this.scopes[i].vars.get(name);
      if (found) return found;
    }
    return undefined;
  }

  private setVar(name: string, value: RuntimeValue, span: SourceSpan) {
    for (let i = this.scopes.length - 1; i >= 0; i--) {
      const found = this.scopes[i].vars.get(name);
      if (found) {
        if (found.isConst) {
          throw new VMRuntimeError(
            'E_CONST_REASSIGN',
            `Não é possível reatribuir a constante "${name}".`,
            'Uma constante não pode ser modificada após a sua criação.',
            'Declare como variável se precisar alterar o valor.',
            span
          );
        }
        found.value = value;
        found.type = inferValueType(value);
        return;
      }
    }
    const top = this.scopes[this.scopes.length - 1];
    top.vars.set(name, {
      value,
      type: inferValueType(value),
      declaredType: null,
      isConst: false,
    });
  }

  private *createExecutionGenerator(): Generator<YieldEvent, void, string | undefined> {
    yield* this.execBlock(this.ast.statements);
  }

  private *execBlock(stmts: Stmt[]): Generator<YieldEvent, Signal, string | undefined> {
    for (const stmt of stmts) {
      if (stmt.kind === 'FuncDecl' || stmt.kind === 'Import' || stmt.kind === 'ProgramHeader') {
        continue;
      }
      yield { kind: 'step', line: stmt.span.line };

      switch (stmt.kind) {
        case 'VarDecl': {
          const val: RuntimeValue = stmt.init
            ? yield* this.evalExpr(stmt.init)
            : stmt.typeAnnotation === 'numero'
              ? 0
              : stmt.typeAnnotation === 'texto'
                ? ''
                : stmt.typeAnnotation === 'logico'
                  ? false
                  : null;
          const top = this.scopes[this.scopes.length - 1];
          top.vars.set(stmt.name, {
            value: val,
            type: inferValueType(val),
            declaredType: stmt.typeAnnotation,
            isConst: stmt.isConst,
          });
          break;
        }
        case 'Assign': {
          const newVal = yield* this.evalExpr(stmt.value);
          if (stmt.index) {
            const targetVar = this.lookupVar(stmt.name);
            if (!targetVar || !Array.isArray(targetVar.value)) {
              throw new VMRuntimeError(
                'E_NOT_LIST',
                `"${stmt.name}" não é uma lista indexável.`,
                'Só é possível usar [índice] em variáveis do tipo lista.',
                `Inicialize com: ${stmt.name} = []`,
                stmt.span
              );
            }
            const idxVal = yield* this.evalExpr(stmt.index);
            if (typeof idxVal !== 'number' || !Number.isInteger(idxVal)) {
              throw new VMRuntimeError(
                'E_INVALID_INDEX',
                'O índice da lista deve ser um número inteiro.',
                `Foi obtido o valor "${formatRuntimeValue(idxVal)}".`,
                'Use um número inteiro como 0, 1, 2.',
                stmt.index.span
              );
            }
            if (idxVal < 0 || idxVal >= targetVar.value.length) {
              throw new VMRuntimeError(
                'E_INDEX_BOUNDS',
                `Índice ${idxVal} fora dos limites da lista "${stmt.name}" (tamanho ${targetVar.value.length}).`,
                'Os índices válidos vão de 0 até tamanho - 1.',
                'Verifique o comprimento da lista antes de aceder ao índice.',
                stmt.index.span
              );
            }
            targetVar.value[idxVal] = newVal;
          } else {
            this.setVar(stmt.name, newVal, stmt.span);
          }
          break;
        }
        case 'Output': {
          const parts: string[] = [];
          for (const arg of stmt.args) {
            const v = yield* this.evalExpr(arg);
            parts.push(formatRuntimeValue(v));
          }
          this.output.push(parts.join(' '));
          break;
        }
        case 'InputStmt': {
          const promptVal = stmt.prompt ? formatRuntimeValue(yield* this.evalExpr(stmt.prompt)) : `Introduza o valor para "${stmt.target}":`;
          const raw = (yield { kind: 'input', prompt: promptVal }) ?? '';
          const existing = this.lookupVar(stmt.target);
          const parsed = this.coerceInput(raw, existing?.declaredType ?? null);
          this.setVar(stmt.target, parsed, stmt.span);
          break;
        }
        case 'If': {
          let matched = false;
          for (const branch of stmt.branches) {
            const cond = yield* this.evalExpr(branch.condition);
            if (this.isTruthy(cond)) {
              matched = true;
              const sig = yield* this.execBlock(branch.body);
              if (sig.kind !== 'none') return sig;
              break;
            }
          }
          if (!matched && stmt.elseBody) {
            const sig = yield* this.execBlock(stmt.elseBody);
            if (sig.kind !== 'none') return sig;
          }
          break;
        }
        case 'While': {
          while (this.isTruthy(yield* this.evalExpr(stmt.condition))) {
            const sig = yield* this.execBlock(stmt.body);
            if (sig.kind === 'break') break;
            if (sig.kind === 'return') return sig;
            yield { kind: 'step', line: stmt.span.line };
          }
          break;
        }
        case 'For': {
          const startVal = yield* this.evalExpr(stmt.start);
          const endVal = yield* this.evalExpr(stmt.end);
          const stepVal = stmt.step ? yield* this.evalExpr(stmt.step) : 1;
          if (typeof startVal !== 'number' || typeof endVal !== 'number' || typeof stepVal !== 'number') {
            const forKw = this.variant ? getKeywordForConcept(this.variant, 'FOR') : 'para';
            throw new VMRuntimeError(
              'E_FOR_TYPES',
              'Os limites e o passo do ciclo devem ser números.',
              'Um ciclo iterativo numérico exige valores numéricos para início, fim e passo.',
              `Exemplo: ${forKw} i = 1..10`,
              stmt.span
            );
          }
          if (stepVal === 0) {
            throw new VMRuntimeError(
              'E_FOR_STEP_ZERO',
              'O passo do ciclo não pode ser zero.',
              'Um passo igual a zero impediria o ciclo de avançar.',
              'Use um passo positivo ou negativo diferente de 0.',
              stmt.span
            );
          }
          const forward = stepVal > 0;
          for (
            let i = startVal;
            forward ? i <= endVal : i >= endVal;
            i += stepVal
          ) {
            this.setVar(stmt.varName, i, stmt.span);
            const sig = yield* this.execBlock(stmt.body);
            if (sig.kind === 'break') break;
            if (sig.kind === 'return') return sig;
          }
          break;
        }
        case 'Return': {
          const val = stmt.value ? yield* this.evalExpr(stmt.value) : null;
          return { kind: 'return', value: val };
        }
        case 'Break':
          return { kind: 'break' };
        case 'Continue':
          return { kind: 'continue' };
        case 'ExprStmt':
          yield* this.evalExpr(stmt.expr);
          break;
      }
    }
    return { kind: 'none' };
  }

  private coerceInput(raw: string, declaredType: TypeAnnotation): RuntimeValue {
    const trimmed = raw.trim();
    if (declaredType === 'texto') return raw;
    if (declaredType === 'logico') {
      const low = normalizeKeyword(trimmed);
      const trueTokens = new Set(['true', 'verdadeiro', 'sim', '1']);
      const falseTokens = new Set(['false', 'falso', 'nao', 'não', '0']);
      if (this.variant) {
        for (const term of this.variant.terms) {
          if (term.concept === 'TRUE') {
            trueTokens.add(normalizeKeyword(term.keyword));
            for (const alias of term.aliases) {
              trueTokens.add(normalizeKeyword(alias));
            }
          } else if (term.concept === 'FALSE') {
            falseTokens.add(normalizeKeyword(term.keyword));
            for (const alias of term.aliases) {
              falseTokens.add(normalizeKeyword(alias));
            }
          }
        }
      }
      if (falseTokens.has(low)) return false;
      return trueTokens.has(low);
    }
    if (declaredType === 'numero') {
      const n = Number(trimmed);
      return Number.isNaN(n) ? 0 : n;
    }
    if (trimmed !== '' && !Number.isNaN(Number(trimmed))) {
      return Number(trimmed);
    }
    return raw;
  }

  private isTruthy(val: RuntimeValue): boolean {
    if (val === null || val === false || val === 0 || val === '') return false;
    if (Array.isArray(val)) return val.length > 0;
    return true;
  }

  private *evalExpr(expr: Expr): Generator<YieldEvent, RuntimeValue, string | undefined> {
    switch (expr.kind) {
      case 'Literal':
        return expr.value;
      case 'Ident': {
        const found = this.lookupVar(expr.name);
        if (!found) {
          throw new VMRuntimeError(
            'E_UNDEF_VAR',
            `A variável "${expr.name}" ainda não foi definida.`,
            'Tentou ler o valor de uma variável antes de lhe atribuir um valor.',
            `Declare "${expr.name}" antes desta linha.`,
            expr.span
          );
        }
        return found.value;
      }
      case 'List': {
        const items: RuntimeValue[] = [];
        for (const el of expr.elements) {
          items.push(yield* this.evalExpr(el));
        }
        return items;
      }
      case 'Index': {
        const target = yield* this.evalExpr(expr.target);
        const index = yield* this.evalExpr(expr.index);
        if (typeof index !== 'number' || !Number.isInteger(index)) {
          throw new VMRuntimeError(
            'E_INVALID_INDEX',
            'O índice deve ser um número inteiro.',
            `Índice inválido: ${formatRuntimeValue(index)}.`,
            'Use um número inteiro como 0, 1, 2.',
            expr.index.span
          );
        }
        if (Array.isArray(target)) {
          if (index < 0 || index >= target.length) {
            throw new VMRuntimeError(
              'E_INDEX_BOUNDS',
              `Índice ${index} fora dos limites da lista (tamanho ${target.length}).`,
              'O índice excede os elementos existentes na lista.',
              `Escolha um índice entre 0 e ${Math.max(0, target.length - 1)}.`,
              expr.index.span
            );
          }
          return target[index];
        }
        if (typeof target === 'string') {
          if (index < 0 || index >= target.length) {
            throw new VMRuntimeError(
              'E_INDEX_BOUNDS',
              `Índice ${index} fora dos limites do texto.`,
              'Posição inexistente no texto.',
              'Verifique o comprimento do texto.',
              expr.index.span
            );
          }
          return target[index];
        }
        throw new VMRuntimeError(
          'E_NOT_INDEXABLE',
          'Este valor não suporta acesso por índice.',
          'Apenas listas e textos podem ser indexados com [i].',
          'Verifique o tipo da variável.',
          expr.span
        );
      }
      case 'Input': {
        const promptText = expr.prompt ? formatRuntimeValue(yield* this.evalExpr(expr.prompt)) : 'Entrada de dados:';
        const raw = (yield { kind: 'input', prompt: promptText }) ?? '';
        return this.coerceInput(raw, null);
      }
      case 'Unary': {
        const val = yield* this.evalExpr(expr.operand);
        if (expr.op === '-') {
          if (typeof val !== 'number') {
            throw new VMRuntimeError(
              'E_TYPE_UNARY',
              'O operador "-" só pode ser aplicado a números.',
              `Valor obtido: ${formatRuntimeValue(val)}.`,
              'Certifique-se de que o operando é numérico.',
              expr.span
            );
          }
          return -val;
        }
        return !this.isTruthy(val);
      }
      case 'Binary': {
        if (expr.op === '&&') {
          const l = yield* this.evalExpr(expr.left);
          if (!this.isTruthy(l)) return false;
          return this.isTruthy(yield* this.evalExpr(expr.right));
        }
        if (expr.op === '||') {
          const l = yield* this.evalExpr(expr.left);
          if (this.isTruthy(l)) return true;
          return this.isTruthy(yield* this.evalExpr(expr.right));
        }

        const l = yield* this.evalExpr(expr.left);
        const r = yield* this.evalExpr(expr.right);

        switch (expr.op) {
          case '+':
            if (typeof l === 'string' || typeof r === 'string') {
              return formatRuntimeValue(l) + formatRuntimeValue(r);
            }
            if (typeof l === 'number' && typeof r === 'number') return l + r;
            if (Array.isArray(l) && Array.isArray(r)) return [...l, ...r];
            throw new VMRuntimeError('E_TYPE_ADD', 'Operação "+" inválida para estes tipos.', 'Não é possível somar estes valores.', 'Converta ou verifique os tipos.', expr.span);
          case '-':
            return this.numOp(l, r, expr.span, (a, b) => a - b);
          case '*':
            return this.numOp(l, r, expr.span, (a, b) => a * b);
          case '/':
            return this.numOp(l, r, expr.span, (a, b) => {
              if (b === 0) {
                throw new VMRuntimeError(
                  'E_DIV_ZERO',
                  'Divisão por zero.',
                  'Na matemática e na programação, dividir por zero não é permitido.',
                  'Verifique se o divisor é diferente de 0 antes de dividir.',
                  expr.span
                );
              }
              return a / b;
            });
          case '%':
            return this.numOp(l, r, expr.span, (a, b) => {
              if (b === 0) {
                throw new VMRuntimeError('E_DIV_ZERO', 'Módulo por zero.', 'O divisor do resto (%) não pode ser zero.', 'Use um divisor diferente de 0.', expr.span);
              }
              return a % b;
            });
          case '==':
            return l === r;
          case '!=':
            return l !== r;
          case '<':
            return this.cmpOp(l, r, expr.span, (a, b) => a < b);
          case '<=':
            return this.cmpOp(l, r, expr.span, (a, b) => a <= b);
          case '>':
            return this.cmpOp(l, r, expr.span, (a, b) => a > b);
          case '>=':
            return this.cmpOp(l, r, expr.span, (a, b) => a >= b);
          default:
            return null;
        }
      }
      case 'Call': {
        const argVals: RuntimeValue[] = [];
        for (const a of expr.args) {
          argVals.push(yield* this.evalExpr(a));
        }

        // Check builtin libraries
        const builtin = this.callBuiltin(expr.callee, argVals, expr.span);
        if (builtin !== undefined) return builtin;

        const fn = this.functions.get(expr.callee);
        if (!fn) {
          throw new VMRuntimeError(
            'E_UNDEF_FUNC',
            `A função "${expr.callee}" não foi definida.`,
            'Verifique o nome da função ou se a biblioteca correspondente está activa.',
            'Consulte o Gestor de Bibliotecas ou defina a função antes de a chamar.',
            expr.span
          );
        }

        const fnScope: ScopeFrame = {
          name: fn.name,
          line: expr.span.line,
          vars: new Map(),
        };
        fn.params.forEach((param, idx) => {
          const val = argVals[idx] ?? null;
          fnScope.vars.set(param, {
            value: val,
            type: inferValueType(val),
            declaredType: null,
            isConst: false,
          });
        });

        this.scopes.push(fnScope);
        try {
          const sig = yield* this.execBlock(fn.body);
          return sig.kind === 'return' ? sig.value : null;
        } finally {
          this.scopes.pop();
        }
      }
    }
  }

  private numOp(l: RuntimeValue, r: RuntimeValue, span: SourceSpan, op: (a: number, b: number) => number): number {
    if (typeof l !== 'number' || typeof r !== 'number') {
      throw new VMRuntimeError(
        'E_TYPE_NUM',
        'Operação aritmética exige dois números.',
        `Recebeu "${formatRuntimeValue(l)}" e "${formatRuntimeValue(r)}".`,
        'Converta os valores para número ou corrija os operandos.',
        span
      );
    }
    return op(l, r);
  }

  private cmpOp(
    l: RuntimeValue,
    r: RuntimeValue,
    span: SourceSpan,
    op: (a: number | string, b: number | string) => boolean
  ): boolean {
    if (typeof l === 'number' && typeof r === 'number') return op(l, r);
    if (typeof l === 'string' && typeof r === 'string') return op(l, r);
    throw new VMRuntimeError(
      'E_TYPE_CMP',
      'Não é possível comparar valores de tipos incompatíveis.',
      `Comparou ${inferValueType(l)} com ${inferValueType(r)}.`,
      'Compare números com números ou textos com textos.',
      span
    );
  }

  private callBuiltin(name: string, args: RuntimeValue[], span: SourceSpan): RuntimeValue | undefined {
    const requireLib = (libId: string) => {
      if (!this.activeLibraries.has(libId)) {
        const importKw = this.variant ? getKeywordForConcept(this.variant, 'IMPORT') : 'importar';
        throw new VMRuntimeError(
          'E_LIB_NOT_LOADED',
          `A função "${name}" exige a biblioteca "${libId}".`,
          'A biblioteca não está activada no projecto nem importada neste ficheiro.',
          `Active "${libId}" no Gestor de Bibliotecas ou adicione ${importKw} "${libId}".`,
          span
        );
      }
    };

    switch (name) {
      // mukanda.matematica
      case 'raiz':
        requireLib('mukanda.matematica');
        return Math.sqrt(Number(args[0] ?? 0));
      case 'potencia':
        requireLib('mukanda.matematica');
        return Math.pow(Number(args[0] ?? 0), Number(args[1] ?? 1));
      case 'absoluto':
        requireLib('mukanda.matematica');
        return Math.abs(Number(args[0] ?? 0));
      case 'arredondar':
        requireLib('mukanda.matematica');
        return Math.round(Number(args[0] ?? 0));
      case 'minimo':
        requireLib('mukanda.matematica');
        return Math.min(Number(args[0] ?? 0), Number(args[1] ?? 0));
      case 'maximo':
        requireLib('mukanda.matematica');
        return Math.max(Number(args[0] ?? 0), Number(args[1] ?? 0));
      case 'aleatorio': {
        requireLib('mukanda.matematica');
        const min = Math.ceil(Number(args[0] ?? 0));
        const max = Math.floor(Number(args[1] ?? 10));
        return Math.floor(Math.random() * (max - min + 1)) + min;
      }

      // mukanda.texto
      case 'tamanho_texto':
        requireLib('mukanda.texto');
        return String(args[0] ?? '').length;
      case 'maiusculas':
        requireLib('mukanda.texto');
        return String(args[0] ?? '').toUpperCase();
      case 'minusculas':
        requireLib('mukanda.texto');
        return String(args[0] ?? '').toLowerCase();
      case 'contem_texto':
        requireLib('mukanda.texto');
        return String(args[0] ?? '').includes(String(args[1] ?? ''));
      case 'substituir_texto':
        requireLib('mukanda.texto');
        return String(args[0] ?? '').replaceAll(String(args[1] ?? ''), String(args[2] ?? ''));

      // mukanda.listas
      case 'tamanho_lista':
        requireLib('mukanda.listas');
        return Array.isArray(args[0]) ? args[0].length : 0;
      case 'adicionar_item':
        requireLib('mukanda.listas');
        if (Array.isArray(args[0])) {
          args[0].push(args[1] ?? null);
          return args[0];
        }
        return null;
      case 'ordenar_lista':
        requireLib('mukanda.listas');
        if (Array.isArray(args[0])) {
          return [...args[0]].sort((a, b) => Number(a) - Number(b));
        }
        return [];
      case 'inverter_lista':
        requireLib('mukanda.listas');
        return Array.isArray(args[0]) ? [...args[0]].reverse() : [];

      // Universal safe helpers
      case 'texto':
        return formatRuntimeValue(args[0] ?? '');
      case 'numero': {
        const n = Number(args[0] ?? 0);
        return Number.isNaN(n) ? 0 : n;
      }
      default:
        return undefined;
    }
  }
}
