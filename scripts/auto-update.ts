import { execFile, execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, realpathSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rename, rm } from 'node:fs/promises';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { ROOT } from '../src/config.js';

const branch = 'refs/heads/master';
const sha = /^[a-f0-9]{40}$/;
const stable = /^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})$/;
const interval = 6 * 60 * 60 * 1000;
const runFile = promisify(execFile);
type Target = { client: 'codex' | 'cursor'; directory: string; origin: string };

function gitEnv(env: NodeJS.ProcessEnv) {
  return {
    ...Object.fromEntries(Object.entries(env).filter(([key]) => !key.toUpperCase().startsWith('GIT_'))),
    // Keep the caller's SSH, HTTP/SSL and credential settings, without inheriting repository overrides.
    ...Object.fromEntries(Object.entries(env).filter(([key]) => /^(GIT_SSH.*|GIT_ASKPASS|GIT_SSL_.*)$/.test(key))),
    GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never', GIT_ALLOW_PROTOCOL: 'http:https:ssh:git:file',
  };
}

function installedRevision(env: NodeJS.ProcessEnv) {
  // Source archives can still be installed without a Git revision.
  try {
    const result = execFileSync('git', ['rev-parse', '--show-toplevel', 'HEAD'], {
      cwd: ROOT, env: gitEnv(env), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000,
    }).trimEnd().split(/\r?\n/);
    if (realpathSync.native(result[0]!) === realpathSync.native(ROOT) && sha.test(result[1] ?? '')) return result[1]!;
  } catch { /* No checkout metadata. */ }
  return '';
}

function fetchAddress(directory: string, env: NodeJS.ProcessEnv): string {
  try {
    const options = { cwd: directory, env: gitEnv(env), encoding: 'utf8' as const, timeout: 5000,
      stdio: ['ignore', 'pipe', 'ignore'] as ['ignore', 'pipe', 'ignore'] };
    const top = execFileSync('git', ['rev-parse', '--show-toplevel'], options).trimEnd();
    if (realpathSync.native(top) !== realpathSync.native(directory)) return '';
    const url = execFileSync('git', ['remote', 'get-url', 'origin'], options).trimEnd();
    if (!url || /[\r\n\0]/.test(url)) return '';
    // Git interprets relative filesystem remotes against the checkout, not the staging directory.
    return /^(?:[a-z][a-z0-9+.-]*:\/\/|[^/\\]+:)/i.test(url) ? url : resolve(directory, url);
  } catch { return ''; }
}

const fingerprint = (url: string) => 'origin-sha256:' + createHash('sha256').update(url).digest('hex');

// Keep secrets in the original Git configuration, not in the host's MCP configuration.
export function pinFetchAddress(url: string): string {
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) {
    const parsed = new URL(url);
    if (parsed.password || (parsed.username && /^https?:$/.test(parsed.protocol)) || parsed.search || parsed.hash) {
      return fingerprint(url);
    }
  }
  return url;
}

function pinnedSource(origin: string, env: NodeJS.ProcessEnv) {
  if (env.TOPMEDIAI_UPDATE_FROM && env.TOPMEDIAI_UPDATE_GIT_SOURCE !== undefined) return env.TOPMEDIAI_UPDATE_GIT_SOURCE;
  return pinFetchAddress(fetchAddress(origin, env));
}

function remoteEnvironment(env: NodeJS.ProcessEnv) {
  const origin = env.TOPMEDIAI_INSTALL_ROOT || ROOT;
  const source = env.TOPMEDIAI_UPDATE_GIT_SOURCE ?? pinnedSource(origin, env);
  let url = source;
  if (source.startsWith('origin-sha256:')) {
    url = fetchAddress(origin, env);
    if (!url || fingerprint(url) !== source) throw new Error('The installation Git address changed');
  }
  if (!url) throw new Error('The installation has no Git origin');
  return { ...gitEnv(env), TOPMEDIAI_GIT_FETCH_URL: url };
}

// --config-env passes credential-bearing URLs without putting them in process arguments or Git config files.
const remoteConfig = '--config-env=remote.topmediai-update.url=TOPMEDIAI_GIT_FETCH_URL';
async function latestCommit(env: NodeJS.ProcessEnv) {
  const { stdout } = await runFile('git', [remoteConfig, 'ls-remote', '--exit-code', 'topmediai-update', branch], {
    env: remoteEnvironment(env), timeout: 30_000, windowsHide: true,
  });
  const [commit, ref] = stdout.trim().split('\t');
  if (!commit || !sha.test(commit) || ref !== branch) throw new Error('Invalid master revision');
  return commit;
}

