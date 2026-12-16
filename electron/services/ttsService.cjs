'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_TIMEOUT_MS = 12000;
const MAX_SPEECH_CHARS = 260;
const MIN_VALID_AUDIO_BYTES = 256;

let cachedEdgeTtsMod = undefined;

function loadEdgeTtsModule() {
  if (cachedEdgeTtsMod !== undefined) return cachedEdgeTtsMod;
  try {
    cachedEdgeTtsMod = require('msedge-tts');
  } catch {
    cachedEdgeTtsMod = null;
  }
  return cachedEdgeTtsMod;
}

function cleanTextForSpeech(rawText) {
  if (typeof rawText !== 'string') return '';
  let text = rawText;

  text = text.replace(/```[\s\S]*?```/g, ' ');
  text = text.replace(/`([^`]+)`/g, '$1');
  text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1');
  text = text.replace(/https?:\/\/\S+/g, ' ');
  text = text.replace(/^\s{0,3}#{1,6}\s+/gm, '');
  text = text.replace(/^\s*[-*+]\s+/gm, '');
  // Strip anime blush marks (///, ////) and common ASCII emoticons like :P / :D / ^_^
  text = text.replace(/\/{2,}/g, ' ');
  text = text.replace(/(?:^|\s)[:;][-']?[pPdD()3>]+(?=\s|$|[，。！？!?])/g, ' ');
  text = text.replace(/[*_~>|#•·▪▫●○◆◇■□▲△▼▽]/g, ' ');

  try {
    text = text.replace(/\p{Extended_Pictographic}/gu, '');
  } catch {
    // ignore
  }
  text = text.replace(/[\uFE0E\uFE0F\u200D]/g, '');
  text = text.replace(/[✨★☆♪♫♡♥♦♣♠☀☁☂☃☄✦✧✩✪✫✬✭✮✯✰✿❀❁❂❃❄❅❆❇❈❉❊❋]/g, '');
  text = text.replace(/[<>&]/g, ' ');

  // Strip stage-direction and UI hint parentheticals (e.g. （按住往下拉...） / （再往上拉...）)
  text = text.replace(/[（(][^）)]{0,40}[）)]/g, (match) => {
    if (
      /摇尾巴|歪头|眨眼|捂眼|脸红|伸懒腰|打哈欠|轻笑|偷笑|叹气|举爪|抱抱|蹭蹭|按住|往下拉|往上拉|再往上拉|再往下拉|下拉|上拉|可双击|右键|点击|拖拽|拖放|松手|拉回|快捷键|Ctrl|Alt|Shift|已自动|已脱敏/i.test(
        match
      )
    ) {
      return '';
    }
    return match;
  });

  text = text.replace(/[～~]+/g, '，');
  text = text.replace(/\.{3,}|…+/g, '，');
  text = text.replace(/——+/g, '，');
  text = text.replace(/([，,、。！？!?])\1+/g, '$1');
  text = text.replace(/\s+/g, ' ').trim();
  text = text.replace(/^[，,、。！？!?\s]+/, '').trim();

  if (text.length > MAX_SPEECH_CHARS) {
    const slice = text.slice(0, MAX_SPEECH_CHARS);
    const lastStop = Math.max(
      slice.lastIndexOf('。'),
      slice.lastIndexOf('！'),
      slice.lastIndexOf('？'),
      slice.lastIndexOf('!'),
      slice.lastIndexOf('?'),
      slice.lastIndexOf('，'),
      slice.lastIndexOf(',')
    );
    text = lastStop >= 40 ? slice.slice(0, lastStop + 1) : slice;
  }

  return text.trim();
}

function hashSpeechText(cleaned) {
  return crypto
    .createHash('sha1')
    .update(String(cleaned || ''), 'utf8')
    .digest('hex')
    .slice(0, 16);
}

function normalizeTemplateFallback(cleaned) {
  let text = String(cleaned || '');
  // Strip dynamic bracketed app/track/file names like 「VS Code」 so dynamic sentences match generic baked lines
  text = text.replace(/「[^」]{1,36}」/g, '');
  text = text.replace(/\s+/g, ' ');
  text = text.replace(/([，,、。！？!?])\1+/g, '$1');
  text = text.replace(/^[，,、。！？!?\s]+/, '');
  return text.trim();
}

function safeReadAudioFileBase64(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    const buf = fs.readFileSync(filePath);
    if (!buf || buf.length < MIN_VALID_AUDIO_BYTES) return null;
    return buf.toString('base64');
  } catch {
    return null;
  }
}

function writeAudioFileAtomic(filePath, base64Data) {
  try {
    const buf = Buffer.from(base64Data, 'base64');
    if (!buf || buf.length < MIN_VALID_AUDIO_BYTES) return false;
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    try {
      fs.writeFileSync(tmpPath, buf);
      fs.renameSync(tmpPath, filePath);
    } catch {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch {
        // ignore temp cleanup failure
      }
      fs.writeFileSync(filePath, buf);
    }
    return true;
  } catch {
    return false;
  }
}

function formatRatePercent(rateNumber) {
  const clamped = Math.max(0.6, Math.min(1.8, Number(rateNumber) || 1.0));
  const deltaPercent = Math.round((clamped - 1.0) * 100);
  return `${deltaPercent >= 0 ? '+' : ''}${deltaPercent}%`;
}

function formatPitchString(pitchInput) {
  if (typeof pitchInput === 'string' && /^[+-]?\d{1,3}(Hz|%|st)$/i.test(pitchInput.trim())) {
    return pitchInput.trim();
  }
  return '+2Hz';
}

const FISH_EMOTION_TAGS = {
  happy: '[excited]',
  starry_burst: '[excited]',
  proud: '[chuckle]',
  amused: '[chuckle]',
  teasing: '[chuckle]',
  smug: '[chuckle]',
  love: '[whisper]',
  shy: '[whisper]',
  sleepy: '[sigh]',
  pouty: '[sigh]',
  surprised: '[excited]',
};

async function fetchBinaryWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`HTTP ${res.status}: ${errText.slice(0, 180)}`);
    }
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const arrayBuf = await res.arrayBuffer();
    const buf = Buffer.from(arrayBuf);
    if (!buf.length) {
      throw new Error('Empty audio payload');
    }
    const mime = contentType.includes('wav')
      ? 'audio/wav'
      : contentType.includes('ogg')
      ? 'audio/ogg'
      : contentType.includes('flac')
      ? 'audio/flac'
      : 'audio/mpeg';
    return { audioBase64: buf.toString('base64'), mime };
  } finally {
    clearTimeout(timer);
  }
}

async function synthesizeFishAudio(cleaned, cfg, overrideOptions, timeoutMs) {
  const apiKey = (overrideOptions.ttsApiKey || cfg.ttsApiKey || '').trim();
  if (!apiKey) return null;

  const baseUrl = (overrideOptions.ttsBaseUrl || cfg.ttsBaseUrl || 'https://api.fish.audio').replace(/\/+$/, '');
  const endpoint = baseUrl.endsWith('/v1/tts') ? baseUrl : `${baseUrl}/v1/tts`;
  const model = (overrideOptions.ttsModel || cfg.ttsModel || 's3-pro-free').trim();
  const referenceId = (overrideOptions.ttsReferenceId || cfg.ttsReferenceId || '').trim();
  const expression = overrideOptions.expression || 'default';
  const useTags = overrideOptions.ttsEmotionTags !== undefined ? Boolean(overrideOptions.ttsEmotionTags) : cfg.ttsEmotionTags !== false;
  const tag = useTags ? FISH_EMOTION_TAGS[expression] || '' : '';
  const textPayload = tag ? `${tag} ${cleaned}` : cleaned;

  const body = {
    text: textPayload,
    format: 'mp3',
    normalize: true,
    latency: 'balanced',
  };
  if (referenceId) {
    body.reference_id = referenceId;
  }

  return fetchBinaryWithTimeout(
    endpoint,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        model,
      },
      body: JSON.stringify(body),
    },
    timeoutMs
  );
}

async function synthesizeGenieTts(cleaned, cfg, overrideOptions, timeoutMs) {
  const baseUrl = (overrideOptions.ttsBaseUrl || cfg.ttsBaseUrl || 'http://127.0.0.1:8000').replace(/\/+$/, '');
  const endpoint = baseUrl.endsWith('/tts') ? baseUrl : `${baseUrl}/tts`;
  const characterName = (overrideOptions.ttsReferenceId || cfg.ttsReferenceId || 'gemini').trim();

  return fetchBinaryWithTimeout(
    endpoint,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        character_name: characterName,
        text: cleaned,
        split_sentence: true,
      }),
    },
    Math.max(timeoutMs, 15000)
  );
}

async function synthesizeGptSovits(cleaned, cfg, overrideOptions, timeoutMs) {
  const baseUrl = (overrideOptions.ttsBaseUrl || cfg.ttsBaseUrl || 'http://127.0.0.1:9880').replace(/\/+$/, '');
  const endpoint = baseUrl.endsWith('/tts') ? baseUrl : `${baseUrl}/tts`;
  const refAudioPath = (overrideOptions.ttsRefAudioPath || cfg.ttsRefAudioPath || '').trim();
  const promptText = (overrideOptions.ttsPromptText || cfg.ttsPromptText || '').trim();
  const speed = Math.max(0.6, Math.min(1.6, Number(overrideOptions.rate ?? cfg.ttsRate) || 1.0));

  const body = {
    text: cleaned,
    text_lang: 'zh',
    ref_audio_path: refAudioPath,
    prompt_text: promptText,
    prompt_lang: 'zh',
    media_type: 'wav',
    speed_factor: speed,
    streaming_mode: false,
  };

  return fetchBinaryWithTimeout(
    endpoint,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
    Math.max(timeoutMs, 15000)
  );
}

async function synthesizeOpenAiTts(cleaned, cfg, overrideOptions, timeoutMs) {
  const apiKey = (overrideOptions.ttsApiKey || cfg.ttsApiKey || '').trim();
  const baseUrl = (overrideOptions.ttsBaseUrl || cfg.ttsBaseUrl || 'https://api.siliconflow.cn').replace(/\/+$/, '');
  const endpoint = baseUrl.endsWith('/audio/speech')
    ? baseUrl
    : baseUrl.endsWith('/v1')
    ? `${baseUrl}/audio/speech`
    : `${baseUrl}/v1/audio/speech`;
  const model = (overrideOptions.ttsModel || cfg.ttsModel || 'FunAudioLLM/CosyVoice2-0.5B').trim();
  const voice = (overrideOptions.ttsReferenceId || cfg.ttsReferenceId || cfg.ttsVoice || 'FunAudioLLM/CosyVoice2-0.5B:anna').trim();
  const speed = Math.max(0.5, Math.min(2.0, Number(overrideOptions.rate ?? cfg.ttsRate) || 1.0));

  const headers = { 'Content-Type': 'application/json' };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  return fetchBinaryWithTimeout(
    endpoint,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        input: cleaned,
        voice,
        speed,
        response_format: 'mp3',
      }),
    },
    timeoutMs
  );
}

async function synthesizeEdgeTts(cleaned, cfg, overrideOptions, timeoutMs) {
  const mod = loadEdgeTtsModule();
  if (!mod || !mod.MsEdgeTTS || !mod.OUTPUT_FORMAT) {
    return null;
  }

  const { MsEdgeTTS, OUTPUT_FORMAT } = mod;
  const voice =
    (typeof overrideOptions.voice === 'string' && overrideOptions.voice.trim()) ||
    cfg.ttsVoice ||
    'zh-CN-XiaoyiNeural';
  const rate = formatRatePercent(overrideOptions.rate !== undefined ? overrideOptions.rate : cfg.ttsRate);
  const pitch = formatPitchString(overrideOptions.pitch);

  const tts = new MsEdgeTTS();
  let timer = null;
  let activeStream = null;

  try {
    const audioBuffer = await new Promise((resolve, reject) => {
      let settled = false;
      const finish = (err, buf) => {
        if (settled) return;
        settled = true;
        if (timer) {
          clearTimeout(timer);
          timer = null;
        }
        if (err) {
          try {
            if (activeStream && typeof activeStream.destroy === 'function') {
              activeStream.destroy();
            }
          } catch {
            // ignore
          }
          reject(err);
        } else {
          resolve(buf);
        }
      };

      timer = setTimeout(() => finish(new Error('edge-tts synthesis timeout')), Math.min(timeoutMs, 8000));

      (async () => {
        try {
          const outputFormat =
            OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3 || 'audio-24khz-48kbitrate-mono-mp3';
          await tts.setMetadata(voice, outputFormat);
          const streamResult = await tts.toStream(cleaned, { rate, pitch });
          const stream = streamResult && streamResult.audioStream ? streamResult.audioStream : streamResult;
          if (!stream || typeof stream.on !== 'function') {
            finish(new Error('invalid msedge-tts stream'));
            return;
          }
          activeStream = stream;
          const chunks = [];
          stream.on('data', (chunk) => {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
          });
          stream.on('error', (err) => finish(err || new Error('edge-tts stream error')));
          stream.on('end', () => finish(null, Buffer.concat(chunks)));
          stream.on('close', () => finish(null, Buffer.concat(chunks)));
        } catch (err) {
          finish(err);
        }
      })();
    });

    if (!audioBuffer || audioBuffer.length === 0) return null;
    return { audioBase64: audioBuffer.toString('base64'), mime: 'audio/mpeg' };
  } finally {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    try {
      if (typeof tts.close === 'function') tts.close();
    } catch {
      // ignore
    }
  }
}

function createTtsService(configStore, options = {}) {
  const defaultRoot = path.resolve(__dirname, '..', '..');
  const appRoot =
    options && typeof options.appRoot === 'string' && options.appRoot.trim()
      ? path.resolve(options.appRoot.trim())
      : defaultRoot;
  const userDataRoot =
    options && typeof options.userDataRoot === 'string' && options.userDataRoot.trim()
      ? path.resolve(options.userDataRoot.trim())
      : appRoot;
  const diskCacheDir = path.join(userDataRoot, 'data', 'voice-cache');

  let cachedBakedDir = null;
  let cachedBakedManifest = null;

  function loadBakedBank() {
    if (cachedBakedDir && cachedBakedManifest) {
      return { dir: cachedBakedDir, manifest: cachedBakedManifest };
    }
    const candidates = [
      path.join(appRoot, 'dist', 'audio', 'builtin-voices'),
      path.join(appRoot, 'public', 'audio', 'builtin-voices'),
    ];
    for (const dir of candidates) {
      const manifestPath = path.join(dir, 'manifest.json');
      try {
        if (!fs.existsSync(manifestPath)) continue;
        const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        if (parsed && typeof parsed === 'object' && parsed.entries && typeof parsed.entries === 'object') {
          cachedBakedDir = dir;
          cachedBakedManifest = parsed;
          return { dir: cachedBakedDir, manifest: cachedBakedManifest };
        }
      } catch {
        // ignore malformed manifest and keep scanning
      }
    }
    // Also tolerate direct mp3 lookup even if manifest.json hasn't been written yet
    for (const dir of candidates) {
      try {
        if (fs.existsSync(dir)) {
          return { dir, manifest: null };
        }
      } catch {
        // ignore
      }
    }
    return { dir: null, manifest: null };
  }

  function lookupBakedAudio(hash) {
    const { dir, manifest } = loadBakedBank();
    if (!dir) return null;
    if (manifest && manifest.entries && manifest.entries[hash]) {
      const entry = manifest.entries[hash];
      const relFile =
        typeof entry === 'string'
          ? entry
          : entry && typeof entry.file === 'string'
          ? entry.file
          : `${hash}.mp3`;
      const base64 = safeReadAudioFileBase64(path.join(dir, path.basename(relFile)));
      if (base64) return base64;
    }
    return safeReadAudioFileBase64(path.join(dir, `${hash}.mp3`));
  }

  function lookupDiskCacheAudio(hash) {
    return safeReadAudioFileBase64(path.join(diskCacheDir, `${hash}.mp3`));
  }

  function countDiskCacheFiles() {
    try {
      if (!fs.existsSync(diskCacheDir)) return 0;
      return fs.readdirSync(diskCacheDir).filter((name) => name.toLowerCase().endsWith('.mp3')).length;
    } catch {
      return 0;
    }
  }

  function getVoiceBankStatus() {
    const cfg = configStore ? configStore.getConfig() : {};
    const { dir, manifest } = loadBakedBank();
    let bakedCount = 0;
    if (manifest && manifest.entries && typeof manifest.entries === 'object') {
      bakedCount = Object.keys(manifest.entries).length;
    } else if (dir) {
      try {
        bakedCount = fs.readdirSync(dir).filter((name) => name.toLowerCase().endsWith('.mp3')).length;
      } catch {
        bakedCount = 0;
      }
    }
    return {
      bakedCount,
      diskCacheCount: countDiskCacheFiles(),
      builtinEnabled: cfg.ttsBuiltinEnabled !== false,
      realtimeEnabled: cfg.ttsRealtimeEnabled !== false,
      model: (cfg.ttsModel || 's3-pro-free').trim(),
      referenceId: (cfg.ttsReferenceId || '').trim(),
      hasTtsApiKey: Boolean(cfg.ttsApiKey && String(cfg.ttsApiKey).trim()),
    };
  }

  async function runActiveEngine(cleaned, cfg, opts, mode, timeoutMs) {
    if (mode === 'fish-audio') {
      return synthesizeFishAudio(cleaned, cfg, opts, timeoutMs);
    }
    if (mode === 'genie-tts') {
      return synthesizeGenieTts(cleaned, cfg, opts, timeoutMs);
    }
    if (mode === 'gpt-sovits') {
      return synthesizeGptSovits(cleaned, cfg, opts, timeoutMs);
    }
    if (mode === 'openai-tts') {
      return synthesizeOpenAiTts(cleaned, cfg, opts, timeoutMs);
    }
    if (mode === 'edge-tts') {
      return synthesizeEdgeTts(cleaned, cfg, opts, timeoutMs);
    }
    return null;
  }

  async function synthesize(text, overrideOptions = {}) {
    const opts =
      typeof overrideOptions === 'string'
        ? { expression: overrideOptions }
        : overrideOptions && typeof overrideOptions === 'object'
        ? overrideOptions
        : {};
    const cfg = configStore ? configStore.getConfig() : {};
    const forceTest = Boolean(opts.forceTest);
    const source = opts.source === 'builtin' ? 'builtin' : 'realtime';
    const rawMode = opts.ttsMode || cfg.ttsMode || 'fish-audio';
    const mode = forceTest && rawMode === 'off' ? 'fish-audio' : rawMode;

    if (mode === 'off' && !forceTest) {
      return null;
    }

    const cleaned = cleanTextForSpeech(text);
    if (!cleaned) {
      return null;
    }

    const hash = hashSpeechText(cleaned);
    const timeoutMs = Math.max(
      2000,
      Math.min(20000, Number(opts.timeoutMs) || DEFAULT_TIMEOUT_MS)
    );

    if (source === 'builtin') {
      if (cfg.ttsBuiltinEnabled === false && !forceTest) {
        return null;
      }

      // 1. Baked static voice bank (0ms, 0 network)
      const bakedBase64 = lookupBakedAudio(hash);
      if (bakedBase64) {
        return {
          audioBase64: bakedBase64,
          mime: 'audio/mpeg',
          source: 'builtin',
          cached: true,
          cacheLayer: 'baked',
        };
      }

      // 2. Local writable disk cache (0 network)
      const diskBase64 = lookupDiskCacheAudio(hash);
      if (diskBase64) {
        return {
          audioBase64: diskBase64,
          mime: 'audio/mpeg',
          source: 'builtin',
          cached: true,
          cacheLayer: 'disk',
        };
      }

      // 3. Template fallback in baked static bank (strips 「AppName」 brackets)
      const templateNormalized = normalizeTemplateFallback(cleaned);
      if (templateNormalized && templateNormalized !== cleaned) {
        const templateHash = hashSpeechText(templateNormalized);
        const templateBase64 = lookupBakedAudio(templateHash);
        if (templateBase64) {
          return {
            audioBase64: templateBase64,
            mime: 'audio/mpeg',
            source: 'builtin',
            cached: true,
            cacheLayer: 'baked-template',
          };
        }
      }

      // 4. Cache miss: synthesize ONCE if active non-web-speech engine is ready, and persist to disk cache
      if (mode === 'web-speech') {
        return null;
      }
      if (mode === 'fish-audio' && !(opts.ttsApiKey || cfg.ttsApiKey || '').trim()) {
        return null;
      }

      try {
        const synthesized = await runActiveEngine(cleaned, cfg, opts, mode, timeoutMs);
        if (!synthesized || !synthesized.audioBase64) return null;
        if (synthesized.mime === 'audio/mpeg') {
          writeAudioFileAtomic(path.join(diskCacheDir, `${hash}.mp3`), synthesized.audioBase64);
        }
        return {
          audioBase64: synthesized.audioBase64,
          mime: synthesized.mime || 'audio/mpeg',
          source: 'builtin',
          cached: false,
          cacheLayer: 'synthesized-and-cached',
        };
      } catch (err) {
        process.stderr.write(`[ttsService:${mode}:builtin] synthesis failed: ${err.message}\n`);
        return null;
      }
    }

    // source === 'realtime'
    if (cfg.ttsRealtimeEnabled === false && !forceTest) {
      return null;
    }
    if (mode === 'web-speech') {
      return null;
    }

    // Optional repeat-reply disk cache hit (bypassed when forceTest is true so Live Test calls Fish Audio!)
    if (!forceTest) {
      const diskHit = lookupDiskCacheAudio(hash);
      if (diskHit) {
        return {
          audioBase64: diskHit,
          mime: 'audio/mpeg',
          source: 'realtime',
          cached: true,
          cacheLayer: 'disk',
        };
      }
    }

    try {
      const live = await runActiveEngine(cleaned, cfg, opts, mode, timeoutMs);
      if (!live || !live.audioBase64) return null;
      return {
        audioBase64: live.audioBase64,
        mime: live.mime || 'audio/mpeg',
        source: 'realtime',
        cached: false,
        cacheLayer: 'live',
      };
    } catch (err) {
      process.stderr.write(`[ttsService:${mode}:realtime] synthesis failed: ${err.message}\n`);
      return null;
    }
  }

  return {
    synthesize,
    synthesizeSpeech: synthesize,
    cleanTextForSpeech,
    hashSpeechText,
    normalizeTemplateFallback,
    getVoiceBankStatus,
  };
}

module.exports = {
  createTtsService,
  cleanTextForSpeech,
  hashSpeechText,
  normalizeTemplateFallback,
};
