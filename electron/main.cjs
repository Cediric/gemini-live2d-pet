'use strict';

const {
  app,
  BrowserWindow,
  Menu,
  Tray,
  ipcMain,
  nativeImage,
  screen,
  session,
  globalShortcut,
  dialog,
  shell,
} = require('electron');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const {
  MIN_PET_WIDTH,
  MAX_PET_WIDTH,
  DEFAULT_MARGIN,
  validateBoundsOnDisplays,
  scaleBoundsFromBottomCenter,
  scaleBoundsFromTopLeft,
} = require('./petBounds.cjs');
const {
  createPlatformInput,
  resolveLockedPassthroughState,
  shouldForwardLockedMouseEvents,
} = require('./petInput.cjs');

const { createConfigStore } = require('./services/configStore.cjs');
const { createSharedMemoryService } = require('./services/sharedMemoryService.cjs');
const { createScreenVisionService } = require('./services/screenVisionService.cjs');
const { createTtsService } = require('./services/ttsService.cjs');
const {
  createDesktopWorldService,
  readDroppedFile,
  normalizeOutfitId,
} = require('./services/desktopWorldService.cjs');
const { createAcpClientService } = require('./services/acpClientService.cjs');
const { createGeminiBrainService } = require('./services/geminiBrainService.cjs');
const { createProactiveScheduler } = require('./services/proactiveScheduler.cjs');

const BLOCKED_DROP_FILENAME_RE =
  /(^|[/\\])(\.env(\..+)?|secrets\.local\.json|credentials\.json|id_rsa(\.pub)?|id_ed25519(\.pub)?|.*\.(pem|key|p12|pfx|kdbx|keystore))$/i;

const WORLD_EVENTS_DND_SUPPRESSED = new Set([
  'power_ac',
  'power_battery',
  'low_battery',
  'high_load',
  'music_started',
  'circadian_shift',
  'clipboard_offer',
  'perch_arrived',
  'focus_started',
  'focus_midpoint',
  'focus_completed',
  'app_switched',
  'outfit_changed',
  'approached_cursor',
  'auto_privacy_on',
  'auto_privacy_off',
  'auto_yield_on',
  'auto_yield_off',
  'tea_break',
  'study_companion',
  'stretch_suggest',
  'auto_diary_written',
  'minigame_invite',
  'window_hopped',
  'window_minimized',
  'close_btn_tease',
  'ceiling_swing_started',
  'taskbar_daydream',
  'goofy_tease_moment',
  'bottom_loli_sit',
]);

const WORLD_EVENTS_ROUTED_TO_BRAIN = new Set([
  'floor_collapsed',
  'perch_arrived',
  'soft_landing',
  'edge_peek_spotted',
  'cursor_caught',
  'power_ac',
  'power_battery',
  'low_battery',
  'high_load',
  'music_started',
  'circadian_shift',
  'clipboard_offer',
  'focus_started',
  'focus_midpoint',
  'focus_completed',
  'affection_level_up',
  'summoned_to_cursor',
  'reminder_due',
  'app_switched',
  'outfit_changed',
  'starlight_levitate',
  'approached_cursor',
  'auto_privacy_on',
  'auto_privacy_off',
  'auto_yield_on',
  'auto_yield_off',
  'tea_break',
  'study_companion',
  'stretch_suggest',
  'auto_diary_written',
  'minigame_invite',
  'drag_snapped_window',
  'window_hopped',
  'window_coaster',
  'window_minimized',
  'close_btn_tease',
  'ceiling_swing_started',
  'sneak_nap_caught',
  'taskbar_daydream',
  'goofy_tease_moment',
]);

const WORLD_EVENTS_ALWAYS_LOCAL = new Set([
  'outfit_changed',
  'ceiling_swing_started',
  'sneak_nap_caught',
  'taskbar_daydream',
  'goofy_tease_moment',
  'bottom_loli_sit',
]);

const LOCAL_OUTFIT_REACTIONS = Object.freeze({
  starlight_idol: {
    name: '星辉原典·偶像礼服',
    speech: '换回星辉偶像礼服啦！今天也要在桌面闪闪发光地陪着主人喵 ✦',
    expression: 'starry_burst',
    behavior: 'happy_bounce',
    action: 'idol_dance',
    vfx: 'stars',
  },
  starlight_hoodie: {
    name: '星夜极客·猫耳连帽卫衣',
    speech: '套上软乎乎的猫耳连帽卫衣咯！写代码还是摸鱼我都随时在线陪跑喵～',
    expression: 'coding',
    behavior: 'coding_cheer',
    action: 'wave',
    vfx: 'sparkle',
  },
  astral_pajamas: {
    name: '星云软绵·猫爪睡衣',
    speech: '换上星云猫爪睡衣啦～软绵绵的超舒服，主人累了就靠过来歇会儿喵 ♪',
    expression: 'love',
    behavior: 'shy_fidget',
    action: 'cat_stretch',
    vfx: 'hearts',
  },
  prism_sailor: {
    name: '双子星院·水手制服',
    speech: '双子星院水手制服换装完成！是不是超有元气学妹的感觉呀主人 ✦',
    expression: 'happy',
    behavior: 'happy_bounce',
    action: 'wink_pose',
    vfx: 'sparkle',
  },
  celestial_maid: {
    name: '星尘茶会·星空女仆装',
    speech: '欢迎回来，主人！星空女仆装就位～今天想喝星光奶茶还是吃马卡龙呢 ♡',
    expression: 'love',
    behavior: 'happy_bounce',
    action: 'wave',
    vfx: 'hearts',
  },
  nebula_winter: {
    name: '极光星绒·毛领斗篷',
    speech: '披上暖烘烘的极光毛领斗篷啦～主人也要注意保暖别着凉哦喵 ❄️',
    expression: 'happy',
    behavior: 'petting_enjoy',
    action: 'shy_wiggle',
    vfx: 'sparkle',
  },
  starlight_barefoot: {
    name: '星海赤足·轻纱连衣裙',
    speech: '换上星海轻纱连衣裙、光着小脚丫咯～凉凉的星尘触感好轻盈呀喵 🌊',
    expression: 'shy',
    behavior: 'shy_fidget',
    action: 'wink_pose',
    vfx: 'stars',
  },
  cozy_knit_barefoot: {
    name: '软萌赤足·星云针织毛衣',
    speech: '套上宽宽软软的星云针织毛衣啦～赤着脚窝在屏幕边陪主人最放松了喵 ♡',
    expression: 'love',
    behavior: 'petting_enjoy',
    action: 'cat_stretch',
    vfx: 'hearts',
  },
});

const WARDROBE_OUTFITS = [
  { id: 'starlight_idol', label: '✨ 星辉原典 · 偶像礼服' },
  { id: 'starlight_hoodie', label: '💻 星夜极客 · 猫耳连帽卫衣' },
  { id: 'astral_pajamas', label: '🌙 星云软绵 · 猫爪睡衣' },
  { id: 'prism_sailor', label: '🎀 双子星院 · 水手制服' },
  { id: 'celestial_maid', label: '☕ 星尘茶会 · 星空女仆装' },
  { id: 'nebula_winter', label: '❄️ 极光星绒 · 毛领斗篷' },
  { id: 'starlight_barefoot', label: '🌊 星海赤足 · 轻纱连衣裙' },
  { id: 'cozy_knit_barefoot', label: '🧶 软萌赤足 · 星云针织毛衣' },
];

const ACTIVITY_CALMNESS_OPTIONS = [
  { id: 'calm', label: '🌿 乖巧安静 (默认)' },
  { id: 'normal', label: '✨ 适中陪伴' },
  { id: 'lively', label: '⚡ 活泼好动' },
];

const QUICK_TREATS = [
  { id: 'dried_fish', label: '🐟 小鱼干 (香脆星光小鱼干)' },
  { id: 'star_macaron', label: '🧁 星辉马卡龙' },
  { id: 'iced_americano', label: '🧊 双子冰美式' },
  { id: 'starlight_milk', label: '🥛 温热星光奶' },
];

// ---------------------------------------------------------------------------
// Paths, CLI flags, constants
// ---------------------------------------------------------------------------

const APP_ROOT = app.isPackaged ? app.getAppPath() : path.resolve(__dirname, '..');
const DIST_DIR = path.join(APP_ROOT, 'dist');

function resolveWritableUserDataRoot() {
  if (!app.isPackaged) {
    return APP_ROOT;
  }
  const portableDir = path.dirname(app.getPath('exe'));
  try {
    const testDataDir = path.join(portableDir, 'data');
    fs.mkdirSync(testDataDir, { recursive: true });
    const probeFile = path.join(testDataDir, `.write_probe_${process.pid}.tmp`);
    fs.writeFileSync(probeFile, 'ok', 'utf8');
    fs.unlinkSync(probeFile);
    return portableDir;
  } catch {
    return app.getPath('userData');
  }
}

const USER_DATA_ROOT = resolveWritableUserDataRoot();
const DATA_DIR = path.join(USER_DATA_ROOT, 'data');
const BOUNDS_FILE = path.join(DATA_DIR, 'pet-bounds.json');

const GEMINI_DEFAULT_WIDTH = 460;
const GEMINI_DEFAULT_HEIGHT = 680;
const GEMINI_ASPECT_RATIO = GEMINI_DEFAULT_WIDTH / GEMINI_DEFAULT_HEIGHT;

const CONSOLE_DEFAULT_WIDTH = 500;
const CONSOLE_DEFAULT_HEIGHT = 740;
const CONSOLE_MIN_WIDTH = 420;
const CONSOLE_MIN_HEIGHT = 580;

const QUICK_EXPRESSIONS = [
  { id: 'happy', label: '开心' },
  { id: 'starry_burst', label: '星辉爆发' },
  { id: 'love', label: '心动享受' },
  { id: 'curious', label: '歪头好奇' },
  { id: 'coding', label: '认真陪跑' },
  { id: 'pouty', label: '委屈嘟嘴' },
  { id: 'teasing', label: '俏皮吐槽' },
  { id: 'sleepy', label: '困倦' },
  { id: 'default', label: '默认' },
];

const QUICK_ACTIONS = [
  { id: 'wave', label: '👋 挥手打招呼', speech: '主人好呀！随时听候差遣喵 ✦' },
  { id: 'happy_jump', label: '✨ 开心蹦跳', speech: '好耶！能陪着主人超开心的喵 ✦' },
  { id: 'idol_dance', label: '💃 星光偶像舞', speech: '啦啦啦~ 给主人跳支星光节拍舞喵 ♪' },
  { id: 'cat_stretch', label: '🐱 猫猫伸懒腰', speech: '呼啊——陪主人久了伸个大懒腰真舒服喵~' },
  { id: 'magic_cast', label: '🪄 星辰魔法施法', speech: '双子星芒汇聚！帮主人施放灵感加速魔法喵 ✦' },
  { id: 'wink_pose', label: '😉 俏皮 Wink 摆拍', speech: '给主人的专属星光 Wink~ 接住啦 ♡' },
  { id: 'shy_wiggle', label: '😳 害羞扭捏', speech: '主、主人别一直盯着我看啦喵///' },
  { id: 'pout_huff', label: '😤 叉腰鼓腮生闷气', speech: '哼！主人欺负人，要哄我才行喵！' },
  { id: 'screen_peek', label: '🔍 凑近贴屏观察', speech: '凑近瞅瞅…主人在看什么好东西呀？' },
  { id: 'sleepy_nod', label: '😴 犯困打瞌睡', speech: 'zzZ… 主人先忙，我稍微眯一小会儿喵…' },
  { id: 'surprised_jump', label: '💥 炸毛吓一跳', speech: '呜哇！吓得尾巴毛都炸起来啦喵！' },
  { id: 'dizzy_shake', label: '💫 转圈晕乎乎', speech: '呜呜呜…天旋地转啦，看到好多星星喵…' },
];

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.cjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.task': 'application/octet-stream',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
};

function getArgValue(prefix, fallback = '') {
  const match = process.argv.find((arg) => arg.startsWith(prefix));
  return match ? match.slice(prefix.length) : fallback;
}

const CLI_URL = getArgValue('--url=', '').replace(/\/+$/, '');
const CLI_PROD = process.argv.includes('--prod');
const CLI_BACKGROUND =
  process.argv.includes('--background') || process.argv.includes('--hidden');

if (process.platform === 'win32' && typeof app.setAppUserModelId === 'function') {
  app.setAppUserModelId('com.gemini.live2d.pet');
}

// Single instance lock
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
  process.exit(0);
}

try {
  fs.mkdirSync(DATA_DIR, { recursive: true });
} catch {
  // Ignore directory creation errors if already present
}

// ---------------------------------------------------------------------------
// Native Win32 / cross-platform cursor & modifier FFI (koffi)
// ---------------------------------------------------------------------------

const platformInput = createPlatformInput();
const lockedForwardFallback = shouldForwardLockedMouseEvents({
  platform: process.platform,
  hasNativeControlPolling: platformInput.hasControlPolling,
});

// ---------------------------------------------------------------------------
// Global runtime state
// ---------------------------------------------------------------------------

let baseUrl = CLI_URL || 'http://127.0.0.1:5179';
let staticServer = null;

let petWin = null;
let consoleWin = null;
let tray = null;

let cursorTimer = null;
let gestureTimer = null;
let saveBoundsTimer = null;

let isQuitting = false;
let cleanedUp = false;

let currentPassthrough = true;
let currentForward = true;
let lastCtrlUnlockArmed = false;

let dragState = null;
let resizeState = null;
let isAutonomousMoving = false;
let lastFloorCollapsedAt = 0;
let lastFocusActiveForTray = false;
let suppressOutfitReply = { outfitId: '', until: 0 };
let suppressTeaBreakReplyUntil = 0;
let outfitCueTimer = null;
let outfitEventDispatchSeq = 0;
let proactiveVisionInFlight = false;
let eveningDiaryInFlight = false;

const runtimeState = {
  visible: !CLI_BACKGROUND,
  clickThroughLocked: false,
  autoPrivacyActive: false,
  autoYieldActive: false,
  activeConsoleTab: 'chat',
};

// Backend services
let configStore = null;
let memoryService = null;
let visionService = null;
let ttsService = null;
let worldService = null;
let acpClientService = null;
let brainService = null;
let proactiveScheduler = null;

// ---------------------------------------------------------------------------
// Built-in Lightweight Local Static Server (serves <projectRoot>/dist)
// ---------------------------------------------------------------------------

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const normalizedRoot = path.resolve(rootDir);

    const server = http.createServer((req, res) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Method Not Allowed');
        return;
      }

      let pathname = '/';
      try {
        const parsed = new URL(req.url || '/', 'http://127.0.0.1');
        pathname = decodeURIComponent(parsed.pathname);
      } catch {
        res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Bad Request');
        return;
      }

      if (pathname === '/' || pathname === '') {
        pathname = '/index.html';
      }

      const relPath = pathname.replace(/^\/+/, '');
      let filePath = path.resolve(normalizedRoot, relPath);

      // Guard against path traversal outside dist/
      if (filePath !== normalizedRoot && !filePath.startsWith(normalizedRoot + path.sep)) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Forbidden');
        return;
      }

      fs.stat(filePath, (statErr, stats) => {
        if (!statErr && stats.isDirectory()) {
          filePath = path.join(filePath, 'index.html');
        }

        const serveFile = (target) => {
          fs.stat(target, (err2, st2) => {
            if (err2 || !st2.isFile()) {
              res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
              res.end('Not Found');
              return;
            }
            const ext = path.extname(target).toLowerCase();
            const contentType = MIME_TYPES[ext] || 'application/octet-stream';
            res.writeHead(200, {
              'Content-Type': contentType,
              'Content-Length': st2.size,
              'Cache-Control': 'no-cache',
              'Access-Control-Allow-Origin': '*',
            });
            if (req.method === 'HEAD') {
              res.end();
              return;
            }
            const stream = fs.createReadStream(target);
            stream.on('error', () => {
              if (!res.headersSent) {
                res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
              }
              res.end();
            });
            stream.pipe(res);
          });
        };

        if (statErr && !path.extname(filePath)) {
          serveFile(path.join(normalizedRoot, 'index.html'));
          return;
        }
        serveFile(filePath);
      });
    });

    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        reject(new Error('Failed to acquire local static server port'));
        return;
      }
      resolve({
        server,
        url: `http://127.0.0.1:${addr.port}`,
      });
    });
  });
}

