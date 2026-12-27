export type ExpressionId =
  | 'default'
  | 'happy'
  | 'focused'
  | 'amused'
  | 'sleepy'
  | 'shy'
  | 'surprised'
  | 'smug'
  | 'love'
  | 'curious'
  | 'pouty'
  | 'coding'
  | 'proud'
  | 'starry_burst'
  | 'teasing';

export type BehaviorId =
  | 'curious_gaze'
  | 'idle_daydream'
  | 'happy_bounce'
  | 'petting_enjoy'
  | 'screen_peek'
  | 'stretching'
  | 'dozing_off'
  | 'playful_tease'
  | 'shy_fidget'
  | 'coding_cheer'
  | 'thinking_spark'
  | 'speaking_animate'
  | 'startled_jump'
  | 'privacy_hide';

export type HitZoneId =
  | 'star_pin'
  | 'ears'
  | 'head'
  | 'nose'
  | 'mouth'
  | 'cheek'
  | 'chin'
  | 'arms'
  | 'hands'
  | 'chest'
  | 'belly'
  | 'body'
  | 'tail'
  | 'thigh'
  | 'calf'
  | 'feet';

export type ActivityCalmness = 'calm' | 'normal' | 'lively';

export type ActionCategoryId = 'greet' | 'cute' | 'perform' | 'cozy';

export type ActionId =
  | 'wave'
  | 'curtsy_bow'
  | 'happy_jump'
  | 'idol_dance'
  | 'cat_stretch'
  | 'magic_cast'
  | 'shy_wiggle'
  | 'wink_pose'
  | 'pout_huff'
  | 'sleepy_nod'
  | 'surprised_jump'
  | 'screen_peek'
  | 'dizzy_shake'
  | 'starlight_float'
  | 'heart_kiss'
  | 'cat_groom'
  | 'peekaboo'
  | 'ear_wiggle'
  | 'spin_twirl'
  | 'blowing_bubbles';

export type VfxKind =
  | 'none'
  | 'stars'
  | 'hearts'
  | 'zzz'
  | 'sparkle'
  | 'starburst'
  | 'music'
  | 'exclamation'
  | 'blush'
  | 'magic'
  | 'dizzy';

export type AppCategory =
  | 'coding'
  | 'browser'
  | 'video'
  | 'gaming'
  | 'writing'
  | 'chat'
  | 'design'
  | 'system'
  | 'idle';

export type WorldHabitatState =
  | 'grounded'
  | 'strolling'
  | 'flying'
  | 'floating'
  | 'perching'
  | 'edge_peeking'
  | 'watching_top'
  | 'falling'
  | 'dodging'
  | 'music_vibing'
  | 'sleeping_corner'
  | 'cursor_chasing';

export type CircadianPhase =
  | 'dawn'
  | 'morning'
  | 'afternoon'
  | 'evening'
  | 'late_night'
  | 'deep_night';

export type PoseMode =
  | 'standing'
  | 'sit_edge'
  | 'peek_side'
  | 'peek_top'
  | 'sleep_curl'
  | 'grab_dangle'
  | 'float_hover'
  | 'wave_cheer'
  | 'tea_snack'
  | 'study_read'
  | 'loli_sit'
  | 'loli_sit_barefoot'
  | 'stretch_cat'
  | 'fly_dash'
  | 'walk_skip'
  | 'ceiling_swing'
  | 'goofy_tease';

export type PoseReactionKind =
  | 'head_pat_happy'
  | 'cheek_poke_shy'
  | 'chin_purr'
  | 'tail_startle'
  | 'magic_spark'
  | 'dizzy_swirl'
  | 'cheer_hop';

export interface PoseReactionState {
  kind: PoseReactionKind;
  startedAtSec: number;
  durationSec: number;
  dirX?: number;
}

export type MiniGameId = 'rps' | 'fortune';
export type RpsChoice = 'rock' | 'paper' | 'scissors';

