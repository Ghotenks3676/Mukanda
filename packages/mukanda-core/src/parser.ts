import type { Expr, ProgramAST, Stmt, TypeAnnotation } from './ast.js';
import { BUILTIN_LIBRARIES, getLanguageProfile } from './languages.js';
import { tokenize } from './lexer.js';
import { getKeywordForConcept } from './lexicon.js';
import type {
  Diagnostic,
  NationalLanguageVariant,
  ProgrammingLanguageId,
  SemanticConcept,
  SourceSpan,
  Token,
} from './types.js';

export interface ParseResult {
  ast: ProgramAST;
  diagnostics: Diagnostic[];
  tokens: Token[];
}

export function parseSource(
  source: string,
  variant: NationalLanguageVariant,
  programmingLanguage: ProgrammingLanguageId,
  projectDependencies: string[] = []
): ParseResult {
  const { tokens, diagnostics: lexDiagnostics } = tokenize(source, variant);
  const diagnostics: Diagnostic[] = [...lexDiagnostics];

  let pos = 0;

  const current = (): Token => tokens[pos] ?? tokens[tokens.length - 1];
  const peek = (offset = 1): Token => tokens[pos + offset] ?? tokens[tokens.length - 1];
  const advance = (): Token => {
    const tok = current();
    if (tok.type !== 'EOF') pos++;
    return tok;
  };

  const skipNewlines = () => {
    while (current().type === 'NEWLINE' || (current().type === 'PUNCT' && current().value === ';')) {
      advance();
    }
  };

  const isConcept = (tok: Token, ...concepts: SemanticConcept[]) =>
    tok.type === 'KEYWORD' && tok.concept !== undefined && concepts.includes(tok.concept);

  const isPunct = (tok: Token, val: string) => tok.type === 'PUNCT' && tok.value === val;
  const isOp = (tok: Token, val: string) => tok.type === 'OP' && tok.value === val;

  const pushError = (
    code: string,
    message: string,
    explanation: string,
    suggestion: string,
    span: SourceSpan
  ) => {
    diagnostics.push({
      id: `parse-${code}-${span.line}-${span.column}-${diagnostics.length}`,
      severity: 'error',
      code,
      message,
      explanation,
      suggestion,
      line: span.line,
      column: span.column,
      endLine: span.endLine,
      endColumn: span.endColumn,
    });
  };

  const syncToNextLine = () => {
    while (current().type !== 'EOF' && current().type !== 'NEWLINE') {
      advance();
    }
    skipNewlines();
  };

  const expectPunct = (val: string, code: string, msg: string, suggestion: string): boolean => {
    if (isPunct(current(), val)) {
      advance();
      return true;
    }
    pushError(code, msg, `Era esperado o símbolo "${val}".`, suggestion, current().span);
    return false;
  };

  const parseTypeAnnotation = (): TypeAnnotation => {
    if (!isPunct(current(), ':')) return null;
    advance();
    const tok = current();
    if (isConcept(tok, 'TYPE_NUM') || tok.value.toLowerCase() === 'inteiro' || tok.value.toLowerCase() === 'real' || tok.value.toLowerCase() === 'numero') {
      advance();
      return 'numero';
    }
    if (isConcept(tok, 'TYPE_TEXT') || tok.value.toLowerCase() === 'texto' || tok.value.toLowerCase() === 'cadeia') {
      advance();
      return 'texto';
    }
    if (isConcept(tok, 'TYPE_BOOL') || tok.value.toLowerCase() === 'logico' || tok.value.toLowerCase() === 'booleano') {
      advance();
      return 'logico';
    }
    pushError(
      'E_TYPE_UNKNOWN',
      `Tipo desconhecido "${tok.value}".`,
      'Os tipos suportados nesta versão são numérico (monde), texto (kizuelu) e lógico (kifa).',
      'Use ": monde", ": kizuelu" ou ": kifa".',
      tok.span
    );
    advance();
    return null;
  };

  const parseBlock = (stopConcepts: SemanticConcept[]): Stmt[] => {
    const stmts: Stmt[] = [];
    // Support: '{ ... }', 'kuyantika ... kuzuba', or ': ... kuzuba'
    let usesBraces = false;
    skipNewlines();
    if (isPunct(current(), '{')) {
      usesBraces = true;
      advance();
    } else if (isConcept(current(), 'START')) {
      advance();
    } else if (isPunct(current(), ':')) {
      advance();
    } else {
      const startKw = getKeywordForConcept(variant, 'START');
      pushError(
        'E_BLOCK_OPEN',
        `Era esperado "${startKw}" ou "{" para iniciar o bloco.`,
        'Estruturas de decisão, ciclos e funções precisam de um delimitador de início de bloco.',
        `Adicione "${startKw}" (ou "{") após a condição/cabeçalho.`,
        current().span
      );
      return stmts;
    }

    skipNewlines();
    while (current().type !== 'EOF') {
      if (usesBraces) {
        if (isPunct(current(), '}')) {
          advance();
          return stmts;
        }
      } else {
        if (isConcept(current(), 'END', ...stopConcepts)) {
          if (isConcept(current(), 'END')) {
            advance();
          }
          return stmts;
        }
      }
      const stmt = parseStatement();
      if (stmt) stmts.push(stmt);
      skipNewlines();
    }

    const endKw = getKeywordForConcept(variant, 'END');
    pushError(
      'E_BLOCK_CLOSE',
      usesBraces ? 'Bloco "{" não foi fechado com "}".' : `Bloco não foi fechado com "${endKw}".`,
      'Todo bloco aberto deve ter um encerramento correspondente.',
      usesBraces ? 'Adicione "}" no final do bloco.' : `Adicione "${endKw}" no final do bloco.`,
      current().span
    );
    return stmts;
  };

  // Expression parsing (precedence climbing)
  const parseExpression = (): Expr => parseOr();

  const parseOr = (): Expr => {
    let left = parseAnd();
    while (isOp(current(), '||') || current().value.toLowerCase() === 'ou') {
      const op = advance();
      const right = parseAnd();
      left = {
        kind: 'Binary',
        op: '||',
        left,
        right,
        span: { ...left.span, endLine: right.span.endLine, endColumn: right.span.endColumn },
      };
      void op;
    }
    return left;
  };

  const parseAnd = (): Expr => {
    let left = parseEquality();
    while (isOp(current(), '&&') || isConcept(current(), 'AND')) {
      advance();
      const right = parseEquality();
      left = {
        kind: 'Binary',
        op: '&&',
        left,
        right,
        span: { ...left.span, endLine: right.span.endLine, endColumn: right.span.endColumn },
      };
    }
    return left;
  };

  const parseEquality = (): Expr => {
    let left = parseComparison();
    while (isOp(current(), '==') || isOp(current(), '!=')) {
      const op = advance().value;
      const right = parseComparison();
      left = {
        kind: 'Binary',
        op,
        left,
        right,
        span: { ...left.span, endLine: right.span.endLine, endColumn: right.span.endColumn },
      };
    }
    return left;
  };

  const parseComparison = (): Expr => {
    let left = parseTerm();
    while (
      isOp(current(), '<') ||
      isOp(current(), '<=') ||
      isOp(current(), '>') ||
      isOp(current(), '>=')
    ) {
      const op = advance().value;
      const right = parseTerm();
      left = {
        kind: 'Binary',
        op,
        left,
        right,
        span: { ...left.span, endLine: right.span.endLine, endColumn: right.span.endColumn },
      };
    }
    return left;
  };

  const parseTerm = (): Expr => {
    let left = parseFactor();
    while (isOp(current(), '+') || isOp(current(), '-')) {
      const op = advance().value;
      const right = parseFactor();
      left = {
        kind: 'Binary',
        op,
        left,
        right,
        span: { ...left.span, endLine: right.span.endLine, endColumn: right.span.endColumn },
      };
    }
    return left;
  };

  const parseFactor = (): Expr => {
    let left = parseUnary();
    while (isOp(current(), '*') || isOp(current(), '/') || isOp(current(), '%')) {
      const op = advance().value;
      const right = parseUnary();
      left = {
        kind: 'Binary',
        op,
        left,
        right,
        span: { ...left.span, endLine: right.span.endLine, endColumn: right.span.endColumn },
      };
    }
    return left;
  };

  const parseUnary = (): Expr => {
    if (isOp(current(), '-') || isOp(current(), '!') || isConcept(current(), 'NOT')) {
      const opTok = advance();
      const op: '-' | '!' = opTok.value === '-' ? '-' : '!';
      const operand = parseUnary();
      return {
        kind: 'Unary',
        op,
        operand,
        span: { ...opTok.span, endLine: operand.span.endLine, endColumn: operand.span.endColumn },
      };
    }
    return parsePostfix();
  };

  const parsePostfix = (): Expr => {
    let expr = parsePrimary();
    while (isPunct(current(), '[')) {
      advance();
      const index = parseExpression();
      const closeOk = expectPunct(']', 'E_EXPECT_RBRACKET', 'Esperado "]" após o índice da lista.', 'Feche o acesso à lista com "]".');
      const endSpan = closeOk ? tokens[pos - 1]?.span ?? index.span : index.span;
      expr = {
        kind: 'Index',
        target: expr,
        index,
        span: { ...expr.span, endLine: endSpan.endLine, endColumn: endSpan.endColumn },
      };
    }
    return expr;
  };

  const parsePrimary = (): Expr => {
    const tok = current();

    if (tok.type === 'NUMBER') {
      advance();
      return { kind: 'Literal', value: Number(tok.value), span: tok.span };
    }
    if (tok.type === 'STRING') {
      advance();
      return { kind: 'Literal', value: tok.value, span: tok.span };
    }
    if (isConcept(tok, 'TRUE')) {
      advance();
      return { kind: 'Literal', value: true, span: tok.span };
    }
    if (isConcept(tok, 'FALSE')) {
      advance();
      return { kind: 'Literal', value: false, span: tok.span };
    }

    // Input expression: kutanga() or kutanga("Pergunta")
    if (isConcept(tok, 'INPUT')) {
      advance();
      expectPunct('(', 'E_INPUT_PAREN', `Esperado "(" após "${tok.value}".`, `Escreva ${tok.value}() ou ${tok.value}("Mensagem").`);
      let prompt: Expr | null = null;
      if (!isPunct(current(), ')')) {
        prompt = parseExpression();
      }
      const endTok = current();
      expectPunct(')', 'E_INPUT_CLOSE', 'Esperado ")" a fechar a leitura.', 'Feche os parênteses da leitura.');
      return {
        kind: 'Input',
        prompt,
        span: { ...tok.span, endLine: endTok.span.endLine, endColumn: endTok.span.endColumn },
      };
    }

    // Parenthesized expression
    if (isPunct(tok, '(')) {
      advance();
      const inner = parseExpression();
      expectPunct(')', 'E_PAREN_CLOSE', 'Parêntesis "(" não foi fechado com ")".', 'Adicione ")" após a expressão.');
      return inner;
    }

    // List literal [a, b, c]
    if (isPunct(tok, '[')) {
      advance();
      const elements: Expr[] = [];
      skipNewlines();
      if (!isPunct(current(), ']')) {
        elements.push(parseExpression());
        while (isPunct(current(), ',')) {
          advance();
          skipNewlines();
          elements.push(parseExpression());
        }
      }
      const endTok = current();
      expectPunct(']', 'E_LIST_CLOSE', 'Lista "[" não foi fechada com "]".', 'Adicione "]" no fim da lista.');
      return {
        kind: 'List',
        elements,
        span: { ...tok.span, endLine: endTok.span.endLine, endColumn: endTok.span.endColumn },
      };
    }

    // Identifier or function call
    if (tok.type === 'IDENT') {
      advance();
      if (isPunct(current(), '(')) {
        advance();
        const args: Expr[] = [];
        if (!isPunct(current(), ')')) {
          args.push(parseExpression());
          while (isPunct(current(), ',')) {
            advance();
            args.push(parseExpression());
          }
        }
        const endTok = current();
        expectPunct(')', 'E_CALL_CLOSE', `Esperado ")" na chamada à função "${tok.value}".`, 'Feche os parênteses da chamada.');
        return {
          kind: 'Call',
          callee: tok.value,
          args,
          span: { ...tok.span, endLine: endTok.span.endLine, endColumn: endTok.span.endColumn },
        };
      }
      return { kind: 'Ident', name: tok.value, span: tok.span };
    }

    pushError(
      'E_EXPR_EXPECTED',
      `Expressão inválida próxima de "${tok.value || 'fim do ficheiro'}".`,
      'Era esperado um valor, variável, texto ou expressão matemática.',
      'Verifique se falta um valor ou operador antes deste ponto.',
      tok.span
    );
    advance();
    return { kind: 'Literal', value: null, span: tok.span };
  };

  const parseStatement = (): Stmt | null => {
    skipNewlines();
    const tok = current();
    if (tok.type === 'EOF') return null;

    // mukanda "Nome"
    if (isConcept(tok, 'PROGRAM')) {
      advance();
      let progName = 'Programa';
      if (current().type === 'STRING' || current().type === 'IDENT') {
        progName = advance().value;
      } else {
        pushError(
          'E_PROGRAM_NAME',
          `Esperado nome do programa após "${tok.value}".`,
          'O cabeçalho do programa identifica o algoritmo.',
          `Exemplo: ${tok.value} "MeuPrograma"`,
          current().span
        );
      }
      return { kind: 'ProgramHeader', name: progName, span: tok.span };
    }

    // kuzombela "mukanda.matematica"
    if (isConcept(tok, 'IMPORT')) {
      advance();
      if (current().type === 'STRING' || current().type === 'IDENT') {
        const mod = advance();
        return { kind: 'Import', moduleName: mod.value, span: { ...tok.span, endLine: mod.span.endLine, endColumn: mod.span.endColumn } };
      }
      pushError(
        'E_IMPORT_NAME',
        `Esperado o nome da biblioteca entre aspas após "${tok.value}".`,
        'Para importar uma biblioteca indique o seu identificador.',
        `Exemplo: ${tok.value} "mukanda.matematica"`,
        current().span
      );
      syncToNextLine();
      return null;
    }

    // kulunda / kima variable or constant declaration
    if (isConcept(tok, 'VAR', 'CONST')) {
      const isConst = tok.concept === 'CONST';
      advance();
      if (current().type !== 'IDENT') {
        pushError(
          'E_VAR_NAME',
          `Esperado um nome de ${isConst ? 'constante' : 'variável'} após "${tok.value}".`,
          'Todo identificador deve começar por uma letra ou underscore e não ser uma palavra reservada.',
          `Exemplo: ${tok.value} nome = "Ana"`,
          current().span
        );
        syncToNextLine();
        return null;
      }
      const nameTok = advance();
      const typeAnnotation = parseTypeAnnotation();
      let init: Expr | null = null;
      if (isOp(current(), '=')) {
        advance();
        init = parseExpression();
      } else if (isConst) {
        pushError(
          'E_CONST_INIT',
          `A constante "${nameTok.value}" precisa de um valor inicial.`,
          'Uma constante tem valor fixo e deve ser inicializada no momento da declaração.',
          `Exemplo: ${tok.value} ${nameTok.value} = 10`,
          nameTok.span
        );
      }
      return {
        kind: 'VarDecl',
        name: nameTok.value,
        isConst,
        typeAnnotation,
        init,
        span: { ...tok.span, endLine: (init?.span ?? nameTok.span).endLine, endColumn: (init?.span ?? nameTok.span).endColumn },
      };
    }

    // kusoneka(...)
    if (isConcept(tok, 'OUTPUT')) {
      advance();
      expectPunct('(', 'E_OUTPUT_PAREN', `Esperado "(" após "${tok.value}".`, `Exemplo: ${tok.value}("Olá mundo")`);
      const args: Expr[] = [];
      if (!isPunct(current(), ')')) {
        args.push(parseExpression());
        while (isPunct(current(), ',')) {
          advance();
          args.push(parseExpression());
        }
      }
      const endTok = current();
      expectPunct(')', 'E_OUTPUT_CLOSE', `Esperado ")" para fechar "${tok.value}".`, 'Feche os parênteses da instrução de escrita.');
      return {
        kind: 'Output',
        args,
        span: { ...tok.span, endLine: endTok.span.endLine, endColumn: endTok.span.endColumn },
      };
    }

    // kutanga(var)
    if (isConcept(tok, 'INPUT')) {
      advance();
      expectPunct('(', 'E_INPUT_PAREN', `Esperado "(" após "${tok.value}".`, `Exemplo: ${tok.value}(nome)`);
      if (current().type !== 'IDENT') {
        pushError(
          'E_INPUT_VAR',
          `Quando usada como instrução isolada, "${tok.value}(variavel)" espera o nome da variável a preencher.`,
          'Também pode escrever: kulunda nome = kutanga("Digite o nome: ").',
          `Exemplo: ${tok.value}(idade)`,
          current().span
        );
        syncToNextLine();
        return null;
      }
      const targetTok = advance();
      let prompt: Expr | null = null;
      if (isPunct(current(), ',')) {
        advance();
        prompt = parseExpression();
      }
      const endTok = current();
      expectPunct(')', 'E_INPUT_CLOSE', 'Esperado ")" a fechar a leitura.', 'Feche os parênteses.');
      return {
        kind: 'InputStmt',
        target: targetTok.value,
        prompt,
        span: { ...tok.span, endLine: endTok.span.endLine, endColumn: endTok.span.endColumn },
      };
    }

    // mbe ... [kusola ...] [mukua ...] kuzuba
    if (isConcept(tok, 'IF')) {
      advance();
      const branches: { condition: Expr; body: Stmt[]; span: SourceSpan }[] = [];
      const firstCond = parseExpression();
      const firstBody = parseBlock(['ELIF', 'ELSE']);
      branches.push({ condition: firstCond, body: firstBody, span: tok.span });

      skipNewlines();
      while (isConcept(current(), 'ELIF')) {
        const elifTok = advance();
        const cond = parseExpression();
        const body = parseBlock(['ELIF', 'ELSE']);
        branches.push({ condition: cond, body, span: elifTok.span });
        skipNewlines();
      }

      let elseBody: Stmt[] | null = null;
      if (isConcept(current(), 'ELSE')) {
        advance();
        elseBody = parseBlock([]);
      }

      return {
        kind: 'If',
        branches,
        elseBody,
        span: tok.span,
      };
    }

    // ekiba condicao ...
    if (isConcept(tok, 'WHILE')) {
      advance();
      const condition = parseExpression();
      const body = parseBlock([]);
      return { kind: 'While', condition, body, span: tok.span };
    }

    // kulandula i = 1..10 [: passo] ...
    if (isConcept(tok, 'FOR')) {
      advance();
      if (current().type !== 'IDENT') {
        pushError(
          'E_FOR_VAR',
          `Esperado nome da variável contadora após "${tok.value}".`,
          'O ciclo iterativo precisa de uma variável para percorrer o intervalo.',
          `Exemplo: ${tok.value} i = 1..5 kuyantika ... kuzuba`,
          current().span
        );
        syncToNextLine();
        return null;
      }
      const varTok = advance();
      if (!isOp(current(), '=')) {
        pushError(
          'E_FOR_EQ',
          `Esperado "=" após "${varTok.value}" no ciclo "${tok.value}".`,
          'Indique o intervalo inicial e final com "=".',
          `Exemplo: ${tok.value} ${varTok.value} = 1..10`,
          current().span
        );
        syncToNextLine();
        return null;
      }
      advance();
      const start = parseExpression();
      if (!isOp(current(), '..')) {
        pushError(
          'E_FOR_RANGE',
          'Esperado ".." para separar o início e o fim do intervalo.',
          'O intervalo do ciclo usa dois pontos seguidos (1..10).',
          `Exemplo: ${tok.value} ${varTok.value} = 1..10`,
          current().span
        );
        syncToNextLine();
        return null;
      }
      advance();
      const end = parseExpression();
      let step: Expr | null = null;
      if (isPunct(current(), ':') && peek().type !== 'NEWLINE') {
        advance();
        step = parseExpression();
      }
      const body = parseBlock([]);
      return {
        kind: 'For',
        varName: varTok.value,
        start,
        end,
        step,
        body,
        span: tok.span,
      };
    }

    // kubanga nome(a, b) ...
    if (isConcept(tok, 'FUNC')) {
      advance();
      if (current().type !== 'IDENT') {
        pushError(
          'E_FUNC_NAME',
          `Esperado nome da função após "${tok.value}".`,
          'Dê um identificador válido à função.',
          `Exemplo: ${tok.value} calcular(x, y) kuyantika ... kuzuba`,
          current().span
        );
        syncToNextLine();
        return null;
      }
      const fnName = advance();
      expectPunct('(', 'E_FUNC_PAREN', `Esperado "(" após o nome da função "${fnName.value}".`, 'Indique os parâmetros entre parênteses.');
      const params: string[] = [];
      if (!isPunct(current(), ')')) {
        if (current().type === 'IDENT') {
          params.push(advance().value);
          // Optional type annotation on param
          if (isPunct(current(), ':')) parseTypeAnnotation();
        }
        while (isPunct(current(), ',')) {
          advance();
          if (current().type === 'IDENT') {
            params.push(advance().value);
            if (isPunct(current(), ':')) parseTypeAnnotation();
          } else {
            pushError('E_FUNC_PARAM', 'Esperado nome do parâmetro após ",".', 'Indique um identificador válido.', 'Remova a vírgula extra ou adicione o parâmetro.', current().span);
            break;
          }
        }
      }
      expectPunct(')', 'E_FUNC_CLOSE', 'Esperado ")" após os parâmetros da função.', 'Feche a lista de parâmetros.');
      const body = parseBlock([]);
      return {
        kind: 'FuncDecl',
        name: fnName.value,
        params,
        body,
        span: tok.span,
      };
    }

    // kuvutuka [expr]
    if (isConcept(tok, 'RETURN')) {
      advance();
      let value: Expr | null = null;
      if (
        current().type !== 'NEWLINE' &&
        current().type !== 'EOF' &&
        !isPunct(current(), '}') &&
        !isConcept(current(), 'END')
      ) {
        value = parseExpression();
      }
      return { kind: 'Return', value, span: tok.span };
    }

    if (isConcept(tok, 'BREAK')) {
      advance();
      return { kind: 'Break', span: tok.span };
    }

    if (isConcept(tok, 'CONTINUE')) {
      advance();
      return { kind: 'Continue', span: tok.span };
    }

    // Top-level kuyantika / kuzuba wrapper
    if (isConcept(tok, 'START') || isConcept(tok, 'END')) {
      advance();
      return null;
    }

    // Assignment (x = expr or x[i] = expr) or expression statement
    if (tok.type === 'IDENT') {
      if (isOp(peek(), '=')) {
        const nameTok = advance();
        advance(); // '='
        const value = parseExpression();
        return {
          kind: 'Assign',
          name: nameTok.value,
          index: null,
          value,
          span: { ...nameTok.span, endLine: value.span.endLine, endColumn: value.span.endColumn },
        };
      }
      // Check indexed assignment: lista[i] = valor
      const expr = parseExpression();
      if (expr.kind === 'Index' && expr.target.kind === 'Ident' && isOp(current(), '=')) {
        advance(); // '='
        const value = parseExpression();
        return {
          kind: 'Assign',
          name: expr.target.name,
          index: expr.index,
          value,
          span: { ...expr.span, endLine: value.span.endLine, endColumn: value.span.endColumn },
        };
      }
      return { kind: 'ExprStmt', expr, span: expr.span };
    }

    pushError(
      'E_UNEXPECTED_TOKEN',
      `Instrução não reconhecida iniciada por "${tok.value}".`,
      'O motor Múkanda não conseguiu interpretar esta linha como uma instrução válida da língua seleccionada.',
      'Verifique a ortografia da palavra-chave no Dicionário ou consulte os exemplos.',
      tok.span
    );
    syncToNextLine();
    return null;
  };

  const statements: Stmt[] = [];
  const imports: string[] = [];
  let programName: string | null = null;

  skipNewlines();
  while (current().type !== 'EOF') {
    const stmt = parseStatement();
    if (stmt) {
      if (stmt.kind === 'ProgramHeader') {
        programName = stmt.name;
      } else if (stmt.kind === 'Import') {
        imports.push(stmt.moduleName);
        statements.push(stmt);
      } else {
        statements.push(stmt);
      }
    }
    skipNewlines();
  }

  // Semantic & language-specific validation pass
  runSemanticAnalysis(statements, imports, programmingLanguage, projectDependencies, variant, diagnostics);

  return {
    ast: { programName, imports, statements },
    diagnostics,
    tokens,
  };
}

