import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import os from 'node:os';
import crypto from 'node:crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const MIN_PYTHON = [3, 10];
export const REQUIRED_PYTHON_MODULES = process.platform === 'win32' ? ['mcp', 'win32api', 'mss', 'PIL', 'comtypes', 'psutil'] : ['mcp'];
export const PACKAGE_NAME = 'nexus-pilot-desktop';
const LABEL = 'NexusPilot';
const SERVER_RELATIVE_PATH = ['nexus-pilot', 'server', 'pilot_server.py'];
const REQUIREMENTS_RELATIVE_PATH = ['nexus-pilot', 'requirements.txt'];
export const MARKER_FILE = '.nexuspilot-requirements.sha256';

/** Candidate interpreter commands, platform-aware. NEXUSPILOT_PYTHON wins. */
export function pythonCandidates(platform = process.platform, env = process.env) {
  if (env.NEXUSPILOT_PYTHON) return [env.NEXUSPILOT_PYTHON];
  return platform === 'win32' ? ['py', 'python', 'python3'] : ['python3', 'python', 'py'];
}

/** Synchronously probe one candidate; returns {command, version} or null. */
export function probePython(command, spawnSyncImpl = spawnSync) {
  let res;
  try {
    res = spawnSyncImpl(command, ['--version'], { encoding: 'utf-8', timeout: 5000, shell: false });
  } catch {
    return null;
  }
  if (!res || res.error || res.status !== 0) return null;
  const match = `${res.stdout || ''}${res.stderr || ''}`.match(/Python (\d+)\.(\d+)(?:\.(\d+))?/);
  if (!match) return null;
  const version = [Number(match[1]), Number(match[2]), Number(match[3] || 0)];
  if (version[0] < MIN_PYTHON[0] || (version[0] === MIN_PYTHON[0] && version[1] < MIN_PYTHON[1])) return null;
  return { command, version: version.join('.') };
}

/**
 * Resolve a usable Python >= 3.10 interpreter, or null.
 * (The old implementation used async spawn() in try/catch, which never
 * throws for a missing command, so it always returned 'python'.)
 */
export function findPythonExecutable({ platform = process.platform, env = process.env, spawnSyncImpl = spawnSync } = {}) {
  for (const candidate of pythonCandidates(platform, env)) {
    const probed = probePython(candidate, spawnSyncImpl);
    if (probed) return probed.command;
  }
  return null;
}

/** Return the subset of modules that cannot be imported by pythonCmd. */
export function missingPythonModules(pythonCmd, modules = REQUIRED_PYTHON_MODULES, spawnSyncImpl = spawnSync) {
  return modules.filter((mod) => {
    try {
      const res = spawnSyncImpl(pythonCmd, ['-c', `import ${mod}`], { encoding: 'utf-8', timeout: 15000, shell: false });
      return !res || res.error || res.status !== 0;
    } catch {
      return true;
    }
  });
}

/** Per-user cache root for provisioned virtualenvs. */
export function cacheBaseDir({ platform = process.platform, env = process.env, homedir = os.homedir() } = {}) {
  if (env.NEXUSPILOT_CACHE_DIR) return env.NEXUSPILOT_CACHE_DIR;
  if (platform === 'win32') {
    return path.join(env.LOCALAPPDATA || path.join(homedir, 'AppData', 'Local'), 'NexusPilot', 'cache');
  }
  if (platform === 'darwin') return path.join(homedir, 'Library', 'Caches', 'NexusPilot');
  return path.join(env.XDG_CACHE_HOME || path.join(homedir, '.cache'), 'nexuspilot');
}

export function packageVersion(projectRoot, fsImpl = fs) {
  try {
    const pkg = JSON.parse(fsImpl.readFileSync(path.join(projectRoot, 'package.json'), 'utf-8'));
    return typeof pkg.version === 'string' && pkg.version ? pkg.version : '0.0.0';
  } catch {
    return '0.0.0';
  }
}

/** Cached venv directory, keyed by package name + version. */
export function venvDirFor({ projectRoot, platform = process.platform, env = process.env, homedir, fsImpl = fs } = {}) {
  return path.join(
    cacheBaseDir({ platform, env, homedir }),
    PACKAGE_NAME,
    packageVersion(projectRoot, fsImpl),
    'venv'
  );
}

