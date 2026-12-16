import {
  createDefaultParams,
  type ParamValues,
  type PhysicsConfig,
  type PhysicsExternalForce,
} from '../types/live2d.ts';
import { MultiPendulumChain } from './bezierWarp.ts';

function clampVal(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function softSat(v: number, lim: number): number {
  if (!Number.isFinite(v)) return 0;
  return lim * Math.tanh(v / lim);
}

/**
 * Crisp, overdamped default physics preset (ζ >= 0.92 across all chains,
 * 65%-reduced eye jelly, zero rubbery overshoot).
 */
export const DEFAULT_PHYSICS_CONFIG: Readonly<PhysicsConfig> = Object.freeze({
  enabled: true,
  hairStiffness: 1.05,
  hairDamping: 1.18,
  eyeJellyIntensity: 0.35,
  clothIntensity: 0.78,
  earBounce: 0.62,
  bustIntensity: 0,
  bustSoftness: 0.8,
  breathEnabled: true,
  breathSpeed: 0.95,
  breathAmp: 0.75,
  autoBlink: true,
  blinkInterval: 3.6,
  ledPulse: true,
});

/**
 * WebGL2 Coupled Pendulum Physics Engine
 *
 * Implements 11 overdamped / critically-damped spring-pendulum chains plus a damped 2D bust spring:
 * - Low-pass filtered & velocity-clamped input derivatives (zero spike twitching on pose changes)
 * - Low-pass filtered external forces (crisp drag/wind response with zero snap)
 * - Overdamped ζ >= 0.92 chains (dignified anime follow-through, ZERO Q-bouncy/jelly overshoot)
 * - 65%-reduced eye highlight gloss amplitude (zero wobbly eyeball jelly)
 * - Frame-rate-independent output polish filter
 */
export class Live2DPhysicsEngine {
  private hairFrontChain = new MultiPendulumChain([
    { length: 0.85, reaction: 0.38, damping: 13.8, stiffness: 36, scale: 0.72 },
  ]);

  private hairSideChain = new MultiPendulumChain([
    { length: 1.0, reaction: 0.42, damping: 11.8, stiffness: 32, scale: 0.68 },
    { length: 1.3, reaction: 0.48, damping: 9.2, stiffness: 24, scale: 0.84 },
  ]);

  private hairBackChain = new MultiPendulumChain([
    { length: 1.2, reaction: 0.4, damping: 10.0, stiffness: 26, scale: 0.68 },
    { length: 1.5, reaction: 0.46, damping: 8.0, stiffness: 20, scale: 0.84 },
  ]);

  private ahogeChain = new MultiPendulumChain([
    { length: 0.75, reaction: 0.42, damping: 15.2, stiffness: 40, scale: 0.68 },
  ]);

  private catEarChain = new MultiPendulumChain([
    { length: 0.7, reaction: 0.36, damping: 17.0, stiffness: 46, scale: 0.56 },
  ]);

  private eyeJellyXChain = new MultiPendulumChain([
    { length: 0.65, reaction: 0.22, damping: 18.0, stiffness: 44, scale: 0.25 },
  ]);

  private eyeJellyYChain = new MultiPendulumChain([
    { length: 0.65, reaction: 0.22, damping: 18.0, stiffness: 44, scale: 0.25 },
  ]);

  private lashWiggleChain = new MultiPendulumChain([
    { length: 0.6, reaction: 0.24, damping: 19.6, stiffness: 52, scale: 0.32 },
  ]);

  private skirtChain = new MultiPendulumChain([
    { length: 1.45, reaction: 0.4, damping: 8.6, stiffness: 22, scale: 0.72 },
  ]);

  private ribbonChain = new MultiPendulumChain([
    { length: 1.15, reaction: 0.44, damping: 9.8, stiffness: 24, scale: 0.64 },
    { length: 1.45, reaction: 0.48, damping: 7.8, stiffness: 18, scale: 0.8 },
  ]);

  private tailChain = new MultiPendulumChain([
    { length: 1.1, reaction: 0.4, damping: 9.2, stiffness: 20, scale: 0.66 },
    { length: 1.38, reaction: 0.45, damping: 7.5, stiffness: 16, scale: 0.78 },
    { length: 1.68, reaction: 0.5, damping: 6.2, stiffness: 13, scale: 0.88 },
  ]);

  // Bust 2D spring state (normalized offsets; +Y = sag down in canvas space)
  private bustX = 0;
  private bustVX = 0;
  private bustY = 0;
  private bustVY = 0;
  private prevBodyY = 0;
  private prevBreath = 0.5;

  private prevAngleX = 0;
  private prevAngleY = 0;
  private prevAngleZ = 0;
  private prevBodyX = 0;
  private prevBodyZ = 0;
  private prevPosX = 0;
  private prevPosY = 0;
  private prevPosZ = 0;
  private prevGazeX = 0;
  private prevGazeY = 0;
  private prevEyeOpen = 1;
  private prevInitialized = false;

  // Low-pass filtered kinematic velocities (eliminates frame-spike impulses)
  private filtVx = 0;
  private filtVy = 0;
  private filtVz = 0;
  private filtVbx = 0;
  private filtVby = 0;
  private filtVbz = 0;
  private filtVpx = 0;
  private filtVpy = 0;
  private filtVpz = 0;
  private filtVgx = 0;
  private filtVgy = 0;
  private filtVEyeOpen = 0;
  private filtVBreath = 0;

  // Low-pass filtered external forces
  private filtExtGravX = 0;
  private filtExtGravY = 0;
  private filtExtImpX = 0;
  private filtExtImpY = 0;

  // Silky output polish filters
  private outHairFront = 0;
  private outHairSide1 = 0;
  private outHairSide2 = 0;
  private outHairBack1 = 0;
  private outHairBack2 = 0;
  private outAhoge = 0;
  private outCatEar = 0;
  private outJellyX = 0;
  private outJellyY = 0;
  private outLash = 0;
  private outSkirt = 0;
  private outRibbon = 0;
  private outTail = 0;

  private elapsed = 0;
  private blinkTimer = 2.4;
  private blinkPhase = -1;
  private stageScratch = new Float32Array(4);
  private outParams: ParamValues = createDefaultParams();

  public reset(): void {
    this.hairFrontChain.reset();
    this.hairSideChain.reset();
    this.hairBackChain.reset();
    this.ahogeChain.reset();
    this.catEarChain.reset();
    this.eyeJellyXChain.reset();
    this.eyeJellyYChain.reset();
    this.lashWiggleChain.reset();
    this.skirtChain.reset();
    this.ribbonChain.reset();
    this.tailChain.reset();
    this.bustX = 0;
    this.bustVX = 0;
    this.bustY = 0;
    this.bustVY = 0;
    this.filtVx = 0;
    this.filtVy = 0;
    this.filtVz = 0;
    this.filtVbx = 0;
    this.filtVby = 0;
    this.filtVbz = 0;
    this.filtVpx = 0;
    this.filtVpy = 0;
    this.filtVpz = 0;
    this.filtVgx = 0;
    this.filtVgy = 0;
    this.filtVEyeOpen = 0;
    this.filtVBreath = 0;
    this.filtExtGravX = 0;
    this.filtExtGravY = 0;
    this.filtExtImpX = 0;
    this.filtExtImpY = 0;
    this.outHairFront = 0;
    this.outHairSide1 = 0;
    this.outHairSide2 = 0;
    this.outHairBack1 = 0;
    this.outHairBack2 = 0;
    this.outAhoge = 0;
    this.outCatEar = 0;
    this.outJellyX = 0;
    this.outJellyY = 0;
    this.outLash = 0;
    this.outSkirt = 0;
    this.outRibbon = 0;
    this.outTail = 0;
    this.prevInitialized = false;
    this.blinkPhase = -1;
    this.blinkTimer = 2.2;
  }

  public update(
    dtRaw: number,
    input: ParamValues,
    config: PhysicsConfig,
    allowAutoBlink: boolean,
    externalForce?: PhysicsExternalForce
  ): ParamValues {
    const dt = Math.min(Math.max(Number.isFinite(dtRaw) ? dtRaw : 0.016, 0.001), 0.05);
    this.elapsed += dt;

    const out = this.outParams;
    Object.assign(out, input);

    // 1. Natural Breathing cycle
    if (config.breathEnabled) {
      const wave = 0.5 + 0.5 * Math.sin(this.elapsed * 1.82 * config.breathSpeed);
      out.ParamBreath = Math.min(1, Math.max(0, wave * Math.min(1.4, config.breathAmp)));
    }

    // 2. Optional smooth emissive ear / headgear glow pulse (zero rapid flicker)
    if (config.ledPulse) {
      const pulse = 0.075 * Math.sin(this.elapsed * 1.85);
      out.ParamCatEarGlow = Math.max(0, Math.min(1.5, out.ParamCatEarGlow + pulse));
    }

    // 3. Natural Asymmetric Anime Auto-Blink (occasional double-blink!)
    if (config.autoBlink && allowAutoBlink) {
      if (this.blinkPhase < 0) {
        this.blinkTimer -= dt;
        if (this.blinkTimer <= 0) {
          this.blinkPhase = 0;
          const isDoubleBlink = Math.random() < 0.16;
          const jitter = 0.65 + Math.random() * 0.7;
          this.blinkTimer = isDoubleBlink ? 0.28 : Math.max(1.2, config.blinkInterval * jitter);
        }
      } else {
        const blinkDuration = 0.2;
        this.blinkPhase += dt / blinkDuration;
        if (this.blinkPhase >= 1) {
          this.blinkPhase = -1;
        } else {
          const p = this.blinkPhase;
          const closedAmount =
            p < 0.36
              ? Math.sin((p / 0.36) * (Math.PI / 2))
              : Math.cos(((p - 0.36) / 0.64) * (Math.PI / 2));
          const mult = Math.max(0, 1 - closedAmount);
          out.ParamEyeLOpen *= mult;
          out.ParamEyeROpen *= mult;
        }
      }
    }

    // 4. Critically-Damped Multi-Stage Coupled Pendulum Physics Simulation
    if (config.enabled) {
      const avgEyeOpen = (out.ParamEyeLOpen + out.ParamEyeROpen) * 0.5;
      const curPosX = Number.isFinite(out.ParamBodyPosX) ? out.ParamBodyPosX : 0;
      const curPosY = Number.isFinite(out.ParamBodyPosY) ? out.ParamBodyPosY : 0;
      const curPosZ = Number.isFinite(out.ParamBodyPosZ) ? out.ParamBodyPosZ : 0;
      if (!this.prevInitialized) {
        this.prevAngleX = out.ParamAngleX;
        this.prevAngleY = out.ParamAngleY;
        this.prevAngleZ = out.ParamAngleZ;
        this.prevBodyX = out.ParamBodyAngleX;
        this.prevBodyZ = out.ParamBodyAngleZ;
        this.prevBodyY = out.ParamBodyAngleY;
        this.prevPosX = curPosX;
        this.prevPosY = curPosY;
        this.prevPosZ = curPosZ;
        this.prevBreath = out.ParamBreath;
        this.prevGazeX = out.ParamEyeBallX;
        this.prevGazeY = out.ParamEyeBallY;
        this.prevEyeOpen = avgEyeOpen;
        this.prevInitialized = true;
      }

      // Guard against sub-12ms rAF jitter multiplying finite-difference velocity, then clamp + low-pass filter
      const velDt = Math.max(dt, 0.012);
      const vAlpha = 1 - Math.exp(-dt * 10.5);
      const rawVx = clampVal((out.ParamAngleX - this.prevAngleX) / velDt, -95, 95);
      const rawVy = clampVal((out.ParamAngleY - this.prevAngleY) / velDt, -85, 85);
      const rawVz = clampVal((out.ParamAngleZ - this.prevAngleZ) / velDt, -85, 85);
      const rawVbx = clampVal((out.ParamBodyAngleX - this.prevBodyX) / velDt, -55, 55);
      const rawVby = clampVal((out.ParamBodyAngleY - this.prevBodyY) / velDt, -45, 45);
      const rawVbz = clampVal((out.ParamBodyAngleZ - this.prevBodyZ) / velDt, -55, 55);
      const rawVpx = clampVal((curPosX - this.prevPosX) / velDt, -3.5, 3.5);
      const rawVpy = clampVal((curPosY - this.prevPosY) / velDt, -3.5, 3.5);
      const rawVpz = clampVal((curPosZ - this.prevPosZ) / velDt, -3.5, 3.5);
      const rawVgx = clampVal((out.ParamEyeBallX - this.prevGazeX) / velDt, -4.5, 4.5);
      const rawVgy = clampVal((out.ParamEyeBallY - this.prevGazeY) / velDt, -4.5, 4.5);
      const rawVEyeOpen = clampVal((avgEyeOpen - this.prevEyeOpen) / velDt, -6.0, 6.0);
      const rawVBreath = clampVal((out.ParamBreath - this.prevBreath) / velDt, -2.5, 2.5);

      this.filtVx += (rawVx - this.filtVx) * vAlpha;
      this.filtVy += (rawVy - this.filtVy) * vAlpha;
      this.filtVz += (rawVz - this.filtVz) * vAlpha;
      this.filtVbx += (rawVbx - this.filtVbx) * vAlpha;
      this.filtVby += (rawVby - this.filtVby) * vAlpha;
      this.filtVbz += (rawVbz - this.filtVbz) * vAlpha;
      this.filtVpx += (rawVpx - this.filtVpx) * vAlpha;
      this.filtVpy += (rawVpy - this.filtVpy) * vAlpha;
      this.filtVpz += (rawVpz - this.filtVpz) * vAlpha;
      this.filtVgx += (rawVgx - this.filtVgx) * vAlpha;
      this.filtVgy += (rawVgy - this.filtVgy) * vAlpha;
      this.filtVEyeOpen += (rawVEyeOpen - this.filtVEyeOpen) * vAlpha;
      this.filtVBreath += (rawVBreath - this.filtVBreath) * vAlpha;

      const vx = this.filtVx;
      const vy = this.filtVy;
      const vz = this.filtVz;
      const vbx = this.filtVbx;
      const vbz = this.filtVbz;
      const vpx = this.filtVpx;
      const vpy = this.filtVpy;
      const vpz = this.filtVpz;
      const vgx = this.filtVgx;
      const vgy = this.filtVgy;
      const vEyeOpen = this.filtVEyeOpen;

      const kMult = config.hairStiffness;
      const dMult = Math.max(1.0, config.hairDamping);
      const clothMult = config.clothIntensity * 0.78;
      // Reduce eye jelly amplitude by 65% to eliminate wobbly/Q-bouncy eyeball feel
      const jellyMult = config.eyeJellyIntensity * 0.35;
      const earMult = config.earBounce * 0.62;

      // Whisper-subtle ambient studio breeze so outer hair & ribbons stay calm and dignified
      const breeze1 =
        Math.sin(this.elapsed * 1.12) * 0.02 + Math.sin(this.elapsed * 0.58 + 0.7) * 0.008;
      const breeze2 = Math.sin(this.elapsed * 0.95 + 0.8) * 0.024;

      // Low-pass filter optional external gravity & impulse forces so drag/action forces never snap
      const fAlpha = 1 - Math.exp(-dt * 9.0);
      const rawExtGravX =
        externalForce && Number.isFinite(externalForce.gravityX)
          ? clampVal(externalForce.gravityX, -1.0, 1.0)
          : 0;
      const rawExtGravY =
        externalForce && Number.isFinite(externalForce.gravityY)
          ? clampVal(externalForce.gravityY, -1.0, 1.0)
          : 0;
      const rawExtImpX =
        externalForce && Number.isFinite(externalForce.impulseX)
          ? clampVal(externalForce.impulseX, -1.0, 1.0)
          : 0;
      const rawExtImpY =
        externalForce && Number.isFinite(externalForce.impulseY)
          ? clampVal(externalForce.impulseY, -1.0, 1.0)
          : 0;
      this.filtExtGravX += (rawExtGravX - this.filtExtGravX) * fAlpha;
      this.filtExtGravY += (rawExtGravY - this.filtExtGravY) * fAlpha;
      this.filtExtImpX += (rawExtImpX - this.filtExtImpX) * fAlpha;
      this.filtExtImpY += (rawExtImpY - this.filtExtImpY) * fAlpha;

      const extGravX = this.filtExtGravX;
      const extGravY = this.filtExtGravY;
      const extImpX = this.filtExtImpX;
      const extImpY = this.filtExtImpY;

      // Static gravity in the rolled head/body frame (+AngleZ / +BodyAngleZ rotate clockwise
      // in +Y-down canvas space, so world gravity (0, +1) projects onto +X — matching stepBust).
      const headGravityTilt =
        (out.ParamAngleZ / 30) * 0.65 + (out.ParamBodyAngleZ / 15) * 0.32 + extGravX * 0.6;
      const hairImpulse = softSat(
        (-vx * 0.009 - vz * 0.014 - vbz * 0.017) * 8.5 - vpx * 3.6 - extImpX * 5.2,
        7.5
      );

      const outAlpha = 1 - Math.exp(-dt * 14.0);

      // Front Bangs
      this.hairFrontChain.stepInto(
        dt,
        headGravityTilt * 0.65 + breeze1 * 0.72,
        hairImpulse * 0.8,
        kMult,
        dMult,
        this.stageScratch
      );
      this.outHairFront += (this.stageScratch[0] - this.outHairFront) * outAlpha;
      out.ParamHairFront = this.outHairFront;

      // Side Hair 2-Stage Coupled Chain (mid -> tips cascading lag)
      this.hairSideChain.stepInto(
        dt,
        headGravityTilt + breeze1,
        hairImpulse * 1.05,
        kMult,
        dMult,
        this.stageScratch
      );
      this.outHairSide1 += (this.stageScratch[0] - this.outHairSide1) * outAlpha;
      this.outHairSide2 += (this.stageScratch[1] - this.outHairSide2) * outAlpha;
      out.ParamHairSide1 = this.outHairSide1;
      out.ParamHairSide2 = this.outHairSide2;

      // Back Hair 2-Stage Coupled Chain
      this.hairBackChain.stepInto(
        dt,
        headGravityTilt * 0.88 - (out.ParamAngleX / 30) * 0.22 + breeze2,
        hairImpulse * 0.9,
        kMult,
        dMult,
        this.stageScratch
      );
      this.outHairBack1 += (this.stageScratch[0] - this.outHairBack1) * outAlpha;
      this.outHairBack2 += (this.stageScratch[1] - this.outHairBack2) * outAlpha;
      out.ParamHairBack1 = this.outHairBack1;
      out.ParamHairBack2 = this.outHairBack2;

      // Smooth Ahoge reacts gently to nods, head rolls & happy emotions (overdamped, zero bounce)
      const happyPerk =
        ((out.ParamEyeLSmile + out.ParamEyeRSmile) * 0.5) * 0.1 + out.ParamEyeStarry * 0.14;
      const ahogeImpulse = softSat(
        (-vx * 0.011 - vz * 0.017 + vy * 0.01) * 8.5 -
          vpx * 3.8 +
          vpy * 3.0 +
          vpz * 1.6 -
          extImpX * 5.0 +
          extImpY * 4.2,
        7.0
      );
      this.ahogeChain.stepInto(
        dt,
        headGravityTilt * 0.65 + breeze1 * 1.1 + happyPerk,
        ahogeImpulse,
        kMult,
        dMult,
        this.stageScratch
      );
      this.outAhoge += (this.stageScratch[0] - this.outAhoge) * outAlpha;
      out.ParamAhoge = this.outAhoge;

      // Articulated Head Ears / Headgear Fins (overdamped ζ >= 0.92, zero Q-bouncy wobble!)
      const earImpulse = softSat(
        ((-vy * 0.015 + Math.abs(vz) * 0.005) * 8.0 + vpy * 3.0 + vpz * 1.6 + extImpY * 4.4) *
          earMult,
        5.5
      );
      const earTarget =
        (out.ParamBreath - 0.5) * 0.07 * earMult + extGravY * 0.08 * earMult;
      this.catEarChain.stepInto(dt, earTarget, earImpulse, kMult, dMult, this.stageScratch);
      this.outCatEar += (this.stageScratch[0] - this.outCatEar) * outAlpha;
      out.ParamCatEarBounce = this.outCatEar;

      // Eye Highlight Gloss (65% reduced amplitude & overdamped — zero jelly eyeball wobble)
      const jellyImpulseX = softSat(
        ((-vgx * 0.45 - vx * 0.007 - vz * 0.008) * 7.5 - vpx * 2.0 - extImpX * 3.5) * jellyMult,
        3.5
      );
      const jellyImpulseY = softSat(
        ((-vgy * 0.45 + vy * 0.008 + vEyeOpen * 0.24) * 7.5 + vpy * 1.8 + vpz * 1.0 + extImpY * 3.5) *
          jellyMult,
        3.5
      );
      this.eyeJellyXChain.stepInto(dt, 0, jellyImpulseX, 1.0, 1.05, this.stageScratch);
      this.outJellyX += (this.stageScratch[0] - this.outJellyX) * outAlpha;
      out.ParamEyeJellyX = this.outJellyX;
      this.eyeJellyYChain.stepInto(dt, 0, jellyImpulseY, 1.0, 1.05, this.stageScratch);
      this.outJellyY += (this.stageScratch[0] - this.outJellyY) * outAlpha;
      out.ParamEyeJellyY = this.outJellyY;

      // Outer Eyelash Tip Subtle Follow-Through
      const lashImpulse = softSat((vEyeOpen * 0.32 - vz * 0.008) * 7.0 * jellyMult, 3.2);
      this.lashWiggleChain.stepInto(dt, 0, lashImpulse, 1.0, 1.05, this.stageScratch);
      this.outLash += (this.stageScratch[0] - this.outLash) * outAlpha;
      out.ParamLashWiggle = this.outLash;

      // Pleated Skirt Heavy Cloth Sway (crisp overdamped drape)
      const bodyGravityTilt =
        (out.ParamBodyAngleZ / 12) * 0.36 + (-out.ParamBodyAngleX / 15) * 0.16 + extGravX * 0.42;
      const clothImpulse = softSat(
        ((-vbx * 0.02 - vbz * 0.026 - vx * 0.004) * 8.5 - vpx * 4.0 - extImpX * 5.2) * clothMult,
        6.5
      );
      this.skirtChain.stepInto(
        dt,
        (bodyGravityTilt + breeze2 * 0.5) * clothMult,
        clothImpulse,
        kMult * 0.95,
        dMult,
        this.stageScratch
      );
      this.outSkirt += (this.stageScratch[0] - this.outSkirt) * outAlpha;
      out.ParamSkirtSway = this.outSkirt;

      // Dangling Ribbons & Accessories 2-Stage Chain
      this.ribbonChain.stepInto(
        dt,
        (bodyGravityTilt * 0.92 + breeze1 * 0.95) * clothMult,
        clothImpulse * 0.95,
        kMult * 0.92,
        dMult,
        this.stageScratch
      );
      this.outRibbon += (this.stageScratch[1] - this.outRibbon) * outAlpha;
      out.ParamRibbonSway = this.outRibbon;

      // 3-Stage Articulated Tail S-Wave Pendulum (calm, overdamped cat tail cadence)
      const tailWave =
        Math.sin(this.elapsed * 1.15) * 0.08 +
        Math.sin(this.elapsed * 0.58 + 1.1) * 0.032 +
        (out.ParamBreath - 0.5) * 0.06;
      const tailGravityTarget =
        ((out.ParamBodyAngleZ / 12) * 0.32 + (-out.ParamBodyAngleX / 15) * 0.16 + extGravX * 0.4) *
          clothMult +
        tailWave * (0.65 + 0.35 * clothMult);
      const tailImpulse = softSat(
        ((-vbx * 0.022 - vbz * 0.026) * 8.0 - vpx * 3.8 - extImpX * 4.8) * clothMult,
        6.2
      );
      this.tailChain.stepInto(
        dt,
        tailGravityTarget,
        tailImpulse,
        kMult * 0.9,
        dMult,
        this.stageScratch
      );
      this.outTail += (this.stageScratch[2] - this.outTail) * outAlpha;
      out.ParamTailSway = clampVal(this.outTail, -0.88, 0.88);

      this.stepBust(dt, out, config, vx, vy, vbx, vbz, vpx, vpy, vpz, extGravX, extGravY, extImpX, extImpY);
    } else {
      // Drop the spring state too, so re-enabling starts from rest instead of a frozen jolt.
      this.bustX = this.bustVX = this.bustY = this.bustVY = 0;
      out.ParamBustX = 0;
      out.ParamBustY = 0;
    }

    this.prevAngleX = out.ParamAngleX;
    this.prevAngleY = out.ParamAngleY;
    this.prevAngleZ = out.ParamAngleZ;
    this.prevBodyX = out.ParamBodyAngleX;
    this.prevBodyZ = out.ParamBodyAngleZ;
    this.prevBodyY = out.ParamBodyAngleY;
    this.prevPosX = Number.isFinite(out.ParamBodyPosX) ? out.ParamBodyPosX : 0;
    this.prevPosY = Number.isFinite(out.ParamBodyPosY) ? out.ParamBodyPosY : 0;
    this.prevPosZ = Number.isFinite(out.ParamBodyPosZ) ? out.ParamBodyPosZ : 0;
    this.prevBreath = out.ParamBreath;
    this.prevGazeX = out.ParamEyeBallX;
    this.prevGazeY = out.ParamEyeBallY;
    this.prevEyeOpen = (out.ParamEyeLOpen + out.ParamEyeROpen) * 0.5;

    return out;
  }

  /**
   * Bust physics: smoothly damped 2D mass-spring hung from the rib cage.
   */
  private stepBust(
    dt: number,
    out: ParamValues,
    config: PhysicsConfig,
    vx: number,
    vy: number,
    vbx: number,
    vbz: number,
    vpx = 0,
    vpy = 0,
    vpz = 0,
    extGravX = 0,
    extGravY = 0,
    extImpX = 0,
    extImpY = 0
  ): void {
    const intensity = Number.isFinite(config.bustIntensity) ? Math.max(0, config.bustIntensity) : 1;
    if (intensity <= 0.0001) {
      this.bustX = this.bustVX = this.bustY = this.bustVY = 0;
      out.ParamBustX = 0;
      out.ParamBustY = 0;
      return;
    }
    const soft = Number.isFinite(config.bustSoftness)
      ? Math.max(0.4, Math.min(2, config.bustSoftness))
      : 1;
    const vby = this.filtVby;
    const vBreath = this.filtVBreath;

    const kY = 120 / (soft * soft);
    const kX = 96 / (soft * soft);
    // Overdamped ζ >= 0.96 so bust physics never wobbles/bounces like jelly
    const c = Math.max(19.0 / soft, 1.92 * Math.sqrt(kY));

    let fy = vby * 1.9 + vBreath * 9.5 + vy * 0.22 + vpy * 12 + vpz * 7.5 + extImpY * 12;
    let fx = -vbx * 1.05 - vbz * 1.3 - vx * 0.18 - vpx * 11 - extImpX * 10;
    fy = softSat(fy, kY * 1.1);
    fx = softSat(fx, kX * 1.1);

    const targetX = (out.ParamBodyAngleZ / 12) * 0.2 + extGravX * 0.22;
    const targetY = extGravY * 0.14;

    const steps = dt > 0.012 ? Math.min(4, Math.ceil(dt / 0.008)) : 1;
    const h = dt / steps;
    const decay = Math.exp(-c * h);
    for (let i = 0; i < steps; i++) {
      this.bustVY += (fy + (targetY - this.bustY) * kY) * h;
      this.bustVY *= decay;
      this.bustY += this.bustVY * h;
      this.bustVX += (fx + (targetX - this.bustX) * kX) * h;
      this.bustVX *= decay;
      this.bustX += this.bustVX * h;
    }
    this.bustY = softSat(this.bustY, 1.35);
    this.bustX = softSat(this.bustX, 1.35);

    const yArc = this.bustY - 0.12 * this.bustX * this.bustX;
    out.ParamBustX = Math.tanh(this.bustX * intensity);
    out.ParamBustY = Math.tanh(yArc * intensity);
  }
}
