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
  const { tokens: rawTokens, diagnostics: lexDiagnostics } = tokenize(source, variant);
  const tokens = rawTokens.filter((t) => t.type !== 'COMMENT');
  const diagnostics: Diagnostic[] = [...lexDiagnostics];
  const langProfile = getLanguageProfile(programmingLanguage);

  let pos = 0;

  const current = (): Token => tokens[pos] ?? tokens[tokens.length - 1];
  const peek = (offset = 1): Token => tokens[pos + offset] ?? tokens[tokens.length - 1];
  const advance = (): Token => {
    const tok = current();
    if (tok.type !== 'EOF') pos++;
    return tok;
  };

  const skipNewlines = () => {
    while (current().type === 'NEWLINE') {
      advance();
    }
  };

  const consumeStatementTerminator = (stmtName: string, span: SourceSpan) => {
    if (programmingLanguage === 'csharp') {
      if (isPunct(current(), ';')) {
        advance();
      } else {
        pushError(
          'E_CS_MISSING_SEMICOLON',
          `Esperado ";" no final da instrução (${stmtName}) em C#.`,
          'Na gramática de C#, as instruções simples terminam com ponto e vírgula ";".',
          'Adicione ";" no final desta linha.',
          span
        );
      }
    } else if (programmingLanguage === 'portugol') {
      if (isPunct(current(), ';')) {
        advance();
      }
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

  const CS_MODIFIERS = new Set([
    'public',
    'private',
    'protected',
    'internal',
    'static',
    'sealed',
    'readonly',
    'virtual',
    'override',
    'abstract',
  ]);

  const mapCSharpTypeToken = (tok: Token): TypeAnnotation | 'void' | 'var' | null => {
    if (programmingLanguage !== 'csharp') return null;
    if (isConcept(tok, 'TYPE_NUM')) return 'numero';
    if (isConcept(tok, 'TYPE_TEXT')) return 'texto';
    if (isConcept(tok, 'TYPE_BOOL')) return 'logico';
    const low = tok.value.toLowerCase();
    if (['int', 'long', 'float', 'double', 'decimal', 'short', 'byte'].includes(low)) return 'numero';
    if (['string', 'char'].includes(low)) return 'texto';
    if (low === 'bool') return 'logico';
    if (low === 'var') return 'var';
    if (low === 'void') return 'void';
    return null;
  };

  const expandInterpolatedString = (raw: string, span: SourceSpan): Expr => {
    const parts: Expr[] = [];
    const re = /\{([^}]+)\}/g;
    let lastIdx = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(raw)) !== null) {
      if (m.index > lastIdx) {
        parts.push({ kind: 'Literal', value: raw.slice(lastIdx, m.index), span });
      }
      const exprName = m[1].trim();
      parts.push({ kind: 'Ident', name: exprName, span });
      lastIdx = m.index + m[0].length;
    }
    if (lastIdx < raw.length) {
      parts.push({ kind: 'Literal', value: raw.slice(lastIdx), span });
    }
    if (parts.length === 0) return { kind: 'Literal', value: '', span };
    let acc = parts[0];
    for (let i = 1; i < parts.length; i++) {
      acc = { kind: 'Binary', op: '+', left: acc, right: parts[i], span };
    }
    return acc;
  };

  const parseDottedName = (): string => {
    let name = advance().value;
    while (isPunct(current(), '.') && peek().type === 'IDENT') {
      advance();
      name += '.' + advance().value;
    }
    return name;
  };

  const mapCSharpStdlibCall = (dotted: string, args: Expr[], span: SourceSpan): Expr | null => {
    if (programmingLanguage !== 'csharp') return null;
    const low = dotted.toLowerCase();
    if (low === 'console.readline') {
      return { kind: 'Input', prompt: args[0] ?? null, span };
    }
    if (low === 'convert.toint32' || low === 'convert.todouble' || low === 'int.parse' || low === 'double.parse') {
      return { kind: 'Call', callee: 'numero', args, span };
    }
    if (low === 'convert.tostring') {
      return { kind: 'Call', callee: 'texto', args, span };
    }
    if (low === 'math.sqrt') return { kind: 'Call', callee: 'raiz', args, span };
    if (low === 'math.pow') return { kind: 'Call', callee: 'potencia', args, span };
    if (low === 'math.abs') return { kind: 'Call', callee: 'absoluto', args, span };
    if (low === 'math.round') return { kind: 'Call', callee: 'arredondar', args, span };
    if (low === 'math.min') return { kind: 'Call', callee: 'minimo', args, span };
    if (low === 'math.max') return { kind: 'Call', callee: 'maximo', args, span };
    return null;
  };

  const parseTypeAnnotation = (): TypeAnnotation => {
    if (!isPunct(current(), ':')) return null;
    advance();
    const tok = current();
    if (
      isConcept(tok, 'TYPE_NUM') ||
      ['inteiro', 'real', 'numero', 'int', 'double', 'float', 'decimal'].includes(tok.value.toLowerCase())
    ) {
      advance();
      return 'numero';
    }
    if (
      isConcept(tok, 'TYPE_TEXT') ||
      ['texto', 'cadeia', 'string', 'char'].includes(tok.value.toLowerCase())
    ) {
      advance();
      return 'texto';
    }
    if (
      isConcept(tok, 'TYPE_BOOL') ||
      ['logico', 'booleano', 'bool'].includes(tok.value.toLowerCase())
    ) {
      advance();
      return 'logico';
    }
    const numKw = getKeywordForConcept(variant, 'TYPE_NUM');
    const textKw = getKeywordForConcept(variant, 'TYPE_TEXT');
    const boolKw = getKeywordForConcept(variant, 'TYPE_BOOL');
    pushError(
      'E_TYPE_UNKNOWN',
      `Tipo desconhecido "${tok.value}".`,
      `Os tipos suportados nesta versão são numérico (${numKw}/int/double), texto (${textKw}/string) e lógico (${boolKw}/bool).`,
      `Use ": ${numKw}", ": ${textKw}" ou ": ${boolKw}" (ou tipos nativos da linguagem seleccionada).`,
      tok.span
    );
    advance();
    return null;
  };

  const parseBlock = (stopConcepts: SemanticConcept[], headerCol = 1): Stmt[] => {
    const stmts: Stmt[] = [];
    const startKw = getKeywordForConcept(variant, 'START');
    const endKw = getKeywordForConcept(variant, 'END');

    if (programmingLanguage === 'python') {
      if (!isPunct(current(), ':')) {
        const found = current().value || 'fim de linha';
        pushError(
          'E_PY_BLOCK_STYLE',
          `Em Python os blocos devem abrir com ":" e indentação (encontrado "${found}").`,
          `Python não utiliza chavetas "{ }" nem delimitadores de bloco como "${startKw}"/"${endKw}".`,
          'Coloque ":" no final do cabeçalho e indente as instruções seguintes.',
          current().span
        );
        if (isPunct(current(), '{') || isConcept(current(), 'START')) {
          const fallbackUsesBraces = isPunct(current(), '{');
          advance();
          skipNewlines();
          while (current().type !== 'EOF') {
            if (fallbackUsesBraces && isPunct(current(), '}')) {
              advance();
              break;
            }
            if (!fallbackUsesBraces && isConcept(current(), 'END', ...stopConcepts)) {
              if (isConcept(current(), 'END')) advance();
              break;
            }
            const stmt = parseStatement();
            if (stmt) stmts.push(stmt);
            skipNewlines();
          }
        }
        return stmts;
      }

      advance(); // ':'
      skipNewlines();
      if (current().type === 'EOF' || current().span.column <= headerCol) {
        pushError(
          'E_PY_INDENT',
          'Bloco Python esperado com indentação após ":".',
          'As instruções dentro de um bloco Python devem estar mais recuadas à direita do que a linha de abertura.',
          'Adicione espaços ou tabulação antes das instruções dentro do bloco.',
          current().span
        );
        return stmts;
      }

      while (current().type !== 'EOF' && current().span.column > headerCol) {
        if (isConcept(current(), 'END')) {
          pushError(
            'E_PY_NO_END_KEYWORD',
            `Python não utiliza "${current().value}" para fechar blocos.`,
            'Em Python o fim de bloco é determinado apenas pelo recuo da indentação.',
            `Remova "${current().value}" e recue a indentação.`,
            current().span
          );
          advance();
          return stmts;
        }
        const stmt = parseStatement();
        if (stmt) stmts.push(stmt);
        skipNewlines();
      }
      return stmts;
    }

    if (programmingLanguage === 'csharp' || programmingLanguage === 'portugol') {
      skipNewlines();
      if (!isPunct(current(), '{')) {
        const found = current().value || 'fim de linha';
        pushError(
          'E_BLOCK_BRACES_REQUIRED',
          `Em ${langProfile.name} os blocos devem abrir com "{" (encontrado "${found}").`,
          `${langProfile.name} utiliza chavetas "{ ... }" para delimitar blocos de código.`,
          'Substitua por "{ ... }" para abrir e fechar o bloco.',
          current().span
        );
        if (isConcept(current(), 'START') || isPunct(current(), ':')) {
          advance();
          skipNewlines();
          while (current().type !== 'EOF') {
            if (isConcept(current(), 'END', ...stopConcepts)) {
              if (isConcept(current(), 'END')) advance();
              break;
            }
            if (isPunct(current(), '}')) {
              advance();
              break;
            }
            const stmt = parseStatement();
            if (stmt) stmts.push(stmt);
            skipNewlines();
          }
        }
        return stmts;
      }
      advance(); // '{'
      skipNewlines();
      while (current().type !== 'EOF') {
        if (isPunct(current(), '}')) {
          advance();
          return stmts;
        }
        const stmt = parseStatement();
        if (stmt) stmts.push(stmt);
        skipNewlines();
      }
      pushError(
        'E_BLOCK_CLOSE',
        'Bloco "{" não foi fechado com "}".',
        'Todo bloco aberto com "{" deve terminar com "}".',
        'Adicione "}" no final do bloco.',
        current().span
      );
      return stmts;
    }

    // VisuAlg: 'kuyantika ... kuzuba'
    skipNewlines();
    if (!isConcept(current(), 'START')) {
      const found = current().value || 'fim de linha';
      pushError(
        'E_VISUALG_BLOCK_REQUIRED',
        `Em VisuAlg o bloco deve abrir com "${startKw}" (encontrado "${found}").`,
        'VisuAlg utiliza blocos delimitados por início e fim em palavras-chave, não chavetas "{}" nem ":".',
        `Substitua "${found}" por "${startKw}" e feche o bloco com "${endKw}".`,
        current().span
      );
      if (isPunct(current(), '{') || isPunct(current(), ':')) {
        const usedBraces = isPunct(current(), '{');
        advance();
        skipNewlines();
        while (current().type !== 'EOF') {
          if (usedBraces && isPunct(current(), '}')) {
            advance();
            break;
          }
          if (isConcept(current(), 'END', ...stopConcepts)) {
            if (isConcept(current(), 'END')) advance();
            break;
          }
          const stmt = parseStatement();
          if (stmt) stmts.push(stmt);
          skipNewlines();
        }
      }
      return stmts;
    }

    advance(); // START
    skipNewlines();
    while (current().type !== 'EOF') {
      if (isConcept(current(), 'END', ...stopConcepts)) {
        if (isConcept(current(), 'END')) {
          advance();
        }
        return stmts;
      }
      const stmt = parseStatement();
      if (stmt) stmts.push(stmt);
      skipNewlines();
    }

    pushError(
      'E_BLOCK_CLOSE',
      `Bloco não foi fechado com "${endKw}".`,
      'Todo bloco aberto deve ter um encerramento correspondente.',
      `Adicione "${endKw}" no final do bloco.`,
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
    // C# interpolated string: $"Olá {nome}"
    if (programmingLanguage === 'csharp' && isPunct(tok, '$') && peek().type === 'STRING') {
      advance(); // '$'
      const strTok = advance();
      return expandInterpolatedString(strTok.value, {
        ...tok.span,
        endLine: strTok.span.endLine,
        endColumn: strTok.span.endColumn,
      });
    }
    if (tok.type === 'STRING') {
      advance();
      return { kind: 'Literal', value: tok.value, span: tok.span };
    }
    if (isConcept(tok, 'TRUE') || (programmingLanguage === 'csharp' && tok.value === 'true')) {
      advance();
      return { kind: 'Literal', value: true, span: tok.span };
    }
    if (isConcept(tok, 'FALSE') || (programmingLanguage === 'csharp' && tok.value === 'false')) {
      advance();
      return { kind: 'Literal', value: false, span: tok.span };
    }
    if (programmingLanguage === 'csharp' && tok.value === 'null') {
      advance();
      return { kind: 'Literal', value: null, span: tok.span };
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

    // Identifier, dotted stdlib call (e.g. Math.Sqrt / Console.ReadLine), or function call
    if (tok.type === 'IDENT') {
      let fullName = advance().value;
      while (programmingLanguage === 'csharp' && isPunct(current(), '.') && peek().type === 'IDENT') {
        advance();
        fullName += '.' + advance().value;
      }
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
        expectPunct(')', 'E_CALL_CLOSE', `Esperado ")" na chamada à função "${fullName}".`, 'Feche os parênteses da chamada.');
        const fullSpan = { ...tok.span, endLine: endTok.span.endLine, endColumn: endTok.span.endColumn };
        const mapped = mapCSharpStdlibCall(fullName, args, fullSpan);
        if (mapped) return mapped;
        return {
          kind: 'Call',
          callee: fullName,
          args,
          span: fullSpan,
        };
      }
      return { kind: 'Ident', name: fullName, span: tok.span };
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

    // ---- Authentic C# top-level & statement grammar ----
    if (programmingLanguage === 'csharp') {
      // using System; / using System.Collections.Generic;
      if (tok.type === 'IDENT' && tok.value === 'using') {
        advance();
        if (current().type === 'IDENT') {
          const nsName = parseDottedName();
          consumeStatementTerminator('using', current().span);
          return { kind: 'Import', moduleName: nsName, span: tok.span };
        }
        pushError('E_CS_USING', 'Esperado nome de namespace após "using".', 'Exemplo: using System;', 'Escreva: using System;', tok.span);
        syncToNextLine();
        return null;
      }

      // namespace MeuProjeto { ... }
      if (tok.type === 'IDENT' && tok.value === 'namespace') {
        advance();
        let nsName = 'Programa';
        if (current().type === 'IDENT') {
          nsName = parseDottedName();
        }
        const body = parseBlock([], tok.span.column);
        statements.push(...body);
        return { kind: 'ProgramHeader', name: nsName, span: tok.span };
      }

      // Consume C# modifiers (public, private, static, etc.) before class/method/field
      let hasModifier = false;
      while (current().type === 'IDENT' && CS_MODIFIERS.has(current().value)) {
        hasModifier = true;
        advance();
      }
      const afterMod = current();

      // class Program { ... }
      if (afterMod.type === 'IDENT' && afterMod.value === 'class') {
        advance();
        const className = current().type === 'IDENT' ? advance().value : 'Program';
        const body = parseBlock([], afterMod.span.column);
        statements.push(...body);
        return { kind: 'ProgramHeader', name: className, span: afterMod.span };
      }

      // Localized C# constant: kima monde MAX = 100;  (or kima MAX: monde = 100;)
      if (isConcept(afterMod, 'CONST')) {
        advance();
        const maybeType = mapCSharpTypeToken(current());
        let typeAnn: TypeAnnotation = null;
        if (maybeType && maybeType !== 'void' && maybeType !== 'var') {
          typeAnn = maybeType;
          advance();
        }
        if (current().type !== 'IDENT') {
          pushError(
            'E_VAR_NAME',
            'Esperado nome da constante após "' + afterMod.value + '".',
            `Em C# (${variant.name}), declare constantes como: ${afterMod.value} ${getKeywordForConcept(variant, 'TYPE_NUM')} MAX = 100;`,
            `Escreva: ${afterMod.value} ${getKeywordForConcept(variant, 'TYPE_NUM')} MAX = 100;`,
            current().span
          );
          syncToNextLine();
          return null;
        }
        const nameTok = advance();
        if (!typeAnn && isPunct(current(), ':')) {
          typeAnn = parseTypeAnnotation();
        }
        let init: Expr | null = null;
        if (isOp(current(), '=')) {
          advance();
          init = parseExpression();
        }
        consumeStatementTerminator(afterMod.value, init?.span ?? nameTok.span);
        return {
          kind: 'VarDecl',
          name: nameTok.value,
          isConst: true,
          typeAnnotation: typeAnn,
          init,
          span: afterMod.span,
        };
      }

      // const int MAX = 100;
      if (afterMod.type === 'IDENT' && afterMod.value === 'const') {
        advance();
        const maybeType = mapCSharpTypeToken(current());
        let typeAnn: TypeAnnotation = null;
        if (maybeType && maybeType !== 'void' && maybeType !== 'var') {
          typeAnn = maybeType;
          advance();
        }
        if (current().type !== 'IDENT') {
          pushError('E_VAR_NAME', 'Esperado nome da constante após "const".', 'Em C#, declare constantes como: const int MAX = 100;', 'Escreva: const int MAX = 100;', current().span);
          syncToNextLine();
          return null;
        }
        const nameTok = advance();
        let init: Expr | null = null;
        if (isOp(current(), '=')) {
          advance();
          init = parseExpression();
        }
        consumeStatementTerminator('const', init?.span ?? nameTok.span);
        return {
          kind: 'VarDecl',
          name: nameTok.value,
          isConst: true,
          typeAnnotation: typeAnn,
          init,
          span: afterMod.span,
        };
      }

      // Typed C# variable or method declaration:
      //   int x = 10;
      //   string nome = "Luanda";
      //   static int Somar(int a, int b) { return a + b; }
      //   static void Main(string[] args) { ... }
      const csType = mapCSharpTypeToken(afterMod);
      if (csType && (peek().type === 'IDENT' || (isPunct(peek(), '[') && isPunct(peek(2), ']')))) {
        advance(); // type token
        // Handle array type suffix like string[] or int[]
        if (isPunct(current(), '[') && isPunct(peek(), ']')) {
          advance();
          advance();
        }
        if (current().type !== 'IDENT') {
          pushError('E_CS_IDENT', 'Esperado identificador após o tipo em C#.', 'Informe o nome da variável ou método.', 'Exemplo: int numero = 10;', current().span);
          syncToNextLine();
          return null;
        }
        const nameTok = advance();

        // Method declaration: <type> Name(params...) { ... }
        if (isPunct(current(), '(')) {
          advance();
          const params: string[] = [];
          if (!isPunct(current(), ')')) {
            const parseCsParam = () => {
              const pType = mapCSharpTypeToken(current());
              if (pType) {
                advance();
                if (isPunct(current(), '[') && isPunct(peek(), ']')) {
                  advance();
                  advance();
                }
              }
              if (current().type === 'IDENT') {
                params.push(advance().value);
              }
            };
            parseCsParam();
            while (isPunct(current(), ',')) {
              advance();
              parseCsParam();
            }
          }
          expectPunct(')', 'E_FUNC_CLOSE', 'Esperado ")" após os parâmetros do método.', 'Feche a lista de parâmetros.');
          const body = parseBlock([], afterMod.span.column);
          if (nameTok.value === 'Main') {
            statements.push(...body);
            return null;
          }
          return {
            kind: 'FuncDecl',
            name: nameTok.value,
            params,
            body,
            span: afterMod.span,
          };
        }

        // Variable declaration: <type> name [= expr];
        let init: Expr | null = null;
        if (isOp(current(), '=')) {
          advance();
          init = parseExpression();
        }
        consumeStatementTerminator(nameTok.value, init?.span ?? nameTok.span);
        return {
          kind: 'VarDecl',
          name: nameTok.value,
          isConst: false,
          typeAnnotation: csType === 'void' || csType === 'var' ? null : csType,
          init,
          span: afterMod.span,
        };
      }

      if (hasModifier) {
        pushError(
          'E_CS_MODIFIER',
          `Modificador usado antes de construção não reconhecida "${afterMod.value}".`,
          'Em C#, modificadores como public/static precedem classes, métodos ou variáveis tipadas.',
          'Exemplo: static void Main() { ... } ou int x = 0;',
          afterMod.span
        );
        syncToNextLine();
        return null;
      }

      // Console.WriteLine(...) / Console.Write(...)
      if (
        afterMod.type === 'IDENT' &&
        afterMod.value === 'Console' &&
        isPunct(peek(), '.') &&
        (peek(2).value === 'WriteLine' || peek(2).value === 'Write')
      ) {
        advance(); // Console
        advance(); // '.'
        const methodTok = advance(); // WriteLine / Write
        expectPunct('(', 'E_OUTPUT_PAREN', `Esperado "(" após "Console.${methodTok.value}".`, 'Exemplo: Console.WriteLine("Olá");');
        const args: Expr[] = [];
        if (!isPunct(current(), ')')) {
          args.push(parseExpression());
          while (isPunct(current(), ',')) {
            advance();
            args.push(parseExpression());
          }
        }
        const endTok = current();
        expectPunct(')', 'E_OUTPUT_CLOSE', 'Esperado ")" a fechar Console.WriteLine.', 'Feche os parênteses.');
        consumeStatementTerminator(`Console.${methodTok.value}`, endTok.span);
        return { kind: 'Output', args, span: { ...afterMod.span, endLine: endTok.span.endLine, endColumn: endTok.span.endColumn } };
      }

      // Native C# if / else if / else
      if (afterMod.type === 'IDENT' && afterMod.value === 'if') {
        advance();
        if (!isPunct(current(), '(')) {
          pushError('E_CS_EXPECT_PARENS', 'Em C#, a condição de "if" deve estar entre parênteses.', 'Sintaxe: if (condicao) { ... }', 'Adicione parênteses: if (condicao) { ... }', current().span);
        }
        const branches: { condition: Expr; body: Stmt[]; span: SourceSpan }[] = [];
        branches.push({ condition: parseExpression(), body: parseBlock([], afterMod.span.column), span: afterMod.span });
        skipNewlines();
        let elseBody: Stmt[] | null = null;
        while (current().type === 'IDENT' && current().value === 'else') {
          const elseTok = advance();
          if (current().type === 'IDENT' && current().value === 'if') {
            advance();
            branches.push({ condition: parseExpression(), body: parseBlock([], elseTok.span.column), span: elseTok.span });
            skipNewlines();
          } else {
            elseBody = parseBlock([], elseTok.span.column);
            break;
          }
        }
        return { kind: 'If', branches, elseBody, span: afterMod.span };
      }

      // Native C# while
      if (afterMod.type === 'IDENT' && afterMod.value === 'while') {
        advance();
        if (!isPunct(current(), '(')) {
          pushError('E_CS_EXPECT_PARENS', 'Em C#, a condição de "while" deve estar entre parênteses.', 'Sintaxe: while (condicao) { ... }', 'Adicione parênteses.', current().span);
        }
        const condition = parseExpression();
        const body = parseBlock([], afterMod.span.column);
        return { kind: 'While', condition, body, span: afterMod.span };
      }

      // Localized & conventional C# for:
      //   kulandula (monde i = 1; i <= 10; i++) { ... }
      //   for (int i = 1; i <= 10; i++) { ... }
      if ((afterMod.type === 'IDENT' && afterMod.value === 'for') || isConcept(afterMod, 'FOR')) {
        if (isPunct(peek(), '(')) {
          advance(); // for / kulandula
          advance(); // '('
          // Optional type (monde, int, var, etc.)
          if (mapCSharpTypeToken(current())) advance();
          const varTok = current().type === 'IDENT' ? advance() : null;
          if (!varTok || !isOp(current(), '=')) {
            pushError(
              'E_CS_FOR',
              'Esperada inicialização no ciclo iterativo em C#.',
              `Sintaxe C# localizada: ${getKeywordForConcept(variant, 'FOR')} (${getKeywordForConcept(variant, 'TYPE_NUM')} i = 1; i <= 5; i++) { ... }`,
              `Escreva: ${getKeywordForConcept(variant, 'FOR')} (${getKeywordForConcept(variant, 'TYPE_NUM')} i = 1; i <= 5; i++) { ... }`,
              current().span
            );
            syncToNextLine();
            return null;
          }
          advance(); // '='
          const start = parseExpression();
          expectPunct(';', 'E_CS_FOR_SEMI', 'Esperado ";" após a inicialização do ciclo.', 'Separe as partes do ciclo com ";".');
          // Condition: i <= end or i < end or i >= end or i > end
          let end: Expr = { kind: 'Literal', value: 0, span: current().span };
          if (current().type === 'IDENT') {
            advance(); // var
            if (isOp(current(), '<=') || isOp(current(), '>=') || isOp(current(), '<') || isOp(current(), '>')) {
              const cmpOp = advance().value;
              const rawEnd = parseExpression();
              if (cmpOp === '<') {
                end = { kind: 'Binary', op: '-', left: rawEnd, right: { kind: 'Literal', value: 1, span: rawEnd.span }, span: rawEnd.span };
              } else if (cmpOp === '>') {
                end = { kind: 'Binary', op: '+', left: rawEnd, right: { kind: 'Literal', value: 1, span: rawEnd.span }, span: rawEnd.span };
              } else {
                end = rawEnd;
              }
            }
          }
          expectPunct(';', 'E_CS_FOR_SEMI', 'Esperado ";" após a condição do ciclo "for".', 'Separe as partes do for com ";".');
          // Step: i++ / i-- / i += n / i -= n
          let step: Expr | null = null;
          if (current().type === 'IDENT') {
            advance();
            if (isOp(current(), '++')) {
              advance();
              step = { kind: 'Literal', value: 1, span: current().span };
            } else if (isOp(current(), '--')) {
              advance();
              step = { kind: 'Literal', value: -1, span: current().span };
            } else if (isOp(current(), '+=')) {
              advance();
              step = parseExpression();
            } else if (isOp(current(), '-=')) {
              advance();
              const val = parseExpression();
              step = { kind: 'Unary', op: '-', operand: val, span: val.span };
            }
          }
          expectPunct(')', 'E_CS_FOR_CLOSE', 'Esperado ")" a fechar o cabeçalho do ciclo "for".', 'Feche com ")".');
          const body = parseBlock([], afterMod.span.column);
          return { kind: 'For', varName: varTok.value, start, end, step, body, span: afterMod.span };
        }
      }

      // Native C# return / break / continue
      if (afterMod.type === 'IDENT' && afterMod.value === 'return') {
        advance();
        let value: Expr | null = null;
        if (!isPunct(current(), ';') && current().type !== 'NEWLINE' && current().type !== 'EOF') {
          value = parseExpression();
        }
        consumeStatementTerminator('return', value?.span ?? afterMod.span);
        return { kind: 'Return', value, span: afterMod.span };
      }
      if (afterMod.type === 'IDENT' && afterMod.value === 'break') {
        advance();
        consumeStatementTerminator('break', afterMod.span);
        return { kind: 'Break', span: afterMod.span };
      }
      if (afterMod.type === 'IDENT' && afterMod.value === 'continue') {
        advance();
        consumeStatementTerminator('continue', afterMod.span);
        return { kind: 'Continue', span: afterMod.span };
      }

      // C# i++; / i--; / x += val;
      if (
        afterMod.type === 'IDENT' &&
        (isOp(peek(), '++') || isOp(peek(), '--') || isOp(peek(), '+=') || isOp(peek(), '-=') || isOp(peek(), '*=') || isOp(peek(), '/='))
      ) {
        const nameTok = advance();
        const op = advance().value;
        let value: Expr;
        if (op === '++') {
          value = { kind: 'Binary', op: '+', left: { kind: 'Ident', name: nameTok.value, span: nameTok.span }, right: { kind: 'Literal', value: 1, span: nameTok.span }, span: nameTok.span };
        } else if (op === '--') {
          value = { kind: 'Binary', op: '-', left: { kind: 'Ident', name: nameTok.value, span: nameTok.span }, right: { kind: 'Literal', value: 1, span: nameTok.span }, span: nameTok.span };
        } else {
          const rhs = parseExpression();
          const binOp = op[0];
          value = { kind: 'Binary', op: binOp, left: { kind: 'Ident', name: nameTok.value, span: nameTok.span }, right: rhs, span: rhs.span };
        }
        consumeStatementTerminator(nameTok.value, value.span);
        return { kind: 'Assign', name: nameTok.value, index: null, value, span: nameTok.span };
      }
    }

    // mukanda "Nome"
    if (isConcept(tok, 'PROGRAM')) {
      advance();
      if (programmingLanguage === 'python') {
        pushError(
          'E_PY_NO_PROGRAM_HEADER',
          `Python não utiliza o cabeçalho "${tok.value}".`,
          'Em Python, o programa inicia directamente pelas instruções e definições de funções, sem cabeçalho de algoritmo.',
          `Remova "${tok.value}" e escreva o código Python directamente.`,
          tok.span
        );
        if (current().type === 'STRING' || current().type === 'IDENT') advance();
        return null;
      }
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
      if (programmingLanguage === 'portugol' || programmingLanguage === 'csharp') {
        skipNewlines();
        if (!isPunct(current(), '{')) {
          pushError(
            'E_BRACED_PROGRAM_REQUIRED',
            `Em ${langProfile.name}, "${tok.value}" deve abrir um bloco com "{ ... }".`,
            `${langProfile.name} agrupa o corpo do programa entre chavetas "{ ... }".`,
            `Escreva: ${tok.value} "${progName}" { ... }`,
            current().span
          );
        } else {
          const inner = parseBlock([], tok.span.column);
          // Flatten inner program block statements while setting programName
          statements.push(...inner);
        }
      }
      return { kind: 'ProgramHeader', name: progName, span: tok.span };
    }

    // kuzombela "mukanda.matematica"
    if (isConcept(tok, 'IMPORT')) {
      advance();
      if (programmingLanguage === 'visualg') {
        pushError(
          'E_VISUALG_NO_IMPORT',
          `VisuAlg não suporta importação de bibliotecas com "${tok.value}".`,
          'A gramática VisuAlg não possui sistema de módulos ou importações.',
          'Remova esta instrução ou seleccione Python, C# ou Portugol Studio.',
          tok.span
        );
        syncToNextLine();
        return null;
      }
      if (current().type === 'STRING' || current().type === 'IDENT') {
        const mod = advance();
        consumeStatementTerminator(tok.value, mod.span);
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
      if (programmingLanguage === 'python') {
        pushError(
          'E_PY_NO_VAR_KEYWORD',
          `Em Python não se utiliza "${tok.value}" para declarar ${isConst ? 'constantes' : 'variáveis'}.`,
          `Python utiliza tipagem dinâmica por atribuição directa (sem palavra-chave "var", "${tok.value}" ou "const").`,
          'Remova a palavra-chave e atribua directamente: nome = valor',
          tok.span
        );
      }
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
      consumeStatementTerminator(tok.value, init?.span ?? nameTok.span);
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
      consumeStatementTerminator(tok.value, endTok.span);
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
          `Também pode escrever: nome = ${tok.value}("Digite o nome: ").`,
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
      consumeStatementTerminator(tok.value, endTok.span);
      return {
        kind: 'InputStmt',
        target: targetTok.value,
        prompt,
        span: { ...tok.span, endLine: endTok.span.endLine, endColumn: endTok.span.endColumn },
      };
    }

    // mbe ... [kusola ...] [mukua ...]
    if (isConcept(tok, 'IF')) {
      advance();
      if (programmingLanguage === 'csharp' && !isPunct(current(), '(')) {
        pushError(
          'E_CS_EXPECT_PARENS',
          `Em C#, a condição de "${tok.value}" deve estar entre parênteses.`,
          'A sintaxe de C# exige parênteses à volta da condição: if (condicao) { ... }.',
          `Escreva: ${tok.value} (condicao) { ... }`,
          current().span
        );
      }
      const branches: { condition: Expr; body: Stmt[]; span: SourceSpan }[] = [];
      const firstCond = parseExpression();
      const firstBody = parseBlock(['ELIF', 'ELSE'], tok.span.column);
      branches.push({ condition: firstCond, body: firstBody, span: tok.span });

      skipNewlines();
      while (isConcept(current(), 'ELIF')) {
        const elifTok = advance();
        if (programmingLanguage === 'csharp' && !isPunct(current(), '(')) {
          pushError(
            'E_CS_EXPECT_PARENS',
            `Em C#, a condição de "${elifTok.value}" deve estar entre parênteses.`,
            'A sintaxe de C# exige parênteses à volta da condição.',
            `Escreva: ${elifTok.value} (condicao) { ... }`,
            current().span
          );
        }
        const cond = parseExpression();
        const body = parseBlock(['ELIF', 'ELSE'], elifTok.span.column);
        branches.push({ condition: cond, body, span: elifTok.span });
        skipNewlines();
      }

      let elseBody: Stmt[] | null = null;
      if (isConcept(current(), 'ELSE')) {
        const elseTok = advance();
        elseBody = parseBlock([], elseTok.span.column);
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
      if (programmingLanguage === 'csharp' && !isPunct(current(), '(')) {
        pushError(
          'E_CS_EXPECT_PARENS',
          `Em C#, a condição de "${tok.value}" deve estar entre parênteses.`,
          'A sintaxe de C# exige parênteses à volta da condição: while (condicao) { ... }.',
          `Escreva: ${tok.value} (condicao) { ... }`,
          current().span
        );
      }
      const condition = parseExpression();
      const body = parseBlock([], tok.span.column);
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
          `Exemplo: ${tok.value} i = 1..5`,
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
      const body = parseBlock([], tok.span.column);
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

    // kubanga [tipoRetorno] nome(params) ...  (supports C# type-first params: monde a, kizuelu b)
    if (isConcept(tok, 'FUNC')) {
      advance();
      // Optional return type before method name in C# (e.g. kubanga monde Somar(monde a, monde b))
      if (programmingLanguage === 'csharp' && mapCSharpTypeToken(current()) && peek().type === 'IDENT') {
        advance();
      }
      if (current().type !== 'IDENT') {
        pushError(
          'E_FUNC_NAME',
          `Esperado nome da função após "${tok.value}".`,
          'Dê um identificador válido à função.',
          `Exemplo: ${tok.value} calcular(x, y)`,
          current().span
        );
        syncToNextLine();
        return null;
      }
      const fnName = advance();
      expectPunct('(', 'E_FUNC_PAREN', `Esperado "(" após o nome da função "${fnName.value}".`, 'Indique os parâmetros entre parênteses.');
      const params: string[] = [];
      const parseParam = () => {
        if (programmingLanguage === 'csharp' && mapCSharpTypeToken(current()) && peek().type === 'IDENT') {
          advance();
          if (isPunct(current(), '[') && isPunct(peek(), ']')) {
            advance();
            advance();
          }
        }
        if (current().type === 'IDENT') {
          params.push(advance().value);
          if (isPunct(current(), ':')) parseTypeAnnotation();
        } else {
          pushError('E_FUNC_PARAM', 'Esperado nome do parâmetro.', 'Indique um identificador válido.', 'Remova a vírgula extra ou adicione o parâmetro.', current().span);
        }
      };
      if (!isPunct(current(), ')')) {
        parseParam();
        while (isPunct(current(), ',')) {
          advance();
          parseParam();
        }
      }
      expectPunct(')', 'E_FUNC_CLOSE', 'Esperado ")" após os parâmetros da função.', 'Feche a lista de parâmetros.');
      // Optional trailing return type annotation (: monde)
      if (isPunct(current(), ':') && programmingLanguage !== 'python') {
        parseTypeAnnotation();
      }
      const body = parseBlock([], tok.span.column);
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
        !isPunct(current(), ';') &&
        !isPunct(current(), '}') &&
        !isConcept(current(), 'END')
      ) {
        value = parseExpression();
      }
      consumeStatementTerminator(tok.value, value?.span ?? tok.span);
      return { kind: 'Return', value, span: tok.span };
    }

    if (isConcept(tok, 'BREAK')) {
      advance();
      consumeStatementTerminator(tok.value, tok.span);
      return { kind: 'Break', span: tok.span };
    }

    if (isConcept(tok, 'CONTINUE')) {
      advance();
      consumeStatementTerminator(tok.value, tok.span);
      return { kind: 'Continue', span: tok.span };
    }

    // Top-level kuyantika / kuzuba wrapper (valid ONLY in VisuAlg)
    if (isConcept(tok, 'START') || isConcept(tok, 'END')) {
      if (programmingLanguage !== 'visualg') {
        pushError(
          'E_INVALID_START_END',
          `"${tok.value}" é um delimitador de bloco exclusivo de VisuAlg e não é válido em ${langProfile.name}.`,
          `${langProfile.name} não utiliza "${tok.value}" para delimitar blocos ou o início/fim do programa.`,
          programmingLanguage === 'python'
            ? `Remova "${tok.value}" e use ":" com indentação para blocos.`
            : `Remova "${tok.value}" e utilize chavetas "{ ... }" para blocos.`,
          tok.span
        );
      }
      advance();
      return null;
    }

    // Assignment (x = expr, x: tipo = expr in Python, or x[i] = expr) or expression statement
    if (tok.type === 'IDENT') {
      if (programmingLanguage === 'python' && isPunct(peek(), ':')) {
        const nameTok = advance();
        const typeAnnotation = parseTypeAnnotation();
        let init: Expr | null = null;
        if (isOp(current(), '=')) {
          advance();
          init = parseExpression();
        }
        return {
          kind: 'VarDecl',
          name: nameTok.value,
          isConst: false,
          typeAnnotation,
          init,
          span: { ...nameTok.span, endLine: (init?.span ?? nameTok.span).endLine, endColumn: (init?.span ?? nameTok.span).endColumn },
        };
      }
      if (isOp(peek(), '=')) {
        const nameTok = advance();
        advance(); // '='
        const value = parseExpression();
        consumeStatementTerminator(nameTok.value, value.span);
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
        consumeStatementTerminator(expr.target.name, value.span);
        return {
          kind: 'Assign',
          name: expr.target.name,
          index: expr.index,
          value,
          span: { ...expr.span, endLine: value.span.endLine, endColumn: value.span.endColumn },
        };
      }
      consumeStatementTerminator('expressão', expr.span);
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
                severity: 'error',
                code: 'E_UNDECLARED_VAR',
                message: `Variável "${s.name}" atribuída sem declaração explícita (modo ${profile.name}).`,
                explanation: `Em ${profile.name}, as variáveis devem ser declaradas com "${varKw}" antes de serem usadas.`,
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
              severity: 'error',
              code: 'E_UNDECLARED_VAR',
              message: `Variável "${s.target}" lida sem declaração prévia (modo ${profile.name}).`,
              explanation: `Em ${profile.name}, deve declarar "${s.target}" com "${varKw}" antes da leitura.`,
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
