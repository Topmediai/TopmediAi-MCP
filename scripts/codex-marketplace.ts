import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { copyFile, mkdir, mkdtemp, readFile, realpath, rename, unlink, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { ROOT } from '../src/config.js';
import { TopMediaiError } from '../src/types.js';

const name = 'topmediai-local';
function cli(args: string[]) {
  return JSON.parse(execFileSync('codex', ['plugin', ...args, '--json'], {
    encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], timeout: 30_000,
  }));
}

async function replace(path: string, text: string) {
  const temp = path + '.' + randomUUID();
  await writeFile(temp, text, { flag: 'wx' });
  await rename(temp, path);
}

/** Keep one registered source path while switching to a new, complete plugin directory. */
export async function installCodexBundle(market: string, origin: string) {
  const catalog = join(market, '.agents/plugins/marketplace.json');
  const source = JSON.parse(await readFile(join(ROOT, '.agents/plugins/marketplace.json'), 'utf8'));
  const version = JSON.parse(await readFile(join(ROOT, 'plugin/.codex-plugin/plugin.json'), 'utf8')).version;
  const prior = cli(['marketplace', 'list']).marketplaces.find((item: { name: string }) => item.name === name);
  await mkdir(dirname(catalog), { recursive: true });
  const registered = prior?.marketplaceSource?.sourceType === 'local' ? await realpath(prior.root) : undefined;
  const migrate = prior && registered !== await realpath(market);
  if (migrate && registered !== await realpath(origin)) throw new Error('Marketplace is managed by another installation');
  if (process.env.TOPMEDIAI_UPDATE_FROM) {
    const plugin = cli(['list']).installed.find((entry: { pluginId: string }) => entry.pluginId === 'topmediai-mcp@' + name);
    if (!prior || migrate || !plugin?.enabled || !plugin.source?.path) throw new Error('Installation changed');
    const launch = JSON.parse(await readFile(join(plugin.source.path, '.mcp.json'), 'utf8')).mcpServers.topmediai;
    if (launch.args[0] !== resolve(process.env.TOPMEDIAI_UPDATE_FROM, 'dist/src/index.js')) throw new Error('Installation changed');
  }
  const previous = await readFile(catalog, 'utf8').catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return null;
  });
  const bundle = await mkdtemp(join(market, 'plugin-'));
  const adSkills: string[] = JSON.parse(await readFile(join(ROOT, 'scripts/ad-skill-files.json'), 'utf8'));
  const files = ['.codex-plugin/plugin.json', '.mcp.json', 'assets/topmediai-icon.png', 'skills/topmediai-mcp/SKILL.md'];
  for (const skill of adSkills) {
    if (skill.split('/').some(part => !/^[a-z0-9_-][a-z0-9_.-]*$/i.test(part))) throw new Error('Invalid skill path');
    files.push('skills/' + skill);
  }
  for (const file of files) {
    await mkdir(dirname(join(bundle, file)), { recursive: true });
    await copyFile(join(ROOT, 'plugin', file), join(bundle, file));
  }
  source.plugins[0].source.path = './' + relative(market, bundle).split(sep).join('/');
  let removed = false, added = false;
  try {
    await replace(catalog, JSON.stringify(source));
    if (migrate) { cli(['marketplace', 'remove', name]); removed = true; }
    if (!prior || migrate) { cli(['marketplace', 'add', market]); added = true; }
    const installed = cli(['add', 'topmediai-mcp@' + name]);
    if (installed.version !== version) throw new Error('Codex installed an unexpected release');
    const cached = await readFile(resolve(installed.installedPath, '.mcp.json'), 'utf8');
    if (cached !== await readFile(join(bundle, '.mcp.json'), 'utf8')) throw new Error('Codex retained an old MCP entry');
  } catch (error) {
    if (previous !== null) await replace(catalog, previous);
    else await unlink(catalog).catch(() => {});
    if (added) cli(['marketplace', 'remove', name]);
    if (removed) cli(['marketplace', 'add', registered!]);
    if (previous !== null || removed) cli(['add', 'topmediai-mcp@' + name]);
    throw new TopMediaiError('INSTALL_FAILED', 'Codex could not activate the updated plugin. Verify the installed Codex CLI and reconnect TopMediai.');
  }
}