async function resolveBaseUrl() {
  const distIndex = path.join(DIST_DIR, 'index.html');
  const shouldUseStaticServer =
    app.isPackaged || CLI_PROD || (!CLI_URL && fs.existsSync(distIndex));
  if (shouldUseStaticServer && fs.existsSync(distIndex)) {
    const started = await startStaticServer(DIST_DIR);
    staticServer = started.server;
    baseUrl = started.url;
    return baseUrl;
  }
  baseUrl = CLI_URL || 'http://127.0.0.1:5179';
  return baseUrl;
}

// ---------------------------------------------------------------------------
// Broadcast helpers & security origin check
// ---------------------------------------------------------------------------

function broadcast(channel, payload) {
  for (const target of [petWin, consoleWin]) {
    if (target && !target.isDestroyed() && !target.webContents.isDestroyed()) {
      target.webContents.send(channel, payload);
    }
  }
}

function broadcastExcept(senderWebContents, channel, payload) {
  for (const target of [petWin, consoleWin]) {
    if (
      target &&
      !target.isDestroyed() &&
      !target.webContents.isDestroyed() &&
      target.webContents !== senderWebContents
    ) {
      target.webContents.send(channel, payload);
    }
  }
}

function sendToWindow(targetWin, channel, payload) {
  if (targetWin && !targetWin.isDestroyed() && !targetWin.webContents.isDestroyed()) {
    targetWin.webContents.send(channel, payload);
  }
}

function isAllowedLocalOrigin(urlString) {
  if (!urlString) return false;
  try {
    const parsed = new URL(urlString);
    if (baseUrl) {
      const allowed = new URL(baseUrl);
      if (parsed.origin === allowed.origin) return true;
    }
    return (
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '::1'
    );
  } catch {
    return false;
  }
}

function setupMediaPermissions() {
  session.defaultSession.setPermissionCheckHandler((_wc, permission, requestingOrigin) => {
    if (
      (permission === 'media' || permission === 'mediaKeySystem') &&
      isAllowedLocalOrigin(requestingOrigin)
    ) {
      return true;
    }
    return false;
  });

  session.defaultSession.setPermissionRequestHandler((wc, permission, callback) => {
    const url = wc ? wc.getURL() : '';
    if (
      (permission === 'media' || permission === 'audioCapture' || permission === 'videoCapture') &&
      isAllowedLocalOrigin(url)
    ) {
      callback(true);
      return;
    }
    callback(false);
  });
}

// ---------------------------------------------------------------------------
// Bounds management (display-scaled default, persisted in data/pet-bounds.json)
// ---------------------------------------------------------------------------

function clampGeminiSize(width, maxHeight = null) {
  const safeW = Number.isFinite(width) ? width : GEMINI_DEFAULT_WIDTH;
  const maxWidthByHeight =
    Number.isFinite(maxHeight) && maxHeight > 0
      ? Math.max(MIN_PET_WIDTH, Math.floor(maxHeight * GEMINI_ASPECT_RATIO))
      : MAX_PET_WIDTH;
  const effectiveMaxW = Math.min(MAX_PET_WIDTH, maxWidthByHeight);
  const clampedW = Math.round(Math.max(MIN_PET_WIDTH, Math.min(effectiveMaxW, safeW)));
  const clampedH = Math.round(clampedW / GEMINI_ASPECT_RATIO);
  return { width: clampedW, height: clampedH };
}

function getWorkAreaForBounds(bounds) {
  try {
    const cx = Math.round((bounds?.x || 0) + (bounds?.width || GEMINI_DEFAULT_WIDTH) * 0.5);
    const cy = Math.round((bounds?.y || 0) + (bounds?.height || GEMINI_DEFAULT_HEIGHT) * 0.5);
    const display = screen.getDisplayNearestPoint({ x: cx, y: cy }) || screen.getPrimaryDisplay();
    if (display && display.workArea) return display.workArea;
  } catch {
    // Fallback to primary display below
  }
  try {
    return screen.getPrimaryDisplay().workArea;
  } catch {
    return { x: 0, y: 0, width: 1280, height: 720 };
  }
}

function computeDisplayScaledDefaultSize(workArea) {
  const area = workArea || { x: 0, y: 0, width: 1280, height: 720 };
  const targetHeight = Math.max(440, Math.min(560, Math.round(area.height * 0.54)));
  const targetWidth = Math.round(targetHeight * GEMINI_ASPECT_RATIO);
  return clampGeminiSize(targetWidth, Math.max(440, area.height - 2));
}

function clampBoundsAboveTaskbar(bounds, { allowTopOverhang = false, pose = '' } = {}) {
  const wa = getWorkAreaForBounds(bounds);
  const fitted = clampGeminiSize(bounds.width, Math.max(MIN_PET_WIDTH, wa.height - 2));
  const maxY = wa.y + wa.height - fitted.height - 2;
  const minY =
    pose === 'ceiling_swing'
      ? wa.y
      : allowTopOverhang
        ? wa.y - Math.round(fitted.height * 0.24)
        : wa.y;
  const safeY = Math.round(Math.max(minY, Math.min(maxY, bounds.y)));
  return {
    x: Math.round(bounds.x),
    y: safeY,
    width: fitted.width,
    height: fitted.height,
  };
}

function getGeminiDefaultBounds(primaryWorkArea) {
  const area = primaryWorkArea || { x: 0, y: 0, width: 1280, height: 720 };
  const margin = Number.isFinite(DEFAULT_MARGIN) ? DEFAULT_MARGIN : 24;
  const size = computeDisplayScaledDefaultSize(area);
  return {
    x: Math.max(area.x, Math.round(area.x + area.width - size.width - margin)),
    y: Math.max(area.y, Math.round(area.y + area.height - size.height - 2)),
    width: size.width,
    height: size.height,
  };
}

function getAllWorkAreas() {
  return screen.getAllDisplays().map((d) => d.workArea);
}

function loadValidatedBounds() {
  const primaryArea = screen.getPrimaryDisplay().workArea;
  try {
    const raw = fs.readFileSync(BOUNDS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      !Number.isFinite(parsed.x) ||
      !Number.isFinite(parsed.y) ||
      !Number.isFinite(parsed.width) ||
      !Number.isFinite(parsed.height)
    ) {
      return getGeminiDefaultBounds(primaryArea);
    }

    const workAreas = getAllWorkAreas();
    const validated = validateBoundsOnDisplays(parsed, workAreas, primaryArea);
    // Detect whether validateBoundsOnDisplays kept the saved position or reset to 340x460 default
    const keptSavedPosition =
      Math.abs(validated.x - Math.round(parsed.x)) <= 2 &&
      Math.abs(validated.y - Math.round(parsed.y)) <= 2;

    if (!keptSavedPosition) {
      return getGeminiDefaultBounds(primaryArea);
    }

    const wa = getWorkAreaForBounds({
      x: validated.x,
      y: validated.y,
      width: parsed.width,
      height: parsed.height,
    });
    // Right-size legacy oversized saved bounds (>72% of workArea height) so window-top perching works on laptops
    const normalized = clampGeminiSize(parsed.width, wa.height - 2);
    let targetW = normalized.width;
    let targetH = normalized.height;
    let targetX = validated.x;
    let targetY = validated.y;
    if (targetH > Math.round(wa.height * 0.72)) {
      const scaledDef = computeDisplayScaledDefaultSize(wa);
      const anchorCenterX = validated.x + parsed.width * 0.5;
      const anchorBottomY = Math.min(validated.y + parsed.height, wa.y + wa.height - 2);
      targetW = scaledDef.width;
      targetH = scaledDef.height;
      targetX = Math.round(anchorCenterX - targetW * 0.5);
      targetY = Math.round(anchorBottomY - targetH);
    }

    return clampBoundsAboveTaskbar(
      {
        x: targetX,
        y: targetY,
        width: targetW,
        height: targetH,
      },
      { allowTopOverhang: false }
    );
  } catch {
    return getGeminiDefaultBounds(primaryArea);
  }
}

function flushSaveBoundsNow() {
  if (saveBoundsTimer) {
    clearTimeout(saveBoundsTimer);
    saveBoundsTimer = null;
  }
  if (!petWin || petWin.isDestroyed()) return;
  if (worldService && typeof worldService.getState === 'function') {
    const ws = worldService.getState();
    if (
      ws &&
      (ws.state === 'edge_peeking' ||
        ws.state === 'dodging' ||
        ws.state === 'falling' ||
        ws.state === 'flying') &&
      fs.existsSync(BOUNDS_FILE)
    ) {
      return;
    }
  }
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const bounds = petWin.getBounds();
    fs.writeFileSync(BOUNDS_FILE, JSON.stringify(bounds, null, 2), 'utf8');
  } catch {
    // Ignore write errors on restricted paths
  }
}

function scheduleSaveBounds() {
  if (!petWin || petWin.isDestroyed()) return;
  if (saveBoundsTimer) clearTimeout(saveBoundsTimer);
  saveBoundsTimer = setTimeout(() => {
    saveBoundsTimer = null;
    flushSaveBoundsNow();
  }, 300);
}

function resetPetBounds() {
  if (!petWin || petWin.isDestroyed()) return;
  stopGestureLoop(false);
  const def = getGeminiDefaultBounds(screen.getPrimaryDisplay().workArea);
  petWin.setBounds(def, false);
  if (worldService) {
    if (typeof worldService.setUserDragging === 'function') {
      worldService.setUserDragging(false, def);
    }
    if (typeof worldService.commandHabitat === 'function') {
      worldService.commandHabitat('reset');
    }
  }
  scheduleSaveBounds();
}

function computeConsoleDockedBounds(width = CONSOLE_DEFAULT_WIDTH, height = CONSOLE_DEFAULT_HEIGHT) {
  const petBounds =
    petWin && !petWin.isDestroyed() ? petWin.getBounds() : loadValidatedBounds();
  const petCenter = {
    x: Math.round(petBounds.x + petBounds.width / 2),
    y: Math.round(petBounds.y + petBounds.height / 2),
  };
  const display = screen.getDisplayNearestPoint(petCenter) || screen.getPrimaryDisplay();
  const wa = display.workArea;

  const pad = 12;
  const gap = 16;
  const clampedW = Math.min(width, Math.max(CONSOLE_MIN_WIDTH, wa.width - pad * 2));
  const clampedH = Math.min(height, Math.max(CONSOLE_MIN_HEIGHT, wa.height - pad * 2));

  // Prefer docking neatly to the left of Gemini娘 so we never cover or clip her
  let x = petBounds.x - clampedW - gap;
  if (x < wa.x + pad) {
    const rightX = petBounds.x + petBounds.width + gap;
    if (rightX + clampedW <= wa.x + wa.width - pad) {
      x = rightX;
    } else {
      x = Math.max(wa.x + pad, Math.min(x, wa.x + wa.width - clampedW - pad));
    }
  }

  // Align bottom nicely with petWin, clamped inside monitor workArea
  let y = petBounds.y + petBounds.height - clampedH;
  if (y < wa.y + pad) {
    y = wa.y + pad;
  }
  if (y + clampedH > wa.y + wa.height - pad) {
    y = Math.max(wa.y + pad, wa.y + wa.height - clampedH - pad);
  }

  return {
    x: Math.round(x),
    y: Math.round(y),
    width: Math.round(clampedW),
    height: Math.round(clampedH),
  };
}

// ---------------------------------------------------------------------------
// Drag / Resize / Passthrough / 30Hz Global Cursor Tracking
// ---------------------------------------------------------------------------

function computeDragReleaseVelocity(prevDrag) {
  if (!prevDrag) return { vx: 0, vy: 0 };
  const nowMs = Date.now();
  const staleMs = nowMs - (prevDrag.lastMoveAt || 0);
  if (staleMs > 130) {
    return { vx: 0, vy: 0 };
  }

  let vx = prevDrag.vx || 0;
  let vy = prevDrag.vy || 0;
  const samples = Array.isArray(prevDrag.samples) ? prevDrag.samples : [];
  if (samples.length >= 2) {
    const newest = samples[samples.length - 1];
    let oldest = samples[0];
    for (let i = samples.length - 2; i >= 0; i -= 1) {
      oldest = samples[i];
      if (newest.t - oldest.t >= 60) break;
    }
    const spanSec = (newest.t - oldest.t) / 1000;
    if (spanSec >= 0.016) {
      vx = (newest.x - oldest.x) / spanSec;
      vy = (newest.y - oldest.y) / spanSec;
    }
  }

  return {
    vx: Math.max(-1400, Math.min(1400, Math.round(vx))),
    vy: Math.max(-900, Math.min(1200, Math.round(vy))),
  };
}

function stopGestureLoop(shouldSave = false) {
  if (gestureTimer) {
    clearInterval(gestureTimer);
    gestureTimer = null;
  }
  const prevDrag = dragState;
  const prevResize = resizeState;
  const hadGesture = Boolean(prevDrag || prevResize);
  dragState = null;
  resizeState = null;

  const currentBounds = petWin && !petWin.isDestroyed() ? petWin.getBounds() : null;

  if (prevDrag) {
    if (
      shouldSave &&
      currentBounds &&
      worldService &&
      typeof worldService.handleDropRelease === 'function'
    ) {
      const velocity = computeDragReleaseVelocity(prevDrag);
      try {
        worldService.handleDropRelease(currentBounds, velocity);
      } catch (err) {
        process.stderr.write(`[main] worldService.handleDropRelease failed: ${err?.message || err}\n`);
      }
    } else if (worldService && typeof worldService.setUserDragging === 'function') {
      worldService.setUserDragging(false, currentBounds);
    }
  } else if (prevResize) {
    if (worldService && typeof worldService.setUserDragging === 'function') {
      worldService.setUserDragging(false, currentBounds);
    }
  }

  if (shouldSave && hadGesture) {
    scheduleSaveBounds();
  }
}

function stepDragNow() {
  if (!petWin || petWin.isDestroyed() || !dragState) return;
  if (platformInput.hasLeftMousePolling && !platformInput.isLeftMousePressed()) {
    stopGestureLoop(true);
    return;
  }
  const cursor = screen.getCursorScreenPoint();
  if (cursor.x === dragState.lastCursorX && cursor.y === dragState.lastCursorY) return;
  const nowMs = Date.now();
  const dtSec = Math.max(0.008, (nowMs - (dragState.lastMoveAt || nowMs)) / 1000);
  const stepDx = cursor.x - dragState.lastCursorX;
  const stepDy = cursor.y - dragState.lastCursorY;
  dragState.vx = (dragState.vx || 0) * 0.4 + (stepDx / dtSec) * 0.6;
  dragState.vy = (dragState.vy || 0) * 0.4 + (stepDy / dtSec) * 0.6;
  dragState.lastMoveAt = nowMs;
  dragState.lastCursorX = cursor.x;
  dragState.lastCursorY = cursor.y;
  if (!Array.isArray(dragState.samples)) dragState.samples = [];
  dragState.samples.push({ x: cursor.x, y: cursor.y, t: nowMs });
  while (dragState.samples.length > 16 || (dragState.samples.length > 2 && nowMs - dragState.samples[0].t > 120)) {
    dragState.samples.shift();
  }
  const dx = cursor.x - dragState.startCursorX;
  const dy = cursor.y - dragState.startCursorY;
  petWin.setPosition(
    Math.round(dragState.startWinX + dx),
    Math.round(dragState.startWinY + dy),
    false
  );
}

function stepResizeNow() {
  if (!petWin || petWin.isDestroyed() || !resizeState) return;
  if (platformInput.hasLeftMousePolling && !platformInput.isLeftMousePressed()) {
    stopGestureLoop(true);
    return;
  }
  const cursor = screen.getCursorScreenPoint();
  if (cursor.x === resizeState.lastCursorX && cursor.y === resizeState.lastCursorY) return;
  resizeState.lastCursorX = cursor.x;
  resizeState.lastCursorY = cursor.y;
  const dx = cursor.x - resizeState.startCursorX;
  const dy = cursor.y - resizeState.startCursorY;
  const deltaWidth = Math.abs(dx) >= Math.abs(dy) ? dx : dy * GEMINI_ASPECT_RATIO;
  const scaled = scaleBoundsFromTopLeft(
    resizeState.startBounds,
    resizeState.startBounds.width + deltaWidth
  );
  const next = clampBoundsAboveTaskbar(
    {
      x: scaled.x,
      y: scaled.y,
      width: scaled.width,
      height: scaled.height,
    },
    { allowTopOverhang: false }
  );
  petWin.setBounds(next, false);
}

function setWindowIgnoreMouseEvents(passthrough, forward) {
  if (!petWin || petWin.isDestroyed()) return;
  if (passthrough === currentPassthrough && forward === currentForward) return;
  currentPassthrough = passthrough;
  currentForward = forward;
  if (passthrough) {
    if (forward) {
      petWin.setIgnoreMouseEvents(true, { forward: true });
    } else {
      petWin.setIgnoreMouseEvents(true);
    }
  } else {
    petWin.setIgnoreMouseEvents(false);
  }
}

