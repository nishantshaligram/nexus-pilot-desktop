import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const MIN_PYTHON = [3, 10];
export const REQUIRED_PYTHON_MODULES = process.platform === 'win32' ? ['mcp', 'win32api', 'mss', 'PIL', 'comtypes', 'psutil'] : ['mcp'];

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

export function startMcpServer() {
  const pythonCmd = findPythonExecutable();
  if (!pythonCmd) {
    console.error('[NexusPilot] Error: No Python >= 3.10 interpreter found (tried: ' +
      pythonCandidates().join(', ') + '). Install Python from https://python.org ' +
      'or set NEXUSPILOT_PYTHON to your interpreter path, then run the doctor command.');
    process.exit(1);
  }
  const missing = missingPythonModules(pythonCmd);
  if (missing.length > 0) {
    console.error(`[NexusPilot] Error: Python module(s) not importable with '${pythonCmd}': ${missing.join(', ')}. ` +
      `Install them with: ${pythonCmd} -m pip install -r nexus-pilot/requirements.txt ` +
      `(or: ${pythonCmd} -m pip install ${missing.join(' ')}), then run the doctor command.`);
    process.exit(1);
  }
  const projectRoot = path.resolve(__dirname, '..');
  const serverPath = path.join(projectRoot, 'nexus-pilot', 'server', 'pilot_server.py');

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