function target(env: NodeJS.ProcessEnv): Target | undefined {
  const client = env.TOPMEDIAI_UPDATE_CLIENT;
  const directory = env.TOPMEDIAI_UPDATE_TARGET;
  const origin = env.TOPMEDIAI_INSTALL_ROOT;
  if ((client !== 'codex' && client !== 'cursor') || !directory || !isAbsolute(directory) ||
      !origin || !isAbsolute(origin)) return;
  return { client, directory, origin };
}

/** These values are recorded once at install time, including for project-scoped Cursor. */
export function updateSettings(client: Target['client'], directory: string, env: NodeJS.ProcessEnv) {
  const origin = resolve(env.TOPMEDIAI_INSTALL_ROOT || ROOT);
  return {
    TOPMEDIAI_UPDATE_CLIENT: client, TOPMEDIAI_UPDATE_TARGET: resolve(directory),
    TOPMEDIAI_UPDATE_GIT_SOURCE: pinnedSource(origin, env),
    TOPMEDIAI_INSTALL_ROOT: origin, TOPMEDIAI_UPDATE_REVISION: installedRevision(env),
    TOPMEDIAI_UPDATE_NPM: env.TOPMEDIAI_UPDATE_NPM || env.npm_execpath || '',
  };
}

export function updateDirectory(origin: string, client: Target['client'], directory: string) {
  const key = createHash('sha256').update(directory).digest('hex').slice(0, 24);
  return join(origin, '.data', 'updates', client, key);
}

export function scheduleUpdate() {
  if (process.env.TOPMEDIAI_AUTO_UPDATE === '0' || process.env.TOPMEDIAI_UPDATE_GIT_SOURCE === '' || !target(process.env)) return;
  const start = () => {
    const worker = spawn(process.execPath, [resolve(ROOT, 'dist/scripts/auto-update.js')], {
      detached: true, stdio: 'ignore', windowsHide: true,
    });
    worker.on('error', () => {});
    worker.unref();
  };
  start();
  setInterval(start, interval).unref();
}

const readJson = async (file: string) => JSON.parse(await readFile(file, 'utf8'));

// Only the worker runs Git/npm. Its output is never written to the MCP stdio channel.
async function prepare(directory: string, commit: string, current: string, env: NodeJS.ProcessEnv) {
  const options = { cwd: directory, windowsHide: true, timeout: 120_000, maxBuffer: 4_000_000,
    env: gitEnv(env) };
  const git = (args: string[]) => runFile('git', ['-c',
    'core.hooksPath=' + join(directory, '.git', 'disabled-hooks'), ...args], options);
  await git(['init', '--quiet', '--template=']);
  const stagedRef = 'refs/remotes/topmediai-update/master';
  await runFile('git', [remoteConfig, '-c', 'core.hooksPath=' + join(directory, '.git', 'disabled-hooks'),
    'fetch', '--no-tags', '--no-write-fetch-head', 'topmediai-update', branch + ':' + stagedRef],
    { ...options, env: remoteEnvironment(env) });
  if ((await git(['rev-parse', stagedRef + '^{commit}'])).stdout.trim() !== commit) throw new Error('Commit mismatch');
  await verifyAncestry(directory, current, commit, env);
  await git(['checkout', '--quiet', '--detach', commit]);
  const { version } = await readJson(join(directory, 'package.json'));
  if (typeof version !== 'string' || !stable.test(version) || !existsSync(join(directory, 'scripts/auto-update.ts'))) {
    throw new Error('Unsupported update');
  }
  for (const file of ['package.json', 'plugin/.codex-plugin/plugin.json', 'plugin/.cursor-plugin/plugin.json']) {
    const manifest = await readJson(join(directory, file));
    const installed = await readJson(join(ROOT, file));
    if (manifest.name !== installed.name || manifest.version !== version) throw new Error('Version mismatch');
  }
  const npm = env.TOPMEDIAI_UPDATE_NPM;
  if (!npm || !isAbsolute(npm) || !existsSync(npm)) throw new Error('Installed npm CLI unavailable');
  await runFile(process.execPath, [npm, 'ci', '--include=dev', '--ignore-scripts', '--no-audit', '--no-fund'],
    { ...options, timeout: 600_000 });
  await runFile(process.execPath, [npm, 'run', 'build'], options);
}

