'use strict';

const { execFile, spawn } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const EXTERNAL_START_MARKER = '<!-- GEMINI_PET_MEMORIES_START -->';
const EXTERNAL_END_MARKER = '<!-- GEMINI_PET_MEMORIES_END -->';

const CLOUD_WEBHOOK_TIMEOUT_MS = 15000;
const RCLONE_TIMEOUT_MS = 20000;
const AUTO_DISCOVER_CACHE_MS = 30000;
const RCLONE_CHECK_CACHE_MS = 5 * 60 * 1000;
const CLOUD_BG_PUSH_DEBOUNCE_MS = 6000;
const RCLONE_REMOTE_RE = /^[a-zA-Z0-9._-]+:[^\r\n\0]+$/;

const LIVE_MASTER_MEMORY_DOC_ID = process.env.GOOGLE_MEMORY_DOC_ID || 'YOUR_GOOGLE_DOC_ID';
const LIVE_MASTER_MEMORY_FOLDER_ID = process.env.GOOGLE_MEMORY_FOLDER_ID || 'YOUR_GOOGLE_DRIVE_FOLDER_ID';

const GOOGLE_DRIVE_SYNC_SCRIPT_TEMPLATE = [
  '// Google Apps Script — Gemini娘 连通 Google Doc「Master_Memory」双向同步桥 (Append-Only)',
  `// 所在文件夹 AI_Shared_Memory: ${LIVE_MASTER_MEMORY_FOLDER_ID}`,
  '// 1. 打开 https://script.google.com 新建项目并粘贴本脚本',
  '// 2. 可选填写 SYNC_SECRET（与桌面端 Webhook 密钥一致，留空则不校验）',
  '// 3. 点击「部署 -> 新建部署 -> Web 应用 -> 执行身份: 我 -> 谁可以访问: 任何人」并复制 Web 应用 URL',
  `const DOC_ID = '${LIVE_MASTER_MEMORY_DOC_ID}';`,
  "const SYNC_SECRET = '';",
  "const LOG_HEADING = '3. 同步日志 (Append-Only)';",
  'function checkSecret_(got) { return !SYNC_SECRET || String(got || "") === SYNC_SECRET; }',
  'function jsonOut_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }',
  'function readDocState_() {',
  '  const doc = DocumentApp.openById(DOC_ID);',
  '  const text = doc.getBody().getText();',
  '  const modifiedTime = DriveApp.getFileById(DOC_ID).getLastUpdated().toISOString();',
  '  return { doc, text, modifiedTime };',
  '}',
  'function doGet(e) {',
  '  if (!checkSecret_(e && e.parameter && e.parameter.secret)) return jsonOut_({ ok: false, error: "unauthorized" });',
  '  const st = readDocState_();',
  '  return jsonOut_({ ok: true, docId: DOC_ID, content: st.text, modifiedTime: st.modifiedTime });',
  '}',
  'function doPost(e) {',
  '  const payload = JSON.parse((e && e.postData && e.postData.contents) || "{}");',
  '  if (!checkSecret_(payload.secret || (e && e.parameter && e.parameter.secret))) return jsonOut_({ ok: false, error: "unauthorized" });',
  '  const st = readDocState_();',
  '  const body = st.doc.getBody();',
  '  let text = st.text;',
  '  if (text.indexOf(LOG_HEADING) === -1) { body.appendParagraph("").appendText(LOG_HEADING); }',
  '  const today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd");',
  '  const incoming = Array.isArray(payload.entries) ? payload.entries : [];',
  '  let appended = 0;',
  '  incoming.forEach(function(raw) {',
  '    const s = String(raw || "").trim();',
  '    if (!s) return;',
  '    const line = s.indexOf("[") === 0 ? s : "[" + today + " | GeminiPet] " + s;',
  '    if (text.indexOf(line) === -1) { body.appendParagraph(line); text += "\\n" + line; appended += 1; }',
  '  });',
  '  st.doc.saveAndClose();',
  '  return jsonOut_({ ok: true, docId: DOC_ID, appended: appended, content: text, modifiedTime: DriveApp.getFileById(DOC_ID).getLastUpdated().toISOString() });',
  '}',
].join('\n');

function getCandidateCloudMemoryPaths() {
  const userProfile = process.env.USERPROFILE || os.homedir() || '';
  const candidates = [
    'G:\\我的云端硬盘\\AI_Shared_Memory\\Master_Memory.md',
    'G:\\My Drive\\AI_Shared_Memory\\Master_Memory.md',
  ];
  if (userProfile) {
    candidates.push(
      path.join(userProfile, 'Google Drive', 'AI_Shared_Memory', 'Master_Memory.md'),
      path.join(userProfile, 'My Drive', 'AI_Shared_Memory', 'Master_Memory.md'),
      path.join(userProfile, 'OneDrive', 'AI_Shared_Memory', 'Master_Memory.md')
    );
  }
  return Array.from(new Set(candidates));
}

function discoverLocalCloudMemoryPath() {
  for (const candidate of getCandidateCloudMemoryPaths()) {
    try {
      if (fs.existsSync(candidate)) {
        const stat = fs.statSync(candidate);
        if (stat.isFile()) {
          return candidate;
        }
      }
    } catch {
      // ignore offline or inaccessible drive letters
    }
  }
  return null;
}

function isValidHttpUrl(raw) {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isValidRcloneRemote(raw) {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith('-')) return false;
  return RCLONE_REMOTE_RE.test(trimmed);
}

function probeRcloneBinary() {
  return new Promise((resolve) => {
    try {
      execFile(
        'rclone',
        ['version'],
        { timeout: 3000, maxBuffer: 512 * 1024, windowsHide: true },
        (err) => {
          resolve(!err);
        }
      );
    } catch {
      resolve(false);
    }
  });
}

function execRcloneCat(remote) {
  return new Promise((resolve, reject) => {
    execFile(
      'rclone',
      ['cat', remote],
      { timeout: RCLONE_TIMEOUT_MS, maxBuffer: 5 * 1024 * 1024, windowsHide: true },
      (err, stdout, stderr) => {
        if (err) {
          if (err.code === 'ENOENT') {
            reject(
              new Error(
                '未检测到 rclone 命令，请先安装 rclone 并加入 PATH，或改用 Google Apps Script Webhook / 本地云盘文件同步。'
              )
            );
            return;
          }
          const combined = `${stderr || ''} ${err.message || ''}`.toLowerCase();
          if (
            combined.includes('object not found') ||
            combined.includes('not found') ||
            combined.includes("doesn't exist") ||
            combined.includes('directory not found')
          ) {
            resolve({ content: '', existed: false });
            return;
          }
          reject(new Error(`rclone cat 失败: ${String(stderr || err.message || err).trim().slice(0, 220)}`));
          return;
        }
        resolve({ content: String(stdout || ''), existed: true });
      }
    );
  });
}

function execRcloneRcat(remote, content) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (err) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      if (err) reject(err);
      else resolve();
    };

    let child;
    try {
      child = spawn('rclone', ['rcat', remote], {
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
      });
    } catch (err) {
      finish(err);
      return;
    }

    let stderrBuf = '';
    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {
        // ignore kill error
      }
      finish(new Error('rclone rcat 同步超时，请检查网络连接与 rclone 授权状态。'));
    }, RCLONE_TIMEOUT_MS);

    child.stderr.on('data', (chunk) => {
      stderrBuf += String(chunk || '');
    });
    child.on('error', (err) => {
      if (err && err.code === 'ENOENT') {
        finish(
          new Error(
            '未检测到 rclone 命令，请先安装 rclone 并加入 PATH，或改用 Google Apps Script Webhook / 本地云盘文件同步。'
          )
        );
        return;
      }
      finish(new Error(`rclone rcat 启动失败: ${err.message || err}`));
    });
    child.on('close', (code) => {
      if (code === 0) {
        finish(null);
      } else {
        finish(
          new Error(
            `rclone rcat 退出码 ${code}: ${stderrBuf.trim().slice(0, 220) || '请检查远程路径与权限'}`
          )
        );
      }
    });

    try {
      child.stdin.on('error', () => {
        // handled by close/error listeners
      });
      child.stdin.end(String(content || ''), 'utf8');
    } catch (err) {
      finish(err);
    }
  });
}

