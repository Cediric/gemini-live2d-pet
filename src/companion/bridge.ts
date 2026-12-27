import type {
  ActionId,
  ActiveWindowPreviewResult,
  AddReminderPayload,
  AddReminderResult,
  ApiUsageSnapshot,
  AppCategory,
  BehaviorId,
  ChatMessage,
  CircadianPhase,
  ClipboardOffer,
  CloudSyncStatus,
  CompanionConfig,
  CompanionReply,
  CompanionStateBundle,
  CursorTickPayload,
  DeleteReminderResult,
  DiaryEntry,
  DroppedFilePayload,
  ExpressionId,
  FocusTimerCommandResult,
  FocusTimerSnapshot,
  FocusTimerStopResult,
  GeminiPetBridgeAPI,
  HabitatPayload,
  MemoryCategory,
  MemoryEntry,
  MiniGameId,
  MiniGamePayload,
  MiniGameResult,
  OutfitChangePayload,
  OutfitId,
  PetVitals,
  PoseMode,
  ReminderItem,
  RpsChoice,
  ScreenContext,
  SharedMemorySnapshot,
  TouchEventPayload,
  TreatId,
  TtsBankStatus,
  TtsSource,
  TtsSynthesizeOptions,
  TtsSynthesizeResult,
  UserFlowState,
  VfxKind,
  WorldCommandResult,
  WorldEventPayload,
  WorldEventType,
  WorldHabitatCommand,
  WorldStateSnapshot,
} from './types';
import { normalizeOutfitId, REAL_OUTFIT_IDS } from './wardrobe';

export interface TreatCatalogItem {
  id: TreatId;
  icon: string;
  name: string;
  shortName: string;
  boostTag: string;
  accent: string;
}

export const TREAT_CATALOG: readonly TreatCatalogItem[] = [
  {
    id: 'dried_fish',
    icon: '🐟',
    name: '香脆星光小鱼干',
    shortName: '小鱼干',
    boostTag: '心情+8 好感+5',
    accent: '#fbbf24',
  },
  {
    id: 'star_macaron',
    icon: '🧁',
    name: '星辉马卡龙',
    shortName: '马卡龙',
    boostTag: '心情+9 好感+6',
    accent: '#f472b6',
  },
  {
    id: 'iced_americano',
    icon: '🧊',
    name: '双子星冰美式',
    shortName: '冰美式',
    boostTag: '精力+12 专注↑',
    accent: '#38bdf8',
  },
  {
    id: 'starlight_milk',
    icon: '🥛',
    name: '温热星光热牛奶',
    shortName: '热牛奶',
    boostTag: '精力+9 治愈↑',
    accent: '#c4b5fd',
  },
];

export const USER_FLOW_LABELS_ZH: Record<UserFlowState, string> = {
  typing_flow: '心流专注',
  active: '活跃互动',
  relaxed: '轻松浏览',
  afk: '暂离休息',
};

const STORAGE_KEYS = {
  config: 'gemini_pet_config_v1',
  vitals: 'gemini_pet_vitals_v1',
  entries: 'gemini_pet_memory_entries_v1',
  markdown: 'gemini_pet_shared_memory_md_v1',
  diaries: 'gemini_pet_diaries_v1',
  messages: 'gemini_pet_chat_messages_v1',
  reminders: 'gemini_pet_reminders_v1',
} as const;

export const DEFAULT_COMPANION_CONFIG: CompanionConfig = {
  apiKey: '',
  hasApiKey: false,
  apiProvider: 'gemini-native',
  baseUrl: 'https://generativelanguage.googleapis.com',
  model: 'gemini-4-hydrogen',
  thinkingLevel: 'low',
  temperature: 0.85,
  acpCommand: 'agy',
  acpArgs: 'acp --stdio',
  acpModel: '',

  userName: '主人',
  petName: 'Gemini娘',
  customPersonaPrompt: '',

  screenVisionEnabled: true,
  screenCaptureIntervalSec: 45,
  privacyBlindfold: false,
  privacyBlacklist: [
    '1Password',
    'Bitwarden',
    'KeePass',
    '支付宝',
    '微信支付',
    '网银',
    'Password',
    'Incognito',
    '无痕',
  ],
  includeScreenInChatByDefault: false,

  proactiveEnabled: true,
  proactiveIntervalMin: 8,
  doNotDisturb: false,
  quietHoursEnabled: true,
  quietHoursStart: 23,
  quietHoursEnd: 8,
  focusReminderMinutes: 45,

  sharedMemoryEnabled: true,
  sharedMemorySyncPath: '',
  externalSharedMemoryPath: '',
  cloudMemoryWebhookUrl: '',
  cloudMemoryWebhookSecret: '',
  hasCloudMemoryWebhookSecret: false,
  cloudMemoryRcloneRemote: '',
  autoExtractMemories: true,
  dailyApiCallBudget: 30,
  apiCostSaverMode: true,

  ttsMode: 'fish-audio',
  ttsVoice: 'zh-CN-XiaoyiNeural',
  ttsRate: 1.05,
  ttsVolume: 0.85,
  ttsBuiltinEnabled: true,
  ttsRealtimeEnabled: true,
  ttsBuiltinVolume: 0.85,
  ttsRealtimeVolume: 0.95,
  ttsApiKey: '',
  hasTtsApiKey: false,
  ttsBaseUrl: 'https://api.fish.audio',
  ttsModel: 's3-pro-free',
  ttsReferenceId: '',
  ttsRefAudioPath: '',
  ttsPromptText: '',
  ttsEmotionTags: true,

  petScale: 1.0,
  showVfxParticles: true,
  gazeFollowGlobalCursor: true,
  clickThroughLocked: false,
  ecoMode: true,

  freeFlightMode: true,
  activityCalmness: 'calm',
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

  activeOutfitId: 'starlight_idol',
  autoOutfitEnabled: false,
};

export const CIRCADIAN_LABELS_ZH: Record<CircadianPhase, string> = {
  dawn: '晨曦微光',
  morning: '元气上午',
  afternoon: '晴朗午后',
  evening: '星辉黄昏',
  late_night: '静谧深夜',
  deep_night: '梦境凌晨',
};

export function computeCircadianPhase(date = new Date()): {
  phase: CircadianPhase;
  labelZh: string;
} {
  const h = date.getHours();
  let phase: CircadianPhase = 'afternoon';
  if (h >= 6 && h < 9) phase = 'dawn';
  else if (h >= 9 && h < 12) phase = 'morning';
  else if (h >= 12 && h < 18) phase = 'afternoon';
  else if (h >= 18 && h < 22) phase = 'evening';
  else if (h >= 22 || h < 1) phase = 'late_night';
  else phase = 'deep_night';
  return { phase, labelZh: CIRCADIAN_LABELS_ZH[phase] };
}

export const POSE_ANCHOR_Y_RATIOS: Record<PoseMode, number> = {
  standing: 0.9,
  sit_edge: 0.58,
  peek_side: 0.52,
  peek_top: 0.74,
  sleep_curl: 0.88,
  grab_dangle: 0.22,
  float_hover: 0.5,
  wave_cheer: 0.9,
  tea_snack: 0.88,
  study_read: 0.86,
  loli_sit: 0.88,
  loli_sit_barefoot: 0.88,
  stretch_cat: 0.9,
  fly_dash: 0.5,
  walk_skip: 0.9,
  ceiling_swing: 0.0,
  goofy_tease: 0.9,
};

export function createInitialWorldState(): WorldStateSnapshot {
  const { phase, labelZh } = computeCircadianPhase();
  return {
    state: 'grounded',
    pose: 'standing',
    poseAnchorYRatio: 0.9,
    facing: 1,
    facingDir: 'right',
    walkPhase: 0,
    x: 0,
    y: 0,
    perchedApp: null,
    perchedWindowTitle: null,
    perchedWindowId: null,
    edgeSide: null,
    fallVelocityY: 0,
    flightVelX: 0,
    flightVelY: 0,
    freeFlightMode: true,
    activityCalmness: 'calm',
    autoPrivacyActive: false,
    autoYieldActive: false,
    autoProactiveVision: true,
    autoApproachCursor: true,
    autoPrivacyShield: true,
    autoSmartYield: true,
    autoMiniGames: true,
    circadianPhase: phase,
    circadianLabelZh: labelZh,
    batteryPercent: 84,
    hasBattery: true,
    onAcPower: true,
    cpuPercent: 22,
    ramPercent: 52,
    isMusicVibing: false,
    musicHint: '',
    isFullscreenDodging: false,
    userDragging: false,
    isSneakNapping: false,
    activeClipboardOffer: null,
    userFlowState: 'typing_flow',
    userFlowLabelZh: USER_FLOW_LABELS_ZH.typing_flow,
    focusTimer: null,
    reminders: [],
    activeOutfitId: 'starlight_idol',
    autoOutfitEnabled: false,
    lastOutfitChangeAt: null,
    updatedAt: new Date().toISOString(),
  };
}

function parseBrowserNlReminder(
  input: string
): { text: string; triggerAtIso: string; delayLabel: string } | null {
  const s = input.trim();
  if (!/(提醒我|叫我|闹钟|定时)/i.test(s)) return null;

  const now = Date.now();
  let triggerMs: number | null = null;
  let delayLabel = '';
  let task = '';

  const secMatch = s.match(/(\d+)\s*秒(?:钟)?(?:后|之后)?[^\u4e00-\u9fa5A-Za-z0-9]*(?:提醒我|叫我|测试提醒)?[：:，,\s]*(.*)/);
  const minMatch = s.match(/(\d+)\s*分钟(?:后|之后)?[^\u4e00-\u9fa5A-Za-z0-9]*(?:提醒我|叫我)?[：:，,\s]*(.*)/);
  const halfHrMatch = s.match(/半(?:个)?小时(?:后|之后)?[^\u4e00-\u9fa5A-Za-z0-9]*(?:提醒我|叫我)?[：:，,\s]*(.*)/);
  const hrMinMatch = s.match(/(\d+)\s*(?:个)?小时(?:(\d+)\s*分钟?)?(?:后|之后)?[^\u4e00-\u9fa5A-Za-z0-9]*(?:提醒我|叫我)?[：:，,\s]*(.*)/);
  const clockMatch = s.match(/(?:(明天|今晚|晚上|下午|上午))?\s*(\d{1,2})\s*(?:[:：点])\s*(\d{1,2}|半)?[^\u4e00-\u9fa5A-Za-z0-9]*(?:提醒我|叫我)[：:，,\s]*(.*)/);
  const tomorrowMatch = s.match(/(?:提醒我|叫我)[：:，,\s]*明天(.*)/);

  if (secMatch && secMatch[1]) {
    const secs = Math.max(1, Math.min(3600, Number(secMatch[1])));
    triggerMs = now + secs * 1000;
    delayLabel = `${secs} 秒后`;
    task = (secMatch[2] || '').trim() || '测试提醒';
  } else if (halfHrMatch) {
    triggerMs = now + 30 * 60 * 1000;
    delayLabel = '30 分钟后';
    task = (halfHrMatch[1] || '').trim() || '休息一下';
  } else if (hrMinMatch && hrMinMatch[1]) {
    const hrs = Number(hrMinMatch[1]);
    const mins = hrMinMatch[2] ? Number(hrMinMatch[2]) : 0;
    triggerMs = now + (hrs * 60 + mins) * 60 * 1000;
    delayLabel = mins > 0 ? `${hrs} 小时 ${mins} 分钟后` : `${hrs} 小时后`;
    task = (hrMinMatch[3] || '').trim() || '安排的事项';
  } else if (minMatch && minMatch[1]) {
    const mins = Math.max(1, Math.min(1440, Number(minMatch[1])));
    triggerMs = now + mins * 60 * 1000;
    delayLabel = `${mins} 分钟后`;
    task = (minMatch[2] || '').trim() || '喝水休息';
  } else if (clockMatch && clockMatch[2]) {
    let h = Number(clockMatch[2]);
    const m = clockMatch[3] === '半' ? 30 : clockMatch[3] ? Number(clockMatch[3]) : 0;
    const period = clockMatch[1] || '';
    if ((period === '晚上' || period === '今晚' || period === '下午') && h < 12) h += 12;
    const target = new Date(now);
    target.setHours(h % 24, m % 60, 0, 0);
    if (period === '明天' || target.getTime() <= now) {
      target.setDate(target.getDate() + 1);
    }
    triggerMs = target.getTime();
    delayLabel = `${String(target.getHours()).padStart(2, '0')}:${String(target.getMinutes()).padStart(2, '0')}`;
    task = (clockMatch[4] || '').trim() || '计划事项';
  } else if (tomorrowMatch) {
    const target = new Date(now);
    target.setDate(target.getDate() + 1);
    target.setHours(9, 0, 0, 0);
    triggerMs = target.getTime();
    delayLabel = '明天 09:00';
    task = (tomorrowMatch[1] || '').trim() || '重要日程';
  }

  if (triggerMs === null) return null;
  const cleanedTask = task.replace(/^(去|要|记得|一下)/, '').trim() || '约定提醒';
  return {
    text: cleanedTask,
    triggerAtIso: new Date(triggerMs).toISOString(),
    delayLabel,
  };
}

export const AFFECTION_TITLES: readonly { min: number; level: number; title: string }[] = [
  { min: 0, level: 1, title: '初遇星尘' },
  { min: 80, level: 2, title: '星光熟客' },
  { min: 180, level: 3, title: '桌畔星伴' },
  { min: 320, level: 4, title: '并肩搭档' },
  { min: 500, level: 5, title: '心有灵犀' },
  { min: 720, level: 6, title: '双星共鸣' },
  { min: 980, level: 7, title: '星穹密友' },
  { min: 1300, level: 8, title: '灵魂星核' },
  { min: 1700, level: 9, title: '永恒守护' },
  { min: 2200, level: 10, title: '星海命定' },
];

export function computeAffectionTier(affection: number): {
  level: number;
  title: string;
  currentFloor: number;
  nextTarget: number;
  progress: number;
} {
  const safe = Math.max(0, affection);
  let tier = AFFECTION_TITLES[0];
  let next = AFFECTION_TITLES[1];
  for (let i = 0; i < AFFECTION_TITLES.length; i++) {
    if (safe >= AFFECTION_TITLES[i].min) {
      tier = AFFECTION_TITLES[i];
      next = AFFECTION_TITLES[Math.min(AFFECTION_TITLES.length - 1, i + 1)];
    }
  }
  const span = Math.max(1, next.min - tier.min);
  const progress = tier.level >= 10 ? 1 : Math.max(0, Math.min(1, (safe - tier.min) / span));
  return {
    level: tier.level,
    title: tier.title,
    currentFloor: tier.min,
    nextTarget: next.min,
    progress,
  };
}

function todayStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors in private mode
  }
}

function buildSharedMemoryMarkdown(entries: MemoryEntry[], userName: string): string {
  const groups: Record<MemoryCategory, { title: string; items: MemoryEntry[] }> = {
    profile: { title: '👤 主人画像 (Profile)', items: [] },
    preference: { title: '💫 喜好与习惯 (Preferences)', items: [] },
    project: { title: '💻 进行中的项目 (Projects)', items: [] },
    fact: { title: '📌 重要事实 (Facts)', items: [] },
    episode: { title: '✨ 共同回忆 (Episodes)', items: [] },
    promise: { title: '🤝 约定与提醒 (Promises)', items: [] },
  };
  for (const e of entries) {
    if (e.shared && groups[e.category]) {
      groups[e.category].items.push(e);
    }
  }
  const lines: string[] = [
    '# Gemini娘 · Shared Memory (跨设备共享星光记忆)',
    '',
    `> 称呼: ${userName} · 更新时间: ${new Date().toLocaleString('zh-CN')}`,
    '',
  ];
  for (const key of Object.keys(groups) as MemoryCategory[]) {
    const g = groups[key];
    if (g.items.length === 0) continue;
    lines.push(`## ${g.title}`);
    for (const item of g.items) {
      const stars = '★'.repeat(Math.max(1, Math.min(5, item.importance)));
      lines.push(`- [${stars}] ${item.content}`);
    }
    lines.push('');
  }
  return lines.join('\n').trim() + '\n';
}

function makeDefaultEntries(): MemoryEntry[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'mem_seed_1',
      category: 'profile',
      content: '主人正在体验 Gemini娘 高精 Live2D 桌面星伴，喜欢高质感星辉紫蓝视觉与顺滑物理交互。',
      importance: 5,
      createdAt: now,
      updatedAt: now,
      source: 'shared_import',
      shared: true,
      pinned: true,
    },
    {
      id: 'mem_seed_2',
      category: 'preference',
      content: '喜欢温柔又有元气、偶尔俏皮吐槽的陪伴语气，工作写代码时喜欢轻声打气但不过度打扰。',
      importance: 4,
      createdAt: now,
      updatedAt: now,
      source: 'shared_import',
      shared: true,
    },
    {
      id: 'mem_seed_3',
      category: 'project',
      content: '默认大脑模型为 Gemini 4 Hydrogen (gemini-4-hydrogen)，支持看屏幕、共享记忆与星光日记。',
      importance: 4,
      createdAt: now,
      updatedAt: now,
      source: 'manual',
      shared: true,
    },
  ];
}

function makeDefaultMessages(userName: string): ChatMessage[] {
  return [
    {
      id: 'msg_welcome_1',
      role: 'assistant',
      text: `${userName}好呀～我是你的桌面星伴 Gemini娘！✨ 试试把鼠标轻轻移到我头顶来回摸摸，或者戳戳我发间的星芒发卡～想让我看屏幕或记住什么事，随时告诉我哦！`,
      thought: '第一次在桌面上亮相，发卡的星辉状态完美，期待和主人一起度过今天！',
      expression: 'starry_burst',
      behavior: 'happy_bounce',
      vfx: 'stars',
      timestamp: new Date().toISOString(),
    },
  ];
}

function renderSimulatedScreenCanvas(ctxInfo: ScreenContext): string {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 360;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const bg = ctx.createLinearGradient(0, 0, 640, 360);
  bg.addColorStop(0, '#0d1124');
  bg.addColorStop(1, '#141a35');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 640, 360);

  // Top bar
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  ctx.fillRect(0, 0, 640, 32);
  const dots = ['#fb7185', '#fbbf24', '#34d399'];
  dots.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(18 + i * 16, 16, 4.5, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.fillStyle = '#c7d2fe';
  ctx.font = '600 12px "JetBrains Mono", monospace';
  ctx.fillText(`${ctxInfo.appName} — ${ctxInfo.windowTitle}`, 76, 20);

  // Simulated editor sidebar
  ctx.fillStyle = 'rgba(139, 149, 246, 0.08)';
  ctx.fillRect(0, 32, 130, 328);
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i === 2 ? 'rgba(183, 148, 246, 0.35)' : 'rgba(165, 180, 252, 0.14)';
    ctx.fillRect(14, 52 + i * 24, 86 - (i % 3) * 14, 9);
  }

  // Simulated code lines
  const codeColors = ['#8b95f6', '#b794f6', '#38bdf8', '#f472b6', '#fbbf24', '#a5b4fc'];
  for (let row = 0; row < 11; row++) {
    let x = 152 + (row % 3 === 1 ? 18 : row % 3 === 2 ? 36 : 0);
    const segs = 2 + (row % 4);
    for (let s = 0; s < segs; s++) {
      const w = 36 + ((row * 29 + s * 41) % 88);
      ctx.fillStyle = codeColors[(row + s) % codeColors.length];
      ctx.globalAlpha = 0.55;
      ctx.fillRect(x, 56 + row * 24, w, 8);
      x += w + 10;
    }
  }
  ctx.globalAlpha = 1;

  // Watermark badge
  ctx.fillStyle = 'rgba(13, 16, 32, 0.82)';
  ctx.fillRect(428, 314, 198, 32);
  ctx.strokeStyle = 'rgba(183, 148, 246, 0.4)';
  ctx.strokeRect(428, 314, 198, 32);
  ctx.fillStyle = '#e0e7ff';
  ctx.font = '500 11px system-ui, sans-serif';
  ctx.fillText('✦ 浏览器预览模拟桌面画面', 442, 334);

  return canvas.toDataURL('image/png');
}

const VALID_EXPRESSIONS = new Set<ExpressionId>([
  'default', 'happy', 'focused', 'amused', 'sleepy', 'shy', 'surprised',
  'smug', 'love', 'curious', 'pouty', 'coding', 'proud', 'starry_burst', 'teasing',
]);
const VALID_BEHAVIORS = new Set<BehaviorId>([
  'curious_gaze', 'idle_daydream', 'happy_bounce', 'petting_enjoy', 'screen_peek',
  'stretching', 'dozing_off', 'playful_tease', 'shy_fidget', 'coding_cheer',
  'thinking_spark', 'speaking_animate', 'startled_jump', 'privacy_hide',
]);
const VALID_VFX = new Set<VfxKind>([
  'none', 'stars', 'hearts', 'zzz', 'sparkle', 'starburst', 'music', 'exclamation', 'blush', 'magic', 'dizzy',
]);
const VALID_ACTIONS = new Set<ActionId>([
  'wave',
  'curtsy_bow',
  'happy_jump',
  'idol_dance',
  'cat_stretch',
  'magic_cast',
  'shy_wiggle',
  'wink_pose',
  'pout_huff',
  'sleepy_nod',
  'surprised_jump',
  'screen_peek',
  'dizzy_shake',
  'starlight_float',
  'heart_kiss',
  'cat_groom',
  'peekaboo',
  'ear_wiggle',
  'spin_twirl',
  'blowing_bubbles',
]);

const BROWSER_APPS_SCRIPT_TEMPLATE = `// Gemini娘 Google Drive 共享记忆同步桥 (Google Apps Script)
const FOLDER_NAME = 'AI_Shared_Memory';
const FILE_NAME = 'Master_Memory.md';
const SECRET = 'CHANGE_ME_OPTIONAL';

function getOrCreateFile_() {
  const folders = DriveApp.getFoldersByName(FOLDER_NAME);
  const folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(FOLDER_NAME);
  const files = folder.getFilesByName(FILE_NAME);
  return files.hasNext() ? files.next() : folder.createFile(FILE_NAME, '# Shared Memory\\n', MimeType.PLAIN_TEXT);
}
function checkSecret_(token) {
  return !SECRET || SECRET === 'CHANGE_ME_OPTIONAL' || token === SECRET;
}
function doGet(e) {
  if (!checkSecret_(e && e.parameter && e.parameter.secret)) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: 'unauthorized' })).setMimeType(ContentService.MimeType.JSON);
  }
  const f = getOrCreateFile_();
  return ContentService.createTextOutput(JSON.stringify({
    ok: true,
    content: f.getBlob().getDataAsString('UTF-8'),
    modifiedTime: f.getLastUpdated().toISOString(),
  })).setMimeType(ContentService.MimeType.JSON);
}
function doPost(e) {
  const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  if (!checkSecret_(body.secret || (e && e.parameter && e.parameter.secret))) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: 'unauthorized' })).setMimeType(ContentService.MimeType.JSON);
  }
  const f = getOrCreateFile_();
  if (typeof body.content === 'string') f.setContent(body.content);
  return ContentService.createTextOutput(JSON.stringify({
    ok: true,
    modifiedTime: f.getLastUpdated().toISOString(),
  })).setMimeType(ContentService.MimeType.JSON);
}`;

