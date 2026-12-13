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
      const files: MukCodeFile[] = [];
      for (const entry of entries) {
        if (!entry.endsWith('.muk')) continue;
        const full = path.join(projDir, entry);
        const stat = fs.statSync(full);
        files.push({
          path: entry,
          name: entry,
          content: fs.readFileSync(full, 'utf8'),
          updatedAt: stat.mtime.toISOString(),
        });
      }
      if (files.length > 0) {
        bundles.push({ project: projData, files });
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

  // Clean stale .muk / .mukproj files inside this project folder
  const validFiles = new Set(bundle.files.map((f) => safeFileName(f.name)));
  const projFileName = `${safeFileName(bundle.project.name || bundle.project.id)}.mukproj`;

  for (const existing of fs.readdirSync(folder)) {
    if (existing.endsWith('.mukproj') && existing !== projFileName) {
      fs.unlinkSync(path.join(folder, existing));
    }
    if (existing.endsWith('.muk') && !validFiles.has(existing)) {
      fs.unlinkSync(path.join(folder, existing));
    }
  }

  fs.writeFileSync(path.join(folder, projFileName), JSON.stringify(bundle.project, null, 2), 'utf8');
  for (const file of bundle.files) {
    fs.writeFileSync(path.join(folder, safeFileName(file.name)), file.content, 'utf8');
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
