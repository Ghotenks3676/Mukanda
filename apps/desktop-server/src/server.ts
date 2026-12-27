import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');
const WORKSPACE_ROOT = path.join(REPO_ROOT, 'workspaces');
const EXPORTS_ROOT = path.join(REPO_ROOT, 'exports');
const IDE_DIST = path.join(REPO_ROOT, 'apps', 'ide', 'dist');
const PORT = Number(process.env.KISONEKU_PORT ?? 4310);

fs.mkdirSync(WORKSPACE_ROOT, { recursive: true });
fs.mkdirSync(EXPORTS_ROOT, { recursive: true });

interface MukCodeFile {
  path: string;
  name: string;
  content: string;
  updatedAt: string;
}

interface ProjectBundle {
  project: {
    id: string;
    name: string;
    [key: string]: unknown;
  };
  files: MukCodeFile[];
}

let cachedToolchains: { dotnetVersion: string | null; pythonVersion: string | null } = {
  dotnetVersion: null,
  pythonVersion: null,
};

async function detectCommandVersion(cmd: string, args: string[]): Promise<string | null> {
  try {
    const { stdout, stderr } = await execFileAsync(cmd, args, { timeout: 45000 });
    const text = (stdout || stderr).trim();
    if (!text || text.includes('Microsoft Store') || text.includes('was not found')) return null;
    return text.split(/\r?\n/)[0] ?? null;
  } catch {
    return null;
  }
}

async function refreshToolchains() {
  const [dotnetVersion, pythonVersion] = await Promise.all([
    detectCommandVersion('dotnet', ['--version']),
    detectCommandVersion('python', ['--version']),
  ]);
  cachedToolchains = { dotnetVersion, pythonVersion };
}
void refreshToolchains();

function safeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_');
}

function safeFileName(raw: string): string {
  return path.basename(raw).replace(/[<>:"/\\|?*]/g, '_');
}

function readJsonBody(req: http.IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? JSON.parse(text) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res: http.ServerResponse, status: number, payload: unknown) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
  });
  res.end(body);
}

function safeRelPath(rel: string): string {
  return rel
    .replace(/\\/g, '/')
    .split('/')
    .map((seg) => seg.trim())
    .filter((seg) => seg && seg !== '.' && seg !== '..')
    .map((seg) => safeFileName(seg))
    .join('/');
}

const IGNORED_DIRS = new Set(['.git', 'node_modules', 'target', 'dist', '.vite', '.gradle', 'build', '__pycache__']);
const ALLOWED_EXTS = new Set([
  'muk', 'py', 'cs', 'alg', 'por', 'txt', 'md', 'json', 'toml', 'yaml', 'yml', 'xml', 'csv',
  'js', 'jsx', 'ts', 'tsx', 'html', 'css', 'sql', 'sh', 'cmd', 'bat', 'ps1', 'log', 'ini', 'rs',
]);

function isSupportedDiskFile(name: string): boolean {
  if (name.endsWith('.mukproj')) return false;
  const dot = name.lastIndexOf('.');
  if (dot <= 0) return true; // extensionless files (e.g. `teste`) and dotfiles
  return ALLOWED_EXTS.has(name.slice(dot + 1).toLowerCase());
}

function collectProjectEntries(
  baseDir: string,
  relPrefix = ''
): { files: MukCodeFile[]; folders: string[] } {
  const files: MukCodeFile[] = [];
  const folders: string[] = [];
  const entries = fs.readdirSync(baseDir, { withFileTypes: true });
  for (const entry of entries) {
    const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
    const full = path.join(baseDir, entry.name);
    if (entry.isDirectory()) {
      if (IGNORED_DIRS.has(entry.name)) continue;
      folders.push(rel);
      const nested = collectProjectEntries(full, rel);
      folders.push(...nested.folders);
      files.push(...nested.files);
    } else if (isSupportedDiskFile(entry.name)) {
      const stat = fs.statSync(full);
      if (stat.size > 2 * 1024 * 1024) continue;
      const buf = fs.readFileSync(full);
      if (buf.subarray(0, 512).includes(0)) continue;
      files.push({
        path: rel,
        name: entry.name,
        content: buf.toString('utf8'),
        updatedAt: stat.mtime.toISOString(),
      });
    }
  }
  return { files, folders };
}

function listProjectsFromDisk(): ProjectBundle[] {
  const dirs = fs.readdirSync(WORKSPACE_ROOT, { withFileTypes: true }).filter((d) => d.isDirectory());
  const bundles: ProjectBundle[] = [];

  for (const dir of dirs) {
    const projDir = path.join(WORKSPACE_ROOT, dir.name);
    const entries = fs.readdirSync(projDir);
    const projFile = entries.find((e) => e.endsWith('.mukproj'));
    if (!projFile) continue;

    try {
      const projData = JSON.parse(fs.readFileSync(path.join(projDir, projFile), 'utf8'));
      const { files, folders } = collectProjectEntries(projDir);
      const mergedFolders = Array.from(
        new Set([...(Array.isArray(projData.folders) ? projData.folders : []), ...folders])
      ).sort();
      if (files.length > 0) {
        bundles.push({ project: { ...projData, folders: mergedFolders }, files });
      }
    } catch {
      // skip invalid folder
    }
  }
  return bundles;
}

