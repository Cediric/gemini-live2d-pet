import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BatteryCharging,
  Bell,
  BookOpen,
  Brain,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Cloud,
  Cpu,
  Eye,
  EyeOff,
  FileCode2,
  Focus,
  FolderOpen,
  Gift,
  Heart,
  ImagePlus,
  KeyRound,
  List,
  Loader2,
  MessageSquare,
  Moon,
  Music,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  Settings,
  Shield,
  Shirt,
  Sparkles,
  Square,
  Star,
  Sun,
  Trash2,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { resolveExpressionPreset } from '../characters/expressions';
import { CHARACTER_PACKS, findCharacterPack } from '../characters/registry';
import {
  computeAffectionTier,
  createInitialWorldState,
  DEFAULT_COMPANION_CONFIG,
  getBrowserFallbackBridge,
  getPetBridge,
  isElectronRuntime,
  TREAT_CATALOG,
} from '../companion/bridge';
import {
  DEFAULT_WARDROBE_MANIFEST,
  loadWardrobeManifest,
  normalizeOutfitId,
  patchWardrobeState,
  readWardrobeState,
  subscribeWardrobeState,
  type WardrobeUserState,
} from '../companion/wardrobe';
import type {
  ActivityCalmness,
  ApiProviderMode,
  ApiUsageSnapshot,
  AppCategory,
  ChatMessage,
  CompanionConfig,
  CompanionReply,
  MemoryCategory,
  PetVitals,
  PoseMode,
  ReminderItem,
  ScreenContext,
  SharedMemorySnapshot,
  ThinkingLevel,
  TreatId,
  TtsBankStatus,
  TtsMode,
  TtsSource,
  WardrobeManifest,
  WorldHabitatCommand,
  WorldHabitatState,
  WorldStateSnapshot,
} from '../companion/types';

export type ConsoleTab = 'chat' | 'memory' | 'vision' | 'settings';

export interface CompanionConsoleProps {
  initialTab?: ConsoleTab;
  activeTabExternal?: ConsoleTab;
  onTabChange?: (tab: ConsoleTab) => void;
  standalone?: boolean;
}

const MEMORY_CATEGORY_META: Record<MemoryCategory, { label: string; color: string }> = {
  profile: { label: '主人画像', color: 'text-indigo-200 bg-indigo-500/20 border-indigo-400/30' },
  preference: { label: '喜好习惯', color: 'text-pink-200 bg-pink-500/20 border-pink-400/30' },
  project: { label: '进行项目', color: 'text-sky-200 bg-sky-500/20 border-sky-400/30' },
  fact: { label: '重要事实', color: 'text-purple-200 bg-purple-500/20 border-purple-400/30' },
  episode: { label: '共同回忆', color: 'text-amber-200 bg-amber-500/20 border-amber-400/30' },
  promise: { label: '约定提醒', color: 'text-emerald-200 bg-emerald-500/20 border-emerald-400/30' },
};

const APP_CATEGORY_LABEL: Record<AppCategory, { label: string; cls: string }> = {
  coding: { label: '编码开发', cls: 'bg-indigo-500/25 text-indigo-200 border-indigo-400/35' },
  browser: { label: '网页浏览', cls: 'bg-sky-500/25 text-sky-200 border-sky-400/35' },
  video: { label: '影音娱乐', cls: 'bg-pink-500/25 text-pink-200 border-pink-400/35' },
  gaming: { label: '游戏时光', cls: 'bg-amber-500/25 text-amber-200 border-amber-400/35' },
  writing: { label: '文档写作', cls: 'bg-purple-500/25 text-purple-200 border-purple-400/35' },
  chat: { label: '社交聊天', cls: 'bg-emerald-500/25 text-emerald-200 border-emerald-400/35' },
  design: { label: '创意设计', cls: 'bg-fuchsia-500/25 text-fuchsia-200 border-fuchsia-400/35' },
  system: { label: '系统工具', cls: 'bg-slate-500/25 text-slate-200 border-slate-400/35' },
  idle: { label: '静息待机', cls: 'bg-slate-600/25 text-slate-300 border-slate-400/25' },
};

