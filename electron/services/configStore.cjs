'use strict';

const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_CONFIG = Object.freeze({
  // Gemini Hydrogen API / Optional ACP Settings
  apiKey: '',
  apiProvider: 'gemini-native',
  baseUrl: 'https://generativelanguage.googleapis.com',
  model: 'gemini-4-hydrogen',
  thinkingLevel: 'low',
  temperature: 0.85,
  acpCommand: 'agy',
  acpArgs: 'acp --stdio',
  acpModel: '',

  // API Cost Control & Daily Budget (Wave 11)
  dailyApiCallBudget: 30,
  apiCostSaverMode: true,

  // Persona & User Identity
  userName: '主人',
  petName: 'Gemini娘',
  customPersonaPrompt: '',

  // Screen Vision & Privacy
  screenVisionEnabled: true,
  screenCaptureIntervalSec: 120,
  privacyBlindfold: false,
  privacyBlacklist: [
    '1password',
    'keepass',
    'bitwarden',
    'lastpass',
    '银行',
    'bank',
    '支付宝',
    'alipay',
    '微信支付',
    '无痕',
    'inprivate',
    'incognito',
    'password',
    'wallet',
    'metamask',
    'secrets.local',
  ],
  includeScreenInChatByDefault: true,

  // Proactive Behavior & Speech
  proactiveEnabled: true,
  proactiveIntervalMin: 5,
  doNotDisturb: false,
  quietHoursEnabled: false,
  quietHoursStart: 1,
  quietHoursEnd: 7,
  focusReminderMinutes: 45,

  // Shared Memory (Enabled by default!)
  sharedMemoryEnabled: true,
  sharedMemorySyncPath: '',
  externalSharedMemoryPath: '',
  autoExtractMemories: true,
  cloudMemoryWebhookUrl: '',
  cloudMemoryWebhookSecret: '',
  cloudMemoryRcloneRemote: '',

  // Voice & TTS (Fish Audio 双通道语音：内置本地 MP3 + 实时 LLM 合成，独立开关与音量)
  ttsMode: 'fish-audio',
  ttsVoice: 'zh-CN-XiaoyiNeural',
  ttsRate: 1.05,
  ttsVolume: 0.85,
  ttsBuiltinEnabled: true,
  ttsRealtimeEnabled: true,
  ttsBuiltinVolume: 0.85,
  ttsRealtimeVolume: 0.95,
  ttsApiKey: '',
  ttsBaseUrl: 'https://api.fish.audio',
  ttsModel: 's3-pro-free',
  ttsReferenceId: '',
  ttsRefAudioPath: '',
  ttsPromptText: '',
  ttsEmotionTags: true,

  // Pet Visuals & Physics
  petScale: 1.0,
  showVfxParticles: true,
  gazeFollowGlobalCursor: true,
  clickThroughLocked: false,
  ecoMode: true,

  // Screen-World-As-Home (屏幕家园生态引擎)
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

  // Autonomous Hotkey-Free Agency (Wave 7 / Wave 11 budgeted window-switch auto-vision)
  autoProactiveVision: true,
  autoApproachCursor: true,
  autoPrivacyShield: true,
  autoSmartYield: true,
  autoMiniGames: true,

  // Autonomous Real Wardrobe (Wave 6 / Wave 11 manual-only default)
  autoOutfitEnabled: false,
  activeOutfitId: 'starlight_idol',

  // Calm Companion Rhythm (Wave 10: 'calm' | 'normal' | 'lively', default peaceful 'calm')
  activityCalmness: 'calm',
});

const VALID_OUTFIT_IDS = new Set([
  'starlight_idol',
  'starlight_hoodie',
  'astral_pajamas',
  'prism_sailor',
  'celestial_maid',
  'nebula_winter',
  'starlight_barefoot',
  'cozy_knit_barefoot',
]);

const VALID_ACTIVITY_CALMNESS = new Set(['calm', 'normal', 'lively']);

const LEGACY_OUTFIT_ALIASES = Object.freeze({
  aurora_coder: 'starlight_hoodie',
  midnight_lounge: 'astral_pajamas',
  sakura_prism: 'celestial_maid',
  celestial_gold: 'prism_sailor',
  eclipse_neon: 'nebula_winter',
});