function writeProjectToDisk(bundle: ProjectBundle) {
  const folder = path.join(WORKSPACE_ROOT, safeId(bundle.project.id));
  fs.mkdirSync(folder, { recursive: true });

  // Clean stale .mukproj files inside root
  const projFileName = `${safeFileName(bundle.project.name || bundle.project.id)}.mukproj`;
  for (const existing of fs.readdirSync(folder)) {
    if (existing.endsWith('.mukproj') && existing !== projFileName) {
      fs.unlinkSync(path.join(folder, existing));
    }
  }

  // Ensure all declared folders exist
  const declaredFolders: string[] = Array.isArray((bundle.project as { folders?: string[] }).folders)
    ? (bundle.project as { folders?: string[] }).folders!
    : [];
  for (const f of declaredFolders) {
    const clean = safeRelPath(f);
    if (clean) {
      fs.mkdirSync(path.join(folder, clean), { recursive: true });
    }
  }

  // Clean stale .muk files recursively
  const validRelPaths = new Set(bundle.files.map((f) => safeRelPath(f.path || f.name)));
  const existingEntries = collectProjectEntries(folder);
  for (const oldFile of existingEntries.files) {
    if (!validRelPaths.has(safeRelPath(oldFile.path))) {
      try {
        fs.unlinkSync(path.join(folder, oldFile.path));
      } catch {
        // ignore
      }
    }
  }

  fs.writeFileSync(path.join(folder, projFileName), JSON.stringify(bundle.project, null, 2), 'utf8');
  for (const file of bundle.files) {
    const rel = safeRelPath(file.path || file.name);
    if (!rel) continue;
    const dest = path.join(folder, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, file.content, 'utf8');
  }
}

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://127.0.0.1:${PORT}`);
  const method = req.method ?? 'GET';

  if (method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    res.end();
    return;
  }

  if (url.pathname === '/api/health' && method === 'GET') {
    sendJson(res, 200, {
      ok: true,
      platform: process.platform,
      workspaceRoot: WORKSPACE_ROOT,
      dotnetVersion: cachedToolchains.dotnetVersion,
      pythonVersion: cachedToolchains.pythonVersion,
    });
    return;
  }

  if (url.pathname === '/api/projects' && method === 'GET') {
    sendJson(res, 200, listProjectsFromDisk());
    return;
  }

  if (url.pathname.startsWith('/api/projects/') && method === 'PUT') {
    try {
      const body = (await readJsonBody(req)) as ProjectBundle;
      if (!body?.project?.id || !Array.isArray(body.files)) {
        sendJson(res, 400, { error: 'Payload de projecto inválido.' });
        return;
      }
      writeProjectToDisk(body);
      sendJson(res, 200, { ok: true });
    } catch (err) {
      sendJson(res, 500, { error: String(err) });
    }
    return;
  }

  if (url.pathname.startsWith('/api/projects/') && method === 'DELETE') {
    const id = safeId(decodeURIComponent(url.pathname.slice('/api/projects/'.length)));
    const folder = path.join(WORKSPACE_ROOT, id);
    if (fs.existsSync(folder)) {
      fs.rmSync(folder, { recursive: true, force: true });
    }
    sendJson(res, 200, { ok: true });
    return;
  }

  if (url.pathname === '/api/fs/open-dir' && method === 'POST') {
    try {
      const body = (await readJsonBody(req)) as { path?: string };
      const targetDir = (body.path ?? '').trim();
      if (!targetDir || !fs.existsSync(targetDir) || !fs.statSync(targetDir).isDirectory()) {
        sendJson(res, 400, { error: 'A pasta indicada não existe ou não é acessível.' });
        return;
      }
      const { files, folders } = collectProjectEntries(targetDir);
      const entries = fs.readdirSync(targetDir);
      const projFile = entries.find((e) => e.endsWith('.mukproj'));
      const folderName = path.basename(targetDir);
      let project: Record<string, unknown>;
      if (projFile) {
        project = JSON.parse(fs.readFileSync(path.join(targetDir, projFile), 'utf8'));
      } else {
        project = {
          format: 'mukproj',
          version: '1.0',
          id: `disk-${safeId(folderName.toLowerCase())}`,
          name: folderName,
          description: `Pasta aberta de ${targetDir}`,
          programmingLanguage: 'python',
          nationalLanguageId: 'kimbundu',
          variantId: 'kimbundu-luanda',
          entryFile: files[0]?.path ?? '',
          folders: [],
          rootPath: targetDir,
          dependencies: [],
          settings: { fontSize: 14, tabSize: 2, autoFormatOnSave: false, showInlineHints: true },
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
      }
      project.rootPath = targetDir;
      const merged = Array.from(
        new Set([...(Array.isArray(project.folders) ? (project.folders as string[]) : []), ...folders])
      ).sort();
      project.folders = merged;
      sendJson(res, 200, { project, files, rootPath: targetDir, storageMode: 'disk' });
    } catch (err) {
      sendJson(res, 500, { error: String(err) });
    }
    return;
  }

  if (url.pathname === '/api/fs/save-file' && method === 'POST') {
    try {
      const body = (await readJsonBody(req)) as { rootPath?: string; relPath?: string; content?: string };
      if (!body.rootPath || !body.relPath) {
        sendJson(res, 400, { error: 'Parâmetros em falta.' });
        return;
      }
      const rel = safeRelPath(body.relPath);
      const dest = path.join(body.rootPath, rel);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, body.content ?? '', 'utf8');
      sendJson(res, 200, { ok: true });
    } catch (err) {
      sendJson(res, 500, { error: String(err) });
    }
    return;
  }

  if (url.pathname === '/api/fs/mkdir' && method === 'POST') {
    try {
      const body = (await readJsonBody(req)) as { rootPath?: string; relPath?: string };
      if (!body.rootPath || !body.relPath) {
        sendJson(res, 400, { error: 'Parâmetros em falta.' });
        return;
      }
      const dest = path.join(body.rootPath, safeRelPath(body.relPath));
      fs.mkdirSync(dest, { recursive: true });
      sendJson(res, 200, { ok: true });
    } catch (err) {
      sendJson(res, 500, { error: String(err) });
    }
    return;
  }

  if (url.pathname === '/api/fs/rename' && method === 'POST') {
    try {
      const body = (await readJsonBody(req)) as { rootPath?: string; oldRel?: string; newRel?: string };
      if (!body.rootPath || !body.oldRel || !body.newRel) {
        sendJson(res, 400, { error: 'Parâmetros em falta.' });
        return;
      }
      const oldP = path.join(body.rootPath, safeRelPath(body.oldRel));
      const newP = path.join(body.rootPath, safeRelPath(body.newRel));
      fs.mkdirSync(path.dirname(newP), { recursive: true });
      fs.renameSync(oldP, newP);
      sendJson(res, 200, { ok: true });
    } catch (err) {
      sendJson(res, 500, { error: String(err) });
    }
    return;
  }

  if (url.pathname === '/api/fs/delete' && method === 'POST') {
    try {
      const body = (await readJsonBody(req)) as { rootPath?: string; relPath?: string };
      if (!body.rootPath || !body.relPath) {
        sendJson(res, 400, { error: 'Parâmetros em falta.' });
        return;
      }
      const target = path.join(body.rootPath, safeRelPath(body.relPath));
      if (fs.existsSync(target)) {
        fs.rmSync(target, { recursive: true, force: true });
      }
      sendJson(res, 200, { ok: true });
    } catch (err) {
      sendJson(res, 500, { error: String(err) });
    }
    return;
  }

  if (url.pathname === '/api/export-save' && method === 'POST') {
    try {
      const body = (await readJsonBody(req)) as { fileName?: string; code?: string };
      const fileName = safeFileName(body.fileName ?? 'exportado.txt');
      const targetPath = path.join(EXPORTS_ROOT, fileName);
      fs.writeFileSync(targetPath, body.code ?? '', 'utf8');
      sendJson(res, 200, { ok: true, savedPath: targetPath });
    } catch (err) {
      sendJson(res, 500, { error: String(err) });
    }
    return;
  }

  if (url.pathname === '/api/toolchain/verify-csharp' && method === 'POST') {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kisoneku-cs-'));
    try {
      const body = (await readJsonBody(req)) as { code?: string };
      const csproj = `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>disable</ImplicitUsings>
    <Nullable>enable</Nullable>
  </PropertyGroup>
</Project>`;
      fs.writeFileSync(path.join(tmpDir, 'Verify.csproj'), csproj, 'utf8');
      fs.writeFileSync(path.join(tmpDir, 'Program.cs'), body.code ?? '', 'utf8');
      const { stdout, stderr } = await execFileAsync('dotnet', ['build', '--nologo', '-v', 'q'], {
        cwd: tmpDir,
        timeout: 25000,
      });
      sendJson(res, 200, {
        ok: true,
        message: `Compilação C# concluída com sucesso (.NET SDK).\n${stdout || stderr}`.trim(),
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      sendJson(res, 200, { ok: false, message: `Erro na compilação C#: ${msg}` });
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
    return;
  }

  // Serve built IDE frontend if available
  if (fs.existsSync(IDE_DIST)) {
    const reqPath = url.pathname === '/' ? 'index.html' : url.pathname.replace(/^\/+/, '');
    let filePath = path.join(IDE_DIST, reqPath);
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(IDE_DIST, 'index.html');
    }
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
    return;
  }

  sendJson(res, 404, { error: 'Frontend ainda não compilado. Execute npm run build.' });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Kisonéku Desktop Server activo em http://127.0.0.1:${PORT}`);
  console.log(`Workspaces em disco: ${WORKSPACE_ROOT}`);
});