export interface MiniGamePayload {
  game: MiniGameId;
  awaitingChoice?: boolean;
  userChoice?: RpsChoice;
  petChoice?: RpsChoice;
  outcome?: 'user_win' | 'pet_win' | 'draw' | 'win' | 'lose';
  result?: 'win' | 'lose' | 'draw';
  userLabel?: string;
  petLabel?: string;
  date?: string;
  rank?: string;
  title?: string;
  luckyColor?: string;
  luckyItem?: string;
  tip?: string;
  blessing?: string;
}

export type MiniGameResult = CompanionReply;

export type OutfitId =
  | 'starlight_idol'
  | 'starlight_hoodie'
  | 'astral_pajamas'
  | 'prism_sailor'
  | 'celestial_maid'
  | 'nebula_winter'
  | 'starlight_barefoot'
  | 'cozy_knit_barefoot';

export interface OutfitChangePayload {
  outfitId: OutfitId | string;
  previousOutfitId?: OutfitId | string;
  autonomous?: boolean;
  reason?: string;
}

export type WorldHabitatCommand =
  | 'stroll'
  | 'perch'
  | 'edge_peek'
  | 'home_corner'
  | 'stand'
  | 'drop_test'
  | 'cursor_caught'
  | 'music_vibe'
  | 'summon_to_cursor'
  | 'sit_window'
  | 'window_loli_sit'
  | 'peek_window'
  | 'watch_top'
  | 'sleep_nap'
  | 'fly_anywhere'
  | 'float_hover'
  | 'wave_cheer'
  | 'tea_snack'
  | 'study_read'
  | 'loli_sit'
  | 'bottom_loli_sit'
  | 'loli_sit_barefoot'
  | 'stretch_cat'
  | 'ceiling_swing'
  | 'goofy_tease'
  | 'sneak_nap'
  | 'taskbar_daydream'
  | 'play_rps'
  | 'draw_fortune'
  | 'approach_cursor'
  | 'window_hop'
  | 'change_outfit'
  | 'reset';

export type WorldEventType =
  | 'floor_collapsed'
  | 'starlight_levitate'
  | 'perch_arrived'
  | 'soft_landing'
  | 'edge_peek_spotted'
  | 'cursor_caught'
  | 'approached_cursor'
  | 'power_ac'
  | 'power_battery'
  | 'low_battery'
  | 'high_load'
  | 'music_started'
  | 'circadian_shift'
  | 'clipboard_offer'
  | 'focus_started'
  | 'focus_midpoint'
  | 'focus_completed'
  | 'affection_level_up'
  | 'summoned_to_cursor'
  | 'reminder_due'
  | 'app_switched'
  | 'outfit_changed'
  | 'auto_privacy_on'
  | 'auto_privacy_off'
  | 'auto_yield_on'
  | 'auto_yield_off'
  | 'tea_break'
  | 'study_companion'
  | 'stretch_suggest'
  | 'auto_diary_written'
  | 'proactive_vision_due'
  | 'evening_diary_due'
  | 'minigame_invite'
  | 'drag_snapped_window'
  | 'window_hopped'
  | 'window_coaster'
  | 'window_minimized'
  | 'close_btn_tease'
  | 'ceiling_swing_started'
  | 'sneak_nap_caught'
  | 'taskbar_daydream'
  | 'goofy_tease_moment'
  | 'bottom_loli_sit';

export interface ProceduralMotionState {
  walkPhase?: number;
  walkAmp?: number;
  sitAmount?: number;
  armRGripWeight?: number;
  squashX?: number;
  squashY?: number;
  facingScale?: number;
}

export interface ReminderItem {
  id: string;
  text: string;
  createdAt: string;
  triggerAt: string;
  completed: boolean;
}

export interface AddReminderPayload {
  text: string;
  triggerAtIso?: string;
  triggerAt?: string;
  minutesFromNow?: number;
  secondsFromNow?: number;
}