export function venvPythonPath(venvDir, platform = process.platform) {
  return platform === 'win32'
    ? path.join(venvDir, 'Scripts', 'python.exe')
    : path.join(venvDir, 'bin', 'python');
}

export function requirementsDigest(content) {
  return crypto.createHash('sha256').update(content).digest('hex');
}

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function venvReady({ venvDir, platform, digest, spawnSyncImpl, fsImpl }) {
  const python = venvPythonPath(venvDir, platform);
  try {
    if (!fsImpl.existsSync(python)) return null;
    const marker = fsImpl.readFileSync(path.join(venvDir, MARKER_FILE), 'utf-8').trim();
    if (marker !== digest) return null;
  } catch {
    return null;
  }
  return missingPythonModules(python, REQUIRED_PYTHON_MODULES, spawnSyncImpl).length === 0 ? python : null;
}

/**
 * Create/reuse a cached virtualenv with requirements.txt installed.
 * Returns the venv python path, or null on any failure (caller falls back
 * to fail-fast guidance). All child output goes to stderr: stdout is the
 * MCP channel and must never be polluted. Argv-only, shell: false.
 */
export function provisionVenv({
  pythonCmd,
  projectRoot,
  requirementsPath,
  platform = process.platform,
  env = process.env,
  homedir,
  spawnSyncImpl = spawnSync,
  fsImpl = fs,
  log = (msg) => console.error(msg),
  waitImpl = sleepSync,
  lockTimeoutMs = 180000,
  pollMs = 500,
} = {}) {
  let digest;
  try {
    digest = requirementsDigest(fsImpl.readFileSync(requirementsPath, 'utf-8'));
  } catch {
    return null;
  }
  const venvDir = venvDirFor({ projectRoot, platform, env, homedir, fsImpl });
  const ready = () => venvReady({ venvDir, platform, digest, spawnSyncImpl, fsImpl });
  const existing = ready();
  if (existing) return existing;

  // Serialize concurrent first runs with an atomic lock directory.
  const lockDir = `${venvDir}.lock`;
  try {
    fsImpl.mkdirSync(path.dirname(venvDir), { recursive: true });
  } catch {
    return null;
  }
  let locked = false;
  for (let attempt = 0; attempt < 2 && !locked; attempt++) {
    try {
      fsImpl.mkdirSync(lockDir);
      locked = true;
    } catch (err) {
      if (!err || err.code !== 'EEXIST') return null;
      // Another process is provisioning: wait for it to finish.
      const deadline = Date.now() + lockTimeoutMs;
      while (Date.now() < deadline) {
        const done = ready();
        if (done) return done;
        if (!fsImpl.existsSync(lockDir)) break;
        waitImpl(pollMs);
      }
      const done = ready();
      if (done) return done;
      // Stale lock (crashed provisioner): clear it and retry once.
      try {
        const ageMs = Date.now() - fsImpl.statSync(lockDir).mtimeMs;
        if (ageMs < 10 * 60 * 1000) return null;
        fsImpl.rmSync(lockDir, { recursive: true, force: true });
      } catch {
        return null;
      }
    }
  }
  if (!locked) return null;

  try {
    const done = ready();
    if (done) return done;
    const python = venvPythonPath(venvDir, platform);
    const childEnv = { ...env, PIP_DISABLE_PIP_VERSION_CHECK: '1', PYTHONNOUSERSITE: '1' };
    // stdout is redirected to stderr so pip/venv chatter cannot corrupt MCP.
    const run = (cmd, args, timeout) => {
      try {
        const res = spawnSyncImpl(cmd, args, {
          shell: false,
          timeout,
          env: childEnv,
          stdio: ['ignore', process.stderr, process.stderr],
        });
        return Boolean(res) && !res.error && res.status === 0;
      } catch {
        return false;
      }
    };
    log(`[${LABEL}] First run: creating Python environment in ${venvDir} ...`);
    if (!fsImpl.existsSync(python) && !run(pythonCmd, ['-m', 'venv', venvDir], 120000)) return null;
    log(`[${LABEL}] Installing Python dependencies (one-time) ...`);
    if (!run(python, ['-m', 'pip', 'install', '--disable-pip-version-check', '-r', requirementsPath], 600000)) return null;
    try {
      fsImpl.writeFileSync(path.join(venvDir, MARKER_FILE), `${digest}\n`, 'utf-8');
    } catch {
      return null;
    }
    return ready();
  } finally {
    try {
      fsImpl.rmSync(lockDir, { recursive: true, force: true });
    } catch { /* best effort */ }
  }
}