function normalizeOutfitId(raw, fallback = 'starlight_idol') {
  if (typeof raw !== 'string') return fallback;
  const key = raw.trim().toLowerCase();
  if (!key) return fallback;
  if (VALID_OUTFIT_IDS.has(key)) return key;
  if (LEGACY_OUTFIT_ALIASES[key]) return LEGACY_OUTFIT_ALIASES[key];
  return fallback;
}

const VALID_PROVIDERS = new Set(['acp', 'gemini-native', 'openai-compatible']);
const VALID_THINKING_LEVELS = new Set(['low', 'medium', 'high']);
const VALID_TTS_MODES = new Set([
  'fish-audio',
  'genie-tts',
  'gpt-sovits',
  'openai-tts',
  'edge-tts',
  'web-speech',
  'off',
]);

function clampNumber(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

function clampInt(value, min, max, fallback) {
  return Math.round(clampNumber(value, min, max, fallback));
}

function normalizeBlacklist(list, fallback) {
  if (!Array.isArray(list)) return [...fallback];
  const cleaned = list
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean);
  return cleaned.length > 0 ? Array.from(new Set(cleaned)) : [];
}

function normalizeBaseUrl(raw, fallback) {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim().replace(/\/+$/, '');
  return trimmed || fallback;
}

function normalizeWebhookUrl(raw, fallback = '') {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim().slice(0, 1024);
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // reject malformed non-http(s) URLs
  }
  return fallback;
}

function normalizeRcloneRemote(raw, fallback = '') {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[\r\n\0]/g, '').trim().slice(0, 512);
  if (!cleaned) return '';
  if (cleaned.startsWith('-')) return fallback;
  return cleaned;
}

function maskApiKey(apiKey) {
  const key = typeof apiKey === 'string' ? apiKey.trim() : '';
  if (!key) return '';
  if (key.length <= 8) {
    return `••••${key.slice(-2)}`;
  }
  if (key.startsWith('sk-')) {
    return `sk-••••${key.slice(-4)}`;
  }
  return `${key.slice(0, 4)}••••${key.slice(-4)}`;
}

function isMaskedPlaceholder(value) {
  if (typeof value !== 'string') return false;
  return value.includes('••••') || value.includes('••') || value.includes('***');
}