export interface AddReminderResult {
  ok: boolean;
  reminder: ReminderItem | null;
  reminders: ReminderItem[];
  snapshot: WorldStateSnapshot | null;
  error?: string;
}

export interface DeleteReminderResult {
  ok: boolean;
  id: string;
  reminders: ReminderItem[];
  snapshot: WorldStateSnapshot | null;
}

export type TreatId = 'dried_fish' | 'star_macaron' | 'iced_americano' | 'starlight_milk';

export type UserFlowState = 'typing_flow' | 'active' | 'relaxed' | 'afk';

export interface FocusTimerSnapshot {
  active: boolean;
  label: string;
  totalSec: number;
  remainingSec: number;
  startedAt: string;
}

export interface VisibleWindowInfo {
  windowId: string;
  appName: string;
  title: string;
  bounds: { x: number; y: number; width: number; height: number };
  isMaximized: boolean;
  isFullscreen: boolean;
}

export interface FocusTimerCommandResult {
  ok: boolean;
  focusTimer: FocusTimerSnapshot | null;
  snapshot: WorldStateSnapshot | null;
  message?: string;
}

export interface FocusTimerStopResult {
  ok: boolean;
  completed: boolean;
  focusTimer: null;
  snapshot: WorldStateSnapshot | null;
  message?: string;
}

export interface ActiveWindowPreviewResult {
  dataUrl: string;
  appName: string;
  windowTitle: string;
  isPrivateApp: boolean;
  cropped: boolean;
  cropBounds: { x: number; y: number; width: number; height: number } | null;
}

export interface ClipboardOffer {
  id: string;
  kind: 'error' | 'code' | 'url' | 'note';
  preview: string;
  fullText: string;
  charCount: number;
  sourceApp: string;
  detectedAt: string;
}

export interface HabitatPayload {
  pose: PoseMode;
  poseAnchorYRatio: number;
  facing: 'left' | 'right';
  state: WorldHabitatState;
  perchedApp: string | null;
  perchedWindowId: string | null;
  edgeSide: 'left' | 'right' | null;
  x: number;
  y: number;
  walkPhase: number;
  flightVelX?: number;
  flightVelY?: number;
}

export interface WorldStateSnapshot {
  state: WorldHabitatState;
  pose?: PoseMode;
  poseAnchorYRatio?: number;
  facing: -1 | 1;
  facingDir?: 'left' | 'right';
  walkPhase: number;
  x: number;
  y: number;
  perchedApp: string | null;
  perchedWindowTitle: string | null;
  perchedWindowId?: string | null;
  edgeSide: 'left' | 'right' | null;
  fallVelocityY: number;
  flightVelX?: number;
  flightVelY?: number;
  freeFlightMode?: boolean;
  autoPrivacyActive?: boolean;
  autoYieldActive?: boolean;
  autoProactiveVision?: boolean;
  autoApproachCursor?: boolean;
  autoPrivacyShield?: boolean;
  autoSmartYield?: boolean;
  autoMiniGames?: boolean;
  activityCalmness?: ActivityCalmness;
  circadianPhase: CircadianPhase;
  circadianLabelZh: string;
  batteryPercent: number | null;
  hasBattery: boolean;
  onAcPower: boolean;
  cpuPercent: number;
  ramPercent: number;
  isMusicVibing: boolean;
  musicHint: string;
  isFullscreenDodging: boolean;
  userDragging: boolean;
  isSneakNapping?: boolean;
  activeClipboardOffer: ClipboardOffer | null;
  userFlowState?: UserFlowState;
  userFlowLabelZh?: string;
  focusTimer?: FocusTimerSnapshot | null;
  reminders?: ReminderItem[];
  activeOutfitId?: OutfitId | string;
  activeOutfitLabelZh?: string;
  autoOutfitEnabled?: boolean;
  lastOutfitChangeAt?: string | null;
  updatedAt: string;
}

