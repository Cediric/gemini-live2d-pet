import type { HitZoneId } from './types';

export const GEMINI_RIG_WIDTH = 1152;
export const GEMINI_RIG_HEIGHT = 1536;

export interface RigRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface UvRect {
  u: number;
  v: number;
  w: number;
  h: number;
}

/**
 * Structural subset of PoseFaceAnchor (from PoseMeshRenderer / poses.json / outfits.json)
 * used to dynamically align face & head hit-zone UV boxes to every pose and outfit.
 */
export interface PoseFaceAnchorLike {
  eyeCenterX: number;
  eyeCenterY: number;
  headTopY: number;
  faceWidth: number;
  neckY: number;
  bodyCenterX?: number;
  bodyCenterY?: number;
}

export interface HitZoneRigBox {
  zone: HitZoneId;
  rect: RigRect;
}

export interface HitZoneUvBox {
  zone: HitZoneId;
  rect: UvRect;
}

export interface RigViewportMetrics {
  canvasWidth: number;
  canvasHeight: number;
  rect: DOMRect;
  zoom: number;
  panX: number;
  panY: number;
}

export interface RigPoint {
  x: number;
  y: number;
}

export interface HitZoneMeta {
  id: HitZoneId;
  labelZh: string;
  anchor: RigPoint;
  debugColor: string;
}

export const HIT_ZONE_META: Record<HitZoneId, HitZoneMeta> = {
  star_pin: { id: 'star_pin', labelZh: '星芒发卡', anchor: { x: 660, y: 195 }, debugColor: '#fbbf24' },
  ears: { id: 'ears', labelZh: '猫耳', anchor: { x: 572, y: 148 }, debugColor: '#f472b6' },
  head: { id: 'head', labelZh: '头顶', anchor: { x: 560, y: 185 }, debugColor: '#a78bfa' },
  nose: { id: 'nose', labelZh: '鼻尖', anchor: { x: 576, y: 294 }, debugColor: '#fb7185' },
  mouth: { id: 'mouth', labelZh: '嘴唇', anchor: { x: 589, y: 318 }, debugColor: '#f43f5e' },
  cheek: { id: 'cheek', labelZh: '脸颊', anchor: { x: 539, y: 310 }, debugColor: '#fda4af' },
  chin: { id: 'chin', labelZh: '下巴', anchor: { x: 587, y: 348 }, debugColor: '#fdba74' },
  arms: { id: 'arms', labelZh: '胳膊', anchor: { x: 720, y: 475 }, debugColor: '#38bdf8' },
  hands: { id: 'hands', labelZh: '小手', anchor: { x: 870, y: 490 }, debugColor: '#22d3ee' },
  chest: { id: 'chest', labelZh: '胸口', anchor: { x: 556, y: 440 }, debugColor: '#e879f9' },
  belly: { id: 'belly', labelZh: '小肚子', anchor: { x: 550, y: 550 }, debugColor: '#c084fc' },
  body: { id: 'body', labelZh: '身体', anchor: { x: 545, y: 700 }, debugColor: '#818cf8' },
  tail: { id: 'tail', labelZh: '猫尾', anchor: { x: 395, y: 1060 }, debugColor: '#60a5fa' },
  thigh: { id: 'thigh', labelZh: '大腿', anchor: { x: 545, y: 900 }, debugColor: '#34d399' },
  calf: { id: 'calf', labelZh: '小腿', anchor: { x: 535, y: 1120 }, debugColor: '#4ade80' },
  feet: { id: 'feet', labelZh: '小脚丫', anchor: { x: 546, y: 1358 }, debugColor: '#a3e635' },
};

/**
 * Empirically measured against composited public/characters/ai-gemini/rig.json (1152 x 1536).
 * Ordered strictly by hit priority (smallest signature features first -> limbs/legs/tail -> torso fallback).
 */
export const RIG_HIT_ZONE_BOXES: readonly HitZoneRigBox[] = [
  // Signature hair / ears / face features
  { zone: 'star_pin', rect: { x: 618, y: 148, w: 84, h: 96 } },
  { zone: 'ears', rect: { x: 440, y: 148, w: 76, h: 88 } }, // viewer-left cat ear (head tilted CCW)
  { zone: 'ears', rect: { x: 590, y: 88, w: 92, h: 90 } },  // viewer-right cat ear
  { zone: 'nose', rect: { x: 560, y: 280, w: 32, h: 28 } },
  { zone: 'mouth', rect: { x: 566, y: 304, w: 46, h: 28 } },
  { zone: 'cheek', rect: { x: 514, y: 292, w: 48, h: 42 } }, // viewer-left cheek
  { zone: 'cheek', rect: { x: 604, y: 274, w: 50, h: 46 } }, // viewer-right cheek
  { zone: 'chin', rect: { x: 548, y: 332, w: 78, h: 36 } },
  { zone: 'head', rect: { x: 472, y: 125, w: 176, h: 136 } },
  // Hands (both cheek-pointing left hand & outstretched right hand)
  { zone: 'hands', rect: { x: 454, y: 330, w: 104, h: 82 } },
  { zone: 'hands', rect: { x: 806, y: 442, w: 138, h: 98 } },
  // Upper & mid torso (exact jacket bust vs bare midriff tummy!)
  { zone: 'chest', rect: { x: 492, y: 382, w: 130, h: 120 } },
  { zone: 'belly', rect: { x: 480, y: 502, w: 140, h: 96 } },
  // Arms & sleeves
  { zone: 'arms', rect: { x: 358, y: 378, w: 134, h: 208 } },
  { zone: 'arms', rect: { x: 636, y: 362, w: 194, h: 312 } },
  // Feet (standing left shoe + raised right shoe)
  { zone: 'feet', rect: { x: 482, y: 1285, w: 128, h: 148 } },
  { zone: 'feet', rect: { x: 630, y: 1185, w: 122, h: 152 } },
  // Calves / loose socks
  { zone: 'calf', rect: { x: 465, y: 1000, w: 124, h: 285 } },
  { zone: 'calf', rect: { x: 575, y: 990, w: 145, h: 200 } },
  // Thighs (skirt hem y=805 -> knees y=1000)
  { zone: 'thigh', rect: { x: 446, y: 805, w: 195, h: 195 } },
  // Fluffy cat tail (outer sweep + behind-thigh curve)
  { zone: 'tail', rect: { x: 316, y: 935, w: 175, h: 278 } },
  { zone: 'tail', rect: { x: 590, y: 815, w: 80, h: 145 } },
  // Skirt / torso fallback box (for debug overlay visualization)
  { zone: 'body', rect: { x: 345, y: 598, w: 390, h: 207 } },
];

