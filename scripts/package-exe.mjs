import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const APP_DISPLAY_NAME = 'Gemini娘桌宠';
const EXE_NAME = `${APP_DISPLAY_NAME}.exe`;
const SHORTCUT_NAME = `${APP_DISPLAY_NAME}.lnk`;

const RELEASE_ROOT = path.join(ROOT_DIR, 'release');
const OUT_DIR = path.join(RELEASE_ROOT, APP_DISPLAY_NAME);
const OUT_EXE = path.join(OUT_DIR, EXE_NAME);
const OUT_RESOURCES = path.join(OUT_DIR, 'resources');
const OUT_APP_DIR = path.join(OUT_RESOURCES, 'app');
const DIST_SRC = path.join(ROOT_DIR, 'dist');
const ELECTRON_DIST_SRC = path.join(ROOT_DIR, 'node_modules', 'electron', 'dist');
const ICON_SRC = path.join(ROOT_DIR, 'electron', 'icon.ico');
const SHORTCUT_PATH = path.join(ROOT_DIR, SHORTCUT_NAME);

const SYNC_USER_DATA = process.argv.includes('--sync-user-data');
const SYNC_SECRETS = process.argv.includes('--sync-secrets');

const RUNTIME_ROOT_DEPS = ['koffi', 'msedge-tts'];
const EXCLUDED_DEPS = new Set([
  'electron',
  'vite',
  'react',
  'react-dom',
  'typescript',
  'tailwindcss',
  '@tailwindcss/vite',
  '@vitejs/plugin-react',
  'pngjs',
  'rcedit',
  '@mediapipe/tasks-vision',
  'lucide-react',
  'pinyin-pro',
]);

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function toFourPartVersion(verStr) {
  const parts = String(verStr || '1.0.0')
    .replace(/[^0-9.]/g, '')
    .split('.')
    .filter(Boolean)
    .map((p) => Number.parseInt(p, 10) || 0);
  while (parts.length < 4) parts.push(0);
  return parts.slice(0, 4).join('.');
}

function readPeSubsystem(exePath) {
  const fd = fs.openSync(exePath, 'r');
  try {
    const headerBuf = Buffer.alloc(4096);
    const bytesRead = fs.readSync(fd, headerBuf, 0, headerBuf.length, 0);
    if (bytesRead < 64 || headerBuf.readUInt16LE(0) !== 0x5a4d) {
      throw new Error('Not a valid MZ/PE executable');
    }
    const peOffset = headerBuf.readUInt32LE(0x3c);
    if (peOffset + 96 > bytesRead) {
      const peBuf = Buffer.alloc(128);
      fs.readSync(fd, peBuf, 0, peBuf.length, peOffset);
      if (peBuf.toString('ascii', 0, 4) !== 'PE\0\0') {
        throw new Error('Missing PE signature');
      }
      return peBuf.readUInt16LE(24 + 68);
    }
    if (headerBuf.toString('ascii', peOffset, peOffset + 4) !== 'PE\0\0') {
      throw new Error('Missing PE signature');
    }
    // COFF header = 24 bytes (4 sig + 20 file header), Subsystem is at offset 68 in Optional Header (both PE32 & PE32+)
    return headerBuf.readUInt16LE(peOffset + 24 + 68);
  } finally {
    fs.closeSync(fd);
  }
}

function copyDirRecursive(src, dst, filterFn = null) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const dstPath = path.join(dst, entry.name);
    if (filterFn && !filterFn(srcPath, entry)) continue;
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, dstPath, filterFn);
    } else if (entry.isSymbolicLink()) {
      const real = fs.realpathSync(srcPath);
      const st = fs.statSync(real);
      if (st.isDirectory()) {
        copyDirRecursive(real, dstPath, filterFn);
      } else {
        fs.copyFileSync(real, dstPath);
      }
    } else {
      fs.copyFileSync(srcPath, dstPath);
    }
  }
}

