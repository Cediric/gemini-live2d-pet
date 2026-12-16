import type { CircadianPhase, VfxKind } from './types';

type ParticleType =
  | 'star4'
  | 'star5'
  | 'confetti'
  | 'heart'
  | 'zzz'
  | 'ring'
  | 'note'
  | 'comic'
  | 'blush_spark';

interface CursorTrailPoint {
  x: number;
  y: number;
  age: number;
}

interface Particle {
  type: ParticleType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  age: number;
  life: number;
  rot: number;
  vrot: number;
  colorA: string;
  colorB: string;
  phase: number;
  glyph?: string;
}

interface AmbientStar {
  orbitAngle: number;
  orbitSpeed: number;
  radiusX: number;
  radiusY: number;
  offsetY: number;
  size: number;
  twinklePhase: number;
  twinkleSpeed: number;
  colorA: string;
  colorB: string;
}

export interface AmbientAnchor {
  headX: number;
  headY: number;
  shoulderSpan: number;
}

const STAR_PALETTES: readonly [string, string][] = [
  ['#a5b4fc', '#38bdf8'], // periwinkle -> cyan
  ['#c4b5fd', '#ec4899'], // lavender -> magenta
  ['#fde68a', '#f59e0b'], // starlight gold -> amber
  ['#e0e7ff', '#8b95f6'], // ice star -> periwinkle
];

const HEART_PALETTES: readonly [string, string][] = [
  ['#f9a8d4', '#ec4899'],
  ['#f472b6', '#db2777'],
  ['#fbcfe8', '#c084fc'],
];

const CIRCADIAN_STAR_THEMES: Record<
  CircadianPhase,
  {
    auraInner: string;
    auraMid: string;
    stars: readonly [string, string][];
    twinkleMult: number;
  }
> = {
  dawn: {
    auraInner: 'rgba(254, 240, 138, 0.15)',
    auraMid: 'rgba(251, 146, 60, 0.06)',
    stars: [
      ['#fef08a', '#f59e0b'],
      ['#fed7aa', '#fb923c'],
      ['#fbcfe8', '#f472b6'],
      ['#e0e7ff', '#a5b4fc'],
    ],
    twinkleMult: 1.05,
  },
  morning: {
    auraInner: 'rgba(253, 230, 138, 0.13)',
    auraMid: 'rgba(125, 211, 252, 0.05)',
    stars: [
      ['#fef08a', '#f59e0b'],
      ['#bae6fd', '#38bdf8'],
      ['#e0e7ff', '#8b95f6'],
      ['#f5d0fe', '#c084fc'],
    ],
    twinkleMult: 1.0,
  },
  afternoon: {
    auraInner: 'rgba(165, 180, 252, 0.12)',
    auraMid: 'rgba(56, 189, 248, 0.05)',
    stars: [
      ['#e0e7ff', '#8b95f6'],
      ['#bae6fd', '#38bdf8'],
      ['#f5d0fe', '#b794f6'],
      ['#fef08a', '#f59e0b'],
    ],
    twinkleMult: 1.0,
  },
  evening: {
    auraInner: 'rgba(216, 180, 254, 0.15)',
    auraMid: 'rgba(244, 114, 182, 0.065)',
    stars: [
      ['#f5d0fe', '#c084fc'],
      ['#fbcfe8', '#ec4899'],
      ['#fed7aa', '#f59e0b'],
      ['#c7d2fe', '#8b95f6'],
    ],
    twinkleMult: 0.92,
  },
  late_night: {
    auraInner: 'rgba(129, 140, 248, 0.14)',
    auraMid: 'rgba(167, 139, 250, 0.06)',
    stars: [
      ['#c7d2fe', '#6366f1'],
      ['#e9d5ff', '#a855f7'],
      ['#bae6fd', '#38bdf8'],
      ['#fde68a', '#eab308'],
    ],
    twinkleMult: 0.78,
  },
  deep_night: {
    auraInner: 'rgba(99, 102, 241, 0.13)',
    auraMid: 'rgba(139, 92, 246, 0.055)',
    stars: [
      ['#c7d2fe', '#818cf8'],
      ['#ddd6fe', '#a78bfa'],
      ['#e0f2fe', '#60a5fa'],
      ['#fef08a', '#ca8a04'],
    ],
    twinkleMult: 0.65,
  },
};

const NOTE_GLYPHS = ['♪', '♫', '♬'] as const;