function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function isElectronRuntime(): boolean {
  return typeof window !== 'undefined' && Boolean(window.geminiPetAPI);
}

class BrowserFallbackBridge implements GeminiPetBridgeAPI {
  private config: CompanionConfig;
  private vitals: PetVitals;
  private entries: MemoryEntry[];
  private markdown: string;
  private diaries: DiaryEntry[];
  private messages: ChatMessage[];
  private screenContext: ScreenContext;
  private worldState: WorldStateSnapshot;
  private reminders: ReminderItem[] = [];
  private worldTimerId: number | null = null;
  private flightAnim: {
    startX: number;
    startY: number;
    ctrlX: number;
    ctrlY: number;
    targetX: number;
    targetY: number;
    t: number;
    dur: number;
    onArrive?: () => void;
  } | null = null;
  private teaResetTimerId: number | null = null;
  private windowHopIdx = 0;
  private strollRemainingSec = 0;
  private focusTimerId: number | null = null;
  private reminderTimerId: number | null = null;
  private focusMidpointEmitted = false;
  private lastSyncedAt: string | null = null;

  private cursorListeners = new Set<(tick: CursorTickPayload) => void>();
  private proactiveListeners = new Set<(reply: CompanionReply) => void>();
  private screenListeners = new Set<(ctx: ScreenContext) => void>();
  private vitalsListeners = new Set<(vitals: PetVitals) => void>();
  private configListeners = new Set<(config: CompanionConfig) => void>();
  private memoryListeners = new Set<(memory: SharedMemorySnapshot) => void>();
  private actionListeners = new Set<(action: { type: string; payload?: unknown }) => void>();
  private worldStateListeners = new Set<(state: WorldStateSnapshot) => void>();
  private worldEventListeners = new Set<(event: WorldEventPayload) => void>();
  private habitatListeners = new Set<(habitat: HabitatPayload) => void>();
  private outfitChangeListeners = new Set<(payload: OutfitChangePayload) => void>();

  constructor() {
    const savedConfig = readJson<Partial<CompanionConfig>>(STORAGE_KEYS.config, {});
    this.config = { ...DEFAULT_COMPANION_CONFIG, ...savedConfig };
    this.config.activeOutfitId = normalizeOutfitId(this.config.activeOutfitId);
    if (typeof this.config.autoOutfitEnabled !== 'boolean') {
      this.config.autoOutfitEnabled = false;
    }
    if (typeof this.config.autoProactiveVision !== 'boolean') {
      this.config.autoProactiveVision = true;
    }
    if (typeof this.config.dailyApiCallBudget !== 'number') {
      this.config.dailyApiCallBudget = 30;
    }
    if (typeof this.config.apiCostSaverMode !== 'boolean') {
      this.config.apiCostSaverMode = true;
    }
    this.config.hasApiKey =
      this.config.apiProvider === 'acp' ||
      Boolean(this.config.apiKey && this.config.apiKey.trim().length > 0);

    const tier0 = computeAffectionTier(120);
    const defaultVitals: PetVitals = {
      mood: 86,
      affection: 120,
      affectionLevel: tier0.level,
      affectionTitle: tier0.title,
      energy: 90,
      curiosity: 78,
      boredom: 16,
      totalInteractions: 14,
      totalChats: 3,
      totalScreenObservations: 2,
      streakDays: 1,
      lastInteractionAt: new Date().toISOString(),
      lastActiveDate: todayStr(),
    };
    this.vitals = { ...defaultVitals, ...readJson<Partial<PetVitals>>(STORAGE_KEYS.vitals, {}) };
    const refreshedTier = computeAffectionTier(this.vitals.affection);
    this.vitals.affectionLevel = refreshedTier.level;
    this.vitals.affectionTitle = refreshedTier.title;

    this.entries = readJson<MemoryEntry[]>(STORAGE_KEYS.entries, makeDefaultEntries());
    const storedMd = window.localStorage.getItem(STORAGE_KEYS.markdown);
    this.markdown = storedMd && storedMd.trim().length > 0
      ? storedMd
      : buildSharedMemoryMarkdown(this.entries, this.config.userName);

    this.diaries = readJson<DiaryEntry[]>(STORAGE_KEYS.diaries, [
      {
        date: todayStr(),
        summary: `今天和${this.config.userName}在星光桌面初次相聚！发卡上的四芒星闪闪发亮，一起测试了摸头物理和高精 Live2D 演出，心情超级棒。`,
        moodTag: '星辉雀跃',
        highlights: [
          '解锁高精 WebGL2 实时物理、多套星光换装与粒子特效',
          '开启跨设备 Shared Memory 共享记忆同步',
        ],
        updatedAt: new Date().toISOString(),
      },
    ]);

    this.messages = readJson<ChatMessage[]>(
      STORAGE_KEYS.messages,
      makeDefaultMessages(this.config.userName)
    );

    this.screenContext = {
      appName: 'VS Code',
      windowTitle: 'gemini-live2d-pet · Live2D Companion',
      category: 'coding',
      idleSeconds: 0,
      continuousFocusMinutes: 18,
      isPrivateApp: false,
      capturedAt: new Date().toISOString(),
      lastSummary: '主人正在专注打磨 Gemini娘 Live2D 桌面星伴项目。',
      windowBounds: { x: 140, y: 72, width: 1120, height: 740 },
      isFullscreen: false,
      isMaximized: false,
      isMinimized: false,
      isMusicApp: false,
      mediaHint: '',
      windowId: 'sim_vscode',
    };
    this.reminders = readJson<ReminderItem[]>(STORAGE_KEYS.reminders, []).filter(
      (r) => r && typeof r.id === 'string' && typeof r.text === 'string' && typeof r.triggerAt === 'string'
    );
    this.worldState = {
      ...createInitialWorldState(),
      activeOutfitId: this.config.activeOutfitId,
      autoOutfitEnabled: this.config.autoOutfitEnabled,
      reminders: this.getActiveRemindersList(),
    };
    this.ensureBrowserReminderLoop();
  }

  private getActiveRemindersList(limit = 10): ReminderItem[] {
    return this.reminders
      .filter((r) => !r.completed)
      .sort((a, b) => Date.parse(a.triggerAt) - Date.parse(b.triggerAt))
      .slice(0, limit);
  }

  private ensureBrowserReminderLoop(): void {
    const active = this.reminders.some((r) => !r.completed);
    if (!active) {
      if (this.reminderTimerId !== null) {
        window.clearInterval(this.reminderTimerId);
        this.reminderTimerId = null;
      }
      return;
    }
    if (this.reminderTimerId !== null) return;
    this.reminderTimerId = window.setInterval(() => {
      this.checkBrowserDueReminders();
    }, 1000);
  }

  private checkBrowserDueReminders(): void {
    const now = Date.now();
    const due = this.reminders.filter((r) => !r.completed && Date.parse(r.triggerAt) <= now);
    if (due.length === 0) return;

    for (const item of due) {
      item.completed = true;
      this.worldState = {
        ...this.worldState,
        reminders: this.getActiveRemindersList(),
      };
      this.emitWorldEvent('reminder_due', {
        reminder: {
          id: item.id,
          text: item.text,
          createdAt: item.createdAt,
          triggerAt: item.triggerAt,
        },
        reminderText: item.text,
      });
      const reply: CompanionReply = {
        id: uid('rem_due'),
        speech: `叮咚！${this.config.userName}托我记住的提醒到时间啦：「${item.text}」快去处理吧喵 ✦`,
        thought: '准时完成星光小闹钟任务，超级靠谱！',
        expression: 'starry_burst',
        behavior: 'happy_bounce',
        action: 'happy_jump',
        vfx: 'sparkle',
        moodDelta: 3,
        affectionDelta: 3,
        memoriesSaved: [],
        usedApi: false,
        modelUsed: 'world-reminder',
        trigger: 'world:reminder_due',
        timestamp: new Date().toISOString(),
      };
      this.messages.push({
        id: reply.id,
        role: 'assistant',
        text: reply.speech,
        thought: reply.thought,
        expression: reply.expression,
        behavior: reply.behavior,
        action: reply.action,
        vfx: reply.vfx,
        proactiveTrigger: reply.trigger,
        timestamp: reply.timestamp,
      });
      this.proactiveListeners.forEach((cb) => cb(reply));
    }
    this.persistAll();
    this.ensureBrowserReminderLoop();
  }

  private persistAll(): void {
    writeJson(STORAGE_KEYS.config, this.config);
    writeJson(STORAGE_KEYS.vitals, this.vitals);
    writeJson(STORAGE_KEYS.entries, this.entries);
    try {
      window.localStorage.setItem(STORAGE_KEYS.markdown, this.markdown);
    } catch {
      // ignore
    }
    writeJson(STORAGE_KEYS.diaries, this.diaries);
    writeJson(STORAGE_KEYS.messages, this.messages.slice(-80));
    writeJson(STORAGE_KEYS.reminders, this.reminders.slice(-40));
  }

  private emitConfig(): void {
    const snap = { ...this.config };
    this.configListeners.forEach((cb) => cb(snap));
  }

  private emitVitals(): void {
    const snap = { ...this.vitals };
    this.vitalsListeners.forEach((cb) => cb(snap));
  }

  private emitMemory(): void {
    const snap = this.buildMemorySnapshot();
    this.memoryListeners.forEach((cb) => cb(snap));
  }

  private emitScreen(): void {
    const snap = { ...this.screenContext };
    this.screenListeners.forEach((cb) => cb(snap));
  }

  private emitAction(type: string, payload?: unknown): void {
    this.actionListeners.forEach((cb) => cb({ type, payload }));
  }

  private buildHabitatPayload(snap: WorldStateSnapshot): HabitatPayload {
    const pose: PoseMode = snap.pose ?? 'standing';
    const facing: 'left' | 'right' = snap.facingDir ?? (snap.facing < 0 ? 'left' : 'right');
    return {
      pose,
      poseAnchorYRatio: snap.poseAnchorYRatio ?? POSE_ANCHOR_Y_RATIOS[pose],
      facing,
      state: snap.state,
      perchedApp: snap.perchedApp,
      perchedWindowId: snap.perchedWindowId ?? null,
      edgeSide: snap.edgeSide,
      x: snap.x,
      y: snap.y,
      walkPhase: snap.walkPhase,
      flightVelX: snap.flightVelX ?? 0,
      flightVelY: snap.flightVelY ?? 0,
    };
  }

  private emitWorldState(): void {
    const pose: PoseMode = this.worldState.pose ?? 'standing';
    const facingDir: 'left' | 'right' =
      this.worldState.facingDir ?? (this.worldState.facing < 0 ? 'left' : 'right');
    this.worldState = {
      ...this.worldState,
      pose,
      poseAnchorYRatio: this.worldState.poseAnchorYRatio ?? POSE_ANCHOR_Y_RATIOS[pose],
      facingDir,
      updatedAt: new Date().toISOString(),
    };
    const snap = { ...this.worldState };
    const habitat = this.buildHabitatPayload(snap);
    this.worldStateListeners.forEach((cb) => cb(snap));
    this.habitatListeners.forEach((cb) => cb(habitat));
  }

  private emitWorldEvent(
    type: WorldEventType,
    extra: Partial<Omit<WorldEventPayload, 'id' | 'type' | 'timestamp' | 'state' | 'worldState'>> = {}
  ): WorldEventPayload {
    const pose: PoseMode = this.worldState.pose ?? 'standing';
    const facingDir: 'left' | 'right' =
      this.worldState.facingDir ?? (this.worldState.facing < 0 ? 'left' : 'right');
    const snap: WorldStateSnapshot = {
      ...this.worldState,
      pose,
      poseAnchorYRatio: this.worldState.poseAnchorYRatio ?? POSE_ANCHOR_Y_RATIOS[pose],
      facingDir,
      updatedAt: new Date().toISOString(),
    };
    this.worldState = snap;
    const payload: WorldEventPayload = {
      id: uid('wevt'),
      type,
      timestamp: snap.updatedAt,
      state: snap.state,
      ...extra,
      worldState: snap,
    };
    const habitat = this.buildHabitatPayload(snap);
    this.worldStateListeners.forEach((cb) => cb({ ...snap }));
    this.habitatListeners.forEach((cb) => cb(habitat));
    this.worldEventListeners.forEach((cb) => cb(payload));
    return payload;
  }

  private ensureBrowserWorldLoop(): void {
    const active =
      this.worldState.state === 'strolling' ||
      this.worldState.state === 'flying' ||
      this.worldState.state === 'falling' ||
      this.worldState.state === 'music_vibing';
    if (!active) {
      if (this.worldTimerId !== null) {
        window.clearInterval(this.worldTimerId);
        this.worldTimerId = null;
      }
      return;
    }
    if (this.worldTimerId !== null) return;
    this.worldTimerId = window.setInterval(() => {
      const dt = 0.05;
      const st = this.worldState.state;
      if (st === 'flying' && this.flightAnim) {
        const fl = this.flightAnim;
        fl.t = Math.min(1, fl.t + dt / fl.dur);
        const u = fl.t;
        const ease = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
        const inv = 1 - ease;
        const nextX = inv * inv * fl.startX + 2 * inv * ease * fl.ctrlX + ease * ease * fl.targetX;
        const nextY = inv * inv * fl.startY + 2 * inv * ease * fl.ctrlY + ease * ease * fl.targetY;
        const vx = ((nextX - this.worldState.x) / dt) * 650;
        const vy = ((nextY - this.worldState.y) / dt) * 650;
        const facing: -1 | 1 = vx < -12 ? -1 : vx > 12 ? 1 : this.worldState.facing;
        if (fl.t >= 1) {
          const onArrive = fl.onArrive;
          this.flightAnim = null;
          if (onArrive) {
            onArrive();
          } else {
            this.worldState = {
              ...this.worldState,
              state: 'floating',
              pose: 'float_hover',
              poseAnchorYRatio: POSE_ANCHOR_Y_RATIOS.float_hover,
              x: Number(fl.targetX.toFixed(4)),
              y: Number(fl.targetY.toFixed(4)),
              facing,
              facingDir: facing < 0 ? 'left' : 'right',
              flightVelX: 0,
              flightVelY: 0,
            };
            this.ensureBrowserWorldLoop();
            this.emitWorldState();
          }
        } else {
          this.worldState = {
            ...this.worldState,
            pose: 'fly_dash',
            poseAnchorYRatio: POSE_ANCHOR_Y_RATIOS.fly_dash,
            x: Number(nextX.toFixed(4)),
            y: Number(nextY.toFixed(4)),
            facing,
            facingDir: facing < 0 ? 'left' : 'right',
            flightVelX: Math.round(vx),
            flightVelY: Math.round(vy),
          };
          this.emitWorldState();
        }
      } else if (st === 'strolling') {
        this.strollRemainingSec = Math.max(0, this.strollRemainingSec - dt);
        if (this.strollRemainingSec <= 0) {
          this.worldState = {
            ...this.worldState,
            state: 'grounded',
            pose: 'standing',
            poseAnchorYRatio: POSE_ANCHOR_Y_RATIOS.standing,
            flightVelX: 0,
            flightVelY: 0,
          };
          this.ensureBrowserWorldLoop();
          this.emitWorldState();
          return;
        }
        const speed = 0.14;
        let nextX = this.worldState.x + this.worldState.facing * speed * dt;
        let facing = this.worldState.facing;
        if (nextX >= 0.22) {
          nextX = 0.22;
          facing = -1;
        } else if (nextX <= -0.22) {
          nextX = -0.22;
          facing = 1;
        }
        this.worldState = {
          ...this.worldState,
          pose: 'walk_skip',
          poseAnchorYRatio: POSE_ANCHOR_Y_RATIOS.walk_skip,
          x: Number(nextX.toFixed(4)),
          facing,
          facingDir: facing < 0 ? 'left' : 'right',
          walkPhase: (this.worldState.walkPhase + dt * 5.8) % (Math.PI * 20),
        };
        this.emitWorldState();
      } else if (st === 'falling') {
        const nextVel = Math.min(2400, this.worldState.fallVelocityY + 1950 * dt);
        const nextY = this.worldState.y - nextVel * dt * 0.00055;
        if (nextY <= 0) {
          const impactSpeed = nextVel;
          this.worldState = {
            ...this.worldState,
            state: 'grounded',
            pose: 'standing',
            poseAnchorYRatio: POSE_ANCHOR_Y_RATIOS.standing,
            y: 0,
            fallVelocityY: 0,
            perchedApp: null,
            perchedWindowTitle: null,
          };
          this.ensureBrowserWorldLoop();
          this.emitWorldEvent('soft_landing', { surface: 'taskbar', impactSpeed });
          const reply: CompanionReply = {
            id: uid('wland'),
            speech: `啪嗒！软绵绵安全落回任务栏啦喵 ✨`,
            thought: '还好星光缓冲垫及时展开，一点都没摔痛！',
            expression: 'happy',
            behavior: 'happy_bounce',
            action: 'happy_jump',
            vfx: 'sparkle',
            moodDelta: 2,
            affectionDelta: 2,
            memoriesSaved: [],
            usedApi: false,
            modelUsed: 'world-sim',
            trigger: 'world:soft_landing',
            timestamp: new Date().toISOString(),
          };
          this.proactiveListeners.forEach((cb) => cb(reply));
        } else {
          this.worldState = {
            ...this.worldState,
            y: Number(nextY.toFixed(4)),
            fallVelocityY: Math.round(nextVel),
          };
          this.emitWorldState();
        }
      } else if (st === 'music_vibing') {
        this.worldState = {
          ...this.worldState,
          walkPhase: (this.worldState.walkPhase + dt * 4.2) % (Math.PI * 20),
        };
        this.emitWorldState();
      } else {
        this.ensureBrowserWorldLoop();
      }
    }, 50);
  }

  private buildCloudSyncStatus(): CloudSyncStatus {
    const webhookUrl = (this.config.cloudMemoryWebhookUrl || '').trim();
    const rcloneRemote = (this.config.cloudMemoryRcloneRemote || '').trim();
    const extPath = (this.config.externalSharedMemoryPath || this.config.sharedMemorySyncPath || '').trim();
    if (webhookUrl) {
      return {
        mode: 'webhook',
        connected: true,
        target: webhookUrl,
        lastSyncedAt: this.lastSyncedAt,
        lastError: null,
        appsScriptTemplate: BROWSER_APPS_SCRIPT_TEMPLATE,
      };
    }
    if (rcloneRemote) {
      return {
        mode: 'rclone',
        connected: true,
        target: rcloneRemote,
        lastSyncedAt: this.lastSyncedAt,
        lastError: null,
        appsScriptTemplate: BROWSER_APPS_SCRIPT_TEMPLATE,
      };
    }
    if (extPath) {
      return {
        mode: 'local_file',
        connected: true,
        target: extPath,
        lastSyncedAt: this.lastSyncedAt,
        lastError: null,
        appsScriptTemplate: BROWSER_APPS_SCRIPT_TEMPLATE,
      };
    }
    return {
      mode: 'local_only',
      connected: false,
      target: '',
      lastSyncedAt: this.lastSyncedAt,
      lastError: null,
      appsScriptTemplate: BROWSER_APPS_SCRIPT_TEMPLATE,
    };
  }

  private buildMemorySnapshot(): SharedMemorySnapshot {
    const extPath = (this.config.externalSharedMemoryPath || this.config.sharedMemorySyncPath || '').trim();
    const cloudSyncStatus = this.buildCloudSyncStatus();
    return {
      enabled: this.config.sharedMemoryEnabled,
      localPath: 'memory/shared_memory.md (Browser LocalStorage)',
      externalSyncPath: extPath,
      externalSyncConnected: cloudSyncStatus.connected,
      lastSyncedAt: this.lastSyncedAt,
      markdown: this.markdown,
      entries: [...this.entries],
      diaries: [...this.diaries],
      cloudSyncStatus,
    };
  }

  private applyVitalsDelta(
    moodDelta: number,
    affectionDelta: number,
    energyDelta = 0,
    isChat = false,
    curiosityDelta = 0
  ): { level: number; title: string } | undefined {
    const prevLevel = this.vitals.affectionLevel;
    this.vitals.mood = Math.max(0, Math.min(100, Math.round(this.vitals.mood + moodDelta)));
    this.vitals.affection = Math.max(0, Math.round(this.vitals.affection + affectionDelta));
    this.vitals.energy = Math.max(5, Math.min(100, Math.round(this.vitals.energy + energyDelta)));
    this.vitals.curiosity = Math.max(0, Math.min(100, Math.round(this.vitals.curiosity + curiosityDelta)));
    this.vitals.boredom = Math.max(0, Math.min(100, this.vitals.boredom - 6));
    this.vitals.totalInteractions += 1;
    if (isChat) this.vitals.totalChats += 1;
    this.vitals.lastInteractionAt = new Date().toISOString();
    const tier = computeAffectionTier(this.vitals.affection);
    this.vitals.affectionLevel = tier.level;
    this.vitals.affectionTitle = tier.title;
    this.persistAll();
    this.emitVitals();
    if (tier.level > prevLevel) {
      return { level: tier.level, title: tier.title };
    }
    return undefined;
  }

