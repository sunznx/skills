import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const cli = fileURLToPath(new URL('../scripts/am.mjs', import.meta.url));

function fixture(platform = process.platform) {
  const root = mkdtempSync(path.join(tmpdir(), 'am-open-'));
  const bin = path.join(root, 'bin');
  mkdirSync(bin);
  const marker = path.join(root, 'opened.json');
  const env = { ...process.env, AM_HOME: path.join(root, 'home'), AM_NO_UPDATE_CHECK: '1', AM_TEST_OPEN_LOG: marker, PATH: `${bin}${path.delimiter}${process.env.PATH}` };
  delete env.CI;
  delete env.AM_NO_OPEN;
  const opener = path.join(bin, platform === 'darwin' ? 'open' : 'xdg-open');
  writeFileSync(opener, `#!${process.execPath}\nconst fs = require('node:fs');\nsetTimeout(() => { fs.writeFileSync(process.env.AM_TEST_OPEN_LOG, JSON.stringify(process.argv.slice(2))); process.exit(Number(process.env.AM_TEST_OPEN_EXIT || 0)); }, 200);\n`, { mode: 0o755 });
  const draft = path.join(root, 'draft.md');
  const html = path.join(root, 'answer #中文%.html');
  writeFileSync(draft, '---\ntitle: Opening check\n---\n## Result\nA page is ready.\n');
  function run(args) {
    const platformArgs = platform === process.platform ? [] : [
      '--import', `data:text/javascript,Object.defineProperty(process,"platform",{value:"${platform}"})`,
    ];
    return spawnSync(process.execPath, [...platformArgs, cli, ...args], { env, encoding: 'utf8', timeout: 20000 });
  }
  assert.equal(run(['config', 'set', 'open', 'on']).status, 0);
  return { root, bin, marker, env, html, run, render: (args = []) => run(['render', draft, '-o', html, ...args]) };
}

function omarchyFixture({ legacy = false, sessionExit = 0, launcherExit = 0 } = {}) {
  const f = fixture('linux');
  f.env.HOME = path.join(f.root, 'user');
  f.env.PATH = f.bin;
  for (const key of ['WAYLAND_DISPLAY', 'DISPLAY', 'HYPRLAND_INSTANCE_SIGNATURE', 'XDG_RUNTIME_DIR', 'DBUS_SESSION_BUS_ADDRESS', 'LD_PRELOAD']) {
    delete f.env[key];
  }
  f.env.AM_TEST_RUNTIME = path.join(f.root, 'runtime');
  f.env.AM_TEST_SESSION_LOG = path.join(f.root, 'session.json');
  f.env.AM_TEST_OMARCHY_LOG = path.join(f.root, 'omarchy.json');
  const launcherDir = legacy ? path.join(f.env.HOME, '.local/share/omarchy/bin') : f.bin;
  mkdirSync(launcherDir, { recursive: true });
  writeFileSync(path.join(f.bin, 'systemctl'), `#!${process.execPath}
const fs = require('node:fs');
fs.writeFileSync(process.env.AM_TEST_SESSION_LOG, JSON.stringify(process.argv.slice(2)));
console.log('WAYLAND_DISPLAY=wayland-2');
console.log('HYPRLAND_INSTANCE_SIGNATURE=active-session');
console.log('XDG_RUNTIME_DIR=' + process.env.AM_TEST_RUNTIME);
console.log('DBUS_SESSION_BUS_ADDRESS=unix:path=' + process.env.AM_TEST_RUNTIME + '/bus');
console.log('UNRELATED_VARIABLE=must-not-be-imported');
process.exit(${sessionExit});
`, { mode: 0o755 });
  writeFileSync(path.join(launcherDir, 'omarchy-launch-browser'), `#!${process.execPath}
const fs = require('node:fs');
const { WAYLAND_DISPLAY, HYPRLAND_INSTANCE_SIGNATURE, XDG_RUNTIME_DIR, DBUS_SESSION_BUS_ADDRESS, UNRELATED_VARIABLE, PATH } = process.env;
fs.writeFileSync(process.env.AM_TEST_OMARCHY_LOG, JSON.stringify({
  args: process.argv.slice(2), WAYLAND_DISPLAY, HYPRLAND_INSTANCE_SIGNATURE, XDG_RUNTIME_DIR, DBUS_SESSION_BUS_ADDRESS, UNRELATED_VARIABLE, PATH,
}));
process.exit(${launcherExit});
`, { mode: 0o755 });
  delete f.env.UNRELATED_VARIABLE;
  return f;
}