export class StarParticleEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private width = 1;
  private height = 1;
  private dpr = 1;

  private particles: Particle[] = [];
  private ambientStars: AmbientStar[] = [];
  private ambientEnabled = true;
  private ambientAnchor: AmbientAnchor | null = null;
  private sleeping = false;
  private sleepAnchor: { x: number; y: number } | null = null;
  private sleepTimer = 0;
  private magicStrength = 0;
  private magicAnchor: { x: number; y: number } | null = null;
  private magicSpawnTimer = 0;
  private dizzyStrength = 0;
  private dizzyAnchor: { x: number; y: number } | null = null;
  private dizzySpawnTimer = 0;
  private circadianPhase: CircadianPhase = 'afternoon';
  private musicVibing = false;
  private musicAnchor: { x: number; y: number } | null = null;
  private musicSpawnTimer = 0;
  private fileDropTarget = 0;
  private fileDropStrength = 0;
  private fileDropAnchor: { x: number; y: number } | null = null;
  private fileDropSpawnTimer = 0;
  private flightGliding = false;
  private flightAnchor: { x: number; y: number } | null = null;
  private flightVelX = 0;
  private flightSpawnTimer = 0;
  private locomotionMode: 'none' | 'fly_dash' | 'walk_skip' = 'none';
  private locomotionAnchor: { x: number; y: number } | null = null;
  private locomotionVelX = 0;
  private locomotionStreakTimer = 0;
  private lastWalkStepBucket = -1;
  private cursorTrail: CursorTrailPoint[] = [];
  private cursorTrailSparkTimer = 0;
  private elapsed = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.initAmbientStars();
  }

  private initAmbientStars(): void {
    this.ambientStars = [
      {
        orbitAngle: 0.35,
        orbitSpeed: 0.34,
        radiusX: 0.72,
        radiusY: 0.42,
        offsetY: -0.25,
        size: 6.2,
        twinklePhase: 0.0,
        twinkleSpeed: 2.3,
        colorA: '#e0e7ff',
        colorB: '#8b95f6',
      },
      {
        orbitAngle: 2.4,
        orbitSpeed: -0.26,
        radiusX: 0.85,
        radiusY: 0.50,
        offsetY: 0.15,
        size: 5.0,
        twinklePhase: 1.7,
        twinkleSpeed: 2.9,
        colorA: '#f5d0fe',
        colorB: '#b794f6',
      },
      {
        orbitAngle: 4.5,
        orbitSpeed: 0.22,
        radiusX: 0.62,
        radiusY: 0.36,
        offsetY: -0.42,
        size: 4.6,
        twinklePhase: 3.1,
        twinkleSpeed: 3.4,
        colorA: '#fef08a',
        colorB: '#f59e0b',
      },
      {
        orbitAngle: 1.15,
        orbitSpeed: -0.19,
        radiusX: 0.94,
        radiusY: 0.48,
        offsetY: 0.48,
        size: 4.2,
        twinklePhase: 4.6,
        twinkleSpeed: 2.1,
        colorA: '#bae6fd',
        colorB: '#38bdf8',
      },
    ];
  }

  public resize(cssWidth: number, cssHeight: number, dpr = Math.min(window.devicePixelRatio || 1, 2)): void {
    const w = Math.max(1, Math.floor(cssWidth));
    const h = Math.max(1, Math.floor(cssHeight));
    const safeDpr = Math.max(1, Math.min(2, dpr));
    if (this.width === w && this.height === h && this.dpr === safeDpr) return;
    this.width = w;
    this.height = h;
    this.dpr = safeDpr;
    this.canvas.width = Math.floor(w * safeDpr);
    this.canvas.height = Math.floor(h * safeDpr);
  }

  public setAmbientConfig(enabled: boolean, anchor: AmbientAnchor | null): void {
    this.ambientEnabled = enabled;
    this.ambientAnchor = anchor;
  }

  public setSleeping(sleeping: boolean, headPos: { x: number; y: number } | null): void {
    this.sleeping = sleeping;
    this.sleepAnchor = headPos;
    if (!sleeping) this.sleepTimer = 0;
  }

  public setMagicCast(strength: number, handPos: { x: number; y: number } | null): void {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(strength) ? strength : 0));
    this.magicStrength = clamped;
    this.magicAnchor = handPos;
    if (clamped <= 0.01) this.magicSpawnTimer = 0;
  }

  public setDizzy(strength: number, headPos: { x: number; y: number } | null): void {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(strength) ? strength : 0));
    this.dizzyStrength = clamped;
    this.dizzyAnchor = headPos;
    if (clamped <= 0.01) this.dizzySpawnTimer = 0;
  }

  public setCircadianPhase(phase: CircadianPhase): void {
    this.circadianPhase = phase;
  }

  public setMusicVibing(active: boolean, headPos: { x: number; y: number } | null): void {
    this.musicVibing = active;
    this.musicAnchor = headPos;
    if (!active) this.musicSpawnTimer = 0;
  }

  public setFileDropHalo(active: boolean, centerPos: { x: number; y: number } | null): void {
    this.fileDropTarget = active ? 1 : 0;
    if (centerPos) this.fileDropAnchor = centerPos;
    if (!active) this.fileDropSpawnTimer = 0;
  }

  public setFlightGlide(
    active: boolean,
    anchor: { x: number; y: number } | null,
    velX = 0
  ): void {
    this.flightGliding = active;
    this.flightAnchor = anchor;
    this.flightVelX = Number.isFinite(velX) ? velX : 0;
    if (!active) this.flightSpawnTimer = 0;
  }

  /**
   * Wave 10 dynamic locomotion VFX:
   * - 'fly_dash': sleek pastel-indigo/cyan directional starlight wind-streak wake trailing flight
   * - 'walk_skip': tiny crisp stardust puffs popping cleanly on each footstep trough
   */
  public setLocomotionEffect(
    mode: 'none' | 'fly_dash' | 'walk_skip',
    anchor: { x: number; y: number } | null,
    velX = 0,
    walkPhase = 0
  ): void {
    this.locomotionMode = mode;
    this.locomotionAnchor = anchor;
    this.locomotionVelX = Number.isFinite(velX) ? velX : 0;
    if (mode !== 'walk_skip') {
      this.lastWalkStepBucket = -1;
    } else if (this.ambientEnabled && anchor) {
      const bucket = Math.floor(walkPhase / Math.PI);
      if (this.lastWalkStepBucket >= 0 && bucket !== this.lastWalkStepBucket) {
        this.emitStepPuff(anchor.x, anchor.y, velX);
      }
      this.lastWalkStepBucket = bucket;
    }
    if (mode === 'none') {
      this.locomotionStreakTimer = 0;
    }
  }

  public emitStepPuff(x: number, y: number, velX = 0): void {
    if (!this.ambientEnabled) return;
    const backDir = Math.abs(velX) > 10 ? -Math.sign(velX) : -1;
    for (let i = 0; i < 3; i++) {
      const [colorA, colorB] = STAR_PALETTES[Math.floor(Math.random() * STAR_PALETTES.length)];
      this.pushParticle({
        type: i === 0 ? 'star4' : 'star5',
        x: x + (Math.random() - 0.5) * 18,
        y: y + (Math.random() - 0.5) * 8,
        vx: backDir * (14 + Math.random() * 26) + (Math.random() - 0.5) * 14,
        vy: -(12 + Math.random() * 20),
        size: i === 0 ? 3.4 + Math.random() * 2.2 : 2.1 + Math.random() * 1.6,
        age: 0,
        life: 0.36 + Math.random() * 0.22,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 4.5,
        colorA,
        colorB,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  public emitFlyWindStreak(x: number, y: number, velX = 0): void {
    if (!this.ambientEnabled) return;
    const trailDir = Math.abs(velX) > 15 ? -Math.sign(velX) : -1;
    const [colorA, colorB] = STAR_PALETTES[Math.floor(Math.random() * STAR_PALETTES.length)];
    this.pushParticle({
      type: Math.random() < 0.65 ? 'star4' : 'star5',
      x: x + trailDir * (8 + Math.random() * 14),
      y: y + (Math.random() - 0.5) * 46,
      vx: trailDir * (52 + Math.random() * 56),
      vy: (Math.random() - 0.5) * 16,
      size: 2.6 + Math.random() * 3.4,
      age: 0,
      life: 0.38 + Math.random() * 0.24,
      rot: Math.random() * Math.PI,
      vrot: (Math.random() - 0.5) * 3.5,
      colorA,
      colorB,
      phase: Math.random() * Math.PI * 2,
    });
  }

  /**
   * Delicate shimmering starlight stardust trail emitted while floating/flying across the desktop.
   */
  public emitGlideTrail(x: number, y: number, velX = 0): void {
    if (!this.ambientEnabled) return;
    const driftDir = Math.abs(velX) > 25 ? -Math.sign(velX) : (Math.random() - 0.5) * 2;
    const [colorA, colorB] = STAR_PALETTES[Math.floor(Math.random() * STAR_PALETTES.length)];
    this.pushParticle({
      type: Math.random() < 0.72 ? 'star4' : 'star5',
      x: x + (Math.random() - 0.5) * 34,
      y: y + (Math.random() - 0.5) * 24,
      vx: driftDir * (14 + Math.random() * 24),
      vy: -(6 + Math.random() * 14),
      size: 3.2 + Math.random() * 4.4,
      age: 0,
      life: 0.78 + Math.random() * 0.45,
      rot: Math.random() * Math.PI,
      vrot: (Math.random() - 0.5) * 3.0,
      colorA,
      colorB,
      phase: Math.random() * Math.PI * 2,
    });
  }

  /**
   * Lush swirling Starlight Transformation Veil for silky outfit swaps & magical flourishes!
   */
  public emitTransformVeil(x: number, y: number, intensity = 1): void {
    if (!this.ambientEnabled) return;
    const scale = Math.max(0.75, Math.min(1.6, intensity));
    this.emitSparkleRing(x, y, 1.55 * scale);
    this.emitSparkleRing(x, y - 22, 1.1 * scale);
    this.emitStarBurst(x, y, Math.round(16 * scale));

    const swirlCount = Math.round(18 * scale);
    for (let i = 0; i < swirlCount; i++) {
      const frac = i / swirlCount;
      const angle = frac * Math.PI * 4;
      const radius = (22 + frac * 54) * scale;
      const [colorA, colorB] = STAR_PALETTES[i % STAR_PALETTES.length];
      this.pushParticle({
        type: i % 3 === 0 ? 'star5' : 'star4',
        x: x + Math.cos(angle) * radius,
        y: y + 48 - frac * 116 + Math.sin(angle) * 14,
        vx: -Math.sin(angle) * 42,
        vy: -(28 + Math.random() * 42),
        size: 4.5 + Math.random() * 5.2,
        age: 0,
        life: 0.85 + Math.random() * 0.45,
        rot: angle,
        vrot: (i % 2 === 0 ? 1 : -1) * 4.2,
        colorA,
        colorB,
        phase: frac * Math.PI * 2,
      });
    }
  }

  /**
   * Feeds rapid cat-toy cursor points to render an iridescent starlight teaser ribbon & trailing stardust.
   */
  public pushCursorTrail(x: number, y: number, active: boolean): void {
    if (!this.ambientEnabled || !active) return;
    const prev = this.cursorTrail[this.cursorTrail.length - 1];
    if (prev && Math.hypot(x - prev.x, y - prev.y) < 4) return;
    this.cursorTrail.push({ x, y, age: 0 });
    if (this.cursorTrail.length > 18) {
      this.cursorTrail.shift();
    }
    if (this.cursorTrailSparkTimer <= 0) {
      this.cursorTrailSparkTimer = 0.045;
      const [colorA, colorB] = STAR_PALETTES[Math.floor(Math.random() * STAR_PALETTES.length)];
      this.pushParticle({
        type: 'star4',
        x: x + (Math.random() - 0.5) * 10,
        y: y + (Math.random() - 0.5) * 10,
        vx: (Math.random() - 0.5) * 28,
        vy: -(16 + Math.random() * 26),
        size: 3.4 + Math.random() * 4.2,
        age: 0,
        life: 0.42 + Math.random() * 0.28,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 5,
        colorA,
        colorB,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  /**
   * Dazzling Bond Level-Up / Pomodoro Complete Starlight Confetti Burst!
   */
  public emitCelebration(x: number, y: number, intensity = 1): void {
    if (!this.ambientEnabled) return;
    const scale = Math.max(0.75, Math.min(1.6, intensity));
    this.emitSparkleRing(x, y, 1.35 * scale);
    this.emitSparkleRing(x, y - 16, 0.9 * scale);
    this.emitStarBurst(x, y, Math.round(14 * scale));

    const confettiColors: readonly [string, string][] = [
      ['#fef08a', '#f59e0b'],
      ['#fbcfe8', '#ec4899'],
      ['#bae6fd', '#38bdf8'],
      ['#ddd6fe', '#a855f7'],
      ['#a7f3d0', '#10b981'],
    ];

    const count = Math.round(24 * scale);
    for (let i = 0; i < count; i++) {
      const ang = -Math.PI * 0.88 + Math.random() * Math.PI * 0.76;
      const speed = 95 + Math.random() * 145;
      const [colorA, colorB] = confettiColors[i % confettiColors.length];
      this.pushParticle({
        type: i % 3 === 0 ? 'star5' : 'confetti',
        x: x + (Math.random() - 0.5) * 34,
        y: y + (Math.random() - 0.5) * 18,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed - 35,
        size: i % 3 === 0 ? 5.5 + Math.random() * 4.5 : 4.5 + Math.random() * 4.0,
        age: 0,
        life: 1.35 + Math.random() * 0.75,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 7.5,
        colorA,
        colorB,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  public hasActiveBurst(): boolean {
    return (
      this.particles.length > 0 ||
      this.cursorTrail.length > 0 ||
      this.magicStrength > 0.01 ||
      this.dizzyStrength > 0.01 ||
      this.fileDropStrength > 0.01 ||
      this.fileDropTarget > 0.01 ||
      this.musicVibing ||
      this.flightGliding
    );
  }

  public clear(): void {
    this.particles = [];
    this.cursorTrail = [];
    this.magicStrength = 0;
    this.dizzyStrength = 0;
    if (this.ctx) {
      this.ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
  }

  public emit(kind: VfxKind, x: number, y: number, intensity = 1): void {
    if (kind === 'none' || !this.ambientEnabled) return;
    const scale = Math.max(0.6, Math.min(1.8, intensity));

    switch (kind) {
      case 'stars':
        this.emitStarBurst(x, y, Math.round(9 * scale));
        break;
      case 'sparkle':
        this.emitSparkleRing(x, y, scale);
        this.emitStarBurst(x, y, Math.round(11 * scale));
        break;
      case 'starburst':
        this.emitSparkleRing(x, y, scale * 1.45);
        this.emitSparkleRing(x, y - 14, scale * 1.0);
        this.emitStarBurst(x, y, Math.round(18 * scale));
        this.emitMagicBurst(x, y, Math.round(8 * scale));
        break;
      case 'hearts':
        this.emitHearts(x, y, Math.round(6 * scale));
        this.emitStarBurst(x, y, Math.round(3 * scale));
        break;
      case 'zzz':
        this.emitSleepGlyph(x, y);
        break;
      case 'music':
        this.emitMusicNotes(x, y, Math.round(4 * scale));
        this.emitStarBurst(x, y, 4);
        break;
      case 'exclamation':
        this.emitComicMark('!', x, y);
        this.emitStarBurst(x, y, 5);
        break;
      case 'blush':
        this.emitBlushMotes(x, y, Math.round(6 * scale));
        break;
      case 'magic':
        this.emitSparkleRing(x, y, scale * 1.35);
        this.emitMagicBurst(x, y, Math.round(14 * scale));
        break;
      case 'dizzy':
        this.emitDizzyBurst(x, y, Math.round(8 * scale));
        break;
    }
  }

  public emitStarBurst(x: number, y: number, count = 10): void {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const speed = 38 + Math.random() * 88;
      const [colorA, colorB] = STAR_PALETTES[i % STAR_PALETTES.length];
      this.pushParticle({
        type: 'star4',
        x: x + (Math.random() - 0.5) * 14,
        y: y + (Math.random() - 0.5) * 14,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 22,
        size: 5 + Math.random() * 7.5,
        age: 0,
        life: 0.72 + Math.random() * 0.55,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 3.8,
        colorA,
        colorB,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  public emitSparkleRing(x: number, y: number, scale = 1): void {
    this.pushParticle({
      type: 'ring',
      x,
      y,
      vx: 0,
      vy: 0,
      size: 14 * scale,
      age: 0,
      life: 0.62,
      rot: 0,
      vrot: 1.6,
      colorA: '#c4b5fd',
      colorB: '#38bdf8',
      phase: 0,
    });
  }

  public emitHearts(x: number, y: number, count = 6): void {
    for (let i = 0; i < count; i++) {
      const [colorA, colorB] = HEART_PALETTES[i % HEART_PALETTES.length];
      this.pushParticle({
        type: 'heart',
        x: x + (Math.random() - 0.5) * 44,
        y: y + (Math.random() - 0.5) * 18,
        vx: (Math.random() - 0.5) * 28,
        vy: -(34 + Math.random() * 44),
        size: 7.5 + Math.random() * 5.5,
        age: 0,
        life: 1.05 + Math.random() * 0.55,
        rot: (Math.random() - 0.5) * 0.35,
        vrot: (Math.random() - 0.5) * 0.6,
        colorA,
        colorB,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  public emitSleepGlyph(x: number, y: number): void {
    const glyph = Math.random() < 0.5 ? 'Z' : 'z';
    this.pushParticle({
      type: 'zzz',
      x: x + (Math.random() - 0.5) * 14,
      y: y - 8,
      vx: 10 + Math.random() * 14,
      vy: -(22 + Math.random() * 14),
      size: glyph === 'Z' ? 16 : 12,
      age: 0,
      life: 1.9,
      rot: -0.14,
      vrot: 0.12,
      colorA: '#e0e7ff',
      colorB: '#a78bfa',
      phase: Math.random() * Math.PI * 2,
      glyph,
    });
  }

  public emitMusicNotes(x: number, y: number, count = 4): void {
    for (let i = 0; i < count; i++) {
      const [colorA, colorB] = STAR_PALETTES[i % STAR_PALETTES.length];
      this.pushParticle({
        type: 'note',
        x: x + (Math.random() - 0.5) * 40,
        y: y + (Math.random() - 0.5) * 12,
        vx: (Math.random() - 0.5) * 32,
        vy: -(28 + Math.random() * 34),
        size: 13 + Math.random() * 5,
        age: 0,
        life: 1.2 + Math.random() * 0.45,
        rot: (Math.random() - 0.5) * 0.25,
        vrot: (Math.random() - 0.5) * 0.5,
        colorA,
        colorB,
        phase: Math.random() * Math.PI * 2,
        glyph: NOTE_GLYPHS[i % NOTE_GLYPHS.length],
      });
    }
  }

  public emitComicMark(symbol: '!' | '?', x: number, y: number): void {
    this.pushParticle({
      type: 'comic',
      x,
      y: y - 14,
      vx: symbol === '!' ? 8 : -8,
      vy: -24,
      size: 22,
      age: 0,
      life: 1.05,
      rot: symbol === '!' ? 0.12 : -0.1,
      vrot: 0,
      colorA: symbol === '!' ? '#fde68a' : '#bae6fd',
      colorB: symbol === '!' ? '#ec4899' : '#8b95f6',
      phase: 0,
      glyph: symbol,
    });
  }

  public emitBlushMotes(x: number, y: number, count = 6): void {
    for (let i = 0; i < count; i++) {
      this.pushParticle({
        type: 'blush_spark',
        x: x + (Math.random() - 0.5) * 52,
        y: y + (Math.random() - 0.5) * 20,
        vx: (Math.random() - 0.5) * 14,
        vy: -(10 + Math.random() * 18),
        size: 8 + Math.random() * 7,
        age: 0,
        life: 0.95 + Math.random() * 0.45,
        rot: 0,
        vrot: 0,
        colorA: '#fbcfe8',
        colorB: '#f472b6',
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  public emitMagicBurst(x: number, y: number, count = 14): void {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
      const radius = 12 + Math.random() * 34;
      const speed = 26 + Math.random() * 72;
      const [colorA, colorB] = STAR_PALETTES[i % STAR_PALETTES.length];
      this.pushParticle({
        type: 'star4',
        x: x + Math.cos(angle) * radius,
        y: y + Math.sin(angle) * radius,
        vx: Math.cos(angle) * speed * 0.72,
        vy: Math.sin(angle) * speed * 0.55 - 48 - Math.random() * 36,
        size: 4.5 + Math.random() * 7.2,
        age: 0,
        life: 0.8 + Math.random() * 0.6,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 4.5,
        colorA,
        colorB,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  public emitDizzyBurst(x: number, y: number, count = 8): void {
    const dizzyPalettes: readonly [string, string][] = [
      ['#fef08a', '#f59e0b'],
      ['#fbcfe8', '#ec4899'],
      ['#e0e7ff', '#a78bfa'],
    ];
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count;
      const [colorA, colorB] = dizzyPalettes[i % dizzyPalettes.length];
      this.pushParticle({
        type: 'star4',
        x: x + Math.cos(angle) * 32,
        y: y + Math.sin(angle) * 12,
        vx: Math.cos(angle) * 42,
        vy: Math.sin(angle) * 18 - 18,
        size: 5 + Math.random() * 5,
        age: 0,
        life: 0.78 + Math.random() * 0.45,
        rot: angle,
        vrot: 4.2,
        colorA,
        colorB,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  private pushParticle(p: Particle): void {
    if (this.particles.length >= 160) {
      this.particles.shift();
    }
    this.particles.push(p);
  }

  public updateAndDraw(dtRaw: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const dt = Math.min(Math.max(dtRaw, 0.001), 0.05);
    this.elapsed += dt;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);

    // Smooth file-drop halo strength blend & cat-toy cursor trail aging
    this.fileDropStrength +=
      (this.fileDropTarget - this.fileDropStrength) * (1 - Math.exp(-dt * 11));
    if (this.cursorTrailSparkTimer > 0) {
      this.cursorTrailSparkTimer = Math.max(0, this.cursorTrailSparkTimer - dt);
    }
    for (let i = this.cursorTrail.length - 1; i >= 0; i--) {
      this.cursorTrail[i].age += dt;
      if (this.cursorTrail[i].age >= 0.42) {
        this.cursorTrail.splice(i, 1);
      }
    }

    // Periodic sleep Zzz emission
    if (this.ambientEnabled && this.sleeping && this.sleepAnchor) {
      this.sleepTimer -= dt;
      if (this.sleepTimer <= 0) {
        this.emitSleepGlyph(this.sleepAnchor.x + 28, this.sleepAnchor.y - 26);
        this.sleepTimer = 1.15;
      }
    }

    // Periodic floating ♪ ♫ music notes during Desktop World music_vibing
    if (this.ambientEnabled && this.musicVibing && this.musicAnchor) {
      this.musicSpawnTimer -= dt;
      if (this.musicSpawnTimer <= 0) {
        this.musicSpawnTimer = 1.15 + Math.random() * 0.45;
        const side = Math.random() < 0.5 ? -1 : 1;
        this.emitMusicNotes(this.musicAnchor.x + side * (22 + Math.random() * 18), this.musicAnchor.y - 16, 1);
      }
    }

    // Periodic rising sparkles when dragging OS file/image over Gemini娘
    if (this.fileDropStrength > 0.2 && this.fileDropAnchor) {
      this.fileDropSpawnTimer -= dt;
      if (this.fileDropSpawnTimer <= 0) {
        this.fileDropSpawnTimer = 0.14;
        const ang = Math.random() * Math.PI * 2;
        const rad = Math.max(52, (this.ambientAnchor?.shoulderSpan ?? 72) * 1.1) * (0.75 + Math.random() * 0.45);
        const [colorA, colorB] = STAR_PALETTES[Math.floor(Math.random() * STAR_PALETTES.length)];
        this.pushParticle({
          type: 'star4',
          x: this.fileDropAnchor.x + Math.cos(ang) * rad,
          y: this.fileDropAnchor.y + Math.sin(ang) * rad * 0.85,
          vx: -Math.cos(ang) * 28,
          vy: -Math.sin(ang) * 24 - 16,
          size: 4.5 + Math.random() * 5.2,
          age: 0,
          life: 0.65 + Math.random() * 0.35,
          rot: ang,
          vrot: 3.4,
          colorA,
          colorB,
          phase: Math.random() * Math.PI * 2,
        });
      }
    }

    // Periodic rising stardust during active Magic Cast
    if (this.ambientEnabled && this.magicStrength > 0.14 && this.magicAnchor) {
      this.magicSpawnTimer -= dt;
      if (this.magicSpawnTimer <= 0) {
        this.magicSpawnTimer = 0.085;
        const baseR = Math.max(38, Math.min(76, (this.ambientAnchor?.shoulderSpan ?? 68) * 0.78));
        const ang = Math.random() * Math.PI * 2;
        const rad = baseR * (0.45 + Math.random() * 0.72);
        const [colorA, colorB] = STAR_PALETTES[Math.floor(Math.random() * STAR_PALETTES.length)];
        this.pushParticle({
          type: 'star4',
          x: this.magicAnchor.x + Math.cos(ang) * rad,
          y: this.magicAnchor.y + Math.sin(ang) * rad * 0.85,
          vx: (Math.random() - 0.5) * 22 + Math.cos(ang) * 14,
          vy: -(48 + Math.random() * 56),
          size: 3.4 + Math.random() * 5.2,
          age: 0,
          life: 0.65 + Math.random() * 0.45,
          rot: Math.random() * Math.PI,
          vrot: (Math.random() - 0.5) * 4.5,
          colorA,
          colorB,
          phase: Math.random() * Math.PI * 2,
        });
      }
    }

    // Periodic trailing dizzy motes above head
    if (this.ambientEnabled && this.dizzyStrength > 0.18 && this.dizzyAnchor) {
      this.dizzySpawnTimer -= dt;
      if (this.dizzySpawnTimer <= 0) {
        this.dizzySpawnTimer = 0.24;
        const ang = this.elapsed * 4.5 + Math.random() * Math.PI * 2;
        const rx = Math.max(40, Math.min(72, (this.ambientAnchor?.shoulderSpan ?? 66) * 0.76));
        const ry = rx * 0.34;
        const [colorA, colorB] = Math.random() < 0.6 ? ['#fef08a', '#f59e0b'] : ['#fbcfe8', '#ec4899'];
        this.pushParticle({
          type: 'star4',
          x: this.dizzyAnchor.x + Math.cos(ang) * rx,
          y: this.dizzyAnchor.y + Math.sin(ang) * ry,
          vx: -Math.sin(ang) * 18,
          vy: -(12 + Math.random() * 14),
          size: 3.2 + Math.random() * 3.4,
          age: 0,
          life: 0.55 + Math.random() * 0.3,
          rot: ang,
          vrot: 3.2,
          colorA,
          colorB,
          phase: Math.random() * Math.PI * 2,
        });
      }
    }

    // Periodic starlight flight stardust trail while gliding/floating
    if (this.ambientEnabled && this.flightGliding && this.flightAnchor) {
      this.flightSpawnTimer -= dt;
      if (this.flightSpawnTimer <= 0) {
        const fast = Math.abs(this.flightVelX) > 40;
        this.flightSpawnTimer = fast ? 0.14 : 0.34;
        this.emitGlideTrail(this.flightAnchor.x, this.flightAnchor.y, this.flightVelX);
      }
    }

    // Wave 10 dynamic fly_dash directional starlight wind-streak wake
    if (this.ambientEnabled && this.locomotionMode === 'fly_dash' && this.locomotionAnchor) {
      this.locomotionStreakTimer -= dt;
      if (this.locomotionStreakTimer <= 0) {
        this.locomotionStreakTimer = 0.085;
        this.emitFlyWindStreak(this.locomotionAnchor.x, this.locomotionAnchor.y, this.locomotionVelX);
      }
    }

    // 1. Crisp vector 4-point Gemini stardust (ZERO muddy blurred background disc on transparent desktop!)
    if (this.ambientEnabled && this.ambientAnchor) {
      const { headX, headY, shoulderSpan } = this.ambientAnchor;
      const span = Math.max(42, shoulderSpan);
      const theme = CIRCADIAN_STAR_THEMES[this.circadianPhase] ?? CIRCADIAN_STAR_THEMES.afternoon;

      for (let i = 0; i < this.ambientStars.length; i++) {
        const s = this.ambientStars[i];
        s.orbitAngle += s.orbitSpeed * theme.twinkleMult * dt;
        const sx = headX + Math.cos(s.orbitAngle) * span * s.radiusX;
        const sy = headY + span * s.offsetY + Math.sin(s.orbitAngle * 1.15) * span * s.radiusY;
        const twinkle =
          0.32 +
          0.68 * (0.5 + 0.5 * Math.sin(this.elapsed * s.twinkleSpeed * theme.twinkleMult + s.twinklePhase));
        const r = s.size * (0.72 + 0.38 * twinkle);
        const [cA, cB] = theme.stars[i % theme.stars.length];
        this.drawFourPointStar(ctx, sx, sy, r, this.elapsed * 0.25 + i, cA, cB, twinkle * 0.78);
      }
    }

    // 1a. Iridescent 4-Point Gemini Starlight File Drag-and-Drop Halo
    if (this.fileDropStrength > 0.01 && (this.fileDropAnchor || this.ambientAnchor)) {
      const anchor = this.fileDropAnchor ?? {
        x: this.ambientAnchor!.headX,
        y: this.ambientAnchor!.headY + (this.ambientAnchor!.shoulderSpan || 64) * 0.45,
      };
      const baseR = Math.max(66, Math.min(138, (this.ambientAnchor?.shoulderSpan ?? 74) * 1.38));
      this.drawFileDropHalo(ctx, anchor.x, anchor.y, this.fileDropStrength, baseR);
    }

    // 1b. Gemini 4-Point Starlight Magic Circle around outstretched left hand
    if (this.ambientEnabled && this.magicStrength > 0.01 && this.magicAnchor) {
      const baseR = Math.max(40, Math.min(82, (this.ambientAnchor?.shoulderSpan ?? 68) * 0.84));
      this.drawMagicCircle(ctx, this.magicAnchor.x, this.magicAnchor.y, this.magicStrength, baseR);
    }

    // 1c. Orbiting Dizzy Stars Halo above head
    if (this.ambientEnabled && this.dizzyStrength > 0.01 && this.dizzyAnchor) {
      const rx = Math.max(42, Math.min(76, (this.ambientAnchor?.shoulderSpan ?? 66) * 0.8));
      this.drawDizzyStars(ctx, this.dizzyAnchor.x, this.dizzyAnchor.y, this.dizzyStrength, rx);
    }

    // 1d. Cat-Toy Iridescent Starlight Teaser Ribbon following rapid cursor waving
    if (this.ambientEnabled && this.cursorTrail.length >= 2) {
      this.drawCursorTeaserRibbon(ctx);
    }

    // 2. Active burst & reaction particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.particles.splice(i, 1);
        continue;
      }

      const t = p.age / p.life;
      if (p.type === 'star4') {
        p.vx *= Math.pow(0.24, dt);
        p.vy *= Math.pow(0.32, dt);
        p.vy += 26 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vrot * dt;
        const alpha = t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85;
        const pulse = 0.85 + 0.25 * Math.sin(this.elapsed * 14 + p.phase);
        this.drawFourPointStar(ctx, p.x, p.y, p.size * pulse * (1 - t * 0.35), p.rot, p.colorA, p.colorB, alpha);
      } else if (p.type === 'star5') {
        p.vx *= Math.pow(0.42, dt);
        p.vy *= Math.pow(0.55, dt);
        p.vy += 125 * dt;
        p.x += (p.vx + Math.sin(this.elapsed * 6 + p.phase) * 14) * dt;
        p.y += p.vy * dt;
        p.rot += p.vrot * dt;
        const alpha = t < 0.12 ? t / 0.12 : 1 - Math.pow((t - 0.12) / 0.88, 1.3);
        this.drawFivePointStar(ctx, p.x, p.y, p.size * (1 - t * 0.25), p.rot, p.colorA, p.colorB, alpha);
      } else if (p.type === 'confetti') {
        p.vx *= Math.pow(0.38, dt);
        p.vy *= Math.pow(0.52, dt);
        p.vy += 118 * dt;
        p.x += (p.vx + Math.sin(this.elapsed * 7.5 + p.phase) * 22) * dt;
        p.y += p.vy * dt;
        p.rot += p.vrot * dt;
        const alpha = t < 0.1 ? t / 0.1 : 1 - Math.pow((t - 0.1) / 0.9, 1.35);
        const flutter = 0.35 + 0.65 * Math.abs(Math.cos(this.elapsed * 9 + p.phase));
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(1, flutter);
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.fillStyle = p.colorA;
        ctx.shadowColor = p.colorB;
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.moveTo(0, -p.size);
        ctx.lineTo(p.size * 0.68, 0);
        ctx.lineTo(0, p.size);
        ctx.lineTo(-p.size * 0.68, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else if (p.type === 'ring') {
        const ease = 1 - Math.pow(1 - t, 3);
        const radius = p.size + ease * 58;
        const alpha = (1 - t) * 0.82;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.globalAlpha = alpha;
        const grad = ctx.createLinearGradient(-radius, -radius, radius, radius);
        grad.addColorStop(0, p.colorA);
        grad.addColorStop(0.5, '#f472b6');
        grad.addColorStop(1, p.colorB);
        ctx.strokeStyle = grad;
        ctx.lineWidth = Math.max(1, 3.2 * (1 - t));
        ctx.shadowColor = '#a78bfa';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (p.type === 'heart') {
        p.x += (p.vx + Math.sin(this.elapsed * 5 + p.phase) * 18) * dt;
        p.y += p.vy * dt;
        p.rot += p.vrot * dt;
        const pop = t < 0.18 ? 0.4 + (t / 0.18) * 0.7 : 1.1 - t * 0.25;
        const alpha = t < 0.12 ? t / 0.12 : 1 - Math.pow((t - 0.12) / 0.88, 1.5);
        this.drawHeart(ctx, p.x, p.y, p.size * pop, p.rot, p.colorA, p.colorB, alpha);
      } else if (p.type === 'zzz' || p.type === 'note') {
        p.x += (p.vx + Math.sin(this.elapsed * 3.5 + p.phase) * 14) * dt;
        p.y += p.vy * dt;
        const alpha = t < 0.16 ? t / 0.16 : 1 - (t - 0.16) / 0.84;
        const scale = p.type === 'zzz' ? 0.78 + t * 0.48 : 0.9 + Math.sin(t * Math.PI) * 0.25;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot + Math.sin(this.elapsed * 3 + p.phase) * 0.08);
        ctx.scale(scale, scale);
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.font = `700 ${p.size}px "SF Pro Display", "Inter", system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = p.colorB;
        ctx.shadowBlur = 10;
        ctx.fillStyle = p.colorA;
        ctx.fillText(p.glyph ?? 'Z', 0, 0);
        ctx.restore();
      } else if (p.type === 'comic') {
        p.x += p.vx * dt * (1 - t);
        p.y += p.vy * dt * (1 - t);
        const bounce = t < 0.22 ? 0.35 + Math.sin((t / 0.22) * (Math.PI * 0.65)) * 0.92 : 1.05;
        const alpha = t < 0.72 ? 1 : 1 - (t - 0.72) / 0.28;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(bounce, bounce);
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.font = `800 ${p.size}px "SF Pro Display", "Inter", system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(13, 16, 32, 0.85)';
        ctx.strokeText(p.glyph ?? '!', 0, 0);
        const grad = ctx.createLinearGradient(0, -12, 0, 12);
        grad.addColorStop(0, p.colorA);
        grad.addColorStop(1, p.colorB);
        ctx.shadowColor = p.colorB;
        ctx.shadowBlur = 14;
        ctx.fillStyle = grad;
        ctx.fillText(p.glyph ?? '!', 0, 0);
        ctx.restore();
      } else if (p.type === 'blush_spark') {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const alpha = Math.sin(t * Math.PI) * 0.62;
        ctx.save();
        ctx.globalAlpha = Math.max(0, alpha);
        const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size);
        grad.addColorStop(0, p.colorA);
        grad.addColorStop(0.55, p.colorB);
        grad.addColorStop(1, 'rgba(236, 72, 153, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  private drawFourPointStar(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    rot: number,
    colorA: string,
    colorB: string,
    alpha: number
  ): void {
    if (alpha <= 0.01 || r <= 0.4) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.25);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.38, colorA);
    grad.addColorStop(1, colorB);

    ctx.shadowColor = colorB;
    ctx.shadowBlur = r * 1.45;
    ctx.fillStyle = grad;

    // Iconic concave 4-point Gemini sparkle silhouette
    const inner = r * 0.22;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(inner * 0.35, -inner * 0.35, r, 0);
    ctx.quadraticCurveTo(inner * 0.35, inner * 0.35, 0, r);
    ctx.quadraticCurveTo(-inner * 0.35, inner * 0.35, -r, 0);
    ctx.quadraticCurveTo(-inner * 0.35, -inner * 0.35, 0, -r);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawHeart(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    size: number,
    rot: number,
    colorA: string,
    colorB: string,
    alpha: number
  ): void {
    if (alpha <= 0.01 || size <= 0.5) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    const s = size * 0.095;
    ctx.scale(s, s);

    const grad = ctx.createLinearGradient(-8, -8, 8, 10);
    grad.addColorStop(0, colorA);
    grad.addColorStop(1, colorB);
    ctx.shadowColor = colorB;
    ctx.shadowBlur = 10;
    ctx.fillStyle = grad;

    ctx.beginPath();
    ctx.moveTo(0, 4);
    ctx.bezierCurveTo(-10, -4, -12, -13, -5, -13);
    ctx.bezierCurveTo(-1.5, -13, 0, -9.5, 0, -8);
    ctx.bezierCurveTo(0, -9.5, 1.5, -13, 5, -13);
    ctx.bezierCurveTo(12, -13, 10, -4, 0, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawCursorTeaserRibbon(ctx: CanvasRenderingContext2D): void {
    const pts = this.cursorTrail;
    if (pts.length < 2) return;
    const head = pts[pts.length - 1];
    const headAlpha = Math.max(0, 1 - head.age / 0.42);
    if (headAlpha <= 0.02) return;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const colors = ['#38bdf8', '#a5b4fc', '#c084fc', '#f472b6', '#fde68a'];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const frac = i / (pts.length - 1);
      const fade = Math.max(0, 1 - b.age / 0.42) * frac;
      if (fade <= 0.01) continue;
      ctx.strokeStyle = colors[i % colors.length];
      ctx.globalAlpha = fade * 0.78;
      ctx.lineWidth = 1.2 + frac * 4.4;
      ctx.shadowColor = '#a78bfa';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();

    this.drawFourPointStar(
      ctx,
      head.x,
      head.y,
      6.5 * (0.65 + 0.35 * headAlpha),
      this.elapsed * 4.2,
      '#ffffff',
      '#c084fc',
      headAlpha * 0.92
    );
  }

  private drawFileDropHalo(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    strength: number,
    baseR: number
  ): void {
    const pulse = 1 + 0.05 * Math.sin(this.elapsed * 5.6);
    const r = baseR * (0.86 + 0.14 * strength) * pulse;
    if (r <= 4) return;

    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = Math.max(0, Math.min(1, strength));

    // Crisp iridescent drop ring & orbiting 4-point stars (no muddy radial fill disc!)
    const grad = ctx.createLinearGradient(-r, -r, r, r);
    grad.addColorStop(0, '#38bdf8');
    grad.addColorStop(0.35, '#a5b4fc');
    grad.addColorStop(0.7, '#e879f9');
    grad.addColorStop(1, '#fde68a');

    ctx.save();
    ctx.rotate(this.elapsed * 0.9);
    ctx.strokeStyle = grad;
    ctx.lineWidth = 2.4;
    ctx.shadowColor = '#a78bfa';
    ctx.shadowBlur = 16;
    ctx.setLineDash([12, 7]);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Counter-rotating inner starlight ring
    ctx.save();
    ctx.rotate(-this.elapsed * 1.25);
    ctx.strokeStyle = 'rgba(224, 231, 255, 0.72)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.84, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // 4 cardinal iridescent Gemini 4-point stars orbiting the drop halo
    for (let i = 0; i < 4; i++) {
      const ang = this.elapsed * 1.15 + (Math.PI * i) / 2;
      const sx = Math.cos(ang) * r;
      const sy = Math.sin(ang) * r;
      const [cA, cB] = STAR_PALETTES[i % STAR_PALETTES.length];
      this.drawFourPointStar(ctx, sx, sy, 9.5 + Math.sin(this.elapsed * 7 + i) * 2.0, ang, cA, cB, strength * 0.96);
    }

    ctx.restore();
  }

  private drawMagicCircle(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    strength: number,
    baseR: number
  ): void {
    const ease = 1 - Math.pow(1 - strength, 2.2);
    const pulse = 1 + 0.045 * Math.sin(this.elapsed * 6.4);
    const r = baseR * (0.42 + 0.58 * ease) * pulse;
    if (r <= 2) return;

    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = Math.max(0, Math.min(1, strength));

    // Iridescent radial glow backdrop
    const aura = ctx.createRadialGradient(0, 0, r * 0.08, 0, 0, r * 1.38);
    aura.addColorStop(0, 'rgba(224, 231, 255, 0.52)');
    aura.addColorStop(0.35, 'rgba(167, 139, 250, 0.32)');
    aura.addColorStop(0.7, 'rgba(56, 189, 248, 0.16)');
    aura.addColorStop(1, 'rgba(236, 72, 153, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.38, 0, Math.PI * 2);
    ctx.fill();

    // Iridescent ring gradient
    const ringGrad = ctx.createLinearGradient(-r, -r, r, r);
    ringGrad.addColorStop(0, '#38bdf8');
    ringGrad.addColorStop(0.35, '#a78bfa');
    ringGrad.addColorStop(0.68, '#f472b6');
    ringGrad.addColorStop(1, '#fde68a');

    // Outer glowing solid ring
    ctx.save();
    ctx.rotate(this.elapsed * 0.75);
    ctx.strokeStyle = ringGrad;
    ctx.shadowColor = '#a78bfa';
    ctx.shadowBlur = 14;
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    // Outer rune dashed ring
    ctx.setLineDash([7, 5, 2, 5]);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = 'rgba(224, 231, 255, 0.88)';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.88, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // 8 radiant rune tick notches on outer ring
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * 2 * i) / 8;
      const c = Math.cos(a);
      const s = Math.sin(a);
      ctx.beginPath();
      ctx.moveTo(c * r * 0.82, s * r * 0.82);
      ctx.lineTo(c * r * 1.05, s * r * 1.05);
      ctx.stroke();
    }
    ctx.restore();

    // Counter-rotating inner arcane ring + inscribed dual-diamond starlight octagram
    ctx.save();
    ctx.rotate(-this.elapsed * 1.35);
    ctx.strokeStyle = ringGrad;
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 10;
    ctx.lineWidth = 1.45;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.64, 0, Math.PI * 2);
    ctx.stroke();

    const sq = r * 0.86;
    for (let k = 0; k < 2; k++) {
      ctx.save();
      ctx.rotate(k * (Math.PI / 4));
      ctx.strokeStyle = k === 0 ? 'rgba(196, 181, 253, 0.85)' : 'rgba(125, 211, 252, 0.85)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(0, -sq);
      ctx.lineTo(sq, 0);
      ctx.lineTo(0, sq);
      ctx.lineTo(-sq, 0);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    // Central luminous concave Gemini 4-point star
    this.drawFourPointStar(
      ctx,
      0,
      0,
      r * (0.46 + 0.06 * Math.sin(this.elapsed * 8.2)),
      this.elapsed * 0.45,
      '#e0e7ff',
      '#a78bfa',
      strength * 0.96
    );
    this.drawFourPointStar(
      ctx,
      0,
      0,
      r * 0.25,
      -this.elapsed * 0.9 + Math.PI / 4,
      '#fde68a',
      '#38bdf8',
      strength * 0.88
    );

    // 6 orbiting starlight rune diamonds & mini-stars
    for (let i = 0; i < 6; i++) {
      const ang = this.elapsed * 1.85 + (Math.PI * 2 * i) / 6;
      const ox = Math.cos(ang) * r * 1.16;
      const oy = Math.sin(ang) * r * 1.02;
      const [cA, cB] = STAR_PALETTES[i % STAR_PALETTES.length];
      if (i % 2 === 0) {
        this.drawFourPointStar(ctx, ox, oy, 6.2 + Math.sin(this.elapsed * 9 + i) * 1.5, ang, cA, cB, strength * 0.95);
      } else {
        ctx.save();
        ctx.translate(ox, oy);
        ctx.rotate(ang + Math.PI / 4);
        ctx.fillStyle = cA;
        ctx.shadowColor = cB;
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.moveTo(0, -4.5);
        ctx.lineTo(3.4, 0);
        ctx.lineTo(0, 4.5);
        ctx.lineTo(-3.4, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    ctx.restore();
  }

  private drawDizzyStars(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    strength: number,
    rx: number
  ): void {
    const ry = rx * 0.34;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.08 + Math.sin(this.elapsed * 3.8) * 0.08);
    ctx.globalAlpha = Math.max(0, Math.min(1, strength));

    // Faint glowing halo ellipse trail
    ctx.save();
    ctx.strokeStyle = 'rgba(253, 230, 138, 0.34)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([5, 6]);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    const palettes: readonly [string, string][] = [
      ['#fef08a', '#f59e0b'], // bright gold
      ['#fbcfe8', '#ec4899'], // sakura pink
      ['#fde68a', '#fbbf24'], // warm starlight gold
      ['#e0e7ff', '#a78bfa'], // lavender
    ];

    // 4 orbiting tilted stars with depth scaling and motion arcs
    for (let i = 0; i < 4; i++) {
      const angle = this.elapsed * 4.5 + (Math.PI * 2 * i) / 4;
      const sx = Math.cos(angle) * rx;
      const sy = Math.sin(angle) * ry;
      const depth = 0.5 + 0.5 * Math.sin(angle); // 1 = front, 0 = back
      const starR = (6.4 + depth * 4.2) * (0.65 + 0.35 * strength);
      const [cA, cB] = palettes[i % palettes.length];

      // Subtle comet tail arc behind each star
      ctx.save();
      ctx.strokeStyle = cA;
      ctx.globalAlpha = strength * (0.2 + 0.25 * depth);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, angle - 0.55, angle - 0.06);
      ctx.stroke();
      ctx.restore();

      this.drawFivePointStar(
        ctx,
        sx,
        sy,
        starR,
        this.elapsed * 3.6 + i * 1.1,
        cA,
        cB,
        strength * (0.58 + 0.42 * depth)
      );
    }

    ctx.restore();
  }

  private drawFivePointStar(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    rot: number,
    colorA: string,
    colorB: string,
    alpha: number
  ): void {
    if (alpha <= 0.01 || r <= 0.4) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.2);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.45, colorA);
    grad.addColorStop(1, colorB);

    ctx.shadowColor = colorB;
    ctx.shadowBlur = r * 1.3;
    ctx.fillStyle = grad;

    const inner = r * 0.46;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI * i) / 5 - Math.PI / 2;
      const rad = i % 2 === 0 ? r : inner;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