function collectTransitiveRuntimeDeps(rootNodeModules, seedNames) {
  const visited = new Set();
  const queue = [...seedNames];

  while (queue.length > 0) {
    const pkgName = queue.shift();
    if (!pkgName || visited.has(pkgName) || EXCLUDED_DEPS.has(pkgName)) continue;

    const pkgDir = path.join(rootNodeModules, ...pkgName.split('/'));
    const pkgJsonPath = path.join(pkgDir, 'package.json');
    if (!fs.existsSync(pkgJsonPath)) {
      throw new Error(`Required runtime dependency not found in node_modules: ${pkgName}`);
    }

    visited.add(pkgName);
    const pkgJson = readJson(pkgJsonPath);
    const deps = Object.keys(pkgJson.dependencies || {});
    const optDeps = Object.keys(pkgJson.optionalDependencies || {});

    for (const dep of deps) {
      if (!visited.has(dep) && !EXCLUDED_DEPS.has(dep)) {
        queue.push(dep);
      }
    }
    for (const opt of optDeps) {
      if (visited.has(opt) || EXCLUDED_DEPS.has(opt)) continue;
      const optDir = path.join(rootNodeModules, ...opt.split('/'));
      if (fs.existsSync(path.join(optDir, 'package.json'))) {
        queue.push(opt);
      }
    }
  }

  return [...visited].sort();
}

function copyFileIfNeeded(src, dst, overwrite = false, copyIfNewer = false) {
  if (!fs.existsSync(src)) return false;
  if (!overwrite && fs.existsSync(dst)) {
    if (!copyIfNewer) return false;
    try {
      const srcStat = fs.statSync(src);
      const dstStat = fs.statSync(dst);
      if (srcStat.mtimeMs <= dstStat.mtimeMs + 1000) return false;
    } catch {
      return false;
    }
  }
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
  return true;
}

function seedPortableUserData() {
  const dataSrcDir = path.join(ROOT_DIR, 'data');
  const dataDstDir = path.join(OUT_DIR, 'data');
  fs.mkdirSync(dataDstDir, { recursive: true });

  const dataFiles = [
    'config.json',
    'secrets.local.json',
    'pet-bounds.json',
    'reminders.json',
    'api_usage.json',
  ];
  let copiedDataCount = 0;
  for (const name of dataFiles) {
    const isConfigOrSecret = name === 'config.json' || name === 'secrets.local.json';
    const forceThis = SYNC_USER_DATA || (SYNC_SECRETS && isConfigOrSecret);
    if (
      copyFileIfNeeded(
        path.join(dataSrcDir, name),
        path.join(dataDstDir, name),
        forceThis,
        isConfigOrSecret
      )
    ) {
      copiedDataCount += 1;
    }
  }

  const memSrcDir = path.join(ROOT_DIR, 'memory');
  const memDstDir = path.join(OUT_DIR, 'memory');
  fs.mkdirSync(memDstDir, { recursive: true });

  const memFiles = [
    'shared_memory.md',
    'episodic_memory.json',
    'vitals.json',
    'chat_history.json',
    'desktop_ecology.json',
    'diaries.json',
    'cloud_sync_state.json',
  ];
  let copiedMemCount = 0;
  for (const name of memFiles) {
    if (copyFileIfNeeded(path.join(memSrcDir, name), path.join(memDstDir, name), SYNC_USER_DATA)) {
      copiedMemCount += 1;
    }
  }

  const diariesSrcDir = path.join(memSrcDir, 'diaries');
  const diariesDstDir = path.join(memDstDir, 'diaries');
  if (fs.existsSync(diariesSrcDir)) {
    fs.mkdirSync(diariesDstDir, { recursive: true });
    for (const entry of fs.readdirSync(diariesSrcDir, { withFileTypes: true })) {
      if (!entry.isFile()) continue;
      if (
        copyFileIfNeeded(
          path.join(diariesSrcDir, entry.name),
          path.join(diariesDstDir, entry.name),
          SYNC_USER_DATA
        )
      ) {
        copiedMemCount += 1;
      }
    }
  }

  return { copiedDataCount, copiedMemCount };
}