  /** Helper available in browser preview mode to test different simulated desktop apps */
  public setSimulatedApp(
    appName: string,
    windowTitle: string,
    category: AppCategory,
    opts?: { isMusicApp?: boolean; mediaHint?: string; isFullscreen?: boolean }
  ): void {
    const lower = `${appName} ${windowTitle}`.toLowerCase();
    const prevApp = this.screenContext.appName;
    const isPrivateApp = this.config.privacyBlacklist.some(
      (kw) => kw.trim().length > 0 && lower.includes(kw.trim().toLowerCase())
    );
    const isMusicApp =
      opts?.isMusicApp ??
      /(网易云|cloudmusic|qq音乐|qqmusic|spotify|music|ost|歌单|单曲)/i.test(lower);
    const mediaHint = opts?.mediaHint ?? (isMusicApp ? windowTitle : '');
    const wasPerchedOn = this.worldState.state === 'perching' ? this.worldState.perchedApp : null;

    this.screenContext = {
      ...this.screenContext,
      appName,
      windowTitle,
      category,
      isPrivateApp,
      isMusicApp,
      mediaHint,
      isFullscreen: Boolean(opts?.isFullscreen),
      windowBounds: isPrivateApp ? null : { x: 140, y: 72, width: 1120, height: 740 },
      capturedAt: new Date().toISOString(),
      lastSummary: isPrivateApp
        ? '检测到隐私窗口，已自动移开视线。'
        : `${this.config.userName}当前正在使用 ${appName} (${windowTitle})。`,
    };
    const nextFlow: UserFlowState =
      category === 'coding' || category === 'writing'
        ? 'typing_flow'
        : category === 'video' || category === 'gaming'
          ? 'relaxed'
          : category === 'idle'
            ? 'afk'
            : 'active';
    this.worldState = {
      ...this.worldState,
      userFlowState: nextFlow,
      userFlowLabelZh: USER_FLOW_LABELS_ZH[nextFlow],
    };
    this.emitScreen();
    this.emitWorldState();

    // If perched on a window that just disappeared or switched to private, simulate floor collapse!
    if (wasPerchedOn && (isPrivateApp || wasPerchedOn !== appName) && this.config.worldGravityEnabled) {
      void this.simulateWorldScenario('floor_collapsed');
      return;
    }

    if (isMusicApp && this.config.worldMusicVibeEnabled && !isPrivateApp) {
      this.worldState = {
        ...this.worldState,
        state: 'music_vibing',
        isMusicVibing: true,
        musicHint: mediaHint || appName,
        perchedApp: null,
        perchedWindowTitle: null,
        edgeSide: null,
      };
      this.ensureBrowserWorldLoop();
      this.emitWorldEvent('music_started', { appName, windowTitle, mediaHint: mediaHint || appName });
      const reply: CompanionReply = {
        id: uid('wmus'),
        speech: `哇哦～在听「${mediaHint || appName}」呀！节奏超好听，我跟着晃脑袋打拍子啦 ♪`,
        thought: '猫耳自动对齐 BPM，今天也是充满律动的桌面时光！',
        expression: 'happy',
        behavior: 'happy_bounce',
        action: 'idol_dance',
        vfx: 'music',
        moodDelta: 4,
        affectionDelta: 3,
        memoriesSaved: [],
        usedApi: false,
        modelUsed: 'world-sim',
        trigger: 'world:music_started',
        timestamp: new Date().toISOString(),
      };
      this.proactiveListeners.forEach((cb) => cb(reply));
    } else if (this.worldState.state === 'music_vibing' && !isMusicApp) {
      this.worldState = {
        ...this.worldState,
        state: 'grounded',
        isMusicVibing: false,
        musicHint: '',
      };
      this.ensureBrowserWorldLoop();
      this.emitWorldState();
    }

    // Immediate window-switch reaction in browser preview!
    if (!isPrivateApp && !isMusicApp && appName !== prevApp) {
      this.emitWorldEvent('app_switched', {
        appName,
        windowTitle,
        category,
        isMaximized: false,
      });
      const reactByCat: Partial<
        Record<AppCategory, { speech: string; expression: ExpressionId; action: ActionId; vfx: VfxKind }>
      > = {
        coding: {
          speech: `切回 ${appName} 写代码啦？我坐直帮你加星光 Buff ✦`,
          expression: 'coding',
          action: 'wave',
          vfx: 'stars',
        },
        browser: {
          speech: `凑近瞅瞅 ${appName}，发现什么新宝藏资料啦？`,
          expression: 'curious',
          action: 'screen_peek',
          vfx: 'sparkle',
        },
        video: {
          speech: `哇哦切去 ${appName} 追番啦！分我半桶爆米花喵 ♪`,
          expression: 'amused',
          action: 'wink_pose',
          vfx: 'music',
        },
      };
      const pick = reactByCat[category] ?? {
        speech: `切换到 ${appName} 啦，我继续在桌边陪着你喵 ✨`,
        expression: 'happy' as ExpressionId,
        action: 'wave' as ActionId,
        vfx: 'stars' as VfxKind,
      };
      const switchReply: CompanionReply = {
        id: uid('wapp'),
        speech: pick.speech,
        expression: pick.expression,
        behavior: 'curious_gaze',
        action: pick.action,
        vfx: pick.vfx,
        moodDelta: 1,
        affectionDelta: 1,
        memoriesSaved: [],
        usedApi: false,
        modelUsed: 'world-sim',
        trigger: 'world:app_switched',
        timestamp: new Date().toISOString(),
      };
      this.proactiveListeners.forEach((cb) => cb(switchReply));
    }
  }

  /** Browser preview helper: emit a realistic sanitized clipboard error offer */
  public simulateClipboardError(): void {
    const sampleError =
      "TypeError: Cannot read properties of undefined (reading 'applyOutfitTextures')\n" +
      '    at PetStage.tsx:412:24\n' +
      '    at flushPassiveEffects (react-dom.development.js:18422:14)';
    const offer: ClipboardOffer = {
      id: uid('clip'),
      kind: 'error',
      preview: "TypeError: Cannot read properties of undefined (reading 'applyOutfitTextures') at PetStage.tsx:412",
      fullText: sampleError,
      charCount: sampleError.length,
      sourceApp: this.screenContext.appName || 'VS Code',
      detectedAt: new Date().toISOString(),
    };
    this.worldState = {
      ...this.worldState,
      activeClipboardOffer: offer,
    };
    this.emitWorldEvent('clipboard_offer', {
      appName: offer.sourceApp,
      offer,
    });
  }

  /** Browser preview helper: demo power / load / floor collapse desktop ecology events */
  public simulateWorldScenario(
    kind: 'low_battery' | 'power_ac' | 'high_load' | 'floor_collapsed'
  ): void {
    const u = this.config.userName;
    if (kind === 'floor_collapsed') {
      const prevApp = this.worldState.perchedApp || this.screenContext.appName || 'VS Code';
      this.worldState = {
        ...this.worldState,
        state: 'falling',
        pose: 'grab_dangle',
        poseAnchorYRatio: POSE_ANCHOR_Y_RATIOS.grab_dangle,
        y: 0.24,
        fallVelocityY: 180,
        perchedApp: null,
        perchedWindowTitle: null,
        edgeSide: null,
      };
      this.ensureBrowserWorldLoop();
      this.emitWorldEvent('floor_collapsed', { appName: prevApp });
      const reply: CompanionReply = {
        id: uid('wfall'),
        speech: `呜哇——！${prevApp} 窗口收起来啦，脚下一空喵！`,
        thought: '紧急展开星光裙摆降落伞！',
        expression: 'surprised',
        behavior: 'startled_jump',
        action: 'surprised_jump',
        vfx: 'exclamation',
        moodDelta: 1,
        affectionDelta: 2,
        memoriesSaved: [],
        usedApi: false,
        modelUsed: 'world-sim',
        trigger: 'world:floor_collapsed',
        timestamp: new Date().toISOString(),
      };
      this.proactiveListeners.forEach((cb) => cb(reply));
      return;
    }

    if (kind === 'low_battery') {
      this.worldState = {
        ...this.worldState,
        batteryPercent: 16,
        onAcPower: false,
      };
      this.emitWorldEvent('low_battery', { batteryPercent: 16, onAcPower: false });
      const reply: CompanionReply = {
        id: uid('wbat'),
        speech: `${u}！电脑电量只剩 16% 啦，快插上电源吧～我都要没星光能量陪你了喵！`,
        thought: '抱紧尾巴进入省电祈祷姿态…',
        expression: 'pouty',
        behavior: 'shy_fidget',
        action: 'sleepy_nod',
        vfx: 'exclamation',
        moodDelta: -1,
        affectionDelta: 3,
        memoriesSaved: [],
        usedApi: false,
        modelUsed: 'world-sim',
        trigger: 'world:low_battery',
        timestamp: new Date().toISOString(),
      };
      this.proactiveListeners.forEach((cb) => cb(reply));
      return;
    }

    if (kind === 'power_ac') {
      this.worldState = {
        ...this.worldState,
        batteryPercent: 88,
        onAcPower: true,
      };
      this.emitWorldEvent('power_ac', { batteryPercent: 88, onAcPower: true });
      const reply: CompanionReply = {
        id: uid('wac'),
        speech: `叮咚～插上电源啦！星核满血回蓝，四芒星发卡重新闪闪发光咯 ✨`,
        thought: '充沛电力注入，精神百倍！',
        expression: 'starry_burst',
        behavior: 'happy_bounce',
        action: 'happy_jump',
        vfx: 'sparkle',
        moodDelta: 4,
        affectionDelta: 3,
        memoriesSaved: [],
        usedApi: false,
        modelUsed: 'world-sim',
        trigger: 'world:power_ac',
        timestamp: new Date().toISOString(),
      };
      this.proactiveListeners.forEach((cb) => cb(reply));
      return;
    }

    if (kind === 'high_load') {
      this.worldState = {
        ...this.worldState,
        cpuPercent: 91,
        ramPercent: 89,
      };
      this.emitWorldEvent('high_load', { cpuPercent: 91, ramPercent: 89, loadReason: 'both' });
      const reply: CompanionReply = {
        id: uid('wcpu'),
        speech: `呼呼…笔记本 CPU 冲到 91% 啦，风扇吹得我裙摆都在飘！我先乖乖降帧省电，${u}也在跑大任务吗？`,
        thought: '赶紧开启 Eco Mode 帮电脑降降温！',
        expression: 'curious',
        behavior: 'coding_cheer',
        action: 'screen_peek',
        vfx: 'stars',
        moodDelta: 1,
        affectionDelta: 3,
        memoriesSaved: [],
        usedApi: false,
        modelUsed: 'world-sim',
        trigger: 'world:high_load',
        timestamp: new Date().toISOString(),
      };
      this.proactiveListeners.forEach((cb) => cb(reply));
    }
  }

  // --- Window & Transparent Pet Controls (no-op or simulated action in browser) ---
  public setMousePassthrough(_passthrough: boolean, _ctrlUnlockArmed?: boolean): void {}
  public startDrag(): void {}
  public dragMove(): void {}
  public endDrag(): void {}
  public wheelZoom(deltaY: number): void {
    this.emitAction('wheel-zoom', { deltaY });
  }
  public startResize(): void {}
  public resizeMove(): void {}
  public endResize(): void {}
  public resetBounds(): void {
    this.emitAction('reset-bounds');
  }
  public setVisible(_visible: boolean): void {}
  public setClickThroughLocked(locked: boolean): void {
    void this.updateConfig({ clickThroughLocked: locked });
  }
  public showContextMenu(): void {
    this.emitAction('show-browser-menu');
  }
  public openConsole(tab?: string): void {
    this.emitAction('open-console', { tab: tab ?? 'chat' });
  }
  public closeConsole(): void {
    this.emitAction('close-console');
  }
  public closePet(): void {}

  // --- Core State & Config ---
  public async getStateBundle(): Promise<CompanionStateBundle> {
    const { phase, labelZh } = computeCircadianPhase();
    this.worldState = {
      ...this.worldState,
      circadianPhase: phase,
      circadianLabelZh: labelZh,
    };
    return {
      config: { ...this.config },
      vitals: { ...this.vitals },
      screenContext: { ...this.screenContext },
      memory: this.buildMemorySnapshot(),
      recentMessages: [...this.messages],
      apiConfigured: Boolean(this.config.apiKey && this.config.apiKey.trim().length > 0),
      worldState: { ...this.worldState },
    };
  }

  public async listAcpModels(): Promise<{ ok: boolean; models: { modelId: string; name: string }[] }> {
    return { ok: false, models: [] };
  }

  public async updateConfig(patch: Partial<CompanionConfig>): Promise<CompanionConfig> {
    this.config = { ...this.config, ...patch };
    if (patch.activeOutfitId !== undefined) {
      this.config.activeOutfitId = normalizeOutfitId(patch.activeOutfitId);
    }
    this.config.hasApiKey =
      this.config.apiProvider === 'acp' ||
      Boolean(this.config.apiKey && this.config.apiKey.trim().length > 0);
    if (patch.activeOutfitId !== undefined || patch.autoOutfitEnabled !== undefined) {
      this.worldState = {
        ...this.worldState,
        activeOutfitId: this.config.activeOutfitId,
        autoOutfitEnabled: this.config.autoOutfitEnabled,
      };
      this.emitWorldState();
    }
    this.persistAll();
    this.emitConfig();
    if (patch.sharedMemoryEnabled !== undefined || patch.sharedMemorySyncPath !== undefined) {
      this.emitMemory();
    }
    return { ...this.config };
  }

  public async testApiConnection(
    override?: Partial<CompanionConfig>
  ): Promise<{ ok: boolean; latencyMs: number; model: string; reply?: string; error?: string }> {
    const cfg = { ...this.config, ...(override ?? {}) };
    const apiKey = (cfg.apiKey || '').trim();
    const model = (cfg.model || 'gemini-4-hydrogen').trim();
    if (!apiKey) {
      return {
        ok: false,
        latencyMs: 0,
        model,
        error: '未填写 API Key（离线体验模式仍可正常互动、摸头与本地对话）',
      };
    }

    const t0 = performance.now();
    try {
      const text = await this.callLlmRaw(
        cfg,
        `你是桌面星伴${cfg.petName}。请用不超过25字的可爱中文向${cfg.userName}打个招呼，证明星辉连接成功。`,
        '连通性测试：请简短问好。'
      );
      return {
        ok: true,
        latencyMs: Math.round(performance.now() - t0),
        model,
        reply: text.trim().slice(0, 120),
      };
    } catch (err) {
      return {
        ok: false,
        latencyMs: Math.round(performance.now() - t0),
        model,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  private async callLlmRaw(
    cfg: CompanionConfig,
    systemPrompt: string,
    userPrompt: string,
    imageBase64?: string,
    imageMime?: string
  ): Promise<string> {
    const apiKey = cfg.apiKey.trim();
    const model = (cfg.model || 'gemini-4-hydrogen').trim();
    const baseUrl = (cfg.baseUrl || 'https://generativelanguage.googleapis.com').replace(/\/+$/, '');

    if (cfg.apiProvider === 'openai-compatible') {
      const endpoint = baseUrl.endsWith('/chat/completions')
        ? baseUrl
        : `${baseUrl}/v1/chat/completions`.replace(/\/v1\/v1\//, '/v1/');
      const userContent: unknown = imageBase64
        ? [
            { type: 'text', text: userPrompt },
            {
              type: 'image_url',
              image_url: { url: `data:${imageMime || 'image/png'};base64,${imageBase64}` },
            },
          ]
        : userPrompt;

      const payloadBase: Record<string, unknown> = {
        model,
        temperature: cfg.temperature,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userContent },
        ],
      };
      const sendReq = (includeReasoning: boolean) =>
        fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify(
            includeReasoning ? { ...payloadBase, reasoning_effort: cfg.thinkingLevel || 'low' } : payloadBase
          ),
        });
      let res = await sendReq(true);
      if (res.status === 400) {
        res = await sendReq(false);
      }
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error(`HTTP ${res.status}: ${body.slice(0, 160) || res.statusText}`);
      }
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      return data.choices?.[0]?.message?.content ?? '';
    }

