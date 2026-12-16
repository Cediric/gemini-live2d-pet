'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const {
  VALID_OUTFIT_IDS,
  VALID_ACTIVITY_CALMNESS,
  LEGACY_OUTFIT_ALIASES,
  normalizeOutfitId,
} = require('./configStore.cjs');

// ---------------------------------------------------------------------------
// Constants & Enums
// ---------------------------------------------------------------------------

const HABITAT_STATES = Object.freeze([
  'grounded',
  'floating',
  'flying',
  'strolling',
  'perching',
  'edge_peeking',
  'watching_top',
  'falling',
  'dodging',
  'music_vibing',
  'sleeping_corner',
  'cursor_chasing',
]);

const POSE_MODES = Object.freeze([
  'standing',
  'sit_edge',
  'loli_sit',
  'loli_sit_barefoot',
  'peek_side',
  'peek_top',
  'sleep_curl',
  'grab_dangle',
  'float_hover',
  'fly_dash',
  'walk_skip',
  'wave_cheer',
  'tea_snack',
  'study_read',
  'stretch_cat',
  'ceiling_swing',
  'goofy_tease',
]);

const POSE_ANCHOR_Y_RATIOS = Object.freeze({
  standing: 0.9,
  sit_edge: 0.58,
  loli_sit: 0.88,
  loli_sit_barefoot: 0.88,
  peek_side: 0.52,
  peek_top: 0.74,
  sleep_curl: 0.88,
  grab_dangle: 0.22,
  float_hover: 0.5,
  fly_dash: 0.5,
  walk_skip: 0.9,
  wave_cheer: 0.9,
  tea_snack: 0.88,
  study_read: 0.86,
  stretch_cat: 0.9,
  ceiling_swing: 0.0,
  goofy_tease: 0.9,
});

const CIRCADIAN_PHASES = Object.freeze([
  'dawn',
  'morning',
  'afternoon',
  'evening',
  'late_night',
  'deep_night',
]);

const CIRCADIAN_LABELS_ZH = Object.freeze({
  dawn: '清晨微光',
  morning: '元气上午',
  afternoon: '午后时光',
  evening: '温柔傍晚',
  late_night: '星夜陪跑',
  deep_night: '深夜静谧',
});

const USER_FLOW_STATES = Object.freeze([
  'typing_flow',
  'active',
  'relaxed',
  'afk',
]);

const USER_FLOW_LABELS_ZH = Object.freeze({
  typing_flow: '心流专注',
  active: '活跃互动',
  relaxed: '轻松浏览',
  afk: '暂离休息',
});

const OUTFIT_IDS = Object.freeze([
  'starlight_idol',
  'starlight_hoodie',
  'astral_pajamas',
  'prism_sailor',
  'celestial_maid',
  'nebula_winter',
  'starlight_barefoot',
  'cozy_knit_barefoot',
]);

const OUTFIT_LABELS_ZH = Object.freeze({
  starlight_idol: '星辉原典·偶像礼服',
  starlight_hoodie: '星夜极客·猫耳连帽卫衣',
  astral_pajamas: '星云软绵·猫爪睡衣',
  prism_sailor: '双子星院·水手制服',
  celestial_maid: '星尘茶会·星空女仆装',
  nebula_winter: '极光星绒·毛领斗篷',
  starlight_barefoot: '星海赤足·轻纱连衣裙',
  cozy_knit_barefoot: '软萌赤足·星云针织毛衣',
});

const BAREFOOT_OUTFIT_IDS = new Set(['starlight_barefoot', 'cozy_knit_barefoot']);

function isBarefootOutfit(outfitId) {
  return BAREFOOT_OUTFIT_IDS.has(String(outfitId || '').trim().toLowerCase());
}

const STUDY_DOCS_TITLE_RE =
  /(docs\.|documentation|wikipedia|arxiv|scholar|notion|obsidian|overleaf|leetcode|mdn|stackoverflow|github|pdf|paper|tutorial|wiki|论文|文档|知乎|学习|笔记|教材|考研|复习|习题|讲义)/i;

const TICK_INTERVAL_MS = 16; // 60Hz glass-smooth flight, physics & window-ride
const STATE_EMIT_ACTIVE_MS = 260; // Throttle active flight snapshots (>=250ms) to eliminate React jank
const PERCH_PROBE_INTERVAL_MS = 32; // ~30Hz real-time perched window tracking (every 2nd 16ms tick)
const PERCH_OCCLUSION_PROBE_INTERVAL_MS = 200; // ~5Hz z-order occlusion check while anchored to a window
const MIN_PERCH_WIDTH_RATIO = 0.72; // Window must be >= 72% of petWidth for top/bottom edge sitting
const LOAD_SAMPLE_INTERVAL_MS = 12000;
const BATTERY_POLL_INTERVAL_MS = 90000;
const CLIPBOARD_POLL_INTERVAL_MS = 2500;
const CIRCADIAN_POLL_INTERVAL_MS = 30000;
const REMINDER_POLL_INTERVAL_MS = 10000;
const MAX_SNAPSHOT_REMINDERS = 10;

const GRAVITY_PX_S2 = 1950;
const MAX_FALL_SPEED_PX_S = 1450;
const BOUNCE_RESTITUTION = 0.32;
const WALL_BOUNCE_RESTITUTION = 0.55;
const STROLL_SPEED_PX_S = 132;
const CHASE_SPEED_PX_S = 265;

const HIGH_CPU_THRESHOLD = 82;
const HIGH_RAM_THRESHOLD = 88;
const HIGH_LOAD_COOLDOWN_MS = 15 * 60 * 1000;
const LOW_BATTERY_THRESHOLD = 20;
const LOW_BATTERY_COOLDOWN_MS = 20 * 60 * 1000;
const POWER_EVENT_COOLDOWN_MS = 20 * 1000;
const CLIPBOARD_OFFER_COOLDOWN_MS = 20 * 1000;
const MUSIC_SAME_TRACK_COOLDOWN_MS = 3 * 60 * 1000;
const MUSIC_CHANGE_COOLDOWN_MS = 45 * 1000;
const CURSOR_CAUGHT_COOLDOWN_MS = 25 * 1000;
const PERCH_ARRIVED_COOLDOWN_MS = 25 * 1000;
const EDGE_SPOTTED_COOLDOWN_MS = 20 * 1000;
const MUSIC_GRACE_MS = 12000;
const APP_SWITCH_DEBOUNCE_MS = 2000;
const APP_SWITCH_PER_APP_COOLDOWN_MS = 45000;
const APP_SWITCH_GLOBAL_COOLDOWN_MS = 12000;
const AUTO_OUTFIT_CHECK_INTERVAL_MS = 15000;
const AUTO_OUTFIT_BOOT_ELIGIBLE_MS = 45 * 1000;
const AUTO_OUTFIT_GLOBAL_COOLDOWN_MS = 6 * 60 * 1000;
const MANUAL_OUTFIT_PIN_GRACE_MS = 12 * 60 * 1000;

// Autonomous Hotkey-Free Agency (Wave 7)
const AUTO_APPROACH_COOLDOWN_MS = 90 * 1000;
const AUTO_VISION_COOLDOWN_MS = 8 * 60 * 1000;
const AUTO_VISION_APP_SWITCH_CHANCE = 0.28;
const AUTO_TEA_COOLDOWN_MS = 3 * 60 * 60 * 1000;
const AUTO_STUDY_COOLDOWN_MS = 45 * 60 * 1000;
const AUTO_STRETCH_COOLDOWN_MS = 45 * 60 * 1000;
const AUTO_MINIGAME_COOLDOWN_MS = 25 * 60 * 1000;
const AUTO_YIELD_CLEAR_RESTORE_MS = 4000;

// Wave 9 / Wave 10 Real-Window Playground & Calm Companion Constants
const WINDOW_COASTER_COOLDOWN_MS = 25 * 1000;
const WINDOW_COASTER_WINDOW_MS = 600;
const WINDOW_COASTER_MIN_DIST_PX = 160;
const CLOSE_BTN_TEASE_COOLDOWN_MS = 35 * 1000;
const CLOSE_BTN_RADIUS_PX = 46;
const TITLEBAR_CONTROLS_CLEARANCE_PX = 145;

// Wave 12 (#160): Exact synchronized flush vertical cut ratios for peek_left (0.420) & peek_right (0.580)
// Matches poseMeshRenderer.ts uClipBounds / targetAX so ~42% tucks behind the window or monitor edge!
const PEEK_LEFT_CUT_RATIO = 0.42;
const PEEK_RIGHT_CUT_RATIO = 0.58;

// Wave 10 visual-band drag-to-window snap tolerances
const MAGNETIC_SNAP_TOP_SEAT_PX = 88;
const MAGNETIC_SNAP_TOP_FEET_PX = 72;
const MAGNETIC_SNAP_SIDE_PX = 82;

const ACTIVITY_CALMNESS_PROFILES = Object.freeze({
  calm: Object.freeze({
    bootMinSec: 90,
    bootMaxSec: 150,
    firstMoveMinSec: 90,
    firstMoveMaxSec: 150,
    roamMinSec: 210,
    roamMaxSec: 360,
    perchDwellMinSec: 90,
    perchDwellMaxSec: 180,
    userPlacementLockMs: 600 * 1000, // 10 full minutes respecting user drag/placement!
    appEmbodimentCooldownMs: 360 * 1000, // >= 6 min between Alt-Tab follow flights
    appSwitchFollowCooldownMs: 360 * 1000,
    appSwitchFollowChance: 0.25, // Modest 25% Alt-Tab follow probability so she stays peaceful
    approachCursorCooldownMs: 240 * 1000, // >= 240s idle cooldown for cursor approach
    titlebarStrollEnabled: false,
    titlebarStrollMinSec: 120,
    titlebarStrollMaxSec: 180,
  }),
  normal: Object.freeze({
    bootMinSec: 30,
    bootMaxSec: 50,
    firstMoveMinSec: 30,
    firstMoveMaxSec: 50,
    roamMinSec: 75,
    roamMaxSec: 130,
    perchDwellMinSec: 65,
    perchDwellMaxSec: 115,
    userPlacementLockMs: 240 * 1000,
    appEmbodimentCooldownMs: 120 * 1000,
    appSwitchFollowCooldownMs: 120 * 1000,
    appSwitchFollowChance: 0.55,
    approachCursorCooldownMs: 140 * 1000,
    titlebarStrollEnabled: true,
    titlebarStrollMinSec: 75,
    titlebarStrollMaxSec: 115,
  }),
  lively: Object.freeze({
    bootMinSec: 12,
    bootMaxSec: 20,
    firstMoveMinSec: 12,
    firstMoveMaxSec: 20,
    roamMinSec: 30,
    roamMaxSec: 55,
    perchDwellMinSec: 35,
    perchDwellMaxSec: 65,
    userPlacementLockMs: 120 * 1000,
    appEmbodimentCooldownMs: 40 * 1000,
    appSwitchFollowCooldownMs: 40 * 1000,
    appSwitchFollowChance: 0.85,
    approachCursorCooldownMs: 80 * 1000,
    titlebarStrollEnabled: true,
    titlebarStrollMinSec: 35,
    titlebarStrollMaxSec: 60,
  }),
});

const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB
const MAX_TEXT_BYTES = 12 * 1024; // 12 KB

const IMAGE_MIME_BY_EXT = Object.freeze({
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
});

const TEXT_EXTENSIONS = new Set([
  '.txt',
  '.md',
  '.markdown',
  '.json',
  '.jsonl',
  '.log',
  '.csv',
  '.tsv',
  '.xml',
  '.yaml',
  '.yml',
  '.toml',
  '.ini',
  '.cfg',
  '.conf',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.ts',
  '.tsx',
  '.py',
  '.rs',
  '.go',
  '.java',
  '.kt',
  '.c',
  '.h',
  '.cpp',
  '.hpp',
  '.cs',
  '.rb',
  '.php',
  '.sh',
  '.bash',
  '.zsh',
  '.ps1',
  '.bat',
  '.cmd',
  '.sql',
  '.html',
  '.htm',
  '.css',
  '.scss',
  '.less',
  '.vue',
  '.svelte',
  '.tex',
  '.r',
  '.lua',
  '.swift',
  '.dart',
  '.gradle',
  '.properties',
  '.gitignore',
]);

const EXTENSIONLESS_TEXT_NAMES = new Set([
  'readme',
  'license',
  'makefile',
  'dockerfile',
  'changelog',
  'todo',
]);

const BLOCKED_FILENAME_RE =
  /(^|[/\\])(\.env(\..+)?|secrets\.local\.json|credentials\.json|id_rsa(\.pub)?|id_ed25519(\.pub)?|.*\.(pem|key|p12|pfx|kdbx|keystore))$/i;

// Secret / sensitive patterns strictly rejected by clipboard watcher
const SECRET_PATTERNS = [
  /AIza[0-9A-Za-z_-]{20,}/,
  /\bsk-[A-Za-z0-9_-]{16,}/,
  /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}/,
  /\bgithub_pat_[A-Za-z0-9_]{20,}/,
  /\bglpat-[A-Za-z0-9_-]{16,}/,
  /\bxox[baprs]-[A-Za-z0-9-]{16,}/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bBearer\s+[A-Za-z0-9._~+/=-]{16,}/i,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}(?:\.[A-Za-z0-9_-]{6,})?/,
  /-----BEGIN\s+[A-Z0-9 ]*PRIVATE KEY-----/,
  /\b(?:password|passwd|pwd|secret|api[_-]?key|access[_-]?token|refresh[_-]?token|private[_-]?key|client[_-]?secret|auth[_-]?token|session[_-]?id|cookie)\s*[:=]\s*\S+/i,
  /(?:密码|口令|私钥|助记词|密钥)\s*[:：=]\s*\S+/,
  /(?:验证码|校验码|verification\s*code|otp)\s*[:：]?\s*\d{4,8}/i,
  /\b\d{4}[-\s]?\d{4}[-\s]?\d{4}[-\s]?\d{4}\b/,
  /\b[1-9]\d{5}(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dXx]\b/,
];

const SENSITIVE_URL_RE =
  /(login|signin|oauth|authorize|reset[-_]?password|token=|key=|apikey=|secret=|password=|alipay|bank|checkout|payment|wallet)/i;

const ERROR_PATTERNS = [
  /\b(?:TypeError|ReferenceError|SyntaxError|RangeError|URIError|EvalError|AggregateError|AssertionError|ValueError|KeyError|AttributeError|ImportError|ModuleNotFoundError|IndexError|RuntimeError|ZeroDivisionError|FileNotFoundError|PermissionError|TimeoutError|NullPointerException|IllegalStateException|Segmentation fault)\b/,
  /Traceback \(most recent call last\):/i,
  /\bat\s+[^\n]+\([^)]+:\d+:\d+\)/,
  /\b(?:ERR_[A-Z0-9_]+|ENOENT|EACCES|ECONNREFUSED|EADDRINUSE|ETIMEDOUT|EPERM)\b/,
  /\bnpm\s+ERR!/i,
  /\bTS\d{4}:/,
  /\berror\[E\d{4}\]:/i,
  /\b(?:UnhandledPromiseRejection|Uncaught\s+\w*Error|FATAL\s+ERROR|panic:|Exception in thread)\b/i,
  /^\s*(?:Error|FATAL|CRITICAL):/m,
];