function createWindowsShortcut(shortcutPath, targetExe, workingDir, iconPath) {
  const esc = (s) => String(s).replace(/'/g, "''");
  const psScript = [
    '$ws = New-Object -ComObject WScript.Shell',
    `$sc = $ws.CreateShortcut('${esc(shortcutPath)}')`,
    `$sc.TargetPath = '${esc(targetExe)}'`,
    `$sc.WorkingDirectory = '${esc(workingDir)}'`,
    `$sc.IconLocation = '${esc(iconPath)},0'`,
    "$sc.Description = 'Gemini娘 · Live2D AI 桌面星伴 (无控制台后台常驻)'",
    '$sc.Save()',
  ].join('; ');

  const encoded = Buffer.from(psScript, 'utf16le').toString('base64');
  execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], {
    windowsHide: true,
    stdio: 'pipe',
  });
}

async function patchExeWithRcedit(exePath, iconPath, version) {
  const rceditMod = await import('rcedit');
  const rceditFn = rceditMod.rcedit || rceditMod.default;
  if (typeof rceditFn !== 'function') {
    throw new Error('rcedit export not found');
  }
  const ver4 = toFourPartVersion(version);
  await rceditFn(exePath, {
    icon: iconPath,
    'file-version': ver4,
    'product-version': ver4,
    'version-string': {
      ProductName: 'Gemini娘 桌面星伴',
      FileDescription: 'Gemini娘 Live2D AI Desktop Pet',
      CompanyName: 'Gemini Live2D Pet',
      OriginalFilename: EXE_NAME,
      InternalName: APP_DISPLAY_NAME,
    },
  });
}