async function fetchWebhookMemory(webhookUrl, secret) {
  const url = new URL(webhookUrl);
  url.searchParams.set('action', 'get');
  if (secret) {
    url.searchParams.set('secret', secret);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CLOUD_WEBHOOK_TIMEOUT_MS);
  try {
    const headers = { Accept: 'application/json, text/plain' };
    if (secret) headers['X-Sync-Secret'] = secret;
    const res = await fetch(url.toString(), {
      method: 'GET',
      redirect: 'follow',
      headers,
      signal: controller.signal,
    });
    const rawText = await res.text();
    if (!res.ok) {
      throw new Error(`云端 Webhook 读取失败 (HTTP ${res.status})`);
    }
    const contentType = String(res.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('application/json') || rawText.trim().startsWith('{')) {
      let parsed = null;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        throw new Error('云端 Webhook 返回了无法解析的 JSON（请确认已部署为「任何人可访问」的 Web 应用）');
      }
      if (parsed && parsed.ok === false) {
        throw new Error(`云端 Webhook 拒绝请求: ${parsed.error || 'unknown error'}`);
      }
      return {
        content: typeof parsed?.content === 'string' ? parsed.content : '',
        modifiedTime: typeof parsed?.modifiedTime === 'string' ? parsed.modifiedTime : null,
      };
    }
    if (/<html[\s>]/i.test(rawText)) {
      throw new Error('云端 Webhook 返回了 HTML 登录页，请确认 Apps Script 部署权限设为「任何人」。');
    }
    return { content: rawText, modifiedTime: null };
  } catch (err) {
    if (err && err.name === 'AbortError') {
      throw new Error('云端 Webhook 读取超时（15s），请检查网络或代理设置。');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function pushWebhookMemory(webhookUrl, secret, content, entries = []) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CLOUD_WEBHOOK_TIMEOUT_MS);
  try {
    const headers = {
      'Content-Type': 'application/json; charset=utf-8',
      Accept: 'application/json, text/plain',
    };
    if (secret) headers['X-Sync-Secret'] = secret;
    const payload = {
      action: 'set',
      docId: LIVE_MASTER_MEMORY_DOC_ID,
      content: String(content || ''),
      entries: Array.isArray(entries) ? entries : [],
      ...(secret ? { secret } : {}),
    };
    const res = await fetch(webhookUrl, {
      method: 'POST',
      redirect: 'follow',
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const rawText = await res.text();
    if (!res.ok) {
      throw new Error(`云端 Webhook 写入失败 (HTTP ${res.status})`);
    }
    if (rawText.trim().startsWith('{')) {
      try {
        const parsed = JSON.parse(rawText);
        if (parsed && parsed.ok === false) {
          throw new Error(`云端 Webhook 写入被拒绝: ${parsed.error || 'unknown error'}`);
        }
        return {
          modifiedTime: typeof parsed?.modifiedTime === 'string' ? parsed.modifiedTime : new Date().toISOString(),
        };
      } catch (parseErr) {
        if (parseErr && String(parseErr.message || '').includes('云端 Webhook')) {
          throw parseErr;
        }
      }
    } else if (/<html[\s>]/i.test(rawText)) {
      throw new Error('云端 Webhook 写入返回了 HTML 页面，请确认 Apps Script 部署权限。');
    }
    return { modifiedTime: new Date().toISOString() };
  } catch (err) {
    if (err && err.name === 'AbortError') {
      throw new Error('云端 Webhook 写入超时（15s），请检查网络或代理设置。');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

const MAX_CHAT_HISTORY = 200;
const MAX_EPISODIC_ENTRIES = 500;
const MAX_EXTERNAL_IMPORT_ENTRIES = 80;
const MAX_ECOLOGY_APPS = 40;
const MAX_ECOLOGY_MUSIC = 25;
const MAX_ECOLOGY_FILES = 25;
const MAX_ECOLOGY_MOMENTS = 20;
const ECOLOGY_REBUILD_THROTTLE_MS = 3 * 60 * 1000;
const SELF_WRITE_IGNORE_MS = 1800;

const IGNORED_ECOLOGY_APPS = new Set([
  '',
  'desktop',
  'program manager',
  'shellexperiencehost',
  'searchhost',
  'lockapp',
  'unknown',
]);

const VALID_CATEGORIES = new Set([
  'profile',
  'preference',
  'project',
  'fact',
  'episode',
  'promise',
]);

const VALID_SOURCES = new Set(['chat', 'vision', 'manual', 'shared_import']);

const AFFECTION_LEVELS = [
  { level: 1, min: 0, title: '初遇星光' },
  { level: 2, min: 30, title: '闪烁星尘' },
  { level: 3, min: 80, title: '熟悉星语' },
  { level: 4, min: 160, title: '贴心星伴' },
  { level: 5, min: 280, title: '默契搭档' },
  { level: 6, min: 430, title: '璀璨心弦' },
  { level: 7, min: 600, title: '双子共振' },
  { level: 8, min: 800, title: '星河羁绊' },
  { level: 9, min: 1050, title: '永恒微光' },
  { level: 10, min: 1350, title: '灵魂星伴' },
];

function getLocalDateString(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getDateDiffDays(fromDateStr, toDateStr) {
  if (!fromDateStr || !toDateStr) return 0;
  const fromParts = fromDateStr.split('-').map(Number);
  const toParts = toDateStr.split('-').map(Number);
  if (fromParts.length !== 3 || toParts.length !== 3) return 0;
  const fromUtc = Date.UTC(fromParts[0], fromParts[1] - 1, fromParts[2]);
  const toUtc = Date.UTC(toParts[0], toParts[1] - 1, toParts[2]);
  return Math.round((toUtc - fromUtc) / 86400000);
}

function computeAffectionRank(affection) {
  const val = Math.max(0, Number(affection) || 0);
  let matched = AFFECTION_LEVELS[0];
  for (const tier of AFFECTION_LEVELS) {
    if (val >= tier.min) {
      matched = tier;
    } else {
      break;
    }
  }
  return {
    affectionLevel: matched.level,
    affectionTitle: matched.title,
  };
}

function clamp(value, min, max) {
  const num = Number(value);
  if (!Number.isFinite(num)) return min;
  return Math.max(min, Math.min(max, num));
}

function generateId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
}

function safeReadJson(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    if (!raw.trim()) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function safeWriteFile(filePath, content) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(tmpPath, content, 'utf8');
    fs.renameSync(tmpPath, filePath);
  } catch {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore temp cleanup failure
    }
    fs.writeFileSync(filePath, content, 'utf8');
  }
}

function safeWriteJson(filePath, data) {
  safeWriteFile(filePath, JSON.stringify(data, null, 2) + '\n');
}

function normalizeText(text) {
  return String(text || '')
    .replace(/^\s*[-*•]\s+/, '')
    .replace(/\[(?:置顶|pinned|重要|★+)\]\s*/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extracts English/alphanumeric tokens + CJK unigrams & bigrams for fast,
 * zero-dependency semantic overlap matching in both Chinese and English.
 */
function tokenizeForRetrieval(text) {
  const normalized = String(text || '').toLowerCase();
  const strongTokens = new Set();
  const weakTokens = new Set();

  // ASCII words & numbers
  const asciiMatches = normalized.match(/[a-z0-9_+#.-]{2,}/g);
  if (asciiMatches) {
    for (const word of asciiMatches) {
      strongTokens.add(word);
    }
  }

  // CJK contiguous runs -> bigrams (strong) + unigrams (weak)
  const cjkRuns = normalized.match(/[\u4e00-\u9fff\u3040-\u30ff]+/g);
  if (cjkRuns) {
    for (const run of cjkRuns) {
      for (let i = 0; i < run.length; i += 1) {
        weakTokens.add(run[i]);
        if (i + 1 < run.length) {
          strongTokens.add(run.slice(i, i + 2));
        }
      }
    }
  }

  return { strongTokens, weakTokens };
}

function computeSimilarity(a, b) {
  const na = normalizeText(a).toLowerCase();
  const nb = normalizeText(b).toLowerCase();
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.length >= 6 && nb.length >= 6 && (na.includes(nb) || nb.includes(na))) {
    const ratio = Math.min(na.length, nb.length) / Math.max(na.length, nb.length);
    if (ratio >= 0.65) return 0.9;
  }

  const ta = tokenizeForRetrieval(na);
  const tb = tokenizeForRetrieval(nb);
  const setA = ta.strongTokens.size > 0 ? ta.strongTokens : ta.weakTokens;
  const setB = tb.strongTokens.size > 0 ? tb.strongTokens : tb.weakTokens;
  if (setA.size === 0 || setB.size === 0) return 0;

  let inter = 0;
  for (const tok of setA) {
    if (setB.has(tok)) inter += 1;
  }
  const union = setA.size + setB.size - inter;
  return union > 0 ? inter / union : 0;
}

function inferCategoryFromHeading(heading) {
  const h = String(heading || '').toLowerCase();
  if (/画像|profile|identity|关于我|用户简介|背景/.test(h)) return 'profile';
  if (/偏好|习惯|preference|喜好|风格|taste/.test(h)) return 'preference';
  if (/项目|目标|project|goal|task|todo|计划|开发/.test(h)) return 'project';
  if (/约定|承诺|promise|rule|原则|规范/.test(h)) return 'promise';
  if (/回忆|日常|屏幕|轨迹|生态|互动|episode|memory|日记|diary/.test(h)) return 'episode';
  return 'fact';
}

function parseBulletMemoriesFromMarkdown(markdown, defaultSource = 'manual') {
  const lines = String(markdown || '').split(/\r?\n/);
  const results = [];
  let currentCategory = 'fact';

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (/^#{1,6}\s+/.test(line) || /^[1-9][.、]\s+\S+/.test(line)) {
      currentCategory = inferCategoryFromHeading(line);
      continue;
    }
    // Skip our own Append-Only GeminiPet sync log lines when reading back from live Google Doc
    if (/^\[\d{4}-\d{2}-\d{2}\s*\|\s*GeminiPet\]/i.test(line)) {
      continue;
    }
    const bulletMatch = line.match(/^[-*+•]\s+(.+)$/);
    if (!bulletMatch) continue;

    let body = bulletMatch[1].trim();
    if (
      !body ||
      /^[（(](?:暂无|期待|正在温柔观察)/.test(body) ||
      /^\[日记\s+\d{4}-\d{2}-\d{2}/.test(body)
    ) {
      continue;
    }

    // Skip metadata-only and auto-generated ecology summary lines so local/external sync never duplicates them
    if (
      /^(上次同步|最后更新|好感度|连续陪伴|用户称呼|伙伴昵称|记忆条目|常用桌面应用|常驻活跃时段|音乐与创作口味|投喂文件足迹|桌面互动统计|桌面互动瞬间|番茄专注成就|投喂小零食记录)\s*[:：]/.test(
        body
      )
    ) {
      continue;
    }

    let pinned = false;
    if (/^\[?(?:📌|置顶|pinned)\]?/i.test(body)) {
      pinned = true;
      body = body.replace(/^\[?(?:📌|置顶|pinned)\]?\s*/i, '').trim();
    }

    let category = currentCategory;
    const tagMatch = body.match(/^\[(profile|preference|project|fact|episode|promise)\]\s*/i);
    if (tagMatch) {
      category = tagMatch[1].toLowerCase();
      body = body.slice(tagMatch[0].length).trim();
    } else if (/^\[画像\]/.test(body)) {
      category = 'profile';
      body = body.replace(/^\[画像\]\s*/, '').trim();
    } else if (/^\[偏好\]/.test(body)) {
      category = 'preference';
      body = body.replace(/^\[偏好\]\s*/, '').trim();
    } else if (/^\[约定\]/.test(body)) {
      category = 'promise';
      body = body.replace(/^\[约定\]\s*/, '').trim();
    } else if (/^\[事实\]/.test(body)) {
      category = 'fact';
      body = body.replace(/^\[事实\]\s*/, '').trim();
    } else if (/^\[屏幕\]/.test(body)) {
      category = 'episode';
      body = body.replace(/^\[屏幕\]\s*/, '').trim();
    }

    // Strip trailing date stamp like (2026-04-01)
    body = body.replace(/\s*[（(]\d{4}-\d{2}-\d{2}[）)]\s*$/, '').trim();

    if (body.length < 3 || body.length > 360) continue;

    results.push({
      category: VALID_CATEGORIES.has(category) ? category : 'fact',
      content: body,
      importance: pinned ? 5 : 3,
      source: defaultSource,
      shared: true,
      pinned,
    });
  }

  return results;
}

function createDefaultVitals() {
  const nowIso = new Date().toISOString();
  const today = getLocalDateString();
  const rank = computeAffectionRank(20);
  return {
    mood: 80,
    affection: 20,
    affectionLevel: rank.affectionLevel,
    affectionTitle: rank.affectionTitle,
    energy: 90,
    curiosity: 75,
    boredom: 12,
    totalInteractions: 0,
    totalChats: 0,
    totalScreenObservations: 0,
    streakDays: 1,
    lastInteractionAt: nowIso,
    lastActiveDate: today,
  };
}

function createDefaultEcology() {
  return {
    favoriteApps: {},
    activeHours: {},
    musicTastes: [],
    droppedFiles: [],
    worldMoments: [],
    clipboardHelps: 0,
    focusStats: {
      totalSessions: 0,
      totalMinutes: 0,
      recent: [],
    },
    treatStats: {
      totalCount: 0,
      byTreat: {},
      recent: [],
    },
    updatedAt: new Date().toISOString(),
  };
}

function formatActiveHoursSummary(activeHours) {
  if (!activeHours || typeof activeHours !== 'object') return '';
  const bands = [
    { label: '清晨 (05:00-09:00)', hours: [5, 6, 7, 8], score: 0 },
    { label: '上午 (09:00-12:00)', hours: [9, 10, 11], score: 0 },
    { label: '午间 (12:00-14:00)', hours: [12, 13], score: 0 },
    { label: '下午 (14:00-18:00)', hours: [14, 15, 16, 17], score: 0 },
    { label: '傍晚夜场 (18:00-22:00)', hours: [18, 19, 20, 21], score: 0 },
    { label: '深夜夜猫子 (22:00-02:00)', hours: [22, 23, 0, 1], score: 0 },
    { label: '凌晨星守 (02:00-05:00)', hours: [2, 3, 4], score: 0 },
  ];

  for (const band of bands) {
    for (const h of band.hours) {
      const key = String(h).padStart(2, '0');
      const val = Number(activeHours[key]) || 0;
      if (val > 0) band.score += val;
    }
  }

  const ranked = bands.filter((b) => b.score > 0).sort((a, b) => b.score - a.score);
  if (ranked.length === 0) return '';
  return ranked
    .slice(0, 2)
    .map((b) => b.label)
    .join('、');
}

function createSharedMemoryService(projectRoot, configStore, onChange, onVitalsChange) {
  const rootDir = projectRoot || process.cwd();
  const memoryDir = path.join(rootDir, 'memory');
  const diariesDir = path.join(memoryDir, 'diaries');
  const sharedMarkdownPath = path.join(memoryDir, 'shared_memory.md');
  const episodicPath = path.join(memoryDir, 'episodic_memory.json');
  const diariesPath = path.join(memoryDir, 'diaries.json');
  const vitalsPath = path.join(memoryDir, 'vitals.json');
  const chatHistoryPath = path.join(memoryDir, 'chat_history.json');
  const ecologyPath = path.join(memoryDir, 'desktop_ecology.json');
  const cloudSyncStatePath = path.join(memoryDir, 'cloud_sync_state.json');

  fs.mkdirSync(memoryDir, { recursive: true });
  fs.mkdirSync(diariesDir, { recursive: true });

  const vitalsListeners = new Set();
  if (typeof onVitalsChange === 'function') {
    vitalsListeners.add(onVitalsChange);
  }

  // Load persisted data
  let entries = [];
  const rawEntries = safeReadJson(episodicPath, []);
  if (Array.isArray(rawEntries)) {
    entries = rawEntries
      .filter((item) => item && typeof item.content === 'string' && item.content.trim())
      .map((item) => ({
        id: typeof item.id === 'string' && item.id ? item.id : generateId('mem'),
        category: VALID_CATEGORIES.has(item.category) ? item.category : 'fact',
        content: normalizeText(item.content),
        importance: clamp(Math.round(Number(item.importance) || 3), 1, 5),
        createdAt: typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString(),
        updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : new Date().toISOString(),
        source: VALID_SOURCES.has(item.source) ? item.source : 'chat',
        shared: item.shared !== undefined ? Boolean(item.shared) : true,
        pinned: Boolean(item.pinned),
      }));
  }

  let diaries = [];
  const rawDiaries = safeReadJson(diariesPath, []);
  if (Array.isArray(rawDiaries)) {
    diaries = rawDiaries
      .filter((d) => d && typeof d.date === 'string' && typeof d.summary === 'string')
      .map((d) => ({
        date: d.date,
        summary: d.summary,
        moodTag: typeof d.moodTag === 'string' ? d.moodTag : '星光平静',
        highlights: Array.isArray(d.highlights)
          ? d.highlights.filter((h) => typeof h === 'string' && h.trim())
          : [],
        updatedAt: typeof d.updatedAt === 'string' ? d.updatedAt : new Date().toISOString(),
      }))
      .sort((a, b) => b.date.localeCompare(a.date));
  }

  const baseVitals = createDefaultVitals();
  const rawVitals = safeReadJson(vitalsPath, null);
  let vitals = {
    ...baseVitals,
    ...(rawVitals && typeof rawVitals === 'object' ? rawVitals : {}),
  };
  {
    const rank = computeAffectionRank(vitals.affection);
    vitals.affectionLevel = rank.affectionLevel;
    vitals.affectionTitle = rank.affectionTitle;
    vitals.mood = clamp(Math.round(vitals.mood), 0, 100);
    vitals.energy = clamp(Math.round(vitals.energy), 0, 100);
    vitals.curiosity = clamp(Math.round(vitals.curiosity), 0, 100);
    vitals.boredom = clamp(Math.round(vitals.boredom), 0, 100);
    vitals.affection = Math.max(0, Math.round(vitals.affection));
    vitals.streakDays = Math.max(1, Math.round(Number(vitals.streakDays) || 1));
    // Reconcile daily streak on startup
    const today = getLocalDateString();
    const diff = getDateDiffDays(vitals.lastActiveDate, today);
    if (diff === 1) {
      vitals.streakDays += 1;
      vitals.lastActiveDate = today;
    } else if (diff > 1) {
      vitals.streakDays = 1;
      vitals.lastActiveDate = today;
    }
  }

  let chatHistory = [];
  const rawHistory = safeReadJson(chatHistoryPath, []);
  if (Array.isArray(rawHistory)) {
    chatHistory = rawHistory
      .filter((m) => m && typeof m.text === 'string' && typeof m.role === 'string')
      .slice(-MAX_CHAT_HISTORY);
  }

  let ecology = createDefaultEcology();
  const rawEcology = safeReadJson(ecologyPath, null);
  if (rawEcology && typeof rawEcology === 'object') {
    if (rawEcology.favoriteApps && typeof rawEcology.favoriteApps === 'object') {
      ecology.favoriteApps = { ...rawEcology.favoriteApps };
    }
    if (rawEcology.activeHours && typeof rawEcology.activeHours === 'object') {
      ecology.activeHours = { ...rawEcology.activeHours };
    }
    if (Array.isArray(rawEcology.musicTastes)) {
      ecology.musicTastes = rawEcology.musicTastes
        .filter((m) => m && typeof m.title === 'string' && m.title.trim())
        .slice(0, MAX_ECOLOGY_MUSIC);
    }
    if (Array.isArray(rawEcology.droppedFiles)) {
      ecology.droppedFiles = rawEcology.droppedFiles
        .filter((f) => f && typeof f.fileName === 'string' && f.fileName.trim())
        .slice(0, MAX_ECOLOGY_FILES);
    }
    if (Array.isArray(rawEcology.worldMoments)) {
      ecology.worldMoments = rawEcology.worldMoments
        .filter((w) => w && typeof w.eventType === 'string' && w.eventType.trim())
        .slice(0, MAX_ECOLOGY_MOMENTS);
    }
    ecology.clipboardHelps = Math.max(0, Math.round(Number(rawEcology.clipboardHelps) || 0));
    if (rawEcology.focusStats && typeof rawEcology.focusStats === 'object') {
      ecology.focusStats = {
        totalSessions: Math.max(0, Math.round(Number(rawEcology.focusStats.totalSessions) || 0)),
        totalMinutes: Math.max(0, Math.round(Number(rawEcology.focusStats.totalMinutes) || 0)),
        recent: Array.isArray(rawEcology.focusStats.recent)
          ? rawEcology.focusStats.recent
              .filter((s) => s && Number(s.minutes) > 0)
              .slice(0, 15)
          : [],
      };
    }
    if (rawEcology.treatStats && typeof rawEcology.treatStats === 'object') {
      ecology.treatStats = {
        totalCount: Math.max(0, Math.round(Number(rawEcology.treatStats.totalCount) || 0)),
        byTreat:
          rawEcology.treatStats.byTreat && typeof rawEcology.treatStats.byTreat === 'object'
            ? { ...rawEcology.treatStats.byTreat }
            : {},
        recent: Array.isArray(rawEcology.treatStats.recent)
          ? rawEcology.treatStats.recent
              .filter((t) => t && typeof t.treatId === 'string')
              .slice(0, 15)
          : [],
      };
    }
    if (typeof rawEcology.updatedAt === 'string') {
      ecology.updatedAt = rawEcology.updatedAt;
    }
  }

  let lastEcologyMarkdownSyncAt = 0;

  const rawCloudState = safeReadJson(cloudSyncStatePath, null);
  let lastSyncedAt =
    rawCloudState && typeof rawCloudState.lastSyncedAt === 'string'
      ? rawCloudState.lastSyncedAt
      : null;
  let lastCloudError = null;
  let lastCloudErrorMode = '';
  let lastCloudErrorTarget = '';
  let lastCloudSyncOk = Boolean(rawCloudState && rawCloudState.lastSyncOk);
  let lastCloudSyncMode =
    rawCloudState && typeof rawCloudState.lastSyncMode === 'string'
      ? rawCloudState.lastSyncMode
      : '';
  let lastCloudSyncTarget =
    rawCloudState && typeof rawCloudState.lastSyncTarget === 'string'
      ? rawCloudState.lastSyncTarget
      : '';
  let cachedAutoDiscoveredPath = null;
  let autoDiscoverCheckedAt = 0;
  let cachedRcloneAvailable = false;
  let rcloneCheckedAt = 0;
  let cloudBgPushTimer = null;
  let cloudSyncInFlight = null;

  let externalNotesExcerpt = '';
  let externalWatcher = null;
  let watchedDir = null;
  let watchedTargetFile = null;
  let watchDebounceTimer = null;
  let lastSelfWriteAt = 0;

  function persistCloudSyncState() {
    try {
      safeWriteJson(cloudSyncStatePath, {
        lastSyncedAt,
        lastSyncMode: lastCloudSyncMode,
        lastSyncTarget: lastCloudSyncTarget,
        lastSyncOk: lastCloudSyncOk,
        updatedAt: new Date().toISOString(),
      });
    } catch {
      // ignore non-critical sync state persistence failure
    }
  }

  function getCfg() {
    return configStore ? configStore.getConfig() : {
      userName: '主人',
      petName: 'Gemini娘',
      sharedMemoryEnabled: true,
      sharedMemorySyncPath: '',
      externalSharedMemoryPath: '',
      cloudMemoryWebhookUrl: '',
      cloudMemoryWebhookSecret: '',
      cloudMemoryRcloneRemote: '',
    };
  }

  function getConfiguredLocalPathRaw(cfg) {
    const ext = typeof cfg.externalSharedMemoryPath === 'string' ? cfg.externalSharedMemoryPath.trim() : '';
    const legacy = typeof cfg.sharedMemorySyncPath === 'string' ? cfg.sharedMemorySyncPath.trim() : '';
    return ext || legacy || '';
  }

  function getAutoDiscoveredLocalPath(force = false) {
    const nowMs = Date.now();
    if (!force && nowMs - autoDiscoverCheckedAt < AUTO_DISCOVER_CACHE_MS) {
      return cachedAutoDiscoveredPath;
    }
    autoDiscoverCheckedAt = nowMs;
    cachedAutoDiscoveredPath = discoverLocalCloudMemoryPath();
    return cachedAutoDiscoveredPath;
  }

  function resolveEffectiveLocalExternalFile(cfg, forceDiscover = false) {
    const configuredRaw = getConfiguredLocalPathRaw(cfg);
    if (configuredRaw) {
      return {
        path: resolveExternalSyncFile(configuredRaw),
        autoDiscovered: false,
      };
    }
    const discovered = getAutoDiscoveredLocalPath(forceDiscover);
    if (discovered) {
      return {
        path: discovered,
        autoDiscovered: true,
      };
    }
    return {
      path: null,
      autoDiscovered: false,
    };
  }

  function resolveActiveCloudSyncTarget(cfg, { preferLocalFile = false, forceDiscover = false } = {}) {
    const localInfo = resolveEffectiveLocalExternalFile(cfg, forceDiscover);
    const webhookUrl = isValidHttpUrl(cfg.cloudMemoryWebhookUrl)
      ? cfg.cloudMemoryWebhookUrl.trim()
      : '';
    const rcloneRemote = isValidRcloneRemote(cfg.cloudMemoryRcloneRemote)
      ? cfg.cloudMemoryRcloneRemote.trim()
      : '';

    if (preferLocalFile && localInfo.path) {
      return {
        mode: 'local_file',
        target: localInfo.path,
        autoDiscovered: localInfo.autoDiscovered,
      };
    }
    if (webhookUrl) {
      return {
        mode: 'webhook',
        target: webhookUrl,
        autoDiscovered: false,
      };
    }
    if (rcloneRemote) {
      return {
        mode: 'rclone',
        target: rcloneRemote,
        autoDiscovered: false,
      };
    }
    if (localInfo.path) {
      return {
        mode: 'local_file',
        target: localInfo.path,
        autoDiscovered: localInfo.autoDiscovered,
      };
    }
    return {
      mode: 'local_only',
      target: sharedMarkdownPath,
      autoDiscovered: false,
    };
  }

  async function refreshRcloneAvailability(force = false) {
    const nowMs = Date.now();
    if (!force && rcloneCheckedAt > 0 && nowMs - rcloneCheckedAt < RCLONE_CHECK_CACHE_MS) {
      return cachedRcloneAvailable;
    }
    rcloneCheckedAt = nowMs;
    cachedRcloneAvailable = await probeRcloneBinary();
    return cachedRcloneAvailable;
  }

  function getCloudSyncStatus({ forceDiscover = false } = {}) {
    const cfg = getCfg();
    const active = resolveActiveCloudSyncTarget(cfg, { forceDiscover });
    const autoDiscoveredPath = getAutoDiscoveredLocalPath(false) || '';
    const scopedError =
      lastCloudError &&
      lastCloudErrorMode === active.mode &&
      lastCloudErrorTarget === (active.target || '')
        ? lastCloudError
        : null;
    let connected = false;
    if (cfg.sharedMemoryEnabled) {
      if (active.mode === 'local_file') {
        connected = Boolean(active.target && fs.existsSync(active.target));
      } else if (active.mode === 'webhook' || active.mode === 'rclone') {
        connected = Boolean(
          lastCloudSyncOk &&
            !scopedError &&
            lastCloudSyncMode === active.mode &&
            lastCloudSyncTarget === active.target
        );
      }
    }
    return {
      mode: active.mode,
      connected,
      target: active.target || '',
      lastSyncedAt,
      lastError: scopedError,
      appsScriptTemplate: GOOGLE_DRIVE_SYNC_SCRIPT_TEMPLATE,
      liveMasterMemoryDocId: LIVE_MASTER_MEMORY_DOC_ID,
      autoDiscoveredPath,
      rcloneAvailable: cachedRcloneAvailable,
    };
  }

  function resolveExternalSyncFile(rawPath) {
    const trimmed = typeof rawPath === 'string' ? rawPath.trim() : '';
    if (!trimmed) return null;
    try {
      const normalized = path.resolve(trimmed);
      if (fs.existsSync(normalized)) {
        const stat = fs.statSync(normalized);
        if (stat.isDirectory()) {
          const masterPath = path.join(normalized, 'Master_Memory.md');
          if (fs.existsSync(masterPath)) return masterPath;
          const aiSharedPath = path.join(normalized, 'AI_Shared_Memory.md');
          if (fs.existsSync(aiSharedPath)) return aiSharedPath;
          return masterPath;
        }
        return normalized;
      }
      if (trimmed.endsWith('/') || trimmed.endsWith('\\') || !path.extname(normalized)) {
        return path.join(normalized, 'Master_Memory.md');
      }
      return normalized;
    } catch {
      return null;
    }
  }

  function emitMemoryChange() {
    if (typeof onChange === 'function') {
      try {
        onChange(getSnapshot());
      } catch {
        // ignore listener failure
      }
    }
  }

  function emitVitalsChange() {
    const copy = getVitals();
    for (const listener of vitalsListeners) {
      try {
        listener(copy);
      } catch {
        // ignore listener failure
      }
    }
  }

  function persistEntries() {
    safeWriteJson(episodicPath, entries);
  }

  function persistDiaries() {
    safeWriteJson(diariesPath, diaries);
  }

  function persistVitals() {
    safeWriteJson(vitalsPath, vitals);
  }

  function persistChatHistory() {
    safeWriteJson(chatHistoryPath, chatHistory);
  }

  function persistEcology() {
    safeWriteJson(ecologyPath, ecology);
  }

  function getEcologyProfile() {
    const topApps = Object.entries(ecology.favoriteApps || {})
      .map(([appName, stat]) => ({
        appName,
        category: (stat && stat.category) || 'system',
        minutes: Math.max(0, Math.round(Number(stat && stat.minutes) || 0)),
        count: Math.max(0, Math.round(Number(stat && stat.count) || 0)),
        lastSeenAt: (stat && stat.lastSeenAt) || '',
      }))
      .sort((a, b) => {
        if (b.minutes !== a.minutes) return b.minutes - a.minutes;
        if (b.count !== a.count) return b.count - a.count;
        return String(b.lastSeenAt).localeCompare(String(a.lastSeenAt));
      })
      .slice(0, 8);

    const peakHoursSummary = formatActiveHoursSummary(ecology.activeHours);
    const focusStats = ecology.focusStats || { totalSessions: 0, totalMinutes: 0, recent: [] };
    const treatStats = ecology.treatStats || { totalCount: 0, byTreat: {}, recent: [] };
    const favoriteTreats = Object.values(treatStats.byTreat || {})
      .filter((t) => t && typeof t.treatId === 'string')
      .map((t) => ({
        treatId: t.treatId,
        treatName: t.treatName || t.treatId,
        count: Math.max(0, Math.round(Number(t.count) || 0)),
        lastFedAt: t.lastFedAt || '',
      }))
      .sort((a, b) => {
        if (b.count !== a.count) return b.count - a.count;
        return String(b.lastFedAt).localeCompare(String(a.lastFedAt));
      });

    return {
      topApps,
      peakHoursSummary,
      activeHours: { ...(ecology.activeHours || {}) },
      musicTastes: (ecology.musicTastes || []).map((m) => ({ ...m })),
      droppedFiles: (ecology.droppedFiles || []).map((f) => ({ ...f })),
      worldMoments: (ecology.worldMoments || []).map((w) => ({ ...w })),
      clipboardHelps: ecology.clipboardHelps || 0,
      focusStats: {
        totalSessions: focusStats.totalSessions || 0,
        totalMinutes: focusStats.totalMinutes || 0,
        recent: (focusStats.recent || []).map((s) => ({ ...s })),
      },
      treatStats: {
        totalCount: treatStats.totalCount || 0,
        favoriteTreats,
        recent: (treatStats.recent || []).map((t) => ({ ...t })),
      },
      updatedAt: ecology.updatedAt,
    };
  }

  function maybeRefreshEcologyMarkdown(force = false) {
    const nowMs = Date.now();
    if (!force && nowMs - lastEcologyMarkdownSyncAt < ECOLOGY_REBUILD_THROTTLE_MS) {
      return;
    }
    lastEcologyMarkdownSyncAt = nowMs;
    rebuildLocalMarkdown();
    syncExternalSilentlyIfConfigured();
    emitMemoryChange();
  }

  function recordAppActivity({ appName, category = 'system', minutesDelta = 1, hour } = {}) {
    const cfg = getCfg();
    if (!cfg.sharedMemoryEnabled || cfg.privacyBlindfold) return getEcologyProfile();

    const cleanApp = normalizeText(appName).slice(0, 64);
    if (!cleanApp || IGNORED_ECOLOGY_APPS.has(cleanApp.toLowerCase())) {
      return getEcologyProfile();
    }

    const hadAnyApps = Object.keys(ecology.favoriteApps).length > 0;
    const safeMin = Math.max(0, Math.min(30, Number(minutesDelta) || 0));
    const nowIso = new Date().toISOString();
    const prev = ecology.favoriteApps[cleanApp] || {
      count: 0,
      minutes: 0,
      category: 'system',
      lastSeenAt: nowIso,
    };
    ecology.favoriteApps[cleanApp] = {
      count: (prev.count || 0) + 1,
      minutes: Number(((prev.minutes || 0) + safeMin).toFixed(1)),
      category: typeof category === 'string' && category ? category : prev.category || 'system',
      lastSeenAt: nowIso,
    };

    // Prune favoriteApps to keep JSON bounded
    const keys = Object.keys(ecology.favoriteApps);
    if (keys.length > MAX_ECOLOGY_APPS) {
      const sorted = keys.sort((a, b) => {
        const sa = ecology.favoriteApps[a];
        const sb = ecology.favoriteApps[b];
        if ((sb.minutes || 0) !== (sa.minutes || 0)) return (sb.minutes || 0) - (sa.minutes || 0);
        return String(sb.lastSeenAt || '').localeCompare(String(sa.lastSeenAt || ''));
      });
      const nextMap = {};
      for (const k of sorted.slice(0, MAX_ECOLOGY_APPS)) {
        nextMap[k] = ecology.favoriteApps[k];
      }
      ecology.favoriteApps = nextMap;
    }

    const safeHour =
      typeof hour === 'number' && Number.isFinite(hour)
        ? ((Math.floor(hour) % 24) + 24) % 24
        : new Date().getHours();
    const hourKey = String(safeHour).padStart(2, '0');
    ecology.activeHours[hourKey] =
      (Number(ecology.activeHours[hourKey]) || 0) + Math.max(1, Math.round(safeMin || 1));

    ecology.updatedAt = nowIso;
    persistEcology();
    maybeRefreshEcologyMarkdown(!hadAnyApps);
    return getEcologyProfile();
  }

  function recordMusicTaste({ title, appName = '' } = {}) {
    const cfg = getCfg();
    if (!cfg.sharedMemoryEnabled) return getEcologyProfile();

    const cleanTitle = normalizeText(title).slice(0, 120);
    if (!cleanTitle || cleanTitle.length < 2) return getEcologyProfile();

    const cleanApp = normalizeText(appName).slice(0, 48);
    const nowIso = new Date().toISOString();
    const lowerTitle = cleanTitle.toLowerCase();

    const existing = ecology.musicTastes.find(
      (item) => String(item.title || '').toLowerCase() === lowerTitle
    );
    if (existing) {
      existing.count = (existing.count || 1) + 1;
      existing.lastPlayedAt = nowIso;
      if (cleanApp) existing.appName = cleanApp;
    } else {
      ecology.musicTastes.unshift({
        title: cleanTitle,
        appName: cleanApp,
        count: 1,
        lastPlayedAt: nowIso,
      });
    }

    ecology.musicTastes.sort((a, b) => {
      if ((b.count || 1) !== (a.count || 1)) return (b.count || 1) - (a.count || 1);
      return String(b.lastPlayedAt || '').localeCompare(String(a.lastPlayedAt || ''));
    });
    ecology.musicTastes = ecology.musicTastes.slice(0, MAX_ECOLOGY_MUSIC);
    ecology.updatedAt = nowIso;

    persistEcology();
    maybeRefreshEcologyMarkdown(true);
    return getEcologyProfile();
  }

  function recordDroppedFile({ fileName, kind = 'file', summary = '' } = {}) {
    const cfg = getCfg();
    if (!cfg.sharedMemoryEnabled) return getEcologyProfile();

    const cleanName = normalizeText(fileName).slice(0, 120);
    if (!cleanName) return getEcologyProfile();

    const cleanKind = normalizeText(kind).slice(0, 32) || 'file';
    const cleanSummary = normalizeText(summary).slice(0, 140);
    const nowIso = new Date().toISOString();

    const idx = ecology.droppedFiles.findIndex(
      (item) => String(item.fileName || '').toLowerCase() === cleanName.toLowerCase()
    );
    const record = {
      fileName: cleanName,
      kind: cleanKind,
      summary: cleanSummary,
      droppedAt: nowIso,
    };
    if (idx >= 0) {
      ecology.droppedFiles.splice(idx, 1);
    }
    ecology.droppedFiles.unshift(record);
    ecology.droppedFiles = ecology.droppedFiles.slice(0, MAX_ECOLOGY_FILES);
    ecology.updatedAt = nowIso;

    persistEcology();
    maybeRefreshEcologyMarkdown(true);
    return getEcologyProfile();
  }

  function recordWorldMoment({ eventType, label = '', note = '', incrementClipboardHelp = false } = {}) {
    const cfg = getCfg();
    if (!cfg.sharedMemoryEnabled) return getEcologyProfile();

    const cleanType = normalizeText(eventType).slice(0, 48);
    if (!cleanType) return getEcologyProfile();

    const cleanLabel = normalizeText(label).slice(0, 48) || cleanType;
    const cleanNote = normalizeText(note).slice(0, 140);
    const nowIso = new Date().toISOString();

    if (incrementClipboardHelp || cleanType === 'clipboard_help') {
      ecology.clipboardHelps = (ecology.clipboardHelps || 0) + 1;
    }

    const existing = ecology.worldMoments.find((m) => m.eventType === cleanType);
    const isNew = !existing;
    if (existing) {
      existing.count = (existing.count || 1) + 1;
      existing.label = cleanLabel;
      existing.lastAt = nowIso;
      if (cleanNote) existing.note = cleanNote;
    } else {
      ecology.worldMoments.unshift({
        eventType: cleanType,
        label: cleanLabel,
        count: 1,
        lastAt: nowIso,
        ...(cleanNote ? { note: cleanNote } : {}),
      });
    }

    ecology.worldMoments.sort((a, b) =>
      String(b.lastAt || '').localeCompare(String(a.lastAt || ''))
    );
    ecology.worldMoments = ecology.worldMoments.slice(0, MAX_ECOLOGY_MOMENTS);
    ecology.updatedAt = nowIso;

    persistEcology();
    maybeRefreshEcologyMarkdown(isNew || Boolean(cleanNote) || Boolean(incrementClipboardHelp));
    return getEcologyProfile();
  }

  function recordFocusCompleted({ minutes = 25, label = '' } = {}) {
    const cfg = getCfg();
    if (!cfg.sharedMemoryEnabled) return getEcologyProfile();

    const safeMin = Math.max(1, Math.min(480, Math.round(Number(minutes) || 25)));
    const cleanLabel = normalizeText(label).slice(0, 80) || '深度专注';
    const nowIso = new Date().toISOString();

    if (!ecology.focusStats || typeof ecology.focusStats !== 'object') {
      ecology.focusStats = { totalSessions: 0, totalMinutes: 0, recent: [] };
    }
    ecology.focusStats.totalSessions = (ecology.focusStats.totalSessions || 0) + 1;
    ecology.focusStats.totalMinutes = (ecology.focusStats.totalMinutes || 0) + safeMin;
    ecology.focusStats.recent = Array.isArray(ecology.focusStats.recent)
      ? ecology.focusStats.recent
      : [];
    ecology.focusStats.recent.unshift({
      minutes: safeMin,
      label: cleanLabel,
      completedAt: nowIso,
    });
    ecology.focusStats.recent = ecology.focusStats.recent.slice(0, 15);
    ecology.updatedAt = nowIso;

    persistEcology();
    maybeRefreshEcologyMarkdown(true);
    return getEcologyProfile();
  }

  function recordTreatFed({ treatId = '', treatName = '' } = {}) {
    const cfg = getCfg();
    if (!cfg.sharedMemoryEnabled) return getEcologyProfile();

    const cleanId = normalizeText(treatId).slice(0, 48);
    if (!cleanId) return getEcologyProfile();
    const cleanName = normalizeText(treatName).slice(0, 48) || cleanId;
    const nowIso = new Date().toISOString();

    if (!ecology.treatStats || typeof ecology.treatStats !== 'object') {
      ecology.treatStats = { totalCount: 0, byTreat: {}, recent: [] };
    }
    if (!ecology.treatStats.byTreat || typeof ecology.treatStats.byTreat !== 'object') {
      ecology.treatStats.byTreat = {};
    }
    ecology.treatStats.totalCount = (ecology.treatStats.totalCount || 0) + 1;
    const prev = ecology.treatStats.byTreat[cleanId] || {
      treatId: cleanId,
      treatName: cleanName,
      count: 0,
      lastFedAt: nowIso,
    };
    ecology.treatStats.byTreat[cleanId] = {
      treatId: cleanId,
      treatName: cleanName,
      count: (prev.count || 0) + 1,
      lastFedAt: nowIso,
    };
    ecology.treatStats.recent = Array.isArray(ecology.treatStats.recent)
      ? ecology.treatStats.recent
      : [];
    ecology.treatStats.recent.unshift({
      treatId: cleanId,
      treatName: cleanName,
      fedAt: nowIso,
    });
    ecology.treatStats.recent = ecology.treatStats.recent.slice(0, 15);
    ecology.updatedAt = nowIso;

    persistEcology();
    maybeRefreshEcologyMarkdown(true);
    return getEcologyProfile();
  }

  function formatEntryBullet(entry, showTag = false) {
    const pinPrefix = entry.pinned ? '[置顶] ' : '';
    let tagPrefix = '';
    if (showTag) {
      if (entry.category === 'profile') tagPrefix = '[画像] ';
      else if (entry.category === 'preference') tagPrefix = '[偏好] ';
      else if (entry.category === 'promise') tagPrefix = '[约定] ';
      else if (entry.category === 'fact') tagPrefix = '[事实] ';
    }
    const dateStamp = (entry.updatedAt || entry.createdAt || '').slice(0, 10);
    const suffix = dateStamp ? ` (${dateStamp})` : '';
    return `- ${pinPrefix}${tagPrefix}${entry.content}${suffix}`;
  }

  function buildSharedMemoryMarkdown({ forExternalBlock = false } = {}) {
    const cfg = getCfg();
    const petName = cfg.petName || 'Gemini娘';
    const userName = cfg.userName || '主人';
    const syncTimeStr = new Date().toLocaleString('zh-CN', { hour12: false });

    const sharedEntries = entries.filter((e) => e.shared !== false);
    const sortEntries = (list) =>
      [...list].sort((a, b) => {
        if (Boolean(b.pinned) !== Boolean(a.pinned)) return b.pinned ? 1 : -1;
        if (b.importance !== a.importance) return b.importance - a.importance;
        return String(b.updatedAt).localeCompare(String(a.updatedAt));
      });

    const profilePref = sortEntries(
      sharedEntries.filter((e) => e.category === 'profile' || e.category === 'preference')
    );
    const projects = sortEntries(sharedEntries.filter((e) => e.category === 'project'));
    const factsPromises = sortEntries(
      sharedEntries.filter((e) => e.category === 'promise' || e.category === 'fact')
    );
    const sharedEpisodes = sortEntries(
      sharedEntries.filter((e) => e.category === 'episode' && e.source !== 'vision')
    ).slice(0, 40);
    const screenEpisodes = sortEntries(
      sharedEntries.filter((e) => e.category === 'episode' && e.source === 'vision')
    ).slice(0, 25);

    const lines = [];
    if (forExternalBlock) {
      lines.push(`## ${petName} · 桌面星伴共享记忆`);
    } else {
      lines.push(`# ${petName} · 共享记忆档案 (AI Shared Memory)`);
    }
    lines.push('');
    lines.push(`> - 用户称呼：${userName} | 伙伴昵称：${petName}`);
    lines.push(
      `> - 好感度：Lv.${vitals.affectionLevel} ${vitals.affectionTitle} (${vitals.affection}) | 连续陪伴：${vitals.streakDays} 天`
    );
    lines.push(`> - 上次同步：${syncTimeStr} | 共享记忆条目：${sharedEntries.length}`);
    lines.push('');

    lines.push('## 用户画像与偏好');
    if (profilePref.length === 0) {
      lines.push('- （暂无记录，多和 Gemini娘 聊聊天就会慢慢记住你哦）');
    } else {
      for (const e of profilePref) {
        lines.push(formatEntryBullet(e, true));
      }
    }
    lines.push('');

    lines.push('## 进行中的项目与目标');
    if (projects.length === 0) {
      lines.push('- （暂无记录）');
    } else {
      for (const e of projects) {
        lines.push(formatEntryBullet(e, false));
      }
    }
    lines.push('');

    lines.push('## 重要约定与事实');
    if (factsPromises.length === 0) {
      lines.push('- （暂无记录）');
    } else {
      for (const e of factsPromises) {
        lines.push(formatEntryBullet(e, true));
      }
    }
    lines.push('');

    lines.push(`## 与 ${petName} 的共同回忆`);
    if (sharedEpisodes.length === 0) {
      lines.push('- （期待一起创造第一段星光回忆～）');
    } else {
      for (const e of sharedEpisodes) {
        lines.push(formatEntryBullet(e, false));
      }
    }
    lines.push('');

    const ecoProfile = getEcologyProfile();
    const hasEcologyData =
      ecoProfile.topApps.length > 0 ||
      Boolean(ecoProfile.peakHoursSummary) ||
      ecoProfile.musicTastes.length > 0 ||
      ecoProfile.droppedFiles.length > 0 ||
      ecoProfile.worldMoments.length > 0 ||
      ecoProfile.clipboardHelps > 0 ||
      (ecoProfile.focusStats && ecoProfile.focusStats.totalSessions > 0) ||
      (ecoProfile.treatStats && ecoProfile.treatStats.totalCount > 0);

    lines.push('## 桌面生态习惯与互动记录');
    if (!hasEcologyData) {
      lines.push('- （正在温柔观察你的日常使用节奏，多一起工作、听歌或拖放文件给我就会慢慢丰满起来哦）');
    } else {
      if (ecoProfile.topApps.length > 0) {
        const appStr = ecoProfile.topApps
          .slice(0, 6)
          .map((a) => (a.minutes >= 1 ? `${a.appName} (约 ${a.minutes} 分钟)` : `${a.appName} (${a.count} 次)`))
          .join(' · ');
        lines.push(`- 常用桌面应用：${appStr}`);
      }
      if (ecoProfile.peakHoursSummary) {
        lines.push(`- 常驻活跃时段：${ecoProfile.peakHoursSummary}`);
      }
      if (ecoProfile.musicTastes.length > 0) {
        const musicStr = ecoProfile.musicTastes
          .slice(0, 6)
          .map((m) => (m.count > 1 ? `「${m.title}」(${m.count}次)` : `「${m.title}」`))
          .join(' · ');
        lines.push(`- 音乐与创作口味：${musicStr}`);
      }
      if (ecoProfile.focusStats && ecoProfile.focusStats.totalSessions > 0) {
        const recentFocus = ecoProfile.focusStats.recent[0];
        const recentText = recentFocus
          ? `（最近：「${recentFocus.label}」${recentFocus.minutes} 分钟）`
          : '';
        lines.push(
          `- 番茄专注成就：累计并肩完成 ${ecoProfile.focusStats.totalSessions} 次共 ${ecoProfile.focusStats.totalMinutes} 分钟${recentText}`
        );
      }
      if (ecoProfile.treatStats && ecoProfile.treatStats.totalCount > 0) {
        const treatBreakdown = (ecoProfile.treatStats.favoriteTreats || [])
          .slice(0, 4)
          .map((t) => `${t.treatName} ${t.count} 次`)
          .join(' · ');
        lines.push(
          `- 投喂小零食记录：累计收到 ${ecoProfile.treatStats.totalCount} 次投喂${treatBreakdown ? `（${treatBreakdown}）` : ''}`
        );
      }
      if (ecoProfile.droppedFiles.length > 0) {
        for (const f of ecoProfile.droppedFiles.slice(0, 5)) {
          const stamp = (f.droppedAt || '').slice(0, 10);
          const desc = f.summary ? ` — ${f.summary}` : '';
          lines.push(`- 投喂文件足迹：\`${f.fileName}\` [${f.kind}]${desc}${stamp ? ` (${stamp})` : ''}`);
        }
      }
      if (ecoProfile.worldMoments.length > 0 || ecoProfile.clipboardHelps > 0) {
        const statsParts = [];
        if (ecoProfile.clipboardHelps > 0) {
          statsParts.push(`剪贴板排错支援 ${ecoProfile.clipboardHelps} 次`);
        }
        for (const m of ecoProfile.worldMoments.slice(0, 5)) {
          if (m.eventType === 'clipboard_help') continue;
          statsParts.push(`${m.label} ${m.count} 次`);
        }
        if (statsParts.length > 0) {
          lines.push(`- 桌面互动统计：${statsParts.join(' · ')}`);
        }
        const notableMoments = ecoProfile.worldMoments.filter((m) => m.note).slice(0, 3);
        for (const m of notableMoments) {
          const stamp = (m.lastAt || '').slice(0, 10);
          lines.push(`- 桌面互动瞬间：[${m.label}] ${m.note}${stamp ? ` (${stamp})` : ''}`);
        }
      }
    }
    lines.push('');

    lines.push('## 最近日常与屏幕轨迹');
    if (screenEpisodes.length === 0 && diaries.length === 0) {
      lines.push('- （暂无屏幕观察或日记记录）');
    } else {
      for (const e of screenEpisodes) {
        lines.push(`- [屏幕] ${e.content} (${(e.updatedAt || '').slice(0, 10)})`);
      }
      for (const d of diaries.slice(0, 5)) {
        lines.push(`- [日记 ${d.date} · ${d.moodTag}] ${d.summary}`);
      }
    }
    lines.push('');

    return lines.join('\n');
  }

  function rebuildLocalMarkdown() {
    const md = buildSharedMemoryMarkdown({ forExternalBlock: false });
    safeWriteFile(sharedMarkdownPath, md);
    return md;
  }

  function readLocalMarkdown() {
    try {
      if (fs.existsSync(sharedMarkdownPath)) {
        return fs.readFileSync(sharedMarkdownPath, 'utf8');
      }
    } catch {
      // fallback to rebuild
    }
    return rebuildLocalMarkdown();
  }

  function upsertMemoryInternal(input, { skipRebuild = false } = {}) {
    const content = normalizeText(input && input.content);
    if (!content) return null;

    const category = VALID_CATEGORIES.has(input.category) ? input.category : 'fact';
    const importance = clamp(Math.round(Number(input.importance) || 3), 1, 5);
    const source = VALID_SOURCES.has(input.source) ? input.source : 'chat';
    const shared = input.shared !== undefined ? Boolean(input.shared) : true;
    const pinned = input.pinned !== undefined ? Boolean(input.pinned) : undefined;
    const nowIso = new Date().toISOString();

    // Deduplicate against similar existing memories
    let bestMatch = null;
    let bestSim = 0;
    for (const existing of entries) {
      const sim = computeSimilarity(existing.content, content);
      const threshold = existing.category === category ? 0.72 : 0.85;
      if (sim >= threshold && sim > bestSim) {
        bestSim = sim;
        bestMatch = existing;
      }
    }

    let resultEntry;
    if (bestMatch) {
      if (content.length > bestMatch.content.length && content.length <= 360) {
        bestMatch.content = content;
      }
      bestMatch.importance = Math.max(bestMatch.importance, importance);
      bestMatch.updatedAt = nowIso;
      if (pinned !== undefined) bestMatch.pinned = pinned;
      if (input.shared !== undefined) bestMatch.shared = shared;
      resultEntry = bestMatch;
    } else {
      resultEntry = {
        id: generateId('mem'),
        category,
        content: content.slice(0, 360),
        importance,
        createdAt: nowIso,
        updatedAt: nowIso,
        source,
        shared,
        pinned: Boolean(pinned),
      };
      entries.push(resultEntry);

      // Keep episodic memory bounded
      if (entries.length > MAX_EPISODIC_ENTRIES) {
        const sortedForKeep = [...entries].sort((a, b) => {
          if (Boolean(b.pinned) !== Boolean(a.pinned)) return b.pinned ? 1 : -1;
          if (b.importance !== a.importance) return b.importance - a.importance;
          return String(b.updatedAt).localeCompare(String(a.updatedAt));
        });
        entries = sortedForKeep.slice(0, MAX_EPISODIC_ENTRIES);
      }
    }

    if (!skipRebuild) {
      persistEntries();
      rebuildLocalMarkdown();
    }
    return { ...resultEntry };
  }

  function importFromExternalMarkdown(rawExternal) {
    const text = String(rawExternal || '');
    const startIdx = text.indexOf(EXTERNAL_START_MARKER);
    const endIdx = text.indexOf(EXTERNAL_END_MARKER);

    let outsideText = text;
    if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
      outsideText =
        text.slice(0, startIdx).trimEnd() +
        '\n\n' +
        text.slice(endIdx + EXTERNAL_END_MARKER.length).trimStart();
    }

    // Store a compact excerpt of user's own external notes for prompt context
    const cleanedOutside = outsideText.trim();
    externalNotesExcerpt =
      cleanedOutside.length > 1800 ? cleanedOutside.slice(0, 1800) + '\n...(已截断)' : cleanedOutside;

    const imported = parseBulletMemoriesFromMarkdown(cleanedOutside, 'shared_import').slice(
      0,
      MAX_EXTERNAL_IMPORT_ENTRIES
    );

    let addedOrUpdated = 0;
    for (const item of imported) {
      const saved = upsertMemoryInternal(item, { skipRebuild: true });
      if (saved) addedOrUpdated += 1;
    }

    if (addedOrUpdated > 0) {
      persistEntries();
    }
    return addedOrUpdated;
  }

  function buildAppendOnlyPetLogEntries(limit = 15) {
    const petOriginated = entries
      .filter((e) => e && e.shared !== false && e.source !== 'shared_import' && e.content)
      .sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')))
      .slice(0, limit);
    return petOriginated.map((e) => {
      const dateStr = (e.updatedAt || e.createdAt || getLocalDateString()).slice(0, 10);
      return `[${dateStr} | GeminiPet] (${e.category}) ${e.content}`;
    });
  }

  function buildMergedExternalMarkdown(existingRaw) {
    const blockBody = buildSharedMemoryMarkdown({ forExternalBlock: true }).trim();
    const wrappedBlock = `${EXTERNAL_START_MARKER}\n${blockBody}\n${EXTERNAL_END_MARKER}`;
    const existing = typeof existingRaw === 'string' ? existingRaw : '';

    if (existing) {
      const startIdx = existing.indexOf(EXTERNAL_START_MARKER);
      const endIdx = existing.indexOf(EXTERNAL_END_MARKER);

      if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
        const before = existing.slice(0, startIdx).trimEnd();
        const after = existing.slice(endIdx + EXTERNAL_END_MARKER.length).trimStart();
        const parts = [];
        if (before) parts.push(before);
        parts.push(wrappedBlock);
        if (after) parts.push(after);
        return parts.join('\n\n') + '\n';
      }
      const trimmedExisting = existing.trimEnd();
      return trimmedExisting
        ? `${trimmedExisting}\n\n---\n\n${wrappedBlock}\n`
        : `${wrappedBlock}\n`;
    }
    return `# AI Shared Memory\n\n${wrappedBlock}\n`;
  }

  function pushToExternalFile(targetPath) {
    const existing = fs.existsSync(targetPath) ? fs.readFileSync(targetPath, 'utf8') : '';
    const nextContent = buildMergedExternalMarkdown(existing);
    lastSelfWriteAt = Date.now();
    safeWriteFile(targetPath, nextContent);
    lastSyncedAt = new Date().toISOString();
    lastCloudError = null;
    lastCloudSyncOk = true;
    lastCloudSyncMode = 'local_file';
    lastCloudSyncTarget = targetPath;
    persistCloudSyncState();
  }

  function scheduleBackgroundCloudPush() {
    const cfg = getCfg();
    if (!cfg.sharedMemoryEnabled) return;
    const active = resolveActiveCloudSyncTarget(cfg);
    if (active.mode !== 'webhook' && active.mode !== 'rclone') return;
    if (cloudBgPushTimer) clearTimeout(cloudBgPushTimer);
    cloudBgPushTimer = setTimeout(() => {
      cloudBgPushTimer = null;
      void syncWithCloudMemory({ direction: 'push' }).catch(() => {
        // background push never interrupts user interaction
      });
    }, CLOUD_BG_PUSH_DEBOUNCE_MS);
  }

  async function syncWithCloudMemory({ direction = 'both', preferLocalFile = false } = {}) {
    const safeDir =
      direction === 'pull' || direction === 'push' || direction === 'both' ? direction : 'both';
    const cfg = getCfg();
    if (!cfg.sharedMemoryEnabled) {
      return {
        ok: false,
        mode: 'local_only',
        target: sharedMarkdownPath,
        importedCount: 0,
        direction: safeDir,
        message: '共享记忆功能当前已关闭。',
        snapshot: getSnapshot(),
      };
    }

    if (cloudSyncInFlight) {
      return cloudSyncInFlight;
    }

    const runner = (async () => {
      const active = resolveActiveCloudSyncTarget(cfg, {
        preferLocalFile,
        forceDiscover: true,
      });

      if (active.mode === 'local_only') {
        rebuildLocalMarkdown();
        lastSyncedAt = new Date().toISOString();
        lastCloudError = null;
        lastCloudSyncOk = false;
        lastCloudSyncMode = 'local_only';
        lastCloudSyncTarget = sharedMarkdownPath;
        persistCloudSyncState();
        emitMemoryChange();
        return {
          ok: true,
          mode: 'local_only',
          target: sharedMarkdownPath,
          importedCount: 0,
          direction: safeDir,
          message:
            '已刷新本地共享记忆 (shared_memory.md)。可绑定 Google Drive 本地 Master_Memory.md、Apps Script Webhook 或 rclone 连通云盘。',
          snapshot: getSnapshot(),
        };
      }

      if (active.mode === 'local_file') {
        try {
          let importedCount = 0;
          if ((safeDir === 'both' || safeDir === 'pull') && fs.existsSync(active.target)) {
            const externalRaw = fs.readFileSync(active.target, 'utf8');
            importedCount = importFromExternalMarkdown(externalRaw);
          }
          rebuildLocalMarkdown();
          if (safeDir === 'both' || safeDir === 'push') {
            pushToExternalFile(active.target);
          } else {
            lastSyncedAt = new Date().toISOString();
            lastCloudError = null;
            lastCloudSyncOk = fs.existsSync(active.target);
            lastCloudSyncMode = 'local_file';
            lastCloudSyncTarget = active.target;
            persistCloudSyncState();
          }
          startWatcher();
          emitMemoryChange();
          const sourceTag = active.autoDiscovered ? '（自动发现本地云盘）' : '';
          return {
            ok: true,
            mode: 'local_file',
            target: active.target,
            importedCount,
            direction: safeDir,
            message: `本地云盘文件同步完成${sourceTag}：${path.basename(active.target)}（导入外部要点 ${importedCount} 条）`,
            snapshot: getSnapshot(),
          };
        } catch (err) {
          lastCloudError = err.message || String(err);
          lastCloudErrorMode = 'local_file';
          lastCloudErrorTarget = active.target || '';
          lastCloudSyncOk = false;
          emitMemoryChange();
          return {
            ok: false,
            mode: 'local_file',
            target: active.target,
            importedCount: 0,
            direction: safeDir,
            error: lastCloudError,
            message: `本地云盘同步失败：${lastCloudError}`,
            snapshot: getSnapshot(),
          };
        }
      }

      if (active.mode === 'webhook') {
        try {
          const secret = typeof cfg.cloudMemoryWebhookSecret === 'string' ? cfg.cloudMemoryWebhookSecret.trim() : '';
          let remoteContent = '';
          let importedCount = 0;

          // Pull remote first for pull/both AND for non-destructive push merge
          const pulled = await fetchWebhookMemory(active.target, secret);
          remoteContent = pulled.content || '';
          if (safeDir === 'both' || safeDir === 'pull') {
            importedCount = importFromExternalMarkdown(remoteContent);
          }

          rebuildLocalMarkdown();

          if (safeDir === 'both' || safeDir === 'push') {
            const merged = buildMergedExternalMarkdown(remoteContent);
            const logEntries = buildAppendOnlyPetLogEntries(15);
            await pushWebhookMemory(active.target, secret, merged, logEntries);
          }

          lastSyncedAt = new Date().toISOString();
          lastCloudError = null;
          lastCloudSyncOk = true;
          lastCloudSyncMode = 'webhook';
          lastCloudSyncTarget = active.target;
          persistCloudSyncState();
          emitMemoryChange();
          return {
            ok: true,
            mode: 'webhook',
            target: active.target,
            importedCount,
            direction: safeDir,
            message: `Google Drive 云盘 Webhook 双向同步成功（读取外部要点 ${importedCount} 条）`,
            snapshot: getSnapshot(),
          };
        } catch (err) {
          lastCloudError = err.message || String(err);
          lastCloudErrorMode = 'webhook';
          lastCloudErrorTarget = active.target || '';
          lastCloudSyncOk = false;
          emitMemoryChange();
          return {
            ok: false,
            mode: 'webhook',
            target: active.target,
            importedCount: 0,
            direction: safeDir,
            error: lastCloudError,
            message: `Google Drive Webhook 同步失败：${lastCloudError}`,
            snapshot: getSnapshot(),
          };
        }
      }

      if (active.mode === 'rclone') {
        try {
          const hasRclone = await refreshRcloneAvailability(true);
          if (!hasRclone) {
            throw new Error(
              '未在系统 PATH 中检测到 rclone，请安装 rclone 并完成 `rclone config`，或改用 Google Apps Script Webhook。'
            );
          }
          const pulled = await execRcloneCat(active.target);
          const remoteContent = pulled.content || '';
          let importedCount = 0;
          if ((safeDir === 'both' || safeDir === 'pull') && remoteContent) {
            importedCount = importFromExternalMarkdown(remoteContent);
          }

          rebuildLocalMarkdown();

          if (safeDir === 'both' || safeDir === 'push') {
            const merged = buildMergedExternalMarkdown(remoteContent);
            await execRcloneRcat(active.target, merged);
          }

          lastSyncedAt = new Date().toISOString();
          lastCloudError = null;
          lastCloudSyncOk = true;
          lastCloudSyncMode = 'rclone';
          lastCloudSyncTarget = active.target;
          persistCloudSyncState();
          emitMemoryChange();
          return {
            ok: true,
            mode: 'rclone',
            target: active.target,
            importedCount,
            direction: safeDir,
            message: `rclone 云盘同步完成：${active.target}（读取外部要点 ${importedCount} 条）`,
            snapshot: getSnapshot(),
          };
        } catch (err) {
          lastCloudError = err.message || String(err);
          lastCloudErrorMode = 'rclone';
          lastCloudErrorTarget = active.target || '';
          lastCloudSyncOk = false;
          emitMemoryChange();
          return {
            ok: false,
            mode: 'rclone',
            target: active.target,
            importedCount: 0,
            direction: safeDir,
            error: lastCloudError,
            message: `rclone 云盘同步失败：${lastCloudError}`,
            snapshot: getSnapshot(),
          };
        }
      }

      return {
        ok: false,
        mode: 'local_only',
        target: sharedMarkdownPath,
        importedCount: 0,
        direction: safeDir,
        message: '未知的云同步模式。',
        snapshot: getSnapshot(),
      };
    })();

    cloudSyncInFlight = runner;
    try {
      return await runner;
    } finally {
      if (cloudSyncInFlight === runner) {
        cloudSyncInFlight = null;
      }
    }
  }

  function syncExternalNow() {
    const cfg = getCfg();
    if (!cfg.sharedMemoryEnabled) {
      return {
        ok: false,
        message: '共享记忆功能当前已关闭。',
        snapshot: getSnapshot(),
      };
    }

    const active = resolveActiveCloudSyncTarget(cfg, { forceDiscover: true });
    if (active.mode === 'webhook' || active.mode === 'rclone') {
      return syncWithCloudMemory({ direction: 'both' });
    }

    const targetPath = active.mode === 'local_file' ? active.target : null;
    if (!targetPath) {
      rebuildLocalMarkdown();
      lastSyncedAt = new Date().toISOString();
      lastCloudError = null;
      emitMemoryChange();
      return {
        ok: true,
        message: '已更新本地共享记忆文件 (shared_memory.md)。未配置外部或云盘同步路径。',
        snapshot: getSnapshot(),
      };
    }

    try {
      let importedCount = 0;
      if (fs.existsSync(targetPath)) {
        const externalRaw = fs.readFileSync(targetPath, 'utf8');
        importedCount = importFromExternalMarkdown(externalRaw);
      }

      rebuildLocalMarkdown();
      pushToExternalFile(targetPath);
      startWatcher();
      emitMemoryChange();

      return {
        ok: true,
        message: `双向同步完成：已同步至 ${path.basename(targetPath)}（读取外部要点 ${importedCount} 条）`,
        snapshot: getSnapshot(),
      };
    } catch (err) {
      lastCloudError = err.message;
      lastCloudErrorMode = 'local_file';
      lastCloudErrorTarget = targetPath || '';
      lastCloudSyncOk = false;
      emitMemoryChange();
      return {
        ok: false,
        message: `外部同步失败：${err.message}`,
        snapshot: getSnapshot(),
      };
    }
  }

  function syncExternalSilentlyIfConfigured() {
    const cfg = getCfg();
    if (!cfg.sharedMemoryEnabled) return;
    const localInfo = resolveEffectiveLocalExternalFile(cfg, false);
    if (localInfo.path) {
      try {
        pushToExternalFile(localInfo.path);
      } catch {
        // Do not interrupt main interaction if external drive is temporarily offline
      }
    }
    const active = resolveActiveCloudSyncTarget(cfg, { forceDiscover: false });
    if (active.mode === 'webhook' || active.mode === 'rclone') {
      scheduleBackgroundCloudPush();
    }
  }

  function stopWatcher() {
    if (watchDebounceTimer) {
      clearTimeout(watchDebounceTimer);
      watchDebounceTimer = null;
    }
    if (externalWatcher) {
      try {
        externalWatcher.close();
      } catch {
        // ignore close error
      }
      externalWatcher = null;
    }
    watchedDir = null;
    watchedTargetFile = null;
  }

  function startWatcher() {
    const cfg = getCfg();
    const localInfo = cfg.sharedMemoryEnabled
      ? resolveEffectiveLocalExternalFile(cfg, true)
      : { path: null, autoDiscovered: false };
    const targetPath = localInfo.path;

    if (!targetPath) {
      stopWatcher();
      return;
    }

    const dir = path.dirname(targetPath);
    const targetBase = path.basename(targetPath).toLowerCase();

    if (externalWatcher && watchedDir === dir && watchedTargetFile === targetPath) {
      return;
    }

    stopWatcher();

    if (!fs.existsSync(dir)) {
      return;
    }

    try {
      externalWatcher = fs.watch(dir, { persistent: false }, (_eventType, filename) => {
        if (filename && path.basename(String(filename)).toLowerCase() !== targetBase) {
          return;
        }
        if (Date.now() - lastSelfWriteAt < SELF_WRITE_IGNORE_MS) {
          return;
        }
        if (watchDebounceTimer) clearTimeout(watchDebounceTimer);
        watchDebounceTimer = setTimeout(() => {
          watchDebounceTimer = null;
          try {
            if (!fs.existsSync(targetPath)) return;
            const raw = fs.readFileSync(targetPath, 'utf8');
            importFromExternalMarkdown(raw);
            rebuildLocalMarkdown();
            lastSyncedAt = new Date().toISOString();
            emitMemoryChange();
          } catch {
            // ignore transient file lock while external editor saves
          }
        }, 800);
      });
      externalWatcher.on('error', () => {
        stopWatcher();
      });
      watchedDir = dir;
      watchedTargetFile = targetPath;
    } catch {
      stopWatcher();
    }
  }

  function getSnapshot() {
    const cfg = getCfg();
    const localInfo = resolveEffectiveLocalExternalFile(cfg, false);
    const cloudSyncStatus = getCloudSyncStatus({ forceDiscover: false });
    const configuredLocalRaw = getConfiguredLocalPathRaw(cfg);
    return {
      enabled: Boolean(cfg.sharedMemoryEnabled),
      localPath: sharedMarkdownPath,
      externalSyncPath: localInfo.path || configuredLocalRaw || '',
      externalSyncConnected: cloudSyncStatus.connected,
      lastSyncedAt,
      cloudSyncStatus,
      markdown: readLocalMarkdown(),
      entries: entries.map((e) => ({ ...e })),
      diaries: diaries.map((d) => ({ ...d, highlights: [...d.highlights] })),
    };
  }

  function getVitals() {
    return { ...vitals };
  }

  function updateVitals(delta = {}) {
    if (!delta || typeof delta !== 'object') return getVitals();

    if (typeof delta.moodDelta === 'number' && Number.isFinite(delta.moodDelta)) {
      vitals.mood = clamp(Math.round(vitals.mood + delta.moodDelta), 0, 100);
    }
    if (typeof delta.affectionDelta === 'number' && Number.isFinite(delta.affectionDelta)) {
      vitals.affection = Math.max(0, Math.round(vitals.affection + delta.affectionDelta));
    }
    if (typeof delta.energyDelta === 'number' && Number.isFinite(delta.energyDelta)) {
      vitals.energy = clamp(Math.round(vitals.energy + delta.energyDelta), 0, 100);
    }
    if (typeof delta.curiosityDelta === 'number' && Number.isFinite(delta.curiosityDelta)) {
      vitals.curiosity = clamp(Math.round(vitals.curiosity + delta.curiosityDelta), 0, 100);
    }
    if (typeof delta.boredomDelta === 'number' && Number.isFinite(delta.boredomDelta)) {
      vitals.boredom = clamp(Math.round(vitals.boredom + delta.boredomDelta), 0, 100);
    }

    // Direct overrides if explicitly passed
    if (typeof delta.mood === 'number') vitals.mood = clamp(Math.round(delta.mood), 0, 100);
    if (typeof delta.energy === 'number') vitals.energy = clamp(Math.round(delta.energy), 0, 100);
    if (typeof delta.curiosity === 'number') {
      vitals.curiosity = clamp(Math.round(delta.curiosity), 0, 100);
    }
    if (typeof delta.boredom === 'number') vitals.boredom = clamp(Math.round(delta.boredom), 0, 100);

    const isUserActivity = Boolean(
      delta.incrementInteractions || delta.incrementChats || (delta.affectionDelta || 0) > 0
    );

    if (delta.incrementInteractions) {
      vitals.totalInteractions += Number(delta.incrementInteractions) || 1;
    }
    if (delta.incrementChats) {
      vitals.totalChats += Number(delta.incrementChats) || 1;
    }
    if (delta.incrementScreenObservations) {
      vitals.totalScreenObservations += Number(delta.incrementScreenObservations) || 1;
    }

    if (isUserActivity) {
      const nowIso = new Date().toISOString();
      const today = getLocalDateString();
      const diff = getDateDiffDays(vitals.lastActiveDate, today);
      if (diff === 1) {
        vitals.streakDays += 1;
      } else if (diff > 1) {
        vitals.streakDays = 1;
      }
      vitals.lastActiveDate = today;
      vitals.lastInteractionAt = nowIso;
    }

    const rank = computeAffectionRank(vitals.affection);
    vitals.affectionLevel = rank.affectionLevel;
    vitals.affectionTitle = rank.affectionTitle;

    persistVitals();
    emitVitalsChange();
    return getVitals();
  }

  function getChatHistory() {
    return chatHistory.map((m) => ({ ...m }));
  }

  function appendChatMessage(msg) {
    if (!msg || typeof msg !== 'object') return null;
    const entry = {
      id: typeof msg.id === 'string' && msg.id ? msg.id : generateId('msg'),
      role: msg.role === 'user' || msg.role === 'system' ? msg.role : 'assistant',
      text: String(msg.text || ''),
      timestamp: typeof msg.timestamp === 'string' ? msg.timestamp : new Date().toISOString(),
    };

    if (msg.expression) entry.expression = msg.expression;
    if (msg.behavior) entry.behavior = msg.behavior;
    if (msg.action) entry.action = msg.action;
    if (msg.vfx) entry.vfx = msg.vfx;
    if (msg.thought) entry.thought = msg.thought;
    if (msg.attachedImageThumb) entry.attachedImageThumb = msg.attachedImageThumb;
    if (msg.hadScreenContext !== undefined) entry.hadScreenContext = Boolean(msg.hadScreenContext);
    if (msg.proactiveTrigger) entry.proactiveTrigger = msg.proactiveTrigger;
    if (Array.isArray(msg.memoriesSaved) && msg.memoriesSaved.length > 0) {
      entry.memoriesSaved = [...msg.memoriesSaved];
    }

    chatHistory.push(entry);
    if (chatHistory.length > MAX_CHAT_HISTORY) {
      chatHistory = chatHistory.slice(-MAX_CHAT_HISTORY);
    }
    persistChatHistory();
    return { ...entry };
  }

  function clearChatHistory() {
    chatHistory = [];
    persistChatHistory();
  }

  function addMemory(entry) {
    const saved = upsertMemoryInternal(entry, { skipRebuild: false });
    if (!saved) {
      throw new Error('记忆内容不能为空');
    }
    syncExternalSilentlyIfConfigured();
    emitMemoryChange();
    return saved;
  }

  function deleteMemory(id) {
    const beforeLen = entries.length;
    entries = entries.filter((e) => e.id !== id);
    if (entries.length !== beforeLen) {
      persistEntries();
      rebuildLocalMarkdown();
      syncExternalSilentlyIfConfigured();
      emitMemoryChange();
    }
  }

  function saveSharedMarkdown(markdown) {
    const text = String(markdown || '');
    safeWriteFile(sharedMarkdownPath, text);

    const parsed = parseBulletMemoriesFromMarkdown(text, 'manual');
    if (parsed.length > 0) {
      for (const item of parsed) {
        upsertMemoryInternal(item, { skipRebuild: true });
      }
      persistEntries();
    }

    syncExternalSilentlyIfConfigured();
    lastSyncedAt = new Date().toISOString();
    emitMemoryChange();
    return getSnapshot();
  }

  function retrieveRelevant(query, limit = 8) {
    const maxItems = Math.max(1, Math.min(30, Number(limit) || 8));
    if (entries.length === 0) return [];

    const qText = String(query || '').trim();
    const qTokens = tokenizeForRetrieval(qText);
    const hasQuery = qTokens.strongTokens.size > 0 || qTokens.weakTokens.size > 0;
    const nowMs = Date.now();

    const scored = entries.map((entry) => {
      const updatedMs = Date.parse(entry.updatedAt || entry.createdAt || '') || nowMs;
      const ageDays = Math.max(0, (nowMs - updatedMs) / 86400000);
      const recencyScore = 1.25 * Math.exp(-ageDays / 21);
      const importanceScore = (entry.importance || 3) * 0.48;
      const pinnedBoost = entry.pinned ? 2.6 : 0;

      let overlapScore = 0;
      if (hasQuery) {
        const eTokens = tokenizeForRetrieval(entry.content);
        let strongHits = 0;
        for (const tok of qTokens.strongTokens) {
          if (eTokens.strongTokens.has(tok)) strongHits += 1;
        }
        let weakHits = 0;
        for (const tok of qTokens.weakTokens) {
          if (eTokens.weakTokens.has(tok)) weakHits += 1;
        }
        const strongRatio =
          qTokens.strongTokens.size > 0 ? strongHits / Math.sqrt(qTokens.strongTokens.size) : 0;
        const weakRatio =
          qTokens.weakTokens.size > 0 ? weakHits / Math.sqrt(qTokens.weakTokens.size) : 0;
        overlapScore = strongRatio * 5.2 + weakRatio * 1.4;
      } else if (
        entry.category === 'profile' ||
        entry.category === 'preference' ||
        entry.category === 'promise'
      ) {
        overlapScore = 0.85;
      }

      const totalScore = overlapScore + importanceScore + recencyScore + pinnedBoost;
      return { entry, score: totalScore };
    });

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, maxItems).map((item) => ({ ...item.entry }));
  }

  function buildPromptContext(query = '') {
    const cfg = getCfg();
    if (!cfg.sharedMemoryEnabled) {
      return '（主人当前关闭了共享记忆读写，仅使用当前短期对话上下文。）';
    }

    const core = entries
      .filter((e) => e.pinned || e.category === 'profile' || e.category === 'preference')
      .sort((a, b) => {
        if (Boolean(b.pinned) !== Boolean(a.pinned)) return b.pinned ? 1 : -1;
        return b.importance - a.importance;
      })
      .slice(0, 6);

    const relevant = retrieveRelevant(query, 8);
    const seen = new Set();
    const merged = [];
    for (const item of [...core, ...relevant]) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      merged.push(item);
    }

    const lines = [];
    if (merged.length > 0) {
      lines.push('【核心与相关共享记忆】');
      for (const m of merged.slice(0, 12)) {
        const pin = m.pinned ? '★' : '';
        lines.push(`- [${m.category}${pin}] ${m.content}`);
      }
    } else {
      lines.push('【共享记忆】目前还没有积累太多长期记忆，可以在聊天中自然记住主人的偏好、项目与重要约定。');
    }

    if (diaries.length > 0) {
      lines.push('');
      lines.push('【最近陪伴日记】');
      for (const d of diaries.slice(0, 2)) {
        lines.push(`- ${d.date} (${d.moodTag}): ${d.summary}`);
      }
    }

    const eco = getEcologyProfile();
    const ecoLines = [];
    if (eco.topApps.length > 0) {
      ecoLines.push(
        `- 常用软件：${eco.topApps
          .slice(0, 4)
          .map((a) => `${a.appName}(${a.category})`)
          .join('、')}`
      );
    }
    if (eco.peakHoursSummary) {
      ecoLines.push(`- 活跃习惯：${eco.peakHoursSummary}`);
    }
    if (eco.musicTastes.length > 0) {
      ecoLines.push(
        `- 最近常听：${eco.musicTastes
          .slice(0, 3)
          .map((m) => `「${m.title}」`)
          .join('、')}`
      );
    }
    if (eco.droppedFiles.length > 0) {
      const latestFile = eco.droppedFiles[0];
      ecoLines.push(
        `- 最近拖给我的文件：${latestFile.fileName} (${latestFile.kind})${latestFile.summary ? ` — ${latestFile.summary.slice(0, 60)}` : ''}`
      );
    }
    if (eco.focusStats && eco.focusStats.totalSessions > 0) {
      ecoLines.push(
        `- 番茄专注记录：已并肩完成 ${eco.focusStats.totalSessions} 次共 ${eco.focusStats.totalMinutes} 分钟`
      );
    }
    if (eco.treatStats && eco.treatStats.totalCount > 0 && eco.treatStats.favoriteTreats.length > 0) {
      ecoLines.push(
        `- 主人最常投喂：${eco.treatStats.favoriteTreats
          .slice(0, 3)
          .map((t) => `${t.treatName}(${t.count}次)`)
          .join('、')}`
      );
    }
    const OUTFIT_PROMPT_NAMES = {
      starlight_idol: '星辉原典·偶像礼服',
      starlight_hoodie: '星夜极客·猫耳连帽卫衣',
      astral_pajamas: '星云软绵·猫爪睡衣',
      prism_sailor: '双子星院·水手制服',
      celestial_maid: '星尘茶会·星空女仆装',
      nebula_winter: '极光星绒·毛领斗篷',
      starlight_barefoot: '星海赤足·轻纱连衣裙',
      cozy_knit_barefoot: '软萌赤足·星云针织毛衣',
    };
    const activeOutfitName =
      OUTFIT_PROMPT_NAMES[cfg.activeOutfitId] || cfg.activeOutfitId || '星辉原典·偶像礼服';
    ecoLines.unshift(`- 当前穿着穿搭：${activeOutfitName} (${cfg.activeOutfitId || 'starlight_idol'})`);
    if (ecoLines.length > 0) {
      lines.push('');
      lines.push('【桌面生态习惯画像】');
      lines.push(...ecoLines);
    }

    if (externalNotesExcerpt) {
      lines.push('');
      lines.push('【外部共享记忆摘要】');
      lines.push(externalNotesExcerpt.slice(0, 800));
    }

    return lines.join('\n');
  }

  function addDiary(diary) {
    if (!diary || typeof diary !== 'object') {
      throw new Error('无效的日记内容');
    }
    const date =
      typeof diary.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(diary.date)
        ? diary.date
        : getLocalDateString();
    const entry = {
      date,
      summary: String(diary.summary || '').trim() || '今天也安静地陪在主人身边。',
      moodTag: String(diary.moodTag || '星光微暖').trim(),
      highlights: Array.isArray(diary.highlights)
        ? diary.highlights.map((h) => String(h).trim()).filter(Boolean).slice(0, 8)
        : [],
      updatedAt: new Date().toISOString(),
    };

    const idx = diaries.findIndex((d) => d.date === date);
    if (idx >= 0) {
      diaries[idx] = entry;
    } else {
      diaries.unshift(entry);
    }
    diaries.sort((a, b) => b.date.localeCompare(a.date));
    persistDiaries();

    // Write individual markdown diary file diaries/YYYY-MM-DD.md
    const cfg = getCfg();
    const petName = cfg.petName || 'Gemini娘';
    const mdLines = [
      `# ${date} · ${petName}的星伴日记`,
      '',
      `- 心情标签：${entry.moodTag}`,
      `- 好感度：Lv.${vitals.affectionLevel} ${vitals.affectionTitle} (${vitals.affection})`,
      `- 连续陪伴：第 ${vitals.streakDays} 天`,
      '',
      '## 今日小结',
      '',
      entry.summary,
      '',
    ];
    if (entry.highlights.length > 0) {
      mdLines.push('## 闪光片段', '');
      for (const h of entry.highlights) {
        mdLines.push(`- ${h}`);
      }
      mdLines.push('');
    }
    safeWriteFile(path.join(diariesDir, `${date}.md`), mdLines.join('\n'));

    rebuildLocalMarkdown();
    syncExternalSilentlyIfConfigured();
    emitMemoryChange();
    return { ...entry, highlights: [...entry.highlights] };
  }

  function getDiaries() {
    return diaries.map((d) => ({ ...d, highlights: [...d.highlights] }));
  }

  function getMemoryDir() {
    return memoryDir;
  }

  function subscribeVitals(listener) {
    if (typeof listener !== 'function') return () => {};
    vitalsListeners.add(listener);
    return () => {
      vitalsListeners.delete(listener);
    };
  }

  function dispose() {
    stopWatcher();
    if (cloudBgPushTimer) {
      clearTimeout(cloudBgPushTimer);
      cloudBgPushTimer = null;
    }
    vitalsListeners.clear();
  }

  // Ensure initial files exist on disk
  persistVitals();
  if (!fs.existsSync(sharedMarkdownPath)) {
    rebuildLocalMarkdown();
  }

  // Probe rclone availability asynchronously in background (zero startup block)
  void refreshRcloneAvailability(false);

  // Perform initial external read if local/auto-discovered sync file is present
  try {
    const initialCfg = getCfg();
    if (initialCfg.sharedMemoryEnabled) {
      const localInfo = resolveEffectiveLocalExternalFile(initialCfg, true);
      if (localInfo.path && fs.existsSync(localInfo.path)) {
        importFromExternalMarkdown(fs.readFileSync(localInfo.path, 'utf8'));
        rebuildLocalMarkdown();
        lastSyncedAt = new Date().toISOString();
        lastCloudError = null;
        lastCloudSyncOk = true;
        lastCloudSyncMode = 'local_file';
        lastCloudSyncTarget = localInfo.path;
        persistCloudSyncState();
      }
    }
  } catch {
    // ignore initial sync error
  }

  return {
    getSnapshot,
    getCloudSyncStatus,
    getVitals,
    updateVitals,
    getChatHistory,
    appendChatMessage,
    clearChatHistory,
    addMemory,
    deleteMemory,
    saveSharedMarkdown,
    syncExternalNow,
    syncWithCloudMemory,
    refreshRcloneAvailability,
    retrieveRelevant,
    buildPromptContext,
    addDiary,
    getDiaries,
    getMemoryDir,
    startWatcher,
    dispose,
    subscribeVitals,
    recordAppActivity,
    recordMusicTaste,
    recordDroppedFile,
    recordWorldMoment,
    recordFocusCompleted,
    recordTreatFed,
    getEcologyProfile,
  };
}

module.exports = {
  createSharedMemoryService,
  GOOGLE_DRIVE_SYNC_SCRIPT_TEMPLATE,
  LIVE_MASTER_MEMORY_DOC_ID,
  LIVE_MASTER_MEMORY_FOLDER_ID,
  getCandidateCloudMemoryPaths,
  discoverLocalCloudMemoryPath,
};