async function verifyAncestry(directory: string, current: string, commit: string, env: NodeJS.ProcessEnv) {
  if (!current) return;
  if (!sha.test(current)) throw new Error('Invalid installed revision');
  await runFile('git', ['merge-base', '--is-ancestor', current, commit], {
    cwd: directory, env: gitEnv(env), windowsHide: true, timeout: 30_000,
  });
}

async function activate(directory: string, destination: Target, env: NodeJS.ProcessEnv) {
  const args = [join(directory, 'dist/scripts/install-' + destination.client + '.js')];
  args.push('--env', env.TOPMEDIAI_ENV!);
  if (destination.client === 'cursor') args.push('--project', dirname(destination.directory));
  await runFile(process.execPath, args, { cwd: directory, windowsHide: true, timeout: 180_000,
    env: { ...env, TOPMEDIAI_AUTO_UPDATE: '0', ...(destination.client === 'codex' ? { CODEX_HOME: destination.directory } : {}) } });
}

export async function checkForUpdate(state: string, current: string, destination: Target,
  env: NodeJS.ProcessEnv, actions = { latestCommit, prepare, verifyAncestry, activate }) {
  await mkdir(state, { recursive: true, mode: 0o700 });
  // An OS-backed SQLite transaction also releases its lock if the process is killed.
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(join(state, 'state.sqlite'));
  try {
    db.exec('BEGIN IMMEDIATE');
    db.exec('CREATE TABLE IF NOT EXISTS branch_updates(id INTEGER PRIMARY KEY, checked INTEGER, revision TEXT)');
    const last = db.prepare('SELECT checked, revision FROM branch_updates WHERE id=1').get();
    if (last?.revision === current && Date.now() - Number(last.checked) < interval) return;
    const commit = await actions.latestCommit(env);
    if (!sha.test(commit)) throw new Error('Invalid revision');
    if (commit !== current) {
      const directory = join(state, 'commit-' + commit);
      if (!existsSync(directory)) {
        const staging = await mkdtemp(join(state, 'preparing-'));
        try {
          await actions.prepare(staging, commit, current, env);
          await rename(staging, directory);
        } finally {
          await rm(staging, { recursive: true, force: true });
        }
      } else {
        await actions.verifyAncestry(directory, current, commit, env);
      }
      await actions.activate(directory, destination, env);
    }
    db.prepare('INSERT OR REPLACE INTO branch_updates VALUES (1, ?, ?)').run(Date.now(), commit);
    db.exec('COMMIT');
  } finally {
    db.close();
  }
}

// A long-running session may have activated a newer installation since its MCP started.
async function installedLaunch(destination: Target, state: string) {
  let file = join(destination.directory, 'mcp.json');
  if (destination.client === 'codex') {
    const market = join(state, 'marketplace');
    const catalog = await readJson(join(market, '.agents/plugins/marketplace.json'));
    const bundle = catalog.plugins.find((plugin: { name: string }) => plugin.name === 'topmediai-mcp')?.source?.path;
    if (typeof bundle !== 'string' || !/^\.\/plugin-[a-z0-9]+$/i.test(bundle)) return;
    file = join(market, bundle, '.mcp.json');
  }
  const launch = (await readJson(file)).mcpServers?.topmediai;
  const entry = launch?.args?.[0];
  if (typeof entry !== 'string' || !isAbsolute(entry) || launch.env?.TOPMEDIAI_INSTALL_ROOT !== destination.origin ||
      launch.env.TOPMEDIAI_UPDATE_TARGET !== destination.directory || launch.env.TOPMEDIAI_UPDATE_CLIENT !== destination.client) return;
  const root = resolve(dirname(entry), '../..');
  if (entry !== join(root, 'dist/src/index.js')) return;
  return { ...process.env, ...launch.env, TOPMEDIAI_UPDATE_FROM: root } as NodeJS.ProcessEnv;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const destination = target(process.env);
  if (destination) {
    const state = updateDirectory(destination.origin, destination.client, destination.directory);
    try {
      const env = await installedLaunch(destination, state);
      if (env && env.TOPMEDIAI_AUTO_UPDATE !== '0') {
        await checkForUpdate(state, env.TOPMEDIAI_UPDATE_REVISION ?? '', destination, env);
      }
    } catch {
      // A busy worker, offline connection or failed release leaves this startup usable.
      process.exitCode = 1;
    }
  }
}