const HABITAT_STATUS_META: Record<WorldHabitatState, { label: string; cls: string }> = {
  grounded: { label: '桌面待机', cls: 'bg-indigo-500/20 text-indigo-200 border-indigo-400/35' },
  strolling: { label: '任务栏散步', cls: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/35' },
  flying: { label: '星光飞行', cls: 'bg-sky-500/25 text-sky-100 border-sky-300/45' },
  floating: { label: '星光悬浮', cls: 'bg-purple-500/25 text-purple-100 border-purple-300/45' },
  perching: { label: '坐窗口边', cls: 'bg-sky-500/20 text-sky-200 border-sky-400/35' },
  edge_peeking: { label: '侧扒偷看', cls: 'bg-pink-500/20 text-pink-200 border-pink-400/35' },
  watching_top: { label: '趴窗托腮', cls: 'bg-violet-500/20 text-violet-200 border-violet-400/35' },
  falling: { label: '重力降落', cls: 'bg-amber-500/20 text-amber-200 border-amber-400/35' },
  dodging: { label: '全屏让路', cls: 'bg-slate-500/25 text-slate-200 border-slate-400/35' },
  music_vibing: { label: '听歌摇摆', cls: 'bg-fuchsia-500/20 text-fuchsia-200 border-fuchsia-400/35' },
  sleeping_corner: { label: '蜷缩打盹', cls: 'bg-purple-500/20 text-purple-200 border-purple-400/35' },
  cursor_chasing: { label: '追鼠标玩耍', cls: 'bg-amber-500/25 text-amber-100 border-amber-300/45' },
};

const POSE_LABEL_ZH: Record<PoseMode, string> = {
  standing: '站立',
  float_hover: '星光漂浮',
  sit_edge: '坐窗口顶',
  peek_side: '侧扒偷看',
  peek_top: '趴窗托腮',
  sleep_curl: '蜷缩打盹',
  wave_cheer: '元气招手',
  tea_snack: '喝茶零食',
  study_read: '魔法笔记',
  grab_dangle: '拎起悬空',
  loli_sit: '萝莉坐',
  loli_sit_barefoot: '赤足萝莉坐',
  stretch_cat: '猫猫伸懒腰',
  fly_dash: '星光疾飞',
  walk_skip: '元气小跳走',
  ceiling_swing: '屏幕顶荡秋千',
  goofy_tease: '搞怪卖萌',
};

const TTS_VOICE_OPTIONS = [
  { id: 'zh-CN-XiaoyiNeural', name: '晓伊 · 元气甜美 (推荐)' },
  { id: 'zh-CN-XiaoxiaoNeural', name: '晓晓 · 温柔知性' },
  { id: 'zh-CN-YunxiaNeural', name: '云夏 · 萌系可爱' },
  { id: 'ja-JP-NanamiNeural', name: '七海 · 日语清甜' },
] as const;

const TTS_ENGINE_OPTIONS: readonly {
  id: TtsMode;
  label: string;
  tag: string;
  defaultBaseUrl?: string;
  defaultModel?: string;
}[] = [
  { id: 'off', label: '纯文字气泡', tag: '静音·零占用' },
  {
    id: 'fish-audio',
    label: 'Fish Audio',
    tag: '推荐·双通道拟真',
    defaultBaseUrl: 'https://api.fish.audio',
    defaultModel: 's3-pro-free',
  },
  {
    id: 'genie-tts',
    label: 'Genie-TTS',
    tag: '本地二次元',
    defaultBaseUrl: 'http://127.0.0.1:8000',
  },
  {
    id: 'gpt-sovits',
    label: 'GPT-SoVITS',
    tag: '本地克隆',
    defaultBaseUrl: 'http://127.0.0.1:9880',
  },
  {
    id: 'openai-tts',
    label: 'CosyVoice / OpenAI',
    tag: '兼容接口',
    defaultBaseUrl: 'https://api.siliconflow.cn',
    defaultModel: 'FunAudioLLM/CosyVoice2-0.5B',
  },
  { id: 'edge-tts', label: 'Edge-TTS', tag: '微软神经' },
  { id: 'web-speech', label: '浏览器语音', tag: '系统内置' },
];

const MODEL_PRESETS = [
  { id: 'gemini-4-hydrogen', label: 'gemini-4-hydrogen', badge: '默认推荐' },
  { id: 'gemini-4-neon', label: 'gemini-4-neon', badge: '进阶备选' },
] as const;

function formatClock(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function formatFocusMmSs(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatRemainingShort(iso: string): string {
  const diffSec = Math.round((Date.parse(iso) - Date.now()) / 1000);
  if (!Number.isFinite(diffSec) || diffSec <= 0) return '即将到点';
  if (diffSec < 60) return `${diffSec} 秒后`;
  const mins = Math.round(diffSec / 60);
  if (mins < 60) return `${mins} 分钟后`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs}小时${rem}分后` : `${hrs} 小时后`;
}

export const CompanionConsole: React.FC<CompanionConsoleProps> = ({
  initialTab = 'chat',
  activeTabExternal,
  onTabChange,
  standalone = true,
}) => {
  const bridge = useMemo(() => getPetBridge(), []);
  const isElectron = isElectronRuntime();
  const pack = useMemo(() => findCharacterPack('ai-gemini') ?? CHARACTER_PACKS[0], []);

  const [internalTab, setInternalTab] = useState<ConsoleTab>(initialTab);
  const tab = activeTabExternal ?? internalTab;
  const setTab = useCallback(
    (next: ConsoleTab) => {
      setInternalTab(next);
      onTabChange?.(next);
    },
    [onTabChange]
  );

  // Synced State Bundle
  const [config, setConfig] = useState<CompanionConfig>(DEFAULT_COMPANION_CONFIG);
  const [vitals, setVitals] = useState<PetVitals | null>(null);
  const [screenCtx, setScreenCtx] = useState<ScreenContext | null>(null);
  const [worldState, setWorldState] = useState<WorldStateSnapshot>(() => createInitialWorldState());
  const [wardrobeManifest, setWardrobeManifest] = useState<WardrobeManifest>(DEFAULT_WARDROBE_MANIFEST);
  const [wardrobeState, setWardrobeState] = useState<WardrobeUserState>(() =>
    readWardrobeState(DEFAULT_WARDROBE_MANIFEST)
  );
  const [memory, setMemory] = useState<SharedMemorySnapshot | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [apiConfigured, setApiConfigured] = useState(false);
  const [apiUsage, setApiUsage] = useState<ApiUsageSnapshot>({
    date: '',
    used: 0,
    budget: 30,
    costSaverMode: true,
  });

  // Cloud Shared Memory Sync UI state
  const [cloudWebhookUrlDraft, setCloudWebhookUrlDraft] = useState('');
  const [cloudWebhookSecretDraft, setCloudWebhookSecretDraft] = useState('');
  const [cloudRcloneRemoteDraft, setCloudRcloneRemoteDraft] = useState('');
  const [cloudConfigOpen, setCloudConfigOpen] = useState(false);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [showAppsScript, setShowAppsScript] = useState(false);

  // Chat UI state
  const [chatInput, setChatInput] = useState('');
  const [includeScreen, setIncludeScreen] = useState(false);
  const [attachedImg, setAttachedImg] = useState<{ base64: string; mime: string; preview: string } | null>(null);
  const [sending, setSending] = useState(false);
  const [expandedThoughts, setExpandedThoughts] = useState<Record<string, boolean>>({});
  const [dragOverChat, setDragOverChat] = useState(false);
  const [playingMsgId, setPlayingMsgId] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  // Shared Memory UI state
  const [memorySubView, setMemorySubView] = useState<'list' | 'markdown' | 'diary'>('list');
  const [memSearch, setMemSearch] = useState('');
  const [memCatFilter, setMemCatFilter] = useState<'all' | MemoryCategory>('all');
  const [newMemCat, setNewMemCat] = useState<MemoryCategory>('fact');
  const [newMemImp, setNewMemImp] = useState<number>(4);
  const [newMemContent, setNewMemContent] = useState('');
  const [newMemShared, setNewMemShared] = useState(true);
  const [markdownDraft, setMarkdownDraft] = useState('');
  const [markdownDirty, setMarkdownDirty] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [diaryGenerating, setDiaryGenerating] = useState(false);

  // Vision & Wave 3 Ecology UI state
  const [previewImg, setPreviewImg] = useState<string | null>(null);
  const [capturingPreview, setCapturingPreview] = useState(false);
  const [observingScreen, setObservingScreen] = useState(false);
  const [observingActiveWin, setObservingActiveWin] = useState(false);
  const [focusLabelDraft, setFocusLabelDraft] = useState('专注推进项目');
  const [feedingTreat, setFeedingTreat] = useState<TreatId | null>(null);
  const [reminderTextDraft, setReminderTextDraft] = useState('');
  const [reminderDelayMin, setReminderDelayMin] = useState<number>(15);
  const [addingReminder, setAddingReminder] = useState(false);
  const [newBlacklistKw, setNewBlacklistKw] = useState('');

  // Settings UI state
  const [showApiKey, setShowApiKey] = useState(false);
  const [apiKeyDraft, setApiKeyDraft] = useState('');
  const [baseUrlDraft, setBaseUrlDraft] = useState('');
  const [modelDraft, setModelDraft] = useState('gemini-4-hydrogen');
  const [acpCommandDraft, setAcpCommandDraft] = useState('agy');
  const [acpArgsDraft, setAcpArgsDraft] = useState('acp --stdio');
  const [acpModelDraft, setAcpModelDraft] = useState('');
  const [acpModels, setAcpModels] = useState<{ modelId: string; name: string }[]>([]);
  const [loadingAcpModels, setLoadingAcpModels] = useState(false);
  const [acpModelsLoaded, setAcpModelsLoaded] = useState(false);
  const acpModelsRequest = useRef(0);
  const [userNameDraft, setUserNameDraft] = useState('主人');
  const [petNameDraft, setPetNameDraft] = useState('Gemini娘');
  const [personaDraft, setPersonaDraft] = useState('');
  const [testingApi, setTestingApi] = useState(false);
  const [apiTestResult, setApiTestResult] = useState<{
    ok: boolean;
    latencyMs: number;
    model: string;
    reply?: string;
    error?: string;
  } | null>(null);
  const [testingTts, setTestingTts] = useState<'builtin' | 'realtime' | null>(null);
  const [ttsBankStatus, setTtsBankStatus] = useState<TtsBankStatus | null>(null);
  const [ttsExpanded, setTtsExpanded] = useState(false);
  const [showTtsApiKey, setShowTtsApiKey] = useState(false);
  const [ttsApiKeyDraft, setTtsApiKeyDraft] = useState('');
  const [ttsBaseUrlDraft, setTtsBaseUrlDraft] = useState('https://api.fish.audio');
  const [ttsModelDraft, setTtsModelDraft] = useState('s3-pro-free');
  const [ttsReferenceIdDraft, setTtsReferenceIdDraft] = useState('');
  const [ttsRefAudioPathDraft, setTtsRefAudioPathDraft] = useState('');
  const [ttsPromptTextDraft, setTtsPromptTextDraft] = useState('');
  const [savedToast, setSavedToast] = useState<string | null>(null);

  const loadAcpModels = useCallback(async (acpCommand: string, acpArgs: string, forceRefresh = false) => {
    const request = ++acpModelsRequest.current;
    setLoadingAcpModels(true);
    try {
      const result = await bridge.listAcpModels({ acpCommand, acpArgs, forceRefresh });
      if (request !== acpModelsRequest.current) return;
      setAcpModels(result.ok ? result.models : []);
      setAcpModelsLoaded(result.ok);
    } catch {
      if (request === acpModelsRequest.current) { setAcpModels([]); setAcpModelsLoaded(false); }
    } finally {
      if (request === acpModelsRequest.current) setLoadingAcpModels(false);
    }
  }, [bridge]);

  useEffect(() => {
    if (config.apiProvider === 'acp') {
      void loadAcpModels(config.acpCommand || 'agy', config.acpArgs ?? 'acp --stdio');
    }
    return () => { acpModelsRequest.current += 1; };
  }, [config.apiProvider, config.acpCommand, config.acpArgs, loadAcpModels]);

  const flashToast = useCallback((msg: string) => {
    setSavedToast(msg);
    window.setTimeout(() => {
      setSavedToast((cur) => (cur === msg ? null : cur));
    }, 2600);
  }, []);

  const hydrateConfigDrafts = useCallback((cfg: CompanionConfig) => {
    setApiKeyDraft(cfg.apiKey ?? '');
    setBaseUrlDraft(cfg.baseUrl ?? 'https://generativelanguage.googleapis.com');
    setModelDraft(cfg.model || 'gemini-4-hydrogen');
    setAcpCommandDraft(cfg.acpCommand || 'agy');
    setAcpArgsDraft(cfg.acpArgs ?? 'acp --stdio');
    setAcpModelDraft(cfg.acpModel || '');
    setUserNameDraft(cfg.userName || '主人');
    setPetNameDraft(cfg.petName || 'Gemini娘');
    setPersonaDraft(cfg.customPersonaPrompt || '');
    setIncludeScreen(Boolean(cfg.includeScreenInChatByDefault));
    setApiConfigured(
      cfg.apiProvider === 'acp' ||
      Boolean(cfg.hasApiKey || (cfg.apiKey && cfg.apiKey.trim().length > 0))
    );
    setTtsApiKeyDraft(cfg.ttsApiKey ?? '');
    setTtsBaseUrlDraft(cfg.ttsBaseUrl || 'https://api.fish.audio');
    setTtsModelDraft(cfg.ttsModel || 's3-pro-free');
    setTtsReferenceIdDraft(cfg.ttsReferenceId || '');
    setTtsRefAudioPathDraft(cfg.ttsRefAudioPath ?? '');
    setTtsPromptTextDraft(cfg.ttsPromptText ?? '');
    setCloudWebhookUrlDraft(cfg.cloudMemoryWebhookUrl ?? '');
    setCloudRcloneRemoteDraft(cfg.cloudMemoryRcloneRemote ?? '');
  }, []);

  // Load Wardrobe Manifest & Subscribe to Cross-Window Wardrobe Changes
  useEffect(() => {
    const ac = new AbortController();
    void loadWardrobeManifest('./characters/ai-gemini/wardrobe.json', ac.signal).then((m) => {
      if (ac.signal.aborted) return;
      setWardrobeManifest(m);
      setWardrobeState(readWardrobeState(m));
    });
    const unsub = subscribeWardrobeState((next) => setWardrobeState(next));
    return () => {
      ac.abort();
      unsub();
    };
  }, []);

  // Load initial state bundle & subscribe to live updates
  useEffect(() => {
    let alive = true;
    void bridge
      .getStateBundle()
      .then((bundle) => {
        if (!alive) return;
        const mergedCfg = { ...DEFAULT_COMPANION_CONFIG, ...bundle.config };
        setConfig(mergedCfg);
        hydrateConfigDrafts(mergedCfg);
        const initialOutfit = mergedCfg.activeOutfitId || bundle.worldState?.activeOutfitId;
        if (initialOutfit) {
          const norm = normalizeOutfitId(initialOutfit);
          setWardrobeState(patchWardrobeState({ activeOutfitId: norm }));
        }
        setVitals(bundle.vitals);
        setScreenCtx(bundle.screenContext);
        if (bundle.worldState) {
          setWorldState(bundle.worldState);
        }
        if (bundle.screenContext.screenshotThumbDataUrl) {
          setPreviewImg(bundle.screenContext.screenshotThumbDataUrl);
        }
        setMemory(bundle.memory);
        setMarkdownDraft(bundle.memory.markdown);
        setMessages(bundle.recentMessages);
        setApiConfigured(bundle.apiConfigured);
        if (bundle.apiUsage) {
          setApiUsage(bundle.apiUsage);
        }
      })
      .catch(() => {});

    void bridge.getApiUsage?.()?.then((usage) => {
      if (alive && usage) setApiUsage(usage);
    }).catch(() => {});

    void bridge.getTtsBankStatus?.()?.then((status) => {
      if (alive && status) setTtsBankStatus(status);
    }).catch(() => {});

    void bridge.getWorldState?.()?.then((ws) => {
      if (alive && ws) setWorldState(ws);
    }).catch(() => {});

    const unsubs: Array<() => void> = [
      bridge.onConfigUpdate((next) => {
        const merged = { ...DEFAULT_COMPANION_CONFIG, ...next };
        setConfig(merged);
        setApiConfigured(
          merged.apiProvider === 'acp' ||
          Boolean(merged.hasApiKey || (merged.apiKey && merged.apiKey.trim().length > 0))
        );
        if (merged.activeOutfitId) {
          const norm = normalizeOutfitId(merged.activeOutfitId);
          setWardrobeState((prev) =>
            prev.activeOutfitId === norm ? prev : patchWardrobeState({ activeOutfitId: norm })
          );
        }
      }),
      bridge.onVitalsUpdate((next) => setVitals(next)),
      bridge.onScreenContextUpdate((next) => {
        setScreenCtx(next);
        if (next.screenshotThumbDataUrl) setPreviewImg(next.screenshotThumbDataUrl);
      }),
      bridge.onMemoryUpdate((next) => {
        setMemory(next);
        setMarkdownDraft((prev) => (markdownDirty ? prev : next.markdown));
      }),
      bridge.onProactiveReply((reply: CompanionReply) => {
        // Append proactive/observe replies into chat feed if not already present
        if (reply.trigger?.startsWith('touch:')) return;
        setMessages((prev) => {
          if (prev.some((m) => m.id === reply.id)) return prev;
          return [
            ...prev,
            {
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
              proactiveTrigger: reply.trigger,
              hadScreenContext: reply.trigger === 'screen_observe',
              timestamp: reply.timestamp,
            },
          ];
        });
      }),
      bridge.onMainAction((action) => {
        if (action.type === 'switch-tab' || action.type === 'open-console') {
          const target = (action.payload as { tab?: ConsoleTab } | undefined)?.tab;
          if (target && ['chat', 'memory', 'vision', 'settings'].includes(target)) {
            setTab(target);
          }
        }
      }),
    ];

    if (bridge.onWorldState) {
      unsubs.push(bridge.onWorldState((ws) => setWorldState(ws)));
    }
    if (bridge.onWorldEvent) {
      unsubs.push(
        bridge.onWorldEvent((ev) => {
          if (ev.worldState) setWorldState(ev.worldState);
        })
      );
    }
    if (bridge.onOutfitChange) {
      unsubs.push(
        bridge.onOutfitChange((payload) => {
          const norm = normalizeOutfitId(payload.outfitId);
          const next = patchWardrobeState({ activeOutfitId: norm });
          setWardrobeState(next);
          setConfig((prev) => ({ ...prev, activeOutfitId: norm }));
        })
      );
    }
    if (bridge.onHabitat) {
      unsubs.push(
        bridge.onHabitat((hab) => {
          setWorldState((prev) => ({
            ...prev,
            state: hab.state,
            pose: hab.pose,
            poseAnchorYRatio: hab.poseAnchorYRatio,
            facing: hab.facing === 'left' ? -1 : 1,
            facingDir: hab.facing,
            perchedApp: hab.perchedApp,
            perchedWindowId: hab.perchedWindowId,
            edgeSide: hab.edgeSide,
            x: hab.x,
            y: hab.y,
            walkPhase: hab.walkPhase,
          }));
        })
      );
    }

    return () => {
      alive = false;
      unsubs.forEach((u) => u());
    };
  }, [bridge, hydrateConfigDrafts, markdownDirty, setTab]);

  // Auto-scroll chat feed
  useEffect(() => {
    if (tab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages.length, tab]);

  const patchConfig = useCallback(
    async (patch: Partial<CompanionConfig>, toastMsg?: string) => {
      const updated = await bridge.updateConfig(patch);
      setConfig(updated);
      setApiConfigured(
        updated.apiProvider === 'acp' ||
        Boolean(updated.hasApiKey || (updated.apiKey && updated.apiKey.trim().length > 0))
      );
      if (toastMsg) flashToast(toastMsg);
      void bridge.getApiUsage?.()?.then((u) => {
        if (u) setApiUsage(u);
      }).catch(() => {});
      return updated;
    },
    [bridge, flashToast]
  );

  // --- Chat Helpers ---
  const handleAttachImageFile = (file: File | null | undefined) => {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const comma = dataUrl.indexOf(',');
      if (comma < 0) return;
      setAttachedImg({
        base64: dataUrl.slice(comma + 1),
        mime: file.type || 'image/png',
        preview: dataUrl,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleSendMessage = async (overrideText?: string, forceIncludeScreen?: boolean) => {
    const text = (overrideText ?? chatInput).trim();
    if ((!text && !attachedImg) || sending) return;

    const useScreen = forceIncludeScreen ?? includeScreen;
    const imgPayload = overrideText ? null : attachedImg;

    if (!overrideText) {
      setChatInput('');
      setAttachedImg(null);
    }

    const optimisticUser: ChatMessage = {
      id: `local_u_${Date.now()}`,
      role: 'user',
      text: text || '（发送了一张图片）',
      timestamp: new Date().toISOString(),
      hadScreenContext: useScreen && !config.privacyBlindfold,
      attachedImageThumb: imgPayload?.preview,
    };
    setMessages((prev) => [...prev, optimisticUser]);
    setSending(true);

    try {
      const reply = await bridge.sendChat({
        text,
        includeScreen: useScreen,
        imageBase64: imgPayload?.base64,
        imageMime: imgPayload?.mime,
      });
      setMessages((prev) => {
        if (prev.some((m) => m.id === reply.id)) return prev;
        return [
          ...prev,
          {
            id: reply.id,
            role: 'assistant',
            text: reply.speech,
            thought: reply.thought,
            expression: reply.expression,
            behavior: reply.behavior,
            vfx: reply.vfx,
            memoriesSaved: reply.memoriesSaved,
            reminderCreated: reply.reminderCreated,
            hadScreenContext: useScreen && !config.privacyBlindfold,
            timestamp: reply.timestamp,
          },
        ];
      });
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          role: 'system',
          text: `发送失败：${err instanceof Error ? err.message : String(err)}`,
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setSending(false);
      void bridge.getApiUsage?.()?.then((u) => {
        if (u) setApiUsage(u);
      }).catch(() => {});
    }
  };

  const playVoiceSample = async (
    text: string,
    msgId?: string,
    source: TtsSource = 'realtime',
    forceTest = false
  ) => {
    if (!forceTest && config.ttsMode === 'off') return;
    if (msgId) setPlayingMsgId(msgId);
    const channelVol =
      source === 'builtin'
        ? (config.ttsBuiltinVolume ?? 0.85)
        : (config.ttsRealtimeVolume ?? 0.95);
    const rawVol = (config.ttsVolume ?? 0.85) * channelVol;
    const effVol = forceTest && rawVol <= 0.02 ? 0.7 : Math.max(0, Math.min(1, rawVol));
    try {
      if (config.ttsMode !== 'web-speech' || source === 'builtin') {
        const res = await bridge.synthesizeSpeech(text, { source, forceTest });
        if (res?.audioBase64) {
          const audio = previewAudioRef.current ?? new Audio();
          previewAudioRef.current = audio;
          audio.src = `data:${res.mime || 'audio/mpeg'};base64,${res.audioBase64}`;
          audio.volume = effVol;
          audio.onended = () => setPlayingMsgId(null);
          audio.onerror = () => setPlayingMsgId(null);
          await audio.play();
          void bridge.getTtsBankStatus?.()?.then((s) => {
            if (s) setTtsBankStatus(s);
          }).catch(() => {});
          return;
        }
        flashToast(
          source === 'builtin'
            ? '未找到对应本地内置语音，请检查语音包或密钥'
            : '当前实时语音引擎未返回音频，请检查 Fish Audio 密钥'
        );
        setPlayingMsgId(null);
        return;
      }
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'zh-CN';
        u.rate = config.ttsRate;
        u.volume = effVol;
        u.onend = () => setPlayingMsgId(null);
        u.onerror = () => setPlayingMsgId(null);
        window.speechSynthesis.speak(u);
        return;
      }
    } catch {
      // ignore
    }
    setPlayingMsgId(null);
  };

  const handleQuickChip = async (chip: 'screen' | 'praise' | 'diary' | 'focus' | 'memory') => {
    if (chip === 'screen') {
      setObservingScreen(true);
      try {
        await bridge.triggerScreenObserve();
      } finally {
        setObservingScreen(false);
      }
    } else if (chip === 'praise') {
      await handleSendMessage('夸夸我嘛，给我加点星光元气！', false);
    } else if (chip === 'diary') {
      setDiaryGenerating(true);
      try {
        const diary = await bridge.generateDailyDiary();
        setMessages((prev) => [
          ...prev,
          {
            id: `diary_msg_${Date.now()}`,
            role: 'assistant',
            text: `今天的星光日记写好啦 ✨：「${diary.summary}」——可以在「共享记忆 → 星光日记」里查看完整记录哦！`,
            expression: 'proud',
            timestamp: new Date().toISOString(),
          },
        ]);
      } finally {
        setDiaryGenerating(false);
      }
    } else if (chip === 'focus') {
      await handleSendMessage('陪我进入专注模式吧，一起加油！', false);
    } else if (chip === 'memory') {
      await handleSendMessage('你现在记得关于我的什么呀？', false);
    }
  };

  // --- Shared Memory Helpers ---
  const handleAddMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    const content = newMemContent.trim();
    if (!content) return;
    await bridge.addMemory({
      category: newMemCat,
      content,
      importance: newMemImp,
      shared: newMemShared,
    });
    setNewMemContent('');
    flashToast('已写入 Gemini娘 的星光记忆');
  };

  const handleSaveMarkdown = async () => {
    const snap = await bridge.saveSharedMemoryMarkdown(markdownDraft);
    setMemory(snap);
    setMarkdownDirty(false);
    flashToast('已保存 shared_memory.md');
  };

  const handleSyncMemory = async (direction: 'both' | 'pull' | 'push' = 'both') => {
    setCloudSyncing(true);
    try {
      if (bridge.syncCloudMemoryNow) {
        const res = await bridge.syncCloudMemoryNow({ direction });
        if (res.snapshot) setMemory(res.snapshot);
        setSyncNotice(res.message || (res.ok ? '云盘共享记忆同步完成 ✦' : '同步失败'));
      } else {
        const res = await bridge.syncSharedMemoryNow();
        setMemory(res.snapshot);
        setSyncNotice(res.message);
      }
      window.setTimeout(() => setSyncNotice(null), 4500);
    } finally {
      setCloudSyncing(false);
    }
  };

  const handlePickSyncFile = async () => {
    if (bridge.pickExternalMemoryFile) {
      const res = await bridge.pickExternalMemoryFile();
      if (typeof res === 'string') {
        await patchConfig({ sharedMemorySyncPath: res, externalSharedMemoryPath: res }, '已更新外部同步路径');
      } else if (res && !res.canceled) {
        if (res.snapshot) setMemory(res.snapshot);
        if (res.path) {
          setConfig((prev) => ({
            ...prev,
            sharedMemorySyncPath: res.path || prev.sharedMemorySyncPath,
            externalSharedMemoryPath: res.path || prev.externalSharedMemoryPath,
          }));
        }
        setSyncNotice(res.message || (res.path ? `已绑定共享记忆文件：${res.path}` : '外部路径已更新'));
        window.setTimeout(() => setSyncNotice(null), 4500);
      }
      return;
    }
    const picked = await bridge.pickExternalSyncFile();
    if (picked !== null) {
      await patchConfig({ sharedMemorySyncPath: picked, externalSharedMemoryPath: picked }, '已更新外部同步路径');
    }
  };

  const handleSaveCloudSyncConfig = async () => {
    const patch: Partial<CompanionConfig> = {
      cloudMemoryWebhookUrl: cloudWebhookUrlDraft.trim(),
      cloudMemoryRcloneRemote: cloudRcloneRemoteDraft.trim(),
    };
    if (cloudWebhookSecretDraft.trim()) {
      patch.cloudMemoryWebhookSecret = cloudWebhookSecretDraft.trim();
    }
    await patchConfig(patch, '☁️ 云盘同步配置已保存');
    setCloudWebhookSecretDraft('');
    await handleSyncMemory('both');
  };

  const handleCopyAppsScript = async () => {
    const tpl = memory?.cloudSyncStatus?.appsScriptTemplate || '';
    if (!tpl) return;
    try {
      await navigator.clipboard.writeText(tpl);
      flashToast('已复制 Google Apps Script 同步脚本模板 📋');
    } catch {
      flashToast('请展开脚本框手动复制模板');
    }
  };

  const handleGenerateDiary = async () => {
    setDiaryGenerating(true);
    try {
      await bridge.generateDailyDiary();
      flashToast('今日星光日记已生成 ✨');
    } finally {
      setDiaryGenerating(false);
    }
  };

  // --- Vision Helpers ---
  const handleCapturePreview = async () => {
    setCapturingPreview(true);
    try {
      const res = await bridge.captureScreenPreview();
      if (res?.dataUrl) setPreviewImg(res.dataUrl);
    } finally {
      setCapturingPreview(false);
    }
  };

  const handleObserveFromVisionTab = async () => {
    setObservingScreen(true);
    try {
      await bridge.triggerScreenObserve();
      flashToast('Gemini娘 已观察当前屏幕');
    } finally {
      setObservingScreen(false);
    }
  };

  const handleObserveActiveWindowFromTab = async () => {
    setObservingActiveWin(true);
    try {
      const cap = await bridge.captureActiveWindowPreview?.();
      if (cap?.dataUrl) setPreviewImg(cap.dataUrl);
      if (bridge.observeActiveWindow) {
        await bridge.observeActiveWindow();
      } else {
        await bridge.triggerScreenObserve();
      }
      flashToast('已聚焦当前活动窗口并完成观察');
    } finally {
      setObservingActiveWin(false);
    }
  };

  const handleConsoleFeedTreat = async (treatId: TreatId, name: string) => {
    if (feedingTreat) return;
    setFeedingTreat(treatId);
    try {
      await bridge.feedTreat?.(treatId);
      flashToast(`已投喂：${name} ✨`);
    } finally {
      setFeedingTreat(null);
    }
  };

  const handleConsoleStartFocus = async (minutes: number) => {
    const label = focusLabelDraft.trim() || `${minutes}分钟番茄专注`;
    try {
      const res = await bridge.startFocusTimer?.(minutes, label);
      if (res?.snapshot) setWorldState(res.snapshot);
      flashToast(`已开启 ${minutes} 分钟星光番茄钟 ⏱️`);
    } catch {
      // ignore
    }
  };

  const handleConsoleStopFocus = async (completed = false) => {
    try {
      const res = await bridge.stopFocusTimer?.(completed);
      if (res?.snapshot) setWorldState(res.snapshot);
      flashToast(completed ? '🎉 番茄专注达成！已记入星光记忆' : '已停止本次番茄钟');
    } catch {
      // ignore
    }
  };

  const handleCreateReminder = async (
    e?: React.FormEvent,
    opts?: { secondsFromNow?: number; defaultText?: string }
  ) => {
    e?.preventDefault();
    const text = (reminderTextDraft.trim() || opts?.defaultText || '').trim();
    if (!text || addingReminder) return;
    setAddingReminder(true);
    try {
      const res = await bridge.addReminder?.(
        opts?.secondsFromNow
          ? { text, secondsFromNow: opts.secondsFromNow }
          : { text, minutesFromNow: reminderDelayMin }
      );
      if (res?.snapshot) {
        setWorldState(res.snapshot);
      } else if (res?.reminders) {
        setWorldState((prev) => ({ ...prev, reminders: res.reminders }));
      }
      if (res?.ok) {
        setReminderTextDraft('');
        flashToast(
          opts?.secondsFromNow
            ? `已设 ${opts.secondsFromNow} 秒测试提醒 ⏰`
            : `已设 ${reminderDelayMin} 分钟后提醒：${text.slice(0, 12)}`
        );
      }
    } finally {
      setAddingReminder(false);
    }
  };

  const handleDeleteReminder = async (id: string) => {
    try {
      const res = await bridge.deleteReminder?.(id);
      if (res?.snapshot) {
        setWorldState(res.snapshot);
      } else if (res?.reminders) {
        setWorldState((prev) => ({ ...prev, reminders: res.reminders }));
      }
      flashToast('已取消该定时提醒');
    } catch {
      // ignore
    }
  };

  const handleAddBlacklist = async (e: React.FormEvent) => {
    e.preventDefault();
    const kw = newBlacklistKw.trim();
    if (!kw) return;
    if (config.privacyBlacklist.includes(kw)) {
      setNewBlacklistKw('');
      return;
    }
    await patchConfig({ privacyBlacklist: [...config.privacyBlacklist, kw] }, `已屏蔽「${kw}」`);
    setNewBlacklistKw('');
  };

  const handleRemoveBlacklist = async (kw: string) => {
    await patchConfig({
      privacyBlacklist: config.privacyBlacklist.filter((item) => item !== kw),
    });
  };

  // --- Desktop World Habitat Helpers ---
  const handleCommandWorld = async (cmd: WorldHabitatCommand, label: string) => {
    try {
      const res = await bridge.commandWorld?.(cmd);
      if (res && 'snapshot' in res && res.snapshot) {
        setWorldState(res.snapshot);
      } else if (res && 'state' in res && 'circadianPhase' in res) {
        setWorldState(res as WorldStateSnapshot);
      }
      flashToast(label);
    } catch {
      // ignore
    }
  };

  const effectiveOutfitId = useMemo(
    () =>
      normalizeOutfitId(
        wardrobeState.activeOutfitId || config.activeOutfitId || worldState.activeOutfitId,
        wardrobeManifest
      ),
    [wardrobeState.activeOutfitId, config.activeOutfitId, worldState.activeOutfitId, wardrobeManifest]
  );

  const handleSelectConsoleOutfit = async (outfitId: string) => {
    const norm = normalizeOutfitId(outfitId, wardrobeManifest);
    const meta = wardrobeManifest.outfits.find((o) => o.id === norm);
    const next = patchWardrobeState({
      activeOutfitId: norm,
      accessories: meta?.recommendedAccessories
        ? { ...wardrobeState.accessories, ...meta.recommendedAccessories }
        : wardrobeState.accessories,
    });
    setWardrobeState(next);
    try {
      if (bridge.commandWorld) {
        await bridge.commandWorld('change_outfit', {
          outfitId: norm,
          autonomous: false,
          reason: 'console_manual',
        });
      } else if (bridge.setOutfit) {
        await bridge.setOutfit(norm, { autonomous: false, reason: 'console_manual' });
      } else {
        await bridge.updateConfig({ activeOutfitId: norm });
      }
    } catch {
      // ignore
    }
    flashToast(`已换装：${meta?.nameZh ?? norm}`);
  };

  const handleAutonomousOutfitPick = async () => {
    try {
      const res = await bridge.commandWorld?.('change_outfit', {
        outfitId: 'auto',
        autonomous: true,
        reason: 'console_surprise_pick',
      });
      if (res && 'snapshot' in res && res.snapshot) {
        setWorldState(res.snapshot);
        if (res.snapshot.activeOutfitId) {
          const norm = normalizeOutfitId(res.snapshot.activeOutfitId, wardrobeManifest);
          setWardrobeState(patchWardrobeState({ activeOutfitId: norm }));
        }
      }
      flashToast(`✨ ${config.petName} 自己挑选了一套新衣服！`);
    } catch {
      // ignore
    }
  };

  const handleToggleConsoleAccessory = (partId: string, label: string) => {
    const nextVal = !wardrobeState.accessories[partId];
    const next = patchWardrobeState({
      accessories: {
        ...wardrobeState.accessories,
        [partId]: nextVal,
      },
    });
    setWardrobeState(next);
    flashToast(`${nextVal ? '已佩戴' : '已摘下'}：${label}`);
  };

  // --- Settings Helpers ---
  const handleSaveModelSettings = async () => {
    await patchConfig(
      {
        apiKey: apiKeyDraft.trim(),
        baseUrl: baseUrlDraft.trim() || 'https://generativelanguage.googleapis.com',
        model: modelDraft.trim() || 'gemini-4-hydrogen',
        acpCommand: acpCommandDraft.trim() || 'agy',
        acpArgs: acpArgsDraft.trim(),
        acpModel: acpModelDraft.trim(),
      },
      '模型连接配置已保存'
    );
  };

  const handleTestApi = async () => {
    setTestingApi(true);
    setApiTestResult(null);
    try {
      const override: Partial<CompanionConfig> = {
        apiKey: apiKeyDraft.trim(),
        baseUrl: baseUrlDraft.trim() || 'https://generativelanguage.googleapis.com',
        model: modelDraft.trim() || 'gemini-4-hydrogen',
        acpCommand: acpCommandDraft.trim() || 'agy',
        acpArgs: acpArgsDraft.trim(),
        acpModel: acpModelDraft.trim(),
        apiProvider: config.apiProvider,
        thinkingLevel: config.thinkingLevel,
      };
      // Persist latest edits before testing
      await bridge.updateConfig(override);
      const res = await bridge.testApiConnection(override);
      setApiTestResult(res);
    } catch (err) {
      setApiTestResult({
        ok: false,
        latencyMs: 0,
        model: modelDraft || 'gemini-4-hydrogen',
        error: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setTestingApi(false);
    }
  };

  const handleSavePersona = async () => {
    await patchConfig(
      {
        userName: userNameDraft.trim() || '主人',
        petName: petNameDraft.trim() || 'Gemini娘',
        customPersonaPrompt: personaDraft.trim(),
      },
      '人设称呼已保存'
    );
  };

  const handleSelectTtsMode = async (nextMode: TtsMode) => {
    const meta = TTS_ENGINE_OPTIONS.find((item) => item.id === nextMode);
    const patch: Partial<CompanionConfig> = { ttsMode: nextMode };
    if (meta?.defaultBaseUrl) {
      const knownDefaults = TTS_ENGINE_OPTIONS.map((o) => o.defaultBaseUrl).filter(Boolean);
      if (!ttsBaseUrlDraft.trim() || knownDefaults.includes(ttsBaseUrlDraft.trim())) {
        setTtsBaseUrlDraft(meta.defaultBaseUrl);
        patch.ttsBaseUrl = meta.defaultBaseUrl;
      }
    }
    if (meta?.defaultModel) {
      const knownModels = ['s3-pro', ...TTS_ENGINE_OPTIONS.map((o) => o.defaultModel).filter(Boolean)];
      if (!ttsModelDraft.trim() || knownModels.includes(ttsModelDraft.trim())) {
        setTtsModelDraft(meta.defaultModel);
        patch.ttsModel = meta.defaultModel;
      }
    }
    if (nextMode !== 'off') {
      setTtsExpanded(true);
    }
    await patchConfig(
      patch,
      nextMode === 'off' ? '已切换为纯文字气泡 + 实时口型' : `已切换语音引擎：${meta?.label ?? nextMode}`
    );
  };

  const handleSaveTtsSettings = async () => {
    await patchConfig(
      {
        ttsApiKey: ttsApiKeyDraft.trim(),
        ttsBaseUrl: ttsBaseUrlDraft.trim(),
        ttsModel: ttsModelDraft.trim(),
        ttsReferenceId: ttsReferenceIdDraft.trim(),
        ttsRefAudioPath: ttsRefAudioPathDraft.trim(),
        ttsPromptText: ttsPromptTextDraft.trim(),
      },
      '语音引擎配置已保存'
    );
  };

  const filteredMemories = useMemo(() => {
    const entries = memory?.entries ?? [];
    const q = memSearch.trim().toLowerCase();
    return entries.filter((e) => {
      if (memCatFilter !== 'all' && e.category !== memCatFilter) return false;
      if (!q) return true;
      return e.content.toLowerCase().includes(q) || e.category.toLowerCase().includes(q);
    });
  }, [memory?.entries, memSearch, memCatFilter]);

  const affectionTier = computeAffectionTier(vitals?.affection ?? 120);

  return (
    <div className="w-full h-full flex flex-col bg-[#0d1020] text-indigo-50 overflow-hidden relative">
      {/* Subtle Ambient Top Cosmic Glow */}
      <div className="pointer-events-none absolute -top-24 left-1/4 w-72 h-48 rounded-full bg-indigo-500/12 blur-3xl" />
      <div className="pointer-events-none absolute -top-20 right-1/4 w-64 h-44 rounded-full bg-purple-500/10 blur-3xl" />

      {/* Custom Header Bar (Electron draggable when standalone) */}
      <header
        className={`relative z-10 flex items-center justify-between px-4 py-2.5 border-b border-indigo-200/15 bg-[#0f1328]/90 backdrop-blur-md shrink-0 ${
          standalone && isElectron ? 'app-drag' : ''
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="relative w-8 h-8 rounded-full p-[1.5px] bg-gradient-to-tr from-indigo-400 via-purple-400 to-pink-400 shrink-0 shadow-[0_0_14px_rgba(139,149,246,0.45)]">
            <img
              src="./characters/ai-gemini/avatar.png"
              alt="Gemini娘"
              className="w-full h-full rounded-full object-cover bg-[#0d1020]"
            />
            <span
              className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[#0d1020] ${
                apiConfigured ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="text-sm font-semibold tracking-tight gemini-gradient-text truncate">
                {config.petName || 'Gemini娘'} 伴侣控制台
              </h1>
              <span className="px-1.5 py-0.5 rounded-full text-[9.5px] font-medium bg-indigo-500/20 text-indigo-200 border border-indigo-300/25 shrink-0">
                Lv.{affectionTier.level} {affectionTier.title}
              </span>
            </div>
            <div className="flex items-center gap-2 text-[10px] text-indigo-300/75 mt-0.5">
              <span className="inline-flex items-center gap-1 font-mono-num whitespace-nowrap">
                <Cpu className="w-2.5 h-2.5 text-purple-300 shrink-0" />
                {apiConfigured ? `${config.model} · 在线` : '离线体验模式'}
              </span>
              {config.sharedMemoryEnabled && (
                <span className="inline-flex items-center gap-1 text-emerald-300/90 whitespace-nowrap">
                  <Brain className="w-2.5 h-2.5 shrink-0" />
                  共享记忆 ON
                </span>
              )}
              {config.privacyBlindfold && (
                <span className="inline-flex items-center gap-1 text-pink-300 whitespace-nowrap">
                  <EyeOff className="w-2.5 h-2.5 shrink-0" />
                  遮眼中
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 app-no-drag shrink-0">
          {standalone && isElectron && (
            <button
              type="button"
              onClick={() => bridge.closeConsole()}
              title="关闭控制台窗口"
              className="w-7 h-7 rounded-lg flex items-center justify-center text-indigo-300 hover:text-white hover:bg-rose-500/25 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* Non-intrusive Floating Toast Pill (never squeezes header title or status badges) */}
      {savedToast && (
        <div className="pointer-events-none absolute top-[54px] left-1/2 -translate-x-1/2 z-30 max-w-[90%]">
          <span className="inline-block max-w-full truncate px-3 py-1 rounded-full text-[10.5px] font-medium bg-[#0e172a]/95 text-emerald-200 border border-emerald-400/45 shadow-lg shadow-black/45 backdrop-blur-md animate-popover-in">
            {savedToast}
          </span>
        </div>
      )}

      {/* 4-Tab Navigation Strip */}
      <nav className="relative z-10 grid grid-cols-4 gap-1 px-3 py-2 border-b border-indigo-200/12 bg-[#0b0e1e]/80 shrink-0">
        {(
          [
            { id: 'chat', label: '对话', icon: MessageSquare },
            { id: 'memory', label: '共享记忆', icon: Brain },
            { id: 'vision', label: '屏幕与生态', icon: Eye },
            { id: 'settings', label: '模型与设置', icon: Settings },
          ] as const
        ).map(({ id, label, icon: Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-medium transition border cursor-pointer ${
                active
                  ? 'bg-gradient-to-r from-indigo-500/28 via-purple-500/26 to-pink-500/20 border-indigo-300/40 text-white shadow-[0_0_16px_rgba(139,149,246,0.2)]'
                  : 'border-transparent text-indigo-300/75 hover:text-indigo-100 hover:bg-indigo-400/10'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Main Tab Body */}
      <main className="relative z-10 flex-1 min-h-0 flex flex-col overflow-hidden">
        {/* ================= TAB 1: CHAT ================= */}
        {tab === 'chat' && (
          <div
            className={`flex-1 min-h-0 flex flex-col relative ${
              dragOverChat ? 'ring-2 ring-inset ring-purple-400/60 bg-indigo-950/30' : ''
            }`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOverChat(true);
            }}
            onDragLeave={() => setDragOverChat(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOverChat(false);
              handleAttachImageFile(e.dataTransfer.files?.[0]);
            }}
          >
            {/* Compact Live Vitals Strip */}
            <div className="px-4 py-2 border-b border-indigo-200/10 bg-indigo-950/25 flex items-center justify-between gap-2 text-[11px] shrink-0">
              <div className="flex items-center gap-3 text-indigo-200/85">
                <span className="inline-flex items-center gap-1">
                  <Heart className="w-3 h-3 text-pink-400" />
                  心情 <strong className="font-mono-num text-white">{vitals?.mood ?? 86}</strong>
                </span>
                <span className="inline-flex items-center gap-1">
                  <Zap className="w-3 h-3 text-amber-400" />
                  精力 <strong className="font-mono-num text-white">{vitals?.energy ?? 90}</strong>
                </span>
                <span className="hidden sm:inline-flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-indigo-300" />
                  好感 <strong className="font-mono-num text-white">{vitals?.affection ?? 120}</strong>
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  void bridge.clearChatHistory().then(async () => {
                    const b = await bridge.getStateBundle();
                    setMessages(b.recentMessages);
                    flashToast('对话记录已清空');
                  });
                }}
                className="text-[10.5px] text-indigo-300/65 hover:text-rose-300 inline-flex items-center gap-1 transition cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                清空
              </button>
            </div>

            {/* Message History */}
            <div className="flex-1 overflow-y-auto starlight-scroll px-4 py-3.5 space-y-3">
              {messages.map((m) => {
                const isUser = m.role === 'user';
                const isSys = m.role === 'system';
                const exprMeta = m.expression ? resolveExpressionPreset(m.expression, pack) : null;
                const thoughtOpen = Boolean(expandedThoughts[m.id]);

                if (isSys) {
                  return (
                    <div key={m.id} className="text-center text-[11px] text-rose-300/90 py-1">
                      {m.text}
                    </div>
                  );
                }

                return (
                  <div
                    key={m.id}
                    className={`flex gap-2.5 ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    {!isUser && (
                      <img
                        src="./characters/ai-gemini/avatar.png"
                        alt="Gemini娘"
                        className="w-7 h-7 rounded-full object-cover border border-purple-300/35 shrink-0 mt-0.5"
                      />
                    )}
                    <div
                      className={`max-w-[84%] rounded-2xl px-3.5 py-2.5 space-y-1.5 ${
                        isUser
                          ? 'bg-gradient-to-br from-indigo-500/85 to-purple-600/85 text-white rounded-tr-sm shadow-md shadow-indigo-950/40'
                          : 'starlight-card text-indigo-50 rounded-tl-sm'
                      }`}
                    >
                      {/* Assistant Metadata Badges */}
                      {!isUser && (
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                          {exprMeta && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-indigo-950/60 border border-indigo-200/15 text-indigo-200">
                              <span
                                className="w-1.5 h-1.5 rounded-full"
                                style={{ backgroundColor: exprMeta.accent }}
                              />
                              {exprMeta.nameZh}
                            </span>
                          )}
                          {m.hadScreenContext && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-sky-500/15 border border-sky-400/25 text-sky-200">
                              <Eye className="w-2.5 h-2.5" />
                              已看屏幕
                            </span>
                          )}
                          {m.memoriesSaved && m.memoriesSaved.length > 0 && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/25 text-emerald-200">
                              <Brain className="w-2.5 h-2.5" />
                              已写入共享记忆
                            </span>
                          )}
                          {m.reminderCreated && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/30 text-amber-200">
                              <Bell className="w-2.5 h-2.5" />
                              已设提醒 · {formatClock(m.reminderCreated.triggerAt)}
                            </span>
                          )}
                          {config.ttsMode !== 'off' && (
                            <button
                              type="button"
                              onClick={() => void playVoiceSample(m.text, m.id)}
                              title="朗读此条回复"
                              className={`ml-auto p-1 rounded-md transition cursor-pointer ${
                                playingMsgId === m.id
                                  ? 'text-sky-300 bg-sky-500/20'
                                  : 'text-indigo-300/70 hover:text-white hover:bg-indigo-400/15'
                              }`}
                            >
                              <Volume2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      )}

                      {m.attachedImageThumb && (
                        <img
                          src={m.attachedImageThumb}
                          alt="附件"
                          className="max-h-40 rounded-lg border border-white/15 object-contain"
                        />
                      )}

                      <p className="text-[13px] leading-relaxed whitespace-pre-wrap break-words selectable-text">
                        {m.text}
                      </p>

                      {/* Collapsible Inner Thought */}
                      {!isUser && m.thought && (
                        <div className="pt-1 border-t border-indigo-200/10">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedThoughts((prev) => ({ ...prev, [m.id]: !prev[m.id] }))
                            }
                            className="inline-flex items-center gap-1 text-[10.5px] text-purple-300/80 hover:text-purple-200 transition cursor-pointer"
                          >
                            {thoughtOpen ? (
                              <ChevronDown className="w-3 h-3" />
                            ) : (
                              <ChevronRight className="w-3 h-3" />
                            )}
                            <span>内心独白</span>
                          </button>
                          {thoughtOpen && (
                            <p className="mt-1 text-[11.5px] italic text-indigo-200/75 pl-2 border-l-2 border-purple-400/35 selectable-text">
                              “{m.thought}”
                            </p>
                          )}
                        </div>
                      )}

                      <div
                        className={`text-[9.5px] font-mono-num ${
                          isUser ? 'text-indigo-100/70 text-right' : 'text-indigo-300/50'
                        }`}
                      >
                        {formatClock(m.timestamp)}
                        {isUser && m.hadScreenContext ? ' · 附带截屏' : ''}
                      </div>
                    </div>
                  </div>
                );
              })}

              {sending && (
                <div className="flex items-center gap-2 text-xs text-indigo-200/85 pl-1">
                  <Loader2 className="w-3.5 h-3.5 text-purple-300 animate-spin" />
                  <span>{config.petName} 正在转动四芒星思绪…</span>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Quick Action Chips */}
            <div className="px-3.5 py-2 border-t border-indigo-200/10 bg-[#0b0e1e]/60 flex flex-wrap items-center gap-1.5 shrink-0">
              <QuickChip
                label="👁️ 看看我屏幕"
                disabled={observingScreen || sending}
                onClick={() => void handleQuickChip('screen')}
              />
              <QuickChip
                label="✨ 夸夸我"
                disabled={sending}
                onClick={() => void handleQuickChip('praise')}
              />
              <QuickChip
                label="📝 写今日日记"
                disabled={diaryGenerating || sending}
                onClick={() => void handleQuickChip('diary')}
              />
              <QuickChip
                label="💻 陪我专注"
                disabled={sending}
                onClick={() => void handleQuickChip('focus')}
              />
              <QuickChip
                label="🧠 你记得我什么？"
                disabled={sending}
                onClick={() => void handleQuickChip('memory')}
              />
            </div>

            {/* Composer Bar */}
            <div className="p-3 border-t border-indigo-200/15 bg-[#0f1328]/90 shrink-0 space-y-2">
              {attachedImg && (
                <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-indigo-950/70 border border-indigo-300/25 w-fit">
                  <img
                    src={attachedImg.preview}
                    alt="待发送图片"
                    className="w-10 h-10 rounded-lg object-cover"
                  />
                  <span className="text-[11px] text-indigo-200">已附带图片</span>
                  <button
                    type="button"
                    onClick={() => setAttachedImg(null)}
                    className="text-indigo-300 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIncludeScreen((v) => !v)}
                    disabled={config.privacyBlindfold}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border transition cursor-pointer disabled:opacity-45 ${
                      includeScreen && !config.privacyBlindfold
                        ? 'bg-sky-500/20 border-sky-400/45 text-sky-100'
                        : 'bg-indigo-950/50 border-indigo-200/15 text-indigo-300/80 hover:bg-indigo-500/15'
                    }`}
                  >
                    <Camera className="w-3 h-3" />
                    <span>附带当前屏幕截图</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-950/50 border border-indigo-200/15 text-indigo-300/85 hover:text-white hover:bg-indigo-500/15 transition cursor-pointer"
                  >
                    <ImagePlus className="w-3 h-3" />
                    <span>传图</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      handleAttachImageFile(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </div>
                <span className="text-[10px] text-indigo-300/50 hidden sm:inline">
                  可拖拽图片 · Enter 发送
                </span>
              </div>

              <div className="flex items-end gap-2">
                <textarea
                  rows={2}
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void handleSendMessage();
                    }
                  }}
                  placeholder={`和 ${config.petName} 聊聊吧…（说「记住：…」可直接存入共享记忆）`}
                  className="flex-1 resize-none rounded-xl bg-indigo-950/65 border border-indigo-200/18 px-3 py-2 text-xs text-indigo-50 placeholder:text-indigo-300/45 focus:outline-none focus:border-purple-400/60 starlight-scroll"
                />
                <button
                  type="button"
                  disabled={(!chatInput.trim() && !attachedImg) || sending}
                  onClick={() => void handleSendMessage()}
                  className="h-10 px-3.5 rounded-xl bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-lg shadow-indigo-900/50 hover:brightness-110 disabled:opacity-40 transition cursor-pointer shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>发送</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB 2: SHARED MEMORY ================= */}
        {tab === 'memory' && (
          <div className="flex-1 overflow-y-auto starlight-scroll p-4 space-y-4">
            {/* Shared Memory Status Hero Card */}
            <section className="starlight-card rounded-2xl p-4 space-y-3 border-indigo-300/25">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <Brain className="w-4 h-4 text-purple-300 shrink-0" />
                    <h2 className="text-sm font-semibold text-white">
                      共享记忆 · {config.sharedMemoryEnabled ? '已启用' : '已暂停'}
                    </h2>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${
                        config.sharedMemoryEnabled
                          ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/35'
                          : 'bg-slate-600/25 text-slate-300 border-slate-500/30'
                      }`}
                    >
                      {config.sharedMemoryEnabled ? 'ACTIVE' : 'PAUSED'}
                    </span>
                  </div>
                  <p className="text-[11px] text-indigo-200/75">
                    跨会话与跨设备同步主人画像、习惯与项目记忆，默认开启并实时写入 Markdown。
                  </p>
                </div>
                <ToggleSwitch
                  checked={config.sharedMemoryEnabled}
                  onChange={(v) => void patchConfig({ sharedMemoryEnabled: v }, v ? '共享记忆已启用' : '共享记忆已暂停')}
                />
              </div>

              <div className="grid grid-cols-1 gap-2 text-[11px] bg-indigo-950/55 rounded-xl p-2.5 border border-indigo-200/12">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-indigo-300/75 shrink-0">☁️ 云盘共享记忆同步</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[9.5px] font-medium border ${
                      memory?.cloudSyncStatus?.connected || memory?.externalSyncConnected
                        ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/35'
                        : 'bg-slate-600/25 text-slate-300 border-slate-500/30'
                    }`}
                  >
                    {memory?.cloudSyncStatus?.mode === 'webhook'
                      ? 'Apps Script 已连通'
                      : memory?.cloudSyncStatus?.mode === 'rclone'
                        ? 'rclone 已连通'
                        : memory?.cloudSyncStatus?.mode === 'local_file' || memory?.externalSyncConnected
                          ? '云盘文件已连通'
                          : '仅本地（待绑定）'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-indigo-300/75 shrink-0">本地文件</span>
                  <code className="text-indigo-100 font-mono-num text-[10.5px] truncate">
                    {memory?.localPath || 'memory/shared_memory.md'}
                  </code>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-indigo-300/75 shrink-0">同步目标</span>
                  <code className="text-purple-200 font-mono-num text-[10.5px] truncate">
                    {memory?.cloudSyncStatus?.target ||
                      config.externalSharedMemoryPath ||
                      config.sharedMemorySyncPath ||
                      '未绑定（支持 Google Drive 本地文件 / Apps Script / rclone）'}
                  </code>
                </div>
                {memory?.cloudSyncStatus?.autoDiscoveredPath && !memory?.cloudSyncStatus?.connected && (
                  <div className="text-[10px] text-sky-200/85 truncate">
                    ✦ 检测到本机云盘文件：{memory.cloudSyncStatus.autoDiscoveredPath}
                  </div>
                )}
                {memory?.cloudSyncStatus?.lastError && (
                  <div className="text-[10px] text-rose-300 break-all">
                    ⚠ 上次同步异常：{memory.cloudSyncStatus.lastError}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handlePickSyncFile()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-indigo-500/20 border border-indigo-300/30 text-[11px] text-indigo-100 hover:bg-indigo-500/30 transition cursor-pointer"
                >
                  <Cloud className="w-3.5 h-3.5 text-sky-300" />
                  绑定云盘 Master_Memory.md
                </button>
                <button
                  type="button"
                  disabled={cloudSyncing}
                  onClick={() => void handleSyncMemory('both')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-purple-500/20 border border-purple-300/30 text-[11px] text-purple-100 hover:bg-purple-500/30 disabled:opacity-50 transition cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${cloudSyncing ? 'animate-spin' : ''}`} />
                  {cloudSyncing ? '同步中…' : '立即双向同步'}
                </button>
                <button
                  type="button"
                  onClick={() => void bridge.openMemoryFolder()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-indigo-950/60 border border-indigo-200/15 text-[11px] text-indigo-200 hover:bg-indigo-500/15 transition cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-amber-300" />
                  打开文件夹
                </button>
                <button
                  type="button"
                  onClick={() => setCloudConfigOpen((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-sky-500/15 border border-sky-300/30 text-[11px] text-sky-100 hover:bg-sky-500/25 transition cursor-pointer"
                >
                  {cloudConfigOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                  <span>Google Drive 免挂载直连</span>
                </button>
                <label className="ml-auto inline-flex items-center gap-1.5 text-[11px] text-indigo-200/85 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.autoExtractMemories}
                    onChange={(e) => void patchConfig({ autoExtractMemories: e.target.checked })}
                    className="accent-purple-400 rounded"
                  />
                  对话自动提取记忆
                </label>
              </div>

              {cloudConfigOpen && (
                <div className="rounded-xl bg-indigo-950/70 border border-sky-300/22 p-3 space-y-2.5 text-[11px]">
                  <div className="text-sky-100 font-semibold flex items-center justify-between gap-2">
                    <span>☁️ 方案 A：Google Apps Script 直连 Webhook（零本地客户端）</span>
                    {memory?.cloudSyncStatus?.appsScriptTemplate && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleCopyAppsScript()}
                          className="px-2 py-0.5 rounded-md bg-sky-500/25 border border-sky-300/40 text-[10px] text-sky-100 hover:bg-sky-500/35 cursor-pointer"
                        >
                          复制 25 行脚本
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowAppsScript((v) => !v)}
                          className="px-2 py-0.5 rounded-md bg-indigo-900/70 border border-indigo-300/25 text-[10px] text-indigo-200 hover:text-white cursor-pointer"
                        >
                          {showAppsScript ? '收起' : '查看'}
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    <input
                      type="text"
                      value={cloudWebhookUrlDraft}
                      onChange={(e) => setCloudWebhookUrlDraft(e.target.value)}
                      placeholder="https://script.google.com/macros/s/.../exec"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#090c1a] border border-indigo-200/18 text-[11px] font-mono-num text-white placeholder:text-indigo-300/40"
                    />
                    <input
                      type="password"
                      value={cloudWebhookSecretDraft}
                      onChange={(e) => setCloudWebhookSecretDraft(e.target.value)}
                      placeholder={
                        config.hasCloudMemoryWebhookSecret
                          ? '已配置加密密钥（留空保持不变，仅存本地 secrets.local.json）'
                          : '可选 Webhook Secret（仅存 secrets.local.json）'
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#090c1a] border border-indigo-200/18 text-[11px] font-mono-num text-white placeholder:text-indigo-300/40"
                    />
                  </div>
                  {showAppsScript && memory?.cloudSyncStatus?.appsScriptTemplate && (
                    <pre className="max-h-40 overflow-auto starlight-scroll rounded-lg bg-[#070914] border border-indigo-200/15 p-2 text-[10px] font-mono-num text-indigo-100 whitespace-pre-wrap selectable-text">
                      {memory.cloudSyncStatus.appsScriptTemplate}
                    </pre>
                  )}
                  <div className="pt-1 border-t border-indigo-200/10 space-y-1.5">
                    <div className="flex items-center justify-between text-indigo-100 font-medium">
                      <span>☁️ 方案 B：rclone CLI 远端路径</span>
                      <span className="text-[10px] text-indigo-300/75">
                        {memory?.cloudSyncStatus?.rcloneAvailable ? '✓ 检测到 rclone' : '可选安装 rclone'}
                      </span>
                    </div>
                    <input
                      type="text"
                      value={cloudRcloneRemoteDraft}
                      onChange={(e) => setCloudRcloneRemoteDraft(e.target.value)}
                      placeholder="gdrive:AI_Shared_Memory/Master_Memory.md"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#090c1a] border border-indigo-200/18 text-[11px] font-mono-num text-white placeholder:text-indigo-300/40"
                    />
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={cloudSyncing}
                      onClick={() => void handleSaveCloudSyncConfig()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-sky-500/80 to-indigo-500/80 text-white text-[11px] font-medium hover:brightness-110 disabled:opacity-50 cursor-pointer"
                    >
                      <Save className="w-3 h-3" />
                      保存并立即同步
                    </button>
                  </div>
                </div>
              )}

              {syncNotice && (
                <div className="text-[11px] text-emerald-200 bg-emerald-500/15 border border-emerald-400/25 rounded-lg px-2.5 py-1.5">
                  {syncNotice}
                </div>
              )}
            </section>

            {/* Vitals & Bond Dashboard */}
            <section className="starlight-card rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Heart className="w-4 h-4 text-pink-400" />
                  <span className="text-xs font-semibold text-white">
                    星光羁绊 · Lv.{affectionTier.level} {affectionTier.title}
                  </span>
                </div>
                <span className="text-[11px] font-mono-num text-indigo-200">
                  {vitals?.affection ?? 120} / {affectionTier.nextTarget}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-indigo-950/80 overflow-hidden border border-indigo-200/12">
                <div
                  className="h-full gemini-gradient-bar rounded-full transition-all duration-500"
                  style={{ width: `${Math.round(affectionTier.progress * 100)}%` }}
                />
              </div>
              <div className="grid grid-cols-4 gap-2 text-center">
                <MetricBox label="心情 Mood" value={`${vitals?.mood ?? 86}%`} accent="text-pink-300" />
                <MetricBox label="精力 Energy" value={`${vitals?.energy ?? 90}%`} accent="text-amber-300" />
                <MetricBox label="好奇 Curiosity" value={`${vitals?.curiosity ?? 78}%`} accent="text-sky-300" />
                <MetricBox
                  label={`连续 ${vitals?.streakDays ?? 1} 天`}
                  value={`${vitals?.totalInteractions ?? 14} 互动`}
                  accent="text-purple-300"
                />
              </div>
            </section>

            {/* Quick Remember Form */}
            <form onSubmit={handleAddMemory} className="starlight-card rounded-2xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-indigo-100 flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5 text-indigo-300" />
                  让 {config.petName} 记住一件事
                </span>
                <div className="flex items-center gap-0.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setNewMemImp(n)}
                      className="p-0.5 cursor-pointer"
                      title={`重要度 ${n} 星`}
                    >
                      <Star
                        className={`w-3.5 h-3.5 ${
                          n <= newMemImp ? 'text-amber-400 fill-amber-400' : 'text-indigo-400/35'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex gap-2">
                <select
                  value={newMemCat}
                  onChange={(e) => setNewMemCat(e.target.value as MemoryCategory)}
                  className="rounded-xl bg-indigo-950/75 border border-indigo-200/18 px-2.5 py-1.5 text-xs text-indigo-100 focus:outline-none focus:border-purple-400/60"
                >
                  {(Object.keys(MEMORY_CATEGORY_META) as MemoryCategory[]).map((cat) => (
                    <option key={cat} value={cat} className="bg-[#0d1020]">
                      {MEMORY_CATEGORY_META[cat].label}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={newMemContent}
                  onChange={(e) => setNewMemContent(e.target.value)}
                  placeholder="例如：我正在准备毕业论文，喜欢晚上听 Lo-Fi 写代码…"
                  className="flex-1 min-w-0 rounded-xl bg-indigo-950/70 border border-indigo-200/18 px-3 py-1.5 text-xs text-white placeholder:text-indigo-300/45 focus:outline-none focus:border-purple-400/60"
                />
              </div>
              <div className="flex items-center justify-between">
                <label className="inline-flex items-center gap-1.5 text-[11px] text-indigo-200/80 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newMemShared}
                    onChange={(e) => setNewMemShared(e.target.checked)}
                    className="accent-purple-400 rounded"
                  />
                  同步至共享记忆 Markdown
                </label>
                <button
                  type="submit"
                  disabled={!newMemContent.trim()}
                  className="px-3 py-1.5 rounded-xl bg-indigo-500/80 hover:bg-indigo-500 text-white text-xs font-medium disabled:opacity-40 transition cursor-pointer"
                >
                  刻入记忆
                </button>
              </div>
            </form>

            {/* Sub-View Switcher */}
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-indigo-950/60 border border-indigo-200/12">
              <SubTabButton
                active={memorySubView === 'list'}
                icon={<List className="w-3.5 h-3.5" />}
                label={`记忆列表 (${memory?.entries.length ?? 0})`}
                onClick={() => setMemorySubView('list')}
              />
              <SubTabButton
                active={memorySubView === 'markdown'}
                icon={<FileCode2 className="w-3.5 h-3.5" />}
                label="Markdown 源码"
                onClick={() => setMemorySubView('markdown')}
              />
              <SubTabButton
                active={memorySubView === 'diary'}
                icon={<BookOpen className="w-3.5 h-3.5" />}
                label={`星光日记 (${memory?.diaries.length ?? 0})`}
                onClick={() => setMemorySubView('diary')}
              />
            </div>

            {/* Sub-View A: Structured Memory List */}
            {memorySubView === 'list' && (
              <div className="space-y-2.5">
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-indigo-300/60 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={memSearch}
                      onChange={(e) => setMemSearch(e.target.value)}
                      placeholder="检索记忆关键词…"
                      className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-indigo-950/60 border border-indigo-200/15 text-xs text-white placeholder:text-indigo-300/45 focus:outline-none focus:border-purple-400/50"
                    />
                  </div>
                  <select
                    value={memCatFilter}
                    onChange={(e) => setMemCatFilter(e.target.value as 'all' | MemoryCategory)}
                    className="rounded-xl bg-indigo-950/65 border border-indigo-200/15 px-2.5 py-1.5 text-xs text-indigo-100"
                  >
                    <option value="all" className="bg-[#0d1020]">全部分类</option>
                    {(Object.keys(MEMORY_CATEGORY_META) as MemoryCategory[]).map((cat) => (
                      <option key={cat} value={cat} className="bg-[#0d1020]">
                        {MEMORY_CATEGORY_META[cat].label}
                      </option>
                    ))}
                  </select>
                </div>

                {filteredMemories.length === 0 ? (
                  <div className="text-center py-8 text-xs text-indigo-300/60">
                    还没有匹配的记忆碎片，试试在上方添加一条吧 ✨
                  </div>
                ) : (
                  <div className="space-y-2">
                    {filteredMemories.map((entry) => {
                      const meta = MEMORY_CATEGORY_META[entry.category];
                      return (
                        <div
                          key={entry.id}
                          className="starlight-card rounded-xl p-3 flex items-start gap-2.5"
                        >
                          <div className="flex-1 min-w-0 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                              <span className={`px-1.5 py-0.5 rounded-md border ${meta.color}`}>
                                {meta.label}
                              </span>
                              <span className="text-amber-300 tracking-tighter">
                                {'★'.repeat(entry.importance)}
                              </span>
                              {entry.shared && (
                                <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-200 border border-emerald-400/25">
                                  共享
                                </span>
                              )}
                              <span className="text-indigo-300/50 font-mono-num ml-auto">
                                {entry.createdAt.slice(0, 10)}
                              </span>
                            </div>
                            <p className="text-xs text-indigo-50/95 leading-relaxed selectable-text">
                              {entry.content}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => void bridge.deleteMemory(entry.id)}
                            title="删除记忆"
                            className="p-1.5 rounded-lg text-indigo-300/55 hover:text-rose-300 hover:bg-rose-500/15 transition cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Sub-View B: Markdown Source Editor */}
            {memorySubView === 'markdown' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-indigo-200/80 font-mono-num">
                    shared_memory.md {markdownDirty ? '· 未保存修改' : '· 已同步'}
                  </span>
                  <div className="flex items-center gap-2">
                    {markdownDirty && (
                      <button
                        type="button"
                        onClick={() => {
                          setMarkdownDraft(memory?.markdown ?? '');
                          setMarkdownDirty(false);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-indigo-950/60 text-indigo-300 hover:text-white cursor-pointer"
                      >
                        还原
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleSaveMarkdown()}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-indigo-500/80 hover:bg-indigo-500 text-white font-medium cursor-pointer"
                    >
                      <Save className="w-3 h-3" />
                      保存 Markdown
                    </button>
                  </div>
                </div>
                <textarea
                  rows={14}
                  value={markdownDraft}
                  onChange={(e) => {
                    setMarkdownDraft(e.target.value);
                    setMarkdownDirty(true);
                  }}
                  className="w-full rounded-xl bg-[#090c1a] border border-indigo-200/18 p-3 font-mono-num text-[11.5px] leading-relaxed text-indigo-100 focus:outline-none focus:border-purple-400/60 starlight-scroll"
                />
              </div>
            )}

            {/* Sub-View C: Starlight Daily Diary */}
            {memorySubView === 'diary' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-indigo-200/85">
                    {config.petName} 每晚或应你邀请写下的桌面陪伴日记
                  </span>
                  <button
                    type="button"
                    disabled={diaryGenerating}
                    onClick={() => void handleGenerateDiary()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-indigo-500/80 to-purple-500/80 text-white text-xs font-medium hover:brightness-110 disabled:opacity-50 transition cursor-pointer"
                  >
                    {diaryGenerating ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    立即写今天的日记
                  </button>
                </div>

                {(memory?.diaries ?? []).map((diary) => (
                  <article key={diary.date} className="starlight-card rounded-2xl p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-mono-num text-xs font-semibold text-indigo-100">
                        {diary.date}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] bg-purple-500/20 text-purple-200 border border-purple-400/30">
                        ✦ {diary.moodTag}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-indigo-50/90 selectable-text">
                      {diary.summary}
                    </p>
                    {diary.highlights.length > 0 && (
                      <ul className="space-y-1 pt-1 border-t border-indigo-200/10">
                        {diary.highlights.map((h, i) => (
                          <li key={i} className="text-[11px] text-indigo-200/80 flex items-start gap-1.5">
                            <span className="text-purple-300 mt-0.5">•</span>
                            <span>{h}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================= TAB 3: VISION & DESKTOP WORLD ================= */}
        {tab === 'vision' && (
          <div className="flex-1 overflow-y-auto starlight-scroll p-4 space-y-4">
            {/* Desktop World Ecology (Screen-World-As-Home — 100% Real Desktop Overlay) */}
            <section className="starlight-card rounded-2xl p-4 space-y-3.5 border-indigo-300/25">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-purple-300 shrink-0" />
                    <span>屏幕生态互动 (Desktop World)</span>
                  </div>
                  <p className="text-[10.5px] text-indigo-300/75 mt-0.5">
                    直接以你的真实屏幕为生活舞台：沿任务栏漫步、停靠窗口边、探头与文件投喂
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-1 shrink-0">
                  {worldState.userFlowLabelZh && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-medium border bg-purple-500/20 text-purple-200 border-purple-400/35">
                      {worldState.userFlowLabelZh}
                    </span>
                  )}
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${
                      HABITAT_STATUS_META[worldState.state].cls
                    }`}
                  >
                    {HABITAT_STATUS_META[worldState.state].label}
                  </span>
                </div>
              </div>

              {/* Live Ecology Telemetry Strip */}
              <div className="grid grid-cols-3 gap-2 text-[10.5px]">
                <div className="rounded-xl bg-indigo-950/60 border border-indigo-200/12 px-2.5 py-2 space-y-0.5">
                  <div className="text-indigo-300/70 flex items-center gap-1">
                    <Sun className="w-3 h-3 text-amber-300 shrink-0" />
                    <span>昼夜节律</span>
                  </div>
                  <div className="font-semibold text-indigo-50 truncate">
                    {worldState.circadianLabelZh}
                  </div>
                </div>
                <div className="rounded-xl bg-indigo-950/60 border border-indigo-200/12 px-2.5 py-2 space-y-0.5">
                  <div className="text-indigo-300/70 flex items-center gap-1">
                    <BatteryCharging className="w-3 h-3 text-emerald-300 shrink-0" />
                    <span>电源感知</span>
                  </div>
                  <div className="font-semibold font-mono-num text-indigo-50 truncate">
                    {worldState.hasBattery && worldState.batteryPercent !== null
                      ? `${worldState.batteryPercent}% · ${worldState.onAcPower ? '插电' : '电池'}`
                      : '外接电源'}
                  </div>
                </div>
                <div className="rounded-xl bg-indigo-950/60 border border-indigo-200/12 px-2.5 py-2 space-y-0.5">
                  <div className="text-indigo-300/70 flex items-center gap-1">
                    <Cpu className="w-3 h-3 text-sky-300 shrink-0" />
                    <span>性能共情</span>
                  </div>
                  <div className="font-semibold font-mono-num text-[10px] leading-tight text-indigo-50 flex flex-wrap items-center gap-x-1.5">
                    <span>CPU {worldState.cpuPercent}%</span>
                    <span className="text-indigo-300/60">·</span>
                    <span>RAM {worldState.ramPercent}%</span>
                  </div>
                </div>
              </div>

              {(worldState.perchedApp || worldState.isMusicVibing) && (
                <div className="flex flex-wrap items-center gap-2 text-[11px] px-2.5 py-1.5 rounded-xl bg-indigo-500/12 border border-indigo-300/20 text-indigo-100">
                  {worldState.perchedApp && (
                    <span className="inline-flex items-center gap-1">
                      🪟 正停靠在 <strong className="text-sky-200">{worldState.perchedApp}</strong> 窗口上沿
                    </span>
                  )}
                  {worldState.isMusicVibing && (
                    <span className="inline-flex items-center gap-1 text-pink-200 truncate">
                      <Music className="w-3 h-3 shrink-0" />
                      节拍共振：{worldState.musicHint || '音乐播放中'}
                    </span>
                  )}
                </div>
              )}

              {/* 1-Click 15-Pose & Starlight Flight Quick Switcher */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[10.5px]">
                  <span className="text-indigo-200/85 font-medium">
                    🎭 窗口与星光姿态 (全装扮适配 · 一键切换)
                  </span>
                  <span className="px-1.5 py-0.5 rounded-md bg-indigo-500/20 border border-indigo-300/30 text-[10px] text-indigo-100">
                    当前：{POSE_LABEL_ZH[worldState.pose ?? 'standing']}
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleCommandWorld('home_corner', 'Gemini娘 已回到站立姿态')}
                    className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl border text-[10.5px] font-medium whitespace-nowrap transition cursor-pointer ${
                      (worldState.pose ?? 'standing') === 'standing' &&
                      worldState.state !== 'strolling' &&
                      worldState.state !== 'flying'
                        ? 'bg-indigo-500/30 border-indigo-300/55 text-white'
                        : 'bg-indigo-950/65 border-indigo-200/15 text-indigo-100 hover:bg-indigo-500/20'
                    }`}
                  >
                    <span className="text-sm leading-none">🧍</span>
                    <span>站立</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCommandWorld('float_hover', '已让 Gemini娘 星光失重漂浮 ✨')}
                    className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl border text-[10.5px] font-medium whitespace-nowrap transition cursor-pointer ${
                      worldState.pose === 'float_hover' || worldState.state === 'floating'
                        ? 'bg-purple-500/32 border-purple-300/60 text-white'
                        : 'bg-indigo-950/65 border-indigo-200/15 text-indigo-100 hover:bg-indigo-500/20'
                    }`}
                  >
                    <span className="text-sm leading-none">✨</span>
                    <span>星光漂浮</span>
                  </button>
                  <button
                    type="button"
                    title="坐到窗口顶沿晃腿腿（垂腿坐）"
                    onClick={() => void handleCommandWorld('sit_window', '已让 Gemini娘 坐到窗口顶沿晃腿腿')}
                    className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl border text-[10.5px] font-medium whitespace-nowrap transition cursor-pointer ${
                      worldState.pose === 'sit_edge' ||
                      (worldState.state === 'perching' &&
                        worldState.pose !== 'loli_sit' &&
                        worldState.pose !== 'loli_sit_barefoot')
                        ? 'bg-sky-500/28 border-sky-400/55 text-white'
                        : 'bg-indigo-950/65 border-indigo-200/15 text-indigo-100 hover:bg-indigo-500/20'
                    }`}
                  >
                    <span className="text-sm leading-none">🪑</span>
                    <span>坐窗口顶</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCommandWorld('peek_window', '已让 Gemini娘 扒住窗口侧边偷看')}
                    className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl border text-[10.5px] font-medium whitespace-nowrap transition cursor-pointer ${
                      worldState.pose === 'peek_side' || worldState.state === 'edge_peeking'
                        ? 'bg-pink-500/28 border-pink-400/55 text-white'
                        : 'bg-indigo-950/65 border-indigo-200/15 text-indigo-100 hover:bg-indigo-500/20'
                    }`}
                  >
                    <span className="text-sm leading-none">👀</span>
                    <span>侧扒偷看</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCommandWorld('watch_top', '已让 Gemini娘 趴在窗口上沿托腮围观')}
                    className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl border text-[10.5px] font-medium whitespace-nowrap transition cursor-pointer ${
                      worldState.pose === 'peek_top' || worldState.state === 'watching_top'
                        ? 'bg-violet-500/30 border-violet-400/55 text-white'
                        : 'bg-indigo-950/65 border-indigo-200/15 text-indigo-100 hover:bg-indigo-500/20'
                    }`}
                  >
                    <span className="text-sm leading-none">🫶</span>
                    <span>趴窗托腮</span>
                  </button>
                </div>

                {/* Row 2 of 10-Pose Switcher */}
                <div className="grid grid-cols-5 gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleCommandWorld('sleep_nap', '已让 Gemini娘 蜷成一团打盹')}
                    className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl border text-[10.5px] font-medium whitespace-nowrap transition cursor-pointer ${
                      worldState.pose === 'sleep_curl' || worldState.state === 'sleeping_corner'
                        ? 'bg-purple-500/30 border-purple-400/55 text-white'
                        : 'bg-indigo-950/65 border-indigo-200/15 text-indigo-100 hover:bg-indigo-500/20'
                    }`}
                  >
                    <span className="text-sm leading-none">💤</span>
                    <span>蜷缩打盹</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCommandWorld('wave_cheer', 'Gemini娘 元气招手加油中 👋')}
                    className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl border text-[10.5px] font-medium whitespace-nowrap transition cursor-pointer ${
                      worldState.pose === 'wave_cheer'
                        ? 'bg-amber-500/28 border-amber-400/55 text-white'
                        : 'bg-indigo-950/65 border-indigo-200/15 text-indigo-100 hover:bg-indigo-500/20'
                    }`}
                  >
                    <span className="text-sm leading-none">👋</span>
                    <span>元气招手</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCommandWorld('tea_snack', '星光下午茶时间！波霸配马卡龙 🧋')}
                    className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl border text-[10.5px] font-medium whitespace-nowrap transition cursor-pointer ${
                      worldState.pose === 'tea_snack'
                        ? 'bg-pink-500/28 border-pink-400/55 text-white'
                        : 'bg-indigo-950/65 border-indigo-200/15 text-indigo-100 hover:bg-indigo-500/20'
                    }`}
                  >
                    <span className="text-sm leading-none">🧋</span>
                    <span>喝茶零食</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCommandWorld('study_read', '已翻开星光魔法笔记陪你学习 📖')}
                    className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl border text-[10.5px] font-medium whitespace-nowrap transition cursor-pointer ${
                      worldState.pose === 'study_read'
                        ? 'bg-sky-500/28 border-sky-400/55 text-white'
                        : 'bg-indigo-950/65 border-indigo-200/15 text-indigo-100 hover:bg-indigo-500/20'
                    }`}
                  >
                    <span className="text-sm leading-none">📖</span>
                    <span>魔法笔记</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCommandWorld('fly_anywhere', '已开启星光自由飞行 🦋')}
                    className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl border text-[10.5px] font-medium whitespace-nowrap transition cursor-pointer ${
                      worldState.state === 'flying'
                        ? 'bg-sky-500/32 border-sky-300/60 text-white'
                        : 'bg-indigo-950/65 border-indigo-200/15 text-indigo-100 hover:bg-indigo-500/20'
                    }`}
                  >
                    <span className="text-sm leading-none">🦋</span>
                    <span>自由去飞</span>
                  </button>
                </div>

                {/* Row 3: Wave 12 Bottom W-Sit, Window-Top W-Sit, Barefoot Bottom W-Sit & Cat Stretch */}
                <div className="grid grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    title="在屏幕底边 / 任务栏上方乖乖鸭子坐（萝莉坐）"
                    onClick={() =>
                      void handleCommandWorld('bottom_loli_sit', 'Gemini娘 在屏幕底边乖乖鸭子坐好啦 🎀')
                    }
                    className={`py-1.5 px-1.5 rounded-xl border text-[10px] font-medium whitespace-nowrap transition cursor-pointer flex items-center justify-center gap-1 ${
                      (worldState.pose === 'loli_sit' || worldState.pose === 'loli_sit_barefoot') &&
                      (!worldState.perchedApp ||
                        worldState.perchedApp === 'Taskbar' ||
                        worldState.perchedApp === '任务栏')
                        ? 'bg-pink-500/30 border-pink-400/55 text-white'
                        : 'bg-indigo-950/65 border-indigo-200/15 text-indigo-100 hover:bg-indigo-500/20'
                    }`}
                  >
                    <span>🎀</span>
                    <span>底边萝莉坐</span>
                  </button>
                  <button
                    type="button"
                    title="坐到窗口顶沿摆出可爱萝莉坐（鸭子坐）"
                    onClick={() =>
                      void handleCommandWorld('window_loli_sit', 'Gemini娘 坐到窗口顶沿乖乖萝莉坐啦 🪟🎀')
                    }
                    className={`py-1.5 px-1.5 rounded-xl border text-[10px] font-medium whitespace-nowrap transition cursor-pointer flex items-center justify-center gap-1 ${
                      (worldState.pose === 'loli_sit' || worldState.pose === 'loli_sit_barefoot') &&
                      Boolean(worldState.perchedApp) &&
                      worldState.perchedApp !== 'Taskbar' &&
                      worldState.perchedApp !== '任务栏'
                        ? 'bg-fuchsia-500/30 border-fuchsia-300/60 text-white'
                        : 'bg-indigo-950/65 border-indigo-200/15 text-indigo-100 hover:bg-indigo-500/20'
                    }`}
                  >
                    <span>🪟</span>
                    <span>窗沿萝莉坐</span>
                  </button>
                  <button
                    type="button"
                    title="在屏幕底边光脚丫赤足萝莉坐"
                    onClick={() =>
                      void handleCommandWorld('loli_sit_barefoot', 'Gemini娘 在屏幕底边赤足萝莉坐好啦 🦶')
                    }
                    className={`py-1.5 px-1.5 rounded-xl border text-[10px] font-medium whitespace-nowrap transition cursor-pointer flex items-center justify-center gap-1 ${
                      worldState.pose === 'loli_sit_barefoot'
                        ? 'bg-purple-500/32 border-purple-300/60 text-white'
                        : 'bg-indigo-950/65 border-indigo-200/15 text-indigo-100 hover:bg-indigo-500/20'
                    }`}
                  >
                    <span>🦶</span>
                    <span>赤足萝莉坐</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void handleCommandWorld('stretch_cat', 'Gemini娘 高举双手伸大懒腰 🙆')
                    }
                    className={`py-1.5 px-1.5 rounded-xl border text-[10px] font-medium whitespace-nowrap transition cursor-pointer flex items-center justify-center gap-1 ${
                      worldState.pose === 'stretch_cat'
                        ? 'bg-amber-500/28 border-amber-300/55 text-white'
                        : 'bg-indigo-950/65 border-indigo-200/15 text-indigo-100 hover:bg-indigo-500/20'
                    }`}
                  >
                    <span>🙆</span>
                    <span>猫猫伸懒腰</span>
                  </button>
                </div>

                {/* Row 4: Wave 11 Screen-Magic (Ceiling Swing, Goofy Tease, Sneak Nap, Taskbar Daydream) */}
                <div className="grid grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      void handleCommandWorld('ceiling_swing', 'Gemini娘 挂在屏幕顶部荡秋千啦 🎠')
                    }
                    className={`py-1.5 px-1.5 rounded-xl border text-[10px] font-medium whitespace-nowrap transition cursor-pointer flex items-center justify-center gap-1 ${
                      worldState.pose === 'ceiling_swing'
                        ? 'bg-amber-500/30 border-amber-300/60 text-white'
                        : 'bg-indigo-950/65 border-indigo-200/15 text-indigo-100 hover:bg-indigo-500/20'
                    }`}
                  >
                    <span>🎠</span>
                    <span>屏幕顶荡秋千</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void handleCommandWorld('goofy_tease', 'Gemini娘 扮起调皮鬼脸略略略~ 😜')
                    }
                    className={`py-1.5 px-1.5 rounded-xl border text-[10px] font-medium whitespace-nowrap transition cursor-pointer flex items-center justify-center gap-1 ${
                      worldState.pose === 'goofy_tease'
                        ? 'bg-pink-500/30 border-pink-300/60 text-white'
                        : 'bg-indigo-950/65 border-indigo-200/15 text-indigo-100 hover:bg-indigo-500/20'
                    }`}
                  >
                    <span>😜</span>
                    <span>搞怪卖萌</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void handleCommandWorld('sneak_nap', 'Gemini娘 悄悄蜷起来偷摸小睡 🤫')
                    }
                    className={`py-1.5 px-1.5 rounded-xl border text-[10px] font-medium whitespace-nowrap transition cursor-pointer flex items-center justify-center gap-1 ${
                      worldState.isSneakNapping
                        ? 'bg-purple-500/30 border-purple-300/60 text-white'
                        : 'bg-indigo-950/65 border-indigo-200/15 text-indigo-100 hover:bg-indigo-500/20'
                    }`}
                  >
                    <span>🤫</span>
                    <span>偷摸小睡</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void handleCommandWorld('taskbar_daydream', 'Gemini娘 趴在任务栏边托腮发呆 ☁️')
                    }
                    className={`py-1.5 px-1.5 rounded-xl border text-[10px] font-medium whitespace-nowrap transition cursor-pointer flex items-center justify-center gap-1 ${
                      worldState.pose === 'peek_top' && worldState.perchedApp === '任务栏'
                        ? 'bg-sky-500/30 border-sky-300/60 text-white'
                        : 'bg-indigo-950/65 border-indigo-200/15 text-indigo-100 hover:bg-indigo-500/20'
                    }`}
                  >
                    <span>☁️</span>
                    <span>任务栏发呆</span>
                  </button>
                </div>
              </div>

              {/* Wave 10 Companion Activity Rhythm Selector (Calm default!) */}
              <div className="p-2.5 rounded-xl bg-indigo-950/55 border border-indigo-200/15 space-y-1.5">
                <div className="flex items-center justify-between text-[10.5px]">
                  <span className="font-semibold text-indigo-100">🕰️ 活跃节奏（防乱跑）</span>
                  <span className="text-[10px] text-indigo-300/75">
                    {(config.activityCalmness ?? 'calm') === 'calm'
                      ? '安静伴读 · 摆放后5分钟不乱动'
                      : (config.activityCalmness ?? 'calm') === 'normal'
                        ? '适中陪伴 · 偶尔换个窗口坐'
                        : '活泼好动 · 爱在窗口间跳跳乐'}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'calm', label: '🌿 乖巧安静', tag: '默认' },
                      { id: 'normal', label: '✨ 适中陪伴', tag: '' },
                      { id: 'lively', label: '⚡ 活泼好动', tag: '' },
                    ] as const
                  ).map((opt) => {
                    const active = (config.activityCalmness ?? 'calm') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          void patchConfig(
                            { activityCalmness: opt.id as ActivityCalmness },
                            `活跃节奏已切换：${opt.label}`
                          )
                        }
                        className={`py-1.5 px-2 rounded-lg border text-[10.5px] font-medium whitespace-nowrap transition cursor-pointer ${
                          active
                            ? 'bg-gradient-to-r from-indigo-500/35 to-purple-500/35 border-indigo-300/60 text-white shadow-xs'
                            : 'bg-indigo-950/70 border-indigo-200/12 text-indigo-200/80 hover:bg-indigo-500/20'
                        }`}
                      >
                        {opt.label}
                        {opt.tag && (
                          <span className="ml-1 text-[9px] text-emerald-300 font-semibold">
                            ({opt.tag})
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 1-Click Interactive Mini-Games Row (Starlight RPS & Daily Starlight Fortune) */}
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (bridge.playMiniGame) {
                      void bridge.playMiniGame('rps').catch(() => {});
                    } else {
                      void handleCommandWorld('play_rps', '已发起星光猜拳小游戏 ✊✌️🖐️');
                    }
                    flashToast('✊ 星光猜拳开始！快出拳');
                  }}
                  className="py-1.5 px-2.5 rounded-xl bg-gradient-to-r from-amber-500/25 via-pink-500/25 to-purple-500/25 border border-amber-300/40 text-[11px] font-medium text-white hover:brightness-115 flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <span>✊</span>
                  <span>玩星光猜拳</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (bridge.playMiniGame) {
                      void bridge.playMiniGame('fortune').catch(() => {});
                    } else {
                      void handleCommandWorld('draw_fortune', '正在抽取今日星光运势签 🔮');
                    }
                    flashToast('🔮 已抽取今日双子星光运势签！');
                  }}
                  className="py-1.5 px-2.5 rounded-xl bg-gradient-to-r from-indigo-500/28 via-purple-500/28 to-sky-500/25 border border-purple-300/45 text-[11px] font-medium text-white hover:brightness-115 flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <span>🔮</span>
                  <span>抽今日星光运势</span>
                </button>
              </div>

              {/* Quick Stroll, Multi-Window Hop & Approach Cursor Row */}
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleCommandWorld('stroll', '已让 Gemini娘 沿任务栏出去散步')}
                  className={`py-1.5 px-2 rounded-xl border text-[10.5px] font-medium transition cursor-pointer whitespace-nowrap ${
                    worldState.state === 'strolling'
                      ? 'bg-emerald-500/25 border-emerald-400/50 text-white'
                      : 'bg-indigo-950/65 border-indigo-200/15 text-indigo-100 hover:bg-indigo-500/20'
                  }`}
                >
                  🐾 任务栏散步
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void handleCommandWorld('window_hop', '🦘 Gemini娘 起跳跨窗跑酷啦！')
                  }
                  className="py-1.5 px-2 rounded-xl bg-gradient-to-r from-sky-500/25 via-indigo-500/25 to-purple-500/25 border border-sky-300/40 text-[10.5px] font-medium text-sky-50 hover:brightness-115 flex items-center justify-center gap-1 transition cursor-pointer whitespace-nowrap"
                >
                  <span>🦘</span>
                  <span>跨窗跳跳乐</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void handleCommandWorld('approach_cursor', '已让 Gemini娘 飞到鼠标旁打招呼 ✨')
                  }
                  className="py-1.5 px-2 rounded-xl bg-gradient-to-r from-indigo-500/25 via-purple-500/25 to-pink-500/20 border border-purple-300/35 text-[10.5px] font-medium text-indigo-50 hover:brightness-115 flex items-center justify-center gap-1 transition cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-3 h-3 text-amber-300 shrink-0" />
                  <span>飞到鼠标旁</span>
                </button>
              </div>

              {/* Browser Preview Interactive Demo Triggers */}
              {!isElectron && (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span className="text-[10px] text-indigo-300/65 mr-0.5">预览体验:</span>
                  <button
                    type="button"
                    onClick={() => void handleCommandWorld('drop_test', '正在演示物理重力落地弹跳')}
                    className="px-2 py-1 rounded-lg bg-indigo-950/70 border border-indigo-200/15 text-[10px] text-indigo-200 hover:bg-indigo-500/20 transition cursor-pointer"
                  >
                    🪂 重力落地
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCommandWorld('music_vibe', '已切换音乐节拍共振')}
                    className="px-2 py-1 rounded-lg bg-indigo-950/70 border border-indigo-200/15 text-[10px] text-indigo-200 hover:bg-indigo-500/20 transition cursor-pointer"
                  >
                    🎵 听歌摇摆
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      getBrowserFallbackBridge()?.simulateClipboardError();
                      flashToast('已触发剪贴板报错询问气泡');
                    }}
                    className="px-2 py-1 rounded-lg bg-indigo-950/70 border border-indigo-200/15 text-[10px] text-indigo-200 hover:bg-indigo-500/20 transition cursor-pointer"
                  >
                    📋 模拟报错剪贴板
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      getBrowserFallbackBridge()?.simulateWorldScenario('low_battery');
                      flashToast('已模拟低电量共情提醒');
                    }}
                    className="px-2 py-1 rounded-lg bg-indigo-950/70 border border-indigo-200/15 text-[10px] text-indigo-200 hover:bg-indigo-500/20 transition cursor-pointer"
                  >
                    🔋 低电提醒
                  </button>
                </div>
              )}

              {/* Wave 7 Autonomous Agency & Desktop Ecology Toggles (zero hotkey required!) */}
              <div className="space-y-2 pt-2 border-t border-indigo-200/10 text-xs">
                <div className="text-[10.5px] font-semibold text-purple-200/90 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  <span>全自主生态开关（免按快捷键，自己飞、自己互动）</span>
                </div>
                {(
                  [
                    {
                      key: 'freeFlightMode',
                      label: '✨ 星光自由飞行（想去哪去哪，松手即悬浮不强制落地）',
                      defaultOn: true,
                    },
                    {
                      key: 'autoProactiveVision',
                      label: '👀 切窗口随机看屏（28% 概率 · 8 分钟冷却 · 遵守每日 API 预算）',
                      defaultOn: true,
                    },
                    {
                      key: 'autoApproachCursor',
                      label: '🧲 自主贴近鼠标打招呼（悠闲时优雅飞到鼠标旁不挡点击）',
                      defaultOn: true,
                    },
                    {
                      key: 'autoPrivacyShield',
                      label: '🙈 自主隐私避嫌（遇密码/网银自动闭眼飞去角落，离开即恢复）',
                      defaultOn: true,
                    },
                    {
                      key: 'autoSmartYield',
                      label: '🛡️ 全屏自动避让（全屏游戏/视频时柔顺半透明避让，悬停或点击立即可唤醒互动）',
                      defaultOn: true,
                    },
                    {
                      key: 'autoMiniGames',
                      label: '🎲 自主猜拳/运势小游戏（偶尔主动邀你猜拳、抽签、喝下午茶）',
                      defaultOn: true,
                    },
                    {
                      key: 'worldRoamEnabled',
                      label: '自由漫游与空中巡航（定时去屏幕各处探索）',
                      defaultOn: true,
                    },
                    {
                      key: 'worldPerchEnabled',
                      label: '窗口边停靠（坐在前台窗口上沿晃腿腿）',
                      defaultOn: true,
                    },
                    {
                      key: 'worldEdgePeekEnabled',
                      label: '边缘偷看（从窗口/屏幕边缘害羞探头）',
                      defaultOn: true,
                    },
                    {
                      key: 'worldCursorPlayEnabled',
                      label: '逗猫追鼠标（快速晃鼠标立耳扑抓 / 转圈晕乎乎）',
                      defaultOn: true,
                    },
                    {
                      key: 'worldClipboardWatchEnabled',
                      label: '剪贴板报错小助手（本地脱敏 · 先问再分析）',
                      defaultOn: true,
                    },
                    {
                      key: 'worldMusicVibeEnabled',
                      label: '音乐节拍共振（听歌自动点头飘音符）',
                      defaultOn: true,
                    },
                    {
                      key: 'worldSystemEmpathyEnabled',
                      label: '电量 / 负载共情（插电、低电、高 CPU 关怀）',
                      defaultOn: true,
                    },
                    {
                      key: 'worldAutoDodgeFullscreen',
                      label: '全屏自动回避（游戏 / 全屏观影静默退让）',
                      defaultOn: true,
                    },
                    {
                      key: 'worldGravityEnabled',
                      label: '经典重力落地（关闭自由飞行时启用悬空掉落）',
                      defaultOn: false,
                    },
                  ] as const
                ).map((item) => (
                  <div key={item.key} className="flex items-center justify-between gap-2">
                    <span className="text-indigo-200/85 text-[11.5px]">{item.label}</span>
                    <ToggleSwitch
                      checked={
                        typeof config[item.key] === 'boolean'
                          ? Boolean(config[item.key])
                          : item.defaultOn
                      }
                      onChange={(v) => void patchConfig({ [item.key]: v })}
                    />
                  </div>
                ))}
              </div>
            </section>

            {/* Focus Pomodoro Companion & Quick Starlight Treats */}
            <section className="starlight-card rounded-2xl p-4 space-y-3 border-sky-300/20">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-sky-300" />
                  星光番茄钟陪跑 (Focus Pomodoro)
                </span>
                {worldState.focusTimer?.active ? (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono-num font-semibold bg-sky-500/25 text-sky-100 border border-sky-400/40">
                    ⏱️ {formatFocusMmSs(worldState.focusTimer.remainingSec)}
                  </span>
                ) : (
                  <span className="text-[10px] text-indigo-300/70">专注期间静默守候不乱跑</span>
                )}
              </div>

              {worldState.focusTimer?.active ? (
                <div className="rounded-xl bg-indigo-950/65 border border-sky-400/30 p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-indigo-100 truncate">
                      当前任务：{worldState.focusTimer.label}
                    </span>
                    <span className="font-mono-num text-sm font-bold text-white shrink-0">
                      {formatFocusMmSs(worldState.focusTimer.remainingSec)}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-indigo-950 overflow-hidden border border-indigo-200/12">
                    <div
                      className="h-full gemini-gradient-bar rounded-full transition-all duration-500"
                      style={{
                        width: `${Math.round(
                          ((worldState.focusTimer.totalSec - worldState.focusTimer.remainingSec) /
                            Math.max(1, worldState.focusTimer.totalSec)) *
                            100
                        )}%`,
                      }}
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleConsoleStopFocus(true)}
                      className="flex-1 py-1.5 px-3 rounded-xl bg-emerald-500/25 border border-emerald-400/40 text-xs font-medium text-emerald-100 hover:bg-emerald-500/35 transition cursor-pointer"
                    >
                      🎉 打卡完成并庆祝
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleConsoleStopFocus(false)}
                      className="inline-flex items-center gap-1 py-1.5 px-3 rounded-xl bg-rose-500/18 border border-rose-400/35 text-xs text-rose-200 hover:bg-rose-500/30 transition cursor-pointer"
                    >
                      <Square className="w-3 h-3 fill-current" />
                      停止
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <input
                    type="text"
                    value={focusLabelDraft}
                    onChange={(e) => setFocusLabelDraft(e.target.value)}
                    placeholder="输入本次专注目标（如：写代码 / 读论文 / 整理方案）"
                    className="w-full px-3 py-1.5 rounded-xl bg-indigo-950/65 border border-indigo-200/15 text-xs text-white placeholder:text-indigo-300/45 focus:outline-none focus:border-sky-400/60"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void handleConsoleStartFocus(25)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-indigo-500/80 to-sky-500/80 text-white text-xs font-medium hover:brightness-110 transition cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      25 分钟番茄专注
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleConsoleStartFocus(45)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-purple-500/80 to-pink-500/80 text-white text-xs font-medium hover:brightness-110 transition cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      45 分钟深度冲刺
                    </button>
                    {!isElectron && (
                      <button
                        type="button"
                        onClick={() => void handleConsoleStartFocus(1)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-indigo-950/70 border border-indigo-200/18 text-[11px] text-indigo-200 hover:bg-indigo-500/20 transition cursor-pointer"
                      >
                        ⚡ 1 分钟速测
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Quick Starlight Treat Feeding Strip */}
              <div className="pt-2 border-t border-indigo-200/10 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-indigo-100 font-medium flex items-center gap-1.5">
                    <Gift className="w-3.5 h-3.5 text-pink-300" />
                    投喂星光零食互动
                  </span>
                  <span className="text-[10px] text-indigo-300/65">提升心情 · 精力 · 羁绊</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {TREAT_CATALOG.map((treat) => (
                    <button
                      key={treat.id}
                      type="button"
                      disabled={feedingTreat !== null}
                      onClick={() => void handleConsoleFeedTreat(treat.id, treat.name)}
                      className="p-2 rounded-xl bg-indigo-950/60 border border-indigo-200/15 hover:bg-pink-500/20 hover:border-pink-300/40 text-left transition cursor-pointer disabled:opacity-50 space-y-0.5"
                    >
                      <div className="flex items-center gap-1 text-[11px] font-semibold text-white">
                        <span>{treat.icon}</span>
                        <span className="truncate">{treat.shortName}</span>
                      </div>
                      <div className="text-[9.5px] text-indigo-300/75 truncate">{treat.boostTag}</div>
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Starlight Persistent Reminders Card */}
            <section className="starlight-card rounded-2xl p-4 space-y-3 border-amber-300/20">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <Bell className="w-4 h-4 text-amber-300" />
                  星光定时提醒 (Reminders)
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono-num bg-amber-500/15 text-amber-200 border border-amber-400/30">
                  {(worldState.reminders ?? []).length} 条待触发
                </span>
              </div>

              <form onSubmit={(e) => void handleCreateReminder(e)} className="space-y-2">
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={reminderTextDraft}
                    onChange={(e) => setReminderTextDraft(e.target.value)}
                    placeholder="提醒内容（例如：喝口水拉伸一下 / 开组会）"
                    className="flex-1 min-w-0 px-3 py-1.5 rounded-xl bg-indigo-950/65 border border-indigo-200/15 text-xs text-white placeholder:text-indigo-300/45 focus:outline-none focus:border-amber-400/60"
                  />
                  <button
                    type="submit"
                    disabled={!reminderTextDraft.trim() || addingReminder}
                    className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-500/80 to-pink-500/80 text-white text-xs font-medium hover:brightness-110 disabled:opacity-40 transition cursor-pointer shrink-0"
                  >
                    + 新建
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {([5, 15, 30, 60] as const).map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setReminderDelayMin(mins)}
                      className={`px-2 py-0.5 rounded-lg border text-[10.5px] font-mono-num transition cursor-pointer ${
                        reminderDelayMin === mins
                          ? 'bg-amber-500/25 border-amber-400/50 text-amber-100'
                          : 'bg-indigo-950/60 border-indigo-200/12 text-indigo-300/80 hover:bg-indigo-500/15'
                      }`}
                    >
                      {mins}m
                    </button>
                  ))}
                  {!isElectron && (
                    <button
                      type="button"
                      disabled={addingReminder}
                      onClick={() =>
                        void handleCreateReminder(undefined, {
                          secondsFromNow: 10,
                          defaultText: '测试星光提醒响铃 ✨',
                        })
                      }
                      className="ml-auto px-2 py-0.5 rounded-lg bg-indigo-950/70 border border-indigo-200/15 text-[10px] text-sky-200 hover:bg-sky-500/20 transition cursor-pointer"
                    >
                      ⚡ 10s 速测
                    </button>
                  )}
                </div>
              </form>

              {(worldState.reminders ?? []).length === 0 ? (
                <p className="text-[10.5px] text-indigo-300/65">
                  暂无待触发提醒——也可直接在「对话」里说「10分钟后提醒我喝水」或「17:30提醒我休息」✨
                </p>
              ) : (
                <div className="space-y-1.5">
                  {(worldState.reminders as ReminderItem[]).map((rem) => (
                    <div
                      key={rem.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-indigo-950/60 border border-indigo-200/12 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-indigo-50 font-medium truncate">{rem.text}</div>
                        <div className="text-[10px] font-mono-num text-amber-200/85">
                          ⏰ {formatClock(rem.triggerAt)} · {formatRemainingShort(rem.triggerAt)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteReminder(rem.id)}
                        title="取消此提醒"
                        className="p-1.5 rounded-lg text-indigo-300/60 hover:text-rose-300 hover:bg-rose-500/15 transition cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Live Active Window Monitor */}
            <section className="starlight-card rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <Activity className="w-4 h-4 text-sky-300" />
                  实时前台窗口感知
                </span>
                {screenCtx && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${
                      APP_CATEGORY_LABEL[screenCtx.category].cls
                    }`}
                  >
                    {APP_CATEGORY_LABEL[screenCtx.category].label}
                  </span>
                )}
              </div>

              <div className="rounded-xl bg-indigo-950/60 border border-indigo-200/12 p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-indigo-100 truncate">
                    {screenCtx?.appName || '桌面待机'}
                  </span>
                  {screenCtx?.isPrivateApp && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] bg-pink-500/20 text-pink-200 border border-pink-400/35 shrink-0">
                      隐私自动回避
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-indigo-300/80 truncate">
                  {screenCtx?.windowTitle || '暂无活跃窗口标题'}
                </p>
                <div className="flex items-center gap-4 pt-1 text-[10.5px] font-mono-num text-indigo-300/70">
                  <span>连续专注：{screenCtx?.continuousFocusMinutes ?? 0} 分钟</span>
                  <span>键鼠静置：{screenCtx?.idleSeconds ?? 0} 秒</span>
                </div>
              </div>
            </section>

            {/* Privacy Blindfold & Screen Preview */}
            <section className="starlight-card rounded-2xl p-4 space-y-3">
              <div
                className={`rounded-xl p-3 border flex items-center justify-between gap-3 transition ${
                  config.privacyBlindfold
                    ? 'bg-pink-500/15 border-pink-400/40'
                    : 'bg-indigo-950/50 border-indigo-200/12'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      config.privacyBlindfold
                        ? 'bg-pink-500/25 text-pink-200'
                        : 'bg-indigo-500/20 text-indigo-200'
                    }`}
                  >
                    {config.privacyBlindfold ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white">
                      遮眼隐私模式 (Privacy Blindfold)
                    </div>
                    <p className="text-[10.5px] text-indigo-200/75 truncate">
                      {config.privacyBlindfold
                        ? '已戴上星光眼罩 · 完全暂停截屏与窗口读取'
                        : '允许 Gemini娘 感知工作画面并提供陪伴反馈'}
                    </p>
                  </div>
                </div>
                <ToggleSwitch
                  checked={config.privacyBlindfold}
                  onChange={(v) =>
                    void patchConfig(
                      { privacyBlindfold: v },
                      v ? '已开启遮眼隐私模式' : '已关闭遮眼隐私模式'
                    )
                  }
                />
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="text-indigo-200/85">定时屏幕视觉感知</span>
                <ToggleSwitch
                  checked={config.screenVisionEnabled}
                  onChange={(v) => void patchConfig({ screenVisionEnabled: v })}
                />
              </div>

              {/* Preview Box */}
              <div className="rounded-xl overflow-hidden border border-indigo-200/15 bg-[#090c1a] aspect-video flex items-center justify-center relative">
                {config.privacyBlindfold ? (
                  <div className="text-center space-y-1 text-pink-200/85">
                    <EyeOff className="w-6 h-6 mx-auto" />
                    <p className="text-xs">遮眼模式开启中 · 画面预览已屏蔽</p>
                  </div>
                ) : previewImg ? (
                  <img src={previewImg} alt="屏幕预览" className="w-full h-full object-cover" />
                ) : (
                  <div className="text-center space-y-1 text-indigo-300/60">
                    <Camera className="w-6 h-6 mx-auto" />
                    <p className="text-xs">点击下方按钮抓取实时画面预览</p>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={config.privacyBlindfold || capturingPreview}
                  onClick={() => void handleCapturePreview()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-950/70 border border-indigo-200/20 text-xs text-indigo-100 hover:bg-indigo-500/20 disabled:opacity-45 transition cursor-pointer"
                >
                  {capturingPreview ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Camera className="w-3.5 h-3.5 text-sky-300" />
                  )}
                  刷新画面预览
                </button>
                <button
                  type="button"
                  disabled={config.privacyBlindfold || observingScreen}
                  onClick={() => void handleObserveFromVisionTab()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-indigo-500/85 to-purple-500/85 text-xs font-medium text-white hover:brightness-110 disabled:opacity-45 transition cursor-pointer"
                >
                  {observingScreen ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Eye className="w-3.5 h-3.5" />
                  )}
                  全屏观察
                </button>
                <button
                  type="button"
                  disabled={config.privacyBlindfold || observingActiveWin}
                  onClick={() => void handleObserveActiveWindowFromTab()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-sky-500/80 to-indigo-500/80 text-xs font-medium text-white hover:brightness-110 disabled:opacity-45 transition cursor-pointer"
                >
                  {observingActiveWin ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Focus className="w-3.5 h-3.5" />
                  )}
                  聚焦当前窗口截屏观察
                </button>
              </div>
            </section>

            {/* Privacy Blacklist Tag Manager */}
            <section className="starlight-card rounded-2xl p-4 space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                <Shield className="w-4 h-4 text-emerald-300" />
                <span>隐私应用黑名单（自动移开视线）</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {config.privacyBlacklist.map((kw) => (
                  <span
                    key={kw}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-950/75 border border-indigo-200/18 text-[11px] text-indigo-100"
                  >
                    {kw}
                    <button
                      type="button"
                      onClick={() => void handleRemoveBlacklist(kw)}
                      className="text-indigo-300/65 hover:text-rose-300 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
              <form onSubmit={handleAddBlacklist} className="flex gap-2">
                <input
                  type="text"
                  value={newBlacklistKw}
                  onChange={(e) => setNewBlacklistKw(e.target.value)}
                  placeholder="添加关键词（如 Bank / KeePass / 微信支付）"
                  className="flex-1 rounded-xl bg-indigo-950/65 border border-indigo-200/15 px-3 py-1.5 text-xs text-white placeholder:text-indigo-300/45 focus:outline-none focus:border-purple-400/50"
                />
                <button
                  type="submit"
                  disabled={!newBlacklistKw.trim()}
                  className="px-3 py-1.5 rounded-xl bg-indigo-500/75 hover:bg-indigo-500 text-white text-xs font-medium disabled:opacity-40 cursor-pointer"
                >
                  添加
                </button>
              </form>
            </section>

            {/* Proactive Life Controls */}
            <section className="starlight-card rounded-2xl p-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-amber-300" />
                  主动陪伴与贴心提醒
                </span>
                <ToggleSwitch
                  checked={config.proactiveEnabled}
                  onChange={(v) => void patchConfig({ proactiveEnabled: v })}
                />
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-xs">
                  <span className="text-indigo-200/85">主动观察 / 搭话间隔</span>
                  <span className="font-mono-num text-indigo-100">{config.proactiveIntervalMin} 分钟</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={30}
                  step={1}
                  value={config.proactiveIntervalMin}
                  onChange={(e) => void patchConfig({ proactiveIntervalMin: Number(e.target.value) })}
                  className="starlight-slider"
                />
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-xs">
                  <span className="text-indigo-200/85">连续专注喝水/伸展提醒</span>
                  <span className="font-mono-num text-indigo-100">{config.focusReminderMinutes} 分钟</span>
                </div>
                <input
                  type="range"
                  min={15}
                  max={120}
                  step={5}
                  value={config.focusReminderMinutes}
                  onChange={(e) => void patchConfig({ focusReminderMinutes: Number(e.target.value) })}
                  className="starlight-slider"
                />
              </div>

              <div className="flex items-center justify-between text-xs pt-1 border-t border-indigo-200/10">
                <span className="text-indigo-200/85 flex items-center gap-1.5">
                  <Moon className="w-3.5 h-3.5 text-purple-300" />
                  勿扰模式（暂停一切主动气泡）
                </span>
                <ToggleSwitch
                  checked={config.doNotDisturb}
                  onChange={(v) => void patchConfig({ doNotDisturb: v })}
                />
              </div>

              <div className="space-y-2 pt-1 border-t border-indigo-200/10">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-indigo-200/85 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-indigo-300" />
                    夜间安静时段
                  </span>
                  <ToggleSwitch
                    checked={config.quietHoursEnabled}
                    onChange={(v) => void patchConfig({ quietHoursEnabled: v })}
                  />
                </div>
                {config.quietHoursEnabled && (
                  <div className="flex items-center gap-2 text-xs text-indigo-200">
                    <select
                      value={config.quietHoursStart}
                      onChange={(e) => void patchConfig({ quietHoursStart: Number(e.target.value) })}
                      className="rounded-lg bg-indigo-950/75 border border-indigo-200/18 px-2 py-1 font-mono-num"
                    >
                      {Array.from({ length: 24 }, (_, h) => (
                        <option key={h} value={h} className="bg-[#0d1020]">
                          {String(h).padStart(2, '0')}:00
                        </option>
                      ))}
                    </select>
                    <span>至次日</span>
                    <select
                      value={config.quietHoursEnd}
                      onChange={(e) => void patchConfig({ quietHoursEnd: Number(e.target.value) })}
                      className="rounded-lg bg-indigo-950/75 border border-indigo-200/18 px-2 py-1 font-mono-num"
                    >
                      {Array.from({ length: 24 }, (_, h) => (
                        <option key={h} value={h} className="bg-[#0d1020]">
                          {String(h).padStart(2, '0')}:00
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </section>
          </div>
        )}

        {/* ================= TAB 4: MODEL & SETTINGS ================= */}
        {tab === 'settings' && (
          <div className="flex-1 overflow-y-auto starlight-scroll p-4 space-y-4">
            {/* 1. Gemini 4 Hydrogen API Card */}
            <section className="starlight-card rounded-2xl p-4 space-y-3.5 border-indigo-300/25">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-purple-300" />
                  <h2 className="text-sm font-semibold text-white">Gemini 4 Hydrogen 大脑连接</h2>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${
                    apiConfigured
                      ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/35'
                      : 'bg-amber-500/20 text-amber-200 border-amber-400/35'
                  }`}
                >
                  {apiConfigured
                    ? config.apiProvider === 'acp'
                      ? 'ACP 就绪'
                      : 'API 已配置'
                    : '离线模式'}
                </span>
              </div>

              {/* Provider Toggle */}
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-indigo-950/65 border border-indigo-200/12">
                {(
                  [
                    { id: 'acp', label: 'ACP 本地协议' },
                    { id: 'gemini-native', label: 'Gemini 原生 API' },
                    { id: 'openai-compatible', label: 'OpenAI 兼容站' },
                  ] as const
                ).map((p) => {
                  const active = config.apiProvider === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        if (p.id === 'acp') {
                          void patchConfig({ apiProvider: 'acp' });
                          return;
                        }
                        const nextBase =
                          p.id === 'gemini-native'
                            ? 'https://generativelanguage.googleapis.com'
                            : baseUrlDraft === 'https://generativelanguage.googleapis.com'
                              ? 'https://api.openai.com'
                              : baseUrlDraft;
                        setBaseUrlDraft(nextBase);
                        void patchConfig({ apiProvider: p.id as ApiProviderMode, baseUrl: nextBase });
                      }}
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-medium transition cursor-pointer ${
                        active
                          ? 'bg-indigo-500/35 text-white border border-indigo-300/40'
                          : 'text-indigo-300/75 hover:text-white'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>

              {/* ACP Settings */}
              {config.apiProvider === 'acp' && (
                <div className="space-y-2 p-2.5 rounded-xl bg-indigo-950/55 border border-indigo-200/15">
                  <div className="text-[11px] text-emerald-200/90 leading-relaxed">
                    通过本地 ACP（Agent Client Protocol）stdio 协议驱动，无需填写 API Key。默认调用 <code className="px-1 rounded bg-white/10">agy acp --stdio</code>。
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-indigo-200/85 block">ACP 命令</label>
                      <input
                        type="text"
                        value={acpCommandDraft}
                        onChange={(e) => setAcpCommandDraft(e.target.value)}
                        placeholder="agy"
                        className="w-full px-3 py-1.5 rounded-xl bg-indigo-950/75 border border-indigo-200/18 text-xs font-mono-num text-white placeholder:text-indigo-300/40 focus:outline-none focus:border-purple-400/60"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-indigo-200/85 block">启动参数</label>
                      <input
                        type="text"
                        value={acpArgsDraft}
                        onChange={(e) => setAcpArgsDraft(e.target.value)}
                        placeholder="acp --stdio"
                        className="w-full px-3 py-1.5 rounded-xl bg-indigo-950/75 border border-indigo-200/18 text-xs font-mono-num text-white placeholder:text-indigo-300/40 focus:outline-none focus:border-purple-400/60"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-indigo-200/85 block">ACP 模型 ID（可选，留空使用默认）</label>
                    <div className="flex gap-1.5">
                      <select value={acpModelDraft}
                        onChange={(e) => setAcpModelDraft(e.target.value)}
                        aria-label="选择 ACP 模型"
                        className="min-w-0 flex-1 px-3 py-1.5 rounded-xl bg-indigo-950/75 border border-indigo-200/18 text-xs text-white focus:outline-none focus:border-purple-400/60">
                        <option value="">使用 ACP 默认模型（留空）</option>
                        {acpModelDraft && !acpModels.some((model) => model.modelId === acpModelDraft) && <option value={acpModelDraft}>{acpModelDraft}（自定义）</option>}
                        {acpModels.map((model) => <option key={model.modelId} value={model.modelId}>{model.name}</option>)}
                      </select>
                      <button type="button" title="刷新模型列表" aria-label="刷新模型列表" disabled={loadingAcpModels}
                        onClick={() => void loadAcpModels(acpCommandDraft, acpArgsDraft, true)}
                        className="w-8 h-8 shrink-0 rounded-xl bg-indigo-950/75 border border-indigo-200/18 text-indigo-200 hover:bg-indigo-500/20 disabled:opacity-50 flex items-center justify-center cursor-pointer">
                        <RefreshCw className={`w-3.5 h-3.5 ${loadingAcpModels ? 'animate-spin' : ''}`} />
                      </button>
                    </div>
                    <div className="text-[10px] text-indigo-300/75" role="status">{loadingAcpModels ? '正在读取模型列表…' : acpModelsLoaded ? `已读取 ${acpModels.length} 个模型` : '模型列表暂不可用，可手动输入'}</div>
                    <input
                      type="text"
                      value={acpModelDraft}
                      onChange={(e) => setAcpModelDraft(e.target.value)}
                      placeholder="例如 gemini-helium-medium（留空自动使用 ACP 默认模型）"
                      className="w-full px-3 py-1.5 rounded-xl bg-indigo-950/75 border border-indigo-200/18 text-xs font-mono-num text-white placeholder:text-indigo-300/40 focus:outline-none focus:border-purple-400/60"
                    />
                  </div>
                </div>
              )}

              {/* API Key Input */}
              {config.apiProvider !== 'acp' && (
              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-indigo-200/85 block">API Key</label>
                <div className="flex gap-1.5">
                  <div className="relative flex-1">
                    <input
                      type={showApiKey ? 'text' : 'password'}
                      value={apiKeyDraft}
                      onChange={(e) => setApiKeyDraft(e.target.value)}
                      placeholder={
                        config.apiProvider === 'gemini-native'
                          ? 'AIzaSy...（Google AI Studio Key）'
                          : 'sk-...（中转站 Bearer Key）'
                      }
                      className="w-full pr-9 pl-3 py-2 rounded-xl bg-indigo-950/75 border border-indigo-200/18 text-xs font-mono-num text-white placeholder:text-indigo-300/40 focus:outline-none focus:border-purple-400/60"
                    />
                    <button
                      type="button"
                      onClick={() => setShowApiKey((v) => !v)}
                      title={showApiKey ? '隐藏 Key' : '显示 Key'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-indigo-300/70 hover:text-white cursor-pointer"
                    >
                      {showApiKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  {apiKeyDraft && (
                    <button
                      type="button"
                      onClick={() => {
                        setApiKeyDraft('');
                        void patchConfig({ apiKey: '' }, '已清空 API Key');
                      }}
                      className="px-2.5 rounded-xl bg-rose-500/15 border border-rose-400/30 text-rose-200 text-xs hover:bg-rose-500/25 cursor-pointer"
                    >
                      清除
                    </button>
                  )}
                </div>
              </div>
              )}

              {/* Model Presets + Custom Input */}
              {config.apiProvider !== 'acp' && (<>
              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-indigo-200/85 block">模型 ID</label>
                <div className="flex flex-wrap gap-1.5">
                  {MODEL_PRESETS.map((mp) => {
                    const active = modelDraft === mp.id;
                    return (
                      <button
                        key={mp.id}
                        type="button"
                        onClick={() => {
                          setModelDraft(mp.id);
                          void patchConfig({ model: mp.id });
                        }}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-mono-num transition cursor-pointer ${
                          active
                            ? 'bg-gradient-to-r from-indigo-500/35 to-purple-500/35 border-purple-300/55 text-white shadow-[0_0_12px_rgba(183,148,246,0.25)]'
                            : 'bg-indigo-950/60 border-indigo-200/15 text-indigo-200/80 hover:bg-indigo-500/20'
                        }`}
                      >
                        <span>{mp.label}</span>
                        <span className="px-1 py-0.2 rounded bg-white/10 text-[9px] font-sans">
                          {mp.badge}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  value={modelDraft}
                  onChange={(e) => setModelDraft(e.target.value)}
                  placeholder="自定义模型 ID（默认 gemini-4-hydrogen）"
                  className="w-full px-3 py-1.5 rounded-xl bg-indigo-950/70 border border-indigo-200/15 text-xs font-mono-num text-white focus:outline-none focus:border-purple-400/60"
                />
              </div>

              {/* Thinking Level Segmented Control */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-indigo-200/85 block">
                  Thinking Level 思考深度
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'low', title: 'low', desc: '推荐·极速低耗' },
                      { id: 'medium', title: 'medium', desc: '均衡自然' },
                      { id: 'high', title: 'high', desc: '深度推理' },
                    ] as const
                  ).map((lvl) => {
                    const active = config.thinkingLevel === lvl.id;
                    return (
                      <button
                        key={lvl.id}
                        type="button"
                        onClick={() => void patchConfig({ thinkingLevel: lvl.id as ThinkingLevel })}
                        className={`py-1.5 px-2 rounded-xl border text-center transition cursor-pointer ${
                          active
                            ? 'bg-indigo-500/30 border-indigo-300/50 text-white'
                            : 'bg-indigo-950/55 border-indigo-200/12 text-indigo-300/80 hover:bg-indigo-500/15'
                        }`}
                      >
                        <div className="text-xs font-mono-num font-semibold">{lvl.title}</div>
                        <div className="text-[9.5px] opacity-75">{lvl.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Base URL Override */}
              </>)}
              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-indigo-200/85 block">
                  Base URL（反代 / 中转站地址）
                </label>
                <input
                  type="text"
                  value={baseUrlDraft}
                  onChange={(e) => setBaseUrlDraft(e.target.value)}
                  placeholder="https://generativelanguage.googleapis.com"
                  className="w-full px-3 py-1.5 rounded-xl bg-indigo-950/70 border border-indigo-200/15 text-xs font-mono-num text-indigo-100 focus:outline-none focus:border-purple-400/60"
                />
              </div>

              {/* Save + Test API Row */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void handleSaveModelSettings()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-500/80 hover:bg-indigo-500 text-white text-xs font-medium transition cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  保存连接配置
                </button>
                <button
                  type="button"
                  disabled={testingApi}
                  onClick={() => void handleTestApi()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gradient-to-r from-purple-500/85 to-pink-500/85 hover:brightness-110 text-white text-xs font-medium disabled:opacity-50 transition cursor-pointer"
                >
                  {testingApi ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Zap className="w-3.5 h-3.5" />
                  )}
                  测试 API 连接
                </button>
              </div>

              {apiTestResult && (
                <div
                  className={`rounded-xl p-3 border text-xs space-y-1 ${
                    apiTestResult.ok
                      ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-100'
                      : 'bg-rose-500/15 border-rose-400/35 text-rose-100'
                  }`}
                >
                  <div className="flex items-center justify-between font-medium">
                    <span className="inline-flex items-center gap-1.5">
                      {apiTestResult.ok ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                      {apiTestResult.ok ? '星辉连接成功！' : '连接测试未通过'}
                    </span>
                    <span className="font-mono-num text-[11px] opacity-85">
                      {apiTestResult.model} · {apiTestResult.latencyMs} ms
                    </span>
                  </div>
                  {apiTestResult.reply && (
                    <p className="text-indigo-50/95 pt-0.5">“{apiTestResult.reply}”</p>
                  )}
                  {apiTestResult.error && (
                    <p className="text-[11px] text-rose-200/90 break-all">{apiTestResult.error}</p>
                  )}
                </div>
              )}

              {/* Wave 11 API Cost Control & Daily Budget Guard */}
              <div className="pt-2.5 border-t border-indigo-200/12 space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-amber-200 flex items-center gap-1.5">
                    <span>💰 API 成本控制</span>
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10.5px] font-mono-num font-semibold bg-amber-500/18 text-amber-100 border border-amber-300/40">
                    今日 API 调用: {apiUsage.used} /{' '}
                    {(config.dailyApiCallBudget ?? apiUsage.budget) === 0
                      ? '不限'
                      : config.dailyApiCallBudget ?? apiUsage.budget}
                  </span>
                </div>
                {(config.dailyApiCallBudget ?? apiUsage.budget) > 0 && (
                  <div className="w-full h-1.5 rounded-full bg-indigo-950 overflow-hidden border border-indigo-200/10">
                    <div
                      className="h-full bg-gradient-to-r from-emerald-400 via-amber-400 to-rose-400 transition-all duration-300"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round(
                            (apiUsage.used /
                              Math.max(1, config.dailyApiCallBudget ?? apiUsage.budget)) *
                              100
                          )
                        )}%`,
                      }}
                    />
                  </div>
                )}
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="text-indigo-100 font-medium">省流模式 (Cost Saver)</div>
                    <div className="text-[10px] text-indigo-300/70">
                      摸头/换装/窗沿停靠/小游戏/投喂严格 0 费用本地响应，仅对话、看屏与文件分析消耗额度
                    </div>
                  </div>
                  <ToggleSwitch
                    checked={config.apiCostSaverMode !== false}
                    onChange={(v) =>
                      void patchConfig(
                        { apiCostSaverMode: v },
                        v ? '已开启 API 省流模式 💰' : '已关闭 API 省流模式'
                      )
                    }
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="text-indigo-200/85">每日调用上限（0 = 不限）</span>
                  <div className="flex items-center gap-1">
                    {([15, 30, 60, 120, 0] as const).map((cap) => {
                      const active = (config.dailyApiCallBudget ?? 30) === cap;
                      return (
                        <button
                          key={cap}
                          type="button"
                          onClick={() =>
                            void patchConfig(
                              { dailyApiCallBudget: cap },
                              cap === 0 ? '已取消每日 API 上限' : `已设每日 API 上限为 ${cap} 次`
                            )
                          }
                          className={`px-2 py-0.5 rounded-lg border font-mono-num text-[10px] transition cursor-pointer ${
                            active
                              ? 'bg-amber-500/28 border-amber-300/55 text-white'
                              : 'bg-indigo-950/65 border-indigo-200/15 text-indigo-200/80 hover:bg-indigo-500/20'
                          }`}
                        >
                          {cap === 0 ? '不限' : cap}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>

            {/* 2. Fish Audio Dual-Channel Voice & Independent Volume Control Card */}
            <section className="starlight-card rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                  {config.ttsMode === 'off' ? (
                    <VolumeX className="w-4 h-4 text-rose-300" />
                  ) : (
                    <Volume2 className="w-4 h-4 text-sky-300" />
                  )}
                  Fish Audio 语音与独立音量控制
                </span>
                <div className="flex items-center gap-1.5">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${
                      config.ttsMode === 'off'
                        ? 'bg-rose-500/15 text-rose-200 border-rose-400/35'
                        : 'bg-sky-500/20 text-sky-200 border-sky-400/35'
                    }`}
                  >
                    {config.ttsMode === 'off'
                      ? '纯文字静音'
                      : TTS_ENGINE_OPTIONS.find((o) => o.id === config.ttsMode)?.label ?? config.ttsMode}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void handleSelectTtsMode(config.ttsMode === 'off' ? 'fish-audio' : 'off')
                    }
                    className={`px-2.5 py-0.5 rounded-full border text-[10px] font-medium transition cursor-pointer ${
                      config.ttsMode === 'off'
                        ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/30'
                        : 'bg-indigo-950/70 border-indigo-200/20 text-indigo-200 hover:bg-rose-500/20 hover:text-rose-200'
                    }`}
                  >
                    {config.ttsMode === 'off' ? '🔊 开启语音' : '🔇 静音/纯文字'}
                  </button>
                </div>
              </div>

              {/* Always-Visible Row 1: Master Volume */}
              <div className="rounded-xl p-3 bg-gradient-to-r from-indigo-500/15 via-purple-500/12 to-sky-500/12 border border-indigo-300/25 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">🎚️ 主音量 (Master Volume)</span>
                  <span className="font-mono-num text-sky-200 font-semibold">
                    {config.ttsMode === 'off' ? '已静音' : `${Math.round((config.ttsVolume ?? 0.85) * 100)}%`}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  disabled={config.ttsMode === 'off'}
                  value={config.ttsVolume ?? 0.85}
                  onChange={(e) => void patchConfig({ ttsVolume: Number(e.target.value) })}
                  className="starlight-slider disabled:opacity-40"
                />
              </div>

              {/* Always-Visible Row 2: Built-in Local MP3 Voice Channel */}
              <div className="rounded-xl p-3 bg-indigo-950/55 border border-sky-400/20 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-xs font-semibold text-white flex items-center gap-1.5 flex-wrap">
                      <span>🎵 内置台词语音（本地 MP3 · 0 延迟）</span>
                      <span className="px-1.5 py-0.5 rounded-full text-[9.5px] font-medium bg-emerald-500/20 text-emerald-200 border border-emerald-400/30">
                        已本地预载 {ttsBankStatus?.bakedCount ?? 0} 条语音
                        {(ttsBankStatus?.diskCacheCount ?? 0) > 0
                          ? ` + ${ttsBankStatus?.diskCacheCount} 缓存`
                          : ''}
                      </span>
                    </div>
                    <p className="text-[10px] text-indigo-200/70">
                      触摸、换装、脱鞋脱袜、20动作、小游戏、窗口互动等内置台词直接从本地播放，零等待零流量。
                    </p>
                  </div>
                  <ToggleSwitch
                    checked={config.ttsBuiltinEnabled !== false}
                    onChange={(v) => void patchConfig({ ttsBuiltinEnabled: v })}
                  />
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex-1 space-y-1">
                    <div className="flex justify-between text-[10.5px]">
                      <span className="text-indigo-200/80">内置通道音量</span>
                      <span className="font-mono-num text-sky-200">
                        {Math.round((config.ttsBuiltinVolume ?? 0.85) * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      disabled={config.ttsMode === 'off' || config.ttsBuiltinEnabled === false}
                      value={config.ttsBuiltinVolume ?? 0.85}
                      onChange={(e) => void patchConfig({ ttsBuiltinVolume: Number(e.target.value) })}
                      className="starlight-slider disabled:opacity-40"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={testingTts !== null}
                    onClick={() => {
                      setTestingTts('builtin');
                      void playVoiceSample(
                        '唔哇！别扯我星光短裙裙摆啦，会被拉皱的喵！///',
                        undefined,
                        'builtin',
                        true
                      ).finally(() => setTestingTts(null));
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-sky-500/20 border border-sky-400/35 text-[11px] font-medium text-sky-100 hover:bg-sky-500/30 transition cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    {testingTts === 'builtin' ? '播放中…' : '▶ 试听内置'}
                  </button>
                </div>
              </div>

              {/* Always-Visible Row 3: Real-time LLM Fish Audio Synthesis Channel */}
              <div className="rounded-xl p-3 bg-indigo-950/55 border border-pink-400/20 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-xs font-semibold text-white flex items-center gap-1.5 flex-wrap">
                      <span>🗣️ 实时 LLM 语音（Fish Audio 实时合成）</span>
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[9.5px] font-medium border ${
                          config.hasTtsApiKey || ttsBankStatus?.hasTtsApiKey
                            ? 'bg-pink-500/20 text-pink-200 border-pink-400/30'
                            : 'bg-amber-500/15 text-amber-200 border-amber-400/30'
                        }`}
                      >
                        {config.hasTtsApiKey || ttsBankStatus?.hasTtsApiKey
                          ? `${config.ttsModel || 's3-pro-free'} 已就绪`
                          : '待配置 TTS 密钥'}
                      </span>
                    </div>
                    <p className="text-[10px] text-indigo-200/70">
                      自由聊天、看屏幕点评、拖入文件分析等大模型实时生成的回复动态合成朗读；关闭时严格 0 请求。
                    </p>
                  </div>
                  <ToggleSwitch
                    checked={config.ttsRealtimeEnabled !== false}
                    onChange={(v) => void patchConfig({ ttsRealtimeEnabled: v })}
                  />
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex-1 space-y-1">
                    <div className="flex justify-between text-[10.5px]">
                      <span className="text-indigo-200/80">实时通道音量</span>
                      <span className="font-mono-num text-pink-200">
                        {Math.round((config.ttsRealtimeVolume ?? 0.95) * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      disabled={config.ttsMode === 'off' || config.ttsRealtimeEnabled === false}
                      value={config.ttsRealtimeVolume ?? 0.95}
                      onChange={(e) => void patchConfig({ ttsRealtimeVolume: Number(e.target.value) })}
                      className="starlight-slider disabled:opacity-40"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={testingTts !== null}
                    onClick={() => {
                      setTestingTts('realtime');
                      void playVoiceSample(
                        `主人好呀，我是${config.petName}，星光实时语音测试完毕！`,
                        undefined,
                        'realtime',
                        true
                      ).finally(() => setTestingTts(null));
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-pink-500/20 border border-pink-400/35 text-[11px] font-medium text-pink-100 hover:bg-pink-500/30 transition cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    {testingTts === 'realtime' ? '合成中…' : '🎙️ 试听实时'}
                  </button>
                </div>
              </div>

              {/* Expandable Engine Details (Fish Audio s3-pro-free / Reference ID / Other Engines) */}
              <button
                type="button"
                onClick={() => setTtsExpanded((v) => !v)}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-indigo-950/55 border border-indigo-200/12 text-[11px] text-indigo-200/85 hover:text-white hover:bg-indigo-500/15 transition cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5 text-purple-300" />
                  <span>进阶：语音引擎与声线参数配置（Fish Audio / Genie / GPT-SoVITS / CosyVoice / Edge）</span>
                </span>
                {ttsExpanded ? (
                  <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                )}
              </button>

              {ttsExpanded && (
                <div className="space-y-3 pt-1">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {TTS_ENGINE_OPTIONS.map((m) => {
                      const active = config.ttsMode === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => void handleSelectTtsMode(m.id)}
                          className={`py-1.5 px-2 rounded-xl border text-left transition cursor-pointer ${
                            active
                              ? 'bg-sky-500/25 border-sky-400/50 text-white shadow-[0_0_10px_rgba(56,189,248,0.2)]'
                              : 'bg-indigo-950/55 border-indigo-200/12 text-indigo-300/80 hover:bg-indigo-500/15'
                          }`}
                        >
                          <div className="text-[11px] font-medium truncate">{m.label}</div>
                          <div className="text-[9.5px] opacity-70 truncate">{m.tag}</div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Engine-Specific Configuration Fields */}
                  {config.ttsMode !== 'off' && (
                    <div className="space-y-2.5 rounded-xl bg-indigo-950/45 border border-indigo-200/12 p-3">
                      {(config.ttsMode === 'fish-audio' || config.ttsMode === 'openai-tts') && (
                        <div className="space-y-1">
                          <label className="text-[11px] text-indigo-200/80 block">
                            TTS API Key {config.hasTtsApiKey ? '（已安全保存在 secrets.local.json）' : ''}
                          </label>
                          <div className="relative">
                            <input
                              type={showTtsApiKey ? 'text' : 'password'}
                              value={ttsApiKeyDraft}
                              onChange={(e) => setTtsApiKeyDraft(e.target.value)}
                              placeholder={
                                config.ttsMode === 'fish-audio'
                                  ? config.hasTtsApiKey
                                    ? '已配置 Fish Audio 密钥（留空保持不变）'
                                    : 'Fish Audio API Key'
                                  : 'SiliconFlow / OpenAI TTS Bearer Key'
                              }
                              className="w-full pr-9 pl-3 py-1.5 rounded-xl bg-indigo-950/75 border border-indigo-200/18 text-xs font-mono-num text-white placeholder:text-indigo-300/40"
                            />
                            <button
                              type="button"
                              onClick={() => setShowTtsApiKey((v) => !v)}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-indigo-300/70 hover:text-white cursor-pointer"
                            >
                              {showTtsApiKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            </button>
                          </div>
                        </div>
                      )}

                      {(config.ttsMode === 'fish-audio' ||
                        config.ttsMode === 'genie-tts' ||
                        config.ttsMode === 'gpt-sovits' ||
                        config.ttsMode === 'openai-tts') && (
                        <div className="space-y-1">
                          <label className="text-[11px] text-indigo-200/80 block">服务地址 (Base URL)</label>
                          <input
                            type="text"
                            value={ttsBaseUrlDraft}
                            onChange={(e) => setTtsBaseUrlDraft(e.target.value)}
                            placeholder="https://api.fish.audio 或 http://127.0.0.1:8000"
                            className="w-full px-3 py-1.5 rounded-xl bg-indigo-950/75 border border-indigo-200/18 text-xs font-mono-num text-indigo-100"
                          />
                        </div>
                      )}

                      {(config.ttsMode === 'fish-audio' || config.ttsMode === 'openai-tts') && (
                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-1">
                            <label className="text-[11px] text-indigo-200/80 block">模型 ID</label>
                            <input
                              type="text"
                              value={ttsModelDraft}
                              onChange={(e) => setTtsModelDraft(e.target.value)}
                              placeholder={config.ttsMode === 'fish-audio' ? 's3-pro-free' : 'FunAudioLLM/CosyVoice2-0.5B'}
                              className="w-full px-2.5 py-1.5 rounded-xl bg-indigo-950/75 border border-indigo-200/18 text-xs font-mono-num text-indigo-100"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[11px] text-indigo-200/80 block">
                              {config.ttsMode === 'fish-audio' ? '声线 Reference ID' : '音色 Voice ID'}
                            </label>
                            <input
                              type="text"
                              value={ttsReferenceIdDraft}
                              onChange={(e) => setTtsReferenceIdDraft(e.target.value)}
                              placeholder="your-fish-audio-reference-id"
                              className="w-full px-2.5 py-1.5 rounded-xl bg-indigo-950/75 border border-indigo-200/18 text-xs font-mono-num text-indigo-100"
                            />
                          </div>
                        </div>
                      )}

                      {config.ttsMode === 'fish-audio' && (
                        <div className="flex items-center justify-between text-xs pt-0.5">
                          <span className="text-indigo-200/85">自动注入情绪标签 ([excited]/[whisper]/[sigh])</span>
                          <ToggleSwitch
                            checked={config.ttsEmotionTags !== false}
                            onChange={(v) => void patchConfig({ ttsEmotionTags: v })}
                          />
                        </div>
                      )}

                      {config.ttsMode === 'genie-tts' && (
                        <div className="space-y-1">
                          <label className="text-[11px] text-indigo-200/80 block">角色名称 (character_name)</label>
                          <input
                            type="text"
                            value={ttsReferenceIdDraft}
                            onChange={(e) => setTtsReferenceIdDraft(e.target.value)}
                            placeholder="gemini"
                            className="w-full px-3 py-1.5 rounded-xl bg-indigo-950/75 border border-indigo-200/18 text-xs font-mono-num text-indigo-100"
                          />
                        </div>
                      )}

                      {config.ttsMode === 'gpt-sovits' && (
                        <>
                          <div className="space-y-1">
                            <label className="text-[11px] text-indigo-200/80 block">参考音频路径 (ref_audio_path)</label>
                            <input
                              type="text"
                              value={ttsRefAudioPathDraft}
                              onChange={(e) => setTtsRefAudioPathDraft(e.target.value)}
                              placeholder="C:\path\to\ref_voice.wav"
                              className="w-full px-3 py-1.5 rounded-xl bg-indigo-950/75 border border-indigo-200/18 text-xs font-mono-num text-indigo-100"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[11px] text-indigo-200/80 block">参考音频文本 (prompt_text)</label>
                            <input
                              type="text"
                              value={ttsPromptTextDraft}
                              onChange={(e) => setTtsPromptTextDraft(e.target.value)}
                              placeholder="参考音频中说的一句话…"
                              className="w-full px-3 py-1.5 rounded-xl bg-indigo-950/75 border border-indigo-200/18 text-xs text-indigo-100"
                            />
                          </div>
                        </>
                      )}

                      {config.ttsMode === 'edge-tts' && (
                        <div className="space-y-1">
                          <label className="text-[11px] text-indigo-200/80 block">Edge 神经音色</label>
                          <select
                            value={config.ttsVoice}
                            onChange={(e) => void patchConfig({ ttsVoice: e.target.value })}
                            className="w-full rounded-xl bg-indigo-950/75 border border-indigo-200/18 px-3 py-1.5 text-xs text-indigo-100"
                          >
                            {TTS_VOICE_OPTIONS.map((v) => (
                              <option key={v.id} value={v.id} className="bg-[#0d1020]">
                                {v.name} ({v.id})
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      <div className="space-y-1 pt-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-indigo-200/80">语速</span>
                          <span className="font-mono-num">{config.ttsRate.toFixed(2)}x</span>
                        </div>
                        <input
                          type="range"
                          min={0.7}
                          max={1.5}
                          step={0.05}
                          value={config.ttsRate}
                          onChange={(e) => void patchConfig({ ttsRate: Number(e.target.value) })}
                          className="starlight-slider"
                        />
                      </div>

                      {config.ttsMode !== 'edge-tts' && config.ttsMode !== 'web-speech' && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => void handleSaveTtsSettings()}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-500/80 hover:bg-indigo-500 text-white text-xs font-medium transition cursor-pointer"
                          >
                            <Save className="w-3.5 h-3.5" />
                            保存语音配置
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* 2b. Real Multi-Silhouette Wardrobe & Autonomous Outfit Engine */}
            <section className="starlight-card rounded-2xl p-4 space-y-3 border-pink-300/20">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                  <Shirt className="w-4 h-4 text-pink-300" />
                  <span>星光真实换装衣橱 (Real Wardrobe)</span>
                </div>
                <span className="px-2 py-0.5 rounded-full text-[10px] bg-pink-500/20 text-pink-200 border border-pink-400/30">
                  {wardrobeManifest.outfits.length} 套真实服饰
                </span>
              </div>
              <p className="text-[10.5px] text-indigo-300/75 leading-relaxed">
                {wardrobeManifest.outfits.length} 套真实廓形实装（非换色！），全面适配所有动作、姿态、表情与配饰；默认由你亲手为她换装，每次换装她都会立刻感知并开心回应。
              </p>

              {/* Manual-First Wardrobe Controls (Optional Autonomous Toggle defaults OFF!) */}
              <div className="rounded-xl bg-indigo-950/65 border border-purple-300/22 p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="text-indigo-50 font-medium flex items-center gap-1.5">
                      <span>✨ 自主按场景换装</span>
                      <span
                        className={`px-1.5 py-0.2 rounded-full text-[9.5px] border ${
                          Boolean(config.autoOutfitEnabled)
                            ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/35'
                            : 'bg-slate-600/25 text-slate-300 border-slate-500/30'
                        }`}
                      >
                        {Boolean(config.autoOutfitEnabled) ? '自动 ON' : '手动换装 (默认)'}
                      </span>
                    </div>
                    <p className="text-[10px] text-indigo-300/70 mt-0.5">
                      默认关闭不乱换你的穿搭；手动换装时她永远知道自己穿着哪一套（0 费用即时反馈）
                    </p>
                  </div>
                  <ToggleSwitch
                    checked={Boolean(config.autoOutfitEnabled)}
                    onChange={(v) => {
                      setWardrobeState(patchWardrobeState({ autoByContext: v }));
                      void patchConfig(
                        { autoOutfitEnabled: v },
                        v ? '已开启 Gemini娘 自主按场景换装 ✨' : '已切换为手动换装（始终保留你的穿搭）'
                      );
                    }}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void handleAutonomousOutfitPick()}
                  className="w-full py-1.5 px-3 rounded-xl bg-gradient-to-r from-indigo-500/30 via-purple-500/30 to-pink-500/25 border border-purple-300/40 text-[11px] font-medium text-white hover:brightness-115 flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <span>🎲 让 {config.petName} 自己挑一套</span>
                </button>
              </div>

              {/* 6 Real Outfit Cards with Full-Body Mini Thumbnails */}
              <div className="grid grid-cols-2 gap-2">
                {wardrobeManifest.outfits.map((outfit) => {
                  const active = effectiveOutfitId === outfit.id;
                  const thumbSrc = outfit.thumbnail || outfit.texturePath || './characters/ai-gemini/avatar.png';
                  return (
                    <button
                      key={outfit.id}
                      type="button"
                      onClick={() => void handleSelectConsoleOutfit(outfit.id)}
                      className={`p-2 rounded-xl border text-left transition cursor-pointer flex items-center gap-2.5 ${
                        active
                          ? 'bg-gradient-to-br from-indigo-500/32 via-purple-500/26 to-pink-500/22 border-purple-300/60 text-white shadow-[0_0_14px_rgba(183,148,246,0.28)]'
                          : 'bg-indigo-950/55 border-indigo-200/12 text-indigo-200/90 hover:bg-indigo-500/15'
                      }`}
                    >
                      <div className="w-11 h-14 rounded-lg bg-[#141830]/90 border border-indigo-200/20 overflow-hidden shrink-0 flex items-center justify-center p-0.5">
                        <img
                          src={thumbSrc}
                          alt={outfit.nameZh}
                          className="w-full h-full object-contain"
                          loading="lazy"
                        />
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-1">
                          <span className="text-[11.5px] font-semibold truncate">{outfit.nameZh}</span>
                          {active && (
                            <span className="w-1.5 h-1.5 rounded-full bg-pink-400 shrink-0 shadow-[0_0_6px_#f472b6]" />
                          )}
                        </div>
                        <div className="text-[9.5px] text-indigo-300/80 truncate">
                          {outfit.tagline || outfit.name}
                        </div>
                        {outfit.sceneHint && (
                          <div className="text-[9px] text-purple-200/75 truncate">
                            ✦ {outfit.sceneHint}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-1.5 pt-1 border-t border-indigo-200/10">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-indigo-200/85">
                    ✨ 全套装通用 · 实时可拆卸星光配饰
                  </span>
                  <span className="text-[9.5px] text-emerald-300/85">全8装扮 & 姿态即时生效</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {wardrobeManifest.accessories.map((acc) => {
                    const on = Boolean(wardrobeState.accessories[acc.partId]);
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => handleToggleConsoleAccessory(acc.partId, acc.nameZh)}
                        title={acc.description || acc.nameZh}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-medium transition cursor-pointer ${
                          on
                            ? 'bg-pink-500/22 border-pink-400/45 text-white'
                            : 'bg-indigo-950/60 border-indigo-200/15 text-indigo-300/80 hover:bg-indigo-500/15'
                        }`}
                      >
                        <span>{acc.icon || '✦'}</span>
                        <span>{acc.nameZh}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* 3. Persona & Visuals Card */}
            <section className="starlight-card rounded-2xl p-4 space-y-3">
              <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-pink-300" />
                人设定制与视觉物理
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-[11px] text-indigo-200/80 block">对你的称呼</label>
                  <input
                    type="text"
                    value={userNameDraft}
                    onChange={(e) => setUserNameDraft(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-xl bg-indigo-950/70 border border-indigo-200/15 text-xs text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-indigo-200/80 block">伙伴名字</label>
                  <input
                    type="text"
                    value={petNameDraft}
                    onChange={(e) => setPetNameDraft(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-xl bg-indigo-950/70 border border-indigo-200/15 text-xs text-white"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-indigo-200/80 block">补充人设提示词（可选）</label>
                <textarea
                  rows={2}
                  value={personaDraft}
                  onChange={(e) => setPersonaDraft(e.target.value)}
                  placeholder="例如：聊技术时简明犀利，平时像温柔元气的同桌猫娘…"
                  className="w-full px-3 py-1.5 rounded-xl bg-indigo-950/70 border border-indigo-200/15 text-xs text-white placeholder:text-indigo-300/40 resize-none"
                />
              </div>

              <button
                type="button"
                onClick={() => void handleSavePersona()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-500/75 hover:bg-indigo-500 text-white text-xs font-medium cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                保存人设
              </button>

              <div className="space-y-2.5 pt-2 border-t border-indigo-200/10 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-indigo-100 font-medium">笔记本智能节能降帧 (Eco Mode)</div>
                    <div className="text-[10px] text-indigo-300/70">
                      日常流畅 60FPS，深度静置 &gt;45 秒轻降 30FPS 省电降温，触碰瞬间满帧
                    </div>
                  </div>
                  <ToggleSwitch
                    checked={config.ecoMode ?? true}
                    onChange={(v) =>
                      void patchConfig(
                        { ecoMode: v },
                        v ? '已开启智能节能模式 (深度静置 30FPS / 互动 60FPS)' : '已切换为全时 60FPS 渲染'
                      )
                    }
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-indigo-200/85">星光四芒星粒子与互动特效</span>
                  <ToggleSwitch
                    checked={config.showVfxParticles}
                    onChange={(v) => void patchConfig({ showVfxParticles: v })}
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-indigo-200/85">全局鼠标视线追踪</span>
                  <ToggleSwitch
                    checked={config.gazeFollowGlobalCursor}
                    onChange={(v) => void patchConfig({ gazeFollowGlobalCursor: v })}
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-indigo-200/85">锁定鼠标穿透（按住 Ctrl 临时交互）</span>
                  <ToggleSwitch
                    checked={config.clickThroughLocked}
                    onChange={(v) => {
                      bridge.setClickThroughLocked(v);
                      void patchConfig({ clickThroughLocked: v });
                    }}
                  />
                </div>
                <div className="space-y-1 pt-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-indigo-200/80">桌宠缩放比例</span>
                    <span className="font-mono-num">{Math.round((config.petScale || 1) * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.65}
                    max={1.45}
                    step={0.05}
                    value={config.petScale || 1}
                    onChange={(e) => void patchConfig({ petScale: Number(e.target.value) })}
                    className="starlight-slider"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    bridge.resetBounds();
                    flashToast('已重置桌宠窗口位置');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-950/75 border border-indigo-200/18 text-indigo-200 hover:text-white hover:bg-indigo-500/20 transition cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  重置桌宠窗口位置
                </button>
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
};

/* --- Reusable Micro Components --- */

const ToggleSwitch: React.FC<{ checked: boolean; onChange: (next: boolean) => void }> = ({
  checked,
  onChange,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className={`relative w-10 h-5.5 rounded-full transition-colors cursor-pointer shrink-0 ${
      checked
        ? 'bg-gradient-to-r from-indigo-500 to-purple-500 shadow-[0_0_12px_rgba(139,149,246,0.5)]'
        : 'bg-indigo-950/90 border border-indigo-200/20'
    }`}
  >
    <span
      className={`block w-4 h-4 rounded-full bg-white shadow transition-transform ${
        checked ? 'translate-x-5' : 'translate-x-0.5'
      }`}
    />
  </button>
);

const QuickChip: React.FC<{ label: string; disabled?: boolean; onClick: () => void }> = ({
  label,
  disabled,
  onClick,
}) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className="px-2.5 py-1 rounded-full bg-indigo-950/75 border border-indigo-200/15 text-[11px] text-indigo-100 hover:bg-indigo-500/25 hover:border-purple-300/40 whitespace-nowrap transition disabled:opacity-45 cursor-pointer shrink-0"
  >
    {label}
  </button>
);

const MetricBox: React.FC<{ label: string; value: string; accent: string }> = ({
  label,
  value,
  accent,
}) => (
  <div className="rounded-xl bg-indigo-950/60 border border-indigo-200/12 px-2 py-2">
    <div className={`text-xs font-bold font-mono-num ${accent}`}>{value}</div>
    <div className="text-[10px] text-indigo-300/70 mt-0.5 truncate">{label}</div>
  </div>
);

const SubTabButton: React.FC<{
  active: boolean;
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}> = ({ active, icon, label, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-[11px] font-medium transition cursor-pointer ${
      active
        ? 'bg-indigo-500/35 text-white border border-indigo-300/35'
        : 'text-indigo-300/75 hover:text-white'
    }`}
  >
    {icon}
    <span className="truncate">{label}</span>
  </button>
);
