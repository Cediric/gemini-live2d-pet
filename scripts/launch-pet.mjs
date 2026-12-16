import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

const DEV_PORT = 5179;
const DEV_URL = `http://127.0.0.1:${DEV_PORT}`;

const rawArgs = process.argv.slice(2);
const isDev = rawArgs.includes('--dev');
const forceRebuild = rawArgs.includes('--rebuild');
const passthroughArgs = rawArgs.filter(
  (arg) => arg !== '--dev' && arg !== '--prod' && arg !== '--rebuild'
);

function buildCleanEnv() {
  const env = { ...process.env };
  // Prevent Electron from running in plain Node mode when launched from an Electron host/IDE
  delete env.ELECTRON_RUN_AS_NODE;
  return env;
}

function resolveElectronLauncher() {
  try {
    const binPath = require('electron');
    if (typeof binPath === 'string' && existsSync(binPath)) {
      return { command: binPath, useShell: false };
    }
  } catch {
    // Fall through to filesystem probes
  }

  const candidates =
    process.platform === 'win32'
      ? [
          { command: path.join(rootDir, 'node_modules', 'electron', 'dist', 'electron.exe'), useShell: false },
          { command: path.join(rootDir, 'node_modules', '.bin', 'electron.cmd'), useShell: true },
        ]
      : [
          { command: path.join(rootDir, 'node_modules', '.bin', 'electron'), useShell: false },
        ];

  for (const candidate of candidates) {
    if (existsSync(candidate.command)) {
      return candidate;
    }
  }

  throw new Error('Electron binary not found. Please run `npm install` first.');
}

function probeHttpOk(urlString, timeoutMs = 1200) {
  return new Promise((resolve) => {
    const req = http.get(urlString, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.setTimeout(timeoutMs, () => {
      req.destroy();
      resolve(false);
    });
    req.on('error', () => resolve(false));
  });
}

async function waitForServer(urlString, childProc, maxWaitMs = 35000) {
  const deadline = Date.now() + maxWaitMs;
  while (Date.now() < deadline) {
    if (childProc && childProc.exitCode !== null) {
      throw new Error(`Vite dev server exited early with code ${childProc.exitCode}`);
    }
    if (await probeHttpOk(urlString)) {
      return;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for dev server at ${urlString}`);
}

function runCommandSyncStyle(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const proc = spawn(command, args, {
      cwd: rootDir,
      stdio: 'inherit',
      env: buildCleanEnv(),
      ...options,
    });
    proc.on('error', reject);
    proc.on('exit', (code, signal) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`Command failed (${command} ${args.join(' ')}): code=${code} signal=${signal}`));
      }
    });
  });
}

function terminateChildTree(child) {
  if (!child || child.exitCode !== null || child.killed) return;
  if (process.platform === 'win32' && child.pid) {
    try {
      const killer = spawn('taskkill', ['/pid', String(child.pid), '/t', '/f'], {
        stdio: 'ignore',
        windowsHide: true,
      });
      killer.unref();
      return;
    } catch {
      // Fallback below
    }
  }
  try {
    child.kill('SIGTERM');
  } catch {
    // Ignore cleanup errors
  }
}

function spawnViteDevServer() {
  const viteBin = path.join(rootDir, 'node_modules', 'vite', 'bin', 'vite.js');
  if (existsSync(viteBin)) {
    return spawn(process.execPath, [viteBin, '--config', 'config/vite.config.ts'], {
      cwd: rootDir,
      stdio: 'inherit',
      env: buildCleanEnv(),
      windowsHide: true,
    });
  }
  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  return spawn(npmCmd, ['run', 'dev'], {
    cwd: rootDir,
    stdio: 'inherit',
    env: buildCleanEnv(),
    shell: process.platform === 'win32',
  });
}

async function ensureProdBuild() {
  const distIndex = path.join(rootDir, 'dist', 'index.html');
  if (!forceRebuild && existsSync(distIndex)) {
    return;
  }
  console.log('[launch-pet] Building production bundle (npm run build)...');
  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  await runCommandSyncStyle(npmCmd, ['run', 'build'], {
    shell: process.platform === 'win32',
  });
  if (!existsSync(distIndex)) {
    throw new Error(`Build finished, but ${distIndex} was not created.`);
  }
}

async function main() {
  const electronLauncher = resolveElectronLauncher();
  const mainEntry = path.join(rootDir, 'electron', 'main.cjs');

  let viteProc = null;
  let electronProc = null;
  let cleaningUp = false;

  const cleanup = () => {
    if (cleaningUp) return;
    cleaningUp = true;
    terminateChildTree(electronProc);
    terminateChildTree(viteProc);
  };

  process.on('SIGINT', () => {
    cleanup();
    process.exit(0);
  });
  process.on('SIGTERM', () => {
    cleanup();
    process.exit(0);
  });
  process.on('exit', cleanup);

  let electronArgs;
  if (isDev) {
    const alreadyRunning = await probeHttpOk(DEV_URL, 600);
    if (!alreadyRunning) {
      console.log(`[launch-pet] Starting Vite dev server on ${DEV_URL}...`);
      viteProc = spawnViteDevServer();
      await waitForServer(DEV_URL, viteProc);
    } else {
      console.log(`[launch-pet] Reusing running Vite dev server at ${DEV_URL}`);
    }
    electronArgs = [mainEntry, `--url=${DEV_URL}`, ...passthroughArgs];
  } else {
    await ensureProdBuild();
    electronArgs = [mainEntry, '--prod', ...passthroughArgs];
  }

  console.log(`[launch-pet] Launching Gemini娘 Desktop Pet (${isDev ? 'dev' : 'prod'})...`);
  electronProc = spawn(electronLauncher.command, electronArgs, {
    cwd: rootDir,
    stdio: 'inherit',
    env: buildCleanEnv(),
    shell: electronLauncher.useShell,
    windowsHide: false,
  });

  electronProc.on('error', (err) => {
    console.error('[launch-pet] Failed to launch Electron:', err);
    cleanup();
    process.exit(1);
  });

  electronProc.on('exit', (code) => {
    const exitCode = typeof code === 'number' ? code : 0;
    terminateChildTree(viteProc);
    process.exit(exitCode);
  });
}

main().catch((err) => {
  console.error('[launch-pet] Error:', err instanceof Error ? err.message : err);
  process.exit(1);
});