export interface WorldEventPayload {
  id: string;
  type: WorldEventType;
  timestamp: string;
  state: WorldHabitatState;
  appName?: string;
  windowTitle?: string;
  category?: AppCategory;
  isMaximized?: boolean;
  isMusicApp?: boolean;
  mediaHint?: string;
  windowId?: string | null;
  edgeSide?: 'left' | 'right' | null;
  isWindowBorder?: boolean;
  windowBorderSide?: 'left' | 'right' | null;
  surface?: 'window' | 'taskbar';
  impactSpeed?: number;
  batteryPercent?: number | null;
  onAcPower?: boolean;
  cpuPercent?: number;
  ramPercent?: number;
  loadReason?: 'cpu' | 'ram' | 'both';
  circadianPhase?: CircadianPhase;
  previousPhase?: CircadianPhase;
  circadianLabelZh?: string;
  offer?: ClipboardOffer;
  label?: string;
  minutes?: number;
  totalSec?: number;
  remainingSec?: number;
  focusTimer?: FocusTimerSnapshot | null;
  focusLabel?: string;
  focusMinutes?: number;
  focusTotalSec?: number;
  focusRemainingSec?: number;
  levelUp?: { level: number; title: string };
  cursorX?: number;
  cursorY?: number;
  reminder?: { id: string; text: string; createdAt: string; triggerAt: string };
  reminderText?: string;
  outfitId?: OutfitId | string;
  previousOutfitId?: OutfitId | string;
  outfitLabelZh?: string;
  reason?: string;
  autonomous?: boolean;
  game?: MiniGameId;
  miniGame?: MiniGameId;
  fromApp?: string;
  toApp?: string;
  edge?: 'top' | 'left' | 'right';
  pose?: PoseMode;
  worldState: WorldStateSnapshot;
}

export interface DroppedFilePayload {
  filePath?: string;
  file?: File;
  fileName: string;
  kind?: 'image' | 'text';
  textContent?: string;
  base64?: string;
  mime?: string;
  sizeBytes?: number;
  blocked?: boolean;
  error?: string;
}

export interface WorldCommandResult {
  ok: boolean;
  state: WorldHabitatState;
  snapshot: WorldStateSnapshot;
  message?: string;
}

export interface AmbientLightingConfig {
  tint?: [number, number, number];
  rimColor?: [number, number, number];
  rimStrength?: number;
}

export interface WardrobeOutfitMeta {
  id: string;
  name: string;
  nameZh: string;
  tagline?: string;
  description?: string;
  accent: string;
  swatches?: string[];
  renderMode?: 'live2d_rig' | 'full_outfit_mesh';
  texturePath?: string;
  thumbnail?: string;
  sceneHint?: string;
  partSrcOverrides: Record<string, string>;
  recommendedAccessories?: Record<string, boolean>;
  ambientLighting?: AmbientLightingConfig | null;
}

export interface WardrobeAccessoryMeta {
  id: string;
  partId: string;
  name: string;
  nameZh: string;
  icon?: string;
  description?: string;
  defaultVisible: boolean;
  autoAction?: ActionId;
  autoMusicVibe?: boolean;
}

export interface WardrobeManifest {
  version?: number;
  characterId?: string;
  defaultOutfitId: string;
  legacyAliases?: Record<string, string>;
  outfits: WardrobeOutfitMeta[];
  accessories: WardrobeAccessoryMeta[];
  autoCircadianRules?: Partial<Record<CircadianPhase, string>>;
  autoAppCategoryRules?: Partial<Record<AppCategory, string>>;
}

export type ThinkingLevel = 'low' | 'medium' | 'high';
export type ApiProviderMode = 'acp' | 'gemini-native' | 'openai-compatible';
export type TtsMode =
  | 'fish-audio'
  | 'genie-tts'
  | 'gpt-sovits'
  | 'openai-tts'
  | 'edge-tts'
  | 'web-speech'
  | 'off';

