import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { networkInterfaces, tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../scripts/am.mjs', import.meta.url));

test('LAN links serve only signed pages and follow in-place edits with opening disabled', async t => {
  const root = mkdtempSync(join(tmpdir(), 'am-lan-'));
  const home = join(root, 'home');
  const pages = join(root, 'plan', 'answer-me-with-html');
  mkdirSync(pages, { recursive: true });
  const file = join(pages, 'answer #中文%.html');
  const env = { ...process.env, AM_HOME: home, AM_NO_UPDATE_CHECK: '1' };
  const run = (args, input) => {
    const result = spawnSync(process.execPath, [cli, ...args], { env, input, encoding: 'utf8', timeout: 15000 });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  };
  t.after(() => {
    if (existsSync(join(home, 'lan'))) {
      for (const name of readdirSync(join(home, 'lan'), { recursive: true })) {
        if (name.endsWith('serve.json')) process.kill(JSON.parse(readFileSync(join(home, 'lan', name))).pid);
      }
    }
    rmSync(root, { recursive: true, force: true });
  });
  run(['config', 'set', 'open', 'off']);
  const render = ['render', '-', '-o', file];
  const draft = '---\ntitle: Demo\n---\n## Result\nFirst revision.\n';
  assert.doesNotMatch(run([...render, '--no-open'], draft), /link:/);
  const link = output => {
    const links = output.match(/link: http:\/\/\S+/g);
    assert.equal(links?.length, 1, output);
    return new URL(links[0].slice(6));
  };
  const url = link(run([...render, '--lan'], draft));
  assert.ok(Object.values(networkInterfaces()).flat().some(i => !i.internal && i.address === url.hostname));
  assert.match(url.hostname, /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/);
  assert.equal(decodeURIComponent(url.pathname.split('/').at(-1)), 'answer #中文%.html');
  assert.match(await (await fetch(url)).text(), /First revision/);
  writeFileSync(join(pages, 'other.html'), 'private');
  for (const name of ['/', 'other.html', '../invalid/other.html', '%2e%2e%2fother.html']) {
    assert.equal((await fetch(new URL(name, url))).status, 404);
  }
  const updated = link(run(['patch', file, '--lan', '--panel', 'Result', '--no-open'], '## Result\nSecond revision.\n'));
  assert.equal(updated.href, url.href);
  assert.match(await (await fetch(url)).text(), /Second revision/);
  assert.match(readFileSync(file, 'utf8'), /Second revision/);
  const video = readFileSync(new URL('../references/video.md', import.meta.url), 'utf8')
    .split("<<'AM_EOF'\n")[1].split('\nAM_EOF')[0];
  const player = link(run(['video', '-', '--voice', 'off', '--lan', '--no-open', '-o', join(pages, 'video.html')], video));
  assert.equal(player.origin, url.origin);
  assert.match(await (await fetch(player)).text(), /id="amv-data"/);
  assert.notEqual(player.pathname, url.pathname);
});
