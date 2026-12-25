export type ProgrammingLanguageId = 'visualg' | 'portugol' | 'python' | 'csharp';

export type SemanticConcept =
  | 'PROGRAM'
  | 'START'
  | 'END'
  | 'VAR'
  | 'CONST'
  | 'OUTPUT'
  | 'INPUT'
  | 'IF'
  | 'ELIF'
  | 'ELSE'
  | 'WHILE'
  | 'FOR'
  | 'FUNC'
  | 'RETURN'
  | 'BREAK'
  | 'CONTINUE'
  | 'TRUE'
  | 'FALSE'
  | 'AND'
  | 'NOT'
  | 'IMPORT'
  | 'TYPE_NUM'
  | 'TYPE_TEXT'
  | 'TYPE_BOOL';

export type ValidationStatus = 'verified' | 'proposed' | 'custom';

export type TermCategory =
  | 'estrutura'
  | 'entrada_saida'
  | 'dados'
  | 'controlo'
  | 'ciclos'
  | 'funcoes'
  | 'logica'
  | 'modulos';

export interface LexiconTerm {
  concept: SemanticConcept;
  keyword: string;
  aliases: string[];
  meaningPt: string;
  grammaticalNote: string;
  validationStatus: ValidationStatus;
  sourceNote: string;
  category: TermCategory;
  example: string;
}

export interface NationalLanguageVariant {
  id: string;
  name: string;
  region: string;
  orthographyNote: string;
  terms: LexiconTerm[];
}

export interface NationalLanguagePack {
  id: string;
  name: string;
  isoCode: string;
  description: string;
  variants: NationalLanguageVariant[];
}

export interface LanguageCapabilityMatrix {
  dynamicTyping: boolean;
  requiresExplicitVarDecl: boolean;
  supportsFunctions: boolean;
  supportsLists: boolean;
  supportsBreakContinue: boolean;
  supportsImports: boolean;
  oneBasedIndexConvention: boolean;
  supportsStepDebugger: boolean;
  nativeExportExtension: string;
}

export interface LanguageProfile {
  id: ProgrammingLanguageId;
  name: string;
  shortDesc: string;
  paradigm: string;
  capabilities: LanguageCapabilityMatrix;
  runtimeNote: string;
}

export interface ProjectSettings {
  fontSize: number;
  tabSize: number;
  autoFormatOnSave: boolean;
  showInlineHints: boolean;
}

export interface MukProjFile {
  format: 'mukproj';
  version: '1.0';
  id: string;
  name: string;
  description: string;
  programmingLanguage: ProgrammingLanguageId;
  nationalLanguageId: string;
  variantId: string;
  entryFile: string;
  folders?: string[];
  rootPath?: string;
  dependencies: string[];
  settings: ProjectSettings;
  createdAt: string;
  updatedAt: string;
}

export interface MukCodeFile {
  path: string;
  name: string;
  content: string;
  updatedAt: string;
}

export interface Diagnostic {
  id: string;
  severity: 'error' | 'warning' | 'info';
  code: string;
  message: string;
  explanation: string;
  suggestion: string;
  line: number;
  column: number;
  endLine: number;
  endColumn: number;
  file?: string;
}

export type SourceSpan = {
  line: number;
  column: number;
  endLine: number;
  endColumn: number;
};

export type TokenType =
  | 'KEYWORD'
  | 'IDENT'
  | 'NUMBER'
  | 'STRING'
  | 'OP'
  | 'PUNCT'
  | 'NEWLINE'
  | 'COMMENT'
  | 'EOF';

export interface Token {
  type: TokenType;
  value: string;
  concept?: SemanticConcept;
  span: SourceSpan;
}

export type ValueType = 'numero' | 'texto' | 'logico' | 'lista' | 'nulo' | 'funcao';

export type RuntimeValue =
  | number
  | string
  | boolean
  | RuntimeValue[]
  | null
  | { kind: 'func'; name: string; params: string[] };

export interface VariableEntry {
  name: string;
  value: RuntimeValue;
  type: ValueType;
  isConst: boolean;
  scope: string;
}

export interface StackFrame {
  name: string;
  line: number;
  variables: VariableEntry[];
}

export type ExecutionStatus =
  | 'idle'
  | 'running'
  | 'paused'
  | 'waiting_input'
  | 'finished'
  | 'error';

export interface ExecutionSnapshot {
  status: ExecutionStatus;
  currentLine: number | null;
  output: string[];
  inputPrompt: string | null;
  variables: VariableEntry[];
  callStack: StackFrame[];
  stepsExecuted: number;
  error: Diagnostic | null;
}

export interface ExportResult {
  targetLanguage: ProgrammingLanguageId;
  suggestedFileName: string;
  code: string;
  warnings: string[];
  supported: boolean;
}

export interface LibraryDefinition {
  id: string;
  name: string;
  description: string;
  version: string;
  functions: {
    name: string;
    signature: string;
    description: string;
    example: string;
  }[];
  languageSupport: Record<ProgrammingLanguageId, 'total' | 'parcial' | 'emulado'>;
}