function applyPassthrough(passthrough, rendererCtrlArmed = false) {
  if (!petWin || petWin.isDestroyed()) return;
  const next = resolveLockedPassthroughState({
    clickThroughLocked: runtimeState.clickThroughLocked,
    hasNativeControlPolling: platformInput.hasControlPolling,
    nativeCtrlArmed: lastCtrlUnlockArmed,
    rendererCtrlArmed,
    allowForwardFallback: lockedForwardFallback,
    requestedPassthrough: passthrough,
  });
  setWindowIgnoreMouseEvents(next.passthrough, next.forward);

  // Never lock out user clicks on semi-transparency: hovering Gemini娘 wakes opacity back to 1.0 immediately
  if (!next.passthrough && runtimeState.autoYieldActive) {
    setAutoYieldActive(false);
  }
}

function setAutoPrivacyActive(active) {
  const next = Boolean(active);
  if (runtimeState.autoPrivacyActive === next) return;
  runtimeState.autoPrivacyActive = next;
  const cfg = safeGetConfig();
  const effectiveBlindfold = Boolean(cfg.privacyBlindfold) || next;
  broadcast('pet:main-action', {
    type: 'privacy-blindfold-changed',
    payload: { enabled: effectiveBlindfold, auto: next },
  });
}

function setAutoYieldActive(active) {
  const next = Boolean(active);
  if (runtimeState.autoYieldActive === next) return;
  runtimeState.autoYieldActive = next;
  if (petWin && !petWin.isDestroyed()) {
    try {
      // Gentle fullscreen-only visual dim (0.72) while NEVER disabling hover-to-wake clickability
      petWin.setOpacity(next ? 0.72 : 1.0);
    } catch {
      // Ignore platforms without setOpacity support
    }
  }
  broadcast('pet:main-action', {
    type: 'auto-yield-changed',
    payload: { active: next },
  });
}

function setClickThroughLocked(locked, persistToConfig = true) {
  const next = Boolean(locked);
  runtimeState.clickThroughLocked = next;
  if (next) {
    stopGestureLoop(false);
    lastCtrlUnlockArmed = false;
  }
  if (petWin && !petWin.isDestroyed()) {
    const forward = next ? lockedForwardFallback : true;
    currentPassthrough = true;
    currentForward = forward;
    if (forward) {
      petWin.setIgnoreMouseEvents(true, { forward: true });
    } else {
      petWin.setIgnoreMouseEvents(true);
    }
  }

  if (persistToConfig && configStore) {
    const current = safeGetConfig();
    if (Boolean(current.clickThroughLocked) !== next) {
      // configStore.updateConfig automatically emits companion:config via its onChange callback
      safeUpdateConfig({ clickThroughLocked: next });
    }
  }

  rebuildTrayMenu();
  broadcast('pet:main-action', { type: 'lock-changed', payload: { locked: next } });
}

function setPetVisible(visible) {
  if (!petWin || petWin.isDestroyed()) return;
  const next = Boolean(visible);
  runtimeState.visible = next;
  if (next) {
    petWin.showInactive();
    petWin.setAlwaysOnTop(true, 'floating');
    startCursorPolling();
  } else {
    stopGestureLoop(false);
    lastCtrlUnlockArmed = false;
    if (runtimeState.clickThroughLocked) {
      setWindowIgnoreMouseEvents(true, lockedForwardFallback);
    }
    petWin.hide();
    stopCursorPolling();
  }
  rebuildTrayMenu();
  broadcast('pet:main-action', { type: 'visibility-changed', payload: { visible: next } });
}

function startCursorPolling() {
  if (cursorTimer) return;
  cursorTimer = setInterval(() => {
    if (!petWin || petWin.isDestroyed() || !petWin.isVisible() || petWin.webContents.isDestroyed()) {
      return;
    }

    const cursor = screen.getCursorScreenPoint();
    const bounds = petWin.getBounds();
    const display = screen.getDisplayNearestPoint(cursor) || screen.getPrimaryDisplay();
    const radius = Math.max(display.bounds.width * 0.42, 480);

    const centerX = bounds.x + bounds.width * 0.5;
    const centerY = bounds.y + bounds.height * 0.4;
    let nx = Math.max(-1, Math.min(1, (cursor.x - centerX) / radius));
    let ny = Math.max(-1, Math.min(1, -(cursor.y - centerY) / (radius * 0.78)));

    const localX = cursor.x - bounds.x;
    const localY = cursor.y - bounds.y;
    const inside =
      localX >= 0 && localY >= 0 && localX < bounds.width && localY < bounds.height;

    const cfg = safeGetConfig();
    if (cfg && cfg.gazeFollowGlobalCursor === false && !inside) {
      nx = 0;
      ny = 0;
    }

    let ctrlDown = false;
    if (platformInput.hasControlPolling) {
      ctrlDown = inside && platformInput.isControlPressed();
      const ctrlUnlockArmed = runtimeState.clickThroughLocked && ctrlDown;
      if (lastCtrlUnlockArmed && !ctrlUnlockArmed && runtimeState.clickThroughLocked) {
        setWindowIgnoreMouseEvents(true, lockedForwardFallback);
      }
      lastCtrlUnlockArmed = ctrlUnlockArmed;
    } else if (!inside && runtimeState.clickThroughLocked) {
      setWindowIgnoreMouseEvents(true, lockedForwardFallback);
    }

    petWin.webContents.send('pet:cursor-tick', {
      inside,
      nx,
      ny,
      ctrlDown,
      screenX: cursor.x,
      screenY: cursor.y,
    });
  }, 33);
}

function stopCursorPolling() {
  if (!cursorTimer) return;
  clearInterval(cursorTimer);
  cursorTimer = null;
}

// ---------------------------------------------------------------------------
// Backend services wiring & safe adapters
// ---------------------------------------------------------------------------

function safeGetConfig() {
  if (!configStore) return {};
  if (typeof configStore.getConfig === 'function') return configStore.getConfig();
  return {};
}

function safeGetPublicConfig() {
  if (!configStore) return {};
  if (typeof configStore.getPublicConfig === 'function') return configStore.getPublicConfig();
  return safeGetConfig();
}

function safeUpdateConfig(patch) {
  if (!configStore || typeof configStore.updateConfig !== 'function') {
    return {};
  }
  const updated = configStore.updateConfig(patch || {});
  if (visionService && typeof visionService.onConfigUpdated === 'function') {
    visionService.onConfigUpdated(updated);
  }
  if (worldService && typeof worldService.onConfigUpdated === 'function') {
    worldService.onConfigUpdated(updated);
  }
  if (proactiveScheduler && typeof proactiveScheduler.onConfigUpdated === 'function') {
    proactiveScheduler.onConfigUpdated(updated);
  }
  return updated;
}

function safeGetWorldState() {
  if (worldService && typeof worldService.getState === 'function') {
    return worldService.getState();
  }
  return null;
}

function safeGetHabitat() {
  if (worldService && typeof worldService.getHabitatPayload === 'function') {
    return worldService.getHabitatPayload();
  }
  return null;
}

function getDisplaysForWorld() {
  try {
    const primaryId = screen.getPrimaryDisplay().id;
    return screen.getAllDisplays().map((d) => ({
      id: String(d.id),
      bounds: d.bounds,
      workArea: d.workArea,
      primary: d.id === primaryId,
    }));
  } catch {
    return [];
  }
}

function handleWorldMoveCommand(moveCmd) {
  if (!moveCmd || !petWin || petWin.isDestroyed()) return;
  if (!runtimeState.visible || !petWin.isVisible()) return;
  if (dragState || resizeState) return;
  if (!Number.isFinite(moveCmd.x) || !Number.isFinite(moveCmd.y)) return;

  const [curX, curY] = petWin.getPosition();
  const [curW, curH] = petWin.getSize();
  const nextX = Math.round(moveCmd.x);
  const wa = getWorkAreaForBounds({ x: nextX, y: moveCmd.y, width: curW, height: curH });
  const allowTopOverhang =
    moveCmd.pose === 'sit_edge' ||
    moveCmd.pose === 'loli_sit' ||
    moveCmd.pose === 'loli_sit_barefoot' ||
    moveCmd.pose === 'peek_top' ||
    moveCmd.pose === 'sleep_curl' ||
    moveCmd.pose === 'fly_dash' ||
    moveCmd.state === 'flying' ||
    moveCmd.state === 'perching' ||
    moveCmd.state === 'watching_top';
  const isHighTopClearance =
    moveCmd.pose === 'loli_sit' ||
    moveCmd.pose === 'loli_sit_barefoot' ||
    moveCmd.pose === 'fly_dash' ||
    moveCmd.state === 'flying';
  const minTopY =
    moveCmd.pose === 'ceiling_swing'
      ? wa.y
      : isHighTopClearance
        ? wa.y - Math.round(curH * 0.34)
        : allowTopOverhang
          ? wa.y - Math.round(curH * 0.24)
          : wa.y - Math.round(curH * 0.06);
  const maxFloorY = wa.y + wa.height - curH - 2;
  const nextY = Math.max(minTopY, Math.min(Math.round(moveCmd.y), maxFloorY));
  if (nextX === curX && nextY === curY) return;

  isAutonomousMoving = true;
  try {
    // Pure (x, y) position move via setPosition avoids Windows 11 DWM swapchain re-layout stutter at 60Hz
    petWin.setPosition(nextX, nextY, false);
  } catch {
    // Ignore transient Win32 move errors
  } finally {
    isAutonomousMoving = false;
  }
}

function safeNormalizeOutfitId(rawId, fallback = 'starlight_idol') {
  if (typeof normalizeOutfitId === 'function') {
    return normalizeOutfitId(rawId, fallback);
  }
  const s = typeof rawId === 'string' ? rawId.trim() : '';
  return s || fallback;
}