const CODE_PATTERNS = [
  /\b(?:function\s+\w+\s*\(|const\s+\w+\s*=|let\s+\w+\s*=|class\s+\w+|export\s+(?:default|const|function|interface|type)|import\s+.+\s+from\s+['"]|def\s+\w+\s*\(|async\s+def\s+\w+|SELECT\s+.+\s+FROM\s+|CREATE\s+TABLE\s+|fn\s+\w+\s*\(|pub\s+fn\s+)/,
  /=>\s*\{/,
];

const DEFAULT_DISPLAY = Object.freeze({
  id: 'primary',
  bounds: { x: 0, y: 0, width: 1920, height: 1080 },
  workArea: { x: 0, y: 0, width: 1920, height: 1032 },
  primary: true,
});

// ---------------------------------------------------------------------------
// Pure Helpers (also exported for unit/smoke testing)
// ---------------------------------------------------------------------------

function clamp(val, min, max) {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

function generateId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
}

function hashText(str) {
  return crypto.createHash('sha1').update(String(str || ''), 'utf8').digest('hex');
}

function safeReadJsonFile(filePath) {
  try {
    if (!filePath || !fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    if (!raw.trim()) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function safeWriteJsonFile(filePath, data) {
  if (!filePath) return;
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const payload = JSON.stringify(data, null, 2) + '\n';
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(tmpPath, payload, 'utf8');
    fs.renameSync(tmpPath, filePath);
  } catch {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore temp cleanup failure
    }
    fs.writeFileSync(filePath, payload, 'utf8');
  }
}

function computeCircadianPhase(date = new Date()) {
  const hour = date.getHours();
  if (hour >= 6 && hour < 9) return 'dawn';
  if (hour >= 9 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 18) return 'afternoon';
  if (hour >= 18 && hour < 22) return 'evening';
  if (hour >= 22 || hour === 0) return 'late_night';
  return 'deep_night'; // 01:00 - 05:59
}

function getCircadianLabelZh(phase) {
  return CIRCADIAN_LABELS_ZH[phase] || CIRCADIAN_LABELS_ZH.afternoon;
}

function looksLikeHighEntropyPassword(text) {
  if (/\s/.test(text)) return false;
  if (/^https?:\/\//i.test(text)) return false;
  if (/[/\\]/.test(text) && text.length < 260) return false;
  if (text.length < 18 || text.length > 96) return false;

  const hasLower = /[a-z]/.test(text);
  const hasUpper = /[A-Z]/.test(text);
  const hasDigit = /\d/.test(text);
  const hasSymbol = /[^A-Za-z0-9]/.test(text);
  const classes = [hasLower, hasUpper, hasDigit, hasSymbol].filter(Boolean).length;

  // Reject single-token random secrets / passwords (e.g. mixed-case + digits + symbols or long hex/base64)
  if (classes >= 3) return true;
  if (/^[0-9a-f]{32,}$/i.test(text)) return true;
  if (/^[A-Za-z0-9+/=_-]{36,}$/.test(text) && classes >= 2) return true;
  return false;
}

function looksLikeSeedPhrase(text) {
  const words = text.trim().split(/\s+/);
  if (words.length !== 12 && words.length !== 24) return false;
  return words.every((w) => /^[a-z]{3,8}$/.test(w));
}

function sanitizePreviewText(rawText, maxLen = 140) {
  const collapsed = String(rawText || '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (collapsed.length <= maxLen) return collapsed;
  return `${collapsed.slice(0, maxLen - 1).trimEnd()}…`;
}

/**
 * Strictly local privacy-filtered classifier for clipboard text.
 * Returns null if text is short, sensitive, secret-like, or uninteresting.
 * NEVER sends data over network.
 */
function sanitizeClipboardSnippet(rawText, sourceApp = '') {
  if (typeof rawText !== 'string') return null;
  const trimmed = rawText.trim();
  if (trimmed.length < 18 || trimmed.length > 12000) return null;

  // Hard reject secrets, credentials, keys, JWTs, IDs, cards, OTPs, seed phrases, random passwords
  for (const re of SECRET_PATTERNS) {
    if (re.test(trimmed)) return null;
  }
  if (looksLikeHighEntropyPassword(trimmed) || looksLikeSeedPhrase(trimmed)) {
    return null;
  }

  // Classify interesting helpful content
  let kind = null;
  const isSingleUrl = /^https?:\/\/[^\s]{10,2048}$/i.test(trimmed);
  if (isSingleUrl) {
    if (SENSITIVE_URL_RE.test(trimmed)) return null;
    kind = 'url';
  } else if (ERROR_PATTERNS.some((re) => re.test(trimmed))) {
    kind = 'error';
  } else if (
    trimmed.includes('\n') &&
    CODE_PATTERNS.some((re) => re.test(trimmed))
  ) {
    kind = 'code';
  } else if (
    trimmed.length >= 28 &&
    (/[？?]/.test(trimmed) ||
      /^#{1,4}\s+\S/m.test(trimmed) ||
      /^\s*[-*]\s+\S/m.test(trimmed) ||
      /[\u4e00-\u9fa5]{12,}/.test(trimmed) ||
      trimmed.split(/\s+/).length >= 6)
  ) {
    kind = 'note';
  }

  if (!kind) return null;

  const fullText = trimmed.slice(0, 4000);
  const preview = sanitizePreviewText(
    kind === 'url' ? trimmed.split('?')[0] : trimmed,
    140
  );

  return {
    id: generateId('clip'),
    kind,
    preview,
    fullText,
    charCount: trimmed.length,
    sourceApp: String(sourceApp || ''),
    detectedAt: new Date().toISOString(),
  };
}

/**
 * Safely reads a user-dropped local file (images <= 4MB, text/code/md/json/log <= 12KB).
 */
function readDroppedFile(filePath) {
  if (typeof filePath !== 'string' || !filePath.trim()) {
    return {
      ok: false,
      kind: 'invalid',
      fileName: '',
      error: '文件路径为空哦~',
    };
  }

  const resolved = path.resolve(filePath.trim());
  const fileName = path.basename(resolved);
  const ext = path.extname(fileName).toLowerCase();

  if (BLOCKED_FILENAME_RE.test(resolved) || BLOCKED_FILENAME_RE.test(fileName)) {
    return {
      ok: false,
      blocked: true,
      kind: 'blocked',
      fileName,
      ext,
      error: '出于隐私安全考虑，我不会读取密钥、证书或 .env 敏感文件哦~',
    };
  }

  let stat;
  try {
    stat = fs.statSync(resolved);
  } catch {
    return {
      ok: false,
      kind: 'not_found',
      fileName,
      ext,
      error: '找不到这个文件，可能被移动或没有读取权限啦。',
    };
  }

  if (!stat.isFile()) {
    return {
      ok: false,
      kind: 'unsupported',
      fileName,
      ext,
      error: '拖进来的好像是文件夹呀，目前只能读取单个图片或文本/代码文件哦~',
    };
  }

  const sizeBytes = stat.size;

  // Image files (<= 4MB)
  if (IMAGE_MIME_BY_EXT[ext]) {
    if (sizeBytes === 0) {
      return {
        ok: false,
        kind: 'image',
        fileName,
        ext,
        sizeBytes,
        error: '这张图片是空文件呢~',
      };
    }
    if (sizeBytes > MAX_IMAGE_BYTES) {
      return {
        ok: false,
        kind: 'image',
        fileName,
        ext,
        sizeBytes,
        error: `图片太大啦（${(sizeBytes / (1024 * 1024)).toFixed(1)} MB），目前支持 4MB 以内的图片哦~`,
      };
    }
    try {
      const buf = fs.readFileSync(resolved);
      return {
        ok: true,
        kind: 'image',
        fileName,
        filePath: resolved,
        ext,
        sizeBytes,
        mime: IMAGE_MIME_BY_EXT[ext],
        base64: buf.toString('base64'),
      };
    } catch (err) {
      return {
        ok: false,
        kind: 'image',
        fileName,
        ext,
        sizeBytes,
        error: `读取图片失败：${err.message}`,
      };
    }
  }

  // Text / code / markdown / json / log files (up to 12KB)
  const isKnownText =
    TEXT_EXTENSIONS.has(ext) ||
    (!ext && EXTENSIONLESS_TEXT_NAMES.has(fileName.toLowerCase()));

  if (isKnownText) {
    let fd = null;
    try {
      const bytesToRead = Math.min(sizeBytes, MAX_TEXT_BYTES);
      const buf = Buffer.alloc(bytesToRead);
      if (bytesToRead > 0) {
        fd = fs.openSync(resolved, 'r');
        fs.readSync(fd, buf, 0, bytesToRead, 0);
      }
      // Reject binary content disguised with a text extension
      for (let i = 0; i < buf.length; i += 1) {
        if (buf[i] === 0) {
          return {
            ok: false,
            kind: 'unsupported',
            fileName,
            ext,
            sizeBytes,
            error: '这个文件看起来包含二进制数据，暂时没法直接当文本阅读哦~',
          };
        }
      }

      const textContent = buf.toString('utf8');
      return {
        ok: true,
        kind: 'text',
        fileName,
        filePath: resolved,
        ext,
        sizeBytes,
        truncated: sizeBytes > MAX_TEXT_BYTES,
        mime: 'text/plain',
        textContent,
      };
    } catch (err) {
      return {
        ok: false,
        kind: 'text',
        fileName,
        ext,
        sizeBytes,
        error: `读取文本文件失败：${err.message}`,
      };
    } finally {
      if (fd !== null) {
        try {
          fs.closeSync(fd);
        } catch {
          // ignore close error
        }
      }
    }
  }

  return {
    ok: false,
    kind: 'unsupported',
    fileName,
    ext,
    sizeBytes,
    error: '目前支持图片（PNG/JPG/WebP/GIF ≤ 4MB）和文本/代码/Markdown/JSON/日志（≤ 12KB）哦~',
  };
}

function getDefaultElectron() {
  try {
    return require('electron');
  } catch {
    return null;
  }
}

function readCpuTotals() {
  const cpus = os.cpus();
  let idle = 0;
  let total = 0;
  for (const cpu of cpus) {
    if (!cpu || !cpu.times) continue;
    const t = cpu.times;
    idle += t.idle || 0;
    total += (t.user || 0) + (t.nice || 0) + (t.sys || 0) + (t.idle || 0) + (t.irq || 0);
  }
  return { idle, total };
}

function queryWindowsBatteryAsync() {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') {
      resolve({ hasBattery: false, batteryPercent: null, onAcPower: true });
      return;
    }

    const psScript =
      '$b = Get-CimInstance -ClassName Win32_Battery -ErrorAction SilentlyContinue | Select-Object -First 1; ' +
      'if ($b) { "$($b.EstimatedChargeRemaining)|$($b.BatteryStatus)" } else { "NONE" }';

    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', psScript],
      { timeout: 6500, windowsHide: true, maxBuffer: 16 * 1024 },
      (err, stdout) => {
        if (err || !stdout) {
          resolve(null);
          return;
        }
        const line = String(stdout).trim().split(/\r?\n/).pop() || '';
        if (!line || line === 'NONE') {
          resolve({ hasBattery: false, batteryPercent: null, onAcPower: true });
          return;
        }
        const [pctRaw, statusRaw] = line.split('|');
        const pct = Number(pctRaw);
        const status = Number(statusRaw);
        const batteryPercent = Number.isFinite(pct) ? clamp(Math.round(pct), 0, 100) : null;
        // Win32_Battery BatteryStatus: 1 = Discharging, 2/6/7/8/9 = AC / Charging
        const onAcPower = Number.isFinite(status) ? status !== 1 : true;
        resolve({
          hasBattery: batteryPercent !== null,
          batteryPercent,
          onAcPower,
        });
      }
    );
  });
}

// ---------------------------------------------------------------------------
// Desktop World Service Factory
// ---------------------------------------------------------------------------

function createDesktopWorldService(options = {}) {
  const {
    configStore = null,
    screenVisionService = null,
    memoryService = null,
    sharedMemoryService = null,
    projectRoot = null,
    remindersPath = null,
    getPetBounds = null,
    getDisplays = null,
    getCursorPoint = null,
    isPetVisible = null,
    isUserInteracting = null,
    onMoveCommand = null,
    onStateChange = null,
    onHabitatChange = null,
    onWorldEvent = null,
    electronModule = undefined,
    batteryReader = null,
  } = options;

  const resolvedMemoryService = memoryService || sharedMemoryService || null;

  function resolveRemindersFilePath() {
    if (typeof remindersPath === 'string' && remindersPath.trim()) {
      return path.resolve(remindersPath.trim());
    }
    if (typeof projectRoot === 'string' && projectRoot.trim()) {
      return path.join(path.resolve(projectRoot.trim()), 'data', 'reminders.json');
    }
    if (configStore && typeof configStore.getConfigPath === 'function') {
      try {
        const cfgPath = configStore.getConfigPath();
        if (typeof cfgPath === 'string' && cfgPath.trim()) {
          return path.join(path.dirname(cfgPath), 'reminders.json');
        }
      } catch {
        // ignore fallback
      }
    }
    return path.resolve(__dirname, '..', '..', 'data', 'reminders.json');
  }

  const remindersFile = resolveRemindersFilePath();

  function getElectron() {
    if (electronModule !== undefined) return electronModule;
    return getDefaultElectron();
  }

  function getCfg() {
    const base = {
      freeFlightMode: true,
      worldRoamEnabled: true,
      worldPerchEnabled: true,
      worldEdgePeekEnabled: true,
      worldGravityEnabled: false,
      worldCursorPlayEnabled: true,
      worldClipboardWatchEnabled: true,
      worldSystemEmpathyEnabled: true,
      worldMusicVibeEnabled: true,
      worldAutoDodgeFullscreen: true,
      autoProactiveVision: true,
      autoApproachCursor: true,
      autoPrivacyShield: true,
      autoSmartYield: true,
      autoMiniGames: true,
      autoOutfitEnabled: false,
      activeOutfitId: 'starlight_idol',
      activityCalmness: 'calm',
      privacyBlindfold: false,
      doNotDisturb: false,
      quietHoursEnabled: false,
      quietHoursStart: 1,
      quietHoursEnd: 7,
      ecoMode: true,
    };
    if (!configStore || typeof configStore.getConfig !== 'function') {
      return base;
    }
    return { ...base, ...configStore.getConfig() };
  }

  function getScreenCtx() {
    if (screenVisionService && typeof screenVisionService.getContext === 'function') {
      return screenVisionService.getContext();
    }
    return {
      appName: 'Desktop',
      windowTitle: '',
      category: 'system',
      idleSeconds: 0,
      continuousFocusMinutes: 0,
      isPrivateApp: false,
      windowBounds: null,
      isFullscreen: false,
      isMaximized: false,
      isMinimized: false,
      isMusicApp: false,
      mediaHint: '',
      windowId: null,
      visibleWindows: [],
    };
  }

  function resolveVisibleWindowCandidates(workArea = null) {
    const ctx = getScreenCtx();
    let rawList = [];
    if (screenVisionService && typeof screenVisionService.getVisibleWindows === 'function') {
      try {
        const fetched = screenVisionService.getVisibleWindows({ refresh: true });
        if (Array.isArray(fetched)) rawList = fetched;
      } catch {
        rawList = [];
      }
    } else if (ctx && Array.isArray(ctx.visibleWindows)) {
      rawList = ctx.visibleWindows;
    }

    const candidates = [];
    const seenIds = new Set();

    // Always include active foreground window first if perchable
    if (
      ctx &&
      !ctx.isFullscreen &&
      !ctx.isMinimized &&
      !ctx.isPrivateApp &&
      ctx.windowBounds &&
      ctx.windowBounds.width > 180 &&
      ctx.windowBounds.height > 120
    ) {
      const fgId = ctx.windowId || '';
      if (fgId) seenIds.add(fgId);
      candidates.push({
        windowId: ctx.windowId || null,
        appName: ctx.appName || 'Window',
        title: ctx.windowTitle || '',
        bounds: ctx.windowBounds,
        isMaximized: Boolean(ctx.isMaximized),
        isFullscreen: false,
        zIndex: 0,
      });
    }

    for (let i = 0; i < rawList.length; i += 1) {
      const item = rawList[i];
      if (!item || !item.bounds || item.isFullscreen) continue;
      if (item.bounds.width <= 180 || item.bounds.height <= 120) continue;
      if (item.windowId && seenIds.has(item.windowId)) continue;
      if (item.windowId) seenIds.add(item.windowId);
      candidates.push({
        windowId: item.windowId || null,
        appName: item.appName || item.title || 'Window',
        title: item.title || '',
        bounds: item.bounds,
        isMaximized: Boolean(item.isMaximized),
        isFullscreen: false,
        zIndex: i + 1,
      });
    }

    if (!workArea) return candidates;
    return candidates.filter((c) => {
      const b = c.bounds;
      const overlapX = Math.min(b.x + b.width, workArea.x + workArea.width) - Math.max(b.x, workArea.x);
      const overlapY = Math.min(b.y + b.height, workArea.y + workArea.height) - Math.max(b.y, workArea.y);
      return overlapX > 60 && overlapY > 40;
    });
  }

  function resolveDisplays() {
    try {
      if (typeof getDisplays === 'function') {
        const list = getDisplays();
        if (Array.isArray(list) && list.length > 0) return list;
      }
      const electron = getElectron();
      if (electron && electron.screen && typeof electron.screen.getAllDisplays === 'function') {
        const primaryId =
          typeof electron.screen.getPrimaryDisplay === 'function'
            ? electron.screen.getPrimaryDisplay().id
            : null;
        const all = electron.screen.getAllDisplays();
        if (Array.isArray(all) && all.length > 0) {
          return all.map((d) => ({
            id: String(d.id),
            bounds: d.bounds,
            workArea: d.workArea,
            primary: d.id === primaryId,
          }));
        }
      }
    } catch {
      // fallback to default synthetic display
    }
    return [DEFAULT_DISPLAY];
  }

  function getDisplayForPoint(px, py) {
    const displays = resolveDisplays();
    for (const d of displays) {
      const b = d.bounds || d.workArea;
      if (!b) continue;
      if (px >= b.x && px < b.x + b.width && py >= b.y && py < b.y + b.height) {
        return d;
      }
    }
    let nearest = displays[0];
    let bestDist = Infinity;
    for (const d of displays) {
      const b = d.workArea || d.bounds;
      if (!b) continue;
      const cx = b.x + b.width * 0.5;
      const cy = b.y + b.height * 0.5;
      const dist = Math.hypot(px - cx, py - cy);
      if (dist < bestDist) {
        bestDist = dist;
        nearest = d;
      }
    }
    return nearest || DEFAULT_DISPLAY;
  }

  function readCursorPoint() {
    try {
      if (typeof getCursorPoint === 'function') {
        return getCursorPoint();
      }
      const electron = getElectron();
      if (electron && electron.screen && typeof electron.screen.getCursorScreenPoint === 'function') {
        return electron.screen.getCursorScreenPoint();
      }
    } catch {
      // ignore cursor read failure
    }
    return null;
  }

  function readPetBounds() {
    try {
      if (typeof getPetBounds === 'function') {
        const b = getPetBounds();
        if (
          b &&
          Number.isFinite(b.x) &&
          Number.isFinite(b.y) &&
          b.width > 0 &&
          b.height > 0
        ) {
          return {
            x: b.x,
            y: b.y,
            width: Math.round(b.width),
            height: Math.round(b.height),
          };
        }
      }
    } catch {
      // ignore
    }
    return null;
  }

  function checkPetVisible() {
    if (typeof isPetVisible === 'function') {
      try {
        return Boolean(isPetVisible());
      } catch {
        return true;
      }
    }
    return true;
  }

  function checkUserInteracting() {
    if (userDragging) return true;
    if (typeof isUserInteracting === 'function') {
      try {
        return Boolean(isUserInteracting());
      } catch {
        return false;
      }
    }
    return false;
  }

  // -------------------------------------------------------------------------
  // Runtime Habitat & OS Sense State
  // -------------------------------------------------------------------------

  const initialDisplay = resolveDisplays()[0] || DEFAULT_DISPLAY;
  const initialWorkArea = initialDisplay.workArea || initialDisplay.bounds;

  let running = false;
  let tickTimer = null;
  let loadTimer = null;
  let batteryTimer = null;
  let batteryBootTimer = null;
  let clipboardTimer = null;
  let circadianTimer = null;
  let reminderTimer = null;
  let lastTickMs = Date.now();
  let lastStateEmitMs = 0;
  let lastPerchProbeMs = 0;
  let lastPerchOcclusionProbeMs = 0;
  let isReconcilingBounds = false;
  let lastReminderQuickCheckMs = 0;

  let petWidth = 440;
  let petHeight = 620;
  let posX = Math.round(initialWorkArea.x + initialWorkArea.width - petWidth - 24);
  let posY = Math.round(initialWorkArea.y + initialWorkArea.height - petHeight);

  let state = 'grounded';
  let pose = 'standing';
  let facing = -1; // -1 = facing left/inward from right corner, 1 = facing right
  let walkPhase = 0;
  let perchedApp = null;
  let perchedWindowTitle = null;
  let edgeSide = null;
  let fallVelocityX = 0;
  let fallVelocityY = 0;
  let flightVelX = 0;
  let flightVelY = 0;
  let fallStartY = posY;
  let bounceCount = 0;
  let landedOnceOnFall = false;

  let userDragging = false;
  let isFullscreenDodging = false;
  let preDodgePos = null;

  // Smooth glide/walk/hop motion target
  let moveTarget = null; // { x, y, mode: 'walk' | 'glide' | 'hop', speed, startX, startY, elapsed, duration, arcHeight, onArrive }
  let perchTarget = null; // { windowId, appName, windowTitle, bounds, relativeX, rideTarget, onTopEdge, mode, clingSide, settled }
  let nextAutonomousAt = Date.now() + 90000;
  let stateEnteredAt = Date.now();
  let stateDwellUntil = 0;
  let poseHoldUntil = 0;
  let userPlacementLockUntil = 0;

  // Wave 9 Real-Window Playground state
  const perchDragSamples = [];
  let lastWindowCoasterAt = 0;
  let lastCloseBtnTeaseAt = 0;
  let lastAppEmbodimentAt = 0;
  let nextTitlebarStrollAt = 0;
  let codingEmbodimentCycle = 0;

  // Instant Window-Switch Reactivity (debounced 2s, 45s per-app cooldown)
  let bootSeededApp = false;
  let lastObservedAppKey = '';
  let pendingAppSwitch = null;
  const lastAppSwitchedByKey = new Map();
  let lastAnyAppSwitchedAt = 0;

  // Autonomous Contextual Outfit Engine (Wave 6)
  let activeOutfitId = normalizeOutfitId(getCfg().activeOutfitId, 'starlight_idol');
  let outfitBootMs = Date.now();
  let lastOutfitCheckMs = 0;
  let lastAutonomousOutfitAt = 0;
  let manualOutfitPinUntil = 0;
  let lastOutfitChangeAt = null;
  let syncingOutfitToConfig = false;

  // Autonomous Hotkey-Free Agency (Wave 7)
  let serviceBootMs = Date.now();
  let autoPrivacyActive = false;
  let prePrivacyPos = null;
  let autoYieldActive = false;
  let autoYieldReason = null;
  let yieldClearSinceMs = 0;
  const busyCursorSamples = [];
  let nextApproachCursorAt = Date.now() + 240000;
  let lastApproachCursorAt = 0;
  let pendingProactiveVisionAt = 0;
  let pendingProactiveVisionApp = null;
  let lastProactiveVisionAt = 0;
  let lastTeaBreakAt = 0;
  let lastStudyCompanionAt = 0;
  let lastStretchSuggestAt = 0;
  let lastAutoDiaryDate = '';
  let lastMiniGameInviteAt = 0;
  let nextMiniGameKind = 'fortune';
  let lastDailyLifeCheckMs = 0;

  // Edge peek & sneak-nap tracking
  let peekSettled = false;
  let peekSpotted = false;
  let peekRecoverAt = 0;
  let isSneakNapping = false;
  let lastSneakNapCaughtAt = 0;

  // Cursor tease / chase tracking
  const cursorSamples = [];
  let cursorChaseEndsAt = 0;
  let lastCursorCaughtAt = 0;

  // Music tracking
  let isMusicVibing = false;
  let musicHint = '';
  let musicLastSeenAt = 0;
  let lastMusicEventKey = '';
  let lastMusicEventAt = 0;

  // OS Senses
  let circadianPhase = computeCircadianPhase(new Date());
  let hasBattery = false;
  let batteryPercent = null;
  let onAcPower = true;
  let lowBatteryAlerted = false;
  let lastLowBatteryAt = 0;
  let lastPowerEventAt = 0;

  let prevCpuTotals = readCpuTotals();
  let cpuPercent = 0;
  let ramPercent = Math.round((1 - os.freemem() / Math.max(1, os.totalmem())) * 100);
  let consecutiveHighLoad = 0;
  let lastHighLoadAt = 0;

  // Clipboard watcher
  let lastClipboardHash = '';
  let lastClipboardOfferAt = 0;
  let activeClipboardOffer = null;

  // Privacy-safe Typing Flow Resonance (derived strictly from idleSeconds & category; zero keylogging)
  let userFlowState = 'active';
  let activeFlowStreakSec = 0;

  // Focus Pomodoro Timer
  let focusTimer = null; // { active: true, label, totalSec, remainingSec, startedAt }
  let focusRemainingFloat = 0;
  let focusMidpointEmitted = false;

  // Persistent Starlight Reminders
  let remindersStore = [];
  (function loadRemindersFromDisk() {
    const parsed = safeReadJsonFile(remindersFile);
    const list = Array.isArray(parsed)
      ? parsed
      : parsed && Array.isArray(parsed.reminders)
        ? parsed.reminders
        : [];
    remindersStore = list
      .filter((r) => r && typeof r.id === 'string' && typeof r.text === 'string' && r.triggerAt)
      .map((r) => ({
        id: String(r.id),
        text: String(r.text).trim().slice(0, 160),
        createdAt: typeof r.createdAt === 'string' ? r.createdAt : new Date().toISOString(),
        triggerAt: String(r.triggerAt),
        completed: Boolean(r.completed),
        completedAt: typeof r.completedAt === 'string' ? r.completedAt : undefined,
      }));
  })();

  function persistRemindersToDisk() {
    // Keep all active reminders + last 20 completed for compact file size
    const active = remindersStore.filter((r) => !r.completed);
    const completed = remindersStore.filter((r) => r.completed).slice(-20);
    remindersStore = [...active, ...completed];
    try {
      safeWriteJsonFile(remindersFile, {
        reminders: remindersStore,
        updatedAt: new Date().toISOString(),
      });
    } catch {
      // ignore disk write failure
    }
  }

  function listReminders({ includeCompleted = false, limit = MAX_SNAPSHOT_REMINDERS } = {}) {
    const filtered = includeCompleted
      ? remindersStore
      : remindersStore.filter((r) => !r.completed);
    const sorted = [...filtered].sort((a, b) => {
      const ta = Date.parse(a.triggerAt) || 0;
      const tb = Date.parse(b.triggerAt) || 0;
      return ta - tb;
    });
    const sliced = Number.isFinite(limit) && limit > 0 ? sorted.slice(0, limit) : sorted;
    return sliced.map((r) => ({
      id: r.id,
      text: r.text,
      createdAt: r.createdAt,
      triggerAt: r.triggerAt,
      completed: Boolean(r.completed),
    }));
  }

  // Cooldowns & de-dup
  let lastPerchArrivedAt = 0;
  let lastEdgeSpottedAt = 0;
  let lastSentMoveX = null;
  let lastSentMoveY = null;
  let lastStateSignature = '';

  // PowerMonitor listener refs for clean teardown
  let onAcListener = null;
  let onBatteryListener = null;

  function syncBoundsFromHost({ reconcile = true } = {}) {
    const b = readPetBounds();
    if (!b) return;
    const prevW = petWidth;
    const prevH = petHeight;
    if (Number.isFinite(b.width) && b.width > 0) petWidth = Math.round(b.width);
    if (Number.isFinite(b.height) && b.height > 0) petHeight = Math.round(b.height);
    const sizeChanged = prevW !== petWidth || prevH !== petHeight;
    // Only pull host position when not actively driving movement; when size changed while anchored to a
    // window/border/ceiling, keep anchor context so reconcileActivePoseForBounds snaps to the exact edge.
    if (!moveTarget && state !== 'falling') {
      if (!sizeChanged || (!perchTarget && state !== 'edge_peeking' && pose !== 'ceiling_swing')) {
        posX = b.x;
        posY = b.y;
      }
    }
    if (sizeChanged && reconcile && !isReconcilingBounds && !checkUserInteracting()) {
      if (perchTarget && perchTarget.mode !== 'border_cling' && Number.isFinite(perchTarget.relativeX)) {
        perchTarget.relativeX = Math.round(perchTarget.relativeX - (petWidth - prevW) * 0.5);
      }
      reconcileActivePoseForBounds('host_resized');
    }
  }

  function getSeatOffsetFromTop() {
    return Math.round(petHeight * POSE_ANCHOR_Y_RATIOS.sit_edge);
  }

  function getAnchorOffsetForPose(poseMode = 'standing') {
    const ratio = POSE_ANCHOR_Y_RATIOS[poseMode] ?? POSE_ANCHOR_Y_RATIOS.standing;
    return Math.round(petHeight * ratio);
  }

  function getFacingDir() {
    return facing < 0 ? 'left' : 'right';
  }

  function getPoseAnchorYRatio(poseMode = pose) {
    return POSE_ANCHOR_Y_RATIOS[poseMode] ?? POSE_ANCHOR_Y_RATIOS.standing;
  }

  function getFootOffset() {
    // Foot line (~90% of window height) -> distance from bottom is ~10%
    return Math.round(petHeight * (1 - POSE_ANCHOR_Y_RATIOS.standing));
  }

  function getCurrentWorkArea() {
    const display = getDisplayForPoint(posX + petWidth * 0.5, posY + petHeight * 0.5);
    return display.workArea || display.bounds || DEFAULT_DISPLAY.workArea;
  }

  function getGroundY(workArea) {
    const wa = workArea || getCurrentWorkArea();
    return Math.round(wa.y + wa.height - petHeight);
  }

  function getHomeCornerPos(workArea) {
    const wa = workArea || getCurrentWorkArea();
    return {
      x: Math.round(wa.x + wa.width - petWidth - 24),
      y: getGroundY(wa),
    };
  }

  function getFocusState() {
    return focusTimer ? { ...focusTimer } : null;
  }

  function getHabitatPayload() {
    return {
      pose,
      poseAnchorYRatio: getPoseAnchorYRatio(pose),
      facing: getFacingDir(),
      state,
      perchedApp,
      perchedWindowId: perchTarget ? perchTarget.windowId : null,
      edgeSide,
      x: Math.round(posX),
      y: Math.round(posY),
      flightVelX: Math.round(flightVelX),
      flightVelY: Math.round(flightVelY),
      walkPhase: Number(walkPhase.toFixed(3)),
    };
  }

  function isFloatingWindowBorderCling() {
    return Boolean(
      state === 'edge_peeking' &&
        perchTarget &&
        perchTarget.mode === 'border_cling' &&
        !perchTarget.isMaximized &&
        !perchTarget.isScreenEdge
    );
  }

  function resolveWindowBorderSide() {
    if (state !== 'edge_peeking') return null;
    if (isFloatingWindowBorderCling()) {
      return (
        (perchTarget && perchTarget.windowSide) ||
        (edgeSide === 'left' ? 'right' : edgeSide === 'right' ? 'left' : null)
      );
    }
    return edgeSide;
  }

  function buildSnapshot() {
    const isWindowBorder = isFloatingWindowBorderCling();
    const windowBorderSide = resolveWindowBorderSide();
    return {
      state,
      pose,
      poseAnchorYRatio: getPoseAnchorYRatio(pose),
      facing,
      facingDir: getFacingDir(),
      walkPhase: Number(walkPhase.toFixed(3)),
      x: Math.round(posX),
      y: Math.round(posY),
      flightVelX: Math.round(flightVelX),
      flightVelY: Math.round(flightVelY),
      perchedApp,
      perchedWindowTitle,
      perchedWindowId: perchTarget ? perchTarget.windowId : null,
      edgeSide,
      isWindowBorder,
      windowBorderSide,
      isSneakNapping,
      fallVelocityY: Math.round(fallVelocityY),
      circadianPhase,
      circadianLabelZh: getCircadianLabelZh(circadianPhase),
      batteryPercent,
      hasBattery,
      onAcPower,
      cpuPercent,
      ramPercent,
      isMusicVibing,
      musicHint,
      isFullscreenDodging,
      userDragging,
      userFlowState,
      userFlowLabelZh: USER_FLOW_LABELS_ZH[userFlowState] || USER_FLOW_LABELS_ZH.active,
      freeFlightMode: Boolean(getCfg().freeFlightMode),
      autoPrivacyActive,
      autoYieldActive,
      autoProactiveVision: Boolean(getCfg().autoProactiveVision),
      autoApproachCursor: Boolean(getCfg().autoApproachCursor),
      autoPrivacyShield: Boolean(getCfg().autoPrivacyShield),
      autoSmartYield: Boolean(getCfg().autoSmartYield),
      autoMiniGames: Boolean(getCfg().autoMiniGames),
      activeOutfitId,
      activeOutfitLabelZh: OUTFIT_LABELS_ZH[activeOutfitId] || OUTFIT_LABELS_ZH.starlight_idol,
      autoOutfitEnabled: Boolean(getCfg().autoOutfitEnabled),
      activityCalmness: getCalmnessMode(getCfg()),
      lastOutfitChangeAt,
      focusTimer: getFocusState(),
      reminders: listReminders({ includeCompleted: false, limit: MAX_SNAPSHOT_REMINDERS }),
      activeClipboardOffer: activeClipboardOffer ? { ...activeClipboardOffer } : null,
      updatedAt: new Date().toISOString(),
    };
  }

  function computeDiscreteSignature(snap) {
    return [
      snap.state,
      snap.pose,
      snap.facing,
      snap.perchedApp || '',
      snap.perchedWindowId || '',
      snap.edgeSide || '',
      snap.isWindowBorder ? '1' : '0',
      snap.windowBorderSide || '',
      snap.isSneakNapping ? '1' : '0',
      snap.circadianPhase,
      snap.batteryPercent === null ? 'n' : snap.batteryPercent,
      snap.onAcPower ? '1' : '0',
      Math.round(snap.cpuPercent / 5),
      Math.round(snap.ramPercent / 5),
      snap.isMusicVibing ? '1' : '0',
      snap.musicHint || '',
      snap.isFullscreenDodging ? '1' : '0',
      snap.userDragging ? '1' : '0',
      snap.userFlowState,
      snap.freeFlightMode ? '1' : '0',
      snap.autoPrivacyActive ? '1' : '0',
      snap.autoYieldActive ? '1' : '0',
      snap.activeOutfitId,
      snap.autoOutfitEnabled ? '1' : '0',
      snap.activityCalmness || 'calm',
      snap.focusTimer ? `${snap.focusTimer.active ? 1 : 0}:${snap.focusTimer.remainingSec}:${snap.focusTimer.label}` : '',
      Array.isArray(snap.reminders) ? snap.reminders.map((r) => `${r.id}@${r.triggerAt}`).join(',') : '',
      snap.activeClipboardOffer ? snap.activeClipboardOffer.id : '',
    ].join('|');
  }

  function emitState(force = false) {
    if (typeof onStateChange !== 'function' && typeof onHabitatChange !== 'function') return;
    const nowMs = Date.now();
    const snap = buildSnapshot();
    const sig = computeDiscreteSignature(snap);
    const discreteChanged = sig !== lastStateSignature;
    const isAnimating =
      Boolean(moveTarget) ||
      state === 'flying' ||
      state === 'floating' ||
      state === 'strolling' ||
      state === 'falling' ||
      state === 'cursor_chasing' ||
      state === 'music_vibing';

    if (!force && !discreteChanged) {
      if (!isAnimating || nowMs - lastStateEmitMs < STATE_EMIT_ACTIVE_MS) {
        return;
      }
    }

    lastStateSignature = sig;
    lastStateEmitMs = nowMs;
    if (typeof onStateChange === 'function') {
      try {
        onStateChange(snap);
      } catch {
        // ignore listener errors
      }
    }
    if (typeof onHabitatChange === 'function') {
      try {
        onHabitatChange(getHabitatPayload());
      } catch {
        // ignore listener errors
      }
    }
  }

  function emitMove(force = false) {
    if (typeof onMoveCommand !== 'function') return;
    if (checkUserInteracting() || !checkPetVisible()) return;
    const rx = Math.round(posX);
    const ry = Math.round(posY);
    if (!force && rx === lastSentMoveX && ry === lastSentMoveY) {
      return;
    }
    lastSentMoveX = rx;
    lastSentMoveY = ry;
    try {
      onMoveCommand({
        x: rx,
        y: ry,
        width: petWidth,
        height: petHeight,
        moveOnly: true,
        facing,
        facingDir: getFacingDir(),
        walkPhase: Number(walkPhase.toFixed(3)),
        state,
        pose,
        poseAnchorYRatio: getPoseAnchorYRatio(pose),
        perchedApp,
        edgeSide,
        flightVelX: Math.round(flightVelX),
        flightVelY: Math.round(flightVelY),
        fallVelocityY: Math.round(fallVelocityY),
      });
    } catch {
      // ignore move callback error
    }
  }

  function emitWorldEvent(type, extra = {}) {
    if (typeof onWorldEvent !== 'function') return;
    const payload = {
      id: generateId('wevt'),
      type,
      timestamp: new Date().toISOString(),
      state,
      ...extra,
      worldState: buildSnapshot(),
    };
    try {
      onWorldEvent(payload);
    } catch {
      // ignore listener error
    }
  }

  function getCalmnessMode(cfg = getCfg()) {
    const raw = typeof cfg.activityCalmness === 'string' ? cfg.activityCalmness.trim().toLowerCase() : 'calm';
    return VALID_ACTIVITY_CALMNESS.has(raw) ? raw : 'calm';
  }

  function getCalmnessProfile(cfg = getCfg()) {
    return ACTIVITY_CALMNESS_PROFILES[getCalmnessMode(cfg)] || ACTIVITY_CALMNESS_PROFILES.calm;
  }

  function scheduleNextAutonomous(minSec = null, maxSec = null) {
    const profile = getCalmnessProfile();
    const lo = Number.isFinite(minSec) ? minSec : profile.roamMinSec;
    const hi = Number.isFinite(maxSec) ? maxSec : profile.roamMaxSec;
    const span = Math.max(1, hi - lo);
    const candidate = Date.now() + (lo + Math.random() * span) * 1000;
    nextAutonomousAt = Math.max(candidate, userPlacementLockUntil);
  }

  function schedulePerchDwell(cfg = getCfg()) {
    const profile = getCalmnessProfile(cfg);
    const span = Math.max(1, profile.perchDwellMaxSec - profile.perchDwellMinSec);
    return Math.max(
      userPlacementLockUntil,
      Date.now() + (profile.perchDwellMinSec + Math.random() * span) * 1000
    );
  }

  function scheduleTitlebarStroll(cfg = getCfg()) {
    const profile = getCalmnessProfile(cfg);
    if (!profile.titlebarStrollEnabled) return 0;
    const span = Math.max(1, profile.titlebarStrollMaxSec - profile.titlebarStrollMinSec);
    return Math.max(
      userPlacementLockUntil,
      Date.now() + (profile.titlebarStrollMinSec + Math.random() * span) * 1000
    );
  }

  function isPoseHeld(nowMs = Date.now()) {
    return (
      nowMs < poseHoldUntil &&
      (pose === 'tea_snack' ||
        pose === 'wave_cheer' ||
        pose === 'study_read' ||
        pose === 'stretch_cat' ||
        pose === 'ceiling_swing' ||
        pose === 'goofy_tease')
    );
  }

  function isPointOccludedByEarlierWindow(px, py, earlierWins) {
    if (!Array.isArray(earlierWins) || earlierWins.length === 0) return false;
    for (const win of earlierWins) {
      const b = win && win.bounds;
      if (!b || b.width <= 0 || b.height <= 0) continue;
      // 2px inset prevents windows merely touching along a shared edge from falsely occluding each other
      if (px > b.x + 2 && px < b.x + b.width - 2 && py > b.y + 2 && py < b.y + b.height - 2) {
        return true;
      }
    }
    return false;
  }

  function resolvePreferredSitPose(explicitPose = null) {
    if (explicitPose === 'loli_sit' || explicitPose === 'loli_sit_barefoot' || explicitPose === 'sit_edge') {
      return explicitPose;
    }
    // Wave 12: naturally mix BOTH dangling-legs sit_edge (~50%) AND W-sit loli_sit (~50%) across ALL 8 outfits!
    const loliPose = isBarefootOutfit(activeOutfitId) ? 'loli_sit_barefoot' : 'loli_sit';
    return Math.random() < 0.5 ? loliPose : 'sit_edge';
  }

  function defaultPoseForState(targetState) {
    if (userDragging) return 'grab_dangle';
    switch (targetState) {
      case 'flying':
        return 'fly_dash';
      case 'floating':
        return 'float_hover';
      case 'strolling':
      case 'cursor_chasing':
        return 'walk_skip';
      case 'perching':
        return 'sit_edge';
      case 'edge_peeking':
        return 'peek_side';
      case 'watching_top':
        return 'peek_top';
      case 'sleeping_corner':
        return 'sleep_curl';
      case 'falling':
        return 'grab_dangle';
      default:
        return 'standing';
    }
  }

  function transitionState(nextState, { keepMove = false, poseOverride = null } = {}) {
    if (state !== nextState) {
      state = nextState;
      stateEnteredAt = Date.now();
    }
    pose =
      poseOverride && POSE_MODES.includes(poseOverride)
        ? poseOverride
        : defaultPoseForState(nextState);
    if (!keepMove) {
      moveTarget = null;
    }
    if (
      nextState !== 'perching' &&
      nextState !== 'watching_top' &&
      nextState !== 'edge_peeking' &&
      nextState !== 'sleeping_corner'
    ) {
      perchedApp = null;
      perchedWindowTitle = null;
      perchTarget = null;
    }
    if (nextState !== 'edge_peeking' && nextState !== 'perching') {
      edgeSide = null;
    }
    if (nextState !== 'edge_peeking') {
      peekSettled = false;
      peekSpotted = false;
      peekRecoverAt = 0;
    }
    if (nextState !== 'sleeping_corner') {
      isSneakNapping = false;
    }
    if (nextState !== 'falling') {
      fallVelocityX = 0;
      fallVelocityY = 0;
      bounceCount = 0;
      landedOnceOnFall = false;
    }
    if (nextState !== 'music_vibing') {
      isMusicVibing = false;
    }
    if (nextState !== 'dodging') {
      isFullscreenDodging = false;
    }
    emitState(true);
  }

  // -------------------------------------------------------------------------
  // Perch & Landing Surface Geometry
  // -------------------------------------------------------------------------

  function isWindowMaximizedOnWorkArea(targetBounds, workArea, isMaximizedFlag = false) {
    if (!targetBounds || !workArea) return Boolean(isMaximizedFlag);
    if (isMaximizedFlag) return true;
    const nearTop = targetBounds.y <= workArea.y + 40;
    const coversWide = targetBounds.width >= workArea.width * 0.82;
    const coversTall = targetBounds.height >= workArea.height * 0.78;
    return nearTop && coversWide && coversTall;
  }

  function computeWindowBorderClingSpot(targetBounds, workArea, sideOverride = null, isMaximizedFlag = false) {
    if (!targetBounds || !workArea) return null;
    if (targetBounds.width <= 180 || targetBounds.height <= 120) return null;

    const groundY = getGroundY(workArea);
    const looksMax = isWindowMaximizedOnWorkArea(targetBounds, workArea, isMaximizedFlag);

    const distLeft = Math.abs(posX - targetBounds.x);
    const distRight = Math.abs(targetBounds.x + targetBounds.width - (posX + petWidth));
    let windowSide =
      sideOverride === 'left' || sideOverride === 'right'
        ? sideOverride
        : distRight <= distLeft
          ? 'right'
          : 'left';

    let targetX;
    let targetY;
    let spriteEdgeSide;
    let arrivalFacing;
    let isScreenEdge = Boolean(looksMax);

    if (looksMax) {
      // Maximized window / Screen edge: exact flush vertical cut ratios (peek_left 0.420, peek_right 0.580)!
      // The hidden 42% tucks cleanly past the monitor edge so the clip line sits flush on wa.x / wa.x+wa.width.
      targetX =
        windowSide === 'left'
          ? Math.round(workArea.x - petWidth * PEEK_LEFT_CUT_RATIO)
          : Math.round(workArea.x + workArea.width - petWidth * PEEK_RIGHT_CUT_RATIO);
      targetY = Math.round(
        clamp(groundY - Math.round(petHeight * 0.12), workArea.y + 72, groundY)
      );
      spriteEdgeSide = windowSide; // 'left' -> peek_left, 'right' -> peek_right
      arrivalFacing = windowSide === 'left' ? 1 : -1;
      isScreenEdge = true;
    } else {
      // Floating window: peeks OUTWARD with 0.0px gap using exact flush vertical cut lines!
      // Floating LEFT border (wb.x) -> peeks OUTWARD left (facing -1, peek_right cut at 0.580): wb.x - round(petWidth * 0.58)
      // Floating RIGHT border (wb.x + wb.width) -> peeks OUTWARD right (facing +1, peek_left cut at 0.420): wb.x + wb.width - round(petWidth * 0.42)
      const leftOutX = Math.round(targetBounds.x - petWidth * PEEK_RIGHT_CUT_RATIO);
      const rightOutX = Math.round(targetBounds.x + targetBounds.width - petWidth * PEEK_LEFT_CUT_RATIO);
      const canFitLeftOut = leftOutX >= workArea.x - Math.round(petWidth * 0.16);
      const canFitRightOut = rightOutX + petWidth <= workArea.x + workArea.width + Math.round(petWidth * 0.16);

      if (!sideOverride) {
        if (windowSide === 'left' && !canFitLeftOut && canFitRightOut) {
          windowSide = 'right';
        } else if (windowSide === 'right' && !canFitRightOut && canFitLeftOut) {
          windowSide = 'left';
        }
      }

      if ((windowSide === 'left' && !canFitLeftOut) || (windowSide === 'right' && !canFitRightOut)) {
        // Window sits flush against the monitor border -> fall back cleanly to inward screen-edge peek!
        targetX =
          windowSide === 'left'
            ? Math.round(workArea.x - petWidth * PEEK_LEFT_CUT_RATIO)
            : Math.round(workArea.x + workArea.width - petWidth * PEEK_RIGHT_CUT_RATIO);
        spriteEdgeSide = windowSide;
        arrivalFacing = windowSide === 'left' ? 1 : -1;
        isScreenEdge = true;
      } else {
        targetX = windowSide === 'left' ? leftOutX : rightOutX;
        // Floating LEFT border uses peek_right (cut/hands at 0.580 on right side of sprite -> edgeSide='right', facing=-1)
        // Floating RIGHT border uses peek_left (cut/hands at 0.420 on left side of sprite -> edgeSide='left', facing=+1)
        spriteEdgeSide = windowSide === 'left' ? 'right' : 'left';
        arrivalFacing = windowSide === 'left' ? -1 : 1;
        isScreenEdge = false;
      }

      const midGripY =
        targetBounds.y +
        Math.round(targetBounds.height * 0.26) -
        getAnchorOffsetForPose('peek_side');
      targetY = Math.round(clamp(midGripY, workArea.y + 18, Math.max(workArea.y + 18, groundY - 12)));
    }

    return {
      x: targetX,
      y: targetY,
      onTopEdge: false,
      onBottomEdge: false,
      mode: 'border_cling',
      pose: 'peek_side',
      clingSide: spriteEdgeSide,
      windowSide,
      isScreenEdge,
      arrivalFacing,
    };
  }

  function computeTopAnchorSpot(
    targetBounds,
    workArea,
    targetPose = 'sit_edge',
    isMaximizedFlag = false,
    { allowSideFallback = false } = {}
  ) {
    if (!targetBounds || !workArea) return null;
    if (targetBounds.width <= 180 || targetBounds.height <= 120) return null;
    if (targetBounds.width < Math.round(petWidth * MIN_PERCH_WIDTH_RATIO)) {
      return allowSideFallback
        ? computeWindowBorderClingSpot(targetBounds, workArea, null, isMaximizedFlag)
        : null;
    }

    const groundY = getGroundY(workArea);
    const minX = workArea.x + 10;
    const maxX = Math.max(minX, workArea.x + workArea.width - petWidth - 10);
    const anchorRatio = getPoseAnchorYRatio(targetPose);
    // Allow generous top overhang (-22% for sit_edge/peek_top, -32% for anchorY=0.88 loli_sit poses
    // matching electron/main.cjs's 34% allowTopOverhang) so she sits cleanly on 912px laptop screens!
    const idealY = Math.round(targetBounds.y - petHeight * anchorRatio);
    const isDeepFloorSit = targetPose === 'loli_sit' || targetPose === 'loli_sit_barefoot';
    const minVisibleY = workArea.y - Math.round(petHeight * (isDeepFloorSit ? 0.32 : 0.22));
    const looksMaximized = isWindowMaximizedOnWorkArea(targetBounds, workArea, isMaximizedFlag);

    const rightMargin =
      targetBounds.width >= petWidth + TITLEBAR_CONTROLS_CLEARANCE_PX + 20
        ? TITLEBAR_CONTROLS_CLEARANCE_PX
        : 20;
    const rightSpotX = clamp(targetBounds.x + targetBounds.width - petWidth - rightMargin, minX, maxX);
    const leftSpotX = clamp(targetBounds.x + 20, minX, maxX);
    const chosenX =
      Math.abs(posX - rightSpotX) <= Math.abs(posX - leftSpotX) ? rightSpotX : leftSpotX;

    if (!looksMaximized && targetBounds.y >= workArea.y + 18 && idealY >= minVisibleY && idealY <= groundY) {
      return {
        x: Math.round(chosenX),
        y: idealY,
        onTopEdge: true,
        onBottomEdge: false,
        mode: targetPose === 'peek_top' ? 'watch_top' : targetPose === 'sleep_curl' ? 'sleep_corner' : 'top_edge',
        pose: targetPose,
        clingSide: null,
        windowSide: null,
        arrivalFacing: chosenX === rightSpotX ? -1 : 1,
      };
    }

    // Fallback 1: if floating window titlebar is too close to monitor top, sit cleanly on its BOTTOM border if above taskbar!
    if (!looksMaximized) {
      const bottomEdgeY = targetBounds.y + targetBounds.height;
      const bottomIdealY = Math.round(bottomEdgeY - petHeight * anchorRatio);
      if (bottomIdealY >= minVisibleY && bottomIdealY <= groundY - 8) {
        return {
          x: Math.round(chosenX),
          y: bottomIdealY,
          onTopEdge: false,
          onBottomEdge: true,
          mode: targetPose === 'peek_top' ? 'watch_top' : targetPose === 'sleep_curl' ? 'sleep_corner' : 'bottom_edge',
          pose: targetPose,
          clingSide: null,
          windowSide: null,
          arrivalFacing: chosenX === rightSpotX ? -1 : 1,
        };
      }
      if (allowSideFallback) {
        return computeWindowBorderClingSpot(targetBounds, workArea, null, isMaximizedFlag);
      }
    }

    return null;
  }

  function computePerchSpot(targetBounds, workArea, allowBorderCling = false, isMaximizedFlag = false) {
    const topSit = computeTopAnchorSpot(targetBounds, workArea, 'sit_edge', isMaximizedFlag, {
      allowSideFallback: allowBorderCling,
    });
    if (topSit) return topSit;
    if (allowBorderCling) {
      return computeWindowBorderClingSpot(targetBounds, workArea, null, isMaximizedFlag);
    }
    return null;
  }

  function findLandingSurfaceBelow(x, y, workArea) {
    const cfg = getCfg();
    const groundY = getGroundY(workArea);
    const seatOffset = getSeatOffsetFromTop();
    const minVisibleY = workArea.y - Math.round(petHeight * 0.22);

    if (cfg.worldPerchEnabled) {
      const candidates = resolveVisibleWindowCandidates(workArea);
      const petCenterX = x + petWidth * 0.5;
      let bestShelf = null;

      for (let i = 0; i < candidates.length; i += 1) {
        const win = candidates[i];
        const wb = win.bounds;
        if (!wb || wb.width <= 180 || wb.height <= 120) continue;
        if (isWindowMaximizedOnWorkArea(wb, workArea, win.isMaximized)) continue;
        const margin = Math.min(24, Math.floor(wb.width * 0.12));
        const withinHorizontalSpan =
          petCenterX >= wb.x + margin && petCenterX <= wb.x + wb.width - margin;
        if (!withinHorizontalSpan) continue;
        if (isPointOccludedByEarlierWindow(petCenterX, wb.y + 2, candidates.slice(0, i))) continue;

        // Align window top edge wb.y to her hip/seat line (~58% of pet window height)
        // so her dangling legs hang naturally OVER the top border of the user's app!
        const perchY = Math.round(wb.y - petHeight * POSE_ANCHOR_Y_RATIOS.sit_edge);
        const aboveGround = perchY <= groundY - 10;
        const visibleOnScreen = perchY >= minVisibleY;
        const belowOrAtPet = perchY >= y - 16;

        if (!aboveGround || !visibleOnScreen || !belowOrAtPet) continue;

        // Pick the highest top-edge below her seat (smallest perchY); break near-ties by frontmost zIndex
        if (
          !bestShelf ||
          perchY < bestShelf.y - 4 ||
          (Math.abs(perchY - bestShelf.y) <= 4 && win.zIndex < bestShelf.zIndex)
        ) {
          bestShelf = {
            surface: 'window',
            y: perchY,
            appName: win.appName || win.title || 'Window',
            windowTitle: win.title || '',
            windowId: win.windowId || null,
            bounds: { ...wb },
            zIndex: win.zIndex,
          };
        }
      }

      if (bestShelf) {
        return {
          surface: 'window',
          y: bestShelf.y,
          appName: bestShelf.appName,
          windowTitle: bestShelf.windowTitle,
          windowId: bestShelf.windowId,
          bounds: bestShelf.bounds,
        };
      }
    }

    return {
      surface: 'taskbar',
      y: groundY,
      appName: null,
      windowTitle: null,
      windowId: null,
      bounds: null,
    };
  }

  function isFreeFlightActive(cfg = getCfg()) {
    return Boolean(cfg.freeFlightMode) && !Boolean(cfg.worldGravityEnabled);
  }

  /**
   * Graceful 2D cubic-Bézier Starlight Flight to ANY (x, y) inside the target display's workArea!
   */
  function startStarlightFlight(
    targetX,
    targetY,
    {
      arrivalState = 'floating',
      arrivalPose = null,
      arrivalFacing = null,
      dwellSec = 0,
      duration = null,
      onArrive = null,
      allowEdgeOverflow = false,
    } = {}
  ) {
    syncBoundsFromHost();
    const display = getDisplayForPoint(targetX + petWidth * 0.5, targetY + petHeight * 0.5);
    const wa = display.workArea || display.bounds || getCurrentWorkArea();
    const groundY = getGroundY(wa);
    const minX = allowEdgeOverflow ? wa.x - Math.round(petWidth * 0.48) : wa.x + 12;
    const maxX = allowEdgeOverflow
      ? wa.x + wa.width - Math.round(petWidth * 0.52)
      : Math.max(minX, wa.x + wa.width - petWidth - 12);
    const minY = arrivalPose === 'ceiling_swing' ? wa.y : wa.y + 8;

    const clampedX = Math.round(clamp(targetX, minX, maxX));
    const clampedY = Math.round(clamp(targetY, minY, groundY));
    const startX = posX;
    const startY = posY;
    const dx = clampedX - startX;
    const dy = clampedY - startY;
    const dist = Math.hypot(dx, dy);

    const resolvedPose = arrivalPose || defaultPoseForState(arrivalState);
    const finalizeArrival = () => {
      if (arrivalFacing === -1 || arrivalFacing === 1) {
        facing = arrivalFacing;
      }
      transitionState(arrivalState, { poseOverride: resolvedPose });
      if (dwellSec > 0) {
        stateDwellUntil = Date.now() + dwellSec * 1000;
      }
      scheduleNextAutonomous();
      if (typeof onArrive === 'function') onArrive();
      emitState(true);
    };

    if (dist < 6) {
      posX = clampedX;
      posY = clampedY;
      emitMove(true);
      finalizeArrival();
      return true;
    }

    // Build calm, monotonic cubic-Bézier control points (gentle lift, zero horizontal backtracking/twitch!)
    const perpScale = clamp(dist * 0.16, 12, 72);
    const lateralSway = Math.min(perpScale * 0.2, Math.abs(dx) * 0.14);
    const arcLift = clamp(dist * 0.14, 24, 92);
    const swaySign = dx >= 0 ? -1 : 1;
    const cp1x = startX + dx * 0.32 + swaySign * lateralSway;
    const cp1y = Math.max(minY, startY + dy * 0.22 - arcLift);
    const cp2x = startX + dx * 0.72 - swaySign * lateralSway * 0.75;
    const cp2y = Math.max(minY, startY + dy * 0.78 - arcLift * 0.65);

    const flightDuration =
      Number.isFinite(duration) && duration > 0
        ? clamp(duration, 0.25, 2.2)
        : clamp(dist / 420, 0.48, 1.55);

    // Lock facing ONCE at flight start and NEVER flip mid-flight!
    const lockedFacing = Math.abs(dx) > 4 ? (dx >= 0 ? 1 : -1) : facing;
    facing = lockedFacing;
    transitionState('flying', { keepMove: true, poseOverride: 'fly_dash' });
    moveTarget = {
      x: clampedX,
      y: clampedY,
      mode: 'bezier_fly',
      startX,
      startY,
      cp1x,
      cp1y,
      cp2x,
      cp2y,
      lockedFacing,
      elapsed: 0,
      duration: flightDuration,
      onArrive: finalizeArrival,
    };
    emitState(true);
    return true;
  }

  function startFlyAnywhere({ workArea = null, targetX = null, targetY = null } = {}) {
    syncBoundsFromHost();
    const wa = workArea || getCurrentWorkArea();
    const groundY = getGroundY(wa);
    const minX = wa.x + 20;
    const maxX = Math.max(minX, wa.x + wa.width - petWidth - 20);
    const minY = wa.y + 18;
    const maxY = Math.max(minY, groundY - 12);

    let destX = Number.isFinite(targetX) ? targetX : minX + Math.random() * (maxX - minX);
    let destY = Number.isFinite(targetY) ? targetY : minY + Math.random() * (maxY - minY);
    if (!Number.isFinite(targetX) && !Number.isFinite(targetY)) {
      for (let i = 0; i < 6; i += 1) {
        if (Math.hypot(destX - posX, destY - posY) >= 220) break;
        destX = minX + Math.random() * (maxX - minX);
        destY = minY + Math.random() * (maxY - minY);
      }
    }

    return startStarlightFlight(destX, destY, {
      arrivalState: 'floating',
      arrivalPose: 'float_hover',
      dwellSec: 28 + Math.random() * 20,
    });
  }

  function startWeightlessMomentumGlide(vx = 0, vy = 0) {
    syncBoundsFromHost();
    const initVx = clamp(vx, -1200, 1200);
    const initVy = clamp(vy, -1000, 1000);
    if (Math.abs(initVx) > 20) {
      facing = initVx > 0 ? 1 : -1;
    }
    transitionState('flying', { keepMove: true, poseOverride: 'fly_dash' });
    moveTarget = {
      mode: 'glide_momentum',
      vx: initVx,
      vy: initVy,
      onArrive() {
        transitionState('floating', { poseOverride: 'float_hover' });
        scheduleNextAutonomous();
      },
    };
    emitState(true);
    return true;
  }

  function handleWindowVanished({ appName = null, windowTitle = null, reason = 'window_closed' } = {}) {
    // Emergency window-disappeared override: poseHoldUntil & dwell timers NEVER freeze her in empty air!
    poseHoldUntil = 0;
    stateDwellUntil = 0;
    perchDragSamples.length = 0;
    perchTarget = null;
    perchedApp = null;
    perchedWindowTitle = null;
    edgeSide = null;
    peekSettled = false;
    peekSpotted = false;
    peekRecoverAt = 0;
    const cfg = getCfg();
    if (isFreeFlightActive(cfg)) {
      // Free Starlight Flight: gracefully levitate instead of crashing down!
      const wa = getCurrentWorkArea();
      const groundY = getGroundY(wa);
      const liftY = Math.max(wa.y + 18, Math.min(groundY, posY - 48));
      const driftX = clamp(
        posX + (posX > wa.x + wa.width * 0.5 ? -60 : 60),
        wa.x + 20,
        Math.max(wa.x + 20, wa.x + wa.width - petWidth - 20)
      );
      if (reason === 'minimized') {
        emitWorldEvent('window_minimized', {
          appName: appName || undefined,
          windowTitle: windowTitle || undefined,
        });
      } else {
        emitWorldEvent('starlight_levitate', {
          appName: appName || undefined,
          windowTitle: windowTitle || undefined,
          reason: reason || 'window_closed',
        });
      }
      startStarlightFlight(driftX, liftY, {
        arrivalState: 'floating',
        arrivalPose: 'float_hover',
        duration: 0.72,
      });
      return;
    }

    if (reason === 'minimized') {
      emitWorldEvent('window_minimized', {
        appName: appName || undefined,
        windowTitle: windowTitle || undefined,
      });
    }

    // Legacy optional gravity drop mode
    startFalling({
      vx: 0,
      vy: 95,
      floorCollapsed: true,
      collapsedApp: appName,
      collapsedTitle: windowTitle,
    });
  }

  function startApproachCursor({ cursorOverride = null, autonomous = true } = {}) {
    syncBoundsFromHost();
    const rawCursor =
      cursorOverride && Number.isFinite(cursorOverride.x) && Number.isFinite(cursorOverride.y)
        ? cursorOverride
        : readCursorPoint();
    if (!rawCursor || !Number.isFinite(rawCursor.x) || !Number.isFinite(rawCursor.y)) {
      return false;
    }

    const cursor = { x: Math.round(rawCursor.x), y: Math.round(rawCursor.y) };
    const display = getDisplayForPoint(cursor.x, cursor.y);
    const wa = display.workArea || display.bounds || getCurrentWorkArea();
    const groundY = getGroundY(wa);
    const minX = wa.x + 12;
    const maxX = Math.max(minX, wa.x + wa.width - petWidth - 12);

    // Float comfortably ~190px beside cursor so she NEVER blocks the user's click target!
    const sideOffset = 190;
    const rightHoverX = cursor.x + sideOffset - Math.round(petWidth * 0.12);
    const leftHoverX = cursor.x - sideOffset - Math.round(petWidth * 0.88);

    let targetX;
    if (rightHoverX <= maxX) {
      targetX = Math.max(minX, rightHoverX);
    } else if (leftHoverX >= minX) {
      targetX = Math.min(maxX, leftHoverX);
    } else {
      targetX = clamp(
        cursor.x > wa.x + wa.width * 0.5 ? minX + 40 : maxX - 40,
        minX,
        maxX
      );
    }
    const targetY = Math.round(
      clamp(cursor.y - Math.round(petHeight * 0.45), wa.y + 16, groundY)
    );
    const arrivalFacing = cursor.x >= targetX + petWidth * 0.5 ? 1 : -1;
    const chosenPose = Math.random() < 0.5 ? 'wave_cheer' : 'float_hover';

    lastApproachCursorAt = Date.now();
    return startStarlightFlight(targetX, targetY, {
      arrivalState: 'floating',
      arrivalPose: chosenPose,
      arrivalFacing,
      dwellSec: 22,
      onArrive() {
        emitWorldEvent('approached_cursor', {
          cursorX: cursor.x,
          cursorY: cursor.y,
          autonomous: Boolean(autonomous),
          pose: chosenPose,
        });
      },
    });
  }

  function startCeilingSwing({ manual = false, targetX = null, dwellSec = 42, dragSnapped = false } = {}) {
    if (!dragSnapped) {
      syncBoundsFromHost();
    }
    const wa = getCurrentWorkArea();
    const minX = wa.x + 28;
    const maxX = Math.max(minX, wa.x + wa.width - petWidth - 28);
    const desiredX = Number.isFinite(targetX)
      ? Math.round(clamp(targetX, minX, maxX))
      : Math.round(clamp(posX, minX, maxX));
    const ceilingY = wa.y; // Exact 0px flush to monitor top edge so swing ropes anchor to y = 0!
    const safeDwellSec = Number.isFinite(dwellSec) ? clamp(dwellSec, 8, 240) : 42;

    if (dragSnapped || Math.hypot(desiredX - posX, ceilingY - posY) < 8) {
      posX = desiredX;
      posY = ceilingY;
      transitionState('floating', { keepMove: false, poseOverride: 'ceiling_swing' });
      const holdUntil = Math.max(Date.now() + safeDwellSec * 1000, schedulePerchDwell());
      stateDwellUntil = holdUntil;
      poseHoldUntil = holdUntil;
      emitMove(true);
      emitWorldEvent('ceiling_swing_started', {
        x: posX,
        y: posY,
        manual: Boolean(manual),
        autonomous: !manual,
        dragSnapped: Boolean(dragSnapped),
        pose: 'ceiling_swing',
      });
      emitState(true);
      return true;
    }

    return startStarlightFlight(desiredX, ceilingY, {
      arrivalState: 'floating',
      arrivalPose: 'ceiling_swing',
      dwellSec: safeDwellSec,
      onArrive() {
        posY = ceilingY;
        const holdUntil = Math.max(Date.now() + safeDwellSec * 1000, schedulePerchDwell());
        stateDwellUntil = holdUntil;
        poseHoldUntil = holdUntil;
        emitMove(true);
        emitWorldEvent('ceiling_swing_started', {
          x: Math.round(posX),
          y: Math.round(posY),
          manual: Boolean(manual),
          autonomous: !manual,
          dragSnapped: false,
          pose: 'ceiling_swing',
        });
      },
    });
  }

  function startSneakNap({ manual = false } = {}) {
    syncBoundsFromHost();
    const wa = getCurrentWorkArea();
    const groundY = getGroundY(wa);
    const ctx = getScreenCtx();

    // Prefer curling quietly on a floating window corner if available; else cozy taskbar edge
    if (!ctx || (!ctx.isFullscreen && !ctx.isPrivateApp)) {
      const candidates = resolveVisibleWindowCandidates(null);
      for (const win of candidates) {
        const wb = win.bounds;
        const display = getDisplayForPoint(wb.x + wb.width * 0.5, wb.y + wb.height * 0.5);
        const winWa = display.workArea || display.bounds || wa;
        const spot = computeTopAnchorSpot(wb, winWa, 'sleep_curl', win.isMaximized);
        if (spot) {
          const startX = posX;
          const startY = posY;
          const dist = Math.hypot(spot.x - startX, spot.y - startY);
          transitionState('sleeping_corner', {
            keepMove: true,
            poseOverride: dist >= 16 ? 'fly_dash' : 'sleep_curl',
          });
          isSneakNapping = true;
          perchedApp = win.appName || win.title || 'Window';
          perchedWindowTitle = win.title || '';
          perchTarget = {
            windowId: win.windowId || null,
            appName: perchedApp,
            windowTitle: perchedWindowTitle,
            bounds: { ...wb },
            relativeX: spot.x - wb.x,
            relativeY: spot.y - wb.y,
            rideTarget: null,
            onTopEdge: Boolean(spot.onTopEdge),
            onBottomEdge: Boolean(spot.onBottomEdge),
            mode: 'sleep_corner',
            pose: 'sleep_curl',
            clingSide: null,
            windowSide: null,
            isScreenEdge: false,
            isMaximized: false,
            settled: false,
          };
          if (dist < 10) {
            posX = spot.x;
            posY = spot.y;
            pose = 'sleep_curl';
            perchTarget.settled = true;
            stateDwellUntil = schedulePerchDwell();
            emitMove(true);
            emitState(true);
            return true;
          }
          moveTarget = {
            x: spot.x,
            y: spot.y,
            mode: 'glide',
            startX,
            startY,
            elapsed: 0,
            duration: clamp(dist / 540, 0.35, 0.85),
            onArrive() {
              pose = 'sleep_curl';
              isSneakNapping = true;
              if (perchTarget) perchTarget.settled = true;
              stateDwellUntil = schedulePerchDwell();
              emitState(true);
            },
          };
          emitState(true);
          return true;
        }
      }
    }

    const minX = wa.x + 24;
    const maxX = Math.max(minX, wa.x + wa.width - petWidth - 24);
    const targetX = Math.round(clamp(posX, minX, maxX));
    const dist = Math.hypot(targetX - posX, groundY - posY);
    if (dist < 10) {
      posX = targetX;
      posY = groundY;
      transitionState('sleeping_corner', { keepMove: false, poseOverride: 'sleep_curl' });
      perchTarget = null;
      perchedApp = null;
      perchedWindowTitle = null;
      isSneakNapping = true;
      stateDwellUntil = schedulePerchDwell();
      emitMove(true);
      emitState(true);
      return true;
    }

    transitionState('sleeping_corner', { keepMove: true, poseOverride: 'fly_dash' });
    perchTarget = null;
    perchedApp = null;
    perchedWindowTitle = null;
    isSneakNapping = true;
    moveTarget = {
      x: targetX,
      y: groundY,
      mode: 'glide',
      startX: posX,
      startY: posY,
      elapsed: 0,
      duration: clamp(dist / 620, 0.32, 0.78),
      onArrive() {
        pose = 'sleep_curl';
        isSneakNapping = true;
        stateDwellUntil = schedulePerchDwell();
        emitState(true);
      },
    };
    emitState(true);
    return true;
  }

  function startTaskbarDaydream({ manual = false } = {}) {
    syncBoundsFromHost();
    const wa = getCurrentWorkArea();
    const groundY = getGroundY(wa);
    const minX = wa.x + 24;
    const maxX = Math.max(minX, wa.x + wa.width - petWidth - 24);
    const targetX = Math.round(clamp(posX, minX, maxX));
    const ctx = getScreenCtx();
    const dist = Math.hypot(targetX - posX, groundY - posY);

    const finalizeDaydream = () => {
      posX = targetX;
      posY = groundY;
      pose = 'peek_top';
      perchedApp = 'Taskbar';
      perchedWindowTitle = '';
      perchTarget = null;
      stateDwellUntil = schedulePerchDwell();
      emitMove(true);
      emitWorldEvent('taskbar_daydream', {
        appName: (ctx && ctx.appName && ctx.appName !== 'Desktop' ? ctx.appName : 'Taskbar'),
        pose: 'peek_top',
        manual: Boolean(manual),
        autonomous: !manual,
      });
      emitState(true);
    };

    if (dist < 10) {
      transitionState('watching_top', { keepMove: false, poseOverride: 'peek_top' });
      finalizeDaydream();
      return true;
    }

    transitionState('watching_top', { keepMove: true, poseOverride: 'fly_dash' });
    perchedApp = 'Taskbar';
    perchedWindowTitle = '';
    perchTarget = null;
    moveTarget = {
      x: targetX,
      y: groundY,
      mode: 'glide',
      startX: posX,
      startY: posY,
      elapsed: 0,
      duration: clamp(dist / 620, 0.32, 0.78),
      onArrive: finalizeDaydream,
    };
    emitState(true);
    return true;
  }

  function startBottomLoliSit({ manual = false, targetX = null, preferPose = null, dragSnapped = false } = {}) {
    if (!dragSnapped) {
      syncBoundsFromHost();
    }
    const cfg = getCfg();
    const wa = getCurrentWorkArea();
    const groundY = getGroundY(wa);
    const minX = wa.x + 24;
    const maxX = Math.max(minX, wa.x + wa.width - petWidth - 24);
    const destX = Number.isFinite(targetX)
      ? Math.round(clamp(targetX, minX, maxX))
      : Math.round(clamp(posX, minX, maxX));
    const chosenPose =
      preferPose === 'loli_sit' || preferPose === 'loli_sit_barefoot'
        ? preferPose
        : isBarefootOutfit(activeOutfitId)
          ? 'loli_sit_barefoot'
          : 'loli_sit';
    const dist = Math.hypot(destX - posX, groundY - posY);

    const finalizeBottomSit = () => {
      posX = destX;
      posY = groundY;
      transitionState('perching', { keepMove: false, poseOverride: chosenPose });
      perchedApp = 'Taskbar';
      perchedWindowTitle = '';
      perchTarget = null;
      const dwellUntil = schedulePerchDwell(cfg);
      stateDwellUntil = dwellUntil;
      if (manual) {
        poseHoldUntil = dwellUntil;
      }
      emitMove(true);
      emitWorldEvent('bottom_loli_sit', {
        pose: chosenPose,
        manual: Boolean(manual),
        autonomous: !manual,
        dragSnapped: Boolean(dragSnapped),
        outfitId: activeOutfitId,
      });
      emitState(true);
    };

    if (dragSnapped || dist < 10) {
      finalizeBottomSit();
      return true;
    }

    facing = destX >= posX ? 1 : -1;
    transitionState('perching', { keepMove: true, poseOverride: 'fly_dash' });
    perchedApp = 'Taskbar';
    perchedWindowTitle = '';
    perchTarget = null;
    moveTarget = {
      x: destX,
      y: groundY,
      mode: 'glide',
      startX: posX,
      startY: posY,
      elapsed: 0,
      duration: clamp(dist / 620, 0.32, 0.78),
      onArrive: finalizeBottomSit,
    };
    emitState(true);
    return true;
  }

  function startActivityPose(poseMode, eventType = null, { dwellSec = 14, extra = {} } = {}) {
    syncBoundsFromHost();
    const safeDwellSec = Number.isFinite(dwellSec) ? clamp(dwellSec, 3, 120) : 14;
    const wa = getCurrentWorkArea();
    const groundY = getGroundY(wa);
    const isAirborne = posY < groundY - 32 && isFreeFlightActive();
    const nextState = isAirborne ? 'floating' : 'grounded';
    transitionState(nextState, { keepMove: false, poseOverride: poseMode });
    const holdUntil = Date.now() + safeDwellSec * 1000;
    stateDwellUntil = holdUntil;
    poseHoldUntil = holdUntil;
    nextAutonomousAt = Math.max(nextAutonomousAt, holdUntil + 3000);
    if (eventType) {
      emitWorldEvent(eventType, {
        pose: poseMode,
        dwellSec: safeDwellSec,
        ...extra,
      });
    }
    emitState(true);
    return true;
  }

  // -------------------------------------------------------------------------
  // Action Starters
  // -------------------------------------------------------------------------

  function startStroll(targetXOverride, { focusBounds = null, speedScale = 1 } = {}) {
    syncBoundsFromHost();
    const wa = getCurrentWorkArea();
    const minX = wa.x + 20;
    const maxX = Math.max(minX, wa.x + wa.width - petWidth - 20);
    const groundY = getGroundY(wa);

    let targetX;
    if (Number.isFinite(targetXOverride)) {
      targetX = Math.round(clamp(targetXOverride, minX, maxX));
    } else {
      const bandMin =
        focusBounds && focusBounds.width > petWidth + 80
          ? clamp(focusBounds.x + 36, minX, maxX)
          : minX;
      const bandMax =
        focusBounds && focusBounds.width > petWidth + 80
          ? Math.max(bandMin, clamp(focusBounds.x + focusBounds.width - petWidth - 36, minX, maxX))
          : maxX;
      const span = bandMax - bandMin;
      if (span <= 60) {
        targetX = Math.round((bandMin + bandMax) * 0.5);
      } else {
        // Pick a lively destination at least 180px away from current X
        let candidate = bandMin + Math.random() * span;
        for (let i = 0; i < 6; i += 1) {
          if (Math.abs(candidate - posX) >= Math.min(220, span * 0.35)) break;
          candidate = bandMin + Math.random() * span;
        }
        targetX = Math.round(clamp(candidate, bandMin, bandMax));
      }
    }

    facing = targetX >= posX ? 1 : -1;
    transitionState('strolling', { keepMove: true, poseOverride: 'walk_skip' });
    moveTarget = {
      x: targetX,
      y: groundY,
      mode: 'walk',
      speed: STROLL_SPEED_PX_S * clamp(speedScale, 0.7, 2.2),
      onArrive() {
        transitionState('grounded');
        scheduleNextAutonomous();
      },
    };
    emitState(true);
    return true;
  }

  function startPerch({ manual = false, side = null, preferPose = null } = {}) {
    syncBoundsFromHost();
    const ctx = getScreenCtx();
    if (ctx && (ctx.isFullscreen || ctx.isPrivateApp)) {
      return false;
    }

    const candidates = resolveVisibleWindowCandidates(null);
    let chosenWin = null;
    let chosenSpot = null;

    if (preferPose === 'peek_side') {
      // Explicit window-border peek_side: works on BOTH floating and maximized windows (frontmost non-occluded)!
      for (let i = 0; i < candidates.length; i += 1) {
        const win = candidates[i];
        const wb = win.bounds;
        const display = getDisplayForPoint(wb.x + wb.width * 0.5, wb.y + wb.height * 0.5);
        const wa = display.workArea || display.bounds || getCurrentWorkArea();
        const spot = computeWindowBorderClingSpot(wb, wa, side, win.isMaximized);
        if (!spot) continue;
        const probeX = spot.windowSide === 'left' ? wb.x - 2 : wb.x + wb.width + 2;
        const probeY = spot.y + Math.round(petHeight * 0.52);
        if (!win.isMaximized && isPointOccludedByEarlierWindow(probeX, probeY, candidates.slice(0, i))) {
          continue;
        }
        chosenWin = win;
        chosenSpot = spot;
        break;
      }
      if (!chosenWin) {
        return startEdgePeek(side);
      }
    } else if (preferPose === 'peek_top') {
      // Chin & forearms resting on a non-occluded floating window's upper edge, or taskbar rim if maximized/desktop
      for (let i = 0; i < candidates.length; i += 1) {
        const win = candidates[i];
        const wb = win.bounds;
        const display = getDisplayForPoint(wb.x + wb.width * 0.5, wb.y + wb.height * 0.5);
        const wa = display.workArea || display.bounds || getCurrentWorkArea();
        const spot = computeTopAnchorSpot(wb, wa, 'peek_top', win.isMaximized);
        if (!spot) continue;
        const probeY = spot.onBottomEdge ? wb.y + wb.height - 2 : wb.y + 2;
        if (isPointOccludedByEarlierWindow(spot.x + petWidth * 0.5, probeY, candidates.slice(0, i))) {
          continue;
        }
        chosenWin = win;
        chosenSpot = spot;
        break;
      }
      if (!chosenWin) {
        // Rest chin & forearms right on top of bottom taskbar rim watching the active app!
        const wa = getCurrentWorkArea();
        const groundY = getGroundY(wa);
        const minX = wa.x + 24;
        const maxX = Math.max(minX, wa.x + wa.width - petWidth - 24);
        const targetX = Math.round(clamp(posX, minX, maxX));
        const activeWin = candidates[0] || null;
        transitionState('watching_top', { keepMove: true, poseOverride: 'peek_top' });
        perchedApp = activeWin ? activeWin.appName : (ctx && ctx.appName !== 'Desktop' ? ctx.appName : 'Taskbar');
        perchedWindowTitle = activeWin ? activeWin.title : (ctx ? ctx.windowTitle : '');
        perchTarget = null;
        moveTarget = {
          x: targetX,
          y: groundY,
          mode: 'glide',
          startX: posX,
          startY: posY,
          elapsed: 0,
          duration: 0.36,
          onArrive() {
            stateDwellUntil = schedulePerchDwell();
            emitState(true);
          },
        };
        emitState(true);
        return true;
      }
    } else {
      // Default perch / sit_window / window_loli_sit:
      // Honor explicit 'sit_edge' or 'loli_sit'/'loli_sit_barefoot'; otherwise naturally mix BOTH (~50/50)
      // and gracefully fall back from 0.88 loli_sit to 0.58 sit_edge if a window titlebar is too high!
      const isExplicitLoli = preferPose === 'loli_sit' || preferPose === 'loli_sit_barefoot';
      const primarySitPose = isExplicitLoli
        ? preferPose
        : preferPose === 'sit_edge'
          ? 'sit_edge'
          : resolvePreferredSitPose(null);

      // Pass 1: find a non-occluded floating window edge for the chosen sit pose!
      for (let i = 0; i < candidates.length; i += 1) {
        const win = candidates[i];
        const wb = win.bounds;
        const display = getDisplayForPoint(wb.x + wb.width * 0.5, wb.y + wb.height * 0.5);
        const wa = display.workArea || display.bounds || getCurrentWorkArea();
        let spot = computeTopAnchorSpot(wb, wa, primarySitPose, win.isMaximized);
        // If window titlebar is too close to monitor top for 0.88 loli_sit, gracefully fall back to 0.58 sit_edge on top edge!
        if ((!spot || !spot.onTopEdge) && !isExplicitLoli && primarySitPose !== 'sit_edge') {
          const topSitEdge = computeTopAnchorSpot(wb, wa, 'sit_edge', win.isMaximized);
          if (topSitEdge && topSitEdge.onTopEdge) {
            spot = topSitEdge;
          } else if (!spot) {
            spot = topSitEdge;
          }
        }
        if (!spot) continue;
        const probeY = spot.onBottomEdge ? wb.y + wb.height - 2 : wb.y + 2;
        if (isPointOccludedByEarlierWindow(spot.x + petWidth * 0.5, probeY, candidates.slice(0, i))) {
          continue;
        }
        chosenWin = win;
        chosenSpot = spot;
        break;
      }

      // Pass 2: maximized windows or no floating shelf!
      // - Explicit sit_window / loli_sit / loli_sit_barefoot -> sit cleanly right on top of taskbar in that pose!
      // - Otherwise (generic `perch`) -> cling cleanly to maximized window's left/right border in `peek_side`!
      if (!chosenWin && (preferPose === 'sit_edge' || isExplicitLoli)) {
        const wa = getCurrentWorkArea();
        const home = getHomeCornerPos(wa);
        const targetX = Math.round(clamp(posX, wa.x + 24, Math.max(wa.x + 24, wa.x + wa.width - petWidth - 24)));
        const activeWin = candidates[0] || null;
        const taskbarSitPose = isExplicitLoli ? preferPose : primarySitPose;
        transitionState('perching', { keepMove: true, poseOverride: taskbarSitPose });
        perchedApp = activeWin ? activeWin.appName : 'Taskbar';
        perchedWindowTitle = activeWin ? activeWin.title : '';
        perchTarget = null;
        moveTarget = {
          x: targetX,
          y: home.y,
          mode: 'glide',
          startX: posX,
          startY: posY,
          elapsed: 0,
          duration: 0.36,
          onArrive() {
            stateDwellUntil = schedulePerchDwell();
            emitState(true);
          },
        };
        emitState(true);
        return true;
      }

      if (!chosenWin && candidates.length > 0) {
        const first = candidates[0];
        const wb = first.bounds;
        const display = getDisplayForPoint(wb.x + wb.width * 0.5, wb.y + wb.height * 0.5);
        const wa = display.workArea || display.bounds || getCurrentWorkArea();
        const spot = computeWindowBorderClingSpot(wb, wa, side, first.isMaximized);
        if (spot) {
          chosenWin = first;
          chosenSpot = spot;
        }
      }
    }

    if (!chosenWin || !chosenSpot) return false;

    const wb = chosenWin.bounds;
    const spot = chosenSpot;
    const startX = posX;
    const startY = posY;
    const dist = Math.hypot(spot.x - startX, spot.y - startY);
    const targetState =
      spot.pose === 'peek_side'
        ? 'edge_peeking'
        : spot.pose === 'peek_top'
          ? 'watching_top'
          : 'perching';
    facing = dist > 6 ? (spot.x >= startX ? 1 : -1) : (spot.arrivalFacing || -1);

    transitionState(targetState, { keepMove: true, poseOverride: dist >= 24 ? 'fly_dash' : spot.pose });
    perchedApp = chosenWin.appName || chosenWin.title || 'Window';
    perchedWindowTitle = chosenWin.title || '';
    edgeSide = spot.clingSide || null;
    peekSettled = false;
    peekSpotted = false;
    peekRecoverAt = 0;

    perchTarget = {
      windowId: chosenWin.windowId || null,
      appName: perchedApp,
      windowTitle: perchedWindowTitle,
      bounds: { ...wb },
      relativeX: spot.x - wb.x,
      relativeY: spot.y - wb.y,
      rideTarget: null,
      onTopEdge: Boolean(spot.onTopEdge),
      onBottomEdge: Boolean(spot.onBottomEdge),
      mode: spot.mode || 'top_edge',
      pose: spot.pose || 'sit_edge',
      clingSide: spot.clingSide || null,
      windowSide: spot.windowSide || null,
      isScreenEdge: Boolean(spot.isScreenEdge),
      isMaximized: Boolean(chosenWin.isMaximized),
      settled: false,
    };

    const duration = clamp(dist / 640, 0.3, 0.8);
    const arcHeight = spot.mode === 'border_cling' ? clamp(dist * 0.08, 12, 36) : clamp(dist * 0.16, 26, 90);
    moveTarget = {
      x: spot.x,
      y: spot.y,
      mode: spot.mode === 'border_cling' && Math.abs(startY - spot.y) <= 20 ? 'glide' : 'hop',
      speed: STROLL_SPEED_PX_S * 1.4,
      startX,
      startY,
      elapsed: 0,
      duration,
      arcHeight,
      onArrive() {
        pose = spot.pose || defaultPoseForState(targetState);
        if (perchTarget) {
          perchTarget.settled = true;
          perchDragSamples.length = 0;
          if (perchTarget.onTopEdge && !perchTarget.isMaximized) {
            nextTitlebarStrollAt = scheduleTitlebarStroll();
          }
        }
        if (targetState === 'edge_peeking') {
          peekSettled = true;
        }
        if (spot.arrivalFacing) {
          facing = spot.arrivalFacing;
        }
        stateDwellUntil = schedulePerchDwell();
        const nowMs = Date.now();
        if (nowMs - lastPerchArrivedAt >= PERCH_ARRIVED_COOLDOWN_MS || manual) {
          lastPerchArrivedAt = nowMs;
          emitWorldEvent('perch_arrived', {
            appName: perchedApp || undefined,
            windowTitle: perchedWindowTitle || undefined,
            edgeSide: spot.clingSide || null,
            pose: spot.pose,
          });
        }
        emitState(true);
      },
    };
    emitState(true);
    return true;
  }

  function startTitlebarStroll({ manual = false } = {}) {
    syncBoundsFromHost();
    if (
      state !== 'perching' ||
      !perchTarget ||
      !perchTarget.settled ||
      !perchTarget.onTopEdge ||
      perchTarget.isMaximized ||
      !perchTarget.bounds
    ) {
      return false;
    }
    const wb = perchTarget.bounds;
    if (wb.width < petWidth + 160) {
      return false;
    }
    const display = getDisplayForPoint(wb.x + wb.width * 0.5, wb.y + wb.height * 0.5);
    const wa = display.workArea || display.bounds || getCurrentWorkArea();
    const safeMinX = Math.max(wa.x + 12, wb.x + 12);
    // Always stop >= 145px left of top-right Minimize/Maximize/Close window controls!
    const safeMaxX = Math.min(
      wa.x + wa.width - petWidth - 12,
      wb.x + wb.width - TITLEBAR_CONTROLS_CLEARANCE_PX - petWidth
    );
    if (safeMaxX - safeMinX < 48) {
      return false;
    }

    const midX = (safeMinX + safeMaxX) * 0.5;
    const targetX =
      posX > midX
        ? Math.round(safeMinX + Math.random() * Math.min(36, (safeMaxX - safeMinX) * 0.25))
        : Math.round(safeMaxX - Math.random() * Math.min(36, (safeMaxX - safeMinX) * 0.25));
    if (Math.abs(targetX - posX) < 32 && !manual) {
      return false;
    }

    facing = targetX >= posX ? 1 : -1;
    perchTarget.rideTarget = null;
    const prevPerchedPose = (perchTarget && perchTarget.pose) || pose || 'sit_edge';
    pose = 'walk_skip';
    moveTarget = {
      x: targetX,
      y: posY,
      mode: 'walk',
      isTitlebarStroll: true,
      speed: STROLL_SPEED_PX_S * 0.85,
      onArrive() {
        pose = (perchTarget && perchTarget.pose) || prevPerchedPose;
        if (perchTarget && perchTarget.bounds) {
          perchTarget.relativeX = posX - perchTarget.bounds.x;
        }
        nextTitlebarStrollAt = scheduleTitlebarStroll();
        emitState(true);
      },
    };
    emitState(true);
    return true;
  }

  function startWindowHop({ manual = false } = {}) {
    syncBoundsFromHost();
    const ctx = getScreenCtx();
    if (ctx && (ctx.isFullscreen || ctx.isPrivateApp)) {
      return false;
    }

    const candidates = resolveVisibleWindowCandidates(null);
    if (candidates.length === 0) {
      return false;
    }

    const fromWindowId = perchTarget ? perchTarget.windowId : null;
    const fromApp = perchedApp || (perchTarget && perchTarget.appName) || (ctx && ctx.appName !== 'Desktop' ? ctx.appName : 'Desktop');

    // Prefer hopping to a DIFFERENT visible window when 2+ windows exist!
    const otherWindows = candidates.filter((w) => w && w.windowId && w.windowId !== fromWindowId);
    let chosenWin = null;
    let chosenSpot = null;

    const pickSpotForWindow = (win, preferSide = false) => {
      const wb = win.bounds;
      const display = getDisplayForPoint(wb.x + wb.width * 0.5, wb.y + wb.height * 0.5);
      const wa = display.workArea || display.bounds || getCurrentWorkArea();
      if (!preferSide) {
        const poseRoll = Math.random() < 0.72 ? resolvePreferredSitPose(null) : 'peek_top';
        let topSpot = computeTopAnchorSpot(wb, wa, poseRoll, win.isMaximized, { allowSideFallback: false });
        if ((!topSpot || !topSpot.onTopEdge) && (poseRoll === 'loli_sit' || poseRoll === 'loli_sit_barefoot')) {
          const sitFallback = computeTopAnchorSpot(wb, wa, 'sit_edge', win.isMaximized, { allowSideFallback: false });
          if (sitFallback && sitFallback.onTopEdge) {
            topSpot = sitFallback;
          } else if (!topSpot) {
            topSpot = sitFallback;
          }
        }
        if (topSpot) return topSpot;
      }
      return computeWindowBorderClingSpot(wb, wa, null, win.isMaximized);
    };

    if (otherWindows.length > 0) {
      // Shuffle candidate order gently so multi-window parkour explores across all open apps
      const ordered = otherWindows.length > 1
        ? [otherWindows[Math.floor(Math.random() * otherWindows.length)], ...otherWindows]
        : otherWindows;
      for (const win of ordered) {
        const spot = pickSpotForWindow(win, false);
        if (spot) {
          chosenWin = win;
          chosenSpot = spot;
          break;
        }
      }
    } else if (manual && candidates.length === 1) {
      // Single-window parkour: hop playfully between top edge and side border (or opposite side border)!
      const onlyWin = candidates[0];
      const wb = onlyWin.bounds;
      const display = getDisplayForPoint(wb.x + wb.width * 0.5, wb.y + wb.height * 0.5);
      const wa = display.workArea || display.bounds || getCurrentWorkArea();
      if (state === 'perching' && perchTarget && perchTarget.mode !== 'border_cling') {
        chosenSpot = computeWindowBorderClingSpot(wb, wa, null, onlyWin.isMaximized);
      } else if (state === 'edge_peeking' && perchTarget && perchTarget.mode === 'border_cling') {
        chosenSpot =
          computeTopAnchorSpot(wb, wa, 'sit_edge', onlyWin.isMaximized, { allowSideFallback: false }) ||
          computeWindowBorderClingSpot(
            wb,
            wa,
            perchTarget.windowSide === 'left' ? 'right' : 'left',
            onlyWin.isMaximized
          );
      } else {
        chosenSpot = pickSpotForWindow(onlyWin, false);
      }
      if (chosenSpot) {
        chosenWin = onlyWin;
      }
    }

    if (!chosenWin || !chosenSpot) {
      return false;
    }

    const wb = chosenWin.bounds;
    const spot = chosenSpot;
    const toApp = chosenWin.appName || chosenWin.title || 'Window';
    const toTitle = chosenWin.title || '';
    const startX = posX;
    const startY = posY;
    const dx = spot.x - startX;
    const dy = spot.y - startY;
    const dist = Math.hypot(dx, dy);

    const targetState =
      spot.pose === 'peek_side'
        ? 'edge_peeking'
        : spot.pose === 'peek_top'
          ? 'watching_top'
          : 'perching';

    const display = getDisplayForPoint(wb.x + wb.width * 0.5, wb.y + wb.height * 0.5);
    const wa = display.workArea || display.bounds || getCurrentWorkArea();
    const minY = wa.y - Math.round(petHeight * 0.22);
    const arcLift = clamp(dist * 0.2, 42, 130);
    const hopLateral = Math.min(clamp(dist * 0.06, 8, 42), Math.abs(dx) * 0.14);
    const swaySign = dx >= 0 ? -1 : 1;
    const cp1x = startX + dx * 0.3 + swaySign * hopLateral;
    const cp1y = Math.max(minY, Math.min(startY, spot.y) - arcLift);
    const cp2x = startX + dx * 0.72 - swaySign * hopLateral * 0.75;
    const cp2y = Math.max(minY, Math.min(startY, spot.y) - arcLift * 0.72);
    const hopDuration = clamp(dist / 580, 0.4, 0.78);

    const lockedFacing = Math.abs(dx) > 6 ? (dx >= 0 ? 1 : -1) : (spot.arrivalFacing || facing);
    facing = lockedFacing;
    transitionState('flying', { keepMove: true, poseOverride: 'fly_dash' });
    perchedApp = toApp;
    perchedWindowTitle = toTitle;
    edgeSide = spot.clingSide || null;
    peekSettled = false;
    peekSpotted = false;
    peekRecoverAt = 0;

    const nextPerchTarget = {
      windowId: chosenWin.windowId || null,
      appName: toApp,
      windowTitle: toTitle,
      bounds: { ...wb },
      relativeX: spot.x - wb.x,
      relativeY: spot.y - wb.y,
      rideTarget: null,
      onTopEdge: Boolean(spot.onTopEdge),
      onBottomEdge: Boolean(spot.onBottomEdge),
      mode: spot.mode || 'top_edge',
      pose: spot.pose || 'sit_edge',
      clingSide: spot.clingSide || null,
      windowSide: spot.windowSide || null,
      isScreenEdge: Boolean(spot.isScreenEdge),
      isMaximized: Boolean(chosenWin.isMaximized),
      settled: false,
    };

    moveTarget = {
      x: spot.x,
      y: spot.y,
      mode: 'bezier_fly',
      startX,
      startY,
      cp1x,
      cp1y,
      cp2x,
      cp2y,
      lockedFacing,
      elapsed: 0,
      duration: hopDuration,
      onArrive() {
        transitionState(targetState, { keepMove: false, poseOverride: spot.pose });
        perchedApp = toApp;
        perchedWindowTitle = toTitle;
        edgeSide = spot.clingSide || null;
        perchTarget = { ...nextPerchTarget, settled: true };
        perchDragSamples.length = 0;
        if (targetState === 'edge_peeking') {
          peekSettled = true;
        }
        if (perchTarget.onTopEdge && !perchTarget.isMaximized) {
          nextTitlebarStrollAt = scheduleTitlebarStroll();
        }
        if (spot.arrivalFacing) {
          facing = spot.arrivalFacing;
        }
        stateDwellUntil = schedulePerchDwell();
        scheduleNextAutonomous();
        emitWorldEvent('window_hopped', {
          fromApp,
          toApp,
          appName: toApp,
          windowTitle: toTitle || undefined,
          pose: spot.pose,
          edgeSide: spot.clingSide || null,
          manual: Boolean(manual),
          autonomous: !manual,
        });
        emitState(true);
      },
    };
    emitState(true);
    return true;
  }

  function embodyAppWindow(committed, nowMs, cfg) {
    if (!committed || !committed.windowBounds) return false;
    if (!cfg.worldPerchEnabled && !cfg.worldRoamEnabled) return false;
    if (checkUserInteracting() || isPoseHeld(nowMs)) return false;
    if (nowMs < userPlacementLockUntil) return false;
    if (state === 'falling' || state === 'dodging' || state === 'music_vibing') return false;
    const profile = getCalmnessProfile(cfg);
    const followCooldownMs = profile.appSwitchFollowCooldownMs || profile.appEmbodimentCooldownMs;
    if (nowMs - lastAppEmbodimentAt < followCooldownMs) return false;
    const followChance = Number.isFinite(profile.appSwitchFollowChance) ? profile.appSwitchFollowChance : 1;
    if (followChance < 1 && Math.random() >= followChance) {
      return false;
    }

    const wb = committed.windowBounds;
    if (wb.width <= 180 || wb.height <= 120) return false;

    const display = getDisplayForPoint(wb.x + wb.width * 0.5, wb.y + wb.height * 0.5);
    const wa = display.workArea || display.bounds || getCurrentWorkArea();
    const groundY = getGroundY(wa);
    const cat = committed.category || 'system';
    const isMax = Boolean(committed.isMaximized);

    const applyAnchoredSpot = (spot) => {
      if (!spot) return false;
      const targetState =
        spot.pose === 'peek_side'
          ? 'edge_peeking'
          : spot.pose === 'peek_top'
            ? 'watching_top'
            : 'perching';
      const dist = Math.hypot(spot.x - posX, spot.y - posY);
      const dur = clamp(dist / 600, 0.36, 0.78);
      facing = dist > 6 ? (spot.x >= posX ? 1 : -1) : (spot.arrivalFacing || -1);
      transitionState(targetState, { keepMove: true, poseOverride: dist >= 24 ? 'fly_dash' : spot.pose });
      perchedApp = committed.appName || 'Window';
      perchedWindowTitle = committed.windowTitle || '';
      edgeSide = spot.clingSide || null;
      peekSettled = false;
      peekSpotted = false;
      perchTarget = {
        windowId: committed.windowId || null,
        appName: perchedApp,
        windowTitle: perchedWindowTitle,
        bounds: { ...wb },
        relativeX: spot.x - wb.x,
        relativeY: spot.y - wb.y,
        rideTarget: null,
        onTopEdge: Boolean(spot.onTopEdge),
        onBottomEdge: Boolean(spot.onBottomEdge),
        mode: spot.mode || 'top_edge',
        pose: spot.pose || 'sit_edge',
        clingSide: spot.clingSide || null,
        windowSide: spot.windowSide || null,
        isScreenEdge: Boolean(spot.isScreenEdge),
        isMaximized: isMax,
        settled: false,
      };
      moveTarget = {
        x: spot.x,
        y: spot.y,
        mode: 'glide',
        startX: posX,
        startY: posY,
        elapsed: 0,
        duration: dur,
        onArrive() {
          pose = spot.pose || defaultPoseForState(targetState);
          if (perchTarget) {
            perchTarget.settled = true;
            perchDragSamples.length = 0;
            if (perchTarget.onTopEdge && !perchTarget.isMaximized) {
              nextTitlebarStrollAt = scheduleTitlebarStroll(cfg);
            }
          }
          if (targetState === 'edge_peeking') peekSettled = true;
          if (spot.arrivalFacing) facing = spot.arrivalFacing;
          stateDwellUntil = schedulePerchDwell(cfg);
          emitState(true);
        },
      };
      lastAppEmbodimentAt = nowMs;
      emitState(true);
      return true;
    };

    // 1. Video / Bilibili / YouTube -> fly cleanly beside the player window in tea_snack watch-party!
    if (cat === 'video') {
      const minX = wa.x + 12;
      const maxX = Math.max(minX, wa.x + wa.width - petWidth - 12);
      const rightSideX = wb.x + wb.width - Math.round(petWidth * 0.25);
      const leftSideX = wb.x - Math.round(petWidth * 0.75);
      const destX =
        !isMax && rightSideX <= maxX
          ? Math.max(minX, rightSideX)
          : !isMax && leftSideX >= minX
            ? Math.min(maxX, leftSideX)
            : maxX - 10;
      const destY = Math.round(clamp(groundY - 24, wa.y + 40, groundY));
      const arrivalFacing = wb.x + wb.width * 0.5 >= destX + petWidth * 0.5 ? 1 : -1;
      lastAppEmbodimentAt = nowMs;
      return startStarlightFlight(destX, destY, {
        arrivalState: destY < groundY - 24 && isFreeFlightActive(cfg) ? 'floating' : 'grounded',
        arrivalPose: 'tea_snack',
        arrivalFacing,
        dwellSec: 28,
        onArrive() {
          const holdUntil = Date.now() + 28 * 1000;
          poseHoldUntil = holdUntil;
          stateDwellUntil = holdUntil;
        },
      });
    }

    // 2. Chat (WeChat / QQ / Discord / Telegram / Slack / Feishu) -> cling playfully to side border in peek_side!
    if (cat === 'chat') {
      const spot = computeWindowBorderClingSpot(wb, wa, null, isMax);
      return applyAnchoredSpot(spot);
    }

    // 3. Writing / Docs / Study -> chin-propped peek_top watching on window edge (or border cling if maximized)!
    if (cat === 'writing') {
      const topSpot = computeTopAnchorSpot(wb, wa, 'peek_top', isMax, { allowSideFallback: true });
      return applyAnchoredSpot(topSpot || computeWindowBorderClingSpot(wb, wa, null, isMax));
    }

    // 4. Coding / IDE -> alternate between sit_edge / peek_side on the IDE window or study_read beside it!
    if (cat === 'coding') {
      codingEmbodimentCycle = (codingEmbodimentCycle + 1) % 3;
      if (codingEmbodimentCycle === 0) {
        const preferredSit = resolvePreferredSitPose(null);
        let sitSpot = computeTopAnchorSpot(wb, wa, preferredSit, isMax, { allowSideFallback: false });
        if ((!sitSpot || !sitSpot.onTopEdge) && preferredSit !== 'sit_edge') {
          const fallbackSit = computeTopAnchorSpot(wb, wa, 'sit_edge', isMax, { allowSideFallback: true });
          if (fallbackSit && (fallbackSit.onTopEdge || !sitSpot)) {
            sitSpot = fallbackSit;
          }
        } else if (!sitSpot) {
          sitSpot = computeTopAnchorSpot(wb, wa, 'sit_edge', isMax, { allowSideFallback: true });
        }
        if (sitSpot) return applyAnchoredSpot(sitSpot);
      } else if (codingEmbodimentCycle === 1) {
        const sideSpot = computeWindowBorderClingSpot(wb, wa, null, isMax);
        if (sideSpot) return applyAnchoredSpot(sideSpot);
      }
      // Study companion right beside the IDE corner
      const minX = wa.x + 12;
      const maxX = Math.max(minX, wa.x + wa.width - petWidth - 12);
      const destX = Math.round(clamp(wb.x + wb.width - petWidth * 0.72, minX, maxX));
      const destY = Math.round(clamp(groundY - 12, wa.y + 40, groundY));
      lastAppEmbodimentAt = nowMs;
      return startStarlightFlight(destX, destY, {
        arrivalState: destY < groundY - 24 && isFreeFlightActive(cfg) ? 'floating' : 'grounded',
        arrivalPose: 'study_read',
        arrivalFacing: -1,
        dwellSec: 26,
        onArrive() {
          const holdUntil = Date.now() + 26 * 1000;
          poseHoldUntil = holdUntil;
          stateDwellUntil = holdUntil;
        },
      });
    }

    return false;
  }

  function startSleepNap() {
    syncBoundsFromHost();
    // Autonomous contextual swap to cozy astral_pajamas right before curling up for a nap!
    evaluateAutonomousOutfitNow(Date.now(), 'sleep_nap');
    const ctx = getScreenCtx();
    // Try curling up on a floating window corner if available; else cozy home corner on taskbar!
    if (!ctx || (!ctx.isFullscreen && !ctx.isPrivateApp)) {
      const candidates = resolveVisibleWindowCandidates(null);
      for (const win of candidates) {
        const wb = win.bounds;
        const display = getDisplayForPoint(wb.x + wb.width * 0.5, wb.y + wb.height * 0.5);
        const wa = display.workArea || display.bounds || getCurrentWorkArea();
        const spot = computeTopAnchorSpot(wb, wa, 'sleep_curl', win.isMaximized);
        if (spot) {
          const startX = posX;
          const startY = posY;
          const dist = Math.hypot(spot.x - startX, spot.y - startY);
          transitionState('sleeping_corner', { keepMove: true, poseOverride: 'sleep_curl' });
          perchedApp = win.appName || win.title || 'Window';
          perchedWindowTitle = win.title || '';
          perchTarget = {
            windowId: win.windowId || null,
            appName: perchedApp,
            windowTitle: perchedWindowTitle,
            bounds: { ...wb },
            relativeX: spot.x - wb.x,
            rideTarget: null,
            onTopEdge: Boolean(spot.onTopEdge),
            onBottomEdge: Boolean(spot.onBottomEdge),
            mode: 'sleep_corner',
            pose: 'sleep_curl',
            clingSide: null,
            isMaximized: false,
            settled: false,
          };
          moveTarget = {
            x: spot.x,
            y: spot.y,
            mode: 'glide',
            startX,
            startY,
            elapsed: 0,
            duration: clamp(dist / 540, 0.35, 0.85),
            onArrive() {
              if (perchTarget) perchTarget.settled = true;
              emitState(true);
            },
          };
          emitState(true);
          return true;
        }
      }
    }
    return startHomeCorner({ sleep: true });
  }

  function startEdgePeek(sideOverride = null) {
    syncBoundsFromHost();
    const wa = getCurrentWorkArea();
    const groundY = getGroundY(wa);

    let side = sideOverride === 'left' || sideOverride === 'right' ? sideOverride : null;
    if (!side) {
      const distLeft = Math.abs(posX - wa.x);
      const distRight = Math.abs(wa.x + wa.width - (posX + petWidth));
      side = distLeft < distRight ? 'left' : 'right';
    }

    const targetX =
      side === 'left'
        ? Math.round(wa.x - petWidth * PEEK_LEFT_CUT_RATIO)
        : Math.round(wa.x + wa.width - petWidth * PEEK_RIGHT_CUT_RATIO);
    const targetY = Math.round(
      clamp(posY, wa.y + 36, Math.max(wa.y + 36, groundY - 24))
    );

    const startX = posX;
    const startY = posY;
    const dist = Math.hypot(targetX - startX, targetY - startY);

    // Fly cleanly in fly_dash while approaching the screen border; NEVER float cut-edge peek_side mid-air!
    transitionState('edge_peeking', { keepMove: true, poseOverride: dist >= 12 ? 'fly_dash' : 'peek_side' });
    perchTarget = null;
    perchedApp = null;
    perchedWindowTitle = null;
    edgeSide = side;
    facing = dist >= 12 ? (targetX >= startX ? 1 : -1) : (side === 'left' ? 1 : -1);
    peekSettled = false;
    peekSpotted = false;
    peekRecoverAt = 0;

    moveTarget = {
      x: targetX,
      y: targetY,
      mode: 'glide',
      startX,
      startY,
      elapsed: 0,
      duration: clamp(dist / 640, 0.35, 0.85),
      onArrive() {
        pose = 'peek_side';
        facing = side === 'left' ? 1 : -1;
        peekSettled = true;
        stateDwellUntil = schedulePerchDwell();
        emitState(true);
      },
    };
    emitState(true);
    return true;
  }

  function startHomeCorner({ sleep = false } = {}) {
    syncBoundsFromHost();
    const wa = getCurrentWorkArea();
    const home = getHomeCornerPos(wa);
    const dist = Math.hypot(home.x - posX, home.y - posY);
    facing = home.x >= posX ? 1 : -1;

    if (dist < 6) {
      facing = -1;
      transitionState(sleep ? 'sleeping_corner' : 'grounded');
      perchTarget = null;
      perchedApp = null;
      perchedWindowTitle = null;
      posX = home.x;
      posY = home.y;
      if (sleep) {
        stateDwellUntil = schedulePerchDwell();
      }
      emitMove(true);
      scheduleNextAutonomous(35, 65);
      return true;
    }

    const targetState = sleep ? 'sleeping_corner' : 'grounded';
    const isNearGround = Math.abs(posY - home.y) <= 24;
    transitionState(isNearGround ? 'strolling' : targetState, {
      keepMove: true,
      poseOverride: isNearGround ? 'walk_skip' : 'fly_dash',
    });
    perchTarget = null;
    perchedApp = null;
    perchedWindowTitle = null;

    if (isNearGround) {
      moveTarget = {
        x: home.x,
        y: home.y,
        mode: 'walk',
        speed: STROLL_SPEED_PX_S * 1.25,
        onArrive() {
          facing = -1;
          transitionState(targetState);
          if (sleep) {
            stateDwellUntil = schedulePerchDwell();
          }
          scheduleNextAutonomous();
        },
      };
    } else {
      moveTarget = {
        x: home.x,
        y: home.y,
        mode: 'glide',
        startX: posX,
        startY: posY,
        elapsed: 0,
        duration: clamp(dist / 680, 0.35, 0.85),
        onArrive() {
          facing = -1;
          transitionState(targetState);
          if (sleep) {
            stateDwellUntil = schedulePerchDwell();
          }
          scheduleNextAutonomous();
        },
      };
    }
    emitState(true);
    return true;
  }

  function startFalling({ vx = 0, vy = 80, floorCollapsed = false, collapsedApp = null, collapsedTitle = null } = {}) {
    const startY = posY;
    transitionState('falling', { keepMove: false });
    fallVelocityX = clamp(vx, -1400, 1400);
    fallVelocityY = clamp(vy, -950, 1100);
    fallStartY = startY;
    bounceCount = 0;
    landedOnceOnFall = false;

    if (floorCollapsed) {
      emitWorldEvent('floor_collapsed', {
        appName: collapsedApp || undefined,
        windowTitle: collapsedTitle || undefined,
      });
    }
    emitState(true);
  }

  function startFullscreenDodge() {
    if (state === 'dodging' && isFullscreenDodging) return;
    syncBoundsFromHost();
    const wa = getCurrentWorkArea();
    preDodgePos = {
      x: Math.round(posX),
      y: Math.round(posY),
    };
    const tuckX = Math.round(wa.x + wa.width - petWidth * 0.32);
    const tuckY = getGroundY(wa);

    transitionState('dodging', { keepMove: true });
    isFullscreenDodging = true;
    facing = -1;
    moveTarget = {
      x: tuckX,
      y: tuckY,
      mode: 'glide',
      startX: posX,
      startY: posY,
      elapsed: 0,
      duration: 0.45,
      onArrive() {
        emitState(true);
      },
    };
    emitState(true);
  }

  function exitFullscreenDodge() {
    if (state !== 'dodging') return;
    const wa = getCurrentWorkArea();
    const restore = preDodgePos || getHomeCornerPos(wa);
    const minX = wa.x + 16;
    const maxX = Math.max(minX, wa.x + wa.width - petWidth - 16);
    const targetX = Math.round(clamp(restore.x, minX, maxX));
    const targetY = getGroundY(wa);
    preDodgePos = null;

    transitionState('grounded', { keepMove: true });
    moveTarget = {
      x: targetX,
      y: targetY,
      mode: 'glide',
      startX: posX,
      startY: posY,
      elapsed: 0,
      duration: 0.45,
      onArrive() {
        scheduleNextAutonomous(25, 50);
        emitState(true);
      },
    };
    emitState(true);
  }

  function startSummonToCursor(cursorOverride = null) {
    syncBoundsFromHost();
    const rawCursor =
      cursorOverride && Number.isFinite(cursorOverride.x) && Number.isFinite(cursorOverride.y)
        ? cursorOverride
        : readCursorPoint();
    const fallbackWa = getCurrentWorkArea();
    const cursor = rawCursor && Number.isFinite(rawCursor.x) && Number.isFinite(rawCursor.y)
      ? { x: Math.round(rawCursor.x), y: Math.round(rawCursor.y) }
      : {
          x: Math.round(fallbackWa.x + fallbackWa.width * 0.5),
          y: Math.round(fallbackWa.y + fallbackWa.height * 0.5),
        };

    const display = getDisplayForPoint(cursor.x, cursor.y);
    const wa = display.workArea || display.bounds || fallbackWa;
    const minX = wa.x + 12;
    const maxX = Math.max(minX, wa.x + wa.width - petWidth - 12);
    const groundY = getGroundY(wa);

    // Stand neatly beside the cursor without covering what the user is pointing at
    const rightSideX = cursor.x + 28;
    const leftSideX = cursor.x - petWidth - 28;
    let targetX;
    if (rightSideX <= maxX) {
      targetX = Math.max(minX, rightSideX);
    } else if (leftSideX >= minX) {
      targetX = Math.min(maxX, leftSideX);
    } else {
      targetX = clamp(cursor.x - petWidth * 0.5, minX, maxX);
    }
    targetX = Math.round(targetX);

    const arrivalFacing = cursor.x >= targetX + petWidth * 0.5 ? 1 : -1;

    // Look for nearest open window top-edge below the cursor on that monitor (sit_edge at 58% seat line!)
    const seatOffset = getSeatOffsetFromTop();
    const minVisibleY = wa.y - Math.round(petHeight * 0.22);
    const candidates = resolveVisibleWindowCandidates(wa);
    let bestWindow = null;
    let bestPerchY = Infinity;

    for (const win of candidates) {
      const wb = win.bounds;
      if (!wb || wb.width <= 180 || wb.height <= 120) continue;
      if (isWindowMaximizedOnWorkArea(wb, wa, win.isMaximized)) continue;
      const petCenterX = targetX + petWidth * 0.5;
      const cursorInSpan = cursor.x >= wb.x && cursor.x <= wb.x + wb.width;
      const petInSpan = petCenterX >= wb.x + 16 && petCenterX <= wb.x + wb.width - 16;
      if (!cursorInSpan && !petInSpan) continue;

      const perchY = Math.round(wb.y - petHeight * POSE_ANCHOR_Y_RATIOS.sit_edge);
      if (perchY < minVisibleY || perchY > groundY - 10) continue;
      if (wb.y < cursor.y - 48) continue; // Only edges at or below cursor

      if (wb.y < bestPerchY) {
        bestPerchY = wb.y;
        bestWindow = { win, perchY };
      }
    }

    const landedWindow = bestWindow ? bestWindow.win : null;
    const targetY = bestWindow ? bestWindow.perchY : groundY;
    if (landedWindow) {
      // Nudge X onto the chosen window shelf if needed
      const wb = landedWindow.bounds;
      const shelfMinX = Math.max(minX, wb.x + 8);
      const shelfMaxX = Math.max(shelfMinX, Math.min(maxX, wb.x + wb.width - petWidth - 8));
      targetX = Math.round(clamp(targetX, shelfMinX, shelfMaxX));
    }

    const startX = posX;
    const startY = posY;
    const dist = Math.hypot(targetX - startX, targetY - startY);
    const canWalk = !landedWindow && Math.abs(startY - targetY) <= 28;
    facing = dist > 4 ? (targetX >= startX ? 1 : -1) : arrivalFacing;

    const onArriveSummon = () => {
      facing = arrivalFacing;
      if (landedWindow) {
        transitionState('perching');
        perchedApp = landedWindow.appName || landedWindow.title || 'Window';
        perchedWindowTitle = landedWindow.title || '';
        perchTarget = {
          windowId: landedWindow.windowId || null,
          appName: perchedApp,
          windowTitle: perchedWindowTitle,
          bounds: { ...landedWindow.bounds },
          relativeX: targetX - landedWindow.bounds.x,
          rideTarget: null,
          onTopEdge: true,
          settled: true,
        };
        stateDwellUntil = Date.now() + 75000;
      } else {
        transitionState('grounded');
        scheduleNextAutonomous(35, 65);
      }

      emitWorldEvent('summoned_to_cursor', {
        cursorX: cursor.x,
        cursorY: cursor.y,
        surface: landedWindow ? 'window' : 'taskbar',
        appName: landedWindow ? landedWindow.appName : undefined,
        windowTitle: landedWindow ? landedWindow.title : undefined,
      });
      emitState(true);
    };

    if (dist < 6) {
      posX = targetX;
      posY = targetY;
      emitMove(true);
      onArriveSummon();
      return true;
    }

    transitionState(landedWindow ? 'perching' : 'strolling', { keepMove: true });
    if (landedWindow) {
      perchedApp = landedWindow.appName || landedWindow.title || 'Window';
      perchedWindowTitle = landedWindow.title || '';
    }

    if (canWalk) {
      moveTarget = {
        x: targetX,
        y: targetY,
        mode: 'walk',
        speed: STROLL_SPEED_PX_S * 1.9,
        onArrive: onArriveSummon,
      };
    } else {
      moveTarget = {
        x: targetX,
        y: targetY,
        mode: 'hop',
        startX,
        startY,
        elapsed: 0,
        duration: clamp(dist / 640, 0.36, 0.85),
        arcHeight: clamp(dist * 0.14, 24, 84),
        onArrive: onArriveSummon,
      };
    }
    emitState(true);
    return true;
  }

  // -------------------------------------------------------------------------
  // Wave 12 (#158): Immediate Pose & Anchor Reconciliation on Pet/Window Change
  // -------------------------------------------------------------------------

  function computeWindowEdgeFit(wb, wa, targetPose = 'sit_edge', { onBottomEdge = false, isMaximizedFlag = false } = {}) {
    const groundY = getGroundY(wa);
    const tooSmall = !wb || wb.width <= 180 || wb.height <= 120;
    const tooNarrow = !wb || wb.width < Math.round(petWidth * MIN_PERCH_WIDTH_RATIO);
    const looksMax = Boolean(wb && isWindowMaximizedOnWorkArea(wb, wa, isMaximizedFlag));
    const anchorRatio = getPoseAnchorYRatio(targetPose);
    const isDeepFloorSit = targetPose === 'loli_sit' || targetPose === 'loli_sit_barefoot';
    const minVisibleY = wa.y - Math.round(petHeight * (isDeepFloorSit ? 0.32 : 0.22));
    if (!wb) {
      return { fits: false, idealY: groundY, minVisibleY, groundY, tooSmall: true, tooNarrow: true, looksMax: false };
    }
    const edgeY = onBottomEdge ? wb.y + wb.height : wb.y;
    const idealY = Math.round(edgeY - petHeight * anchorRatio);
    const topClearanceOk = onBottomEdge ? idealY <= groundY - 4 : wb.y >= wa.y + 18 && idealY <= groundY;
    const fits = !tooSmall && !tooNarrow && !looksMax && topClearanceOk && idealY >= minVisibleY;
    return { fits, idealY, minVisibleY, groundY, tooSmall, tooNarrow, looksMax };
  }

  function clampAnchoredHorizontalX(wb, wa, preferredRelX) {
    const minX = wa.x + 8;
    const maxX = Math.max(minX, wa.x + wa.width - petWidth - 8);
    const rightMargin =
      wb.width >= petWidth + TITLEBAR_CONTROLS_CLEARANCE_PX + 20
        ? TITLEBAR_CONTROLS_CLEARANCE_PX
        : 8;
    let relX = Number.isFinite(preferredRelX) ? preferredRelX : posX - wb.x;
    if (wb.width >= petWidth + rightMargin + 8) {
      relX = clamp(relX, 8, wb.width - petWidth - rightMargin);
    } else if (wb.width >= petWidth) {
      relX = clamp(relX, 0, Math.max(0, wb.width - petWidth));
    } else {
      relX = Math.round((wb.width - petWidth) * 0.5);
    }
    const nextX = Math.round(clamp(wb.x + relX, minX, maxX));
    return { x: nextX, relativeX: nextX - wb.x };
  }

  function transitionPerchedWindowToSideBorder(nextBounds, wa, { isMaximizedFlag = false, immediate = false } = {}) {
    if (!perchTarget || !nextBounds || !wa) return false;
    const looksMax = Boolean(isMaximizedFlag || isWindowMaximizedOnWorkArea(nextBounds, wa, false));
    const spot = computeWindowBorderClingSpot(nextBounds, wa, null, looksMax);
    if (!spot) return false;

    // Emergency adaptation bypasses manual poseHoldUntil so she never freezes in an invalid pose
    poseHoldUntil = 0;
    stateDwellUntil = 0;

    const prevApp = perchTarget.appName;
    const prevTitle = perchTarget.windowTitle;
    const prevWinId = perchTarget.windowId;
    perchDragSamples.length = 0;

    const dist = Math.hypot(spot.x - posX, spot.y - posY);
    const snapNow = Boolean(immediate || dist < 6);
    transitionState('edge_peeking', {
      keepMove: !snapNow,
      poseOverride: snapNow ? 'peek_side' : dist >= 12 ? 'fly_dash' : 'peek_side',
    });
    perchedApp = prevApp;
    perchedWindowTitle = prevTitle;
    edgeSide = spot.clingSide || null;
    facing = snapNow
      ? spot.arrivalFacing || facing
      : dist >= 12
        ? spot.x >= posX
          ? 1
          : -1
        : spot.arrivalFacing || facing;
    peekSettled = snapNow;
    peekSpotted = false;
    peekRecoverAt = 0;

    perchTarget = {
      windowId: prevWinId,
      appName: prevApp,
      windowTitle: prevTitle,
      bounds: { ...nextBounds },
      relativeX: spot.x - nextBounds.x,
      relativeY: spot.y - nextBounds.y,
      rideTarget: null,
      onTopEdge: false,
      onBottomEdge: false,
      mode: 'border_cling',
      pose: 'peek_side',
      clingSide: spot.clingSide || null,
      windowSide: spot.windowSide || null,
      isScreenEdge: Boolean(spot.isScreenEdge),
      isMaximized: looksMax,
      settled: snapNow,
    };

    if (snapNow) {
      posX = spot.x;
      posY = spot.y;
      moveTarget = null;
      stateDwellUntil = schedulePerchDwell();
      emitMove(true);
      emitState(true);
      return true;
    }

    moveTarget = {
      x: spot.x,
      y: spot.y,
      mode: 'glide',
      startX: posX,
      startY: posY,
      elapsed: 0,
      duration: clamp(dist / 680, 0.24, 0.52),
      onArrive() {
        pose = 'peek_side';
        if (perchTarget) perchTarget.settled = true;
        peekSettled = true;
        facing = spot.arrivalFacing || facing;
        stateDwellUntil = schedulePerchDwell();
        emitState(true);
      },
    };
    emitState(true);
    return true;
  }

  function transitionPerchedWindowToMaximizeSide(nextBounds, wa) {
    if (!getCfg().worldEdgePeekEnabled) return false;
    return transitionPerchedWindowToSideBorder(nextBounds, wa, { isMaximizedFlag: true, immediate: false });
  }

  function tryHopToCoveringWindow(coveringWin, candidates = []) {
    if (!coveringWin || !coveringWin.bounds || coveringWin.isFullscreen) return false;
    const cfg = getCfg();
    if (!cfg.worldPerchEnabled) return false;
    const wb = coveringWin.bounds;
    const display = getDisplayForPoint(wb.x + wb.width * 0.5, wb.y + wb.height * 0.5);
    const wa = display.workArea || display.bounds || getCurrentWorkArea();
    const looksMax = Boolean(coveringWin.isMaximized || isWindowMaximizedOnWorkArea(wb, wa, false));
    if (looksMax) return false;

    const primaryPose = resolvePreferredSitPose(null);
    let spot = computeTopAnchorSpot(wb, wa, primaryPose, false);
    if (!spot || !spot.onTopEdge) {
      const edgeSpot = computeTopAnchorSpot(wb, wa, 'sit_edge', false);
      if (edgeSpot && edgeSpot.onTopEdge) spot = edgeSpot;
    }
    if (!spot || !spot.onTopEdge) return false;

    const covIdx = candidates.findIndex((w) => w && w.windowId === coveringWin.windowId);
    const earlierWins = covIdx > 0 ? candidates.slice(0, covIdx) : [];
    if (isPointOccludedByEarlierWindow(spot.x + petWidth * 0.5, wb.y + 2, earlierWins)) {
      return false;
    }

    const fromApp = (perchTarget && perchTarget.appName) || perchedApp || null;
    const toApp = coveringWin.appName || coveringWin.title || 'Window';
    const toTitle = coveringWin.title || '';
    const startX = posX;
    const startY = posY;
    const dx = spot.x - startX;
    const dy = spot.y - startY;
    const dist = Math.hypot(dx, dy);
    const minY = wa.y - Math.round(petHeight * 0.22);
    const arcLift = clamp(dist * 0.18, 36, 110);
    const hopLateral = Math.min(clamp(dist * 0.06, 8, 36), Math.abs(dx) * 0.14);
    const swaySign = dx >= 0 ? -1 : 1;
    const cp1x = startX + dx * 0.3 + swaySign * hopLateral;
    const cp1y = Math.max(minY, Math.min(startY, spot.y) - arcLift);
    const cp2x = startX + dx * 0.72 - swaySign * hopLateral * 0.75;
    const cp2y = Math.max(minY, Math.min(startY, spot.y) - arcLift * 0.72);
    const hopDuration = clamp(dist / 620, 0.36, 0.72);
    const lockedFacing = Math.abs(dx) > 6 ? (dx >= 0 ? 1 : -1) : spot.arrivalFacing || facing;

    poseHoldUntil = 0;
    stateDwellUntil = 0;
    perchDragSamples.length = 0;
    facing = lockedFacing;
    transitionState('flying', { keepMove: true, poseOverride: 'fly_dash' });
    perchedApp = toApp;
    perchedWindowTitle = toTitle;
    edgeSide = null;
    peekSettled = false;
    peekSpotted = false;
    peekRecoverAt = 0;

    const nextPerchTarget = {
      windowId: coveringWin.windowId || null,
      appName: toApp,
      windowTitle: toTitle,
      bounds: { ...wb },
      relativeX: spot.x - wb.x,
      relativeY: spot.y - wb.y,
      rideTarget: null,
      onTopEdge: true,
      onBottomEdge: false,
      mode: spot.mode || 'top_edge',
      pose: spot.pose || 'sit_edge',
      clingSide: null,
      windowSide: null,
      isScreenEdge: false,
      isMaximized: false,
      settled: false,
    };

    moveTarget = {
      x: spot.x,
      y: spot.y,
      mode: 'bezier_fly',
      startX,
      startY,
      cp1x,
      cp1y,
      cp2x,
      cp2y,
      lockedFacing,
      elapsed: 0,
      duration: hopDuration,
      onArrive() {
        transitionState('perching', { keepMove: false, poseOverride: spot.pose });
        perchedApp = toApp;
        perchedWindowTitle = toTitle;
        perchTarget = { ...nextPerchTarget, settled: true };
        perchDragSamples.length = 0;
        nextTitlebarStrollAt = scheduleTitlebarStroll();
        if (spot.arrivalFacing) facing = spot.arrivalFacing;
        stateDwellUntil = schedulePerchDwell();
        scheduleNextAutonomous();
        emitWorldEvent('window_hopped', {
          fromApp,
          toApp,
          windowTitle: toTitle || undefined,
          pose: spot.pose,
        });
        emitState(true);
      },
    };
    emitState(true);
    return true;
  }

  function detachPerchedToSafeState({
    reason = 'window_invalidated',
    preferSideFallback = false,
    fallbackBounds = null,
    fallbackWa = null,
    allowHopToWin = null,
    candidates = [],
    immediate = false,
  } = {}) {
    // Emergency window/resize adaptation: poseHoldUntil NEVER blocks detaching from an invalid edge!
    poseHoldUntil = 0;
    stateDwellUntil = 0;
    perchDragSamples.length = 0;

    const cfg = getCfg();
    if (
      preferSideFallback &&
      fallbackBounds &&
      fallbackWa &&
      cfg.worldEdgePeekEnabled &&
      perchTarget
    ) {
      if (transitionPerchedWindowToSideBorder(fallbackBounds, fallbackWa, { immediate })) {
        return true;
      }
    }

    if (allowHopToWin && tryHopToCoveringWindow(allowHopToWin, candidates)) {
      return true;
    }

    const wasCutEdge = state === 'edge_peeking' || pose === 'peek_side';
    perchTarget = null;
    perchedApp = null;
    perchedWindowTitle = null;
    edgeSide = null;
    peekSettled = false;
    peekSpotted = false;
    peekRecoverAt = 0;
    moveTarget = null;

    const wa = fallbackWa || getCurrentWorkArea();
    const groundY = getGroundY(wa);
    const minX = wa.x + 16;
    const maxX = Math.max(minX, wa.x + wa.width - petWidth - 16);
    const safeX = Math.round(clamp(posX, minX, maxX));
    const safeY = Math.round(clamp(posY, wa.y + 18, groundY));

    if (isFreeFlightActive(cfg)) {
      const offSafeDist = Math.hypot(safeX - posX, safeY - posY);
      if (immediate || (!wasCutEdge && offSafeDist <= 8)) {
        // FIRST transition off cut-edge/sit pose into float_hover BEFORE moving!
        transitionState('floating', { keepMove: false, poseOverride: 'float_hover' });
        posX = safeX;
        posY = safeY;
        emitMove(true);
        emitState(true);
        return true;
      }
      // Transition FIRST into fly_dash so a cut-edge sprite NEVER floats off-edge for even 1 frame!
      transitionState('flying', { keepMove: false, poseOverride: 'fly_dash' });
      startStarlightFlight(safeX, safeY, {
        arrivalState: 'floating',
        arrivalPose: 'float_hover',
        duration: 0.45,
      });
      return true;
    }

    transitionState('grounded', { keepMove: false, poseOverride: 'standing' });
    posX = safeX;
    posY = groundY;
    emitMove(true);
    emitState(true);
    return true;
  }

  function reconcileActivePoseForBounds(reason = 'bounds_changed') {
    if (isReconcilingBounds || userDragging || state === 'falling' || state === 'dodging') {
      return false;
    }
    isReconcilingBounds = true;
    try {
      const wa = getCurrentWorkArea();
      const groundY = getGroundY(wa);
      const minX = wa.x + 12;
      const maxX = Math.max(minX, wa.x + wa.width - petWidth - 12);

      // 1. Ceiling Swing -> re-clamp flush to monitor top (wa.y) with safe horizontal bounds
      if (pose === 'ceiling_swing') {
        const nextX = Math.round(clamp(posX, wa.x + 28, Math.max(wa.x + 28, wa.x + wa.width - petWidth - 28)));
        posX = nextX;
        posY = wa.y;
        if (moveTarget) {
          moveTarget.x = nextX;
          moveTarget.y = wa.y;
        }
        emitMove(true);
        emitState(true);
        return true;
      }

      // 2. Edge-Peeking (peek_side on floating/maximized window border OR monitor screen edge)
      if (state === 'edge_peeking') {
        if (perchTarget && perchTarget.bounds) {
          const wb = perchTarget.bounds;
          const display = getDisplayForPoint(wb.x + wb.width * 0.5, wb.y + wb.height * 0.5);
          const tWa = display.workArea || display.bounds || wa;
          const tGroundY = getGroundY(tWa);
          const spot = computeWindowBorderClingSpot(
            wb,
            tWa,
            perchTarget.windowSide || perchTarget.clingSide,
            perchTarget.isMaximized
          );
          if (!spot) {
            return detachPerchedToSafeState({ reason, fallbackWa: tWa, immediate: true });
          }
          let nextY = Math.min(tGroundY, spot.y);
          if (!perchTarget.isMaximized && !spot.isScreenEdge && Number.isFinite(perchTarget.relativeY)) {
            const minBorderY = Math.max(tWa.y + 18, wb.y - 24);
            const maxBorderY = Math.max(
              minBorderY,
              Math.min(tGroundY - 8, wb.y + wb.height - Math.round(petHeight * 0.42))
            );
            nextY = Math.round(clamp(wb.y + perchTarget.relativeY, minBorderY, maxBorderY));
          }
          edgeSide = spot.clingSide || edgeSide;
          facing = spot.arrivalFacing || facing;
          perchTarget.clingSide = spot.clingSide;
          perchTarget.windowSide = spot.windowSide;
          perchTarget.isScreenEdge = Boolean(spot.isScreenEdge);
          perchTarget.relativeX = spot.x - wb.x;
          perchTarget.relativeY = nextY - wb.y;
          perchTarget.rideTarget = null;
          if (moveTarget) {
            moveTarget.x = spot.x;
            moveTarget.y = nextY;
          } else {
            posX = spot.x;
            posY = nextY;
            emitMove(true);
          }
          emitState(true);
          return true;
        }

        // Pure monitor screen-edge peek (no perchTarget)
        const side =
          edgeSide === 'left' || edgeSide === 'right'
            ? edgeSide
            : posX < wa.x + wa.width * 0.5
              ? 'left'
              : 'right';
        const targetX =
          side === 'left'
            ? Math.round(wa.x - petWidth * PEEK_LEFT_CUT_RATIO)
            : Math.round(wa.x + wa.width - petWidth * PEEK_RIGHT_CUT_RATIO);
        const targetY = Math.round(clamp(posY, wa.y + 36, Math.max(wa.y + 36, groundY - 24)));
        edgeSide = side;
        facing = side === 'left' ? 1 : -1;
        if (moveTarget) {
          moveTarget.x = targetX;
          moveTarget.y = targetY;
        } else {
          posX = targetX;
          posY = targetY;
          emitMove(true);
        }
        emitState(true);
        return true;
      }

      // 3. Window-Anchored Perching / Watching-Top / Window Sleeping-Corner
      if ((state === 'perching' || state === 'watching_top' || state === 'sleeping_corner') && perchTarget && perchTarget.bounds) {
        const wb = perchTarget.bounds;
        const display = getDisplayForPoint(wb.x + wb.width * 0.5, wb.y + wb.height * 0.5);
        const tWa = display.workArea || display.bounds || wa;
        const activePose = perchTarget.pose || pose || (state === 'watching_top' ? 'peek_top' : state === 'sleeping_corner' ? 'sleep_curl' : 'sit_edge');
        const fit = computeWindowEdgeFit(wb, tWa, activePose, {
          onBottomEdge: Boolean(perchTarget.onBottomEdge),
          isMaximizedFlag: Boolean(perchTarget.isMaximized),
        });

        let resolvedPose = activePose;
        let resolvedY = fit.idealY;
        let valid = fit.fits;

        // Graceful downgrade: if 0.88 loli_sit loses top headroom on resize, switch to 0.58 sit_edge if it fits!
        if (!valid && state === 'perching' && perchTarget.onTopEdge && (activePose === 'loli_sit' || activePose === 'loli_sit_barefoot')) {
          const edgeFit = computeWindowEdgeFit(wb, tWa, 'sit_edge', {
            onBottomEdge: false,
            isMaximizedFlag: Boolean(perchTarget.isMaximized),
          });
          if (edgeFit.fits) {
            resolvedPose = 'sit_edge';
            resolvedY = edgeFit.idealY;
            valid = true;
          }
        }

        if (!valid) {
          return detachPerchedToSafeState({
            reason,
            preferSideFallback: !fit.tooSmall,
            fallbackBounds: wb,
            fallbackWa: tWa,
            immediate: true,
          });
        }

        if (moveTarget && moveTarget.isTitlebarStroll) {
          moveTarget = null;
        }
        const horiz = clampAnchoredHorizontalX(wb, tWa, perchTarget.relativeX);
        pose = resolvedPose;
        perchTarget.pose = resolvedPose;
        perchTarget.relativeX = horiz.relativeX;
        perchTarget.rideTarget = null;
        if (moveTarget) {
          moveTarget.x = horiz.x;
          moveTarget.y = resolvedY;
        } else {
          posX = horiz.x;
          posY = resolvedY;
          emitMove(true);
        }
        emitState(true);
        return true;
      }

      // 4. Taskbar Floor States: grounded, bottom_loli_sit (perching w/o perchTarget), taskbar watching_top,
      //    taskbar sleeping_corner / sneak_nap, strolling, music_vibing, cursor_chasing -> 0px taskbar overlap!
      if (
        state === 'grounded' ||
        state === 'perching' ||
        state === 'watching_top' ||
        state === 'sleeping_corner' ||
        state === 'strolling' ||
        state === 'music_vibing' ||
        state === 'cursor_chasing'
      ) {
        const nextX = Math.round(clamp(posX, minX, maxX));
        posX = nextX;
        posY = groundY;
        if (moveTarget) {
          moveTarget.x = Math.round(clamp(moveTarget.x, minX, maxX));
          moveTarget.y = groundY;
        }
        emitMove(true);
        emitState(true);
        return true;
      }

      // 5. Floating or Flying -> re-clamp inside workArea so new pet dimensions never overlap taskbar/off-screen
      if (state === 'floating' || state === 'flying') {
        const nextX = Math.round(clamp(posX, minX, maxX));
        const nextY = Math.round(clamp(posY, wa.y + 8, groundY));
        if (moveTarget) {
          const allowOver = Boolean(perchTarget && perchTarget.mode === 'border_cling');
          if (!allowOver) {
            moveTarget.x = Math.round(clamp(moveTarget.x, minX, maxX));
            moveTarget.y = Math.round(clamp(moveTarget.y, wa.y + 8, groundY));
          }
        } else {
          posX = nextX;
          posY = nextY;
          emitMove(true);
        }
        emitState(true);
        return true;
      }

      return false;
    } finally {
      isReconcilingBounds = false;
    }
  }

  function setPetSize(width, height, boundsOverride = null) {
    const hostBounds = boundsOverride || readPetBounds();
    const rawW = Number.isFinite(width) && width > 0 ? width : hostBounds && hostBounds.width;
    const rawH = Number.isFinite(height) && height > 0 ? height : hostBounds && hostBounds.height;
    if (!Number.isFinite(rawW) || rawW <= 0 || !Number.isFinite(rawH) || rawH <= 0) {
      return buildSnapshot();
    }
    const prevW = petWidth;
    const prevH = petHeight;
    petWidth = Math.round(rawW);
    petHeight = Math.round(rawH);
    const sizeChanged = prevW !== petWidth || prevH !== petHeight;
    if (sizeChanged && perchTarget && perchTarget.mode !== 'border_cling' && Number.isFinite(perchTarget.relativeX)) {
      perchTarget.relativeX = Math.round(perchTarget.relativeX - (petWidth - prevW) * 0.5);
    }
    if (
      boundsOverride &&
      !perchTarget &&
      state !== 'edge_peeking' &&
      pose !== 'ceiling_swing' &&
      !moveTarget
    ) {
      if (Number.isFinite(boundsOverride.x)) posX = Math.round(boundsOverride.x);
      if (Number.isFinite(boundsOverride.y)) posY = Math.round(boundsOverride.y);
    }
    reconcileActivePoseForBounds('pet_resized');
    return buildSnapshot();
  }

  function onPetResized(boundsOverride = null) {
    const b = boundsOverride || readPetBounds();
    if (!b) return buildSnapshot();
    return setPetSize(b.width, b.height, b);
  }

  // -------------------------------------------------------------------------
  // Perched Floor Live Probing, Occlusion Check & Smooth Window-Ride Tracking
  // -------------------------------------------------------------------------

  function updatePerchedRideTarget(nextBounds, nowMs = Date.now()) {
    if (!perchTarget || !nextBounds) return;
    const prevBounds = perchTarget.bounds;
    const winDx = nextBounds.x - prevBounds.x;
    const winDy = nextBounds.y - prevBounds.y;
    const winDw = nextBounds.width - prevBounds.width;
    const winDh = nextBounds.height - prevBounds.height;
    const movedOrResized =
      Math.abs(winDx) >= 1 ||
      Math.abs(winDy) >= 1 ||
      Math.abs(winDw) >= 1 ||
      Math.abs(winDh) >= 1;
    if (!movedOrResized) return;

    const resized = Math.abs(winDw) >= 1 || Math.abs(winDh) >= 1;

    // Cancel active titlebar stroll cleanly if the user starts dragging or resizing the perched window
    if (moveTarget && moveTarget.isTitlebarStroll) {
      moveTarget = null;
      if (pose === 'walk_skip' && perchTarget && perchTarget.pose) {
        pose = perchTarget.pose;
      }
    }

    // Track real-time window drag velocity & rollercoaster detection (>160px in 600ms, 25s cooldown)
    const prevSample = perchDragSamples.length > 0 ? perchDragSamples[perchDragSamples.length - 1] : null;
    const sampleDt = prevSample ? Math.max(0.016, (nowMs - prevSample.t) / 1000) : 0.032;
    const rawWinVx = clamp(winDx / sampleDt, -1200, 1200);
    const rawWinVy = clamp(winDy / sampleDt, -1200, 1200);
    flightVelX = flightVelX * 0.45 + rawWinVx * 0.55;
    flightVelY = flightVelY * 0.45 + rawWinVy * 0.55;

    if (perchDragSamples.length === 0) {
      perchDragSamples.push({ x: prevBounds.x, y: prevBounds.y, t: Math.max(0, nowMs - 32) });
    }
    perchDragSamples.push({ x: nextBounds.x, y: nextBounds.y, t: nowMs });
    while (perchDragSamples.length > 1 && nowMs - perchDragSamples[0].t > WINDOW_COASTER_WINDOW_MS) {
      perchDragSamples.shift();
    }

    if (perchDragSamples.length >= 2 && nowMs - lastWindowCoasterAt >= WINDOW_COASTER_COOLDOWN_MS) {
      let pathTravel = 0;
      for (let i = 1; i < perchDragSamples.length; i += 1) {
        pathTravel += Math.hypot(
          perchDragSamples[i].x - perchDragSamples[i - 1].x,
          perchDragSamples[i].y - perchDragSamples[i - 1].y
        );
      }
      const firstS = perchDragSamples[0];
      const lastS = perchDragSamples[perchDragSamples.length - 1];
      const netDist = Math.hypot(lastS.x - firstS.x, lastS.y - firstS.y);
      if (Math.max(netDist, pathTravel) > WINDOW_COASTER_MIN_DIST_PX) {
        lastWindowCoasterAt = nowMs;
        perchDragSamples.length = 0;
        emitWorldEvent('window_coaster', {
          appName: perchTarget.appName || perchedApp || 'Window',
          windowTitle: perchTarget.windowTitle || perchedWindowTitle || undefined,
          deltaX: Math.round(lastS.x - firstS.x),
          deltaY: Math.round(lastS.y - firstS.y),
          speed: Math.round(Math.hypot(flightVelX, flightVelY)),
        });
      }
    }

    const display = getDisplayForPoint(
      nextBounds.x + nextBounds.width * 0.5,
      nextBounds.y + nextBounds.height * 0.5
    );
    const wa = display.workArea || display.bounds || getCurrentWorkArea();
    const groundY = getGroundY(wa);

    // If window shrunk too tiny to anchor at all, immediately detach cleanly!
    if (nextBounds.width <= 180 || nextBounds.height <= 120) {
      detachPerchedToSafeState({ reason: 'window_resized_tiny', fallbackWa: wa, immediate: true });
      return;
    }

    if (perchTarget.mode === 'border_cling') {
      const looksMax = isWindowMaximizedOnWorkArea(nextBounds, wa, perchTarget.isMaximized);
      const cling = computeWindowBorderClingSpot(
        nextBounds,
        wa,
        perchTarget.windowSide || perchTarget.clingSide,
        looksMax
      );
      perchTarget.bounds = { ...nextBounds };
      perchTarget.isMaximized = looksMax;
      if (!cling) {
        detachPerchedToSafeState({ reason: 'border_cling_invalid', fallbackWa: wa, immediate: true });
        return;
      }
      edgeSide = cling.clingSide || edgeSide;
      facing = cling.arrivalFacing || facing;
      perchTarget.clingSide = cling.clingSide;
      perchTarget.windowSide = cling.windowSide;
      perchTarget.isScreenEdge = Boolean(cling.isScreenEdge);
      let rideY = Math.min(groundY, cling.y);
      if (!perchTarget.isMaximized && !cling.isScreenEdge && Number.isFinite(perchTarget.relativeY)) {
        const minBorderY = Math.max(wa.y + 18, nextBounds.y - 24);
        const maxBorderY = Math.max(
          minBorderY,
          Math.min(groundY - 8, nextBounds.y + nextBounds.height - Math.round(petHeight * 0.42))
        );
        rideY = Math.round(clamp(nextBounds.y + perchTarget.relativeY, minBorderY, maxBorderY));
        perchTarget.relativeY = rideY - nextBounds.y;
      }
      perchTarget.relativeX = cling.x - nextBounds.x;
      if (resized) {
        posX = cling.x;
        posY = rideY;
        perchTarget.rideTarget = null;
        emitMove(true);
        emitState(true);
      } else {
        perchTarget.rideTarget = { x: cling.x, y: rideY };
      }
      return;
    }

    // Top-edge / Bottom-edge / Watch-top / Window sleep-corner validation on move or resize
    const activePerchPose = perchTarget.pose || pose || 'sit_edge';
    const fit = computeWindowEdgeFit(nextBounds, wa, activePerchPose, {
      onBottomEdge: Boolean(perchTarget.onBottomEdge),
      isMaximizedFlag: false,
    });

    // Window snapped/moved flush to monitor top (y <= wa.y + 8) or maximized -> no top headroom!
    const flushedToMonitorTop = Boolean(perchTarget.onTopEdge && nextBounds.y <= wa.y + 8);
    if (fit.looksMax || flushedToMonitorTop) {
      perchTarget.bounds = { ...nextBounds };
      if (getCfg().worldEdgePeekEnabled && transitionPerchedWindowToSideBorder(nextBounds, wa, { isMaximizedFlag: fit.looksMax })) {
        return;
      }
      detachPerchedToSafeState({ reason: fit.looksMax ? 'window_maximized' : 'window_top_blocked', fallbackWa: wa, immediate: true });
      return;
    }

    // Window shrunk narrower than petWidth * 0.72 -> immediately adapt to peek_side or float_hover!
    if (fit.tooNarrow) {
      perchTarget.bounds = { ...nextBounds };
      detachPerchedToSafeState({
        reason: 'window_resized_narrow',
        preferSideFallback: true,
        fallbackBounds: nextBounds,
        fallbackWa: wa,
        immediate: true,
      });
      return;
    }

    let resolvedPose = activePerchPose;
    let targetY = fit.idealY;
    if (!fit.fits) {
      // Graceful headroom downgrade: loli_sit (0.88) -> sit_edge (0.58) if sit_edge still fits top edge!
      if (perchTarget.onTopEdge && (activePerchPose === 'loli_sit' || activePerchPose === 'loli_sit_barefoot')) {
        const edgeFit = computeWindowEdgeFit(nextBounds, wa, 'sit_edge', {
          onBottomEdge: false,
          isMaximizedFlag: false,
        });
        if (edgeFit.fits) {
          resolvedPose = 'sit_edge';
          targetY = edgeFit.idealY;
          pose = 'sit_edge';
          perchTarget.pose = 'sit_edge';
          emitState(true);
        } else {
          perchTarget.bounds = { ...nextBounds };
          detachPerchedToSafeState({
            reason: 'window_headroom_lost',
            preferSideFallback: true,
            fallbackBounds: nextBounds,
            fallbackWa: wa,
            immediate: true,
          });
          return;
        }
      } else {
        perchTarget.bounds = { ...nextBounds };
        detachPerchedToSafeState({
          reason: 'window_headroom_lost',
          preferSideFallback: true,
          fallbackBounds: nextBounds,
          fallbackWa: wa,
          immediate: true,
        });
        return;
      }
    }

    // Preserve Gemini娘's relative X offset on the window top/bottom edge, clamping cleanly within the resized width
    const prevRelX = Number.isFinite(perchTarget.relativeX) ? perchTarget.relativeX : posX - prevBounds.x;
    const horiz = clampAnchoredHorizontalX(nextBounds, wa, prevRelX);
    perchTarget.relativeX = horiz.relativeX;
    perchTarget.bounds = { ...nextBounds };
    perchTarget.pose = resolvedPose;

    if (resized) {
      posX = horiz.x;
      posY = targetY;
      perchTarget.rideTarget = null;
      emitMove(true);
      emitState(true);
    } else {
      perchTarget.rideTarget = { x: horiz.x, y: targetY };
    }
  }

  function isWindowAnchoredState(st) {
    return st === 'perching' || st === 'watching_top' || st === 'edge_peeking' || st === 'sleeping_corner';
  }

  function stepPerchedRide(dt) {
    if (!isWindowAnchoredState(state) || !perchTarget || !perchTarget.settled || !perchTarget.rideTarget) {
      return;
    }
    const rt = perchTarget.rideTarget;
    const dx = rt.x - posX;
    const dy = rt.y - posY;
    const dist = Math.hypot(dx, dy);

    if (dist <= 1.5) {
      posX = rt.x;
      posY = rt.y;
      perchTarget.rideTarget = null;
      emitMove(true);
      return;
    }

    // Ultra-responsive 60Hz tracking so Gemini-chan sticks physically glued to the dragged window border with zero lag!
    const alpha = dist <= 80 ? 1 - Math.exp(-32 * dt) : 1 - Math.exp(-22 * dt);
    const stepX = dx * alpha;
    const stepY = dy * alpha;
    posX += stepX;
    posY += stepY;
    const safeDt = Math.max(0.008, dt);
    flightVelX = flightVelX * 0.55 + clamp(stepX / safeDt, -1200, 1200) * 0.45;
    flightVelY = flightVelY * 0.55 + clamp(stepY / safeDt, -1200, 1200) * 0.45;
    if (perchTarget.mode !== 'border_cling' && Math.abs(dx) > 10) {
      facing = dx >= 0 ? 1 : -1;
    }
    walkPhase = (walkPhase + dt * 3.8) % (Math.PI * 200);
    emitMove(false);
  }

  function checkPerchedOcclusion(wa, nowMs, { force = false } = {}) {
    if (!isWindowAnchoredState(state) || !perchTarget || !perchTarget.settled || !perchTarget.bounds) {
      return false;
    }
    if (!force && nowMs - lastPerchOcclusionProbeMs < PERCH_OCCLUSION_PROBE_INTERVAL_MS) {
      return false;
    }
    lastPerchOcclusionProbeMs = nowMs;

    const candidates = resolveVisibleWindowCandidates(wa);
    if (!Array.isArray(candidates) || candidates.length === 0) {
      return false;
    }

    const wb = perchTarget.bounds;
    let contactX = Math.round(posX + petWidth * 0.5);
    let contactY = Math.round(wb.y + 4);
    if (perchTarget.mode === 'border_cling') {
      contactY = Math.round(posY + petHeight * POSE_ANCHOR_Y_RATIOS.peek_side);
      if (perchTarget.isScreenEdge || perchTarget.isMaximized) {
        contactX = perchTarget.windowSide === 'left' ? wa.x + 8 : wa.x + wa.width - 8;
      } else {
        contactX = perchTarget.windowSide === 'left' ? wb.x + 4 : wb.x + wb.width - 4;
      }
    } else if (perchTarget.onBottomEdge) {
      contactY = Math.round(wb.y + wb.height - 4);
    }

    let earlierWins = [];
    if (perchTarget.windowId) {
      const myIdx = candidates.findIndex((w) => w && w.windowId === perchTarget.windowId);
      if (myIdx === 0) {
        return false; // Our perched window is frontmost -> not occluded
      }
      earlierWins = myIdx > 0 ? candidates.slice(0, myIdx) : candidates;
    } else {
      const myIdx = candidates.findIndex(
        (w) => w && perchTarget.appName && w.appName === perchTarget.appName
      );
      if (myIdx === 0) return false;
      earlierWins = myIdx > 0 ? candidates.slice(0, myIdx) : candidates;
    }

    const coveringWin = earlierWins.find((w) => isPointOccludedByEarlierWindow(contactX, contactY, [w]));
    if (!coveringWin) return false;

    // Perched/peeking edge is occluded by a frontmost covering window -> immediately release & hop or float!
    detachPerchedToSafeState({
      reason: 'window_occluded',
      fallbackWa: wa,
      allowHopToWin: coveringWin,
      candidates,
      immediate: false,
    });
    return true;
  }

  function probePerchedFloor(nowMs, { force = false, forceOcclusion = false } = {}) {
    if (!isWindowAnchoredState(state) || !perchTarget || !perchTarget.settled) return;
    if (!force && nowMs - lastPerchProbeMs < PERCH_PROBE_INTERVAL_MS) return;
    lastPerchProbeMs = nowMs;

    const prevApp = perchTarget.appName;
    const prevTitle = perchTarget.windowTitle;

    let liveGeom = null;
    if (
      perchTarget.windowId &&
      screenVisionService &&
      typeof screenVisionService.probeWindowById === 'function'
    ) {
      liveGeom = screenVisionService.probeWindowById(perchTarget.windowId);
    }

    if (liveGeom) {
      // Distinguish Minimize from Close/Cloaked/Fullscreen for bespoke smart transitions!
      if (liveGeom.isMinimized) {
        handleWindowVanished({ appName: prevApp, windowTitle: prevTitle, reason: 'minimized' });
        return;
      }
      if (
        !liveGeom.alive ||
        !liveGeom.visible ||
        liveGeom.isCloaked ||
        liveGeom.isFullscreen ||
        !liveGeom.windowBounds
      ) {
        handleWindowVanished({ appName: prevApp, windowTitle: prevTitle, reason: 'window_closed' });
        return;
      }

      // Smart Maximize Transition: floating -> maximized glides smoothly onto its side border (peek_side) or detaches!
      const display = getDisplayForPoint(
        liveGeom.windowBounds.x + liveGeom.windowBounds.width * 0.5,
        liveGeom.windowBounds.y + liveGeom.windowBounds.height * 0.5
      );
      const wa = display.workArea || display.bounds || getCurrentWorkArea();
      const nowMaximized = Boolean(
        liveGeom.isMaximized || isWindowMaximizedOnWorkArea(liveGeom.windowBounds, wa, false)
      );
      if (!perchTarget.isMaximized && nowMaximized) {
        if (transitionPerchedWindowToMaximizeSide(liveGeom.windowBounds, wa)) {
          return;
        }
        detachPerchedToSafeState({ reason: 'window_maximized', fallbackWa: wa, immediate: true });
        return;
      }

      // Window moved or resized while still visible -> smoothly glide or adapt immediately!
      updatePerchedRideTarget(liveGeom.windowBounds, nowMs);
      // Fast z-order occlusion check (~200ms) while still attached so she never floats on a buried window!
      if (isWindowAnchoredState(state) && perchTarget && perchTarget.settled) {
        checkPerchedOcclusion(wa, nowMs, { force: forceOcclusion });
      }
      return;
    }

    // Fallback check using latest screenVisionService context & visibleWindows (e.g., headless tests)
    const ctx = getScreenCtx();
    if (!ctx) return;

    if (ctx.isFullscreen) {
      handleWindowVanished({ appName: prevApp, windowTitle: prevTitle, reason: 'fullscreen' });
      return;
    }

    // Check if perched window is tracked inside visibleWindows list
    if (perchTarget.windowId && Array.isArray(ctx.visibleWindows) && ctx.visibleWindows.length > 0) {
      const matched = ctx.visibleWindows.find((w) => w && w.windowId === perchTarget.windowId);
      if (matched && matched.bounds && !matched.isFullscreen) {
        const display = getDisplayForPoint(
          matched.bounds.x + matched.bounds.width * 0.5,
          matched.bounds.y + matched.bounds.height * 0.5
        );
        const wa = display.workArea || display.bounds || getCurrentWorkArea();
        const nowMax = Boolean(matched.isMaximized || isWindowMaximizedOnWorkArea(matched.bounds, wa, false));
        if (!perchTarget.isMaximized && nowMax) {
          if (transitionPerchedWindowToMaximizeSide(matched.bounds, wa)) return;
          detachPerchedToSafeState({ reason: 'window_maximized', fallbackWa: wa, immediate: true });
          return;
        }
        updatePerchedRideTarget(matched.bounds, nowMs);
        if (isWindowAnchoredState(state) && perchTarget && perchTarget.settled) {
          checkPerchedOcclusion(wa, nowMs, { force: forceOcclusion });
        }
        return;
      }
      if (!matched && ctx.windowId !== perchTarget.windowId) {
        handleWindowVanished({ appName: prevApp, windowTitle: prevTitle, reason: 'window_closed' });
        return;
      }
    }

    const sameWindow =
      (perchTarget.windowId && ctx.windowId === perchTarget.windowId) ||
      (!perchTarget.windowId && ctx.appName === prevApp);

    if (sameWindow) {
      if (ctx.isMinimized) {
        handleWindowVanished({ appName: prevApp, windowTitle: prevTitle, reason: 'minimized' });
        return;
      }
      if (!ctx.windowBounds) {
        handleWindowVanished({ appName: prevApp, windowTitle: prevTitle, reason: 'window_closed' });
        return;
      }
      const display = getDisplayForPoint(
        ctx.windowBounds.x + ctx.windowBounds.width * 0.5,
        ctx.windowBounds.y + ctx.windowBounds.height * 0.5
      );
      const wa = display.workArea || display.bounds || getCurrentWorkArea();
      const nowMax = Boolean(ctx.isMaximized || isWindowMaximizedOnWorkArea(ctx.windowBounds, wa, false));
      if (!perchTarget.isMaximized && nowMax) {
        if (transitionPerchedWindowToMaximizeSide(ctx.windowBounds, wa)) return;
        detachPerchedToSafeState({ reason: 'window_maximized', fallbackWa: wa, immediate: true });
        return;
      }
      updatePerchedRideTarget(ctx.windowBounds, nowMs);
      if (isWindowAnchoredState(state) && perchTarget && perchTarget.settled) {
        checkPerchedOcclusion(wa, nowMs, { force: forceOcclusion });
      }
    } else if (!ctx.windowBounds && ctx.appName === 'Desktop') {
      // User minimized everything / Show Desktop -> gracefully levitate!
      handleWindowVanished({ appName: prevApp, windowTitle: prevTitle, reason: 'minimized' });
    } else if (perchTarget && perchTarget.bounds) {
      const display = getDisplayForPoint(
        perchTarget.bounds.x + perchTarget.bounds.width * 0.5,
        perchTarget.bounds.y + perchTarget.bounds.height * 0.5
      );
      const wa = display.workArea || display.bounds || getCurrentWorkArea();
      checkPerchedOcclusion(wa, nowMs, { force: forceOcclusion });
    }
  }

  // -------------------------------------------------------------------------
  // Cursor Tease & Edge Peek Spotting
  // -------------------------------------------------------------------------

  function stepCursorReactions(dt, nowMs, cfg) {
    const cursor = readCursorPoint();
    if (!cursor || !Number.isFinite(cursor.x) || !Number.isFinite(cursor.y)) return;

    // 0. Close-Button (×) Playful Tease: when perched/clinging on a floating window and cursor approaches ×
    if (
      isWindowAnchoredState(state) &&
      perchTarget &&
      perchTarget.settled &&
      perchTarget.bounds &&
      !perchTarget.isMaximized &&
      nowMs - lastCloseBtnTeaseAt >= CLOSE_BTN_TEASE_COOLDOWN_MS
    ) {
      const wb = perchTarget.bounds;
      const closeX = wb.x + wb.width - 22;
      const closeY = wb.y + 18;
      const distToClose = Math.hypot(cursor.x - closeX, cursor.y - closeY);
      if (distToClose <= CLOSE_BTN_RADIUS_PX) {
        lastCloseBtnTeaseAt = nowMs;
        facing = closeX >= posX + petWidth * 0.5 ? 1 : -1;
        emitWorldEvent('close_btn_tease', {
          appName: perchTarget.appName || perchedApp || 'Window',
          windowTitle: perchTarget.windowTitle || perchedWindowTitle || undefined,
          cursorX: Math.round(cursor.x),
          cursorY: Math.round(cursor.y),
        });
        emitState(true);
      }
    }

    // 0b. Sneak-Nap Caught Easter Egg: cursor hovers over Gemini-chan while she is sneak-napping!
    if (state === 'sleeping_corner' && isSneakNapping && !moveTarget) {
      const napCenterX = posX + petWidth * 0.5;
      const napCenterY = posY + petHeight * 0.58;
      const distToNap = Math.hypot(cursor.x - napCenterX, cursor.y - napCenterY);
      if (distToNap <= 135 && nowMs - lastSneakNapCaughtAt >= 12000) {
        lastSneakNapCaughtAt = nowMs;
        const prevNapApp = (perchTarget && perchTarget.appName) || perchedApp || undefined;
        isSneakNapping = false;
        const wa = getCurrentWorkArea();
        const groundY = getGroundY(wa);
        const wakePose = 'goofy_tease';
        const wakeState = posY < groundY - 32 && isFreeFlightActive(cfg) ? 'floating' : 'grounded';
        transitionState(wakeState, { keepMove: false, poseOverride: wakePose });
        const holdUntil = nowMs + 7500;
        poseHoldUntil = holdUntil;
        stateDwellUntil = holdUntil;
        emitWorldEvent('sneak_nap_caught', {
          appName: prevNapApp || (getScreenCtx().appName !== 'Desktop' ? getScreenCtx().appName : undefined),
          pose: wakePose,
        });
        emitState(true);
        return;
      }
    }

    // 1. Edge Peek Spotted detection (supports both screen-edge & floating window border cling!)
    if (state === 'edge_peeking' && peekSettled) {
      const wa = getCurrentWorkArea();
      const isFloatingBorderCling = isFloatingWindowBorderCling();
      const visibleEdgeX = isFloatingBorderCling
        ? edgeSide === 'left'
          ? posX + petWidth * 0.65
          : posX + petWidth * 0.35
        : edgeSide === 'left'
          ? wa.x + 48
          : wa.x + wa.width - 48;
      const visibleCenterY = posY + petHeight * 0.45;
      const distToPeek = Math.hypot(cursor.x - visibleEdgeX, cursor.y - visibleCenterY);

      if (!peekSpotted && distToPeek <= 145) {
        // NEVER slide a cut-edge peek_left/peek_right sprite off the window or screen border!
        // Keep posX 0.0px locked to the border while she blushes & talks, then leave cleanly in fly_dash.
        peekSpotted = true;
        peekRecoverAt = nowMs + 4000;

        if (nowMs - lastEdgeSpottedAt >= EDGE_SPOTTED_COOLDOWN_MS) {
          lastEdgeSpottedAt = nowMs;
          const ctx = getScreenCtx();
          const windowBorderSide = resolveWindowBorderSide();
          emitWorldEvent('edge_peek_spotted', {
            edgeSide,
            isWindowBorder: isFloatingBorderCling,
            windowBorderSide,
            appName:
              (perchTarget && perchTarget.appName) || perchedApp || (ctx ? ctx.appName : undefined),
            windowTitle:
              (perchTarget && perchTarget.windowTitle) ||
              perchedWindowTitle ||
              (ctx ? ctx.windowTitle : undefined),
          });
        }
        emitState(true);
      } else if (peekSpotted && nowMs >= peekRecoverAt && !moveTarget) {
        // FIRST transition cleanly to floating/fly_dash BEFORE moving away so a cut-edge sprite
        // NEVER floats detached in mid-air for even a single frame!
        const borderSideBeforeLeave = resolveWindowBorderSide();
        const leaveDir = isFloatingBorderCling
          ? borderSideBeforeLeave === 'left'
            ? -1
            : 1
          : edgeSide === 'left'
            ? 1
            : -1;
        transitionState('floating', { keepMove: false, poseOverride: 'fly_dash' });
        if (isFreeFlightActive(cfg)) {
          const minX = wa.x + 20;
          const maxX = Math.max(minX, wa.x + wa.width - petWidth - 20);
          const groundY = getGroundY(wa);
          const awayX = Math.round(clamp(posX + leaveDir * 120, minX, maxX));
          const awayY = Math.round(clamp(posY - 24, wa.y + 24, groundY - 12));
          startStarlightFlight(awayX, awayY, {
            arrivalState: 'floating',
            arrivalPose: 'float_hover',
            arrivalFacing: -leaveDir,
            duration: 0.65,
          });
        } else {
          startHomeCorner({ sleep: false });
        }
      }
      return;
    }

    // 2. Cursor Chase / Cat-Toy Play
    if (!cfg.worldCursorPlayEnabled) return;
    if (state === 'falling' || state === 'dodging' || state === 'sleeping_corner') return;

    const petCenterX = posX + petWidth * 0.5;
    const petCenterY = posY + petHeight * 0.45;
    const dist = Math.hypot(cursor.x - petCenterX, cursor.y - petCenterY);

    if (state === 'cursor_chasing') {
      facing = cursor.x >= petCenterX ? 1 : -1;
      if (nowMs >= cursorChaseEndsAt || dist > 480) {
        transitionState('grounded');
        scheduleNextAutonomous(25, 45);
        return;
      }

      const wa = getCurrentWorkArea();
      const groundY = getGroundY(wa);
      const minX = wa.x + 12;
      const maxX = Math.max(minX, wa.x + wa.width - petWidth - 12);
      const desiredX = clamp(cursor.x - petWidth * 0.5, minX, maxX);
      const dx = desiredX - posX;
      // Keep her grounded cleanly on top of the taskbar while chasing across the screen
      if (Math.abs(posY - groundY) <= 40) {
        posY = groundY;
      }
      if (Math.abs(dx) > 4) {
        const step = Math.sign(dx) * Math.min(Math.abs(dx), CHASE_SPEED_PX_S * dt);
        posX += step;
        walkPhase = (walkPhase + dt * 13.0) % (Math.PI * 200);
        emitMove(false);
      } else {
        walkPhase = (walkPhase + dt * 7.5) % (Math.PI * 200);
      }

      const newCenterX = posX + petWidth * 0.5;
      const catchDist = Math.hypot(cursor.x - newCenterX, cursor.y - petCenterY);
      if (catchDist <= 68 && nowMs - stateEnteredAt >= 400) {
        if (nowMs - lastCursorCaughtAt >= CURSOR_CAUGHT_COOLDOWN_MS) {
          lastCursorCaughtAt = nowMs;
          emitWorldEvent('cursor_caught', {
            appName: getScreenCtx().appName,
          });
        }
        transitionState('grounded');
        scheduleNextAutonomous(25, 45);
      }
      return;
    }

    // Detect rapid cat-toy cursor wiggling near Gemini娘 (within 260px)
    if (
      dist <= 260 &&
      (state === 'grounded' || state === 'strolling' || state === 'music_vibing' || state === 'perching')
    ) {
      cursorSamples.push({ x: cursor.x, y: cursor.y, t: nowMs });
      while (cursorSamples.length > 0 && nowMs - cursorSamples[0].t > 1200) {
        cursorSamples.shift();
      }

      if (cursorSamples.length >= 5) {
        let travel = 0;
        let reversalsX = 0;
        let reversalsY = 0;
        let prevSignX = 0;
        let prevSignY = 0;
        for (let i = 1; i < cursorSamples.length; i += 1) {
          const dx = cursorSamples[i].x - cursorSamples[i - 1].x;
          const dy = cursorSamples[i].y - cursorSamples[i - 1].y;
          travel += Math.hypot(dx, dy);
          if (Math.abs(dx) >= 10) {
            const s = Math.sign(dx);
            if (prevSignX !== 0 && s !== prevSignX) reversalsX += 1;
            prevSignX = s;
          }
          if (Math.abs(dy) >= 10) {
            const s = Math.sign(dy);
            if (prevSignY !== 0 && s !== prevSignY) reversalsY += 1;
            prevSignY = s;
          }
        }

        if (travel >= 175 && (reversalsX >= 2 || reversalsY >= 2)) {
          cursorSamples.length = 0;
          transitionState('cursor_chasing');
          cursorChaseEndsAt = nowMs + 7500;
          facing = cursor.x >= petCenterX ? 1 : -1;
        }
      }
    } else if (cursorSamples.length > 0) {
      cursorSamples.length = 0;
    }
  }

  // -------------------------------------------------------------------------
  // 30Hz Simulation Step
  // -------------------------------------------------------------------------

  function stepMoveTarget(dt) {
    if (!moveTarget) return;
    const t = moveTarget;

    if (t.mode === 'bezier_fly') {
      t.elapsed = (t.elapsed || 0) + dt;
      const duration = Math.max(0.15, t.duration || 0.85);
      const rawP = clamp(t.elapsed / duration, 0, 1);
      // Smooth cubic ease-in-out and its exact analytical derivative du/dt (immune to timer dt jitter!)
      const u = rawP < 0.5 ? 4 * rawP * rawP * rawP : 1 - Math.pow(-2 * rawP + 2, 3) / 2;
      const duDp = rawP < 0.5 ? 12 * rawP * rawP : 12 * (1 - rawP) * (1 - rawP);
      const duDt = duDp / duration;
      const inv = 1 - u;

      posX =
        inv * inv * inv * t.startX +
        3 * inv * inv * u * t.cp1x +
        3 * inv * u * u * t.cp2x +
        u * u * u * t.x;
      posY =
        inv * inv * inv * t.startY +
        3 * inv * inv * u * t.cp1y +
        3 * inv * u * u * t.cp2y +
        u * u * u * t.y;

      // Exact analytical cubic-Bézier tangent velocity dB/dt = (dB/du) * (du/dt)
      const dBxDu =
        3 * inv * inv * (t.cp1x - t.startX) +
        6 * inv * u * (t.cp2x - t.cp1x) +
        3 * u * u * (t.x - t.cp2x);
      const dByDu =
        3 * inv * inv * (t.cp1y - t.startY) +
        6 * inv * u * (t.cp2y - t.cp1y) +
        3 * u * u * (t.y - t.cp2y);
      flightVelX = clamp(dBxDu * duDt, -1400, 1400);
      flightVelY = clamp(dByDu * duDt, -1400, 1400);
      // Keep facing strictly locked to initial flight direction — NEVER flip mid-flight!
      if (t.lockedFacing === 1 || t.lockedFacing === -1) {
        facing = t.lockedFacing;
      }
      walkPhase = (walkPhase + dt * 3.0) % (Math.PI * 200);
      emitMove(false);

      if (rawP >= 1) {
        posX = t.x;
        posY = t.y;
        flightVelX = 0;
        flightVelY = 0;
        const doneCb = t.onArrive;
        moveTarget = null;
        emitMove(true);
        if (typeof doneCb === 'function') doneCb();
      }
      return;
    }

    if (t.mode === 'glide_momentum') {
      const wa = getCurrentWorkArea();
      const groundY = getGroundY(wa);
      const minX = wa.x + 8;
      const maxX = Math.max(minX, wa.x + wa.width - petWidth - 8);
      const minY = wa.y + 8;

      const drag = Math.pow(0.06, dt);
      t.vx *= drag;
      t.vy *= drag;

      let nextX = posX + t.vx * dt;
      let nextY = posY + t.vy * dt;

      // Soft elastic 4-wall border bounce (zero gravity!)
      if (nextX < minX) {
        nextX = minX;
        t.vx = Math.abs(t.vx) * WALL_BOUNCE_RESTITUTION;
        facing = 1;
      } else if (nextX > maxX) {
        nextX = maxX;
        t.vx = -Math.abs(t.vx) * WALL_BOUNCE_RESTITUTION;
        facing = -1;
      }
      if (nextY < minY) {
        nextY = minY;
        t.vy = Math.abs(t.vy) * WALL_BOUNCE_RESTITUTION;
      } else if (nextY > groundY) {
        nextY = groundY;
        t.vy = -Math.abs(t.vy) * WALL_BOUNCE_RESTITUTION;
      }

      posX = nextX;
      posY = nextY;
      flightVelX = clamp(t.vx, -1400, 1400);
      flightVelY = clamp(t.vy, -1400, 1400);
      if (Math.abs(t.vx) > 25) {
        facing = t.vx > 0 ? 1 : -1;
      }
      walkPhase = (walkPhase + dt * 4.0) % (Math.PI * 200);
      emitMove(false);

      if (Math.hypot(t.vx, t.vy) < 22) {
        flightVelX = 0;
        flightVelY = 0;
        const doneCb = t.onArrive;
        moveTarget = null;
        emitMove(true);
        if (typeof doneCb === 'function') doneCb();
      }
      return;
    }

    if (t.mode === 'walk') {
      const dx = t.x - posX;
      const dy = t.y - posY;
      const dist = Math.hypot(dx, dy);
      const step = (t.speed || STROLL_SPEED_PX_S) * dt;

      if (dist <= step || dist < 2.5) {
        posX = t.x;
        posY = t.y;
        flightVelX = 0;
        flightVelY = 0;
        if (t.isTitlebarStroll && perchTarget && perchTarget.bounds) {
          perchTarget.relativeX = posX - perchTarget.bounds.x;
        }
        const doneCb = t.onArrive;
        moveTarget = null;
        emitMove(true);
        if (typeof doneCb === 'function') doneCb();
      } else {
        const vx = (dx / dist) * (t.speed || STROLL_SPEED_PX_S);
        const vy = (dy / dist) * (t.speed || STROLL_SPEED_PX_S);
        posX += (dx / dist) * step;
        posY += (dy / dist) * step;
        flightVelX = vx;
        flightVelY = vy;
        if (t.isTitlebarStroll && perchTarget && perchTarget.bounds) {
          perchTarget.relativeX = posX - perchTarget.bounds.x;
        }
        facing = dx >= 0 ? 1 : -1;
        walkPhase = (walkPhase + dt * 7.4) % (Math.PI * 200);
        emitMove(false);
      }
      return;
    }

    // Smooth ease-in-out glide or parabolic hop with analytical smooth velocity (zero dt-jitter spikes!)
    t.elapsed = (t.elapsed || 0) + dt;
    const duration = Math.max(0.08, t.duration || 0.55);
    const rawP = clamp(t.elapsed / duration, 0, 1);
    const ease = rawP < 0.5 ? 2 * rawP * rawP : 1 - Math.pow(-2 * rawP + 2, 2) / 2;
    const deaseDp = rawP < 0.5 ? 4 * rawP : 4 * (1 - rawP);
    const deaseDt = deaseDp / duration;

    posX = t.startX + (t.x - t.startX) * ease;
    let nextY = t.startY + (t.y - t.startY) * ease;
    let hopVy = 0;
    if (t.mode === 'hop' && t.arcHeight) {
      nextY -= Math.sin(Math.PI * rawP) * t.arcHeight;
      hopVy = -(Math.PI * Math.cos(Math.PI * rawP) * t.arcHeight) / duration;
    }
    posY = nextY;
    flightVelX = clamp((t.x - t.startX) * deaseDt, -1400, 1400);
    flightVelY = clamp((t.y - t.startY) * deaseDt + hopVy, -1400, 1400);
    walkPhase = (walkPhase + dt * 4.5) % (Math.PI * 200);
    emitMove(false);

    if (rawP >= 1) {
      posX = t.x;
      posY = t.y;
      flightVelX = 0;
      flightVelY = 0;
      const doneCb = t.onArrive;
      moveTarget = null;
      emitMove(true);
      if (typeof doneCb === 'function') doneCb();
    }
  }

  function stepFallingPhysics(dt) {
    const wa = getCurrentWorkArea();
    const minX = wa.x + 8;
    const maxX = Math.max(minX, wa.x + wa.width - petWidth - 8);
    const minCeilingY = wa.y - Math.round(petHeight * 0.16);

    fallVelocityY = Math.min(MAX_FALL_SPEED_PX_S, fallVelocityY + GRAVITY_PX_S2 * dt);
    fallVelocityX *= Math.pow(0.42, dt);

    const prevY = posY;
    let nextX = posX + fallVelocityX * dt;
    // Elastic screen-edge wall bounce (vx = -vx * 0.55)
    if (nextX < minX) {
      nextX = minX;
      fallVelocityX = Math.abs(fallVelocityX) * WALL_BOUNCE_RESTITUTION;
      facing = 1;
    } else if (nextX > maxX) {
      nextX = maxX;
      fallVelocityX = -Math.abs(fallVelocityX) * WALL_BOUNCE_RESTITUTION;
      facing = -1;
    } else if (Math.abs(fallVelocityX) > 35) {
      facing = fallVelocityX > 0 ? 1 : -1;
    }
    posX = nextX;
    posY += fallVelocityY * dt;

    // Gentle top ceiling rebound if tossed strongly upward
    if (posY < minCeilingY && fallVelocityY < 0) {
      posY = minCeilingY;
      fallVelocityY = Math.abs(fallVelocityY) * 0.35;
    }

    const landing = findLandingSurfaceBelow(posX, prevY, wa);
    if (posY >= landing.y && fallVelocityY >= 0) {
      const impactSpeed = Math.round(fallVelocityY);
      posY = landing.y;

      if (!landedOnceOnFall) {
        landedOnceOnFall = true;
        const dropDistance = landing.y - fallStartY;
        if (dropDistance >= 36 || impactSpeed >= 180) {
          emitWorldEvent('soft_landing', {
            surface: landing.surface,
            appName: landing.appName || undefined,
            impactSpeed,
          });
        }
      }

      if (impactSpeed > 220 && bounceCount < 2) {
        fallVelocityY = -impactSpeed * BOUNCE_RESTITUTION;
        fallVelocityX *= 0.65;
        bounceCount += 1;
        emitMove(true);
        emitState(false);
        return;
      }

      // Settled cleanly onto surface (always strictly at or above taskbar top line!)
      fallVelocityX = 0;
      fallVelocityY = 0;
      emitMove(true);

      if (landing.surface === 'window' && landing.bounds) {
        transitionState('perching');
        perchedApp = landing.appName;
        perchedWindowTitle = landing.windowTitle;
        perchTarget = {
          windowId: landing.windowId,
          appName: landing.appName,
          windowTitle: landing.windowTitle,
          bounds: { ...landing.bounds },
          relativeX: posX - landing.bounds.x,
          rideTarget: null,
          onTopEdge: true,
          mode: 'top_edge',
          clingSide: null,
          settled: true,
        };
        stateDwellUntil = Date.now() + 55000;
        const nowMs = Date.now();
        if (nowMs - lastPerchArrivedAt >= PERCH_ARRIVED_COOLDOWN_MS) {
          lastPerchArrivedAt = nowMs;
          emitWorldEvent('perch_arrived', {
            appName: perchedApp || undefined,
            windowTitle: perchedWindowTitle || undefined,
          });
        }
        emitState(true);
      } else {
        transitionState('grounded');
        scheduleNextAutonomous(25, 45);
      }
      return;
    }

    emitMove(false);
  }

  function stepAppSwitchWatcher(nowMs, ctx, cfg) {
    if (!ctx || cfg.doNotDisturb || cfg.privacyBlindfold || ctx.isPrivateApp || ctx.isFullscreen) {
      pendingAppSwitch = null;
      return;
    }
    const rawApp = typeof ctx.appName === 'string' ? ctx.appName.trim() : '';
    if (!rawApp || rawApp.toLowerCase() === 'desktop') {
      pendingAppSwitch = null;
      return;
    }

    const appKey = `${rawApp.toLowerCase()}|${ctx.category || 'system'}`;
    if (!bootSeededApp) {
      bootSeededApp = true;
      lastObservedAppKey = appKey;
      pendingAppSwitch = null;
      return;
    }

    if (appKey === lastObservedAppKey) {
      pendingAppSwitch = null;
      return;
    }

    if (!pendingAppSwitch || pendingAppSwitch.appKey !== appKey) {
      pendingAppSwitch = {
        appKey,
        appName: rawApp,
        windowTitle: ctx.windowTitle || '',
        category: ctx.category || 'system',
        isMaximized: Boolean(ctx.isMaximized),
        isMusicApp: Boolean(ctx.isMusicApp),
        mediaHint: ctx.mediaHint || '',
        windowBounds: ctx.windowBounds ? { ...ctx.windowBounds } : null,
        windowId: ctx.windowId || null,
        detectedAt: nowMs,
      };
      return;
    }

    // Keep latest title/bounds during 2s debounce window
    pendingAppSwitch.windowTitle = ctx.windowTitle || pendingAppSwitch.windowTitle;
    pendingAppSwitch.isMaximized = Boolean(ctx.isMaximized);
    pendingAppSwitch.isMusicApp = Boolean(ctx.isMusicApp);
    pendingAppSwitch.mediaHint = ctx.mediaHint || pendingAppSwitch.mediaHint;
    if (ctx.windowBounds) {
      pendingAppSwitch.windowBounds = { ...ctx.windowBounds };
    }

    if (nowMs - pendingAppSwitch.detectedAt < APP_SWITCH_DEBOUNCE_MS) {
      return;
    }

    const committed = pendingAppSwitch;
    pendingAppSwitch = null;
    lastObservedAppKey = committed.appKey;

    const lastForApp = lastAppSwitchedByKey.get(committed.appKey) || 0;
    if (
      nowMs - lastForApp < APP_SWITCH_PER_APP_COOLDOWN_MS ||
      nowMs - lastAnyAppSwitchedAt < APP_SWITCH_GLOBAL_COOLDOWN_MS
    ) {
      return;
    }

    lastAppSwitchedByKey.set(committed.appKey, nowMs);
    lastAnyAppSwitchedAt = nowMs;

    // Physically embody the newly focused window based on app context (coding/video/chat/writing),
    // or turn & scoot playfully toward it if not embodied!
    const embodied = embodyAppWindow(committed, nowMs, cfg);
    if (
      !embodied &&
      committed.windowBounds &&
      !checkUserInteracting() &&
      !isPoseHeld(nowMs) &&
      state !== 'falling' &&
      state !== 'dodging' &&
      state !== 'music_vibing'
    ) {
      const wb = committed.windowBounds;
      const winCenterX = wb.x + wb.width * 0.5;
      const petCenterX = posX + petWidth * 0.5;
      const dir = winCenterX >= petCenterX ? 1 : -1;
      facing = dir;

      if (
        cfg.worldRoamEnabled &&
        getCalmnessMode(cfg) !== 'calm' &&
        nowMs >= userPlacementLockUntil &&
        state === 'grounded' &&
        !moveTarget &&
        userFlowState !== 'typing_flow'
      ) {
        const wa = getCurrentWorkArea();
        const minX = wa.x + 16;
        const maxX = Math.max(minX, wa.x + wa.width - petWidth - 16);
        const scootDist = clamp(Math.abs(winCenterX - petCenterX) * 0.28, 64, 150);
        const scootX = Math.round(clamp(posX + dir * scootDist, minX, maxX));
        if (Math.abs(scootX - posX) >= 24) {
          startStroll(scootX, { speedScale: 1.45 });
        }
      }
    }

    emitWorldEvent('app_switched', {
      appName: committed.appName,
      windowTitle: committed.windowTitle,
      category: committed.category,
      isMaximized: committed.isMaximized,
      isMusicApp: committed.isMusicApp,
      mediaHint: committed.mediaHint || undefined,
      windowId: committed.windowId || undefined,
    });
    // Autonomous Smart Screen Glance: on meaningful app switch (non-private, non-fullscreen, non-DND),
    // roll ~28% random chance to schedule proactive_vision_due after 15–30s natural dwell (8-min cooldown)!
    if (
      cfg.autoProactiveVision &&
      !cfg.doNotDisturb &&
      !cfg.privacyBlindfold &&
      !committed.isPrivateApp &&
      !committed.isFullscreen &&
      nowMs - lastProactiveVisionAt >= AUTO_VISION_COOLDOWN_MS &&
      Math.random() < AUTO_VISION_APP_SWITCH_CHANCE
    ) {
      pendingProactiveVisionAt = nowMs + (15 + Math.random() * 15) * 1000;
      pendingProactiveVisionApp = {
        appName: committed.appName,
        windowTitle: committed.windowTitle,
        category: committed.category,
      };
    }
    evaluateAutonomousOutfitNow(nowMs, 'app_switched');
    emitState(true);
  }

  // -------------------------------------------------------------------------
  // Wave 7 — 100% Autonomous Hotkey-Free Agency Engine
  // -------------------------------------------------------------------------

  function getLocalDateStr(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function stepAutonomousAgency(dt, nowMs, cfg, opts = {}) {
    const ctx = opts.ctx || getScreenCtx();
    const nowDate = opts.now instanceof Date ? opts.now : new Date(nowMs);

    // 1. Autonomous Polite Privacy Shield (replaces manual Ctrl+Shift+P!)
    if (cfg.autoPrivacyShield) {
      const privateWindowActive = Boolean(ctx && ctx.isPrivateApp && !cfg.privacyBlindfold);
      if (privateWindowActive && !autoPrivacyActive) {
        autoPrivacyActive = true;
        prePrivacyPos = { x: Math.round(posX), y: Math.round(posY) };
        const wa = getCurrentWorkArea();
        const discreetX = Math.round(wa.x + wa.width - petWidth - 14);
        const discreetY = Math.round(wa.y + 18);
        startStarlightFlight(discreetX, discreetY, {
          arrivalState: 'floating',
          arrivalPose: 'float_hover',
          arrivalFacing: -1,
          duration: 0.55,
        });
        emitWorldEvent('auto_privacy_on', {
          appName: ctx.appName || undefined,
          autoPrivacyActive: true,
        });
        emitState(true);
      } else if (!privateWindowActive && autoPrivacyActive) {
        autoPrivacyActive = false;
        const restore = prePrivacyPos;
        prePrivacyPos = null;
        if (restore) {
          startStarlightFlight(restore.x, restore.y, {
            arrivalState: isFreeFlightActive(cfg) ? 'floating' : 'grounded',
            arrivalPose: isFreeFlightActive(cfg) ? 'float_hover' : 'standing',
            duration: 0.55,
          });
        }
        emitWorldEvent('auto_privacy_off', {
          autoPrivacyActive: false,
        });
        emitState(true);
      }
    } else if (autoPrivacyActive) {
      autoPrivacyActive = false;
      emitWorldEvent('auto_privacy_off', { autoPrivacyActive: false });
      emitState(true);
    }

    // 2. Autonomous Smart Yield — STRICTLY exclusive fullscreen ONLY!
    // NEVER dim or turn unclickable on mouse hover/work (`cursor_busy` removed per Wave 8):
    // hovering onto Gemini-chan means the user wants to pet/drag/interact with her!
    const cursor = opts.cursor || readCursorPoint();
    if (cfg.autoSmartYield && !checkUserInteracting()) {
      const shouldYieldFullscreen = Boolean(ctx && ctx.isFullscreen);

      if (shouldYieldFullscreen && !autoYieldActive) {
        autoYieldActive = true;
        autoYieldReason = 'fullscreen';
        yieldClearSinceMs = 0;
        emitWorldEvent('auto_yield_on', {
          reason: 'fullscreen',
          autoYieldActive: true,
        });
        emitState(true);
      } else if (!shouldYieldFullscreen && autoYieldActive) {
        autoYieldActive = false;
        autoYieldReason = null;
        yieldClearSinceMs = 0;
        emitWorldEvent('auto_yield_off', {
          autoYieldActive: false,
        });
        emitState(true);
      }
    } else if (autoYieldActive && !cfg.autoSmartYield) {
      autoYieldActive = false;
      autoYieldReason = null;
      yieldClearSinceMs = 0;
      emitWorldEvent('auto_yield_off', { autoYieldActive: false });
      emitState(true);
    }

    // Skip remaining autonomous proactive initiatives under DND, blindfold, privacy, fullscreen, or dragging
    if (
      cfg.doNotDisturb ||
      cfg.privacyBlindfold ||
      autoPrivacyActive ||
      autoYieldActive ||
      ctx.isPrivateApp ||
      ctx.isFullscreen ||
      checkUserInteracting()
    ) {
      return;
    }

    // 3. Autonomous Smart Screen Glance (replaces manual Ctrl+Shift+V!)
    if (
      cfg.autoProactiveVision &&
      pendingProactiveVisionAt > 0 &&
      nowMs >= pendingProactiveVisionAt &&
      (ctx.idleSeconds || 0) < 120 &&
      nowMs - lastProactiveVisionAt >= AUTO_VISION_COOLDOWN_MS
    ) {
      const targetApp = pendingProactiveVisionApp || {
        appName: ctx.appName,
        windowTitle: ctx.windowTitle,
        category: ctx.category,
      };
      pendingProactiveVisionAt = 0;
      pendingProactiveVisionApp = null;
      lastProactiveVisionAt = nowMs;
      emitWorldEvent('proactive_vision_due', {
        appName: targetApp.appName || ctx.appName,
        windowTitle: targetApp.windowTitle || ctx.windowTitle,
        category: targetApp.category || ctx.category,
        autonomous: true,
      });
    }

    // 4. Autonomous Affectionate Cursor Approach (respects calmness rhythm & 5-min user placement lock!)
    const approachProfile = getCalmnessProfile(cfg);
    if (
      cfg.autoApproachCursor &&
      cursor &&
      Number.isFinite(cursor.x) &&
      Number.isFinite(cursor.y) &&
      !moveTarget &&
      nowMs >= userPlacementLockUntil &&
      (state === 'grounded' || state === 'floating') &&
      userFlowState !== 'typing_flow' &&
      (ctx.idleSeconds || 0) < 90 &&
      nowMs >= nextApproachCursorAt &&
      nowMs - lastApproachCursorAt >= Math.max(AUTO_APPROACH_COOLDOWN_MS, approachProfile.approachCursorCooldownMs)
    ) {
      const edgeDx = Math.max(0, posX - cursor.x, cursor.x - (posX + petWidth));
      const edgeDy = Math.max(0, posY - cursor.y, cursor.y - (posY + petHeight));
      const edgeDistToCursor = Math.hypot(edgeDx, edgeDy);
      if (edgeDistToCursor > 220) {
        nextApproachCursorAt = nowMs + approachProfile.approachCursorCooldownMs + Math.random() * 45 * 1000;
        startApproachCursor({ cursorOverride: cursor, autonomous: true });
        return;
      }
      nextApproachCursorAt = nowMs + (35 + Math.random() * 20) * 1000;
    }

    // 5. Autonomous Rich Daily Life & Mini-Games (checked every ~12s)
    if (nowMs - lastDailyLifeCheckMs < 12000 && !opts.forceDailyCheck) {
      return;
    }
    lastDailyLifeCheckMs = nowMs;

    const hour = nowDate.getHours();
    const minute = nowDate.getMinutes();
    const timeVal = hour + minute / 60;
    const idleSec = ctx.idleSeconds || 0;
    const focusMins = ctx.continuousFocusMinutes || 0;

    // 5a. 35+ min intense coding/writing stretch & Pomodoro suggestion
    if (
      focusMins >= 35 &&
      idleSec < 60 &&
      !(focusTimer && focusTimer.active) &&
      (ctx.category === 'coding' || ctx.category === 'writing') &&
      nowMs - lastStretchSuggestAt >= AUTO_STRETCH_COOLDOWN_MS
    ) {
      lastStretchSuggestAt = nowMs;
      emitWorldEvent('stretch_suggest', {
        appName: ctx.appName || undefined,
        continuousFocusMinutes: focusMins,
        autonomous: true,
      });
      return;
    }

    // 5b. Autonomous Evening Auto-Diary trigger (20:00-23:55, once per calendar day)
    const todayStr = getLocalDateStr(nowDate);
    if (
      hour >= 20 &&
      hour <= 23 &&
      lastAutoDiaryDate !== todayStr &&
      nowMs - serviceBootMs >= 3 * 60 * 1000
    ) {
      lastAutoDiaryDate = todayStr;
      emitWorldEvent('evening_diary_due', {
        date: todayStr,
        autonomous: true,
      });
      return;
    }

    // 5c. Autonomous Afternoon Tea Break (14:30-17:30)
    if (
      timeVal >= 14.5 &&
      timeVal <= 17.5 &&
      idleSec < 120 &&
      userFlowState !== 'typing_flow' &&
      !moveTarget &&
      (state === 'grounded' || state === 'floating') &&
      nowMs - lastTeaBreakAt >= AUTO_TEA_COOLDOWN_MS
    ) {
      lastTeaBreakAt = nowMs;
      startActivityPose('tea_snack', 'tea_break', {
        dwellSec: 36,
        extra: { autonomous: true },
      });
      return;
    }

    // 5d. Autonomous Coding/Study Notebook Companion (study_read when IDE/writing active >= 6 min)
    if (
      (ctx.category === 'coding' || ctx.category === 'writing') &&
      focusMins >= 6 &&
      idleSec < 45 &&
      !moveTarget &&
      (state === 'grounded' || state === 'floating') &&
      nowMs - lastStudyCompanionAt >= AUTO_STUDY_COOLDOWN_MS
    ) {
      lastStudyCompanionAt = nowMs;
      startActivityPose('study_read', 'study_companion', {
        dwellSec: 45,
        extra: { appName: ctx.appName || undefined, autonomous: true },
      });
      return;
    }

    // 5e. Autonomous Playful Mini-Game Invite (RPS / Starlight Fortune)
    if (
      cfg.autoMiniGames &&
      idleSec < 90 &&
      userFlowState !== 'typing_flow' &&
      !(focusTimer && focusTimer.active) &&
      nowMs - serviceBootMs >= 3 * 60 * 1000 &&
      nowMs - lastMiniGameInviteAt >= AUTO_MINIGAME_COOLDOWN_MS
    ) {
      lastMiniGameInviteAt = nowMs;
      const game = nextMiniGameKind;
      nextMiniGameKind = nextMiniGameKind === 'fortune' ? 'rps' : 'fortune';
      emitWorldEvent('minigame_invite', {
        game,
        autonomous: true,
      });
    }
  }

  // -------------------------------------------------------------------------
  // Autonomous Contextual Outfit Engine (Wave 6)
  // -------------------------------------------------------------------------

  function isLateNightOutfitWindow(date = new Date()) {
    const mins = date.getHours() * 60 + date.getMinutes();
    // 22:30 (1350) .. 23:59 OR 00:00 .. 05:30 (330)
    return mins >= 22 * 60 + 30 || mins < 5 * 60 + 30;
  }

  function suggestContextualOutfit(ctxOverride = null, meta = {}) {
    const ctx = ctxOverride || getScreenCtx();
    const nowDate = meta.now instanceof Date ? meta.now : new Date();
    const trigger = typeof meta.trigger === 'string' ? meta.trigger : null;
    const vitals =
      meta.vitals ||
      (resolvedMemoryService && typeof resolvedMemoryService.getVitals === 'function'
        ? resolvedMemoryService.getVitals()
        : null);
    const mood = vitals && Number.isFinite(Number(vitals.mood)) ? Number(vitals.mood) : 80;
    const energy = vitals && Number.isFinite(Number(vitals.energy)) ? Number(vitals.energy) : 90;

    // 1. Late night 22:30-05:30 / sleepy / before sleep_curl -> astral_pajamas
    if (
      trigger === 'sleep_nap' ||
      state === 'sleeping_corner' ||
      pose === 'sleep_curl' ||
      isLateNightOutfitWindow(nowDate) ||
      energy < 28
    ) {
      return {
        outfitId: 'astral_pajamas',
        reason:
          trigger === 'sleep_nap' || pose === 'sleep_curl'
            ? 'sleep_nap'
            : energy < 28
              ? 'low_energy_rest'
              : 'late_night_sleepy',
      };
    }

    // 2. Treats / affection level-up / high mood > 88 -> celestial_maid
    if (trigger === 'treat' || trigger === 'affection_level_up' || mood > 88) {
      return {
        outfitId: 'celestial_maid',
        reason: trigger || 'high_mood_pamper',
      };
    }

    // 3. Study / docs / browser research / Focus Pomodoro -> prism_sailor
    const titleHaystack = `${ctx.appName || ''} ${ctx.windowTitle || ''}`;
    const isStudyBrowser = ctx.category === 'browser' && STUDY_DOCS_TITLE_RE.test(titleHaystack);
    if (
      trigger === 'focus_started' ||
      Boolean(focusTimer && focusTimer.active) ||
      ctx.category === 'writing' ||
      isStudyBrowser
    ) {
      return {
        outfitId: 'prism_sailor',
        reason:
          trigger === 'focus_started' || Boolean(focusTimer && focusTimer.active)
            ? 'focus_pomodoro'
            : 'study_docs',
      };
    }

    // 4. Coding / IDE / terminal -> starlight_hoodie
    if (ctx.category === 'coding') {
      return {
        outfitId: 'starlight_hoodie',
        reason: 'coding_ide',
      };
    }

    // 5. Music vibing / low battery / relaxed home barefoot lounge / dusk cozy care
    const hour = nowDate.getHours();
    const effectivePhase = computeCircadianPhase(nowDate);
    const isDusk = (hour >= 18 && hour < 21) || effectivePhase === 'evening';
    const isAfternoon = hour >= 13 && hour < 18;
    const isRelaxedLounge =
      ctx.category === 'video' ||
      ctx.category === 'chat' ||
      ctx.category === 'system' ||
      userFlowState === 'relaxed';
    const isLowBat =
      trigger === 'low_battery' ||
      (hasBattery && !onAcPower && batteryPercent !== null && batteryPercent < 25);
    if (
      trigger === 'music_started' ||
      isMusicVibing ||
      Boolean(ctx.isMusicApp) ||
      isLowBat
    ) {
      return {
        outfitId: 'nebula_winter',
        reason:
          trigger === 'music_started' || isMusicVibing || ctx.isMusicApp
            ? 'music_vibe'
            : 'low_battery_cozy',
      };
    }
    if (isDusk && isRelaxedLounge) {
      return {
        outfitId: 'cozy_knit_barefoot',
        reason: 'cozy_home_lounge',
      };
    }
    if (isDusk) {
      return {
        outfitId: 'nebula_winter',
        reason: 'dusk_cozy',
      };
    }
    if (isAfternoon && (ctx.category === 'video' || ctx.category === 'chat' || userFlowState === 'relaxed')) {
      return {
        outfitId: 'starlight_barefoot',
        reason: 'afternoon_barefoot_lounge',
      };
    }

    // 6. Default canonical stage / daytime refresh -> starlight_idol
    return {
      outfitId: 'starlight_idol',
      reason: trigger === 'spontaneous' ? 'spontaneous_refresh' : 'starlight_stage',
    };
  }

  function applyOutfitChange(
    rawOutfitId,
    { autonomous = false, reason = 'manual_pick', nowMs = Date.now() } = {}
  ) {
    const normalized = normalizeOutfitId(rawOutfitId, null);
    if (!normalized || !VALID_OUTFIT_IDS.has(normalized)) {
      return {
        ok: false,
        outfitId: activeOutfitId,
        error: `未知的服装 ID: ${rawOutfitId}`,
        snapshot: buildSnapshot(),
      };
    }

    const previousOutfitId = activeOutfitId;
    const changed = normalized !== previousOutfitId;
    activeOutfitId = normalized;
    lastOutfitChangeAt = new Date(nowMs).toISOString();

    if (autonomous) {
      lastAutonomousOutfitAt = nowMs;
    } else {
      manualOutfitPinUntil = nowMs + MANUAL_OUTFIT_PIN_GRACE_MS;
    }

    // Persist activeOutfitId into configStore without re-triggering loop
    if (configStore && typeof configStore.updateConfig === 'function') {
      try {
        const curCfg = configStore.getConfig();
        if (normalizeOutfitId(curCfg.activeOutfitId, 'starlight_idol') !== normalized) {
          syncingOutfitToConfig = true;
          configStore.updateConfig({ activeOutfitId: normalized });
        }
      } catch {
        // ignore persistence error
      } finally {
        syncingOutfitToConfig = false;
      }
    }

    // Lightly log favorite outfit swaps into Shared Memory
    if (
      changed &&
      resolvedMemoryService &&
      typeof resolvedMemoryService.recordWorldMoment === 'function'
    ) {
      try {
        resolvedMemoryService.recordWorldMoment({
          eventType: 'outfit_changed',
          label: autonomous ? '自主按场景换装' : '换装穿搭',
          note: `换上了「${OUTFIT_LABELS_ZH[normalized] || normalized}」(${reason})`,
        });
      } catch {
        // ignore memory log errors
      }
    }

    if (changed || !autonomous) {
      emitWorldEvent('outfit_changed', {
        outfitId: normalized,
        previousOutfitId,
        outfitLabelZh: OUTFIT_LABELS_ZH[normalized] || normalized,
        reason,
        autonomous: Boolean(autonomous),
      });
    }
    emitState(true);

    return {
      ok: true,
      changed,
      outfitId: normalized,
      previousOutfitId,
      outfitLabelZh: OUTFIT_LABELS_ZH[normalized] || normalized,
      reason,
      autonomous: Boolean(autonomous),
      snapshot: buildSnapshot(),
    };
  }

  function evaluateAutonomousOutfitNow(nowMs = Date.now(), trigger = null, meta = {}) {
    const cfg = getCfg();
    if (!cfg.autoOutfitEnabled || cfg.doNotDisturb || cfg.privacyBlindfold) {
      return { ok: false, skipped: true, reason: 'disabled_or_dnd', outfitId: activeOutfitId };
    }
    const ctx = meta.ctx || getScreenCtx();
    if (ctx.isFullscreen || ctx.isPrivateApp || isFullscreenDodging || checkUserInteracting()) {
      return { ok: false, skipped: true, reason: 'private_or_busy', outfitId: activeOutfitId };
    }

    const force = Boolean(meta.force);
    if (!force) {
      if (nowMs < manualOutfitPinUntil) {
        return { ok: false, skipped: true, reason: 'manual_pin_grace', outfitId: activeOutfitId };
      }
      if (nowMs - outfitBootMs < AUTO_OUTFIT_BOOT_ELIGIBLE_MS) {
        return { ok: false, skipped: true, reason: 'boot_grace', outfitId: activeOutfitId };
      }
      if (lastAutonomousOutfitAt > 0 && nowMs - lastAutonomousOutfitAt < AUTO_OUTFIT_GLOBAL_COOLDOWN_MS) {
        return { ok: false, skipped: true, reason: 'global_cooldown', outfitId: activeOutfitId };
      }
    }

    const suggestion = suggestContextualOutfit(ctx, {
      trigger: trigger || meta.trigger || null,
      now: meta.now instanceof Date ? meta.now : new Date(nowMs),
      vitals: meta.vitals || null,
    });
    if (!suggestion || !suggestion.outfitId) {
      return { ok: false, skipped: true, reason: 'no_suggestion', outfitId: activeOutfitId };
    }

    let targetId = suggestion.outfitId;
    let targetReason = suggestion.reason || trigger || 'contextual';

    // When user explicitly asks Gemini-chan to pick a fresh outfit (force + spontaneous),
    // rotate to a fresh fitting outfit if she's already wearing the top pick!
    if (targetId === activeOutfitId) {
      if (force && trigger === 'spontaneous') {
        const pool = OUTFIT_IDS.filter((id) => id !== activeOutfitId);
        targetId = pool[Math.floor(Math.random() * pool.length)] || 'starlight_idol';
        targetReason = 'spontaneous_refresh';
      } else {
        return { ok: false, skipped: true, reason: 'already_wearing', outfitId: activeOutfitId };
      }
    }

    return applyOutfitChange(targetId, {
      autonomous: true,
      reason: targetReason,
      nowMs,
    });
  }

  function stepContextReconciliation(dt, nowMs, cfg) {
    const ctx = getScreenCtx();

    // 1. Fullscreen auto-dodge priority
    if (cfg.worldAutoDodgeFullscreen && ctx.isFullscreen) {
      if (state !== 'dodging') {
        startFullscreenDodge();
      }
      return;
    }
    if (state === 'dodging' && (!ctx.isFullscreen || !cfg.worldAutoDodgeFullscreen)) {
      exitFullscreenDodge();
      return;
    }

    // 2. Music vibe detection (never interrupt a user-triggered held pose like tea_snack / wave_cheer!)
    if (cfg.worldMusicVibeEnabled && ctx.isMusicApp && !ctx.isPrivateApp) {
      musicLastSeenAt = nowMs;
      const nextHint = ctx.mediaHint || ctx.appName || 'Music';
      const musicChanged = nextHint !== musicHint;
      musicHint = nextHint;

      if (!isPoseHeld(nowMs) && (state === 'grounded' || state === 'strolling' || state === 'sleeping_corner')) {
        transitionState('music_vibing');
        isMusicVibing = true;
      }

      if (state === 'music_vibing') {
        isMusicVibing = true;
        walkPhase = (walkPhase + dt * 6.07) % (Math.PI * 200); // ~116 BPM groove clock
      }

      const eventKey = `${ctx.appName}|${nextHint}`;
      const cooldown =
        eventKey === lastMusicEventKey ? MUSIC_SAME_TRACK_COOLDOWN_MS : MUSIC_CHANGE_COOLDOWN_MS;
      if (nowMs - lastMusicEventAt >= cooldown && (musicChanged || nowMs - lastMusicEventAt >= MUSIC_SAME_TRACK_COOLDOWN_MS)) {
        lastMusicEventKey = eventKey;
        lastMusicEventAt = nowMs;
        emitWorldEvent('music_started', {
          appName: ctx.appName || undefined,
          mediaHint: nextHint,
        });
        evaluateAutonomousOutfitNow(nowMs, 'music_started');
      }
    } else if (state === 'music_vibing') {
      if (!cfg.worldMusicVibeEnabled || nowMs - musicLastSeenAt >= MUSIC_GRACE_MS) {
        musicHint = '';
        transitionState('grounded');
        scheduleNextAutonomous(24, 48);
      } else {
        walkPhase = (walkPhase + dt * 6.07) % (Math.PI * 200);
      }
    } else if (!ctx.isMusicApp && musicHint && nowMs - musicLastSeenAt >= MUSIC_GRACE_MS) {
      musicHint = '';
    }

    // 3. Autonomous dwell & state progression (respects activityCalmness & 5-min userPlacementLockUntil!)
    const calmProfile = getCalmnessProfile(cfg);

    // Titlebar strolling while settled on a wide floating window's top edge (disabled in 'calm', >=75s in 'normal'!)
    if (
      calmProfile.titlebarStrollEnabled &&
      state === 'perching' &&
      perchTarget &&
      perchTarget.settled &&
      perchTarget.onTopEdge &&
      !perchTarget.isMaximized &&
      !perchTarget.rideTarget &&
      !moveTarget &&
      cfg.worldRoamEnabled &&
      nowMs >= userPlacementLockUntil &&
      nextTitlebarStrollAt > 0 &&
      nowMs >= nextTitlebarStrollAt
    ) {
      nextTitlebarStrollAt = scheduleTitlebarStroll(cfg);
      if (startTitlebarStroll({ manual: false })) {
        return;
      }
    }

    if (
      (state === 'perching' || state === 'watching_top') &&
      (!perchTarget || perchTarget.settled) &&
      stateDwellUntil > 0 &&
      nowMs >= stateDwellUntil &&
      nowMs >= userPlacementLockUntil
    ) {
      // Hop calmly to another window or return home after peaceful 2-4 min dwell
      if (cfg.worldPerchEnabled && Math.random() < 0.55 && startWindowHop({ manual: false })) {
        return;
      }
      startHomeCorner({ sleep: false });
      return;
    }

    if (
      state === 'edge_peeking' &&
      peekSettled &&
      !peekSpotted &&
      stateDwellUntil > 0 &&
      nowMs >= stateDwellUntil &&
      nowMs >= userPlacementLockUntil
    ) {
      if (cfg.worldPerchEnabled && Math.random() < 0.55 && startWindowHop({ manual: false })) {
        return;
      }
      startHomeCorner({ sleep: false });
      return;
    }

    if (state === 'floating' && !moveTarget) {
      // Gentle dreamy floating dwell rhythm (zero OS setBounds spam while hovering!)
      walkPhase = (walkPhase + dt * 2.2) % (Math.PI * 200);
      if (stateDwellUntil > 0 && nowMs >= stateDwellUntil && !isPoseHeld(nowMs) && pose !== 'float_hover') {
        pose = 'float_hover';
        stateDwellUntil = 0;
        poseHoldUntil = 0;
        emitState(true);
      }
    }

    if ((state === 'grounded' || state === 'floating') && !moveTarget) {
      // Never overwrite an actively held user pose (tea_snack / wave_cheer / study_read / stretch_cat) before hold ends!
      if (isPoseHeld(nowMs)) {
        return;
      }

      // Relax temporary activity poses back to calm default after dwell
      if (
        stateDwellUntil > 0 &&
        nowMs >= stateDwellUntil &&
        (pose === 'wave_cheer' ||
          pose === 'tea_snack' ||
          pose === 'study_read' ||
          pose === 'stretch_cat' ||
          pose === 'ceiling_swing' ||
          pose === 'goofy_tease')
      ) {
        pose = state === 'floating' ? 'float_hover' : 'standing';
        stateDwellUntil = 0;
        poseHoldUntil = 0;
        emitState(true);
      }

      // Strictly respect manual user placement lock (5 full minutes in 'calm' mode!)
      if (nowMs < userPlacementLockUntil) {
        return;
      }

      // Deep night or AFK -> curl up quietly in the cozy corner
      if (circadianPhase === 'deep_night' || (ctx.idleSeconds || 0) >= 300) {
        if (nowMs >= nextAutonomousAt) {
          startSleepNap();
        }
        return;
      }

      // Privacy-safe Typing Flow Resonance: during deep coding/writing flow or active Pomodoro,
      // stay peacefully settled at a non-obstructive corner or window-top instead of walking across the screen!
      const isDeepWorkApp = ctx.category === 'coding' || ctx.category === 'writing';
      if ((userFlowState === 'typing_flow' || Boolean(focusTimer && focusTimer.active)) && isDeepWorkApp) {
        if (nowMs >= nextAutonomousAt) {
          scheduleNextAutonomous(Math.max(80, calmProfile.roamMinSec), Math.max(140, calmProfile.roamMaxSec));
          const wa = getCurrentWorkArea();
          const distFromLeft = Math.abs(posX - (wa.x + 24));
          const distFromRight = Math.abs(wa.x + wa.width - petWidth - 24 - posX);
          const inMiddleOfScreen = distFromLeft > 140 && distFromRight > 140;
          if (inMiddleOfScreen) {
            if (cfg.worldPerchEnabled && startPerch({ manual: false })) return;
            startHomeCorner({ sleep: false });
          }
        }
        return;
      }

      if (!cfg.worldRoamEnabled && !cfg.worldPerchEnabled && !cfg.worldEdgePeekEnabled) {
        return;
      }

      if (nowMs >= nextAutonomousAt) {
        // Wave 10: Calm companion cadence (default 95-170s), weighted 78% toward real window interactions!
        scheduleNextAutonomous();
        const visibleWins = resolveVisibleWindowCandidates(null);
        const roll = Math.random();

        if (visibleWins.length > 0 && (cfg.worldPerchEnabled || cfg.worldEdgePeekEnabled)) {
          if (cfg.worldPerchEnabled && visibleWins.length >= 2 && roll < 0.18) {
            if (startWindowHop({ manual: false })) return;
          }
          if (cfg.worldPerchEnabled && roll < 0.36) {
            if (startPerch({ manual: false })) return;
          }
          if (cfg.worldPerchEnabled && roll < 0.48) {
            if (startBottomLoliSit({ manual: false })) return;
          }
          if (cfg.worldEdgePeekEnabled && roll < 0.6) {
            if (startPerch({ manual: false, preferPose: 'peek_side' })) return;
          }
          if (cfg.worldPerchEnabled && roll < 0.7) {
            if (startPerch({ manual: false, preferPose: 'peek_top' })) return;
          }
          if (isFreeFlightActive(cfg) && roll < 0.78) {
            if (startCeilingSwing({ manual: false })) return;
          }
          if (roll < 0.84 && ctx.appName && ctx.appName !== 'Desktop') {
            if (startSneakNap({ manual: false })) return;
          }
          if (roll < 0.9) {
            if (startTaskbarDaydream({ manual: false })) return;
          }
        } else if (roll < 0.26) {
          if (startBottomLoliSit({ manual: false })) return;
        } else if (isFreeFlightActive(cfg) && roll < 0.46) {
          if (startCeilingSwing({ manual: false })) return;
        } else if (roll < 0.6) {
          if (startTaskbarDaydream({ manual: false })) return;
        }

        if (cfg.worldRoamEnabled) {
          if (isFreeFlightActive(cfg)) {
            startFlyAnywhere();
          } else {
            startStroll(undefined, { focusBounds: ctx.windowBounds || null });
          }
          return;
        }
        if (cfg.worldPerchEnabled && startPerch({ manual: false })) return;
        if (cfg.worldEdgePeekEnabled) startEdgePeek();
      }
    } else if (state === 'sleeping_corner' && !moveTarget) {
      // Wake up gently if daytime and user becomes active (strictly respect sneak-nap & manual nap dwell!)
      const dwellActive = stateDwellUntil > 0 && nowMs < stateDwellUntil;
      if (isSneakNapping && stateDwellUntil > 0 && nowMs >= stateDwellUntil) {
        isSneakNapping = false;
        transitionState('grounded');
        scheduleNextAutonomous();
      } else if (
        !isSneakNapping &&
        !dwellActive &&
        circadianPhase !== 'deep_night' &&
        (ctx.idleSeconds || 0) < 30 &&
        !perchTarget
      ) {
        transitionState('grounded');
        scheduleNextAutonomous();
      }
    }
  }

  function updateUserFlowState(dt, ctx) {
    const idleSec = Math.max(0, Number(ctx && ctx.idleSeconds) || 0);
    const category = (ctx && ctx.category) || 'system';
    const focusMins = Math.max(0, Number(ctx && ctx.continuousFocusMinutes) || 0);
    const isDeepWorkApp = category === 'coding' || category === 'writing';

    if (idleSec <= 2 && isDeepWorkApp) {
      activeFlowStreakSec = Math.min(3600, activeFlowStreakSec + dt);
    } else if (idleSec <= 6 && isDeepWorkApp) {
      activeFlowStreakSec = Math.max(0, activeFlowStreakSec - dt * 0.25);
    } else if (idleSec >= 20 || !isDeepWorkApp) {
      activeFlowStreakSec = Math.max(0, activeFlowStreakSec - dt * 2.5);
    }

    let nextFlow = 'active';
    if (idleSec >= 300) {
      nextFlow = 'afk';
    } else if (idleSec >= 35) {
      nextFlow = 'relaxed';
    } else if (
      (isDeepWorkApp && idleSec <= 3 && (activeFlowStreakSec >= 20 || focusMins >= 2)) ||
      (Boolean(focusTimer && focusTimer.active) && idleSec <= 5)
    ) {
      nextFlow = 'typing_flow';
    } else {
      nextFlow = 'active';
    }

    if (nextFlow !== userFlowState) {
      userFlowState = nextFlow;
      emitState(true);
    }
  }

  function stepFocusTimer(dt) {
    if (!focusTimer || !focusTimer.active) return;
    focusRemainingFloat = Math.max(0, focusRemainingFloat - dt);
    const nextRemaining = Math.max(0, Math.ceil(focusRemainingFloat));
    const secChanged = nextRemaining !== focusTimer.remainingSec;
    focusTimer.remainingSec = nextRemaining;

    if (
      focusTimer.totalSec >= 10 &&
      !focusMidpointEmitted &&
      focusRemainingFloat <= focusTimer.totalSec * 0.5 &&
      focusRemainingFloat > 0
    ) {
      focusMidpointEmitted = true;
      const mins = Math.max(1, Math.round(focusTimer.totalSec / 60));
      emitWorldEvent('focus_midpoint', {
        label: focusTimer.label,
        totalSec: focusTimer.totalSec,
        remainingSec: nextRemaining,
        minutes: mins,
        focusTimer: getFocusState(),
        focusLabel: focusTimer.label,
        focusTotalSec: focusTimer.totalSec,
        focusRemainingSec: nextRemaining,
        focusMinutes: mins,
      });
    }

    if (focusRemainingFloat <= 0) {
      stopFocusTimer(true);
      return;
    }

    if (secChanged) {
      emitState(true);
    }
  }

  function startFocusTimer(minutes = 25, label = '专注冲刺') {
    const mins = clamp(Number(minutes) || 25, 0.05, 180);
    const totalSec = Math.max(3, Math.round(mins * 60));
    const cleanLabel =
      typeof label === 'string' && label.trim() ? label.trim().slice(0, 60) : '专注冲刺';

    focusRemainingFloat = totalSec;
    focusMidpointEmitted = false;
    focusTimer = {
      active: true,
      label: cleanLabel,
      totalSec,
      remainingSec: totalSec,
      startedAt: new Date().toISOString(),
    };

    const minsRounded = Math.max(1, Math.round(totalSec / 60));
    emitWorldEvent('focus_started', {
      label: cleanLabel,
      totalSec,
      remainingSec: totalSec,
      minutes: minsRounded,
      focusTimer: getFocusState(),
      focusLabel: cleanLabel,
      focusTotalSec: totalSec,
      focusRemainingSec: totalSec,
      focusMinutes: minsRounded,
    });
    evaluateAutonomousOutfitNow(Date.now(), 'focus_started');
    emitState(true);
    return {
      ok: true,
      focusTimer: getFocusState(),
      snapshot: buildSnapshot(),
    };
  }

  function stopFocusTimer(completed = false) {
    if (!focusTimer) {
      return {
        ok: false,
        completed: false,
        focusTimer: null,
        snapshot: buildSnapshot(),
      };
    }
    const prev = { ...focusTimer };
    const elapsedSec = Math.max(0, prev.totalSec - prev.remainingSec);
    focusTimer = null;
    focusRemainingFloat = 0;
    focusMidpointEmitted = false;

    if (completed) {
      const minsRounded = Math.max(1, Math.round(prev.totalSec / 60));
      emitWorldEvent('focus_completed', {
        label: prev.label,
        totalSec: prev.totalSec,
        remainingSec: 0,
        elapsedSec,
        minutes: minsRounded,
        focusTimer: { ...prev, active: false, remainingSec: 0 },
        focusLabel: prev.label,
        focusTotalSec: prev.totalSec,
        focusRemainingSec: 0,
        focusElapsedSec: elapsedSec,
        focusMinutes: minsRounded,
      });
    }
    emitState(true);
    return {
      ok: true,
      completed: Boolean(completed),
      focusTimer: null,
      snapshot: buildSnapshot(),
    };
  }

  function addReminder({
    text,
    triggerAtIso = null,
    triggerAt = null,
    minutesFromNow = null,
    secondsFromNow = null,
  } = {}) {
    const cleanText = typeof text === 'string' ? text.trim().slice(0, 160) : '';
    if (!cleanText) {
      return {
        ok: false,
        error: '提醒内容不能为空哦~',
        reminder: null,
        reminders: listReminders(),
        snapshot: buildSnapshot(),
      };
    }

    let triggerMs = NaN;
    const rawIso = triggerAtIso || triggerAt;
    if (typeof rawIso === 'string' && rawIso.trim()) {
      triggerMs = Date.parse(rawIso.trim());
    } else if (secondsFromNow !== null && secondsFromNow !== undefined && Number.isFinite(Number(secondsFromNow))) {
      const sec = Math.max(1, Number(secondsFromNow));
      triggerMs = Date.now() + sec * 1000;
    } else if (minutesFromNow !== null && minutesFromNow !== undefined && Number.isFinite(Number(minutesFromNow))) {
      const mins = Math.max(0.05, Number(minutesFromNow));
      triggerMs = Date.now() + mins * 60 * 1000;
    } else {
      triggerMs = Date.now() + 10 * 60 * 1000;
    }

    if (!Number.isFinite(triggerMs)) {
      return {
        ok: false,
        error: '没太看懂这个提醒时间呢，请换个时间试试~',
        reminder: null,
        reminders: listReminders(),
        snapshot: buildSnapshot(),
      };
    }

    const item = {
      id: generateId('rem'),
      text: cleanText,
      createdAt: new Date().toISOString(),
      triggerAt: new Date(triggerMs).toISOString(),
      completed: false,
    };

    remindersStore.push(item);
    persistRemindersToDisk();
    emitState(true);

    return {
      ok: true,
      reminder: {
        id: item.id,
        text: item.text,
        createdAt: item.createdAt,
        triggerAt: item.triggerAt,
      },
      reminders: listReminders(),
      snapshot: buildSnapshot(),
    };
  }

  function deleteReminder(id) {
    const targetId = typeof id === 'string' ? id.trim() : '';
    const before = remindersStore.length;
    remindersStore = remindersStore.filter((r) => r.id !== targetId);
    const removed = remindersStore.length !== before;
    if (removed) {
      persistRemindersToDisk();
      emitState(true);
    }
    return {
      ok: removed,
      id: targetId,
      reminders: listReminders(),
      snapshot: buildSnapshot(),
    };
  }

  function checkDueRemindersNow(nowMs = Date.now()) {
    const due = [];
    for (const item of remindersStore) {
      if (item.completed) continue;
      const triggerMs = Date.parse(item.triggerAt);
      if (Number.isFinite(triggerMs) && triggerMs <= nowMs) {
        item.completed = true;
        item.completedAt = new Date(nowMs).toISOString();
        due.push({
          id: item.id,
          text: item.text,
          createdAt: item.createdAt,
          triggerAt: item.triggerAt,
        });
      }
    }

    if (due.length > 0) {
      persistRemindersToDisk();
      for (const rem of due) {
        emitWorldEvent('reminder_due', {
          reminder: rem,
          reminderText: rem.text,
        });
      }
      emitState(true);
    }
    return due;
  }

  function tickOnce(dtOverrideSec = null) {
    const nowMs = Date.now();
    const dt =
      dtOverrideSec !== null
        ? clamp(dtOverrideSec, 0.005, 0.06)
        : clamp((nowMs - lastTickMs) / 1000, 0.005, 0.06);
    lastTickMs = nowMs;

    // Always advance Pomodoro timer, privacy-safe flow state, app-switch watcher, autonomous outfits, agency, and imminent reminders
    const curCtx = getScreenCtx();
    const curCfg = getCfg();
    stepFocusTimer(dt);
    updateUserFlowState(dt, curCtx);
    stepAppSwitchWatcher(nowMs, curCtx, curCfg);
    stepAutonomousAgency(dt, nowMs, curCfg);
    if (nowMs - lastOutfitCheckMs >= AUTO_OUTFIT_CHECK_INTERVAL_MS) {
      lastOutfitCheckMs = nowMs;
      evaluateAutonomousOutfitNow(nowMs, 'periodic');
    }
    if (nowMs - lastReminderQuickCheckMs >= 1000) {
      lastReminderQuickCheckMs = nowMs;
      const hasImminent = remindersStore.some(
        (r) => !r.completed && (Date.parse(r.triggerAt) || Infinity) <= nowMs + 1000
      );
      if (hasImminent) {
        checkDueRemindersNow(nowMs);
      }
    }

    if (checkUserInteracting()) {
      syncBoundsFromHost();
      return buildSnapshot();
    }

    const cfg = getCfg();

    if (state === 'falling') {
      stepFallingPhysics(dt);
    } else if (moveTarget) {
      const wasTitlebarStroll = Boolean(moveTarget.isTitlebarStroll);
      stepMoveTarget(dt);
      if (wasTitlebarStroll) {
        probePerchedFloor(nowMs);
        stepPerchedRide(dt);
      }
    } else {
      const ridingWindow = Boolean(isWindowAnchoredState(state) && perchTarget && perchTarget.rideTarget);
      if (!ridingWindow) {
        syncBoundsFromHost();
        if (Math.abs(flightVelX) > 2 || Math.abs(flightVelY) > 2) {
          const decay = Math.exp(-10 * dt);
          flightVelX = Math.abs(flightVelX * decay) < 3 ? 0 : flightVelX * decay;
          flightVelY = Math.abs(flightVelY * decay) < 3 ? 0 : flightVelY * decay;
        }
      }
      probePerchedFloor(nowMs);
      stepPerchedRide(dt);
      stepContextReconciliation(dt, nowMs, cfg);
      stepCursorReactions(dt, nowMs, cfg);
    }

    emitState(false);
    return buildSnapshot();
  }

  // -------------------------------------------------------------------------
  // OS World Senses (Circadian, Battery, CPU/RAM, Clipboard)
  // -------------------------------------------------------------------------

  function checkCircadianNow(date = new Date()) {
    const nextPhase = computeCircadianPhase(date);
    if (nextPhase !== circadianPhase) {
      const previousPhase = circadianPhase;
      circadianPhase = nextPhase;
      const cfg = getCfg();
      if (cfg.worldSystemEmpathyEnabled && !cfg.doNotDisturb) {
        emitWorldEvent('circadian_shift', {
          previousPhase,
          circadianPhase: nextPhase,
          circadianLabelZh: getCircadianLabelZh(nextPhase),
        });
      }
      evaluateAutonomousOutfitNow(date.getTime(), 'circadian_shift', { now: date });
      emitState(true);
    }
    return circadianPhase;
  }

  function sampleSystemLoadNow() {
    const nextTotals = readCpuTotals();
    const totalDiff = nextTotals.total - prevCpuTotals.total;
    const idleDiff = nextTotals.idle - prevCpuTotals.idle;
    prevCpuTotals = nextTotals;

    if (totalDiff > 0) {
      cpuPercent = clamp(Math.round(((totalDiff - idleDiff) / totalDiff) * 100), 0, 100);
    }
    const totalMem = Math.max(1, os.totalmem());
    ramPercent = clamp(Math.round(((totalMem - os.freemem()) / totalMem) * 100), 0, 100);

    const cfg = getCfg();
    const highCpu = cpuPercent > HIGH_CPU_THRESHOLD;
    const highRam = ramPercent > HIGH_RAM_THRESHOLD;

    if (highCpu || highRam) {
      consecutiveHighLoad += 1;
      const extremeSpike = cpuPercent > 92 || ramPercent > 93;
      const nowMs = Date.now();
      if (
        cfg.worldSystemEmpathyEnabled &&
        !cfg.doNotDisturb &&
        (consecutiveHighLoad >= 2 || extremeSpike) &&
        nowMs - lastHighLoadAt >= HIGH_LOAD_COOLDOWN_MS
      ) {
        lastHighLoadAt = nowMs;
        emitWorldEvent('high_load', {
          cpuPercent,
          ramPercent,
          loadReason: highCpu && highRam ? 'both' : highCpu ? 'cpu' : 'ram',
        });
      }
    } else {
      consecutiveHighLoad = 0;
    }

    emitState(false);
    return { cpuPercent, ramPercent };
  }

  async function sampleBatteryNow() {
    const reader = typeof batteryReader === 'function' ? batteryReader : queryWindowsBatteryAsync;
    let result = null;
    try {
      result = await reader();
    } catch {
      result = null;
    }
    if (!result) return { hasBattery, batteryPercent, onAcPower };

    const prevOnAc = onAcPower;
    hasBattery = Boolean(result.hasBattery);
    batteryPercent = Number.isFinite(result.batteryPercent)
      ? clamp(Math.round(result.batteryPercent), 0, 100)
      : null;
    if (typeof result.onAcPower === 'boolean') {
      onAcPower = result.onAcPower;
    }

    if (onAcPower || (batteryPercent !== null && batteryPercent >= 30)) {
      lowBatteryAlerted = false;
    }

    const cfg = getCfg();
    const nowMs = Date.now();

    if (hasBattery && cfg.worldSystemEmpathyEnabled && !cfg.doNotDisturb) {
      if (prevOnAc !== onAcPower && nowMs - lastPowerEventAt >= POWER_EVENT_COOLDOWN_MS) {
        lastPowerEventAt = nowMs;
        emitWorldEvent(onAcPower ? 'power_ac' : 'power_battery', {
          batteryPercent,
          onAcPower,
        });
      }

      if (
        !onAcPower &&
        batteryPercent !== null &&
        batteryPercent < LOW_BATTERY_THRESHOLD &&
        !lowBatteryAlerted &&
        nowMs - lastLowBatteryAt >= LOW_BATTERY_COOLDOWN_MS
      ) {
        lowBatteryAlerted = true;
        lastLowBatteryAt = nowMs;
        emitWorldEvent('low_battery', {
          batteryPercent,
          onAcPower: false,
        });
        evaluateAutonomousOutfitNow(nowMs, 'low_battery');
      }
    }

    emitState(false);
    return { hasBattery, batteryPercent, onAcPower };
  }

  function handlePowerTransition(nextOnAc) {
    const prev = onAcPower;
    onAcPower = Boolean(nextOnAc);
    hasBattery = true;
    if (onAcPower) {
      lowBatteryAlerted = false;
    }
    const cfg = getCfg();
    const nowMs = Date.now();
    if (
      prev !== onAcPower &&
      cfg.worldSystemEmpathyEnabled &&
      !cfg.doNotDisturb &&
      nowMs - lastPowerEventAt >= POWER_EVENT_COOLDOWN_MS
    ) {
      lastPowerEventAt = nowMs;
      emitWorldEvent(onAcPower ? 'power_ac' : 'power_battery', {
        batteryPercent,
        onAcPower,
      });
    }
    emitState(true);
    void sampleBatteryNow();
  }

  function seedInitialClipboardHash() {
    try {
      const electron = getElectron();
      if (electron && electron.clipboard && typeof electron.clipboard.readText === 'function') {
        const text = electron.clipboard.readText();
        lastClipboardHash = text ? hashText(text) : '';
      }
    } catch {
      lastClipboardHash = '';
    }
  }

  function checkClipboardNow() {
    const cfg = getCfg();
    if (!cfg.worldClipboardWatchEnabled || cfg.privacyBlindfold || cfg.doNotDisturb) {
      return null;
    }
    const ctx = getScreenCtx();
    if (ctx.isPrivateApp || ctx.isFullscreen) {
      return null;
    }

    const electron = getElectron();
    if (!electron || !electron.clipboard || typeof electron.clipboard.readText !== 'function') {
      return null;
    }

    let rawText = '';
    try {
      rawText = electron.clipboard.readText() || '';
    } catch {
      return null;
    }

    if (!rawText) return null;
    const h = hashText(rawText);
    if (h === lastClipboardHash) return null;
    lastClipboardHash = h;

    const nowMs = Date.now();
    if (nowMs - lastClipboardOfferAt < CLIPBOARD_OFFER_COOLDOWN_MS) {
      return null;
    }

    const offer = sanitizeClipboardSnippet(rawText, ctx.appName || '');
    if (!offer) return null;

    lastClipboardOfferAt = nowMs;
    activeClipboardOffer = offer;
    emitWorldEvent('clipboard_offer', {
      appName: ctx.appName || undefined,
      offer: { ...offer },
    });
    emitState(true);
    return offer;
  }

  // -------------------------------------------------------------------------
  // Public Lifecycle & Control Methods
  // -------------------------------------------------------------------------

  function start() {
    if (running) return;
    running = true;
    lastTickMs = Date.now();
    serviceBootMs = lastTickMs;
    outfitBootMs = lastTickMs;
    lastOutfitCheckMs = lastTickMs;
    const bootProfile = getCalmnessProfile(getCfg());
    nextApproachCursorAt = lastTickMs + bootProfile.approachCursorCooldownMs + Math.random() * 30 * 1000;
    activeOutfitId = normalizeOutfitId(getCfg().activeOutfitId, 'starlight_idol');
    syncBoundsFromHost();
    seedInitialClipboardHash();
    // Wave 10: Calm companion first autonomous window interaction (35-55s in default 'calm' mode!)
    scheduleNextAutonomous(bootProfile.bootMinSec, bootProfile.bootMaxSec);

    const electron = getElectron();
    if (electron && electron.powerMonitor && typeof electron.powerMonitor.on === 'function') {
      try {
        if (typeof electron.powerMonitor.isOnBatteryPower === 'function') {
          onAcPower = !electron.powerMonitor.isOnBatteryPower();
        }
        onAcListener = () => handlePowerTransition(true);
        onBatteryListener = () => handlePowerTransition(false);
        electron.powerMonitor.on('on-ac', onAcListener);
        electron.powerMonitor.on('on-battery', onBatteryListener);
      } catch {
        // ignore if powerMonitor unavailable
      }
    }

    tickTimer = setInterval(() => {
      tickOnce();
    }, TICK_INTERVAL_MS);

    loadTimer = setInterval(() => {
      sampleSystemLoadNow();
    }, LOAD_SAMPLE_INTERVAL_MS);

    batteryBootTimer = setTimeout(() => {
      batteryBootTimer = null;
      if (running) void sampleBatteryNow();
    }, 3000);

    batteryTimer = setInterval(() => {
      void sampleBatteryNow();
    }, BATTERY_POLL_INTERVAL_MS);

    clipboardTimer = setInterval(() => {
      checkClipboardNow();
    }, CLIPBOARD_POLL_INTERVAL_MS);

    circadianTimer = setInterval(() => {
      checkCircadianNow();
    }, CIRCADIAN_POLL_INTERVAL_MS);

    reminderTimer = setInterval(() => {
      checkDueRemindersNow();
    }, REMINDER_POLL_INTERVAL_MS);

    emitState(true);
  }

  function stop() {
    running = false;
    if (tickTimer) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
    if (loadTimer) {
      clearInterval(loadTimer);
      loadTimer = null;
    }
    if (batteryBootTimer) {
      clearTimeout(batteryBootTimer);
      batteryBootTimer = null;
    }
    if (batteryTimer) {
      clearInterval(batteryTimer);
      batteryTimer = null;
    }
    if (clipboardTimer) {
      clearInterval(clipboardTimer);
      clipboardTimer = null;
    }
    if (circadianTimer) {
      clearInterval(circadianTimer);
      circadianTimer = null;
    }
    if (reminderTimer) {
      clearInterval(reminderTimer);
      reminderTimer = null;
    }

    const electron = getElectron();
    if (electron && electron.powerMonitor && typeof electron.powerMonitor.removeListener === 'function') {
      try {
        if (onAcListener) electron.powerMonitor.removeListener('on-ac', onAcListener);
        if (onBatteryListener) electron.powerMonitor.removeListener('on-battery', onBatteryListener);
      } catch {
        // ignore
      }
    }
    onAcListener = null;
    onBatteryListener = null;
  }

  function onConfigUpdated(updatedCfg) {
    const cfg = updatedCfg ? { ...getCfg(), ...updatedCfg } : getCfg();
    if (!cfg.worldRoamEnabled && state === 'strolling') {
      transitionState('grounded');
    }
    if (!cfg.worldPerchEnabled && (state === 'perching' || state === 'watching_top')) {
      startHomeCorner({ sleep: false });
    }
    if (!cfg.worldEdgePeekEnabled && state === 'edge_peeking') {
      startHomeCorner({ sleep: false });
    }
    if (!cfg.worldCursorPlayEnabled && state === 'cursor_chasing') {
      transitionState('grounded');
    }
    if (!cfg.worldMusicVibeEnabled && state === 'music_vibing') {
      musicHint = '';
      transitionState('grounded');
    }
    if (!cfg.worldAutoDodgeFullscreen && state === 'dodging') {
      exitFullscreenDodge();
    }
    if (!cfg.worldClipboardWatchEnabled || cfg.privacyBlindfold) {
      if (activeClipboardOffer) {
        activeClipboardOffer = null;
      }
    }
    if (!syncingOutfitToConfig && updatedCfg && typeof updatedCfg.activeOutfitId === 'string') {
      const synced = normalizeOutfitId(updatedCfg.activeOutfitId, activeOutfitId);
      if (synced !== activeOutfitId) {
        activeOutfitId = synced;
        manualOutfitPinUntil = Date.now() + MANUAL_OUTFIT_PIN_GRACE_MS;
        lastOutfitChangeAt = new Date().toISOString();
      }
    }
    if (updatedCfg && typeof updatedCfg.activityCalmness === 'string') {
      const nextProf = getCalmnessProfile(cfg);
      if (state === 'perching' && perchTarget && perchTarget.onTopEdge && !perchTarget.isMaximized) {
        nextTitlebarStrollAt = scheduleTitlebarStroll(cfg);
      }
      const nextWin =
        Date.now() +
        (nextProf.roamMinSec + Math.random() * (nextProf.roamMaxSec - nextProf.roamMinSec)) * 1000;
      nextAutonomousAt = Math.max(userPlacementLockUntil, nextWin);
    }
    if (updatedCfg && updatedCfg.petScale !== undefined) {
      syncBoundsFromHost({ reconcile: false });
      reconcileActivePoseForBounds('config_pet_scale');
    }
    emitState(true);
  }

  function onScreenContextUpdate(ctx) {
    if (!ctx) return;
    const cfg = getCfg();
    if (cfg.worldAutoDodgeFullscreen && ctx.isFullscreen && state !== 'dodging' && !checkUserInteracting()) {
      startFullscreenDodge();
    } else if (state === 'dodging' && !ctx.isFullscreen) {
      exitFullscreenDodge();
    }
    if (isWindowAnchoredState(state) && perchTarget && perchTarget.settled) {
      probePerchedFloor(Date.now(), { force: true, forceOcclusion: true });
    }
    stepAppSwitchWatcher(Date.now(), ctx, cfg);
    stepAutonomousAgency(0.033, Date.now(), cfg, { ctx });
  }

  function setUserDragging(dragging, bounds = null) {
    userDragging = Boolean(dragging);
    const prevW = petWidth;
    const prevH = petHeight;
    if (bounds) {
      if (Number.isFinite(bounds.width) && bounds.width > 0) petWidth = Math.round(bounds.width);
      if (Number.isFinite(bounds.height) && bounds.height > 0) petHeight = Math.round(bounds.height);
    }
    const sizeChanged = prevW !== petWidth || prevH !== petHeight;
    if (bounds && Number.isFinite(bounds.x) && Number.isFinite(bounds.y)) {
      // Preserve window/border/ceiling anchor when wheel-zooming or resizing so reconcileActivePoseForBounds
      // snaps cleanly to the exact edge instead of drifting with bottom-center window scaling!
      if (
        userDragging ||
        !sizeChanged ||
        (!perchTarget && state !== 'edge_peeking' && pose !== 'ceiling_swing')
      ) {
        posX = bounds.x;
        posY = bounds.y;
      }
    }
    if (userDragging) {
      moveTarget = null;
      poseHoldUntil = 0;
      pose = 'grab_dangle';
      if (
        state === 'perching' ||
        state === 'watching_top' ||
        state === 'edge_peeking' ||
        state === 'sleeping_corner' ||
        state === 'strolling' ||
        state === 'flying' ||
        state === 'floating' ||
        state === 'falling' ||
        state === 'cursor_chasing'
      ) {
        poseHoldUntil = 0;
        transitionState('grounded', { poseOverride: 'grab_dangle' });
      }
    } else {
      if (pose === 'grab_dangle' && state !== 'falling') {
        pose = defaultPoseForState(state);
      }
      if (sizeChanged) {
        if (perchTarget && perchTarget.mode !== 'border_cling' && Number.isFinite(perchTarget.relativeX)) {
          perchTarget.relativeX = Math.round(perchTarget.relativeX - (petWidth - prevW) * 0.5);
        }
        reconcileActivePoseForBounds('wheel_or_resize');
      }
    }
    emitState(true);
  }

  function handleDropRelease(bounds = null, velocity = null) {
    userDragging = false;
    if (bounds && Number.isFinite(bounds.x) && Number.isFinite(bounds.y)) {
      posX = bounds.x;
      posY = bounds.y;
      if (bounds.width > 0) petWidth = Math.round(bounds.width);
      if (bounds.height > 0) petHeight = Math.round(bounds.height);
    } else {
      syncBoundsFromHost();
    }

    const cfg = getCfg();
    const calmProfile = getCalmnessProfile(cfg);
    const wa = getCurrentWorkArea();
    const groundY = getGroundY(wa);

    // WAVE 10: Strictly respect user's manual placement for 5 full minutes (300s in 'calm')!
    const nowMs = Date.now();
    userPlacementLockUntil = nowMs + calmProfile.userPlacementLockMs;
    nextAutonomousAt = Math.max(nextAutonomousAt, userPlacementLockUntil);

    const throwVx = velocity && Number.isFinite(velocity.vx) ? clamp(velocity.vx, -1400, 1400) : 0;
    const throwVy = velocity && Number.isFinite(velocity.vy) ? clamp(velocity.vy, -950, 1100) : 0;
    const releaseSpeed = Math.hypot(throwVx, throwVy);

    // WAVE 10 VISUAL-BAND MAGNETIC DRAG-TO-WINDOW SNAP + STRICT Z-ORDER OCCLUSION!
    if (isFreeFlightActive(cfg)) {
      const minX = wa.x + 8;
      const maxX = Math.max(minX, wa.x + wa.width - petWidth - 8);
      const minY = wa.y + 8;
      const minTopOverhangSitY = wa.y - Math.round(petHeight * 0.22);
      const minTopOverhangLoliY = wa.y - Math.round(petHeight * 0.32);
      const rawDropX = posX;
      const rawDropY = posY;

      if (releaseSpeed < 340 && (cfg.worldPerchEnabled || cfg.worldEdgePeekEnabled)) {
        const candidates = resolveVisibleWindowCandidates(wa);
        // Visual anatomical bands for intuitive, pixel-accurate snapping
        const seatY = rawDropY + petHeight * POSE_ANCHOR_Y_RATIOS.sit_edge;
        const feetY = rawDropY + petHeight * POSE_ANCHOR_Y_RATIOS.loli_sit;
        const bodyMidY = rawDropY + petHeight * POSE_ANCHOR_Y_RATIOS.peek_side;
        const centerX = rawDropX + petWidth * 0.5;
        const leftGripX = rawDropX + petWidth * PEEK_LEFT_CUT_RATIO;
        const rightGripX = rawDropX + petWidth * PEEK_RIGHT_CUT_RATIO;

        let bestTopMatch = null;
        let bestSideMatch = null;

        // Iterate strictly front-to-back (zIndex 0 -> N), skipping edges occluded by any earlier window!
        for (let i = 0; i < candidates.length; i += 1) {
          const win = candidates[i];
          const wb = win.bounds;
          if (!wb || wb.width <= 180 || wb.height <= 120) continue;
          const earlierWins = candidates.slice(0, i);
          const looksMax = isWindowMaximizedOnWorkArea(wb, wa, win.isMaximized);

          // 1a. Visual Top-Edge Sit Snap (hips <= 88px OR feet <= 72px from titlebar top!)
          if (
            cfg.worldPerchEnabled &&
            !looksMax &&
            wb.y >= wa.y + 18 &&
            centerX >= wb.x + 16 &&
            centerX <= wb.x + wb.width - 16
          ) {
            const distSeat = Math.abs(seatY - wb.y);
            const distFeet = Math.abs(feetY - wb.y);
            const hitsTopBand = distSeat <= MAGNETIC_SNAP_TOP_SEAT_PX || distFeet <= MAGNETIC_SNAP_TOP_FEET_PX;
            if (hitsTopBand && !isPointOccludedByEarlierWindow(centerX, wb.y + 2, earlierWins)) {
              // Wave 12: Support BOTH sit_edge (hips/seat band closer to wb.y) AND W-sit loli_sit
              // (feet/lower-knees band closer to wb.y, i.e. slightly higher above titlebar) for ALL 8 outfits!
              const loliPose = isBarefootOutfit(activeOutfitId) ? 'loli_sit_barefoot' : 'loli_sit';
              const loliY = Math.round(wb.y - petHeight * POSE_ANCHOR_Y_RATIOS[loliPose]);
              const edgeSitY = Math.round(wb.y - petHeight * POSE_ANCHOR_Y_RATIOS.sit_edge);
              const loliFits = loliY >= minTopOverhangLoliY && loliY <= groundY - 6;
              const edgeFits = edgeSitY >= minTopOverhangSitY && edgeSitY <= groundY - 6;
              const wantsLoli = distFeet < distSeat;
              let chosenPose = null;
              let sitY = null;
              if (wantsLoli && loliFits) {
                chosenPose = loliPose;
                sitY = loliY;
              } else if (!wantsLoli && edgeFits) {
                chosenPose = 'sit_edge';
                sitY = edgeSitY;
              } else if (edgeFits) {
                chosenPose = 'sit_edge';
                sitY = edgeSitY;
              } else if (loliFits) {
                chosenPose = loliPose;
                sitY = loliY;
              }
              if (sitY !== null && chosenPose) {
                const score = Math.min(distSeat, distFeet);
                if (!bestTopMatch || score < bestTopMatch.score) {
                  bestTopMatch = { win, sitY, pose: chosenPose, score };
                }
              }
            }
          }

          // 1b. Visual Side-Border Cling Snap (<= 82px from non-occluded LEFT or RIGHT border!)
          if (
            (cfg.worldEdgePeekEnabled || cfg.worldPerchEnabled) &&
            bodyMidY >= wb.y + 12 &&
            bodyMidY <= wb.y + wb.height - 12
          ) {
            if (looksMax) {
              const distLeftEdge = Math.min(Math.abs(leftGripX - wa.x), Math.abs(rawDropX - wa.x));
              const distRightEdge = Math.min(
                Math.abs(rightGripX - (wa.x + wa.width)),
                Math.abs(rawDropX + petWidth - (wa.x + wa.width))
              );
              if (distLeftEdge <= MAGNETIC_SNAP_SIDE_PX && (!bestSideMatch || distLeftEdge < bestSideMatch.score)) {
                bestSideMatch = { win, side: 'left', isMax: true, score: distLeftEdge };
              }
              if (distRightEdge <= MAGNETIC_SNAP_SIDE_PX && (!bestSideMatch || distRightEdge < bestSideMatch.score)) {
                bestSideMatch = { win, side: 'right', isMax: true, score: distRightEdge };
              }
            } else {
              const distLeftBorder = Math.min(Math.abs(rightGripX - wb.x), Math.abs(centerX - wb.x));
              const distRightBorder = Math.min(
                Math.abs(leftGripX - (wb.x + wb.width)),
                Math.abs(centerX - (wb.x + wb.width))
              );
              if (
                distLeftBorder <= MAGNETIC_SNAP_SIDE_PX &&
                !isPointOccludedByEarlierWindow(wb.x - 2, bodyMidY, earlierWins) &&
                (!bestSideMatch || distLeftBorder < bestSideMatch.score)
              ) {
                bestSideMatch = { win, side: 'left', isMax: false, score: distLeftBorder };
              }
              if (
                distRightBorder <= MAGNETIC_SNAP_SIDE_PX &&
                !isPointOccludedByEarlierWindow(wb.x + wb.width + 2, bodyMidY, earlierWins) &&
                (!bestSideMatch || distRightBorder < bestSideMatch.score)
              ) {
                bestSideMatch = { win, side: 'right', isMax: false, score: distRightBorder };
              }
            }
          }
        }

        // 1c. Drag near TOP edge of monitor (rawDropY <= wa.y + 62) -> snap flush to y = wa.y in ceiling_swing!
        const distToCeiling = Math.abs(rawDropY - wa.y);
        const hitsMonitorCeiling =
          rawDropY <= wa.y + 62 &&
          (!bestTopMatch || distToCeiling < bestTopMatch.score) &&
          (!bestSideMatch || distToCeiling < bestSideMatch.score);
        if (hitsMonitorCeiling) {
          startCeilingSwing({
            manual: true,
            targetX: rawDropX,
            dragSnapped: true,
          });
          return buildSnapshot();
        }

        // Choose whichever visual edge (top vs side) is closer when both match near a corner
        const chooseTop = Boolean(bestTopMatch && (!bestSideMatch || bestTopMatch.score <= bestSideMatch.score + 10));
        if (chooseTop && bestTopMatch) {
          const wb = bestTopMatch.win.bounds;
          const shelfMinX = Math.max(minX, wb.x + 8);
          const rightMargin =
            wb.width >= petWidth + TITLEBAR_CONTROLS_CLEARANCE_PX + 20
              ? TITLEBAR_CONTROLS_CLEARANCE_PX
              : 8;
          const shelfMaxX = Math.max(shelfMinX, Math.min(maxX, wb.x + wb.width - petWidth - rightMargin));
          posX = Math.round(clamp(rawDropX, shelfMinX, shelfMaxX));
          posY = bestTopMatch.sitY;
          transitionState('perching', { poseOverride: bestTopMatch.pose });
          perchedApp = bestTopMatch.win.appName || bestTopMatch.win.title || 'Window';
          perchedWindowTitle = bestTopMatch.win.title || '';
          perchDragSamples.length = 0;
          perchTarget = {
            windowId: bestTopMatch.win.windowId || null,
            appName: perchedApp,
            windowTitle: perchedWindowTitle,
            bounds: { ...wb },
            relativeX: posX - wb.x,
            rideTarget: null,
            onTopEdge: true,
            onBottomEdge: false,
            mode: 'top_edge',
            pose: bestTopMatch.pose,
            clingSide: null,
            windowSide: null,
            isMaximized: false,
            settled: true,
          };
          nextTitlebarStrollAt = scheduleTitlebarStroll(cfg);
          stateDwellUntil = schedulePerchDwell(cfg);
          emitMove(true);
          emitWorldEvent('drag_snapped_window', {
            appName: perchedApp,
            windowTitle: perchedWindowTitle || undefined,
            edge: 'top',
            pose: bestTopMatch.pose,
          });
          return buildSnapshot();
        }

        if (bestSideMatch) {
          const wb = bestSideMatch.win.bounds;
          const spot = computeWindowBorderClingSpot(wb, wa, bestSideMatch.side, bestSideMatch.isMax);
          if (spot) {
            const minBorderY = Math.max(wa.y + 18, wb.y - 24);
            const maxBorderY = Math.max(
              minBorderY,
              Math.min(groundY - 8, wb.y + wb.height - Math.round(petHeight * 0.42))
            );
            posX = spot.x;
            posY = Math.round(clamp(rawDropY, minBorderY, maxBorderY));
            facing = spot.arrivalFacing || facing;
            transitionState('edge_peeking', { poseOverride: 'peek_side' });
            perchedApp = bestSideMatch.win.appName || bestSideMatch.win.title || 'Window';
            perchedWindowTitle = bestSideMatch.win.title || '';
            edgeSide = spot.clingSide || null;
            peekSettled = true;
            peekSpotted = false;
            perchDragSamples.length = 0;
            perchTarget = {
              windowId: bestSideMatch.win.windowId || null,
              appName: perchedApp,
              windowTitle: perchedWindowTitle,
              bounds: { ...wb },
              relativeX: posX - wb.x,
              relativeY: posY - wb.y,
              rideTarget: null,
              onTopEdge: false,
              onBottomEdge: false,
              mode: 'border_cling',
              pose: 'peek_side',
              clingSide: spot.clingSide || null,
              windowSide: spot.windowSide || bestSideMatch.side,
              isScreenEdge: Boolean(spot.isScreenEdge),
              isMaximized: bestSideMatch.isMax,
              settled: true,
            };
            stateDwellUntil = schedulePerchDwell(cfg);
            emitMove(true);
            emitWorldEvent('drag_snapped_window', {
              appName: perchedApp,
              windowTitle: perchedWindowTitle || undefined,
              edge: bestSideMatch.side,
              edgeSide: spot.clingSide || null,
              pose: 'peek_side',
            });
            return buildSnapshot();
          }
        }
      }

      posX = clamp(rawDropX, minX, maxX);
      posY = clamp(rawDropY, minY, groundY);

      // 2. Gentle drop near bottom of screen / taskbar (<= 72px) -> snap into cute bottom W-sit (鸭子坐/萝莉坐)!
      if (releaseSpeed < 280 && groundY - posY <= 72) {
        const chosenBottomLoliPose = isBarefootOutfit(activeOutfitId)
          ? 'loli_sit_barefoot'
          : 'loli_sit';
        startBottomLoliSit({
          manual: true,
          targetX: posX,
          preferPose: chosenBottomLoliPose,
          dragSnapped: true,
        });
        return buildSnapshot();
      }

      // 3. Thrown with momentum -> silky zero-gravity air-drag glide + soft 4-wall bounce -> weightless float_hover!
      if (releaseSpeed >= 90) {
        startWeightlessMomentumGlide(throwVx, throwVy);
        return buildSnapshot();
      }

      // 4. Dropped gently in mid-air -> stay hovering weightlessly RIGHT WHERE YOU DROPPED HER!
      emitMove(true);
      transitionState('floating', { poseOverride: 'float_hover' });
      scheduleNextAutonomous();
      return buildSnapshot();
    }

    if (!cfg.worldGravityEnabled) {
      if (posY > groundY) {
        posY = groundY;
        emitMove(true);
      }
      transitionState('grounded');
      scheduleNextAutonomous(25, 45);
      return buildSnapshot();
    }

    const legacyVy = velocity && Number.isFinite(velocity.vy) ? clamp(velocity.vy, -950, 1100) : 65;
    const isStrongThrow = Math.abs(throwVx) > 180 || legacyVy < -100;

    const landing = findLandingSurfaceBelow(posX, posY, wa);
    if (landing.y - posY > 24 || posY < wa.y || isStrongThrow) {
      // If flung sideways right on the taskbar, give a small upward arc so she glides & bounces off screen edges!
      const effectiveVy =
        landing.y - posY <= 24 && legacyVy > -130 ? -150 : legacyVy;
      if (posY > groundY) {
        posY = groundY;
      }
      startFalling({
        vx: throwVx,
        vy: effectiveVy,
      });
    } else if (posY > groundY + 4) {
      // Strictly never dip below workArea over Windows taskbar icons
      const targetX = clamp(posX, wa.x + 12, Math.max(wa.x + 12, wa.x + wa.width - petWidth - 12));
      transitionState('grounded', { keepMove: true });
      moveTarget = {
        x: Math.round(targetX),
        y: groundY,
        mode: 'glide',
        startX: posX,
        startY: posY,
        elapsed: 0,
        duration: 0.25,
      };
    } else if (landing.surface === 'window' && landing.bounds) {
      posY = landing.y;
      transitionState('perching');
      perchedApp = landing.appName;
      perchedWindowTitle = landing.windowTitle;
      perchTarget = {
        windowId: landing.windowId,
        appName: landing.appName,
        windowTitle: landing.windowTitle,
        bounds: { ...landing.bounds },
        relativeX: posX - landing.bounds.x,
        rideTarget: null,
        onTopEdge: true,
        mode: 'top_edge',
        clingSide: null,
        settled: true,
      };
      emitMove(true);
      emitWorldEvent('perch_arrived', {
        appName: perchedApp || undefined,
        windowTitle: perchedWindowTitle || undefined,
      });
    } else {
      posY = groundY;
      emitMove(true);
      transitionState('grounded');
      scheduleNextAutonomous(25, 45);
    }

    return buildSnapshot();
  }

  function commandHabitat(command, cmdOptions = {}) {
    const cmd = String(command || '').trim().toLowerCase();
    syncBoundsFromHost();

    if (cmd === 'fly_anywhere') {
      startFlyAnywhere({ targetX: cmdOptions.targetX, targetY: cmdOptions.targetY });
      return { ok: true, state, pose, snapshot: buildSnapshot() };
    }

    if (cmd === 'float_hover') {
      const wa = getCurrentWorkArea();
      const groundY = getGroundY(wa);
      const liftY = posY >= groundY - 20 ? Math.max(wa.y + 24, groundY - 120) : posY;
      startStarlightFlight(posX, liftY, {
        arrivalState: 'floating',
        arrivalPose: 'float_hover',
        duration: 0.45,
      });
      return { ok: true, state, pose, snapshot: buildSnapshot() };
    }

    if (cmd === 'wave_cheer') {
      const dwell = Number.isFinite(Number(cmdOptions.dwellSec)) ? Number(cmdOptions.dwellSec) : 14;
      startActivityPose('wave_cheer', null, { dwellSec: dwell });
      return { ok: true, state, pose, snapshot: buildSnapshot() };
    }

    if (cmd === 'tea_snack') {
      const dwell = Number.isFinite(Number(cmdOptions.dwellSec)) ? Number(cmdOptions.dwellSec) : 14;
      const emitEvent = cmdOptions.silent || cmdOptions.emitEvent === false ? null : 'tea_break';
      startActivityPose('tea_snack', emitEvent, { dwellSec: dwell, extra: { manual: true } });
      return { ok: true, state, pose, snapshot: buildSnapshot() };
    }

    if (cmd === 'study_read') {
      const dwell = Number.isFinite(Number(cmdOptions.dwellSec)) ? Number(cmdOptions.dwellSec) : 24;
      const emitEvent = cmdOptions.silent || cmdOptions.emitEvent === false ? null : 'study_companion';
      startActivityPose('study_read', emitEvent, { dwellSec: dwell, extra: { manual: true } });
      return { ok: true, state, pose, snapshot: buildSnapshot() };
    }

    if (cmd === 'window_hop') {
      const ok = startWindowHop({ manual: true });
      if (!ok) {
        return {
          ok: false,
          state,
          pose,
          message: '当前没有可以跨窗跳跃的可见窗口哦~',
          snapshot: buildSnapshot(),
        };
      }
      return { ok: true, state, pose, snapshot: buildSnapshot() };
    }

    if (cmd === 'titlebar_stroll') {
      const ok = startTitlebarStroll({ manual: true });
      return { ok, state, pose, snapshot: buildSnapshot() };
    }

    if (cmd === 'play_rps') {
      emitWorldEvent('minigame_invite', { game: 'rps', manual: true, autonomous: false });
      return { ok: true, state, pose, game: 'rps', snapshot: buildSnapshot() };
    }

    if (cmd === 'draw_fortune') {
      emitWorldEvent('minigame_invite', { game: 'fortune', manual: true, autonomous: false });
      return { ok: true, state, pose, game: 'fortune', snapshot: buildSnapshot() };
    }

    if (cmd === 'approach_cursor') {
      const ok = startApproachCursor({ cursorOverride: cmdOptions.cursorPoint || null, autonomous: Boolean(cmdOptions.autonomous) });
      return { ok, state, pose, snapshot: buildSnapshot() };
    }

    if (cmd === 'stroll') {
      poseHoldUntil = 0;
      startStroll(cmdOptions.targetX);
      return { ok: true, state, snapshot: buildSnapshot() };
    }

    if (cmd === 'stand') {
      const wa = getCurrentWorkArea();
      const groundY = getGroundY(wa);
      poseHoldUntil = 0;
      stateDwellUntil = 0;
      transitionState('grounded', { keepMove: false, poseOverride: 'standing' });
      if (Math.abs(posY - groundY) <= 72 || posY > groundY) {
        posY = groundY;
        emitMove(true);
      }
      scheduleNextAutonomous();
      return { ok: true, state, pose, snapshot: buildSnapshot() };
    }

    if (cmd === 'stretch_cat') {
      const dwell = Number.isFinite(Number(cmdOptions.dwellSec)) ? Number(cmdOptions.dwellSec) : 10;
      startActivityPose('stretch_cat', null, { dwellSec: dwell });
      return { ok: true, state, pose, snapshot: buildSnapshot() };
    }

    if (cmd === 'ceiling_swing') {
      const dwell = Number.isFinite(Number(cmdOptions.dwellSec)) ? Number(cmdOptions.dwellSec) : 42;
      startCeilingSwing({
        manual: true,
        targetX: cmdOptions.targetX,
        dwellSec: dwell,
        dragSnapped: Boolean(cmdOptions.dragSnapped),
      });
      return { ok: true, state, pose, snapshot: buildSnapshot() };
    }

    if (cmd === 'goofy_tease') {
      const dwell = Number.isFinite(Number(cmdOptions.dwellSec)) ? Number(cmdOptions.dwellSec) : 14;
      const emitEvent = cmdOptions.silent || cmdOptions.emitEvent === false ? null : 'goofy_tease_moment';
      startActivityPose('goofy_tease', emitEvent, { dwellSec: dwell, extra: { manual: true } });
      return { ok: true, state, pose, snapshot: buildSnapshot() };
    }

    if (cmd === 'sneak_nap') {
      startSneakNap({ manual: true });
      return { ok: true, state, pose, snapshot: buildSnapshot() };
    }

    if (cmd === 'taskbar_daydream') {
      startTaskbarDaydream({ manual: true });
      return { ok: true, state, pose, snapshot: buildSnapshot() };
    }

    if (cmd === 'loli_sit' || cmd === 'loli_sit_barefoot' || cmd === 'bottom_loli_sit') {
      const preferPose = cmd === 'bottom_loli_sit' ? null : cmd;
      const ok = startBottomLoliSit({
        manual: true,
        targetX: cmdOptions.targetX,
        preferPose,
        dragSnapped: Boolean(cmdOptions.dragSnapped),
      });
      return { ok, state, pose, snapshot: buildSnapshot() };
    }

    if (cmd === 'window_loli_sit') {
      const targetLoliPose = isBarefootOutfit(activeOutfitId) ? 'loli_sit_barefoot' : 'loli_sit';
      const ok = startPerch({ manual: true, preferPose: targetLoliPose });
      return { ok, state, pose, snapshot: buildSnapshot() };
    }

    if (cmd === 'sit_window') {
      const ok = startPerch({ manual: true, preferPose: 'sit_edge' });
      return { ok, state, pose, snapshot: buildSnapshot() };
    }

    if (cmd === 'peek_window') {
      const ok = startPerch({ manual: true, side: cmdOptions.side || null, preferPose: 'peek_side' });
      return { ok, state, pose, snapshot: buildSnapshot() };
    }

    if (cmd === 'watch_top') {
      const ok = startPerch({ manual: true, preferPose: 'peek_top' });
      return { ok, state, pose, snapshot: buildSnapshot() };
    }

    if (cmd === 'sleep_nap') {
      const ok = startSleepNap();
      return { ok, state, pose, snapshot: buildSnapshot() };
    }

    if (cmd === 'perch') {
      const ok = startPerch({ manual: true, side: cmdOptions.side || null });
      if (!ok) {
        return {
          ok: false,
          state,
          pose,
          message: '当前没有可以停靠的非全屏应用窗口哦~',
          snapshot: buildSnapshot(),
        };
      }
      return { ok: true, state, pose, snapshot: buildSnapshot() };
    }

    if (cmd === 'edge_peek') {
      startEdgePeek(cmdOptions.side || null);
      return { ok: true, state, snapshot: buildSnapshot() };
    }

    if (cmd === 'home_corner') {
      startHomeCorner({ sleep: Boolean(cmdOptions.sleep) });
      return { ok: true, state, snapshot: buildSnapshot() };
    }

    if (cmd === 'drop_test') {
      const wa = getCurrentWorkArea();
      const groundY = getGroundY(wa);
      const liftY = Math.max(wa.y + 24, Math.min(posY, groundY - 220));
      posY = liftY;
      emitMove(true);
      startFalling({ vx: 0, vy: 40 });
      return { ok: true, state, snapshot: buildSnapshot() };
    }

    if (cmd === 'cursor_caught') {
      const nowMs = Date.now();
      if (nowMs - lastCursorCaughtAt >= 4000) {
        lastCursorCaughtAt = nowMs;
        emitWorldEvent('cursor_caught', {
          appName: getScreenCtx().appName,
        });
      }
      if (state === 'cursor_chasing') {
        transitionState('grounded');
      }
      return { ok: true, state, snapshot: buildSnapshot() };
    }

    if (cmd === 'music_vibe') {
      transitionState('music_vibing');
      isMusicVibing = true;
      musicLastSeenAt = Date.now() + 30000;
      musicHint = cmdOptions.mediaHint || musicHint || '星光节拍';
      emitState(true);
      return { ok: true, state, snapshot: buildSnapshot() };
    }

    if (cmd === 'summon_to_cursor') {
      startSummonToCursor(cmdOptions.cursorPoint || null);
      return { ok: true, state, snapshot: buildSnapshot() };
    }

    if (cmd === 'change_outfit') {
      const requested = typeof cmdOptions.outfitId === 'string' ? cmdOptions.outfitId.trim() : '';
      if (!requested || requested === 'auto' || requested === 'random') {
        const res = evaluateAutonomousOutfitNow(Date.now(), 'spontaneous', {
          force: true,
        });
        if (res && res.ok) return res;
        // Fallback: pick a fresh outfit even if autoOutfitEnabled is OFF because user explicitly asked!
        const suggestion = suggestContextualOutfit(getScreenCtx(), { trigger: 'spontaneous' });
        let pick = suggestion.outfitId;
        if (pick === activeOutfitId) {
          const pool = OUTFIT_IDS.filter((id) => id !== activeOutfitId);
          pick = pool[Math.floor(Math.random() * pool.length)] || 'starlight_idol';
        }
        return applyOutfitChange(pick, {
          autonomous: cmdOptions.autonomous !== false,
          reason: cmdOptions.reason || suggestion.reason || 'spontaneous_refresh',
        });
      }
      return applyOutfitChange(requested, {
        autonomous: Boolean(cmdOptions.autonomous),
        reason: cmdOptions.reason || (cmdOptions.autonomous ? 'contextual' : 'manual_pick'),
      });
    }

    if (cmd === 'focus_start') {
      return startFocusTimer(cmdOptions.minutes, cmdOptions.label);
    }

    if (cmd === 'focus_stop') {
      return stopFocusTimer(Boolean(cmdOptions.completed));
    }

    if (cmd === 'reset') {
      poseHoldUntil = 0;
      stateDwellUntil = 0;
      transitionState('grounded');
      return { ok: true, state, snapshot: buildSnapshot() };
    }

    return {
      ok: false,
      state,
      message: `未知的桌面指令: ${cmd}`,
      snapshot: buildSnapshot(),
    };
  }

  function dismissClipboardOffer(offerId = null) {
    if (!activeClipboardOffer) return false;
    if (offerId && activeClipboardOffer.id !== offerId) return false;
    activeClipboardOffer = null;
    emitState(true);
    return true;
  }

  function triggerAction(actionName, actionOptions = {}) {
    return commandHabitat(actionName, actionOptions);
  }

  function getState() {
    return buildSnapshot();
  }

  return {
    start,
    stop,
    getState,
    getHabitatPayload,
    onConfigUpdated,
    onScreenContextUpdate,
    setUserDragging,
    setPetSize,
    onPetResized,
    reconcileActivePoseForBounds,
    handleDropRelease,
    startBottomLoliSit,
    commandHabitat,
    triggerAction,
    setOutfit: (outfitId, opts = {}) =>
      applyOutfitChange(outfitId, {
        autonomous: Boolean(opts.autonomous),
        reason: opts.reason || (opts.autonomous ? 'contextual' : 'manual_pick'),
      }),
    suggestContextualOutfit,
    evaluateAutonomousOutfitNow,
    notifyContextOutfitCue: (trigger, meta = {}) =>
      evaluateAutonomousOutfitNow(Date.now(), trigger, meta),
    startFocusTimer,
    stopFocusTimer,
    getFocusState,
    addReminder,
    listReminders,
    deleteReminder,
    checkDueRemindersNow,
    dismissClipboardOffer,
    readDroppedFile,
    // Deterministic helpers for testing & on-demand refresh
    tickOnce,
    stepAppSwitchNow: (nowMs = Date.now()) => stepAppSwitchWatcher(nowMs, getScreenCtx(), getCfg()),
    stepAutonomousAgencyNow: (nowMs = Date.now(), opts = {}) =>
      stepAutonomousAgency(0.033, nowMs, getCfg(), opts),
    checkClipboardNow,
    sampleSystemLoadNow,
    sampleBatteryNow,
    checkCircadianNow,
  };
}

module.exports = {
  createDesktopWorldService,
  HABITAT_STATES,
  POSE_MODES,
  POSE_ANCHOR_Y_RATIOS,
  OUTFIT_IDS,
  OUTFIT_LABELS_ZH,
  LEGACY_OUTFIT_ALIASES,
  normalizeOutfitId,
  isBarefootOutfit,
  ACTIVITY_CALMNESS_PROFILES,
  PEEK_LEFT_CUT_RATIO,
  PEEK_RIGHT_CUT_RATIO,
  PEEK_LEFT_ANCHOR_X_RATIO: PEEK_LEFT_CUT_RATIO,
  PEEK_RIGHT_ANCHOR_X_RATIO: PEEK_RIGHT_CUT_RATIO,
  MIN_PERCH_WIDTH_RATIO,
  PERCH_OCCLUSION_PROBE_INTERVAL_MS,
  AUTO_VISION_COOLDOWN_MS,
  AUTO_VISION_APP_SWITCH_CHANCE,
  CIRCADIAN_PHASES,
  CIRCADIAN_LABELS_ZH,
  USER_FLOW_STATES,
  USER_FLOW_LABELS_ZH,
  computeCircadianPhase,
  sanitizeClipboardSnippet,
  readDroppedFile,
};