test('Omarchy opens the rendered file in the existing session even from a non-desktop shell', { skip: process.platform === 'win32' }, () => {
  const f = omarchyFixture({ legacy: true });
  try {
    const result = f.render();
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(readFileSync(f.env.AM_TEST_SESSION_LOG, 'utf8')), ['--user', 'show-environment']);
    const launch = JSON.parse(readFileSync(f.env.AM_TEST_OMARCHY_LOG, 'utf8'));
    assert.deepEqual(launch.args, [pathToFileURL(f.html).href]);
    assert.equal(launch.WAYLAND_DISPLAY, 'wayland-2');
    assert.equal(launch.HYPRLAND_INSTANCE_SIGNATURE, 'active-session');
    assert.equal(launch.XDG_RUNTIME_DIR, f.env.AM_TEST_RUNTIME);
    assert.equal(launch.DBUS_SESSION_BUS_ADDRESS, `unix:path=${f.env.AM_TEST_RUNTIME}/bus`);
    assert.equal(launch.UNRELATED_VARIABLE, undefined);
    assert.ok(launch.PATH.split(path.delimiter).includes(path.join(f.env.HOME, '.local/share/omarchy/bin')));
    assert.ok(!existsSync(f.marker), 'the default Linux opener should not run after successful Omarchy launch');
  } finally { rmSync(f.root, { recursive: true, force: true }); }
});

test('Omarchy keeps an inherited desktop session and honors --no-open', { skip: process.platform === 'win32' }, () => {
  const f = omarchyFixture();
  try {
    f.env.WAYLAND_DISPLAY = 'wayland-4';
    f.env.HYPRLAND_INSTANCE_SIGNATURE = 'inherited-session';
    f.env.XDG_RUNTIME_DIR = f.env.AM_TEST_RUNTIME;
    assert.equal(f.render(['--no-open']).status, 0);
    assert.ok(!existsSync(f.env.AM_TEST_OMARCHY_LOG));
    assert.ok(!existsSync(f.env.AM_TEST_SESSION_LOG));
    const result = f.render(['--open']);
    assert.equal(result.status, 0, result.stderr);
    assert.ok(!existsSync(f.env.AM_TEST_SESSION_LOG));
    const launch = JSON.parse(readFileSync(f.env.AM_TEST_OMARCHY_LOG, 'utf8'));
    assert.equal(launch.WAYLAND_DISPLAY, 'wayland-4');
    assert.equal(launch.HYPRLAND_INSTANCE_SIGNATURE, 'inherited-session');
  } finally { rmSync(f.root, { recursive: true, force: true }); }
});

test('a failed Omarchy launcher falls back to xdg-open', { skip: process.platform === 'win32' }, () => {
  const f = omarchyFixture({ launcherExit: 7 });
  try {
    const result = f.render();
    assert.equal(result.status, 0, result.stderr);
    assert.doesNotMatch(result.stderr, /Could not open/);
    assert.ok(existsSync(f.env.AM_TEST_OMARCHY_LOG));
    assert.deepEqual(JSON.parse(readFileSync(f.marker, 'utf8')), [f.html]);
  } finally { rmSync(f.root, { recursive: true, force: true }); }
});

test('Omarchy with no desktop session saves the page and reports an open failure', { skip: process.platform === 'win32' }, () => {
  const f = omarchyFixture({ sessionExit: 1 });
  try {
    f.env.AM_TEST_OPEN_EXIT = '3';
    const result = f.render();
    assert.equal(result.status, 0, result.stderr);
    assert.ok(existsSync(f.html));
    assert.ok(!existsSync(f.env.AM_TEST_OMARCHY_LOG));
    assert.match(result.stderr, /Could not open .*no Omarchy Wayland session available; exit status 3/);
  } finally { rmSync(f.root, { recursive: true, force: true }); }
});

test('Linux without Omarchy continues to open with xdg-open', { skip: process.platform === 'win32' }, () => {
  const f = fixture('linux');
  try {
    f.env.PATH = f.bin;
    f.env.HOME = f.root;
    const result = f.render();
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(readFileSync(f.marker, 'utf8')), [f.html]);
  } finally { rmSync(f.root, { recursive: true, force: true }); }
});

test('CI does not suppress automatic opening, and render waits for the opener', { skip: process.platform === 'win32' }, () => {
  const f = fixture();
  try {
    f.env.CI = 'true';
    const result = f.render();
    assert.equal(result.status, 0, result.stderr);
    assert.ok(existsSync(f.marker), 'render returned before the system opener completed');
    assert.deepEqual(JSON.parse(readFileSync(f.marker, 'utf8')), [f.html]);
  } finally { rmSync(f.root, { recursive: true, force: true }); }
});

test('open off and --no-open both suppress opening', { skip: process.platform === 'win32' }, () => {
  const f = fixture();
  try {
    assert.equal(f.render(['--no-open']).status, 0);
    assert.ok(!existsSync(f.marker));
    assert.equal(f.run(['config', 'set', 'open', 'off']).status, 0);
    assert.equal(f.render().status, 0);
    assert.ok(!existsSync(f.marker));
  } finally { rmSync(f.root, { recursive: true, force: true }); }
});

test('an opener failure is visible while retaining the rendered page', { skip: process.platform === 'win32' }, () => {
  const f = fixture();
  try {
    f.env.AM_TEST_OPEN_EXIT = '7';
    const result = f.render();
    assert.equal(result.status, 0, result.stderr);
    assert.ok(existsSync(f.html));
    assert.match(result.stderr, /Could not open .*exit status 7/);
  } finally { rmSync(f.root, { recursive: true, force: true }); }
});
