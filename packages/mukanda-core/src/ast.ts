import type { SourceSpan } from './types.js';

export type TypeAnnotation = 'numero' | 'texto' | 'logico' | null;

export type Expr =
  | { kind: 'Literal'; value: number | string | boolean | null; span: SourceSpan }
  | { kind: 'Ident'; name: string; span: SourceSpan }
  | { kind: 'List'; elements: Expr[]; span: SourceSpan }
  | { kind: 'Index'; target: Expr; index: Expr; span: SourceSpan }
  | { kind: 'Call'; callee: string; args: Expr[]; span: SourceSpan }
  | { kind: 'Input'; prompt: Expr | null; span: SourceSpan }
  | { kind: 'Unary'; op: '-' | '!'; operand: Expr; span: SourceSpan }
  | { kind: 'Binary'; op: string; left: Expr; right: Expr; span: SourceSpan };

export type Stmt =
  | { kind: 'ProgramHeader'; name: string; span: SourceSpan }
  | { kind: 'Import'; moduleName: string; span: SourceSpan }
  | {
      kind: 'VarDecl';
      name: string;
      isConst: boolean;
      typeAnnotation: TypeAnnotation;
      init: Expr | null;
      span: SourceSpan;
    }
  | {
      kind: 'Assign';
      name: string;
      index: Expr | null;
      value: Expr;
      span: SourceSpan;
    }
  | { kind: 'Output'; args: Expr[]; span: SourceSpan }
  | { kind: 'InputStmt'; target: string; prompt: Expr | null; span: SourceSpan }
  | {
      kind: 'If';
      branches: { condition: Expr; body: Stmt[]; span: SourceSpan }[];
      elseBody: Stmt[] | null;
      span: SourceSpan;
    }
  | { kind: 'While'; condition: Expr; body: Stmt[]; span: SourceSpan }
  | {
      kind: 'For';
      varName: string;
      start: Expr;
      end: Expr;
      step: Expr | null;
      body: Stmt[];
      span: SourceSpan;
    }
  | {
      kind: 'FuncDecl';
      name: string;
      params: string[];
      body: Stmt[];
      span: SourceSpan;
    }
  | { kind: 'Return'; value: Expr | null; span: SourceSpan }
  | { kind: 'Break'; span: SourceSpan }
  | { kind: 'Continue'; span: SourceSpan }
  | { kind: 'ExprStmt'; expr: Expr; span: SourceSpan };

export interface ProgramAST {
  programName: string | null;
  imports: string[];
  statements: Stmt[];
}