export type TtsSource = 'builtin' | 'realtime';

export interface TtsSynthesizeOptions {
  expression?: ExpressionId;
  source?: TtsSource;
  forceTest?: boolean;
}

export interface TtsSynthesizeResult {
  audioBase64: string;
  mime: string;
  source?: TtsSource;
  cached?: boolean;
  cacheLayer?: string;
}

export interface TtsBankStatus {
  bakedCount: number;
  diskCacheCount: number;
  builtinEnabled: boolean;
  realtimeEnabled: boolean;
  model: string;
  referenceId: string;
  hasTtsApiKey: boolean;
}

export interface CompanionConfig {
  // Gemini Hydrogen API / ACP Settings
  apiKey: string;
  hasApiKey?: boolean;
  apiProvider: ApiProviderMode;
  baseUrl: string;
  model: string;
  thinkingLevel: ThinkingLevel;
  temperature: number;
  acpCommand?: string;
  acpArgs?: string;
  acpModel?: string;

  // Persona & User Identity
  userName: string;
  petName: string;
  customPersonaPrompt: string;

  // Screen Vision & Privacy
  screenVisionEnabled: boolean;
  screenCaptureIntervalSec: number;
  privacyBlindfold: boolean;
  privacyBlacklist: string[];
  includeScreenInChatByDefault: boolean;

  // Proactive Behavior & Speech
  proactiveEnabled: boolean;
  proactiveIntervalMin: number;
  doNotDisturb: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: number; // 0..23
  quietHoursEnd: number;   // 0..23
  focusReminderMinutes: number;

  // Shared Memory (Enabled by default!)
  sharedMemoryEnabled: boolean;
  sharedMemorySyncPath: string; // Optional external path (e.g. Google Drive AI_Shared_Memory/Master_Memory.md)
  externalSharedMemoryPath?: string;
  cloudMemoryWebhookUrl?: string;
  cloudMemoryWebhookSecret?: string;
  hasCloudMemoryWebhookSecret?: boolean;
  cloudMemoryRcloneRemote?: string;
  autoExtractMemories: boolean;

  // API Cost Control & Daily Budget (Wave 11)
  dailyApiCallBudget?: number;
  apiCostSaverMode?: boolean;

  // Voice & TTS (Fish Audio Dual-Channel: Local Built-in MP3 Bank + Live Real-Time LLM Synthesis)
  ttsMode: TtsMode;
  ttsVoice: string;
  ttsRate: number;
  ttsVolume: number;
  ttsBuiltinEnabled?: boolean;
  ttsRealtimeEnabled?: boolean;
  ttsBuiltinVolume?: number;
  ttsRealtimeVolume?: number;
  ttsApiKey: string;
  hasTtsApiKey?: boolean;
  ttsBaseUrl: string;
  ttsModel: string;
  ttsReferenceId: string;
  ttsRefAudioPath: string;
  ttsPromptText: string;
  ttsEmotionTags: boolean;

  // Pet Visuals & Physics
  petScale: number;
  showVfxParticles: boolean;
  gazeFollowGlobalCursor: boolean;
  clickThroughLocked: boolean;
  ecoMode: boolean;

  // Screen-World-As-Home (Desktop Ecology + Wave 7 Free Flight + Wave 10 Calm Rhythm)
  freeFlightMode?: boolean;
  activityCalmness?: ActivityCalmness;
  worldRoamEnabled: boolean;
  worldPerchEnabled: boolean;
  worldEdgePeekEnabled: boolean;
  worldGravityEnabled: boolean;
  worldCursorPlayEnabled: boolean;
  worldClipboardWatchEnabled: boolean;
  worldSystemEmpathyEnabled: boolean;
  worldMusicVibeEnabled: boolean;
  worldAutoDodgeFullscreen: boolean;
  autoProactiveVision?: boolean;
  autoApproachCursor?: boolean;
  autoPrivacyShield?: boolean;
  autoSmartYield?: boolean;
  autoMiniGames?: boolean;

