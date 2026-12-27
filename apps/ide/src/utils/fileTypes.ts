export function getFileExtension(fileName: string): string {
  const leaf = fileName.split(/[\\/]/).pop() ?? fileName;
  const lastDot = leaf.lastIndexOf('.');
  // Dotfiles without a second dot (e.g., .gitignore, .env) are treated as dotfiles, not extensionless code files
  if (lastDot <= 0) return '';
  return leaf.slice(lastDot + 1).toLowerCase();
}

export function isDotfile(fileName: string): boolean {
  const leaf = fileName.split(/[\\/]/).pop() ?? fileName;
  return leaf.startsWith('.') && leaf.indexOf('.', 1) === -1;
}

/**
 * A file uses Múkanda syntax, highlighting, autocomplete, validation, and execution
 * when it has the `.muk` extension OR has no extension at all (e.g. `teste`).
 * Explicit non-`.muk` extensions (`.txt`, `.md`, `.json`, etc.) are treated according to their own type.
 */
export function isMukandaFile(fileName: string): boolean {
  if (!fileName) return false;
  if (isDotfile(fileName)) return false;
  const ext = getFileExtension(fileName);
  return ext === '' || ext === 'muk';
}

export function isHiddenProjectFile(fileName: string): boolean {
  const leaf = fileName.split(/[\\/]/).pop() ?? fileName;
  return leaf.toLowerCase().endsWith('.mukproj');
}

export function getFileTypeLabel(fileName: string): string {
  const ext = getFileExtension(fileName);
  if (ext === '' && !isDotfile(fileName)) return 'Múkanda';
  switch (ext) {
    case 'muk': return 'Múkanda';
    case 'py': return 'Python';
    case 'cs': return 'C#';
    case 'alg': return 'VisuAlg';
    case 'por': return 'Portugol';
    case 'txt': return 'Texto';
    case 'log': return 'Log';
    case 'md': return 'Markdown';
    case 'json': return 'JSON';
    case 'toml': return 'TOML';
    case 'yml':
    case 'yaml': return 'YAML';
    case 'xml': return 'XML';
    case 'csv': return 'CSV';
    case 'js':
    case 'mjs':
    case 'cjs': return 'JavaScript';
    case 'jsx': return 'React JSX';
    case 'ts': return 'TypeScript';
    case 'tsx': return 'React TSX';
    case 'html':
    case 'htm': return 'HTML';
    case 'css': return 'CSS';
    case 'sql': return 'SQL';
    case 'sh':
    case 'bash': return 'Shell';
    case 'cmd':
    case 'bat': return 'Batch';
    case 'ps1': return 'PowerShell';
    case 'rs': return 'Rust';
    default:
      return ext ? ext.toUpperCase() : 'Ficheiro';
  }
}

export function buildDuplicateFileName(fileName: string, suffix = '_copia'): string {
  const leaf = fileName.split(/[\\/]/).pop() ?? fileName;
  const lastDot = leaf.lastIndexOf('.');
  if (lastDot <= 0) {
    return `${leaf}${suffix}`;
  }
  return `${leaf.slice(0, lastDot)}${suffix}${leaf.slice(lastDot)}`;
}