function safeReadJson(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    if (!raw.trim()) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function safeWriteJson(filePath, data) {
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

function sanitizeConfigObject(base, patch) {
  const initialExternalPath =
    (typeof base.externalSharedMemoryPath === 'string' && base.externalSharedMemoryPath.trim()) ||
    (typeof base.sharedMemorySyncPath === 'string' && base.sharedMemorySyncPath.trim()) ||
    '';
  const next = {
    ...base,
    privacyBlacklist: [...(base.privacyBlacklist || DEFAULT_CONFIG.privacyBlacklist)],
    activeOutfitId: normalizeOutfitId(base.activeOutfitId, DEFAULT_CONFIG.activeOutfitId),
    sharedMemorySyncPath: initialExternalPath,
    externalSharedMemoryPath: initialExternalPath,
    dailyApiCallBudget: clampInt(base.dailyApiCallBudget, 0, 500, DEFAULT_CONFIG.dailyApiCallBudget),
    apiCostSaverMode:
      base.apiCostSaverMode !== undefined
        ? Boolean(base.apiCostSaverMode)
        : DEFAULT_CONFIG.apiCostSaverMode,
    cloudMemoryWebhookUrl: normalizeWebhookUrl(base.cloudMemoryWebhookUrl, ''),
    cloudMemoryRcloneRemote: normalizeRcloneRemote(base.cloudMemoryRcloneRemote, ''),
  };

  if (!patch || typeof patch !== 'object') {
    delete next.apiKey;
    delete next.hasApiKey;
    delete next.ttsApiKey;
    delete next.hasTtsApiKey;
    delete next.cloudMemoryWebhookSecret;
    delete next.hasCloudMemoryWebhookSecret;
    return next;
  }

  if (typeof patch.apiProvider === 'string' && VALID_PROVIDERS.has(patch.apiProvider)) {
    next.apiProvider = patch.apiProvider;
  }
  if (typeof patch.baseUrl === 'string') {
    next.baseUrl = normalizeBaseUrl(patch.baseUrl, DEFAULT_CONFIG.baseUrl);
  }
  if (typeof patch.model === 'string' && patch.model.trim()) {
    next.model = patch.model.trim();
  }
  if (typeof patch.acpCommand === 'string') {
    next.acpCommand = patch.acpCommand.trim().slice(0, 260) || DEFAULT_CONFIG.acpCommand;
  }
  if (typeof patch.acpArgs === 'string') {
    next.acpArgs = patch.acpArgs.trim().slice(0, 512);
  }
  if (typeof patch.acpModel === 'string') {
    next.acpModel = patch.acpModel.trim().slice(0, 128);
  }
  if (typeof patch.thinkingLevel === 'string' && VALID_THINKING_LEVELS.has(patch.thinkingLevel)) {
    next.thinkingLevel = patch.thinkingLevel;
  }
  if (patch.temperature !== undefined) {
    next.temperature = clampNumber(patch.temperature, 0, 2, next.temperature);
  }
  if (patch.dailyApiCallBudget !== undefined) {
    next.dailyApiCallBudget = clampInt(patch.dailyApiCallBudget, 0, 500, next.dailyApiCallBudget);
  }
  if (patch.apiCostSaverMode !== undefined) {
    next.apiCostSaverMode = Boolean(patch.apiCostSaverMode);
  }

  if (typeof patch.userName === 'string') {
    next.userName = patch.userName.trim() || DEFAULT_CONFIG.userName;
  }
  if (typeof patch.petName === 'string') {
    next.petName = patch.petName.trim() || DEFAULT_CONFIG.petName;
  }
  if (typeof patch.customPersonaPrompt === 'string') {
    next.customPersonaPrompt = patch.customPersonaPrompt.slice(0, 4000);
  }

  if (patch.screenVisionEnabled !== undefined) {
    next.screenVisionEnabled = Boolean(patch.screenVisionEnabled);
  }
  if (patch.screenCaptureIntervalSec !== undefined) {
    next.screenCaptureIntervalSec = clampInt(
      patch.screenCaptureIntervalSec,
      15,
      3600,
      next.screenCaptureIntervalSec
    );
  }
  if (patch.privacyBlindfold !== undefined) {
    next.privacyBlindfold = Boolean(patch.privacyBlindfold);
  }
  if (Array.isArray(patch.privacyBlacklist)) {
    next.privacyBlacklist = normalizeBlacklist(patch.privacyBlacklist, next.privacyBlacklist);
  }
  if (patch.includeScreenInChatByDefault !== undefined) {
    next.includeScreenInChatByDefault = Boolean(patch.includeScreenInChatByDefault);
  }

  if (patch.proactiveEnabled !== undefined) {
    next.proactiveEnabled = Boolean(patch.proactiveEnabled);
  }
  if (patch.proactiveIntervalMin !== undefined) {
    next.proactiveIntervalMin = clampInt(
      patch.proactiveIntervalMin,
      1,
      120,
      next.proactiveIntervalMin
    );
  }
  if (patch.doNotDisturb !== undefined) {
    next.doNotDisturb = Boolean(patch.doNotDisturb);
  }
  if (patch.quietHoursEnabled !== undefined) {
    next.quietHoursEnabled = Boolean(patch.quietHoursEnabled);
  }
  if (patch.quietHoursStart !== undefined) {
    next.quietHoursStart = clampInt(patch.quietHoursStart, 0, 23, next.quietHoursStart);
  }
  if (patch.quietHoursEnd !== undefined) {
    next.quietHoursEnd = clampInt(patch.quietHoursEnd, 0, 23, next.quietHoursEnd);
  }
  if (patch.focusReminderMinutes !== undefined) {
    next.focusReminderMinutes = clampInt(
      patch.focusReminderMinutes,
      10,
      240,
      next.focusReminderMinutes
    );
  }

  if (patch.sharedMemoryEnabled !== undefined) {
    next.sharedMemoryEnabled = Boolean(patch.sharedMemoryEnabled);
  }
  const hasSyncPathPatch = typeof patch.sharedMemorySyncPath === 'string';
  const hasExternalPathPatch = typeof patch.externalSharedMemoryPath === 'string';
  if (hasSyncPathPatch || hasExternalPathPatch) {
    const syncedVal = hasExternalPathPatch
      ? hasSyncPathPatch
        ? patch.externalSharedMemoryPath.trim() !== next.externalSharedMemoryPath
          ? patch.externalSharedMemoryPath.trim()
          : patch.sharedMemorySyncPath.trim()
        : patch.externalSharedMemoryPath.trim()
      : patch.sharedMemorySyncPath.trim();
    next.sharedMemorySyncPath = syncedVal;
    next.externalSharedMemoryPath = syncedVal;
  }
  if (patch.autoExtractMemories !== undefined) {
    next.autoExtractMemories = Boolean(patch.autoExtractMemories);
  }
  if (typeof patch.cloudMemoryWebhookUrl === 'string') {
    next.cloudMemoryWebhookUrl = normalizeWebhookUrl(
      patch.cloudMemoryWebhookUrl,
      next.cloudMemoryWebhookUrl
    );
  }
  if (typeof patch.cloudMemoryRcloneRemote === 'string') {
    next.cloudMemoryRcloneRemote = normalizeRcloneRemote(
      patch.cloudMemoryRcloneRemote,
      next.cloudMemoryRcloneRemote
    );
  }

  if (typeof patch.ttsMode === 'string' && VALID_TTS_MODES.has(patch.ttsMode)) {
    next.ttsMode = patch.ttsMode;
  }
  if (typeof patch.ttsVoice === 'string' && patch.ttsVoice.trim()) {
    next.ttsVoice = patch.ttsVoice.trim();
  }
  if (patch.ttsRate !== undefined) {
    next.ttsRate = clampNumber(patch.ttsRate, 0.5, 2.0, next.ttsRate);
  }
  if (patch.ttsVolume !== undefined) {
    next.ttsVolume = clampNumber(patch.ttsVolume, 0, 1, next.ttsVolume);
  }
  if (patch.ttsBuiltinEnabled !== undefined) {
    next.ttsBuiltinEnabled = Boolean(patch.ttsBuiltinEnabled);
  }
  if (patch.ttsRealtimeEnabled !== undefined) {
    next.ttsRealtimeEnabled = Boolean(patch.ttsRealtimeEnabled);
  }
  if (patch.ttsBuiltinVolume !== undefined) {
    next.ttsBuiltinVolume = clampNumber(patch.ttsBuiltinVolume, 0, 1, next.ttsBuiltinVolume);
  }
  if (patch.ttsRealtimeVolume !== undefined) {
    next.ttsRealtimeVolume = clampNumber(patch.ttsRealtimeVolume, 0, 1, next.ttsRealtimeVolume);
  }
  if (typeof patch.ttsBaseUrl === 'string') {
    next.ttsBaseUrl = normalizeBaseUrl(patch.ttsBaseUrl, '');
  }
  if (typeof patch.ttsModel === 'string') {
    next.ttsModel = patch.ttsModel.trim().slice(0, 128);
  }
  if (typeof patch.ttsReferenceId === 'string') {
    next.ttsReferenceId = patch.ttsReferenceId.trim().slice(0, 160);
  }
  if (typeof patch.ttsRefAudioPath === 'string') {
    next.ttsRefAudioPath = patch.ttsRefAudioPath.trim().slice(0, 512);
  }
  if (typeof patch.ttsPromptText === 'string') {
    next.ttsPromptText = patch.ttsPromptText.trim().slice(0, 400);
  }
  if (patch.ttsEmotionTags !== undefined) {
    next.ttsEmotionTags = Boolean(patch.ttsEmotionTags);
  }

  if (patch.petScale !== undefined) {
    next.petScale = clampNumber(patch.petScale, 0.5, 2.2, next.petScale);
  }
  if (patch.showVfxParticles !== undefined) {
    next.showVfxParticles = Boolean(patch.showVfxParticles);
  }
  if (patch.gazeFollowGlobalCursor !== undefined) {
    next.gazeFollowGlobalCursor = Boolean(patch.gazeFollowGlobalCursor);
  }
  if (patch.clickThroughLocked !== undefined) {
    next.clickThroughLocked = Boolean(patch.clickThroughLocked);
  }
  if (patch.ecoMode !== undefined) {
    next.ecoMode = Boolean(patch.ecoMode);
  }

  // Screen-World-As-Home (屏幕家园生态引擎)
  if (patch.freeFlightMode !== undefined) {
    next.freeFlightMode = Boolean(patch.freeFlightMode);
  }
  if (patch.worldRoamEnabled !== undefined) {
    next.worldRoamEnabled = Boolean(patch.worldRoamEnabled);
  }
  if (patch.worldPerchEnabled !== undefined) {
    next.worldPerchEnabled = Boolean(patch.worldPerchEnabled);
  }
  if (patch.worldEdgePeekEnabled !== undefined) {
    next.worldEdgePeekEnabled = Boolean(patch.worldEdgePeekEnabled);
  }
  if (patch.worldGravityEnabled !== undefined) {
    next.worldGravityEnabled = Boolean(patch.worldGravityEnabled);
  }
  if (patch.worldCursorPlayEnabled !== undefined) {
    next.worldCursorPlayEnabled = Boolean(patch.worldCursorPlayEnabled);
  }
  if (patch.worldClipboardWatchEnabled !== undefined) {
    next.worldClipboardWatchEnabled = Boolean(patch.worldClipboardWatchEnabled);
  }
  if (patch.worldSystemEmpathyEnabled !== undefined) {
    next.worldSystemEmpathyEnabled = Boolean(patch.worldSystemEmpathyEnabled);
  }
  if (patch.worldMusicVibeEnabled !== undefined) {
    next.worldMusicVibeEnabled = Boolean(patch.worldMusicVibeEnabled);
  }
  if (patch.worldAutoDodgeFullscreen !== undefined) {
    next.worldAutoDodgeFullscreen = Boolean(patch.worldAutoDodgeFullscreen);
  }

  // Autonomous Hotkey-Free Agency (Wave 7)
  if (patch.autoProactiveVision !== undefined) {
    next.autoProactiveVision = Boolean(patch.autoProactiveVision);
  }
  if (patch.autoApproachCursor !== undefined) {
    next.autoApproachCursor = Boolean(patch.autoApproachCursor);
  }
  if (patch.autoPrivacyShield !== undefined) {
    next.autoPrivacyShield = Boolean(patch.autoPrivacyShield);
  }
  if (patch.autoSmartYield !== undefined) {
    next.autoSmartYield = Boolean(patch.autoSmartYield);
  }
  if (patch.autoMiniGames !== undefined) {
    next.autoMiniGames = Boolean(patch.autoMiniGames);
  }

  // Autonomous Real Wardrobe (Wave 6 / Wave 10)
  if (patch.autoOutfitEnabled !== undefined) {
    next.autoOutfitEnabled = Boolean(patch.autoOutfitEnabled);
  }
  if (typeof patch.activeOutfitId === 'string') {
    next.activeOutfitId = normalizeOutfitId(patch.activeOutfitId, next.activeOutfitId);
  }

  // Calm Companion Rhythm (Wave 10)
  if (typeof patch.activityCalmness === 'string') {
    const mode = patch.activityCalmness.trim().toLowerCase();
    if (VALID_ACTIVITY_CALMNESS.has(mode)) {
      next.activityCalmness = mode;
    }
  }

  delete next.apiKey;
  delete next.hasApiKey;
  delete next.ttsApiKey;
  delete next.hasTtsApiKey;
  delete next.cloudMemoryWebhookSecret;
  delete next.hasCloudMemoryWebhookSecret;
  return next;
}

function createConfigStore(projectRoot, onChange) {
  const rootDir = projectRoot || process.cwd();
  const dataDir = path.join(rootDir, 'data');
  const configPath = path.join(dataDir, 'config.json');
  const secretsPath = path.join(dataDir, 'secrets.local.json');

  fs.mkdirSync(dataDir, { recursive: true });

  // Load non-secret config
  const rawConfig = safeReadJson(configPath);
  const migratedApiKey =
    rawConfig && typeof rawConfig.apiKey === 'string' && !isMaskedPlaceholder(rawConfig.apiKey)
      ? rawConfig.apiKey.trim()
      : '';
  const migratedWebhookSecret =
    rawConfig &&
    typeof rawConfig.cloudMemoryWebhookSecret === 'string' &&
    !isMaskedPlaceholder(rawConfig.cloudMemoryWebhookSecret)
      ? rawConfig.cloudMemoryWebhookSecret.trim()
      : '';

  let nonSecretConfig = sanitizeConfigObject(DEFAULT_CONFIG, rawConfig || {});

  // Load secrets separately
  const rawSecrets = safeReadJson(secretsPath);
  let savedApiKey = '';
  let explicitlyCleared = false;
  let savedTtsApiKey = '';
  let ttsKeyCleared = false;
  let savedCloudMemoryWebhookSecret = '';
  let cloudMemoryWebhookSecretCleared = false;
  let needsSecretMigrationWrite = false;

  if (rawSecrets && typeof rawSecrets.apiKey === 'string') {
    savedApiKey = rawSecrets.apiKey.trim();
    explicitlyCleared = Boolean(rawSecrets.cleared) && !savedApiKey;
  } else if (migratedApiKey) {
    savedApiKey = migratedApiKey;
    needsSecretMigrationWrite = true;
  }
  if (rawSecrets && typeof rawSecrets.ttsApiKey === 'string') {
    savedTtsApiKey = rawSecrets.ttsApiKey.trim();
    ttsKeyCleared = Boolean(rawSecrets.ttsKeyCleared) && !savedTtsApiKey;
  }
  if (rawSecrets && typeof rawSecrets.cloudMemoryWebhookSecret === 'string') {
    savedCloudMemoryWebhookSecret = rawSecrets.cloudMemoryWebhookSecret.trim();
    cloudMemoryWebhookSecretCleared =
      Boolean(rawSecrets.cloudMemoryWebhookSecretCleared) && !savedCloudMemoryWebhookSecret;
  } else if (migratedWebhookSecret) {
    savedCloudMemoryWebhookSecret = migratedWebhookSecret;
    needsSecretMigrationWrite = true;
  }

  if (needsSecretMigrationWrite) {
    try {
      safeWriteJson(secretsPath, {
        apiKey: savedApiKey,
        cleared: explicitlyCleared,
        ttsApiKey: savedTtsApiKey,
        ttsKeyCleared,
        cloudMemoryWebhookSecret: savedCloudMemoryWebhookSecret,
        cloudMemoryWebhookSecretCleared,
        updatedAt: new Date().toISOString(),
      });
      safeWriteJson(configPath, nonSecretConfig);
    } catch {
      // ignore migration write failure
    }
  }

  // Persist default config on first boot so user can inspect non-secret config.json
  if (!fs.existsSync(configPath)) {
    try {
      safeWriteJson(configPath, nonSecretConfig);
    } catch {
      // ignore initial write failure
    }
  }

  function resolveApiKey() {
    if (savedApiKey) return savedApiKey;
    if (explicitlyCleared) return '';
    return typeof process.env.GEMINI_API_KEY === 'string' ? process.env.GEMINI_API_KEY.trim() : '';
  }

  function resolveTtsApiKey() {
    if (savedTtsApiKey) return savedTtsApiKey;
    if (ttsKeyCleared) return '';
    return typeof process.env.FISH_AUDIO_API_KEY === 'string' ? process.env.FISH_AUDIO_API_KEY.trim() : '';
  }

  function resolveCloudMemoryWebhookSecret() {
    if (savedCloudMemoryWebhookSecret) return savedCloudMemoryWebhookSecret;
    if (cloudMemoryWebhookSecretCleared) return '';
    return typeof process.env.CLOUD_MEMORY_WEBHOOK_SECRET === 'string'
      ? process.env.CLOUD_MEMORY_WEBHOOK_SECRET.trim()
      : '';
  }

  function getConfig() {
    const apiKey = resolveApiKey();
    const ttsApiKey = resolveTtsApiKey();
    const cloudMemoryWebhookSecret = resolveCloudMemoryWebhookSecret();
    return {
      ...nonSecretConfig,
      privacyBlacklist: [...nonSecretConfig.privacyBlacklist],
      apiKey,
      hasApiKey: Boolean(apiKey),
      ttsApiKey,
      hasTtsApiKey: Boolean(ttsApiKey),
      cloudMemoryWebhookSecret,
      hasCloudMemoryWebhookSecret: Boolean(cloudMemoryWebhookSecret),
    };
  }

  function getPublicConfig() {
    const apiKey = resolveApiKey();
    const ttsApiKey = resolveTtsApiKey();
    const cloudMemoryWebhookSecret = resolveCloudMemoryWebhookSecret();
    return {
      ...nonSecretConfig,
      privacyBlacklist: [...nonSecretConfig.privacyBlacklist],
      apiKey: maskApiKey(apiKey),
      hasApiKey: Boolean(apiKey),
      ttsApiKey: maskApiKey(ttsApiKey),
      hasTtsApiKey: Boolean(ttsApiKey),
      cloudMemoryWebhookSecret: maskApiKey(cloudMemoryWebhookSecret),
      hasCloudMemoryWebhookSecret: Boolean(cloudMemoryWebhookSecret),
    };
  }

  function updateConfig(patch) {
    if (!patch || typeof patch !== 'object') {
      return getPublicConfig();
    }

    nonSecretConfig = sanitizeConfigObject(nonSecretConfig, patch);

    let secretChanged = false;
    if (typeof patch.apiKey === 'string') {
      const trimmed = patch.apiKey.trim();
      if (trimmed === '') {
        savedApiKey = '';
        explicitlyCleared = true;
        secretChanged = true;
      } else if (!isMaskedPlaceholder(trimmed)) {
        savedApiKey = trimmed;
        explicitlyCleared = false;
        secretChanged = true;
      }
    }
    if (typeof patch.ttsApiKey === 'string') {
      const trimmed = patch.ttsApiKey.trim();
      if (trimmed === '') {
        savedTtsApiKey = '';
        ttsKeyCleared = true;
        secretChanged = true;
      } else if (!isMaskedPlaceholder(trimmed)) {
        savedTtsApiKey = trimmed;
        ttsKeyCleared = false;
        secretChanged = true;
      }
    }
    if (typeof patch.cloudMemoryWebhookSecret === 'string') {
      const trimmed = patch.cloudMemoryWebhookSecret.trim();
      if (trimmed === '') {
        savedCloudMemoryWebhookSecret = '';
        cloudMemoryWebhookSecretCleared = true;
        secretChanged = true;
      } else if (!isMaskedPlaceholder(trimmed)) {
        savedCloudMemoryWebhookSecret = trimmed;
        cloudMemoryWebhookSecretCleared = false;
        secretChanged = true;
      }
    }

    try {
      safeWriteJson(configPath, nonSecretConfig);
    } catch (err) {
      process.stderr.write(`[configStore] failed to save config.json: ${err.message}\n`);
    }

    if (secretChanged) {
      try {
        safeWriteJson(secretsPath, {
          apiKey: savedApiKey,
          cleared: explicitlyCleared,
          ttsApiKey: savedTtsApiKey,
          ttsKeyCleared,
          cloudMemoryWebhookSecret: savedCloudMemoryWebhookSecret,
          cloudMemoryWebhookSecretCleared,
          updatedAt: new Date().toISOString(),
        });
      } catch (err) {
        process.stderr.write(`[configStore] failed to save secrets.local.json: ${err.message}\n`);
      }
    }

    const publicCfg = getPublicConfig();
    if (typeof onChange === 'function') {
      try {
        onChange(publicCfg);
      } catch {
        // ignore listener failure
      }
    }
    return publicCfg;
  }

  function hasApiKey() {
    if (nonSecretConfig.apiProvider === 'acp') return true;
    return Boolean(resolveApiKey());
  }

  function getSecretsPath() {
    return secretsPath;
  }

  function getConfigPath() {
    return configPath;
  }

  return {
    getConfig,
    getPublicConfig,
    updateConfig,
    hasApiKey,
    getSecretsPath,
    getConfigPath,
  };
}

module.exports = {
  createConfigStore,
  DEFAULT_CONFIG,
  VALID_OUTFIT_IDS,
  VALID_ACTIVITY_CALMNESS,
  LEGACY_OUTFIT_ALIASES,
  normalizeOutfitId,
};
