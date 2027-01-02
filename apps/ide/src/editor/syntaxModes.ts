import { StreamLanguage, type LanguageSupport } from '@codemirror/language';
import { c, cpp, java } from '@codemirror/legacy-modes/mode/clike';
import { css } from '@codemirror/legacy-modes/mode/css';
import { go } from '@codemirror/legacy-modes/mode/go';
import { javascript, json, typescript } from '@codemirror/legacy-modes/mode/javascript';
import { lua } from '@codemirror/legacy-modes/mode/lua';
import { perl } from '@codemirror/legacy-modes/mode/perl';
import { powerShell } from '@codemirror/legacy-modes/mode/powershell';
import { properties } from '@codemirror/legacy-modes/mode/properties';
import { python } from '@codemirror/legacy-modes/mode/python';
import { r } from '@codemirror/legacy-modes/mode/r';
import { ruby } from '@codemirror/legacy-modes/mode/ruby';
import { rust } from '@codemirror/legacy-modes/mode/rust';
import { shell } from '@codemirror/legacy-modes/mode/shell';
import { sql } from '@codemirror/legacy-modes/mode/sql';
import { toml } from '@codemirror/legacy-modes/mode/toml';
import { xml } from '@codemirror/legacy-modes/mode/xml';
import { yaml } from '@codemirror/legacy-modes/mode/yaml';

const CS_CONTROL = new Set([
  'if', 'else', 'switch', 'case', 'default', 'for', 'foreach', 'while', 'do',
  'break', 'continue', 'return', 'goto', 'throw', 'try', 'catch', 'finally', 'yield', 'await',
]);

const CS_KEYWORDS = new Set([
  'using', 'namespace', 'class', 'struct', 'interface', 'enum', 'record', 'delegate', 'event',
  'public', 'private', 'protected', 'internal', 'static', 'extern', 'readonly', 'const',
  'virtual', 'override', 'abstract', 'sealed', 'partial', 'async', 'unsafe', 'fixed', 'volatile',
  'new', 'this', 'base', 'typeof', 'sizeof', 'nameof', 'is', 'as', 'in', 'out', 'ref', 'params',
  'get', 'set', 'init', 'value', 'where', 'select', 'from', 'orderby', 'var', 'dynamic', 'operator',
  'lock', 'checked', 'unchecked', 'stackalloc', 'implicit', 'explicit', 'add', 'remove', 'global',
]);

const CS_PRIMITIVES = new Set([
  'void', 'bool', 'byte', 'sbyte', 'char', 'decimal', 'double', 'float',
  'int', 'uint', 'long', 'ulong', 'short', 'ushort', 'nint', 'nuint', 'object', 'string',
]);

const CS_WELL_KNOWN_TYPES = new Set([
  'IntPtr', 'UIntPtr', 'String', 'Int32', 'Int64', 'UInt32', 'UInt64', 'Boolean', 'Double',
  'Single', 'Decimal', 'Byte', 'Char', 'Object', 'Type', 'Task', 'List', 'Dictionary', 'HashSet',
  'Queue', 'Stack', 'IEnumerable', 'IList', 'Span', 'ReadOnlySpan', 'StringBuilder', 'Console',
  'Math', 'Convert', 'Process', 'Thread', 'Encoding', 'File', 'Path', 'Directory', 'Stream',
  'Exception', 'ArgumentException', 'InvalidOperationException', 'Environment', 'Guid', 'DateTime',
  'TimeSpan', 'Array', 'Buffer', 'Marshal', 'Gc', 'GC', 'Random', 'Regex', 'Action', 'Func',
  'DllImport', 'DllImportAttribute', 'StructLayout', 'MarshalAs', 'Obsolete', 'Serializable',
]);

const CS_BOOLS = new Set(['true', 'false', 'null']);

