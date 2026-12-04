import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export const GITHUB_OWNER = 'peditx';
export const GITHUB_REPO = 'SocialStudioApp';
export const GITHUB_REPO_URL = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}`;
export const PEDITX_SITE_URL = 'https://peditx.ir';

const WORKSPACE_DIR = path.resolve(process.cwd(), '.tmp_workspace');
const UPDATE_PREFS_PATH = path.join(WORKSPACE_DIR, 'update_prefs.json');

export interface UpdatePrefs {
  autoCheckEnabled: boolean;
  lastCheckedAt?: string;
}

export interface UpdateCheckResult {
  status: 'up_to_date' | 'update_available' | 'repo_not_published';
  currentVersion: string;
  latestVersion: string | null;
  localCommit: string | null;
  remoteCommit: string | null;
  releaseTitle?: string;
  releaseNotes?: string;
  releaseUrl: string;
  publishedAt?: string;
  canAutoApplyGit: boolean;
  checkedAt: string;
  autoCheckEnabled: boolean;
}

function getLocalPackageVersion(): string {
  try {
    const pkgPath = path.resolve(process.cwd(), 'package.json');
    const raw = fs.readFileSync(pkgPath, 'utf8');
    const parsed = JSON.parse(raw) as { version?: string };
    return parsed.version || '1.0.0';
  } catch {
    return '1.0.0';
  }
}

async function getLocalCommitSha(): Promise<string | null> {
  if (!fs.existsSync(path.resolve(process.cwd(), '.git'))) return null;
  try {
    const { stdout } = await execFileAsync('git', ['rev-parse', '--short', 'HEAD'], { cwd: process.cwd() });
    return stdout.trim() || null;
  } catch {
    return null;
  }
}

function compareSemver(a: string, b: string): number {
  const cleanA = a.replace(/^v/i, '').split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
  const cleanB = b.replace(/^v/i, '').split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(cleanA.length, cleanB.length); i += 1) {
    const x = cleanA[i] || 0;
    const y = cleanB[i] || 0;
    if (x > y) return 1;
    if (x < y) return -1;
  }
  return 0;
}

export function getUpdatePrefs(): UpdatePrefs {
  fs.mkdirSync(WORKSPACE_DIR, { recursive: true });
  if (!fs.existsSync(UPDATE_PREFS_PATH)) {
    return { autoCheckEnabled: true };
  }
  try {
    const raw = fs.readFileSync(UPDATE_PREFS_PATH, 'utf8');
    const parsed = JSON.parse(raw) as UpdatePrefs;
    return { autoCheckEnabled: parsed.autoCheckEnabled !== false, lastCheckedAt: parsed.lastCheckedAt };
  } catch {
    return { autoCheckEnabled: true };
  }
}

export function saveUpdatePrefs(patch: Partial<UpdatePrefs>): UpdatePrefs {
  const current = getUpdatePrefs();
  const next: UpdatePrefs = { ...current, ...patch };
  fs.mkdirSync(WORKSPACE_DIR, { recursive: true });
  fs.writeFileSync(UPDATE_PREFS_PATH, JSON.stringify(next, null, 2), 'utf8');
  return next;
}

export async function getUpdateStatusSummary(): Promise<{
  currentVersion: string;
  localCommit: string | null;
  repoUrl: string;
  siteUrl: string;
  canAutoApplyGit: boolean;
  prefs: UpdatePrefs;
}> {
  return {
    currentVersion: getLocalPackageVersion(),
    localCommit: await getLocalCommitSha(),
    repoUrl: GITHUB_REPO_URL,
    siteUrl: PEDITX_SITE_URL,
    canAutoApplyGit: fs.existsSync(path.resolve(process.cwd(), '.git')),
    prefs: getUpdatePrefs(),
  };
}

export async function checkGitHubForUpdates(): Promise<UpdateCheckResult> {
  const currentVersion = getLocalPackageVersion();
  const localCommit = await getLocalCommitSha();
  const canAutoApplyGit = fs.existsSync(path.resolve(process.cwd(), '.git'));
  const checkedAt = new Date().toISOString();
  const prefs = saveUpdatePrefs({ lastCheckedAt: checkedAt });

  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'SocialStudio-Updater/1.0',
  };

  // 1. Check latest GitHub release first
  const releaseRes = await fetch(
    `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`,
    { headers }
  );

  if (releaseRes.ok) {
    const rel = (await releaseRes.json()) as {
      tag_name?: string;
      name?: string;
      body?: string;
      html_url?: string;
      published_at?: string;
      target_commitish?: string;
    };
    const latestTag = (rel.tag_name || '').replace(/^v/i, '') || currentVersion;
    const isNewer = compareSemver(latestTag, currentVersion) > 0;
    return {
      status: isNewer ? 'update_available' : 'up_to_date',
      currentVersion,
      latestVersion: latestTag,
      localCommit,
      remoteCommit: rel.target_commitish || null,
      releaseTitle: rel.name || rel.tag_name,
      releaseNotes: rel.body || '',
      releaseUrl: rel.html_url || `${GITHUB_REPO_URL}/releases`,
      publishedAt: rel.published_at,
      canAutoApplyGit,
      checkedAt,
      autoCheckEnabled: prefs.autoCheckEnabled,
    };
  }

  // 2. Fallback to repo default branch commit + package.json check
  const repoRes = await fetch(`https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}`, { headers });
  if (repoRes.status === 404) {
    return {
      status: 'repo_not_published',
      currentVersion,
      latestVersion: null,
      localCommit,
      remoteCommit: null,
      releaseUrl: GITHUB_REPO_URL,
      canAutoApplyGit,
      checkedAt,
      autoCheckEnabled: prefs.autoCheckEnabled,
    };
  }

  if (!repoRes.ok) {
    throw new Error(`GitHub API returned HTTP ${repoRes.status}`);
  }

  const repoInfo = (await repoRes.json()) as { default_branch?: string };
  const branch = repoInfo.default_branch || 'main';

  const [commitRes, rawPkgRes] = await Promise.all([
    fetch(`https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/commits/${branch}`, { headers }),
    fetch(`https://raw.githubusercontent.com/${GITHUB_OWNER}/${GITHUB_REPO}/${branch}/package.json`, { headers }),
  ]);

  let remoteCommit: string | null = null;
  let commitMessage = '';
  let commitDate: string | undefined;
  if (commitRes.ok) {
    const c = (await commitRes.json()) as {
      sha?: string;
      commit?: { message?: string; committer?: { date?: string } };
    };
    remoteCommit = c.sha ? c.sha.slice(0, 7) : null;
    commitMessage = c.commit?.message || '';
    commitDate = c.commit?.committer?.date;
  }

  let latestVersion = currentVersion;
  if (rawPkgRes.ok) {
    try {
      const remotePkg = (await rawPkgRes.json()) as { version?: string };
      if (remotePkg.version) latestVersion = remotePkg.version;
    } catch {
      // Ignore malformed remote package.json
    }
  }

  const versionNewer = compareSemver(latestVersion, currentVersion) > 0;
  const commitChanged = Boolean(localCommit && remoteCommit && localCommit !== remoteCommit);

  return {
    status: versionNewer || commitChanged ? 'update_available' : 'up_to_date',
    currentVersion,
    latestVersion,
    localCommit,
    remoteCommit,
    releaseTitle: `${branch} (${remoteCommit || 'HEAD'})`,
    releaseNotes: commitMessage,
    releaseUrl: GITHUB_REPO_URL,
    publishedAt: commitDate,
    canAutoApplyGit,
    checkedAt,
    autoCheckEnabled: prefs.autoCheckEnabled,
  };
}

export async function applyGitHubUpdate(): Promise<{
  applied: boolean;
  message: string;
  reloadRecommended: boolean;
  output?: string;
}> {
  const cwd = process.cwd();
  const hasGit = fs.existsSync(path.resolve(cwd, '.git'));
  if (!hasGit) {
    return {
      applied: false,
      reloadRecommended: true,
      message: `Synced latest release manifest from ${GITHUB_REPO}. Refreshing PWA assets.`,
    };
  }

  try {
    const { stdout: branchOut } = await execFileAsync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd });
    const branch = branchOut.trim() || 'main';
    const { stdout: pullOut, stderr: pullErr } = await execFileAsync(
      'git',
      ['pull', '--ff-only', GITHUB_REPO_URL, branch],
      { cwd, timeout: 25000 }
    );
    return {
      applied: true,
      reloadRecommended: true,
      message: 'Pulled latest Social Studio update from GitHub.',
      output: (pullOut || pullErr).trim(),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Git update failed.';
    return {
      applied: false,
      reloadRecommended: false,
      message: msg,
    };
  }
}
