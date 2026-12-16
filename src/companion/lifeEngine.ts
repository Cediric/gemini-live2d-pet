import { resolveExpressionPreset } from '../characters/expressions';
import type { CharacterPack } from '../characters/types';
import {
  buildVisemeTimeline,
  findSegmentAt,
  scaleTimeline,
  type Viseme,
  type VisemeTimeline,
} from '../engine/viseme';
import {
  createDefaultParams,
  PARAM_DEFINITIONS,
  VOWEL_PRESETS,
  type ParamId,
  type ParamValues,
  type PhysicsExternalForce,
} from '../types/live2d';
import type {
  ActionCategoryId,
  ActionId,
  BehaviorId,
  ExpressionId,
  PetVitals,
  PoseMode,
  ProceduralMotionState,
  ScreenContext,
  TtsMode,
  VfxKind,
  WorldHabitatState,
  WorldStateSnapshot,
} from './types';

const ALL_PARAM_IDS: readonly ParamId[] = PARAM_DEFINITIONS.map((d) => d.id);
const VOWEL_MAP = new Map(VOWEL_PRESETS.map((v) => [v.id, v.params]));

const EXPRESSION_CHANNELS: readonly ParamId[] = [
  'ParamEyeLOpen',
  'ParamEyeROpen',
  'ParamEyeLSmile',
  'ParamEyeRSmile',
  'ParamEyeStarry',
  'ParamBrowLY',
  'ParamBrowRY',
  'ParamBrowLAngle',
  'ParamBrowRAngle',
  'ParamBrowLForm',
  'ParamBrowRForm',
  'ParamMouthOpenY',
  'ParamMouthForm',
  'ParamMouthFunnel',
  'ParamMouthPucker',
  'ParamMouthX',
  'ParamMouthTongueOut',
  'ParamMouthPress',
  'ParamMouthShrug',
  'ParamMouthUpperUp',
  'ParamMouthLowerDown',
  'ParamNoseSneer',
  'ParamCheekPuff',
  'ParamCheek',
  'ParamCatEarGlow',
  'ParamAngleX',
  'ParamAngleY',
  'ParamAngleZ',
];

export interface ActionCategoryMeta {
  id: ActionCategoryId;
  label: string;
  icon: string;
}

export const ACTION_CATEGORIES: readonly ActionCategoryMeta[] = [
  { id: 'greet', label: '打招呼与互动', icon: '👋' },
  { id: 'cute', label: '卖萌与撒娇', icon: '🐾' },
  { id: 'perform', label: '魔法与表演', icon: '🪄' },
  { id: 'cozy', label: '休闲与陪跑', icon: '🫧' },
];

export interface ActionCatalogEntry {
  id: ActionId;
  category: ActionCategoryId;
  label: string;
  icon: string;
  expression: ExpressionId;
  vfx: VfxKind;
  durationSec: number;
  defaultSpeech: string;
}

export const ACTION_CATALOG: readonly ActionCatalogEntry[] = [
  // 1. 打招呼与互动 (greet)
  {
    id: 'wave',
    category: 'greet',
    label: '挥手打招呼',
    icon: '👋',
    expression: 'happy',
    vfx: 'stars',
    durationSec: 4.2,
    defaultSpeech: '主人好呀！随时听候差遣喵 ✦',
  },
  {
    id: 'curtsy_bow',
    category: 'greet',
    label: '优雅行礼',
    icon: '🎀',
    expression: 'proud',
    vfx: 'sparkle',
    durationSec: 4.0,
    defaultSpeech: '星光礼节全开！向最棒的主人致以优雅星辉一礼喵 ✦',
  },
  {
    id: 'wink_pose',
    category: 'greet',
    label: '俏皮 Wink 摆拍',
    icon: '😉',
    expression: 'amused',
    vfx: 'hearts',
    durationSec: 4.2,
    defaultSpeech: '给主人的专属星光 Wink~ 接住啦 ♡',
  },
  {
    id: 'heart_kiss',
    category: 'greet',
    label: '甜心飞吻',
    icon: '💖',
    expression: 'love',
    vfx: 'hearts',
    durationSec: 4.2,
    defaultSpeech: 'mua~ 送你一颗星光小爱心，接稳啦 ♡',
  },
  {
    id: 'happy_jump',
    category: 'greet',
    label: '开心蹦跳',
    icon: '✨',
    expression: 'starry_burst',
    vfx: 'sparkle',
    durationSec: 4.6,
    defaultSpeech: '好耶！能陪着主人超开心的喵 ✦',
  },

  // 2. 卖萌与撒娇 (cute)
  {
    id: 'ear_wiggle',
    category: 'cute',
    label: '猫耳连抖',
    icon: '🐱',
    expression: 'amused',
    vfx: 'sparkle',
    durationSec: 3.8,
    defaultSpeech: '咻咻~ 左耳动一下、右耳动一下！捕捉到主人的好心情雷达信号啦喵 ✦',
  },
  {
    id: 'shy_wiggle',
    category: 'cute',
    label: '害羞扭捏',
    icon: '😳',
    expression: 'shy',
    vfx: 'blush',
    durationSec: 4.8,
    defaultSpeech: '主、主人别一直盯着我看啦喵///',
  },
  {
    id: 'pout_huff',
    category: 'cute',
    label: '叉腰鼓腮生闷气',
    icon: '😤',
    expression: 'pouty',
    vfx: 'blush',
    durationSec: 4.8,
    defaultSpeech: '哼！主人欺负人，要哄我才行喵！',
  },
  {
    id: 'peekaboo',
    category: 'cute',
    label: '星光躲猫猫',
    icon: '🙈',
    expression: 'shy',
    vfx: 'blush',
    durationSec: 4.6,
    defaultSpeech: '猜猜我在哪——哇！被你找到啦嘿嘿 ✦',
  },
  {
    id: 'cat_groom',
    category: 'cute',
    label: '猫猫理毛发',
    icon: '🐾',
    expression: 'amused',
    vfx: 'stars',
    durationSec: 4.8,
    defaultSpeech: '蹭蹭梳理一下猫耳朵和发丝，保持最闪亮状态喵 ♪',
  },

  // 3. 魔法与表演 (perform)
  {
    id: 'idol_dance',
    category: 'perform',
    label: '星光偶像舞',
    icon: '💃',
    expression: 'happy',
    vfx: 'music',
    durationSec: 7.5,
    defaultSpeech: '啦啦啦~ 给主人跳支星光节拍舞喵 ♪',
  },
  {
    id: 'magic_cast',
    category: 'perform',
    label: '星辰魔法施法',
    icon: '🪄',
    expression: 'starry_burst',
    vfx: 'magic',
    durationSec: 5.8,
    defaultSpeech: '双子星芒汇聚！帮主人施放灵感加速魔法喵 ✦',
  },
  {
    id: 'spin_twirl',
    category: 'perform',
    label: '星光转圈',
    icon: '🌟',
    expression: 'starry_burst',
    vfx: 'starburst',
    durationSec: 4.4,
    defaultSpeech: '锵锵——星光轻舞转个圈，裙摆与星尘一起闪闪发光喵 ✦',
  },
  {
    id: 'starlight_float',
    category: 'perform',
    label: '星光失重漂浮',
    icon: '🪐',
    expression: 'happy',
    vfx: 'sparkle',
    durationSec: 5.2,
    defaultSpeech: '咻——脱离重力轻轻飘起来啦，视野超棒喵 ✨',
  },
  {
    id: 'dizzy_shake',
    category: 'perform',
    label: '转圈晕乎乎',
    icon: '💫',
    expression: 'surprised',
    vfx: 'dizzy',
    durationSec: 4.5,
    defaultSpeech: '呜呜呜…天旋地转啦，看到好多星星喵…',
  },

  // 4. 休闲与陪跑 (cozy)
  {
    id: 'blowing_bubbles',
    category: 'cozy',
    label: '吹星光泡泡',
    icon: '🫧',
    expression: 'love',
    vfx: 'sparkle',
    durationSec: 5.0,
    defaultSpeech: '呼——吹出一串闪闪发亮的星光泡泡，把烦恼全都装进去飘走吧喵 🫧',
  },
  {
    id: 'cat_stretch',
    category: 'cozy',
    label: '猫猫伸懒腰',
    icon: '🙆',
    expression: 'love',
    vfx: 'sparkle',
    durationSec: 4.6,
    defaultSpeech: '呼啊——陪主人久了伸个大懒腰真舒服喵~',
  },
  {
    id: 'screen_peek',
    category: 'cozy',
    label: '凑近贴屏观察',
    icon: '🔍',
    expression: 'curious',
    vfx: 'stars',
    durationSec: 5.0,
    defaultSpeech: '凑近瞅瞅…主人在看什么好东西呀？',
  },
  {
    id: 'sleepy_nod',
    category: 'cozy',
    label: '犯困打瞌睡',
    icon: '😴',
    expression: 'sleepy',
    vfx: 'zzz',
    durationSec: 8.5,
    defaultSpeech: 'zzZ… 主人先忙，我稍微眯一小会儿喵…',
  },
  {
    id: 'surprised_jump',
    category: 'cozy',
    label: '炸毛吓一跳',
    icon: '💥',
    expression: 'surprised',
    vfx: 'exclamation',
    durationSec: 2.6,
    defaultSpeech: '呜哇！吓得尾巴毛都炸起来啦喵！',
  },
];

const ACTION_MAP = new Map<ActionId, ActionCatalogEntry>(ACTION_CATALOG.map((a) => [a.id, a]));

export function findActionMeta(id: ActionId): ActionCatalogEntry | undefined {
  return ACTION_MAP.get(id);
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function expBlend(current: number, target: number, dt: number, speed: number): number {
  const alpha = 1 - Math.exp(-Math.max(0.001, dt) * speed);
  return current + (target - current) * alpha;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0 || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
}

function fadeEnvelope(age: number, duration: number, fadeIn = 0.32, fadeOut = 0.42): number {
  const inEnv = smoothstep(0, fadeIn, age);
  const outEnv = 1 - smoothstep(Math.max(fadeIn, duration - fadeOut), duration, age);
  return clamp(inEnv * outEnv, 0, 1);
}

function base64ToBlobUrl(base64: string, mime: string): string {
  const cleaned = base64.includes(',') ? base64.slice(base64.indexOf(',') + 1) : base64;
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mime || 'audio/mpeg' });
  return URL.createObjectURL(blob);
}

export interface LifeUpdateContext {
  gazeFollowEnabled: boolean;
  privacyBlindfold: boolean;
  vitals: PetVitals | null;
  screenContext: ScreenContext | null;
  worldState?: WorldStateSnapshot | null;
  cursorPlayEnabled?: boolean;
}

export interface LifeFrameOutput {
  params: ParamValues;
  externalForce: PhysicsExternalForce;
  allowAutoBlink: boolean;
  activeBehavior: BehaviorId;
  activeExpression: ExpressionId;
  isSpeaking: boolean;
  stageOffsetX: number;
  stageOffsetY: number;
  stageZoomDelta: number;
  magicCastStrength: number;
  dizzyStrength: number;
  activeAction: ActionId | null;
  isIdleEcoEligible: boolean;
  periodicVfx: VfxKind;
  cursorChaseActive: boolean;
  cursorCaughtTriggered: boolean;
  activePose: PoseMode;
  proceduralMotion: Required<ProceduralMotionState>;
}

export type LifeFrame = LifeFrameOutput;

export interface InspectorOverrides {
  manualAngleX: number | null;
  manualAngleY: number | null;
  manualVowel: Viseme | null;
  lockExpression: boolean;
}

/**
 * 60FPS Autonomous Life, Expression Blender, 12 Full-Body Choreographed Actions,
 * 14 Procedural Behaviors, Physics Force Coupler, and Real-Time 5-Vowel Viseme Lip-Sync Engine.
 */
export class GeminiLifeEngine {
  private pack: CharacterPack | null = null;
  private elapsed = 0;

  // Expression state
  private currentExpression: ExpressionId = 'default';
  private expressionTimer = 0;
  private blendedExpr: ParamValues = createDefaultParams();
  private outParams: ParamValues = createDefaultParams();

  // Behavior state
  private currentBehavior: BehaviorId = 'curious_gaze';
  private behaviorAge = 0;
  private behaviorDuration = 0;
  private autonomousSwitchTimer = 11;

  // Playable Full-Body Action state
  private activeAction: ActionId | null = null;
  private actionAge = 0;
  private actionDuration = 0;
  private actionImpulseCursor = -1;
  private actionVfxTimer = 0;
  private actionDirection = 1;

  // Lively autonomous micro-life timers (organic idle micro-habits + natural double-blink!)
  private tailSwishTimer = 2.8;
  private earTwitchTimer = 4.2;
  private autoMiniActionTimer = 16.5;
  private idleHabitTimer = 6.8;
  private idleHabitKind:
    | 'none'
    | 'curious_tilt'
    | 'ear_flick'
    | 'weight_shift'
    | 'soft_wink'
    | 'tail_swish'
    | 'star_glance' = 'none';
  private idleHabitAge = 0;
  private idleHabitDuration = 0;
  private idleHabitDir: -1 | 1 = 1;
  private organicBlinkTimer = 3.1;
  private organicBlinkAge = -1;
  private organicBlinkIsDouble = false;
  private idleGazeWanderX = 0;
  private idleGazeWanderY = 0;
  private idleGazeWanderTimer = 2.4;

  // Smoothed Wave 5 Procedural Articulation (legs, right arm unlock, elastic squash-stretch, facing turn)
  private procWalkPhase = 0;
  private procWalkAmp = 0;
  private procSitAmount = 0;
  private procArmRGripWeight = 1;
  private procSquashX = 1;
  private procSquashY = 1;
  private procFacingScale = 1;

  // Desktop World Habitat & Physics Squash + Cursor Chase / Cat-Toy Play state
  private prevWorldState: WorldHabitatState = 'grounded';
  private landingSquashAge = -1;
  private landingSquashIntensity = 1;
  private worldWalkClock = 0;
  private worldMusicVfxTimer = 1.4;
  private cursorChaseTimer = 0;
  private cursorChaseAge = 0;
  private cursorChaseLastCaughtAt = 0;
  private pendingCursorCaught = false;
  private cursorWaveTracker: {
    lastNx: number;
    lastNy: number;
    lastMs: number;
    dirX: -1 | 0 | 1;
    swings: number[];
    recentSpeed: number;
  } = {
    lastNx: 0,
    lastNy: 0,
    lastMs: 0,
    dirX: 0,
    swings: [],
    recentSpeed: 0,
  };

  // Cursor gaze & micro-saccades
  private targetGazeX = 0;
  private targetGazeY = 0;
  private smoothGazeX = 0;
  private smoothGazeY = 0;
  private saccadeX = 0;
  private saccadeY = 0;
  private saccadeTimer = 1.6;
  private petLeanX = 0;

