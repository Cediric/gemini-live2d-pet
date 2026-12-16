import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Brain,
  Clipboard,
  Clock,
  Eye,
  EyeOff,
  FileUp,
  Gift,
  Layers,
  MessageCircle,
  Play,
  Send,
  Settings,
  Shirt,
  Smile,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { listExpressionPresets, resolveExpressionPreset } from '../characters/expressions';
import { parseRigManifest } from '../characters/parseRig';
import { CHARACTER_PACKS, findCharacterPack } from '../characters/registry';
import type { CharacterPack } from '../characters/types';
import { DEFAULT_PHYSICS_CONFIG, Live2DPhysicsEngine } from '../engine/physics';
import {
  PoseMeshRenderer,
  resolveFootwearOutfitAssetId,
  resolveOutfitAdaptedPose,
  type ActiveProjectionMetrics,
  type FootwearState,
  type OutfitAdaptedRenderTarget,
  type PoseAssetId,
  type PoseFaceAnchor,
  type TactilePullState,
  type TactilePullZone,
} from '../engine/poseMeshRenderer';
import type { Viseme } from '../engine/viseme';
import { Live2DWebGLRenderer } from '../engine/webglRenderer';
import type { Live2DPartMeta, RigManifest } from '../types/live2d';
import {
  createInitialWorldState,
  DEFAULT_COMPANION_CONFIG,
  getPetBridge,
  isElectronRuntime,
  TREAT_CATALOG,
} from '../companion/bridge';
import {
  CursorOrbitDetector,
  detectHitZone,
  detectPoseHitZone,
  GEMINI_RIG_HEIGHT,
  GEMINI_RIG_WIDTH,
  getPoseHitZoneBoxes,
  getRigHitZoneDebugBoxes,
  HIT_ZONE_META,
  PetStrokeDetector,
  rigToLocalPoint,
  type RigViewportMetrics,
} from '../companion/hitZones';
import {
  ACTION_CATALOG,
  ACTION_CATEGORIES,
  findActionMeta,
  GeminiLifeEngine,
} from '../companion/lifeEngine';
import { StarParticleEngine } from '../companion/starParticles';
import {
  applyCircadianLightingToRenderer,
  applyOutfitToRenderer,
  DEFAULT_WARDROBE_MANIFEST,
  loadWardrobeManifest,
  normalizeOutfitId,
  patchWardrobeState,
  readWardrobeState,
  subscribeWardrobeState,
  type WardrobeUserState,
} from '../companion/wardrobe';
import type {
  ActionCategoryId,
  ActionId,
  ClipboardOffer,
  CompanionConfig,
  CompanionReply,
  DroppedFilePayload,
  ExpressionId,
  HabitatPayload,
  HitZoneId,
  MiniGameId,
  MiniGamePayload,
  OutfitChangePayload,
  OutfitId,
  PetVitals,
  PoseMode,
  PoseReactionKind,
  PoseReactionState,
  RpsChoice,
  ScreenContext,
  TreatId,
  TtsSource,
  VfxKind,
  WardrobeManifest,
  WorldEventPayload,
  WorldStateSnapshot,
} from '../companion/types';
import { StudioInspector } from './StudioInspector';

export interface PetStageProps {
  mode: 'pet' | 'preview';
  inspectorOpenExternal?: boolean;
  onInspectorOpenChange?: (open: boolean) => void;
  onOpenConsoleTab?: (tab: string) => void;
}

interface SpeechBubbleState {
  id: string;
  fullText: string;
  thought?: string;
  expression: ExpressionId;
  thinking?: boolean;
  audioBase64?: string;
  audioMime?: string;
  ttsSource?: TtsSource;
  clipboardOffer?: ClipboardOffer;
  miniGame?: MiniGamePayload;
  miniGameInvite?: { game: MiniGameId };
  levelUp?: { level: number; title: string };
  reminderCreated?: { id: string; text: string; triggerAt: string };
}

function mapActionToPoseReaction(actionId: ActionId): { kind: PoseReactionKind; durationSec: number } {
  switch (actionId) {
    case 'magic_cast':
    case 'starlight_float':
    case 'peekaboo':
    case 'spin_twirl':
    case 'blowing_bubbles':
      return { kind: 'magic_spark', durationSec: 3.0 };
    case 'dizzy_shake':
      return { kind: 'dizzy_swirl', durationSec: 3.4 };
    case 'pout_huff':
    case 'shy_wiggle':
      return { kind: 'cheek_poke_shy', durationSec: 2.3 };
    case 'surprised_jump':
      return { kind: 'tail_startle', durationSec: 2.2 };
    case 'cat_stretch':
    case 'cat_groom':
    case 'sleepy_nod':
    case 'curtsy_bow':
      return { kind: 'chin_purr', durationSec: 2.8 };
    case 'ear_wiggle':
      return { kind: 'head_pat_happy', durationSec: 2.6 };
    case 'wave':
    case 'happy_jump':
    case 'idol_dance':
    case 'wink_pose':
    case 'heart_kiss':
    case 'screen_peek':
    default:
      return { kind: 'cheer_hop', durationSec: 2.4 };
  }
}

const DEFAULT_FACE_ANCHOR: PoseFaceAnchor = {
  eyeCenterX: 0.5,
  eyeCenterY: 0.19,
  headTopY: 0.08,
  faceWidth: 0.17,
  neckY: 0.27,
  bodyCenterX: 0.5,
  bodyCenterY: 0.42,
};

const OVERLAY_ACCESSORY_URLS: Readonly<Record<string, string>> = {
  acc_star_wings: './characters/ai-gemini/outfits/accessories/acc_star_wings.png',
  acc_halo: './characters/ai-gemini/outfits/accessories/acc_halo.png',
  acc_tiara: './characters/ai-gemini/outfits/accessories/acc_tiara.png',
  acc_glasses: './characters/ai-gemini/outfits/accessories/acc_glasses.png',
  acc_blush_stickers: './characters/ai-gemini/outfits/accessories/acc_blush_stickers.png',
  acc_headphones: './characters/ai-gemini/outfits/accessories/acc_headphones.png',
  acc_star_bell: './characters/ai-gemini/outfits/accessories/acc_star_bell.png',
  acc_wand: './characters/ai-gemini/outfits/accessories/acc_wand.png',
};

let sharedAccessoryImageCache: Map<string, HTMLImageElement> | null = null;

function getAccessoryImageCache(): Map<string, HTMLImageElement> {
  if (sharedAccessoryImageCache) return sharedAccessoryImageCache;
  const map = new Map<string, HTMLImageElement>();
  if (typeof Image !== 'undefined') {
    for (const [id, src] of Object.entries(OVERLAY_ACCESSORY_URLS)) {
      const img = new Image();
      img.decoding = 'async';
      img.src = src;
      map.set(id, img);
    }
  }
  sharedAccessoryImageCache = map;
  return map;
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rOuter: number,
  rInner: number,
  fill: string,
  stroke?: string
): void {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4 - Math.PI / 2;
    const r = i % 2 === 0 ? rOuter : rInner;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = Math.max(0.8, rOuter * 0.14);
    ctx.stroke();
  }
}

function drawMiniHeart(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  fill: string
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  ctx.moveTo(0, size * 0.35);
  ctx.bezierCurveTo(-size * 0.6, -size * 0.2, -size * 0.55, -size * 0.85, 0, -size * 0.35);
  ctx.bezierCurveTo(size * 0.55, -size * 0.85, size * 0.6, -size * 0.2, 0, size * 0.35);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = Math.max(0.8, size * 0.1);
  ctx.stroke();
  ctx.restore();
}

function applyProjectionClip(
  ctx: CanvasRenderingContext2D,
  clipBounds: readonly [number, number, number, number],
  width: number,
  height: number
): void {
  const [minX, maxX, minY, maxY] = clipBounds;
  if (minX <= 0.001 && maxX >= 0.999 && minY <= 0.001 && maxY >= 0.999) return;
  const x0 = Math.max(0, minX * width);
  const y0 = Math.max(0, minY * height);
  const w = Math.max(0, (maxX - minX) * width);
  const h = Math.max(0, (maxY - minY) * height);
  ctx.beginPath();
  ctx.rect(x0, y0, w, h);
  ctx.clip();
}

function drawRotatedAccessoryImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | undefined,
  cx: number,
  cy: number,
  targetW: number,
  rotRad: number,
  scaleX = 1,
  scaleY = 1,
  alpha = 1
): void {
  if (!img || !img.complete || img.naturalWidth <= 0 || targetW <= 2) return;
  const targetH = targetW * (img.naturalHeight / img.naturalWidth);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy);
  ctx.rotate(rotRad);
  ctx.scale(scaleX, scaleY);
  ctx.drawImage(img, -targetW * 0.5, -targetH * 0.5, targetW, targetH);
  ctx.restore();
}

function drawPoseAccessoriesAndExpression(
  backCtx: CanvasRenderingContext2D | null,
  frontCtx: CanvasRenderingContext2D | null,
  width: number,
  height: number,
  rect: DOMRect,
  poseRenderer: PoseMeshRenderer,
  proj: ActiveProjectionMetrics,
  enabledAccs: Record<string, boolean>,
  expr: ExpressionId,
  nowSec: number,
  accCache: Map<string, HTMLImageElement>,
  activeAction: ActionId | null = null
): boolean {
  const fa = proj.faceAnchor ?? DEFAULT_FACE_ANCHOR;
  const uvToLocal = (u: number, v: number): { x: number; y: number } | null => {
    const pt = poseRenderer.imageUVToClientPoint(u, v);
    if (!pt) return null;
    return { x: pt.x - rect.left, y: pt.y - rect.top };
  };

  const eyeC = uvToLocal(fa.eyeCenterX, fa.eyeCenterY);
  const headTop = uvToLocal(fa.eyeCenterX, fa.headTopY);
  const neckPt = uvToLocal(fa.eyeCenterX, fa.neckY);
  const bodyC = uvToLocal(fa.bodyCenterX, fa.bodyCenterY);
  const halfW = proj.flipX ? -fa.faceWidth * 0.5 : fa.faceWidth * 0.5;
  const faceL = uvToLocal(fa.eyeCenterX - halfW, fa.eyeCenterY);
  const faceR = uvToLocal(fa.eyeCenterX + halfW, fa.eyeCenterY);
  if (!eyeC || !headTop || !neckPt || !bodyC || !faceL || !faceR) return false;

  const faceW = Math.max(16, Math.hypot(faceR.x - faceL.x, faceR.y - faceL.y));
  const headAngle = Math.atan2(faceR.y - faceL.y, faceR.x - faceL.x);
  const ux = Math.cos(headAngle);
  const uy = Math.sin(headAngle);
  // Upward perpendicular vector along head axis (screen Y grows downward, so up = (uy, -ux))
  const nx = uy;
  const ny = -ux;
  const flipSign = proj.flipX ? -1 : 1;

  let drewAnything = false;

  // 1. Back Layer: Twin Starlight Wings cleanly behind shoulders & hair!
  if (backCtx && enabledAccs.acc_star_wings) {
    backCtx.save();
    applyProjectionClip(backCtx, proj.clipBounds, width, height);
    const flap = 1 + Math.sin(nowSec * 2.4) * 0.035;
    const wingX = bodyC.x + nx * faceW * 0.14;
    const wingY = bodyC.y + ny * faceW * 0.14;
    drawRotatedAccessoryImage(
      backCtx,
      accCache.get('acc_star_wings'),
      wingX,
      wingY,
      faceW * 4.35,
      headAngle * 0.35,
      flap,
      1,
      0.93
    );
    backCtx.restore();
    drewAnything = true;
  }

  // 2. Front Layer: Crisp 15-Expression Anime Overlay + Equipped Front Accessories
  if (frontCtx) {
    frontCtx.save();
    applyProjectionClip(frontCtx, proj.clipBounds, width, height);

    // 2a. Delicate, airy, strictly NON-OCCLUDING 15-Expression Anime Accents!
    // ZERO graphics drawn on pupils, irises, eye centers, or central face — all mood icons float
    // cleanly along the outer hair/temple perimeter or above her ears, and blush stays <= 0.28 alpha.
    if (expr !== 'default') {
      drewAnything = true;
      // Subtle cheek glow strictly at outer cheekbones below outer eye corners
      const cheekL = {
        x: eyeC.x - ux * faceW * 0.36 - nx * faceW * 0.21,
        y: eyeC.y - uy * faceW * 0.36 - ny * faceW * 0.21,
      };
      const cheekR = {
        x: eyeC.x + ux * faceW * 0.36 - nx * faceW * 0.21,
        y: eyeC.y + uy * faceW * 0.36 - ny * faceW * 0.21,
      };
      // Outer perimeter anchors cleanly beside hair sides / twin-buns & above ears
      const outerR = {
        x: eyeC.x + ux * faceW * 0.96 + nx * faceW * 0.62,
        y: eyeC.y + uy * faceW * 0.96 + ny * faceW * 0.62,
      };
      const outerL = {
        x: eyeC.x - ux * faceW * 0.96 + nx * faceW * 0.58,
        y: eyeC.y - uy * faceW * 0.96 + ny * faceW * 0.58,
      };
      const aboveR = {
        x: headTop.x + ux * faceW * 0.68 + nx * faceW * 0.42,
        y: headTop.y + uy * faceW * 0.68 + ny * faceW * 0.42,
      };
      const aboveCrown = {
        x: headTop.x + nx * faceW * 0.42,
        y: headTop.y + ny * faceW * 0.42,
      };

      const drawCheekBlush = (alpha: number, rgb = '255, 126, 174', rMult = 0.18) => {
        const clampedAlpha = Math.min(0.28, Math.max(0.08, alpha));
        const r = Math.max(3.5, faceW * rMult);
        for (const pt of [cheekL, cheekR]) {
          const g = frontCtx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, r);
          g.addColorStop(0, `rgba(${rgb}, ${clampedAlpha})`);
          g.addColorStop(0.58, `rgba(${rgb}, ${clampedAlpha * 0.4})`);
          g.addColorStop(1, `rgba(${rgb}, 0)`);
          frontCtx.fillStyle = g;
          frontCtx.beginPath();
          frontCtx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
          frontCtx.fill();
        }
      };

      const exprKey = expr as string;
      frontCtx.save();
      switch (exprKey) {
        case 'happy': {
          drawCheekBlush(0.2, '255, 134, 180', 0.18);
          const pulse = 0.88 + 0.14 * Math.sin(nowSec * 3.8);
          frontCtx.globalAlpha = 0.66;
          drawFourPointStar(frontCtx, outerR.x, outerR.y, faceW * 0.1 * pulse, faceW * 0.032 * pulse, '#fde047', 'rgba(255,255,255,0.8)');
          frontCtx.globalAlpha = 0.54;
          drawFourPointStar(frontCtx, outerL.x, outerL.y - faceW * 0.04, faceW * 0.072, faceW * 0.024, '#f472b6', 'rgba(255,255,255,0.75)');
          break;
        }
        case 'love': {
          drawCheekBlush(0.26, '255, 108, 162', 0.2);
          const bob1 = Math.sin(nowSec * 2.8) * 2.2;
          const bob2 = Math.cos(nowSec * 2.4) * 1.8;
          frontCtx.globalAlpha = 0.68;
          drawMiniHeart(frontCtx, outerR.x, outerR.y + bob1, faceW * 0.15, '#fb7185');
          frontCtx.globalAlpha = 0.56;
          drawMiniHeart(frontCtx, outerL.x, outerL.y - faceW * 0.04 + bob2, faceW * 0.11, '#f472b6');
          break;
        }
        case 'starry_burst':
        case 'excited': {
          // ZERO graphics over pupils/eyes — airy starry sparkles purely on outer perimeter!
          drawCheekBlush(0.2, '255, 136, 190', 0.18);
          const twinkle = 0.88 + 0.16 * Math.sin(nowSec * 4.4);
          frontCtx.globalAlpha = 0.68;
          drawFourPointStar(frontCtx, outerR.x, outerR.y - faceW * 0.04, faceW * 0.115 * twinkle, faceW * 0.036 * twinkle, '#fef08a', 'rgba(255,255,255,0.82)');
          frontCtx.globalAlpha = 0.6;
          drawFourPointStar(frontCtx, outerL.x, outerL.y, faceW * 0.088, faceW * 0.028, '#c4b5fd', 'rgba(255,255,255,0.78)');
          frontCtx.globalAlpha = 0.54;
          drawFourPointStar(frontCtx, aboveR.x, aboveR.y, faceW * 0.075 * (1.88 - twinkle), faceW * 0.024, '#a5b4fc', 'rgba(255,255,255,0.75)');
          break;
        }
        case 'shy': {
          // Soft translucent pastel radial blush only (NO heavy opaque red /// hash-marks!)
          drawCheekBlush(0.28, '255, 106, 152', 0.2);
          const drift = Math.sin(nowSec * 2.6) * 1.8;
          frontCtx.globalAlpha = 0.58;
          drawMiniHeart(frontCtx, outerR.x, outerR.y + drift, faceW * 0.115, '#fda4af');
          frontCtx.globalAlpha = 0.48;
          drawMiniHeart(frontCtx, outerL.x, outerL.y - drift * 0.8, faceW * 0.09, '#f9a8d4');
          break;
        }
        case 'pouty': {
          drawCheekBlush(0.22, '255, 114, 144', 0.18);
          // Delicate translucent pout cross-vein cleanly outside upper-right hair
          const s = Math.max(4.5, faceW * 0.105);
          frontCtx.save();
          frontCtx.globalAlpha = 0.68;
          frontCtx.translate(outerR.x, outerR.y);
          frontCtx.rotate(headAngle + Math.sin(nowSec * 5.2) * 0.05);
          frontCtx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
          frontCtx.lineWidth = Math.max(1.8, s * 0.3);
          frontCtx.lineCap = 'round';
          const drawVein = () => {
            for (let k = 0; k < 4; k++) {
              frontCtx.save();
              frontCtx.rotate((k * Math.PI) / 2 + Math.PI / 4);
              frontCtx.beginPath();
              frontCtx.moveTo(s * 0.28, -s * 0.72);
              frontCtx.quadraticCurveTo(s * 0.22, -s * 0.22, s * 0.72, -s * 0.28);
              frontCtx.stroke();
              frontCtx.restore();
            }
          };
          drawVein();
          frontCtx.strokeStyle = '#fb7185';
          frontCtx.lineWidth = Math.max(1.1, s * 0.17);
          drawVein();
          frontCtx.restore();
          break;
        }
        case 'surprised': {
          // Compact airy exclamation mark outside upper-right hair + tiny sweat drop outside left hair
          const h = Math.max(8, faceW * 0.22);
          frontCtx.save();
          frontCtx.globalAlpha = 0.68;
          frontCtx.translate(outerR.x, outerR.y);
          frontCtx.rotate(0.14);
          frontCtx.fillStyle = '#fb7185';
          frontCtx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
          frontCtx.lineWidth = 1.4;
          frontCtx.beginPath();
          frontCtx.roundRect(-h * 0.11, -h * 0.62, h * 0.22, h * 0.58, h * 0.09);
          frontCtx.fill();
          frontCtx.stroke();
          frontCtx.beginPath();
          frontCtx.arc(0, h * 0.2, h * 0.125, 0, Math.PI * 2);
          frontCtx.fill();
          frontCtx.stroke();
          frontCtx.restore();

          const dr = Math.max(3.2, faceW * 0.085);
          frontCtx.save();
          frontCtx.globalAlpha = 0.64;
          frontCtx.translate(outerL.x, outerL.y + Math.sin(nowSec * 4.2) * 1.2);
          frontCtx.beginPath();
          frontCtx.moveTo(0, -dr * 1.22);
          frontCtx.quadraticCurveTo(dr * 0.9, dr * 0.1, 0, dr * 0.82);
          frontCtx.quadraticCurveTo(-dr * 0.9, dr * 0.1, 0, -dr * 1.22);
          frontCtx.fillStyle = '#7dd3fc';
          frontCtx.fill();
          frontCtx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
          frontCtx.lineWidth = 1.1;
          frontCtx.stroke();
          frontCtx.restore();
          break;
        }
        case 'sleepy': {
          // Ultra-soft dreamy cheek tint + translucent floating z Z strictly above-right of head
          drawCheekBlush(0.16, '196, 152, 252', 0.17);
          frontCtx.save();
          frontCtx.font = `700 ${Math.max(8, Math.round(faceW * 0.16))}px "Inter", system-ui, sans-serif`;
          frontCtx.textAlign = 'center';
          frontCtx.textBaseline = 'middle';
          for (let i = 0; i < 3; i++) {
            const phase = (nowSec * 0.5 + i * 0.33) % 1;
            const zx = aboveR.x + i * faceW * 0.11 + Math.sin(nowSec * 1.8 + i) * 1.6;
            const zy = aboveR.y - phase * faceW * 0.32 - i * faceW * 0.08;
            const alpha = Math.sin(phase * Math.PI);
            frontCtx.globalAlpha = alpha * 0.64;
            frontCtx.strokeStyle = 'rgba(30, 27, 75, 0.7)';
            frontCtx.lineWidth = 2;
            frontCtx.strokeText(i === 2 ? 'Z' : 'z', zx, zy);
            frontCtx.fillStyle = '#ddd6fe';
            frontCtx.fillText(i === 2 ? 'Z' : 'z', zx, zy);
          }
          frontCtx.restore();
          break;
        }
        case 'curious': {
          frontCtx.save();
          frontCtx.globalAlpha = 0.68;
          frontCtx.translate(outerR.x, outerR.y + Math.sin(nowSec * 2.6) * 1.8);
          frontCtx.rotate(0.16);
          frontCtx.font = `800 ${Math.max(10, Math.round(faceW * 0.23))}px "Inter", system-ui, sans-serif`;
          frontCtx.textAlign = 'center';
          frontCtx.textBaseline = 'middle';
          frontCtx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
          frontCtx.lineWidth = 2.2;
          frontCtx.strokeText('?', 0, 0);
          frontCtx.fillStyle = '#818cf8';
          frontCtx.fillText('?', 0, 0);
          frontCtx.restore();
          break;
        }
        case 'amused':
        case 'teasing': {
          drawCheekBlush(0.18, '255, 134, 180', 0.17);
          frontCtx.save();
          frontCtx.globalAlpha = 0.68;
          frontCtx.translate(outerR.x, outerR.y + Math.sin(nowSec * 3.0) * 1.8);
          frontCtx.font = `700 ${Math.max(9, Math.round(faceW * 0.21))}px "Inter", system-ui, sans-serif`;
          frontCtx.textAlign = 'center';
          frontCtx.textBaseline = 'middle';
          frontCtx.strokeStyle = 'rgba(255, 255, 255, 0.84)';
          frontCtx.lineWidth = 2;
          const sym = exprKey === 'teasing' ? '✦' : '♪';
          frontCtx.strokeText(sym, 0, 0);
          frontCtx.fillStyle = exprKey === 'teasing' ? '#f472b6' : '#38bdf8';
          frontCtx.fillText(sym, 0, 0);
          frontCtx.restore();
          frontCtx.globalAlpha = 0.5;
          drawFourPointStar(frontCtx, outerL.x, outerL.y, faceW * 0.068, faceW * 0.022, '#fde047', 'rgba(255,255,255,0.75)');
          break;
        }
        case 'coding':
        case 'focused': {
          // ZERO eye overlays — subtle translucent tech accent cleanly outside upper-right hair!
          const pulse = 0.86 + 0.14 * Math.sin(nowSec * 3.4);
          if (exprKey === 'coding') {
            frontCtx.save();
            frontCtx.globalAlpha = 0.66;
            frontCtx.translate(outerR.x + faceW * 0.04, outerR.y);
            frontCtx.font = `700 ${Math.max(8, Math.round(faceW * 0.145))}px "JetBrains Mono", monospace`;
            frontCtx.textAlign = 'center';
            frontCtx.textBaseline = 'middle';
            frontCtx.strokeStyle = 'rgba(15, 23, 42, 0.78)';
            frontCtx.lineWidth = 2;
            frontCtx.strokeText('</>', 0, 0);
            frontCtx.fillStyle = '#7dd3fc';
            frontCtx.fillText('</>', 0, 0);
            frontCtx.restore();
          } else {
            frontCtx.globalAlpha = 0.64;
            drawFourPointStar(frontCtx, outerR.x, outerR.y, faceW * 0.095 * pulse, faceW * 0.03 * pulse, '#7dd3fc', 'rgba(255,255,255,0.8)');
          }
          frontCtx.globalAlpha = 0.48;
          drawFourPointStar(frontCtx, outerL.x, outerL.y, faceW * 0.062 * pulse, faceW * 0.02 * pulse, '#a5b4fc');
          break;
        }
        case 'proud':
        case 'smug': {
          drawCheekBlush(0.18, '251, 146, 180', 0.17);
          const p = 0.88 + 0.14 * Math.sin(nowSec * 3.6);
          frontCtx.globalAlpha = 0.68;
          drawFourPointStar(frontCtx, outerR.x, outerR.y, faceW * 0.11 * p, faceW * 0.034 * p, '#fbbf24', 'rgba(255,255,255,0.82)');
          frontCtx.globalAlpha = 0.56;
          drawFourPointStar(frontCtx, outerL.x, outerL.y - faceW * 0.04, faceW * 0.078 * p, faceW * 0.025 * p, '#c084fc', 'rgba(255,255,255,0.75)');
          break;
        }
        case 'teary':
        case 'sad': {
          // Tiny delicate shimmering droplet strictly at lower-outer eye corner (radius <= 3.2px, NEVER over pupil!)
          const rDrop = Math.min(3.2, Math.max(1.8, faceW * 0.045));
          const cornerL = {
            x: eyeC.x - ux * faceW * 0.36 - nx * faceW * 0.1,
            y: eyeC.y - uy * faceW * 0.36 - ny * faceW * 0.1,
          };
          const cornerR = {
            x: eyeC.x + ux * faceW * 0.36 - nx * faceW * 0.1,
            y: eyeC.y + uy * faceW * 0.36 - ny * faceW * 0.1,
          };
          frontCtx.globalAlpha = 0.66;
          for (const pt of [cornerL, cornerR]) {
            frontCtx.beginPath();
            frontCtx.arc(pt.x, pt.y, rDrop, 0, Math.PI * 2);
            frontCtx.fillStyle = '#bae6fd';
            frontCtx.fill();
            frontCtx.beginPath();
            frontCtx.arc(pt.x - rDrop * 0.25, pt.y - rDrop * 0.25, rDrop * 0.38, 0, Math.PI * 2);
            frontCtx.fillStyle = '#ffffff';
            frontCtx.fill();
          }
          break;
        }
        case 'dizzy': {
          // Thin delicate halo stars orbiting strictly ABOVE head top (NEVER over face!)
          const rx = faceW * 0.46;
          const ry = faceW * 0.12;
          frontCtx.globalAlpha = 0.62;
          for (let i = 0; i < 3; i++) {
            const ang = nowSec * 2.8 + (i * Math.PI * 2) / 3;
            const ox = Math.cos(ang) * rx;
            const oy = Math.sin(ang) * ry;
            const sx = aboveCrown.x + ux * ox + nx * oy;
            const sy = aboveCrown.y + uy * ox + ny * oy;
            drawFourPointStar(frontCtx, sx, sy, faceW * 0.068, faceW * 0.022, i === 1 ? '#fde047' : '#c4b5fd', 'rgba(255,255,255,0.75)');
          }
          break;
        }
      }
      frontCtx.restore();
    }

    // 2a-bis. Light, tasteful, strictly NON-OCCLUDING outer-perimeter Play-Drawer Action VFX
    // (blowing_bubbles, heart_kiss, magic_cast, idol_dance) — NEVER blocks her eyes or central face!
    if (
      activeAction === 'blowing_bubbles' ||
      activeAction === 'heart_kiss' ||
      activeAction === 'magic_cast' ||
      activeAction === 'idol_dance'
    ) {
      drewAnything = true;
      const actOuterR = {
        x: eyeC.x + ux * faceW * 1.02 + nx * faceW * 0.42,
        y: eyeC.y + uy * faceW * 1.02 + ny * faceW * 0.42,
      };
      const actOuterL = {
        x: eyeC.x - ux * faceW * 1.02 + nx * faceW * 0.38,
        y: eyeC.y - uy * faceW * 1.02 + ny * faceW * 0.38,
      };
      frontCtx.save();
      if (activeAction === 'blowing_bubbles') {
        // 5 delicate translucent iridescent soap bubbles drifting cleanly beside her hair
        for (let i = 0; i < 5; i++) {
          const ph = (nowSec * 0.42 + i * 0.2) % 1;
          const bx = actOuterR.x + ux * flipSign * (faceW * (0.14 + ph * 0.55) + Math.sin(nowSec * 2.2 + i * 1.7) * 5);
          const by = actOuterR.y + ny * (faceW * (0.15 + ph * 0.85)) + Math.cos(nowSec * 1.8 + i) * 3;
          const r = Math.max(3.5, faceW * (0.075 + (i % 3) * 0.028) * (0.75 + ph * 0.35));
          const alpha = Math.sin(ph * Math.PI) * 0.6;
          if (alpha <= 0.03) continue;
          frontCtx.globalAlpha = alpha;
          const grad = frontCtx.createRadialGradient(bx - r * 0.3, by - r * 0.3, r * 0.1, bx, by, r);
          grad.addColorStop(0, 'rgba(255, 255, 255, 0.45)');
          grad.addColorStop(0.65, i % 2 === 0 ? 'rgba(165, 243, 252, 0.22)' : 'rgba(233, 213, 255, 0.24)');
          grad.addColorStop(1, i % 2 === 0 ? 'rgba(125, 211, 252, 0.72)' : 'rgba(244, 114, 182, 0.68)');
          frontCtx.fillStyle = grad;
          frontCtx.beginPath();
          frontCtx.arc(bx, by, r, 0, Math.PI * 2);
          frontCtx.fill();
          frontCtx.strokeStyle = 'rgba(255, 255, 255, 0.68)';
          frontCtx.lineWidth = 1;
          frontCtx.stroke();
          frontCtx.beginPath();
          frontCtx.arc(bx - r * 0.32, by - r * 0.32, Math.max(1.1, r * 0.22), 0, Math.PI * 2);
          frontCtx.fillStyle = 'rgba(255, 255, 255, 0.85)';
          frontCtx.fill();
        }
      } else if (activeAction === 'heart_kiss') {
        // 3 dainty pastel floating kiss hearts drifting outward along outer perimeter
        for (let i = 0; i < 3; i++) {
          const ph = (nowSec * 0.55 + i * 0.33) % 1;
          const hx = actOuterR.x + ux * flipSign * faceW * (0.1 + ph * 0.58);
          const hy = actOuterR.y + ny * faceW * (ph * 0.55) + Math.sin(nowSec * 3.2 + i * 2) * 3;
          const alpha = Math.sin(ph * Math.PI) * 0.64;
          if (alpha <= 0.03) continue;
          frontCtx.globalAlpha = alpha;
          drawMiniHeart(frontCtx, hx, hy, faceW * (0.1 + (i % 2) * 0.035), i === 1 ? '#f472b6' : '#fb7185');
        }
      } else if (activeAction === 'magic_cast') {
        // Subtle rotating pale-gold/indigo starlight rune ring beside her hand/side perimeter
        const rx = bodyC.x + ux * flipSign * faceW * 1.28;
        const ry = bodyC.y + uy * flipSign * faceW * 1.28 - faceW * 0.14;
        const rad = Math.max(11, faceW * 0.34);
        frontCtx.globalAlpha = 0.56;
        frontCtx.translate(rx, ry);
        frontCtx.rotate(nowSec * 1.35);
        frontCtx.strokeStyle = 'rgba(165, 180, 252, 0.82)';
        frontCtx.lineWidth = 1.25;
        frontCtx.setLineDash([4, 3]);
        frontCtx.beginPath();
        frontCtx.arc(0, 0, rad, 0, Math.PI * 2);
        frontCtx.stroke();
        frontCtx.setLineDash([]);
        frontCtx.strokeStyle = 'rgba(253, 224, 71, 0.72)';
        frontCtx.lineWidth = 1;
        frontCtx.beginPath();
        frontCtx.arc(0, 0, rad * 0.68, 0, Math.PI * 2);
        frontCtx.stroke();
        for (let k = 0; k < 4; k++) {
          const ang = (k * Math.PI) / 2;
          drawFourPointStar(frontCtx, Math.cos(ang) * rad, Math.sin(ang) * rad, rad * 0.18, rad * 0.06, '#fef08a');
        }
      } else if (activeAction === 'idol_dance') {
        // 3 airy floating music notes bobbing outside her hair & shoulders
        frontCtx.font = `700 ${Math.max(10, Math.round(faceW * 0.2))}px "Inter", system-ui, sans-serif`;
        frontCtx.textAlign = 'center';
        frontCtx.textBaseline = 'middle';
        const anchors = [
          { pt: actOuterR, sym: '♪', color: '#f472b6', phase: 0 },
          { pt: actOuterL, sym: '♫', color: '#818cf8', phase: 0.35 },
          { pt: { x: actOuterR.x + ux * faceW * 0.28, y: actOuterR.y + ny * faceW * 0.36 }, sym: '♪', color: '#38bdf8', phase: 0.7 },
        ];
        for (const item of anchors) {
          const ph = (nowSec * 0.62 + item.phase) % 1;
          const alpha = Math.sin(ph * Math.PI) * 0.64;
          if (alpha <= 0.03) continue;
          const mx = item.pt.x + Math.sin(nowSec * 3 + item.phase * 6) * 3;
          const my = item.pt.y - ph * faceW * 0.36;
          frontCtx.globalAlpha = alpha;
          frontCtx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
          frontCtx.lineWidth = 1.8;
          frontCtx.strokeText(item.sym, mx, my);
          frontCtx.fillStyle = item.color;
          frontCtx.fillText(item.sym, mx, my);
        }
      }
      frontCtx.restore();
    }

    // 2b. Equipped Front Accessories (counter-rotated for upright poses/outfits & flipX-safe!)
    if (enabledAccs.acc_blush_stickers) {
      drawRotatedAccessoryImage(
        frontCtx,
        accCache.get('acc_blush_stickers'),
        eyeC.x - nx * faceW * 0.17,
        eyeC.y - ny * faceW * 0.17,
        faceW * 0.92,
        headAngle + flipSign * 0.39,
        flipSign,
        1,
        0.96
      );
      drewAnything = true;
    }
    if (enabledAccs.acc_glasses) {
      drawRotatedAccessoryImage(
        frontCtx,
        accCache.get('acc_glasses'),
        eyeC.x,
        eyeC.y,
        faceW * 1.18,
        headAngle + flipSign * 0.38,
        flipSign,
        1,
        0.98
      );
      drewAnything = true;
    }
    if (enabledAccs.acc_tiara) {
      drawRotatedAccessoryImage(
        frontCtx,
        accCache.get('acc_tiara'),
        headTop.x - nx * faceW * 0.04,
        headTop.y - ny * faceW * 0.04,
        faceW * 1.06,
        headAngle + flipSign * 0.37,
        flipSign,
        1,
        0.98
      );
      drewAnything = true;
    }
    if (enabledAccs.acc_halo) {
      const floatBob = Math.sin(nowSec * 2.2) * 2.2;
      drawRotatedAccessoryImage(
        frontCtx,
        accCache.get('acc_halo'),
        headTop.x + nx * (faceW * 0.36 + floatBob),
        headTop.y + ny * (faceW * 0.36 + floatBob),
        faceW * 1.92,
        headAngle + flipSign * 0.24,
        flipSign,
        1,
        0.96
      );
      drewAnything = true;
    }
    if (enabledAccs.acc_headphones) {
      drawRotatedAccessoryImage(
        frontCtx,
        accCache.get('acc_headphones'),
        neckPt.x - nx * faceW * 0.18,
        neckPt.y - ny * faceW * 0.18,
        faceW * 1.36,
        headAngle * 0.5 + flipSign * 0.05,
        flipSign,
        1,
        0.96
      );
      drewAnything = true;
    }
    if (enabledAccs.acc_star_bell) {
      const bellSway = Math.sin(nowSec * 2.6) * 0.04;
      drawRotatedAccessoryImage(
        frontCtx,
        accCache.get('acc_star_bell'),
        neckPt.x - nx * faceW * 0.14,
        neckPt.y - ny * faceW * 0.14,
        faceW * 0.52,
        headAngle * 0.35 + bellSway,
        1,
        1,
        0.98
      );
      drewAnything = true;
    }
    if (enabledAccs.acc_wand) {
      const wandFloat = Math.sin(nowSec * 2.8) * 2.6;
      const wandX = bodyC.x + ux * flipSign * faceW * 1.28;
      const wandY = bodyC.y + uy * flipSign * faceW * 1.28 - faceW * 0.16 + wandFloat;
      drawRotatedAccessoryImage(
        frontCtx,
        accCache.get('acc_wand'),
        wandX,
        wandY,
        faceW * 1.12,
        headAngle * 0.25 + Math.sin(nowSec * 2.2) * 0.05,
        flipSign,
        1,
        0.97
      );
      drewAnything = true;
    }

    frontCtx.restore();
  }

  return drewAnything;
}

