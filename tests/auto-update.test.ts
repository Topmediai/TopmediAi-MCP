import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { checkForUpdate, pinFetchAddress, updateDirectory, updateSettings } from '../scripts/auto-update.js';

for (const client of ['codex', 'cursor'] as const) {
  test(client + ' checks master again on immediate restart without reinstalling an unchanged revision', async t => {
    const root = await mkdtemp(join(tmpdir(), 'topmediai-current-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    const current = 'a'.repeat(40);
    const unused = async () => { throw new Error('unexpected install'); };
    const latestCommit = t.mock.fn(async () => current);
    const actions = { latestCommit, prepare: unused, verifyAncestry: unused, activate: unused };
    const destination = { client, directory: root, origin: root };
    await checkForUpdate(root, current, destination, {}, actions);
    await checkForUpdate(root, current, destination, {}, actions);
    assert.equal(latestCommit.mock.callCount(), 2);
  });

  test(client + ' retries a prepared commit, deduplicates workers and keeps the installation scope', async t => {
    const root = await mkdtemp(join(tmpdir(), 'topmediai-update-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    const destination = { origin: root, directory: join(root, 'my project', '.' + client), client };
    const state = updateDirectory(root, client, destination.directory);
    const commit = 'b'.repeat(40);
    let current = 'a'.repeat(40);
    let fail = true, checks = 0, builds = 0, installs = 0;
    const actions = {
      async latestCommit() { checks++; return commit; },
      async verifyAncestry() {},
      async prepare(dir: string) { builds++; await writeFile(join(dir, 'fixture'), 'complete'); },
      async activate(dir: string, target: typeof destination) {
        assert.deepEqual(target, destination);
        assert.equal(await readFile(join(dir, 'fixture'), 'utf8'), 'complete');
        if (fail) throw new Error('host unavailable');
        current = commit;
        installs++;
      },
    };
    const update = () => checkForUpdate(state, current, destination, {}, actions);
    await assert.rejects(update(), /host unavailable/);
    fail = false;
    await Promise.allSettled([update(), update()]);
    assert.deepEqual({ builds, installs, checks }, { builds: 1, installs: 1, checks: 2 });
    await update();
    assert.deepEqual({ builds, installs, checks }, { builds: 1, installs: 1, checks: 3 });
    assert.ok(!(await readdir(state)).some(name => name.startsWith('preparing-')));
  });
}

test('both installers pin the original Git fetch address and keep it through staged installs', async t => {
  const root = await mkdtemp(join(tmpdir(), 'topmediai-origin-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const git = (args: string[]) => execFileSync('git', args, { cwd: root });
  git(['init', '--quiet']);
  const env = { TOPMEDIAI_INSTALL_ROOT: root };
  assert.equal(updateSettings('codex', root, env).TOPMEDIAI_UPDATE_GIT_SOURCE, '');
  git(['remote', 'add', 'origin', 'http://git.example.com/team/project.git']);
  for (const client of ['codex', 'cursor'] as const) {
    for (const url of ['http://git.example.com/team/project.git', 'https://example.com:8443/Team/MCP.git',
      'git@example.com:Team/MCP.git', 'ssh://example.com:2222/Team/MCP.git']) {
      git(['remote', 'set-url', 'origin', url]);
      const saved = updateSettings(client, root, env);
      assert.equal(saved.TOPMEDIAI_UPDATE_GIT_SOURCE, url);
      git(['remote', 'set-url', 'origin', 'https://different.example.com/repo']);
      assert.equal(updateSettings(client, root, { ...saved, TOPMEDIAI_UPDATE_FROM: root }).TOPMEDIAI_UPDATE_GIT_SOURCE, url);
    }
  }
});

test('credential-bearing fetch addresses are represented by a fingerprint', () => {
  const basic = new URL('https://example.com/repo');
  basic.username = 'fixture';
  basic.password = 'example';
  const signed = new URL('https://example.com/repo');
  signed.searchParams.set('signature', 'fixture');
  for (const url of [basic.href, signed.href]) {
    assert.match(pinFetchAddress(url), /^origin-sha256:[a-f0-9]{64}$/);
  }
});
