import { invoke } from '@tauri-apps/api/core';
import { isTauriRuntime } from './workspaceStorage';

export const APP_VERSION = '1.0.4';
export const GITHUB_REPO = 'Ghotenks3676/Mukanda';
export const RELEASES_PAGE_URL = `https://github.com/${GITHUB_REPO}/releases`;
const LATEST_RELEASE_API = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;

export interface ReleaseAsset {
  name: string;
  size: number;
  downloadUrl: string;
}

export interface UpdateCheckResult {
  status: 'up-to-date' | 'update-available' | 'error';
  currentVersion: string;
  latestVersion: string | null;
  releaseName: string | null;
  releaseNotes: string;
  publishedAt: string | null;
  htmlUrl: string;
  asset: ReleaseAsset | null;
  allAssets: ReleaseAsset[];
  checkedAt: string;
  errorMessage?: string;
}

export function normalizeVersion(raw: string): string {
  return raw.trim().replace(/^v/i, '');
}

/**
 * Returns >0 if `a` is newer than `b`, <0 if older, 0 if equal.
 */
export function compareVersions(a: string, b: string): number {
  const pa = normalizeVersion(a).split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
  const pb = normalizeVersion(b).split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const na = pa[i] ?? 0;
    const nb = pb[i] ?? 0;
    if (na > nb) return 1;
    if (na < nb) return -1;
  }
  return 0;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

export async function getCurrentAppVersion(): Promise<string> {
  if (isTauriRuntime()) {
    try {
      const v = await invoke<string>('get_app_version');
      if (v) return normalizeVersion(v);
    } catch {
      // fall through
    }
  }
  return APP_VERSION;
}

function detectPlatform(platformHint?: string): 'android' | 'ios' | 'linux' | 'windows' | 'other' {
  const hint = (platformHint ?? '').toLowerCase();
  if (hint === 'android' || hint === 'ios' || hint === 'linux' || hint === 'windows') {
    return hint;
  }
  if (typeof navigator === 'undefined') return 'other';
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return 'android';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  if (/Linux/i.test(ua)) return 'linux';
  if (/Win/i.test(ua)) return 'windows';
  return 'other';
}

export function pickBestAsset(assets: ReleaseAsset[], platformHint?: string): ReleaseAsset | null {
  if (assets.length === 0) return null;
  const platform = detectPlatform(platformHint);

  if (platform === 'android') {
    return (
      assets.find((a) => /arm64.*\.apk$/i.test(a.name)) ??
      assets.find((a) => /universal.*\.apk$/i.test(a.name)) ??
      assets.find((a) => /\.apk$/i.test(a.name)) ??
      null
    );
  }

  if (platform === 'ios') {
    return assets.find((a) => /\.ipa$/i.test(a.name)) ?? null;
  }

  if (platform === 'linux') {
    return (
      assets.find((a) => /\.AppImage$/i.test(a.name)) ??
      assets.find((a) => /\.deb$/i.test(a.name)) ??
      assets.find((a) => /\.rpm$/i.test(a.name)) ??
      null
    );
  }

  return (
    assets.find((a) => /setup\.exe$/i.test(a.name)) ??
    assets.find((a) => /\.exe$/i.test(a.name)) ??
    assets.find((a) => /\.msi$/i.test(a.name)) ??
    assets[0] ??
    null
  );
}

/**
 * Extracts readable highlight bullets from a GitHub Release markdown body.
 */
export function summarizeReleaseNotes(body: string): string {
  if (!body) return 'Melhorias gerais, correcções e actualizações de desempenho.';
  const lines = body
    .replace(/<[^>]+>/g, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.startsWith('- ') || l.startsWith('* '));
  if (lines.length === 0) {
    return 'Consulte a página da release para ver todos os detalhes desta actualização.';
  }
  return lines
    .slice(0, 6)
    .map((l) => l.replace(/^[-*]\s+/, '• ').replace(/\*\*/g, ''))
    .join('\n');
}

export async function checkForUpdates(platformHint?: string): Promise<UpdateCheckResult> {
  const currentVersion = await getCurrentAppVersion();
  const checkedAt = new Date().toISOString();
  try {
    const res = await fetch(LATEST_RELEASE_API, {
      headers: {
        Accept: 'application/vnd.github+json',
      },
      signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) {
      throw new Error(`GitHub respondeu com estado ${res.status}.`);
    }

    const data = (await res.json()) as {
      tag_name?: string;
      name?: string;
      body?: string;
      published_at?: string;
      html_url?: string;
      assets?: { name: string; size: number; browser_download_url: string }[];
    };

    const latestVersion = normalizeVersion(data.tag_name ?? '');
    if (!latestVersion) {
      throw new Error('Não foi possível identificar a versão mais recente.');
    }

    const allAssets: ReleaseAsset[] = (data.assets ?? []).map((a) => ({
      name: a.name,
      size: a.size,
      downloadUrl: a.browser_download_url,
    }));

    const asset = pickBestAsset(allAssets, platformHint);
    const hasUpdate = compareVersions(latestVersion, currentVersion) > 0;

    return {
      status: hasUpdate ? 'update-available' : 'up-to-date',
      currentVersion,
      latestVersion,
      releaseName: data.name ?? `Kisonéku IDE v${latestVersion}`,
      releaseNotes: summarizeReleaseNotes(data.body ?? ''),
      publishedAt: data.published_at ?? null,
      htmlUrl: data.html_url ?? RELEASES_PAGE_URL,
      asset,
      allAssets,
      checkedAt,
    };
  } catch (err) {
    return {
      status: 'error',
      currentVersion,
      latestVersion: null,
      releaseName: null,
      releaseNotes: '',
      publishedAt: null,
      htmlUrl: RELEASES_PAGE_URL,
      asset: null,
      allAssets: [],
      checkedAt,
      errorMessage:
        err instanceof Error
          ? err.message
          : 'Sem ligação à internet ou não foi possível contactar o GitHub.',
    };
  }
}

export async function openExternalUrl(url: string): Promise<void> {
  if (isTauriRuntime()) {
    try {
      await invoke('open_external_url', { url });
      return;
    } catch {
      // fallback below
    }
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

export async function downloadAndInstallUpdate(
  asset: ReleaseAsset,
  opts?: { silent?: boolean; platformHint?: string }
): Promise<{ mode: 'installed' | 'downloaded'; message: string }> {
  const isWindowsTauri = isTauriRuntime() && detectPlatform(opts?.platformHint) === 'windows';

  if (isWindowsTauri) {
    const savedPath = await invoke<string>('download_and_launch_update', {
      url: asset.downloadUrl,
      fileName: asset.name,
      silent: Boolean(opts?.silent),
    });
    return {
      mode: 'installed',
      message: opts?.silent
        ? `Actualização iniciada em segundo plano (${asset.name}). A IDE será actualizada em instantes.`
        : `Instalador descarregado e aberto: ${savedPath}`,
    };
  }

  // Android / Web fallback: trigger direct download of the exact release installer
  const a = document.createElement('a');
  a.href = asset.downloadUrl;
  a.download = asset.name;
  a.rel = 'noopener noreferrer';
  a.target = '_blank';
  document.body.appendChild(a);
  a.click();
  a.remove();

  return {
    mode: 'downloaded',
    message: `Transferência iniciada: ${asset.name}. Toque no ficheiro descarregado para concluir a actualização.`,
  };
}
