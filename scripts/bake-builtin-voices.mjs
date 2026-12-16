import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const require = createRequire(import.meta.url);
const {
  cleanTextForSpeech,
  hashSpeechText,
  normalizeTemplateFallback,
} = require(path.join(ROOT_DIR, 'electron', 'services', 'ttsService.cjs'));

const OUT_DIR = path.join(ROOT_DIR, 'public', 'audio', 'builtin-voices');
const MANIFEST_PATH = path.join(OUT_DIR, 'manifest.json');
const CONFIG_PATH = path.join(ROOT_DIR, 'data', 'config.json');
const SECRETS_PATH = path.join(ROOT_DIR, 'data', 'secrets.local.json');

const DRY_RUN = process.argv.includes('--dry-run');
const CONCURRENCY = 4;
const MIN_VALID_MP3_BYTES = 1024;
const MAX_RETRIES = 4;
const TIMEOUT_MS = 20000;

function readJsonSafe(filePath, fallback = {}) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function unescapeJsString(raw) {
  return String(raw || '')
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '')
    .replace(/\\t/g, ' ')
    .replace(/\\(['"`\\])/g, '$1');
}

function resolveTemplateLiteral(rawTemplate) {
  // Replace common known persona placeholders first
  let s = String(rawTemplate || '');
  s = s.replace(/\$\{\s*(?:userName|cfg\.userName(?:\s*\|\|\s*['"]主人['"])?)\s*\}/g, '主人');
  s = s.replace(/\$\{\s*(?:petName|cfg\.petName(?:\s*\|\|\s*['"]Gemini娘['"])?)\s*\}/g, 'Gemini娘');

  // If the only remaining dynamic placeholders are inside 「${...}」 (like app/track/file names),
  // produce the normalized template fallback string so ttsService's baked-template lookup hits 100%!
  if (s.includes('${')) {
    const strippedBracketExprs = s.replace(/「[^」]*\$\{[^}]+\}[^」]*」/g, '');
    if (!strippedBracketExprs.includes('${')) {
      return { text: strippedBracketExprs, isTemplate: true };
    }
    // Skip complex multi-variable dynamic runtime templates (e.g. arbitrary numbers/errors/reminders)
    return null;
  }
  return { text: s, isTemplate: false };
}

function looksLikeSpokenLine(cleaned) {
  if (!cleaned || cleaned.length < 4 || cleaned.length > 160) return false;
  // Must contain Chinese characters
  if (!/[\u4e00-\u9fff]{3,}/.test(cleaned)) return false;
  // Exclude system/dev/error/status/JSON strings
  if (
    /^\s*(?:HTTP|Error|JSON|GET|POST|PUT|DELETE|function|const|let|var|return)\b/i.test(cleaned) ||
    /(?:API Key|Base URL|statusCode|stack|JSON 对象|严格返回|请只输出|桌面陪伴系统自动触发|情境说明|当前时间|请以简短自然|未检测到|尚未配置)/i.test(
      cleaned
    )
  ) {
    return false;
  }
  return true;
}

function extractBlockStrings(src, constName) {
  const re = new RegExp(`const\\s+${constName}[^=]*=\\s*(\\{[\\s\\S]*?\\n\\};)`, 'g');
  const results = [];
  let m;
  while ((m = re.exec(src)) !== null) {
    const block = m[1];
    const strRe = /(['"`])((?:\\.|(?!\1)[\s\S])*?)\1/g;
    let sm;
    while ((sm = strRe.exec(block)) !== null) {
      const val = unescapeJsString(sm[2]);
      if (/^#[0-9a-f]{3,8}$/i.test(val.trim())) continue;
      results.push({ raw: val, isBacktick: sm[1] === '`' });
    }
  }
  return results;
}

function extractSpeechLinesFromSource(filePath) {
  const src = fs.readFileSync(filePath, 'utf8');
  const baseName = path.basename(filePath);
  const rawItems = [];

  // 1. Object properties: speech: '...' / defaultSpeech: '...'
  const propRe = /\b(?:speech|defaultSpeech)\s*:\s*(['"`])((?:\\.|(?!\1)[\s\S])*?)\1/g;
  let m;
  while ((m = propRe.exec(src)) !== null) {
    rawItems.push({ raw: unescapeJsString(m[2]), isBacktick: m[1] === '`', source: baseName });
  }

  // 2. PetStage.tsx curated voice tables + showLocalTactileBubble(...) first string args
  if (baseName === 'PetStage.tsx') {
    for (const tableName of [
      'OUTFIT_SHOE_OFF_LINES',
      'OUTFIT_SOCK_OFF_LINES',
      'FOOTWEAR_TAP_LINES',
      'OUTFIT_HEM_PULL_LINES',
    ]) {
      for (const item of extractBlockStrings(src, tableName)) {
        rawItems.push({ ...item, source: `${baseName}:${tableName}` });
      }
    }
    const localBubbleRe = /showLocalTactileBubble\s*\(\s*(['"`])((?:\\.|(?!\1)[\s\S])*?)\1/g;
    while ((m = localBubbleRe.exec(src)) !== null) {
      rawItems.push({
        raw: unescapeJsString(m[2]),
        isBacktick: m[1] === '`',
        source: `${baseName}:tactile`,
      });
    }
    // Fallback string literals in OUTFIT_*_LINES[...] ?? '...'
    const fallbackRe =
      /OUTFIT_(?:SHOE_OFF|SOCK_OFF|HEM_PULL)_LINES\[[^\]]+\]\s*\?\?\s*(['"`])((?:\\.|(?!\1)[\s\S])*?)\1/g;
    while ((m = fallbackRe.exec(src)) !== null) {
      rawItems.push({
        raw: unescapeJsString(m[2]),
        isBacktick: m[1] === '`',
        source: `${baseName}:fallback`,
      });
    }
  }

  // 3. geminiBrainService.cjs: inline speech arrays inside OFFLINE_* / touch / treat / world tables
  if (baseName === 'geminiBrainService.cjs') {
    // Capture string arrays passed to pickFrom / pickLine / pickRandom or assigned to speechLines/lines
    const arrPropRe = /\b(?:lines|speeches|phrases)\s*:\s*\[([\s\S]*?)\]/g;
    while ((m = arrPropRe.exec(src)) !== null) {
      const inner = m[1];
      const strRe = /(['"`])((?:\\.|(?!\1)[\s\S])*?)\1/g;
      let sm;
      while ((sm = strRe.exec(inner)) !== null) {
        rawItems.push({
          raw: unescapeJsString(sm[2]),
          isBacktick: sm[1] === '`',
          source: `${baseName}:pool`,
        });
      }
    }
  }

  return rawItems;
}

function collectAllUniqueBuiltinLines() {
  const sourceFiles = [
    path.join(ROOT_DIR, 'src', 'components', 'PetStage.tsx'),
    path.join(ROOT_DIR, 'src', 'companion', 'lifeEngine.ts'),
    path.join(ROOT_DIR, 'electron', 'services', 'proactiveScheduler.cjs'),
    path.join(ROOT_DIR, 'electron', 'services', 'geminiBrainService.cjs'),
    path.join(ROOT_DIR, 'electron', 'main.cjs'),
  ];

  // hash16 -> { hash, text, source }
  const map = new Map();

  function registerLine(rawText, source, isTemplateNormalized = false) {
    const cleaned0 = cleanTextForSpeech(rawText);
    const cleaned = isTemplateNormalized ? normalizeTemplateFallback(cleaned0) : cleaned0;
    if (!looksLikeSpokenLine(cleaned)) return;
    const hash = hashSpeechText(cleaned);
    if (!map.has(hash)) {
      map.set(hash, { hash, text: cleaned, source });
    }
  }

  for (const filePath of sourceFiles) {
    if (!fs.existsSync(filePath)) continue;
    const items = extractSpeechLinesFromSource(filePath);
    for (const item of items) {
      if (item.isBacktick || item.raw.includes('${')) {
        const resolved = resolveTemplateLiteral(item.raw);
        if (!resolved) continue;
        registerLine(resolved.text, item.source, resolved.isTemplate);
      } else {
        registerLine(item.raw, item.source, false);
        // Also register normalized template fallback if the static line contains 「...」
        if (/「[^」]{1,36}」/.test(item.raw)) {
          registerLine(item.raw, `${item.source}:tmpl`, true);
        }
      }
    }
  }

  // Ensure built-in audition test phrase is always baked too
  registerLine('主人好呀！本地内置语音加载成功，随时准备陪你一起闪闪发光喵！', 'builtin:audition', false);

  return [...map.values()];
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function synthesizeFishAudioMp3({ text, apiKey, baseUrl, model, referenceId }) {
  const endpoint = baseUrl.endsWith('/v1/tts') ? baseUrl : `${baseUrl.replace(/\/+$/, '')}/v1/tts`;
  const body = {
    text,
    format: 'mp3',
    normalize: true,
    latency: 'balanced',
  };
  if (referenceId) {
    body.reference_id = referenceId;
  }

  let lastErr = null;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          model,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (res.status === 429 || res.status >= 500) {
        const errBody = await res.text().catch(() => '');
        lastErr = new Error(`HTTP ${res.status}: ${errBody.slice(0, 140)}`);
        const backoffMs = Math.min(12000, 1000 * Math.pow(2, attempt - 1) + Math.random() * 400);
        await sleep(backoffMs);
        continue;
      }

      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        throw new Error(`HTTP ${res.status}: ${errBody.slice(0, 180)}`);
      }

      const buf = Buffer.from(await res.arrayBuffer());
      if (!buf || buf.length < MIN_VALID_MP3_BYTES) {
        throw new Error(`Audio payload too small (${buf ? buf.length : 0} bytes)`);
      }
      return buf;
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
      if (attempt < MAX_RETRIES) {
        const backoffMs = Math.min(12000, 800 * Math.pow(2, attempt - 1));
        await sleep(backoffMs);
      }
    }
  }
  throw lastErr || new Error('Fish Audio synthesis failed after retries');
}

function isValidExistingMp3(filePath) {
  try {
    if (!fs.existsSync(filePath)) return false;
    const st = fs.statSync(filePath);
    return st.isFile() && st.size > MIN_VALID_MP3_BYTES;
  } catch {
    return false;
  }
}

function writeManifest(entriesList, model, referenceId) {
  const entries = {};
  for (const item of entriesList) {
    const fileName = `${item.hash}.mp3`;
    if (isValidExistingMp3(path.join(OUT_DIR, fileName))) {
      entries[item.hash] = {
        file: fileName,
        text: item.text,
      };
    }
  }
  const manifest = {
    version: 1,
    generatedAt: new Date().toISOString(),
    model,
    referenceId,
    count: Object.keys(entries).length,
    entries,
  };
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  return manifest;
}

async function main() {
  const cfg = readJsonSafe(CONFIG_PATH, {});
  const secrets = readJsonSafe(SECRETS_PATH, {});

  const apiKey =
    (typeof secrets.ttsApiKey === 'string' && secrets.ttsApiKey.trim()) ||
    (typeof process.env.FISH_AUDIO_API_KEY === 'string' && process.env.FISH_AUDIO_API_KEY.trim()) ||
    '';
  const baseUrl = (cfg.ttsBaseUrl || 'https://api.fish.audio').trim();
  const model = (cfg.ttsModel || 's3-pro-free').trim();
  const referenceId = (cfg.ttsReferenceId || process.env.FISH_AUDIO_REFERENCE_ID || '').trim();

  const allLines = collectAllUniqueBuiltinLines();
  const bySource = {};
  for (const item of allLines) {
    const key = item.source.split(':')[0];
    bySource[key] = (bySource[key] || 0) + 1;
  }

  console.log(`[bake:voices] Extracted ${allLines.length} unique cleaned speech lines.`);
  console.log('[bake:voices] Breakdown by source:', bySource);
  console.log(`[bake:voices] Model=${model}, referenceId=${referenceId}, hasTtsApiKey=${Boolean(apiKey)}`);

  if (DRY_RUN) {
    console.log('[bake:voices] Sample 15 extracted lines:');
    const step = Math.max(1, Math.floor(allLines.length / 15));
    for (let i = 0; i < allLines.length && i < step * 15; i += step) {
      const it = allLines[i];
      console.log(`  - [${it.hash}] (${it.source}) ${it.text}`);
    }
    return;
  }

  if (!apiKey) {
    throw new Error('Missing Fish Audio ttsApiKey in data/secrets.local.json (or FISH_AUDIO_API_KEY env).');
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });

  const todo = [];
  let alreadyCached = 0;
  for (const item of allLines) {
    const mp3Path = path.join(OUT_DIR, `${item.hash}.mp3`);
    if (isValidExistingMp3(mp3Path)) {
      alreadyCached += 1;
    } else {
      todo.push(item);
    }
  }

  console.log(
    `[bake:voices] Already baked: ${alreadyCached}, to synthesize: ${todo.length} (concurrency=${CONCURRENCY})`
  );

  let completed = 0;
  let failed = 0;
  let cursor = 0;

  async function worker() {
    while (true) {
      const idx = cursor;
      cursor += 1;
      if (idx >= todo.length) break;
      const item = todo[idx];
      const mp3Path = path.join(OUT_DIR, `${item.hash}.mp3`);
      try {
        const buf = await synthesizeFishAudioMp3({
          text: item.text,
          apiKey,
          baseUrl,
          model,
          referenceId,
        });
        const tmpPath = `${mp3Path}.${process.pid}.tmp`;
        fs.writeFileSync(tmpPath, buf);
        fs.renameSync(tmpPath, mp3Path);
        completed += 1;
        if (completed % 20 === 0 || completed === todo.length) {
          console.log(
            `[bake:voices] Progress: ${alreadyCached + completed}/${allLines.length} (new=${completed}, failed=${failed})`
          );
          writeManifest(allLines, model, referenceId);
        }
      } catch (err) {
        failed += 1;
        console.error(`[bake:voices] Failed [${item.hash}] "${item.text.slice(0, 28)}": ${err.message}`);
      }
    }
  }

  if (todo.length > 0) {
    const workers = Array.from({ length: Math.min(CONCURRENCY, todo.length) }, () => worker());
    await Promise.all(workers);
  }

  const manifest = writeManifest(allLines, model, referenceId);
  console.log(
    `[bake:voices] DONE! Manifest entries=${manifest.count}/${allLines.length}, failed=${failed} -> ${MANIFEST_PATH}`
  );
  if (failed > 0 && manifest.count === 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('[bake:voices] FATAL:', err?.message || err);
  process.exit(1);
});