/**
 * Resolve the interpreter to run the server with.
 * Order: NEXUSPILOT_PYTHON override (never provisioned) -> system Python
 * with deps present -> cached auto-provisioned venv (unless
 * NEXUSPILOT_NO_AUTO_INSTALL=1) -> structured error for fail-fast guidance.
 */
export function resolveServerPython({
  projectRoot = path.resolve(__dirname, '..'),
  platform = process.platform,
  env = process.env,
  homedir,
  spawnSyncImpl = spawnSync,
  fsImpl = fs,
  log,
  waitImpl,
} = {}) {
  const pythonCmd = findPythonExecutable({ platform, env, spawnSyncImpl });
  if (!pythonCmd) return { error: 'no-python' };
  const missing = missingPythonModules(pythonCmd, REQUIRED_PYTHON_MODULES, spawnSyncImpl);
  if (missing.length === 0) {
    return { python: pythonCmd, source: env.NEXUSPILOT_PYTHON ? 'override' : 'system' };
  }
  if (env.NEXUSPILOT_PYTHON || env.NEXUSPILOT_NO_AUTO_INSTALL === '1') {
    return { error: 'missing-modules', python: pythonCmd, missing, provisionAttempted: false };
  }
  const requirementsPath = path.join(projectRoot, ...REQUIREMENTS_RELATIVE_PATH);
  const venvPython = provisionVenv({
    pythonCmd, projectRoot, requirementsPath, platform, env, homedir,
    spawnSyncImpl, fsImpl, log, waitImpl,
  });
  if (venvPython) return { python: venvPython, source: 'venv' };
  return { error: 'missing-modules', python: pythonCmd, missing, provisionAttempted: true };
}

export function startMcpServer() {
  const projectRoot = path.resolve(__dirname, '..');
  const resolved = resolveServerPython({ projectRoot });
  if (resolved.error === 'no-python') {
    console.error('[NexusPilot] Error: No Python >= 3.10 interpreter found (tried: ' +
      pythonCandidates().join(', ') + '). Install Python from https://python.org ' +
      'or set NEXUSPILOT_PYTHON to your interpreter path, then run the doctor command.');
    process.exit(1);
  }
  if (resolved.error === 'missing-modules') {
    const attempt = resolved.provisionAttempted
      ? 'Automatic Python environment setup failed. '
      : '';
    console.error(`[NexusPilot] Error: Python module(s) not importable with '${resolved.python}': ${resolved.missing.join(', ')}. ` +
      attempt +
      `Install them with: ${resolved.python} -m pip install -r nexus-pilot/requirements.txt ` +
      `(or: ${resolved.python} -m pip install ${resolved.missing.join(' ')}), then run the doctor command. ` +
      'Set NEXUSPILOT_NO_AUTO_INSTALL=1 to disable automatic setup.');
    process.exit(1);
  }
  const pythonCmd = resolved.python;
  const serverPath = path.join(projectRoot, ...SERVER_RELATIVE_PATH);

  if (!fs.existsSync(serverPath)) {
    console.error(`[NexusPilot] Error: Server script not found at ${serverPath}`);
    process.exit(1);
  }

  const child = spawn(pythonCmd, [serverPath], {
    stdio: ['inherit', 'inherit', 'inherit'],
    shell: false
  });

  child.on('error', (err) => {
    console.error(`[NexusPilot] Failed to start Python MCP server daemon: ${err.message}`);
    process.exit(1);
  });

  child.on('close', (code) => {
    process.exit(code ?? 0);
  });

  process.on('SIGINT', () => {
    child.kill('SIGINT');
  });

  process.on('SIGTERM', () => {
    child.kill('SIGTERM');
  });
}