  // Theme-Consistent Wardrobe (真实换装衣橱 + 自主换装)
  activeOutfitId?: string;
  autoOutfitEnabled?: boolean;
  autoOutfitByContext?: boolean;
  wardrobeAccessories?: Record<string, boolean>;
}

export interface PetVitals {
  mood: number;            // 0..100
  affection: number;       // 0..1000+
  affectionLevel: number;  // 1..10
  affectionTitle: string;
  energy: number;          // 0..100
  curiosity: number;       // 0..100
  boredom: number;         // 0..100
  totalInteractions: number;
  totalChats: number;
  totalScreenObservations: number;
  streakDays: number;
  lastInteractionAt: string;
  lastActiveDate: string;
}

export interface ScreenContext {
  appName: string;
  windowTitle: string;
  category: AppCategory;
  idleSeconds: number;
  continuousFocusMinutes: number;
  isPrivateApp: boolean;
  capturedAt: string;
  lastSummary: string;
  screenshotThumbDataUrl?: string;
  windowBounds?: { x: number; y: number; width: number; height: number } | null;
  isFullscreen?: boolean;
  isMaximized?: boolean;
  isMinimized?: boolean;
  isMusicApp?: boolean;
  mediaHint?: string;
  windowId?: string | null;
  visibleWindows?: VisibleWindowInfo[];
}

export type MemoryCategory = 'profile' | 'preference' | 'project' | 'fact' | 'episode' | 'promise';

export interface MemoryEntry {
  id: string;
  category: MemoryCategory;
  content: string;
  importance: number; // 1..5
  createdAt: string;
  updatedAt: string;
  source: 'chat' | 'vision' | 'manual' | 'shared_import';
  shared: boolean;
  pinned?: boolean;
}

export interface DiaryEntry {
  date: string; // YYYY-MM-DD
  summary: string;
  moodTag: string;
  highlights: string[];
  updatedAt: string;
}

export interface ApiUsageSnapshot {
  date: string;
  used: number;
  budget: number;
  remaining?: number;
  costSaverMode: boolean;
}

export interface CloudSyncStatus {
  mode: 'local_file' | 'webhook' | 'rclone' | 'local_only';
  connected: boolean;
  target: string;
  lastSyncedAt: string | null;
  lastError: string | null;
  appsScriptTemplate: string;
  autoDiscoveredPath?: string;
  rcloneAvailable?: boolean;
}

export interface SharedMemorySnapshot {
  enabled: boolean;
  localPath: string;
  externalSyncPath: string;
  externalSyncConnected: boolean;
  lastSyncedAt: string | null;
  markdown: string;
  entries: MemoryEntry[];
  diaries: DiaryEntry[];
  cloudSyncStatus?: CloudSyncStatus;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  timestamp: string;
  expression?: ExpressionId;
  behavior?: BehaviorId;
  action?: ActionId;
  vfx?: VfxKind;
  thought?: string;
  attachedImageThumb?: string;
  hadScreenContext?: boolean;
  proactiveTrigger?: string;
  memoriesSaved?: string[];
  reminderCreated?: { id: string; text: string; triggerAt: string };
}

export interface CompanionReply {
  id: string;
  speech: string;
  thought?: string;
  expression: ExpressionId;
  behavior: BehaviorId;
  action?: ActionId;
  vfx: VfxKind;
  moodDelta: number;
  affectionDelta: number;
  energyDelta?: number;
  memoriesSaved: string[];
  usedApi: boolean;
  modelUsed: string;
  trigger?: string;
  timestamp: string;
  audioBase64?: string;
  audioMime?: string;
  ttsSource?: TtsSource;
  skipTts?: boolean;
  outfit?: OutfitId | string;
  miniGame?: MiniGamePayload;
  miniGameInvite?: { game: MiniGameId };
  levelUp?: { level: number; title: string };
  reminderCreated?: { id: string; text: string; triggerAt: string };
}