const FOOTWEAR_STORAGE_KEY = 'gemini_pet_footwear_by_outfit_v1';

interface FootwearTensionOverlayState {
  x: number;
  y: number;
  progress: number; // 0..1
  label: string;
  accent: string;
}

interface FootwearPopVfxItem {
  kind: 'shoe_off' | 'sock_off' | 'put_on';
  x: number;
  y: number;
  dirX: number;
  startedAtSec: number;
  durationSec: number;
  tint: string;
}

function readFootwearByOutfit(): Record<string, FootwearState> {
  try {
    const raw = window.localStorage.getItem(FOOTWEAR_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const clean: Record<string, FootwearState> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (v === 'shod' || v === 'socks_only' || v === 'barefoot') {
        clean[k] = v;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

function saveFootwearByOutfit(map: Record<string, FootwearState>): void {
  try {
    window.localStorage.setItem(FOOTWEAR_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Draws the live translucent footwear pull tension arc (👟 脱鞋中... / 🧦 脱袜中... / 🧦 穿回袜子... / 👟 穿回鞋子...)
 * AND animated 0.75s shoe-toss / sock-ribbon flutter / golden-lavender put-on ankle shimmer VFX.
 * Works identically on BOTH PoseMeshRenderer AND the 47-part standing Live2D rig!
 */
function drawTactileFootwearOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  nowSec: number,
  tension: FootwearTensionOverlayState | null,
  pops: FootwearPopVfxItem[]
): boolean {
  let drew = false;

  // 1. Prune finished pop VFX & render active micro-animations
  for (let i = pops.length - 1; i >= 0; i--) {
    const item = pops[i];
    const t = (nowSec - item.startedAtSec) / Math.max(0.15, item.durationSec);
    if (t >= 1) {
      pops.splice(i, 1);
      continue;
    }
    if (t < 0) continue;
    drew = true;
    const easeOut = 1 - (1 - t) * (1 - t);
    const fade = t < 0.2 ? t / 0.2 : Math.max(0, 1 - (t - 0.2) / 0.8);

    ctx.save();
    if (item.kind === 'shoe_off') {
      // Cute miniature anime shoe/slipper silhouette arcing outward + sparkle puffs!
      const px = item.x + item.dirX * (16 + easeOut * 46);
      const py = item.y - Math.sin(t * Math.PI) * 28 + t * t * 34;
      const rot = item.dirX * (0.2 + t * 1.45);
      ctx.globalAlpha = fade * 0.88;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(rot);
      ctx.fillStyle = item.tint;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-10, 4);
      ctx.quadraticCurveTo(-11, -5, -3, -6);
      ctx.lineTo(2, -1);
      ctx.quadraticCurveTo(10, -1, 12, 4);
      ctx.quadraticCurveTo(11, 7, 6, 7);
      ctx.lineTo(-8, 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Tiny bow accent on shoe
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(3, 0, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 5 dainty sparkle puffs trailing behind the tossed shoe
      for (let k = 0; k < 5; k++) {
        const ang = (k / 5) * Math.PI * 2 + t * 2.2;
        const sr = 8 + easeOut * (14 + (k % 2) * 8);
        const sx = item.x + Math.cos(ang) * sr;
        const sy = item.y + Math.sin(ang) * sr * 0.7;
        ctx.globalAlpha = fade * 0.68;
        drawFourPointStar(ctx, sx, sy, 4.2 - t * 2, 1.4, k % 2 === 0 ? '#fde047' : '#f472b6');
      }
    } else if (item.kind === 'sock_off') {
      // Delicate fluttering pastel sock + silk ribbon drifting softly away!
      const px = item.x + item.dirX * (12 + easeOut * 36) + Math.sin(t * 9) * 4;
      const py = item.y + easeOut * 34 - Math.sin(t * Math.PI) * 10;
      const rot = item.dirX * (0.15 + Math.sin(t * 7) * 0.25 + t * 0.55);
      ctx.globalAlpha = fade * 0.85;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(rot);
      ctx.fillStyle = item.tint;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(-5, -10, 8, 13, 3.5);
      ctx.roundRect(-5, 0, 14, 6.5, 3.2);
      ctx.fill();
      ctx.stroke();
      // Pastel lace cuff stripe
      ctx.strokeStyle = '#c4b5fd';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-4, -7.5);
      ctx.lineTo(2, -7.5);
      ctx.stroke();
      ctx.restore();

      // Soft floating starlight dust puffs
      for (let k = 0; k < 5; k++) {
        const sx = item.x + (k - 2) * 8 + Math.sin(nowSec * 5 + k) * 3;
        const sy = item.y + easeOut * (14 + k * 4);
        ctx.globalAlpha = fade * 0.62;
        drawFourPointStar(ctx, sx, sy, 3.6 - t * 1.6, 1.2, k % 2 === 0 ? '#e9d5ff' : '#fbcfe8');
      }
    } else {
      // Warm golden-lavender expanding ankle shimmer ring + rising starlight sparkles (put_on!)
      const ringR = 10 + easeOut * 28;
      ctx.globalAlpha = fade * 0.72;
      ctx.strokeStyle = '#e9d5ff';
      ctx.lineWidth = 2.2 * (1 - t * 0.5);
      ctx.beginPath();
      ctx.ellipse(item.x, item.y, ringR, ringR * 0.45, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = fade * 0.58;
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(item.x, item.y - 3, ringR * 0.72, ringR * 0.34, 0, 0, Math.PI * 2);
      ctx.stroke();

      for (let k = 0; k < 6; k++) {
        const ang = (k / 6) * Math.PI * 2 + t * 2.4;
        const sx = item.x + Math.cos(ang) * (12 + easeOut * 16);
        const sy = item.y + Math.sin(ang) * 7 - easeOut * (16 + (k % 3) * 7);
        ctx.globalAlpha = fade * 0.78;
        drawFourPointStar(ctx, sx, sy, 4.4 - t * 1.8, 1.5, k % 2 === 0 ? '#fde047' : '#c084fc', 'rgba(255,255,255,0.85)');
      }
    }
    ctx.restore();
  }

  // 2. Live pull tension arc badge beside her foot (strictly clamped inside canvas so zero edge clip!)
  if (tension) {
    drew = true;
    const p = Math.max(0, Math.min(1, tension.progress));
    const badgeW = 94;
    const badgeH = 26;
    const cx = Math.max(badgeW * 0.5 + 6, Math.min(width - badgeW * 0.5 - 6, tension.x));
    const cy = Math.max(badgeH * 0.5 + 8, Math.min(height - badgeH * 0.5 - 10, tension.y - 24));

    ctx.save();
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = 'rgba(15, 20, 42, 0.82)';
    ctx.strokeStyle = 'rgba(196, 181, 253, 0.55)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(cx - badgeW * 0.5, cy - badgeH * 0.5, badgeW, badgeH, 13);
    ctx.fill();
    ctx.stroke();

    // Smooth radial progress ring on the left side of the pill
    const rx = cx - badgeW * 0.5 + 13;
    const ry = cy;
    const rr = 7.2;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(rx, ry, rr, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = tension.accent;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(rx, ry, rr, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * p);
    ctx.stroke();

    // Label text
    ctx.font = '600 9.5px "Inter", "Microsoft YaHei", system-ui, sans-serif';
    ctx.fillStyle = '#f5f3ff';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(tension.label, rx + 11, ry + 0.5);
    ctx.restore();
  }

  return drew;
}

const OUTFIT_SHOE_OFF_LINES: Record<string, string> = {
  starlight_idol: '厚底小皮鞋被拽掉啦~ 只剩白堆堆袜踩着好软乎喵 🧦',
  starlight_hoodie: '球鞋被脱掉了啦！条纹过膝袜踩地板凉丝丝的喵 🧦',
  astral_pajamas: '猫猫拖鞋被主人勾掉了啦~ 穿着毛绒袜子好暖和喵 🧦',
  prism_sailor: '乐福鞋被脱掉啦！学院白袜子可不能弄脏哦 🧦',
  celestial_maid: '玛丽珍鞋脱掉啦~ 穿着蕾丝过膝袜陪主人喝下午茶喵 🧦',
  nebula_winter: '毛绒短靴脱掉轻快好多！黑丝袜踩着软绵绵的喵 🧦',
};

const OUTFIT_SOCK_OFF_LINES: Record<string, string> = {
  starlight_idol: '唔哇？！连白堆堆袜也要拽掉吗…光着小脚丫好害羞啦 🦶///',
  starlight_hoodie: '唔哇？！连条纹过膝袜也要拽掉吗…光着小脚丫好害羞啦 🦶///',
  astral_pajamas: '呀~ 软绵毛绒袜也被脱掉了啦…光脚踩桌面凉丝丝的喵 🦶///',
  prism_sailor: '主、主人！连学院白袜也要脱掉吗…小脚丫被看光啦 🦶///',
  celestial_maid: '蕾丝袜也被脱掉啦…主人不许盯着小脚看太久哦 🦶///',
  nebula_winter: '唔咪…连保暖黑丝袜都被拽掉了啦，脚趾头有点害羞喵 🦶///',
};

const OUTFIT_SHOE_TINT: Record<string, string> = {
  starlight_idol: '#312e81',
  starlight_hoodie: '#e0e7ff',
  astral_pajamas: '#c084fc',
  prism_sailor: '#1e1b4b',
  celestial_maid: '#3730a3',
  nebula_winter: '#4338ca',
};

const OUTFIT_SOCK_TINT: Record<string, string> = {
  starlight_idol: '#f8fafc',
  starlight_hoodie: '#e2e8f0',
  astral_pajamas: '#f3e8ff',
  prism_sailor: '#ffffff',
  celestial_maid: '#fdf4ff',
  nebula_winter: '#312e81',
};

const FOOTWEAR_TAP_LINES: Record<FootwearState, readonly string[]> = {
  shod: [
    '轻点戳我的小鞋子呀~ （按住往下拉可以帮我脱鞋哦喵 👟✨）',
    '叮咚~ 点到我的小鞋尖啦，软乎乎的脚丫还在里面呢 👟',
  ],
  socks_only: [
    '软绵绵的袜子脚丫被戳到啦~ 踩起来超舒服的喵 🧦✨',
    '嘿嘿~ 只穿着袜子被轻轻点了一下脚心，有点痒痒的喵 🧦///',
  ],
  barefoot: [
    '咿呀！光着小脚丫被点到脚心啦，好痒好痒喵！🦶///',
    '呜咪…光脚丫凉丝丝的，主人轻轻摸小脚趾会脸红的啦 🦶✨',
  ],
};

const OUTFIT_HEM_PULL_LINES: Record<string, string> = {
  starlight_idol: '唔哇！别扯我星光短裙裙摆啦，会被拉皱的喵！///',
  starlight_hoodie: '喂喂！别拽我猫耳卫衣下摆呀，帽子都要被拉歪啦喵！///',
  astral_pajamas: '唔咪…别扯我软绵睡衣衣角啦，睡衣很娇贵的喵！///',
  prism_sailor: '诶诶！别扯我双子星院百褶裙角呀，会被拉散褶子的喵！///',
  celestial_maid: '主、主人！别拽我女仆蕾丝围裙边啦，蝴蝶结要歪掉啦喵！///',
  nebula_winter: '呜哇！别扯我毛绒斗篷边啦，暖气都要漏出去啦喵！///',
  starlight_barefoot: '呀！别扯我星海轻纱裙摆呀，薄薄的纱会飘起来的喵！///',
  cozy_knit_barefoot: '唔哇！别拽我软萌针织毛衣衣角啦，毛线会被拉长的喵！///',
};

const BAREFOOT_OUTFIT_IDS: ReadonlySet<string> = new Set([
  'starlight_barefoot',
  'cozy_knit_barefoot',
]);

const FULL_MATRIX_PRESERVED_POSES: ReadonlySet<PoseMode> = new Set<PoseMode>([
  'sit_edge',
  'loli_sit',
  'loli_sit_barefoot',
  'sleep_curl',
  'ceiling_swing',
  'goofy_tease',
  'stretch_cat',
  'fly_dash',
  'grab_dangle',
]);

function formatReminderClock(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function formatFocusCountdown(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const CLIPBOARD_KIND_LABEL: Record<ClipboardOffer['kind'], string> = {
  error: '报错堆栈',
  code: '代码片段',
  url: '网页链接',
  note: '剪贴板文本',
};

const HABITAT_PREVIEW_BADGE: Partial<Record<WorldStateSnapshot['state'], string>> = {
  strolling: '🐾 任务栏漫步中',
  flying: '🦋 星光自由飞行中',
  floating: '✨ 失重星光悬浮中',
  perching: '🪑 坐窗口边晃腿腿',
  edge_peeking: '👀 侧扒窗口探头中',
  watching_top: '🫶 趴窗顶托腮围观中',
  falling: '🪂 悬空降落中',
  music_vibing: '🎵 跟随音乐节拍中',
  sleeping_corner: '💤 蜷缩打盹中',
  cursor_chasing: '🐱 逗猫追鼠标中',
};

export const PetStage: React.FC<PetStageProps> = ({
  mode,
  inspectorOpenExternal,
  onInspectorOpenChange,
  onOpenConsoleTab,
}) => {
  const bridge = useMemo(() => getPetBridge(), []);
  const isElectron = isElectronRuntime();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const backOverlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const poseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const frontOverlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fxCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const debugCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const bubbleRef = useRef<HTMLDivElement | null>(null);
  const bubbleBobRef = useRef<HTMLDivElement | null>(null);
  const dockRef = useRef<HTMLDivElement | null>(null);
  const exprPopoverRef = useRef<HTMLDivElement | null>(null);
  const actionPopoverRef = useRef<HTMLDivElement | null>(null);
  const wardrobePopoverRef = useRef<HTMLDivElement | null>(null);
  const voicePopoverRef = useRef<HTMLDivElement | null>(null);
  const focusPillRef = useRef<HTMLDivElement | null>(null);
  const contextMenuRef = useRef<HTMLDivElement | null>(null);
  const inspectorWrapRef = useRef<HTMLDivElement | null>(null);

  // Core engines (kept in refs for zero-GC 60FPS loop)
  const rendererRef = useRef<Live2DWebGLRenderer | null>(null);
  const poseRendererRef = useRef<PoseMeshRenderer | null>(null);
  const physicsRef = useRef<Live2DPhysicsEngine | null>(null);
  const lifeRef = useRef<GeminiLifeEngine | null>(null);
  const particlesRef = useRef<StarParticleEngine | null>(null);
  const strokeDetectorRef = useRef<PetStrokeDetector>(new PetStrokeDetector());
  const orbitDetectorRef = useRef<CursorOrbitDetector>(new CursorOrbitDetector());
  const teaPoseResetTimerRef = useRef<number | null>(null);

  // Loaded rig & pack
  const [pack, setPack] = useState<CharacterPack | null>(null);
  const [manifest, setManifest] = useState<RigManifest | null>(null);
  const manifestRef = useRef<RigManifest | null>(null);
  const [rigReady, setRigReady] = useState(false);
  const [posesReady, setPosesReady] = useState(false);
  const posesReadyRef = useRef(false);
  const [outfitsReady, setOutfitsReady] = useState(false);
  const outfitsReadyRef = useRef(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Live Companion State
  const [config, setConfig] = useState<CompanionConfig>(DEFAULT_COMPANION_CONFIG);
  const configRef = useRef<CompanionConfig>(DEFAULT_COMPANION_CONFIG);
  const vitalsRef = useRef<PetVitals | null>(null);
  const screenCtxRef = useRef<ScreenContext | null>(null);
  const [worldState, setWorldState] = useState<WorldStateSnapshot>(() => createInitialWorldState());
  const worldStateRef = useRef<WorldStateSnapshot>(worldState);
  const [habitatPose, setHabitatPose] = useState<PoseMode>('standing');
  const habitatPoseRef = useRef<PoseMode>('standing');
  const [habitatFacing, setHabitatFacing] = useState<'left' | 'right'>('right');
  const habitatFacingRef = useRef<'left' | 'right'>('right');
  const [isUserDragging, setIsUserDragging] = useState(false);
  const dragVelXRef = useRef(0);
  const [stageWidth, setStageWidth] = useState<number>(() => (mode === 'pet' ? 334 : 760));
  const stageWidthRef = useRef<number>(mode === 'pet' ? 334 : 760);
  const [pullCursorMode, setPullCursorMode] = useState<'none' | 'grab' | 'grabbing'>('none');
  const pullCursorModeRef = useRef<'none' | 'grab' | 'grabbing'>('none');
  const [footwearByOutfit, setFootwearByOutfit] = useState<Record<string, FootwearState>>(() =>
    readFootwearByOutfit()
  );
  const activeFootwearRef = useRef<FootwearState>('shod');
  const footwearTensionRef = useRef<FootwearTensionOverlayState | null>(null);
  const footwearPopVfxRef = useRef<FootwearPopVfxItem[]>([]);
  const footTapCountRef = useRef<number>(0);
  const suppressOutfitSpeechUntilRef = useRef<number>(0);
  const tactilePullRef = useRef<{
    candidate: { zone: TactilePullZone; originU: number; originV: number; hitZone: HitZoneId } | null;
    active: boolean;
    convertedToWindowDrag: boolean;
    warnedFootPull: boolean;
    completedFootSwap: boolean;
    announcedPull: boolean;
  }>({
    candidate: null,
    active: false,
    convertedToWindowDrag: false,
    warnedFootPull: false,
    completedFootSwap: false,
    announcedPull: false,
  });
  const showPoseLayerRef = useRef(false);
  const activePoseAssetRef = useRef<PoseAssetId | null>(null);
  const meshTargetRef = useRef<OutfitAdaptedRenderTarget | null>(null);
  const effectiveOutfitIdRef = useRef<OutfitId>('starlight_idol');
  const wardrobeAccessoriesRef = useRef<Record<string, boolean>>({});
  const wardrobeAutoByContextRef = useRef<boolean>(false);
  const activeExpressionRef = useRef<ExpressionId>('default');
  const activeActionRef = useRef<ActionId | null>(null);
  const outfitActionRef = useRef<{ id: ActionId; until: number } | null>(null);

  // Theme-Consistent Wardrobe (换装衣橱)
  const [wardrobeManifest, setWardrobeManifest] = useState<WardrobeManifest>(DEFAULT_WARDROBE_MANIFEST);
  const [wardrobeState, setWardrobeState] = useState<WardrobeUserState>(() =>
    readWardrobeState(DEFAULT_WARDROBE_MANIFEST)
  );
  const [wardrobePopoverOpen, setWardrobePopoverOpen] = useState(false);
  const lastOutfitBurstAtRef = useRef(0);
  const outfitPulseUntilRef = useRef(0);

  // OS File Drag-and-Drop & Smart Clipboard Offer
  const [isDragFileOver, setIsDragFileOver] = useState(false);
  const dragFileOverRef = useRef(false);
  const dragFileDepthRef = useRef(0);
  const [analyzingClip, setAnalyzingClip] = useState(false);
  const lastCursorCaughtSendRef = useRef(0);
  const previewWorldPanRef = useRef({ x: 0, y: 0 });

  // Viewport transform (zoom/pan) — calibrated for spacious 460×680 Electron pet sky-headroom!
  const [zoom, setZoom] = useState<number>(mode === 'pet' ? 0.96 : 1.0);
  const [panX, setPanX] = useState<number>(0);
  const [panY, setPanY] = useState<number>(mode === 'pet' ? -0.075 : -0.02);
  const viewRef = useRef({
    zoom: mode === 'pet' ? 0.96 : 1.0,
    panX: 0,
    panY: mode === 'pet' ? -0.075 : -0.02,
  });
  const liveStageRef = useRef({ offsetX: 0, offsetY: 0, zoomDelta: 0 });

  // UI Overlays
  const [dockVisible, setDockVisible] = useState(false);
  const [exprPopoverOpen, setExprPopoverOpen] = useState(false);
  const [actionPopoverOpen, setActionPopoverOpen] = useState(false);
  const [voicePopoverOpen, setVoicePopoverOpen] = useState(false);
  const [actionDrawerTab, setActionDrawerTab] = useState<'actions' | 'treats' | 'focus' | 'games'>('actions');
  const [actionCategoryFilter, setActionCategoryFilter] = useState<'all' | ActionCategoryId>('all');
  const [feedingTreat, setFeedingTreat] = useState<TreatId | null>(null);
  const [playingMiniGame, setPlayingMiniGame] = useState(false);
  const [browserMenu, setBrowserMenu] = useState<{ x: number; y: number } | null>(null);
  const cursorTrailSpeedRef = useRef({ lastX: 0, lastY: 0, lastMs: 0 });
  const [internalInspectorOpen, setInternalInspectorOpen] = useState(false);
  const inspectorOpen = inspectorOpenExternal ?? internalInspectorOpen;
  const inspectorOpenRef = useRef(inspectorOpen);
  const setInspectorOpen = useCallback(
    (next: boolean) => {
      setInternalInspectorOpen(next);
      onInspectorOpenChange?.(next);
    },
    [onInspectorOpenChange]
  );

  // Speech Bubble + Typewriter + Inline Quick Reply
  const [bubble, setBubble] = useState<SpeechBubbleState | null>(null);
  const [typedLength, setTypedLength] = useState(0);
  const [bubbleHovered, setBubbleHovered] = useState(false);
  const [quickReplyOpen, setQuickReplyOpen] = useState(false);
  const [quickReplyText, setQuickReplyText] = useState('');
  const [quickSending, setQuickSending] = useState(false);
  const bubbleDismissTimerRef = useRef<number | null>(null);

  // Studio Inspector Live Controls
  const [activeExpression, setActiveExpression] = useState<ExpressionId>('default');
  const [activeAction, setActiveAction] = useState<ActionId | null>(null);
  const [expressionLocked, setExpressionLocked] = useState(false);
  const expressionLockedRef = useRef(expressionLocked);
  const [manualVowel, setManualVowel] = useState<Viseme | null>(null);
  const [manualAngleX, setManualAngleX] = useState<number | null>(null);
  const [manualAngleY, setManualAngleY] = useState<number | null>(null);
  const [showWireframe, setShowWireframe] = useState(false);
  const [showPivots, setShowPivots] = useState(false);
  const [showBounds, setShowBounds] = useState(false);
  const [showDebugZones, setShowDebugZones] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('debugZones') === '1';
  });
  const [partVisibility, setPartVisibility] = useState<Record<string, boolean>>({});
  const debugFlagsRef = useRef({
    showWireframe: false,
    showPivots: false,
    showBounds: false,
    showDebugZones: false,
  });

  // Pointer & Drag tracking
  const dragStateRef = useRef<{
    pointerId: number | null;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    lastTime: number;
    downTime: number;
    dragging: boolean;
    startedOnOpaque: boolean;
  }>({
    pointerId: null,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    lastTime: 0,
    downTime: 0,
    dragging: false,
    startedOnOpaque: false,
  });
  const localActionLockUntilRef = useRef<number>(0);
  const localPoseHoldUntilRef = useRef<{ pose: PoseMode; until: number } | null>(null);
  const poseReactionRef = useRef<PoseReactionState | null>(null);
  const lastFlipXRef = useRef<boolean>(false);
  const singleTapTimerRef = useRef<number | null>(null);
  const lastPassthroughRef = useRef<boolean | null>(null);
  const pendingPassthroughRef = useRef<{
    x: number;
    y: number;
    ctrlDown: boolean;
    dirty: boolean;
  }>({ x: 0, y: 0, ctrlDown: false, dirty: false });
  const evaluatePassthroughRef = useRef<
    (clientX: number, clientY: number, ctrlDown?: boolean) => void
  >(() => {});
  const cachedCanvasRectRef = useRef<DOMRect | null>(null);
  const bubbleVisibleRef = useRef<boolean>(false);
  const dockVisibleRef = useRef<boolean>(false);
  const hoverHideTimerRef = useRef<number | null>(null);
  const lastTouchReqRef = useRef<number>(0);
  const lastBubbleReplyIdRef = useRef<string>('');
  const lastActiveInteractionMsRef = useRef<number>(performance.now());
  const lastCursorTickRef = useRef<{ nx: number; ny: number }>({ nx: 0, ny: 0 });
  const pokeTimesRef = useRef<number[]>([]);
  const dragShakeRef = useRef<{
    anchorX: number;
    dir: -1 | 0 | 1;
    reversals: number[];
    lastTriggeredAt: number;
  }>({
    anchorX: 0,
    dir: 0,
    reversals: [],
    lastTriggeredAt: 0,
  });
  const handlePlayActionRef = useRef<
    (actionId: ActionId, speechOverride?: string, vfxPoint?: { x: number; y: number }) => void
  >(() => {});

  const markActiveInteraction = useCallback(() => {
    lastActiveInteractionMsRef.current = performance.now();
  }, []);

  // Keep refs synchronized
  useEffect(() => {
    configRef.current = config;
  }, [config]);

  useEffect(() => {
    inspectorOpenRef.current = inspectorOpen;
    if (inspectorOpen) markActiveInteraction();
  }, [inspectorOpen, markActiveInteraction]);

  useEffect(() => {
    expressionLockedRef.current = expressionLocked;
  }, [expressionLocked]);

  useEffect(() => {
    viewRef.current = { zoom, panX, panY };
  }, [zoom, panX, panY]);

  useEffect(() => {
    debugFlagsRef.current = { showWireframe, showPivots, showBounds, showDebugZones };
  }, [showWireframe, showPivots, showBounds, showDebugZones]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const w = window as unknown as { __setDebugZones?: (v: boolean) => void };
    w.__setDebugZones = (v: boolean) => setShowDebugZones(Boolean(v));
    return () => {
      delete w.__setDebugZones;
    };
  }, []);

  useEffect(() => {
    activeExpressionRef.current = activeExpression;
  }, [activeExpression]);

  useEffect(() => {
    activeActionRef.current = activeAction;
  }, [activeAction]);

  useEffect(() => {
    wardrobeAccessoriesRef.current = wardrobeState.accessories;
    wardrobeAutoByContextRef.current = Boolean(wardrobeState.autoByContext);
  }, [wardrobeState.accessories, wardrobeState.autoByContext]);

  useEffect(() => {
    bubbleVisibleRef.current = Boolean(bubble);
  }, [bubble]);

  useEffect(() => {
    dockVisibleRef.current = dockVisible;
  }, [dockVisible]);

  // Only trigger React re-render when discrete UI-visible worldState fields change (60Hz flight/window-ride stays ref-only!)
  const shouldCommitWorldState = useCallback(
    (prev: WorldStateSnapshot, next: WorldStateSnapshot): boolean => {
      if (
        prev.state !== next.state ||
        prev.pose !== next.pose ||
        prev.facingDir !== next.facingDir ||
        prev.facing !== next.facing ||
        prev.edgeSide !== next.edgeSide ||
        prev.circadianPhase !== next.circadianPhase ||
        prev.isMusicVibing !== next.isMusicVibing ||
        prev.musicHint !== next.musicHint ||
        prev.perchedApp !== next.perchedApp ||
        prev.userDragging !== next.userDragging ||
        prev.activeOutfitId !== next.activeOutfitId ||
        prev.autoPrivacyActive !== next.autoPrivacyActive ||
        prev.autoYieldActive !== next.autoYieldActive ||
        prev.focusTimer?.active !== next.focusTimer?.active ||
        prev.focusTimer?.remainingSec !== next.focusTimer?.remainingSec ||
        prev.focusTimer?.label !== next.focusTimer?.label
      ) {
        return true;
      }
      if (mode === 'preview' && next.state === 'strolling') {
        const prevLeft = prev.x < -0.06;
        const nextLeft = next.x < -0.06;
        if (prevLeft !== nextLeft) return true;
      }
      return false;
    },
    [mode]
  );

  // Canonical Active Real Outfit ID (synced across pet:outfit-change, config, worldState & localStorage)
  const effectiveOutfitId = useMemo<OutfitId>(
    () =>
      normalizeOutfitId(
        wardrobeState.activeOutfitId || config.activeOutfitId || worldState.activeOutfitId,
        wardrobeManifest
      ),
    [wardrobeState.activeOutfitId, config.activeOutfitId, worldState.activeOutfitId, wardrobeManifest]
  );

  const activeFootwearState: FootwearState = BAREFOOT_OUTFIT_IDS.has(effectiveOutfitId)
    ? 'barefoot'
    : (footwearByOutfit[effectiveOutfitId] ?? 'shod');

  useEffect(() => {
    activeFootwearRef.current = activeFootwearState;
  }, [activeFootwearState]);

  const setOutfitFootwearState = useCallback((outfitId: OutfitId, nextState: FootwearState) => {
    if (BAREFOOT_OUTFIT_IDS.has(outfitId)) return;
    activeFootwearRef.current = nextState;
    setFootwearByOutfit((prev) => {
      if (prev[outfitId] === nextState) return prev;
      const updated = { ...prev, [outfitId]: nextState };
      saveFootwearByOutfit(updated);
      return updated;
    });
  }, []);

  const spawnFootwearPopVfx = useCallback(
    (
      kind: FootwearPopVfxItem['kind'],
      x: number,
      y: number,
      outfitId: string,
      dirX = 1
    ) => {
      const tint =
        kind === 'shoe_off'
          ? (OUTFIT_SHOE_TINT[outfitId] ?? '#312e81')
          : kind === 'sock_off'
            ? (OUTFIT_SOCK_TINT[outfitId] ?? '#f8fafc')
            : '#e9d5ff';
      footwearPopVfxRef.current.push({
        kind,
        x,
        y,
        dirX: dirX >= 0 ? 1 : -1,
        startedAtSec: performance.now() / 1000,
        durationSec: kind === 'put_on' ? 0.68 : 0.78,
        tint,
      });
      if (footwearPopVfxRef.current.length > 6) {
        footwearPopVfxRef.current.shift();
      }
    },
    []
  );

  useEffect(() => {
    effectiveOutfitIdRef.current = effectiveOutfitId;
    const pr = poseRendererRef.current;
    if (pr && (posesReady || outfitsReady)) {
      void pr.preloadForOutfit(effectiveOutfitId);
    }
  }, [effectiveOutfitId, posesReady, outfitsReady]);

  const isPrivacyHidden = Boolean(config.privacyBlindfold || worldState.autoPrivacyActive);

  // Unified Outfit × Pose × Action Render Target (Wave 11):
  // - NEVER reverts a user's custom outfit back into starlight_idol when walking, flying, dragging, peeking, or playing actions!
  // - Exact outfit-matched signature poses (sit_edge_barefoot, loli_sit_barefoot, sit_edge_hoodie, sleep_curl_pajamas, tea_snack_maid)
  //   plus special prop poses (ceiling_swing, goofy_tease) are selected automatically via resolveOutfitAdaptedPose!
  const meshRenderTarget = useMemo<OutfitAdaptedRenderTarget | null>(() => {
    if (isPrivacyHidden || inspectorOpen) {
      return null;
    }
    const facing: 'left' | 'right' =
      habitatFacing || worldState.facingDir || (worldState.facing < 0 ? 'left' : 'right');
    const desiredPose: PoseMode =
      isUserDragging || worldState.userDragging || worldState.state === 'falling'
        ? 'grab_dangle'
        : habitatPose !== 'standing'
          ? habitatPose
          : worldState.pose && worldState.pose !== 'standing'
            ? worldState.pose
            : worldState.state === 'flying'
              ? 'fly_dash'
              : worldState.state === 'floating'
                ? 'float_hover'
                : worldState.state === 'strolling'
                  ? 'walk_skip'
                  : worldState.state === 'perching'
                    ? 'sit_edge'
                    : worldState.state === 'edge_peeking'
                      ? 'peek_side'
                      : worldState.state === 'watching_top'
                        ? 'peek_top'
                        : worldState.state === 'sleeping_corner'
                          ? 'sleep_curl'
                          : 'standing';

    // Map signature Play Drawer actions cleanly onto full 8-outfit pose art (stretch_cat, goofy_tease, fly_dash)
    const actionMappedPose: PoseMode | null =
      activeAction === 'cat_stretch'
        ? 'stretch_cat'
        : activeAction === 'wink_pose' || activeAction === 'peekaboo'
          ? 'goofy_tease'
          : activeAction === 'starlight_float'
            ? 'fly_dash'
            : null;

    if (
      actionMappedPose &&
      desiredPose !== 'grab_dangle' &&
      desiredPose !== 'ceiling_swing'
    ) {
      return resolveOutfitAdaptedPose(
        effectiveOutfitId,
        actionMappedPose,
        facing,
        worldState.edgeSide,
        activeFootwearState
      );
    }

    // Play Drawer actions: preserve exact active footwear state across ALL 8 outfits (including starlight_idol_socks / barefoot!)
    if (activeAction !== null && desiredPose !== 'grab_dangle' && desiredPose !== 'ceiling_swing') {
      const fwAsset = resolveFootwearOutfitAssetId(effectiveOutfitId, activeFootwearState);
      if (fwAsset === null) {
        // starlight_idol + 'shod' -> 47-part Live2D standing rig
        return null;
      }
      return {
        kind: 'outfit',
        id: fwAsset,
        outfitBehavior: 'standing',
      };
    }

    return resolveOutfitAdaptedPose(
      effectiveOutfitId,
      desiredPose,
      facing,
      worldState.edgeSide,
      activeFootwearState
    );
  }, [
    isPrivacyHidden,
    inspectorOpen,
    activeAction,
    isUserDragging,
    worldState.userDragging,
    worldState.state,
    worldState.pose,
    worldState.facingDir,
    worldState.facing,
    worldState.edgeSide,
    habitatPose,
    habitatFacing,
    effectiveOutfitId,
    activeFootwearState,
  ]);

  const activePoseAssetId = meshRenderTarget?.kind === 'pose' ? meshRenderTarget.id : null;

  const showPoseLayer = Boolean(
    meshRenderTarget &&
      poseRendererRef.current &&
      (meshRenderTarget.kind === 'pose'
        ? posesReady && poseRendererRef.current.hasPose(meshRenderTarget.id)
        : outfitsReady && poseRendererRef.current.hasOutfit(meshRenderTarget.id))
  );

  const triggerPoseReaction = useCallback(
    (kind: PoseReactionKind, durationSec: number, dirX = 0) => {
      const nowMs = performance.now();
      poseReactionRef.current = {
        kind,
        startedAtSec: nowMs / 1000,
        durationSec,
        dirX,
      };
      outfitPulseUntilRef.current = Math.max(outfitPulseUntilRef.current, nowMs + durationSec * 1000);
      markActiveInteraction();
    },
    [markActiveInteraction]
  );

  useEffect(() => {
    habitatPoseRef.current = habitatPose;
  }, [habitatPose]);

  useEffect(() => {
    habitatFacingRef.current = habitatFacing;
  }, [habitatFacing]);

  useEffect(() => {
    meshTargetRef.current = meshRenderTarget;
    activePoseAssetRef.current = activePoseAssetId;
    showPoseLayerRef.current = showPoseLayer;
    markActiveInteraction();
  }, [meshRenderTarget, activePoseAssetId, showPoseLayer, markActiveInteraction]);

  const detectActiveHitZone = useCallback(
    (clientX: number, clientY: number, metrics: RigViewportMetrics) => {
      if (showPoseLayerRef.current && poseRendererRef.current) {
        const uv = poseRendererRef.current.clientPointToImageUV(clientX, clientY);
        if (!uv) return null;
        const projMetrics = poseRendererRef.current.getActiveProjectionMetrics();
        return detectPoseHitZone(
          clientX,
          clientY,
          metrics.rect,
          projMetrics?.assetKey ?? meshTargetRef.current?.id,
          true,
          lastFlipXRef.current,
          uv,
          projMetrics?.faceAnchor ?? null
        );
      }
      const rigPt = rendererRef.current?.clientPointToRigCoords(clientX, clientY);
      return detectHitZone(
        clientX,
        clientY,
        metrics,
        true,
        rigPt ? { x: rigPt.x, y: rigPt.y } : null
      );
    },
    []
  );

  const isPetOpaqueAtClientPoint = useCallback(
    (clientX: number, clientY: number, alphaThreshold = 12): boolean => {
      if (showPoseLayerRef.current && poseRendererRef.current) {
        return poseRendererRef.current.isOpaqueAtClientPoint(clientX, clientY, alphaThreshold);
      }
      return Boolean(rendererRef.current?.isOpaqueAtClientPoint(clientX, clientY, alphaThreshold));
    },
    []
  );

  const getCachedCanvasRect = useCallback((): DOMRect | null => {
    const cached = cachedCanvasRectRef.current;
    if (cached && cached.width > 0 && cached.height > 0) return cached;
    const canvas = glCanvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      cachedCanvasRectRef.current = rect;
    }
    return rect;
  }, []);

  // Helper: current viewport metrics for coordinate mapping (zero DOM reflow via ResizeObserver-cached rect)
  const getViewportMetrics = useCallback((): RigViewportMetrics | null => {
    const rect = getCachedCanvasRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    const m = manifestRef.current;
    const vw = viewRef.current;
    const cfg = configRef.current;
    const ls = liveStageRef.current;
    const baseZoom = mode === 'preview' ? vw.zoom * (cfg.petScale || 1) : vw.zoom;
    return {
      canvasWidth: m?.canvasWidth ?? GEMINI_RIG_WIDTH,
      canvasHeight: m?.canvasHeight ?? GEMINI_RIG_HEIGHT,
      rect,
      zoom: baseZoom + ls.zoomDelta,
      panX: vw.panX + ls.offsetX,
      panY: vw.panY - ls.offsetY,
    };
  }, [getCachedCanvasRect, mode]);

  const emitZoneVfx = useCallback(
    (kind: VfxKind, zoneOrPoint: HitZoneId | { x: number; y: number }, intensity = 1) => {
      const fx = particlesRef.current;
      const metrics = getViewportMetrics();
      if (!fx || !metrics || !configRef.current.showVfxParticles) return;

      if (typeof zoneOrPoint === 'string') {
        const anchor = HIT_ZONE_META[zoneOrPoint]?.anchor ?? HIT_ZONE_META.head.anchor;
        const local = rigToLocalPoint(anchor.x, anchor.y, metrics);
        fx.emit(kind, local.x, local.y, intensity);
      } else {
        fx.emit(kind, zoneOrPoint.x, zoneOrPoint.y, intensity);
      }
    },
    [getViewportMetrics]
  );

  const speakTextForBubble = useCallback(
    (
      text: string,
      bubbleId: string,
      expression: ExpressionId,
      audioBase64?: string,
      audioMime?: string,
      source: TtsSource = 'builtin'
    ) => {
      const life = lifeRef.current;
      if (!life || !text.trim()) return;
      const cfg = configRef.current;

      const builtinOff = source === 'builtin' && cfg.ttsBuiltinEnabled === false;
      const realtimeOff = source === 'realtime' && cfg.ttsRealtimeEnabled === false;
      if (cfg.ttsMode === 'off' || builtinOff || realtimeOff) {
        void life.speak(text, undefined, undefined, 0, 'off', cfg.ttsRate);
        return;
      }

      const channelVol =
        source === 'builtin'
          ? (cfg.ttsBuiltinVolume ?? 0.85)
          : (cfg.ttsRealtimeVolume ?? 0.95);
      const effVol = Math.max(0, Math.min(1, (cfg.ttsVolume ?? 0.85) * channelVol));
      if (effVol <= 0.005) {
        void life.speak(text, undefined, undefined, 0, 'off', cfg.ttsRate);
        return;
      }

      if (audioBase64) {
        void life.speak(
          text,
          audioBase64,
          audioMime || 'audio/mpeg',
          effVol,
          cfg.ttsMode,
          cfg.ttsRate
        );
        return;
      }

      if (cfg.ttsMode !== 'web-speech') {
        void bridge
          .synthesizeSpeech(text, { expression, source })
          .then((res) => {
            if (res?.audioBase64) {
              setBubble((prev) =>
                prev && prev.id === bubbleId
                  ? { ...prev, audioBase64: res.audioBase64, audioMime: res.mime, ttsSource: source }
                  : prev
              );
              void life.speak(
                text,
                res.audioBase64,
                res.mime || 'audio/mpeg',
                effVol,
                cfg.ttsMode,
                cfg.ttsRate
              );
            } else {
              void life.speak(text, undefined, undefined, 0, 'off', cfg.ttsRate);
            }
          })
          .catch(() => {
            void life.speak(text, undefined, undefined, 0, 'off', cfg.ttsRate);
          });
        return;
      }

      void life.speak(text, undefined, undefined, effVol, 'web-speech', cfg.ttsRate);
    },
    [bridge]
  );

  // Trigger any of the 20 full-body choreographed actions across BOTH the 47-part rig AND all 8 custom outfits / 21 poses!
  const handlePlayAction = useCallback(
    (actionId: ActionId, speechOverride?: string, vfxPoint?: { x: number; y: number }) => {
      markActiveInteraction();
      setActionPopoverOpen(false);
      setExprPopoverOpen(false);
      setWardrobePopoverOpen(false);
      setVoicePopoverOpen(false);
      setBrowserMenu(null);

      const meta = findActionMeta(actionId);
      const life = lifeRef.current;
      const nowMs = performance.now();
      const durMs = Math.round((meta?.durationSec ?? 3.6) * 1000) + 350;

      localActionLockUntilRef.current = Math.max(localActionLockUntilRef.current, nowMs + durMs);
      outfitPulseUntilRef.current = Math.max(outfitPulseUntilRef.current, nowMs + durMs);
      outfitActionRef.current = { id: actionId, until: nowMs + durMs };

      if (life) {
        life.playAction(actionId);
      }
      activeActionRef.current = actionId;
      setActiveAction(actionId);

      if (meta && !expressionLockedRef.current) {
        life?.setExpression(meta.expression, Math.max(9, (meta.durationSec ?? 4) + 2));
        activeExpressionRef.current = meta.expression;
        setActiveExpression(meta.expression);
      }

      // If currently showing a signature pose (e.g. sit_edge_barefoot / ceiling_swing), trigger a matching living reaction too;
      // when on a custom outfit mesh, renderOutfit plays the dedicated 20-action choreography natively!
      if (showPoseLayerRef.current && meshTargetRef.current?.kind === 'pose') {
        const rx = mapActionToPoseReaction(actionId);
        triggerPoseReaction(rx.kind, rx.durationSec);
      }

      if (meta && meta.vfx !== 'none') {
        const metrics = getViewportMetrics();
        const m = manifestRef.current;
        if (meta.vfx === 'magic' && metrics) {
          emitZoneVfx('magic', rigToLocalPoint(870, 495, metrics), 1.15);
        } else if (meta.vfx === 'dizzy' && metrics && m) {
          emitZoneVfx('dizzy', rigToLocalPoint(m.headPivot[0], m.headPivot[1] - 188, metrics), 1.1);
        } else {
          emitZoneVfx(meta.vfx, vfxPoint ?? 'head', 1.15);
        }
      }

      const speechText = (speechOverride ?? meta?.defaultSpeech ?? '').trim();
      if (speechText) {
        const bid = `act_${actionId}_${Date.now()}`;
        const expr = meta?.expression ?? 'happy';
        setBubble({
          id: bid,
          fullText: speechText,
          expression: expr,
          thinking: false,
          ttsSource: 'builtin',
        });
        setTypedLength(0);
        speakTextForBubble(speechText, bid, expr, undefined, undefined, 'builtin');
      }
    },
    [emitZoneVfx, getViewportMetrics, markActiveInteraction, speakTextForBubble, triggerPoseReaction]
  );

  useEffect(() => {
    handlePlayActionRef.current = handlePlayAction;
  }, [handlePlayAction]);

  const emitBodyTransformVeil = useCallback(
    (intensity = 1.2) => {
      const fx = particlesRef.current;
      const metrics = getViewportMetrics();
      if (!fx || !metrics || !configRef.current.showVfxParticles) return;
      const pt = rigToLocalPoint(HIT_ZONE_META.body.anchor.x, HIT_ZONE_META.body.anchor.y - 35, metrics);
      fx.emitTransformVeil(pt.x, pt.y, intensity);
    },
    [getViewportMetrics]
  );

  // Present any CompanionReply on stage (expression + behavior + VFX + bubble + voice/silent lip-sync)
  const presentReply = useCallback(
    (reply: CompanionReply, vfxPoint?: { x: number; y: number }) => {
      if (!reply || reply.id === lastBubbleReplyIdRef.current) return;
      lastBubbleReplyIdRef.current = reply.id;
      markActiveInteraction();

      const life = lifeRef.current;
      const curWs = worldStateRef.current;

      // Apply outfit automatically when Gemini娘 decides to change clothes or fulfills a chat outfit request
      if (reply.outfit) {
        const normOutfit = normalizeOutfitId(reply.outfit);
        const curWardrobe = readWardrobeState();
        if (curWardrobe.activeOutfitId !== normOutfit) {
          setWardrobeState(patchWardrobeState({ activeOutfitId: normOutfit }));
        }
        setConfig((prev) => (prev.activeOutfitId === normOutfit ? prev : { ...prev, activeOutfitId: normOutfit }));
        const nowBurst = performance.now();
        if (nowBurst - lastOutfitBurstAtRef.current > 450) {
          lastOutfitBurstAtRef.current = nowBurst;
          outfitPulseUntilRef.current = nowBurst + 1050;
          emitBodyTransformVeil(1.25);
        }
      }

      const curPose: PoseMode =
        dragStateRef.current.dragging || curWs.userDragging || curWs.state === 'falling'
          ? 'grab_dangle'
          : habitatPoseRef.current !== 'standing'
            ? habitatPoseRef.current
            : (curWs.pose ?? 'standing');
      const isNonStandingPose = curPose !== 'standing';

      if (life) {
        // Only trigger full-body standing actions when standing on the 47-part rig;
        // on poses or real full-body outfits, trigger a sustained PoseMeshRenderer reaction without yanking pose!
        if (reply.action && !isNonStandingPose && !showPoseLayerRef.current) {
          const actMeta = findActionMeta(reply.action);
          localActionLockUntilRef.current = Math.max(
            localActionLockUntilRef.current,
            performance.now() + Math.round((actMeta?.durationSec ?? 2.6) * 1000)
          );
          life.playAction(reply.action);
          setActiveAction(reply.action);
          outfitPulseUntilRef.current = Math.max(outfitPulseUntilRef.current, performance.now() + 1800);
        } else if (reply.action) {
          const curRx = poseReactionRef.current;
          const nowSec = performance.now() / 1000;
          if (!curRx || nowSec - curRx.startedAtSec > 0.65) {
            const rx = mapActionToPoseReaction(reply.action);
            triggerPoseReaction(rx.kind, rx.durationSec);
          }
        }
        if (!expressionLockedRef.current) {
          life.setExpression(reply.expression, 11);
          setActiveExpression(reply.expression);
        }
        if ((!reply.action || isNonStandingPose) && !life.getActiveAction()) {
          life.triggerBehavior(reply.behavior, reply.behavior === 'startled_jump' ? 1.5 : 6.0);
        }
      }

      if (reply.levelUp) {
        const metrics = getViewportMetrics();
        const m = manifestRef.current;
        if (metrics && m && configRef.current.showVfxParticles) {
          const headPt = rigToLocalPoint(m.headPivot[0], m.headPivot[1] - 40, metrics);
          particlesRef.current?.emitCelebration(headPt.x, headPt.y, 1.25);
        }
      } else if (reply.vfx && reply.vfx !== 'none') {
        emitZoneVfx(reply.vfx, vfxPoint ?? 'head', 1.05);
      }

      if (reply.speech) {
        // Defensively normalize miniGameInvite whether object `{ game }` or string
        const rawInvite = reply.miniGameInvite as { game?: string } | string | undefined;
        let normalizedInvite: { game: MiniGameId } | undefined;
        if (typeof rawInvite === 'string' && rawInvite.trim()) {
          normalizedInvite = {
            game: /fortune/i.test(rawInvite) ? 'fortune' : 'rps',
          };
        } else if (rawInvite && typeof rawInvite === 'object' && typeof rawInvite.game === 'string') {
          normalizedInvite = {
            game: /fortune/i.test(rawInvite.game) ? 'fortune' : 'rps',
          };
        }

        const derivedSource: TtsSource =
          reply.ttsSource ??
          (reply.modelUsed &&
          reply.modelUsed !== 'offline-demo' &&
          reply.modelUsed !== 'local-fast' &&
          reply.modelUsed !== 'world-sim'
            ? 'realtime'
            : 'builtin');
        const cfgNow = configRef.current;
        const channelMuted =
          cfgNow.ttsMode === 'off' ||
          (derivedSource === 'builtin' && cfgNow.ttsBuiltinEnabled === false) ||
          (derivedSource === 'realtime' && cfgNow.ttsRealtimeEnabled === false);

        setBubble({
          id: reply.id,
          fullText: reply.speech,
          thought: reply.thought,
          expression: reply.expression,
          thinking: false,
          audioBase64: reply.audioBase64,
          audioMime: reply.audioMime,
          ttsSource: derivedSource,
          miniGame: reply.miniGame,
          miniGameInvite: normalizedInvite,
          levelUp: reply.levelUp,
          reminderCreated: reply.reminderCreated,
        });
        setTypedLength(0);
        if (reply.skipTts || channelMuted) {
          void lifeRef.current?.speak(
            reply.speech,
            undefined,
            undefined,
            0,
            'off',
            cfgNow.ttsRate
          );
        } else {
          speakTextForBubble(
            reply.speech,
            reply.id,
            reply.expression,
            reply.audioBase64,
            reply.audioMime,
            derivedSource
          );
        }
      }
    },
    [emitBodyTransformVeil, emitZoneVfx, getViewportMetrics, markActiveInteraction, speakTextForBubble]
  );

  // Typewriter reveal for speech bubble
  useEffect(() => {
    if (!bubble || bubble.thinking) return;
    if (typedLength >= bubble.fullText.length) return;
    const stepMs = bubble.fullText.length > 70 ? 22 : 30;
    const id = window.setTimeout(() => {
      setTypedLength((prev) => Math.min(bubble.fullText.length, prev + 2));
    }, stepMs);
    return () => window.clearTimeout(id);
  }, [bubble, typedLength]);

  // Auto-dismiss speech bubble cleanly after reading time
  useEffect(() => {
    if (bubbleDismissTimerRef.current !== null) {
      window.clearTimeout(bubbleDismissTimerRef.current);
      bubbleDismissTimerRef.current = null;
    }
    if (!bubble || bubble.thinking || bubbleHovered || quickReplyOpen || analyzingClip || playingMiniGame) return;
    const isInteractiveBubble = Boolean(
      bubble.clipboardOffer ||
        bubble.miniGameInvite ||
        bubble.miniGame?.awaitingChoice ||
        bubble.miniGame?.game === 'fortune'
    );
    const readMs = isInteractiveBubble
      ? 16500
      : Math.max(5200, Math.min(11000, bubble.fullText.length * 140));
    bubbleDismissTimerRef.current = window.setTimeout(() => {
      setBubble(null);
    }, readMs);
    return () => {
      if (bubbleDismissTimerRef.current !== null) {
        window.clearTimeout(bubbleDismissTimerRef.current);
        bubbleDismissTimerRef.current = null;
      }
    };
  }, [bubble, bubbleHovered, quickReplyOpen, analyzingClip, playingMiniGame]);

  // Electron pixel-accurate mouse passthrough evaluation (runs at most 1x/frame via rAF coalescing, CPU hitmap <0.005ms)
  const isPointInDomEl = (el: HTMLElement | null, x: number, y: number): boolean => {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    return x >= r.left - 4 && x <= r.right + 4 && y >= r.top - 4 && y <= r.bottom + 4;
  };

  const evaluatePassthrough = useCallback(
    (clientX: number, clientY: number, ctrlDown = false) => {
      if (!isElectron || mode !== 'pet') return;

      const cfg = configRef.current;
      if (cfg.clickThroughLocked) {
        const pass = !ctrlDown;
        if (lastPassthroughRef.current !== pass) {
          lastPassthroughRef.current = pass;
          bridge.setMousePassthrough(pass, ctrlDown);
        }
        return;
      }

      // Check drag/file-drop & instant CPU alpha hitmap FIRST to skip all DOM getBoundingClientRect() calls when over Gemini娘!
      const overCharacter =
        dragStateRef.current.dragging ||
        dragFileOverRef.current ||
        isPetOpaqueAtClientPoint(clientX, clientY, 12);

      const opaque = overCharacter
        ? true
        : isPointInDomEl(bubbleRef.current, clientX, clientY) ||
          isPointInDomEl(dockRef.current, clientX, clientY) ||
          isPointInDomEl(exprPopoverRef.current, clientX, clientY) ||
          isPointInDomEl(actionPopoverRef.current, clientX, clientY) ||
          isPointInDomEl(wardrobePopoverRef.current, clientX, clientY) ||
          isPointInDomEl(voicePopoverRef.current, clientX, clientY) ||
          isPointInDomEl(focusPillRef.current, clientX, clientY) ||
          isPointInDomEl(contextMenuRef.current, clientX, clientY) ||
          isPointInDomEl(inspectorWrapRef.current, clientX, clientY);

      const passthrough = !opaque;
      const wasAutoYield = Boolean(worldStateRef.current.autoYieldActive);

      // Wave 8: Auto-yield NEVER locks out clicks! Hovering opaque silhouette immediately wakes passthrough=false & opacity=1.0!
      if (lastPassthroughRef.current !== passthrough || (opaque && wasAutoYield)) {
        lastPassthroughRef.current = passthrough;
        bridge.setMousePassthrough(passthrough, false);
        if (opaque && wasAutoYield) {
          const woken = { ...worldStateRef.current, autoYieldActive: false };
          worldStateRef.current = woken;
          setWorldState(woken);
        }
      }

      // Show hover dock cleanly when over Gemini娘 or the dock
      if (opaque) {
        if (hoverHideTimerRef.current !== null) {
          window.clearTimeout(hoverHideTimerRef.current);
          hoverHideTimerRef.current = null;
        }
        if (!dockVisibleRef.current) {
          dockVisibleRef.current = true;
          setDockVisible(true);
        }
      } else if (dockVisibleRef.current && hoverHideTimerRef.current === null) {
        hoverHideTimerRef.current = window.setTimeout(() => {
          dockVisibleRef.current = false;
          setDockVisible(false);
          hoverHideTimerRef.current = null;
        }, 420);
      }
    },
    [bridge, isElectron, isPetOpaqueAtClientPoint, mode]
  );

  useEffect(() => {
    evaluatePassthroughRef.current = evaluatePassthrough;
  }, [evaluatePassthrough]);

  // Coalesce high-frequency pointermove / cursorTick hit-tests to max 1x per animation frame
  const schedulePassthroughCheck = useCallback(
    (clientX: number, clientY: number, ctrlDown = false) => {
      if (!isElectron || mode !== 'pet') return;
      pendingPassthroughRef.current = { x: clientX, y: clientY, ctrlDown, dirty: true };
    },
    [isElectron, mode]
  );

  // Load Wardrobe Manifest & Subscribe to Cross-Window Wardrobe Changes
  useEffect(() => {
    const ac = new AbortController();
    void loadWardrobeManifest('./characters/ai-gemini/wardrobe.json', ac.signal).then((m) => {
      if (ac.signal.aborted) return;
      setWardrobeManifest(m);
      setWardrobeState(readWardrobeState(m));
    });
    const unsub = subscribeWardrobeState((next) => {
      setWardrobeState(next);
    });
    return () => {
      ac.abort();
      unsub();
    };
  }, []);

  // Initialize Companion Bridge State & Event Subscriptions
  useEffect(() => {
    let alive = true;
    void bridge
      .getStateBundle()
      .then((bundle) => {
        if (!alive) return;
        const mergedCfg = { ...DEFAULT_COMPANION_CONFIG, ...bundle.config };
        setConfig(mergedCfg);
        configRef.current = mergedCfg;
        vitalsRef.current = bundle.vitals;
        screenCtxRef.current = bundle.screenContext;
        const initialOutfit = mergedCfg.activeOutfitId || bundle.worldState?.activeOutfitId;
        if (initialOutfit) {
          const norm = normalizeOutfitId(initialOutfit);
          setWardrobeState(patchWardrobeState({ activeOutfitId: norm }));
        }
        if (bundle.worldState) {
          worldStateRef.current = bundle.worldState;
          setWorldState(bundle.worldState);
        }
      })
      .catch(() => {
        // Keep defaults
      });

    void bridge.getWorldState?.()?.then((ws) => {
      if (!alive || !ws) return;
      worldStateRef.current = ws;
      setWorldState(ws);
      if (ws.pose) setHabitatPose(ws.pose);
      if (ws.facingDir) setHabitatFacing(ws.facingDir);
    }).catch(() => {});

    void bridge.getHabitat?.()?.then((hab) => {
      if (!alive || !hab) return;
      setHabitatPose(hab.pose);
      setHabitatFacing(hab.facing);
    }).catch(() => {});

    const unsubs: Array<() => void> = [
      bridge.onConfigUpdate((nextCfg) => {
        const merged = { ...DEFAULT_COMPANION_CONFIG, ...nextCfg };
        setConfig(merged);
        configRef.current = merged;
        if (merged.activeOutfitId) {
          const norm = normalizeOutfitId(merged.activeOutfitId);
          setWardrobeState((prev) =>
            prev.activeOutfitId === norm ? prev : patchWardrobeState({ activeOutfitId: norm })
          );
        }
      }),
      bridge.onVitalsUpdate((nextVitals) => {
        vitalsRef.current = nextVitals;
      }),
      bridge.onScreenContextUpdate((nextCtx) => {
        screenCtxRef.current = nextCtx;
      }),
      bridge.onProactiveReply((reply) => {
        if (
          suppressOutfitSpeechUntilRef.current > performance.now() &&
          reply.trigger?.includes('outfit')
        ) {
          return;
        }
        presentReply(reply);
      }),
      bridge.onCursorTick((tick) => {
        const prevTick = lastCursorTickRef.current;
        const moved =
          Math.abs(tick.nx - prevTick.nx) > 0.008 || Math.abs(tick.ny - prevTick.ny) > 0.008;
        if (tick.inside || moved) {
          lastCursorTickRef.current = { nx: tick.nx, ny: tick.ny };
          if (tick.inside) {
            markActiveInteraction();
          }
        }
        if (configRef.current.gazeFollowGlobalCursor) {
          lifeRef.current?.setGazeTarget(tick.nx, tick.ny);
        }
        if (tick.inside && moved && !dragStateRef.current.dragging) {
          lifeRef.current?.feedCursorTease(
            tick.nx,
            tick.ny,
            performance.now(),
            configRef.current.worldCursorPlayEnabled,
            configRef.current.privacyBlindfold
          );
        }
        if (isElectron && mode === 'pet') {
          if (tick.inside && typeof tick.screenX === 'number' && typeof tick.screenY === 'number') {
            const cx = tick.screenX - window.screenX;
            const cy = tick.screenY - window.screenY;
            schedulePassthroughCheck(cx, cy, Boolean(tick.ctrlDown));
          } else if (!tick.inside && !dragStateRef.current.dragging && !dragFileOverRef.current) {
            pendingPassthroughRef.current.dirty = false;
            if (lastPassthroughRef.current !== true) {
              lastPassthroughRef.current = true;
              bridge.setMousePassthrough(true, Boolean(tick.ctrlDown));
            }
          }
        }
      }),
      bridge.onMainAction((action) => {
        markActiveInteraction();
        if (action.type === 'open-inspector') {
          setInspectorOpen(true);
        } else if (action.type === 'open-wardrobe') {
          setActionPopoverOpen(false);
          setExprPopoverOpen(false);
          setWardrobePopoverOpen(true);
        } else if (action.type === 'reset-bounds') {
          setZoom(mode === 'pet' ? 0.96 : 1.0);
          setPanX(0);
          setPanY(mode === 'pet' ? -0.075 : -0.02);
        } else if (action.type === 'play-action' && action.payload) {
          const p = action.payload as { action?: ActionId; id?: ActionId; speech?: string };
          const actId = p.action ?? p.id;
          if (actId) {
            handlePlayActionRef.current(actId, p.speech);
          }
        } else if (action.type === 'set-expression' && action.payload) {
          const id =
            typeof action.payload === 'string'
              ? (action.payload as ExpressionId)
              : ((action.payload as { expression?: ExpressionId; id?: ExpressionId }).expression ??
                (action.payload as { id?: ExpressionId }).id ??
                'default');
          lifeRef.current?.setExpression(id, 14);
          setActiveExpression(id);
          emitZoneVfx(id === 'love' ? 'hearts' : id === 'starry_burst' ? 'sparkle' : 'stars', 'head');
        } else if (action.type === 'trigger-observe') {
          void handleObserveScreen();
        } else if (action.type === 'privacy-blindfold-changed' && action.payload) {
          const p = action.payload as {
            autoPrivacyActive?: boolean;
            auto?: boolean;
            active?: boolean;
          };
          if (
            typeof p.autoPrivacyActive === 'boolean' ||
            typeof p.auto === 'boolean' ||
            typeof p.active === 'boolean'
          ) {
            const flag = Boolean(p.autoPrivacyActive ?? p.auto ?? p.active);
            const nextWs = { ...worldStateRef.current, autoPrivacyActive: flag };
            worldStateRef.current = nextWs;
            setWorldState(nextWs);
          }
        } else if (action.type === 'auto-yield-changed' && action.payload) {
          const p = action.payload as { active?: boolean };
          if (typeof p.active === 'boolean') {
            const nextWs = { ...worldStateRef.current, autoYieldActive: p.active };
            worldStateRef.current = nextWs;
            setWorldState(nextWs);
          }
        }
      }),
    ];

    const syncIncomingPose = (
      pose: PoseMode | undefined,
      facing: 'left' | 'right' | undefined,
      state: WorldStateSnapshot['state'],
      edgeSide: WorldStateSnapshot['edgeSide'],
      userDragging?: boolean
    ) => {
      const resolvedPose: PoseMode =
        userDragging || state === 'falling'
          ? 'grab_dangle'
          : pose ??
            (state === 'flying'
              ? 'fly_dash'
              : state === 'floating'
                ? 'float_hover'
                : state === 'strolling'
                  ? 'walk_skip'
                  : state === 'perching'
                    ? 'sit_edge'
                    : state === 'edge_peeking'
                      ? 'peek_side'
                      : state === 'watching_top'
                        ? 'peek_top'
                        : state === 'sleeping_corner'
                          ? 'sleep_curl'
                          : 'standing');
      const resolvedFacing: 'left' | 'right' = facing ?? habitatFacingRef.current;
      const nowMs = performance.now();
      const isUrgentGrab = Boolean(userDragging || state === 'falling');

      if (isUrgentGrab) {
        localActionLockUntilRef.current = 0;
        localPoseHoldUntilRef.current = null;
      }

      // Preserve user-triggered temporary activity pose (e.g. treat -> tea_snack) against stale 'standing' ticks
      let effectivePose = resolvedPose;
      if (
        !isUrgentGrab &&
        effectivePose === 'standing' &&
        localPoseHoldUntilRef.current &&
        nowMs < localPoseHoldUntilRef.current.until
      ) {
        effectivePose = localPoseHoldUntilRef.current.pose;
      }

      const prevPose = habitatPoseRef.current;
      if (prevPose !== effectivePose) {
        // If user just triggered an explicit standing action, let it finish before ambient pose swaps abort it!
        if (
          !isUrgentGrab &&
          prevPose === 'standing' &&
          effectivePose !== 'standing' &&
          nowMs < localActionLockUntilRef.current
        ) {
          if (habitatFacingRef.current !== resolvedFacing) {
            habitatFacingRef.current = resolvedFacing;
            setHabitatFacing(resolvedFacing);
          }
          return;
        }
        habitatPoseRef.current = effectivePose;
        setHabitatPose(effectivePose);
      }
      if (habitatFacingRef.current !== resolvedFacing) {
        habitatFacingRef.current = resolvedFacing;
        setHabitatFacing(resolvedFacing);
      }

      if (effectivePose !== 'standing' && (isUrgentGrab || prevPose !== effectivePose)) {
        // Only clear standing action on genuine pose transition or urgent grab/fall (never on repeated heartbeat ticks!)
        lifeRef.current?.stopAction();
        outfitActionRef.current = null;
        activeActionRef.current = null;
        setActiveAction((prev) => (prev === null ? prev : null));
        if (!configRef.current.privacyBlindfold && !worldStateRef.current.autoPrivacyActive && !inspectorOpenRef.current) {
          const adapted = resolveOutfitAdaptedPose(
            effectiveOutfitIdRef.current,
            effectivePose,
            resolvedFacing,
            edgeSide
          );
          meshTargetRef.current = adapted;
          activePoseAssetRef.current = adapted?.kind === 'pose' ? adapted.id : null;
          if (adapted) {
            showPoseLayerRef.current = Boolean(
              adapted.kind === 'pose'
                ? posesReadyRef.current && poseRendererRef.current?.hasPose(adapted.id)
                : outfitsReadyRef.current && poseRendererRef.current?.hasOutfit(adapted.id)
            );
          }
        }
      }
    };

    if (bridge.onWorldState) {
      unsubs.push(
        bridge.onWorldState((ws) => {
          const prev = worldStateRef.current;
          worldStateRef.current = ws;
          if (shouldCommitWorldState(prev, ws)) {
            setWorldState(ws);
          }
          syncIncomingPose(
            ws.pose,
            ws.facingDir ?? (ws.facing < 0 ? 'left' : 'right'),
            ws.state,
            ws.edgeSide,
            ws.userDragging
          );
        })
      );
    }

    if (bridge.onHabitat) {
      unsubs.push(
        bridge.onHabitat((hab: HabitatPayload) => {
          const prev = worldStateRef.current;
          const merged: WorldStateSnapshot = {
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
            flightVelX: hab.flightVelX ?? prev.flightVelX,
            flightVelY: hab.flightVelY ?? prev.flightVelY,
          };
          worldStateRef.current = merged;
          if (shouldCommitWorldState(prev, merged)) {
            setWorldState(merged);
          }
          syncIncomingPose(hab.pose, hab.facing, hab.state, hab.edgeSide, merged.userDragging);
        })
      );
    }

    if (bridge.onOutfitChange) {
      unsubs.push(
        bridge.onOutfitChange((payload: OutfitChangePayload) => {
          const norm = normalizeOutfitId(payload.outfitId);
          markActiveInteraction();
          setWardrobeState(patchWardrobeState({ activeOutfitId: norm }));
          setConfig((prev) => ({ ...prev, activeOutfitId: norm }));
          if (!payload.autonomous) {
            const isBarefoot = norm === 'starlight_barefoot' || norm === 'cozy_knit_barefoot';
            const curWs = worldStateRef.current;
            const curPose = habitatPoseRef.current !== 'standing' ? habitatPoseRef.current : (curWs.pose ?? 'standing');
            const keepMatchedPose =
              (isBarefoot && (curPose === 'sit_edge' || curPose === 'loli_sit' || curPose === 'loli_sit_barefoot')) ||
              (norm === 'starlight_hoodie' && curPose === 'sit_edge') ||
              (norm === 'astral_pajamas' && curPose === 'sleep_curl') ||
              (norm === 'celestial_maid' && curPose === 'tea_snack');
            if (curPose === 'loli_sit' && isBarefoot) {
              localPoseHoldUntilRef.current = null;
              habitatPoseRef.current = 'loli_sit_barefoot';
              setHabitatPose('loli_sit_barefoot');
              const nextWs: WorldStateSnapshot = {
                ...curWs,
                activeOutfitId: norm,
                pose: 'loli_sit_barefoot',
                poseAnchorYRatio: 0.88,
              };
              worldStateRef.current = nextWs;
              setWorldState(nextWs);
            } else if (!keepMatchedPose && (curPose !== 'standing' || curWs.state === 'strolling' || curWs.state === 'flying')) {
              localPoseHoldUntilRef.current = null;
              habitatPoseRef.current = 'standing';
              setHabitatPose('standing');
              const nextWs: WorldStateSnapshot = {
                ...curWs,
                activeOutfitId: norm,
                state: 'grounded',
                pose: 'standing',
                poseAnchorYRatio: 0.9,
                edgeSide: null,
                flightVelX: 0,
                flightVelY: 0,
              };
              worldStateRef.current = nextWs;
              setWorldState(nextWs);
            }
          }
          const nowBurst = performance.now();
          if (nowBurst - lastOutfitBurstAtRef.current > 450) {
            lastOutfitBurstAtRef.current = nowBurst;
            outfitPulseUntilRef.current = nowBurst + 1050;
            emitBodyTransformVeil(1.25);
          }
        })
      );
    }

    if (bridge.onWorldEvent) {
      unsubs.push(
        bridge.onWorldEvent((ev: WorldEventPayload) => {
          if (ev.worldState) {
            worldStateRef.current = ev.worldState;
            setWorldState(ev.worldState);
            syncIncomingPose(
              ev.worldState.pose,
              ev.worldState.facingDir ?? (ev.worldState.facing < 0 ? 'left' : 'right'),
              ev.worldState.state,
              ev.worldState.edgeSide,
              ev.worldState.userDragging
            );
          }
          markActiveInteraction();
          if (ev.type === 'soft_landing') {
            const impact = Math.max(0.75, Math.min(1.4, (ev.impactSpeed ?? 850) / 850));
            lifeRef.current?.triggerLandingSquash(impact);
            emitZoneVfx('sparkle', 'body', 1.15);
          } else if (ev.type === 'floor_collapsed') {
            lifeRef.current?.applyImpulse(0.55, 0.95);
            emitZoneVfx('exclamation', 'head', 1.15);
          } else if (ev.type === 'perch_arrived') {
            triggerPoseReaction('cheer_hop', 2.2);
            emitZoneVfx('sparkle', 'head', 1.0);
          } else if (ev.type === 'bottom_loli_sit') {
            emitZoneVfx('sparkle', 'head', 0.95);
          } else if (ev.type === 'drag_snapped_window' || ev.type === 'window_hopped') {
            triggerPoseReaction('cheer_hop', 2.4);
            emitZoneVfx('sparkle', 'head', 1.2);
          } else if (ev.type === 'window_coaster') {
            triggerPoseReaction('dizzy_swirl', 2.6);
            emitZoneVfx('stars', 'head', 1.1);
          } else if (ev.type === 'close_btn_tease') {
            triggerPoseReaction('tail_startle', 2.2);
            emitZoneVfx('exclamation', 'head', 1.1);
          } else if (ev.type === 'window_minimized') {
            triggerPoseReaction('magic_spark', 2.4);
            emitZoneVfx('sparkle', 'body', 1.05);
          } else if (ev.type === 'ceiling_swing_started') {
            emitZoneVfx('sparkle', 'head', 1.2);
          } else if (ev.type === 'sneak_nap_caught') {
            triggerPoseReaction('tail_startle', 2.4);
            emitZoneVfx('exclamation', 'head', 1.2);
          } else if (ev.type === 'taskbar_daydream') {
            emitZoneVfx('stars', 'head', 0.95);
          } else if (ev.type === 'goofy_tease_moment') {
            triggerPoseReaction('cheer_hop', 2.2);
            emitZoneVfx('stars', 'head', 1.1);
          } else if (ev.type === 'music_started') {
            emitZoneVfx('music', 'head', 1.1);
          } else if (
            ev.type === 'focus_completed' ||
            ev.type === 'affection_level_up' ||
            ev.type === 'reminder_due'
          ) {
            const metrics = getViewportMetrics();
            const m = manifestRef.current;
            if (metrics && m && configRef.current.showVfxParticles) {
              const pt = rigToLocalPoint(m.headPivot[0], m.headPivot[1] - 30, metrics);
              particlesRef.current?.emitCelebration(pt.x, pt.y, ev.type === 'reminder_due' ? 1.1 : 1.3);
            }
          } else if (ev.type === 'summoned_to_cursor') {
            emitZoneVfx('sparkle', 'head', 1.15);
          } else if (ev.type === 'focus_started') {
            emitZoneVfx('magic', 'head', 1.05);
          } else if (ev.type === 'clipboard_offer' && ev.offer) {
            const offer = ev.offer;
            const promptByKind: Record<ClipboardOffer['kind'], string> = {
              error: '咦～我注意到你刚复制了一段报错堆栈，要我帮你排查一下原因吗？✨',
              code: '瞄到你刚复制了一段代码片段，需要我帮你看看逻辑或整理吗？',
              url: '你刚复制了一个网页链接，需要我陪你讨论或收藏进记忆吗？',
              note: '注意到你刚复制了一段笔记内容，要我帮你提炼重点吗？',
            };
            const speech = promptByKind[offer.kind] ?? promptByKind.note;
            if (!expressionLockedRef.current) {
              lifeRef.current?.setExpression('curious', 14);
              setActiveExpression('curious');
            }
            lifeRef.current?.triggerBehavior('curious_gaze', 5.0);
            emitZoneVfx('stars', 'head', 0.95);
            setBubble({
              id: `clip_offer_${offer.id}`,
              fullText: speech,
              expression: 'curious',
              thinking: false,
              clipboardOffer: offer,
            });
            setTypedLength(0);
          }
        })
      );
    }

    return () => {
      alive = false;
      unsubs.forEach((u) => u());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bridge, isElectron, mode]);

  // Load Gemini娘 39-part WebGL2 Live2D Rig & Run 60FPS Render Loop
  useEffect(() => {
    const glCanvas = glCanvasRef.current;
    const backOverlayCanvas = backOverlayCanvasRef.current;
    const poseCanvas = poseCanvasRef.current;
    const frontOverlayCanvas = frontOverlayCanvasRef.current;
    const fxCanvas = fxCanvasRef.current;
    if (!glCanvas || !fxCanvas) return;
    const accCache = getAccessoryImageCache();

    const ac = new AbortController();
    let rafId = 0;

    let renderer: Live2DWebGLRenderer;
    try {
      renderer = new Live2DWebGLRenderer(glCanvas);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'WebGL2 初始化失败');
      return;
    }

    let poseRenderer: PoseMeshRenderer | null = null;
    if (poseCanvas) {
      try {
        poseRenderer = new PoseMeshRenderer(poseCanvas);
      } catch {
        poseRenderer = null;
      }
    }

    const physics = new Live2DPhysicsEngine();
    const life = new GeminiLifeEngine();
    const particles = new StarParticleEngine(fxCanvas);

    rendererRef.current = renderer;
    poseRendererRef.current = poseRenderer;
    physicsRef.current = physics;
    lifeRef.current = life;
    particlesRef.current = particles;

    const targetPack = findCharacterPack('ai-gemini') ?? CHARACTER_PACKS[0];
    setPack(targetPack);
    life.setCharacterPack(targetPack);

    // Cache canvas bounding rect via ResizeObserver so the 60FPS render loop triggers ZERO DOM layout reflows
    const updateCachedRect = () => {
      const r = glCanvas.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        cachedCanvasRectRef.current = r;
        const roundedW = Math.round(r.width);
        if (roundedW !== stageWidthRef.current) {
          stageWidthRef.current = roundedW;
          setStageWidth(roundedW);
        }
      }
    };
    updateCachedRect();
    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(updateCachedRect);
      resizeObserver.observe(glCanvas);
    }
    window.addEventListener('resize', updateCachedRect, { passive: true });

    if (poseRenderer) {
      void poseRenderer
        .loadFromUrl('./characters/ai-gemini/poses/poses.json', ac.signal)
        .then(() => {
          if (ac.signal.aborted) return;
          posesReadyRef.current = true;
          setPosesReady(true);
        })
        .catch(() => {
          // Gracefully keep 47-part standing rig if pose manifest fails to load
        });
      void poseRenderer
        .loadOutfitsFromUrl('./characters/ai-gemini/outfits/outfits.json', ac.signal)
        .then(() => {
          if (ac.signal.aborted) return;
          outfitsReadyRef.current = true;
          setOutfitsReady(true);
        })
        .catch(() => {
          // Gracefully keep 47-part standing rig if real outfits manifest fails to load
        });
    }

    void (async () => {
      try {
        const res = await fetch(targetPack.rigUrl, { signal: ac.signal });
        if (!res.ok) throw new Error(`加载 rig.json 失败 (HTTP ${res.status})`);
        const raw = await res.json();
        if (ac.signal.aborted) return;

        const parsed = parseRigManifest(raw, targetPack.id);
        await renderer.loadRig(parsed, targetPack.render, ac.signal);
        if (ac.signal.aborted) return;

        manifestRef.current = parsed;
        setManifest(parsed);
        const visMap: Record<string, boolean> = {};
        for (const p of parsed.parts) visMap[p.id] = p.visible;
        setPartVisibility(visMap);
        setRigReady(true);

        // Welcome sparkle burst on mount
        const metrics = getViewportMetrics();
        if (metrics) {
          const pin = rigToLocalPoint(HIT_ZONE_META.star_pin.anchor.x, HIT_ZONE_META.star_pin.anchor.y, metrics);
          particles.emit('sparkle', pin.x, pin.y, 1.0);
        }
      } catch (err) {
        if (!ac.signal.aborted) {
          setLoadError(err instanceof Error ? err.message : String(err));
        }
      }
    })();

    const CANVAS_SWAP_DURATION_MS = 340;
    let prevTime = performance.now();
    let lastRenderTime = prevTime;
    let lastEcoEligible = false;
    let lastSyncedAction: ActionId | null = null;
    let lastDrawnTarget: OutfitAdaptedRenderTarget | null = null;
    let activeCanvasLayer: 'standing' | 'pose' = 'standing';
    let swapState: {
      direction: 'to_pose' | 'to_standing';
      startedAtMs: number;
      primed: boolean;
    } | null = null;
    let debugOverlayHadContent = false;
    let overlayHadContent = false;
    let lastOverlayW = 0;
    let lastOverlayH = 0;
    let lastOverlayDpr = 0;
    let lastFxW = 0;
    let lastFxH = 0;
    let lastFxDpr = 0;

    // Initialize deterministic zIndex/opacity directly on canvases (zero CSS compositor race!)
    // Standing active: glCanvas(3); Pose active: backOverlay(2) < poseCanvas(3) < frontOverlay(4)
    glCanvas.style.zIndex = '3';
    glCanvas.style.opacity = '1';
    if (backOverlayCanvas) {
      backOverlayCanvas.style.zIndex = '1';
      backOverlayCanvas.style.opacity = '0';
    }
    if (poseCanvas) {
      poseCanvas.style.zIndex = '1';
      poseCanvas.style.opacity = '0';
    }
    if (frontOverlayCanvas) {
      frontOverlayCanvas.style.zIndex = '1';
      frontOverlayCanvas.style.opacity = '0';
    }

    const clearPoseOverlayCanvases = (): void => {
      if (!overlayHadContent) return;
      for (const c of [backOverlayCanvas, frontOverlayCanvas]) {
        const ctx = c?.getContext('2d');
        if (c && ctx) {
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.clearRect(0, 0, c.width, c.height);
        }
      }
      overlayHadContent = false;
    };

    const drawDebugOverlays = (
      m: RigManifest,
      metrics: RigViewportMetrics,
      meshActive: boolean,
      activeTarget: OutfitAdaptedRenderTarget | null
    ): void => {
      const flags = debugFlagsRef.current;
      if (!flags.showBounds && !flags.showPivots && !flags.showDebugZones) {
        if (!debugOverlayHadContent) return;
        const dbg = debugCanvasRef.current;
        const ctx = dbg?.getContext('2d');
        if (dbg && ctx) {
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.clearRect(0, 0, dbg.width, dbg.height);
        }
        debugOverlayHadContent = false;
        return;
      }
      const dbg = debugCanvasRef.current;
      if (!dbg) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.floor(metrics.rect.width));
      const h = Math.max(1, Math.floor(metrics.rect.height));
      if (dbg.width !== Math.floor(w * dpr) || dbg.height !== Math.floor(h * dpr)) {
        dbg.width = Math.floor(w * dpr);
        dbg.height = Math.floor(h * dpr);
      }
      const ctx = dbg.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      debugOverlayHadContent = true;

      if (flags.showBounds || flags.showPivots) {
        for (const p of m.parts) {
          if (!p.visible) continue;
          if (flags.showBounds) {
            const tl = rigToLocalPoint(p.bounds.x, p.bounds.y, metrics);
            const br = rigToLocalPoint(p.bounds.x + p.bounds.w, p.bounds.y + p.bounds.h, metrics);
            ctx.strokeStyle = 'rgba(236, 72, 153, 0.45)';
            ctx.lineWidth = 1;
            ctx.strokeRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
          }
          if (flags.showPivots) {
            const pt = rigToLocalPoint(p.pivot[0], p.pivot[1], metrics);
            ctx.fillStyle = 'rgba(245, 158, 11, 0.9)';
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 2.8, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        if (flags.showPivots) {
          const hp = rigToLocalPoint(m.headPivot[0], m.headPivot[1], metrics);
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(hp.x, hp.y, 6, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // QA Visual Verification: Exact Projected 16-Zone Hit-Box Overlay (?debugZones=1 or Inspector toggle)
      if (flags.showDebugZones) {
        ctx.font = '600 9px "JetBrains Mono", monospace';
        ctx.textBaseline = 'top';
        if (meshActive && poseRenderer) {
          const projMetrics = poseRenderer.getActiveProjectionMetrics();
          const uvBoxes = getPoseHitZoneBoxes(
            projMetrics?.assetKey ?? activeTarget?.id,
            projMetrics?.faceAnchor ?? null
          );
          for (const box of uvBoxes) {
            const { u, v, w: bw, h: bh } = box.rect;
            const c0 = poseRenderer.imageUVToClientPoint(u, v);
            const c1 = poseRenderer.imageUVToClientPoint(u + bw, v);
            const c2 = poseRenderer.imageUVToClientPoint(u + bw, v + bh);
            const c3 = poseRenderer.imageUVToClientPoint(u, v + bh);
            if (!c0 || !c1 || !c2 || !c3) continue;
            const pts = [c0, c1, c2, c3].map((p) => ({
              x: p.x - metrics.rect.left,
              y: p.y - metrics.rect.top,
            }));
            const color = HIT_ZONE_META[box.zone]?.debugColor ?? '#38bdf8';
            ctx.beginPath();
            ctx.moveTo(pts[0].x, pts[0].y);
            ctx.lineTo(pts[1].x, pts[1].y);
            ctx.lineTo(pts[2].x, pts[2].y);
            ctx.lineTo(pts[3].x, pts[3].y);
            ctx.closePath();
            ctx.fillStyle = `${color}22`;
            ctx.fill();
            ctx.strokeStyle = color;
            ctx.lineWidth = 1.25;
            ctx.stroke();
            const minX = Math.min(pts[0].x, pts[1].x, pts[2].x, pts[3].x);
            const minY = Math.min(pts[0].y, pts[1].y, pts[2].y, pts[3].y);
            ctx.fillStyle = 'rgba(10, 14, 28, 0.78)';
            const label = box.zone;
            const tw = ctx.measureText(label).width + 4;
            ctx.fillRect(minX, minY, tw, 11);
            ctx.fillStyle = color;
            ctx.fillText(label, minX + 2, minY + 1);
          }
        } else {
          const rigBoxes = getRigHitZoneDebugBoxes();
          const projRig = (rx: number, ry: number) => {
            const cp = renderer.rigCoordsToClientPoint(rx, ry);
            if (cp) {
              return { x: cp.x - metrics.rect.left, y: cp.y - metrics.rect.top };
            }
            return rigToLocalPoint(rx, ry, metrics);
          };
          for (const box of rigBoxes) {
            const { x, y, w: bw, h: bh } = box.rect;
            const tl = projRig(x, y);
            const br = projRig(x + bw, y + bh);
            const color = HIT_ZONE_META[box.zone]?.debugColor ?? '#38bdf8';
            ctx.fillStyle = `${color}22`;
            ctx.fillRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
            ctx.strokeStyle = color;
            ctx.lineWidth = 1.25;
            ctx.strokeRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
            ctx.fillStyle = 'rgba(10, 14, 28, 0.78)';
            const label = box.zone;
            const tw = ctx.measureText(label).width + 4;
            ctx.fillRect(tl.x, tl.y, tw, 11);
            ctx.fillStyle = color;
            ctx.fillText(label, tl.x + 2, tl.y + 1);
          }
        }
      }
    };

    const tick = (now: number) => {
      const cfg = configRef.current;
      const ws = worldStateRef.current;

      // Flush at most 1 coalesced pointer passthrough hit-test per animation frame (<0.005ms CPU lookup!)
      const pendingPt = pendingPassthroughRef.current;
      const hadPendingPt = pendingPt.dirty;
      if (hadPendingPt) {
        pendingPt.dirty = false;
        evaluatePassthroughRef.current(pendingPt.x, pendingPt.y, pendingPt.ctrlDown);
      }

      // Wave 8 Locked 60 FPS Policy: NEVER drop to choppy 24 FPS!
      // Run smooth 60 FPS whenever visible & active/moving/floating/hovering/chatting/transitioning
      // or within 45s of interaction; gently step down to 30 FPS (>=33ms) ONLY after >45s untouched grounded stillness.
      const isActivelyAnimating =
        hadPendingPt ||
        inspectorOpenRef.current ||
        dragStateRef.current.dragging ||
        dragFileOverRef.current ||
        bubbleVisibleRef.current ||
        dockVisibleRef.current ||
        Boolean(poseReactionRef.current) ||
        !lastEcoEligible ||
        particles.hasActiveBurst() ||
        Boolean(poseRenderer?.isTransitioning()) ||
        swapState !== null ||
        ws.state === 'flying' ||
        ws.state === 'floating' ||
        ws.state === 'strolling' ||
        ws.state === 'falling' ||
        ws.state === 'music_vibing' ||
        ws.state === 'cursor_chasing' ||
        ws.isMusicVibing;

      const deepIdleEco =
        Boolean(cfg.ecoMode) &&
        !isActivelyAnimating &&
        now - lastActiveInteractionMsRef.current > 45000;

      if (deepIdleEco && now - lastRenderTime < 33) {
        rafId = window.requestAnimationFrame(tick);
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
      prevTime = now;
      lastRenderTime = now;

      const frame = life.update(dt, {
        gazeFollowEnabled: cfg.gazeFollowGlobalCursor,
        privacyBlindfold: Boolean(cfg.privacyBlindfold || ws.autoPrivacyActive),
        vitals: vitalsRef.current,
        screenContext: screenCtxRef.current,
        worldState: ws,
        cursorPlayEnabled: cfg.worldCursorPlayEnabled,
      });

      if (frame.cursorCaughtTriggered && now - lastCursorCaughtSendRef.current > 11000) {
        lastCursorCaughtSendRef.current = now;
        markActiveInteraction();
        emitZoneVfx('sparkle', 'head', 1.25);
        emitZoneVfx('hearts', 'head', 1.0);
        void bridge.commandWorld?.('cursor_caught')?.catch(() => {});
      }

      lastEcoEligible = frame.isIdleEcoEligible && !dragFileOverRef.current;
      if (frame.activeAction !== lastSyncedAction) {
        lastSyncedAction = frame.activeAction;
        setActiveAction(frame.activeAction);
      }

      // Browser preview smooth habitat stage pan (Electron pet window moves physically on desktop!)
      let previewPanX = 0;
      let previewPanY = 0;
      if (mode === 'preview') {
        let targetPX = 0;
        let targetPY = 0;
        if (ws.state === 'strolling') {
          targetPX = Math.max(-0.24, Math.min(0.24, ws.x));
        } else if (ws.state === 'flying' || ws.state === 'floating') {
          targetPX = Math.max(-0.26, Math.min(0.26, ws.x));
          targetPY = Math.max(-0.08, Math.min(0.22, ws.y));
        } else if (ws.state === 'edge_peeking') {
          targetPX = ws.edgeSide === 'left' ? -0.24 : 0.24;
        } else if (ws.state === 'falling') {
          targetPY = Math.max(0, Math.min(0.28, ws.y));
        } else if (ws.state === 'perching' || ws.state === 'watching_top') {
          targetPX = 0.03;
          targetPY = 0.04;
        }
        const blend = 1 - Math.exp(-dt * 7.5);
        previewWorldPanRef.current.x += (targetPX - previewWorldPanRef.current.x) * blend;
        previewWorldPanRef.current.y += (targetPY - previewWorldPanRef.current.y) * blend;
        previewPanX = previewWorldPanRef.current.x;
        previewPanY = previewWorldPanRef.current.y;
      }

      // Gently track vertical stage bob on the anime manga bubble (zero React re-renders, zero jitter!)
      if (bubbleBobRef.current) {
        const bobPx = Math.max(-5, Math.min(4, Math.round(frame.stageOffsetY * 68 * 2) / 2));
        bubbleBobRef.current.style.transform = `translate3d(0, ${bobPx}px, 0)`;
      }

      const vw = viewRef.current;
      const scaleMult = mode === 'preview' ? vw.zoom * (cfg.petScale || 1) : vw.zoom;
      const effectiveZoom = scaleMult + frame.stageZoomDelta;
      const effectivePanX = vw.panX + frame.stageOffsetX + previewPanX;
      // Note: WebGL clip-space +panY moves UP; LifeFrame stageOffsetY negative = jump UP!
      const effectivePanY = vw.panY - frame.stageOffsetY + previewPanY;
      liveStageRef.current = {
        offsetX: frame.stageOffsetX + previewPanX,
        offsetY: frame.stageOffsetY - previewPanY,
        zoomDelta: frame.stageZoomDelta,
      };

      // Smoothly decay drag velocity so grab_dangle pendulum settles cleanly when mouse holds still
      if (!dragStateRef.current.dragging) {
        dragVelXRef.current = 0;
      } else {
        dragVelXRef.current *= Math.exp(-dt * 8.5);
      }

      // Bulletproof Synchronous rAF Dual-Canvas Crossfade (ZERO CSS-vs-JS compositor race, ZERO blank frame, ZERO alpha dip!)
      // Outgoing canvas stays strictly opacity='1' at zIndex='1' while incoming renders its WebGL2 frame FIRST
      // and smoothly ramps opacity 0 -> 1 at zIndex='2'; outgoing hides ONLY on the frame incoming reaches '1'.
      const desiredTarget = meshTargetRef.current;
      const meshReadyNow = Boolean(
        desiredTarget &&
          poseRenderer &&
          poseCanvas &&
          (desiredTarget.kind === 'pose'
            ? posesReadyRef.current && poseRenderer.hasPose(desiredTarget.id)
            : outfitsReadyRef.current && poseRenderer.hasOutfit(desiredTarget.id))
      );

      if (meshReadyNow) {
        if (swapState?.direction === 'to_standing') {
          // Pose base is still solid opacity='1' underneath; cleanly snap back to solid pose
          swapState = null;
          activeCanvasLayer = 'pose';
        } else if (activeCanvasLayer === 'standing' && swapState?.direction !== 'to_pose') {
          if (poseRenderer && desiredTarget) {
            poseRenderer.preparePrewarm(desiredTarget.kind, desiredTarget.id);
          }
          swapState = { direction: 'to_pose', startedAtMs: now, primed: false };
        }
      } else {
        if (swapState?.direction === 'to_pose') {
          // Standing base is still solid opacity='1' underneath; cleanly snap back to solid standing
          swapState = null;
          activeCanvasLayer = 'standing';
        } else if (activeCanvasLayer === 'pose' && swapState?.direction !== 'to_standing') {
          swapState = { direction: 'to_standing', startedAtMs: now, primed: false };
        }
      }

      const shouldDrawStanding = activeCanvasLayer === 'standing' || swapState !== null;
      if (shouldDrawStanding) {
        const simParams = physics.update(
          dt,
          frame.params,
          DEFAULT_PHYSICS_CONFIG,
          frame.allowAutoBlink,
          frame.externalForce
        );
        // Preserve deep stretch inhale/exhale breath curve during cat_stretch
        if (frame.activeAction === 'cat_stretch' || frame.activeBehavior === 'stretching') {
          simParams.ParamBreath = frame.params.ParamBreath;
        }
        renderer.render(simParams, {
          showMeshWireframe: debugFlagsRef.current.showWireframe,
          showPivots: debugFlagsRef.current.showPivots,
          showBounds: debugFlagsRef.current.showBounds,
          backgroundStyle: 'transparent',
          zoom: effectiveZoom,
          panX: effectivePanX,
          panY: effectivePanY,
        });
      }

      if (poseRenderer) {
        const renderTarget = meshReadyNow
          ? desiredTarget
          : swapState !== null
            ? lastDrawnTarget
            : null;
        if (renderTarget) {
          const nowSec = now / 1000;
          let activeReaction: PoseReactionState | undefined;
          if (poseReactionRef.current) {
            if (nowSec - poseReactionRef.current.startedAtSec < poseReactionRef.current.durationSec) {
              activeReaction = poseReactionRef.current;
            } else {
              poseReactionRef.current = null;
            }
          }
          const moodNorm = Math.max(0, Math.min(1, ((vitalsRef.current?.mood ?? 80) - 40) / 60));
          const talkEnergy = frame.isSpeaking
            ? Math.min(1, Math.max(0.28, frame.params.ParamMouthOpenY * 1.15))
            : 0;

          if (renderTarget.kind === 'pose' && poseRenderer.hasPose(renderTarget.id)) {
            lastDrawnTarget = renderTarget;
            const poseZoom = mode === 'preview' ? scaleMult : vw.zoom;
            const isFlightPreview =
              mode === 'preview' &&
              (renderTarget.id === 'float_hover' ||
                renderTarget.id.startsWith('fly_dash') ||
                ws.state === 'flying' ||
                ws.state === 'floating');
            const isWalkPreview =
              mode === 'preview' && (renderTarget.id === 'walk_skip' || ws.state === 'strolling');
            const posePanX = isFlightPreview || isWalkPreview ? vw.panX + previewPanX : vw.panX;
            const posePanY =
              mode === 'preview' && (ws.state === 'falling' || isFlightPreview)
                ? previewPanY
                : mode === 'preview'
                  ? vw.panY
                  : 0;
            const matchedPoseAnchorY =
              mode === 'pet' &&
              ws.pose &&
              (() => {
                const resolved = resolveOutfitAdaptedPose(
                  effectiveOutfitIdRef.current,
                  ws.pose,
                  ws.facingDir ?? ws.facing,
                  ws.edgeSide,
                  activeFootwearRef.current
                );
                return resolved?.kind === 'pose' && resolved.id === renderTarget.id;
              })()
                ? ws.poseAnchorYRatio
                : undefined;
            const shouldFlipX =
              renderTarget.id.startsWith('fly_dash') || renderTarget.id === 'walk_skip'
                ? ws.facingDir === 'left' || ws.facing < 0 || (ws.flightVelX ?? 0) < -18
                : false;
            lastFlipXRef.current = shouldFlipX;
            poseRenderer.render({
              poseId: renderTarget.id,
              timeSec: nowSec,
              gazeX: frame.params.ParamEyeBallX,
              gazeY: frame.params.ParamEyeBallY,
              talkEnergy,
              moodEnergy: moodNorm,
              dragVelX: dragVelXRef.current,
              flightVelX: ws.flightVelX ?? 0,
              flightVelY: ws.flightVelY ?? 0,
              walkPhase: ws.walkPhase ?? 0,
              flipX: shouldFlipX,
              transitionDurationMs: 420,
              zoom: poseZoom,
              panX: posePanX,
              panY: posePanY,
              anchorYOverride: matchedPoseAnchorY,
              reaction: activeReaction,
            });
          } else if (renderTarget.kind === 'outfit' && poseRenderer.hasOutfit(renderTarget.id)) {
            const behavior = renderTarget.outfitBehavior ?? 'standing';
            const shouldFlipX =
              behavior === 'fly' || behavior === 'walk'
                ? ws.facingDir === 'left' || ws.facing < 0 || (ws.flightVelX ?? 0) < -18
                : false;
            lastFlipXRef.current = shouldFlipX;
            lastDrawnTarget = renderTarget;
            const outfitZoom = mode === 'preview' ? scaleMult : vw.zoom;
            const isOutfitFlight = mode === 'preview' && (behavior === 'fly' || behavior === 'float');
            const isOutfitWalk = mode === 'preview' && behavior === 'walk';
            const isOutfitPeek =
              behavior === 'peek_left' || behavior === 'peek_right' || behavior === 'peek_top';
            const outfitPanX = isOutfitPeek
              ? vw.panX
              : mode === 'preview'
                ? vw.panX + (isOutfitFlight || isOutfitWalk ? previewPanX : frame.stageOffsetX + previewPanX)
                : vw.panX + frame.stageOffsetX;
            const outfitPanY = isOutfitPeek
              ? mode === 'preview'
                ? vw.panY
                : 0
              : mode === 'preview'
                ? vw.panY - frame.stageOffsetY + previewPanY
                : -frame.stageOffsetY;
            const pulseRem = Math.max(0, outfitPulseUntilRef.current - now);
            const pulseStrength = Math.min(1, pulseRem / 900);
            const timedOutfitAction =
              outfitActionRef.current && now < outfitActionRef.current.until
                ? outfitActionRef.current.id
                : null;
            const activeOutfitActionId = frame.activeAction ?? activeActionRef.current ?? timedOutfitAction;
            const actionPulse = Math.max(
              pulseStrength,
              ws.state === 'music_vibing' || ws.isMusicVibing ? 0.55 : 0,
              activeOutfitActionId !== null ? 0.65 : 0
            );
            const bodySwayX = Math.max(
              -1,
              Math.min(
                1,
                frame.params.ParamBodyAngleZ / 8 +
                  (ws.state === 'strolling' ? Math.sin(ws.walkPhase || now / 220) * 0.45 : 0)
              )
            );
            poseRenderer.renderOutfit({
              outfitId: renderTarget.id,
              outfitBehavior: behavior,
              activeActionId: activeOutfitActionId,
              timeSec: nowSec,
              gazeX: frame.params.ParamEyeBallX,
              gazeY: frame.params.ParamEyeBallY,
              talkEnergy,
              moodEnergy: moodNorm,
              actionPulse,
              bodySwayX,
              dragVelX: dragVelXRef.current,
              flightVelX: ws.flightVelX ?? 0,
              flightVelY: ws.flightVelY ?? 0,
              walkPhase: ws.walkPhase ?? 0,
              flipX: shouldFlipX,
              transitionDurationMs: 420,
              zoom: outfitZoom,
              panX: outfitPanX,
              panY: outfitPanY,
              reaction: activeOutfitActionId ? null : activeReaction,
            });
          }

          // Synchronized 60FPS Live Accessory & 15-Expression Overlay on ALL 8 Outfits & 21 Poses!
          const ovRect = cachedCanvasRectRef.current ?? glCanvas.getBoundingClientRect();
          const proj = poseRenderer.getActiveProjectionMetrics();
          if (proj && ovRect.width > 0 && ovRect.height > 0 && (backOverlayCanvas || frontOverlayCanvas)) {
            const ovDpr = Math.min(window.devicePixelRatio || 1, 2);
            const ovW = Math.max(1, Math.floor(ovRect.width));
            const ovH = Math.max(1, Math.floor(ovRect.height));
            if (ovW !== lastOverlayW || ovH !== lastOverlayH || ovDpr !== lastOverlayDpr) {
              lastOverlayW = ovW;
              lastOverlayH = ovH;
              lastOverlayDpr = ovDpr;
              for (const c of [backOverlayCanvas, frontOverlayCanvas]) {
                if (c) {
                  c.width = Math.floor(ovW * ovDpr);
                  c.height = Math.floor(ovH * ovDpr);
                }
              }
            }
            const bCtx = backOverlayCanvas?.getContext('2d') ?? null;
            const fCtx = frontOverlayCanvas?.getContext('2d') ?? null;
            if (bCtx) {
              bCtx.setTransform(ovDpr, 0, 0, ovDpr, 0, 0);
              bCtx.clearRect(0, 0, ovW, ovH);
            }
            if (fCtx) {
              fCtx.setTransform(ovDpr, 0, 0, ovDpr, 0, 0);
              fCtx.clearRect(0, 0, ovW, ovH);
            }
            const curActionNow = frame.activeAction ?? activeActionRef.current;
            const isMusicNow = ws.state === 'music_vibing' || ws.isMusicVibing;
            const baseAcc = wardrobeAccessoriesRef.current;
            const resolvedAccs: Record<string, boolean> = {
              ...baseAcc,
              acc_wand: Boolean(baseAcc.acc_wand || curActionNow === 'magic_cast'),
              acc_headphones: Boolean(baseAcc.acc_headphones || isMusicNow),
              acc_glasses: Boolean(
                baseAcc.acc_glasses || (wardrobeAutoByContextRef.current && ws.focusTimer?.active)
              ),
            };
            const liveExpr: ExpressionId = expressionLockedRef.current
              ? activeExpressionRef.current
              : frame.activeExpression || activeExpressionRef.current || 'default';
            overlayHadContent = drawPoseAccessoriesAndExpression(
              bCtx,
              fCtx,
              ovW,
              ovH,
              ovRect,
              poseRenderer,
              proj,
              resolvedAccs,
              liveExpr,
              nowSec,
              accCache,
              curActionNow
            );
          } else {
            clearPoseOverlayCanvases();
          }
        } else {
          clearPoseOverlayCanvases();
        }
      }

      // Synchronously update canvas zIndex & opacity RIGHT AFTER all WebGL2 & Overlay draws complete!
      if (swapState && poseCanvas) {
        if (!swapState.primed) {
          swapState.primed = true;
          swapState.startedAtMs = now;
          if (swapState.direction === 'to_pose') {
            glCanvas.style.zIndex = '1';
            glCanvas.style.opacity = '1';
            if (backOverlayCanvas) {
              backOverlayCanvas.style.zIndex = '2';
              backOverlayCanvas.style.opacity = '0.01';
            }
            poseCanvas.style.zIndex = '3';
            poseCanvas.style.opacity = '0.01';
            if (frontOverlayCanvas) {
              frontOverlayCanvas.style.zIndex = '4';
              frontOverlayCanvas.style.opacity = '0.01';
            }
          } else {
            if (backOverlayCanvas) {
              backOverlayCanvas.style.zIndex = '1';
              backOverlayCanvas.style.opacity = '1';
            }
            poseCanvas.style.zIndex = '2';
            poseCanvas.style.opacity = '1';
            if (frontOverlayCanvas) {
              frontOverlayCanvas.style.zIndex = '2';
              frontOverlayCanvas.style.opacity = '1';
            }
            glCanvas.style.zIndex = '3';
            glCanvas.style.opacity = '0.01';
          }
        } else {
          const rawT = Math.min(1, Math.max(0, (now - swapState.startedAtMs) / CANVAS_SWAP_DURATION_MS));
          const eased = rawT * rawT * (3 - 2 * rawT);
          if (swapState.direction === 'to_pose') {
            if (rawT < 1) {
              const opStr = eased.toFixed(4);
              glCanvas.style.zIndex = '1';
              glCanvas.style.opacity = '1';
              if (backOverlayCanvas) {
                backOverlayCanvas.style.zIndex = '2';
                backOverlayCanvas.style.opacity = opStr;
              }
              poseCanvas.style.zIndex = '3';
              poseCanvas.style.opacity = opStr;
              if (frontOverlayCanvas) {
                frontOverlayCanvas.style.zIndex = '4';
                frontOverlayCanvas.style.opacity = opStr;
              }
            } else {
              if (backOverlayCanvas) {
                backOverlayCanvas.style.zIndex = '2';
                backOverlayCanvas.style.opacity = '1';
              }
              poseCanvas.style.zIndex = '3';
              poseCanvas.style.opacity = '1';
              if (frontOverlayCanvas) {
                frontOverlayCanvas.style.zIndex = '4';
                frontOverlayCanvas.style.opacity = '1';
              }
              glCanvas.style.zIndex = '1';
              glCanvas.style.opacity = '0';
              activeCanvasLayer = 'pose';
              swapState = null;
            }
          } else if (rawT < 1) {
            if (backOverlayCanvas) {
              backOverlayCanvas.style.zIndex = '1';
              backOverlayCanvas.style.opacity = '1';
            }
            poseCanvas.style.zIndex = '2';
            poseCanvas.style.opacity = '1';
            if (frontOverlayCanvas) {
              frontOverlayCanvas.style.zIndex = '2';
              frontOverlayCanvas.style.opacity = '1';
            }
            glCanvas.style.zIndex = '3';
            glCanvas.style.opacity = eased.toFixed(4);
          } else {
            glCanvas.style.zIndex = '3';
            glCanvas.style.opacity = '1';
            if (backOverlayCanvas) {
              backOverlayCanvas.style.zIndex = '1';
              backOverlayCanvas.style.opacity = '0';
            }
            poseCanvas.style.zIndex = '1';
            poseCanvas.style.opacity = '0';
            if (frontOverlayCanvas) {
              frontOverlayCanvas.style.zIndex = '1';
              frontOverlayCanvas.style.opacity = '0';
            }
            activeCanvasLayer = 'standing';
            swapState = null;
            clearPoseOverlayCanvases();
            if (poseRenderer && lastDrawnTarget !== null) {
              poseRenderer.resetForStandby();
              lastDrawnTarget = null;
            }
          }
        }
      } else if (activeCanvasLayer === 'pose' && poseCanvas) {
        if (backOverlayCanvas) {
          backOverlayCanvas.style.zIndex = '2';
          backOverlayCanvas.style.opacity = '1';
        }
        poseCanvas.style.zIndex = '3';
        poseCanvas.style.opacity = '1';
        if (frontOverlayCanvas) {
          frontOverlayCanvas.style.zIndex = '4';
          frontOverlayCanvas.style.opacity = '1';
        }
        glCanvas.style.zIndex = '1';
        glCanvas.style.opacity = '0';
      } else {
        glCanvas.style.zIndex = '3';
        glCanvas.style.opacity = '1';
        if (backOverlayCanvas) {
          backOverlayCanvas.style.zIndex = '1';
          backOverlayCanvas.style.opacity = '0';
        }
        if (poseCanvas) {
          poseCanvas.style.zIndex = '1';
          poseCanvas.style.opacity = '0';
        }
        if (frontOverlayCanvas) {
          frontOverlayCanvas.style.zIndex = '1';
          frontOverlayCanvas.style.opacity = '0';
        }
        clearPoseOverlayCanvases();
        if (poseRenderer && lastDrawnTarget !== null) {
          poseRenderer.resetForStandby();
          lastDrawnTarget = null;
        }
      }

      const rect = cachedCanvasRectRef.current ?? glCanvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0 && cachedCanvasRectRef.current !== rect) {
        cachedCanvasRectRef.current = rect;
      }

      // Draw live tactile footwear tension arc + animated shoe/sock pop-off micro-VFX on frontOverlayCanvas
      // (works identically across ALL 8 outfits including starlight_idol's 47-part standing Live2D rig!)
      if (
        frontOverlayCanvas &&
        rect.width > 0 &&
        rect.height > 0 &&
        (footwearTensionRef.current !== null || footwearPopVfxRef.current.length > 0)
      ) {
        const ovDpr = Math.min(window.devicePixelRatio || 1, 2);
        const ovW = Math.max(1, Math.floor(rect.width));
        const ovH = Math.max(1, Math.floor(rect.height));
        if (ovW !== lastOverlayW || ovH !== lastOverlayH || ovDpr !== lastOverlayDpr) {
          lastOverlayW = ovW;
          lastOverlayH = ovH;
          lastOverlayDpr = ovDpr;
          for (const c of [backOverlayCanvas, frontOverlayCanvas]) {
            if (c) {
              c.width = Math.floor(ovW * ovDpr);
              c.height = Math.floor(ovH * ovDpr);
            }
          }
        }
        const fCtx = frontOverlayCanvas.getContext('2d');
        if (fCtx) {
          fCtx.setTransform(ovDpr, 0, 0, ovDpr, 0, 0);
          if (activeCanvasLayer !== 'pose' && !swapState) {
            fCtx.clearRect(0, 0, ovW, ovH);
          }
          const drewFootOverlay = drawTactileFootwearOverlay(
            fCtx,
            ovW,
            ovH,
            now / 1000,
            footwearTensionRef.current,
            footwearPopVfxRef.current
          );
          if (drewFootOverlay) {
            frontOverlayCanvas.style.zIndex = '5';
            frontOverlayCanvas.style.opacity = '1';
            overlayHadContent = true;
          }
        }
      }
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (rect.width !== lastFxW || rect.height !== lastFxH || dpr !== lastFxDpr) {
        lastFxW = rect.width;
        lastFxH = rect.height;
        lastFxDpr = dpr;
        particles.resize(rect.width, rect.height, dpr);
      }

      const m = manifestRef.current;
      if (m && rect.width > 0 && rect.height > 0) {
        const metrics: RigViewportMetrics = {
          canvasWidth: m.canvasWidth,
          canvasHeight: m.canvasHeight,
          rect,
          zoom: effectiveZoom,
          panX: effectivePanX,
          panY: effectivePanY,
        };
        let headPt = rigToLocalPoint(m.headPivot[0], m.headPivot[1] - 95, metrics);
        if (meshReadyNow && poseRenderer) {
          const projNow = poseRenderer.getActiveProjectionMetrics();
          const faNow = projNow?.faceAnchor;
          if (faNow) {
            const pHead = poseRenderer.imageUVToClientPoint(faNow.eyeCenterX, faNow.headTopY);
            if (pHead) {
              headPt = { x: pHead.x - rect.left, y: pHead.y - rect.top };
            }
          }
        }
        const dropCenterPt = rigToLocalPoint(m.headPivot[0], m.headPivot[1] + 85, metrics);
        const dizzyHeadPt = { x: headPt.x, y: Math.max(18, headPt.y - 26) };
        const handPt = rigToLocalPoint(870, 495, metrics);
        const shoulderL = rigToLocalPoint(430, 420, metrics);
        const shoulderR = rigToLocalPoint(720, 420, metrics);

        particles.setCircadianPhase(ws.circadianPhase);
        particles.setAmbientConfig(cfg.showVfxParticles, {
          headX: headPt.x,
          headY: headPt.y,
          shoulderSpan: Math.max(46, Math.abs(shoulderR.x - shoulderL.x) * 0.72),
        });
        particles.setSleeping(
          frame.activeBehavior === 'dozing_off' ||
            frame.activeAction === 'sleepy_nod' ||
            ws.state === 'sleeping_corner',
          headPt
        );
        particles.setMusicVibing(ws.state === 'music_vibing' || ws.isMusicVibing, headPt);
        const isFlightMesh =
          meshReadyNow &&
          ((desiredTarget?.kind === 'pose' &&
            (desiredTarget.id === 'float_hover' || desiredTarget.id === 'fly_dash')) ||
            (desiredTarget?.kind === 'outfit' &&
              (desiredTarget.outfitBehavior === 'fly' || desiredTarget.outfitBehavior === 'float')));
        particles.setFlightGlide(
          ws.state === 'flying' ||
            ws.state === 'floating' ||
            frame.activeAction === 'starlight_float' ||
            isFlightMesh,
          dropCenterPt,
          ws.flightVelX ?? 0
        );
        const locoMode =
          meshReadyNow &&
          ((desiredTarget?.kind === 'pose' && desiredTarget.id === 'fly_dash') ||
            (desiredTarget?.kind === 'outfit' && desiredTarget.outfitBehavior === 'fly'))
            ? 'fly_dash'
            : meshReadyNow &&
                ((desiredTarget?.kind === 'pose' && desiredTarget.id === 'walk_skip') ||
                  (desiredTarget?.kind === 'outfit' && desiredTarget.outfitBehavior === 'walk'))
              ? 'walk_skip'
              : 'none';
        particles.setLocomotionEffect(
          locoMode,
          locoMode === 'walk_skip' ? { x: rect.width * 0.5, y: rect.height * 0.87 } : dropCenterPt,
          ws.flightVelX ?? ws.facing * 80,
          ws.walkPhase ?? 0
        );
        particles.setFileDropHalo(dragFileOverRef.current, dropCenterPt);
        particles.setMagicCast(frame.magicCastStrength, handPt);
        particles.setDizzy(frame.dizzyStrength, dizzyHeadPt);

        if (frame.periodicVfx !== 'none' && cfg.showVfxParticles) {
          const emitPt =
            frame.periodicVfx === 'magic'
              ? handPt
              : frame.periodicVfx === 'dizzy'
                ? dizzyHeadPt
                : headPt;
          particles.emit(frame.periodicVfx, emitPt.x, emitPt.y, 1.05);
        }

        drawDebugOverlays(m, metrics, meshReadyNow, desiredTarget);
      }

      particles.updateAndDraw(dt);
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      ac.abort();
      window.cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      window.removeEventListener('resize', updateCachedRect);
      if (teaPoseResetTimerRef.current !== null) {
        window.clearTimeout(teaPoseResetTimerRef.current);
        teaPoseResetTimerRef.current = null;
      }
      if (singleTapTimerRef.current !== null) {
        window.clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      life.dispose();
      renderer.dispose();
      poseRenderer?.dispose();
      rendererRef.current = null;
      poseRendererRef.current = null;
      posesReadyRef.current = false;
      outfitsReadyRef.current = false;
      physicsRef.current = null;
      lifeRef.current = null;
      particlesRef.current = null;
    };
  }, [getViewportMetrics, mode]);

  // Apply Outfit Textures on 47-part Standing Rig (when wearing starlight_idol or any rig-override outfit)
  useEffect(() => {
    if (!rigReady || !rendererRef.current) return;
    const ac = new AbortController();
    void applyOutfitToRenderer(
      rendererRef.current,
      wardrobeManifest,
      effectiveOutfitId,
      './characters/ai-gemini/',
      ac.signal
    ).catch(() => {});
    return () => ac.abort();
  }, [rigReady, wardrobeManifest, effectiveOutfitId]);

  // Sync Circadian Ambient Lighting into both Standing WebGL2 & Multi-Pose/Real-Outfit WebGL2 renderers
  useEffect(() => {
    if (!rigReady && !posesReady && !outfitsReady) return;
    const activeOutfit = wardrobeManifest.outfits.find((o) => o.id === effectiveOutfitId);
    const lightingOverride = activeOutfit?.ambientLighting ?? null;
    applyCircadianLightingToRenderer(
      rendererRef.current,
      worldState.circadianPhase,
      lightingOverride
    );
    applyCircadianLightingToRenderer(
      poseRendererRef.current,
      worldState.circadianPhase,
      lightingOverride
    );
  }, [rigReady, posesReady, outfitsReady, wardrobeManifest, effectiveOutfitId, worldState.circadianPhase]);

  // Sync Wardrobe Accessories + Auto Action (acc_wand during magic_cast) + Auto Music (acc_headphones during music_vibing)
  useEffect(() => {
    const renderer = rendererRef.current;
    const m = manifestRef.current;
    if (!renderer || !m) return;
    const isMusic = worldState.state === 'music_vibing' || worldState.isMusicVibing;
    const accMap = new Map(wardrobeManifest.accessories.map((a) => [a.partId, a]));
    const payload: Record<string, { visible: boolean; opacity: number }> = {};
    for (const part of m.parts) {
      let visible = partVisibility[part.id] ?? part.visible;
      if (part.id in wardrobeState.accessories) {
        visible = Boolean(wardrobeState.accessories[part.id]);
      }
      const accMeta = accMap.get(part.id);
      if (accMeta?.autoAction && activeAction === accMeta.autoAction) {
        visible = true;
      } else if (part.id === 'acc_wand' && activeAction === 'magic_cast') {
        visible = true;
      }
      if ((accMeta?.autoMusicVibe || part.id === 'acc_headphones') && isMusic) {
        visible = true;
      }
      // Auto-equip holographic coding glasses during active Pomodoro focus sprints when auto mode is enabled
      if (part.id === 'acc_glasses' && wardrobeState.autoByContext && worldState.focusTimer?.active) {
        visible = true;
      }
      part.visible = visible;
      payload[part.id] = { visible, opacity: part.opacity };
    }
    renderer.updatePartState(payload);
  }, [
    partVisibility,
    wardrobeState.accessories,
    wardrobeState.autoByContext,
    wardrobeManifest.accessories,
    activeAction,
    worldState.state,
    worldState.isMusicVibing,
    worldState.focusTimer?.active,
    rigReady,
  ]);

  // Sync Inspector overrides to LifeEngine
  useEffect(() => {
    lifeRef.current?.setInspectorOverrides({
      manualAngleX,
      manualAngleY,
      manualVowel,
      lockExpression: expressionLocked,
    });
  }, [manualAngleX, manualAngleY, manualVowel, expressionLocked]);

  // --- Interactive Actions ---
  const handleObserveScreen = useCallback(async () => {
    markActiveInteraction();
    setExprPopoverOpen(false);
    setActionPopoverOpen(false);
    setWardrobePopoverOpen(false);
    setVoicePopoverOpen(false);
    setBrowserMenu(null);
    lifeRef.current?.playAction('screen_peek', 4.4);
    setBubble({
      id: `thinking_${Date.now()}`,
      fullText: '正在凑近眨巴星眸观察主人的屏幕…',
      expression: 'curious',
      thinking: true,
    });
    try {
      const reply = await bridge.triggerScreenObserve();
      presentReply(reply);
    } catch {
      setBubble(null);
    }
  }, [bridge, markActiveInteraction, presentReply]);

  const handleToggleTts = useCallback(async () => {
    markActiveInteraction();
    const nextMode = configRef.current.ttsMode === 'off' ? 'fish-audio' : 'off';
    const updated = await bridge.updateConfig({ ttsMode: nextMode });
    setConfig(updated);
    if (nextMode === 'off') {
      lifeRef.current?.stopSpeaking();
    }
  }, [bridge, markActiveInteraction]);

  const handlePatchVoiceConfig = useCallback(
    async (patch: Partial<CompanionConfig>) => {
      markActiveInteraction();
      const optimistic = { ...configRef.current, ...patch };
      configRef.current = optimistic;
      setConfig(optimistic);
      if (
        patch.ttsMode === 'off' ||
        (patch.ttsVolume !== undefined && patch.ttsVolume <= 0.005)
      ) {
        lifeRef.current?.stopSpeaking();
      }
      try {
        const updated = await bridge.updateConfig(patch);
        configRef.current = updated;
        setConfig(updated);
      } catch {
        // ignore transient errors
      }
    },
    [bridge, markActiveInteraction]
  );

  const handleTogglePrivacy = useCallback(async () => {
    markActiveInteraction();
    const next = !configRef.current.privacyBlindfold;
    const updated = await bridge.updateConfig({ privacyBlindfold: next });
    setConfig(updated);
    if (next) {
      emitZoneVfx('blush', 'cheek', 1.1);
      setBubble({
        id: `priv_${Date.now()}`,
        fullText: '星光眼罩已戴好！我会乖乖闭眼转过头，绝不偷看屏幕哦～',
        expression: 'shy',
      });
      setTypedLength(0);
    } else {
      emitZoneVfx('stars', 'head', 1.0);
      setBubble({
        id: `priv_off_${Date.now()}`,
        fullText: '摘下眼罩啦～又能看到闪闪发光的桌面和主人咯！✨',
        expression: 'happy',
      });
      setTypedLength(0);
    }
  }, [bridge, emitZoneVfx, markActiveInteraction]);

  const handleOpenConsole = useCallback(
    (tab: string) => {
      markActiveInteraction();
      setExprPopoverOpen(false);
      setActionPopoverOpen(false);
      setWardrobePopoverOpen(false);
      setBrowserMenu(null);
      if (onOpenConsoleTab) {
        onOpenConsoleTab(tab);
      } else {
        bridge.openConsole(tab);
      }
    },
    [bridge, markActiveInteraction, onOpenConsoleTab]
  );

  const handleSelectQuickExpression = useCallback(
    (id: ExpressionId, lock = false) => {
      markActiveInteraction();
      lifeRef.current?.setExpression(id, lock ? 0 : 14);
      activeExpressionRef.current = id;
      setActiveExpression(id);
      if (lock) setExpressionLocked(true);
      if (showPoseLayerRef.current) {
        const rxKind: PoseReactionKind =
          id === 'shy' || id === 'pouty'
            ? 'cheek_poke_shy'
            : id === 'surprised'
              ? 'tail_startle'
              : id === 'starry_burst' || id === 'coding' || id === 'focused'
                ? 'magic_spark'
                : id === 'sleepy'
                  ? 'chin_purr'
                  : 'head_pat_happy';
        triggerPoseReaction(rxKind, 2.2);
      }
      const vfx: VfxKind =
        id === 'love'
          ? 'hearts'
          : id === 'starry_burst'
            ? 'sparkle'
            : id === 'sleepy'
              ? 'zzz'
              : id === 'shy' || id === 'pouty'
                ? 'blush'
                : 'stars';
      emitZoneVfx(vfx, 'head', 1.0);
    },
    [emitZoneVfx, markActiveInteraction, triggerPoseReaction]
  );

  const handleQuickReplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickReplyText.trim();
    if (!trimmed || quickSending) return;
    setQuickSending(true);
    setQuickReplyText('');
    setQuickReplyOpen(false);
    lifeRef.current?.triggerBehavior('thinking_spark', 6);
    setBubble({
      id: `think_${Date.now()}`,
      fullText: 'Gemini 4 Hydrogen 正在星光思考中…',
      expression: 'curious',
      thinking: true,
    });
    try {
      const reply = await bridge.sendChat({
        text: trimmed,
        includeScreen: configRef.current.includeScreenInChatByDefault,
      });
      presentReply(reply);
    } finally {
      setQuickSending(false);
    }
  };

  const handleReplayBubbleVoice = () => {
    if (!bubble || bubble.thinking || !lifeRef.current) return;
    markActiveInteraction();
    const cfg = configRef.current;
    if (cfg.ttsMode === 'off') return;
    speakTextForBubble(
      bubble.fullText,
      bubble.id,
      bubble.expression,
      bubble.audioBase64,
      bubble.audioMime,
      bubble.ttsSource ?? 'builtin'
    );
  };

  // --- Smart Clipboard Offer Actions ---
  const handleAnalyzeClipboardOffer = useCallback(
    async (offer: ClipboardOffer) => {
      if (analyzingClip) return;
      markActiveInteraction();
      setAnalyzingClip(true);
      lifeRef.current?.triggerBehavior('thinking_spark', 6);
      setBubble({
        id: `clip_think_${Date.now()}`,
        fullText: '收到！正在展开四芒星帮主人诊断这段内容…',
        expression: 'coding',
        thinking: true,
      });
      try {
        const reply = bridge.analyzeClipboardOffer
          ? await bridge.analyzeClipboardOffer(offer.fullText, {
              offerId: offer.id,
              kind: offer.kind,
            })
          : await bridge.sendChat({
              text: `请帮我分析这段复制的内容：\n${offer.fullText.slice(0, 3000)}`,
            });
        presentReply(reply);
      } catch {
        setBubble(null);
      } finally {
        setAnalyzingClip(false);
      }
    },
    [analyzingClip, bridge, markActiveInteraction, presentReply]
  );

  const handleDismissClipboardOffer = useCallback(
    (offer: ClipboardOffer) => {
      markActiveInteraction();
      void bridge.dismissClipboardOffer?.(offer.id)?.catch(() => {});
      setBubble(null);
    },
    [bridge, markActiveInteraction]
  );

  // --- Wardrobe Quick Controls (8 Real Silhouettes + Autonomous Contextual Outfit Engine) ---
  const handleSelectOutfit = useCallback(
    (
      outfitId: string,
      opts?: { customSpeech?: string; expression?: ExpressionId; reason?: string }
    ) => {
      markActiveInteraction();
      const norm = normalizeOutfitId(outfitId, wardrobeManifest);
      const meta = wardrobeManifest.outfits.find((o) => o.id === norm);
      const next = patchWardrobeState({
        activeOutfitId: norm,
        accessories: meta?.recommendedAccessories
          ? { ...wardrobeState.accessories, ...meta.recommendedAccessories }
          : wardrobeState.accessories,
      });
      setWardrobeState(next);
      setConfig((prev) => ({ ...prev, activeOutfitId: norm }));

      // Wave 12: ALL 8 outfits have full hand-drawn pose art across all 8 pose families —
      // preserve compatible active poses cleanly when switching outfits (flipping loli_sit <-> loli_sit_barefoot)!
      const isBarefoot = BAREFOOT_OUTFIT_IDS.has(norm);
      const curWs = worldStateRef.current;
      const curPose =
        habitatPoseRef.current !== 'standing' ? habitatPoseRef.current : (curWs.pose ?? 'standing');
      const keepMatchedPose =
        FULL_MATRIX_PRESERVED_POSES.has(curPose) ||
        (curPose === 'tea_snack' && (norm === 'celestial_maid' || norm === 'starlight_idol'));

      if (curPose === 'loli_sit' && isBarefoot) {
        localPoseHoldUntilRef.current = null;
        habitatPoseRef.current = 'loli_sit_barefoot';
        setHabitatPose('loli_sit_barefoot');
        const nextWs: WorldStateSnapshot = {
          ...curWs,
          activeOutfitId: norm,
          pose: 'loli_sit_barefoot',
          poseAnchorYRatio: 0.88,
        };
        worldStateRef.current = nextWs;
        setWorldState(nextWs);
      } else if (curPose === 'loli_sit_barefoot' && !isBarefoot) {
        localPoseHoldUntilRef.current = null;
        habitatPoseRef.current = 'loli_sit';
        setHabitatPose('loli_sit');
        const nextWs: WorldStateSnapshot = {
          ...curWs,
          activeOutfitId: norm,
          pose: 'loli_sit',
          poseAnchorYRatio: 0.88,
        };
        worldStateRef.current = nextWs;
        setWorldState(nextWs);
      } else if (keepMatchedPose) {
        const nextWs: WorldStateSnapshot = {
          ...curWs,
          activeOutfitId: norm,
        };
        worldStateRef.current = nextWs;
        setWorldState(nextWs);
      } else if (curPose !== 'standing' || curWs.state === 'strolling' || curWs.state === 'flying') {
        localPoseHoldUntilRef.current = null;
        habitatPoseRef.current = 'standing';
        setHabitatPose('standing');
        const nextWs: WorldStateSnapshot = {
          ...curWs,
          activeOutfitId: norm,
          state: 'grounded',
          pose: 'standing',
          poseAnchorYRatio: 0.9,
          edgeSide: null,
          flightVelX: 0,
          flightVelY: 0,
        };
        worldStateRef.current = nextWs;
        setWorldState(nextWs);
      }
      const nowBurst = performance.now();
      lastOutfitBurstAtRef.current = nowBurst;
      outfitPulseUntilRef.current = nowBurst + 1050;
      emitBodyTransformVeil(1.25);

      if (opts?.customSpeech) {
        suppressOutfitSpeechUntilRef.current = nowBurst + 2000;
        const expr = opts.expression ?? 'shy';
        if (!expressionLockedRef.current) {
          lifeRef.current?.setExpression(expr, 8);
          activeExpressionRef.current = expr;
          setActiveExpression(expr);
        }
        const bid = `tactile_outfit_${norm}_${Date.now()}`;
        setBubble({
          id: bid,
          fullText: opts.customSpeech,
          expression: expr,
          thinking: false,
          ttsSource: 'builtin',
        });
        setTypedLength(0);
        speakTextForBubble(opts.customSpeech, bid, expr, undefined, undefined, 'builtin');
      }

      const reason = opts?.reason ?? 'pet_popover';
      if (bridge.commandWorld) {
        void bridge
          .commandWorld('change_outfit', { outfitId: norm, autonomous: false, reason })
          .catch(() => {});
      } else if (bridge.setOutfit) {
        void bridge.setOutfit(norm, { autonomous: false, reason }).catch(() => {});
      } else {
        void bridge.updateConfig({ activeOutfitId: norm }).catch(() => {});
        if (!opts?.customSpeech && meta) {
          const bid = `outfit_${norm}_${Date.now()}`;
          const speech = `锵锵～换上「${meta.nameZh}」啦！主人觉得好看吗喵 ✨`;
          setBubble({
            id: bid,
            fullText: speech,
            expression: 'happy',
            thinking: false,
            ttsSource: 'builtin',
          });
          setTypedLength(0);
          speakTextForBubble(speech, bid, 'happy', undefined, undefined, 'builtin');
        }
      }
    },
    [
      bridge,
      emitBodyTransformVeil,
      markActiveInteraction,
      speakTextForBubble,
      wardrobeManifest,
      wardrobeState.accessories,
    ]
  );

  const handleAutonomousOutfitPick = useCallback(() => {
    markActiveInteraction();
    setWardrobePopoverOpen(false);
    const nowBurst = performance.now();
    lastOutfitBurstAtRef.current = nowBurst;
    outfitPulseUntilRef.current = nowBurst + 1050;
    emitBodyTransformVeil(1.3);
    void bridge.commandWorld
      ?.('change_outfit', { outfitId: 'auto', autonomous: true, reason: 'pet_popover_surprise' })
      ?.catch(() => {});
  }, [bridge, emitBodyTransformVeil, markActiveInteraction]);

  const handleToggleAccessory = useCallback(
    (partId: string) => {
      markActiveInteraction();
      const cur = Boolean(wardrobeState.accessories[partId]);
      const updatedMap = {
        ...wardrobeState.accessories,
        [partId]: !cur,
      };
      wardrobeAccessoriesRef.current = updatedMap;
      const next = patchWardrobeState({
        accessories: updatedMap,
      });
      setWardrobeState(next);
      if (showPoseLayerRef.current) {
        triggerPoseReaction('head_pat_happy', 1.8);
      }
      emitZoneVfx('stars', partId === 'skirt_ribbons' ? 'body' : 'head', 0.95);
    },
    [emitZoneVfx, markActiveInteraction, triggerPoseReaction, wardrobeState.accessories]
  );

  const handleToggleAutoOutfit = useCallback(
    (enabled: boolean) => {
      markActiveInteraction();
      const next = patchWardrobeState({ autoByContext: enabled });
      setWardrobeState(next);
      setConfig((prev) => ({ ...prev, autoOutfitEnabled: enabled }));
      void bridge.updateConfig({ autoOutfitEnabled: enabled }).catch(() => {});
      emitZoneVfx('sparkle', 'head', 0.9);
    },
    [bridge, emitZoneVfx, markActiveInteraction]
  );

  // --- Wave 7: Interactive Bubble Mini-Games (Starlight RPS & Daily Fortune) ---
  const handlePlayMiniGame = useCallback(
    async (game: MiniGameId, choice?: RpsChoice) => {
      if (playingMiniGame) return;
      markActiveInteraction();
      setPlayingMiniGame(true);
      setActionPopoverOpen(false);
      emitZoneVfx(game === 'fortune' ? 'starburst' : 'stars', 'head', 1.15);
      try {
        if (bridge.playMiniGame) {
          const reply = await bridge.playMiniGame(game, choice ? { userChoice: choice } : undefined);
          presentReply(reply);
        } else if (bridge.commandWorld) {
          await bridge.commandWorld(game === 'fortune' ? 'draw_fortune' : 'play_rps');
        }
      } catch {
        // ignore
      } finally {
        setPlayingMiniGame(false);
      }
    },
    [bridge, emitZoneVfx, markActiveInteraction, playingMiniGame, presentReply]
  );

  // --- Wave 3 + Wave 7: Treat Feeding (smooth tea_snack pose!) & Focus Pomodoro Controls ---
  const handleFeedTreat = useCallback(
    async (treatId: TreatId) => {
      if (feedingTreat) return;
      markActiveInteraction();
      setFeedingTreat(treatId);
      setActionPopoverOpen(false);
      emitZoneVfx(treatId === 'iced_americano' ? 'magic' : 'hearts', 'head', 1.15);

      // Smoothly crossfade into tea_snack eating pose for 14s while enjoying the treat (locked against stale ticks!)
      if (teaPoseResetTimerRef.current !== null) {
        window.clearTimeout(teaPoseResetTimerRef.current);
        teaPoseResetTimerRef.current = null;
      }
      lifeRef.current?.stopAction();
      setActiveAction(null);
      localPoseHoldUntilRef.current = { pose: 'tea_snack', until: performance.now() + 14500 };
      habitatPoseRef.current = 'tea_snack';
      setHabitatPose('tea_snack');
      triggerPoseReaction('cheer_hop', 2.4);
      teaPoseResetTimerRef.current = window.setTimeout(() => {
        teaPoseResetTimerRef.current = null;
        localPoseHoldUntilRef.current = null;
        if (habitatPoseRef.current === 'tea_snack') {
          habitatPoseRef.current = 'standing';
          setHabitatPose('standing');
        }
      }, 14000);

      try {
        if (bridge.feedTreat) {
          const reply = await bridge.feedTreat(treatId);
          presentReply(reply);
        }
      } finally {
        setFeedingTreat(null);
      }
    },
    [bridge, emitZoneVfx, feedingTreat, markActiveInteraction, presentReply]
  );

  const handleStartFocus = useCallback(
    async (minutes: number, label = '星光专注冲刺') => {
      markActiveInteraction();
      setActionPopoverOpen(false);
      emitZoneVfx('magic', 'head', 1.05);
      try {
        const res = await bridge.startFocusTimer?.(minutes, label);
        if (res?.snapshot) {
          worldStateRef.current = res.snapshot;
          setWorldState(res.snapshot);
        }
      } catch {
        // ignore
      }
    },
    [bridge, emitZoneVfx, markActiveInteraction]
  );

  const handleStopFocus = useCallback(
    async (completed = false) => {
      markActiveInteraction();
      try {
        const res = await bridge.stopFocusTimer?.(completed);
        if (res?.snapshot) {
          worldStateRef.current = res.snapshot;
          setWorldState(res.snapshot);
        }
      } catch {
        // ignore
      }
    },
    [bridge, markActiveInteraction]
  );

  // --- OS File & Image Drag-and-Drop directly onto Gemini娘 ---
  const handleStageDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    dragFileDepthRef.current += 1;
    if (!dragFileOverRef.current) {
      dragFileOverRef.current = true;
      setIsDragFileOver(true);
      markActiveInteraction();
      if (!expressionLockedRef.current) {
        lifeRef.current?.setExpression('starry_burst', 4);
        setActiveExpression('starry_burst');
      }
      lifeRef.current?.triggerBehavior('screen_peek', 4);
      if (isElectron && mode === 'pet') {
        lastPassthroughRef.current = false;
        bridge.setMousePassthrough(false, false);
      }
    }
  };

  const handleStageDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    if (!dragFileOverRef.current) {
      dragFileOverRef.current = true;
      setIsDragFileOver(true);
    }
  };

  const handleStageDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (!dragFileOverRef.current) return;
    e.preventDefault();
    dragFileDepthRef.current = Math.max(0, dragFileDepthRef.current - 1);
    if (dragFileDepthRef.current <= 0) {
      dragFileDepthRef.current = 0;
      dragFileOverRef.current = false;
      setIsDragFileOver(false);
    }
  };

  const handleStageDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragFileDepthRef.current = 0;
    dragFileOverRef.current = false;
    setIsDragFileOver(false);

    const file = e.dataTransfer?.files?.[0];
    if (!file) return;

    markActiveInteraction();
    emitZoneVfx('sparkle', 'body', 1.3);
    lifeRef.current?.playAction('screen_peek', 4.0);
    setBubble({
      id: `drop_think_${Date.now()}`,
      fullText: `接住「${file.name}」啦！正在用星眸仔细阅读…`,
      expression: 'starry_burst',
      thinking: true,
    });

    try {
      const nativePath =
        bridge.getPathForFile?.(file) ||
        (file as File & { path?: string }).path ||
        '';
      const isImage =
        file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(file.name);
      const isTextLike =
        file.type.startsWith('text/') ||
        /\.(txt|md|markdown|json|log|ts|tsx|js|jsx|cjs|mjs|py|css|scss|html|xml|yaml|yml|csv|sh|ps1|bat|sql|toml|ini|c|cpp|h|rs|go|java|vue|svelte)$/i.test(
          file.name
        );

      const payload: DroppedFilePayload = {
        fileName: file.name,
        filePath: nativePath || undefined,
        file: nativePath ? undefined : file,
        kind: isImage ? 'image' : 'text',
        mime: file.type || (isImage ? 'image/png' : 'text/plain'),
        sizeBytes: file.size,
      };

      // In browser preview (or when Electron doesn't have a native path), read file content cleanly
      if (!nativePath) {
        if (isImage && file.size <= 4 * 1024 * 1024) {
          const dataUrl = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
            reader.onerror = () => resolve('');
            reader.readAsDataURL(file);
          });
          const comma = dataUrl.indexOf(',');
          if (comma >= 0) payload.base64 = dataUrl.slice(comma + 1);
        } else if (isTextLike) {
          const text = await file.text().catch(() => '');
          payload.textContent = text.slice(0, 12288);
        }
      }

      const reply = bridge.handleDroppedFile
        ? await bridge.handleDroppedFile(payload)
        : await bridge.sendChat({
            text: `主人拖入了文件「${file.name}」${payload.textContent ? `：\n${payload.textContent.slice(0, 2000)}` : ''}`,
            imageBase64: payload.base64,
            imageMime: payload.mime,
          });
      presentReply(reply);
    } catch {
      setBubble({
        id: `drop_err_${Date.now()}`,
        fullText: `呜哇～读取「${file.name}」时星光信号抖了一下，麻烦主人再试一次喵！`,
        expression: 'shy',
      });
      setTypedLength(0);
    }
  };

  // --- Pointer / Touch / Drag / Petting Handlers ---
  const triggerZoneTouchImpulse = useCallback(
    (zone: HitZoneId, localX: number, localY: number) => {
      const life = lifeRef.current;
      const fx = particlesRef.current;
      if (!life) return;

      switch (zone) {
        case 'star_pin':
          life.applyImpulse(0.42, -0.85);
          life.setExpression('starry_burst', 8);
          setActiveExpression('starry_burst');
          life.triggerBehavior('happy_bounce', 3.2);
          if (showPoseLayerRef.current) triggerPoseReaction('magic_spark', 3.0);
          fx?.emit('sparkle', localX, localY, 1.35);
          break;
        case 'ears':
          life.applyImpulse(0.28, -1.1);
          life.setExpression('shy', 7);
          setActiveExpression('shy');
          life.triggerBehavior('shy_fidget', 3.5);
          if (showPoseLayerRef.current) triggerPoseReaction('head_pat_happy', 2.6);
          fx?.emit('hearts', localX, localY, 1.0);
          break;
        case 'head':
          life.applyImpulse(0.18, 0.48);
          life.setExpression('happy', 7);
          setActiveExpression('happy');
          life.triggerBehavior('petting_enjoy', 3.0);
          if (showPoseLayerRef.current) triggerPoseReaction('head_pat_happy', 2.6);
          fx?.emit('hearts', localX, localY, 1.0);
          break;
        case 'nose':
          life.applyImpulse(-0.18, -0.35);
          life.setExpression('surprised', 6);
          setActiveExpression('surprised');
          life.triggerBehavior('playful_tease', 2.8);
          if (showPoseLayerRef.current) triggerPoseReaction('cheek_poke_shy', 2.2);
          fx?.emit('sparkle', localX, localY, 1.0);
          break;
        case 'mouth':
          life.applyImpulse(0.15, -0.22);
          life.setExpression('shy', 6);
          setActiveExpression('shy');
          life.triggerBehavior('playful_tease', 2.8);
          if (showPoseLayerRef.current) triggerPoseReaction('cheek_poke_shy', 2.2);
          fx?.emit('blush', localX, localY, 1.05);
          break;
        case 'cheek':
          life.applyImpulse(0.32, 0.12);
          life.setExpression('pouty', 7);
          setActiveExpression('pouty');
          life.triggerBehavior('shy_fidget', 3.2);
          if (showPoseLayerRef.current) triggerPoseReaction('cheek_poke_shy', 2.2);
          fx?.emit('blush', localX, localY, 1.15);
          break;
        case 'chin':
          life.applyImpulse(0.14, -0.22);
          life.setExpression('love', 7);
          setActiveExpression('love');
          life.triggerBehavior('petting_enjoy', 3.4);
          if (showPoseLayerRef.current) triggerPoseReaction('chin_purr', 2.8);
          fx?.emit('hearts', localX, localY, 1.1);
          fx?.emit('blush', localX, localY - 10, 0.85);
          break;
        case 'arms':
          life.applyImpulse(0.24, -0.2);
          life.setExpression('happy', 6);
          setActiveExpression('happy');
          life.triggerBehavior('curious_gaze', 2.8);
          if (showPoseLayerRef.current) triggerPoseReaction('cheer_hop', 2.2);
          fx?.emit('stars', localX, localY, 0.95);
          break;
        case 'hands':
          life.applyImpulse(0.22, -0.3);
          life.setExpression('love', 7);
          setActiveExpression('love');
          life.triggerBehavior('happy_bounce', 3.0);
          if (showPoseLayerRef.current) triggerPoseReaction('cheer_hop', 2.4);
          fx?.emit('hearts', localX, localY, 1.15);
          break;
        case 'chest':
          life.applyImpulse(-0.32, -0.38);
          life.setExpression('shy', 7);
          setActiveExpression('shy');
          life.triggerBehavior('shy_fidget', 3.4);
          if (showPoseLayerRef.current) triggerPoseReaction('cheek_poke_shy', 2.4);
          fx?.emit('blush', localX, localY, 1.25);
          break;
        case 'belly':
          life.applyImpulse(0.26, -0.45);
          life.setExpression('happy', 7);
          setActiveExpression('happy');
          life.triggerBehavior('shy_fidget', 3.2);
          if (showPoseLayerRef.current) triggerPoseReaction('tail_startle', 2.2);
          fx?.emit('sparkle', localX, localY, 1.05);
          fx?.emit('blush', localX, localY - 12, 0.95);
          break;
        case 'tail':
          life.applyImpulse(-0.85, -0.85);
          life.setExpression('surprised', 7);
          setActiveExpression('surprised');
          life.triggerBehavior('startled_jump', 1.4);
          if (showPoseLayerRef.current) triggerPoseReaction('tail_startle', 2.2);
          fx?.emit('exclamation', localX, localY - 30, 1.25);
          break;
        case 'thigh':
          life.applyImpulse(0.3, -0.35);
          life.setExpression('shy', 7);
          setActiveExpression('shy');
          life.triggerBehavior('shy_fidget', 3.0);
          if (showPoseLayerRef.current) triggerPoseReaction('cheek_poke_shy', 2.3);
          fx?.emit('blush', localX, localY, 1.15);
          break;
        case 'calf':
          life.applyImpulse(-0.22, -0.32);
          life.setExpression('shy', 6);
          setActiveExpression('shy');
          life.triggerBehavior('shy_fidget', 2.8);
          if (showPoseLayerRef.current) triggerPoseReaction('cheek_poke_shy', 2.2);
          fx?.emit('blush', localX, localY, 1.0);
          break;
        case 'feet':
          life.applyImpulse(-0.35, -0.58);
          life.setExpression('shy', 7);
          setActiveExpression('shy');
          life.triggerBehavior('shy_fidget', 3.2);
          if (showPoseLayerRef.current) triggerPoseReaction('tail_startle', 2.2);
          fx?.emit('hearts', localX, localY, 1.05);
          fx?.emit('blush', localX, localY - 12, 1.0);
          break;
        case 'body':
        default:
          life.applyImpulse(0.32, -0.35);
          if (showPoseLayerRef.current) triggerPoseReaction('cheek_poke_shy', 2.2);
          fx?.emit('stars', localX, localY, 0.9);
          break;
      }
    },
    [triggerPoseReaction]
  );

  // --- Wave 12: 5 Curated Tactile Mouse-Pull Interactions (hem / tail / foot / ear / hairpin ONLY) ---
  // ALL other anatomical zones immediately perform normal window dragging -> grab_dangle!
  const setPullCursor = useCallback((next: 'none' | 'grab' | 'grabbing') => {
    if (pullCursorModeRef.current !== next) {
      pullCursorModeRef.current = next;
      setPullCursorMode(next);
    }
  }, []);

  const applyTactilePullToRenderer = useCallback((payload: TactilePullState | null) => {
    poseRendererRef.current?.setTactilePull(payload);
  }, []);

  const showLocalTactileBubble = useCallback(
    (
      speech: string,
      expression: ExpressionId,
      vfx: VfxKind,
      vfxPoint?: { x: number; y: number }
    ) => {
      if (!expressionLockedRef.current) {
        lifeRef.current?.setExpression(expression, 7.5);
        activeExpressionRef.current = expression;
        setActiveExpression(expression);
      }
      if (vfx !== 'none' && configRef.current.showVfxParticles) {
        emitZoneVfx(vfx, vfxPoint ?? 'head', 0.95);
      }
      const bid = `tactile_${Date.now()}`;
      setBubble({
        id: bid,
        fullText: speech,
        expression,
        thinking: false,
        ttsSource: 'builtin',
      });
      setTypedLength(0);
      speakTextForBubble(speech, bid, expression, undefined, undefined, 'builtin');
    },
    [emitZoneVfx, speakTextForBubble]
  );

  const resolveTactilePullCandidate = useCallback(
    (
      clientX: number,
      clientY: number,
      metrics: RigViewportMetrics
    ): { zone: TactilePullZone; originU: number; originV: number; hitZone: HitZoneId } | null => {
      const hit = detectActiveHitZone(clientX, clientY, metrics);
      if (!hit) return null;

      let originU = hit.rigPoint.x / GEMINI_RIG_WIDTH;
      let originV = hit.rigPoint.y / GEMINI_RIG_HEIGHT;
      if (showPoseLayerRef.current && poseRendererRef.current) {
        const uv = poseRendererRef.current.clientPointToImageUV(clientX, clientY);
        if (uv) {
          originU = uv.u;
          originV = uv.v;
        }
      }

      if (hit.zone === 'tail') {
        return { zone: 'tail', originU, originV, hitZone: hit.zone };
      }
      if (hit.zone === 'ears') {
        return { zone: 'ear', originU, originV, hitZone: hit.zone };
      }
      if (hit.zone === 'star_pin') {
        return { zone: 'hairpin', originU, originV, hitZone: hit.zone };
      }
      if (hit.zone === 'feet' || hit.zone === 'calf') {
        return { zone: 'foot', originU, originV, hitZone: hit.zone };
      }
      if (hit.zone === 'body') {
        const isLowerHem = showPoseLayerRef.current
          ? originV >= 0.46
          : hit.rigPoint.y >= 640;
        if (isLowerHem) {
          return { zone: 'hem', originU, originV, hitZone: hit.zone };
        }
      }
      // Strictly NO tactile pull on any other zone (head, face, chest, belly, arms, hands, thigh, upper body)
      return null;
    },
    [detectActiveHitZone]
  );

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    markActiveInteraction();
    if (e.button !== 0) return;
    setBrowserMenu(null);

    const opaque = isPetOpaqueAtClientPoint(e.clientX, e.clientY, 12);
    if (!opaque && mode === 'pet') return;

    // Wake immediately from any fullscreen auto-yield dim state when clicked
    if (opaque && isElectron && mode === 'pet' && worldStateRef.current.autoYieldActive) {
      lastPassthroughRef.current = false;
      bridge.setMousePassthrough(false, false);
      const woken = { ...worldStateRef.current, autoYieldActive: false };
      worldStateRef.current = woken;
      setWorldState(woken);
    }

    const metrics = opaque ? getViewportMetrics() : null;
    const pullCandidate =
      opaque && metrics ? resolveTactilePullCandidate(e.clientX, e.clientY, metrics) : null;
    footwearTensionRef.current = null;
    tactilePullRef.current = {
      candidate: pullCandidate,
      active: false,
      convertedToWindowDrag: false,
      warnedFootPull: false,
      completedFootSwap: false,
      announcedPull: false,
    };

    const nowDown = performance.now();
    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      lastTime: nowDown,
      downTime: nowDown,
      dragging: false,
      startedOnOpaque: opaque,
    };
    dragShakeRef.current = {
      anchorX: e.screenX,
      dir: 0,
      reversals: [],
      lastTriggeredAt: dragShakeRef.current.lastTriggeredAt,
    };
    if (opaque) {
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const now = performance.now();
    markActiveInteraction();
    const rect = getCachedCanvasRect();

    // Local cursor gaze & cat-toy cursor-chase tracking in browser preview mode
    if (rect && rect.width > 0 && rect.height > 0) {
      const nx = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width) * 2 - 1));
      const ny = Math.max(-1, Math.min(1, 1 - ((e.clientY - rect.top) / rect.height) * 2));
      if (configRef.current.gazeFollowGlobalCursor && (!isElectron || mode === 'preview')) {
        lifeRef.current?.setGazeTarget(nx, ny);
      }
      if (!isElectron || mode === 'preview') {
        lifeRef.current?.feedCursorTease(
          nx,
          ny,
          now,
          configRef.current.worldCursorPlayEnabled,
          dragStateRef.current.dragging || configRef.current.privacyBlindfold
        );
      }

      // Interactive Cat-Toy Iridescent Starlight Sparkle Ribbon when rapidly teasing Gemini娘!
      if (
        configRef.current.worldCursorPlayEnabled &&
        configRef.current.showVfxParticles &&
        !dragStateRef.current.dragging &&
        !configRef.current.privacyBlindfold
      ) {
        const localX = e.clientX - rect.left;
        const localY = e.clientY - rect.top;
        const prev = cursorTrailSpeedRef.current;
        const dtSec = prev.lastMs > 0 ? Math.max(0.008, (now - prev.lastMs) / 1000) : 0.016;
        const pxSpeed = prev.lastMs > 0 ? Math.hypot(localX - prev.lastX, localY - prev.lastY) / dtSec : 0;
        prev.lastX = localX;
        prev.lastY = localY;
        prev.lastMs = now;
        if (pxSpeed > 340) {
          particlesRef.current?.pushCursorTrail(localX, localY, true);
        }
      }
    }

    schedulePassthroughCheck(e.clientX, e.clientY, e.ctrlKey);

    const ds = dragStateRef.current;
    const isHoldingThis = ds.pointerId === e.pointerId && ds.startedOnOpaque;

    // 1. Tactile Mouse-Pull Handling for ONLY the 5 curated zones (hem / tail / foot / ear / hairpin)
    if (isHoldingThis) {
      const dxTotal = e.clientX - ds.startX;
      const dyTotal = e.clientY - ds.startY;
      const dist = Math.hypot(dxTotal, dyTotal);
      const holdMs = now - ds.downTime;
      const tp = tactilePullRef.current;

      if (tp.candidate && !tp.convertedToWindowDrag && !ds.dragging) {
        const cand = tp.candidate;
        const localX = rect ? e.clientX - rect.left : 0;
        const localY = rect ? e.clientY - rect.top : 0;
        const normPullU = rect && rect.width > 0
          ? Math.max(-0.07, Math.min(0.07, (dxTotal / rect.width) * (lastFlipXRef.current ? -1 : 1)))
          : 0;
        const normPullV = rect && rect.height > 0
          ? Math.max(-0.07, Math.min(0.07, dyTotal / rect.height))
          : 0;

        if (cand.zone === 'foot') {
          if (tp.active || dist >= 14) {
            const absDx = Math.abs(dxTotal);
            const absDy = Math.abs(dyTotal);
            const isVerticalPull = absDy >= 14 && absDy > absDx * 0.85;
            const curOutfit = effectiveOutfitIdRef.current;
            const isNaturalBarefoot = BAREFOOT_OUTFIT_IDS.has(curOutfit);
            const curFootwear: FootwearState = isNaturalBarefoot
              ? 'barefoot'
              : activeFootwearRef.current;

            if (!tp.active) {
              // Separate 3-stage vertical pull intent:
              // - shod: downward removes shoes only (upward/horizontal -> normal window drag)
              // - socks_only: downward removes socks, upward puts shoes back on (horizontal -> normal window drag)
              // - barefoot: downward tickles; on 6 shod outfits upward puts socks back on (horizontal -> normal window drag)
              const canPullDown = true;
              const canPullUp = !isNaturalBarefoot && curFootwear !== 'shod';
              const intentionalFootPull =
                isVerticalPull && ((dyTotal > 0 && canPullDown) || (dyTotal < 0 && canPullUp));
              if (!intentionalFootPull) {
                tp.convertedToWindowDrag = true;
              } else {
                tp.active = true;
                setPullCursor('grabbing');
                if (singleTapTimerRef.current !== null) {
                  window.clearTimeout(singleTapTimerRef.current);
                  singleTapTimerRef.current = null;
                }
              }
            }

            if (tp.active) {
              if (!tp.completedFootSwap) {
                applyTactilePullToRenderer({
                  active: true,
                  zone: 'foot',
                  originU: cand.originU,
                  originV: cand.originV,
                  pullU: normPullU,
                  pullV: normPullV,
                });
                if (!showPoseLayerRef.current) {
                  lifeRef.current?.setPetLean(Math.max(-0.42, Math.min(0.42, dxTotal * 0.008)));
                }
                const tossDir = localX >= (rect?.width ?? 334) * 0.5 ? 1 : -1;

                if (curFootwear === 'shod') {
                  // Stage 0 -> Stage 1: REMOVE SHOES ONLY (keeps exact same dress, switches to *_socks!)
                  if (dyTotal >= 40) {
                    tp.completedFootSwap = true;
                    footwearTensionRef.current = null;
                    applyTactilePullToRenderer(null);
                    setOutfitFootwearState(curOutfit, 'socks_only');
                    spawnFootwearPopVfx('shoe_off', localX, localY, curOutfit, tossDir);
                    const shoeOffLine =
                      OUTFIT_SHOE_OFF_LINES[curOutfit] ??
                      '小鞋子被拽掉啦~ 只剩软乎乎的袜子踩着好舒服喵 🧦';
                    showLocalTactileBubble(shoeOffLine, 'shy', 'sparkle', { x: localX, y: localY });
                  } else if (dyTotal >= 14) {
                    const prog = Math.max(0, Math.min(1, (dyTotal - 14) / 26));
                    footwearTensionRef.current = {
                      x: localX,
                      y: localY,
                      progress: prog,
                      label: '👟 脱鞋中...',
                      accent: '#f472b6',
                    };
                    if (!tp.warnedFootPull) {
                      tp.warnedFootPull = true;
                      lifeRef.current?.applyImpulse(0, 0.24);
                      showLocalTactileBubble(
                        '诶诶？！主人别往下拽我鞋子呀…要滑下来了喵！',
                        'shy',
                        'exclamation',
                        { x: localX, y: localY }
                      );
                    }
                  }
                } else if (curFootwear === 'socks_only') {
                  if (dyTotal >= 40) {
                    // Stage 1 -> Stage 2: REMOVE SOCKS (keeps exact same dress, switches to *_barefoot!)
                    tp.completedFootSwap = true;
                    footwearTensionRef.current = null;
                    applyTactilePullToRenderer(null);
                    setOutfitFootwearState(curOutfit, 'barefoot');
                    spawnFootwearPopVfx('sock_off', localX, localY, curOutfit, tossDir);
                    const sockOffLine =
                      OUTFIT_SOCK_OFF_LINES[curOutfit] ??
                      '唔哇？！连袜子也要拽掉吗…光着小脚丫好害羞啦 🦶///';
                    showLocalTactileBubble(sockOffLine, 'shy', 'blush', { x: localX, y: localY });
                  } else if (dyTotal >= 14) {
                    const prog = Math.max(0, Math.min(1, (dyTotal - 14) / 26));
                    footwearTensionRef.current = {
                      x: localX,
                      y: localY,
                      progress: prog,
                      label: '🧦 脱袜中...',
                      accent: '#c084fc',
                    };
                    if (!tp.warnedFootPull) {
                      tp.warnedFootPull = true;
                      lifeRef.current?.applyImpulse(0, 0.22);
                      showLocalTactileBubble(
                        '唔哇？！连袜子也要往下拽吗…会光脚丫害羞的喵！',
                        'shy',
                        'blush',
                        { x: localX, y: localY }
                      );
                    }
                  } else if (dyTotal <= -40) {
                    // Stage 1 -> Stage 0: PUT SHOES BACK ON!
                    tp.completedFootSwap = true;
                    footwearTensionRef.current = null;
                    applyTactilePullToRenderer(null);
                    setOutfitFootwearState(curOutfit, 'shod');
                    spawnFootwearPopVfx('put_on', localX, localY, curOutfit, tossDir);
                    showLocalTactileBubble(
                      '呼~ 帮我把鞋子穿回去啦，谢谢主人喵 👟✨',
                      'happy',
                      'sparkle',
                      { x: localX, y: localY }
                    );
                  } else if (dyTotal <= -14) {
                    const prog = Math.max(0, Math.min(1, (-dyTotal - 14) / 26));
                    footwearTensionRef.current = {
                      x: localX,
                      y: localY,
                      progress: prog,
                      label: '👟 穿回鞋子...',
                      accent: '#38bdf8',
                    };
                  }
                } else {
                  // Stage 2 (barefoot):
                  if (!isNaturalBarefoot && dyTotal <= -40) {
                    // Stage 2 -> Stage 1: PUT SOCKS BACK ON FIRST!
                    tp.completedFootSwap = true;
                    footwearTensionRef.current = null;
                    applyTactilePullToRenderer(null);
                    setOutfitFootwearState(curOutfit, 'socks_only');
                    spawnFootwearPopVfx('put_on', localX, localY, curOutfit, tossDir);
                    showLocalTactileBubble(
                      '唔~ 先把暖乎乎的袜子套回去了喵 🧦✨（再往上拉就能穿回鞋子哦）',
                      'happy',
                      'sparkle',
                      { x: localX, y: localY }
                    );
                  } else if (!isNaturalBarefoot && dyTotal <= -14) {
                    const prog = Math.max(0, Math.min(1, (-dyTotal - 14) / 26));
                    footwearTensionRef.current = {
                      x: localX,
                      y: localY,
                      progress: prog,
                      label: '🧦 穿回袜子...',
                      accent: '#a78bfa',
                    };
                  } else if (dyTotal >= 16) {
                    footwearTensionRef.current = null;
                    if (!tp.announcedPull) {
                      tp.announcedPull = true;
                      lifeRef.current?.applyImpulse(0.24, -0.18);
                      if (showPoseLayerRef.current) {
                        triggerPoseReaction('cheek_poke_shy', 2.2, tossDir);
                      }
                      showLocalTactileBubble(
                        '咿呀——已经彻底光脚丫啦别再往下拽小脚趾啦好痒喵！🦶///',
                        'shy',
                        'blush',
                        { x: localX, y: localY }
                      );
                    }
                  }
                }
              }
              ds.lastX = e.clientX;
              ds.lastY = e.clientY;
              ds.lastTime = now;
              return;
            }
          }
          // Wait until 14px movement before deciding vertical shoe/sock pull vs horizontal window drag
          if (!tp.convertedToWindowDrag) {
            return;
          }
        } else {
          // hem / tail / ear / hairpin: lock localized pull at dist >= 18px (NEVER moves window!)
          if (tp.active || dist >= 18) {
            if (!tp.active) {
              tp.active = true;
              setPullCursor('grabbing');
              if (singleTapTimerRef.current !== null) {
                window.clearTimeout(singleTapTimerRef.current);
                singleTapTimerRef.current = null;
              }
            }
            applyTactilePullToRenderer({
              active: true,
              zone: cand.zone,
              originU: cand.originU,
              originV: cand.originV,
              pullU: normPullU,
              pullV: normPullV,
            });
            if (!showPoseLayerRef.current) {
              lifeRef.current?.setPetLean(Math.max(-0.55, Math.min(0.55, dxTotal * 0.01)));
            }
            if (!tp.announcedPull) {
              tp.announcedPull = true;
              if (cand.zone === 'hem') {
                const line =
                  OUTFIT_HEM_PULL_LINES[effectiveOutfitIdRef.current] ??
                  '唔哇！别扯我裙摆衣角啦，会被拉皱的喵！///';
                lifeRef.current?.applyImpulse(Math.sign(dxTotal) * 0.35, 0.2);
                if (showPoseLayerRef.current) {
                  triggerPoseReaction('cheek_poke_shy', 2.2, Math.sign(dxTotal));
                }
                showLocalTactileBubble(line, 'shy', 'blush', { x: localX, y: localY });
              } else if (cand.zone === 'tail') {
                lifeRef.current?.applyImpulse(Math.sign(dxTotal) * 0.45, -0.35);
                if (showPoseLayerRef.current) {
                  triggerPoseReaction('tail_startle', 2.4, Math.sign(dxTotal));
                }
                showLocalTactileBubble(
                  '喵呜——！尾巴可是禁区啦，快松手喵！！⚡',
                  'surprised',
                  'exclamation',
                  { x: localX, y: localY }
                );
              } else if (cand.zone === 'ear') {
                lifeRef.current?.applyImpulse(Math.sign(dxTotal) * 0.25, -0.18);
                if (showPoseLayerRef.current) {
                  triggerPoseReaction('head_pat_happy', 2.3, Math.sign(dxTotal));
                }
                showLocalTactileBubble(
                  '唔咪…猫耳尖好敏感的，轻轻摸可以不要拽啦喵 ///',
                  'shy',
                  'hearts',
                  { x: localX, y: localY }
                );
              } else if (cand.zone === 'hairpin') {
                lifeRef.current?.applyImpulse(Math.sign(dxTotal) * 0.2, -0.2);
                if (showPoseLayerRef.current) {
                  triggerPoseReaction('magic_spark', 2.3, Math.sign(dxTotal));
                }
                showLocalTactileBubble(
                  '叮铃~ 四芒星发卡可是我的本体开关，拽掉会变笨的喵！✨',
                  'amused',
                  'stars',
                  { x: localX, y: localY }
                );
              }
            }
            ds.lastX = e.clientX;
            ds.lastY = e.clientY;
            ds.lastTime = now;
            return;
          }
          // Still under 18px tap threshold on a pullable zone — wait before starting window drag!
          return;
        }
      }

      // 1b. Normal window drag initiation (>=14px OR >=10px after 90ms hold) on ALL other body parts!
      if (!ds.dragging && (dist > 14 || (dist >= 10 && holdMs >= 90))) {
        ds.dragging = true;
        setPullCursor('grabbing');
        if (singleTapTimerRef.current !== null) {
          window.clearTimeout(singleTapTimerRef.current);
          singleTapTimerRef.current = null;
        }
        localActionLockUntilRef.current = 0;
        localPoseHoldUntilRef.current = null;
        lifeRef.current?.stopAction();
        setActiveAction(null);
        setIsUserDragging(true);
        dragShakeRef.current.anchorX = e.screenX;
        dragShakeRef.current.dir = 0;
        dragShakeRef.current.reversals = [];
        if (isElectron && mode === 'pet') {
          bridge.startDrag();
        }
        // Only send drag_start voice occasionally so dragging feels light
        if (now - lastTouchReqRef.current > 3500) {
          lastTouchReqRef.current = now;
          void bridge.triggerTouch({ zone: 'body', action: 'drag_start' }).then((rep) => {
            presentReply(rep);
          });
        }
      }

      if (ds.dragging) {
        const dtMs = Math.max(8, now - ds.lastTime);
        const vx = ((e.clientX - ds.lastX) / dtMs) * 1000;
        const vy = ((e.clientY - ds.lastY) / dtMs) * 1000;
        dragVelXRef.current = vx;
        lifeRef.current?.applyDragVelocity(vx, vy);

        // Rapid left-right drag shake easter egg: 3+ horizontal reversals >45px within 1.1s -> dizzy_shake!
        // Uses screenX so it works both when dragging the Electron pet window and panning in browser preview.
        const shake = dragShakeRef.current;
        const sx = e.screenX;
        const dxAnchor = sx - shake.anchorX;
        if (shake.dir === 0) {
          if (Math.abs(dxAnchor) >= 45) {
            shake.dir = dxAnchor > 0 ? 1 : -1;
            shake.anchorX = sx;
          }
        } else if ((shake.dir > 0 && sx > shake.anchorX) || (shake.dir < 0 && sx < shake.anchorX)) {
          shake.anchorX = sx;
        } else if (Math.abs(dxAnchor) >= 45 && Math.sign(dxAnchor) !== shake.dir) {
          shake.dir = (dxAnchor > 0 ? 1 : -1) as 1 | -1;
          shake.anchorX = sx;
          shake.reversals.push(now);
          const cutoff = now - 1100;
          while (shake.reversals.length > 0 && shake.reversals[0] < cutoff) {
            shake.reversals.shift();
          }
          if (shake.reversals.length >= 3 && now - shake.lastTriggeredAt > 4200) {
            shake.lastTriggeredAt = now;
            shake.reversals = [];
            handlePlayAction('dizzy_shake', '呜呜呜…被摇晕啦，看到好多星星喵…');
          }
        }

        if (isElectron && mode === 'pet') {
          bridge.dragMove();
        } else if (rect && rect.width > 0 && rect.height > 0) {
          // Smooth pan inside browser preview stage
          const dClipX = ((e.clientX - ds.lastX) / rect.width) * 2;
          const dClipY = -((e.clientY - ds.lastY) / rect.height) * 2;
          setPanX((p) => Math.max(-0.55, Math.min(0.55, p + dClipX)));
          setPanY((p) => Math.max(-0.45, Math.min(0.45, p + dClipY)));
        }
        ds.lastX = e.clientX;
        ds.lastY = e.clientY;
        ds.lastTime = now;
        return;
      }
    }

    // 2. Cursor Orbit Dizzy Detection (2+ rapid revolutions around Gemini娘 -> starry dizzy!)
    const metrics = getViewportMetrics();
    if (metrics) {
      if (
        configRef.current.worldCursorPlayEnabled &&
        !dragStateRef.current.dragging &&
        !configRef.current.privacyBlindfold &&
        !worldStateRef.current.autoPrivacyActive
      ) {
        const centerX = metrics.rect.left + metrics.rect.width * 0.5;
        const centerY = metrics.rect.top + metrics.rect.height * 0.45;
        const orbit = orbitDetectorRef.current.feed(e.clientX, e.clientY, centerX, centerY, now);
        if (orbit) {
          const localX = e.clientX - metrics.rect.left;
          const localY = e.clientY - metrics.rect.top;
          particlesRef.current?.emit('dizzy', metrics.rect.width * 0.5, metrics.rect.height * 0.25, 1.2);
          if (showPoseLayerRef.current) {
            triggerPoseReaction('dizzy_swirl', 3.4);
          } else {
            localActionLockUntilRef.current = Math.max(localActionLockUntilRef.current, now + 4000);
            lifeRef.current?.playAction('dizzy_shake', 3.8);
            setActiveAction('dizzy_shake');
          }
          if (now - lastTouchReqRef.current > 2400) {
            lastTouchReqRef.current = now;
            void bridge
              .triggerTouch({ zone: 'head', action: 'cursor_orbit', intensity: 1.2 })
              .then((rep) => {
                presentReply(rep, { x: localX, y: localY });
              });
          }
        }
      }

      // 3. Continuous Head / Ears / Chin Scratch Petting Stroke Detector + subtle grab cursor on 5 pullable spots!
      const opaque = isPetOpaqueAtClientPoint(e.clientX, e.clientY, 10);
      const hit = opaque ? detectActiveHitZone(e.clientX, e.clientY, metrics) : null;
      if (!dragStateRef.current.dragging && !tactilePullRef.current.active) {
        const hoverPull = opaque ? resolveTactilePullCandidate(e.clientX, e.clientY, metrics) : null;
        setPullCursor(hoverPull ? 'grab' : 'none');
      }
      const stroke = strokeDetectorRef.current.feed(e.clientX, e.clientY, hit?.zone ?? null, now);
      if (stroke) {
        const localX = e.clientX - metrics.rect.left;
        const localY = e.clientY - metrics.rect.top;
        const isChin = stroke.zone === 'chin';
        lifeRef.current?.setPetLean(stroke.directionX);
        lifeRef.current?.applyImpulse(stroke.directionX * 0.35, isChin ? -0.18 : 0.25);
        lifeRef.current?.triggerBehavior('petting_enjoy', 3.4);
        if (showPoseLayerRef.current) {
          triggerPoseReaction(isChin ? 'chin_purr' : 'head_pat_happy', isChin ? 2.8 : 2.6, stroke.directionX);
        }
        if (!expressionLocked) {
          lifeRef.current?.setExpression('love', 6);
          setActiveExpression('love');
        }
        particlesRef.current?.emit('hearts', localX, localY, stroke.intensity);
        if (isChin) {
          particlesRef.current?.emit('blush', localX, localY - 8, 1.0);
        } else if (stroke.combo >= 2) {
          particlesRef.current?.emit('sparkle', localX, localY - 12, 0.95);
        }

        if (now - lastTouchReqRef.current > 2400) {
          lastTouchReqRef.current = now;
          void bridge
            .triggerTouch({
              zone: stroke.zone,
              action: isChin ? 'chin_scratch' : 'pet_stroke',
              intensity: stroke.intensity,
            })
            .then((rep) => {
              presentReply(rep, { x: localX, y: localY });
            });
        }
      }
    }
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const ds = dragStateRef.current;
    if (ds.pointerId !== e.pointerId) return;

    const wasDragging = ds.dragging;
    const startedOpaque = ds.startedOnOpaque;
    const wasTactilePull = tactilePullRef.current.active;
    tactilePullRef.current = {
      candidate: null,
      active: false,
      convertedToWindowDrag: false,
      warnedFootPull: false,
      completedFootSwap: false,
      announcedPull: false,
    };
    ds.pointerId = null;
    ds.dragging = false;
    ds.startedOnOpaque = false;
    dragVelXRef.current = 0;
    setPullCursor('none');
    if (wasDragging) {
      setIsUserDragging(false);
    }

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (wasTactilePull) {
      footwearTensionRef.current = null;
      applyTactilePullToRenderer(null);
      lifeRef.current?.setPetLean(0);
      return;
    }

    if (wasDragging) {
      if (isElectron && mode === 'pet') {
        bridge.endDrag();
      }
      lifeRef.current?.applyImpulse(0, 0.45);
      return;
    }

    // Crisp zone tap & combo easter eggs!
    if (!startedOpaque) return;
    markActiveInteraction();
    const metrics = getViewportMetrics();
    if (!metrics) return;
    const hit =
      detectActiveHitZone(e.clientX, e.clientY, metrics) ??
      (showPoseLayerRef.current
        ? {
            zone: 'head' as HitZoneId,
            rigPoint: { x: GEMINI_RIG_WIDTH * 0.5, y: GEMINI_RIG_HEIGHT * 0.35 },
          }
        : null);
    if (!hit) return;

    const localX = e.clientX - metrics.rect.left;
    const localY = e.clientY - metrics.rect.top;
    const now = performance.now();

    // Easter Egg 3: 3x rapid taps on cheek/body within 3.5s -> triggers sustained pout_huff / cheek_poke_shy!
    if (hit.zone === 'cheek' || hit.zone === 'body') {
      const pokes = pokeTimesRef.current;
      pokes.push(now);
      const cutoff = now - 3500;
      while (pokes.length > 0 && pokes[0] < cutoff) {
        pokes.shift();
      }
      if (pokes.length >= 3) {
        if (singleTapTimerRef.current !== null) {
          window.clearTimeout(singleTapTimerRef.current);
          singleTapTimerRef.current = null;
        }
        pokeTimesRef.current = [];
        handlePlayAction('pout_huff', '哼！别老是戳我啦喵！', { x: localX, y: localY });
        return;
      }
    }

    // Immediate light tactile particle spark while debouncing single-tap vs double-click (185ms)
    // so double-clicking NEVER double-fires a contradictory tap reaction/bubble!
    if (configRef.current.showVfxParticles) {
      particlesRef.current?.emit(
        hit.zone === 'head' || hit.zone === 'chin' || hit.zone === 'ears' ? 'hearts' : 'sparkle',
        localX,
        localY,
        0.55
      );
    }

    if (singleTapTimerRef.current !== null) {
      window.clearTimeout(singleTapTimerRef.current);
      singleTapTimerRef.current = null;
    }

    const tapZone = hit.zone;
    singleTapTimerRef.current = window.setTimeout(() => {
      singleTapTimerRef.current = null;
      const fireNow = performance.now();

      // Easter Egg 1: Tap star_pin -> triggers sustained Starlight Magic Cast / magic_spark!
      if (tapZone === 'star_pin') {
        handlePlayAction('magic_cast', '双子星芒发卡被点亮啦！星辰魔法发动喵 ✦', { x: localX, y: localY });
        return;
      }

      // Easter Egg 2: Tap tail -> flustered sustained tail_startle reaction!
      if (tapZone === 'tail') {
        triggerZoneTouchImpulse('tail', localX, localY);
        if (!showPoseLayerRef.current) {
          localActionLockUntilRef.current = Math.max(localActionLockUntilRef.current, fireNow + 2600);
          lifeRef.current?.playAction('surprised_jump', 2.4);
          setActiveAction('surprised_jump');
        }
        if (fireNow - lastTouchReqRef.current > 700) {
          lastTouchReqRef.current = fireNow;
          void bridge.triggerTouch({ zone: 'tail', action: 'tail_touch' }).then((rep) => {
            presentReply(rep, { x: localX, y: localY - 20 });
          });
        }
        return;
      }

      // Easter Egg 2b: Tap chin -> cozy sustained chin_purr reaction!
      if (tapZone === 'chin') {
        triggerZoneTouchImpulse('chin', localX, localY);
        if (fireNow - lastTouchReqRef.current > 700) {
          lastTouchReqRef.current = fireNow;
          void bridge.triggerTouch({ zone: 'chin', action: 'chin_scratch' }).then((rep) => {
            presentReply(rep, { x: localX, y: localY });
          });
        }
        return;
      }

      // Easter Egg 2c: Footwear-aware feet/calf tap reactions (0 API calls — distinct shod / socks_only / barefoot!)
      if (tapZone === 'feet' || tapZone === 'calf') {
        triggerZoneTouchImpulse(tapZone, localX, localY);
        const fw = activeFootwearRef.current;
        const pool = FOOTWEAR_TAP_LINES[fw] ?? FOOTWEAR_TAP_LINES.shod;
        const idx = footTapCountRef.current % pool.length;
        footTapCountRef.current += 1;
        showLocalTactileBubble(
          pool[idx],
          fw === 'barefoot' ? 'shy' : fw === 'socks_only' ? 'amused' : 'happy',
          fw === 'barefoot' ? 'blush' : 'sparkle',
          { x: localX, y: localY }
        );
        return;
      }

      triggerZoneTouchImpulse(tapZone, localX, localY);

      if (fireNow - lastTouchReqRef.current > 700) {
        lastTouchReqRef.current = fireNow;
        void bridge.triggerTouch({ zone: tapZone, action: 'tap' }).then((rep) => {
          presentReply(rep, { x: localX, y: localY });
        });
      }
    }, 185);
  };

  const handleStageDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    markActiveInteraction();
    // Cancel pending single-tap immediately so double-click NEVER double-fires!
    if (singleTapTimerRef.current !== null) {
      window.clearTimeout(singleTapTimerRef.current);
      singleTapTimerRef.current = null;
    }
    const metrics = getViewportMetrics();
    if (!metrics) return;
    const opaque = isPetOpaqueAtClientPoint(e.clientX, e.clientY, 12);
    if (!opaque) return;
    const hit = detectActiveHitZone(e.clientX, e.clientY, metrics);
    const zone: HitZoneId = hit?.zone ?? 'body';
    const localX = e.clientX - metrics.rect.left;
    const localY = e.clientY - metrics.rect.top;
    const nowMs = performance.now();

    // Surprise Sustained Starlight Magic Constellation Flourish on double-click!
    pokeTimesRef.current = [];
    emitBodyTransformVeil(1.35);
    outfitPulseUntilRef.current = nowMs + 3000;
    if (showPoseLayerRef.current) {
      triggerPoseReaction('magic_spark', 3.0);
    } else {
      localActionLockUntilRef.current = Math.max(localActionLockUntilRef.current, nowMs + 4400);
      lifeRef.current?.playAction('magic_cast', 4.2);
      setActiveAction('magic_cast');
    }
    lastTouchReqRef.current = nowMs;
    void bridge.triggerTouch({ zone, action: 'double_click' }).then((rep) => {
      presentReply(rep, { x: localX, y: localY });
    });
  };

  const handleStageContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    markActiveInteraction();
    const opaque = isPetOpaqueAtClientPoint(e.clientX, e.clientY, 12);
    if (!opaque && mode === 'pet') return;
    e.preventDefault();
    if (isElectron) {
      bridge.showContextMenu();
    } else {
      const rect = containerRef.current?.getBoundingClientRect();
      const x = rect ? Math.min(rect.width - 176, Math.max(12, e.clientX - rect.left)) : 24;
      const y = rect ? Math.min(rect.height - 260, Math.max(12, e.clientY - rect.top)) : 24;
      setBrowserMenu({ x, y });
    }
  };

  const handleStageWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    // NEVER zoom Gemini-chan while ANY popover, drawer, context menu, or inspector is open!
    if (
      wardrobePopoverOpen ||
      exprPopoverOpen ||
      actionPopoverOpen ||
      voicePopoverOpen ||
      browserMenu !== null ||
      inspectorOpen
    ) {
      return;
    }
    const targetEl = e.target as HTMLElement | null;
    if (
      targetEl?.closest(
        '[data-interactive-ui="true"], [data-pet-popover="true"], [role="dialog"], [role="menu"], .overflow-y-auto, .overflow-auto, input, textarea, select'
      )
    ) {
      return;
    }
    markActiveInteraction();
    const opaque = isPetOpaqueAtClientPoint(e.clientX, e.clientY, 12);
    if (!opaque && mode === 'pet') return;
    if (isElectron && mode === 'pet') {
      bridge.wheelZoom(e.deltaY);
    } else {
      const factor = e.deltaY < 0 ? 1.06 : 0.94;
      setZoom((z) => Math.max(0.68, Math.min(1.65, Number((z * factor).toFixed(3)))));
    }
  };

  const expressions = useMemo(() => listExpressionPresets(pack), [pack]);
  const activeExprMeta = useMemo(
    () => resolveExpressionPreset(bubble?.expression ?? activeExpression, pack),
    [bubble?.expression, activeExpression, pack]
  );

  const displayedSpeech = bubble
    ? bubble.thinking
      ? bubble.fullText
      : bubble.fullText.slice(0, typedLength)
    : '';

  const showDock =
    dockVisible ||
    exprPopoverOpen ||
    actionPopoverOpen ||
    wardrobePopoverOpen ||
    voicePopoverOpen ||
    quickReplyOpen;
  // Speaker button is always present in Hover Dock (10 icon buttons = 344px full pill) — scales cleanly down to 200px with ZERO clipping!
  const dockFullWidth = 344;
  const dockScale =
    mode === 'pet' ? Math.min(1, Math.max(0.52, (stageWidth - 10) / dockFullWidth)) : 1;
  const isCompactStage = mode === 'pet' && stageWidth < 260;
  const isVoiceMuted =
    config.ttsMode === 'off' ||
    (config.ttsVolume ?? 0.85) <= 0.005 ||
    (config.ttsBuiltinEnabled === false && config.ttsRealtimeEnabled === false);
  const activeHabitatBadge =
    mode === 'preview' && !bubble && !isDragFileOver && !isPrivacyHidden
      ? HABITAT_PREVIEW_BADGE[worldState.state] ?? null
      : null;

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full overflow-hidden select-none ${
        mode === 'pet' ? 'bg-transparent' : ''
      } ${
        pullCursorMode === 'grabbing'
          ? 'cursor-grabbing'
          : pullCursorMode === 'grab'
            ? 'cursor-grab'
            : ''
      }`}
      onDragEnter={handleStageDragEnter}
      onDragOver={handleStageDragOver}
      onDragLeave={handleStageDragLeave}
      onDrop={(e) => void handleStageDrop(e)}
      onPointerDown={handleStagePointerDown}
      onPointerMove={handleStagePointerMove}
      onPointerUp={handleStagePointerUp}
      onPointerCancel={handleStagePointerUp}
      onPointerEnter={() => {
        markActiveInteraction();
        if (mode === 'preview') setDockVisible(true);
      }}
      onPointerLeave={() => {
        strokeDetectorRef.current.reset();
        orbitDetectorRef.current.reset();
        setPullCursor('none');
        if (
          mode === 'preview' &&
          !exprPopoverOpen &&
          !actionPopoverOpen &&
          !wardrobePopoverOpen &&
          !voicePopoverOpen &&
          !quickReplyOpen
        ) {
          setDockVisible(false);
        }
      }}
      onDoubleClick={handleStageDoubleClick}
      onContextMenu={handleStageContextMenu}
      onWheel={handleStageWheel}
    >
      {/* 1. Transparent WebGL2 47-Part Standing Gemini娘 Canvas (Synchronous rAF Opaque-Base Crossfade!) */}
      <canvas
        ref={glCanvasRef}
        className="absolute inset-0 w-full h-full block"
        style={{ touchAction: 'none' }}
      />

      {/* 1a. Back Accessory Overlay (Twin Starlight Wings cleanly behind PoseMeshRenderer shoulders & hair!) */}
      <canvas
        ref={backOverlayCanvasRef}
        className="absolute inset-0 w-full h-full block pointer-events-none"
      />

      {/* 1b. Transparent WebGL2 21-Pose & 7-Real-Outfit Living Mesh Canvas (Synchronous rAF Opaque-Base + 420ms GPU Dissolve!) */}
      <canvas
        ref={poseCanvasRef}
        className="absolute inset-0 w-full h-full block pointer-events-none"
      />

      {/* 1c. Front Accessory + 15-Expression Live Anime Overlay (pixel-locked to faceAnchor across ALL 8 outfits & 21 poses!) */}
      <canvas
        ref={frontOverlayCanvasRef}
        className="absolute inset-0 w-full h-full block pointer-events-none"
      />

      {/* 2. 60FPS Starlight 2D Particle Overlay */}
      <canvas
        ref={fxCanvasRef}
        className="absolute inset-0 z-[5] w-full h-full block pointer-events-none"
      />

      {/* 3. Optional Studio Inspector Pivots/Bounds & 16-Zone QA Hit-Box Debug Canvas */}
      <canvas
        ref={debugCanvasRef}
        className="absolute inset-0 z-[6] w-full h-full block pointer-events-none"
      />

      {/* QA / Inspector 16-Zone Hit-Box Toggle Pill */}
      {(inspectorOpen || showDebugZones) && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => setShowDebugZones((v) => !v)}
          className={`absolute top-2.5 left-2.5 z-40 px-2.5 py-1 rounded-full text-[10px] font-semibold border transition cursor-pointer ${
            showDebugZones
              ? 'bg-emerald-500/30 border-emerald-300/60 text-emerald-100 shadow-md'
              : 'starlight-glass border-indigo-300/30 text-indigo-100 hover:bg-indigo-500/25'
          }`}
        >
          🎯 16触区框: {showDebugZones ? 'ON' : 'OFF'}
        </button>
      )}

      {/* Subtle Loading / Error Indicator */}
      {!rigReady && !loadError && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="starlight-glass px-3.5 py-2 rounded-full flex items-center gap-2 text-xs text-indigo-100">
            <Sparkles className="w-3.5 h-3.5 text-purple-300 animate-spin" />
            <span>正在唤醒 Gemini娘 星辉 Live2D 模型…</span>
          </div>
        </div>
      )}
      {loadError && (
        <div className="absolute inset-x-4 top-12 flex justify-center">
          <div className="starlight-glass px-4 py-2.5 rounded-xl border-rose-400/40 text-xs text-rose-200 max-w-xs text-center">
            模型加载失败：{loadError}
          </div>
        </div>
      )}

      {/* OS File Drag-and-Drop Luminous Pearl-Lavender Reception Pill */}
      {isDragFileOver && (
        <div className="absolute bottom-14 left-1/2 -translate-x-1/2 z-30 pointer-events-none animate-manga-bubble-pop">
          <div className="manga-bubble px-4 py-1.5 rounded-full flex items-center gap-2 text-xs font-semibold whitespace-nowrap">
            <FileUp className="w-3.5 h-3.5 text-indigo-600 animate-bounce shrink-0" />
            <span>松手投喂图片 / 代码 / 文档给 {config.petName} 看看 ✨</span>
          </div>
        </div>
      )}

      {/* Browser Preview Compact Active Habitat Pill (100% transparent overlay, zero room graphics) */}
      {activeHabitatBadge && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-10 pointer-events-none">
          <div className="starlight-glass px-3 py-1 rounded-full flex items-center gap-2 text-[10.5px] text-indigo-100/90 border-indigo-300/25">
            <span>{activeHabitatBadge}</span>
            {worldState.state === 'perching' && worldState.perchedApp && (
              <span className="text-sky-300 font-medium">· {worldState.perchedApp}</span>
            )}
            {worldState.state === 'music_vibing' && worldState.musicHint && (
              <span className="text-pink-200 truncate max-w-[140px]">· {worldState.musicHint}</span>
            )}
          </div>
        </div>
      )}

      {/* Privacy Blindfold Tiny Floating Status Pill (manual or autoPrivacyShield) */}
      {isPrivacyHidden && !bubble && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 pointer-events-none">
          <div className="starlight-glass px-2.5 py-1 rounded-full flex items-center gap-1.5 text-[10px] text-pink-200 border-pink-400/30">
            <EyeOff className="w-3 h-3 text-pink-300" />
            <span>{worldState.autoPrivacyActive ? '自动隐私避嫌中' : '遮眼隐私模式中'}</span>
          </div>
        </div>
      )}

      {/* Subtle Non-Blocking Fullscreen Auto-Yield Cue (hover/click wakes immediately!) */}
      {worldState.autoYieldActive && !isPrivacyHidden && !bubble && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 pointer-events-none">
          <div className="starlight-glass px-2.5 py-0.5 rounded-full flex items-center gap-1.5 text-[9.5px] text-indigo-100/85 border-indigo-300/25">
            <Sparkles className="w-2.5 h-2.5 text-indigo-300" />
            <span>全屏轻柔避让 · 悬停唤醒</span>
          </div>
        </div>
      )}

      {/* Active Focus Pomodoro Miniature Starlight Capsule (zero overlap with face, bubble, or dock!) */}
      {worldState.focusTimer?.active && (mode === 'preview' || (!bubble && !isDragFileOver)) && (
        <div
          ref={focusPillRef}
          onPointerDown={(e) => e.stopPropagation()}
          className={`absolute z-20 animate-popover-in ${
            mode === 'preview'
              ? inspectorOpen
                ? 'bottom-14 left-3.5'
                : 'bottom-14 right-3.5'
              : 'top-1.5 right-2'
          }`}
        >
          <div className="starlight-glass rounded-full px-2.5 py-1 border-purple-300/35 flex items-center gap-1.5 text-[10.5px] text-indigo-50 shadow-[0_0_16px_rgba(139,149,246,0.28)]">
            <Clock className="w-3 h-3 text-amber-300 animate-pulse shrink-0" />
            <span className="font-mono-num font-semibold text-white">
              {formatFocusCountdown(worldState.focusTimer.remainingSec)}
            </span>
            {mode === 'preview' && worldState.focusTimer.label && (
              <span className="text-indigo-200/80 truncate max-w-[96px]">
                {worldState.focusTimer.label}
              </span>
            )}
            <button
              type="button"
              onClick={() => void handleStopFocus(false)}
              title="停止本次专注"
              className="w-4 h-4 rounded-full flex items-center justify-center text-indigo-300/80 hover:text-rose-200 hover:bg-rose-500/25 transition cursor-pointer shrink-0"
            >
              <Square className="w-2.5 h-2.5 fill-current" />
            </button>
          </div>
        </div>
      )}

      {/* 4. Luminous Frosted Pearl-Lavender Anime Manga Speech Balloon */}
      {bubble && !isDragFileOver && (() => {
        const isPreviewSide = mode === 'preview';
        const hasRichCard = Boolean(
          bubble.miniGame || bubble.miniGameInvite || bubble.clipboardOffer
        );
        const isCeilingSwing =
          Boolean(activePoseAssetId?.startsWith('ceiling_swing')) ||
          habitatPose === 'ceiling_swing' ||
          worldState.pose === 'ceiling_swing';
        const isPetLowerDock = !isPreviewSide && (hasRichCard || isCeilingSwing);
        const dockOnRight =
          isPreviewSide &&
          !inspectorOpen &&
          (worldState.edgeSide === 'left' ||
            (worldState.state === 'strolling' && worldState.x < -0.06));
        const outerPosClass = isPreviewSide
          ? dockOnRight
            ? 'top-3.5 right-3.5 w-fit min-w-[164px] max-w-[min(36%,276px)] overflow-visible'
            : 'top-3.5 left-3.5 w-fit min-w-[164px] max-w-[min(36%,276px)] overflow-visible'
          : isPetLowerDock
            ? isCeilingSwing && !hasRichCard
              ? `${showDock ? 'bottom-14' : 'bottom-2.5'} inset-x-1.5 flex justify-center pointer-events-none overflow-visible transition-[bottom] duration-200`
              : 'bottom-16 inset-x-1.5 flex justify-center pointer-events-none overflow-visible'
            : 'top-1.5 inset-x-1.5 flex justify-center pointer-events-none overflow-visible';
        const innerSizeClass = isPreviewSide
          ? 'w-full'
          : isPetLowerDock && hasRichCard
            ? 'pointer-events-auto w-full max-w-[min(calc(100%-4px),356px)]'
            : 'pointer-events-auto w-fit min-w-[min(128px,100%)] max-w-[min(calc(100%-4px),318px)]';
        return (
          <div className={`absolute z-20 ${outerPosClass}`}>
            <div
              ref={bubbleRef}
              data-pet-popover="true"
              onPointerDown={(e) => e.stopPropagation()}
              onWheel={(e) => e.stopPropagation()}
              onMouseEnter={() => setBubbleHovered(true)}
              onMouseLeave={() => setBubbleHovered(false)}
              className={`group ${innerSizeClass}`}
            >
              <div ref={bubbleBobRef} className="will-change-transform">
                <div
                  key={bubble.id}
                  className="animate-manga-bubble-pop relative overflow-visible"
                >
                  {/* Curved Anime Manga Top Tail pointing upward toward Gemini娘 when rich card docks lower-front in Pet mode */}
                  {isPetLowerDock && (
                    <svg
                      width="28"
                      height="14"
                      viewBox="0 0 28 14"
                      className="block mx-auto -mb-[2px] drop-shadow-[0_-2px_4px_rgba(79,70,229,0.14)] pointer-events-none"
                      aria-hidden="true"
                    >
                      <path
                        d="M3 14 C7 8, 9 3, 14 0.5 C16 5, 19 10, 25 14 Z"
                        fill="rgba(250,247,255,0.97)"
                      />
                      <path
                        d="M3 13.5 C7 8, 9 3, 14 0.7 C16 5, 19 10, 25 13.5"
                        fill="none"
                        stroke="rgba(139,149,246,0.78)"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  )}
                  <div
                    className={`manga-bubble rounded-[18px] relative ${
                      mode === 'pet'
                        ? isPetLowerDock && hasRichCard
                          ? 'px-3.5 py-2'
                          : 'px-3 py-1.5'
                        : 'px-4 py-2.5 rounded-[20px]'
                    }`}
                  >
                  {/* Signature 4-Point Gemini Starlight Spark Accent */}
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    className="absolute -top-2 -right-2 pointer-events-none animate-star-pulse drop-shadow-[0_0_6px_rgba(139,149,246,0.65)]"
                    aria-hidden="true"
                  >
                    <path
                      d="M8 0.6 C8.4 4.8, 11.2 7.6, 15.4 8 C11.2 8.4, 8.4 11.2, 8 15.4 C7.6 11.2, 4.8 8.4, 0.6 8 C4.8 7.6, 7.6 4.8, 8 0.6 Z"
                      fill="url(#geminiStarBubbleGrad)"
                    />
                    <defs>
                      <linearGradient id="geminiStarBubbleGrad" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#818cf8" />
                        <stop offset="55%" stopColor="#c084fc" />
                        <stop offset="100%" stopColor="#f472b6" />
                      </linearGradient>
                    </defs>
                  </svg>

                  {/* Curved Manga Side Tail in Preview Mode */}
                  {isPreviewSide && !dockOnRight && (
                    <svg
                      width="15"
                      height="24"
                      viewBox="0 0 15 24"
                      className="hidden sm:block absolute -right-[13px] top-6 pointer-events-none drop-shadow-[2px_3px_4px_rgba(79,70,229,0.14)]"
                      aria-hidden="true"
                    >
                      <path
                        d="M0 3 C5 6, 10 8, 14 12 C9 14, 4 17, 0 21 Z"
                        fill="rgba(243,238,255,0.96)"
                      />
                      <path
                        d="M0.5 3 C5 6, 10 8, 13.8 12 C9 14, 4 17, 0.5 21"
                        fill="none"
                        stroke="rgba(139,149,246,0.78)"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  )}
                  {isPreviewSide && dockOnRight && (
                    <svg
                      width="15"
                      height="24"
                      viewBox="0 0 15 24"
                      className="hidden sm:block absolute -left-[13px] top-6 pointer-events-none drop-shadow-[-2px_3px_4px_rgba(79,70,229,0.14)]"
                      aria-hidden="true"
                    >
                      <path
                        d="M15 3 C10 6, 5 8, 1 12 C6 14, 11 17, 15 21 Z"
                        fill="rgba(248,244,255,0.97)"
                      />
                      <path
                        d="M14.5 3 C10 6, 5 8, 1.2 12 C6 14, 11 17, 14.5 21"
                        fill="none"
                        stroke="rgba(139,149,246,0.78)"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  )}

                  {/* Minimal Anime Header Row (compact pastel emotion pill + hover-revealed controls) */}
                  <div className={`flex items-center justify-between gap-2 ${mode === 'pet' ? 'mb-0.5' : 'mb-1'}`}>
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="manga-bubble-pill inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-semibold tracking-wide shrink-0">
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{
                            backgroundColor: activeExprMeta?.accent ?? '#6366f1',
                            boxShadow: `0 0 6px ${activeExprMeta?.accent ?? '#6366f1'}`,
                          }}
                        />
                        <span>✦ {activeExprMeta?.nameZh || config.petName || 'Gemini娘'}</span>
                      </span>
                    </div>

                    <div
                      className={`flex items-center gap-0.5 shrink-0 transition-opacity duration-150 ${
                        quickReplyOpen || bubbleHovered
                          ? 'opacity-100'
                          : 'opacity-35 group-hover:opacity-100 focus-within:opacity-100'
                      }`}
                    >
                      {!bubble.thinking && (
                        <>
                          {config.ttsMode !== 'off' && (
                            <button
                              type="button"
                              onClick={handleReplayBubbleVoice}
                              title="重播语音"
                              className="w-5 h-5 rounded-full flex items-center justify-center text-indigo-600/80 hover:text-indigo-950 hover:bg-indigo-200/60 transition cursor-pointer"
                            >
                              <Volume2 className="w-3 h-3" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setQuickReplyOpen((v) => !v)}
                            title="快捷回复"
                            className={`w-5 h-5 rounded-full flex items-center justify-center transition cursor-pointer ${
                              quickReplyOpen
                                ? 'bg-indigo-600 text-white'
                                : 'text-indigo-600/80 hover:text-indigo-950 hover:bg-indigo-200/60'
                            }`}
                          >
                            <MessageCircle className="w-3 h-3" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setBubble(null);
                          setQuickReplyOpen(false);
                        }}
                        title="收起气泡"
                        className="w-5 h-5 rounded-full flex items-center justify-center text-indigo-500/80 hover:text-indigo-950 hover:bg-indigo-200/60 transition cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {/* Bond Level-Up Celebration Badge */}
                  {bubble.levelUp && !bubble.thinking && (
                    <div className="mb-1.5 px-2.5 py-1 rounded-xl bg-gradient-to-r from-amber-100 via-pink-100 to-purple-100 border border-amber-400/65 flex items-center gap-1.5 text-[10.5px] font-semibold text-amber-900">
                      <Sparkles className="w-3 h-3 text-amber-600 shrink-0" />
                      <span className="truncate">
                        羁绊升级 · Lv.{bubble.levelUp.level} {bubble.levelUp.title}
                      </span>
                    </div>
                  )}

                  {/* Reminder Created Confirmation Pill */}
                  {bubble.reminderCreated && !bubble.thinking && (
                    <div className="mb-1.5 px-2.5 py-1 rounded-xl bg-sky-100/90 border border-sky-400/55 flex items-center gap-1.5 text-[10.5px] font-semibold text-sky-900">
                      <Clock className="w-3 h-3 text-sky-600 shrink-0" />
                      <span className="truncate">
                        已设提醒 · {formatReminderClock(bubble.reminderCreated.triggerAt)}
                      </span>
                    </div>
                  )}

                  {/* Crisp Deep-Indigo Anime Speech Typography */}
                  <p
                    className={`${
                      mode === 'pet' ? 'text-[12px] leading-[1.45]' : 'text-[13px] leading-[1.55]'
                    } font-medium text-[#1e1b4b] selectable-text break-words ${
                      mode === 'pet' && bubble.fullText.length > 96
                        ? 'max-h-[22vh] overflow-y-auto starlight-scroll pr-1'
                        : ''
                    }`}
                  >
                    {bubble.thinking ? (
                      <span className="inline-flex items-center gap-1.5 text-indigo-700">
                        <Sparkles className="w-3.5 h-3.5 text-purple-600 animate-spin shrink-0" />
                        <span>{displayedSpeech}</span>
                      </span>
                    ) : (
                      <>
                        {displayedSpeech}
                        {typedLength < bubble.fullText.length && (
                          <span className="inline-block w-1.5 h-3.5 ml-0.5 align-middle bg-indigo-500/80 animate-pulse rounded-xs" />
                        )}
                      </>
                    )}
                  </p>

                  {/* Interactive Inline Mini-Game: Starlight Rock-Paper-Scissors Choice Bar */}
                  {!bubble.thinking &&
                    (bubble.miniGameInvite?.game === 'rps' ||
                      (bubble.miniGame?.game === 'rps' && bubble.miniGame.awaitingChoice)) && (
                      <div className="mt-2 pt-2 border-t border-indigo-300/35 space-y-1.5">
                        <div className="text-[10px] font-semibold text-indigo-700/85">
                          ✊✌️🖐️ 点击出拳和 {config.petName} 一决胜负：
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                          {(
                            [
                              { id: 'rock', label: '✊ 石头' },
                              { id: 'scissors', label: '✌️ 剪刀' },
                              { id: 'paper', label: '🖐️ 布' },
                            ] as const
                          ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              disabled={playingMiniGame}
                              onClick={() => void handlePlayMiniGame('rps', opt.id)}
                              className="py-1.5 px-2 rounded-xl bg-gradient-to-b from-white to-indigo-50 border border-indigo-300/70 text-[#1e1b4b] hover:from-indigo-500 hover:to-purple-500 hover:text-white hover:border-transparent text-[11px] font-semibold shadow-xs transition cursor-pointer disabled:opacity-50"
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                  {/* Interactive Inline Mini-Game: RPS Matchup Result + Play Again */}
                  {!bubble.thinking &&
                    bubble.miniGame?.game === 'rps' &&
                    !bubble.miniGame.awaitingChoice &&
                    bubble.miniGame.petChoice && (
                      <div className="mt-2 pt-2 border-t border-indigo-300/35 flex items-center justify-between gap-2">
                        <div className="manga-bubble-pill px-2 py-0.5 rounded-full text-[10px] font-semibold truncate">
                          {bubble.miniGame.userLabel || bubble.miniGame.userChoice} vs{' '}
                          {bubble.miniGame.petLabel || bubble.miniGame.petChoice} ·{' '}
                          {bubble.miniGame.result === 'win' || bubble.miniGame.outcome === 'user_win'
                            ? '🏆 你赢啦'
                            : bubble.miniGame.result === 'lose' || bubble.miniGame.outcome === 'pet_win'
                              ? '✨ 她赢啦'
                              : '🤝 平局'}
                        </div>
                        <button
                          type="button"
                          disabled={playingMiniGame}
                          onClick={() => void handlePlayMiniGame('rps')}
                          className="px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-semibold hover:brightness-110 transition cursor-pointer shrink-0"
                        >
                          再来一局
                        </button>
                      </div>
                    )}

                  {/* Interactive Inline Mini-Game: Fortune Invite Pill */}
                  {!bubble.thinking &&
                    bubble.miniGameInvite?.game === 'fortune' &&
                    bubble.miniGame?.game !== 'fortune' && (
                      <div className="mt-2 pt-2 border-t border-indigo-300/35">
                        <button
                          type="button"
                          disabled={playingMiniGame}
                          onClick={() => void handlePlayMiniGame('fortune')}
                          className="w-full py-1.5 px-3 rounded-xl bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-500 text-white text-[11px] font-semibold shadow-sm hover:brightness-110 disabled:opacity-50 transition cursor-pointer"
                        >
                          🔮 抽取今日双子星光运势签
                        </button>
                      </div>
                    )}

                  {/* Interactive Inline Mini-Game: Daily Starlight Fortune Card */}
                  {!bubble.thinking && bubble.miniGame?.game === 'fortune' && (
                    <div className="mt-2 pt-2 border-t border-indigo-300/35">
                      <div className="rounded-xl bg-gradient-to-br from-amber-50 via-purple-50 to-indigo-50 border border-amber-400/60 px-2.5 py-2 space-y-1 text-[#1e1b4b]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="px-2 py-0.5 rounded-full bg-amber-400/30 border border-amber-500/40 text-amber-900 text-[10px] font-bold">
                            🔮 {bubble.miniGame.rank || '星辉吉 ✨'}
                          </span>
                          <span className="text-[10.5px] font-semibold text-indigo-800 truncate">
                            {bubble.miniGame.title || '双子星运势签'}
                          </span>
                        </div>
                        {(bubble.miniGame.luckyColor || bubble.miniGame.luckyItem) && (
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-indigo-800/90">
                            {bubble.miniGame.luckyColor && <span>🎨 幸运色：{bubble.miniGame.luckyColor}</span>}
                            {bubble.miniGame.luckyItem && <span>✦ 幸运物：{bubble.miniGame.luckyItem}</span>}
                          </div>
                        )}
                        {bubble.miniGame.tip && (
                          <p className="text-[10.5px] text-indigo-950/90 leading-snug">
                            {bubble.miniGame.tip}
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Smart Clipboard Offer Interactive Pill (high-contrast pearl-lavender card) */}
                  {bubble.clipboardOffer && !bubble.thinking && (
                    <div className="mt-2 pt-2 border-t border-indigo-300/35 space-y-2">
                      <div className="manga-bubble-code rounded-xl px-2.5 py-1.5 space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[9.5px]">
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-purple-200/80 text-purple-900 border border-purple-400/45 font-semibold shrink-0">
                            <Clipboard className="w-2.5 h-2.5" />
                            {CLIPBOARD_KIND_LABEL[bubble.clipboardOffer.kind]}
                          </span>
                          <span className="text-indigo-700/80 font-medium truncate">
                            来自 {bubble.clipboardOffer.sourceApp || '剪贴板'}
                          </span>
                        </div>
                        <p className="text-[10.5px] font-mono-num text-indigo-950/90 line-clamp-2 break-all selectable-text">
                          {bubble.clipboardOffer.preview}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={analyzingClip}
                          onClick={() => void handleAnalyzeClipboardOffer(bubble.clipboardOffer!)}
                          className="flex-1 py-1.5 px-2.5 rounded-xl bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-500 text-white text-[11px] font-semibold shadow-sm hover:brightness-110 disabled:opacity-50 transition cursor-pointer"
                        >
                          ✨ 帮我分析
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDismissClipboardOffer(bubble.clipboardOffer!)}
                          className="py-1.5 px-3 rounded-xl bg-white/85 border border-indigo-300/60 text-indigo-800 hover:bg-indigo-100 text-[11px] font-medium transition cursor-pointer"
                        >
                          不用啦
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Inline Quick Reply Input */}
                  {quickReplyOpen && !bubble.thinking && (
                    <form
                      onSubmit={handleQuickReplySubmit}
                      className="mt-2 pt-2 border-t border-indigo-300/35 flex items-center gap-1.5"
                    >
                      <input
                        type="text"
                        value={quickReplyText}
                        onChange={(e) => setQuickReplyText(e.target.value)}
                        placeholder={`直接回复${config.petName}…`}
                        autoFocus
                        className="flex-1 min-w-0 px-2.5 py-1 rounded-lg bg-white/90 border border-indigo-300/65 text-[11.5px] text-indigo-950 placeholder:text-indigo-400 focus:outline-none focus:border-purple-500"
                      />
                      <button
                        type="submit"
                        disabled={!quickReplyText.trim() || quickSending}
                        className="w-6 h-6 rounded-lg bg-gradient-to-br from-indigo-600 to-purple-600 flex items-center justify-center text-white disabled:opacity-40 hover:brightness-110 transition cursor-pointer shrink-0"
                      >
                        <Send className="w-3 h-3" />
                      </button>
                    </form>
                  )}
                </div>

                {/* Curved Anime Manga Bottom Tail pointing cleanly toward Gemini娘's head in Pet mode */}
                {!isPreviewSide && !isPetLowerDock && (
                  <svg
                    width="24"
                    height="12"
                    viewBox="0 0 28 15"
                    className="block mx-auto -mt-[2px] drop-shadow-[0_3px_4px_rgba(79,70,229,0.16)] pointer-events-none"
                    aria-hidden="true"
                  >
                    <path
                      d="M3 0 C7 6, 9 11, 14 14 C16 9, 19 4, 25 0 Z"
                      fill="rgba(241,235,255,0.96)"
                    />
                    <path
                      d="M3 0.5 C7 6, 9 11, 14 13.8 C16 9, 19 4, 25 0.5"
                      fill="none"
                      stroke="rgba(139,149,246,0.78)"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 5. Compact Expression Popover Grid (above Hover Dock) */}
      {exprPopoverOpen && (
        <div
          ref={exprPopoverRef}
          role="dialog"
          data-pet-popover="true"
          onPointerDown={(e) => e.stopPropagation()}
          onWheel={(e) => e.stopPropagation()}
          className={`absolute bottom-14 left-1/2 -translate-x-1/2 z-30 w-[min(calc(100%-8px),332px)] overflow-y-auto overflow-x-hidden starlight-scroll starlight-glass rounded-2xl animate-popover-in ${
            isCompactStage ? 'p-1.5' : 'p-2.5'
          } ${
            mode === 'pet' ? 'max-h-[54vh]' : 'max-h-[68vh]'
          }`}
        >
          <div className="flex items-center justify-between px-1 mb-1.5">
            <span className="text-[10.5px] font-semibold text-indigo-200 flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-purple-300" />
              切换 Gemini娘 表情 ({expressions.length})
            </span>
            <button
              type="button"
              onClick={() => setExprPopoverOpen(false)}
              className="text-indigo-300/75 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className={`grid gap-1 ${isCompactStage ? 'grid-cols-2' : 'grid-cols-3'}`}>
            {expressions.map((expr) => {
              const active = activeExpression === expr.id;
              return (
                <button
                  key={expr.id}
                  type="button"
                  onClick={() => {
                    handleSelectQuickExpression(expr.id as ExpressionId, false);
                    setExprPopoverOpen(false);
                  }}
                  className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[10.5px] font-medium border transition cursor-pointer ${
                    active
                      ? 'bg-indigo-500/30 border-indigo-300/50 text-white'
                      : 'bg-indigo-950/50 border-indigo-200/10 text-indigo-200/85 hover:bg-indigo-500/20'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: expr.accent }}
                  />
                  <span className="truncate">{expr.nameZh}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 5b. 4-Tab Compact Interactive Drawer: 20 Actions | Treats | Focus | Mini-Games */}
      {actionPopoverOpen && (
        <div
          ref={actionPopoverRef}
          role="dialog"
          data-pet-popover="true"
          onPointerDown={(e) => e.stopPropagation()}
          onWheel={(e) => e.stopPropagation()}
          className={`absolute bottom-14 left-1/2 -translate-x-1/2 z-30 w-[min(calc(100%-8px),352px)] overflow-y-auto overflow-x-hidden starlight-scroll starlight-glass rounded-2xl animate-popover-in space-y-2 ${
            isCompactStage ? 'p-1.5' : 'p-2.5'
          } ${
            mode === 'pet' ? 'max-h-[54vh]' : 'max-h-[68vh]'
          }`}
        >
          {/* 4-Tab Header Strip: 20 Actions | Treats | Focus | Mini-Games */}
          <div className="flex items-center justify-between gap-1">
            <div className="grid grid-cols-4 gap-0.5 flex-1 min-w-0 p-0.5 rounded-xl bg-indigo-950/70 border border-indigo-200/12">
              <button
                type="button"
                onClick={() => setActionDrawerTab('actions')}
                className={`py-1 px-0.5 rounded-lg ${isCompactStage ? 'text-[8.5px]' : 'text-[9.5px]'} font-medium flex items-center justify-center gap-0.5 transition cursor-pointer whitespace-nowrap truncate ${
                  actionDrawerTab === 'actions'
                    ? 'bg-indigo-500/35 text-white border border-indigo-300/40'
                    : 'text-indigo-300/80 hover:text-white'
                }`}
              >
                {!isCompactStage && <Zap className="w-2.5 h-2.5 text-amber-300 shrink-0" />}
                <span>{ACTION_CATALOG.length}动作</span>
              </button>
              <button
                type="button"
                onClick={() => setActionDrawerTab('treats')}
                className={`py-1 px-0.5 rounded-lg ${isCompactStage ? 'text-[8.5px]' : 'text-[9.5px]'} font-medium flex items-center justify-center gap-0.5 transition cursor-pointer whitespace-nowrap truncate ${
                  actionDrawerTab === 'treats'
                    ? 'bg-pink-500/30 text-white border border-pink-300/40'
                    : 'text-indigo-300/80 hover:text-white'
                }`}
              >
                {!isCompactStage && <Gift className="w-2.5 h-2.5 text-pink-300 shrink-0" />}
                <span>投喂</span>
              </button>
              <button
                type="button"
                onClick={() => setActionDrawerTab('focus')}
                className={`py-1 px-0.5 rounded-lg ${isCompactStage ? 'text-[8.5px]' : 'text-[9.5px]'} font-medium flex items-center justify-center gap-0.5 transition cursor-pointer whitespace-nowrap truncate ${
                  actionDrawerTab === 'focus'
                    ? 'bg-sky-500/30 text-white border border-sky-300/40'
                    : 'text-indigo-300/80 hover:text-white'
                }`}
              >
                {!isCompactStage && <Clock className="w-2.5 h-2.5 text-sky-300 shrink-0" />}
                <span>专注</span>
              </button>
              <button
                type="button"
                onClick={() => setActionDrawerTab('games')}
                className={`py-1 px-0.5 rounded-lg ${isCompactStage ? 'text-[8.5px]' : 'text-[9.5px]'} font-medium flex items-center justify-center gap-0.5 transition cursor-pointer whitespace-nowrap truncate ${
                  actionDrawerTab === 'games'
                    ? 'bg-purple-500/35 text-white border border-purple-300/45'
                    : 'text-indigo-300/80 hover:text-white'
                }`}
              >
                {!isCompactStage && <Sparkles className="w-2.5 h-2.5 text-purple-300 shrink-0" />}
                <span>小游戏</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => setActionPopoverOpen(false)}
              className="w-6 h-6 rounded-lg flex items-center justify-center text-indigo-300/75 hover:text-white hover:bg-indigo-400/15 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Sub-Tab 1: 20 Choreographed Full-Body Actions across 4 Categories */}
          {actionDrawerTab === 'actions' && (
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => setActionCategoryFilter('all')}
                  className={`px-2 py-0.5 rounded-full text-[9.5px] font-medium border transition cursor-pointer ${
                    actionCategoryFilter === 'all'
                      ? 'bg-indigo-500/35 border-indigo-300/55 text-white'
                      : 'bg-indigo-950/60 border-indigo-200/12 text-indigo-300/80 hover:text-white'
                  }`}
                >
                  全部 ({ACTION_CATALOG.length})
                </button>
                {ACTION_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setActionCategoryFilter(cat.id)}
                    className={`px-2 py-0.5 rounded-full text-[9.5px] font-medium border transition cursor-pointer ${
                      actionCategoryFilter === cat.id
                        ? 'bg-purple-500/35 border-purple-300/55 text-white'
                        : 'bg-indigo-950/60 border-indigo-200/12 text-indigo-300/80 hover:text-white'
                    }`}
                  >
                    {cat.icon} {cat.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-1">
                {ACTION_CATALOG.filter(
                  (act) => actionCategoryFilter === 'all' || act.category === actionCategoryFilter
                ).map((act) => {
                  const active = activeAction === act.id;
                  return (
                    <button
                      key={act.id}
                      type="button"
                      onClick={() => handlePlayAction(act.id)}
                      className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[10.5px] font-medium border transition text-left cursor-pointer ${
                        active
                          ? 'bg-gradient-to-r from-indigo-500/35 to-purple-500/35 border-purple-300/55 text-white shadow-[0_0_10px_rgba(183,148,246,0.3)]'
                          : 'bg-indigo-950/50 border-indigo-200/10 text-indigo-200/90 hover:bg-indigo-500/20 hover:border-indigo-300/30'
                      }`}
                    >
                      <span className="text-xs leading-none shrink-0">{act.icon}</span>
                      <span className="truncate flex-1">{act.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Sub-Tab 2: Feed Starlight Treats */}
          {actionDrawerTab === 'treats' && (
            <div className="space-y-1.5">
              <div className="grid grid-cols-2 gap-1.5">
                {TREAT_CATALOG.map((treat) => (
                  <button
                    key={treat.id}
                    type="button"
                    disabled={feedingTreat !== null}
                    onClick={() => void handleFeedTreat(treat.id)}
                    className="p-2 rounded-xl bg-indigo-950/60 border border-indigo-200/15 hover:bg-pink-500/20 hover:border-pink-300/40 text-left transition cursor-pointer disabled:opacity-50 space-y-0.5"
                  >
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-white">
                      <span className="text-sm leading-none">{treat.icon}</span>
                      <span className="truncate">{treat.shortName}</span>
                    </div>
                    <div className="text-[9.5px] text-indigo-300/80 truncate">{treat.boostTag}</div>
                  </button>
                ))}
              </div>
              <p className="text-[9.5px] text-indigo-300/70 px-1">
                投喂零食会提升心情、精力与羁绊好感，并记入共享星光记忆 ✨
              </p>
            </div>
          )}

          {/* Sub-Tab 3: Focus Pomodoro Sprint */}
          {actionDrawerTab === 'focus' && (
            <div className="space-y-2">
              {worldState.focusTimer?.active ? (
                <div className="rounded-xl bg-indigo-950/70 border border-sky-400/30 p-2.5 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-sky-200 font-medium truncate">
                      ⏱️ {worldState.focusTimer.label}
                    </span>
                    <span className="font-mono-num font-bold text-white">
                      {formatFocusCountdown(worldState.focusTimer.remainingSec)}
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-indigo-950 overflow-hidden">
                    <div
                      className="h-full gemini-gradient-bar transition-all duration-500"
                      style={{
                        width: `${Math.round(
                          ((worldState.focusTimer.totalSec - worldState.focusTimer.remainingSec) /
                            Math.max(1, worldState.focusTimer.totalSec)) *
                            100
                        )}%`,
                      }}
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleStopFocus(true)}
                      className="flex-1 py-1.5 px-2 rounded-lg bg-emerald-500/25 border border-emerald-400/40 text-[10.5px] text-emerald-100 hover:bg-emerald-500/35 transition cursor-pointer"
                    >
                      🎉 提前打卡完成
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleStopFocus(false)}
                      className="py-1.5 px-2.5 rounded-lg bg-rose-500/20 border border-rose-400/35 text-[10.5px] text-rose-100 hover:bg-rose-500/30 transition cursor-pointer"
                    >
                      停止
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleStartFocus(25, '25分钟番茄专注')}
                      className="py-2 px-2.5 rounded-xl bg-gradient-to-br from-indigo-500/30 to-sky-500/25 border border-sky-300/40 text-left hover:brightness-110 transition cursor-pointer"
                    >
                      <div className="text-[11px] font-semibold text-white flex items-center gap-1">
                        <Play className="w-3 h-3 text-sky-300" />
                        <span>25 分钟专注</span>
                      </div>
                      <div className="text-[9.5px] text-indigo-200/75">经典番茄节拍</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleStartFocus(45, '45分钟深度冲刺')}
                      className="py-2 px-2.5 rounded-xl bg-gradient-to-br from-purple-500/30 to-pink-500/25 border border-purple-300/40 text-left hover:brightness-110 transition cursor-pointer"
                    >
                      <div className="text-[11px] font-semibold text-white flex items-center gap-1">
                        <Play className="w-3 h-3 text-pink-300" />
                        <span>45 分钟深度</span>
                      </div>
                      <div className="text-[9.5px] text-indigo-200/75">编码/写作心流</div>
                    </button>
                  </div>
                  <p className="text-[9.5px] text-indigo-300/70 px-1">
                    专注期间 {config.petName} 会安静陪伴不乱跑，完成后放星光礼花庆祝 ✨
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Sub-Tab 4: Starlight Mini-Games & Free Flight */}
          {actionDrawerTab === 'games' && (
            <div className="space-y-1.5">
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={playingMiniGame}
                  onClick={() => void handlePlayMiniGame('rps')}
                  className="p-2 rounded-xl bg-gradient-to-br from-amber-500/25 to-pink-500/25 border border-amber-300/40 hover:brightness-115 text-left transition cursor-pointer disabled:opacity-50 space-y-0.5"
                >
                  <div className="text-[11px] font-semibold text-white">✊ 星光猜拳</div>
                  <div className="text-[9.5px] text-indigo-200/80">气泡内一键出拳对决</div>
                </button>
                <button
                  type="button"
                  disabled={playingMiniGame}
                  onClick={() => void handlePlayMiniGame('fortune')}
                  className="p-2 rounded-xl bg-gradient-to-br from-indigo-500/28 to-purple-500/28 border border-purple-300/45 hover:brightness-115 text-left transition cursor-pointer disabled:opacity-50 space-y-0.5"
                >
                  <div className="text-[11px] font-semibold text-white">🔮 今日星光运势</div>
                  <div className="text-[9.5px] text-indigo-200/80">抽双子星签 + 幸运提示</div>
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActionPopoverOpen(false);
                  void bridge.commandWorld?.('fly_anywhere');
                }}
                className="w-full py-1.5 px-2.5 rounded-xl bg-indigo-950/65 border border-sky-300/35 text-[10.5px] font-medium text-sky-100 hover:bg-sky-500/25 transition cursor-pointer"
              >
                🦋 让 {config.petName} 自由飞一圈
              </button>
              <p className="text-[9.5px] text-indigo-300/70 px-1">
                提示：试试轻轻挠下巴、双击触发星光魔术，或鼠标绕着她转圈圈 💫
              </p>
            </div>
          )}
        </div>
      )}

      {/* 5c. Real Multi-Silhouette Wardrobe Popover (8 Real Outfits + Universal Accessories) */}
      {wardrobePopoverOpen && (
        <div
          ref={wardrobePopoverRef}
          role="dialog"
          data-pet-popover="true"
          onPointerDown={(e) => e.stopPropagation()}
          onWheel={(e) => e.stopPropagation()}
          className={`absolute bottom-14 left-1/2 -translate-x-1/2 z-30 w-[min(calc(100%-8px),376px)] overflow-y-auto overflow-x-hidden starlight-scroll starlight-glass rounded-2xl animate-popover-in space-y-1.5 ${
            isCompactStage ? 'p-1.5' : 'p-2'
          } ${
            mode === 'pet' ? 'max-h-[66vh]' : 'max-h-[74vh]'
          }`}
        >
          <div className="flex items-center justify-between px-1">
            <span className="text-[10.5px] font-semibold text-indigo-200 flex items-center gap-1.5">
              <Shirt className="w-3.5 h-3.5 text-pink-300" />
              星光真实衣橱 ({wardrobeManifest.outfits.length} 套实装)
            </span>
            <button
              type="button"
              onClick={() => setWardrobePopoverOpen(false)}
              className="text-indigo-300/75 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* 1-Click Autonomous Contextual Outfit Surprise + Toggle */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleAutonomousOutfitPick}
              className="flex-1 min-w-[110px] py-1.5 px-2 rounded-xl bg-gradient-to-r from-indigo-500/35 via-purple-500/35 to-pink-500/30 border border-purple-300/45 text-[10px] font-semibold text-white hover:brightness-115 transition cursor-pointer whitespace-nowrap truncate"
            >
              🎲 让 {config.petName} 自己挑一套
            </button>
            <label className="inline-flex items-center gap-1 px-2 py-1.5 rounded-xl bg-indigo-950/65 border border-indigo-200/15 text-[10px] text-indigo-100 cursor-pointer shrink-0">
              <span>✨ 自主换装</span>
              <input
                type="checkbox"
                checked={Boolean(config.autoOutfitEnabled)}
                onChange={(e) => handleToggleAutoOutfit(e.target.checked)}
                className="accent-purple-400 rounded"
              />
            </label>
          </div>

          {/* Wave 12: Separate 3-Stage Footwear Control Pill (Shoes vs Socks vs Barefoot — NEVER changes her dress!) */}
          <div className="p-1.5 rounded-xl bg-indigo-950/60 border border-indigo-200/12 space-y-1">
            {!BAREFOOT_OUTFIT_IDS.has(effectiveOutfitId) ? (
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { id: 'shod', label: '👟 穿鞋', compactLabel: '👟穿鞋' },
                    { id: 'socks_only', label: '🧦 只穿袜', compactLabel: '🧦只穿袜' },
                    { id: 'barefoot', label: '🦶 赤足', compactLabel: '🦶赤足' },
                  ] as const
                ).map((stage) => {
                  const active = activeFootwearState === stage.id;
                  return (
                    <button
                      key={stage.id}
                      type="button"
                      onClick={() => {
                        const prevFw = activeFootwearState;
                        if (prevFw === stage.id) return;
                        setOutfitFootwearState(effectiveOutfitId, stage.id);
                        const r = cachedCanvasRectRef.current;
                        const fx = r ? r.width * 0.54 : 170;
                        const fy = r ? r.height * 0.84 : 400;
                        if (stage.id === 'socks_only' && prevFw === 'shod') {
                          spawnFootwearPopVfx('shoe_off', fx, fy, effectiveOutfitId, 1);
                          showLocalTactileBubble(
                            OUTFIT_SHOE_OFF_LINES[effectiveOutfitId] ?? '小鞋子脱掉啦~ 只剩袜子好软乎喵 🧦',
                            'shy',
                            'sparkle',
                            { x: fx, y: fy }
                          );
                        } else if (stage.id === 'barefoot') {
                          spawnFootwearPopVfx('sock_off', fx, fy, effectiveOutfitId, 1);
                          showLocalTactileBubble(
                            OUTFIT_SOCK_OFF_LINES[effectiveOutfitId] ?? '唔哇…光着小脚丫好害羞啦 🦶///',
                            'shy',
                            'blush',
                            { x: fx, y: fy }
                          );
                        } else {
                          spawnFootwearPopVfx('put_on', fx, fy, effectiveOutfitId, 1);
                          showLocalTactileBubble(
                            stage.id === 'shod'
                              ? '呼~ 帮我把鞋子穿回去啦，谢谢主人喵 👟✨'
                              : '唔~ 先把暖乎乎的袜子套回去了喵 🧦✨',
                            'happy',
                            'sparkle',
                            { x: fx, y: fy }
                          );
                        }
                      }}
                      className={`${
                        isCompactStage
                          ? 'py-1 px-0.5 text-[8px]'
                          : 'py-1 px-1.5 text-[9.5px]'
                      } min-w-0 overflow-hidden truncate rounded-lg border font-medium transition cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-gradient-to-r from-pink-500/30 to-purple-500/30 border-pink-300/55 text-white shadow-[0_0_8px_rgba(244,114,182,0.28)]'
                          : 'bg-indigo-950/65 border-indigo-200/12 text-indigo-300/85 hover:bg-indigo-500/20'
                      }`}
                    >
                      {isCompactStage ? stage.compactLabel : stage.label}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex items-center justify-between px-1 text-[9.5px] text-purple-200">
                <span>🦶 原生赤足装扮</span>
                <span className="text-[8.5px] text-pink-300/85">光脚丫踩星海 ✨</span>
              </div>
            )}
            <p className="text-[8.5px] text-indigo-300/75 px-0.5 leading-snug">
              💡 也可直接在脚部下拉脱鞋/脱袜、上拉穿回，或扯衣角/尾巴/猫耳/发卡
            </p>
          </div>

          <div className={`grid gap-1.5 ${stageWidth < 245 && mode === 'pet' ? 'grid-cols-1' : 'grid-cols-2'}`}>
            {wardrobeManifest.outfits.map((outfit) => {
              const active = effectiveOutfitId === outfit.id;
              const thumbSrc = outfit.thumbnail || outfit.texturePath || './characters/ai-gemini/avatar.png';
              return (
                <button
                  key={outfit.id}
                  type="button"
                  onClick={() => handleSelectOutfit(outfit.id)}
                  className={`p-1.5 rounded-xl border text-left transition cursor-pointer flex items-center gap-2 ${
                    active
                      ? 'bg-gradient-to-br from-indigo-500/35 to-purple-500/30 border-purple-300/60 text-white shadow-[0_0_12px_rgba(183,148,246,0.3)]'
                      : 'bg-indigo-950/55 border-indigo-200/12 text-indigo-200/90 hover:bg-indigo-500/20'
                  }`}
                >
                  <div className="w-9 h-11 rounded-lg bg-[#141830]/90 border border-indigo-200/20 overflow-hidden shrink-0 flex items-center justify-center p-0.5">
                    <img
                      src={thumbSrc}
                      alt={outfit.nameZh}
                      className="w-full h-full object-contain"
                      loading="lazy"
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-1">
                      <span className="text-[10.5px] font-semibold truncate">{outfit.nameZh}</span>
                      {active && (
                        <span className="w-1.5 h-1.5 rounded-full bg-pink-400 shrink-0 shadow-[0_0_6px_#f472b6]" />
                      )}
                    </div>
                    <div className="text-[8.5px] text-indigo-300/80 truncate">
                      {outfit.sceneHint || outfit.tagline || outfit.name}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Toggleable Live2D & Real-Outfit Accessories (works across ALL 8 outfits & 21 poses!) */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[9.5px] text-indigo-300/80 px-1">
              <span>✨ 全套装通用 · 星光配饰 ({wardrobeManifest.accessories.length})</span>
              <span className="text-[8.5px] text-emerald-300/80">全8装扮生效</span>
            </div>
            <div className={`grid gap-1 ${isCompactStage ? 'grid-cols-2' : 'grid-cols-3'}`}>
              {wardrobeManifest.accessories.map((acc) => {
                const enabled = Boolean(wardrobeState.accessories[acc.partId]);
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => handleToggleAccessory(acc.partId)}
                    title={acc.description || acc.nameZh}
                    className={`inline-flex items-center gap-1 px-1.5 py-1 rounded-lg border text-[9.5px] font-medium transition cursor-pointer min-w-0 ${
                      enabled
                        ? 'bg-pink-500/25 border-pink-300/45 text-white'
                        : 'bg-indigo-950/55 border-indigo-200/12 text-indigo-300/80 hover:bg-indigo-500/15'
                    }`}
                  >
                    <span className="shrink-0">{acc.icon || '✦'}</span>
                    <span className="truncate">{acc.nameZh}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 5d. Compact Hover Dock Voice & Dual-Channel Volume Mini-Popover */}
      {voicePopoverOpen && (
        <div
          ref={voicePopoverRef}
          role="dialog"
          data-pet-popover="true"
          onPointerDown={(e) => e.stopPropagation()}
          onWheel={(e) => e.stopPropagation()}
          className={`absolute bottom-14 left-1/2 -translate-x-1/2 z-30 w-[min(calc(100%-8px),288px)] overflow-y-auto overflow-x-hidden starlight-scroll starlight-glass rounded-2xl animate-popover-in space-y-2 ${
            isCompactStage ? 'p-2' : 'p-2.5'
          }`}
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[10.5px] font-semibold text-indigo-100 flex items-center gap-1.5 truncate">
              {isVoiceMuted ? (
                <VolumeX className="w-3.5 h-3.5 text-rose-300 shrink-0" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-sky-300 shrink-0" />
              )}
              <span className="truncate">双通道语音控制</span>
            </span>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => void handleToggleTts()}
                className={`px-1.5 py-0.5 rounded-md border text-[9px] font-medium transition cursor-pointer ${
                  config.ttsMode === 'off'
                    ? 'bg-emerald-500/25 border-emerald-400/40 text-emerald-100 hover:bg-emerald-500/35'
                    : 'bg-rose-500/20 border-rose-400/35 text-rose-200 hover:bg-rose-500/30'
                }`}
              >
                {config.ttsMode === 'off' ? '🔊 开启' : '🔇 静音'}
              </button>
              <button
                type="button"
                onClick={() => setVoicePopoverOpen(false)}
                className="text-indigo-300/75 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Master Volume */}
          <div className="space-y-1 px-0.5">
            <div className="flex items-center justify-between text-[9.5px]">
              <span className="text-indigo-200/90 font-medium">🎚️ 总音量</span>
              <span className="font-mono-num text-indigo-100">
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
              onChange={(e) => void handlePatchVoiceConfig({ ttsVolume: Number(e.target.value) })}
              className="starlight-slider disabled:opacity-40"
            />
          </div>

          {/* Built-in Local MP3 Channel */}
          <div className="p-1.5 rounded-xl bg-indigo-950/60 border border-indigo-200/12 space-y-1">
            <div className="flex items-center justify-between gap-1 text-[9.5px]">
              <label className="inline-flex items-center gap-1.5 text-indigo-100 font-medium cursor-pointer min-w-0">
                <input
                  type="checkbox"
                  checked={config.ttsBuiltinEnabled !== false}
                  disabled={config.ttsMode === 'off'}
                  onChange={(e) =>
                    void handlePatchVoiceConfig({ ttsBuiltinEnabled: e.target.checked })
                  }
                  className="accent-sky-400 rounded shrink-0"
                />
                <span className="truncate">🎵 内置本地语音</span>
              </label>
              <span className="font-mono-num text-[9px] text-sky-200/90 shrink-0">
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
              onChange={(e) =>
                void handlePatchVoiceConfig({ ttsBuiltinVolume: Number(e.target.value) })
              }
              className="starlight-slider disabled:opacity-40"
            />
          </div>

          {/* Real-time LLM Fish Audio Channel */}
          <div className="p-1.5 rounded-xl bg-indigo-950/60 border border-indigo-200/12 space-y-1">
            <div className="flex items-center justify-between gap-1 text-[9.5px]">
              <label className="inline-flex items-center gap-1.5 text-indigo-100 font-medium cursor-pointer min-w-0">
                <input
                  type="checkbox"
                  checked={config.ttsRealtimeEnabled !== false}
                  disabled={config.ttsMode === 'off'}
                  onChange={(e) =>
                    void handlePatchVoiceConfig({ ttsRealtimeEnabled: e.target.checked })
                  }
                  className="accent-pink-400 rounded shrink-0"
                />
                <span className="truncate">🗣️ 实时 LLM 语音</span>
              </label>
              <span className="font-mono-num text-[9px] text-pink-200/90 shrink-0">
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
              onChange={(e) =>
                void handlePatchVoiceConfig({ ttsRealtimeVolume: Number(e.target.value) })
              }
              className="starlight-slider disabled:opacity-40"
            />
          </div>
        </div>
      )}

      {/* 6. Refined Minimal Hover Action Dock */}
      <div
        ref={dockRef}
        data-interactive-ui="true"
        onPointerDown={(e) => e.stopPropagation()}
        onWheel={(e) => e.stopPropagation()}
        onMouseEnter={() => {
          markActiveInteraction();
          if (hoverHideTimerRef.current !== null) {
            window.clearTimeout(hoverHideTimerRef.current);
            hoverHideTimerRef.current = null;
          }
          setDockVisible(true);
        }}
        className={`absolute bottom-2.5 left-1/2 -translate-x-1/2 z-20 transition-all duration-200 ${
          showDock
            ? 'opacity-100 translate-y-0 pointer-events-auto'
            : 'opacity-0 translate-y-2 pointer-events-none'
        }`}
      >
        <div
          className="starlight-glass rounded-full px-2 py-1.5 flex items-center gap-0.5"
          style={
            dockScale < 0.995
              ? {
                  transform: `scale(${dockScale.toFixed(3)})`,
                  transformOrigin: 'bottom center',
                }
              : undefined
          }
        >
          <DockButton
            icon={<MessageCircle className="w-3.5 h-3.5" />}
            label="对话"
            onClick={() => handleOpenConsole('chat')}
          />
          <DockButton
            icon={<Eye className="w-3.5 h-3.5" />}
            label="看屏幕"
            onClick={() => void handleObserveScreen()}
          />
          <DockButton
            icon={<Smile className="w-3.5 h-3.5" />}
            label="表情"
            active={exprPopoverOpen}
            onClick={() => {
              markActiveInteraction();
              setActionPopoverOpen(false);
              setWardrobePopoverOpen(false);
              setVoicePopoverOpen(false);
              setExprPopoverOpen((v) => !v);
            }}
          />
          <DockButton
            icon={<Zap className="w-3.5 h-3.5 text-amber-300" />}
            label="互动（20动作 / 投喂零食 / 番茄钟 / 小游戏）"
            active={actionPopoverOpen || activeAction !== null}
            onClick={() => {
              markActiveInteraction();
              setExprPopoverOpen(false);
              setWardrobePopoverOpen(false);
              setVoicePopoverOpen(false);
              setActionPopoverOpen((v) => !v);
            }}
          />
          <DockButton
            icon={<Shirt className="w-3.5 h-3.5 text-pink-300" />}
            label="换装衣橱"
            active={wardrobePopoverOpen}
            accent="pink"
            onClick={() => {
              markActiveInteraction();
              setExprPopoverOpen(false);
              setActionPopoverOpen(false);
              setVoicePopoverOpen(false);
              setWardrobePopoverOpen((v) => !v);
            }}
          />
          <DockButton
            icon={<Brain className="w-3.5 h-3.5" />}
            label="共享记忆"
            active={config.sharedMemoryEnabled}
            onClick={() => handleOpenConsole('memory')}
          />
          <div className="w-px h-4 bg-indigo-200/15 mx-0.5" />
          <DockButton
            icon={
              isVoiceMuted ? (
                <VolumeX className="w-3.5 h-3.5 text-rose-300/85" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-sky-300" />
              )
            }
            label={isVoiceMuted ? '语音已静音（点击打开音量与双通道开关）' : '语音与双通道音量控制'}
            active={voicePopoverOpen}
            onClick={() => {
              markActiveInteraction();
              setExprPopoverOpen(false);
              setActionPopoverOpen(false);
              setWardrobePopoverOpen(false);
              setVoicePopoverOpen((v) => !v);
            }}
          />
          <DockButton
            icon={<EyeOff className="w-3.5 h-3.5" />}
            label={config.privacyBlindfold ? '摘下眼罩' : '遮眼隐私'}
            active={config.privacyBlindfold}
            accent="pink"
            onClick={() => void handleTogglePrivacy()}
          />
          <DockButton
            icon={<Layers className="w-3.5 h-3.5" />}
            label="Live2D 检视"
            active={inspectorOpen}
            onClick={() => setInspectorOpen(!inspectorOpen)}
          />
          <DockButton
            icon={<Settings className="w-3.5 h-3.5" />}
            label="设置"
            onClick={() => handleOpenConsole('settings')}
          />
        </div>
      </div>

      {/* 7. Browser Fallback Right-Click Quick Context Menu */}
      {browserMenu && !isElectron && (
        <div
          ref={contextMenuRef}
          role="menu"
          data-pet-popover="true"
          onPointerDown={(e) => e.stopPropagation()}
          onWheel={(e) => e.stopPropagation()}
          style={{ left: browserMenu.x, top: browserMenu.y }}
          className="absolute z-40 w-44 starlight-glass rounded-xl p-1.5 text-xs text-indigo-100 animate-popover-in"
        >
          <button
            type="button"
            onClick={() => handleOpenConsole('chat')}
            className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-indigo-500/25 flex items-center gap-2 cursor-pointer"
          >
            <MessageCircle className="w-3.5 h-3.5 text-indigo-300" /> 打开聊天控制台
          </button>
          <button
            type="button"
            onClick={() => void handleObserveScreen()}
            className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-indigo-500/25 flex items-center gap-2 cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5 text-sky-300" /> 让 Gemini娘 看屏幕
          </button>
          <button
            type="button"
            onClick={() => {
              setBrowserMenu(null);
              setExprPopoverOpen(false);
              setVoicePopoverOpen(false);
              setActionPopoverOpen(true);
            }}
            className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-indigo-500/25 flex items-center gap-2 cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5 text-amber-300" /> 播放专属动作 ({ACTION_CATALOG.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setBrowserMenu(null);
              setActionPopoverOpen(false);
              setVoicePopoverOpen(false);
              setExprPopoverOpen(true);
            }}
            className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-indigo-500/25 flex items-center gap-2 cursor-pointer"
          >
            <Smile className="w-3.5 h-3.5 text-amber-300" /> 切换表情
          </button>
          <button
            type="button"
            onClick={() => {
              setBrowserMenu(null);
              setExprPopoverOpen(false);
              setActionPopoverOpen(false);
              setVoicePopoverOpen(false);
              setWardrobePopoverOpen(true);
            }}
            className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-indigo-500/25 flex items-center gap-2 cursor-pointer"
          >
            <Shirt className="w-3.5 h-3.5 text-pink-300" /> 主题换装衣橱
          </button>
          <button
            type="button"
            onClick={() => {
              setBrowserMenu(null);
              void handleTogglePrivacy();
            }}
            className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-indigo-500/25 flex items-center gap-2 cursor-pointer"
          >
            <EyeOff className="w-3.5 h-3.5 text-pink-300" />
            {config.privacyBlindfold ? '关闭遮眼隐私' : '开启遮眼隐私'}
          </button>
          <div className="my-1 border-t border-indigo-200/15" />
          <div className="px-2 py-1 space-y-1">
            <div className="text-[10px] text-indigo-300/75 font-medium">星光飞行与多姿态</div>
            <div className="grid grid-cols-2 gap-1">
              {(
                [
                  { cmd: 'home_corner', label: '🧍 站立' },
                  { cmd: 'fly_anywhere', label: '🦋 自由去飞' },
                  { cmd: 'ceiling_swing', label: '🎠 顶边荡秋千' },
                  { cmd: 'goofy_tease', label: '😜 搞怪卖萌' },
                  { cmd: 'sneak_nap', label: '🤫 偷摸小睡' },
                  { cmd: 'taskbar_daydream', label: '☁️ 任务栏发呆' },
                  { cmd: 'window_hop', label: '🦘 跨窗跳' },
                  { cmd: 'float_hover', label: '✨ 失重漂浮' },
                  { cmd: 'sit_window', label: '🪑 坐窗口顶' },
                  { cmd: 'window_loli_sit', label: '🪟 窗沿萝莉坐' },
                  { cmd: 'bottom_loli_sit', label: '🎀 底边萝莉坐' },
                  { cmd: 'loli_sit_barefoot', label: '🦶 底边赤足坐' },
                  { cmd: 'stretch_cat', label: '🙆 伸懒腰' },
                  { cmd: 'peek_window', label: '👀 侧扒' },
                  { cmd: 'watch_top', label: '🫶 趴窗顶' },
                  { cmd: 'sleep_nap', label: '💤 打盹' },
                  { cmd: 'wave_cheer', label: '👋 招手' },
                  { cmd: 'tea_snack', label: '🧋 下午茶' },
                  { cmd: 'study_read', label: '📖 记笔记' },
                ] as const
              ).map((p) => (
                <button
                  key={p.cmd}
                  type="button"
                  onClick={() => {
                    setBrowserMenu(null);
                    void bridge.commandWorld?.(p.cmd);
                  }}
                  className="px-1.5 py-1 rounded-md bg-indigo-950/70 hover:bg-indigo-500/30 text-[10px] text-left cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-1 pt-0.5">
              <button
                type="button"
                onClick={() => {
                  setBrowserMenu(null);
                  void handlePlayMiniGame('rps');
                }}
                className="px-1.5 py-1 rounded-md bg-amber-500/20 hover:bg-amber-500/35 text-[10px] text-amber-100 text-left cursor-pointer"
              >
                ✊ 星光猜拳
              </button>
              <button
                type="button"
                onClick={() => {
                  setBrowserMenu(null);
                  void handlePlayMiniGame('fortune');
                }}
                className="px-1.5 py-1 rounded-md bg-purple-500/20 hover:bg-purple-500/35 text-[10px] text-purple-100 text-left cursor-pointer"
              >
                🔮 今日运势
              </button>
            </div>
          </div>
          <div className="my-1 border-t border-indigo-200/15" />
          <button
            type="button"
            onClick={() => {
              setBrowserMenu(null);
              setInspectorOpen(!inspectorOpen);
            }}
            className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-indigo-500/25 flex items-center gap-2 cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5 text-purple-300" /> Live2D {manifest?.parts.length ?? 47} 部件检视
          </button>
          <button
            type="button"
            onClick={() => {
              setBrowserMenu(null);
              setZoom(1.0);
              setPanX(0);
              setPanY(-0.02);
            }}
            className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-indigo-500/25 flex items-center gap-2 text-indigo-300 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" /> 重置位置与缩放
          </button>
        </div>
      )}

      {/* 8. Floating Studio Inspector Panel */}
      {inspectorOpen && (
        <div
          ref={inspectorWrapRef}
          role="dialog"
          data-pet-popover="true"
          onWheel={(e) => e.stopPropagation()}
          className="absolute top-3 right-3 bottom-3 z-40 w-[min(92%,340px)] flex"
        >
          <StudioInspector
            open={inspectorOpen}
            onClose={() => setInspectorOpen(false)}
            pack={pack}
            parts={(manifest?.parts ?? []) as Live2DPartMeta[]}
            partVisibility={partVisibility}
            onTogglePart={(partId) =>
              setPartVisibility((prev) => ({ ...prev, [partId]: !(prev[partId] ?? true) }))
            }
            onShowAllParts={() => {
              const next: Record<string, boolean> = {};
              for (const p of manifest?.parts ?? []) next[p.id] = true;
              setPartVisibility(next);
            }}
            activeExpression={activeExpression}
            expressionLocked={expressionLocked}
            onSelectExpression={(id, lock) => handleSelectQuickExpression(id, lock)}
            onReleaseExpressionLock={() => {
              setExpressionLocked(false);
              lifeRef.current?.setExpression('default', 2);
            }}
            activeAction={activeAction}
            onPlayAction={(id) => handlePlayAction(id)}
            manualVowel={manualVowel}
            onSelectVowel={setManualVowel}
            manualAngleX={manualAngleX}
            manualAngleY={manualAngleY}
            onChangeHeadAngle={(ax, ay) => {
              setManualAngleX(ax);
              setManualAngleY(ay);
            }}
            showWireframe={showWireframe}
            showPivots={showPivots}
            showBounds={showBounds}
            onToggleWireframe={() => setShowWireframe((v) => !v)}
            onTogglePivots={() => setShowPivots((v) => !v)}
            onToggleBounds={() => setShowBounds((v) => !v)}
            className="w-full h-full"
          />
        </div>
      )}
    </div>
  );
};

interface DockButtonProps {
  icon: React.ReactNode;
  label: string;
  active?: boolean;
  accent?: 'indigo' | 'pink';
  onClick: () => void;
}

const DockButton: React.FC<DockButtonProps> = ({
  icon,
  label,
  active = false,
  accent = 'indigo',
  onClick,
}) => {
  const activeStyle =
    accent === 'pink'
      ? 'bg-pink-500/30 text-pink-100 border-pink-400/45 shadow-[0_0_12px_rgba(236,72,153,0.35)]'
      : 'bg-indigo-500/30 text-white border-indigo-300/45 shadow-[0_0_12px_rgba(139,149,246,0.3)]';
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      className={`w-7 h-7 rounded-full flex items-center justify-center border transition cursor-pointer ${
        active
          ? activeStyle
          : 'border-transparent text-indigo-200/85 hover:text-white hover:bg-indigo-400/20'
      }`}
    >
      {icon}
    </button>
  );
};
