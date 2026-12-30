import test from 'node:test';
import assert from 'node:assert/strict';
import { pythonCandidates, probePython, findPythonExecutable, missingPythonModules } from '../src/server-runner.js';

const ok = (version) => () => ({ status: 0, stdout: `Python ${version}\n`, stderr: '' });
const enoent = () => ({ status: null, error: Object.assign(new Error('spawn ENOENT'), { code: 'ENOENT' }), stdout: '', stderr: '' });

test('candidate order is platform-aware', () => {
  assert.deepEqual(pythonCandidates('win32', {}), ['py', 'python', 'python3']);
  assert.deepEqual(pythonCandidates('linux', {}), ['python3', 'python', 'py']);
  assert.deepEqual(pythonCandidates('darwin', {}), ['python3', 'python', 'py']);
});

test('NEXUSPILOT_PYTHON override wins', () => {
  assert.deepEqual(pythonCandidates('linux', { NEXUSPILOT_PYTHON: '/opt/py/bin/python' }), ['/opt/py/bin/python']);
  assert.equal(findPythonExecutable({ env: { NEXUSPILOT_PYTHON: '/opt/py/bin/python' }, spawnSyncImpl: ok('3.12.1') }), '/opt/py/bin/python');
});

test('missing python does not resolve (regression: async spawn never threw)', () => {
  assert.equal(probePython('python', enoent), null);
  assert.equal(findPythonExecutable({ platform: 'linux', env: {}, spawnSyncImpl: enoent }), null);
});

test('falls through to python3 where only python3 exists', () => {
  const impl = (cmd) => (cmd === 'python3' ? ok('3.11.4')() : enoent());
  assert.equal(findPythonExecutable({ platform: 'linux', env: {}, spawnSyncImpl: impl }), 'python3');
});

test('rejects Python older than 3.10', () => {
  assert.equal(probePython('python', ok('3.9.18')), null);
  assert.equal(probePython('python', ok('3.10.0')).version, '3.10.0');
});

test('missingPythonModules reports unimportable modules', () => {
  const impl = (cmd, args) => ({ status: args[1].includes('mcp') ? 1 : 0, stdout: '', stderr: '' });
  assert.deepEqual(missingPythonModules('python3', ['mcp', 'sqlite3'], impl), ['mcp']);
  assert.deepEqual(missingPythonModules('python3', ['sqlite3'], impl), []);
});

// --- Auto-provisioning (mocked spawn, real tmp fs) ---
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  cacheBaseDir, venvDirFor, venvPythonPath, requirementsDigest,
  provisionVenv, resolveServerPython, MARKER_FILE,
} from '../src/server-runner.js';

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nexuspilot-test-'));
  const projectRoot = path.join(root, 'pkg');
  fs.mkdirSync(projectRoot, { recursive: true });
  fs.writeFileSync(path.join(projectRoot, 'package.json'), JSON.stringify({ name: 'x', version: '9.9.9' }));
  const reqRel = ['nexus-pilot', 'requirements.txt'];
  const requirementsPath = path.join(projectRoot, ...reqRel);
  fs.mkdirSync(path.dirname(requirementsPath), { recursive: true });
  fs.writeFileSync(requirementsPath, 'mcp>=1.2.0\n');
  const env = { NEXUSPILOT_CACHE_DIR: path.join(root, 'cache') };
  return { root, projectRoot, requirementsPath, env };
}

// Mock spawn: system python has no mcp; venv python gains it after pip install.
function mockSpawn(calls, { failPip = false } = {}) {
  let installed = false;
  return (cmd, args, opts) => {
    calls.push({ cmd, args, opts });
    if (args[0] === '--version') return { status: 0, stdout: 'Python 3.12.1\n', stderr: '' };
    if (args[0] === '-c') {
      const isVenv = cmd.includes('venv');
      return { status: isVenv && installed ? 0 : 1, stdout: '', stderr: '' };
    }
    if (args[1] === 'venv') {
      const venvDir = args[2];
      const py = venvPythonPath(venvDir, 'linux');
      fs.mkdirSync(path.dirname(py), { recursive: true });
      fs.writeFileSync(py, '');
      return { status: 0, stdout: '', stderr: '' };
    }
    if (args[1] === 'pip') {
      if (failPip) return { status: 1, stdout: '', stderr: 'boom' };
      installed = true;
      return { status: 0, stdout: '', stderr: '' };
    }
    return { status: 1, stdout: '', stderr: '' };
  };
}