export interface TouchEventPayload {
  zone: HitZoneId;
  action:
    | 'tap'
    | 'double_tap'
    | 'double_click'
    | 'pet_stroke'
    | 'chin_scratch'
    | 'tail_touch'
    | 'cursor_orbit'
    | 'drag_start'
    | 'drag_end';
  intensity?: number;
}

export interface CompanionStateBundle {
  config: CompanionConfig;
  vitals: PetVitals;
  screenContext: ScreenContext;
  memory: SharedMemorySnapshot;
  recentMessages: ChatMessage[];
  apiConfigured: boolean;
  worldState?: WorldStateSnapshot;
  apiUsage?: ApiUsageSnapshot;
}

export interface CursorTickPayload {
  inside: boolean;
  nx: number;
  ny: number;
  ctrlDown?: boolean;
  screenX?: number;
  screenY?: number;
}

export interface GeminiPetBridgeAPI {
  // Window & Transparent Pet Controls
  setMousePassthrough(passthrough: boolean, ctrlUnlockArmed?: boolean): void;
  startDrag(): void;
  dragMove(): void;
  endDrag(): void;
  wheelZoom(deltaY: number): void;
  startResize(): void;
  resizeMove(): void;
  endResize(): void;
  resetBounds(): void;
  setVisible(visible: boolean): void;
  setClickThroughLocked(locked: boolean): void;
  showContextMenu(): void;
  openConsole(tab?: string): void;
  closeConsole(): void;
  closePet(): void;

  // Companion Core State & Config
  listAcpModels(options?: { acpCommand?: string; acpArgs?: string; forceRefresh?: boolean }): Promise<{ ok: boolean; models: { modelId: string; name: string }[]; agentInfo?: { name?: string; version?: string } | null; error?: string | null }>;
  getStateBundle(): Promise<CompanionStateBundle>;
  updateConfig(patch: Partial<CompanionConfig>): Promise<CompanionConfig>;
  testApiConnection(override?: Partial<CompanionConfig>): Promise<{ ok: boolean; latencyMs: number; model: string; reply?: string; error?: string }>;

  // AI Brain Chat & Interactions
  sendChat(payload: {
    text: string;
    includeScreen?: boolean;
    imageBase64?: string;
    imageMime?: string;
  }): Promise<CompanionReply>;
  triggerTouch(payload: TouchEventPayload): Promise<CompanionReply>;
  playMiniGame?(
    game: MiniGameId,
    payload?: { choice?: RpsChoice; userChoice?: RpsChoice } | RpsChoice
  ): Promise<MiniGameResult>;
  triggerScreenObserve(promptHint?: string): Promise<CompanionReply>;
  generateDailyDiary(): Promise<DiaryEntry>;
  clearChatHistory(): Promise<void>;

  // Screen Vision Controls
  getScreenContext(): Promise<ScreenContext>;
  captureScreenPreview(): Promise<{ dataUrl: string; appName: string; windowTitle: string; isPrivateApp: boolean } | null>;

  // Shared Memory Controls
  getSharedMemory(): Promise<SharedMemorySnapshot>;
  addMemory(entry: { category: MemoryCategory; content: string; importance: number; shared?: boolean; pinned?: boolean }): Promise<MemoryEntry>;
  deleteMemory(id: string): Promise<void>;
  saveSharedMemoryMarkdown(markdown: string): Promise<SharedMemorySnapshot>;
  syncSharedMemoryNow(): Promise<{ ok: boolean; message: string; snapshot: SharedMemorySnapshot }>;
  openMemoryFolder(): Promise<void>;
  pickExternalSyncFile(): Promise<string | null>;
  pickExternalMemoryFile?(): Promise<
    | {
        ok?: boolean;
        canceled?: boolean;
        path?: string | null;
        snapshot?: SharedMemorySnapshot;
        message?: string;
      }
    | string
    | null
  >;
  syncCloudMemoryNow?(opts?: {
    direction?: 'both' | 'pull' | 'push';
  }): Promise<{
    ok: boolean;
    message: string;
    mode?: CloudSyncStatus['mode'];
    target?: string;
    importedCount?: number;
    direction?: string;
    snapshot?: SharedMemorySnapshot;
    status?: CloudSyncStatus;
  }>;
  getApiUsage?(): Promise<ApiUsageSnapshot>;