function createCSharpLanguage() {
  return StreamLanguage.define<{ inBlockComment: boolean; inAttr: boolean; expectTypeName: boolean }>({
    startState: () => ({ inBlockComment: false, inAttr: false, expectTypeName: false }),
    token(stream, state) {
      if (state.inBlockComment) {
        while (!stream.eol()) {
          if (stream.match('*/')) {
            state.inBlockComment = false;
            break;
          }
          stream.next();
        }
        return 'comment';
      }

      if (stream.eatSpace()) return null;

      // Comments
      if (stream.match(/^\/\/.*/)) return 'comment';
      if (stream.match('/*')) {
        state.inBlockComment = true;
        while (!stream.eol()) {
          if (stream.match('*/')) {
            state.inBlockComment = false;
            break;
          }
          stream.next();
        }
        return 'comment';
      }

      // Preprocessor directives
      if (stream.sol() && stream.match(/^#\s*[a-zA-Z_][\w]*/)) return 'meta';

      // Strings: verbatim @"...", interpolated $"...", regular "..."
      if (stream.match(/^[@$]+"(?:""|[^"\\]|\\.)*"?/)) return 'string';
      if (stream.match(/^"(?:[^"\\]|\\.)*"?/)) return 'string';
      if (stream.match(/^'(?:[^'\\]|\\.)*'?/)) return 'string';

      // Numbers (hex, binary, float, int)
      if (stream.match(/^0[xX][0-9a-fA-F_]+[uUlL]*/)) return 'number';
      if (stream.match(/^0[bB][01_]+[uUlL]*/)) return 'number';
      if (stream.match(/^[0-9][0-9_]*(?:\.[0-9_]+)?(?:[eE][+-]?[0-9_]+)?[fFdDmMuUlL]*/)) return 'number';

      // Attribute brackets
      if (stream.match('[')) {
        if (stream.match(/^[A-Z][\w.]*(?=\s*[\](,])/, false)) {
          state.inAttr = true;
        }
        return 'punctuation';
      }
      if (stream.match(']')) {
        state.inAttr = false;
        return 'punctuation';
      }

      // Identifiers & Keywords
      if (stream.match(/^@?[A-Za-z_][A-Za-z0-9_]*/)) {
        const raw = stream.current();
        const word = raw.startsWith('@') ? raw.slice(1) : raw;

        if (state.expectTypeName) {
          state.expectTypeName = false;
          return 'className';
        }
        if (state.inAttr && /^[A-Z]/.test(word)) {
          return 'attributeName';
        }
        if (CS_BOOLS.has(word)) return 'bool';
        if (CS_CONTROL.has(word)) return 'controlKeyword';
        if (CS_KEYWORDS.has(word)) {
          if (word === 'class' || word === 'struct' || word === 'interface' || word === 'enum' || word === 'record') {
            state.expectTypeName = true;
          }
          return 'keyword';
        }
        if (CS_PRIMITIVES.has(word)) return 'typeName';

        // Lookahead for method call/declaration: foo(...) or Foo(...)
        if (stream.match(/^\s*\(/, false)) {
          return 'function';
        }
        // Lookahead for member access or attribute arg assignment: foo =
        if (state.inAttr && stream.match(/^\s*=/, false)) {
          return 'propertyName';
        }
        if (CS_WELL_KNOWN_TYPES.has(word)) return 'typeName';
        if (/^[A-Z][a-zA-Z0-9_]*$/.test(word)) {
          // PascalCase type/class/namespace name
          return 'typeName';
        }
        return 'variableName';
      }

      if (stream.match(/^(===|!==|==|!=|<=|>=|=>|&&|\|\||\?\?|\+\+|--|\+=|-=|\*=|\/=|%=|<<|>>|[+\-*/%=<>!&|^~?:])/)) {
        return 'operator';
      }
      if (stream.match(/^[(){};,.]/)) {
        if (stream.current() === ';') state.expectTypeName = false;
        return 'punctuation';
      }

      stream.next();
      return null;
    },
  });
}

const BATCH_CONTROL = new Set([
  'if', 'else', 'for', 'in', 'do', 'goto', 'call', 'exit', 'not', 'exist', 'defined', 'errorlevel',
]);

const BATCH_KEYWORDS = new Set([
  'echo', 'set', 'setlocal', 'endlocal', 'title', 'color', 'pause', 'cls', 'cd', 'chdir',
  'pushd', 'popd', 'md', 'mkdir', 'rd', 'rmdir', 'del', 'erase', 'copy', 'xcopy', 'robocopy',
  'move', 'ren', 'rename', 'type', 'find', 'findstr', 'where', 'start', 'taskkill', 'tasklist',
  'timeout', 'choice', 'shift', 'verify', 'path', 'prompt', 'assoc', 'ftype', 'reg', 'sc',
  'net', 'netsh', 'powershell', 'pwsh', 'cmd', 'wmic', 'chcp', 'dir', 'attrib', 'icacls',
  'equ', 'neq', 'lss', 'leq', 'gtr', 'geq', 'enabledelayedexpansion', 'disabledelayedexpansion',
  'enableextensions', 'disableextensions', 'off', 'on', 'nul', 'con', 'prn',
]);

function createBatchLanguage() {
  return StreamLanguage.define({
    token(stream) {
      // Full-line comments: :: ... or REM ...
      if (stream.sol()) {
        if (stream.match(/^\s*::.*/)) return 'comment';
        if (stream.match(/^\s*rem\b.*/i)) return 'comment';
        // Labels :ZIP_WARN
        if (stream.match(/^\s*:[A-Za-z_][\w.-]*/)) return 'className';
      }
      if (stream.eatSpace()) return null;

      // Inline & :: comment
      if (stream.match(/^::.*/)) return 'comment';

      // Quoted strings (highlight %VARS% inside separately by stopping at %)
      if (stream.match(/^"(?:[^"%]|%(?:~[a-zA-Z]*[0-9]|[^%"\r\n]*%))*"?/)) return 'string';

      // Environment & loop variables: %~dp0, %VAR%, %errorlevel%, !VAR!, %%i
      if (stream.match(/^%%~?[a-zA-Z0-9$]+/)) return 'variableName';
      if (stream.match(/^%~[a-zA-Z$]*[0-9]/)) return 'variableName';
      if (stream.match(/^%[A-Za-z_][A-Za-z0-9_]*%/)) return 'variableName';
      if (stream.match(/^![A-Za-z_][A-Za-z0-9_]*!/)) return 'variableName';

      // Leading @echo / @
      if (stream.match(/^@(?=[A-Za-z])/)) return 'meta';

      // CLI flags like /i, /b, /c:, /s, /q, -NoProfile, -ExecutionPolicy
      if (stream.match(/^\/[A-Za-z?]+:?/)) return 'attributeName';
      if (stream.match(/^-[A-Za-z][A-Za-z0-9]*/)) return 'attributeName';

      // Numbers
      if (stream.match(/^\b[0-9]+\b/)) return 'number';

      // Redirection / chaining operators
      if (stream.match(/^(&&|\|\||>>|2>&1|1>&2|>=|<=|[|&><=()])/)) return 'operator';

      // Words
      if (stream.match(/^[A-Za-z_][A-Za-z0-9_.-]*/)) {
        const low = stream.current().toLowerCase();
        if (BATCH_CONTROL.has(low)) return 'controlKeyword';
        if (BATCH_KEYWORDS.has(low)) return 'keyword';
        if (low === 'rem') {
          stream.skipToEnd();
          return 'comment';
        }
        return null;
      }

      stream.next();
      return null;
    },
  });
}

function createMarkdownLanguage() {
  return StreamLanguage.define({
    token(stream) {
      if (stream.sol()) {
        if (stream.match(/^#{1,6}\s.*/)) return 'className';
        if (stream.match(/^>\s.*/)) return 'comment';
        if (stream.match(/^[-*+]\s/)) return 'operator';
        if (stream.match(/^```.*/)) return 'meta';
      }
      if (stream.match(/^`[^`]+`/)) return 'string';
      if (stream.match(/^\*\*[^*]+\*\*/)) return 'keyword';
      if (stream.match(/^\*[^*]+\*/)) return 'variableName';
      if (stream.match(/^\[[^\]]+\]\([^)]+\)/)) return 'function';
      stream.next();
      return null;
    },
  });
}

export function createConventionalLanguage(ext: string): StreamLanguage<unknown> | LanguageSupport | null {
  switch (ext) {
    case 'cs':
    case 'csx':
      return createCSharpLanguage();
    case 'cmd':
    case 'bat':
      return createBatchLanguage();
    case 'py':
    case 'pyw':
      return StreamLanguage.define(python);
    case 'js':
    case 'mjs':
    case 'cjs':
    case 'jsx':
      return StreamLanguage.define(javascript);
    case 'ts':
    case 'mts':
    case 'cts':
    case 'tsx':
      return StreamLanguage.define(typescript);
    case 'json':
    case 'jsonc':
    case 'json5':
    case 'webmanifest':
    case 'mukproj':
      return StreamLanguage.define(json);
    case 'html':
    case 'htm':
    case 'xml':
    case 'svg':
    case 'xaml':
    case 'csproj':
      return StreamLanguage.define(xml);
    case 'css':
    case 'scss':
    case 'sass':
    case 'less':
      return StreamLanguage.define(css);
    case 'sh':
    case 'bash':
    case 'zsh':
      return StreamLanguage.define(shell);
    case 'ps1':
    case 'psm1':
    case 'psd1':
      return StreamLanguage.define(powerShell);
    case 'yaml':
    case 'yml':
      return StreamLanguage.define(yaml);
    case 'toml':
      return StreamLanguage.define(toml);
    case 'sql':
      return StreamLanguage.define(sql({}));
    case 'rs':
      return StreamLanguage.define(rust);
    case 'go':
      return StreamLanguage.define(go);
    case 'java':
    case 'kt':
    case 'kts':
      return StreamLanguage.define(java);
    case 'c':
    case 'h':
      return StreamLanguage.define(c);
    case 'cpp':
    case 'cc':
    case 'cxx':
    case 'hpp':
      return StreamLanguage.define(cpp);
    case 'lua':
      return StreamLanguage.define(lua);
    case 'pl':
      return StreamLanguage.define(perl);
    case 'r':
      return StreamLanguage.define(r);
    case 'rb':
      return StreamLanguage.define(ruby);
    case 'ini':
    case 'cfg':
    case 'conf':
    case 'properties':
      return StreamLanguage.define(properties);
    case 'md':
    case 'mdx':
      return createMarkdownLanguage();
    default:
      return null;
  }
}