async function main() {
  const startedAt = Date.now();
  const rootPkg = readJson(path.join(ROOT_DIR, 'package.json'));
  const appVersion = rootPkg.version || '1.0.0';

  if (!fs.existsSync(path.join(DIST_SRC, 'index.html'))) {
    throw new Error('dist/index.html not found. Run `npm run build` first.');
  }
  if (!fs.existsSync(path.join(ELECTRON_DIST_SRC, 'electron.exe'))) {
    throw new Error('node_modules/electron/dist/electron.exe not found. Run `npm install` first.');
  }
  if (!fs.existsSync(ICON_SRC)) {
    throw new Error('electron/icon.ico not found.');
  }

  console.log(`[package:exe] Packaging ${APP_DISPLAY_NAME} v${appVersion} -> ${OUT_DIR}`);
  fs.mkdirSync(OUT_DIR, { recursive: true });

  // 1. Copy Electron runtime (preserving portable data/ & memory/ directories on rebuilds)
  console.log('[package:exe] Copying Electron runtime...');
  for (const entry of fs.readdirSync(ELECTRON_DIST_SRC, { withFileTypes: true })) {
    const srcPath = path.join(ELECTRON_DIST_SRC, entry.name);
    if (entry.name.toLowerCase() === 'electron.exe') {
      fs.copyFileSync(srcPath, OUT_EXE);
      continue;
    }
    const dstPath = path.join(OUT_DIR, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'resources') {
        fs.mkdirSync(dstPath, { recursive: true });
        for (const resEntry of fs.readdirSync(srcPath, { withFileTypes: true })) {
          if (resEntry.name.toLowerCase() === 'default_app.asar') continue;
          const rSrc = path.join(srcPath, resEntry.name);
          const rDst = path.join(dstPath, resEntry.name);
          if (resEntry.isDirectory()) {
            copyDirRecursive(rSrc, rDst);
          } else {
            fs.copyFileSync(rSrc, rDst);
          }
        }
      } else {
        copyDirRecursive(srcPath, dstPath);
      }
    } else {
      fs.copyFileSync(srcPath, dstPath);
    }
  }

  // Remove stale default_app.asar & electron.exe if present from older copies
  const defaultAsar = path.join(OUT_RESOURCES, 'default_app.asar');
  if (fs.existsSync(defaultAsar)) fs.rmSync(defaultAsar, { force: true });
  const leftoverElectronExe = path.join(OUT_DIR, 'electron.exe');
  if (fs.existsSync(leftoverElectronExe)) fs.rmSync(leftoverElectronExe, { force: true });

  // 2. Patch EXE icon & Windows version resources via rcedit
  console.log('[package:exe] Embedding icon.ico & PE metadata via rcedit...');
  await patchExeWithRcedit(OUT_EXE, ICON_SRC, appVersion);

  const peSubsystem = readPeSubsystem(OUT_EXE);
  if (peSubsystem !== 2) {
    throw new Error(
      `Expected PE Subsystem === 2 (WINDOWS_GUI), got ${peSubsystem}! Aborting to prevent console window.`
    );
  }
  console.log(`[package:exe] Verified PE Subsystem === ${peSubsystem} (WINDOWS_GUI, zero console window)`);

  // 3. Populate resources/app/ cleanly
  console.log('[package:exe] Populating resources/app/...');
  fs.rmSync(OUT_APP_DIR, { recursive: true, force: true });
  fs.mkdirSync(OUT_APP_DIR, { recursive: true });

  const prodPkg = {
    name: rootPkg.name || 'gemini-live2d-pet',
    version: appVersion,
    private: true,
    main: 'electron/main.cjs',
  };
  fs.writeFileSync(
    path.join(OUT_APP_DIR, 'package.json'),
    JSON.stringify(prodPkg, null, 2) + '\n',
    'utf8'
  );

  // Copy dist/
  copyDirRecursive(DIST_SRC, path.join(OUT_APP_DIR, 'dist'));

  // Copy electron/ (.cjs, icon.ico, tray-icon.png)
  copyDirRecursive(
    path.join(ROOT_DIR, 'electron'),
    path.join(OUT_APP_DIR, 'electron'),
    (_srcPath, entry) => {
      if (entry.isDirectory()) return true;
      return /\.(cjs|ico|png)$/i.test(entry.name);
    }
  );

  // Copy transitive runtime node_modules for koffi & msedge-tts ONLY
  const rootNodeModules = path.join(ROOT_DIR, 'node_modules');
  const runtimeDeps = collectTransitiveRuntimeDeps(rootNodeModules, RUNTIME_ROOT_DEPS);
  const outNodeModules = path.join(OUT_APP_DIR, 'node_modules');
  fs.mkdirSync(outNodeModules, { recursive: true });

  for (const dep of runtimeDeps) {
    const srcDepDir = path.join(rootNodeModules, ...dep.split('/'));
    const dstDepDir = path.join(outNodeModules, ...dep.split('/'));
    copyDirRecursive(srcDepDir, dstDepDir);
  }
  console.log(
    `[package:exe] Bundled ${runtimeDeps.length} runtime packages (${runtimeDeps.join(', ')})`
  );

  // Self-check runtime resolution inside resources/app/
  const appRequire = createRequire(path.join(OUT_APP_DIR, 'package.json'));
  const resolvedKoffi = appRequire.resolve('koffi');
  const resolvedEdgeTts = appRequire.resolve('msedge-tts');
  if (!resolvedKoffi.startsWith(OUT_APP_DIR) || !resolvedEdgeTts.startsWith(OUT_APP_DIR)) {
    throw new Error(
      `Runtime module resolved outside app bundle! koffi=${resolvedKoffi}, msedge-tts=${resolvedEdgeTts}`
    );
  }
  // Actually load both modules to confirm zero missing transitive requires
  const koffiMod = appRequire('koffi');
  const edgeTtsMod = appRequire('msedge-tts');
  if (!koffiMod || !edgeTtsMod) {
    throw new Error('Failed to load koffi or msedge-tts inside packaged app bundle');
  }
  console.log('[package:exe] Verified koffi & msedge-tts resolve and load cleanly inside bundle');

  // 4. Seed portable data/ & memory/ cleanly (non-destructive unless --sync-user-data)
  const seeded = seedPortableUserData();
  console.log(
    `[package:exe] Portable data seeded: data=${seeded.copiedDataCount} files, memory=${seeded.copiedMemCount} files`
  );

  // 5. Create Windows shortcut Gemini娘桌宠.lnk in project root
  if (process.platform === 'win32') {
    createWindowsShortcut(SHORTCUT_PATH, OUT_EXE, OUT_DIR, ICON_SRC);
    if (!fs.existsSync(SHORTCUT_PATH)) {
      throw new Error(`Failed to create shortcut: ${SHORTCUT_PATH}`);
    }
    console.log(`[package:exe] Created shortcut: ${SHORTCUT_PATH}`);
  }

  const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(2);
  console.log(`[package:exe] SUCCESS in ${elapsedSec}s -> ${OUT_EXE}`);
}

main().catch((err) => {
  console.error('[package:exe] FAILED:', err?.stack || err);
  process.exit(1);
});