test('cache dir is platform-aware and env-overridable', () => {
  assert.equal(cacheBaseDir({ platform: 'linux', env: { NEXUSPILOT_CACHE_DIR: '/tmp/c' }, homedir: '/home/u' }), '/tmp/c');
  assert.equal(cacheBaseDir({ platform: 'linux', env: {}, homedir: '/home/u' }), '/home/u/.cache/nexuspilot');
  assert.equal(cacheBaseDir({ platform: 'darwin', env: {}, homedir: '/Users/u' }), '/Users/u/Library/Caches/NexusPilot');
  assert.ok(cacheBaseDir({ platform: 'win32', env: { LOCALAPPDATA: 'C:\\Users\\u\\AppData\\Local' }, homedir: 'C:\\Users\\u' }).includes('NexusPilot'));
});

test('venv dir is keyed by package and version', () => {
  const { projectRoot, env } = fixture();
  const dir = venvDirFor({ projectRoot, platform: 'linux', env });
  assert.ok(dir.endsWith(path.join('9.9.9', 'venv')), dir);
});

test('provisionVenv creates venv, pip-installs to stderr, writes marker, then reuses', () => {
  const { projectRoot, requirementsPath, env } = fixture();
  const calls = [];
  const logs = [];
  const opts = {
    pythonCmd: 'python3', projectRoot, requirementsPath, platform: 'linux', env,
    spawnSyncImpl: mockSpawn(calls), log: (m) => logs.push(m),
  };
  const python = provisionVenv(opts);
  assert.ok(python && python.includes('venv'));
  const pip = calls.find((c) => c.args[1] === 'pip');
  assert.deepEqual(pip.args.slice(0, 3), ['-m', 'pip', 'install']);
  assert.equal(pip.opts.shell, false);
  assert.equal(pip.opts.stdio[1], process.stderr); // never pollute MCP stdout
  const venvDir = venvDirFor({ projectRoot, platform: 'linux', env });
  assert.equal(
    fs.readFileSync(path.join(venvDir, MARKER_FILE), 'utf-8').trim(),
    requirementsDigest(fs.readFileSync(requirementsPath, 'utf-8'))
  );
  // Second call reuses cache: no new venv/pip invocations.
  const before = calls.length;
  assert.equal(provisionVenv(opts), python);
  assert.equal(calls.slice(before).filter((c) => c.args[1] === 'pip' || c.args[1] === 'venv').length, 0);
});

test('provisionVenv returns null when pip fails (fallback guidance path)', () => {
  const { projectRoot, requirementsPath, env } = fixture();
  const python = provisionVenv({
    pythonCmd: 'python3', projectRoot, requirementsPath, platform: 'linux', env,
    spawnSyncImpl: mockSpawn([], { failPip: true }), log: () => {},
  });
  assert.equal(python, null);
});

test('resolveServerPython provisions when system python lacks deps', () => {
  const { projectRoot, env } = fixture();
  const resolved = resolveServerPython({
    projectRoot, platform: 'linux', env, spawnSyncImpl: mockSpawn([]), log: () => {},
  });
  assert.equal(resolved.source, 'venv');
});

test('NEXUSPILOT_NO_AUTO_INSTALL=1 disables provisioning', () => {
  const { projectRoot, env } = fixture();
  const calls = [];
  const resolved = resolveServerPython({
    projectRoot, platform: 'linux',
    env: { ...env, NEXUSPILOT_NO_AUTO_INSTALL: '1' },
    spawnSyncImpl: mockSpawn(calls), log: () => {},
  });
  assert.equal(resolved.error, 'missing-modules');
  assert.equal(resolved.provisionAttempted, false);
  assert.equal(calls.filter((c) => c.args[1] === 'pip').length, 0);
});

test('NEXUSPILOT_PYTHON override is never provisioned', () => {
  const { projectRoot, env } = fixture();
  const calls = [];
  const resolved = resolveServerPython({
    projectRoot, platform: 'linux',
    env: { ...env, NEXUSPILOT_PYTHON: '/opt/py/bin/python' },
    spawnSyncImpl: mockSpawn(calls), log: () => {},
  });
  assert.equal(resolved.error, 'missing-modules');
  assert.equal(resolved.python, '/opt/py/bin/python');
  assert.equal(calls.filter((c) => c.args[1] === 'pip').length, 0);
});