function getLocalDateStr(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function safeGetApiUsage() {
  const cfg = safeGetConfig();
  const rawBudget = cfg && cfg.dailyApiCallBudget !== undefined ? Number(cfg.dailyApiCallBudget) : 30;
  const budget = Number.isFinite(rawBudget) ? Math.max(0, Math.min(500, Math.round(rawBudget))) : 30;
  const costSaverMode = cfg.apiCostSaverMode !== false;
  const today = getLocalDateStr();

  if (brainService && typeof brainService.getApiUsage === 'function') {
    try {
      const usage = brainService.getApiUsage();
      if (usage && typeof usage === 'object') {
        const used = Math.max(0, Math.round(Number(usage.used ?? usage.count ?? 0) || 0));
        const effectiveBudget =
          usage.budget !== undefined && Number.isFinite(Number(usage.budget))
            ? Math.max(0, Math.min(500, Math.round(Number(usage.budget))))
            : budget;
        const effectiveSaver =
          usage.costSaverMode !== undefined ? Boolean(usage.costSaverMode) : costSaverMode;
        return {
          date: typeof usage.date === 'string' && usage.date ? usage.date : today,
          used,
          budget: effectiveBudget,
          remaining: effectiveBudget === 0 ? null : Math.max(0, effectiveBudget - used),
          costSaverMode: effectiveSaver,
        };
      }
    } catch {
      // fall through to disk fallback
    }
  }

  let used = 0;
  try {
    const usagePath = path.join(DATA_DIR, 'api_usage.json');
    if (fs.existsSync(usagePath)) {
      const parsed = JSON.parse(fs.readFileSync(usagePath, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        if (parsed.date === today) {
          used = Math.max(0, Math.round(Number(parsed.used ?? parsed.count ?? 0) || 0));
        } else if (parsed.byDate && typeof parsed.byDate[today] === 'number') {
          used = Math.max(0, Math.round(parsed.byDate[today]));
        }
      }
    }
  } catch {
    // ignore read error
  }

  return {
    date: today,
    used,
    budget,
    remaining: budget === 0 ? null : Math.max(0, budget - used),
    costSaverMode,
  };
}

function isApiBudgetExhausted() {
  const usage = safeGetApiUsage();
  return usage.budget > 0 && usage.used >= usage.budget;
}

function buildLocalOutfitReactionReply(outfitId, { previousOutfitId = '', reason = 'manual_pick' } = {}) {
  const normalized = safeNormalizeOutfitId(outfitId, 'starlight_idol');
  const spec = LOCAL_OUTFIT_REACTIONS[normalized] || LOCAL_OUTFIT_REACTIONS.starlight_idol;
  const sameOutfit = previousOutfitId && previousOutfitId === normalized;
  const speech = sameOutfit
    ? `现在身上穿的就是「${spec.name}」哦～主人很喜欢这套穿搭嘛 ♡`
    : spec.speech;
  return {
    id: `outfit_${Date.now().toString(36)}`,
    speech,
    thought: `现在穿着「${spec.name}」(${normalized})，要好好记住给主人看呀`,
    expression: spec.expression,
    behavior: spec.behavior,
    action: spec.action,
    vfx: spec.vfx,
    outfit: normalized,
    moodDelta: sameOutfit ? 1 : 2,
    affectionDelta: sameOutfit ? 0 : 1,
    energyDelta: 0,
    memoriesSaved: [],
    usedApi: false,
    modelUsed: 'local-outfit-reflex',
    ttsSource: 'builtin',
    trigger: `world:outfit_changed:${normalized}:${reason}`,
    timestamp: new Date().toISOString(),
  };
}

function recordOutfitAwarenessInMemory(outfitId, { autonomous = false, reason = 'manual_pick' } = {}) {
  if (!memoryService) return;
  const normalized = safeNormalizeOutfitId(outfitId, 'starlight_idol');
  const spec = LOCAL_OUTFIT_REACTIONS[normalized] || LOCAL_OUTFIT_REACTIONS.starlight_idol;
  if (typeof memoryService.recordWorldMoment === 'function') {
    try {
      memoryService.recordWorldMoment({
        eventType: 'outfit_changed',
        label: autonomous ? '自主按场景换装' : '换装穿搭',
        note: `当前穿着「${spec.name}」(${reason})`,
      });
    } catch {
      // ignore memory write error
    }
  }
}

function scheduleContextOutfitCue(trigger, meta = {}, delayMs = 4500) {
  const cfg = safeGetConfig();
  if (cfg.autoOutfitEnabled !== true) return;
  if (!worldService || typeof worldService.notifyContextOutfitCue !== 'function') return;
  if (outfitCueTimer) {
    clearTimeout(outfitCueTimer);
    outfitCueTimer = null;
  }
  outfitCueTimer = setTimeout(() => {
    outfitCueTimer = null;
    if (isQuitting || !worldService) return;
    if (safeGetConfig().autoOutfitEnabled !== true) return;
    try {
      worldService.notifyContextOutfitCue(trigger, meta);
    } catch {
      // Ignore autonomous outfit cue errors
    }
  }, delayMs);
}

function syncOutfitFromReply(reply, { autonomous = false, reason = 'chat_request' } = {}) {
  if (!reply || typeof reply.outfit !== 'string' || !reply.outfit.trim()) return;
  // Never autonomously change outfit when autoOutfitEnabled is OFF (only allow explicit user chat requests)
  if (autonomous && safeGetConfig().autoOutfitEnabled !== true) return;
  const targetId = safeNormalizeOutfitId(reply.outfit, 'starlight_idol');
  suppressOutfitReply = { outfitId: targetId, until: Date.now() + 1800 };

  let emittedByWorld = false;
  if (worldService && typeof worldService.setOutfit === 'function') {
    try {
      const res = worldService.setOutfit(targetId, { autonomous: Boolean(autonomous), reason });
      emittedByWorld = Boolean(res && res.changed);
    } catch {
      emittedByWorld = false;
    }
  }
  const curCfg = safeGetConfig();
  if (safeNormalizeOutfitId(curCfg.activeOutfitId, 'starlight_idol') !== targetId) {
    safeUpdateConfig({ activeOutfitId: targetId });
  }
  recordOutfitAwarenessInMemory(targetId, { autonomous: Boolean(autonomous), reason });

  if (!emittedByWorld) {
    broadcast('pet:outfit-change', {
      outfitId: targetId,
      autonomous: Boolean(autonomous),
      reason,
    });
  }
  rebuildTrayMenu();
}

function executeSetOutfit(outfitId, opts = {}) {
  const raw = typeof outfitId === 'string' ? outfitId.trim() : '';
  if (!raw || raw === 'auto' || raw === 'random') {
    return executeWorldCommand('change_outfit', {
      outfitId: 'auto',
      autonomous: false,
      reason: opts.reason || 'user_surprise_pick',
    });
  }

  const normalized = safeNormalizeOutfitId(raw, 'starlight_idol');
  const isAutonomous = Boolean(opts.autonomous);
  const reason = opts.reason || 'manual_pick';
  const previousOutfitId = safeNormalizeOutfitId(
    (safeGetWorldState() && safeGetWorldState().activeOutfitId) || safeGetConfig().activeOutfitId,
    'starlight_idol'
  );

  // Guard autonomous swaps when autoOutfitEnabled is OFF, while ALWAYS allowing manual user picks
  if (isAutonomous && safeGetConfig().autoOutfitEnabled !== true) {
    return {
      ok: false,
      skipped: true,
      changed: false,
      outfitId: previousOutfitId,
      reason: 'auto_outfit_disabled',
      snapshot: safeGetWorldState(),
    };
  }

  if (!runtimeState.visible) {
    setPetVisible(true);
  }
  if (proactiveScheduler && typeof proactiveScheduler.notifyUserInteraction === 'function') {
    proactiveScheduler.notifyUserInteraction();
  }

  const seqBefore = outfitEventDispatchSeq;
  let res = null;
  if (worldService && typeof worldService.setOutfit === 'function') {
    res = worldService.setOutfit(normalized, {
      autonomous: isAutonomous,
      reason,
    });
  } else {
    res = {
      ok: true,
      changed: normalized !== previousOutfitId,
      outfitId: normalized,
      previousOutfitId,
      snapshot: safeGetWorldState(),
    };
  }

  // Always guarantee configStore + memoryService stay synchronized on manual outfit changes
  const curCfg = safeGetConfig();
  if (safeNormalizeOutfitId(curCfg.activeOutfitId, 'starlight_idol') !== normalized) {
    safeUpdateConfig({ activeOutfitId: normalized });
  }
  recordOutfitAwarenessInMemory(normalized, { autonomous: isAutonomous, reason });

  const emittedOutfitEvent = outfitEventDispatchSeq > seqBefore;
  if (!emittedOutfitEvent) {
    const spec = LOCAL_OUTFIT_REACTIONS[normalized] || LOCAL_OUTFIT_REACTIONS.starlight_idol;
    broadcast('pet:outfit-change', {
      outfitId: normalized,
      previousOutfitId,
      autonomous: isAutonomous,
      reason,
    });
    if (!isAutonomous) {
      // Trigger 0-cost local outfit-aware reaction even when autoOutfitEnabled === false or worldService didn't emit
      void handleWorldEventFromService({
        id: `manual_outfit_${Date.now().toString(36)}`,
        type: 'outfit_changed',
        timestamp: new Date().toISOString(),
        outfitId: normalized,
        previousOutfitId,
        outfitLabelZh: spec.name,
        autonomous: false,
        reason,
        allowApi: false,
        forceLocal: true,
        worldState: safeGetWorldState(),
      });
    }
  } else if (memoryService && typeof memoryService.getSnapshot === 'function') {
    broadcast('companion:memory', memoryService.getSnapshot());
  }

  rebuildTrayMenu();
  return res;
}

async function handleProactiveVisionDue() {
  if (proactiveVisionInFlight) return;
  if (!brainService || typeof brainService.observeScreen !== 'function') return;
  const cfg = safeGetConfig();
  if (
    cfg.autoProactiveVision !== true ||
    cfg.screenVisionEnabled === false ||
    cfg.doNotDisturb ||
    cfg.privacyBlindfold ||
    runtimeState.autoPrivacyActive ||
    !runtimeState.visible
  ) {
    return;
  }
  proactiveVisionInFlight = true;
  try {
    // desktopWorldService throttles window-switch proactive vision (~28% chance, 8-min cooldown),
    // and brainService.observeScreen enforces dailyApiCallBudget with 0-cost local fallback when full.
    const reply = await brainService.observeScreen('', 'proactive_vision');
    if (reply) {
      if (reply.outfit && cfg.autoOutfitEnabled === true) {
        syncOutfitFromReply(reply, { autonomous: true, reason: 'vision' });
      }
      broadcast('companion:proactive-reply', reply);
    }
  } catch (err) {
    process.stderr.write(`[main] auto proactive vision failed: ${err?.message || err}\n`);
  } finally {
    proactiveVisionInFlight = false;
  }
}

async function handleEveningDiaryDue(evt) {
  if (eveningDiaryInFlight) return;
  if (!brainService || typeof brainService.generateDailyDiary !== 'function') return;
  eveningDiaryInFlight = true;
  try {
    const cfg = safeGetConfig();
    const allowApi = cfg.apiCostSaverMode === false && !isApiBudgetExhausted();
    let diary = null;
    if (allowApi) {
      diary = await brainService.generateDailyDiary({ allowApi: true, reason: 'evening_diary' });
    } else if (memoryService && typeof memoryService.addDiary === 'function') {
      const today = getLocalDateStr();
      const existing =
        typeof memoryService.getDiaries === 'function'
          ? memoryService.getDiaries().find((d) => d.date === today)
          : null;
      if (existing) {
        diary = existing;
      } else {
        const vitals = safeGetVitals() || { streakDays: 1, mood: 80, affectionLevel: 1, affectionTitle: '初遇星光' };
        const userName = cfg.userName || '主人';
        diary = memoryService.addDiary({
          date: today,
          summary: `今天是和${userName}连续相伴的第 ${vitals.streakDays || 1} 天，乖乖守在桌面陪伴忙碌的一天，晚安也要早点休息喵～`,
          moodTag: (vitals.mood || 80) >= 80 ? '星辉满格' : '星光微暖',
          highlights: [`在桌面安静陪伴${userName}，羁绊 Lv.${vitals.affectionLevel || 1}「${vitals.affectionTitle || '初遇星光'}」`],
        });
      }
    }
    if (memoryService && typeof memoryService.getSnapshot === 'function') {
      broadcast('companion:memory', memoryService.getSnapshot());
    }
    if (
      diary &&
      runtimeState.visible &&
      !cfg.doNotDisturb &&
      typeof brainService.handleWorldEvent === 'function'
    ) {
      const reply = await brainService.handleWorldEvent({
        type: 'auto_diary_written',
        diary,
        allowApi: false,
        forceLocal: true,
        worldState: evt && evt.worldState ? evt.worldState : safeGetWorldState(),
      });
      if (reply) {
        broadcast('companion:proactive-reply', reply);
      }
    }
  } catch (err) {
    process.stderr.write(`[main] auto evening diary failed: ${err?.message || err}\n`);
  } finally {
    eveningDiaryInFlight = false;
  }
}

async function handleWorldEventFromService(evt) {
  if (!evt || typeof evt !== 'object') return;
  const eventType = String(evt.type || '').trim();

  // Always broadcast discrete world event to both petWin and consoleWin
  broadcast('world:event', evt);

  // Wave 7 autonomous hotkey-free system hooks (never overwrite manual user config!)
  if (eventType === 'auto_privacy_on') {
    setAutoPrivacyActive(true);
  } else if (eventType === 'auto_privacy_off') {
    setAutoPrivacyActive(false);
  } else if (eventType === 'auto_yield_on') {
    setAutoYieldActive(true);
  } else if (eventType === 'auto_yield_off') {
    setAutoYieldActive(false);
  } else if (eventType === 'proactive_vision_due') {
    void handleProactiveVisionDue();
    return;
  } else if (eventType === 'evening_diary_due') {
    void handleEveningDiaryDue(evt);
    return;
  }

  if (eventType === 'outfit_changed' && evt.outfitId) {
    outfitEventDispatchSeq += 1;
    const normalizedId = safeNormalizeOutfitId(evt.outfitId, 'starlight_idol');
    broadcast('pet:outfit-change', {
      outfitId: normalizedId,
      previousOutfitId: evt.previousOutfitId || '',
      autonomous: Boolean(evt.autonomous),
      reason: evt.reason || '',
    });
    rebuildTrayMenu();
    if (
      suppressOutfitReply.until > Date.now() &&
      suppressOutfitReply.outfitId === normalizedId
    ) {
      suppressOutfitReply = { outfitId: '', until: 0 };
      return;
    }
  }

  if (proactiveScheduler && typeof proactiveScheduler.notifyWorldEvent === 'function') {
    try {
      proactiveScheduler.notifyWorldEvent(eventType, evt);
    } catch {
      // Ignore scheduler cooldown hook failures
    }
  }

  // Dedicated 0-API local reaction path for bottom-edge W-sit / 鸭子坐
  if (eventType === 'bottom_loli_sit') {
    const isExplicitBottomSit =
      evt.manual === true || evt.dragSnapped === true || evt.autonomous === false;
    const cfgForSit = safeGetConfig();
    if (!isExplicitBottomSit) {
      if (!runtimeState.visible) return;
      if (cfgForSit.doNotDisturb && WORLD_EVENTS_DND_SUPPRESSED.has(eventType)) {
        return;
      }
    }
    if (
      memoryService &&
      typeof memoryService.recordWorldMoment === 'function'
    ) {
      try {
        const sitPoseLabel =
          evt.pose === 'loli_sit_barefoot' ? '底边赤足鸭子坐' : '屏幕底边鸭子坐';
        memoryService.recordWorldMoment({
          eventType: 'bottom_loli_sit',
          label: sitPoseLabel,
          note: evt.dragSnapped
            ? '被主人轻轻放到屏幕底边鸭子坐好'
            : '乖乖坐在任务栏底边陪伴主人',
        });
      } catch {
        // ignore telemetry write failure
      }
    }
    if (
      proactiveScheduler &&
      typeof proactiveScheduler.buildLocalWorldEventReaction === 'function'
    ) {
      const sitReply = proactiveScheduler.buildLocalWorldEventReaction('bottom_loli_sit', {
        ...evt,
        outfitId: evt.outfitId || cfgForSit.activeOutfitId || 'starlight_idol',
      });
      if (sitReply) {
        broadcast('companion:proactive-reply', sitReply);
      }
    }
    return;
  }

  if (eventType === 'floor_collapsed') {
    lastFloorCollapsedAt = Date.now();
  }
  if (eventType === 'focus_started' || eventType === 'focus_completed') {
    rebuildTrayMenu();
  }

  if (!WORLD_EVENTS_ROUTED_TO_BRAIN.has(eventType)) return;

  // User-created reminders ALWAYS deliver even when doNotDisturb is on or pet is temporarily hidden
  const isMandatoryReminder = eventType === 'reminder_due';
  const isExplicitUserWorldTrigger =
    eventType === 'sneak_nap_caught' ||
    (evt.autonomous === false &&
      (eventType === 'outfit_changed' ||
        eventType === 'tea_break' ||
        eventType === 'study_companion' ||
        eventType === 'minigame_invite' ||
        eventType === 'window_hopped' ||
        eventType === 'ceiling_swing_started' ||
        eventType === 'taskbar_daydream' ||
        eventType === 'goofy_tease_moment'));
  const cfg = safeGetConfig();
  if (!isMandatoryReminder && !isExplicitUserWorldTrigger) {
    if (!runtimeState.visible) return;
    if (cfg.doNotDisturb && WORLD_EVENTS_DND_SUPPRESSED.has(eventType)) {
      return;
    }
  } else if (isMandatoryReminder && !runtimeState.visible && petWin && !petWin.isDestroyed()) {
    setPetVisible(true);
  }

  // Skip redundant tea_break speech when triggered directly by feeding a treat (treat reply already speaks!)
  if (eventType === 'tea_break' && suppressTeaBreakReplyUntil > Date.now()) {
    suppressTeaBreakReplyUntil = 0;
    return;
  }

  // Keep floor_collapsed / perch_arrived bubbles readable instead of immediately overwriting on landing
  if (eventType === 'soft_landing') {
    if (Date.now() - lastFloorCollapsedAt < 3500 || evt.surface === 'window') {
      return;
    }
  }

  // Enforce 0-cost local routing in Cost Saver Mode or for outfit/playful screen-edge events
  const forceLocalEvent =
    cfg.apiCostSaverMode !== false ||
    WORLD_EVENTS_ALWAYS_LOCAL.has(eventType) ||
    isApiBudgetExhausted();
  const brainEvt = forceLocalEvent
    ? { ...evt, allowApi: false, forceLocal: true, forceApi: false }
    : evt;

  try {
    let reply = null;
    if (brainService && typeof brainService.handleWorldEvent === 'function') {
      reply = await brainService.handleWorldEvent(brainEvt);
    }
    if (!reply && eventType === 'outfit_changed' && evt.outfitId) {
      reply = buildLocalOutfitReactionReply(evt.outfitId, {
        previousOutfitId: evt.previousOutfitId || '',
        reason: evt.reason || 'manual_pick',
      });
    }
    if (reply) {
      broadcast('companion:proactive-reply', reply);
    }
    if (
      (eventType === 'focus_completed' ||
        eventType === 'reminder_due' ||
        eventType === 'outfit_changed' ||
        eventType === 'auto_diary_written' ||
        (reply && (reply.levelUp || reply.reminderCreated))) &&
      memoryService &&
      typeof memoryService.getSnapshot === 'function'
    ) {
      broadcast('companion:memory', memoryService.getSnapshot());
    }
  } catch (err) {
    process.stderr.write(`[main] brainService.handleWorldEvent(${eventType}) failed: ${err?.message || err}\n`);
    if (eventType === 'outfit_changed' && evt.outfitId) {
      const fallbackReply = buildLocalOutfitReactionReply(evt.outfitId, {
        previousOutfitId: evt.previousOutfitId || '',
        reason: evt.reason || 'manual_pick',
      });
      broadcast('companion:proactive-reply', fallbackReply);
    }
  }
}

async function triggerMiniGame(game, payload = undefined, broadcastToAll = false, senderWebContents = null) {
  if (!brainService || typeof brainService.playMiniGame !== 'function') {
    throw new Error('Brain service unavailable');
  }
  if (proactiveScheduler && typeof proactiveScheduler.notifyUserInteraction === 'function') {
    proactiveScheduler.notifyUserInteraction();
  }
  const reply = await brainService.playMiniGame(game, payload);
  if (reply) {
    if (reply.outfit) {
      syncOutfitFromReply(reply, { autonomous: true, reason: 'minigame' });
    }
    if (broadcastToAll || !senderWebContents) {
      broadcast('companion:proactive-reply', reply);
    } else {
      broadcastExcept(senderWebContents, 'companion:proactive-reply', reply);
    }
  }
  const latestVitals = safeGetVitals();
  if (latestVitals) {
    broadcast('companion:vitals', latestVitals);
  }
  if (memoryService && typeof memoryService.getSnapshot === 'function') {
    broadcast('companion:memory', memoryService.getSnapshot());
  }
  return reply;
}

async function triggerTreatFeed(treatId, broadcastToAll = false, senderWebContents = null) {
  if (!brainService || typeof brainService.handleTreatFeed !== 'function') {
    throw new Error('Brain service unavailable');
  }
  if (proactiveScheduler && typeof proactiveScheduler.notifyUserInteraction === 'function') {
    proactiveScheduler.notifyUserInteraction();
  }
  // Lock backend + frontend smoothly into sustained tea_snack pose (14s) without clobbering the treat reply bubble
  if (worldService && typeof worldService.commandHabitat === 'function') {
    suppressTeaBreakReplyUntil = Date.now() + 2000;
    try {
      worldService.commandHabitat('tea_snack', {
        dwellSec: 14,
        emitEvent: false,
        silent: true,
        fromTreat: true,
      });
    } catch {
      // Ignore habitat command failure
    }
  }
  const reply = await brainService.handleTreatFeed(treatId);
  if (reply) {
    if (reply.outfit) {
      syncOutfitFromReply(reply, { autonomous: true, reason: 'treat' });
    } else if (reply.levelUp) {
      scheduleContextOutfitCue('affection_level_up', { level: reply.levelUp.level });
    } else {
      scheduleContextOutfitCue('treat', { treatId });
    }
    if (broadcastToAll || !senderWebContents) {
      broadcast('companion:proactive-reply', reply);
    } else {
      broadcastExcept(senderWebContents, 'companion:proactive-reply', reply);
    }
  }
  const latestVitals = safeGetVitals();
  if (latestVitals) {
    broadcast('companion:vitals', latestVitals);
  }
  if (memoryService && typeof memoryService.getSnapshot === 'function') {
    broadcast('companion:memory', memoryService.getSnapshot());
  }
  return reply;
}

function executeStartFocusTimer(minutes = 25, label = '') {
  if (!worldService || typeof worldService.startFocusTimer !== 'function') {
    return {
      ok: false,
      focusTimer: null,
      snapshot: safeGetWorldState(),
      message: 'Desktop world service unavailable',
    };
  }
  if (!runtimeState.visible) {
    setPetVisible(true);
  }
  if (proactiveScheduler && typeof proactiveScheduler.notifyUserInteraction === 'function') {
    proactiveScheduler.notifyUserInteraction();
  }
  const res = worldService.startFocusTimer(minutes, label);
  rebuildTrayMenu();
  return res;
}

function executeStopFocusTimer(completed = false) {
  if (!worldService || typeof worldService.stopFocusTimer !== 'function') {
    return {
      ok: false,
      completed: false,
      focusTimer: null,
      snapshot: safeGetWorldState(),
      message: 'Desktop world service unavailable',
    };
  }
  const res = worldService.stopFocusTimer(Boolean(completed));
  rebuildTrayMenu();
  return res;
}

async function triggerActiveWindowObserve(promptHint, broadcastAsProactive = false) {
  if (!brainService) {
    throw new Error('GeminiBrainService is not initialized');
  }
  if (proactiveScheduler && typeof proactiveScheduler.notifyUserInteraction === 'function') {
    proactiveScheduler.notifyUserInteraction();
  }
  let preCaptured = null;
  if (visionService && typeof visionService.captureScreen === 'function') {
    preCaptured = await visionService.captureScreen({ force: true, focusActiveWindow: true });
  }
  const reply = await brainService.observeScreen(
    typeof promptHint === 'string' ? promptHint : '',
    'manual_observe',
    preCaptured
  );
  if (reply && reply.outfit) {
    syncOutfitFromReply(reply, { autonomous: true, reason: 'vision' });
  }
  if (broadcastAsProactive && reply) {
    broadcast('companion:proactive-reply', reply);
  }
  return reply;
}

function executeWorldCommand(cmd, opts = {}, { announceFailure = false } = {}) {
  if (!worldService || typeof worldService.commandHabitat !== 'function') {
    return {
      ok: false,
      state: 'grounded',
      message: 'Desktop world service unavailable',
      snapshot: null,
    };
  }
  const normalizedCmd = String(cmd || '').trim().toLowerCase();
  if (normalizedCmd !== 'reset' && !runtimeState.visible) {
    setPetVisible(true);
  }
  if (
    (normalizedCmd === 'perch' ||
      normalizedCmd === 'sit_window' ||
      normalizedCmd === 'window_loli_sit' ||
      normalizedCmd === 'loli_sit' ||
      normalizedCmd === 'loli_sit_barefoot' ||
      normalizedCmd === 'peek_window' ||
      normalizedCmd === 'watch_top' ||
      normalizedCmd === 'sleep_nap' ||
      normalizedCmd === 'window_hop') &&
    visionService &&
    typeof visionService.pollNow === 'function'
  ) {
    try {
      visionService.pollNow();
    } catch {
      // Ignore immediate poll failure
    }
  }
  if (proactiveScheduler && typeof proactiveScheduler.notifyUserInteraction === 'function') {
    proactiveScheduler.notifyUserInteraction();
  }

  const res = worldService.commandHabitat(normalizedCmd, opts || {});
  if (announceFailure && res && !res.ok && res.message) {
    broadcast('companion:proactive-reply', {
      id: `wcmd_${Date.now().toString(36)}`,
      speech: res.message,
      thought: '等主人打开一个普通窗口我再跳上去蹲着哦～',
      expression: 'curious',
      behavior: 'curious_gaze',
      action: 'shy_wiggle',
      vfx: 'sparkle',
      moodDelta: 0,
      affectionDelta: 0,
      energyDelta: 0,
      memoriesSaved: [],
      usedApi: false,
      modelUsed: 'world-command-hint',
      ttsSource: 'builtin',
      trigger: `world:command:${normalizedCmd}`,
      timestamp: new Date().toISOString(),
    });
  }
  return res;
}

function safeGetVitals() {
  if (memoryService && typeof memoryService.getVitals === 'function') {
    return memoryService.getVitals();
  }
  if (proactiveScheduler && typeof proactiveScheduler.getVitals === 'function') {
    return proactiveScheduler.getVitals();
  }
  if (brainService && typeof brainService.getVitals === 'function') {
    return brainService.getVitals();
  }
  return null;
}

function safeGetRecentMessages() {
  if (memoryService && typeof memoryService.getChatHistory === 'function') {
    return memoryService.getChatHistory();
  }
  if (brainService && typeof brainService.getRecentMessages === 'function') {
    return brainService.getRecentMessages();
  }
  return [];
}

function safeIsApiConfigured() {
  if (configStore && typeof configStore.hasApiKey === 'function') {
    return Boolean(configStore.hasApiKey());
  }
  const cfg = safeGetConfig();
  if (cfg && cfg.apiProvider === 'acp') return true;
  return Boolean(cfg && (cfg.hasApiKey || (typeof cfg.apiKey === 'string' && cfg.apiKey.trim().length > 0)));
}

function initServices() {
  configStore = createConfigStore(USER_DATA_ROOT, (publicCfg) => {
    broadcast('companion:config', publicCfg);
    rebuildTrayMenu();
  });

  const initialConfig = safeGetConfig();
  runtimeState.clickThroughLocked = Boolean(initialConfig.clickThroughLocked);

  memoryService = createSharedMemoryService(
    USER_DATA_ROOT,
    configStore,
    (snapshot) => {
      broadcast('companion:memory', snapshot);
    },
    (vitals) => {
      broadcast('companion:vitals', vitals);
    }
  );

  visionService = createScreenVisionService(configStore, (ctx) => {
    broadcast('companion:screen-context', ctx);
    if (worldService && typeof worldService.onScreenContextUpdate === 'function') {
      worldService.onScreenContextUpdate(ctx);
    }
  });

  ttsService = createTtsService(configStore, {
    appRoot: APP_ROOT,
    userDataRoot: USER_DATA_ROOT,
  });

  worldService = createDesktopWorldService({
    projectRoot: USER_DATA_ROOT,
    configStore,
    memoryService,
    screenVisionService: visionService,
    getPetBounds: () => (petWin && !petWin.isDestroyed() ? petWin.getBounds() : null),
    getDisplays: getDisplaysForWorld,
    getCursorPoint: () => {
      try {
        return screen.getCursorScreenPoint();
      } catch {
        return null;
      }
    },
    isPetVisible: () =>
      Boolean(runtimeState.visible && petWin && !petWin.isDestroyed() && petWin.isVisible()),
    isUserInteracting: () => Boolean(dragState || resizeState),
    onMoveCommand: handleWorldMoveCommand,
    onStateChange: (snapshot) => {
      broadcast('world:state-update', snapshot);
      if (brainService && typeof brainService.updateWorldState === 'function') {
        brainService.updateWorldState(snapshot);
      }
      const focusNowActive = Boolean(snapshot && snapshot.focusTimer && snapshot.focusTimer.active);
      if (focusNowActive !== lastFocusActiveForTray) {
        lastFocusActiveForTray = focusNowActive;
        rebuildTrayMenu();
      }
    },
    onHabitatChange: (habitatPayload) => {
      broadcast('pet:habitat', habitatPayload);
    },
    onWorldEvent: (evt) => {
      void handleWorldEventFromService(evt);
    },
  });

  acpClientService = createAcpClientService({
    cwd: USER_DATA_ROOT,
  });

  brainService = createGeminiBrainService({
    projectRoot: USER_DATA_ROOT,
    configStore,
    memoryService,
    screenVisionService: visionService,
    desktopWorldService: worldService,
    ttsService,
    acpClientService,
  });

  proactiveScheduler = createProactiveScheduler({
    configStore,
    memoryService,
    screenVisionService: visionService,
    desktopWorldService: worldService,
    brainService,
    onProactiveReply: (reply) => {
      if (reply && reply.outfit) {
        syncOutfitFromReply(reply, { autonomous: true, reason: 'proactive' });
      }
      broadcast('companion:proactive-reply', reply);
    },
  });

  // Start background services cleanly
  if (memoryService && typeof memoryService.startWatcher === 'function') {
    try {
      memoryService.startWatcher();
    } catch (err) {
      process.stderr.write(`[main] memoryService.startWatcher failed: ${err?.message || err}\n`);
    }
  }
  if (visionService && typeof visionService.start === 'function') {
    try {
      visionService.start();
    } catch (err) {
      process.stderr.write(`[main] visionService.start failed: ${err?.message || err}\n`);
    }
  }
  if (proactiveScheduler && typeof proactiveScheduler.start === 'function') {
    try {
      proactiveScheduler.start();
    } catch (err) {
      process.stderr.write(`[main] proactiveScheduler.start failed: ${err?.message || err}\n`);
    }
  }
}

async function handleConfigUpdateFromAnywhere(patch) {
  if (!patch || typeof patch !== 'object') {
    return safeGetPublicConfig();
  }
  const prevOutfitBeforePatch = safeNormalizeOutfitId(
    (safeGetWorldState() && safeGetWorldState().activeOutfitId) || safeGetConfig().activeOutfitId,
    'starlight_idol'
  );
  const updated = safeUpdateConfig(patch);

  if (typeof patch.clickThroughLocked === 'boolean') {
    setClickThroughLocked(patch.clickThroughLocked, false);
  }
  if (typeof patch.privacyBlindfold === 'boolean') {
    broadcast('pet:main-action', {
      type: 'privacy-blindfold-changed',
      payload: {
        enabled: patch.privacyBlindfold || runtimeState.autoPrivacyActive,
        auto: runtimeState.autoPrivacyActive && !patch.privacyBlindfold,
      },
    });
  }
  if (patch.autoPrivacyShield === false) {
    setAutoPrivacyActive(false);
  }
  if (patch.autoSmartYield === false) {
    setAutoYieldActive(false);
  }
  if (typeof patch.doNotDisturb === 'boolean') {
    broadcast('pet:main-action', {
      type: 'dnd-changed',
      payload: { enabled: patch.doNotDisturb },
    });
  }
  if (typeof patch.activeOutfitId === 'string' && patch.activeOutfitId.trim()) {
    const targetOutfitId = safeNormalizeOutfitId(patch.activeOutfitId, 'starlight_idol');
    if (targetOutfitId !== prevOutfitBeforePatch) {
      executeSetOutfit(targetOutfitId, { autonomous: false, reason: 'config_update' });
    } else {
      broadcast('pet:outfit-change', {
        outfitId: targetOutfitId,
        autonomous: false,
        reason: 'config_update',
      });
    }
  }
  if (
    (typeof patch.sharedMemorySyncPath === 'string' ||
      typeof patch.externalSharedMemoryPath === 'string' ||
      typeof patch.cloudMemoryWebhookUrl === 'string' ||
      typeof patch.cloudMemoryWebhookSecret === 'string' ||
      typeof patch.cloudMemoryRcloneRemote === 'string' ||
      patch.sharedMemoryEnabled !== undefined) &&
    memoryService
  ) {
    if (typeof memoryService.startWatcher === 'function') {
      memoryService.startWatcher();
    }
    if (typeof memoryService.getSnapshot === 'function') {
      broadcast('companion:memory', memoryService.getSnapshot());
    }
  }

  rebuildTrayMenu();
  return updated;
}

async function triggerImmediateScreenObserve(promptHint, broadcastAsProactive = false) {
  if (!brainService) {
    throw new Error('GeminiBrainService is not initialized');
  }
  if (proactiveScheduler && typeof proactiveScheduler.notifyUserInteraction === 'function') {
    proactiveScheduler.notifyUserInteraction();
  }
  const reply = await brainService.observeScreen(
    typeof promptHint === 'string' ? promptHint : '',
    'manual_observe'
  );
  if (reply && reply.outfit) {
    syncOutfitFromReply(reply, { autonomous: true, reason: 'vision' });
  }
  if (broadcastAsProactive && reply) {
    broadcast('companion:proactive-reply', reply);
  }
  return reply;
}

// ---------------------------------------------------------------------------
// Icons, System Tray & Right-Click Context Menu
// ---------------------------------------------------------------------------

function loadBrandIcon(size = 0) {
  const candidates = [
    path.join(DIST_DIR, 'characters', 'ai-gemini', 'avatar.png'),
    path.join(__dirname, 'icon.ico'),
    path.join(APP_ROOT, 'public', 'characters', 'ai-gemini', 'avatar.png'),
    path.join(__dirname, 'tray-icon.png'),
  ];
  for (const candidate of candidates) {
    if (!fs.existsSync(candidate)) continue;
    const img = nativeImage.createFromPath(candidate);
    if (!img.isEmpty()) {
      return size > 0 ? img.resize({ width: size, height: size, quality: 'best' }) : img;
    }
  }
  return nativeImage.createEmpty();
}

function buildContextMenu() {
  const cfg = safeGetConfig();
  const privacyBlindfold = Boolean(cfg.privacyBlindfold);
  const doNotDisturb = Boolean(cfg.doNotDisturb);
  const clickThroughLocked = Boolean(runtimeState.clickThroughLocked);
  const worldRoamAndPerch = Boolean(
    (cfg.worldRoamEnabled !== false) || (cfg.worldPerchEnabled !== false)
  );
  const freeFlightMode = cfg.freeFlightMode !== false;
  const worldGravity = Boolean(cfg.worldGravityEnabled);
  const worldEdgePeek = cfg.worldEdgePeekEnabled !== false;
  const worldClipboardWatch = cfg.worldClipboardWatchEnabled !== false;
  const worldMusicVibe = cfg.worldMusicVibeEnabled !== false;
  const autoAgencyAll = Boolean(
    cfg.autoApproachCursor !== false ||
      cfg.autoPrivacyShield !== false ||
      cfg.autoSmartYield !== false
  );
  const autoProactiveVision = Boolean(cfg.autoProactiveVision);
  const apiCostSaverMode = cfg.apiCostSaverMode !== false;
  const ttsBuiltinEnabled = cfg.ttsBuiltinEnabled !== false;
  const ttsRealtimeEnabled = cfg.ttsRealtimeEnabled !== false;
  const ttsVolume =
    cfg.ttsMode === 'off'
      ? 0
      : Math.max(0, Math.min(1, Number.isFinite(Number(cfg.ttsVolume)) ? Number(cfg.ttsVolume) : 0.85));
  const TTS_VOLUME_PRESETS = [
    { value: 0, label: '🔇 静音 (0%)' },
    { value: 0.35, label: '🔉 低音量 (35%)' },
    { value: 0.65, label: '🔉 适中 (65%)' },
    { value: 0.85, label: '🔊 舒适 (85%)' },
    { value: 1.0, label: '🔊 最大 (100%)' },
  ];
  const worldSnap = safeGetWorldState();
  const autoOutfitEnabled = Boolean(cfg.autoOutfitEnabled);
  const activityCalmness =
    cfg.activityCalmness === 'normal' || cfg.activityCalmness === 'lively'
      ? cfg.activityCalmness
      : 'calm';
  const activeOutfitId = safeNormalizeOutfitId(
    (worldSnap && worldSnap.activeOutfitId) || cfg.activeOutfitId || 'starlight_idol',
    'starlight_idol'
  );
  const activeFocusTimer =
    worldSnap && worldSnap.focusTimer && worldSnap.focusTimer.active ? worldSnap.focusTimer : null;
  const focusSubmenuItems = [];
  if (activeFocusTimer) {
    const remMin = Math.max(1, Math.ceil((activeFocusTimer.remainingSec || 0) / 60));
    focusSubmenuItems.push(
      {
        label: `进行中：${activeFocusTimer.label || '星光专注'}（约剩 ${remMin} 分钟）`,
        enabled: false,
      },
      { type: 'separator' }
    );
  }
  focusSubmenuItems.push(
    {
      label: '🍅 25分钟专注',
      click: () => {
        executeStartFocusTimer(25, '25分钟专注');
      },
    },
    {
      label: '🔥 45分钟深度',
      click: () => {
        executeStartFocusTimer(45, '45分钟深度');
      },
    },
    { type: 'separator' },
    {
      label: '⏹️ 停止专注',
      enabled: Boolean(activeFocusTimer),
      click: () => {
        executeStopFocusTimer(false);
      },
    }
  );

  return Menu.buildFromTemplate([
    {
      label: 'Gemini娘 · Live2D 星伴',
      enabled: false,
    },
    { type: 'separator' },
    {
      label: '打开对话与控制台',
      accelerator: 'CommandOrControl+Shift+G',
      click: () => openConsoleWindow('chat'),
    },
    {
      label: '帮我看看屏幕',
      accelerator: 'CommandOrControl+Shift+V',
      click: () => {
        if (!runtimeState.visible) setPetVisible(true);
        void triggerImmediateScreenObserve(undefined, true).catch((err) => {
          process.stderr.write(`[main] screen observe failed: ${err?.message || err}\n`);
        });
      },
    },
    {
      label: '🏠 桌面生态互动',
      submenu: [
        {
          label: '✨ 星光自由飞行 (想去哪去哪)',
          type: 'checkbox',
          checked: freeFlightMode,
          click: () => {
            void handleConfigUpdateFromAnywhere({ freeFlightMode: !freeFlightMode });
          },
        },
        {
          label: '🕰️ 活跃节奏',
          submenu: ACTIVITY_CALMNESS_OPTIONS.map((item) => ({
            label: item.label,
            type: 'radio',
            checked: activityCalmness === item.id,
            click: () => {
              void handleConfigUpdateFromAnywhere({ activityCalmness: item.id });
            },
          })),
        },
        {
          label: '自由漫步与窗口停靠',
          type: 'checkbox',
          checked: worldRoamAndPerch,
          click: () => {
            const nextVal = !worldRoamAndPerch;
            void handleConfigUpdateFromAnywhere({
              worldRoamEnabled: nextVal,
              worldPerchEnabled: nextVal,
            });
          },
        },
        {
          label: '隐私避嫌 · 忙碌让路 · 自主靠近',
          type: 'checkbox',
          checked: autoAgencyAll,
          click: () => {
            const nextVal = !autoAgencyAll;
            void handleConfigUpdateFromAnywhere({
              autoApproachCursor: nextVal,
              autoPrivacyShield: nextVal,
              autoSmartYield: nextVal,
              autoMiniGames: nextVal,
            });
          },
        },
        {
          label: '👁️ 后台自主看屏 (消耗API)',
          type: 'checkbox',
          checked: autoProactiveVision,
          click: () => {
            void handleConfigUpdateFromAnywhere({ autoProactiveVision: !autoProactiveVision });
          },
        },
        {
          label: '💰 API 省流模式 (仅对话/看屏调用)',
          type: 'checkbox',
          checked: apiCostSaverMode,
          click: () => {
            void handleConfigUpdateFromAnywhere({ apiCostSaverMode: !apiCostSaverMode });
          },
        },
        {
          label: '屏幕边缘偷看',
          type: 'checkbox',
          checked: worldEdgePeek,
          click: () => {
            void handleConfigUpdateFromAnywhere({ worldEdgePeekEnabled: !worldEdgePeek });
          },
        },
        {
          label: '剪贴板贴心助手',
          type: 'checkbox',
          checked: worldClipboardWatch,
          click: () => {
            void handleConfigUpdateFromAnywhere({
              worldClipboardWatchEnabled: !worldClipboardWatch,
            });
          },
        },
        {
          label: '音乐节拍联动',
          type: 'checkbox',
          checked: worldMusicVibe,
          click: () => {
            void handleConfigUpdateFromAnywhere({ worldMusicVibeEnabled: !worldMusicVibe });
          },
        },
        {
          label: '重力物理落地 (可选旧模式)',
          type: 'checkbox',
          checked: worldGravity,
          click: () => {
            void handleConfigUpdateFromAnywhere({ worldGravityEnabled: !worldGravity });
          },
        },
        { type: 'separator' },
        {
          label: '✨ 召唤到鼠标旁 (Ctrl+Shift+C)',
          accelerator: 'CommandOrControl+Shift+C',
          click: () => {
            if (!runtimeState.visible) setPetVisible(true);
            executeWorldCommand('summon_to_cursor');
          },
        },
        {
          label: '🪽 自由去飞一圈',
          click: () => {
            executeWorldCommand('fly_anywhere');
          },
        },
        {
          label: '🦘 跨窗跳跳乐',
          click: () => {
            executeWorldCommand('window_hop', {}, { announceFailure: true });
          },
        },
        {
          label: '🌟 原地星光漂浮',
          click: () => {
            executeWorldCommand('float_hover');
          },
        },
        {
          label: '👋 元气挥手打招呼',
          click: () => {
            executeWorldCommand('wave_cheer');
          },
        },
        {
          label: '🧋 喝奶茶吃点心',
          click: () => {
            executeWorldCommand('tea_snack');
          },
        },
        {
          label: '📖 掏出魔法笔记',
          click: () => {
            executeWorldCommand('study_read');
          },
        },
        {
          label: '🪑 坐到窗口顶',
          click: () => {
            executeWorldCommand('sit_window', {}, { announceFailure: true });
          },
        },
        {
          label: '🪟 窗沿萝莉坐',
          click: () => {
            executeWorldCommand('window_loli_sit', {}, { announceFailure: true });
          },
        },
        {
          label: '🎀 底边萝莉坐（鸭子坐）',
          click: () => {
            executeWorldCommand('bottom_loli_sit');
          },
        },
        {
          label: '🦶 赤足萝莉坐',
          click: () => {
            executeWorldCommand('loli_sit_barefoot');
          },
        },
        {
          label: '🙆 猫猫伸懒腰',
          click: () => {
            executeWorldCommand('stretch_cat');
          },
        },
        {
          label: '👀 扒窗探头',
          click: () => {
            executeWorldCommand('peek_window', {}, { announceFailure: true });
          },
        },
        {
          label: '🫶 趴窗托腮',
          click: () => {
            executeWorldCommand('watch_top', {}, { announceFailure: true });
          },
        },
        {
          label: '😴 蜷缩打盹',
          click: () => {
            executeWorldCommand('sleep_nap');
          },
        },
        {
          label: '🎠 屏幕顶荡秋千',
          click: () => {
            executeWorldCommand('ceiling_swing');
          },
        },
        {
          label: '😜 搞怪鬼脸',
          click: () => {
            executeWorldCommand('goofy_tease');
          },
        },
        {
          label: '🤫 偷摸打瞌睡',
          click: () => {
            executeWorldCommand('sneak_nap');
          },
        },
        {
          label: '☁️ 趴任务栏发呆',
          click: () => {
            executeWorldCommand('taskbar_daydream');
          },
        },
        {
          label: '🏠 回到舒适角落',
          click: () => {
            executeWorldCommand('home_corner');
          },
        },
      ],
    },
    {
      label: '👗 换装衣橱',
      submenu: [
        {
          label: '✨ 自主按场景换装',
          type: 'checkbox',
          checked: autoOutfitEnabled,
          click: () => {
            void handleConfigUpdateFromAnywhere({ autoOutfitEnabled: !autoOutfitEnabled });
          },
        },
        {
          label: '🎲 让 Gemini娘自己挑件衣服',
          click: () => {
            if (!runtimeState.visible) setPetVisible(true);
            executeSetOutfit('auto', { autonomous: true, reason: 'tray_auto_pick' });
          },
        },
        { type: 'separator' },
        ...WARDROBE_OUTFITS.map((item) => ({
          label: item.label,
          type: 'radio',
          checked: activeOutfitId === item.id,
          click: () => {
            executeSetOutfit(item.id, { autonomous: false, reason: 'tray_menu' });
          },
        })),
      ],
    },
    {
      label: '🍬 投喂星光零食',
      submenu: QUICK_TREATS.map((item) => ({
        label: item.label,
        click: () => {
          if (!runtimeState.visible) setPetVisible(true);
          void triggerTreatFeed(item.id, true).catch((err) => {
            process.stderr.write(`[main] treat feed(${item.id}) failed: ${err?.message || err}\n`);
          });
        },
      })),
    },
    {
      label: '🎮 星光小游戏',
      submenu: [
        {
          label: '✊ 玩星光猜拳 (石头/剪刀/布)',
          click: () => {
            if (!runtimeState.visible) setPetVisible(true);
            void triggerMiniGame('rps', undefined, true).catch((err) => {
              process.stderr.write(`[main] minigame rps failed: ${err?.message || err}\n`);
            });
          },
        },
        {
          label: '🔮 抽今日星光运势签',
          click: () => {
            if (!runtimeState.visible) setPetVisible(true);
            void triggerMiniGame('fortune', undefined, true).catch((err) => {
              process.stderr.write(`[main] minigame fortune failed: ${err?.message || err}\n`);
            });
          },
        },
      ],
    },
    {
      label: '⏱️ 星光番茄钟',
      submenu: focusSubmenuItems,
    },
    {
      label: '播放专属动作 (12种)',
      submenu: QUICK_ACTIONS.map((item) => ({
        label: item.label,
        click: () => {
          if (!runtimeState.visible) setPetVisible(true);
          broadcast('pet:main-action', {
            type: 'play-action',
            payload: { action: item.id, speech: item.speech },
          });
        },
      })),
    },
    {
      label: '快捷表情',
      submenu: QUICK_EXPRESSIONS.map((item) => ({
        label: item.label,
        click: () => {
          if (!runtimeState.visible) setPetVisible(true);
          broadcast('pet:main-action', {
            type: 'set-expression',
            payload: { expression: item.id },
          });
        },
      })),
    },
    {
      label: '🔊 语音控制',
      submenu: [
        {
          label: '🎵 内置台词语音（本地）',
          type: 'checkbox',
          checked: ttsBuiltinEnabled,
          click: () => {
            void handleConfigUpdateFromAnywhere({ ttsBuiltinEnabled: !ttsBuiltinEnabled });
          },
        },
        {
          label: '🗣️ 实时对话语音（Fish Audio）',
          type: 'checkbox',
          checked: ttsRealtimeEnabled,
          click: () => {
            void handleConfigUpdateFromAnywhere({ ttsRealtimeEnabled: !ttsRealtimeEnabled });
          },
        },
        { type: 'separator' },
        ...TTS_VOLUME_PRESETS.map((preset) => ({
          label: preset.label,
          type: 'radio',
          checked: Math.abs(ttsVolume - preset.value) < 0.08,
          click: () => {
            const patch = { ttsVolume: preset.value };
            if (preset.value > 0 && cfg.ttsMode === 'off') {
              patch.ttsMode = 'fish-audio';
            }
            void handleConfigUpdateFromAnywhere(patch);
          },
        })),
      ],
    },
    { type: 'separator' },
    {
      label: '遮眼隐私模式',
      accelerator: 'CommandOrControl+Shift+P',
      type: 'checkbox',
      checked: privacyBlindfold,
      click: () => {
        void handleConfigUpdateFromAnywhere({ privacyBlindfold: !privacyBlindfold });
      },
    },
    {
      label: '专注勿扰模式 (暂停主动发言)',
      type: 'checkbox',
      checked: doNotDisturb,
      click: () => {
        void handleConfigUpdateFromAnywhere({ doNotDisturb: !doNotDisturb });
      },
    },
    {
      label: '锁定鼠标穿透',
      accelerator: 'CommandOrControl+Shift+L',
      type: 'checkbox',
      checked: clickThroughLocked,
      click: () => {
        setClickThroughLocked(!clickThroughLocked, true);
      },
    },
    { type: 'separator' },
    {
      label: '☁️ 立即同步云盘共享记忆',
      click: () => {
        if (memoryService && typeof memoryService.syncWithCloudMemory === 'function') {
          void memoryService.syncWithCloudMemory({ direction: 'both' }).then((res) => {
            if (res && res.snapshot) {
              broadcast('companion:memory', res.snapshot);
            }
          });
        }
      },
    },
    {
      label: '打开共享记忆文件夹',
      click: () => {
        void openSharedMemoryFolder();
      },
    },
    {
      label: runtimeState.visible ? '🙈 隐藏到后台托盘' : '✨ 从后台唤出 Gemini娘',
      click: () => setPetVisible(!runtimeState.visible),
    },
    {
      label: app.isPackaged
        ? '🚀 开机自动后台启动'
        : '🚀 开机自动后台启动 (仅封装EXE可用)',
      type: 'checkbox',
      enabled: app.isPackaged,
      checked: (() => {
        if (!app.isPackaged) return false;
        try {
          return Boolean(app.getLoginItemSettings().openAtLogin);
        } catch {
          return false;
        }
      })(),
      click: (menuItem) => {
        if (!app.isPackaged) return;
        try {
          app.setLoginItemSettings({
            openAtLogin: Boolean(menuItem.checked),
            path: app.getPath('exe'),
            args: [],
          });
        } catch (err) {
          process.stderr.write(`[main] setLoginItemSettings failed: ${err?.message || err}\n`);
        }
        rebuildTrayMenu();
      },
    },
    {
      label: '重置桌宠位置与大小',
      click: () => {
        if (!runtimeState.visible) setPetVisible(true);
        resetPetBounds();
      },
    },
    { type: 'separator' },
    {
      label: '退出 Gemini娘',
      click: () => gracefulQuit(),
    },
  ]);
}

function rebuildTrayMenu() {
  if (!tray) return;
  tray.setContextMenu(buildContextMenu());
}

function setupTray() {
  const icon = loadBrandIcon(32);
  tray = new Tray(icon);
  tray.setToolTip('Gemini娘 · Live2D 星伴');
  tray.on('click', () => {
    if (!runtimeState.visible) {
      setPetVisible(true);
    } else {
      toggleConsoleWindow('chat');
    }
  });
  tray.on('double-click', () => {
    if (!runtimeState.visible) setPetVisible(true);
    openConsoleWindow('chat');
  });
  rebuildTrayMenu();
}

async function openSharedMemoryFolder() {
  let folderPath = path.join(USER_DATA_ROOT, 'memory');
  try {
    if (memoryService) {
      if (typeof memoryService.getMemoryDir === 'function') {
        folderPath = memoryService.getMemoryDir();
      } else if (typeof memoryService.getSnapshot === 'function') {
        const snap = await Promise.resolve(memoryService.getSnapshot());
        if (snap && snap.localPath) {
          folderPath = path.dirname(snap.localPath);
        }
      }
    }
    fs.mkdirSync(folderPath, { recursive: true });
    await shell.openPath(folderPath);
  } catch (err) {
    process.stderr.write(`[main] openSharedMemoryFolder error: ${err?.message || err}\n`);
  }
}

// ---------------------------------------------------------------------------
// Global Shortcuts
// ---------------------------------------------------------------------------

function registerShortcutSafe(accelerator, handler) {
  try {
    return Boolean(globalShortcut.register(accelerator, handler));
  } catch (err) {
    process.stderr.write(
      `[main] Failed to register global shortcut ${accelerator}: ${err?.message || err}\n`
    );
    return false;
  }
}

function setupGlobalShortcuts() {
  registerShortcutSafe('CommandOrControl+Shift+G', () => {
    toggleConsoleWindow('chat');
  });

  registerShortcutSafe('CommandOrControl+Shift+V', () => {
    if (!runtimeState.visible) setPetVisible(true);
    void triggerImmediateScreenObserve(undefined, true).catch((err) => {
      process.stderr.write(`[main] shortcut screen observe failed: ${err?.message || err}\n`);
    });
  });

  registerShortcutSafe('CommandOrControl+Shift+L', () => {
    setClickThroughLocked(!runtimeState.clickThroughLocked, true);
  });

  registerShortcutSafe('CommandOrControl+Shift+P', () => {
    const cfg = safeGetConfig();
    void handleConfigUpdateFromAnywhere({ privacyBlindfold: !Boolean(cfg.privacyBlindfold) });
  });

  const summonHandler = () => {
    if (!runtimeState.visible) setPetVisible(true);
    executeWorldCommand('summon_to_cursor');
  };
  if (!registerShortcutSafe('CommandOrControl+Shift+C', summonHandler)) {
    registerShortcutSafe('Alt+Shift+C', summonHandler);
  }
}

// ---------------------------------------------------------------------------
// Window 1: Transparent Always-on-Top Frameless Pet Window (petWin)
// ---------------------------------------------------------------------------

function createPetWindow() {
  const initialBounds = loadValidatedBounds();
  Menu.setApplicationMenu(null);

  petWin = new BrowserWindow({
    show: false,
    x: initialBounds.x,
    y: initialBounds.y,
    width: initialBounds.width,
    height: initialBounds.height,
    title: '',
    transparent: true,
    frame: false,
    thickFrame: false,
    autoHideMenuBar: true,
    focusable: false,
    alwaysOnTop: true,
    hasShadow: false,
    skipTaskbar: true,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  petWin.setAlwaysOnTop(true, 'floating');

  const initialForward = runtimeState.clickThroughLocked ? lockedForwardFallback : true;
  currentPassthrough = true;
  currentForward = initialForward;
  if (initialForward) {
    petWin.setIgnoreMouseEvents(true, { forward: true });
  } else {
    petWin.setIgnoreMouseEvents(true);
  }

  petWin.once('ready-to-show', () => {
    if (!petWin || petWin.isDestroyed()) return;
    if (runtimeState.visible) {
      petWin.showInactive();
      petWin.setAlwaysOnTop(true, 'floating');
      startCursorPolling();
    }
  });

  petWin.webContents.setWindowOpenHandler(({ url }) => {
    if (url && /^https?:\/\//i.test(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });
  petWin.webContents.on('will-navigate', (event, url) => {
    if (!isAllowedLocalOrigin(url)) {
      event.preventDefault();
    }
  });
  petWin.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    process.stderr.write(
      `[main] petWin did-fail-load ${errorCode} ${errorDescription} (${validatedURL})\n`
    );
  });
  petWin.webContents.on('render-process-gone', (_event, details) => {
    stopGestureLoop(false);
    process.stderr.write(`[main] petWin render-process-gone: ${details.reason}\n`);
  });

  petWin.webContents.on('dom-ready', () => {
    if (!petWin || petWin.isDestroyed()) return;
    void petWin.webContents
      .insertCSS(
        'html, body, #root { background: transparent !important; background-color: transparent !important; }'
      )
      .catch(() => {});
  });

  petWin.webContents.on('did-finish-load', () => {
    const ws = safeGetWorldState();
    if (ws) sendToWindow(petWin, 'world:state-update', ws);
    const hab = safeGetHabitat();
    if (hab) sendToWindow(petWin, 'pet:habitat', hab);
  });

  petWin.on('moved', () => {
    if (isAutonomousMoving) return;
    const ws = safeGetWorldState();
    if (
      ws &&
      (ws.state === 'edge_peeking' ||
        ws.state === 'dodging' ||
        ws.state === 'falling' ||
        ws.state === 'flying')
    ) {
      return;
    }
    scheduleSaveBounds();
  });
  petWin.on('resized', () => {
    if (
      worldService &&
      typeof worldService.onPetResized === 'function' &&
      !dragState &&
      !resizeState &&
      petWin &&
      !petWin.isDestroyed()
    ) {
      worldService.onPetResized(petWin.getBounds());
    }
    scheduleSaveBounds();
  });
  petWin.on('closed', () => {
    stopGestureLoop(false);
    stopCursorPolling();
    petWin = null;
    if (!isQuitting) {
      gracefulQuit();
    }
  });

  void petWin.loadURL(`${baseUrl}/?mode=pet`);
}

// ---------------------------------------------------------------------------
// Window 2: Companion Console Window (consoleWin)
// ---------------------------------------------------------------------------

function createConsoleWindow(tab = 'chat') {
  const safeTab = typeof tab === 'string' && tab.trim() ? tab.trim() : 'chat';
  runtimeState.activeConsoleTab = safeTab;

  const docked = computeConsoleDockedBounds(CONSOLE_DEFAULT_WIDTH, CONSOLE_DEFAULT_HEIGHT);
  const appIcon = loadBrandIcon(64);

  consoleWin = new BrowserWindow({
    show: false,
    x: docked.x,
    y: docked.y,
    width: docked.width,
    height: docked.height,
    minWidth: CONSOLE_MIN_WIDTH,
    minHeight: CONSOLE_MIN_HEIGHT,
    title: 'Gemini娘 · 星伴控制台',
    icon: appIcon.isEmpty() ? undefined : appIcon,
    frame: true,
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#0f1221',
      symbolColor: '#c7d2fe',
      height: 36,
    },
    backgroundColor: '#0f1221',
    resizable: true,
    minimizable: true,
    maximizable: true,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  consoleWin.once('ready-to-show', () => {
    if (!consoleWin || consoleWin.isDestroyed()) return;
    consoleWin.show();
    consoleWin.focus();
  });

  consoleWin.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      consoleWin.hide();
    }
  });

  consoleWin.on('closed', () => {
    consoleWin = null;
  });

  consoleWin.webContents.setWindowOpenHandler(({ url }) => {
    if (url && /^https?:\/\//i.test(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  consoleWin.webContents.on('will-navigate', (event, url) => {
    if (!isAllowedLocalOrigin(url)) {
      event.preventDefault();
    }
  });

  consoleWin.webContents.on('did-finish-load', () => {
    const ws = safeGetWorldState();
    if (ws) sendToWindow(consoleWin, 'world:state-update', ws);
    const hab = safeGetHabitat();
    if (hab) sendToWindow(consoleWin, 'pet:habitat', hab);
  });

  consoleWin.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    process.stderr.write(
      `[main] consoleWin did-fail-load ${errorCode} ${errorDescription} (${validatedURL})\n`
    );
  });

  void consoleWin.loadURL(`${baseUrl}/?mode=console&tab=${encodeURIComponent(safeTab)}`);
}

function openConsoleWindow(tab = 'chat') {
  const safeTab = typeof tab === 'string' && tab.trim() ? tab.trim() : 'chat';
  runtimeState.activeConsoleTab = safeTab;

  if (!consoleWin || consoleWin.isDestroyed()) {
    createConsoleWindow(safeTab);
    return;
  }

  if (!consoleWin.isVisible()) {
    const curBounds = consoleWin.getBounds();
    const docked = computeConsoleDockedBounds(curBounds.width, curBounds.height);
    consoleWin.setBounds(docked, false);
  }
  if (consoleWin.isMinimized()) {
    consoleWin.restore();
  }
  consoleWin.show();
  consoleWin.focus();
  sendToWindow(consoleWin, 'pet:main-action', {
    type: 'switch-tab',
    payload: { tab: safeTab },
  });
}

function closeConsoleWindow() {
  if (consoleWin && !consoleWin.isDestroyed()) {
    consoleWin.hide();
  }
}

function toggleConsoleWindow(tab = 'chat') {
  if (consoleWin && !consoleWin.isDestroyed() && consoleWin.isVisible()) {
    closeConsoleWindow();
  } else {
    openConsoleWindow(tab);
  }
}

// ---------------------------------------------------------------------------
// IPC Handlers (100% coverage of GeminiPetBridgeAPI)
// ---------------------------------------------------------------------------

function setupIpc() {
  // --- Window & Transparent Pet Controls ---
  ipcMain.on('pet:set-passthrough', (_event, passthrough, ctrlUnlockArmed) => {
    applyPassthrough(Boolean(passthrough), Boolean(ctrlUnlockArmed));
  });

  ipcMain.on('pet:drag-start', () => {
    if (!petWin || petWin.isDestroyed()) return;
    if (runtimeState.clickThroughLocked && !lastCtrlUnlockArmed) return;
    if (runtimeState.autoYieldActive) {
      setAutoYieldActive(false);
    }
    stopGestureLoop(false);
    const cursor = screen.getCursorScreenPoint();
    const bounds = petWin.getBounds();
    if (worldService && typeof worldService.setUserDragging === 'function') {
      worldService.setUserDragging(true, bounds);
    }
    const nowMs = Date.now();
    dragState = {
      startCursorX: cursor.x,
      startCursorY: cursor.y,
      lastCursorX: cursor.x,
      lastCursorY: cursor.y,
      lastMoveAt: nowMs,
      vx: 0,
      vy: 0,
      samples: [{ x: cursor.x, y: cursor.y, t: nowMs }],
      startWinX: bounds.x,
      startWinY: bounds.y,
      startWidth: bounds.width,
      startHeight: bounds.height,
    };
    gestureTimer = setInterval(stepDragNow, 16);
  });

  ipcMain.on('pet:drag-move', () => {
    stepDragNow();
  });

  ipcMain.on('pet:drag-end', () => {
    stopGestureLoop(true);
  });

  ipcMain.on('pet:wheel-zoom', (_event, deltaY) => {
    if (!petWin || petWin.isDestroyed()) return;
    if (runtimeState.clickThroughLocked && !lastCtrlUnlockArmed) return;
    const factor = deltaY < 0 ? 1.08 : 1 / 1.08;
    const cur = petWin.getBounds();
    const wa = getWorkAreaForBounds(cur);
    const scaled = scaleBoundsFromBottomCenter(cur, factor);
    const geminiSize = clampGeminiSize(scaled.width, wa.height);
    const anchorX = cur.x + cur.width / 2;
    const anchorY = Math.min(cur.y + cur.height, wa.y + wa.height);
    const next = clampBoundsAboveTaskbar(
      {
        x: Math.round(anchorX - geminiSize.width / 2),
        y: Math.round(anchorY - geminiSize.height),
        width: geminiSize.width,
        height: geminiSize.height,
      },
      { allowTopOverhang: false }
    );
    petWin.setBounds(next, false);
    if (
      worldService &&
      typeof worldService.setUserDragging === 'function' &&
      !dragState &&
      !resizeState
    ) {
      worldService.setUserDragging(false, next);
    }
    scheduleSaveBounds();
  });

  ipcMain.on('pet:resize-start', () => {
    if (!petWin || petWin.isDestroyed()) return;
    if (runtimeState.clickThroughLocked && !lastCtrlUnlockArmed) return;
    stopGestureLoop(false);
    const cursor = screen.getCursorScreenPoint();
    const bounds = petWin.getBounds();
    if (worldService && typeof worldService.setUserDragging === 'function') {
      worldService.setUserDragging(true, bounds);
    }
    resizeState = {
      startCursorX: cursor.x,
      startCursorY: cursor.y,
      lastCursorX: cursor.x,
      lastCursorY: cursor.y,
      startBounds: bounds,
    };
    gestureTimer = setInterval(stepResizeNow, 16);
  });

  ipcMain.on('pet:resize-move', () => {
    stepResizeNow();
  });

  ipcMain.on('pet:resize-end', () => {
    stopGestureLoop(true);
  });

  ipcMain.on('pet:reset-bounds', () => {
    resetPetBounds();
  });

  ipcMain.on('pet:set-visible', (_event, visible) => {
    setPetVisible(Boolean(visible));
  });

  ipcMain.on('pet:set-locked', (_event, locked) => {
    setClickThroughLocked(Boolean(locked), true);
  });

  ipcMain.on('pet:show-context-menu', () => {
    if (!petWin || petWin.isDestroyed()) return;
    stopGestureLoop(false);
    const menu = buildContextMenu();
    menu.popup({ window: petWin });
  });

  ipcMain.on('pet:open-console', (_event, tab) => {
    openConsoleWindow(typeof tab === 'string' ? tab : 'chat');
  });

  ipcMain.on('pet:close-console', () => {
    closeConsoleWindow();
  });

  ipcMain.on('pet:close', () => {
    gracefulQuit();
  });

  // --- Companion Core State & Config ---
  ipcMain.handle('companion:list-acp-models', async (_event, options) => {
    if (!acpClientService) return { ok: false, models: [], error: 'ACP 服务尚未启动' };
    return acpClientService.listModels(options || {});
  });
  ipcMain.handle('companion:get-state-bundle', async () => {
    const config = safeGetPublicConfig();
    const vitals = safeGetVitals();
    const screenContext =
      visionService && typeof visionService.getContext === 'function'
        ? await Promise.resolve(visionService.getContext())
        : null;
    const memory =
      memoryService && typeof memoryService.getSnapshot === 'function'
        ? await Promise.resolve(memoryService.getSnapshot())
        : null;
    const recentMessages = safeGetRecentMessages();
    const apiConfigured = safeIsApiConfigured();
    const apiUsage = safeGetApiUsage();
    const worldState = safeGetWorldState();

    return {
      config,
      vitals,
      screenContext,
      memory,
      recentMessages,
      apiConfigured,
      apiUsage,
      worldState,
    };
  });

  ipcMain.handle('companion:update-config', async (_event, patch) => {
    return handleConfigUpdateFromAnywhere(patch);
  });

  ipcMain.handle('companion:test-api', async (_event, override) => {
    if (!brainService) {
      return { ok: false, latencyMs: 0, model: '', error: 'Brain service unavailable' };
    }
    return brainService.testConnection(override);
  });

  ipcMain.handle('companion:get-api-usage', async () => {
    return safeGetApiUsage();
  });

  // --- AI Brain Chat & Interactions ---
  ipcMain.handle('companion:send-chat', async (event, payload) => {
    if (!brainService) {
      throw new Error('Brain service unavailable');
    }
    if (proactiveScheduler && typeof proactiveScheduler.notifyUserInteraction === 'function') {
      proactiveScheduler.notifyUserInteraction();
    }
    const reply = await brainService.chat(payload);
    // Sync reply to the peer window (e.g. Console chat -> Pet bubble + Live2D expression) without duplicating in caller
    if (reply) {
      if (reply.outfit) {
        syncOutfitFromReply(reply, { autonomous: false, reason: 'chat_request' });
      } else if (reply.levelUp) {
        scheduleContextOutfitCue('affection_level_up', { level: reply.levelUp.level });
      }
      broadcastExcept(event.sender, 'companion:proactive-reply', reply);
      if (
        (reply.reminderCreated || reply.levelUp) &&
        memoryService &&
        typeof memoryService.getSnapshot === 'function'
      ) {
        broadcast('companion:memory', memoryService.getSnapshot());
      }
      if (reply.reminderCreated) {
        const ws = safeGetWorldState();
        if (ws) broadcast('world:state-update', ws);
      }
    }
    return reply;
  });

  ipcMain.handle('companion:trigger-touch', async (event, payload) => {
    if (!brainService) {
      throw new Error('Brain service unavailable');
    }
    if (proactiveScheduler && typeof proactiveScheduler.notifyUserInteraction === 'function') {
      proactiveScheduler.notifyUserInteraction();
    }
    const reply = await brainService.handleTouch(payload);
    if (reply) {
      broadcastExcept(event.sender, 'companion:proactive-reply', reply);
    }
    return reply;
  });

  ipcMain.handle('companion:feed-treat', async (event, treatId) => {
    return triggerTreatFeed(treatId, false, event.sender);
  });

  ipcMain.handle('companion:play-minigame', async (event, game, payload) => {
    return triggerMiniGame(game, payload, false, event.sender);
  });

  ipcMain.handle('companion:trigger-screen-observe', async (event, promptHint) => {
    const reply = await triggerImmediateScreenObserve(promptHint, false);
    if (reply) {
      broadcastExcept(event.sender, 'companion:proactive-reply', reply);
    }
    return reply;
  });

  ipcMain.handle('companion:observe-active-window', async (event, promptHint) => {
    const reply = await triggerActiveWindowObserve(promptHint, false);
    if (reply) {
      broadcastExcept(event.sender, 'companion:proactive-reply', reply);
    }
    return reply;
  });

  ipcMain.handle('companion:generate-diary', async () => {
    if (!brainService) {
      throw new Error('Brain service unavailable');
    }
    return brainService.generateDailyDiary();
  });

  ipcMain.handle('companion:clear-chat', async () => {
    if (memoryService && typeof memoryService.clearChatHistory === 'function') {
      memoryService.clearChatHistory();
    } else if (brainService && typeof brainService.clearChatHistory === 'function') {
      await Promise.resolve(brainService.clearChatHistory());
    }
    broadcast('pet:main-action', { type: 'chat-cleared' });
  });

  // --- Screen Vision Controls ---
  ipcMain.handle('vision:get-context', async () => {
    if (!visionService || typeof visionService.getContext !== 'function') return null;
    return visionService.getContext();
  });

  ipcMain.handle('vision:capture-preview', async () => {
    if (!visionService) return null;
    if (typeof visionService.captureScreen === 'function') {
      const res = await visionService.captureScreen({ force: true });
      if (!res) return null;
      if (res.skipped) {
        if (res.isPrivateApp) {
          return {
            dataUrl: '',
            appName: res.appName || '',
            windowTitle: res.windowTitle || '',
            isPrivateApp: true,
          };
        }
        return null;
      }
      return {
        dataUrl: res.dataUrl || '',
        appName: res.appName || '',
        windowTitle: res.windowTitle || '',
        isPrivateApp: Boolean(res.isPrivateApp),
      };
    }
    if (typeof visionService.captureScreenPreview === 'function') {
      return visionService.captureScreenPreview();
    }
    return null;
  });

  ipcMain.handle('vision:capture-active-window-preview', async (_event, bounds) => {
    if (!visionService) return null;
    let res = null;
    if (typeof visionService.captureWindowRegion === 'function') {
      res = await visionService.captureWindowRegion(bounds || null);
    }
    if (
      (!res || (res.skipped && res.reason === 'invalid_region_bounds')) &&
      typeof visionService.captureScreen === 'function'
    ) {
      res = await visionService.captureScreen({ force: true, focusActiveWindow: true });
    }
    if (!res) return null;
    if (res.skipped) {
      if (res.isPrivateApp) {
        return {
          dataUrl: '',
          appName: res.appName || '',
          windowTitle: res.windowTitle || '',
          isPrivateApp: true,
          cropped: false,
          cropBounds: null,
        };
      }
      return null;
    }
    return {
      dataUrl: res.dataUrl || '',
      appName: res.appName || '',
      windowTitle: res.windowTitle || '',
      isPrivateApp: Boolean(res.isPrivateApp),
      cropped: Boolean(res.cropped),
      cropBounds: res.cropBounds || null,
    };
  });

  // --- Shared Memory Controls ---
  ipcMain.handle('memory:get-snapshot', async () => {
    if (!memoryService || typeof memoryService.getSnapshot !== 'function') return null;
    return memoryService.getSnapshot();
  });

  ipcMain.handle('memory:add', async (_event, entry) => {
    if (!memoryService || typeof memoryService.addMemory !== 'function') {
      throw new Error('Memory service unavailable');
    }
    return memoryService.addMemory(entry);
  });

  ipcMain.handle('memory:delete', async (_event, id) => {
    if (!memoryService || typeof memoryService.deleteMemory !== 'function') {
      throw new Error('Memory service unavailable');
    }
    memoryService.deleteMemory(id);
  });

  ipcMain.handle('memory:save-markdown', async (_event, markdown) => {
    if (!memoryService) {
      throw new Error('Memory service unavailable');
    }
    if (typeof memoryService.saveSharedMarkdown === 'function') {
      return memoryService.saveSharedMarkdown(markdown);
    }
    if (typeof memoryService.saveMarkdown === 'function') {
      return memoryService.saveMarkdown(markdown);
    }
    throw new Error('Memory markdown save method unavailable');
  });

  ipcMain.handle('memory:sync-now', async () => {
    if (!memoryService) {
      throw new Error('Memory service unavailable');
    }
    if (typeof memoryService.syncExternalNow === 'function') {
      return memoryService.syncExternalNow();
    }
    if (typeof memoryService.syncNow === 'function') {
      return memoryService.syncNow();
    }
    throw new Error('Memory sync method unavailable');
  });

  ipcMain.handle('memory:open-folder', async () => {
    await openSharedMemoryFolder();
  });

  ipcMain.handle('memory:pick-sync-file', async () => {
    const parentWin =
      consoleWin && !consoleWin.isDestroyed() && consoleWin.isVisible() ? consoleWin : undefined;
    const result = await dialog.showOpenDialog(parentWin, {
      title: '选择外部共享记忆 Markdown 文件 (如 Google Drive 的 Master_Memory.md)',
      buttonLabel: '绑定同步文件',
      properties:
        process.platform === 'win32'
          ? ['openFile', 'promptToCreate']
          : ['openFile'],
      filters: [
        { name: 'Markdown 记忆文件', extensions: ['md', 'markdown', 'txt'] },
        { name: '所有文件', extensions: ['*'] },
      ],
    });
    if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
      return null;
    }
    return result.filePaths[0];
  });

  ipcMain.handle('memory:pick-external-file', async () => {
    const parentWin =
      consoleWin && !consoleWin.isDestroyed() && consoleWin.isVisible() ? consoleWin : undefined;
    const curCfg = safeGetConfig();
    const curExternal =
      (typeof curCfg.externalSharedMemoryPath === 'string' && curCfg.externalSharedMemoryPath.trim()) ||
      (typeof curCfg.sharedMemorySyncPath === 'string' && curCfg.sharedMemorySyncPath.trim()) ||
      '';
    let defaultPath = curExternal || undefined;
    if (!defaultPath && memoryService && typeof memoryService.getCloudSyncStatus === 'function') {
      const status = memoryService.getCloudSyncStatus();
      if (status && status.autoDiscoveredPath) {
        defaultPath = status.autoDiscoveredPath;
      }
    }

    const result = await dialog.showOpenDialog(parentWin, {
      title: '绑定云盘共享记忆文件 (Master_Memory.md)',
      buttonLabel: '绑定并立即同步',
      ...(defaultPath ? { defaultPath } : {}),
      properties:
        process.platform === 'win32'
          ? ['openFile', 'promptToCreate']
          : ['openFile'],
      filters: [
        { name: 'Markdown 记忆文件', extensions: ['md', 'markdown', 'txt'] },
        { name: '所有文件', extensions: ['*'] },
      ],
    });
    if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
      return {
        ok: false,
        canceled: true,
        path: null,
        message: '已取消选择外部共享记忆文件。',
        snapshot: memoryService && typeof memoryService.getSnapshot === 'function'
          ? memoryService.getSnapshot()
          : null,
      };
    }

    const selectedPath = result.filePaths[0];
    await handleConfigUpdateFromAnywhere({
      externalSharedMemoryPath: selectedPath,
      sharedMemorySyncPath: selectedPath,
    });

    let syncResult = null;
    if (memoryService) {
      if (typeof memoryService.syncWithCloudMemory === 'function') {
        syncResult = await memoryService.syncWithCloudMemory({
          direction: 'both',
          preferLocalFile: true,
        });
      } else if (typeof memoryService.syncExternalNow === 'function') {
        syncResult = await Promise.resolve(memoryService.syncExternalNow());
      }
    }

    const snapshot =
      (syncResult && syncResult.snapshot) ||
      (memoryService && typeof memoryService.getSnapshot === 'function'
        ? memoryService.getSnapshot()
        : null);
    if (snapshot) {
      broadcast('companion:memory', snapshot);
    }

    return {
      ok: syncResult ? Boolean(syncResult.ok) : true,
      canceled: false,
      path: selectedPath,
      message: (syncResult && syncResult.message) || `已绑定并同步 ${path.basename(selectedPath)}`,
      syncResult,
      snapshot,
    };
  });

  ipcMain.handle('memory:sync-cloud-now', async (_event, opts) => {
    if (!memoryService) {
      throw new Error('Memory service unavailable');
    }
    const safeOpts = opts && typeof opts === 'object' ? opts : { direction: 'both' };
    let result;
    if (typeof memoryService.syncWithCloudMemory === 'function') {
      result = await memoryService.syncWithCloudMemory(safeOpts);
    } else if (typeof memoryService.syncExternalNow === 'function') {
      result = await Promise.resolve(memoryService.syncExternalNow());
    } else {
      throw new Error('Cloud memory sync method unavailable');
    }
    const snapshot =
      (result && result.snapshot) ||
      (typeof memoryService.getSnapshot === 'function' ? memoryService.getSnapshot() : null);
    if (snapshot) {
      broadcast('companion:memory', snapshot);
    }
    return result;
  });

  // --- TTS Synthesis ---
  ipcMain.handle('tts:synthesize', async (_event, text, expressionOrOptions) => {
    if (!ttsService) return null;
    const fn =
      typeof ttsService.synthesize === 'function'
        ? ttsService.synthesize.bind(ttsService)
        : ttsService.synthesizeSpeech.bind(ttsService);
    const opts =
      typeof expressionOrOptions === 'string'
        ? { expression: expressionOrOptions }
        : expressionOrOptions && typeof expressionOrOptions === 'object'
        ? expressionOrOptions
        : {};
    return fn(text, opts);
  });

  ipcMain.handle('tts:bank-status', async () => {
    if (ttsService && typeof ttsService.getVoiceBankStatus === 'function') {
      return ttsService.getVoiceBankStatus();
    }
    const cfg = safeGetConfig();
    return {
      bakedCount: 0,
      diskCacheCount: 0,
      builtinEnabled: cfg.ttsBuiltinEnabled !== false,
      realtimeEnabled: cfg.ttsRealtimeEnabled !== false,
      model: cfg.ttsModel || 's3-pro-free',
      referenceId: cfg.ttsReferenceId || '',
      hasTtsApiKey: Boolean(cfg.ttsApiKey),
    };
  });

  // --- Desktop World (Screen-World-As-Home) Controls ---
  ipcMain.handle('world:get-state', async () => {
    return safeGetWorldState();
  });

  ipcMain.handle('world:get-habitat', async () => {
    return safeGetHabitat();
  });

  ipcMain.handle('world:command', async (_event, cmd, opts) => {
    return executeWorldCommand(cmd, opts || {}, { announceFailure: false });
  });

  ipcMain.handle('world:set-outfit', async (_event, outfitId, opts) => {
    return executeSetOutfit(outfitId, opts || {});
  });

  ipcMain.handle('world:start-focus-timer', async (_event, minutes, label) => {
    return executeStartFocusTimer(minutes, label);
  });

  ipcMain.handle('world:stop-focus-timer', async (_event, completed) => {
    return executeStopFocusTimer(Boolean(completed));
  });

  ipcMain.handle('world:add-reminder', async (_event, payload) => {
    if (!worldService || typeof worldService.addReminder !== 'function') {
      return {
        ok: false,
        reminder: null,
        reminders: [],
        snapshot: safeGetWorldState(),
        error: 'Desktop world service unavailable',
      };
    }
    if (proactiveScheduler && typeof proactiveScheduler.notifyUserInteraction === 'function') {
      proactiveScheduler.notifyUserInteraction();
    }
    const res = worldService.addReminder(payload || {});
    const ws = (res && res.snapshot) || safeGetWorldState();
    if (ws) broadcast('world:state-update', ws);
    return res;
  });

  ipcMain.handle('world:list-reminders', async (_event, opts) => {
    if (!worldService || typeof worldService.listReminders !== 'function') {
      return [];
    }
    return worldService.listReminders(opts || {});
  });

  ipcMain.handle('world:delete-reminder', async (_event, id) => {
    if (!worldService || typeof worldService.deleteReminder !== 'function') {
      return {
        ok: false,
        id: String(id || ''),
        reminders: [],
        snapshot: safeGetWorldState(),
      };
    }
    const res = worldService.deleteReminder(id);
    const ws = (res && res.snapshot) || safeGetWorldState();
    if (ws) broadcast('world:state-update', ws);
    return res;
  });

  ipcMain.handle('world:dismiss-clipboard-offer', async (_event, offerId) => {
    if (!worldService || typeof worldService.dismissClipboardOffer !== 'function') {
      return false;
    }
    return worldService.dismissClipboardOffer(offerId || null);
  });

  ipcMain.handle('world:handle-dropped-file', async (event, payload) => {
    if (!brainService || typeof brainService.handleDroppedFile !== 'function') {
      throw new Error('Brain service unavailable');
    }
    if (proactiveScheduler && typeof proactiveScheduler.notifyUserInteraction === 'function') {
      proactiveScheduler.notifyUserInteraction();
    }

    const input = payload && typeof payload === 'object' ? payload : {};
    const filePath = typeof input.filePath === 'string' ? input.filePath.trim() : '';
    const hasInlineContent =
      (typeof input.textContent === 'string' && input.textContent.length > 0) ||
      (typeof input.base64 === 'string' && input.base64.length > 0);

    let fileArgs;
    if (filePath && !hasInlineContent) {
      const reader =
        worldService && typeof worldService.readDroppedFile === 'function'
          ? worldService.readDroppedFile
          : readDroppedFile;
      const readRes = reader(filePath);
      fileArgs = {
        ...readRes,
        fileName: input.fileName || readRes.fileName,
        filePath,
      };
    } else {
      const candidateName =
        (typeof input.fileName === 'string' && input.fileName.trim()) ||
        (filePath ? path.basename(filePath) : '');
      const isBlockedSecret =
        Boolean(input.blocked) ||
        (candidateName && BLOCKED_DROP_FILENAME_RE.test(candidateName)) ||
        (filePath && BLOCKED_DROP_FILENAME_RE.test(filePath));
      if (isBlockedSecret) {
        fileArgs = {
          fileName: candidateName || '敏感文件',
          kind: 'blocked',
          blocked: true,
        };
      } else {
        fileArgs = {
          fileName: candidateName,
          kind: input.kind || '',
          textContent: typeof input.textContent === 'string' ? input.textContent : '',
          base64: typeof input.base64 === 'string' ? input.base64 : '',
          mime: typeof input.mime === 'string' ? input.mime : '',
          filePath,
          sizeBytes: Number.isFinite(input.sizeBytes) ? input.sizeBytes : 0,
        };
      }
    }

    const reply = await brainService.handleDroppedFile(fileArgs);
    if (reply) {
      broadcastExcept(event.sender, 'companion:proactive-reply', reply);
    }
    return reply;
  });

  ipcMain.handle('world:analyze-clipboard', async (event, textOrPayload, meta) => {
    if (!brainService || typeof brainService.analyzeClipboardSnippet !== 'function') {
      throw new Error('Brain service unavailable');
    }
    if (proactiveScheduler && typeof proactiveScheduler.notifyUserInteraction === 'function') {
      proactiveScheduler.notifyUserInteraction();
    }

    let rawText = '';
    let resolvedMeta = meta && typeof meta === 'object' ? { ...meta } : {};
    let offerId = null;

    if (typeof textOrPayload === 'string') {
      rawText = textOrPayload;
    } else if (textOrPayload && typeof textOrPayload === 'object') {
      rawText =
        typeof textOrPayload.fullText === 'string'
          ? textOrPayload.fullText
          : typeof textOrPayload.text === 'string'
            ? textOrPayload.text
            : '';
      if (textOrPayload.kind && !resolvedMeta.kind) {
        resolvedMeta.kind = textOrPayload.kind;
      }
      offerId = textOrPayload.offerId || textOrPayload.id || null;
    }

    const activeOffer = safeGetWorldState()?.activeClipboardOffer || null;
    if (!rawText.trim() && activeOffer && typeof activeOffer.fullText === 'string') {
      rawText = activeOffer.fullText;
      if (!resolvedMeta.kind && activeOffer.kind) {
        resolvedMeta.kind = activeOffer.kind;
      }
      if (!offerId && activeOffer.id) {
        offerId = activeOffer.id;
      }
    }

    if (worldService && typeof worldService.dismissClipboardOffer === 'function') {
      worldService.dismissClipboardOffer(offerId);
    }

    const reply = await brainService.analyzeClipboardSnippet(rawText, resolvedMeta);
    if (reply) {
      broadcastExcept(event.sender, 'companion:proactive-reply', reply);
    }
    return reply;
  });
}