function runSemanticAnalysis(
  statements: Stmt[],
  imports: string[],
  programmingLanguage: ProgrammingLanguageId,
  projectDependencies: string[],
  variant: NationalLanguageVariant,
  diagnostics: Diagnostic[]
) {
  const profile = getLanguageProfile(programmingLanguage);
  const activeLibraries = new Set([...imports, ...projectDependencies]);
  const libFunctions = new Map<string, string>();
  for (const lib of BUILTIN_LIBRARIES) {
    for (const fn of lib.functions) {
      libFunctions.set(fn.name, lib.id);
    }
  }

  const varKw = getKeywordForConcept(variant, 'VAR');
  const importKw = getKeywordForConcept(variant, 'IMPORT');

  const checkBlock = (
    stmts: Stmt[],
    scopeVars: Map<string, { isConst: boolean }>,
    inLoop: boolean,
    inFunc: boolean
  ) => {
    const inspectExpr = (expr: Expr | null) => {
      if (!expr) return;
      if (expr.kind === 'Call') {
        const ownerLib = libFunctions.get(expr.callee);
        if (ownerLib && !activeLibraries.has(ownerLib)) {
          diagnostics.push({
            id: `sem-lib-${expr.span.line}-${expr.span.column}`,
            severity: 'warning',
            code: 'W_MISSING_LIB',
            message: `A função "${expr.callee}" pertence à biblioteca "${ownerLib}".`,
            explanation: 'Esta biblioteca ainda não está importada no ficheiro nem activada nas dependências do projecto.',
            suggestion: `Adicione '${importKw} "${ownerLib}"' no topo ou active-a no Gestor de Bibliotecas.`,
            line: expr.span.line,
            column: expr.span.column,
            endLine: expr.span.endLine,
            endColumn: expr.span.endColumn,
          });
        }
        expr.args.forEach(inspectExpr);
      } else if (expr.kind === 'Binary') {
        inspectExpr(expr.left);
        inspectExpr(expr.right);
      } else if (expr.kind === 'Unary') {
        inspectExpr(expr.operand);
      } else if (expr.kind === 'Index') {
        inspectExpr(expr.target);
        inspectExpr(expr.index);
      } else if (expr.kind === 'List') {
        expr.elements.forEach(inspectExpr);
      } else if (expr.kind === 'Input') {
        inspectExpr(expr.prompt);
      }
    };

    for (const s of stmts) {
      switch (s.kind) {
        case 'VarDecl': {
          inspectExpr(s.init);
          scopeVars.set(s.name, { isConst: s.isConst });
          break;
        }
        case 'Assign': {
          inspectExpr(s.index);
          inspectExpr(s.value);
          const existing = scopeVars.get(s.name);
          if (!existing) {
            if (profile.capabilities.requiresExplicitVarDecl) {
              diagnostics.push({
                id: `sem-undecl-${s.span.line}-${s.span.column}`,
                severity: 'warning',
                code: 'W_UNDECLARED_VAR',
                message: `Variável "${s.name}" atribuída sem declaração explícita (modo ${profile.name}).`,
                explanation: `Em ${profile.name}, as variáveis devem ser declaradas antes de serem usadas.`,
                suggestion: `Declare antes com: ${varKw} ${s.name} = ...`,
                line: s.span.line,
                column: s.span.column,
                endLine: s.span.endLine,
                endColumn: s.span.endColumn,
              });
            }
            scopeVars.set(s.name, { isConst: false });
          } else if (existing.isConst && !s.index) {
            diagnostics.push({
              id: `sem-const-${s.span.line}-${s.span.column}`,
              severity: 'error',
              code: 'E_CONST_REASSIGN',
              message: `Não é possível alterar a constante "${s.name}".`,
              explanation: 'Constantes mantêm o mesmo valor durante toda a execução do programa.',
              suggestion: `Se precisar alterar este valor, declare "${s.name}" com "${varKw}".`,
              line: s.span.line,
              column: s.span.column,
              endLine: s.span.endLine,
              endColumn: s.span.endColumn,
            });
          }
          break;
        }
        case 'Output':
          s.args.forEach(inspectExpr);
          break;
        case 'InputStmt':
          inspectExpr(s.prompt);
          if (!scopeVars.has(s.target) && profile.capabilities.requiresExplicitVarDecl) {
            diagnostics.push({
              id: `sem-input-undecl-${s.span.line}-${s.span.column}`,
              severity: 'warning',
              code: 'W_UNDECLARED_VAR',
              message: `Variável "${s.target}" lida sem declaração prévia (modo ${profile.name}).`,
              explanation: `Em ${profile.name}, recomenda-se declarar "${s.target}" antes da leitura.`,
              suggestion: `Adicione "${varKw} ${s.target}" antes desta linha.`,
              line: s.span.line,
              column: s.span.column,
              endLine: s.span.endLine,
              endColumn: s.span.endColumn,
            });
          }
          scopeVars.set(s.target, { isConst: false });
          break;
        case 'If':
          for (const br of s.branches) {
            inspectExpr(br.condition);
            checkBlock(br.body, new Map(scopeVars), inLoop, inFunc);
          }
          if (s.elseBody) {
            checkBlock(s.elseBody, new Map(scopeVars), inLoop, inFunc);
          }
          break;
        case 'While':
          inspectExpr(s.condition);
          checkBlock(s.body, new Map(scopeVars), true, inFunc);
          break;
        case 'For': {
          inspectExpr(s.start);
          inspectExpr(s.end);
          inspectExpr(s.step);
          const loopScope = new Map(scopeVars);
          loopScope.set(s.varName, { isConst: false });
          checkBlock(s.body, loopScope, true, inFunc);
          break;
        }
        case 'FuncDecl': {
          const fnScope = new Map(scopeVars);
          for (const p of s.params) {
            fnScope.set(p, { isConst: false });
          }
          checkBlock(s.body, fnScope, false, true);
          break;
        }
        case 'Return':
          inspectExpr(s.value);
          if (!inFunc) {
            diagnostics.push({
              id: `sem-ret-${s.span.line}-${s.span.column}`,
              severity: 'error',
              code: 'E_RETURN_OUTSIDE_FUNC',
              message: 'Instrução de retorno usada fora de uma função.',
              explanation: 'O retorno só tem efeito dentro de uma função definida.',
              suggestion: 'Coloque esta instrução dentro de uma função ou remova-a.',
              line: s.span.line,
              column: s.span.column,
              endLine: s.span.endLine,
              endColumn: s.span.endColumn,
            });
          }
          break;
        case 'Break':
          if (!inLoop) {
            diagnostics.push({
              id: `sem-brk-${s.span.line}-${s.span.column}`,
              severity: 'error',
              code: 'E_BREAK_OUTSIDE_LOOP',
              message: 'Instrução de interrupção usada fora de um ciclo.',
              explanation: 'Só é possível interromper um ciclo ("enquanto" ou "para").',
              suggestion: 'Mova esta instrução para dentro de um ciclo.',
              line: s.span.line,
              column: s.span.column,
              endLine: s.span.endLine,
              endColumn: s.span.endColumn,
            });
          }
          break;
        case 'Continue':
          if (!inLoop) {
            diagnostics.push({
              id: `sem-cont-${s.span.line}-${s.span.column}`,
              severity: 'error',
              code: 'E_CONTINUE_OUTSIDE_LOOP',
              message: 'Instrução de prosseguimento usada fora de um ciclo.',
              explanation: 'Só é possível avançar para a próxima iteração dentro de um ciclo.',
              suggestion: 'Mova esta instrução para dentro de um ciclo.',
              line: s.span.line,
              column: s.span.column,
              endLine: s.span.endLine,
              endColumn: s.span.endColumn,
            });
          }
          break;
        case 'ExprStmt':
          inspectExpr(s.expr);
          break;
        default:
          break;
      }
    }
  };

  checkBlock(statements, new Map(), false, false);
}