  // Smooth procedural motion accumulators
  private poseAngleX = 0;
  private poseAngleY = 0;
  private poseAngleZ = 0;
  private poseEyeBallX = 0;
  private poseEyeBallY = 0;
  private poseBodyX = 0;
  private poseBodyY = 0;
  private poseBodyZ = 0;
  private posePosX = 0;
  private posePosY = 0;
  private posePosZ = 0;
  private poseArmL = 0;
  private poseArmR = 0;
  private stageOffsetXSmoothed = 0;
  private stageOffsetYSmoothed = 0;
  private stageZoomDeltaSmoothed = 0;
  private magicStrengthSmoothed = 0;
  private dizzyStrengthSmoothed = 0;

  // External physics forces (from drag, touch pokes, jumps, tail whips, magic wind)
  private extForce: PhysicsExternalForce = {
    gravityX: 0,
    gravityY: 0,
    impulseX: 0,
    impulseY: 0,
  };
  private dragVelX = 0;
  private dragVelY = 0;

  // Speech & Lip-Sync state
  private isSpeaking = false;
  private speechStartedAt = 0;
  private speechTimeline: VisemeTimeline | null = null;
  private speechTimerOffsetMs = 0;
  private currentViseme: Viseme = 'REST';
  private mouthOpenSmoothed = 0;
  private mouthFormSmoothed = 0.25;
  private mouthFunnelSmoothed = 0;
  private mouthPuckerSmoothed = 0;

  // Audio playback + AnalyserNode for optional TTS RMS boost
  private audioEl: HTMLAudioElement | null = null;
  private audioObjectUrl: string | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private audioSource: MediaElementAudioSourceNode | null = null;
  private audioTimeDomain = new Float32Array(256);
  private speechSessionSeq = 0;
  private speechFallbackTimer: number | null = null;

  // Studio Inspector manual overrides
  private inspector: InspectorOverrides = {
    manualAngleX: null,
    manualAngleY: null,
    manualVowel: null,
    lockExpression: false,
  };

  constructor(pack?: CharacterPack) {
    if (pack) this.pack = pack;
    this.syncImmediateExpression('default');
  }

  public setCharacterPack(pack: CharacterPack): void {
    this.pack = pack;
  }

  public setInspectorOverrides(patch: Partial<InspectorOverrides>): void {
    this.inspector = { ...this.inspector, ...patch };
  }

  public getExpression(): ExpressionId {
    return this.currentExpression;
  }

  public getBehavior(): BehaviorId {
    return this.currentBehavior;
  }

  public getActiveAction(): ActionId | null {
    return this.activeAction;
  }

  public getIsSpeaking(): boolean {
    return this.isSpeaking;
  }

  public getCurrentViseme(): Viseme {
    return this.currentViseme;
  }

  public setGazeTarget(nx: number, ny: number): void {
    this.targetGazeX = clamp(nx, -1, 1);
    this.targetGazeY = clamp(ny, -1, 1);
  }

  public setPetLean(dirX: number): void {
    this.petLeanX = clamp(dirX, -1, 1);
  }

  public triggerLandingSquash(intensity = 1): void {
    this.landingSquashAge = 0;
    this.landingSquashIntensity = clamp(intensity, 0.45, 1.0);
    this.applyImpulse(0, -0.22 * this.landingSquashIntensity);
  }

  /**
   * Feeds pointer motion to detect rapid cursor waving near Gemini娘 (cat-toy play!).
   * When triggered, ears perk, starry eyes lock onto cursor, and she playfully reaches/pounces.
   */
  public feedCursorTease(
    nx: number,
    ny: number,
    nowMs = performance.now(),
    enabled = true,
    blocked = false
  ): void {
    const tr = this.cursorWaveTracker;
    const clampedX = clamp(nx, -1, 1);
    const clampedY = clamp(ny, -1, 1);
    if (!enabled || blocked) {
      tr.lastNx = clampedX;
      tr.lastNy = clampedY;
      tr.lastMs = nowMs;
      tr.swings = [];
      tr.recentSpeed = 0;
      return;
    }

    const dtSec = tr.lastMs > 0 ? Math.max(0.008, (nowMs - tr.lastMs) / 1000) : 0.016;
    const dx = clampedX - tr.lastNx;
    const dy = clampedY - tr.lastNy;
    const speed = Math.hypot(dx, dy) / dtSec;
    tr.recentSpeed = tr.recentSpeed * 0.65 + speed * 0.35;

    if (Math.abs(dx) > 0.055 && speed > 1.25) {
      const nextDir: -1 | 1 = dx > 0 ? 1 : -1;
      if (tr.dirX !== 0 && nextDir !== tr.dirX) {
        tr.swings.push(nowMs);
        const cutoff = nowMs - 980;
        while (tr.swings.length > 0 && tr.swings[0] < cutoff) {
          tr.swings.shift();
        }
        if (tr.swings.length >= 3) {
          if (this.cursorChaseTimer <= 0.1) {
            this.cursorChaseAge = 0;
            this.applyImpulse(nextDir * 0.52, 0.42);
          }
          this.cursorChaseTimer = 2.9;
        }
      }
      tr.dirX = nextDir;
    } else if (this.cursorChaseTimer > 0.2 && speed > 0.9) {
      // Sustain playful chase while cursor keeps teasing her
      this.cursorChaseTimer = Math.max(this.cursorChaseTimer, 2.2);
    }

    // Detect "catch" moment when cursor slows right near her after teasing!
    if (
      this.cursorChaseTimer > 0.25 &&
      this.cursorChaseAge > 0.75 &&
      Math.hypot(clampedX, clampedY) < 0.42 &&
      tr.recentSpeed < 0.65 &&
      nowMs - this.cursorChaseLastCaughtAt > 12000
    ) {
      this.cursorChaseLastCaughtAt = nowMs;
      this.pendingCursorCaught = true;
      this.cursorChaseTimer = 0.75;
      tr.swings = [];
      this.applyImpulse(clampedX * 0.65, 0.88);
    }

    tr.lastNx = clampedX;
    tr.lastNy = clampedY;
    tr.lastMs = nowMs;
  }

  public setExpression(id: ExpressionId, holdSeconds = 11): void {
    this.currentExpression = id;
    this.expressionTimer = holdSeconds > 0 ? holdSeconds : 0;
  }

  public playAction(actionId: ActionId, durationOverride?: number): void {
    const meta = ACTION_MAP.get(actionId);
    const dur = durationOverride ?? meta?.durationSec ?? 4.5;
    this.activeAction = actionId;
    this.actionAge = 0;
    this.actionDuration = Math.max(1.2, dur);
    this.actionImpulseCursor = -1;
    this.actionVfxTimer = 0.65;
    this.actionDirection = Math.random() < 0.5 ? 1 : -1;
    this.autoMiniActionTimer = 15 + Math.random() * 7;

    if (meta && !this.inspector.lockExpression) {
      this.setExpression(meta.expression, Math.max(this.actionDuration + 2.5, 7.0));
    }

    // Gentle kinetic launch impulses (zero twitch/snap!)
    if (actionId === 'surprised_jump') {
      this.applyImpulse(0.32 * this.actionDirection, 0.42);
    } else if (actionId === 'wave') {
      this.applyImpulse(0.18, 0.2);
    } else if (actionId === 'wink_pose') {
      this.applyImpulse(0.24, -0.16);
    } else if (actionId === 'pout_huff') {
      this.applyImpulse(-0.26, 0.14);
    } else if (actionId === 'dizzy_shake') {
      this.applyImpulse(0.28 * this.actionDirection, -0.14);
    }
  }

  public stopAction(): void {
    this.activeAction = null;
    this.actionAge = 0;
    this.actionDuration = 0;
    this.actionImpulseCursor = -1;
  }

  public triggerBehavior(id: BehaviorId, durationSec = 5.5): void {
    this.currentBehavior = id;
    this.behaviorAge = 0;
    this.behaviorDuration = durationSec;
    if (id === 'startled_jump') {
      this.applyImpulse(0.3 * (Math.random() < 0.5 ? 1 : -1), 0.38);
    } else if (id === 'happy_bounce') {
      this.applyImpulse(0.16 * (Math.random() < 0.5 ? 1 : -1), 0.28);
    } else if (id === 'playful_tease') {
      this.applyImpulse(0.22, -0.14);
    }
  }

  public applyImpulse(impulseX: number, impulseY: number): void {
    this.extForce.impulseX = clamp(this.extForce.impulseX + impulseX, -0.52, 0.52);
    this.extForce.impulseY = clamp(this.extForce.impulseY + impulseY, -0.52, 0.52);
  }

  public applyDragVelocity(vx: number, vy: number): void {
    const nx = clamp(vx / 1100, -0.65, 0.65);
    const ny = clamp(vy / 1100, -0.65, 0.65);
    this.dragVelX = clamp(this.dragVelX * 0.6 + nx * 0.4, -0.6, 0.6);
    this.dragVelY = clamp(this.dragVelY * 0.6 + ny * 0.4, -0.6, 0.6);
    this.extForce.gravityX = clamp(-this.dragVelX * 0.55, -0.45, 0.45);
    this.extForce.gravityY = clamp(-this.dragVelY * 0.4, -0.45, 0.45);
    this.extForce.impulseX = clamp(this.extForce.impulseX + nx * 0.16, -0.52, 0.52);
    this.extForce.impulseY = clamp(this.extForce.impulseY + ny * 0.16, -0.52, 0.52);
  }

  private syncImmediateExpression(id: ExpressionId): void {
    const preset = resolveExpressionPreset(id, this.pack);
    const defaults = createDefaultParams();
    for (const key of ALL_PARAM_IDS) {
      this.blendedExpr[key] = preset?.params[key] ?? defaults[key];
    }
  }