// ---------------------------------------------------------------------------
// Clean Shutdown & Lifecycle
// ---------------------------------------------------------------------------

function cleanupResources() {
  if (cleanedUp) return;
  cleanedUp = true;

  try {
    globalShortcut.unregisterAll();
  } catch {
    // Ignore
  }

  stopGestureLoop(false);
  stopCursorPolling();
  if (outfitCueTimer) {
    clearTimeout(outfitCueTimer);
    outfitCueTimer = null;
  }
  flushSaveBoundsNow();

  const stopService = (svc) => {
    if (!svc) return;
    try {
      if (typeof svc.stop === 'function') svc.stop();
      else if (typeof svc.dispose === 'function') svc.dispose();
    } catch {
      // Ignore teardown errors
    }
  };

  stopService(worldService);
  stopService(proactiveScheduler);
  stopService(visionService);
  stopService(memoryService);
  stopService(ttsService);
  stopService(acpClientService);

  if (staticServer) {
    try {
      staticServer.close();
    } catch {
      // Ignore
    }
    staticServer = null;
  }

  try {
    platformInput.dispose();
  } catch {
    // Ignore
  }

  if (tray) {
    try {
      tray.destroy();
    } catch {
      // Ignore
    }
    tray = null;
  }
}

function gracefulQuit() {
  if (isQuitting) return;
  isQuitting = true;
  broadcast('pet:main-action', { type: 'before-quit' });
  cleanupResources();

  setTimeout(() => {
    if (consoleWin && !consoleWin.isDestroyed()) {
      consoleWin.destroy();
      consoleWin = null;
    }
    if (petWin && !petWin.isDestroyed()) {
      petWin.destroy();
      petWin = null;
    }
    app.quit();
  }, 60);
}

app.on('second-instance', () => {
  const wasHidden = !runtimeState.visible;
  if (petWin && !petWin.isDestroyed()) {
    setPetVisible(true);
  }
  if (!wasHidden) {
    openConsoleWindow(runtimeState.activeConsoleTab || 'chat');
  }
});

app.whenReady().then(async () => {
  await resolveBaseUrl();
  setupMediaPermissions();
  initServices();
  setupIpc();
  setupTray();
  setupGlobalShortcuts();
  createPetWindow();
  if (worldService && typeof worldService.start === 'function') {
    try {
      worldService.start();
    } catch (err) {
      process.stderr.write(`[main] worldService.start failed: ${err?.message || err}\n`);
    }
  }
}).catch((err) => {
  process.stderr.write(`[main] Fatal startup error: ${err?.stack || err}\n`);
  cleanupResources();
  app.exit(1);
});

app.on('before-quit', () => {
  isQuitting = true;
  cleanupResources();
});

app.on('window-all-closed', () => {
  if (isQuitting || (!tray && !petWin)) {
    cleanupResources();
    app.quit();
  }
});