function inRigRect(x: number, y: number, r: RigRect): boolean {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

function inUvRect(u: number, v: number, r: UvRect): boolean {
  return u >= r.u && u <= r.u + r.w && v >= r.v && v <= r.v + r.h;
}

/**
 * Exact inverse of Live2DWebGLRenderer's vertex shader projection
 * (fallback when renderer.clientPointToRigCoords is unavailable).
 */
export function clientToRigPoint(
  clientX: number,
  clientY: number,
  metrics: RigViewportMetrics
): RigPoint | null {
  const { rect, canvasWidth, canvasHeight, zoom, panX, panY } = metrics;
  if (rect.width <= 0 || rect.height <= 0 || zoom <= 0.001) return null;

  const modelAspect = canvasWidth / canvasHeight;
  const viewAspect = rect.width / rect.height;
  const sx = viewAspect > modelAspect ? modelAspect / viewAspect : 1;
  const sy = viewAspect > modelAspect ? 1 : viewAspect / modelAspect;

  const clipX = ((clientX - rect.left) / rect.width) * 2 - 1;
  const clipY = 1 - ((clientY - rect.top) / rect.height) * 2;

  const normX = (clipX - panX) / (sx * zoom);
  const normY = -((clipY - panY) / (sy * zoom));

  return {
    x: (normX + 1) * 0.5 * canvasWidth,
    y: (normY + 1) * 0.5 * canvasHeight,
  };
}

/**
 * Forward projection from rig pixels (1152 x 1536) into canvas-local CSS pixels.
 */
export function rigToLocalPoint(
  rigX: number,
  rigY: number,
  metrics: RigViewportMetrics
): RigPoint {
  const { rect, canvasWidth, canvasHeight, zoom, panX, panY } = metrics;
  if (rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 };

  const modelAspect = canvasWidth / canvasHeight;
  const viewAspect = rect.width / rect.height;
  const sx = viewAspect > modelAspect ? modelAspect / viewAspect : 1;
  const sy = viewAspect > modelAspect ? 1 : viewAspect / modelAspect;

  const clipX = ((rigX / canvasWidth) * 2 - 1) * sx * zoom + panX;
  const clipY = -((rigY / canvasHeight) * 2 - 1) * sy * zoom + panY;

  return {
    x: (clipX + 1) * 0.5 * rect.width,
    y: (1 - clipY) * 0.5 * rect.height,
  };
}

/**
 * Classifies a rig-space point into one of Gemini娘's 16 calibrated anatomical hit zones.
 * Caller should check alpha opacity first so transparent pixels don't hit 'body'.
 */
export function classifyRigHitZone(rigX: number, rigY: number, isOpaque = true): HitZoneId | null {
  if (!isOpaque) return null;
  for (let i = 0; i < RIG_HIT_ZONE_BOXES.length; i++) {
    const entry = RIG_HIT_ZONE_BOXES[i];
    if (inRigRect(rigX, rigY, entry.rect)) {
      return entry.zone;
    }
  }
  return 'body';
}

export function getRigHitZoneDebugBoxes(): readonly HitZoneRigBox[] {
  return RIG_HIT_ZONE_BOXES;
}

// --- Calibrated Image-UV [0..1] x [0..1] 16-Zone Tables for all 21 Poses & 7 Custom Outfits ---

const FACE_ZONE_SET: ReadonlySet<HitZoneId> = new Set<HitZoneId>([
  'star_pin',
  'ears',
  'nose',
  'mouth',
  'chin',
  'cheek',
  'head',
]);

function clamp01(val: number): number {
  return Math.max(0, Math.min(1, val));
}

function makeUvRect(u0: number, v0: number, u1: number, v1: number): UvRect {
  const cu0 = clamp01(Math.min(u0, u1));
  const cv0 = clamp01(Math.min(v0, v1));
  const cu1 = clamp01(Math.max(u0, u1));
  const cv1 = clamp01(Math.max(v0, v1));
  return {
    u: Number(cu0.toFixed(4)),
    v: Number(cv0.toFixed(4)),
    w: Number(Math.max(0.012, cu1 - cu0).toFixed(4)),
    h: Number(Math.max(0.012, cv1 - cv0).toFixed(4)),
  };
}

/**
 * Dynamically derives the 7 head/face hit-zone boxes (`star_pin`, `ears`, `nose`,
 * `mouth`, `chin`, `cheek`, `head`) directly from the active asset's measured `faceAnchor`
 * (`poses.json` / `outfits.json`). Guarantees `nose`/`mouth`/`chin` sit dead-center on
 * facial landmarks and `chin` ends strictly at `neckY` with zero bleed onto upper chest.
 */
/**
 * Unwraps prefixed ProjectionMetrics asset keys returned by PoseMeshRenderer:
 * - `"pose:loli_sit_cozy_knit"` -> `"loli_sit_cozy_knit"`
 * - `"outfit:celestial_maid_socks:standing"` -> `"celestial_maid_socks"`
 * - raw pose/outfit IDs pass through unchanged.
 */
export function normalizeHitZoneAssetId(raw: string | null | undefined): string {
  if (!raw) return '';
  if (raw.startsWith('pose:')) {
    return raw.slice(5);
  }
  if (raw.startsWith('outfit:')) {
    const rest = raw.slice(7);
    const colonIdx = rest.indexOf(':');
    return colonIdx >= 0 ? rest.slice(0, colonIdx) : rest;
  }
  return raw;
}

function buildDynamicFaceBoxes(
  fa: PoseFaceAnchorLike,
  poseOrOutfitId: string
): HitZoneUvBox[] {
  const normId = normalizeHitZoneAssetId(poseOrOutfitId);
  const cx = fa.eyeCenterX;
  const eyeY = fa.eyeCenterY;
  const headTop = fa.headTopY;
  const neck = fa.neckY;
  const fw = Math.max(0.08, fa.faceWidth);
  const headH = Math.max(0.04, eyeY - headTop);
  const faceH = Math.max(0.045, neck - eyeY);

  const isSleep = normId.startsWith('sleep_curl');
  const isPeekRight = normId === 'peek_right';

  const noseTop = eyeY + faceH * 0.14;
  const noseBot = eyeY + faceH * 0.36;
  const mouthBot = eyeY + faceH * 0.65;
  const chinBot = neck; // strictly ends at neckY — never spills onto upper chest!

  const starPinBox: HitZoneUvBox = isPeekRight
    ? {
        zone: 'star_pin',
        rect: makeUvRect(
          cx - fw * 0.82,
          headTop - headH * 0.06,
          cx - fw * 0.22,
          eyeY - headH * 0.16
        ),
      }
    : isSleep
      ? {
          zone: 'star_pin',
          rect: makeUvRect(
            cx + fw * 0.12,
            headTop + headH * 0.08,
            cx + fw * 0.72,
            eyeY - headH * 0.12
          ),
        }
      : {
          zone: 'star_pin',
          rect: makeUvRect(
            cx + fw * 0.22,
            headTop - headH * 0.06,
            cx + fw * 0.82,
            eyeY - headH * 0.16
          ),
        };

  const earBoxes: HitZoneUvBox[] = isSleep
    ? [
        {
          zone: 'ears',
          rect: makeUvRect(
            cx - fw * 1.05,
            headTop + headH * 0.02,
            cx - fw * 0.42,
            headTop + headH * 0.68
          ),
        },
        {
          zone: 'ears',
          rect: makeUvRect(
            cx - fw * 0.35,
            headTop - headH * 0.42,
            cx + fw * 0.38,
            headTop + headH * 0.25
          ),
        },
      ]
    : [
        {
          zone: 'ears',
          rect: makeUvRect(
            cx - fw * 0.9,
            Math.max(0.01, headTop - headH * 0.36),
            cx - fw * 0.24,
            headTop + headH * 0.34
          ),
        },
        {
          zone: 'ears',
          rect: makeUvRect(
            cx + fw * 0.1,
            Math.max(0.01, headTop - headH * 0.46),
            cx + fw * 0.78,
            headTop + headH * 0.26
          ),
        },
      ];

  const noseBox: HitZoneUvBox = {
    zone: 'nose',
    rect: makeUvRect(cx - fw * 0.16, noseTop, cx + fw * 0.16, noseBot),
  };
  const mouthBox: HitZoneUvBox = {
    zone: 'mouth',
    rect: makeUvRect(cx - fw * 0.24, noseBot, cx + fw * 0.24, mouthBot),
  };
  const chinBox: HitZoneUvBox = {
    zone: 'chin',
    rect: makeUvRect(cx - fw * 0.34, mouthBot, cx + fw * 0.34, chinBot),
  };
  const leftCheekBox: HitZoneUvBox = {
    zone: 'cheek',
    rect: makeUvRect(cx - fw * 0.54, noseTop, cx - fw * 0.17, mouthBot + faceH * 0.04),
  };
  const rightCheekBox: HitZoneUvBox = {
    zone: 'cheek',
    rect: makeUvRect(cx + fw * 0.17, noseTop, cx + fw * 0.54, mouthBot + faceH * 0.04),
  };
  const headBox: HitZoneUvBox = {
    zone: 'head',
    rect: makeUvRect(cx - fw * 0.72, Math.max(0.01, headTop - headH * 0.05), cx + fw * 0.72, noseTop),
  };

  return [
    starPinBox,
    ...earBoxes,
    noseBox,
    mouthBox,
    chinBox,
    leftCheekBox,
    rightCheekBox,
    headBox,
  ];
}

// Default calibrated face boxes for 864x1152 standing poses/outfits (eyeY ~0.175, neckY ~0.251)
const DEFAULT_STANDING_FACE_BOXES: readonly HitZoneUvBox[] = buildDynamicFaceBoxes(
  {
    eyeCenterX: 0.503,
    eyeCenterY: 0.175,
    headTopY: 0.088,
    faceWidth: 0.145,
    neckY: 0.251,
  },
  'default'
);

// --- Per-Outfit Calibrated Body/Limb Boxes (All 7 Custom Outfits — tight on actual hands/arms/feet!) ---

const STARLIGHT_BAREFOOT_UV_BOXES: readonly HitZoneUvBox[] = [
  ...DEFAULT_STANDING_FACE_BOXES,
  { zone: 'hands', rect: { u: 0.36, v: 0.205, w: 0.072, h: 0.075 } }, // viewer-left cheek-pointing hand
  { zone: 'hands', rect: { u: 0.64, v: 0.45, w: 0.085, h: 0.09 } },   // viewer-right hanging hand
  { zone: 'chest', rect: { u: 0.415, v: 0.256, w: 0.155, h: 0.10 } },
  { zone: 'belly', rect: { u: 0.415, v: 0.356, w: 0.155, h: 0.084 } },
  { zone: 'arms', rect: { u: 0.335, v: 0.275, w: 0.09, h: 0.105 } },  // viewer-left bent arm
  { zone: 'arms', rect: { u: 0.57, v: 0.27, w: 0.105, h: 0.185 } },   // viewer-right angled arm
  { zone: 'feet', rect: { u: 0.43, v: 0.865, w: 0.09, h: 0.105 } },   // standing left bare foot + anklet
  { zone: 'feet', rect: { u: 0.55, v: 0.77, w: 0.105, h: 0.12 } },    // raised right bare foot!
  { zone: 'calf', rect: { u: 0.41, v: 0.71, w: 0.09, h: 0.155 } },    // left standing calf
  { zone: 'calf', rect: { u: 0.495, v: 0.68, w: 0.115, h: 0.09 } },   // right raised calf
  { zone: 'tail', rect: { u: 0.25, v: 0.62, w: 0.16, h: 0.21 } },
  { zone: 'thigh', rect: { u: 0.39, v: 0.56, w: 0.185, h: 0.15 } },
  { zone: 'body', rect: { u: 0.30, v: 0.44, w: 0.34, h: 0.12 } },
];

const STARLIGHT_HOODIE_UV_BOXES: readonly HitZoneUvBox[] = [
  ...DEFAULT_STANDING_FACE_BOXES,
  { zone: 'hands', rect: { u: 0.36, v: 0.21, w: 0.072, h: 0.072 } },
  { zone: 'hands', rect: { u: 0.655, v: 0.475, w: 0.09, h: 0.09 } },
  { zone: 'chest', rect: { u: 0.415, v: 0.258, w: 0.165, h: 0.115 } },
  { zone: 'belly', rect: { u: 0.405, v: 0.373, w: 0.175, h: 0.105 } },
  { zone: 'arms', rect: { u: 0.315, v: 0.275, w: 0.10, h: 0.155 } },
  { zone: 'arms', rect: { u: 0.575, v: 0.275, w: 0.12, h: 0.205 } },
  { zone: 'feet', rect: { u: 0.42, v: 0.86, w: 0.11, h: 0.12 } },     // standing left sneaker
  { zone: 'feet', rect: { u: 0.56, v: 0.78, w: 0.11, h: 0.14 } },     // raised right sneaker
  { zone: 'calf', rect: { u: 0.395, v: 0.71, w: 0.095, h: 0.15 } },
  { zone: 'calf', rect: { u: 0.495, v: 0.68, w: 0.115, h: 0.105 } },
  { zone: 'tail', rect: { u: 0.25, v: 0.63, w: 0.15, h: 0.20 } },
  { zone: 'thigh', rect: { u: 0.385, v: 0.58, w: 0.195, h: 0.13 } },
  { zone: 'body', rect: { u: 0.35, v: 0.48, w: 0.27, h: 0.10 } },
];

const ASTRAL_PAJAMAS_UV_BOXES: readonly HitZoneUvBox[] = [
  ...DEFAULT_STANDING_FACE_BOXES,
  { zone: 'hands', rect: { u: 0.365, v: 0.21, w: 0.075, h: 0.072 } },
  { zone: 'hands', rect: { u: 0.635, v: 0.475, w: 0.085, h: 0.085 } },
  { zone: 'chest', rect: { u: 0.415, v: 0.256, w: 0.165, h: 0.12 } },
  { zone: 'belly', rect: { u: 0.405, v: 0.376, w: 0.175, h: 0.11 } },
  { zone: 'arms', rect: { u: 0.33, v: 0.275, w: 0.09, h: 0.165 } },
  { zone: 'arms', rect: { u: 0.575, v: 0.275, w: 0.11, h: 0.205 } },
  { zone: 'feet', rect: { u: 0.41, v: 0.86, w: 0.125, h: 0.115 } },   // standing left cat slipper
  { zone: 'feet', rect: { u: 0.55, v: 0.795, w: 0.12, h: 0.13 } },    // raised right cat slipper
  { zone: 'calf', rect: { u: 0.40, v: 0.71, w: 0.095, h: 0.15 } },
  { zone: 'calf', rect: { u: 0.495, v: 0.68, w: 0.12, h: 0.115 } },
  { zone: 'tail', rect: { u: 0.24, v: 0.62, w: 0.16, h: 0.20 } },
  { zone: 'thigh', rect: { u: 0.385, v: 0.58, w: 0.195, h: 0.13 } },
  { zone: 'body', rect: { u: 0.36, v: 0.486, w: 0.26, h: 0.094 } },
];

const PRISM_SAILOR_UV_BOXES: readonly HitZoneUvBox[] = [
  ...DEFAULT_STANDING_FACE_BOXES,
  { zone: 'hands', rect: { u: 0.355, v: 0.195, w: 0.08, h: 0.082 } }, // peace-sign left hand
  { zone: 'hands', rect: { u: 0.64, v: 0.475, w: 0.09, h: 0.085 } },
  { zone: 'chest', rect: { u: 0.42, v: 0.258, w: 0.16, h: 0.118 } },
  { zone: 'belly', rect: { u: 0.41, v: 0.376, w: 0.17, h: 0.084 } },
  { zone: 'arms', rect: { u: 0.32, v: 0.275, w: 0.105, h: 0.115 } },
  { zone: 'arms', rect: { u: 0.575, v: 0.275, w: 0.11, h: 0.205 } },
  { zone: 'feet', rect: { u: 0.43, v: 0.87, w: 0.095, h: 0.105 } },   // standing left loafer
  { zone: 'feet', rect: { u: 0.555, v: 0.805, w: 0.10, h: 0.135 } },  // raised right loafer
  { zone: 'calf', rect: { u: 0.405, v: 0.72, w: 0.095, h: 0.15 } },
  { zone: 'calf', rect: { u: 0.505, v: 0.70, w: 0.115, h: 0.11 } },
  { zone: 'tail', rect: { u: 0.25, v: 0.64, w: 0.16, h: 0.20 } },
  { zone: 'thigh', rect: { u: 0.39, v: 0.59, w: 0.20, h: 0.13 } },
  { zone: 'body', rect: { u: 0.34, v: 0.46, w: 0.32, h: 0.13 } },
];

const CELESTIAL_MAID_UV_BOXES: readonly HitZoneUvBox[] = [
  ...DEFAULT_STANDING_FACE_BOXES,
  { zone: 'hands', rect: { u: 0.24, v: 0.40, w: 0.095, h: 0.088 } },  // left hand holding skirt out
  { zone: 'hands', rect: { u: 0.61, v: 0.24, w: 0.09, h: 0.088 } },   // right hand raised near shoulder
  { zone: 'chest', rect: { u: 0.415, v: 0.26, w: 0.165, h: 0.11 } },
  { zone: 'belly', rect: { u: 0.41, v: 0.37, w: 0.17, h: 0.09 } },
  { zone: 'arms', rect: { u: 0.295, v: 0.275, w: 0.12, h: 0.145 } },
  { zone: 'arms', rect: { u: 0.575, v: 0.29, w: 0.11, h: 0.12 } },
  { zone: 'feet', rect: { u: 0.425, v: 0.86, w: 0.105, h: 0.115 } },  // standing left Mary Jane
  { zone: 'feet', rect: { u: 0.555, v: 0.79, w: 0.105, h: 0.14 } },   // raised right Mary Jane
  { zone: 'calf', rect: { u: 0.40, v: 0.72, w: 0.095, h: 0.14 } },
  { zone: 'calf', rect: { u: 0.50, v: 0.69, w: 0.11, h: 0.105 } },
  { zone: 'tail', rect: { u: 0.25, v: 0.63, w: 0.15, h: 0.20 } },
  { zone: 'thigh', rect: { u: 0.385, v: 0.60, w: 0.185, h: 0.12 } },
  { zone: 'body', rect: { u: 0.24, v: 0.46, w: 0.47, h: 0.14 } },
];

const NEBULA_WINTER_UV_BOXES: readonly HitZoneUvBox[] = [
  ...DEFAULT_STANDING_FACE_BOXES,
  { zone: 'hands', rect: { u: 0.385, v: 0.23, w: 0.075, h: 0.072 } }, // tucked left hand near scarf
  { zone: 'hands', rect: { u: 0.655, v: 0.465, w: 0.09, h: 0.085 } }, // right hand out of cloak cuff
  { zone: 'chest', rect: { u: 0.415, v: 0.254, w: 0.165, h: 0.12 } },
  { zone: 'belly', rect: { u: 0.405, v: 0.374, w: 0.175, h: 0.105 } },
  { zone: 'arms', rect: { u: 0.33, v: 0.275, w: 0.095, h: 0.18 } },
  { zone: 'arms', rect: { u: 0.575, v: 0.275, w: 0.115, h: 0.195 } },
  { zone: 'feet', rect: { u: 0.40, v: 0.84, w: 0.105, h: 0.13 } },    // left fur-trimmed winter boot
  { zone: 'feet', rect: { u: 0.525, v: 0.83, w: 0.105, h: 0.14 } },   // right fur-trimmed winter boot
  { zone: 'calf', rect: { u: 0.395, v: 0.72, w: 0.10, h: 0.12 } },
  { zone: 'calf', rect: { u: 0.515, v: 0.72, w: 0.10, h: 0.115 } },
  { zone: 'tail', rect: { u: 0.26, v: 0.64, w: 0.14, h: 0.18 } },
  { zone: 'thigh', rect: { u: 0.39, v: 0.60, w: 0.20, h: 0.12 } },
  { zone: 'body', rect: { u: 0.30, v: 0.48, w: 0.38, h: 0.12 } },
];

const COZY_KNIT_BAREFOOT_UV_BOXES: readonly HitZoneUvBox[] = [
  ...DEFAULT_STANDING_FACE_BOXES,
  { zone: 'hands', rect: { u: 0.39, v: 0.254, w: 0.088, h: 0.072 } }, // left knit-paw hand at collar
  { zone: 'hands', rect: { u: 0.51, v: 0.254, w: 0.085, h: 0.072 } }, // right knit-paw hand at collar
  { zone: 'chest', rect: { u: 0.415, v: 0.29, w: 0.165, h: 0.10 } },
  { zone: 'belly', rect: { u: 0.395, v: 0.39, w: 0.185, h: 0.11 } },
  { zone: 'arms', rect: { u: 0.33, v: 0.265, w: 0.09, h: 0.165 } },
  { zone: 'arms', rect: { u: 0.565, v: 0.265, w: 0.095, h: 0.165 } },
  { zone: 'feet', rect: { u: 0.43, v: 0.87, w: 0.09, h: 0.105 } },    // standing left bare foot
  { zone: 'feet', rect: { u: 0.555, v: 0.79, w: 0.095, h: 0.145 } },  // raised right bare foot + ankle ribbon
  { zone: 'calf', rect: { u: 0.40, v: 0.72, w: 0.095, h: 0.15 } },
  { zone: 'calf', rect: { u: 0.495, v: 0.69, w: 0.11, h: 0.105 } },
  { zone: 'tail', rect: { u: 0.27, v: 0.64, w: 0.14, h: 0.18 } },
  { zone: 'thigh', rect: { u: 0.39, v: 0.59, w: 0.20, h: 0.13 } },
  { zone: 'body', rect: { u: 0.35, v: 0.50, w: 0.26, h: 0.09 } },
];

// --- Per-Pose Calibrated Upright & Action Pose Tables ---

const WAVE_CHEER_UV_BOXES: readonly HitZoneUvBox[] = [
  ...DEFAULT_STANDING_FACE_BOXES,
  { zone: 'hands', rect: { u: 0.14, v: 0.04, w: 0.15, h: 0.11 } },    // raised waving hand
  { zone: 'hands', rect: { u: 0.68, v: 0.45, w: 0.095, h: 0.09 } },   // relaxed right hand
  { zone: 'chest', rect: { u: 0.42, v: 0.26, w: 0.17, h: 0.11 } },
  { zone: 'belly', rect: { u: 0.42, v: 0.37, w: 0.17, h: 0.095 } },
  { zone: 'arms', rect: { u: 0.22, v: 0.14, w: 0.19, h: 0.18 } },     // raised left arm
  { zone: 'arms', rect: { u: 0.585, v: 0.28, w: 0.125, h: 0.18 } },
  { zone: 'feet', rect: { u: 0.28, v: 0.79, w: 0.115, h: 0.14 } },    // raised left boot
  { zone: 'feet', rect: { u: 0.45, v: 0.86, w: 0.12, h: 0.12 } },     // standing right boot
  { zone: 'calf', rect: { u: 0.32, v: 0.68, w: 0.115, h: 0.12 } },
  { zone: 'calf', rect: { u: 0.46, v: 0.70, w: 0.105, h: 0.16 } },
  { zone: 'tail', rect: { u: 0.56, v: 0.60, w: 0.16, h: 0.23 } },     // viewer-right sweeping tail
  { zone: 'thigh', rect: { u: 0.38, v: 0.57, w: 0.19, h: 0.13 } },
  { zone: 'body', rect: { u: 0.35, v: 0.465, w: 0.28, h: 0.105 } },
];

const TEA_SNACK_UV_BOXES: readonly HitZoneUvBox[] = [
  ...DEFAULT_STANDING_FACE_BOXES,
  { zone: 'hands', rect: { u: 0.35, v: 0.21, w: 0.09, h: 0.08 } },    // cookie-holding left hand
  { zone: 'hands', rect: { u: 0.68, v: 0.24, w: 0.12, h: 0.13 } },    // starry boba tea right hand
  { zone: 'chest', rect: { u: 0.415, v: 0.256, w: 0.165, h: 0.11 } },
  { zone: 'belly', rect: { u: 0.41, v: 0.366, w: 0.17, h: 0.094 } },
  { zone: 'arms', rect: { u: 0.285, v: 0.265, w: 0.13, h: 0.145 } },
  { zone: 'arms', rect: { u: 0.575, v: 0.28, w: 0.14, h: 0.135 } },
  { zone: 'feet', rect: { u: 0.42, v: 0.86, w: 0.12, h: 0.115 } },
  { zone: 'feet', rect: { u: 0.55, v: 0.78, w: 0.115, h: 0.14 } },
  { zone: 'calf', rect: { u: 0.40, v: 0.71, w: 0.095, h: 0.15 } },
  { zone: 'calf', rect: { u: 0.50, v: 0.68, w: 0.11, h: 0.105 } },
  { zone: 'tail', rect: { u: 0.24, v: 0.63, w: 0.16, h: 0.20 } },
  { zone: 'thigh', rect: { u: 0.385, v: 0.57, w: 0.19, h: 0.14 } },
  { zone: 'body', rect: { u: 0.31, v: 0.46, w: 0.38, h: 0.11 } },
];

const STUDY_READ_UV_BOXES: readonly HitZoneUvBox[] = [
  ...DEFAULT_STANDING_FACE_BOXES,
  { zone: 'hands', rect: { u: 0.36, v: 0.21, w: 0.08, h: 0.08 } },    // star-pen left hand
  { zone: 'hands', rect: { u: 0.60, v: 0.28, w: 0.16, h: 0.14 } },    // open magic notebook right hand
  { zone: 'chest', rect: { u: 0.415, v: 0.254, w: 0.165, h: 0.11 } },
  { zone: 'belly', rect: { u: 0.41, v: 0.364, w: 0.17, h: 0.096 } },
  { zone: 'arms', rect: { u: 0.29, v: 0.265, w: 0.13, h: 0.145 } },
  { zone: 'arms', rect: { u: 0.57, v: 0.28, w: 0.13, h: 0.15 } },
  { zone: 'feet', rect: { u: 0.425, v: 0.86, w: 0.11, h: 0.115 } },
  { zone: 'feet', rect: { u: 0.55, v: 0.78, w: 0.115, h: 0.14 } },
  { zone: 'calf', rect: { u: 0.40, v: 0.71, w: 0.095, h: 0.15 } },
  { zone: 'calf', rect: { u: 0.50, v: 0.68, w: 0.11, h: 0.105 } },
  { zone: 'tail', rect: { u: 0.25, v: 0.63, w: 0.15, h: 0.20 } },
  { zone: 'thigh', rect: { u: 0.385, v: 0.57, w: 0.19, h: 0.14 } },
  { zone: 'body', rect: { u: 0.32, v: 0.46, w: 0.35, h: 0.11 } },
];

const GRAB_DANGLE_UV_BOXES: readonly HitZoneUvBox[] = [
  ...DEFAULT_STANDING_FACE_BOXES,
  { zone: 'hands', rect: { u: 0.36, v: 0.29, w: 0.26, h: 0.10 } },    // curled cat-paw hands in front
  { zone: 'chest', rect: { u: 0.41, v: 0.256, w: 0.17, h: 0.12 } },
  { zone: 'belly', rect: { u: 0.41, v: 0.376, w: 0.17, h: 0.094 } },
  { zone: 'arms', rect: { u: 0.31, v: 0.27, w: 0.095, h: 0.16 } },
  { zone: 'arms', rect: { u: 0.585, v: 0.27, w: 0.095, h: 0.16 } },
  { zone: 'feet', rect: { u: 0.34, v: 0.86, w: 0.12, h: 0.115 } },
  { zone: 'feet', rect: { u: 0.53, v: 0.86, w: 0.13, h: 0.115 } },
  { zone: 'calf', rect: { u: 0.35, v: 0.72, w: 0.11, h: 0.14 } },
  { zone: 'calf', rect: { u: 0.525, v: 0.72, w: 0.12, h: 0.14 } },
  { zone: 'tail', rect: { u: 0.26, v: 0.64, w: 0.15, h: 0.18 } },
  { zone: 'thigh', rect: { u: 0.37, v: 0.57, w: 0.25, h: 0.15 } },
  { zone: 'body', rect: { u: 0.34, v: 0.47, w: 0.31, h: 0.10 } },
];

const FLOAT_HOVER_UV_BOXES: readonly HitZoneUvBox[] = [
  ...DEFAULT_STANDING_FACE_BOXES,
  { zone: 'hands', rect: { u: 0.07, v: 0.34, w: 0.11, h: 0.095 } },   // outstretched left hand
  { zone: 'hands', rect: { u: 0.78, v: 0.41, w: 0.12, h: 0.095 } },   // outstretched right hand
  { zone: 'chest', rect: { u: 0.405, v: 0.265, w: 0.17, h: 0.105 } },
  { zone: 'belly', rect: { u: 0.40, v: 0.37, w: 0.17, h: 0.095 } },
  { zone: 'arms', rect: { u: 0.17, v: 0.29, w: 0.23, h: 0.15 } },
  { zone: 'arms', rect: { u: 0.57, v: 0.29, w: 0.23, h: 0.19 } },
  { zone: 'feet', rect: { u: 0.51, v: 0.85, w: 0.115, h: 0.125 } },   // lower floating boot
  { zone: 'feet', rect: { u: 0.59, v: 0.66, w: 0.12, h: 0.14 } },     // tucked right boot
  { zone: 'calf', rect: { u: 0.44, v: 0.72, w: 0.12, h: 0.14 } },
  { zone: 'calf', rect: { u: 0.51, v: 0.66, w: 0.09, h: 0.10 } },
  { zone: 'tail', rect: { u: 0.24, v: 0.67, w: 0.17, h: 0.20 } },
  { zone: 'thigh', rect: { u: 0.36, v: 0.57, w: 0.23, h: 0.15 } },
  { zone: 'body', rect: { u: 0.31, v: 0.465, w: 0.34, h: 0.105 } },
];

const FLY_DASH_UV_BOXES: readonly HitZoneUvBox[] = [
  ...DEFAULT_STANDING_FACE_BOXES,
  { zone: 'hands', rect: { u: 0.23, v: 0.42, w: 0.105, h: 0.095 } },  // trailing left hand
  { zone: 'hands', rect: { u: 0.83, v: 0.21, w: 0.13, h: 0.12 } },    // forward reaching hand
  { zone: 'chest', rect: { u: 0.47, v: 0.30, w: 0.18, h: 0.11 } },
  { zone: 'belly', rect: { u: 0.44, v: 0.41, w: 0.18, h: 0.09 } },
  { zone: 'arms', rect: { u: 0.32, v: 0.31, w: 0.16, h: 0.16 } },
  { zone: 'arms', rect: { u: 0.68, v: 0.28, w: 0.17, h: 0.13 } },
  { zone: 'feet', rect: { u: 0.21, v: 0.64, w: 0.12, h: 0.14 } },     // bent left boot
  { zone: 'feet', rect: { u: 0.23, v: 0.84, w: 0.13, h: 0.14 } },     // trailing right boot
  { zone: 'calf', rect: { u: 0.31, v: 0.66, w: 0.11, h: 0.11 } },
  { zone: 'calf', rect: { u: 0.30, v: 0.74, w: 0.12, h: 0.12 } },
  { zone: 'tail', rect: { u: 0.07, v: 0.49, w: 0.21, h: 0.15 } },
  { zone: 'thigh', rect: { u: 0.34, v: 0.62, w: 0.22, h: 0.12 } },
  { zone: 'body', rect: { u: 0.36, v: 0.50, w: 0.27, h: 0.12 } },
];

const WALK_SKIP_UV_BOXES: readonly HitZoneUvBox[] = [
  ...DEFAULT_STANDING_FACE_BOXES,
  { zone: 'hands', rect: { u: 0.19, v: 0.45, w: 0.11, h: 0.09 } },    // trailing left hand
  { zone: 'hands', rect: { u: 0.71, v: 0.22, w: 0.095, h: 0.09 } },   // raised right hand
  { zone: 'chest', rect: { u: 0.44, v: 0.256, w: 0.17, h: 0.11 } },
  { zone: 'belly', rect: { u: 0.43, v: 0.366, w: 0.17, h: 0.095 } },
  { zone: 'arms', rect: { u: 0.27, v: 0.28, w: 0.17, h: 0.19 } },
  { zone: 'arms', rect: { u: 0.63, v: 0.28, w: 0.16, h: 0.13 } },
  { zone: 'feet', rect: { u: 0.29, v: 0.80, w: 0.11, h: 0.14 } },     // trailing left boot
  { zone: 'feet', rect: { u: 0.63, v: 0.87, w: 0.19, h: 0.11 } },     // stepping right boot
  { zone: 'calf', rect: { u: 0.34, v: 0.69, w: 0.12, h: 0.12 } },
  { zone: 'calf', rect: { u: 0.55, v: 0.72, w: 0.14, h: 0.15 } },
  { zone: 'tail', rect: { u: 0.10, v: 0.50, w: 0.18, h: 0.17 } },
  { zone: 'thigh', rect: { u: 0.40, v: 0.57, w: 0.22, h: 0.14 } },
  { zone: 'body', rect: { u: 0.34, v: 0.46, w: 0.32, h: 0.11 } },
];

const UPRIGHT_UV_BOXES: readonly HitZoneUvBox[] = STARLIGHT_BAREFOOT_UV_BOXES;

const STRETCH_CAT_UV_BOXES: readonly HitZoneUvBox[] = [
  ...DEFAULT_STANDING_FACE_BOXES,
  { zone: 'hands', rect: { u: 0.18, v: 0.03, w: 0.16, h: 0.13 } },
  { zone: 'hands', rect: { u: 0.66, v: 0.03, w: 0.16, h: 0.13 } },
  { zone: 'arms', rect: { u: 0.24, v: 0.15, w: 0.15, h: 0.19 } },
  { zone: 'arms', rect: { u: 0.60, v: 0.15, w: 0.15, h: 0.19 } },
  { zone: 'chest', rect: { u: 0.40, v: 0.29, w: 0.20, h: 0.10 } },
  { zone: 'belly', rect: { u: 0.40, v: 0.39, w: 0.20, h: 0.09 } },
  { zone: 'tail', rect: { u: 0.72, v: 0.32, w: 0.20, h: 0.26 } },
  { zone: 'feet', rect: { u: 0.37, v: 0.85, w: 0.12, h: 0.13 } },
  { zone: 'feet', rect: { u: 0.54, v: 0.85, w: 0.12, h: 0.13 } },
  { zone: 'calf', rect: { u: 0.37, v: 0.72, w: 0.28, h: 0.13 } },
  { zone: 'thigh', rect: { u: 0.37, v: 0.58, w: 0.27, h: 0.14 } },
  { zone: 'body', rect: { u: 0.32, v: 0.48, w: 0.36, h: 0.10 } },
];

const GOOFY_TEASE_UV_BOXES: readonly HitZoneUvBox[] = [
  ...DEFAULT_STANDING_FACE_BOXES,
  { zone: 'hands', rect: { u: 0.71, v: 0.16, w: 0.13, h: 0.13 } },    // peace sign hand
  { zone: 'hands', rect: { u: 0.34, v: 0.19, w: 0.10, h: 0.085 } },   // cheek pull finger
  { zone: 'tail', rect: { u: 0.12, v: 0.12, w: 0.20, h: 0.26 } },     // sassy "?" tail!
  { zone: 'chest', rect: { u: 0.42, v: 0.264, w: 0.20, h: 0.11 } },
  { zone: 'belly', rect: { u: 0.42, v: 0.374, w: 0.20, h: 0.096 } },
  { zone: 'arms', rect: { u: 0.26, v: 0.27, w: 0.16, h: 0.18 } },
  { zone: 'arms', rect: { u: 0.62, v: 0.28, w: 0.16, h: 0.17 } },
  { zone: 'feet', rect: { u: 0.44, v: 0.86, w: 0.11, h: 0.12 } },     // standing left boot
  { zone: 'feet', rect: { u: 0.57, v: 0.77, w: 0.13, h: 0.15 } },     // raised right boot
  { zone: 'calf', rect: { u: 0.42, v: 0.70, w: 0.10, h: 0.16 } },
  { zone: 'calf', rect: { u: 0.51, v: 0.68, w: 0.12, h: 0.10 } },
  { zone: 'thigh', rect: { u: 0.39, v: 0.56, w: 0.24, h: 0.14 } },
  { zone: 'body', rect: { u: 0.31, v: 0.47, w: 0.38, h: 0.095 } },
];

const SIT_EDGE_UV_BOXES: readonly HitZoneUvBox[] = [
  ...DEFAULT_STANDING_FACE_BOXES,
  { zone: 'hands', rect: { u: 0.22, v: 0.45, w: 0.12, h: 0.11 } },    // ledge-resting left hand
  { zone: 'hands', rect: { u: 0.57, v: 0.22, w: 0.10, h: 0.095 } },   // cheek/hair raised right hand
  { zone: 'chest', rect: { u: 0.39, v: 0.26, w: 0.19, h: 0.11 } },
  { zone: 'belly', rect: { u: 0.39, v: 0.37, w: 0.19, h: 0.095 } },
  { zone: 'arms', rect: { u: 0.27, v: 0.27, w: 0.12, h: 0.20 } },
  { zone: 'arms', rect: { u: 0.57, v: 0.28, w: 0.12, h: 0.18 } },
  { zone: 'tail', rect: { u: 0.12, v: 0.52, w: 0.26, h: 0.29 } },
  { zone: 'feet', rect: { u: 0.46, v: 0.85, w: 0.125, h: 0.13 } },    // dangling left foot
  { zone: 'feet', rect: { u: 0.65, v: 0.78, w: 0.165, h: 0.175 } },   // dangling right foot (barefoot + shoes)
  { zone: 'calf', rect: { u: 0.46, v: 0.71, w: 0.14, h: 0.14 } },
  { zone: 'calf', rect: { u: 0.61, v: 0.68, w: 0.16, h: 0.12 } },
  { zone: 'thigh', rect: { u: 0.39, v: 0.55, w: 0.34, h: 0.15 } },
  { zone: 'body', rect: { u: 0.33, v: 0.465, w: 0.34, h: 0.09 } },
];

const LOLI_SIT_COZY_KNIT_UV_BOXES: readonly HitZoneUvBox[] = [
  ...DEFAULT_STANDING_FACE_BOXES,
  { zone: 'hands', rect: { u: 0.39, v: 0.69, w: 0.22, h: 0.11 } },     // hands tucked on lap
  { zone: 'chest', rect: { u: 0.37, v: 0.41, w: 0.26, h: 0.13 } },
  { zone: 'belly', rect: { u: 0.37, v: 0.54, w: 0.26, h: 0.12 } },
  { zone: 'arms', rect: { u: 0.27, v: 0.43, w: 0.12, h: 0.28 } },
  { zone: 'arms', rect: { u: 0.61, v: 0.43, w: 0.12, h: 0.28 } },
  { zone: 'tail', rect: { u: 0.68, v: 0.57, w: 0.24, h: 0.19 } },      // sweeping right cat tail
  { zone: 'feet', rect: { u: 0.05, v: 0.74, w: 0.23, h: 0.15 } },      // left bare foot + ribbon
  { zone: 'feet', rect: { u: 0.72, v: 0.74, w: 0.23, h: 0.15 } },      // right bare foot + ribbon
  { zone: 'calf', rect: { u: 0.22, v: 0.77, w: 0.17, h: 0.12 } },
  { zone: 'calf', rect: { u: 0.61, v: 0.77, w: 0.17, h: 0.12 } },
  { zone: 'thigh', rect: { u: 0.30, v: 0.73, w: 0.40, h: 0.16 } },
  { zone: 'body', rect: { u: 0.31, v: 0.64, w: 0.38, h: 0.11 } },
];

const LOLI_SIT_UV_BOXES: readonly HitZoneUvBox[] = [
  ...DEFAULT_STANDING_FACE_BOXES,
  { zone: 'hands', rect: { u: 0.36, v: 0.31, w: 0.11, h: 0.12 } },
  { zone: 'hands', rect: { u: 0.59, v: 0.58, w: 0.13, h: 0.13 } },
  { zone: 'chest', rect: { u: 0.40, v: 0.36, w: 0.22, h: 0.13 } },
  { zone: 'belly', rect: { u: 0.40, v: 0.49, w: 0.22, h: 0.11 } },
  { zone: 'arms', rect: { u: 0.27, v: 0.35, w: 0.13, h: 0.28 } },
  { zone: 'arms', rect: { u: 0.62, v: 0.35, w: 0.13, h: 0.25 } },
  { zone: 'tail', rect: { u: 0.72, v: 0.68, w: 0.22, h: 0.16 } },
  { zone: 'feet', rect: { u: 0.06, v: 0.80, w: 0.18, h: 0.16 } },
  { zone: 'feet', rect: { u: 0.76, v: 0.80, w: 0.18, h: 0.16 } },
  { zone: 'calf', rect: { u: 0.18, v: 0.80, w: 0.22, h: 0.14 } },
  { zone: 'calf', rect: { u: 0.60, v: 0.80, w: 0.22, h: 0.14 } },
  { zone: 'thigh', rect: { u: 0.30, v: 0.68, w: 0.40, h: 0.16 } },
  { zone: 'body', rect: { u: 0.32, v: 0.60, w: 0.36, h: 0.10 } },
];

const LOLI_SIT_BAREFOOT_UV_BOXES: readonly HitZoneUvBox[] = [
  ...DEFAULT_STANDING_FACE_BOXES,
  { zone: 'chest', rect: { u: 0.39, v: 0.322, w: 0.22, h: 0.115 } },
  { zone: 'belly', rect: { u: 0.39, v: 0.437, w: 0.22, h: 0.11 } },
  { zone: 'hands', rect: { u: 0.38, v: 0.55, w: 0.24, h: 0.10 } },
  { zone: 'arms', rect: { u: 0.27, v: 0.36, w: 0.12, h: 0.22 } },
  { zone: 'arms', rect: { u: 0.61, v: 0.36, w: 0.12, h: 0.22 } },
  { zone: 'tail', rect: { u: 0.04, v: 0.48, w: 0.22, h: 0.18 } },
  { zone: 'feet', rect: { u: 0.04, v: 0.64, w: 0.21, h: 0.13 } },
  { zone: 'feet', rect: { u: 0.74, v: 0.64, w: 0.21, h: 0.13 } },
  { zone: 'calf', rect: { u: 0.22, v: 0.65, w: 0.16, h: 0.13 } },
  { zone: 'calf', rect: { u: 0.62, v: 0.65, w: 0.16, h: 0.13 } },
  { zone: 'thigh', rect: { u: 0.34, v: 0.66, w: 0.32, h: 0.13 } },
  { zone: 'body', rect: { u: 0.30, v: 0.54, w: 0.40, h: 0.12 } },
];

const SLEEP_CURL_UV_BOXES: readonly HitZoneUvBox[] = [
  ...DEFAULT_STANDING_FACE_BOXES,
  { zone: 'hands', rect: { u: 0.16, v: 0.54, w: 0.22, h: 0.18 } },
  { zone: 'chest', rect: { u: 0.40, v: 0.40, w: 0.18, h: 0.18 } },
  { zone: 'belly', rect: { u: 0.44, v: 0.56, w: 0.20, h: 0.18 } },
  { zone: 'arms', rect: { u: 0.34, v: 0.46, w: 0.18, h: 0.25 } },
  { zone: 'tail', rect: { u: 0.68, v: 0.38, w: 0.24, h: 0.22 } },
  { zone: 'feet', rect: { u: 0.78, v: 0.56, w: 0.18, h: 0.21 } },
  { zone: 'calf', rect: { u: 0.68, v: 0.56, w: 0.16, h: 0.21 } },
  { zone: 'thigh', rect: { u: 0.56, v: 0.52, w: 0.20, h: 0.23 } },
  { zone: 'body', rect: { u: 0.36, v: 0.42, w: 0.34, h: 0.32 } },
];

const PEEK_TOP_UV_BOXES: readonly HitZoneUvBox[] = [
  ...DEFAULT_STANDING_FACE_BOXES,
  { zone: 'hands', rect: { u: 0.31, v: 0.535, w: 0.38, h: 0.145 } },
  { zone: 'arms', rect: { u: 0.20, v: 0.64, w: 0.18, h: 0.24 } },
  { zone: 'arms', rect: { u: 0.62, v: 0.64, w: 0.18, h: 0.24 } },
  { zone: 'chest', rect: { u: 0.38, v: 0.68, w: 0.24, h: 0.16 } },
  { zone: 'tail', rect: { u: 0.06, v: 0.36, w: 0.20, h: 0.28 } },
  { zone: 'body', rect: { u: 0.34, v: 0.80, w: 0.32, h: 0.14 } },
];

const PEEK_LEFT_UV_BOXES: readonly HitZoneUvBox[] = [
  ...DEFAULT_STANDING_FACE_BOXES,
  { zone: 'hands', rect: { u: 0.22, v: 0.26, w: 0.11, h: 0.18 } },
  { zone: 'chest', rect: { u: 0.30, v: 0.26, w: 0.18, h: 0.11 } },
  { zone: 'belly', rect: { u: 0.30, v: 0.37, w: 0.18, h: 0.10 } },
  { zone: 'arms', rect: { u: 0.46, v: 0.27, w: 0.16, h: 0.21 } },
  { zone: 'tail', rect: { u: 0.14, v: 0.64, w: 0.16, h: 0.20 } },
  { zone: 'feet', rect: { u: 0.28, v: 0.85, w: 0.30, h: 0.13 } },
  { zone: 'calf', rect: { u: 0.28, v: 0.72, w: 0.28, h: 0.13 } },
  { zone: 'thigh', rect: { u: 0.28, v: 0.56, w: 0.26, h: 0.16 } },
  { zone: 'body', rect: { u: 0.26, v: 0.47, w: 0.28, h: 0.10 } },
];

const PEEK_RIGHT_UV_BOXES: readonly HitZoneUvBox[] = [
  ...DEFAULT_STANDING_FACE_BOXES,
  { zone: 'hands', rect: { u: 0.67, v: 0.26, w: 0.11, h: 0.18 } },
  { zone: 'chest', rect: { u: 0.52, v: 0.266, w: 0.18, h: 0.11 } },
  { zone: 'belly', rect: { u: 0.52, v: 0.376, w: 0.18, h: 0.10 } },
  { zone: 'arms', rect: { u: 0.40, v: 0.27, w: 0.15, h: 0.21 } },
  { zone: 'tail', rect: { u: 0.36, v: 0.62, w: 0.16, h: 0.20 } },
  { zone: 'feet', rect: { u: 0.42, v: 0.85, w: 0.30, h: 0.13 } },
  { zone: 'calf', rect: { u: 0.44, v: 0.72, w: 0.28, h: 0.13 } },
  { zone: 'thigh', rect: { u: 0.46, v: 0.56, w: 0.26, h: 0.16 } },
  { zone: 'body', rect: { u: 0.46, v: 0.47, w: 0.28, h: 0.10 } },
];

const CEILING_SWING_UV_BOXES: readonly HitZoneUvBox[] = [
  ...DEFAULT_STANDING_FACE_BOXES,
  { zone: 'hands', rect: { u: 0.26, v: 0.30, w: 0.12, h: 0.14 } },
  { zone: 'hands', rect: { u: 0.64, v: 0.30, w: 0.12, h: 0.14 } },
  { zone: 'chest', rect: { u: 0.42, v: 0.34, w: 0.20, h: 0.11 } },
  { zone: 'belly', rect: { u: 0.42, v: 0.45, w: 0.20, h: 0.09 } },
  { zone: 'arms', rect: { u: 0.28, v: 0.36, w: 0.14, h: 0.16 } },
  { zone: 'arms', rect: { u: 0.60, v: 0.36, w: 0.14, h: 0.16 } },
  { zone: 'tail', rect: { u: 0.36, v: 0.74, w: 0.24, h: 0.16 } },
  { zone: 'feet', rect: { u: 0.15, v: 0.84, w: 0.18, h: 0.13 } },    // swinging left shoe
  { zone: 'feet', rect: { u: 0.43, v: 0.83, w: 0.16, h: 0.14 } },    // swinging right shoe
  { zone: 'calf', rect: { u: 0.22, v: 0.72, w: 0.18, h: 0.125 } },
  { zone: 'calf', rect: { u: 0.39, v: 0.72, w: 0.14, h: 0.115 } },
  { zone: 'thigh', rect: { u: 0.26, v: 0.60, w: 0.35, h: 0.13 } },
  { zone: 'body', rect: { u: 0.36, v: 0.54, w: 0.30, h: 0.075 } },
];

const STARLIGHT_IDOL_UV_BOXES: readonly HitZoneUvBox[] = [
  ...DEFAULT_STANDING_FACE_BOXES,
  { zone: 'hands', rect: { u: 0.37, v: 0.21, w: 0.08, h: 0.075 } },     // cheek-pointing left hand
  { zone: 'hands', rect: { u: 0.68, v: 0.28, w: 0.13, h: 0.095 } },    // outstretched right hand
  { zone: 'chest', rect: { u: 0.42, v: 0.256, w: 0.145, h: 0.09 } },
  { zone: 'belly', rect: { u: 0.415, v: 0.346, w: 0.145, h: 0.075 } },
  { zone: 'arms', rect: { u: 0.31, v: 0.26, w: 0.115, h: 0.14 } },
  { zone: 'arms', rect: { u: 0.56, v: 0.255, w: 0.155, h: 0.19 } },
  { zone: 'feet', rect: { u: 0.42, v: 0.855, w: 0.11, h: 0.12 } },     // standing left foot
  { zone: 'feet', rect: { u: 0.55, v: 0.775, w: 0.115, h: 0.135 } },   // raised right foot
  { zone: 'calf', rect: { u: 0.405, v: 0.70, w: 0.10, h: 0.155 } },
  { zone: 'calf', rect: { u: 0.50, v: 0.675, w: 0.115, h: 0.105 } },
  { zone: 'tail', rect: { u: 0.25, v: 0.62, w: 0.16, h: 0.20 } },
  { zone: 'thigh', rect: { u: 0.39, v: 0.55, w: 0.185, h: 0.15 } },
  { zone: 'body', rect: { u: 0.31, v: 0.425, w: 0.36, h: 0.125 } },
];

const POSE_BASE_BOX_MAP: Readonly<Record<string, readonly HitZoneUvBox[]>> = {
  // 8 outfits (plus automatic *_socks / *_barefoot variant fallback below!)
  starlight_idol: STARLIGHT_IDOL_UV_BOXES,
  starlight_barefoot: STARLIGHT_BAREFOOT_UV_BOXES,
  starlight_hoodie: STARLIGHT_HOODIE_UV_BOXES,
  astral_pajamas: ASTRAL_PAJAMAS_UV_BOXES,
  prism_sailor: PRISM_SAILOR_UV_BOXES,
  celestial_maid: CELESTIAL_MAID_UV_BOXES,
  nebula_winter: NEBULA_WINTER_UV_BOXES,
  cozy_knit_barefoot: COZY_KNIT_BAREFOOT_UV_BOXES,
  // 21 poses
  wave_cheer: WAVE_CHEER_UV_BOXES,
  tea_snack: TEA_SNACK_UV_BOXES,
  tea_snack_maid: TEA_SNACK_UV_BOXES,
  study_read: STUDY_READ_UV_BOXES,
  grab_dangle: GRAB_DANGLE_UV_BOXES,
  float_hover: FLOAT_HOVER_UV_BOXES,
  fly_dash: FLY_DASH_UV_BOXES,
  walk_skip: WALK_SKIP_UV_BOXES,
  stretch_cat: STRETCH_CAT_UV_BOXES,
  goofy_tease: GOOFY_TEASE_UV_BOXES,
  ceiling_swing: CEILING_SWING_UV_BOXES,
  sit_edge: SIT_EDGE_UV_BOXES,
  sit_edge_barefoot: SIT_EDGE_UV_BOXES,
  sit_edge_hoodie: SIT_EDGE_UV_BOXES,
  loli_sit: LOLI_SIT_UV_BOXES,
  loli_sit_barefoot: LOLI_SIT_BAREFOOT_UV_BOXES,
  loli_sit_cozy_knit: LOLI_SIT_COZY_KNIT_UV_BOXES,
  sleep_curl: SLEEP_CURL_UV_BOXES,
  sleep_curl_pajamas: SLEEP_CURL_UV_BOXES,
  peek_top: PEEK_TOP_UV_BOXES,
  peek_left: PEEK_LEFT_UV_BOXES,
  peek_right: PEEK_RIGHT_UV_BOXES,
};

function resolveBasePoseBoxes(rawId: string): readonly HitZoneUvBox[] {
  const id = normalizeHitZoneAssetId(rawId);
  const exact = POSE_BASE_BOX_MAP[id];
  if (exact) return exact;
  // Map all 12 footwear standing variants (*_socks / *_barefoot) cleanly to their parent outfit's calibrated boxes
  const parentOutfitId = id.replace(/_(socks|barefoot)$/, '');
  if (parentOutfitId !== id && POSE_BASE_BOX_MAP[parentOutfitId]) {
    return POSE_BASE_BOX_MAP[parentOutfitId];
  }
  if (id.startsWith('loli_sit_')) return LOLI_SIT_COZY_KNIT_UV_BOXES;
  if (id.startsWith('sit_edge_')) return SIT_EDGE_UV_BOXES;
  if (id.startsWith('sleep_curl_')) return SLEEP_CURL_UV_BOXES;
  if (id.startsWith('ceiling_swing_')) return CEILING_SWING_UV_BOXES;
  if (id.startsWith('goofy_tease_')) return GOOFY_TEASE_UV_BOXES;
  if (id.startsWith('fly_dash_')) return FLY_DASH_UV_BOXES;
  if (id.startsWith('grab_dangle_')) return GRAB_DANGLE_UV_BOXES;
  if (id.startsWith('stretch_cat_')) return STRETCH_CAT_UV_BOXES;
  if (id.startsWith('tea_snack_')) return TEA_SNACK_UV_BOXES;
  return UPRIGHT_UV_BOXES;
}

let cachedBoxesKey = '';
let cachedBoxesValue: readonly HitZoneUvBox[] = UPRIGHT_UV_BOXES;

export function getPoseHitZoneBoxes(
  poseOrOutfitId: string | null | undefined,
  faceAnchor?: PoseFaceAnchorLike | null
): readonly HitZoneUvBox[] {
  const id = normalizeHitZoneAssetId(poseOrOutfitId);
  const base = resolveBasePoseBoxes(id);
  if (
    !faceAnchor ||
    !Number.isFinite(faceAnchor.eyeCenterX) ||
    !Number.isFinite(faceAnchor.eyeCenterY) ||
    !Number.isFinite(faceAnchor.headTopY) ||
    !Number.isFinite(faceAnchor.faceWidth) ||
    !Number.isFinite(faceAnchor.neckY)
  ) {
    return base;
  }

  const cacheKey = `${id}|${faceAnchor.eyeCenterX.toFixed(4)}|${faceAnchor.eyeCenterY.toFixed(4)}|${faceAnchor.headTopY.toFixed(4)}|${faceAnchor.faceWidth.toFixed(4)}|${faceAnchor.neckY.toFixed(4)}`;
  if (cacheKey === cachedBoxesKey) {
    return cachedBoxesValue;
  }

  const faceBoxes = buildDynamicFaceBoxes(faceAnchor, id);
  const minChestTop = clamp01(faceAnchor.neckY + 0.004);
  const isSleep = id.startsWith('sleep_curl');

  const bodyBoxes: HitZoneUvBox[] = [];
  for (let i = 0; i < base.length; i++) {
    const item = base[i];
    if (FACE_ZONE_SET.has(item.zone)) continue;
    if (item.zone === 'chest' && !isSleep && item.rect.v < minChestTop) {
      const bottom = item.rect.v + item.rect.h;
      const newV = Math.min(minChestTop, Math.max(item.rect.v, bottom - 0.04));
      bodyBoxes.push({
        zone: 'chest',
        rect: {
          u: item.rect.u,
          v: Number(newV.toFixed(4)),
          w: item.rect.w,
          h: Number(Math.max(0.04, bottom - newV).toFixed(4)),
        },
      });
    } else {
      bodyBoxes.push(item);
    }
  }

  const merged: readonly HitZoneUvBox[] = [...faceBoxes, ...bodyBoxes];
  cachedBoxesKey = cacheKey;
  cachedBoxesValue = merged;
  return merged;
}

/**
 * Classifies an exact inverse-projected image UV (u, v) in [0, 1] x [0, 1]
 * into all 16 calibrated anatomical touch zones.
 * `u` should already be in canonical unflipped image texture space (as returned by `poseRenderer.clientPointToImageUV`).
 */
export function classifyPoseUVHitZone(
  u: number,
  v: number,
  poseOrOutfitId: string | null | undefined,
  isOpaque = true,
  faceAnchor?: PoseFaceAnchorLike | null
): HitZoneId | null {
  if (!isOpaque || u < 0 || u > 1 || v < 0 || v > 1) return null;
  const boxes = getPoseHitZoneBoxes(poseOrOutfitId, faceAnchor);
  for (let i = 0; i < boxes.length; i++) {
    const entry = boxes[i];
    if (inUvRect(u, v, entry.rect)) {
      return entry.zone;
    }
  }
  return 'body';
}

/**
 * Classifies a client point over PoseMeshRenderer (all 21 poses & 7 full-body outfits) into all 16 anatomical touch zones.
 * Prefer passing `exactImageUV` from `poseRenderer.clientPointToImageUV(clientX, clientY)`
 * and `faceAnchor` from `poseRenderer.getActiveProjectionMetrics()?.faceAnchor` for pixel-exact alignment!
 */
export function detectPoseHitZone(
  clientX: number,
  clientY: number,
  rect: DOMRect,
  poseOrOutfitId: string | null | undefined,
  isOpaque: boolean,
  flipX = false,
  exactImageUV?: { u: number; v: number } | null,
  faceAnchor?: PoseFaceAnchorLike | null
): { zone: HitZoneId; rigPoint: RigPoint } | null {
  if (!isOpaque) return null;

  let u: number;
  let v: number;
  if (exactImageUV && Number.isFinite(exactImageUV.u) && Number.isFinite(exactImageUV.v)) {
    u = Math.max(0, Math.min(1, exactImageUV.u));
    v = Math.max(0, Math.min(1, exactImageUV.v));
  } else {
    if (rect.width <= 0 || rect.height <= 0) return null;
    u = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    v = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    if (flipX) u = 1 - u;
  }

  const zone = classifyPoseUVHitZone(u, v, poseOrOutfitId, true, faceAnchor) ?? 'body';
  return {
    zone,
    rigPoint: { x: u * GEMINI_RIG_WIDTH, y: v * GEMINI_RIG_HEIGHT },
  };
}

export function detectHitZone(
  clientX: number,
  clientY: number,
  metrics: RigViewportMetrics,
  isOpaque: boolean,
  exactRigPoint?: RigPoint | null
): { zone: HitZoneId; rigPoint: RigPoint } | null {
  const rigPoint = exactRigPoint ?? clientToRigPoint(clientX, clientY, metrics);
  if (!rigPoint) return null;
  const zone = classifyRigHitZone(rigPoint.x, rigPoint.y, isOpaque);
  if (!zone) return null;
  return { zone, rigPoint };
}

interface StrokeSample {
  t: number;
  dx: number;
  dy: number;
}

export interface PetStrokeTrigger {
  triggered: boolean;
  zone: 'head' | 'ears' | 'chin';
  intensity: number;
  combo: number;
  directionX: number;
}

/**
 * Detects gentle horizontal head/ear petting strokes — works both when simply rubbing
 * the cursor over Gemini娘's head/ears AND while holding the mouse button.
 */
export class PetStrokeDetector {
  private samples: StrokeSample[] = [];
  private lastX: number | null = null;
  private lastY: number | null = null;
  private lastTriggerAt = 0;
  private combo = 0;
  private lastComboAt = 0;

  private readonly windowMs = 1400;
  private readonly thresholdPx = 95;
  private readonly cooldownMs = 1800;

  public reset(): void {
    this.samples = [];
    this.lastX = null;
    this.lastY = null;
  }

  public feed(
    clientX: number,
    clientY: number,
    zone: HitZoneId | null,
    now = performance.now()
  ): PetStrokeTrigger | null {
    const isPettable = zone === 'head' || zone === 'ears' || zone === 'chin';
    if (!isPettable) {
      this.lastX = null;
      this.lastY = null;
      if (this.samples.length > 0 && now - this.samples[this.samples.length - 1].t > this.windowMs) {
        this.samples = [];
      }
      return null;
    }

    if (this.lastX === null || this.lastY === null) {
      this.lastX = clientX;
      this.lastY = clientY;
      return null;
    }

    const dx = clientX - this.lastX;
    const dy = clientY - this.lastY;
    this.lastX = clientX;
    this.lastY = clientY;

    const step = Math.hypot(dx, dy);
    if (step < 1.2 || step > 120) return null;

    this.samples.push({ t: now, dx, dy });

    const cutoff = now - this.windowMs;
    while (this.samples.length > 0 && this.samples[0].t < cutoff) {
      this.samples.shift();
    }

    let accumHorizontal = 0;
    let accumTotal = 0;
    let signedX = 0;
    for (let i = 0; i < this.samples.length; i++) {
      const s = this.samples[i];
      accumHorizontal += Math.abs(s.dx);
      accumTotal += Math.hypot(s.dx, s.dy);
      signedX += s.dx;
    }

    const effectiveDist = accumHorizontal * 0.85 + accumTotal * 0.25;
    if (effectiveDist >= this.thresholdPx && now - this.lastTriggerAt >= this.cooldownMs) {
      this.lastTriggerAt = now;
      this.samples = [];

      if (now - this.lastComboAt < 6500) {
        this.combo = Math.min(10, this.combo + 1);
      } else {
        this.combo = 1;
      }
      this.lastComboAt = now;

      const intensity = Math.min(1.5, Math.max(0.65, effectiveDist / 145));
      return {
        triggered: true,
        zone,
        intensity,
        combo: this.combo,
        directionX: signedX === 0 ? 0 : Math.sign(signedX),
      };
    }

    return null;
  }

  public getCombo(now = performance.now()): number {
    return now - this.lastComboAt < 6500 ? this.combo : 0;
  }
}

/**
 * Detects rapid circular cursor orbiting around Gemini娘 (2+ revolutions within ~2.3s)
 * to trigger a playful starry dizzy reaction (`cursor_orbit`)!
 */
export class CursorOrbitDetector {
  private lastAngle: number | null = null;
  private accumAngle = 0;
  private windowStartMs = 0;
  private lastSampleMs = 0;
  private lastTriggerMs = 0;

  public reset(): void {
    this.lastAngle = null;
    this.accumAngle = 0;
    this.windowStartMs = 0;
  }

  public feed(
    clientX: number,
    clientY: number,
    centerX: number,
    centerY: number,
    now = performance.now()
  ): { triggered: true; direction: 1 | -1 } | null {
    const dx = clientX - centerX;
    const dy = clientY - centerY;
    const dist = Math.hypot(dx, dy);

    if (dist < 28 || dist > 270) {
      if (now - this.lastSampleMs > 320) this.reset();
      return null;
    }

    if (now - this.lastSampleMs > 420) {
      this.accumAngle = 0;
      this.windowStartMs = now;
      this.lastAngle = Math.atan2(dy, dx);
      this.lastSampleMs = now;
      return null;
    }

    const angle = Math.atan2(dy, dx);
    if (this.lastAngle === null) {
      this.lastAngle = angle;
      this.windowStartMs = now;
      this.lastSampleMs = now;
      return null;
    }

    let delta = angle - this.lastAngle;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    this.lastAngle = angle;
    this.lastSampleMs = now;

    if (Math.abs(delta) > 1.35 || Math.abs(delta) < 0.025) return null;
    if (this.accumAngle !== 0 && Math.sign(delta) !== Math.sign(this.accumAngle)) {
      this.accumAngle = delta;
      this.windowStartMs = now;
      return null;
    }

    this.accumAngle += delta;

    if (now - this.windowStartMs > 2400) {
      this.accumAngle = delta;
      this.windowStartMs = now;
      return null;
    }

    if (Math.abs(this.accumAngle) >= Math.PI * 3.7 && now - this.lastTriggerMs > 5500) {
      const dir: 1 | -1 = this.accumAngle >= 0 ? 1 : -1;
      this.lastTriggerMs = now;
      this.reset();
      return { triggered: true, direction: dir };
    }
    return null;
  }
}