  public stopSpeaking(): void {
    this.speechSessionSeq++;
    this.isSpeaking = false;
    this.speechTimeline = null;
    this.currentViseme = 'REST';
    if (this.speechFallbackTimer !== null) {
      window.clearTimeout(this.speechFallbackTimer);
      this.speechFallbackTimer = null;
    }
    if (this.audioEl) {
      try {
        this.audioEl.pause();
        this.audioEl.currentTime = 0;
      } catch {
        // ignore
      }
    }
    if (this.audioObjectUrl) {
      URL.revokeObjectURL(this.audioObjectUrl);
      this.audioObjectUrl = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  /**
   * Speaks text with real-time 5-vowel (A/I/U/E/O) Pinyin viseme lip-sync.
   * Supports:
   *  1) Silent viseme-only animation with ZERO sound when ttsMode === 'off' (default!)
   *  2) Cloud / local TTS audio stream + Web Audio AnalyserNode RMS boost when audioBase64 is provided
   *  3) Browser Web Speech API ONLY when ttsMode === 'web-speech' is explicitly selected
   */
  public async speak(
    text: string,
    audioBase64?: string,
    audioMime = 'audio/mpeg',
    volume = 0.9,
    ttsMode: TtsMode = 'off',
    ttsRate = 1.05
  ): Promise<void> {
    const clean = text.replace(/[\r\n]+/g, ' ').trim();
    if (!clean) return;

    this.stopSpeaking();
    const seq = this.speechSessionSeq;
    const timeline = await buildVisemeTimeline(clean, ttsRate);
    if (seq !== this.speechSessionSeq) return;

    this.speechTimeline = timeline;
    this.speechStartedAt = performance.now();
    this.speechTimerOffsetMs = 0;
    this.isSpeaking = true;

    const finish = (): void => {
      if (seq !== this.speechSessionSeq) return;
      this.isSpeaking = false;
      this.currentViseme = 'REST';
      if (this.currentBehavior === 'speaking_animate') {
        this.currentBehavior = 'curious_gaze';
        this.behaviorAge = 0;
        this.behaviorDuration = 0;
      }
      if (this.speechFallbackTimer !== null) {
        window.clearTimeout(this.speechFallbackTimer);
        this.speechFallbackTimer = null;
      }
    };

    const clampedVol = clamp(volume, 0, 1);

    // Path 1: Silent pure-text-bubble 5-vowel viseme lip-sync (ZERO sound!)
    if (ttsMode === 'off') {
      const durationMs = Math.max(1100, Math.min(11500, timeline.totalMs + 220));
      this.speechStartedAt = performance.now();
      this.speechFallbackTimer = window.setTimeout(finish, durationMs);
      return;
    }

    // Path 2: External TTS audio stream (Fish Audio / Genie-TTS / GPT-SoVITS / CosyVoice / Edge-TTS)
    if (audioBase64) {
      try {
        const url = base64ToBlobUrl(audioBase64, audioMime);
        this.audioObjectUrl = url;

        if (!this.audioEl) {
          this.audioEl = new Audio();
          this.audioEl.crossOrigin = 'anonymous';
        }
        const audio = this.audioEl;
        audio.src = url;
        audio.volume = clampedVol;

        // Wire AnalyserNode once per audioEl
        try {
          if (!this.audioCtx) {
            const Ctor =
              window.AudioContext ||
              (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
            if (Ctor) {
              this.audioCtx = new Ctor();
              this.analyser = this.audioCtx.createAnalyser();
              this.analyser.fftSize = 256;
              this.analyser.smoothingTimeConstant = 0.55;
              this.audioSource = this.audioCtx.createMediaElementSource(audio);
              this.audioSource.connect(this.analyser);
              this.analyser.connect(this.audioCtx.destination);
            }
          }
          if (this.audioCtx && this.audioCtx.state === 'suspended') {
            void this.audioCtx.resume();
          }
        } catch {
          // Audio playback still works cleanly with viseme timeline alone
        }

        audio.onloadedmetadata = () => {
          if (seq !== this.speechSessionSeq) return;
          if (
            Number.isFinite(audio.duration) &&
            audio.duration > 0.1 &&
            this.speechTimeline &&
            this.speechTimeline.totalMs > 50
          ) {
            const factor = (audio.duration * 1000) / this.speechTimeline.totalMs;
            this.speechTimeline = scaleTimeline(this.speechTimeline, factor);
          }
        };
        audio.onended = finish;
        audio.onerror = finish;

        this.speechStartedAt = performance.now();
        await audio.play();
        return;
      } catch {
        // Fall through cleanly to silent viseme animation (NEVER robotic web-speech)
      }
    }

    // Path 3: Browser Web Speech API ONLY when explicitly selected
    if (ttsMode === 'web-speech' && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        const utter = new SpeechSynthesisUtterance(clean);
        utter.lang = 'zh-CN';
        utter.rate = clamp(ttsRate, 0.7, 1.5);
        utter.volume = clampedVol;
        const voices = window.speechSynthesis.getVoices();
        const zhVoice =
          voices.find(
            (v) => /zh[-_]cn/i.test(v.lang) && /(xiaoyi|xiaoxiao|yaoyao|huihui|female)/i.test(v.name)
          ) ??
          voices.find((v) => /zh[-_]cn/i.test(v.lang)) ??
          voices.find((v) => /^zh/i.test(v.lang));
        if (zhVoice) utter.voice = zhVoice;

        utter.onboundary = (e) => {
          if (seq !== this.speechSessionSeq || !this.speechTimeline) return;
          const idx = e.charIndex ?? 0;
          for (const seg of this.speechTimeline.segments) {
            if (seg.charIndex >= idx) {
              const elapsed = performance.now() - this.speechStartedAt;
              this.speechTimerOffsetMs = seg.startMs - elapsed;
              break;
            }
          }
        };
        utter.onend = finish;
        utter.onerror = finish;
        this.speechStartedAt = performance.now();
        window.speechSynthesis.speak(utter);

        const safetyMs = Math.max(1800, timeline.totalMs + 2800);
        this.speechFallbackTimer = window.setTimeout(finish, safetyMs);
        return;
      } catch {
        // Fall through to silent viseme animation
      }
    }

    // Path 4: Silent viseme-only fallback synced with reading pace
    const durationMs = Math.max(1200, Math.min(12000, timeline.totalMs + 260));
    this.speechStartedAt = performance.now();
    this.speechFallbackTimer = window.setTimeout(finish, durationMs);
  }

  private sampleAudioRms(): number {
    if (!this.analyser || !this.audioEl || this.audioEl.paused || this.audioEl.ended) return 0;
    this.analyser.getFloatTimeDomainData(this.audioTimeDomain);
    let sumSq = 0;
    for (let i = 0; i < this.audioTimeDomain.length; i++) {
      const s = this.audioTimeDomain[i];
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / this.audioTimeDomain.length);
    return clamp(rms * 4.4, 0, 1);
  }

  private chooseAmbientBehavior(ctx: LifeUpdateContext): BehaviorId {
    if (ctx.privacyBlindfold) return 'privacy_hide';
    const energy = ctx.vitals?.energy ?? 85;
    const idleSec = ctx.screenContext?.idleSeconds ?? 0;
    if (energy < 24 || idleSec > 180) return 'dozing_off';

    const cat = ctx.screenContext?.category;
    const roll = Math.random();
    if (cat === 'coding' || cat === 'writing' || cat === 'design') {
      if (roll < 0.44) return 'coding_cheer';
      if (roll < 0.72) return 'curious_gaze';
      if (roll < 0.88) return 'screen_peek';
      return 'stretching';
    }
    if (roll < 0.46) return 'curious_gaze';
    if (roll < 0.82) return 'idle_daydream';
    if (roll < 0.92) return 'screen_peek';
    return 'stretching';
  }

  private chooseAmbientExpression(ctx: LifeUpdateContext, beh: BehaviorId): ExpressionId {
    if (ctx.privacyBlindfold || beh === 'privacy_hide') return 'shy';
    if (beh === 'dozing_off') return 'sleepy';
    if (beh === 'coding_cheer') return 'coding';
    if (beh === 'screen_peek') return 'curious';
    const mood = ctx.vitals?.mood ?? 80;
    if (mood >= 82) return 'default';
    if (mood <= 35) return 'pouty';
    return 'default';
  }

  private pickOrganicMiniAction(ctx: LifeUpdateContext): { id: ActionId; duration: number } {
    const energy = ctx.vitals?.energy ?? 85;
    const hour = new Date().getHours();
    const isLateNight = hour >= 23 || hour < 6;
    if (energy < 35 || isLateNight) {
      if (Math.random() < 0.55) {
        return { id: 'sleepy_nod', duration: 4.5 };
      }
    }
    const pool: readonly { id: ActionId; duration: number }[] = [
      { id: 'cat_stretch', duration: 4.2 },
      { id: 'wave', duration: 3.4 },
      { id: 'ear_wiggle', duration: 3.6 },
      { id: 'screen_peek', duration: 4.2 },
      { id: 'wink_pose', duration: 3.6 },
      { id: 'blowing_bubbles', duration: 4.4 },
    ];
    return pool[Math.floor(Math.random() * pool.length)];
  }

  public update(dtRaw: number, ctx: LifeUpdateContext): LifeFrameOutput {
    const dt = clamp(dtRaw, 0.001, 0.05);
    this.elapsed += dt;
    this.behaviorAge += dt;

    let periodicVfx: VfxKind = 'none';
    const world = ctx.worldState ?? null;
    const worldHabitat: WorldHabitatState = world?.state ?? 'grounded';

    // Track Desktop World habitat state transitions (e.g. falling -> grounded triggers soft landing squash!)
    if (this.prevWorldState === 'falling' && worldHabitat !== 'falling') {
      this.triggerLandingSquash(1.05);
    }
    this.prevWorldState = worldHabitat;

    // Advance landing squash & cursor chase timers
    if (this.landingSquashAge >= 0) {
      this.landingSquashAge += dt;
      if (this.landingSquashAge >= 0.58) {
        this.landingSquashAge = -1;
      }
    }
    if (ctx.cursorPlayEnabled === false || ctx.privacyBlindfold) {
      this.cursorChaseTimer = 0;
      this.pendingCursorCaught = false;
    } else if (this.cursorChaseTimer > 0) {
      this.cursorChaseTimer = Math.max(0, this.cursorChaseTimer - dt);
      this.cursorChaseAge += dt;
    }
    const cursorChaseActive =
      !ctx.privacyBlindfold &&
      (this.cursorChaseTimer > 0.01 || worldHabitat === 'cursor_chasing');
    const cursorCaughtTriggered = this.pendingCursorCaught;
    this.pendingCursorCaught = false;

    const isSpecializedHabitat =
      worldHabitat === 'strolling' ||
      worldHabitat === 'flying' ||
      worldHabitat === 'floating' ||
      worldHabitat === 'perching' ||
      worldHabitat === 'edge_peeking' ||
      worldHabitat === 'watching_top' ||
      worldHabitat === 'falling' ||
      worldHabitat === 'music_vibing' ||
      worldHabitat === 'sleeping_corner' ||
      worldHabitat === 'dodging' ||
      Boolean(world?.pose && world.pose !== 'standing') ||
      Boolean(world?.userDragging) ||
      cursorChaseActive;

    if ((world?.userDragging || worldHabitat === 'falling') && this.activeAction !== null) {
      this.stopAction();
    }

    // 1. Privacy blindfold override
    if (ctx.privacyBlindfold) {
      if (this.activeAction !== null) this.stopAction();
      if (this.currentBehavior !== 'privacy_hide') {
        this.currentBehavior = 'privacy_hide';
        this.behaviorAge = 0;
        this.behaviorDuration = 0;
      }
      if (!this.inspector.lockExpression) {
        this.currentExpression = 'shy';
      }
    } else if (this.currentBehavior === 'privacy_hide') {
      this.currentBehavior = 'curious_gaze';
      this.behaviorAge = 0;
      if (!this.inspector.lockExpression) {
        this.currentExpression = 'default';
      }
    }

    // 2. Advance active full-body action & organic autonomous mini-actions
    if (!ctx.privacyBlindfold) {
      if (this.activeAction !== null) {
        this.actionAge += dt;
        if (this.actionAge >= this.actionDuration) {
          this.stopAction();
          this.autonomousSwitchTimer = 8 + Math.random() * 10;
          this.autoMiniActionTimer = 14 + Math.random() * 8;
        }
      } else {
        // Organic idle micro-habits every 6-11s so standing idle feels vibrantly alive (ZERO jello / ZERO twitch!)
        if (this.idleHabitKind !== 'none') {
          this.idleHabitAge += dt;
          if (this.idleHabitAge >= this.idleHabitDuration) {
            this.idleHabitKind = 'none';
            this.idleHabitAge = 0;
            this.idleHabitDuration = 0;
            this.idleHabitTimer = 6.0 + Math.random() * 5.0;
          }
        } else if (!isSpecializedHabitat && !this.isSpeaking) {
          this.idleHabitTimer -= dt;
          if (this.idleHabitTimer <= 0) {
            const habits: readonly {
              kind: 'curious_tilt' | 'ear_flick' | 'weight_shift' | 'soft_wink' | 'tail_swish' | 'star_glance';
              dur: number;
            }[] = [
              { kind: 'curious_tilt', dur: 2.8 },
              { kind: 'ear_flick', dur: 1.6 },
              { kind: 'weight_shift', dur: 3.4 },
              { kind: 'soft_wink', dur: 1.9 },
              { kind: 'tail_swish', dur: 2.3 },
              { kind: 'star_glance', dur: 2.6 },
            ];
            const pick = habits[Math.floor(Math.random() * habits.length)];
            this.idleHabitKind = pick.kind;
            this.idleHabitAge = 0;
            this.idleHabitDuration = pick.dur;
            this.idleHabitDir = Math.random() < 0.5 ? 1 : -1;
            if (pick.kind === 'ear_flick') {
              this.applyImpulse(this.idleHabitDir * 0.14, -0.22);
            } else if (pick.kind === 'tail_swish') {
              this.applyImpulse(this.idleHabitDir * 0.28, -0.06);
            }
          }
        }

        // Periodic calm cat-tail swish & gentle ear micro-twitch during ambient life
        this.tailSwishTimer -= dt;
        if (this.tailSwishTimer <= 0) {
          this.tailSwishTimer = 3.2 + Math.random() * 2.0;
          const dir = Math.random() < 0.5 ? 1 : -1;
          this.applyImpulse(dir * (0.24 + Math.random() * 0.14), -0.06);
        }
        this.earTwitchTimer -= dt;
        if (this.earTwitchTimer <= 0) {
          this.earTwitchTimer = 4.6 + Math.random() * 3.0;
          this.applyImpulse(0, -0.18);
        }

        // Timed behavior & autonomous ambient switching
        const hasDramaticTimedBehavior =
          this.behaviorDuration > 0 &&
          this.behaviorAge < this.behaviorDuration &&
          this.currentBehavior !== 'curious_gaze' &&
          this.currentBehavior !== 'idle_daydream' &&
          this.currentBehavior !== 'coding_cheer';

        if (
          this.isSpeaking &&
          !hasDramaticTimedBehavior &&
          this.currentBehavior !== 'speaking_animate' &&
          this.currentBehavior !== 'petting_enjoy'
        ) {
          this.currentBehavior = 'speaking_animate';
          this.behaviorAge = 0;
          this.behaviorDuration = 0;
        } else if (this.behaviorDuration > 0 && this.behaviorAge >= this.behaviorDuration) {
          const nextBeh = this.chooseAmbientBehavior(ctx);
          this.currentBehavior = nextBeh;
          this.behaviorAge = 0;
          this.behaviorDuration = nextBeh === 'stretching' ? 4.4 : 0;
          this.autonomousSwitchTimer = 10 + Math.random() * 11;
        } else if (this.behaviorDuration <= 0 && !this.isSpeaking) {
          this.autonomousSwitchTimer -= dt;
          if (this.autonomousSwitchTimer <= 0) {
            const nextBeh = this.chooseAmbientBehavior(ctx);
            this.currentBehavior = nextBeh;
            this.behaviorAge = 0;
            this.behaviorDuration = nextBeh === 'stretching' ? 4.4 : 0;
            this.autonomousSwitchTimer = 11 + Math.random() * 13;
          }

          // Every ~14-22s when idle, play a brief organic mini-action so she feels alive!
          if (
            !isSpecializedHabitat &&
            !this.inspector.lockExpression &&
            this.inspector.manualAngleX === null &&
            this.inspector.manualAngleY === null
          ) {
            this.autoMiniActionTimer -= dt;
            if (this.autoMiniActionTimer <= 0) {
              const mini = this.pickOrganicMiniAction(ctx);
              this.playAction(mini.id, mini.duration);
            }
          }
        }
      }
    }

    // 3. Expression timer revert to ambient mood
    if (
      !this.inspector.lockExpression &&
      this.expressionTimer > 0 &&
      !this.isSpeaking &&
      this.activeAction === null
    ) {
      this.expressionTimer -= dt;
      if (this.expressionTimer <= 0) {
        this.expressionTimer = 0;
        this.currentExpression = this.chooseAmbientExpression(ctx, this.currentBehavior);
      }
    }

    // 4. Smoothly blend expression preset channels
    const defaults = createDefaultParams();
    const targetPreset = resolveExpressionPreset(this.currentExpression, this.pack);
    for (let i = 0; i < EXPRESSION_CHANNELS.length; i++) {
      const ch = EXPRESSION_CHANNELS[i];
      const targetVal = targetPreset?.params[ch] ?? defaults[ch];
      this.blendedExpr[ch] = expBlend(this.blendedExpr[ch], targetVal, dt, 8.2);
    }

    const out = this.outParams;
    for (let i = 0; i < ALL_PARAM_IDS.length; i++) {
      const id = ALL_PARAM_IDS[i];
      out[id] = this.blendedExpr[id];
    }

    // 5. Micro-saccades, smooth idle gaze wandering & organic double-blink timer (2.8-4.6s)
    this.saccadeTimer -= dt;
    if (this.saccadeTimer <= 0) {
      this.saccadeTimer = 1.4 + Math.random() * 2.3;
      this.saccadeX = (Math.random() - 0.5) * 0.24;
      this.saccadeY = (Math.random() - 0.5) * 0.16;
    }
    this.idleGazeWanderTimer -= dt;
    if (this.idleGazeWanderTimer <= 0) {
      this.idleGazeWanderTimer = 2.6 + Math.random() * 3.2;
      this.idleGazeWanderX = (Math.random() - 0.5) * 0.42;
      this.idleGazeWanderY = (Math.random() - 0.45) * 0.24;
    }
    if (this.organicBlinkAge >= 0) {
      this.organicBlinkAge += dt;
      const totalBlinkDur = this.organicBlinkIsDouble ? 0.42 : 0.18;
      if (this.organicBlinkAge >= totalBlinkDur) {
        this.organicBlinkAge = -1;
        this.organicBlinkTimer = 2.8 + Math.random() * 1.8;
      }
    } else {
      this.organicBlinkTimer -= dt;
      if (this.organicBlinkTimer <= 0) {
        this.organicBlinkAge = 0;
        this.organicBlinkIsDouble = Math.random() < 0.24;
      }
    }

    const cursorNearlyRest = Math.abs(this.targetGazeX) < 0.04 && Math.abs(this.targetGazeY) < 0.04;
    const rawGx = ctx.gazeFollowEnabled
      ? cursorNearlyRest
        ? this.idleGazeWanderX * 0.65
        : this.targetGazeX
      : this.idleGazeWanderX * 0.5;
    const rawGy = ctx.gazeFollowEnabled
      ? cursorNearlyRest
        ? this.idleGazeWanderY * 0.65
        : this.targetGazeY
      : this.idleGazeWanderY * 0.45;
    this.smoothGazeX = expBlend(this.smoothGazeX, rawGx, dt, 6.2);
    this.smoothGazeY = expBlend(this.smoothGazeY, rawGy, dt, 6.2);
    this.petLeanX = expBlend(this.petLeanX, 0, dt, 2.5);

    // 6. Compute procedural target pose (active 12-action choreography OR 14 behaviors)
    // NOTE: In body6Dof.ts, +py = JUMP UP, -py = CROUCH DOWN;
    // stageOffsetY is viewport pan delta where NEGATIVE = JUMP UPWARD, POSITIVE = CROUCH/SHIFT DOWN.
    const t = this.elapsed;
    const bt = this.behaviorAge;
    let ax = this.blendedExpr.ParamAngleX;
    let ay = this.blendedExpr.ParamAngleY;
    let az = this.blendedExpr.ParamAngleZ;
    let gx = this.smoothGazeX * 0.85 + this.saccadeX * 0.45;
    let gy = this.smoothGazeY * 0.72 + this.saccadeY * 0.45;
    let bx = 0;
    let by = 0;
    let bz = 0;
    let px = 0;
    let py = 0;
    let pz = 0;
    let armL = 0;
    let armR = 0;
    let stageOffsetX = 0;
    let stageOffsetY = 0;
    let stageZoomDelta = 0;
    let magicCastStrength = 0;
    let dizzyStrength = 0;

    // Crisp, dignified, anatomically rigid motion targets (STRICT ZERO jello/squash-stretch!)
    const targetWalkAmp = 0;
    const targetSitAmount = 0;
    const targetArmRGrip = 1.0;
    const targetFacing = 1.0;

    let allowAutoBlink = true;
    let eyeOpenOverride: number | null = null;
    let eyeLOpenOverride: number | null = null;
    let eyeROpenOverride: number | null = null;
    let eyeSmileBoost = 0;
    let eyeLSmileBoost = 0;
    let cheekBoost = 0;
    let cheekPuffOverride: number | null = null;
    let breathOverride: number | null = null;
    let poseSpeed = 5.4;

    if (!ctx.privacyBlindfold && worldHabitat === 'falling') {
      // Graceful floating airborne fall (zero rapid jitter, zero rubbery squash!)
      const sway = Math.sin(t * 3.0);
      ax += sway * 6.0;
      ay += 5.5;
      az += sway * 5.8;
      bx = sway * 3.5;
      by = -3.2;
      bz = -sway * 2.6;
      py = +0.16;
      stageOffsetY = -0.012;
      armL = 0.42 + sway * 0.08;
      armR = 0.36 - sway * 0.08;
      gx = clamp(sway * 0.3, -1, 1);
      gy = -0.45;
      eyeOpenOverride = 1.18;
      allowAutoBlink = false;
      cheekBoost = 0.45;
      out.ParamEyeStarry = clamp(Math.max(out.ParamEyeStarry, 0.5), 0, 1);
      out.ParamCatEarGlow = 1.38;
      this.extForce.gravityY = -0.32;
      this.extForce.gravityX = clamp(sway * 0.18, -0.4, 0.4);
      poseSpeed = 6.2;
    } else if (this.activeAction !== null) {
      const at = this.actionAge;
      const dur = this.actionDuration;
      const baseAx = ax;
      const baseAy = ay;
      const baseAz = az;

      switch (this.activeAction) {
        case 'wave': {
          const env = fadeEnvelope(at, dur, 0.28, 0.55);
          const sway = Math.sin(at * 2.4);
          const waveSwing = Math.sin(at * 4.0);
          ax += sway * 6.0 * env + this.smoothGazeX * 5;
          ay += (3.2 + Math.max(0, waveSwing) * 2.0) * env;
          az += (7.0 + sway * 2.8) * env;
          bx = sway * 3.4 * env;
          by = -1.4 * env;
          bz = (-2.6 + sway * 1.5) * env;
          px = sway * 0.12 * env;
          py = 0.08 * Math.sin(at * 2.4) * env;
          stageOffsetX = sway * 0.007 * env;
          stageOffsetY = -0.008 * Math.max(0, Math.sin(at * 2.4)) * env;
          armL = (0.14 + 0.36 * waveSwing) * env;
          armR = -0.1 * sway * env;
          cheekBoost = 0.42;
          poseSpeed = 5.8;
          break;
        }

        case 'happy_jump': {
          const cycleLen = 2.2;
          const leapIdx = Math.floor(at / cycleLen);
          const inSettle = at >= cycleLen * 2;
          poseSpeed = 6.2;

          if (!inSettle) {
            const u = (at % cycleLen) / cycleLen;
            const side = leapIdx % 2 === 0 ? 1 : -1;

            if (u < 0.22) {
              const k = smoothstep(0, 0.22, u);
              py = -0.09 * k;
              stageOffsetY = +0.004 * k;
              by = +2.4 * k;
              ay += -4.2 * k;
              az += -side * 2.8 * k;
              armL = -0.22 * k;
              armR = -0.18 * k;
            } else if (u < 0.68) {
              const k = (u - 0.22) / 0.46;
              const arc = Math.sin(k * Math.PI);
              py = 0.24 * arc;
              stageOffsetY = -0.026 * arc;
              armL = 0.48 * Math.pow(arc, 0.65);
              armR = 0.38 * Math.pow(arc, 0.65);
              ay += 6.5 * arc;
              by = -3.0 * arc;
              ax += side * 5.2 * arc;
              az += side * 6.5 * arc;
              bx = side * 3.4 * arc;
              bz = side * 3.0 * arc;
              px = side * 0.13 * arc;
              stageOffsetX = side * 0.01 * arc;
              this.extForce.gravityY = clamp(0.22 * arc, -0.35, 0.35);
              this.extForce.gravityX = clamp(-side * 0.15 * arc, -0.35, 0.35);

              const launchTag = leapIdx * 10 + 1;
              if (this.actionImpulseCursor < launchTag) {
                this.actionImpulseCursor = launchTag;
                this.applyImpulse(side * 0.14, 0.2);
              }
              const apexTag = leapIdx * 10 + 2;
              if (k > 0.45 && this.actionImpulseCursor < apexTag) {
                this.actionImpulseCursor = apexTag;
                periodicVfx = 'sparkle';
              }
            } else {
              // Monotonic cushioned landing settle (ZERO rubbery spring bounce!)
              const k = (u - 0.68) / 0.32;
              const cushion = Math.sin(k * Math.PI) * Math.exp(-k * 1.4);
              py = -0.06 * cushion;
              stageOffsetY = +0.003 * cushion;
              by = +1.8 * cushion;
              ay += -2.8 * cushion;
              az += -side * 1.8 * cushion;
              armL = -0.1 * cushion;
              armR = -0.08 * cushion;

              const landTag = leapIdx * 10 + 3;
              if (this.actionImpulseCursor < landTag) {
                this.actionImpulseCursor = landTag;
                this.applyImpulse(-side * 0.1, -0.14);
              }
            }
          } else {
            const s = clamp((at - cycleLen * 2) / Math.max(0.2, dur - cycleLen * 2), 0, 1);
            const fade = 1 - smoothstep(0, 1, s);
            armL = 0.16 * fade;
          }

          cheekBoost = 0.56;
          out.ParamEyeStarry = clamp(Math.max(out.ParamEyeStarry, 0.7), 0, 1);
          out.ParamCatEarGlow = clamp(1.32 + 0.1 * Math.sin(at * 4.5), 0, 1.5);
          break;
        }

        case 'idol_dance': {
          const env = fadeEnvelope(at, dur, 0.35, 0.7);
          const phase = at * Math.PI * 1.35; // smooth graceful idol rhythm
          const sway = Math.sin(phase);
          const bounce = 0.5 - 0.5 * Math.cos(phase * 2);

          px = sway * 0.20 * env;
          stageOffsetX = sway * 0.012 * env;
          py = bounce * 0.14 * env;
          stageOffsetY = -bounce * 0.012 * env;

          bz = sway * 3.6 * env;
          bx = Math.sin(phase + 0.4) * 4.4 * env;
          by = (0.45 - bounce) * 2.2 * env;
          az = -sway * 8.2 * env;
          ax += sway * 7.0 * env;
          ay += (bounce * 3.8 - 1.2) * env;

          armL = (0.06 + 0.42 * Math.sin(phase + 0.35)) * env;
          armR = (-0.04 - 0.34 * Math.cos(phase)) * env;

          this.extForce.gravityX = clamp(-sway * 0.22 * env, -0.35, 0.35);

          this.actionVfxTimer -= dt;
          if (this.actionVfxTimer <= 0 && env > 0.35) {
            this.actionVfxTimer = 1.25;
            periodicVfx = 'music';
          }

          cheekBoost = 0.48;
          out.ParamCatEarGlow = clamp(1.18 + 0.22 * bounce, 0, 1.5);
          poseSpeed = 5.8;
          break;
        }

        case 'cat_stretch': {
          // Dignified 3-stage cat stretch (zero squash, zero rebound dip!)
          const p = clamp(at / dur, 0, 1);
          poseSpeed = 5.2;

          if (p < 0.25) {
            const k = smoothstep(0, 0.25, p);
            py = -0.10 * k;
            stageOffsetY = +0.004 * k;
            by = +3.2 * k;
            ay += -6.0 * k;
            az += -3.2 * k;
            armL = -0.22 * k;
            armR = -0.18 * k;
            breathOverride = 0.35 * (1 - k) + 0.18 * k;
          } else if (p < 0.74) {
            const u = (p - 0.25) / 0.49;
            const rise = u < 0.3 ? smoothstep(0, 0.3, u) : 1.0;
            py = -0.10 * (1 - rise) + 0.22 * rise;
            stageOffsetY = +0.004 * (1 - rise) - 0.012 * rise;
            ay += -6.0 * (1 - rise) + 10.5 * rise;
            by = +3.2 * (1 - rise) - 4.0 * rise;
            az += 4.8 * Math.sin(u * Math.PI);
            bz = -2.2 * Math.sin(u * Math.PI);
            armL = 0.5 * rise;
            armR = 0.4 * rise;
            breathOverride = 0.2 + 0.8 * rise;
            eyeOpenOverride = 0.06;
            eyeSmileBoost = 0.86;
            allowAutoBlink = false;

            if (u > 0.2 && this.actionImpulseCursor < 1) {
              this.actionImpulseCursor = 1;
              this.applyImpulse(0.08, 0.18);
            }
          } else {
            const u = (p - 0.74) / 0.26;
            const settle = 1 - smoothstep(0, 0.85, u);
            py = 0.22 * settle;
            stageOffsetY = -0.012 * settle;
            ay += 10.5 * settle;
            by = -4.0 * settle;
            armL = 0.46 * settle;
            armR = 0.38 * settle;
            breathOverride = clamp(1.0 - 0.85 * smoothstep(0, 0.75, u), 0.15, 1);
            eyeOpenOverride = u < 0.6 ? 0 : (u - 0.6) / 0.4;
            eyeSmileBoost = 0.82 * (1 - u);
            cheekBoost = 0.52 * (1 - u);
            allowAutoBlink = false;

            if (this.actionImpulseCursor < 2) {
              this.actionImpulseCursor = 2;
              this.applyImpulse(0, -0.14);
              periodicVfx = 'sparkle';
            }
          }
          break;
        }

        case 'magic_cast': {
          const p = clamp(at / dur, 0, 1);
          const cast =
            p < 0.18
              ? smoothstep(0, 0.18, p)
              : p > 0.82
                ? 1 - smoothstep(0.82, 1.0, p)
                : 1.0;

          magicCastStrength = cast;
          armL = (0.48 + Math.sin(at * 2.6) * 0.04) * cast;
          armR = (-0.18 + Math.sin(at * 2.0) * 0.05) * cast;

          pz = +0.26 * cast;
          stageZoomDelta = +0.028 * cast;
          py = (0.14 + Math.sin(at * 2.2) * 0.04) * cast;
          stageOffsetY = (-0.012 - Math.sin(at * 2.2) * 0.004) * cast;

          bx = -4.2 * cast;
          bz = +2.8 * cast;
          by = -2.2 * cast;
          ax += (6.2 + Math.sin(at * 1.8) * 2.0) * cast;
          ay += (5.0 + Math.cos(at * 2.0) * 1.5) * cast;
          az += -6.0 * cast;
          gx = 0.42 * cast + this.smoothGazeX * 0.32;
          gy = 0.16 * cast;

          this.extForce.gravityX = clamp(Math.sin(at * 2.4) * 0.2 * cast, -0.35, 0.35);
          this.extForce.gravityY = clamp(-0.24 * cast, -0.35, 0.35);

          if (p > 0.76 && this.actionImpulseCursor < 1) {
            this.actionImpulseCursor = 1;
            this.applyImpulse(0.18, -0.2);
            periodicVfx = 'magic';
          }

          out.ParamEyeStarry = clamp(Math.max(out.ParamEyeStarry, cast), 0, 1);
          out.ParamCatEarGlow = clamp(1.22 + 0.22 * Math.sin(at * 4.2), 0, 1.5);
          poseSpeed = 5.6;
          break;
        }

        case 'wink_pose': {
          const p = clamp(at / dur, 0, 1);
          const strike =
            p < 0.22
              ? smoothstep(0, 0.22, p)
              : p > 0.8
                ? 1 - smoothstep(0.8, 1.0, p)
                : 1.0;

          px = +0.20 * strike;
          stageOffsetX = +0.011 * strike;
          py = 0.10 * strike;
          stageOffsetY = -0.009 * strike;
          az += -9.0 * strike;
          bz = +3.4 * strike;
          bx = -4.2 * strike;
          ax += 7.5 * strike;
          ay += (3.2 + Math.sin(at * 1.9) * 1.2) * strike;
          armL = (0.36 + Math.sin(at * 3.0) * 0.1) * strike;
          armR = -0.14 * strike;

          if (p > 0.1 && p < 0.85) {
            eyeLOpenOverride = 0;
            eyeROpenOverride = 1.02;
            eyeLSmileBoost = 1.0;
            allowAutoBlink = false;
          }
          cheekBoost = 0.6 * strike;
          poseSpeed = 5.8;
          break;
        }

        case 'shy_wiggle': {
          const env = fadeEnvelope(at, dur, 0.28, 0.6);
          const wig = Math.sin(at * 2.8);

          bz = wig * 3.6 * env;
          px = wig * 0.18 * env;
          stageOffsetX = wig * 0.009 * env;
          bx = (-2.8 + wig * 3.0) * env;
          by = +2.2 * env;
          py = -0.04 * env;
          stageOffsetY = +0.002 * env;

          ax += (-9.0 + wig * 3.8) * env;
          ay += (-6.8 + Math.sin(at * 2.0) * 1.5) * env;
          az += (-5.0 - wig * 4.0) * env;
          gx = -0.65 + Math.sin(at * 1.8) * 0.18;
          gy = -0.35;

          armL = (-0.16 + wig * 0.2) * env;
          armR = (-0.16 - wig * 0.18) * env;
          cheekBoost = 0.95;

          this.actionVfxTimer -= dt;
          if (this.actionVfxTimer <= 0 && env > 0.4) {
            this.actionVfxTimer = 1.3;
            periodicVfx = 'blush';
          }
          poseSpeed = 5.5;
          break;
        }

        case 'pout_huff': {
          const env = fadeEnvelope(at, dur, 0.24, 0.6);
          const huff = 0.5 - 0.5 * Math.cos(at * 2.8);

          bx = -6.0 * env;
          ax += -10.5 * env;
          az += -6.0 * env;
          bz = +3.2 * env;
          px = -0.18 * env;
          stageOffsetX = -0.008 * env;

          py = (-0.05 + huff * 0.12) * env;
          stageOffsetY = (0.002 - huff * 0.008) * env;
          ay += (1.8 + huff * 3.2) * env;
          by = (2.0 - huff * 2.2) * env;

          gx = 0.72;
          gy = 0.06;

          armL = (-0.32 - huff * 0.12) * env;
          armR = (-0.3 - huff * 0.1) * env;
          cheekPuffOverride = 0.92 * env;
          cheekBoost = 0.78 * env;
          poseSpeed = 5.6;
          break;
        }

        case 'screen_peek': {
          const p = clamp(at / dur, 0, 1);
          const lean =
            p < 0.24
              ? smoothstep(0, 0.24, p)
              : p > 0.8
                ? 1 - smoothstep(0.8, 1.0, p)
                : 1.0;
          const scan = Math.sin((at - 0.35) * 1.65);

          pz = +0.36 * lean;
          stageZoomDelta = +0.058 * lean;
          stageOffsetY = +0.012 * lean;
          px = scan * 0.14 * lean;
          stageOffsetX = scan * 0.008 * lean;
          py = -0.04 * lean;

          ax += scan * 11.5 * lean;
          az += -scan * 6.8 * lean;
          ay += (-4.2 + Math.cos(at * 1.8) * 2.2) * lean;
          bx = scan * 3.8 * lean;
          by = +3.2 * lean;
          bz = -scan * 2.2 * lean;
          gx = scan * 0.82;
          gy = -0.14 + Math.sin(at * 2.2) * 0.2;
          armL = (0.2 + scan * 0.16) * lean;
          armR = (0.14 - scan * 0.14) * lean;
          eyeOpenOverride = 1.0 + 0.1 * lean;
          poseSpeed = 5.4;
          break;
        }

        case 'sleepy_nod': {
          const cycleLen = 4.6;
          const u = (at % cycleLen) / cycleLen;
          poseSpeed = 4.8;

          if (u < 0.68) {
            const k = u / 0.68;
            const k2 = k * k;
            ay += -11.5 * k2;
            by = +4.2 * k2;
            py = -0.10 * k2;
            stageOffsetY = +0.005 * k2;
            ax += Math.sin(at * 0.75) * 4.0;
            az += -6.2 * k2 + Math.sin(at * 0.65) * 2.4;
            bz = -2.6 * k2 + Math.sin(at * 0.6) * 1.2;
            armL = -0.22 * k;
            armR = -0.2 * k;
            eyeOpenOverride = clamp(0.42 * (1 - k * 1.15), 0, 0.45);
            allowAutoBlink = false;

            this.actionVfxTimer -= dt;
            if (this.actionVfxTimer <= 0 && k > 0.35) {
              this.actionVfxTimer = 1.4;
              periodicVfx = 'zzz';
            }
          } else if (u < 0.84) {
            const j = (u - 0.68) / 0.16;
            const hop = Math.sin(j * Math.PI);
            ay += -11.5 * (1 - j) + 4.8 * hop;
            by = +4.2 * (1 - j) - 2.0 * hop;
            py = -0.10 * (1 - j) + 0.14 * hop;
            stageOffsetY = -0.010 * hop;
            az += Math.sin(j * Math.PI) * 3.8;
            armL = +0.28 * hop;
            armR = +0.24 * hop;
            eyeOpenOverride = 1.1 * Math.min(1, j * 2.2);
            allowAutoBlink = false;
            poseSpeed = 5.8;
          } else {
            const r = (u - 0.84) / 0.16;
            ay += 2.5 * (1 - r) - 2.5 * r;
            az += 2.2 * Math.sin(r * Math.PI);
            eyeOpenOverride = 0.82 - 0.52 * r;
            allowAutoBlink = false;
          }
          break;
        }

        case 'surprised_jump': {
          // Crisp single startle lift with ZERO rubbery rebound/squash!
          const p = clamp(at / dur, 0, 1);
          poseSpeed = 6.4;

          if (p < 0.42) {
            const u = p / 0.42;
            const leap = Math.sin(u * Math.PI);
            py = +0.24 * leap;
            stageOffsetY = -0.024 * leap;
            pz = -0.12 * leap;
            ay += 8.5 * leap;
            by = -3.4 * leap;
            az += this.actionDirection * 6.2 * leap;
            bz = this.actionDirection * 2.6 * leap;
            armL = 0.48 * Math.pow(leap, 0.65);
            armR = 0.4 * Math.pow(leap, 0.65);
            this.extForce.gravityY = clamp(0.22 * leap, -0.35, 0.35);
          } else {
            // Smooth monotonic settle to neutral (ZERO secondary bounce!)
            const u = (p - 0.42) / 0.58;
            const damp = 1 - smoothstep(0, 1, u);
            py = 0;
            stageOffsetY = 0;
            az += this.actionDirection * 2.8 * damp;
            bz = this.actionDirection * 1.2 * damp;
            armL = 0.2 * damp;
            armR = 0.16 * damp;

            if (this.actionImpulseCursor < 1) {
              this.actionImpulseCursor = 1;
              this.applyImpulse(-this.actionDirection * 0.14, -0.16);
            }
          }

          eyeOpenOverride = p < 0.72 ? 1.18 : 1.0 + 0.18 * (1 - (p - 0.72) / 0.28);
          allowAutoBlink = false;
          out.ParamCatEarGlow = 1.42;
          break;
        }

        case 'dizzy_shake': {
          const env = fadeEnvelope(at, dur, 0.24, 0.6);
          const w = at * 2.5;
          dizzyStrength = env;

          ax += Math.cos(w) * 10 * env;
          ay += Math.sin(w) * 7 * env;
          az += Math.sin(w * 0.85) * 8.5 * env;
          bx = Math.cos(w - 0.45) * 5.0 * env;
          by = Math.sin(w - 0.45) * 3.2 * env;
          bz = Math.sin(w * 0.85 - 0.35) * 3.8 * env;
          px = Math.cos(w - 0.55) * 0.20 * env;
          py = Math.sin(w * 1.05) * 0.07 * env;
          stageOffsetX = Math.cos(w - 0.55) * 0.011 * env;
          stageOffsetY = Math.sin(w * 1.05) * 0.005 * env;
          armL = Math.sin(w + 0.4) * 0.42 * env;
          armR = -Math.sin(w + 0.4) * 0.36 * env;

          gx = Math.cos(w * 1.4) * 0.82;
          gy = Math.sin(w * 1.4) * 0.68;
          eyeLOpenOverride = clamp(0.76 + 0.28 * Math.sin(w), 0.25, 1.12);
          eyeROpenOverride = clamp(0.76 - 0.28 * Math.sin(w), 0.25, 1.12);
          allowAutoBlink = false;
          cheekBoost = 0.52 * env;

          this.extForce.gravityX = clamp(Math.cos(w) * 0.24 * env, -0.35, 0.35);
          poseSpeed = 5.5;
          break;
        }

        case 'starlight_float': {
          const env = fadeEnvelope(at, dur, 0.34, 0.46);
          const sway = Math.sin(at * 1.65);
          const lift = 0.5 + 0.5 * Math.sin(at * 2.1 - 0.6);
          ax += sway * 6.0 * env + this.smoothGazeX * 5;
          ay += (2.8 + Math.sin(at * 1.9) * 2.4) * env;
          az += sway * 5.2 * env;
          bx = sway * 3.2 * env;
          by = -1.8 * env;
          bz = sway * 3.0 * env;
          px = sway * 0.14 * env;
          py = (0.10 + lift * 0.14) * env;
          stageOffsetX = sway * 0.01 * env;
          stageOffsetY = -(0.009 + lift * 0.014) * env;
          armL = (0.2 + sway * 0.15) * env;
          armR = (0.14 - sway * 0.12) * env;
          cheekBoost = 0.36 * env;
          out.ParamEyeStarry = clamp(Math.max(out.ParamEyeStarry, 0.68 * env), 0, 1);
          out.ParamCatEarGlow = clamp(1.12 + 0.18 * lift, 0, 1.5);
          this.extForce.gravityY = -0.18 * env;
          this.extForce.gravityX = clamp(-sway * 0.14 * env, -0.35, 0.35);
          poseSpeed = 5.2;
          break;
        }

        case 'heart_kiss': {
          const env = fadeEnvelope(at, dur, 0.32, 0.45);
          const peak = Math.sin(clamp(at / Math.max(0.5, dur), 0, 1) * Math.PI);
          ax += (4.8 * peak + this.smoothGazeX * 4) * env;
          ay += (2.4 * peak) * env;
          az += (-7.5 * peak) * env;
          bx = 3.0 * peak * env;
          by = 2.4 * peak * env;
          bz = -2.8 * peak * env;
          pz = 0.24 * peak * env;
          stageZoomDelta = 0.028 * peak * env;
          armL = (0.28 * peak) * env;
          armR = (0.22 * peak) * env;
          eyeLOpenOverride = clamp(1.0 - 0.85 * peak, 0.08, 1.0);
          eyeLSmileBoost = 0.85 * peak;
          cheekBoost = 0.68 * env;
          out.ParamMouthPucker = clamp(Math.max(out.ParamMouthPucker, 0.52 * peak), 0, 1);
          poseSpeed = 5.4;
          break;
        }

        case 'cat_groom': {
          const env = fadeEnvelope(at, dur, 0.32, 0.44);
          const nuzzle = Math.sin(at * 2.6);
          ax += nuzzle * 7.0 * env;
          ay += (-3.2 + Math.cos(at * 2.6) * 2.6) * env;
          az += (6.0 + nuzzle * 3.8) * env;
          bx = nuzzle * 2.8 * env;
          by = 2.0 * env;
          bz = (2.0 + nuzzle * 1.6) * env;
          px = nuzzle * 0.09 * env;
          py = -0.04 * env;
          armL = (0.24 + Math.sin(at * 2.8) * 0.14) * env;
          armR = 0.16 * env;
          eyeSmileBoost = 0.65 * env;
          cheekBoost = 0.48 * env;
          poseSpeed = 5.3;
          break;
        }

        case 'peekaboo': {
          const env = fadeEnvelope(at, dur, 0.3, 0.44);
          const p = clamp(at / Math.max(0.5, dur), 0, 1);
          const hidePhase = p < 0.46 ? smoothstep(0.05, 0.35, p) : 1 - smoothstep(0.46, 0.6, p);
          const revealPhase = smoothstep(0.48, 0.66, p) * (1 - smoothstep(0.84, 1.0, p));
          ax += (-7.5 * hidePhase + 4.0 * revealPhase) * env;
          ay += (-6.8 * hidePhase + 4.5 * revealPhase) * env;
          az += (-6.5 * hidePhase + 7.2 * revealPhase) * env;
          bx = (-3.6 * hidePhase + 2.6 * revealPhase) * env;
          by = (2.8 * hidePhase - 1.8 * revealPhase) * env;
          bz = (-2.2 * hidePhase + 2.4 * revealPhase) * env;
          py = (-0.10 * hidePhase + 0.14 * revealPhase) * env;
          pz = (0.26 * revealPhase) * env;
          stageOffsetY = (0.006 * hidePhase - 0.012 * revealPhase) * env;
          stageZoomDelta = 0.03 * revealPhase * env;
          armL = (0.34 * hidePhase + 0.42 * revealPhase) * env;
          armR = (0.28 * hidePhase + 0.3 * revealPhase) * env;
          if (hidePhase > 0.35) {
            eyeOpenOverride = 0.18;
            allowAutoBlink = false;
          } else if (revealPhase > 0.25) {
            eyeOpenOverride = 1.16;
            out.ParamEyeStarry = clamp(Math.max(out.ParamEyeStarry, 0.82 * revealPhase), 0, 1);
          }
          cheekBoost = 0.56 * env;
          poseSpeed = 5.6;
          break;
        }

        case 'curtsy_bow': {
          // Graceful polite stage curtsy bow (dignified, smooth, zero rubbery bounce!)
          const env = fadeEnvelope(at, dur, 0.35, 0.5);
          const p = clamp(at / Math.max(0.5, dur), 0, 1);
          const dip = Math.sin(p * Math.PI);
          ax += 3.5 * dip * env;
          ay += -10.5 * dip * env;
          az += 4.2 * dip * env;
          bx = 2.8 * dip * env;
          by = 4.4 * dip * env;
          bz = 2.4 * dip * env;
          py = -0.14 * dip * env;
          stageOffsetY = +0.008 * dip * env;
          armL = (0.26 + 0.12 * dip) * env;
          armR = (-0.22 - 0.1 * dip) * env;
          eyeSmileBoost = 0.85 * dip * env;
          cheekBoost = 0.45 * env;
          if (p > 0.42 && this.actionImpulseCursor < 1) {
            this.actionImpulseCursor = 1;
            periodicVfx = 'sparkle';
          }
          poseSpeed = 5.2;
          break;
        }

        case 'ear_wiggle': {
          // Playful double cat-ear flicks + cute curious tilt
          const env = fadeEnvelope(at, dur, 0.26, 0.44);
          const flick = Math.sin(at * 5.2);
          const beatIdx = Math.floor(at / 0.85);
          ax += Math.sin(at * 2.1) * 6.5 * env;
          ay += (2.5 + Math.sin(at * 3.2) * 2.0) * env;
          az += (this.actionDirection * 6.8 + flick * 2.4) * env;
          bx = Math.sin(at * 2.1) * 2.8 * env;
          bz = (this.actionDirection * 2.4 + flick * 1.1) * env;
          py = 0.04 * Math.max(0, flick) * env;
          armL = (0.16 + 0.14 * flick) * env;
          armR = (0.12 - 0.12 * flick) * env;
          out.ParamCatEarGlow = clamp(1.18 + 0.28 * Math.abs(flick), 0, 1.5);
          out.ParamEyeStarry = clamp(Math.max(out.ParamEyeStarry, 0.52 * env), 0, 1);
          cheekBoost = 0.42 * env;
          if (beatIdx > this.actionImpulseCursor && beatIdx < 4) {
            this.actionImpulseCursor = beatIdx;
            this.applyImpulse((beatIdx % 2 === 0 ? 1 : -1) * 0.16, -0.22);
          }
          poseSpeed = 5.8;
          break;
        }

        case 'spin_twirl': {
          // Graceful starlight stage twirl (smooth horizontal arc + flowing arms!)
          const env = fadeEnvelope(at, dur, 0.34, 0.52);
          const w = at * 2.4;
          const s = Math.sin(w);
          const c = Math.cos(w);
          ax += s * 11.5 * env;
          ay += (3.5 + c * 2.4) * env;
          az += -s * 7.5 * env;
          bx = s * 5.8 * env;
          by = -1.8 * env;
          bz = s * 3.8 * env;
          px = s * 0.22 * env;
          py = (0.12 + 0.06 * Math.abs(c)) * env;
          stageOffsetX = s * 0.015 * env;
          stageOffsetY = (-0.010 - 0.005 * Math.abs(c)) * env;
          armL = (0.36 + 0.14 * c) * env;
          armR = (0.32 - 0.14 * c) * env;
          this.extForce.gravityX = clamp(-s * 0.26 * env, -0.35, 0.35);
          out.ParamEyeStarry = clamp(Math.max(out.ParamEyeStarry, 0.78 * env), 0, 1);
          out.ParamCatEarGlow = clamp(1.25 + 0.2 * Math.abs(s), 0, 1.5);
          this.actionVfxTimer -= dt;
          if (this.actionVfxTimer <= 0 && env > 0.35) {
            this.actionVfxTimer = 1.0;
            periodicVfx = 'sparkle';
          }
          poseSpeed = 5.6;
          break;
        }

        case 'blowing_bubbles': {
          // Dreamy bubble-blowing with cute puffed cheeks & gentle upward gaze tracking
          const env = fadeEnvelope(at, dur, 0.32, 0.48);
          const p = clamp(at / Math.max(0.5, dur), 0, 1);
          const blowPhase = p < 0.55 ? smoothstep(0.08, 0.32, p) : 1 - smoothstep(0.55, 0.78, p);
          const watchPhase = smoothstep(0.45, 0.72, p);
          ax += (Math.sin(at * 1.4) * 5.5 + watchPhase * 4.5) * env;
          ay += (-1.5 * blowPhase + 6.5 * watchPhase) * env;
          az += (4.0 * blowPhase - 4.5 * watchPhase) * env;
          bx = Math.sin(at * 1.2) * 2.5 * env;
          bz = (2.0 * blowPhase - 1.8 * watchPhase) * env;
          py = (0.04 + 0.05 * watchPhase) * env;
          stageOffsetY = -0.005 * watchPhase * env;
          armL = (0.34 * blowPhase + 0.14 * watchPhase) * env;
          armR = 0.12 * env;
          gx = Math.sin(at * 1.6) * 0.38;
          gy = 0.15 + 0.52 * watchPhase;
          cheekPuffOverride = 0.55 * blowPhase * env;
          cheekBoost = 0.46 * env;
          out.ParamMouthPucker = clamp(Math.max(out.ParamMouthPucker, 0.65 * blowPhase * env), 0, 1);
          this.actionVfxTimer -= dt;
          if (this.actionVfxTimer <= 0 && env > 0.35) {
            this.actionVfxTimer = 0.95;
            periodicVfx = 'sparkle';
          }
          poseSpeed = 5.2;
          break;
        }
      }

      // Universal 320ms ease-in + 420ms ease-out silky cubic envelope across EVERY standing action
      // (guarantees zero frame-1 snap and zero end-of-action jerk!)
      const globalActionEnv = fadeEnvelope(at, dur, 0.32, 0.42);
      ax = baseAx + (ax - baseAx) * globalActionEnv;
      ay = baseAy + (ay - baseAy) * globalActionEnv;
      az = baseAz + (az - baseAz) * globalActionEnv;
      bx *= globalActionEnv;
      by *= globalActionEnv;
      bz *= globalActionEnv;
      px *= globalActionEnv;
      py *= globalActionEnv;
      pz *= globalActionEnv;
      armL *= globalActionEnv;
      armR *= globalActionEnv;
      stageOffsetX *= globalActionEnv;
      stageOffsetY *= globalActionEnv;
      stageZoomDelta *= globalActionEnv;
    } else if (!ctx.privacyBlindfold && (worldHabitat === 'flying' || worldHabitat === 'floating')) {
      // Weightless 2D Starlight Flight & Mid-Air Levitation (crisp, poised)
      const bob = Math.sin(t * 1.9);
      const drift = Math.sin(t * 1.05);
      const vxNorm = clamp((world?.flightVelX ?? 0) / 360, -1, 1);
      ax += vxNorm * 7.0 + this.smoothGazeX * 7 + drift * 2.2;
      ay += bob * 2.4 + this.smoothGazeY * 5;
      az += -vxNorm * 5.8 + drift * 2.6;
      bx = vxNorm * 4.0 + drift * 1.8;
      by = -1.8 + bob * 0.9;
      bz = -vxNorm * 3.4 + drift * 1.8;
      px = drift * 0.1;
      py = 0.08 + bob * 0.09;
      stageOffsetY = -0.008 - bob * 0.007;
      armL = 0.18 + Math.sin(t * 1.6) * 0.1;
      armR = 0.12 - Math.sin(t * 1.6) * 0.09;
      this.extForce.gravityY = -0.2;
      this.extForce.gravityX = clamp(-vxNorm * 0.2, -0.35, 0.35);
      poseSpeed = 5.2;
    } else if (!ctx.privacyBlindfold && cursorChaseActive) {
      // Silky curious cat-toy tracking (crisp & poised)
      const pulse = 0.5 - 0.5 * Math.cos(t * 3.4);
      const reachX = clamp(this.smoothGazeX, -1, 1);
      const reachY = clamp(this.smoothGazeY, -1, 1);
      ax += reachX * 12;
      ay += reachY * 9 + pulse * 2.0;
      az += -reachX * 6.5 + Math.sin(t * 2.8) * 2.0;
      gx = clamp(reachX * 0.96, -1, 1);
      gy = clamp(reachY * 0.88, -1, 1);
      bx = reachX * 5.5;
      by = +2.0 - pulse * 1.6;
      bz = reachX * 3.2;
      px = reachX * 0.18;
      py = -0.04 + pulse * 0.11;
      pz = +0.18;
      stageOffsetX = reachX * 0.01;
      stageOffsetY = 0.002 - pulse * 0.007;
      armL = clamp(0.22 + Math.sin(t * 3.6) * 0.2, -0.45, 0.45);
      armR = clamp(-0.1 + Math.cos(t * 3.0) * 0.16, -0.4, 0.4);
      eyeOpenOverride = 1.12;
      allowAutoBlink = false;
      cheekBoost = 0.42;
      out.ParamEyeStarry = clamp(Math.max(out.ParamEyeStarry, 0.78), 0, 1);
      out.ParamCatEarGlow = clamp(1.26 + 0.14 * Math.sin(t * 4.5), 0, 1.5);
      this.extForce.gravityX = clamp(-Math.sin(t * 3.2) * 0.2, -0.35, 0.35);
      poseSpeed = 6.0;
    } else if (!ctx.privacyBlindfold && worldHabitat === 'strolling') {
      // Smooth cheerful stroll bob & arm swing (ZERO rubbery squash!)
      this.worldWalkClock += dt * 4.2;
      const walkPhase =
        world && Number.isFinite(world.walkPhase) && world.walkPhase > 0
          ? world.walkPhase * 0.75
          : this.worldWalkClock;
      const facing = world?.facing ?? 1;
      const stride = Math.sin(walkPhase);
      const stepBounce = 0.5 - 0.5 * Math.cos(walkPhase * 2);

      ax += facing * 7.0 + stride * 2.6 + this.smoothGazeX * 4;
      ay += stepBounce * 2.4 - 0.8 + this.smoothGazeY * 3;
      az += -stride * 3.6 + facing * 2.0;
      gx = clamp(facing * 0.28 + this.smoothGazeX * 0.52, -1, 1);
      gy = clamp(this.smoothGazeY * 0.42, -1, 1);

      bx = facing * 4.6 + stride * 1.8;
      by = -1.0 + (1 - stepBounce) * 1.4;
      bz = facing * 1.6 + stride * 2.2;
      px = stride * 0.11;
      py = -0.03 + stepBounce * 0.12;
      stageOffsetY = 0.001 - stepBounce * 0.008;

      armL = clamp(stride * 0.38, -0.45, 0.45);
      armR = clamp(-stride * 0.32, -0.38, 0.38);
      this.extForce.gravityX = clamp(-facing * 0.14 - stride * 0.16, -0.35, 0.35);

      if (this.isSpeaking) {
        ay += Math.sin(t * 3.4) * (1.6 + this.mouthOpenSmoothed * 2.2);
      }
      poseSpeed = 5.8;
    } else if (!ctx.privacyBlindfold && worldHabitat === 'perching') {
      // Cozy perched pose (pairs seamlessly with sit_edge non-standing pose!)
      const dangle = Math.sin(t * 1.55);
      const breatheBob = Math.sin(t * 2.0);
      ax += this.smoothGazeX * 10 + Math.sin(t * 0.7) * 3.0;
      ay += -6.0 + this.smoothGazeY * 6 + breatheBob * 1.2;
      az += -dangle * 3.6 - this.smoothGazeX * 2.2;
      gx = clamp(this.smoothGazeX * 0.72 + this.saccadeX * 0.3, -1, 1);
      gy = clamp(-0.28 + this.smoothGazeY * 0.4 + this.saccadeY * 0.2, -1, 1);

      bx = this.smoothGazeX * 3.2 + dangle * 1.8;
      by = +2.8 + breatheBob * 0.8;
      bz = dangle * 2.2;
      px = dangle * 0.07;
      py = -0.08 + breatheBob * 0.02;
      pz = +0.12;
      stageOffsetY = +0.003 - breatheBob * 0.001;
      armL = -0.14 + dangle * 0.1;
      armR = -0.12 - dangle * 0.08;
      if (this.isSpeaking) {
        const energy = this.mouthOpenSmoothed;
        ay += Math.sin(t * 3.4) * (1.6 + energy * 2.4);
        armL += Math.sin(t * 2.8) * (0.1 + energy * 0.16);
      }
      this.extForce.gravityX = clamp(-dangle * 0.15, -0.35, 0.35);
      poseSpeed = 5.2;
    } else if (!ctx.privacyBlindfold && worldHabitat === 'edge_peeking') {
      const sideDir = world?.edgeSide === 'left' ? 1 : -1;
      const sway = Math.sin(t * 1.4);
      ax += sideDir * 9.5 + this.smoothGazeX * 5 + sway * 1.8;
      ay += 1.5 + this.smoothGazeY * 6 + Math.cos(t * 1.2) * 1.2;
      az += sideDir * 9.0 + sway * 1.8;
      gx = clamp(sideDir * 0.52 + this.smoothGazeX * 0.32, -1, 1);
      gy = clamp(0.05 + this.smoothGazeY * 0.35, -1, 1);

      bx = sideDir * 5.2;
      by = +1.8;
      bz = sideDir * 3.8 + sway * 0.8;
      px = sideDir * 0.18;
      py = -0.02 + Math.sin(t * 1.8) * 0.02;
      pz = +0.14;
      armL = sideDir < 0 ? 0.34 + sway * 0.07 : -0.14;
      armR = sideDir > 0 ? 0.3 + sway * 0.07 : -0.12;
      cheekBoost = 0.42;
      poseSpeed = 5.4;
    } else if (!ctx.privacyBlindfold && worldHabitat === 'watching_top') {
      // Resting chin & forearms on top window edge watching quietly (pairs with peek_top pose!)
      const sway = Math.sin(t * 1.15);
      ax += this.smoothGazeX * 9 + sway * 2.2;
      ay += -4.2 + this.smoothGazeY * 6 + Math.sin(t * 1.8) * 1.2;
      az += sway * 2.6;
      gx = clamp(this.smoothGazeX * 0.78 + this.saccadeX * 0.3, -1, 1);
      gy = clamp(-0.2 + this.smoothGazeY * 0.45, -1, 1);
      bx = this.smoothGazeX * 2.6;
      by = +2.4;
      bz = sway * 1.4;
      py = -0.07 + Math.sin(t * 1.8) * 0.02;
      armL = -0.1;
      armR = -0.08;
      poseSpeed = 5.0;
    } else if (!ctx.privacyBlindfold && worldHabitat === 'music_vibing') {
      const beat = t * Math.PI * 1.45;
      const sway = Math.sin(beat);
      const bounce = 0.5 - 0.5 * Math.cos(beat * 2);

      ax += sway * 6.2 + this.smoothGazeX * 5;
      ay += Math.sin(beat * 2) * 3.4 - 0.8;
      az += sway * 6.2;
      bx = Math.cos(beat) * 3.6;
      by = (0.5 - bounce) * 2.0;
      bz = sway * 3.2;
      px = sway * 0.15;
      py = -0.02 + bounce * 0.11;
      stageOffsetX = sway * 0.007;
      stageOffsetY = 0.001 - bounce * 0.008;
      armL = 0.08 + Math.sin(beat) * 0.3;
      armR = 0.05 - Math.sin(beat) * 0.25;
      cheekBoost = 0.36;
      out.ParamCatEarGlow = clamp(1.12 + 0.24 * bounce, 0, 1.5);
      this.extForce.gravityX = clamp(-sway * 0.18, -0.35, 0.35);

      this.worldMusicVfxTimer -= dt;
      if (this.worldMusicVfxTimer <= 0) {
        this.worldMusicVfxTimer = 1.65;
        periodicVfx = 'music';
      }
      poseSpeed = 5.8;
    } else if (!ctx.privacyBlindfold && worldHabitat === 'sleeping_corner') {
      const sway = Math.sin(t * 0.75);
      ax += sway * 3.6;
      ay += -9.5 + Math.sin(t * 0.55) * 1.8;
      az += -5.0 + sway * 2.0;
      by = +3.6;
      bz = -2.0 + sway * 1.0;
      py = -0.08;
      stageOffsetY = +0.004;
      armL = -0.22;
      armR = -0.2;
      eyeOpenOverride = 0.04;
      eyeSmileBoost = 0.35;
      allowAutoBlink = false;
      poseSpeed = 4.6;
    } else if (!ctx.privacyBlindfold && worldHabitat === 'dodging') {
      ax += Math.sin(t * 0.4) * 2.5;
      ay += -3.5;
      az += -3.5;
      py = -0.06;
      poseSpeed = 4.5;
    } else {
      // Procedural autonomous behaviors (crisp, smooth, dignified — ZERO jello bounce!)
      switch (this.currentBehavior) {
        case 'curious_gaze': {
          const bob = Math.sin(t * 1.6);
          const shift = Math.sin(t * 0.68);
          ax += this.smoothGazeX * 16 + Math.sin(t * 0.55) * 2.8;
          ay += this.smoothGazeY * 12 + Math.sin(t * 0.78) * 1.8;
          az += -this.smoothGazeX * 4.8 + Math.sin(t * 0.64) * 4.0;
          bx = this.smoothGazeX * 5.2 + Math.sin(t * 0.62) * 2.2;
          by = this.smoothGazeY * 2.6 + bob * 0.8;
          bz = shift * 2.4 + this.smoothGazeX * 1.2;
          px = shift * 0.11;
          py = bob * 0.04;
          stageOffsetX = shift * 0.004;
          stageOffsetY = -bob * 0.002;
          armL = Math.sin(t * 1.15) * 0.18;
          armR = -Math.cos(t * 1.05) * 0.14;
          break;
        }

        case 'idle_daydream': {
          const bob = Math.sin(t * 1.55);
          const shift = Math.sin(t * 0.64);
          ax += Math.sin(t * 0.6) * 9.5 + this.smoothGazeX * 5;
          ay += Math.sin(t * 0.46 + 0.8) * 5.2 + 1.5;
          az += Math.sin(t * 0.7) * 6.5;
          gx = Math.sin(t * 0.5) * 0.54 + this.saccadeX;
          gy = Math.cos(t * 0.36) * 0.3 + 0.15;
          bx = Math.sin(t * 0.6) * 5.0;
          by = Math.sin(t * 0.88) * 1.6;
          bz = shift * 2.8;
          px = shift * 0.12;
          py = bob * 0.05;
          stageOffsetX = shift * 0.0045;
          stageOffsetY = -bob * 0.0025;
          armL = Math.sin(t * 1.18) * 0.2;
          armR = -Math.sin(t * 1.08) * 0.15;
          break;
        }

        case 'happy_bounce': {
          const bounce = 0.5 - 0.5 * Math.cos(bt * 2.8);
          const sway = Math.sin(bt * 1.4);
          ax += sway * 6.5;
          ay += bounce * 4.5 - 1.0;
          az += sway * 5.2;
          bx = sway * 4.0;
          by = -bounce * 2.2;
          bz = sway * 3.0;
          px = sway * 0.14;
          py = bounce * 0.14;
          stageOffsetX = sway * 0.007;
          stageOffsetY = -bounce * 0.012;
          armL = 0.14 + Math.sin(bt * 2.8) * 0.26;
          armR = 0.1 + Math.cos(bt * 2.8) * 0.22;
          cheekBoost = 0.45;
          poseSpeed = 5.6;
          break;
        }

        case 'petting_enjoy': {
          const purr = Math.sin(t * 2.8);
          ax += this.petLeanX * 11 + purr * 4.5;
          ay += -5.0 + Math.sin(t * 2.1) * 2.4;
          az += this.petLeanX * 9.0 + 6.8 + purr * 3.6;
          bx = this.petLeanX * 4.0 + purr * 2.4;
          bz = this.petLeanX * 2.4 + purr * 2.2;
          px = this.petLeanX * 0.14 + purr * 0.06;
          py = -0.04 + Math.sin(t * 2.8) * 0.03;
          stageOffsetY = 0.002 - Math.sin(t * 2.8) * 0.0015;
          armL = 0.16 + purr * 0.14;
          armR = 0.12 - purr * 0.12;
          eyeOpenOverride = 0;
          eyeSmileBoost = 1.0;
          cheekBoost = 0.82;
          allowAutoBlink = false;
          break;
        }

        case 'screen_peek': {
          const scan = Math.sin(t * 1.65);
          ax += scan * 16 + this.smoothGazeX * 5;
          ay += -5.2 + Math.cos(t * 1.3) * 2.6;
          az += -scan * 8.5;
          gx = scan * 0.82;
          gy = -0.18 + Math.sin(t * 2.2) * 0.16;
          bx = scan * 4.8;
          by = +4.0;
          bz = -scan * 2.4;
          px = scan * 0.16;
          pz = +0.65;
          stageZoomDelta = +0.068;
          stageOffsetX = scan * 0.009;
          stageOffsetY = +0.012;
          armL = 0.22 + scan * 0.18;
          armR = 0.18 - scan * 0.18;
          break;
        }

        case 'stretching': {
          const p = clamp(bt / 4.2, 0, 1);
          if (p < 0.24) {
            const k = smoothstep(0, 0.24, p);
            py = -0.10 * k;
            stageOffsetY = +0.004 * k;
            by = +3.2 * k;
            ay += -5.8 * k;
            armL = -0.22 * k;
            armR = -0.18 * k;
          } else if (p < 0.76) {
            const u = (p - 0.24) / 0.52;
            const rise = u < 0.28 ? smoothstep(0, 0.28, u) : 1;
            py = -0.10 * (1 - rise) + 0.22 * rise;
            stageOffsetY = +0.004 * (1 - rise) - 0.012 * rise;
            ay += 9.5 * rise;
            by = -3.8 * rise;
            az += 4.2 * Math.sin(u * Math.PI);
            armL = 0.48 * rise;
            armR = 0.38 * rise;
            breathOverride = 0.25 + 0.75 * rise;
            eyeOpenOverride = 0.08;
            eyeSmileBoost = 0.8;
            allowAutoBlink = false;
          } else {
            const u = (p - 0.76) / 0.24;
            const settle = 1 - smoothstep(0, 1, u);
            py = 0.22 * settle;
            stageOffsetY = -0.012 * settle;
            armL = 0.38 * settle;
            armR = 0.32 * settle;
            breathOverride = clamp(1 - 0.8 * u, 0.15, 1);
          }
          poseSpeed = 5.2;
          break;
        }

        case 'dozing_off': {
          const cycle = (bt % 4.4) / 4.4;
          let nodY = 0;
          let droop = 0.28;
          if (cycle < 0.72) {
            const k = cycle / 0.72;
            const k2 = k * k;
            nodY = -16 * k2;
            by = +5.2 * k2;
            py = -0.10 * k2;
            stageOffsetY = +0.005 * k2;
            droop = clamp(0.45 - k * 0.45, 0, 0.5);
          } else if (cycle < 0.84) {
            const j = (cycle - 0.72) / 0.12;
            const hop = Math.sin(j * Math.PI);
            nodY = -16 * (1 - j) + 6.5 * hop;
            by = +5.2 * (1 - j) - 2.6 * hop;
            py = -0.10 * (1 - j) + 0.16 * hop;
            stageOffsetY = -0.012 * hop;
            armL = 0.38 * hop;
            armR = 0.32 * hop;
            droop = 1.1 * Math.min(1, j * 2.4);
            if (j < 0.35) {
              this.extForce.impulseY = clamp(this.extForce.impulseY + 0.12, -0.45, 0.45);
            }
          } else {
            const r = (cycle - 0.84) / 0.16;
            nodY = 2.4 * (1 - r);
            droop = 0.9 - r * 0.48;
          }
          ax += Math.sin(t * 0.55) * 5.2;
          ay += nodY;
          az += Math.sin(t * 0.48) * 5.0 + (cycle < 0.72 ? -6.5 * (cycle / 0.72) : 0);
          bz = Math.sin(t * 0.45) * 2.2;
          eyeOpenOverride = droop;
          allowAutoBlink = false;
          break;
        }

        case 'playful_tease': {
          const w = Math.sin(t * 2.6);
          ax += 8.0 + w * 7.2 + this.smoothGazeX * 5;
          ay += 3.5 + Math.cos(t * 2.6) * 2.5;
          az += -10.5 + w * 5.2;
          gx = this.smoothGazeX * 0.55 + w * 0.28;
          gy = 0.12;
          bx = -4.8 + w * 3.6;
          bz = +3.2 + w * 1.6;
          px = +0.18 + w * 0.09;
          py = +0.06 + Math.abs(w) * 0.06;
          stageOffsetX = +0.011 + w * 0.005;
          stageOffsetY = -0.006 - Math.abs(w) * 0.004;
          armL = 0.48 + Math.sin(t * 4.4) * 0.32;
          armR = -0.24 + Math.cos(t * 3.2) * 0.14;
          break;
        }

        case 'shy_fidget': {
          const wig = Math.sin(t * 2.6);
          ax += -8.5 + wig * 3.2;
          ay += -6.0 + Math.sin(t * 1.9) * 1.4;
          az += -4.5 - wig * 3.6;
          gx = -0.62 + Math.sin(t * 1.8) * 0.16;
          gy = -0.34;
          bx = -2.8 + wig * 2.8;
          by = +2.2;
          bz = wig * 3.2;
          px = wig * 0.16;
          py = -0.04 + Math.abs(wig) * 0.03;
          stageOffsetX = wig * 0.008;
          armL = -0.16 + wig * 0.18;
          armR = -0.16 - wig * 0.16;
          cheekBoost = 0.85;
          poseSpeed = 5.4;
          break;
        }

        case 'coding_cheer': {
          const bob = Math.sin(t * 1.9);
          const shift = Math.sin(t * 0.8);
          ax += this.smoothGazeX * 11 + Math.sin(t * 0.74) * 3.0;
          ay += -1.8 + bob * 3.0;
          az += Math.sin(t * 0.88) * 3.8;
          gx = this.smoothGazeX * 0.74 + this.saccadeX * 0.35;
          gy = this.smoothGazeY * 0.56 - 0.08;
          bx = this.smoothGazeX * 4.0 + shift * 2.0;
          by = +1.8;
          bz = shift * 2.2;
          px = shift * 0.1;
          py = bob * 0.04;
          stageOffsetX = shift * 0.004;
          stageOffsetY = -bob * 0.002;
          armL = 0.18 + Math.max(0, Math.sin(t * 1.8)) * 0.28;
          armR = -0.08 + Math.sin(t * 1.4) * 0.12;
          break;
        }

        case 'thinking_spark': {
          const hover = Math.sin(t * 2.4);
          ax += 11.5 + Math.sin(t * 1.1) * 3.4;
          ay += 9.5 + Math.cos(t * 1.4) * 2.2;
          az += -9.0 + Math.sin(t * 1.0) * 3.0;
          gx = 0.65 + Math.sin(t * 1.4) * 0.18;
          gy = 0.62 + Math.cos(t * 1.3) * 0.14;
          bx = 3.8;
          bz = -2.6;
          py = +0.12 + hover * 0.05;
          stageOffsetY = -0.010 - hover * 0.004;
          armL = 0.38 + hover * 0.14;
          out.ParamEyeStarry = clamp(Math.max(out.ParamEyeStarry, 0.72), 0, 1);
          out.ParamCatEarGlow = clamp(1.22 + Math.sin(t * 5.2) * 0.24, 0, 1.5);
          break;
        }

        case 'speaking_animate': {
          const energy = this.mouthOpenSmoothed;
          const nod = Math.sin(t * 4.0) * (2.6 + energy * 4.2);
          const tilt = Math.sin(t * 2.0) * 5.6;
          const sway = Math.sin(t * 1.5);
          ax += this.smoothGazeX * 11 + Math.sin(t * 1.6) * 4.4;
          ay += nod + this.smoothGazeY * 5.5;
          az += tilt;
          bx = this.smoothGazeX * 3.6 + sway * 3.0;
          bz = sway * 2.6;
          px = sway * 0.13;
          py = 0.04 + energy * 0.07;
          stageOffsetX = sway * 0.005;
          stageOffsetY = -0.002 - energy * 0.004;
          armL = Math.sin(t * 3.2) * (0.2 + energy * 0.34);
          armR = Math.cos(t * 2.8) * (0.16 + energy * 0.24);
          out.ParamBrowLY = clamp(out.ParamBrowLY + energy * 0.28, -1, 1);
          out.ParamBrowRY = clamp(out.ParamBrowRY + energy * 0.28, -1, 1);
          break;
        }

        case 'startled_jump': {
          // Single crisp startle lift — ZERO bouncy double-hop overshoot!
          const p = clamp(bt / 1.15, 0, 1);
          const hop = p < 0.48 ? Math.sin((p / 0.48) * Math.PI) : 0;
          ay += hop * 8.0;
          az += hop * 4.2;
          py = +hop * 0.22;
          stageOffsetY = -hop * 0.020;
          pz = -hop * 0.10;
          armL = hop * 0.42;
          armR = hop * 0.36;
          if (p < 0.65) {
            eyeOpenOverride = 1.16;
            allowAutoBlink = false;
          }
          poseSpeed = 6.2;
          break;
        }

        case 'privacy_hide': {
          ax = -23 + Math.sin(t * 0.7) * 2.0;
          ay = -8.5 + Math.sin(t * 0.9) * 1.4;
          az = -11.5;
          gx = -0.85;
          gy = -0.35;
          bx = -7.5;
          by = 3.0;
          bz = -3.0;
          eyeOpenOverride = 0;
          cheekBoost = 0.72;
          allowAutoBlink = false;
          break;
        }
      }
    }

    // 6a. Organic Idle Micro-Habit Overlay (every 6-11s when standing idle — vibrant life, ZERO jello/twitch!)
    if (
      !ctx.privacyBlindfold &&
      this.activeAction === null &&
      !isSpecializedHabitat &&
      !this.isSpeaking &&
      this.idleHabitKind !== 'none' &&
      this.idleHabitDuration > 0
    ) {
      const hEnv = fadeEnvelope(this.idleHabitAge, this.idleHabitDuration, 0.42, 0.52);
      const d = this.idleHabitDir;
      switch (this.idleHabitKind) {
        case 'curious_tilt':
          ax += d * 5.2 * hEnv;
          az += d * 7.8 * hEnv;
          ay += 2.2 * hEnv;
          bz += d * 1.4 * hEnv;
          out.ParamBrowLY = clamp(out.ParamBrowLY + 0.24 * hEnv, -1, 1);
          out.ParamBrowRY = clamp(out.ParamBrowRY + 0.18 * hEnv, -1, 1);
          break;
        case 'ear_flick':
          az += d * 2.8 * Math.sin(this.idleHabitAge * 4.5) * hEnv;
          out.ParamCatEarGlow = clamp(Math.max(out.ParamCatEarGlow, 1.12 + 0.24 * hEnv), 0, 1.5);
          break;
        case 'weight_shift':
          bx += d * 3.8 * hEnv;
          bz += d * 2.2 * hEnv;
          px += d * 0.11 * hEnv;
          stageOffsetX += d * 0.005 * hEnv;
          armL += d * 0.14 * hEnv;
          armR -= d * 0.1 * hEnv;
          break;
        case 'soft_wink':
          az += -d * 5.2 * hEnv;
          cheekBoost = Math.max(cheekBoost, 0.34 * hEnv);
          if (hEnv > 0.38) {
            eyeLOpenOverride = 0.06;
            eyeLSmileBoost = Math.max(eyeLSmileBoost, 0.85 * hEnv);
            allowAutoBlink = false;
          }
          break;
        case 'tail_swish':
          bx += d * 2.4 * Math.sin(this.idleHabitAge * 2.6) * hEnv;
          bz += -d * 1.8 * Math.sin(this.idleHabitAge * 2.6) * hEnv;
          break;
        case 'star_glance':
          ay += 5.5 * hEnv;
          ax += d * 4.2 * hEnv;
          gy = clamp(gy + 0.45 * hEnv, -1, 1);
          gx = clamp(gx + d * 0.25 * hEnv, -1, 1);
          out.ParamEyeStarry = clamp(Math.max(out.ParamEyeStarry, 0.55 * hEnv), 0, 1);
          break;
      }
    }

    // 6a-2. Realistic Periodic Blink + Occasional Double-Blink (2.8-4.6s) when eyes are open & free
    if (
      allowAutoBlink &&
      eyeOpenOverride === null &&
      eyeLOpenOverride === null &&
      eyeROpenOverride === null &&
      this.organicBlinkAge >= 0 &&
      this.currentExpression !== 'sleepy' &&
      this.currentExpression !== 'love' &&
      this.currentExpression !== 'proud'
    ) {
      let blinkClosed = 0;
      const ba = this.organicBlinkAge;
      if (ba < 0.18) {
        blinkClosed = Math.sin((ba / 0.18) * Math.PI);
      } else if (this.organicBlinkIsDouble && ba >= 0.24 && ba < 0.42) {
        blinkClosed = Math.sin(((ba - 0.24) / 0.18) * Math.PI);
      }
      if (blinkClosed > 0.02) {
        eyeOpenOverride = clamp(1 - blinkClosed * 0.96, 0.04, 1);
        allowAutoBlink = false;
      }
    }

    // 6b. Critically-damped monotonic landing cushion (ZERO upward spring rebound, ZERO rubbery squash!)
    if (this.landingSquashAge >= 0 && this.landingSquashAge < 0.58) {
      const k = this.landingSquashAge / 0.58;
      const inten = clamp(this.landingSquashIntensity, 0.4, 0.9);
      const settle = Math.sin(k * Math.PI) * Math.exp(-k * 2.2) * inten;
      py = clamp(py - 0.12 * settle, -0.22, 0.28);
      stageOffsetY += 0.006 * settle;
      by += 2.0 * settle;
      ay -= 2.5 * settle;
      armL = clamp(armL - 0.12 * settle, -0.52, 0.52);
      armR = clamp(armR - 0.1 * settle, -0.45, 0.45);
      poseSpeed = Math.max(poseSpeed, 6.2);
    }

    // Advance & smooth crisp natural procedural parameters (STRICT ZERO jello: squash === 1.0 ALWAYS!)
    this.procWalkAmp = expBlend(this.procWalkAmp, targetWalkAmp, dt, 6.0);
    this.procSitAmount = expBlend(this.procSitAmount, targetSitAmount, dt, 6.0);
    this.procArmRGripWeight = expBlend(this.procArmRGripWeight, targetArmRGrip, dt, 6.0);
    this.procSquashX = 1.0;
    this.procSquashY = 1.0;
    this.procFacingScale = expBlend(this.procFacingScale, targetFacing, dt, 6.0);

    // 7. Apply Inspector manual head angle overrides if active
    const hasManualAngleX = this.inspector.manualAngleX !== null;
    const hasManualAngleY = this.inspector.manualAngleY !== null;
    if (hasManualAngleX) {
      ax = this.inspector.manualAngleX!;
      gx = clamp(ax / 30, -1, 1);
    }
    if (hasManualAngleY) {
      ay = this.inspector.manualAngleY!;
      gy = clamp(ay / 30, -1, 1);
    }

    // Silky critically-damped pose smoothing + strict anatomical safety clamps (ZERO twitch/overshoot!)
    const safeSpeed = clamp(poseSpeed, 4.5, 6.8);
    const maxAx = hasManualAngleX ? 30 : 14;
    const maxAy = hasManualAngleY ? 30 : 14;
    this.poseAngleX = expBlend(this.poseAngleX, clamp(ax, -maxAx, maxAx), dt, safeSpeed);
    this.poseAngleY = expBlend(this.poseAngleY, clamp(ay, -maxAy, maxAy), dt, safeSpeed);
    this.poseAngleZ = expBlend(this.poseAngleZ, clamp(az, -13, 13), dt, safeSpeed);
    this.poseEyeBallX = expBlend(this.poseEyeBallX, clamp(gx, -1, 1), dt, 7.2);
    this.poseEyeBallY = expBlend(this.poseEyeBallY, clamp(gy, -1, 1), dt, 7.2);
    this.poseBodyX = expBlend(this.poseBodyX, clamp(bx, -7, 7), dt, safeSpeed * 0.85);
    this.poseBodyY = expBlend(this.poseBodyY, clamp(by, -5.2, 5.2), dt, safeSpeed * 0.85);
    this.poseBodyZ = expBlend(this.poseBodyZ, clamp(bz, -4.8, 4.8), dt, safeSpeed * 0.85);
    this.posePosX = expBlend(this.posePosX, clamp(px, -0.28, 0.28), dt, safeSpeed * 0.9);
    this.posePosY = expBlend(this.posePosY, clamp(py, -0.22, 0.28), dt, safeSpeed * 0.9);
    this.posePosZ = expBlend(this.posePosZ, clamp(pz, -0.22, 0.38), dt, safeSpeed * 0.85);
    this.poseArmL = expBlend(this.poseArmL, clamp(armL, -0.5, 0.5), dt, safeSpeed);
    this.poseArmR = expBlend(this.poseArmR, clamp(armR, -0.42, 0.42), dt, safeSpeed);

    // Resolve active multi-pose mode for window-linked pose layer
    let activePose: PoseMode = world?.pose ?? 'standing';
    if (!world?.pose) {
      if (world?.userDragging || worldHabitat === 'falling') activePose = 'grab_dangle';
      else if (worldHabitat === 'flying' || worldHabitat === 'floating') activePose = 'float_hover';
      else if (worldHabitat === 'perching') activePose = 'sit_edge';
      else if (worldHabitat === 'edge_peeking') activePose = 'peek_side';
      else if (worldHabitat === 'watching_top') activePose = 'peek_top';
      else if (worldHabitat === 'sleeping_corner') activePose = 'sleep_curl';
      else activePose = 'standing';
    }

    this.stageOffsetXSmoothed = expBlend(
      this.stageOffsetXSmoothed,
      clamp(stageOffsetX, -0.036, 0.036),
      dt,
      safeSpeed
    );
    this.stageOffsetYSmoothed = expBlend(
      this.stageOffsetYSmoothed,
      clamp(stageOffsetY, -0.036, 0.020),
      dt,
      safeSpeed
    );
    this.stageZoomDeltaSmoothed = expBlend(
      this.stageZoomDeltaSmoothed,
      clamp(stageZoomDelta, -0.04, 0.12),
      dt,
      poseSpeed * 0.9
    );
    this.magicStrengthSmoothed = expBlend(this.magicStrengthSmoothed, clamp(magicCastStrength, 0, 1), dt, 7.5);
    this.dizzyStrengthSmoothed = expBlend(this.dizzyStrengthSmoothed, clamp(dizzyStrength, 0, 1), dt, 8.0);

    out.ParamAngleX = this.poseAngleX;
    out.ParamAngleY = this.poseAngleY;
    out.ParamAngleZ = this.poseAngleZ;
    out.ParamEyeBallX = this.poseEyeBallX;
    out.ParamEyeBallY = this.poseEyeBallY;
    out.ParamBodyAngleX = this.poseBodyX;
    out.ParamBodyAngleY = this.poseBodyY;
    out.ParamBodyAngleZ = this.poseBodyZ;
    out.ParamBodyPosX = this.posePosX;
    out.ParamBodyPosY = this.posePosY;
    out.ParamBodyPosZ = this.posePosZ;
    out.ParamArmL = this.poseArmL;
    out.ParamArmR = this.poseArmR;

    if (breathOverride !== null) {
      out.ParamBreath = clamp(breathOverride, 0, 1);
    }

    if (eyeLOpenOverride !== null) {
      out.ParamEyeLOpen = expBlend(out.ParamEyeLOpen, eyeLOpenOverride, dt, 15);
    } else if (eyeOpenOverride !== null) {
      out.ParamEyeLOpen = expBlend(out.ParamEyeLOpen, eyeOpenOverride, dt, 12);
    }
    if (eyeROpenOverride !== null) {
      out.ParamEyeROpen = expBlend(out.ParamEyeROpen, eyeROpenOverride, dt, 15);
    } else if (eyeOpenOverride !== null) {
      out.ParamEyeROpen = expBlend(out.ParamEyeROpen, eyeOpenOverride, dt, 12);
    }

    if (eyeLSmileBoost > 0) {
      out.ParamEyeLSmile = clamp(Math.max(out.ParamEyeLSmile, eyeLSmileBoost), 0, 1);
    }
    if (eyeSmileBoost > 0) {
      out.ParamEyeLSmile = clamp(Math.max(out.ParamEyeLSmile, eyeSmileBoost), 0, 1);
      out.ParamEyeRSmile = clamp(Math.max(out.ParamEyeRSmile, eyeSmileBoost), 0, 1);
    }
    if (cheekBoost > 0) {
      out.ParamCheek = clamp(Math.max(out.ParamCheek, cheekBoost), 0, 1);
    }
    if (cheekPuffOverride !== null) {
      out.ParamCheekPuff = clamp(Math.max(out.ParamCheekPuff, cheekPuffOverride), 0, 1);
    }

    // 8. Real-time Lip-Sync (Inspector manual vowel OR active Pinyin Viseme + optional Audio RMS)
    if (this.inspector.manualVowel !== null) {
      const vp = VOWEL_MAP.get(this.inspector.manualVowel);
      if (vp) {
        this.mouthOpenSmoothed = expBlend(this.mouthOpenSmoothed, vp.ParamMouthOpenY ?? 0, dt, 18);
        this.mouthFormSmoothed = expBlend(this.mouthFormSmoothed, vp.ParamMouthForm ?? 0.25, dt, 18);
        this.mouthFunnelSmoothed = expBlend(this.mouthFunnelSmoothed, vp.ParamMouthFunnel ?? 0, dt, 18);
        this.mouthPuckerSmoothed = expBlend(this.mouthPuckerSmoothed, vp.ParamMouthPucker ?? 0, dt, 18);
        out.ParamMouthOpenY = this.mouthOpenSmoothed;
        out.ParamMouthForm = this.mouthFormSmoothed;
        out.ParamMouthFunnel = this.mouthFunnelSmoothed;
        out.ParamMouthPucker = this.mouthPuckerSmoothed;
      }
    } else if (this.isSpeaking && this.speechTimeline) {
      const audioPosMs =
        this.audioEl && !this.audioEl.paused && !this.audioEl.ended && Number.isFinite(this.audioEl.currentTime)
          ? this.audioEl.currentTime * 1000
          : performance.now() - this.speechStartedAt + this.speechTimerOffsetMs;

      const seg = findSegmentAt(this.speechTimeline, Math.max(0, audioPosMs));
      const viseme: Viseme = seg ? seg.viseme : 'REST';
      this.currentViseme = viseme;

      const vp = VOWEL_MAP.get(viseme) ?? VOWEL_MAP.get('REST')!;
      const rms = this.sampleAudioRms();

      const sylPulse =
        seg && seg.durMs > 10
          ? 0.72 + 0.28 * Math.sin(clamp((audioPosMs - seg.startMs) / seg.durMs, 0, 1) * Math.PI)
          : 1;
      const baseOpen = (vp.ParamMouthOpenY ?? 0) * sylPulse;
      const targetOpen =
        rms > 0.02
          ? clamp(baseOpen * 0.55 + rms * 0.85, 0, 1)
          : clamp(baseOpen * 0.94, 0, 1);

      this.mouthOpenSmoothed = expBlend(this.mouthOpenSmoothed, targetOpen, dt, 24);
      this.mouthFormSmoothed = expBlend(this.mouthFormSmoothed, vp.ParamMouthForm ?? 0.25, dt, 18);
      this.mouthFunnelSmoothed = expBlend(this.mouthFunnelSmoothed, vp.ParamMouthFunnel ?? 0, dt, 18);
      this.mouthPuckerSmoothed = expBlend(this.mouthPuckerSmoothed, vp.ParamMouthPucker ?? 0, dt, 18);

      out.ParamMouthOpenY = this.mouthOpenSmoothed;
      out.ParamMouthForm = this.mouthFormSmoothed;
      out.ParamMouthFunnel = this.mouthFunnelSmoothed;
      out.ParamMouthPucker = this.mouthPuckerSmoothed;
    } else {
      this.mouthOpenSmoothed = expBlend(this.mouthOpenSmoothed, out.ParamMouthOpenY, dt, 14);
      this.mouthFormSmoothed = expBlend(this.mouthFormSmoothed, out.ParamMouthForm, dt, 14);
      this.mouthFunnelSmoothed = expBlend(this.mouthFunnelSmoothed, out.ParamMouthFunnel, dt, 14);
      this.mouthPuckerSmoothed = expBlend(this.mouthPuckerSmoothed, out.ParamMouthPucker, dt, 14);
    }

    // 9. Decay external physics forces smoothly after capturing frame force
    const frameForce: PhysicsExternalForce = {
      gravityX: this.extForce.gravityX,
      gravityY: this.extForce.gravityY,
      impulseX: this.extForce.impulseX,
      impulseY: this.extForce.impulseY,
    };

    const decayFast = Math.exp(-dt * 9.0);
    const decayGrav = Math.exp(-dt * 5.2);
    this.extForce.impulseX *= decayFast;
    this.extForce.impulseY *= decayFast;
    this.extForce.gravityX *= decayGrav;
    this.extForce.gravityY *= decayGrav;
    this.dragVelX *= decayGrav;
    this.dragVelY *= decayGrav;

    const isQuietAmbientBehavior =
      this.currentBehavior === 'curious_gaze' ||
      this.currentBehavior === 'idle_daydream' ||
      this.currentBehavior === 'coding_cheer' ||
      this.currentBehavior === 'privacy_hide';

    const hasStrongPhysicsForce =
      Math.abs(frameForce.impulseX) > 0.1 ||
      Math.abs(frameForce.impulseY) > 0.1 ||
      Math.abs(frameForce.gravityX) > 0.1 ||
      Math.abs(frameForce.gravityY) > 0.1;

    const isActiveHabitatMotion =
      worldHabitat === 'strolling' ||
      worldHabitat === 'falling' ||
      worldHabitat === 'music_vibing' ||
      cursorChaseActive ||
      this.landingSquashAge >= 0;

    const isIdleEcoEligible =
      this.activeAction === null &&
      !this.isSpeaking &&
      !isActiveHabitatMotion &&
      isQuietAmbientBehavior &&
      !hasStrongPhysicsForce &&
      this.magicStrengthSmoothed <= 0.01 &&
      this.dizzyStrengthSmoothed <= 0.01 &&
      periodicVfx === 'none';

    return {
      params: out,
      externalForce: frameForce,
      allowAutoBlink:
        allowAutoBlink &&
        this.currentExpression !== 'sleepy' &&
        this.currentExpression !== 'love' &&
        this.currentExpression !== 'proud',
      activeBehavior: this.currentBehavior,
      activeExpression: this.currentExpression,
      isSpeaking: this.isSpeaking,
      stageOffsetX: this.stageOffsetXSmoothed,
      stageOffsetY: this.stageOffsetYSmoothed,
      stageZoomDelta: this.stageZoomDeltaSmoothed,
      magicCastStrength: this.magicStrengthSmoothed,
      dizzyStrength: this.dizzyStrengthSmoothed,
      activeAction: this.activeAction,
      isIdleEcoEligible,
      periodicVfx,
      cursorChaseActive,
      cursorCaughtTriggered,
      activePose,
      proceduralMotion: {
        walkPhase: this.procWalkPhase,
        walkAmp: this.procWalkAmp,
        sitAmount: this.procSitAmount,
        armRGripWeight: this.procArmRGripWeight,
        squashX: this.procSquashX,
        squashY: this.procSquashY,
        facingScale: this.procFacingScale,
      },
    };
  }

  public dispose(): void {
    this.stopSpeaking();
    if (this.audioSource) {
      try {
        this.audioSource.disconnect();
      } catch {
        // ignore
      }
      this.audioSource = null;
    }
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
      this.analyser = null;
    }
    this.audioEl = null;
  }
}