  // TTS Synthesis (Dual-Channel: Built-in Local MP3 Bank + Real-Time Fish Audio)
  synthesizeSpeech(
    text: string,
    expressionOrOptions?: ExpressionId | TtsSynthesizeOptions,
    source?: TtsSource,
    forceTest?: boolean
  ): Promise<TtsSynthesizeResult | null>;
  getTtsBankStatus?(): Promise<TtsBankStatus>;

  // Desktop World (Screen-World-As-Home) Controls
  getWorldState?(): Promise<WorldStateSnapshot>;
  getHabitat?(): Promise<HabitatPayload>;
  commandWorld?(
    cmd: WorldHabitatCommand,
    opts?: Record<string, unknown>
  ): Promise<WorldCommandResult | WorldStateSnapshot>;
  handleDroppedFile?(payload: DroppedFilePayload): Promise<CompanionReply>;
  getPathForFile?(file: File): string;
  analyzeClipboardOffer?(
    text: string,
    meta?: { offerId?: string; kind?: ClipboardOffer['kind'] } | string
  ): Promise<CompanionReply>;
  dismissClipboardOffer?(offerId?: string): Promise<boolean | void>;
  feedTreat?(treatId: TreatId): Promise<CompanionReply>;
  startFocusTimer?(minutes?: number, label?: string): Promise<FocusTimerCommandResult>;
  stopFocusTimer?(completed?: boolean): Promise<FocusTimerStopResult>;
  captureActiveWindowPreview?(
    bounds?: { x: number; y: number; width: number; height: number } | null
  ): Promise<ActiveWindowPreviewResult | null>;
  observeActiveWindow?(promptHint?: string): Promise<CompanionReply>;
  addReminder?(payload: AddReminderPayload): Promise<AddReminderResult>;
  listReminders?(opts?: { includeCompleted?: boolean; limit?: number }): Promise<ReminderItem[]>;
  deleteReminder?(id: string): Promise<DeleteReminderResult>;
  setOutfit?(
    outfitId: OutfitId | string,
    opts?: { autonomous?: boolean; reason?: string }
  ): Promise<{ ok?: boolean; outfitId?: string; config?: CompanionConfig } | CompanionConfig | void>;

  // Real-time Event Subscriptions (Main -> Renderer)
  onCursorTick(cb: (tick: CursorTickPayload) => void): () => void;
  onProactiveReply(cb: (reply: CompanionReply) => void): () => void;
  onScreenContextUpdate(cb: (ctx: ScreenContext) => void): () => void;
  onVitalsUpdate(cb: (vitals: PetVitals) => void): () => void;
  onConfigUpdate(cb: (config: CompanionConfig) => void): () => void;
  onMemoryUpdate(cb: (memory: SharedMemorySnapshot) => void): () => void;
  onMainAction(cb: (action: { type: string; payload?: unknown }) => void): () => void;
  onWorldState?(cb: (state: WorldStateSnapshot) => void): () => void;
  onWorldEvent?(cb: (event: WorldEventPayload) => void): () => void;
  onHabitat?(cb: (habitat: HabitatPayload) => void): () => void;
  onOutfitChange?(cb: (payload: OutfitChangePayload) => void): () => void;
}

declare global {
  interface Window {
    geminiPetAPI?: GeminiPetBridgeAPI;
  }
}
