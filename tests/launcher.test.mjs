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