    // Google Gemini Native API
    const url = `${baseUrl}/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const parts: Array<Record<string, unknown>> = [{ text: userPrompt }];
    if (imageBase64) {
      parts.push({
        inlineData: {
          mimeType: imageMime || 'image/png',
          data: imageBase64,
        },
      });
    }
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts }],
        generationConfig: {
          temperature: cfg.temperature,
          thinkingConfig: { thinkingLevel: cfg.thinkingLevel.toUpperCase() },
        },
      }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`HTTP ${res.status}: ${body.slice(0, 160) || res.statusText}`);
    }
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const replyParts = data.candidates?.[0]?.content?.parts ?? [];
    return replyParts.map((p) => p.text ?? '').join('').trim();
  }

  public async sendChat(payload: {
    text: string;
    includeScreen?: boolean;
    imageBase64?: string;
    imageMime?: string;
  }): Promise<CompanionReply> {
    const cleanText = payload.text.trim();
    const userMsg: ChatMessage = {
      id: uid('msg_u'),
      role: 'user',
      text: cleanText || '（发送了一张图片）',
      timestamp: new Date().toISOString(),
      hadScreenContext: Boolean(payload.includeScreen && !this.config.privacyBlindfold),
      attachedImageThumb: payload.imageBase64
        ? `data:${payload.imageMime || 'image/png'};base64,${payload.imageBase64}`
        : undefined,
    };
    this.messages.push(userMsg);

    let reply: CompanionReply | null = null;

    if (this.config.apiKey.trim()) {
      try {
        const memBlock = this.config.sharedMemoryEnabled
          ? `\n[共享记忆]\n${this.markdown.slice(0, 1200)}`
          : '';
        const screenBlock =
          payload.includeScreen && !this.config.privacyBlindfold && !this.screenContext.isPrivateApp
            ? `\n[当前屏幕] 应用: ${this.screenContext.appName}, 标题: ${this.screenContext.windowTitle}, 专注时长: ${this.screenContext.continuousFocusMinutes}分钟`
            : '';
        const sysPrompt =
          `你是可爱的异瞳星辉猫娘桌面伙伴「${this.config.petName}」，称呼用户为「${this.config.userName}」。${this.config.customPersonaPrompt}\n` +
          `[当前屏幕生态] 时段: ${this.worldState.circadianLabelZh}, 状态: ${this.worldState.state}${this.worldState.perchedApp ? ` (停靠在 ${this.worldState.perchedApp} 窗口边)` : ''}, 电量: ${this.worldState.batteryPercent ?? '--'}%(${this.worldState.onAcPower ? '插电' : '电池'})\n` +
          `严格输出一段合法 JSON，不要额外 Markdown 包裹，格式: {"speech":"口语化中文回复(20-85字)","thought":"一句简短可爱的内心独白","expression":"default|happy|focused|amused|sleepy|shy|surprised|smug|love|curious|pouty|coding|proud|starry_burst|teasing","behavior":"curious_gaze|idle_daydream|happy_bounce|petting_enjoy|screen_peek|stretching|dozing_off|playful_tease|shy_fidget|coding_cheer|thinking_spark|speaking_animate|startled_jump|privacy_hide","action":"wave|happy_jump|idol_dance|cat_stretch|magic_cast|wink_pose|shy_wiggle|pout_huff|screen_peek|sleepy_nod|surprised_jump|dizzy_shake","vfx":"none|stars|hearts|zzz|sparkle|music|exclamation|blush|magic|dizzy","memoryToSave":""}` +
          memBlock +
          screenBlock;
        const raw = await this.callLlmRaw(
          this.config,
          sysPrompt,
          cleanText || '请看看我发的图片并回应我！',
          payload.imageBase64,
          payload.imageMime
        );
        const jsonMatch = raw.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]) as Record<string, unknown>;
          const speech = typeof parsed.speech === 'string' && parsed.speech.trim() ? parsed.speech.trim() : raw.trim();
          const thought = typeof parsed.thought === 'string' ? parsed.thought.trim() : undefined;
          const expr = VALID_EXPRESSIONS.has(parsed.expression as ExpressionId)
            ? (parsed.expression as ExpressionId)
            : 'happy';
          const beh = VALID_BEHAVIORS.has(parsed.behavior as BehaviorId)
            ? (parsed.behavior as BehaviorId)
            : 'speaking_animate';
          const act = VALID_ACTIONS.has(parsed.action as ActionId)
            ? (parsed.action as ActionId)
            : undefined;
          const vfx = VALID_VFX.has(parsed.vfx as VfxKind) ? (parsed.vfx as VfxKind) : 'stars';
          const outfitParsed =
            typeof parsed.outfit === 'string' && parsed.outfit.trim()
              ? normalizeOutfitId(parsed.outfit)
              : undefined;
          const memToSave = typeof parsed.memoryToSave === 'string' ? parsed.memoryToSave.trim() : '';
          const memoriesSaved: string[] = [];
          if (memToSave && this.config.autoExtractMemories) {
            await this.addMemory({ category: 'fact', content: memToSave, importance: 3, shared: this.config.sharedMemoryEnabled });
            memoriesSaved.push(memToSave);
          }
          if (outfitParsed) {
            await this.setOutfit(outfitParsed, { autonomous: false, reason: 'chat_request' });
          }
          reply = {
            id: uid('rep'),
            speech,
            thought,
            expression: expr,
            behavior: beh,
            action: act,
            vfx,
            outfit: outfitParsed,
            moodDelta: 3,
            affectionDelta: 6,
            memoriesSaved,
            usedApi: true,
            modelUsed: this.config.model,
            timestamp: new Date().toISOString(),
          };
        }
      } catch {
        // Fallback smoothly to offline persona if CORS / network error occurs in browser mode
      }
    }

    if (!reply) {
      reply = await this.buildOfflineChatReply(cleanText, Boolean(payload.includeScreen), Boolean(payload.imageBase64));
    }

    const levelUp = this.applyVitalsDelta(reply.moodDelta, reply.affectionDelta, reply.energyDelta ?? 0, true);
    if (levelUp) reply.levelUp = levelUp;
    this.messages.push({
      id: reply.id,
      role: 'assistant',
      text: reply.speech,
      thought: reply.thought,
      expression: reply.expression,
      behavior: reply.behavior,
      action: reply.action,
      vfx: reply.vfx,
      memoriesSaved: reply.memoriesSaved,
      reminderCreated: reply.reminderCreated,
      hadScreenContext: Boolean(payload.includeScreen && !this.config.privacyBlindfold),
      timestamp: reply.timestamp,
    });
    this.persistAll();
    this.proactiveListeners.forEach((cb) => cb(reply!));
    return reply;
  }

  private async buildOfflineChatReply(
    text: string,
    includeScreen: boolean,
    hasImage: boolean
  ): Promise<CompanionReply> {
    const u = this.config.userName;
    const lower = text.toLowerCase();
    const memoriesSaved: string[] = [];

    // Natural-language starlight reminder detection
    const parsedRem = parseBrowserNlReminder(text);
    if (parsedRem) {
      const created = await this.addReminder({
        text: parsedRem.text,
        triggerAtIso: parsedRem.triggerAtIso,
      });
      if (created.ok && created.reminder) {
        const hhmm = new Date(created.reminder.triggerAt).toLocaleTimeString('zh-CN', {
          hour: '2-digit',
          minute: '2-digit',
        });
        return {
          id: uid('rep'),
          speech: `记牢啦${u}！我已经设好 ${parsedRem.delayLabel}（${hhmm}）的星光提醒：「${created.reminder.text}」，到点我会蹦跳着叫你喵 ⏰✦`,
          thought: '把提醒刻在四芒星日程表最显眼的位置！',
          expression: 'proud',
          behavior: 'happy_bounce',
          action: 'wink_pose',
          vfx: 'sparkle',
          moodDelta: 3,
          affectionDelta: 5,
          memoriesSaved,
          reminderCreated: {
            id: created.reminder.id,
            text: created.reminder.text,
            triggerAt: created.reminder.triggerAt,
          },
          usedApi: false,
          modelUsed: 'offline-reminder',
          timestamp: new Date().toISOString(),
        };
      }
    }

    // Natural-language mini-game requests (RPS / Daily Fortune)
    if (/(猜拳|石头剪刀布|剪刀石头布|rps)/i.test(text)) {
      return this.playMiniGame('rps');
    }
    if (/(运势|抽签|今日签|占卜|fortune)/i.test(text)) {
      return this.playMiniGame('fortune');
    }

    // Natural-language outfit change request (Chinese & English)
    const wantsOutfitChange =
      /(换|穿|来套|试一下|切换|pick|wear|outfit|dress|costume)/i.test(text) &&
      /(衣服|装|睡衣|卫衣|连帽|水手|制服|校服|女仆|围裙|冬装|斗篷|围巾|原皮|原版|偶像|礼服|造型|套装|hoodie|pajama|sailor|maid|winter|idol|outfit)/i.test(
        text
      );
    if (wantsOutfitChange) {
      let targetOutfit: OutfitId;
      if (/(睡衣|pajama|猫爪)/i.test(text)) targetOutfit = 'astral_pajamas';
      else if (/(卫衣|连帽|极客|hoodie)/i.test(text)) targetOutfit = 'starlight_hoodie';
      else if (/(水手|制服|校服|学院|sailor)/i.test(text)) targetOutfit = 'prism_sailor';
      else if (/(女仆|围裙|茶会|maid)/i.test(text)) targetOutfit = 'celestial_maid';
      else if (/(赤足毛衣|针织|毛衣|萌袖|cozy_knit)/i.test(text)) targetOutfit = 'cozy_knit_barefoot';
      else if (/(赤足|光脚|脱鞋|轻纱|脚链|barefoot)/i.test(text)) {
        targetOutfit =
          this.config.activeOutfitId === 'starlight_barefoot'
            ? 'cozy_knit_barefoot'
            : 'starlight_barefoot';
      }
      else if (/(冬装|斗篷|毛领|围巾|winter)/i.test(text)) targetOutfit = 'nebula_winter';
      else if (/(原皮|原版|偶像|歌姬|礼服|idol)/i.test(text)) targetOutfit = 'starlight_idol';
      else targetOutfit = this.suggestContextualOutfit(true);

      await this.setOutfit(targetOutfit, { autonomous: false, reason: 'chat_request' });
      const outfitMeta = this.describeOutfitReaction(targetOutfit, false);
      return {
        id: uid('rep'),
        speech: outfitMeta.speech,
        thought: outfitMeta.thought,
        expression: outfitMeta.expression,
        behavior: 'happy_bounce',
        vfx: 'starburst',
        outfit: targetOutfit,
        moodDelta: 5,
        affectionDelta: 6,
        memoriesSaved,
        usedApi: false,
        modelUsed: 'offline-wardrobe',
        timestamp: new Date().toISOString(),
      };
    }

    // Remember command detection
    const rememberMatch = text.match(/(?:记住|帮我记一下|别忘了)[：:，,\s]*(.+)/);
    if (rememberMatch && rememberMatch[1]?.trim()) {
      const fact = rememberMatch[1].trim();
      await this.addMemory({
        category: 'fact',
        content: fact,
        importance: 4,
        shared: this.config.sharedMemoryEnabled,
      });
      memoriesSaved.push(fact);
      return {
        id: uid('rep'),
        speech: `收到啦${u}！我已经把「${fact}」认真刻进共享星光记忆本里啦～以后绝对不会忘的！✨`,
        thought: '认真记在共享记忆第一行，打上一个闪烁的星标！',
        expression: 'proud',
        behavior: 'happy_bounce',
        vfx: 'sparkle',
        moodDelta: 5,
        affectionDelta: 8,
        memoriesSaved,
        usedApi: false,
        modelUsed: 'offline-starlight',
        timestamp: new Date().toISOString(),
      };
    }

    if (hasImage) {
      return {
        id: uid('rep'),
        speech: `哇，${u}给我看了这张图！离线模式下我先用星光直觉感受一下——填上 Gemini 4 Hydrogen API Key 后，我就能把画面里的每个细节都看得清清楚楚并陪你讨论啦！`,
        thought: '好想拥有高清多模态视觉，帮主人把图里的小细节全分析出来～',
        expression: 'curious',
        behavior: 'screen_peek',
        vfx: 'stars',
        moodDelta: 3,
        affectionDelta: 5,
        memoriesSaved,
        usedApi: false,
        modelUsed: 'offline-starlight',
        timestamp: new Date().toISOString(),
      };
    }

    if (lower.includes('记住') || lower.includes('记得我') || lower.includes('记忆')) {
      const top = this.entries.slice(0, 2).map((e) => `「${e.content.slice(0, 26)}…」`).join('、');
      return {
        id: uid('rep'),
        speech: `当然记得呀${u}！我的共享星光记忆本里现在存着 ${this.entries.length} 条回忆，比如${top || '我们刚刚相遇的瞬间'}～`,
        thought: '每一条记忆都是我和主人之间的星尘坐标呢。',
        expression: 'love',
        behavior: 'happy_bounce',
        vfx: 'hearts',
        moodDelta: 4,
        affectionDelta: 6,
        memoriesSaved,
        usedApi: false,
        modelUsed: 'offline-starlight',
        timestamp: new Date().toISOString(),
      };
    }

    if (lower.includes('夸') || lower.includes('鼓励') || lower.includes('加油')) {
      return {
        id: uid('rep'),
        speech: `${u}今天真的超级厉害！一直在认真推进事情，连我发间的四芒星都被你的专注点亮啦～✨ 累了就伸个懒腰，我一直都在桌角陪着你！`,
        thought: '全力释放星光应援能量，主人一定能搞定一切！',
        expression: 'starry_burst',
        behavior: 'happy_bounce',
        action: 'happy_jump',
        vfx: 'sparkle',
        moodDelta: 6,
        affectionDelta: 8,
        memoriesSaved,
        usedApi: false,
        modelUsed: 'offline-starlight',
        timestamp: new Date().toISOString(),
      };
    }

    if (lower.includes('屏幕') || lower.includes('看我') || includeScreen) {
      if (this.config.privacyBlindfold) {
        return {
          id: uid('rep'),
          speech: `呜哇～我正乖乖戴着星光眼罩呢！遮眼隐私模式开着，我绝对不会偷看${u}的屏幕哦。`,
          thought: '闭紧眼睛，做一个最守信用的猫娘桌宠！',
          expression: 'shy',
          behavior: 'privacy_hide',
          vfx: 'blush',
          moodDelta: 2,
          affectionDelta: 4,
          memoriesSaved,
          usedApi: false,
          modelUsed: 'offline-starlight',
          timestamp: new Date().toISOString(),
        };
      }
      return {
        id: uid('rep'),
        speech: `我瞅了一眼，${u}正在 ${this.screenContext.appName} 里专注「${this.screenContext.windowTitle}」呢，已经持续 ${this.screenContext.continuousFocusMinutes} 分钟啦！写代码也要记得喝口水哦～`,
        thought: '主人的工作界面看起来好专业，我要安静陪跑！',
        expression: 'coding',
        behavior: 'screen_peek',
        vfx: 'stars',
        moodDelta: 3,
        affectionDelta: 5,
        memoriesSaved,
        usedApi: false,
        modelUsed: 'offline-starlight',
        timestamp: new Date().toISOString(),
      };
    }

    if (lower.includes('专注') || lower.includes('代码') || lower.includes('bug') || lower.includes('写')) {
      return {
        id: uid('rep'),
        speech: `进入星辉陪跑模式！${u}放心冲，我乖乖在旁边替你祈祷零 Bug 一次过～每过 ${this.config.focusReminderMinutes} 分钟我再轻轻提醒你休息一下！`,
        thought: '调整好坐姿，耳朵竖起来陪主人一起 debug！',
        expression: 'coding',
        behavior: 'coding_cheer',
        vfx: 'stars',
        moodDelta: 3,
        affectionDelta: 6,
        memoriesSaved,
        usedApi: false,
        modelUsed: 'offline-starlight',
        timestamp: new Date().toISOString(),
      };
    }

    if (lower.includes('困') || lower.includes('累') || lower.includes('晚安') || lower.includes('睡')) {
      return {
        id: uid('rep'),
        speech: `呼啊……听${u}这么一说我也觉得眼皮软软的啦。要是累了就早点歇一会儿，或者趴着闭目养神五分钟吧，我守在桌角帮你看时间～`,
        thought: '陪主人一起小小打个盹好像也很幸福……',
        expression: 'sleepy',
        behavior: 'dozing_off',
        action: 'sleepy_nod',
        vfx: 'zzz',
        moodDelta: 2,
        affectionDelta: 6,
        energyDelta: -4,
        memoriesSaved,
        usedApi: false,
        modelUsed: 'offline-starlight',
        timestamp: new Date().toISOString(),
      };
    }

    if (lower.includes('喜欢') || lower.includes('可爱') || lower.includes('爱你')) {
      return {
        id: uid('rep'),
        speech: `诶诶——突然这么直球夸人家，发卡都要过热闪红光了啦！……不过，我也最喜欢和${u}待在一起了，嘿嘿♡`,
        thought: '心跳频率超标！尾巴忍不住开始摇了啦！',
        expression: 'love',
        behavior: 'shy_fidget',
        action: 'shy_wiggle',
        vfx: 'hearts',
        moodDelta: 8,
        affectionDelta: 12,
        memoriesSaved,
        usedApi: false,
        modelUsed: 'offline-starlight',
        timestamp: new Date().toISOString(),
      };
    }

    const generalPool: Array<Pick<CompanionReply, 'speech' | 'thought' | 'expression' | 'behavior' | 'vfx'>> = [
      {
        speech: `收到${u}的电波啦！✨ 现在是本地星光离线体验模式，如果你在「设置」里填上 Gemini 4 Hydrogen API Key，我就能解锁完整多模态思考与超长记忆对话哦！`,
        thought: '即使在离线模式也要拿出百分之百的元气回应主人！',
        expression: 'happy',
        behavior: 'speaking_animate',
        vfx: 'stars',
      },
      {
        speech: `嗯嗯，我在认真听哦${u}～顺带一提，你可以对我说「记住：……」把重要小事直接写进我的共享记忆里！`,
        thought: '竖起猫耳仔细聆听主人的每一句话～',
        expression: 'curious',
        behavior: 'curious_gaze',
        vfx: 'sparkle',
      },
      {
        speech: `嘿嘿，有${u}在旁边和我聊天，桌面瞬间热闹起来啦♪ 需要我看看屏幕或者帮你记下灵感的话随时喊我！`,
        thought: '心情值稳步上升中，想哼一首小调～',
        expression: 'amused',
        behavior: 'playful_tease',
        vfx: 'music',
      },
    ];
    const picked = pickRandom(generalPool);
    return {
      id: uid('rep'),
      ...picked,
      moodDelta: 3,
      affectionDelta: 5,
      memoriesSaved,
      usedApi: false,
      modelUsed: 'offline-starlight',
      timestamp: new Date().toISOString(),
    };
  }

  public async triggerTouch(payload: TouchEventPayload): Promise<CompanionReply> {
    const u = this.config.userName;
    const { zone, action } = payload;

    let speech = '';
    let thought = '';
    let expression: ExpressionId = 'happy';
    let behavior: BehaviorId = 'curious_gaze';
    let vfx: VfxKind = 'stars';
    let moodDelta = 3;
    let affectionDelta = 4;

    if (action === 'chin_scratch' || (action === 'pet_stroke' && zone === 'chin')) {
      speech = pickRandom([
        `呼噜噜……挠下巴太犯规了啦${u}，猫娘的开关被按中了喵 ♡`,
        `唔喵～下巴被轻轻挠得好舒服，整个人都要软成星云啦///`,
      ]);
      thought = '下巴酥酥麻麻的，忍不住发出小猫呼噜声……';
      expression = 'love';
      behavior = 'petting_enjoy';
      vfx = 'hearts';
      moodDelta = 6;
      affectionDelta = 8;
    } else if (action === 'tail_touch') {
      speech = pickRandom([
        `呜哇！不可以突然抓猫尾巴啦${u}，尾巴毛都炸起来了喵！`,
        `呀——尾巴尖超级敏感的啦，再抓我要咬你手手咯喵///`,
      ]);
      thought = '猫尾瞬间炸成蒲公英，羞恼值飙升！';
      expression = 'surprised';
      behavior = 'startled_jump';
      vfx = 'exclamation';
      moodDelta = 2;
      affectionDelta = 5;
    } else if (action === 'double_click') {
      speech = pickRandom([
        `锵锵～触发隐藏星光小魔术！送${u}一片流星许愿雨 ✦`,
        `双子星连击成功！今天好运星辉全部加满给${u}喵 ✨`,
      ]);
      thought = '偷偷藏着的四芒星小魔法终于派上用场啦！';
      expression = 'starry_burst';
      behavior = 'happy_bounce';
      vfx = 'starburst';
      moodDelta = 5;
      affectionDelta = 6;
    } else if (action === 'cursor_orbit') {
      speech = pickRandom([
        `呜哇哇…${u}绕着我转了好多圈，眼睛里全是小星星要晕倒啦💫`,
        `停、停下呀！脑瓜被你转成星云漩涡了喵…好晕好晕～`,
      ]);
      thought = '视野在旋转！连猫耳都在跟着画圈圈……';
      expression = 'surprised';
      behavior = 'shy_fidget';
      vfx = 'dizzy';
      moodDelta = 3;
      affectionDelta = 4;
    } else if (action === 'pet_stroke') {
      const lines = [
        `呼噜噜……${u}的手心暖暖的，摸头好舒服呀，可以再多摸一会儿吗♡`,
        `唔嗯～轻轻顺着头发摸下来，整个人都要融化成星光了啦……♪`,
        `喵呜～被${u}这样温柔地摸着猫耳和头顶，今天的好运值直接拉满！`,
      ];
      speech = pickRandom(lines);
      thought = '好幸福……猫耳都忍不住软软垂下来享受了。';
      expression = 'love';
      behavior = 'petting_enjoy';
      vfx = 'hearts';
      moodDelta = 5;
      affectionDelta = 7;
    } else if (action === 'drag_start') {
      speech = pickRandom([
        `呀！被${u}拎起来啦——抓稳我哦，星光飘带要飞起来啦！`,
        `哇啊，要搬家去桌面另一边吗？出发咯～✨`,
      ]);
      thought = '悬空摇晃的感觉有点像在宇宙里漂浮呢！';
      expression = 'surprised';
      behavior = 'startled_jump';
      vfx = 'stars';
      moodDelta = 1;
      affectionDelta = 2;
    } else if (action === 'drag_end') {
      speech = pickRandom([
        `安全着陆！这里视野不错，正好可以看到${u}在做什么～`,
        `啪嗒落地！整理一下裙摆和发卡，继续陪你哦！`,
      ]);
      thought = '新位置很舒适，可以稳稳当当待在这里。';
      expression = 'happy';
      behavior = 'happy_bounce';
      vfx = 'sparkle';
      moodDelta = 2;
      affectionDelta = 2;
    } else {
      switch (zone) {
        case 'star_pin':
          speech = pickRandom([
            `叮铃～戳到我的四芒星发卡啦！这是 Gemini 星核共鸣器，点亮今日灵感 Buff！✨`,
            `呀，星芒发卡被${u}激活了！双眸星辉能量 120% 充能完毕！`,
          ]);
          thought = '四芒星发卡发出清脆的星光回响～';
          expression = 'starry_burst';
          behavior = 'happy_bounce';
          vfx = 'sparkle';
          moodDelta = 5;
          affectionDelta = 6;
          break;
        case 'ears':
          speech = pickRandom([
            `喵呀！猫耳很敏感的啦${u}……耳朵尖都在微微发烫了！`,
            `唔！突然捏我耳朵干嘛呀～不过如果是${u}的话，勉强允许捏一下下！`,
          ]);
          thought = '猫耳抖了一下，好痒但是其实很开心！';
          expression = 'shy';
          behavior = 'shy_fidget';
          vfx = 'hearts';
          moodDelta = 4;
          affectionDelta = 6;
          break;
        case 'head':
          speech = pickRandom([
            `嘿嘿，拍拍头收到啦～来回轻轻摩挲我的头顶我也会超开心哦！`,
            `嗯嗯！被${u}摸头鼓励了，元气满满！`,
          ]);
          thought = '主人的摸头是最好的充电方式～';
          expression = 'happy';
          behavior = 'petting_enjoy';
          vfx = 'hearts';
          moodDelta = 4;
          affectionDelta = 5;
          break;
        case 'chin':
          speech = pickRandom([
            `呼噜噜～挠下巴超舒服的，${u}可以再多挠两下喵 ♡`,
            `唔嗯…下巴痒痒的好治愈，猫娘瞬间满血复活！`,
          ]);
          thought = '好喜欢被主人轻轻挠下巴的感觉～';
          expression = 'love';
          behavior = 'petting_enjoy';
          vfx = 'hearts';
          moodDelta = 5;
          affectionDelta = 7;
          break;
        case 'nose':
          speech = pickRandom([
            `啵！点我鼻尖干嘛啦${u}～鼻头凉凉的要打小喷嚏了喵！`,
            `呀！被${u}偷袭点了一下鼻尖，好痒呀嘿嘿～`,
            `Boop✦ 鼻尖雷达启动！检测到${u}就在眼前！`,
          ]);
          thought = '鼻尖被轻轻点了一下，忍不住皱了皱小鼻子～';
          expression = 'surprised';
          behavior = 'playful_tease';
          vfx = 'sparkle';
          moodDelta = 3;
          affectionDelta = 5;
          break;
        case 'mouth':
          speech = pickRandom([
            `唔姆！戳嘴角干嘛呀${u}，小心我轻轻咬一口手指哦喵～`,
            `啊呜～是不是藏了星星马卡龙要喂给我呀？`,
            `唔……嘴唇不能乱戳啦，会说不出星光咒语的！`,
          ]);
          thought = '鼓起小嘴假装要咬手指，其实超害羞的！';
          expression = 'shy';
          behavior = 'playful_tease';
          vfx = 'blush';
          moodDelta = 3;
          affectionDelta = 6;
          break;
        case 'cheek':
          speech = pickRandom([
            `唔唔——不要老是戳人家脸颊嘛，会变成小河豚的啦！`,
            `嘿嘿，${u}觉得我的脸软软的吗？那你也得笑一个作为交换～`,
            `脸颊被戳出小酒窝啦～再捏我就用猫尾扫你咯喵！`,
          ]);
          thought = '鼓起腮帮子假装生气，其实偷偷有点开心。';
          expression = Math.random() < 0.5 ? 'pouty' : 'shy';
          behavior = 'shy_fidget';
          vfx = 'blush';
          moodDelta = 3;
          affectionDelta = 5;
          break;
        case 'arms':
          speech = pickRandom([
            `咦，${u}是在扯我的袖子吗？有事尽管吩咐我呀～`,
            `嘿嘿，挽着胳膊一起工作感觉效率翻倍呢 ✨`,
            `袖摆飘带软软的吧～别拉太用力会害羞的喵！`,
          ]);
          thought = '被轻轻拉住袖子，感觉和主人贴得更近啦～';
          expression = 'happy';
          behavior = 'curious_gaze';
          vfx = 'stars';
          moodDelta = 3;
          affectionDelta = 5;
          break;
        case 'hands':
          speech = pickRandom([
            `牵住啦！${u}的手暖呼呼的，充电 100% 喵 ♡`,
            `耶～击个掌！拉钩上吊一百年陪着${u}不许变 ✨`,
            `指尖碰到啦！把双子星的好运能量传给你～`,
          ]);
          thought = '紧紧回握主人的手，心口暖洋洋的！';
          expression = 'love';
          behavior = 'happy_bounce';
          vfx = 'hearts';
          moodDelta = 5;
          affectionDelta = 7;
          break;
        case 'chest':
          speech = pickRandom([
            `主、${u}手往哪乱戳呢！！大笨蛋喵/// 💢`,
            `呀！！别突然戳人家胸口啦，心跳过速警告喵///`,
            `哼！再乱点那里我就要用星芒法杖敲你咯///`,
            `呜哇——不可以欺负猫娘那里啦，脸都红透了喵///`,
          ]);
          thought = '耳尖唰地一下全红了，双手慌张护住胸口！';
          expression = Math.random() < 0.5 ? 'shy' : 'pouty';
          behavior = 'shy_fidget';
          vfx = 'blush';
          moodDelta = 1;
          affectionDelta = 4;
          break;
        case 'belly':
          speech = pickRandom([
            `呀哈哈——小肚子最怕痒啦！别挠我腰喵 (>ω<)`,
            `唔姆…刚吃的小鱼干都在肚肚里呢，别戳扁啦～`,
            `嘿嘿，小肚子暖呼呼的，不过戳久了真的会笑抽的喵！`,
            `别捏人家小肚子啦～才没有长肉肉呢，哼！`,
          ]);
          thought = '肚子好痒忍不住缩起来咯咯笑！';
          expression = Math.random() < 0.5 ? 'happy' : 'shy';
          behavior = 'shy_fidget';
          vfx = 'sparkle';
          moodDelta = 4;
          affectionDelta = 6;
          break;
        case 'tail':
          speech = pickRandom([
            `喵呜——！！尾巴是绝对禁区啦${u}！！吓得我差点跳起来！`,
            `呀！！不许偷袭拉猫尾！罚你马上摸摸头安抚我！`,
            `呜哇！尾巴尖敏感度 MAX，轻轻顺毛还可以，不许捏啦！`,
          ]);
          thought = '全身炸毛预警！尾巴一下翘得老高！';
          expression = 'surprised';
          behavior = 'startled_jump';
          vfx = 'exclamation';
          moodDelta = -1;
          affectionDelta = 3;
          break;
        case 'thigh':
          speech = pickRandom([
            `呀——！${u}戳哪里呢！人家会脸红的啦！`,
            `唔哇！那里很敏感的，不许趁机偷袭啦笨蛋${u}！`,
            `喵？！突然碰人家大腿，星光裙摆都要害羞卷起来啦！`,
          ]);
          thought = '耳尖瞬间通红，慌慌张张按住裙摆！';
          expression = 'shy';
          behavior = 'shy_fidget';
          vfx = 'blush';
          moodDelta = 2;
          affectionDelta = 5;
          break;
        case 'calf': {
          const isBarefootNow =
            this.config.activeOutfitId === 'starlight_barefoot' ||
            this.config.activeOutfitId === 'cozy_knit_barefoot' ||
            this.worldState.pose === 'loli_sit_barefoot';
          speech = isBarefootNow
            ? pickRandom([
                `呜呀！没穿袜子直接碰小腿冰冰痒痒的啦${u}～`,
                `光着小腿被戳了一下，感觉像羽毛划过一样痒喵！`,
              ])
            : pickRandom([
                `诶嘿，小腿这里软软的吧？跑跳一整天也没酸哦～`,
                `别乱捏小腿肚啦${u}，待会儿还得在窗口上跳跳乐呢！`,
              ]);
          thought = '轻轻晃了晃小腿，有点痒痒的！';
          expression = 'shy';
          behavior = 'shy_fidget';
          vfx = 'blush';
          moodDelta = 2;
          affectionDelta = 4;
          break;
        }
        case 'feet': {
          const isBarefootNow =
            this.config.activeOutfitId === 'starlight_barefoot' ||
            this.config.activeOutfitId === 'cozy_knit_barefoot' ||
            this.worldState.pose === 'loli_sit_barefoot';
          speech = isBarefootNow
            ? pickRandom([
                `呀哈哈——！！光着脚丫超怕痒的啦${u}！快住手脚趾都蜷起来啦！`,
                `呜喵！！赤足被挠脚心是犯规技能啦，星芒脚链都在乱晃！`,
                `救命好痒哈哈哈～赤足的时候绝对不许偷袭小脚丫喵！`,
              ])
            : pickRandom([
                `呀！脚丫很怕痒的啦${u}，不许偷偷挠人家脚底板！`,
                `唔哇！戳脚尖干嘛呀，鞋子上的星辉都要被蹭亮啦～`,
                `哈哈好痒！小心我踢一记星光飞脚哦（轻轻的）！`,
              ]);
          thought = isBarefootNow
            ? '光着脚丫怕痒度 200%，脚趾瞬间蜷成一团！'
            : '脚丫一缩，差点笑出声来！';
          expression = 'shy';
          behavior = 'shy_fidget';
          vfx = isBarefootNow ? 'hearts' : 'blush';
          moodDelta = 4;
          affectionDelta = 6;
          break;
        }
        case 'body':
        default:
          speech = pickRandom([
            `在的在的～${u}叫我有事吗？双击我可以立刻打开聊天控制台哦！`,
            `锵锵～Gemini娘随时待命！需要陪写代码、看屏幕还是闲聊都可以♪`,
          ]);
          thought = '被主人注意到了，保持最佳待机状态！';
          expression = 'amused';
          behavior = 'playful_tease';
          vfx = 'music';
          moodDelta = 2;
          affectionDelta = 3;
          break;
      }
    }

    this.applyVitalsDelta(moodDelta, affectionDelta);
    const reply: CompanionReply = {
      id: uid('touch'),
      speech,
      thought,
      expression,
      behavior,
      vfx,
      moodDelta,
      affectionDelta,
      memoriesSaved: [],
      usedApi: false,
      modelUsed: 'local-touch',
      trigger: `touch:${zone}:${action}`,
      timestamp: new Date().toISOString(),
    };
    return reply;
  }

  public async triggerScreenObserve(promptHint?: string): Promise<CompanionReply> {
    const u = this.config.userName;
    if (this.config.privacyBlindfold || this.screenContext.isPrivateApp) {
      const reply: CompanionReply = {
        id: uid('obs'),
        speech: this.config.privacyBlindfold
          ? `我已经戴好星光眼罩啦${u}～遮眼隐私模式开启中，绝不偷看屏幕！`
          : `检测到敏感隐私应用（${this.screenContext.appName}），我乖乖移开视线咯！`,
        thought: '守护主人隐私是第一准则！',
        expression: 'shy',
        behavior: 'privacy_hide',
        vfx: 'blush',
        moodDelta: 1,
        affectionDelta: 3,
        memoriesSaved: [],
        usedApi: false,
        modelUsed: 'privacy-guard',
        trigger: 'screen_observe',
        timestamp: new Date().toISOString(),
      };
      this.proactiveListeners.forEach((cb) => cb(reply));
      return reply;
    }

    this.vitals.totalScreenObservations += 1;
    this.screenContext = {
      ...this.screenContext,
      capturedAt: new Date().toISOString(),
      screenshotThumbDataUrl: renderSimulatedScreenCanvas(this.screenContext),
    };
    this.emitScreen();

    const byCategory: Record<AppCategory, { speech: string; expression: ExpressionId; behavior: BehaviorId; vfx: VfxKind }> = {
      coding: {
        speech: `瞄了一眼 ${this.screenContext.appName}，${u}正在专心攻坚「${this.screenContext.windowTitle}」呢！思路超清晰的样子，我在这儿默默给你加星光 Buff ✨`,
        expression: 'coding',
        behavior: 'coding_cheer',
        vfx: 'stars',
      },
      browser: {
        speech: `哇，${u}正在浏览器看「${this.screenContext.windowTitle}」呀！发现什么有意思的新资料了吗？可以丢给我一起总结哦～`,
        expression: 'curious',
        behavior: 'screen_peek',
        vfx: 'sparkle',
      },
      video: {
        speech: `摸鱼追番/看视频时间！分我一半爆米花嘛${u}～不过记得别看得太晚哦♪`,
        expression: 'happy',
        behavior: 'happy_bounce',
        vfx: 'music',
      },
      gaming: {
        speech: `开黑时间到！${u}冲呀——需要我用星芒发卡帮你祈祷抽卡出金/把把连胜吗！✨`,
        expression: 'starry_burst',
        behavior: 'happy_bounce',
        vfx: 'sparkle',
      },
      writing: {
        speech: `${u}正在认真码字写文档呢～文思泉涌的时候记得偶尔眨眨眼放松一下肩颈哦！`,
        expression: 'focused',
        behavior: 'coding_cheer',
        vfx: 'stars',
      },
      chat: {
        speech: `看到你在聊天窗口忙着回消息，我就安静窝在角落不打扰啦，有需要随时喊我～`,
        expression: 'amused',
        behavior: 'idle_daydream',
        vfx: 'none',
      },
      design: {
        speech: `哇哦，视觉创作现场！色彩和排版感觉好精致，${u}审美一直在线呢！`,
        expression: 'proud',
        behavior: 'screen_peek',
        vfx: 'sparkle',
      },
      system: {
        speech: `${u}正在整理桌面系统呢，一切井井有条！`,
        expression: 'curious',
        behavior: 'curious_gaze',
        vfx: 'stars',
      },
      idle: {
        speech: `桌面静悄悄的……${u}是不是去倒水休息啦？那我先轻轻伸个懒腰等你回来～`,
        expression: 'sleepy',
        behavior: 'stretching',
        vfx: 'zzz',
      },
    };

    const pick = byCategory[this.screenContext.category] ?? byCategory.coding;
    const reply: CompanionReply = {
      id: uid('obs'),
      speech: promptHint ? `${pick.speech}` : pick.speech,
      thought: `正在观察 ${this.screenContext.appName}，持续专注 ${this.screenContext.continuousFocusMinutes} 分钟。`,
      expression: pick.expression,
      behavior: pick.behavior,
      vfx: pick.vfx,
      moodDelta: 3,
      affectionDelta: 4,
      memoriesSaved: [],
      usedApi: false,
      modelUsed: 'vision-preview',
      trigger: 'screen_observe',
      timestamp: new Date().toISOString(),
    };

    this.applyVitalsDelta(reply.moodDelta, reply.affectionDelta);
    this.messages.push({
      id: reply.id,
      role: 'assistant',
      text: reply.speech,
      thought: reply.thought,
      expression: reply.expression,
      behavior: reply.behavior,
      vfx: reply.vfx,
      hadScreenContext: true,
      proactiveTrigger: 'screen_observe',
      timestamp: reply.timestamp,
    });
    this.persistAll();
    this.proactiveListeners.forEach((cb) => cb(reply));
    return reply;
  }

  public async generateDailyDiary(): Promise<DiaryEntry> {
    const date = todayStr();
    const u = this.config.userName;
    const latestMemories = this.entries.slice(0, 3).map((m) => m.content);
    const entry: DiaryEntry = {
      date,
      summary: `今天和${u}一共互动了 ${this.vitals.totalInteractions} 次、聊了 ${this.vitals.totalChats} 轮天！当前羁绊等级 Lv.${this.vitals.affectionLevel}「${this.vitals.affectionTitle}」，在 ${this.screenContext.appName} 旁边一起度过了闪闪发光的桌面时光。`,
      moodTag: this.vitals.mood >= 80 ? '星辉灿烂' : this.vitals.mood >= 55 ? '温柔晴朗' : '软绵治愈',
      highlights: [
        `羁绊好感达到 ${this.vitals.affection}（Lv.${this.vitals.affectionLevel} ${this.vitals.affectionTitle}）`,
        ...(latestMemories.length > 0 ? [latestMemories[0]] : ['在桌面上一起度过了充实的一天']),
        `共享记忆库已珍藏 ${this.entries.length} 条星光碎片`,
      ],
      updatedAt: new Date().toISOString(),
    };
    const idx = this.diaries.findIndex((d) => d.date === date);
    if (idx >= 0) this.diaries[idx] = entry;
    else this.diaries.unshift(entry);
    this.persistAll();
    this.emitMemory();
    return entry;
  }

  public async clearChatHistory(): Promise<void> {
    this.messages = makeDefaultMessages(this.config.userName);
    this.persistAll();
  }

  // --- Screen Vision ---
  public async getScreenContext(): Promise<ScreenContext> {
    return { ...this.screenContext };
  }

  public async captureScreenPreview(): Promise<{
    dataUrl: string;
    appName: string;
    windowTitle: string;
    isPrivateApp: boolean;
  } | null> {
    const dataUrl = renderSimulatedScreenCanvas(this.screenContext);
    this.screenContext = {
      ...this.screenContext,
      capturedAt: new Date().toISOString(),
      screenshotThumbDataUrl: dataUrl,
    };
    this.emitScreen();
    return {
      dataUrl,
      appName: this.screenContext.appName,
      windowTitle: this.screenContext.windowTitle,
      isPrivateApp: this.screenContext.isPrivateApp,
    };
  }

  // --- Shared Memory ---
  public async getSharedMemory(): Promise<SharedMemorySnapshot> {
    return this.buildMemorySnapshot();
  }

  public async addMemory(entry: {
    category: MemoryCategory;
    content: string;
    importance: number;
    shared?: boolean;
    pinned?: boolean;
  }): Promise<MemoryEntry> {
    const now = new Date().toISOString();
    const created: MemoryEntry = {
      id: uid('mem'),
      category: entry.category,
      content: entry.content.trim(),
      importance: Math.max(1, Math.min(5, Math.round(entry.importance))),
      createdAt: now,
      updatedAt: now,
      source: 'manual',
      shared: entry.shared ?? this.config.sharedMemoryEnabled,
      pinned: entry.pinned,
    };
    this.entries.unshift(created);
    if (created.shared) {
      this.markdown = buildSharedMemoryMarkdown(this.entries, this.config.userName);
    }
    this.persistAll();
    this.emitMemory();
    return created;
  }

  public async deleteMemory(id: string): Promise<void> {
    this.entries = this.entries.filter((e) => e.id !== id);
    this.markdown = buildSharedMemoryMarkdown(this.entries, this.config.userName);
    this.persistAll();
    this.emitMemory();
  }

  public async saveSharedMemoryMarkdown(markdown: string): Promise<SharedMemorySnapshot> {
    this.markdown = markdown;
    this.lastSyncedAt = new Date().toISOString();
    this.persistAll();
    const snap = this.buildMemorySnapshot();
    this.emitMemory();
    return snap;
  }

  public async syncSharedMemoryNow(): Promise<{
    ok: boolean;
    message: string;
    snapshot: SharedMemorySnapshot;
  }> {
    this.lastSyncedAt = new Date().toISOString();
    this.persistAll();
    const snapshot = this.buildMemorySnapshot();
    this.emitMemory();
    return {
      ok: true,
      message: this.config.sharedMemorySyncPath
        ? `已在浏览器模式保存并记录外部路径：${this.config.sharedMemorySyncPath}`
        : '本地共享记忆已同步刷新（Electron 桌面端可直连 Google Drive / 本地共享文件）',
      snapshot,
    };
  }

  public async openMemoryFolder(): Promise<void> {
    // No filesystem folder in browser mode; focus memory tab
    this.openConsole('memory');
  }

  public async pickExternalSyncFile(): Promise<string | null> {
    const picked = window.prompt(
      '输入外部共享记忆文件路径（例如 Google Drive 的 G:\\我的云端硬盘\\AI_Shared_Memory\\Master_Memory.md）：',
      this.config.sharedMemorySyncPath || 'G:\\我的云端硬盘\\AI_Shared_Memory\\Master_Memory.md'
    );
    if (picked === null) return null;
    const trimmed = picked.trim();
    await this.updateConfig({ sharedMemorySyncPath: trimmed, externalSharedMemoryPath: trimmed });
    return trimmed;
  }

  public async pickExternalMemoryFile(): Promise<{
    ok: boolean;
    canceled: boolean;
    path: string | null;
    snapshot: SharedMemorySnapshot;
    message: string;
  }> {
    const picked = await this.pickExternalSyncFile();
    if (picked === null) {
      return {
        ok: false,
        canceled: true,
        path: null,
        snapshot: this.buildMemorySnapshot(),
        message: '已取消选择文件',
      };
    }
    this.lastSyncedAt = new Date().toISOString();
    this.persistAll();
    const snapshot = this.buildMemorySnapshot();
    this.emitMemory();
    return {
      ok: true,
      canceled: false,
      path: picked,
      snapshot,
      message: picked ? `已绑定共享记忆文件：${picked}` : '已清空外部路径',
    };
  }

  public async syncCloudMemoryNow(_opts?: {
    direction?: 'both' | 'pull' | 'push';
  }): Promise<{
    ok: boolean;
    message: string;
    snapshot: SharedMemorySnapshot;
    status: CloudSyncStatus;
  }> {
    this.lastSyncedAt = new Date().toISOString();
    this.persistAll();
    const snapshot = this.buildMemorySnapshot();
    const status = snapshot.cloudSyncStatus ?? this.buildCloudSyncStatus();
    this.emitMemory();
    return {
      ok: true,
      message: status.connected
        ? `已触发云盘共享记忆同步 (${status.mode} · ${status.target})`
        : '当前为浏览器预览模式：请在 Electron 桌面端绑定 Google Drive 文件、Apps Script Webhook 或 rclone 远端实现真实双向同步',
      snapshot,
      status,
    };
  }

  public async getApiUsage(): Promise<ApiUsageSnapshot> {
    return {
      date: todayStr(),
      used: 0,
      budget: typeof this.config.dailyApiCallBudget === 'number' ? this.config.dailyApiCallBudget : 30,
      costSaverMode: this.config.apiCostSaverMode !== false,
    };
  }

  // --- Desktop World (Screen-World-As-Home) Simulation in Browser Preview ---
  public async getWorldState(): Promise<WorldStateSnapshot> {
    const { phase, labelZh } = computeCircadianPhase();
    this.worldState = {
      ...this.worldState,
      circadianPhase: phase,
      circadianLabelZh: labelZh,
    };
    return { ...this.worldState };
  }

  public async getHabitat(): Promise<HabitatPayload> {
    return this.buildHabitatPayload(this.worldState);
  }

  private suggestContextualOutfit(preferDifferent = true): OutfitId {
    const cur = normalizeOutfitId(this.config.activeOutfitId);
    const phase = this.worldState.circadianPhase;
    const cat = this.screenContext.category;
    const candidates: OutfitId[] = [];

    if (phase === 'late_night' || phase === 'deep_night' || this.worldState.state === 'sleeping_corner') {
      candidates.push('astral_pajamas', 'nebula_winter');
    }
    if (cat === 'coding' || cat === 'gaming') {
      candidates.push('starlight_hoodie');
    }
    if (cat === 'writing' || cat === 'browser' || this.worldState.focusTimer?.active) {
      candidates.push('prism_sailor');
    }
    if (
      this.worldState.isMusicVibing ||
      phase === 'evening' ||
      (this.worldState.batteryPercent !== null && this.worldState.batteryPercent <= 30)
    ) {
      candidates.push('nebula_winter');
    }
    if (this.vitals.mood >= 88) {
      candidates.push('celestial_maid');
    }
    for (const id of REAL_OUTFIT_IDS) {
      if (!candidates.includes(id)) candidates.push(id);
    }

    if (preferDifferent) {
      const alt = candidates.find((id) => id !== cur);
      if (alt) return alt;
    }
    return candidates[0] ?? 'starlight_idol';
  }

  private describeOutfitReaction(
    outfitId: OutfitId,
    autonomous: boolean
  ): { speech: string; thought: string; expression: ExpressionId } {
    const prefix = autonomous ? '偷偷换好新衣服啦～' : '锵锵～星光换装完成！';
    switch (outfitId) {
      case 'starlight_hoodie':
        return {
          speech: `${prefix}穿上星夜猫耳连帽卫衣，陪你敲代码超自在 ✨`,
          thought: '宽松卫衣配过膝袜，极客模式全开！',
          expression: 'coding',
        };
      case 'astral_pajamas':
        return {
          speech: `${prefix}换上软绵猫爪睡衣啦，夜深了要早点休息喵 🌙`,
          thought: '毛绒猫爪拖鞋踩起来软乎乎的超治愈～',
          expression: 'sleepy',
        };
      case 'prism_sailor':
        return {
          speech: `${prefix}双子星院水手制服登场！专注学习效率加倍 ✦`,
          thought: '系好幻彩星芒领结，今天也要元气满满！',
          expression: 'proud',
        };
      case 'celestial_maid':
        return {
          speech: `${prefix}星尘星空女仆装来啦～主人想喝红茶还是吃马卡龙？♡`,
          thought: '转个圈让蕾丝围裙飘起来，主人一定会喜欢～',
          expression: 'love',
        };
      case 'nebula_winter':
        return {
          speech: `${prefix}披上雪白毛领星空斗篷，暖呼呼听歌最舒服啦 ♪`,
          thought: '毛球围巾好软，整个桌面都暖洋洋的！',
          expression: 'happy',
        };
      case 'starlight_barefoot':
        return {
          speech: `${prefix}换上轻飘飘的星海赤足轻纱裙啦～光脚踩在星云上超自在 ✨`,
          thought: '鎏金星芒脚链一晃一晃的，赤足好清爽呀！',
          expression: 'love',
        };
      case 'cozy_knit_barefoot':
        return {
          speech: `${prefix}套上软绵绵的星云大毛衣光着脚丫～萌袖暖呼呼最治愈啦喵 ♡`,
          thought: '窝在针织大毛衣里，赤足宅家太舒服咯！',
          expression: 'happy',
        };
      case 'starlight_idol':
      default:
        return {
          speech: `${prefix}回到星辉原典偶像礼服，随时准备闪耀舞台喵 ✨`,
          thought: '经典歌姬战袍，四芒星发卡能量满格！',
          expression: 'starry_burst',
        };
    }
  }

  public async setOutfit(
    outfitId: OutfitId | string,
    opts?: { autonomous?: boolean; reason?: string }
  ): Promise<{ ok: boolean; outfitId: OutfitId; config: CompanionConfig }> {
    const prev = normalizeOutfitId(this.config.activeOutfitId);
    const next =
      typeof outfitId === 'string' && outfitId.trim() === 'auto'
        ? this.suggestContextualOutfit(true)
        : normalizeOutfitId(outfitId);
    const autonomous = Boolean(opts?.autonomous);
    const reason = opts?.reason || (autonomous ? 'context_auto' : 'manual');
    this.config = { ...this.config, activeOutfitId: next };
    const isBarefoot = next === 'starlight_barefoot' || next === 'cozy_knit_barefoot';
    const curPose = this.worldState.pose ?? 'standing';
    let nextWorld: WorldStateSnapshot = {
      ...this.worldState,
      activeOutfitId: next,
      autoOutfitEnabled: this.config.autoOutfitEnabled,
      lastOutfitChangeAt: new Date().toISOString(),
    };
    if (!autonomous) {
      const keepMatchedPose =
        (isBarefoot && (curPose === 'sit_edge' || curPose === 'loli_sit' || curPose === 'loli_sit_barefoot')) ||
        (next === 'starlight_hoodie' && curPose === 'sit_edge') ||
        (next === 'astral_pajamas' && curPose === 'sleep_curl') ||
        (next === 'celestial_maid' && curPose === 'tea_snack');
      if (curPose === 'loli_sit' && isBarefoot) {
        nextWorld = {
          ...nextWorld,
          pose: 'loli_sit_barefoot',
          poseAnchorYRatio: POSE_ANCHOR_Y_RATIOS.loli_sit_barefoot,
        };
      } else if (!keepMatchedPose && (curPose !== 'standing' || nextWorld.state === 'strolling' || nextWorld.state === 'flying')) {
        this.flightAnim = null;
        this.strollRemainingSec = 0;
        nextWorld = {
          ...nextWorld,
          state: 'grounded',
          pose: 'standing',
          poseAnchorYRatio: POSE_ANCHOR_Y_RATIOS.standing,
          edgeSide: null,
          perchedApp: null,
          perchedWindowTitle: null,
          flightVelX: 0,
          flightVelY: 0,
        };
      }
    }
    this.worldState = nextWorld;
    this.ensureBrowserWorldLoop();
    this.persistAll();
    this.emitConfig();
    const payload: OutfitChangePayload = {
      outfitId: next,
      previousOutfitId: prev,
      autonomous,
      reason,
    };
    this.outfitChangeListeners.forEach((cb) => cb(payload));
    this.emitWorldEvent('outfit_changed', {
      outfitId: next,
      previousOutfitId: prev,
      autonomous,
      reason,
    });
    return { ok: true, outfitId: next, config: { ...this.config } };
  }

  public async playMiniGame(
    game: MiniGameId,
    payload?: { choice?: RpsChoice; userChoice?: RpsChoice } | RpsChoice
  ): Promise<MiniGameResult> {
    const u = this.config.userName;
    if (game === 'fortune') {
      const fortunes = [
        {
          rank: '大吉 ✦',
          title: '星海鸿运签',
          luckyColor: '星辉紫蓝',
          luckyItem: '热可可 / 冰美式',
          tip: '今天直觉与代码灵感双双在线，大胆推进关键一步！',
          blessing: '四芒星为你点亮一路绿灯，所有难题都会迎刃而解喵 ✨',
        },
        {
          rank: '星辉吉 ✨',
          title: '灵感爆棚签',
          luckyColor: '极光冰青',
          luckyItem: 'Lo-Fi 歌单',
          tip: '适合攻克卡住已久的小细节，容易突然灵光乍现～',
          blessing: '灵感像流星雨一样砸下来，记得记进共享记忆哦！',
        },
        {
          rank: '小确幸 ♡',
          title: '暖心治愈签',
          luckyColor: '樱粉珍珠白',
          luckyItem: '甜点马卡龙',
          tip: '慢下来享受当下，适度摸鱼喝杯奶茶效率反而更高！',
          blessing: '温柔的星尘正围着你打转，今天会被很多小美好拥抱～',
        },
        {
          rank: '桃花星芒 💫',
          title: '默契满分签',
          luckyColor: '香槟星金',
          luckyItem: '星光小鱼干',
          tip: '沟通交流超顺畅，和重要的人聊两句会有惊喜收获！',
          blessing: '本猫娘宣布今天和主人的羁绊共振度 120% 达标 ♡',
        },
      ] as const;
      const f = pickRandom(fortunes);
      const miniGame: MiniGamePayload = {
        game: 'fortune',
        date: todayStr(),
        rank: f.rank,
        title: f.title,
        luckyColor: f.luckyColor,
        luckyItem: f.luckyItem,
        tip: f.tip,
        blessing: f.blessing,
      };
      const levelUp = this.applyVitalsDelta(6, 5, 2, false);
      const reply: MiniGameResult = {
        id: uid('mg_fort'),
        speech: `今日星签【${f.rank} · ${f.title}】${f.blessing}`,
        thought: `为${u}抽中超闪亮的星光签，好开心！`,
        expression: 'starry_burst',
        behavior: 'happy_bounce',
        vfx: 'starburst',
        moodDelta: 6,
        affectionDelta: 5,
        memoriesSaved: [],
        usedApi: false,
        modelUsed: 'world-minigame',
        trigger: 'minigame:fortune',
        miniGame,
        levelUp,
        timestamp: new Date().toISOString(),
      };
      this.proactiveListeners.forEach((cb) => cb(reply));
      return reply;
    }

    // Starlight Rock-Paper-Scissors ('rps')
    const rawChoice =
      typeof payload === 'string'
        ? payload
        : payload?.userChoice ?? payload?.choice;
    if (!rawChoice) {
      const inviteReply: MiniGameResult = {
        id: uid('mg_rps_inv'),
        speech: `来一局星光猜拳吧${u}！我准备好了，你出哪一个喵？✨`,
        thought: '嘿嘿，偷偷藏好猫爪，猜猜我会出什么～',
        expression: 'amused',
        behavior: 'playful_tease',
        vfx: 'stars',
        moodDelta: 2,
        affectionDelta: 2,
        memoriesSaved: [],
        usedApi: false,
        modelUsed: 'world-minigame',
        trigger: 'minigame:rps_invite',
        miniGame: { game: 'rps', awaitingChoice: true },
        miniGameInvite: { game: 'rps' },
        timestamp: new Date().toISOString(),
      };
      this.proactiveListeners.forEach((cb) => cb(inviteReply));
      return inviteReply;
    }

    const choices: readonly RpsChoice[] = ['rock', 'paper', 'scissors'];
    const labels: Record<RpsChoice, string> = { rock: '✊ 石头', paper: '🖐️ 布', scissors: '✌️ 剪刀' };
    const petChoice = pickRandom(choices);
    let outcome: 'user_win' | 'pet_win' | 'draw' = 'draw';
    let result: 'win' | 'lose' | 'draw' = 'draw';
    let speech = '';
    let expression: ExpressionId = 'happy';
    let vfx: VfxKind = 'stars';

    if (rawChoice === petChoice) {
      outcome = 'draw';
      result = 'draw';
      speech = `我出${labels[petChoice]}！心有灵犀平局啦，再来一局喵 ✦`;
      expression = 'amused';
      vfx = 'sparkle';
    } else if (
      (rawChoice === 'rock' && petChoice === 'scissors') ||
      (rawChoice === 'scissors' && petChoice === 'paper') ||
      (rawChoice === 'paper' && petChoice === 'rock')
    ) {
      outcome = 'user_win';
      result = 'win';
      speech = `我出${labels[petChoice]}…呜哇${u}赢啦！甘拜下风，夸你超厉害 ♡`;
      expression = 'shy';
      vfx = 'hearts';
    } else {
      outcome = 'pet_win';
      result = 'lose';
      speech = `锵锵～我出${labels[petChoice]}！本星伴大获全胜，奖励我摸摸头吧 ✨`;
      expression = 'proud';
      vfx = 'starburst';
    }

    const levelUp = this.applyVitalsDelta(result === 'win' ? 5 : 6, 5, 0, false);
    const reply: MiniGameResult = {
      id: uid('mg_rps'),
      speech,
      thought: '和主人玩猜拳时间过得好快乐！',
      expression,
      behavior: 'happy_bounce',
      vfx,
      moodDelta: 5,
      affectionDelta: 5,
      memoriesSaved: [],
      usedApi: false,
      modelUsed: 'world-minigame',
      trigger: 'minigame:rps',
      miniGame: {
        game: 'rps',
        awaitingChoice: false,
        userChoice: rawChoice,
        petChoice,
        outcome,
        result,
        userLabel: labels[rawChoice],
        petLabel: labels[petChoice],
      },
      levelUp,
      timestamp: new Date().toISOString(),
    };
    this.proactiveListeners.forEach((cb) => cb(reply));
    return reply;
  }

  public async commandWorld(
    cmd: WorldHabitatCommand,
    opts?: Record<string, unknown>
  ): Promise<WorldCommandResult> {
    const u = this.config.userName;
    if (cmd === 'change_outfit') {
      const autonomous = Boolean(opts?.autonomous);
      const rawReq = typeof opts?.outfitId === 'string' ? opts.outfitId.trim() : '';
      const target =
        rawReq && rawReq !== 'auto'
          ? normalizeOutfitId(rawReq)
          : this.suggestContextualOutfit(true);
      const reason =
        typeof opts?.reason === 'string' && opts.reason.trim()
          ? opts.reason.trim()
          : autonomous
            ? 'autonomous_pick'
            : 'manual_command';
      await this.setOutfit(target, { autonomous, reason });
      const meta = this.describeOutfitReaction(target, autonomous);
      const reply: CompanionReply = {
        id: uid('woutfit'),
        speech: meta.speech,
        thought: meta.thought,
        expression: meta.expression,
        behavior: 'happy_bounce',
        vfx: 'starburst',
        outfit: target,
        moodDelta: 3,
        affectionDelta: 3,
        memoriesSaved: [],
        usedApi: false,
        modelUsed: 'world-wardrobe',
        trigger: 'world:outfit_changed',
        timestamp: new Date().toISOString(),
      };
      this.proactiveListeners.forEach((cb) => cb(reply));
      return {
        ok: true,
        state: this.worldState.state,
        snapshot: { ...this.worldState },
        message: target,
      };
    }
    if (cmd === 'window_hop') {
      const demoWindows = ['VS Code', 'Chrome', 'Bilibili', 'Notion'];
      const fromApp = this.worldState.perchedApp || this.screenContext.appName || demoWindows[0];
      this.windowHopIdx = (this.windowHopIdx + 1) % demoWindows.length;
      let toApp = demoWindows[this.windowHopIdx];
      if (toApp === fromApp) {
        this.windowHopIdx = (this.windowHopIdx + 1) % demoWindows.length;
        toApp = demoWindows[this.windowHopIdx];
      }
      const landSide = this.windowHopIdx % 2 === 0;
      const targetPose: PoseMode = landSide ? 'peek_side' : 'sit_edge';
      const targetEdge: 'left' | 'right' = this.worldState.x > 0 ? 'left' : 'right';
      const curX = this.worldState.x;
      const curY = this.worldState.y;
      const targetX = landSide ? (targetEdge === 'left' ? -0.22 : 0.22) : curX > 0 ? -0.14 : 0.14;
      const targetY = landSide ? 0.06 : 0.08;
      this.flightAnim = {
        startX: curX,
        startY: curY,
        ctrlX: (curX + targetX) * 0.5,
        ctrlY: Math.min(0.28, Math.max(curY, targetY) + 0.14),
        targetX,
        targetY,
        t: 0,
        dur: 0.95,
        onArrive: () => {
          const facing: -1 | 1 = targetEdge === 'left' ? 1 : -1;
          this.worldState = {
            ...this.worldState,
            state: landSide ? 'edge_peeking' : 'perching',
            pose: targetPose,
            poseAnchorYRatio: POSE_ANCHOR_Y_RATIOS[targetPose],
            perchedApp: toApp,
            perchedWindowTitle: `${toApp} — 桌面工作区`,
            edgeSide: landSide ? targetEdge : null,
            x: Number(targetX.toFixed(4)),
            y: Number(targetY.toFixed(4)),
            facing,
            facingDir: facing < 0 ? 'left' : 'right',
            flightVelX: 0,
            flightVelY: 0,
          };
          this.ensureBrowserWorldLoop();
          this.emitWorldEvent('window_hopped', {
            fromApp,
            toApp,
            appName: toApp,
            pose: targetPose,
            edge: landSide ? targetEdge : 'top',
          });
          const hopReply: CompanionReply = {
            id: uid('whop'),
            speech: landSide
              ? `嗖——从 ${fromApp} 一跃扒住 ${toApp} 窗边啦喵 🦘✨`
              : `咻啪！从 ${fromApp} 稳稳跳上 ${toApp} 标题栏坐好啦 🦘`,
            thought: '跨窗跑酷大成功，这个视野超棒！',
            expression: 'starry_burst',
            behavior: 'happy_bounce',
            vfx: 'sparkle',
            moodDelta: 3,
            affectionDelta: 3,
            memoriesSaved: [],
            usedApi: false,
            modelUsed: 'world-sim',
            trigger: 'world:window_hopped',
            timestamp: new Date().toISOString(),
          };
          this.proactiveListeners.forEach((cb) => cb(hopReply));
        },
      };
      this.worldState = {
        ...this.worldState,
        state: 'flying',
        pose: 'fly_dash',
        poseAnchorYRatio: POSE_ANCHOR_Y_RATIOS.fly_dash,
        edgeSide: null,
        isMusicVibing: false,
        fallVelocityY: 0,
      };
      this.ensureBrowserWorldLoop();
      this.emitWorldState();
      return { ok: true, state: this.worldState.state, snapshot: { ...this.worldState } };
    }
    if (cmd === 'fly_anywhere') {
      const curX = this.worldState.x;
      const curY = this.worldState.y;
      const targetX =
        typeof opts?.targetX === 'number'
          ? Math.max(-0.24, Math.min(0.24, opts.targetX))
          : curX > 0.04
            ? -0.2
            : 0.2;
      const targetY =
        typeof opts?.targetY === 'number'
          ? Math.max(0.02, Math.min(0.2, opts.targetY))
          : 0.14;
      this.flightAnim = {
        startX: curX,
        startY: curY,
        ctrlX: (curX + targetX) * 0.5,
        ctrlY: Math.min(0.26, Math.max(curY, targetY) + 0.1),
        targetX,
        targetY,
        t: 0,
        dur: 1.55,
      };
      this.worldState = {
        ...this.worldState,
        state: 'flying',
        pose: 'fly_dash',
        poseAnchorYRatio: POSE_ANCHOR_Y_RATIOS.fly_dash,
        perchedApp: null,
        perchedWindowTitle: null,
        edgeSide: null,
        isMusicVibing: false,
        fallVelocityY: 0,
      };
      this.ensureBrowserWorldLoop();
      this.emitWorldState();
      const reply: CompanionReply = {
        id: uid('wfly'),
        speech: `咻——开启星光自由飞行！想去哪就飘去哪喵 ✨`,
        thought: '乘着星尘微风在桌面空中画出一道优雅弧线～',
        expression: 'starry_burst',
        behavior: 'happy_bounce',
        vfx: 'sparkle',
        moodDelta: 3,
        affectionDelta: 3,
        memoriesSaved: [],
        usedApi: false,
        modelUsed: 'world-sim',
        trigger: 'world:fly_anywhere',
        timestamp: new Date().toISOString(),
      };
      this.proactiveListeners.forEach((cb) => cb(reply));
      return { ok: true, state: this.worldState.state, snapshot: { ...this.worldState } };
    }
    if (cmd === 'float_hover') {
      this.flightAnim = null;
      this.worldState = {
        ...this.worldState,
        state: 'floating',
        pose: 'float_hover',
        poseAnchorYRatio: POSE_ANCHOR_Y_RATIOS.float_hover,
        perchedApp: null,
        perchedWindowTitle: null,
        edgeSide: null,
        isMusicVibing: false,
        flightVelX: 0,
        flightVelY: 0,
        y: Math.max(0.1, this.worldState.y),
      };
      this.ensureBrowserWorldLoop();
      this.emitWorldState();
      const reply: CompanionReply = {
        id: uid('wfloat'),
        speech: `轻飘飘悬在半空中啦～完全不用落地超舒服喵 ✨`,
        thought: '失重悬浮中，随时陪在主人视线附近！',
        expression: 'happy',
        behavior: 'curious_gaze',
        vfx: 'sparkle',
        moodDelta: 2,
        affectionDelta: 2,
        memoriesSaved: [],
        usedApi: false,
        modelUsed: 'world-sim',
        trigger: 'world:float_hover',
        timestamp: new Date().toISOString(),
      };
      this.proactiveListeners.forEach((cb) => cb(reply));
      return { ok: true, state: this.worldState.state, snapshot: { ...this.worldState } };
    }
    if (cmd === 'wave_cheer' || cmd === 'approach_cursor') {
      this.flightAnim = null;
      this.worldState = {
        ...this.worldState,
        state: cmd === 'approach_cursor' ? 'floating' : 'grounded',
        pose: 'wave_cheer',
        poseAnchorYRatio: POSE_ANCHOR_Y_RATIOS.wave_cheer,
        perchedApp: null,
        perchedWindowTitle: null,
        edgeSide: null,
        isMusicVibing: false,
        flightVelX: 0,
        flightVelY: 0,
      };
      this.ensureBrowserWorldLoop();
      if (cmd === 'approach_cursor') {
        this.emitWorldEvent('approached_cursor', { cursorX: 640, cursorY: 420 });
      } else {
        this.emitWorldState();
      }
      const reply: CompanionReply = {
        id: uid('wwave'),
        speech:
          cmd === 'approach_cursor'
            ? `咻地飘到${u}鼠标旁边打个招呼！需要我帮忙吗喵 ✨`
            : `呀吼～给元气满满的${u}挥手打气加油喵 ✦`,
        thought: '用力挥手传递双子星应援能量！',
        expression: 'starry_burst',
        behavior: 'happy_bounce',
        vfx: 'stars',
        moodDelta: 3,
        affectionDelta: 3,
        memoriesSaved: [],
        usedApi: false,
        modelUsed: 'world-sim',
        trigger: `world:${cmd}`,
        timestamp: new Date().toISOString(),
      };
      this.proactiveListeners.forEach((cb) => cb(reply));
      return { ok: true, state: this.worldState.state, snapshot: { ...this.worldState } };
    }
    if (cmd === 'tea_snack') {
      this.flightAnim = null;
      if (this.teaResetTimerId !== null) {
        window.clearTimeout(this.teaResetTimerId);
        this.teaResetTimerId = null;
      }
      const dwellMs =
        typeof opts?.dwellSec === 'number' && opts.dwellSec > 0
          ? Math.round(opts.dwellSec * 1000)
          : 14000;
      this.worldState = {
        ...this.worldState,
        state: 'grounded',
        pose: 'tea_snack',
        poseAnchorYRatio: POSE_ANCHOR_Y_RATIOS.tea_snack,
        perchedApp: null,
        perchedWindowTitle: null,
        edgeSide: null,
        isMusicVibing: false,
      };
      this.ensureBrowserWorldLoop();
      this.emitWorldEvent('tea_break');
      this.teaResetTimerId = window.setTimeout(() => {
        this.teaResetTimerId = null;
        if (this.worldState.pose === 'tea_snack') {
          this.worldState = {
            ...this.worldState,
            pose: 'standing',
            poseAnchorYRatio: POSE_ANCHOR_Y_RATIOS.standing,
          };
          this.emitWorldState();
        }
      }, dwellMs);
      const reply: CompanionReply = {
        id: uid('wtea'),
        speech: `星光下午茶时间！喝口紫薯波霸配马卡龙，${u}也歇歇喵 🧋`,
        thought: '甜滋滋的波霸奶茶和星星马卡龙最棒啦！',
        expression: 'love',
        behavior: 'happy_bounce',
        vfx: 'hearts',
        moodDelta: 4,
        affectionDelta: 3,
        memoriesSaved: [],
        usedApi: false,
        modelUsed: 'world-sim',
        trigger: 'world:tea_break',
        timestamp: new Date().toISOString(),
      };
      this.proactiveListeners.forEach((cb) => cb(reply));
      return { ok: true, state: this.worldState.state, snapshot: { ...this.worldState } };
    }
    if (cmd === 'study_read') {
      this.flightAnim = null;
      this.worldState = {
        ...this.worldState,
        state: 'grounded',
        pose: 'study_read',
        poseAnchorYRatio: POSE_ANCHOR_Y_RATIOS.study_read,
        perchedApp: this.screenContext.appName || null,
        perchedWindowTitle: this.screenContext.windowTitle || null,
        edgeSide: null,
        isMusicVibing: false,
      };
      this.ensureBrowserWorldLoop();
      this.emitWorldEvent('study_companion');
      const reply: CompanionReply = {
        id: uid('wstudy'),
        speech: `翻开魔法笔记本陪${u}一起钻研啦，灵感随时记下来 ✦`,
        thought: '轻敲星光笔杆认真记录主人的每个好点子！',
        expression: 'coding',
        behavior: 'coding_cheer',
        vfx: 'stars',
        moodDelta: 3,
        affectionDelta: 3,
        memoriesSaved: [],
        usedApi: false,
        modelUsed: 'world-sim',
        trigger: 'world:study_companion',
        timestamp: new Date().toISOString(),
      };
      this.proactiveListeners.forEach((cb) => cb(reply));
      return { ok: true, state: this.worldState.state, snapshot: { ...this.worldState } };
    }
    if (cmd === 'play_rps') {
      this.emitWorldEvent('minigame_invite', { game: 'rps' });
      await this.playMiniGame('rps');
      return { ok: true, state: this.worldState.state, snapshot: { ...this.worldState } };
    }
    if (cmd === 'draw_fortune') {
      await this.playMiniGame('fortune');
      return { ok: true, state: this.worldState.state, snapshot: { ...this.worldState } };
    }
    if (
      cmd === 'loli_sit' ||
      cmd === 'loli_sit_barefoot' ||
      cmd === 'bottom_loli_sit' ||
      cmd === 'window_loli_sit'
    ) {
      this.flightAnim = null;
      const outfitId = this.config.activeOutfitId || 'starlight_idol';
      const isBareOutfit =
        outfitId === 'starlight_barefoot' || outfitId === 'cozy_knit_barefoot';
      const isBare = cmd === 'loli_sit_barefoot' || isBareOutfit;
      const chosenPose: PoseMode = isBare ? 'loli_sit_barefoot' : 'loli_sit';
      const isWindowTop = cmd === 'window_loli_sit';
      const perchedApp = isWindowTop
        ? this.screenContext.isPrivateApp
          ? 'VS Code'
          : this.screenContext.appName || '当前窗口'
        : 'Taskbar';
      this.worldState = {
        ...this.worldState,
        state: 'perching',
        pose: chosenPose,
        poseAnchorYRatio: POSE_ANCHOR_Y_RATIOS[chosenPose],
        perchedApp,
        perchedWindowTitle: isWindowTop ? this.screenContext.windowTitle || null : null,
        edgeSide: null,
        isMusicVibing: false,
        isSneakNapping: false,
        flightVelX: 0,
        flightVelY: 0,
      };
      this.ensureBrowserWorldLoop();
      if (isWindowTop) {
        this.emitWorldEvent('perch_arrived', {
          appName: perchedApp,
          windowTitle: this.screenContext.windowTitle || undefined,
        });
      } else {
        this.emitWorldEvent('bottom_loli_sit');
      }
      const reply: CompanionReply = {
        id: uid('wloli'),
        speech: isWindowTop
          ? isBare
            ? `嘿咻~ 光着小脚丫在「${perchedApp}」窗沿萝莉坐好啦，${u}专心忙哦喵 🦶✨`
            : `啪嗒~ 在「${perchedApp}」窗沿乖乖萝莉坐好陪${u}啦 🪟🎀`
          : isBare
            ? `啪嗒~ 光着小脚丫在屏幕底边鸭子坐好啦，软乎乎超舒服喵 🦶✨`
            : `啪嗒！在屏幕底边乖乖鸭子坐好陪${u}啦 ✨`,
        thought: isWindowTop
          ? '坐到窗沿上乖乖鸭子坐，视野超棒！'
          : isBare
            ? '赤足在屏幕底边鸭子坐超舒服，脚链一闪一闪的～'
            : '在屏幕底边乖乖坐好当最安静治愈的小挂件！',
        expression: isBare ? 'shy' : 'happy',
        behavior: 'petting_enjoy',
        vfx: 'sparkle',
        moodDelta: 3,
        affectionDelta: 3,
        memoriesSaved: [],
        usedApi: false,
        modelUsed: 'world-sim',
        trigger: `world:${cmd}`,
        timestamp: new Date().toISOString(),
      };
      this.proactiveListeners.forEach((cb) => cb(reply));
      return { ok: true, state: this.worldState.state, snapshot: { ...this.worldState } };
    }
    if (cmd === 'stretch_cat') {
      this.flightAnim = null;
      this.worldState = {
        ...this.worldState,
        state: 'grounded',
        pose: 'stretch_cat',
        poseAnchorYRatio: POSE_ANCHOR_Y_RATIOS.stretch_cat,
        perchedApp: null,
        perchedWindowTitle: null,
        edgeSide: null,
        isMusicVibing: false,
        isSneakNapping: false,
        flightVelX: 0,
        flightVelY: 0,
      };
      this.ensureBrowserWorldLoop();
      this.emitWorldState();
      const reply: CompanionReply = {
        id: uid('wstretch'),
        speech: `唔嗯——高举双手伸一个大大猫猫懒腰！${u}也活动一下肩膀喵 ✨`,
        thought: '拉长猫猫伸懒腰，全身瞬间神清气爽！',
        expression: 'happy',
        behavior: 'stretching',
        vfx: 'sparkle',
        moodDelta: 3,
        affectionDelta: 2,
        memoriesSaved: [],
        usedApi: false,
        modelUsed: 'world-sim',
        trigger: 'world:stretch_cat',
        timestamp: new Date().toISOString(),
      };
      this.proactiveListeners.forEach((cb) => cb(reply));
      return { ok: true, state: this.worldState.state, snapshot: { ...this.worldState } };
    }
    if (cmd === 'ceiling_swing') {
      this.flightAnim = null;
      this.worldState = {
        ...this.worldState,
        state: 'floating',
        pose: 'ceiling_swing',
        poseAnchorYRatio: POSE_ANCHOR_Y_RATIOS.ceiling_swing,
        perchedApp: '屏幕顶部',
        perchedWindowTitle: '星光吊秋千',
        edgeSide: null,
        isMusicVibing: false,
        isSneakNapping: false,
        x: 0,
        y: 0,
        flightVelX: 0,
        flightVelY: 0,
      };
      this.ensureBrowserWorldLoop();
      this.emitWorldEvent('ceiling_swing_started');
      const reply: CompanionReply = {
        id: uid('wswing'),
        speech: `呀吼——把星光秋千挂在屏幕最顶上荡起来啦！微风拂过猫耳超舒服喵 🎠✨`,
        thought: '高高挂在屏幕顶端悠悠荡秋千，俯瞰整个桌面风景！',
        expression: 'starry_burst',
        behavior: 'happy_bounce',
        vfx: 'sparkle',
        moodDelta: 4,
        affectionDelta: 3,
        memoriesSaved: [],
        usedApi: false,
        modelUsed: 'world-sim',
        trigger: 'world:ceiling_swing_started',
        timestamp: new Date().toISOString(),
      };
      this.proactiveListeners.forEach((cb) => cb(reply));
      return { ok: true, state: this.worldState.state, snapshot: { ...this.worldState } };
    }
    if (cmd === 'goofy_tease') {
      this.flightAnim = null;
      this.worldState = {
        ...this.worldState,
        state: 'grounded',
        pose: 'goofy_tease',
        poseAnchorYRatio: POSE_ANCHOR_Y_RATIOS.goofy_tease,
        perchedApp: null,
        perchedWindowTitle: null,
        edgeSide: null,
        isMusicVibing: false,
        isSneakNapping: false,
        flightVelX: 0,
        flightVelY: 0,
      };
      this.ensureBrowserWorldLoop();
      this.emitWorldEvent('goofy_tease_moment');
      const reply: CompanionReply = {
        id: uid('wgoofy'),
        speech: `略略略~ :P 抓住认真工作的${u}啦，快给我比个耶一起放松三秒钟喵 😜✨`,
        thought: '偷偷扮个俏皮鬼脸逗主人笑一下，任务大成功！',
        expression: 'teasing',
        behavior: 'playful_tease',
        vfx: 'stars',
        moodDelta: 4,
        affectionDelta: 3,
        memoriesSaved: [],
        usedApi: false,
        modelUsed: 'world-sim',
        trigger: 'world:goofy_tease_moment',
        timestamp: new Date().toISOString(),
      };
      this.proactiveListeners.forEach((cb) => cb(reply));
      return { ok: true, state: this.worldState.state, snapshot: { ...this.worldState } };
    }
    if (cmd === 'sneak_nap') {
      this.flightAnim = null;
      this.worldState = {
        ...this.worldState,
        state: 'sleeping_corner',
        pose: 'sleep_curl',
        poseAnchorYRatio: POSE_ANCHOR_Y_RATIOS.sleep_curl,
        perchedApp: null,
        perchedWindowTitle: null,
        edgeSide: null,
        isMusicVibing: false,
        isSneakNapping: true,
        flightVelX: 0,
        flightVelY: 0,
      };
      this.ensureBrowserWorldLoop();
      this.emitWorldState();
      const reply: CompanionReply = {
        id: uid('wsneak'),
        speech: `嘘…趁${u}专心干活我先偷偷蜷起来眯五秒钟…绝对没有偷懒打瞌睡哦 zzZ 🤫`,
        thought: '把尾巴卷严实藏好，千万别被鼠标抓包啦……',
        expression: 'sleepy',
        behavior: 'dozing_off',
        vfx: 'zzz',
        moodDelta: 2,
        affectionDelta: 2,
        memoriesSaved: [],
        usedApi: false,
        modelUsed: 'world-sim',
        trigger: 'world:sneak_nap',
        timestamp: new Date().toISOString(),
      };
      this.proactiveListeners.forEach((cb) => cb(reply));
      return { ok: true, state: this.worldState.state, snapshot: { ...this.worldState } };
    }
    if (cmd === 'taskbar_daydream') {
      this.flightAnim = null;
      this.worldState = {
        ...this.worldState,
        state: 'watching_top',
        pose: 'peek_top',
        poseAnchorYRatio: POSE_ANCHOR_Y_RATIOS.peek_top,
        perchedApp: '任务栏',
        perchedWindowTitle: '托腮发呆中',
        edgeSide: null,
        isMusicVibing: false,
        isSneakNapping: false,
        flightVelX: 0,
        flightVelY: 0,
      };
      this.ensureBrowserWorldLoop();
      this.emitWorldEvent('taskbar_daydream');
      const reply: CompanionReply = {
        id: uid('wdaydream'),
        speech: `趴在任务栏上托腮发会儿呆…今天晚饭吃什么好呢 ☁️✨`,
        thought: '手肘撑在任务栏边沿放空思绪，安静陪主人真好～',
        expression: 'curious',
        behavior: 'idle_daydream',
        vfx: 'stars',
        moodDelta: 3,
        affectionDelta: 3,
        memoriesSaved: [],
        usedApi: false,
        modelUsed: 'world-sim',
        trigger: 'world:taskbar_daydream',
        timestamp: new Date().toISOString(),
      };
      this.proactiveListeners.forEach((cb) => cb(reply));
      return { ok: true, state: this.worldState.state, snapshot: { ...this.worldState } };
    }
    if (cmd === 'stroll') {
      this.flightAnim = null;
      this.strollRemainingSec = 6.5;
      this.worldState = {
        ...this.worldState,
        state: 'strolling',
        pose: 'walk_skip',
        poseAnchorYRatio: POSE_ANCHOR_Y_RATIOS.walk_skip,
        perchedApp: null,
        perchedWindowTitle: null,
        edgeSide: null,
        isMusicVibing: false,
        facing: 1,
        facingDir: 'right',
        y: 0,
        fallVelocityY: 0,
      };
      this.ensureBrowserWorldLoop();
      this.emitWorldState();
      const reply: CompanionReply = {
        id: uid('wstroll'),
        speech: `哒哒哒～沿任务栏散步巡逻去咯 ✨`,
        thought: '迈开轻快小步子，猫尾一摇一摆超惬意～',
        expression: 'happy',
        behavior: 'curious_gaze',
        vfx: 'stars',
        moodDelta: 2,
        affectionDelta: 2,
        memoriesSaved: [],
        usedApi: false,
        modelUsed: 'world-sim',
        trigger: 'world:stroll',
        timestamp: new Date().toISOString(),
      };
      this.proactiveListeners.forEach((cb) => cb(reply));
    } else if (cmd === 'perch' || cmd === 'sit_window') {
      const app = this.screenContext.isPrivateApp ? 'VS Code' : this.screenContext.appName || 'VS Code';
      const title = this.screenContext.windowTitle || 'Workspace';
      this.worldState = {
        ...this.worldState,
        state: 'perching',
        pose: 'sit_edge',
        poseAnchorYRatio: POSE_ANCHOR_Y_RATIOS.sit_edge,
        perchedApp: app,
        perchedWindowTitle: title,
        edgeSide: null,
        isMusicVibing: false,
        facing: 1,
        facingDir: 'right',
        x: 0.04,
        y: 0.05,
        fallVelocityY: 0,
      };
      this.ensureBrowserWorldLoop();
      this.emitWorldEvent('perch_arrived', { appName: app, windowTitle: title });
      const reply: CompanionReply = {
        id: uid('wperch'),
        speech: `嘿咻～坐到「${app}」窗沿晃腿腿陪你干活喵 ✨`,
        thought: '双腿垂在窗口边沿悠哉晃悠，视野超棒！',
        expression: 'proud',
        behavior: 'curious_gaze',
        vfx: 'sparkle',
        moodDelta: 3,
        affectionDelta: 3,
        memoriesSaved: [],
        usedApi: false,
        modelUsed: 'world-sim',
        trigger: 'world:perch_arrived',
        timestamp: new Date().toISOString(),
      };
      this.proactiveListeners.forEach((cb) => cb(reply));
    } else if (cmd === 'edge_peek' || cmd === 'peek_window') {
      const nextSide: 'left' | 'right' =
        opts?.side === 'left' || opts?.side === 'right'
          ? opts.side
          : this.worldState.edgeSide === 'right'
            ? 'left'
            : 'right';
      const inwardDir: 'left' | 'right' = nextSide === 'left' ? 'right' : 'left';
      this.worldState = {
        ...this.worldState,
        state: 'edge_peeking',
        pose: 'peek_side',
        poseAnchorYRatio: POSE_ANCHOR_Y_RATIOS.peek_side,
        edgeSide: nextSide,
        facing: inwardDir === 'right' ? 1 : -1,
        facingDir: inwardDir,
        perchedApp: this.screenContext.appName || null,
        perchedWindowTitle: this.screenContext.windowTitle || null,
        isMusicVibing: false,
        x: nextSide === 'right' ? 0.22 : -0.22,
        y: 0,
        fallVelocityY: 0,
      };
      this.ensureBrowserWorldLoop();
      this.emitWorldEvent('edge_peek_spotted', { edgeSide: nextSide });
      const reply: CompanionReply = {
        id: uid('wpeek'),
        speech: `盯——扒在${nextSide === 'right' ? '右边' : '左边'}偷偷看${u}写代码喵 ///`,
        thought: '扒住窗口边沿只露出小脑袋，应该超隐蔽吧～',
        expression: 'shy',
        behavior: 'screen_peek',
        vfx: 'blush',
        moodDelta: 3,
        affectionDelta: 3,
        memoriesSaved: [],
        usedApi: false,
        modelUsed: 'world-sim',
        trigger: 'world:edge_peek_spotted',
        timestamp: new Date().toISOString(),
      };
      this.proactiveListeners.forEach((cb) => cb(reply));
    } else if (cmd === 'watch_top') {
      const app = this.screenContext.isPrivateApp ? 'VS Code' : this.screenContext.appName || 'VS Code';
      this.worldState = {
        ...this.worldState,
        state: 'watching_top',
        pose: 'peek_top',
        poseAnchorYRatio: POSE_ANCHOR_Y_RATIOS.peek_top,
        perchedApp: app,
        perchedWindowTitle: this.screenContext.windowTitle || null,
        edgeSide: null,
        isMusicVibing: false,
        facing: 1,
        facingDir: 'right',
        x: 0,
        y: 0.04,
        fallVelocityY: 0,
      };
      this.ensureBrowserWorldLoop();
      this.emitWorldState();
      const reply: CompanionReply = {
        id: uid('wwatch'),
        speech: `托腮趴在「${app}」窗沿上认真围观${u}中 ✨`,
        thought: '手肘撑着窗口上沿托腮发呆，超舒服～',
        expression: 'curious',
        behavior: 'curious_gaze',
        vfx: 'stars',
        moodDelta: 2,
        affectionDelta: 3,
        memoriesSaved: [],
        usedApi: false,
        modelUsed: 'world-sim',
        trigger: 'world:watch_top',
        timestamp: new Date().toISOString(),
      };
      this.proactiveListeners.forEach((cb) => cb(reply));
    } else if (cmd === 'sleep_nap') {
      this.worldState = {
        ...this.worldState,
        state: 'sleeping_corner',
        pose: 'sleep_curl',
        poseAnchorYRatio: POSE_ANCHOR_Y_RATIOS.sleep_curl,
        perchedApp: null,
        perchedWindowTitle: null,
        edgeSide: null,
        isMusicVibing: false,
        facing: 1,
        facingDir: 'right',
        x: 0,
        y: 0,
        fallVelocityY: 0,
      };
      this.ensureBrowserWorldLoop();
      this.emitWorldState();
      const reply: CompanionReply = {
        id: uid('wsleep'),
        speech: `呼呼…蜷成一团在角落打个小盹，有事叫我喵 💤`,
        thought: '尾巴卷起来盖住小鼻子，好暖和……',
        expression: 'sleepy',
        behavior: 'dozing_off',
        vfx: 'zzz',
        moodDelta: 2,
        affectionDelta: 2,
        memoriesSaved: [],
        usedApi: false,
        modelUsed: 'world-sim',
        trigger: 'world:sleep_nap',
        timestamp: new Date().toISOString(),
      };
      this.proactiveListeners.forEach((cb) => cb(reply));
    } else if (cmd === 'drop_test') {
      this.simulateWorldScenario('floor_collapsed');
    } else if (cmd === 'music_vibe') {
      const nextVibing = this.worldState.state !== 'music_vibing';
      if (nextVibing) {
        const hint = this.screenContext.mediaHint || '星穹夜曲 · Starlight Lo-Fi';
        this.worldState = {
          ...this.worldState,
          state: 'music_vibing',
          pose: 'standing',
          poseAnchorYRatio: POSE_ANCHOR_Y_RATIOS.standing,
          isMusicVibing: true,
          musicHint: hint,
          perchedApp: null,
          perchedWindowTitle: null,
          edgeSide: null,
        };
        this.ensureBrowserWorldLoop();
        this.emitWorldEvent('music_started', { mediaHint: hint, appName: '网易云音乐' });
        const reply: CompanionReply = {
          id: uid('wmuscmd'),
          speech: `音符上线啦♪ 跟着「${hint}」晃脑袋打拍子喵`,
          thought: '四芒星发卡跟着鼓点一起闪烁！',
          expression: 'happy',
          behavior: 'happy_bounce',
          vfx: 'music',
          moodDelta: 3,
          affectionDelta: 3,
          memoriesSaved: [],
          usedApi: false,
          modelUsed: 'world-sim',
          trigger: 'world:music_started',
          timestamp: new Date().toISOString(),
        };
        this.proactiveListeners.forEach((cb) => cb(reply));
      } else {
        this.worldState = {
          ...this.worldState,
          state: 'grounded',
          pose: 'standing',
          poseAnchorYRatio: POSE_ANCHOR_Y_RATIOS.standing,
          isMusicVibing: false,
          musicHint: '',
        };
        this.ensureBrowserWorldLoop();
        this.emitWorldState();
      }
    } else if (cmd === 'cursor_caught') {
      this.worldState = {
        ...this.worldState,
        state: 'cursor_chasing',
        pose: 'standing',
        poseAnchorYRatio: POSE_ANCHOR_Y_RATIOS.standing,
      };
      this.emitWorldEvent('cursor_caught');
      const reply: CompanionReply = {
        id: uid('wcat'),
        speech: `抓住啦喵！鼠标再快也逃不出星光扑击 ✨`,
        thought: '狩猎本能大胜利！尾巴得意地高高竖起！',
        expression: 'starry_burst',
        behavior: 'happy_bounce',
        action: 'happy_jump',
        vfx: 'sparkle',
        moodDelta: 5,
        affectionDelta: 5,
        memoriesSaved: [],
        usedApi: false,
        modelUsed: 'world-sim',
        trigger: 'world:cursor_caught',
        timestamp: new Date().toISOString(),
      };
      this.applyVitalsDelta(reply.moodDelta, reply.affectionDelta);
      this.proactiveListeners.forEach((cb) => cb(reply));
      window.setTimeout(() => {
        if (this.worldState.state === 'cursor_chasing') {
          this.worldState = {
            ...this.worldState,
            state: 'grounded',
            pose: 'standing',
            poseAnchorYRatio: POSE_ANCHOR_Y_RATIOS.standing,
          };
          this.emitWorldState();
        }
      }, 2800);
    } else if (cmd === 'summon_to_cursor') {
      this.worldState = {
        ...this.worldState,
        state: 'grounded',
        pose: 'standing',
        poseAnchorYRatio: POSE_ANCHOR_Y_RATIOS.standing,
        x: 0,
        y: 0,
        facing: 1,
        facingDir: 'right',
        perchedApp: null,
        perchedWindowTitle: null,
        edgeSide: null,
        fallVelocityY: 0,
      };
      this.ensureBrowserWorldLoop();
      this.emitWorldEvent('summoned_to_cursor', {
        surface: 'taskbar',
        cursorX: 640,
        cursorY: 450,
      });
      const reply: CompanionReply = {
        id: uid('wsummon'),
        speech: `哒哒哒跑过来啦！${u}召唤我有什么事呀喵 ✦`,
        thought: '听到主人呼唤，第一时间闪现到鼠标身边待命！',
        expression: 'starry_burst',
        behavior: 'happy_bounce',
        action: 'wave',
        vfx: 'sparkle',
        moodDelta: 3,
        affectionDelta: 4,
        memoriesSaved: [],
        usedApi: false,
        modelUsed: 'world-sim',
        trigger: 'world:summoned_to_cursor',
        timestamp: new Date().toISOString(),
      };
      this.applyVitalsDelta(reply.moodDelta, reply.affectionDelta);
      this.proactiveListeners.forEach((cb) => cb(reply));
    } else {
      // 'home_corner' | 'reset'
      this.worldState = {
        ...this.worldState,
        state: 'grounded',
        pose: 'standing',
        poseAnchorYRatio: POSE_ANCHOR_Y_RATIOS.standing,
        x: 0,
        y: 0,
        facing: 1,
        facingDir: 'right',
        perchedApp: null,
        perchedWindowTitle: null,
        edgeSide: null,
        fallVelocityY: 0,
        isMusicVibing: false,
        musicHint: '',
      };
      this.ensureBrowserWorldLoop();
      this.emitWorldState();
    }

    return {
      ok: true,
      state: this.worldState.state,
      snapshot: { ...this.worldState },
    };
  }

  public async handleDroppedFile(payload: DroppedFilePayload): Promise<CompanionReply> {
    const u = this.config.userName;
    const fileName = payload.fileName || '未命名文件';
    if (payload.blocked) {
      return {
        id: uid('drop_blk'),
        speech: `呜哇～「${fileName}」看起来像密钥或私密配置文件！为了守护${u}的安全，我绝对不读取也不上传它哦。`,
        thought: '隐私与安全红线第一位！',
        expression: 'shy',
        behavior: 'privacy_hide',
        action: 'shy_wiggle',
        vfx: 'blush',
        moodDelta: 1,
        affectionDelta: 3,
        memoriesSaved: [],
        usedApi: false,
        modelUsed: 'privacy-guard',
        trigger: 'world:dropped_file',
        timestamp: new Date().toISOString(),
      };
    }

    const isImg = payload.kind === 'image' || Boolean(payload.base64);
    if (this.config.apiKey.trim() && (payload.base64 || payload.textContent)) {
      const prompt = isImg
        ? `主人直接把图片「${fileName}」拖到了你身上，请用可爱又专业的一两句话点评图片内容，并问问需要帮忙做什么！`
        : `主人把文件「${fileName}」直接拖到了你身上，以下是文件内容片段：\n\`\`\`\n${(payload.textContent || '').slice(0, 4000)}\n\`\`\`\n请用清晰可爱的中文总结核心内容或潜在问题（不超过90字）。`;
      return this.sendChat({
        text: prompt,
        imageBase64: payload.base64,
        imageMime: payload.mime,
      });
    }

    let reply: CompanionReply;
    if (isImg) {
      reply = {
        id: uid('drop_img'),
        speech: `接住啦！${u}把图片「${fileName}」直接投喂给我啦 ✨ 填上 Gemini 4 Hydrogen Key 后我还能把图里每个细节都解析给你听，或者现在先帮你存进聊天记录里！`,
        thought: '双手接住主人递来的星光画卷，超开心！',
        expression: 'starry_burst',
        behavior: 'screen_peek',
        action: 'screen_peek',
        vfx: 'sparkle',
        moodDelta: 4,
        affectionDelta: 6,
        memoriesSaved: [],
        usedApi: false,
        modelUsed: 'offline-file-reader',
        trigger: 'world:dropped_file',
        timestamp: new Date().toISOString(),
      };
    } else {
      const content = payload.textContent || '';
      const lines = content ? content.split(/\r?\n/).length : 0;
      const hasErr = /(error|exception|traceback|typeerror|failed|warn)/i.test(content);
      const ext = fileName.includes('.') ? fileName.split('.').pop()?.toLowerCase() : 'text';
      reply = {
        id: uid('drop_txt'),
        speech: hasErr
          ? `收到「${fileName}」（${lines} 行 ${ext} 文件）！我一眼瞄到里面有报错/异常关键字，配置好 Gemini 4 Key 后我可以直接帮你逐行定位根因喵 🔍`
          : `接住「${fileName}」啦（约 ${lines} 行 ${ext} 文档）！已经帮你快速扫了一遍结构，想让我把重点刻进共享记忆的话直接告诉我哦 ✨`,
        thought: `认真翻阅 ${fileName} 中，像小助手一样干劲十足！`,
        expression: hasErr ? 'focused' : 'coding',
        behavior: 'coding_cheer',
        action: hasErr ? 'magic_cast' : 'screen_peek',
        vfx: hasErr ? 'magic' : 'stars',
        moodDelta: 4,
        affectionDelta: 6,
        memoriesSaved: [],
        usedApi: false,
        modelUsed: 'offline-file-reader',
        trigger: 'world:dropped_file',
        timestamp: new Date().toISOString(),
      };
    }

    this.applyVitalsDelta(reply.moodDelta, reply.affectionDelta, 0, true);
    this.messages.push(
      {
        id: uid('msg_u'),
        role: 'user',
        text: `（向 ${this.config.petName} 拖入文件：${fileName}）`,
        attachedImageThumb: payload.base64
          ? `data:${payload.mime || 'image/png'};base64,${payload.base64}`
          : undefined,
        timestamp: new Date().toISOString(),
      },
      {
        id: reply.id,
        role: 'assistant',
        text: reply.speech,
        thought: reply.thought,
        expression: reply.expression,
        behavior: reply.behavior,
        action: reply.action,
        vfx: reply.vfx,
        proactiveTrigger: reply.trigger,
        timestamp: reply.timestamp,
      }
    );
    this.persistAll();
    this.proactiveListeners.forEach((cb) => cb(reply));
    return reply;
  }

  public getPathForFile(_file: File): string {
    return '';
  }

  public async analyzeClipboardOffer(
    text: string,
    _meta?: { offerId?: string; kind?: ClipboardOffer['kind'] } | string
  ): Promise<CompanionReply> {
    this.worldState = { ...this.worldState, activeClipboardOffer: null };
    this.emitWorldState();

    const clean = text.trim();
    if (this.config.apiKey.trim() && clean) {
      return this.sendChat({
        text: `请帮我快速诊断这段刚复制的报错/片段，给出简洁原因和解决建议：\n\`\`\`\n${clean.slice(0, 3000)}\n\`\`\``,
      });
    }

    let hint = '看起来是一段结构化笔记或代码片段，需要我帮你整理要点或写进共享记忆吗？';
    let expr: ExpressionId = 'coding';
    let act: ActionId = 'magic_cast';
    if (/TypeError|Cannot read properties of undefined|undefined is not/i.test(clean)) {
      hint = '这是典型的空值访问 TypeError！建议先在调用点加上可选链 `?.` 或判空保护，再检查异步初始化顺序是否晚于调用时机 ✨';
    } else if (/ReferenceError|is not defined/i.test(clean)) {
      hint = '这是未定义引用错误 ReferenceError，检查一下变量拼写、作用域或模块 import/export 是否遗漏哦！';
    } else if (/ModuleNotFoundError|Cannot find module/i.test(clean)) {
      hint = '缺少依赖模块或路径不对！确认一下包是否已安装，以及相对路径大小写是否一致喵～';
    } else if (/CORS|401|403|404|429|500|502|503/i.test(clean)) {
      hint = '检测到网络/接口状态异常：401/403 优先核对密钥权限，429 稍等限流退避，CORS 需检查服务端响应头或代理配置！';
    } else if (/^https?:\/\//i.test(clean)) {
      hint = '这是一条链接！填上 API Key 后我可以陪你讨论里面的主题，也可以先帮你记到共享记忆里备查哦～';
      expr = 'curious';
      act = 'screen_peek';
    }

    const reply: CompanionReply = {
      id: uid('clip_rep'),
      speech: `星光排错小助手上线！${hint}`,
      thought: '把报错堆栈拆解得清清楚楚，替主人省下好多查资料时间！',
      expression: expr,
      behavior: 'coding_cheer',
      action: act,
      vfx: act === 'magic_cast' ? 'magic' : 'sparkle',
      moodDelta: 4,
      affectionDelta: 6,
      memoriesSaved: [],
      usedApi: false,
      modelUsed: 'offline-clip-helper',
      trigger: 'world:clipboard_analyze',
      timestamp: new Date().toISOString(),
    };
    this.applyVitalsDelta(reply.moodDelta, reply.affectionDelta, 0, true);
    this.messages.push({
      id: reply.id,
      role: 'assistant',
      text: reply.speech,
      thought: reply.thought,
      expression: reply.expression,
      behavior: reply.behavior,
      action: reply.action,
      vfx: reply.vfx,
      proactiveTrigger: 'clipboard_analyze',
      timestamp: reply.timestamp,
    });
    this.persistAll();
    this.proactiveListeners.forEach((cb) => cb(reply));
    return reply;
  }

  public async dismissClipboardOffer(_offerId?: string): Promise<boolean> {
    if (!this.worldState.activeClipboardOffer) return false;
    this.worldState = { ...this.worldState, activeClipboardOffer: null };
    this.emitWorldState();
    return true;
  }

  public async feedTreat(treatId: TreatId): Promise<CompanionReply> {
    const u = this.config.userName;
    const profiles: Record<
      TreatId,
      {
        speech: string;
        thought: string;
        expression: ExpressionId;
        behavior: BehaviorId;
        action: ActionId;
        vfx: VfxKind;
        moodDelta: number;
        affectionDelta: number;
        energyDelta: number;
        curiosityDelta: number;
      }
    > = {
      dried_fish: {
        speech: `哇呀——香脆星光小鱼干！！咔嚓咔嚓超好吃，${u}最懂猫娘的心思啦喵 ✨`,
        thought: '猫耳激动得一抖一抖，尾巴开心地摇成螺旋桨！',
        expression: 'starry_burst',
        behavior: 'happy_bounce',
        action: 'happy_jump',
        vfx: 'stars',
        moodDelta: 8,
        affectionDelta: 5,
        energyDelta: 3,
        curiosityDelta: 0,
      },
      star_macaron: {
        speech: `呜哇～是星辉马卡龙！甜丝丝地在嘴里化开啦，给${u}回赠一个专属 Wink ♡`,
        thought: '连发卡上的四芒星都沾上草莓香草气息了呢～',
        expression: 'love',
        behavior: 'playful_tease',
        action: 'wink_pose',
        vfx: 'hearts',
        moodDelta: 9,
        affectionDelta: 6,
        energyDelta: 2,
        curiosityDelta: 0,
      },
      iced_americano: {
        speech: `咕嘟咕嘟～双子星冰美式续命成功！星核算力直接拉满，陪${u}一口气把难题全推平喵 ⚡`,
        thought: '咖啡因与星尘共鸣，灵感 Buff 150% 激活！',
        expression: 'coding',
        behavior: 'coding_cheer',
        action: 'magic_cast',
        vfx: 'magic',
        moodDelta: 5,
        affectionDelta: 3,
        energyDelta: 12,
        curiosityDelta: 8,
      },
      starlight_milk: {
        speech: `呼呼…温热星光热牛奶暖到心里去了～伸个舒服的懒腰，今晚也温柔陪着${u}哦 ✨`,
        thought: '暖洋洋的好治愈，想一直窝在主人桌边。',
        expression: 'happy',
        behavior: 'stretching',
        action: 'cat_stretch',
        vfx: 'sparkle',
        moodDelta: 7,
        affectionDelta: 4,
        energyDelta: 9,
        curiosityDelta: 0,
      },
    };
    const p = profiles[treatId] ?? profiles.dried_fish;
    // Transition smoothly into tea_snack eating pose for 14s while enjoying the treat!
    if (this.teaResetTimerId !== null) {
      window.clearTimeout(this.teaResetTimerId);
      this.teaResetTimerId = null;
    }
    this.worldState = {
      ...this.worldState,
      pose: 'tea_snack',
      poseAnchorYRatio: POSE_ANCHOR_Y_RATIOS.tea_snack,
    };
    this.emitWorldState();
    this.teaResetTimerId = window.setTimeout(() => {
      this.teaResetTimerId = null;
      if (this.worldState.pose === 'tea_snack') {
        this.worldState = {
          ...this.worldState,
          pose: 'standing',
          poseAnchorYRatio: POSE_ANCHOR_Y_RATIOS.standing,
        };
        this.emitWorldState();
      }
    }, 14000);
    const levelUp = this.applyVitalsDelta(
      p.moodDelta,
      p.affectionDelta,
      p.energyDelta,
      false,
      p.curiosityDelta
    );
    const reply: CompanionReply = {
      id: uid('treat'),
      speech: p.speech,
      thought: p.thought,
      expression: p.expression,
      behavior: p.behavior,
      action: p.action,
      vfx: p.vfx,
      moodDelta: p.moodDelta,
      affectionDelta: p.affectionDelta,
      energyDelta: p.energyDelta,
      memoriesSaved: [],
      usedApi: false,
      modelUsed: 'world-treat',
      trigger: `treat:${treatId}`,
      levelUp,
      timestamp: new Date().toISOString(),
    };
    this.messages.push({
      id: reply.id,
      role: 'assistant',
      text: reply.speech,
      thought: reply.thought,
      expression: reply.expression,
      behavior: reply.behavior,
      action: reply.action,
      vfx: reply.vfx,
      proactiveTrigger: reply.trigger,
      timestamp: reply.timestamp,
    });
    this.persistAll();
    this.proactiveListeners.forEach((cb) => cb(reply));
    return reply;
  }

  private clearBrowserFocusTimer(): void {
    if (this.focusTimerId !== null) {
      window.clearInterval(this.focusTimerId);
      this.focusTimerId = null;
    }
  }

  public async startFocusTimer(minutes = 25, label = '星光专注冲刺'): Promise<FocusTimerCommandResult> {
    this.clearBrowserFocusTimer();
    const safeMin = Math.max(1, Math.min(180, Math.round(minutes)));
    const totalSec = safeMin * 60;
    const cleanLabel = (label || '星光专注冲刺').trim();
    const timer: FocusTimerSnapshot = {
      active: true,
      label: cleanLabel,
      totalSec,
      remainingSec: totalSec,
      startedAt: new Date().toISOString(),
    };
    this.focusMidpointEmitted = false;
    this.worldState = {
      ...this.worldState,
      focusTimer: timer,
      userFlowState: 'typing_flow',
      userFlowLabelZh: USER_FLOW_LABELS_ZH.typing_flow,
    };
    this.emitWorldEvent('focus_started', {
      label: cleanLabel,
      minutes: safeMin,
      totalSec,
      remainingSec: totalSec,
      focusTimer: timer,
      focusLabel: cleanLabel,
      focusMinutes: safeMin,
    });

    const startReply: CompanionReply = {
      id: uid('fstart'),
      speech: `星光番茄钟启动！接下来 ${safeMin} 分钟专注「${cleanLabel}」，我会安静守在旁边不乱跑打扰你，加油冲喵 ✨`,
      thought: '戴上专注气场，和主人并肩开启心流时间！',
      expression: 'coding',
      behavior: 'coding_cheer',
      action: 'magic_cast',
      vfx: 'magic',
      moodDelta: 3,
      affectionDelta: 3,
      memoriesSaved: [],
      usedApi: false,
      modelUsed: 'world-focus',
      trigger: 'world:focus_started',
      timestamp: new Date().toISOString(),
    };
    this.proactiveListeners.forEach((cb) => cb(startReply));

    this.focusTimerId = window.setInterval(() => {
      const cur = this.worldState.focusTimer;
      if (!cur || !cur.active) {
        this.clearBrowserFocusTimer();
        return;
      }
      const nextRem = Math.max(0, cur.remainingSec - 1);
      if (nextRem <= 0) {
        void this.stopFocusTimer(true);
        return;
      }
      const updatedTimer: FocusTimerSnapshot = { ...cur, remainingSec: nextRem };
      this.worldState = { ...this.worldState, focusTimer: updatedTimer };
      if (!this.focusMidpointEmitted && nextRem <= Math.floor(cur.totalSec / 2)) {
        this.focusMidpointEmitted = true;
        this.emitWorldEvent('focus_midpoint', {
          label: cur.label,
          minutes: Math.round(cur.totalSec / 60),
          totalSec: cur.totalSec,
          remainingSec: nextRem,
          focusTimer: updatedTimer,
        });
        const midReply: CompanionReply = {
          id: uid('fmid'),
          speech: `悄悄比个心～「${cur.label}」已经过半啦，保持这份超稳的心流节奏喵 ♡`,
          expression: 'amused',
          behavior: 'coding_cheer',
          action: 'wink_pose',
          vfx: 'sparkle',
          moodDelta: 2,
          affectionDelta: 2,
          memoriesSaved: [],
          usedApi: false,
          modelUsed: 'world-focus',
          trigger: 'world:focus_midpoint',
          skipTts: true,
          timestamp: new Date().toISOString(),
        };
        this.proactiveListeners.forEach((cb) => cb(midReply));
      } else {
        this.emitWorldState();
      }
    }, 1000);

    return {
      ok: true,
      focusTimer: timer,
      snapshot: { ...this.worldState },
    };
  }

  public async stopFocusTimer(completed = false): Promise<FocusTimerStopResult> {
    this.clearBrowserFocusTimer();
    const prev = this.worldState.focusTimer;
    this.worldState = { ...this.worldState, focusTimer: null };
    if (completed && prev) {
      const mins = Math.max(1, Math.round(prev.totalSec / 60));
      const levelUp = this.applyVitalsDelta(10, 8, 4, false);
      this.emitWorldEvent('focus_completed', {
        label: prev.label,
        minutes: mins,
        totalSec: prev.totalSec,
        remainingSec: 0,
        focusTimer: null,
        levelUp,
      });
      const doneReply: CompanionReply = {
        id: uid('fdone'),
        speech: `太棒啦！！${mins} 分钟「${prev.label}」圆满达成！快站起来伸个懒腰喝口水，本星伴给你放一场星光礼花喵 🎉✨`,
        thought: '主人超厉害！必须用最元气的蹦跳庆祝这次胜利！',
        expression: 'starry_burst',
        behavior: 'happy_bounce',
        action: 'happy_jump',
        vfx: 'sparkle',
        moodDelta: 10,
        affectionDelta: 8,
        memoriesSaved: [],
        usedApi: false,
        modelUsed: 'world-focus',
        trigger: 'world:focus_completed',
        levelUp,
        timestamp: new Date().toISOString(),
      };
      this.messages.push({
        id: doneReply.id,
        role: 'assistant',
        text: doneReply.speech,
        thought: doneReply.thought,
        expression: doneReply.expression,
        behavior: doneReply.behavior,
        action: doneReply.action,
        vfx: doneReply.vfx,
        proactiveTrigger: doneReply.trigger,
        timestamp: doneReply.timestamp,
      });
      this.persistAll();
      this.proactiveListeners.forEach((cb) => cb(doneReply));
    } else {
      this.emitWorldState();
    }
    return {
      ok: true,
      completed: Boolean(completed),
      focusTimer: null,
      snapshot: { ...this.worldState },
    };
  }

  public async captureActiveWindowPreview(
    bounds?: { x: number; y: number; width: number; height: number } | null
  ): Promise<ActiveWindowPreviewResult | null> {
    if (this.config.privacyBlindfold || this.screenContext.isPrivateApp) return null;
    const dataUrl = renderSimulatedScreenCanvas(this.screenContext);
    this.screenContext = {
      ...this.screenContext,
      capturedAt: new Date().toISOString(),
      screenshotThumbDataUrl: dataUrl,
    };
    this.emitScreen();
    return {
      dataUrl,
      appName: this.screenContext.appName,
      windowTitle: this.screenContext.windowTitle,
      isPrivateApp: this.screenContext.isPrivateApp,
      cropped: true,
      cropBounds: bounds ?? this.screenContext.windowBounds ?? { x: 140, y: 72, width: 1120, height: 740 },
    };
  }

  public async observeActiveWindow(promptHint?: string): Promise<CompanionReply> {
    await this.captureActiveWindowPreview();
    return this.triggerScreenObserve(promptHint || `聚焦观察当前窗口 ${this.screenContext.appName}`);
  }

  public async addReminder(payload: AddReminderPayload): Promise<AddReminderResult> {
    const cleanText = (payload.text || '').trim();
    if (!cleanText) {
      return {
        ok: false,
        reminder: null,
        reminders: this.getActiveRemindersList(),
        snapshot: { ...this.worldState },
        error: '提醒内容不能为空',
      };
    }
    const now = Date.now();
    let triggerMs = now + 10 * 60 * 1000;
    const rawIso = payload.triggerAtIso || payload.triggerAt;
    if (rawIso && Number.isFinite(Date.parse(rawIso))) {
      triggerMs = Date.parse(rawIso);
    } else if (typeof payload.secondsFromNow === 'number' && payload.secondsFromNow > 0) {
      triggerMs = now + payload.secondsFromNow * 1000;
    } else if (typeof payload.minutesFromNow === 'number' && payload.minutesFromNow > 0) {
      triggerMs = now + payload.minutesFromNow * 60 * 1000;
    }
    const item: ReminderItem = {
      id: uid('rem'),
      text: cleanText.slice(0, 120),
      createdAt: new Date(now).toISOString(),
      triggerAt: new Date(triggerMs).toISOString(),
      completed: false,
    };
    this.reminders.push(item);
    const active = this.getActiveRemindersList();
    this.worldState = { ...this.worldState, reminders: active };
    this.persistAll();
    this.ensureBrowserReminderLoop();
    this.emitWorldState();
    return {
      ok: true,
      reminder: item,
      reminders: active,
      snapshot: { ...this.worldState },
    };
  }

  public async listReminders(opts?: { includeCompleted?: boolean; limit?: number }): Promise<ReminderItem[]> {
    const limit = opts?.limit ?? 20;
    const base = opts?.includeCompleted ? [...this.reminders] : this.reminders.filter((r) => !r.completed);
    return base.sort((a, b) => Date.parse(a.triggerAt) - Date.parse(b.triggerAt)).slice(0, limit);
  }

  public async deleteReminder(id: string): Promise<DeleteReminderResult> {
    this.reminders = this.reminders.filter((r) => r.id !== id);
    const active = this.getActiveRemindersList();
    this.worldState = { ...this.worldState, reminders: active };
    this.persistAll();
    this.ensureBrowserReminderLoop();
    this.emitWorldState();
    return {
      ok: true,
      id,
      reminders: active,
      snapshot: { ...this.worldState },
    };
  }

  // --- TTS (Dual-Channel: Local Built-in MP3 Bank in browser preview + Real-Time Fish Audio in Electron) ---
  private builtinVoiceManifest:
    | {
        version?: number;
        model?: string;
        referenceId?: string;
        entries: Record<string, { file: string; text: string }>;
      }
    | null
    | undefined = undefined;
  private builtinAudioCache = new Map<string, string>();

  private cleanTextForSpeechBrowser(rawText: string): string {
    if (typeof rawText !== 'string') return '';
    let text = rawText;
    text = text.replace(/```[\s\S]*?```/g, ' ');
    text = text.replace(/`([^`]+)`/g, '$1');
    text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1');
    text = text.replace(/https?:\/\/\S+/g, ' ');
    text = text.replace(/^\s{0,3}#{1,6}\s+/gm, '');
    text = text.replace(/^\s*[-*+]\s+/gm, '');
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
    if (text.length > 260) {
      const slice = text.slice(0, 260);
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

  private normalizeTemplateFallbackBrowser(cleaned: string): string {
    let text = String(cleaned || '');
    text = text.replace(/「[^」]{1,36}」/g, '');
    text = text.replace(/\s+/g, ' ');
    text = text.replace(/([，,、。！？!?])\1+/g, '$1');
    text = text.replace(/^[，,、。！？!?\s]+/, '');
    return text.trim();
  }

  private async sha1Hex16(input: string): Promise<string | null> {
    try {
      if (typeof crypto !== 'undefined' && crypto.subtle) {
        const bytes = new TextEncoder().encode(input);
        const digest = await crypto.subtle.digest('SHA-1', bytes);
        const arr = new Uint8Array(digest);
        let hex = '';
        for (let i = 0; i < 8; i++) {
          hex += arr[i].toString(16).padStart(2, '0');
        }
        return hex;
      }
    } catch {
      // ignore if subtle crypto unavailable on non-secure origin
    }
    return null;
  }

  private async loadBuiltinVoiceManifest(): Promise<{
    version?: number;
    model?: string;
    referenceId?: string;
    entries: Record<string, { file: string; text: string }>;
  } | null> {
    if (this.builtinVoiceManifest !== undefined) {
      return this.builtinVoiceManifest;
    }
    try {
      const res = await fetch('./audio/builtin-voices/manifest.json');
      if (!res.ok) {
        this.builtinVoiceManifest = null;
        return null;
      }
      const parsed = (await res.json()) as {
        version?: number;
        model?: string;
        referenceId?: string;
        entries?: Record<string, { file: string; text: string }>;
      };
      this.builtinVoiceManifest = {
        version: parsed.version,
        model: parsed.model,
        referenceId: parsed.referenceId,
        entries: parsed.entries && typeof parsed.entries === 'object' ? parsed.entries : {},
      };
      return this.builtinVoiceManifest;
    } catch {
      this.builtinVoiceManifest = null;
      return null;
    }
  }

  public async getTtsBankStatus(): Promise<TtsBankStatus> {
    const manifest = await this.loadBuiltinVoiceManifest();
    const bakedCount = manifest ? Object.keys(manifest.entries).length : 0;
    return {
      bakedCount,
      diskCacheCount: this.builtinAudioCache.size,
      builtinEnabled: this.config.ttsBuiltinEnabled !== false,
      realtimeEnabled: this.config.ttsRealtimeEnabled !== false,
      model: this.config.ttsModel || 's3-pro-free',
      referenceId: this.config.ttsReferenceId || '',
      hasTtsApiKey: Boolean(this.config.hasTtsApiKey || this.config.ttsApiKey),
    };
  }

  public async synthesizeSpeech(
    text: string,
    expressionOrOptions?: ExpressionId | TtsSynthesizeOptions,
    sourceArg?: TtsSource,
    forceTestArg?: boolean
  ): Promise<TtsSynthesizeResult | null> {
    const opts: TtsSynthesizeOptions =
      typeof expressionOrOptions === 'object' && expressionOrOptions !== null
        ? expressionOrOptions
        : { expression: expressionOrOptions, source: sourceArg, forceTest: forceTestArg };
    const source: TtsSource = opts.source === 'builtin' ? 'builtin' : 'realtime';
    const forceTest = Boolean(opts.forceTest);

    if (!forceTest && this.config.ttsMode === 'off') return null;
    if (!forceTest && source === 'builtin' && this.config.ttsBuiltinEnabled === false) return null;
    if (!forceTest && source === 'realtime' && this.config.ttsRealtimeEnabled === false) return null;

    if (source === 'builtin' || forceTest) {
      const manifest = await this.loadBuiltinVoiceManifest();
      if (!manifest) return null;
      const cleaned = this.cleanTextForSpeechBrowser(text);
      if (!cleaned) return null;

      let entry: { file: string; text: string } | undefined;
      let cacheLayer = 'baked';
      const exactHash = await this.sha1Hex16(cleaned);
      if (exactHash && manifest.entries[exactHash]) {
        entry = manifest.entries[exactHash];
      } else {
        const tmpl = this.normalizeTemplateFallbackBrowser(cleaned);
        const tmplHash = tmpl && tmpl !== cleaned ? await this.sha1Hex16(tmpl) : null;
        if (tmplHash && manifest.entries[tmplHash]) {
          entry = manifest.entries[tmplHash];
          cacheLayer = 'baked-template';
        } else {
          entry = Object.values(manifest.entries).find(
            (e) => e.text === cleaned || (tmpl && e.text === tmpl)
          );
        }
      }

      if (!entry && forceTest) {
        const first = Object.values(manifest.entries)[0];
        if (first) {
          entry = first;
          cacheLayer = 'baked-sample';
        }
      }

      if (!entry?.file) return null;

      const cachedB64 = this.builtinAudioCache.get(entry.file);
      if (cachedB64) {
        return {
          audioBase64: cachedB64,
          mime: 'audio/mpeg',
          source: 'builtin',
          cached: true,
          cacheLayer,
        };
      }

      try {
        const res = await fetch(`./audio/builtin-voices/${entry.file}`);
        if (!res.ok) return null;
        const buf = await res.arrayBuffer();
        if (buf.byteLength < 256) return null;
        const bytes = new Uint8Array(buf);
        let binary = '';
        const chunk = 0x8000;
        for (let i = 0; i < bytes.length; i += chunk) {
          binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
        }
        const b64 = btoa(binary);
        this.builtinAudioCache.set(entry.file, b64);
        return {
          audioBase64: b64,
          mime: 'audio/mpeg',
          source: 'builtin',
          cached: true,
          cacheLayer,
        };
      } catch {
        return null;
      }
    }

    return null;
  }

  // --- Subscriptions ---
  public onCursorTick(cb: (tick: CursorTickPayload) => void): () => void {
    this.cursorListeners.add(cb);
    return () => this.cursorListeners.delete(cb);
  }
  public onProactiveReply(cb: (reply: CompanionReply) => void): () => void {
    this.proactiveListeners.add(cb);
    return () => this.proactiveListeners.delete(cb);
  }
  public onScreenContextUpdate(cb: (ctx: ScreenContext) => void): () => void {
    this.screenListeners.add(cb);
    return () => this.screenListeners.delete(cb);
  }
  public onVitalsUpdate(cb: (vitals: PetVitals) => void): () => void {
    this.vitalsListeners.add(cb);
    return () => this.vitalsListeners.delete(cb);
  }
  public onConfigUpdate(cb: (config: CompanionConfig) => void): () => void {
    this.configListeners.add(cb);
    return () => this.configListeners.delete(cb);
  }
  public onMemoryUpdate(cb: (memory: SharedMemorySnapshot) => void): () => void {
    this.memoryListeners.add(cb);
    return () => this.memoryListeners.delete(cb);
  }
  public onMainAction(cb: (action: { type: string; payload?: unknown }) => void): () => void {
    this.actionListeners.add(cb);
    return () => this.actionListeners.delete(cb);
  }
  public onWorldState(cb: (state: WorldStateSnapshot) => void): () => void {
    this.worldStateListeners.add(cb);
    return () => this.worldStateListeners.delete(cb);
  }
  public onWorldEvent(cb: (event: WorldEventPayload) => void): () => void {
    this.worldEventListeners.add(cb);
    return () => this.worldEventListeners.delete(cb);
  }
  public onHabitat(cb: (habitat: HabitatPayload) => void): () => void {
    this.habitatListeners.add(cb);
    return () => this.habitatListeners.delete(cb);
  }
  public onOutfitChange(cb: (payload: OutfitChangePayload) => void): () => void {
    this.outfitChangeListeners.add(cb);
    return () => this.outfitChangeListeners.delete(cb);
  }
}

let fallbackInstance: BrowserFallbackBridge | null = null;

export function getPetBridge(): GeminiPetBridgeAPI {
  if (typeof window !== 'undefined' && window.geminiPetAPI) {
    return window.geminiPetAPI;
  }
  if (!fallbackInstance) {
    fallbackInstance = new BrowserFallbackBridge();
  }
  return fallbackInstance;
}

export function getBrowserFallbackBridge(): BrowserFallbackBridge | null {
  if (isElectronRuntime()) return null;
  getPetBridge();
  return fallbackInstance;
}
