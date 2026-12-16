import type { AmbientLightingConfig } from './webglRenderer.ts';

export type PoseAssetId =
  // Core 16 poses (starlight_idol & shared)
  | 'sit_edge'
  | 'peek_left'
  | 'peek_right'
  | 'peek_top'
  | 'sleep_curl'
  | 'grab_dangle'
  | 'float_hover'
  | 'wave_cheer'
  | 'tea_snack'
  | 'study_read'
  | 'loli_sit'
  | 'stretch_cat'
  | 'fly_dash'
  | 'walk_skip'
  | 'ceiling_swing'
  | 'goofy_tease'
  // Special maid tea pose
  | 'tea_snack_maid'
  // loli_sit (7 custom outfits -> 8/8)
  | 'loli_sit_barefoot'
  | 'loli_sit_cozy_knit'
  | 'loli_sit_hoodie'
  | 'loli_sit_pajamas'
  | 'loli_sit_sailor'
  | 'loli_sit_maid'
  | 'loli_sit_winter'
  // sit_edge (7 custom outfits -> 8/8)
  | 'sit_edge_barefoot'
  | 'sit_edge_cozy_knit'
  | 'sit_edge_hoodie'
  | 'sit_edge_pajamas'
  | 'sit_edge_sailor'
  | 'sit_edge_maid'
  | 'sit_edge_winter'
  // sleep_curl (7 custom outfits -> 8/8)
  | 'sleep_curl_barefoot'
  | 'sleep_curl_cozy_knit'
  | 'sleep_curl_hoodie'
  | 'sleep_curl_pajamas'
  | 'sleep_curl_sailor'
  | 'sleep_curl_maid'
  | 'sleep_curl_winter'
  // ceiling_swing (7 custom outfits -> 8/8)
  | 'ceiling_swing_barefoot'
  | 'ceiling_swing_cozy_knit'
  | 'ceiling_swing_hoodie'
  | 'ceiling_swing_pajamas'
  | 'ceiling_swing_sailor'
  | 'ceiling_swing_maid'
  | 'ceiling_swing_winter'
  // goofy_tease (7 custom outfits -> 8/8)
  | 'goofy_tease_barefoot'
  | 'goofy_tease_cozy_knit'
  | 'goofy_tease_hoodie'
  | 'goofy_tease_pajamas'
  | 'goofy_tease_sailor'
  | 'goofy_tease_maid'
  | 'goofy_tease_winter'
  // fly_dash (7 custom outfits -> 8/8)
  | 'fly_dash_barefoot'
  | 'fly_dash_cozy_knit'
  | 'fly_dash_hoodie'
  | 'fly_dash_pajamas'
  | 'fly_dash_sailor'
  | 'fly_dash_maid'
  | 'fly_dash_winter'
  // grab_dangle (7 custom outfits -> 8/8)
  | 'grab_dangle_barefoot'
  | 'grab_dangle_cozy_knit'
  | 'grab_dangle_hoodie'
  | 'grab_dangle_pajamas'
  | 'grab_dangle_sailor'
  | 'grab_dangle_maid'
  | 'grab_dangle_winter'
  // stretch_cat (7 custom outfits -> 8/8)
  | 'stretch_cat_barefoot'
  | 'stretch_cat_cozy_knit'
  | 'stretch_cat_hoodie'
  | 'stretch_cat_pajamas'
  | 'stretch_cat_sailor'
  | 'stretch_cat_maid'
  | 'stretch_cat_winter';

export type BaseCustomOutfitAssetId =
  | 'starlight_hoodie'
  | 'astral_pajamas'
  | 'prism_sailor'
  | 'celestial_maid'
  | 'nebula_winter'
  | 'starlight_barefoot'
  | 'cozy_knit_barefoot';

export type FootwearVariantOutfitAssetId =
  | 'starlight_idol_socks'
  | 'starlight_idol_barefoot'
  | 'starlight_hoodie_socks'
  | 'starlight_hoodie_barefoot'
  | 'astral_pajamas_socks'
  | 'astral_pajamas_barefoot'
  | 'prism_sailor_socks'
  | 'prism_sailor_barefoot'
  | 'celestial_maid_socks'
  | 'celestial_maid_barefoot'
  | 'nebula_winter_socks'
  | 'nebula_winter_barefoot';

export type StandingOutfitAssetId = BaseCustomOutfitAssetId | FootwearVariantOutfitAssetId;

export type FootwearState = 'shod' | 'socks_only' | 'barefoot';

const BASE_CUSTOM_OUTFIT_ID_SET: ReadonlySet<string> = new Set<BaseCustomOutfitAssetId>([
  'starlight_hoodie',
  'astral_pajamas',
  'prism_sailor',
  'celestial_maid',
  'nebula_winter',
  'starlight_barefoot',
  'cozy_knit_barefoot',
]);

const SHOD_BASE_OUTFIT_SET: ReadonlySet<string> = new Set<string>([
  'starlight_idol',
  'starlight_hoodie',
  'astral_pajamas',
  'prism_sailor',
  'celestial_maid',
  'nebula_winter',
]);

const STANDING_OUTFIT_ID_SET: ReadonlySet<string> = new Set<StandingOutfitAssetId>([
  'starlight_hoodie',
  'astral_pajamas',
  'prism_sailor',
  'celestial_maid',
  'nebula_winter',
  'starlight_barefoot',
  'cozy_knit_barefoot',
  'starlight_idol_socks',
  'starlight_idol_barefoot',
  'starlight_hoodie_socks',
  'starlight_hoodie_barefoot',
  'astral_pajamas_socks',
  'astral_pajamas_barefoot',
  'prism_sailor_socks',
  'prism_sailor_barefoot',
  'celestial_maid_socks',
  'celestial_maid_barefoot',
  'nebula_winter_socks',
  'nebula_winter_barefoot',
]);

type OutfitPoseSuffix =
  | 'barefoot'
  | 'cozy_knit'
  | 'hoodie'
  | 'pajamas'
  | 'sailor'
  | 'maid'
  | 'winter';

const OUTFIT_POSE_SUFFIX: Readonly<Record<BaseCustomOutfitAssetId, OutfitPoseSuffix>> =
  Object.freeze({
    starlight_barefoot: 'barefoot',
    cozy_knit_barefoot: 'cozy_knit',
    starlight_hoodie: 'hoodie',
    astral_pajamas: 'pajamas',
    prism_sailor: 'sailor',
    celestial_maid: 'maid',
    nebula_winter: 'winter',
  });

/** Normalizes a standing outfit ID (including `*_socks` / `*_barefoot` footwear variants) to its canonical base outfit ID. */
function normalizeBaseOutfitId(outfitId: string | null | undefined): string {
  if (!outfitId) return 'starlight_idol';
  if (outfitId === 'starlight_barefoot' || outfitId === 'cozy_knit_barefoot') return outfitId;
  if (outfitId.endsWith('_socks')) {
    const base = outfitId.slice(0, -6);
    if (SHOD_BASE_OUTFIT_SET.has(base)) return base;
  }
  if (outfitId.endsWith('_barefoot')) {
    const base = outfitId.slice(0, -9);
    if (SHOD_BASE_OUTFIT_SET.has(base)) return base;
  }
  return outfitId;
}

/**
 * Resolves the exact standing outfit sprite ID for `(baseOutfitId, footwear)`:
 * - `starlight_idol` + `'shod'` -> `null` (renders on the 47-part Live2D standing rig!)
 * - `starlight_idol` + `'socks_only'` / `'barefoot'` -> `'starlight_idol_socks'` / `'starlight_idol_barefoot'`
 * - Other 5 shod outfits -> `<base>` / `<base>_socks` / `<base>_barefoot`
 * - Naturally barefoot outfits (`starlight_barefoot`, `cozy_knit_barefoot`) -> unchanged!
 */
export function resolveFootwearOutfitAssetId(
  baseOutfitId: string | null | undefined,
  footwear: FootwearState = 'shod'
): StandingOutfitAssetId | null {
  const base = normalizeBaseOutfitId(baseOutfitId);
  if (base === 'starlight_barefoot' || base === 'cozy_knit_barefoot') {
    return base;
  }
  if (base === 'starlight_idol') {
    if (footwear === 'socks_only') return 'starlight_idol_socks';
    if (footwear === 'barefoot') return 'starlight_idol_barefoot';
    return null;
  }
  if (SHOD_BASE_OUTFIT_SET.has(base)) {
    if (footwear === 'socks_only') return `${base}_socks` as StandingOutfitAssetId;
    if (footwear === 'barefoot') return `${base}_barefoot` as StandingOutfitAssetId;
    return base as StandingOutfitAssetId;
  }
  return null;
}

const ALL_POSE_ASSET_IDS: ReadonlySet<string> = new Set<PoseAssetId>([
  'sit_edge',
  'peek_left',
  'peek_right',
  'peek_top',
  'sleep_curl',
  'grab_dangle',
  'float_hover',
  'wave_cheer',
  'tea_snack',
  'study_read',
  'loli_sit',
  'stretch_cat',
  'fly_dash',
  'walk_skip',
  'ceiling_swing',
  'goofy_tease',
  'tea_snack_maid',
  'loli_sit_barefoot',
  'loli_sit_cozy_knit',
  'loli_sit_hoodie',
  'loli_sit_pajamas',
  'loli_sit_sailor',
  'loli_sit_maid',
  'loli_sit_winter',
  'sit_edge_barefoot',
  'sit_edge_cozy_knit',
  'sit_edge_hoodie',
  'sit_edge_pajamas',
  'sit_edge_sailor',
  'sit_edge_maid',
  'sit_edge_winter',
  'sleep_curl_barefoot',
  'sleep_curl_cozy_knit',
  'sleep_curl_hoodie',
  'sleep_curl_pajamas',
  'sleep_curl_sailor',
  'sleep_curl_maid',
  'sleep_curl_winter',
  'ceiling_swing_barefoot',
  'ceiling_swing_cozy_knit',
  'ceiling_swing_hoodie',
  'ceiling_swing_pajamas',
  'ceiling_swing_sailor',
  'ceiling_swing_maid',
  'ceiling_swing_winter',
  'goofy_tease_barefoot',
  'goofy_tease_cozy_knit',
  'goofy_tease_hoodie',
  'goofy_tease_pajamas',
  'goofy_tease_sailor',
  'goofy_tease_maid',
  'goofy_tease_winter',
  'fly_dash_barefoot',
  'fly_dash_cozy_knit',
  'fly_dash_hoodie',
  'fly_dash_pajamas',
  'fly_dash_sailor',
  'fly_dash_maid',
  'fly_dash_winter',
  'grab_dangle_barefoot',
  'grab_dangle_cozy_knit',
  'grab_dangle_hoodie',
  'grab_dangle_pajamas',
  'grab_dangle_sailor',
  'grab_dangle_maid',
  'grab_dangle_winter',
  'stretch_cat_barefoot',
  'stretch_cat_cozy_knit',
  'stretch_cat_hoodie',
  'stretch_cat_pajamas',
  'stretch_cat_sailor',
  'stretch_cat_maid',
  'stretch_cat_winter',
]);

export function isStandingOutfitAssetId(
  id: string | null | undefined
): id is StandingOutfitAssetId {
  return typeof id === 'string' && STANDING_OUTFIT_ID_SET.has(id);
}

export function isPoseAssetId(id: string | null | undefined): id is PoseAssetId {
  return typeof id === 'string' && ALL_POSE_ASSET_IDS.has(id);
}

/** Returns the exact set of pose asset IDs belonging to an outfit (used for smart lazy preloading). */
export function getOutfitPoseIds(outfitId: string | null | undefined): PoseAssetId[] {
  const base = normalizeBaseOutfitId(outfitId);
  if (!BASE_CUSTOM_OUTFIT_ID_SET.has(base)) {
    return [
      'sit_edge',
      'loli_sit',
      'peek_left',
      'peek_right',
      'peek_top',
      'sleep_curl',
      'grab_dangle',
      'float_hover',
      'fly_dash',
      'walk_skip',
      'stretch_cat',
      'ceiling_swing',
      'goofy_tease',
      'wave_cheer',
      'tea_snack',
      'study_read',
    ];
  }
  const s = OUTFIT_POSE_SUFFIX[base as BaseCustomOutfitAssetId];
  const ids: PoseAssetId[] = [
    `loli_sit_${s}` as PoseAssetId,
    `sit_edge_${s}` as PoseAssetId,
    `sleep_curl_${s}` as PoseAssetId,
    `ceiling_swing_${s}` as PoseAssetId,
    `goofy_tease_${s}` as PoseAssetId,
    `fly_dash_${s}` as PoseAssetId,
    `grab_dangle_${s}` as PoseAssetId,
    `stretch_cat_${s}` as PoseAssetId,
  ];
  if (base === 'celestial_maid') {
    ids.push('tea_snack_maid');
  }
  return ids;
}

export type OutfitBehaviorMode =
  | 'standing'
  | 'fly'
  | 'float'
  | 'walk'
  | 'dangle'
  | 'peek_left'
  | 'peek_right'
  | 'peek_top'
  | 'sit_top'
  | 'sleep';

export type ClipEdgeMode = 'none' | 'left' | 'right' | 'top';

export type OutfitAdaptedRenderTarget =
  | { kind: 'pose'; id: PoseAssetId }
  | { kind: 'outfit'; id: StandingOutfitAssetId; outfitBehavior: OutfitBehaviorMode };

export type PoseMotionPreset = PoseAssetId | 'standing_outfit';

export type PoseAttachEdge = 'top' | 'left' | 'right' | 'bottom' | 'none';

export type PoseReactionKind =
  | 'head_pat_happy'
  | 'cheek_poke_shy'
  | 'chin_purr'
  | 'tail_startle'
  | 'magic_spark'
  | 'dizzy_swirl'
  | 'cheer_hop';

export type TactilePullZone = 'hem' | 'tail' | 'ear' | 'hairpin' | 'foot';

export interface TactilePullState {
  active: boolean;
  zone: TactilePullZone;
  originU: number;
  originV: number;
  pullU: number;
  pullV: number;
}

export interface PoseReactionInput {
  kind: PoseReactionKind;
  /** Start timestamp in seconds on the same clock as `timeSec` (e.g. performance.now() / 1000). */
  startedAtSec: number;
  /** Reaction duration in seconds (default 2.2–3.4s depending on kind). */
  durationSec: number;
  /** Optional stimulus horizontal direction (-1 = left, +1 = right). */
  dirX?: number;
}

export const POSE_REACTION_DEFAULT_DURATIONS: Readonly<Record<PoseReactionKind, number>> =
  Object.freeze({
    head_pat_happy: 2.6,
    cheek_poke_shy: 2.2,
    chin_purr: 2.8,
    tail_startle: 2.2,
    magic_spark: 3.0,
    dizzy_swirl: 3.4,
    cheer_hop: 2.4,
  });

export interface PoseFaceAnchor {
  eyeCenterX: number;
  eyeCenterY: number;
  headTopY: number;
  faceWidth: number;
  neckY: number;
  bodyCenterX: number;
  bodyCenterY: number;
}

export interface PoseAssetEntry {
  id: string;
  name: string;
  nameZh: string;
  description: string;
  src: string;
  width: number;
  height: number;
  bbox: { x: number; y: number; w: number; h: number };
  anchor: { x: number; y: number };
  viewport: { anchorX: number; anchorY: number; scale: number };
  attachEdge: PoseAttachEdge;
  motionPreset: PoseMotionPreset;
  faceAnchor?: PoseFaceAnchor;
}

export interface PoseManifest {
  version: number;
  characterId: string;
  poses: Record<PoseAssetId, PoseAssetEntry>;
}

export interface FullOutfitManifest {
  version: number;
  characterId: string;
  outfits: Record<string, PoseAssetEntry>;
}

export interface PoseRenderInput {
  poseId: PoseAssetId;
  /** Optional monotonic clock in seconds (defaults to performance.now() / 1000). */
  timeSec?: number;
  /** Normalized cursor gaze X in [-1, 1] (+1 = viewer-right). */
  gazeX?: number;
  /** Normalized cursor gaze Y in [-1, 1] (+1 = up). */
  gazeY?: number;
  /** Speaking energy in [0, 1] for subtle lively bob while talking. */
  talkEnergy?: number;
  /** Mood excitement energy in [0, 1]. */
  moodEnergy?: number;
  /** Optional celebratory/action pulse in [0, 1] for crisp lively poise. */
  actionPulse?: number;
  /** Optional horizontal body sway/walk lean in [-1, 1]. */
  bodySwayX?: number;
  /** Horizontal drag velocity in px/s (drives critically damped pendulum inertia in grab_dangle/dangle). */
  dragVelX?: number;
  /** Vertical drag velocity in px/s. */
  dragVelY?: number;
  /** Horizontal flight velocity in px/s (drives smooth banking tilt in float_hover/fly_dash/fly). */
  flightVelX?: number;
  /** Vertical flight velocity in px/s (drives smooth climb/dive pitch in fly_dash/fly). */
  flightVelY?: number;
  /** Horizontally mirrors both mesh rendering and CPU hit-testing/UV projection. */
  flipX?: boolean;
  /** Optional walking stride phase in radians driving crisp 2-beat step rhythm (defaults to timeSec * 5.6). */
  walkPhase?: number;
  /** Cross-dissolve duration in milliseconds when switching poses/outfits (default 380ms). */
  transitionDurationMs?: number;
  /** Optional sustained interactive reaction rendered onto the living pose/outfit mesh. */
  reaction?: PoseReactionInput | null;
  /** Viewport zoom multiplier (default 1.0). */
  zoom?: number;
  /** Viewport clip-space horizontal pan offset (default 0.0). */
  panX?: number;
  /** Viewport clip-space vertical pan offset (default 0.0, +up). */
  panY?: number;
  /** Optional override for target viewport anchor Y ratio (e.g. from pet:habitat poseAnchorYRatio). */
  anchorYOverride?: number;
  /** Optional override for target viewport anchor X ratio. */
  anchorXOverride?: number;
}

export interface OutfitRenderInput extends Omit<PoseRenderInput, 'poseId'> {
  outfitId: string;
  /** Behavioral motion profile so custom outfits adapt to flight, walking, dragging, peeking, sitting & sleeping. */
  outfitBehavior?: OutfitBehaviorMode;
  /** Active Play Drawer action ID (all 20 choreographed actions supported with crisp non-jello motion). */
  activeActionId?: string | null;
  /** Optional explicit viewport shader edge-clip override (defaults automatically from outfitBehavior). */
  clipEdge?: ClipEdgeMode;
}

export interface ActiveProjectionMetrics {
  assetKey: string;
  width: number;
  height: number;
  quadLeft: number;
  quadTop: number;
  quadW: number;
  quadH: number;
  flipX: boolean;
  rotRad: number;
  scale: number;
  clipBounds: readonly [number, number, number, number];
  faceAnchor: PoseFaceAnchor | null;
}

/**
 * Maps a habitat pose name + facing direction into a concrete non-standing PoseAssetId,
 * or returns `null` when the character should render on the 47-part standing Live2D rig.
 */
export function resolveNonStandingPoseAssetId(
  pose: string | null | undefined,
  facing: 'left' | 'right' | number = 'right',
  edgeSide?: 'left' | 'right' | null
): PoseAssetId | null {
  if (!pose || pose === 'standing') return null;
  if (pose === 'peek_side') {
    if (edgeSide === 'left') return 'peek_left';
    if (edgeSide === 'right') return 'peek_right';
    const facingRight = facing === 'right' || (typeof facing === 'number' && facing >= 0);
    // Clinging to left window/screen edge faces right; clinging to right edge faces left.
    return facingRight ? 'peek_left' : 'peek_right';
  }
  if (isPoseAssetId(pose)) return pose;
  return null;
}

/**
 * Maps ANY `(outfitId, poseMode, facing, edgeSide, footwearState)` to the EXACT outfit-matched pose
 * or custom-outfit / footwear-variant render target across ALL 8 outfits × ALL 8 pose families (73 poses)
 * AND ALL 12 separate shoe/sock variants (`*_socks`, `*_barefoot`):
 * - For dedicated full-body poses (`loli_sit`, `sit_edge`, `sleep_curl`, `ceiling_swing`, `goofy_tease`,
 *   `fly_dash`, `grab_dangle`, `stretch_cat`): routes cleanly to the exact outfit-matched pose
 *   (`<family>` for `starlight_idol`, `<family>_<suffix>` for all 7 custom outfits).
 * - For standing / walk / float / peek_left / peek_right / peek_top / tea_snack / study_read /
 *   wave_cheer / Play Drawer standing actions: ALWAYS respects `footwearState` via
 *   `resolveFootwearOutfitAssetId(outfitId, footwearState)` so removed shoes or socks NEVER
 *   magically reappear — even on default `starlight_idol`!
 * - ZERO reverting to `starlight_idol` AND ZERO `cozy_knit_barefoot` reverting to `starlight_barefoot`!
 */
export function resolveOutfitAdaptedPose(
  outfitId: string | null | undefined,
  poseMode: string | null | undefined,
  facing: 'left' | 'right' | number = 'right',
  edgeSide?: 'left' | 'right' | null,
  footwearState: FootwearState = 'shod'
): OutfitAdaptedRenderTarget | null {
  const baseOutfit = normalizeBaseOutfitId(outfitId);
  const isCustomBase = BASE_CUSTOM_OUTFIT_ID_SET.has(baseOutfit);
  const suffix = isCustomBase ? OUTFIT_POSE_SUFFIX[baseOutfit as BaseCustomOutfitAssetId] : null;
  const p = poseMode ?? 'standing';

  const resolveSide = (): 'peek_left' | 'peek_right' => {
    if (edgeSide === 'left') return 'peek_left';
    if (edgeSide === 'right') return 'peek_right';
    const facingRight = facing === 'right' || (typeof facing === 'number' && facing >= 0);
    return facingRight ? 'peek_left' : 'peek_right';
  };

  // 1. Dedicated 8×8 full-body pose families
  if (p === 'loli_sit' || p.startsWith('loli_sit_')) {
    if (suffix) return { kind: 'pose', id: `loli_sit_${suffix}` as PoseAssetId };
    return { kind: 'pose', id: (p === 'loli_sit_barefoot' ? 'loli_sit_barefoot' : 'loli_sit') };
  }
  if (p === 'sit_edge' || p.startsWith('sit_edge_')) {
    return { kind: 'pose', id: (suffix ? `sit_edge_${suffix}` : 'sit_edge') as PoseAssetId };
  }
  if (p === 'sleep_curl' || p.startsWith('sleep_curl_')) {
    return { kind: 'pose', id: (suffix ? `sleep_curl_${suffix}` : 'sleep_curl') as PoseAssetId };
  }
  if (p === 'ceiling_swing' || p.startsWith('ceiling_swing_')) {
    return {
      kind: 'pose',
      id: (suffix ? `ceiling_swing_${suffix}` : 'ceiling_swing') as PoseAssetId,
    };
  }
  if (p === 'goofy_tease' || p.startsWith('goofy_tease_')) {
    return { kind: 'pose', id: (suffix ? `goofy_tease_${suffix}` : 'goofy_tease') as PoseAssetId };
  }
  if (p === 'fly_dash' || p.startsWith('fly_dash_')) {
    return { kind: 'pose', id: (suffix ? `fly_dash_${suffix}` : 'fly_dash') as PoseAssetId };
  }
  if (p === 'grab_dangle' || p.startsWith('grab_dangle_')) {
    return { kind: 'pose', id: (suffix ? `grab_dangle_${suffix}` : 'grab_dangle') as PoseAssetId };
  }
  if (p === 'stretch_cat' || p.startsWith('stretch_cat_')) {
    return { kind: 'pose', id: (suffix ? `stretch_cat_${suffix}` : 'stretch_cat') as PoseAssetId };
  }

  // 2. Footwear-aware standing / walk / float / peek / tea / study / wave / action routing
  const footwearAssetId = resolveFootwearOutfitAssetId(baseOutfit, footwearState);

  if (p === 'tea_snack' || p === 'tea_snack_maid') {
    if (footwearState !== 'shod' && footwearAssetId) {
      return { kind: 'outfit', id: footwearAssetId, outfitBehavior: 'standing' };
    }
    if (baseOutfit === 'celestial_maid') return { kind: 'pose', id: 'tea_snack_maid' };
    if (!isCustomBase) return { kind: 'pose', id: 'tea_snack' };
    return footwearAssetId
      ? { kind: 'outfit', id: footwearAssetId, outfitBehavior: 'standing' }
      : null;
  }

  // If rendering a custom outfit OR a shod outfit with shoes/socks removed (`socks_only`/`barefoot`),
  // ALWAYS keep the exact footwear-matched sprite across standing/walk/float/peeks/actions!
  if (footwearAssetId) {
    switch (p) {
      case 'float_hover':
        return { kind: 'outfit', id: footwearAssetId, outfitBehavior: 'float' };
      case 'walk_skip':
        return { kind: 'outfit', id: footwearAssetId, outfitBehavior: 'walk' };
      case 'peek_left':
        return { kind: 'outfit', id: footwearAssetId, outfitBehavior: 'peek_left' };
      case 'peek_right':
        return { kind: 'outfit', id: footwearAssetId, outfitBehavior: 'peek_right' };
      case 'peek_top':
        return { kind: 'outfit', id: footwearAssetId, outfitBehavior: 'peek_top' };
      case 'peek_side':
        return { kind: 'outfit', id: footwearAssetId, outfitBehavior: resolveSide() };
      default:
        return { kind: 'outfit', id: footwearAssetId, outfitBehavior: 'standing' };
    }
  }

  // Default `starlight_idol` + `'shod'`: non-standing poses use canonical pose PNGs; standing returns `null` (47-part rig!)
  const poseId = resolveNonStandingPoseAssetId(p, facing, edgeSide);
  return poseId ? { kind: 'pose', id: poseId } : null;
}

/** Fetches and validates a character pack's declarative `poses.json` manifest. */
export async function loadPoseManifest(
  manifestUrl: string,
  signal?: AbortSignal
): Promise<PoseManifest> {
  const res = await fetch(manifestUrl, { signal });
  if (!res.ok) {
    throw new Error(`Failed to fetch pose manifest (${res.status}): ${manifestUrl}`);
  }
  const data = (await res.json()) as PoseManifest;
  if (!data || typeof data !== 'object' || !data.poses || typeof data.poses !== 'object') {
    throw new Error(`Invalid pose manifest structure: ${manifestUrl}`);
  }
  return data;
}

/** Fetches and validates a character pack's declarative full-body `outfits.json` manifest. */
export async function loadFullOutfitManifest(
  manifestUrl: string,
  signal?: AbortSignal
): Promise<FullOutfitManifest> {
  const res = await fetch(manifestUrl, { signal });
  if (!res.ok) {
    throw new Error(`Failed to fetch outfit manifest (${res.status}): ${manifestUrl}`);
  }
  const data = (await res.json()) as FullOutfitManifest;
  if (!data || typeof data !== 'object' || !data.outfits || typeof data.outfits !== 'object') {
    throw new Error(`Invalid outfit manifest structure: ${manifestUrl}`);
  }
  return data;
}

const VERT_SRC = `#version 300 es
precision highp float;

layout(location = 0) in vec2 a_pos;
layout(location = 1) in vec2 a_uv;

out vec2 v_uv;
out vec2 v_viewPos;

void main() {
  v_uv = a_uv;
  v_viewPos = vec2(a_pos.x * 0.5 + 0.5, 0.5 - a_pos.y * 0.5);
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAG_SRC = `#version 300 es
precision highp float;

uniform sampler2D u_tex;
uniform vec3 u_ambientTint;
uniform vec4 u_rimColor;
uniform float u_opacity;
uniform float u_shimmer;
uniform vec4 u_clipBounds;

in vec2 v_uv;
in vec2 v_viewPos;
out vec4 outColor;

void main() {
  if (
    v_viewPos.x < u_clipBounds.x ||
    v_viewPos.x > u_clipBounds.y ||
    v_viewPos.y < u_clipBounds.z ||
    v_viewPos.y > u_clipBounds.w
  ) {
    discard;
  }

  vec4 tex = texture(u_tex, v_uv);
  if (tex.a < 0.002) discard;

  // Texture is uploaded with UNPACK_PREMULTIPLY_ALPHA_WEBGL = true
  vec3 rgb = tex.rgb * u_ambientTint;

  // Match Live2DWebGLRenderer subtle top-down starlight circadian rim sheen
  if (u_rimColor.a > 0.001) {
    float topGrad = smoothstep(0.92, 0.08, v_uv.y);
    float edgeSheen = smoothstep(0.18, 0.96, abs(v_uv.x - 0.5) * 2.0) * 0.42 + 0.58;
    rgb += u_rimColor.rgb * (u_rimColor.a * topGrad * edgeSheen) * tex.a;
  }

  // Soft pastel starlight transformation shimmer strictly within silhouette during transitions/magic
  if (u_shimmer > 0.001) {
    float sweep = smoothstep(0.0, 0.65, 1.0 - abs(v_uv.y - 0.42) * 1.35) * 0.65 + 0.35;
    vec3 starVeil = mix(vec3(0.84, 0.80, 1.0), vec3(1.0, 0.92, 0.78), v_uv.x * 0.6 + 0.2);
    rgb += starVeil * (u_shimmer * 0.28 * sweep) * tex.a;
  }

  float op = clamp(u_opacity, 0.0, 1.0);
  outColor = vec4(min(rgb, vec3(tex.a)) * op, tex.a * op);
}
`;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function easeInOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const span = edge1 - edge0;
  if (Math.abs(span) < 1e-6) return x >= edge1 ? 1 : 0;
  const t = clamp((x - edge0) / span, 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Tightened Wave 12 side-peek clip bounds synced 1:1 with desktopWorldService (`0.420` / `0.580`):
 * - `left` (`peek_left`): clips `x < 0.420` (shyly exposes ~50% head/ear/shoulder/hand)
 * - `right` (`peek_right`): clips `x > 0.580`
 * - `top` (`peek_top`): clips `y > 0.740`
 */
function resolveClipBounds(
  clipEdge: ClipEdgeMode | undefined,
  behavior: OutfitBehaviorMode | undefined,
  preset?: PoseMotionPreset
): [number, number, number, number] {
  const eff: ClipEdgeMode =
    clipEdge ??
    (behavior === 'peek_left' || preset === 'peek_left'
      ? 'left'
      : behavior === 'peek_right' || preset === 'peek_right'
        ? 'right'
        : behavior === 'peek_top'
          ? 'top'
          : 'none');
  switch (eff) {
    case 'left':
      return [0.42, 3.0, -2.0, 3.0];
    case 'right':
      return [-2.0, 0.58, -2.0, 3.0];
    case 'top':
      return [-2.0, 3.0, -2.0, 0.74];
    default:
      return [-2.0, 3.0, -2.0, 3.0];
  }
}

function resolveTactileRadius(zone: TactilePullZone): number {
  switch (zone) {
    case 'hem':
      return 0.09;
    case 'tail':
      return 0.085;
    case 'ear':
    case 'hairpin':
    case 'foot':
    default:
      // ZERO vertex-level Gaussian UV mesh warping for ear, hairpin, and foot (pure rigid lean/recoil only!)
      return 0;
  }
}

function resolveTactileMaxMag(zone: TactilePullZone): number {
  switch (zone) {
    case 'hem':
      return 0.018;
    case 'tail':
      return 0.02;
    case 'ear':
    case 'hairpin':
    case 'foot':
    default:
      return 0.055;
  }
}

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Unable to create WebGL2 shader for PoseMeshRenderer');
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader) || 'Unknown shader compile error';
    gl.deleteShader(shader);
    throw new Error(info);
  }
  return shader;
}

function loadImage(url: string, signal?: AbortSignal): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const img = new Image();
    img.decoding = 'async';
    img.crossOrigin = 'anonymous';
    const onAbort = () => {
      img.onload = null;
      img.onerror = null;
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
    img.onload = () => {
      signal?.removeEventListener('abort', onAbort);
      resolve(img);
    };
    img.onerror = () => {
      signal?.removeEventListener('abort', onAbort);
      reject(new Error(`Failed to load pose image: ${url}`));
    };
    img.src = url;
  });
}

interface LoadedPoseTexture {
  key: string;
  entry: PoseAssetEntry;
  texture: WebGLTexture;
  hitmap: Uint8Array | null;
  lastUsedTick: number;
}

const HITMAP_W = 96;
const HITMAP_H = 128;
const MAX_GPU_TEXTURES = 28;

let sharedPoseHitmapCanvas: HTMLCanvasElement | null = null;
let sharedPoseHitmapCtx: CanvasRenderingContext2D | null = null;

/**
 * Bakes a lightweight 96x128 CPU alpha hitmap once on image load so pointer hit-testing
 * runs in <0.005ms pure CPU lookup with ZERO `gl.readPixels` GPU pipeline stalls.
 */
function bakePoseAlphaHitmap(img: HTMLImageElement): Uint8Array | null {
  if (typeof document === 'undefined' || !img.naturalWidth || !img.naturalHeight) return null;
  try {
    if (!sharedPoseHitmapCanvas) {
      sharedPoseHitmapCanvas = document.createElement('canvas');
      sharedPoseHitmapCanvas.width = HITMAP_W;
      sharedPoseHitmapCanvas.height = HITMAP_H;
      sharedPoseHitmapCtx = sharedPoseHitmapCanvas.getContext('2d', { willReadFrequently: true });
    }
    const ctx = sharedPoseHitmapCtx;
    if (!ctx) return null;
    ctx.clearRect(0, 0, HITMAP_W, HITMAP_H);
    ctx.drawImage(img, 0, 0, HITMAP_W, HITMAP_H);
    const data = ctx.getImageData(0, 0, HITMAP_W, HITMAP_H).data;
    const hitmap = new Uint8Array(HITMAP_W * HITMAP_H);
    for (let i = 0; i < hitmap.length; i++) {
      hitmap[i] = data[i * 4 + 3];
    }
    return hitmap;
  } catch {
    return null;
  }
}

function sampleCpuHitmap(
  hitmap: Uint8Array,
  u: number,
  v: number,
  alphaThreshold: number
): boolean {
  if (u < 0 || u > 1 || v < 0 || v > 1) return false;
  const cx = Math.min(HITMAP_W - 1, Math.max(0, Math.floor(u * HITMAP_W)));
  const cy = Math.min(HITMAP_H - 1, Math.max(0, Math.floor(v * HITMAP_H)));
  if (hitmap[cy * HITMAP_W + cx] >= alphaThreshold) return true;
  // 3x3 (±1 cell) cushion compensates gently for subtle outer hair-tip breeze
  const x0 = cx > 0 ? cx - 1 : 0;
  const x1 = cx + 1 < HITMAP_W ? cx + 1 : HITMAP_W - 1;
  const y0 = cy > 0 ? cy - 1 : 0;
  const y1 = cy + 1 < HITMAP_H ? cy + 1 : HITMAP_H - 1;
  for (let yy = y0; yy <= y1; yy++) {
    const row = yy * HITMAP_W;
    for (let xx = x0; xx <= x1; xx++) {
      if (hitmap[row + xx] >= alphaThreshold) return true;
    }
  }
  return false;
}

interface ActiveTransitionState {
  prevKey: string;
  prevLoaded: LoadedPoseTexture;
  prevAnchorXOverride?: number;
  prevAnchorYOverride?: number;
  prevFlipX: boolean;
  prevOutfitBehavior?: OutfitBehaviorMode;
  prevActiveActionId?: string | null;
  prevClipBounds: [number, number, number, number];
  elapsedSec: number;
  durationSec: number;
}

interface RigidTransformState {
  pivU: number;
  pivV: number;
  rotRad: number;
  shiftU: number;
  shiftV: number;
  scale: number;
  spinCosX: number;
  imgAspect: number;
  isCeilingSwing: boolean;
}

interface ActionMotionOutput {
  rotRad: number;
  shiftU: number;
  shiftV: number;
  scaleDelta: number;
  spinCosX: number;
  shimmer: number;
}

/**
 * Evaluates unmistakable, joyful, pure rigid-body choreography for ALL 20 Play Drawer actions
 * on custom outfits (ZERO rubbery squash-stretch, ZERO torso/face UV distortion!).
 */
function evalOutfitActionChoreography(
  actionId: string | null | undefined,
  t: number,
  blend: number,
  out: ActionMotionOutput
): void {
  out.rotRad = 0;
  out.shiftU = 0;
  out.shiftV = 0;
  out.scaleDelta = 0;
  out.spinCosX = 1;
  out.shimmer = 0;
  if (!actionId || blend <= 1e-4) return;

  let rot = 0;
  let dx = 0;
  let dy = 0;
  let ds = 0;
  let spinX = 1;
  let shim = 0;

  switch (actionId) {
    case 'wave': {
      const cadence = Math.sin(t * 4.2);
      rot = 0.036 + cadence * 0.024;
      dy = -0.01 * (0.5 + 0.5 * cadence);
      dx = 0.008 * cadence;
      shim = 0.16;
      break;
    }
    case 'happy_jump': {
      const hop = Math.abs(Math.sin(t * 4.2));
      dy = -0.042 * hop;
      rot = Math.sin(t * 4.2) * 0.036;
      dx = Math.sin(t * 2.1) * 0.012;
      shim = 0.24 * hop;
      break;
    }
    case 'idol_dance': {
      const beat = Math.sin(t * 3.2);
      const step = Math.abs(Math.sin(t * 6.4));
      dx = beat * 0.024;
      rot = beat * 0.055;
      dy = -0.022 * step;
      shim = 0.2 + 0.1 * step;
      break;
    }
    case 'cat_stretch': {
      const lift = 0.5 - 0.5 * Math.cos(t * 1.9);
      dy = -0.02 * lift;
      rot = 0.028 * lift;
      shim = 0.14 * lift;
      break;
    }
    case 'magic_cast': {
      dy = -0.028 - Math.sin(t * 2.4) * 0.008;
      dx = Math.sin(t * 1.8) * 0.01;
      rot = Math.sin(t * 2.0) * 0.034;
      shim = 0.45 + 0.18 * Math.sin(t * 4.4);
      break;
    }
    case 'wink_pose': {
      rot = 0.042 + Math.sin(t * 1.8) * 0.009;
      dx = 0.012;
      dy = -0.007;
      shim = 0.18;
      break;
    }
    case 'shy_wiggle': {
      rot = Math.sin(t * 3.6) * 0.034;
      dx = Math.sin(t * 3.6) * 0.012;
      dy = Math.abs(Math.sin(t * 3.6)) * 0.004;
      break;
    }
    case 'pout_huff': {
      const huff = Math.pow(Math.max(0, Math.sin(t * 2.8)), 4);
      rot = -0.042 - huff * 0.014;
      dx = -0.012;
      dy = -0.012 * huff;
      break;
    }
    case 'screen_peek': {
      dx = Math.sin(t * 1.5) * 0.015;
      rot = Math.sin(t * 1.5) * 0.032;
      ds = 0.032; // Uniform isotropic closer lean (zero squash/stretch!)
      break;
    }
    case 'sleepy_nod': {
      const nod = Math.pow(0.5 + 0.5 * Math.sin(t * 1.4), 3);
      rot = nod * 0.045;
      dy = nod * 0.012;
      break;
    }
    case 'surprised_jump': {
      const hop = Math.pow(Math.max(0, Math.sin(t * 3.6)), 2);
      dy = -0.04 * hop;
      rot = Math.sin(t * 5.2) * 0.028;
      shim = 0.22 * hop;
      break;
    }
    case 'dizzy_shake': {
      rot = Math.sin(t * 3.0) * 0.056;
      dx = Math.cos(t * 3.0) * 0.016;
      dy = Math.sin(t * 6.0) * 0.005;
      break;
    }
    case 'starlight_float': {
      dy = -0.032 + Math.sin(t * 1.65) * 0.011;
      dx = Math.sin(t * 1.15) * 0.012;
      rot = Math.sin(t * 1.35) * 0.028;
      shim = 0.34;
      break;
    }
    case 'heart_kiss': {
      const kiss = 0.5 + 0.5 * Math.sin(t * 2.2);
      rot = 0.044 + Math.sin(t * 2.2) * 0.012;
      dx = 0.014 * kiss;
      dy = -0.012 * kiss;
      shim = 0.28;
      break;
    }
    case 'cat_groom': {
      rot = Math.sin(t * 2.4) * 0.028;
      dx = Math.sin(t * 2.4) * 0.006;
      dy = Math.sin(t * 2.4) * 0.005;
      break;
    }
    case 'peekaboo': {
      const p = Math.sin(t * 3.0);
      dx = p * 0.034;
      rot = p * 0.048;
      dy = -Math.max(0, p) * 0.018;
      shim = Math.max(0, p) * 0.24;
      break;
    }
    case 'curtsy_bow': {
      const bow = 0.5 - 0.5 * Math.cos(t * 2.0);
      rot = 0.075 * bow;
      dy = 0.022 * bow;
      dx = 0.008 * bow;
      shim = 0.18 * bow;
      break;
    }
    case 'ear_wiggle': {
      const pulse = Math.sin(t * 5.2) * Math.pow(0.5 + 0.5 * Math.sin(t * 1.9), 2);
      rot = pulse * 0.034;
      dy = -Math.abs(pulse) * 0.008;
      shim = 0.16;
      break;
    }
    case 'spin_twirl': {
      // Crisp 2.5D rigid horizontal turntable cosine spin + joyful vertical lift!
      const rawCos = Math.cos(t * 4.2);
      const lift = 0.5 + 0.5 * Math.sin(t * 4.2);
      // Avoid exact 0-width degenerate line while passing cleanly through a full 360° visual spin
      spinX = Math.abs(rawCos) < 0.06 ? (rawCos >= 0 ? 0.06 : -0.06) : rawCos;
      rot = Math.sin(t * 4.2) * 0.03;
      dy = -0.02 * lift;
      shim = 0.3 + 0.16 * (1 - Math.abs(rawCos));
      break;
    }
    case 'blowing_bubbles': {
      rot = -0.02 + Math.sin(t * 1.6) * 0.02;
      dy = -0.01 - Math.sin(t * 1.6) * 0.006;
      dx = Math.sin(t * 1.2) * 0.008;
      shim = 0.26 + 0.1 * Math.sin(t * 2.6);
      break;
    }
    default:
      break;
  }

  out.rotRad = rot * blend;
  out.shiftU = dx * blend;
  out.shiftV = dy * blend;
  out.scaleDelta = ds * blend;
  out.spinCosX = 1 + (spinX - 1) * blend;
  out.shimmer = shim * blend;
}

/**
 * Computes organic, calm, non-jello idle micro-habits every 8.5 seconds
 * (curious slight head/body tilt pause, subtle weight-shift poise)
 * so grounded outfits/poses feel gently alive without ever wobbling like jelly.
 */
function evalIdleMicroHabit(t: number): { rotRad: number; shiftV: number } {
  const cycle = (t % 8.5) / 8.5;
  const bell = smoothstep(0.18, 0.34, cycle) * (1 - smoothstep(0.52, 0.7, cycle));
  const sign = Math.floor(t / 8.5) % 2 === 0 ? 1 : -1;
  return {
    rotRad: sign * 0.009 * bell,
    shiftV: -0.0004 * bell,
  };
}

const GRID_COLS = 20;
const GRID_ROWS = 20;
const VERT_COUNT = (GRID_COLS + 1) * (GRID_ROWS + 1);
const INDEX_COUNT = GRID_COLS * GRID_ROWS * 6;

/**
 * Crisp WebGL2 Rigid-Body Living Pose & Full-Outfit Renderer (20x20 grid, 441 vertices, 800 triangles).
 *
 * Wave 12 upgrades:
 * - Full 73-pose 8-outfit matrix with smart active-outfit lazy loading & LRU GPU cache (<= 28 textures)
 * - ZERO head-clipping (hard top-bbox safety clamp on all non-clipped full-body poses/outfits)
 * - Tightened side-peek exposure (`0.420` / `0.580`) synced 1:1 with desktopWorldService
 * - Strictly localized radial Gaussian tactile pull (`setTactilePull`) with ζ = 0.92 spring-back
 * - ZERO rubbery/jello global squash-stretch (`fRxSquashX === 1.0`, `fRxSquashY === 1.0` strictly!)
 * - Exact inverse UV/client projection (`clientPointToImageUV` / `imageUVToClientPoint`)
 */
export class PoseMeshRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;
  private readonly posBuffer: WebGLBuffer;
  private readonly uvBuffer: WebGLBuffer;
  private readonly indexBuffer: WebGLBuffer;
  private readonly uTex: WebGLUniformLocation | null;
  private readonly uAmbientTint: WebGLUniformLocation | null;
  private readonly uRimColor: WebGLUniformLocation | null;
  private readonly uOpacity: WebGLUniformLocation | null;
  private readonly uShimmer: WebGLUniformLocation | null;
  private readonly uClipBounds: WebGLUniformLocation | null;
  private readonly anisoExt: EXT_texture_filter_anisotropic | null;
  private readonly maxAniso: number;

  private readonly uvs = new Float32Array(VERT_COUNT * 2);
  private readonly clipPositions = new Float32Array(VERT_COUNT * 2);

  // Cached quad, clip & rigid transform from last rendered frame for exact 0-stall CPU hit-testing & UV projection
  private hasDrawnFrame = false;
  private lastQuadLeft = 0;
  private lastQuadTop = 0;
  private lastQuadW = 0;
  private lastQuadH = 0;
  private lastFlipX = false;
  private lastPanX = 0;
  private lastPanY = 0;
  private lastClipBounds: [number, number, number, number] = [-2, 3, -2, 3];
  private lastRigid: RigidTransformState = {
    pivU: 0.5,
    pivV: 0.5,
    rotRad: 0,
    shiftU: 0,
    shiftV: 0,
    scale: 1,
    spinCosX: 1,
    imgAspect: 0.75,
    isCeilingSwing: false,
  };
  private lastPrevQuadLeft = 0;
  private lastPrevQuadTop = 0;
  private lastPrevQuadW = 0;
  private lastPrevQuadH = 0;
  private lastPrevFlipX = false;
  private lastPrevClipBounds: [number, number, number, number] = [-2, 3, -2, 3];
  private lastPrevRigid: RigidTransformState = {
    pivU: 0.5,
    pivV: 0.5,
    rotRad: 0,
    shiftU: 0,
    shiftV: 0,
    scale: 1,
    spinCosX: 1,
    imgAspect: 0.75,
    isCeilingSwing: false,
  };

  // Manifests & Smart Lazy LRU GPU Texture Cache (<= 28 textures)
  private manifest: PoseManifest | null = null;
  private outfitManifest: FullOutfitManifest | null = null;
  private readonly textures = new Map<PoseAssetId, LoadedPoseTexture>();
  private readonly outfitTextures = new Map<string, LoadedPoseTexture>();
  private readonly loadingKeys = new Set<string>();
  private lruClock = 0;
  private preloadedOutfitId = 'starlight_idol';
  private loadVersion = 0;
  private outfitLoadVersion = 0;
  private disposed = false;
  private contextLost = false;

  // Ambient lighting harmony (matches Live2DWebGLRenderer)
  private ambientTint: [number, number, number] = [1, 1, 1];
  private rimColor: [number, number, number, number] = [0, 0, 0, 0];
  private ambientDirty = true;

  // Critically damped internal motion state (zero twitching, silky continuity)
  private lastTimeSec: number | null = null;
  private smoothGazeX = 0;
  private smoothGazeY = 0;
  private smoothTalk = 0;
  private smoothMood = 0;
  private smoothActionPulse = 0;
  private smoothBodySwayX = 0;
  private smoothFlightBankRad = 0;
  private smoothFlightPitchRad = 0;
  private smoothFlightSpeed = 0;
  private dangleAngle = 0;
  private dangleVel = 0;

  // Localized tactile pull state + ζ = 0.92 spring-back ODE (strictly localized radial Gaussian, ZERO global jello!)
  private tactileActive = false;
  private tactileZone: TactilePullZone = 'hem';
  private tactileOriginU = 0.5;
  private tactileOriginV = 0.5;
  private tactileTargetU = 0;
  private tactileTargetV = 0;
  private tactileCurU = 0;
  private tactileCurV = 0;
  private tactileVelU = 0;
  private tactileVelV = 0;

  // Smooth action blend state for custom outfits
  private currentActionId: string | null = null;
  private actionBlend = 0;
  private readonly actionOutScratch: ActionMotionOutput = {
    rotRad: 0,
    shiftU: 0,
    shiftV: 0,
    scaleDelta: 0,
    spinCosX: 1,
    shimmer: 0,
  };

  // Dual-layer GPU cross-dissolve state (silky alpha dissolve, zero elastic scale pop!)
  private activeAssetKey: string | null = null;
  private activeLoaded: LoadedPoseTexture | null = null;
  private activeAnchorXOverride?: number;
  private activeAnchorYOverride?: number;
  private activeFlipX = false;
  private activeOutfitBehavior?: OutfitBehaviorMode;
  private activeActionIdForTrans?: string | null;
  private activeClipBounds: [number, number, number, number] = [-2, 3, -2, 3];
  private transition: ActiveTransitionState | null = null;

  // Sustained interactive reaction state — STRICT anti-jello invariant: fRxSquashX === 1.0, fRxSquashY === 1.0 ALWAYS!
  private imperativeReaction: PoseReactionInput | null = null;
  private fRxActive = false;
  private fRxRot = 0;
  private fRxShiftX = 0;
  private fRxShiftY = 0;
  public readonly fRxSquashX = 1.0;
  public readonly fRxSquashY = 1.0;
  private fRxTailAmp = 0;
  private fRxTailFreq = 1.4;
  private fRxShimmer = 0;

  private readonly handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    this.textures.clear();
    this.outfitTextures.clear();
    this.loadingKeys.clear();
    this.transition = null;
    this.activeLoaded = null;
  };

  private readonly handleContextRestored = (): void => {
    this.contextLost = false;
    this.ambientDirty = true;
    if (this.manifest || this.outfitManifest) {
      this.preloadForOutfit(this.preloadedOutfitId);
    }
  };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      alpha: true,
      antialias: true,
      premultipliedAlpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    if (!gl) {
      throw new Error('WebGL2 context unavailable for PoseMeshRenderer');
    }
    this.gl = gl;
    this.canvas.addEventListener('webglcontextlost', this.handleContextLost, false);
    this.canvas.addEventListener('webglcontextrestored', this.handleContextRestored, false);

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    const program = gl.createProgram();
    if (!program) throw new Error('Unable to create WebGL2 program for PoseMeshRenderer');
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const info = gl.getProgramInfoLog(program) || 'Program link failed';
      gl.deleteProgram(program);
      throw new Error(info);
    }
    this.program = program;
    this.uTex = gl.getUniformLocation(program, 'u_tex');
    this.uAmbientTint = gl.getUniformLocation(program, 'u_ambientTint');
    this.uRimColor = gl.getUniformLocation(program, 'u_rimColor');
    this.uOpacity = gl.getUniformLocation(program, 'u_opacity');
    this.uShimmer = gl.getUniformLocation(program, 'u_shimmer');
    this.uClipBounds = gl.getUniformLocation(program, 'u_clipBounds');

    this.anisoExt =
      gl.getExtension('EXT_texture_filter_anisotropic') ||
      gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic') ||
      gl.getExtension('MOZ_EXT_texture_filter_anisotropic');
    this.maxAniso = this.anisoExt
      ? Math.min(8, gl.getParameter(this.anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 4)
      : 1;

    // Build static 20x20 UV grid & triangle indices once
    let vi = 0;
    for (let r = 0; r <= GRID_ROWS; r++) {
      const v = r / GRID_ROWS;
      for (let c = 0; c <= GRID_COLS; c++) {
        const u = c / GRID_COLS;
        this.uvs[vi++] = u;
        this.uvs[vi++] = v;
      }
    }
    const indices = new Uint16Array(INDEX_COUNT);
    let ii = 0;
    const stride = GRID_COLS + 1;
    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        const i00 = r * stride + c;
        const i10 = i00 + 1;
        const i01 = i00 + stride;
        const i11 = i01 + 1;
        indices[ii++] = i00;
        indices[ii++] = i10;
        indices[ii++] = i01;
        indices[ii++] = i10;
        indices[ii++] = i11;
        indices[ii++] = i01;
      }
    }

    const vao = gl.createVertexArray();
    const posBuffer = gl.createBuffer();
    const uvBuffer = gl.createBuffer();
    const indexBuffer = gl.createBuffer();
    if (!vao || !posBuffer || !uvBuffer || !indexBuffer) {
      throw new Error('Unable to allocate WebGL2 buffers for PoseMeshRenderer');
    }
    this.vao = vao;
    this.posBuffer = posBuffer;
    this.uvBuffer = uvBuffer;
    this.indexBuffer = indexBuffer;

    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.clipPositions.byteLength, gl.STREAM_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, uvBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.uvs, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    gl.disable(gl.CULL_FACE);
  }

  private createPoseTexture(img: HTMLImageElement): WebGLTexture {
    const gl = this.gl;
    const tex = gl.createTexture();
    if (!tex) throw new Error('Unable to create WebGLTexture for pose');
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (this.anisoExt) {
      gl.texParameterf(gl.TEXTURE_2D, this.anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, this.maxAniso);
    }
    gl.bindTexture(gl.TEXTURE_2D, null);
    return tex;
  }

  private evictLruTextures(protectKey: string): void {
    const gl = this.gl;
    while (this.textures.size + this.outfitTextures.size > MAX_GPU_TEXTURES) {
      let oldestTick = Infinity;
      let victimKind: 'pose' | 'outfit' | null = null;
      let victimKey = '';
      let victimTex: WebGLTexture | null = null;

      for (const [pid, item] of this.textures.entries()) {
        if (
          item.key === protectKey ||
          item === this.activeLoaded ||
          item === this.transition?.prevLoaded
        ) {
          continue;
        }
        if (item.lastUsedTick < oldestTick) {
          oldestTick = item.lastUsedTick;
          victimKind = 'pose';
          victimKey = pid;
          victimTex = item.texture;
        }
      }
      for (const [oid, item] of this.outfitTextures.entries()) {
        if (
          item.key === protectKey ||
          item === this.activeLoaded ||
          item === this.transition?.prevLoaded
        ) {
          continue;
        }
        if (item.lastUsedTick < oldestTick) {
          oldestTick = item.lastUsedTick;
          victimKind = 'outfit';
          victimKey = oid;
          victimTex = item.texture;
        }
      }

      if (!victimKind || !victimTex) break;
      if (!this.contextLost) {
        gl.deleteTexture(victimTex);
      }
      if (victimKind === 'pose') {
        this.textures.delete(victimKey as PoseAssetId);
      } else {
        this.outfitTextures.delete(victimKey);
      }
    }
  }

  private async ensurePoseLoaded(poseId: PoseAssetId, signal?: AbortSignal): Promise<void> {
    if (this.disposed || this.contextLost || signal?.aborted) return;
    if (this.textures.has(poseId)) return;
    const entry = this.manifest?.poses?.[poseId];
    if (!entry) return;
    const loadKey = `pose:${poseId}`;
    if (this.loadingKeys.has(loadKey)) return;
    this.loadingKeys.add(loadKey);
    const version = this.loadVersion;
    try {
      const img = await loadImage(entry.src, signal);
      if (this.disposed || this.contextLost || signal?.aborted || version !== this.loadVersion) {
        return;
      }
      if (this.textures.has(poseId)) return;
      const texture = this.createPoseTexture(img);
      const hitmap = bakePoseAlphaHitmap(img);
      this.textures.set(poseId, {
        key: loadKey,
        entry,
        texture,
        hitmap,
        lastUsedTick: ++this.lruClock,
      });
      this.evictLruTextures(loadKey);
    } catch {
      // Ignore transient decode/abort errors cleanly
    } finally {
      this.loadingKeys.delete(loadKey);
    }
  }

  private async ensureOutfitLoaded(outfitId: string, signal?: AbortSignal): Promise<void> {
    if (this.disposed || this.contextLost || signal?.aborted) return;
    if (this.outfitTextures.has(outfitId)) return;
    const entry = this.outfitManifest?.outfits?.[outfitId];
    if (!entry) return;
    const loadKey = `outfit:${outfitId}`;
    if (this.loadingKeys.has(loadKey)) return;
    this.loadingKeys.add(loadKey);
    const version = this.outfitLoadVersion;
    try {
      const img = await loadImage(entry.src, signal);
      if (
        this.disposed ||
        this.contextLost ||
        signal?.aborted ||
        version !== this.outfitLoadVersion
      ) {
        return;
      }
      if (this.outfitTextures.has(outfitId)) return;
      const texture = this.createPoseTexture(img);
      const hitmap = bakePoseAlphaHitmap(img);
      this.outfitTextures.set(outfitId, {
        key: loadKey,
        entry,
        texture,
        hitmap,
        lastUsedTick: ++this.lruClock,
      });
      this.evictLruTextures(loadKey);
    } catch {
      // Ignore transient decode/abort errors cleanly
    } finally {
      this.loadingKeys.delete(loadKey);
    }
  }

  /**
   * Smart active-outfit preloader: decodes & GPU-caches ONLY the active outfit's poses (~8–10 textures)
   * PLUS its separate footwear variants (`<base>_socks` & `<base>_barefoot`, +2 textures) in the
   * background so pulling off shoes -> socks -> barefoot cross-dissolves in 0ms with ZERO flash,
   * strictly respecting the `MAX_GPU_TEXTURES = 28` LRU cap!
   */
  public preloadForOutfit(outfitId: string | null | undefined, signal?: AbortSignal): void {
    const safeOutfit = normalizeBaseOutfitId(outfitId);
    this.preloadedOutfitId = safeOutfit;
    if (this.disposed || this.contextLost || signal?.aborted) return;

    if (this.outfitManifest?.outfits) {
      const outfitIdsToPreload: string[] = [];
      if (isStandingOutfitAssetId(safeOutfit)) {
        outfitIdsToPreload.push(safeOutfit);
      }
      if (SHOD_BASE_OUTFIT_SET.has(safeOutfit)) {
        outfitIdsToPreload.push(`${safeOutfit}_socks`, `${safeOutfit}_barefoot`);
      }
      for (const oid of outfitIdsToPreload) {
        if (this.outfitManifest.outfits[oid]) {
          void this.ensureOutfitLoaded(oid, signal);
        }
      }
    }
    if (this.manifest?.poses) {
      const poseIds = getOutfitPoseIds(safeOutfit);
      for (let i = 0; i < Math.min(poseIds.length, 10); i++) {
        void this.ensurePoseLoaded(poseIds[i], signal);
      }
    }
  }

  /**
   * Installs the `poses.json` manifest immediately and lazily preloads ONLY the active outfit's
   * poses (~10 textures) instead of eagerly uploading all 73 textures on startup.
   */
  public async loadManifest(
    manifest: PoseManifest,
    signal?: AbortSignal,
    initialOutfitId?: string
  ): Promise<void> {
    if (this.disposed || this.contextLost || signal?.aborted) return;
    this.manifest = manifest;
    ++this.loadVersion;

    for (const loaded of this.textures.values()) {
      this.gl.deleteTexture(loaded.texture);
    }
    this.textures.clear();

    const targetOutfit = initialOutfitId ?? this.preloadedOutfitId;
    this.preloadedOutfitId = targetOutfit;
    const initialIds = getOutfitPoseIds(targetOutfit).slice(0, 10);
    await Promise.allSettled(initialIds.map((pid) => this.ensurePoseLoaded(pid, signal)));
  }

  /** Convenience helper that fetches `poses.json` and preloads the active outfit's poses. */
  public async loadFromUrl(
    manifestUrl: string,
    signal?: AbortSignal,
    initialOutfitId?: string
  ): Promise<PoseManifest | null> {
    const manifest = await loadPoseManifest(manifestUrl, signal);
    if (this.disposed || signal?.aborted) return null;
    await this.loadManifest(manifest, signal, initialOutfitId);
    return manifest;
  }

  /**
   * Installs the `outfits.json` manifest immediately and preloads ONLY the active custom outfit
   * (if one is selected) while all other custom outfits decode lazily on demand.
   */
  public async loadOutfitsManifest(
    manifest: FullOutfitManifest,
    signal?: AbortSignal
  ): Promise<void> {
    if (this.disposed || this.contextLost || signal?.aborted) return;
    this.outfitManifest = manifest;
    ++this.outfitLoadVersion;

    for (const loaded of this.outfitTextures.values()) {
      this.gl.deleteTexture(loaded.texture);
    }
    this.outfitTextures.clear();

    const preloadBase = normalizeBaseOutfitId(this.preloadedOutfitId);
    const initialOutfits: string[] = [];
    if (isStandingOutfitAssetId(preloadBase) && manifest.outfits[preloadBase]) {
      initialOutfits.push(preloadBase);
    }
    if (SHOD_BASE_OUTFIT_SET.has(preloadBase)) {
      if (manifest.outfits[`${preloadBase}_socks`]) initialOutfits.push(`${preloadBase}_socks`);
      if (manifest.outfits[`${preloadBase}_barefoot`]) initialOutfits.push(`${preloadBase}_barefoot`);
    }
    if (initialOutfits.length > 0) {
      await Promise.allSettled(initialOutfits.map((oid) => this.ensureOutfitLoaded(oid, signal)));
    }
  }

  /** Convenience helper that fetches `outfits.json` and prepares lazy outfit textures. */
  public async loadOutfitsFromUrl(
    manifestUrl: string,
    signal?: AbortSignal
  ): Promise<FullOutfitManifest | null> {
    const manifest = await loadFullOutfitManifest(manifestUrl, signal);
    if (this.disposed || signal?.aborted) return null;
    await this.loadOutfitsManifest(manifest, signal);
    return manifest;
  }

  /** Returns true if `poseId` is declared in the loaded manifest (or already GPU-cached) so lazy-loading never reverts outfits. */
  public hasPose(poseId: PoseAssetId): boolean {
    return Boolean(this.textures.has(poseId) || this.manifest?.poses?.[poseId]);
  }

  public getPoseEntry(poseId: PoseAssetId): PoseAssetEntry | null {
    return this.textures.get(poseId)?.entry ?? this.manifest?.poses?.[poseId] ?? null;
  }

  /** Returns true if `outfitId` is declared in the loaded outfit manifest (or already GPU-cached). */
  public hasOutfit(outfitId: string): boolean {
    return Boolean(this.outfitTextures.has(outfitId) || this.outfitManifest?.outfits?.[outfitId]);
  }

  public getOutfitEntry(outfitId: string): PoseAssetEntry | null {
    return this.outfitTextures.get(outfitId)?.entry ?? this.outfitManifest?.outfits?.[outfitId] ?? null;
  }

  /** Returns current count of live GPU-resident textures (strictly bounded <= 28 by LRU cache). */
  public getLoadedTextureCount(): number {
    return this.textures.size + this.outfitTextures.size;
  }

  /** Returns the active loaded pose or outfit manifest entry (including `faceAnchor`), if drawn. */
  public getActiveEntry(): PoseAssetEntry | null {
    return this.activeLoaded?.entry ?? null;
  }

  /**
   * Sets or releases tactile pull interaction (`hem`, `tail`, `ear`, `hairpin`, `foot`):
   * - `ear`, `hairpin`, `foot`: 100% rigid-body lean/recoil ONLY (ZERO vertex UV mesh warping —
   *   head, skull, face, eyes, and feet NEVER deform like taffy!).
   * - `hem` (`<= 0.018` UV, radius `0.090`) & `tail` (`<= 0.020` UV, radius `0.085`): tight,
   *   strictly-guarded subtle cloth/fur pinch with hard upper-body & center-body protection.
   * Releasing (`null` or `active: false`) smoothly springs back via a critically-damped ODE (`ζ = 0.92`).
   */
  public setTactilePull(state: TactilePullState | null): void {
    if (!state || !state.active) {
      this.tactileActive = false;
      this.tactileTargetU = 0;
      this.tactileTargetV = 0;
      return;
    }
    const maxMag = resolveTactileMaxMag(state.zone);
    if (this.tactileZone !== state.zone) {
      const curMag = Math.hypot(this.tactileCurU, this.tactileCurV);
      if (curMag > maxMag) {
        const s = maxMag / curMag;
        this.tactileCurU *= s;
        this.tactileCurV *= s;
      }
    }
    this.tactileActive = true;
    this.tactileZone = state.zone;
    this.tactileOriginU = clamp(Number.isFinite(state.originU) ? state.originU : 0.5, 0, 1);
    this.tactileOriginV = clamp(Number.isFinite(state.originV) ? state.originV : 0.5, 0, 1);
    const rawU = Number.isFinite(state.pullU) ? state.pullU : 0;
    const rawV = Number.isFinite(state.pullV) ? state.pullV : 0;
    const mag = Math.hypot(rawU, rawV);
    if (mag > maxMag) {
      const s = maxMag / mag;
      this.tactileTargetU = rawU * s;
      this.tactileTargetV = rawV * s;
    } else {
      this.tactileTargetU = rawU;
      this.tactileTargetV = rawV;
    }
  }

  /** Applies subtle circadian tint and top-down rim lighting matching Live2DWebGLRenderer. */
  public setAmbientLighting(config?: AmbientLightingConfig | null): void {
    const clampTint = (v: number) => (Number.isFinite(v) ? clamp(v, 0.88, 1.08) : 1.0);
    const clamp01 = (v: number) => (Number.isFinite(v) ? clamp(v, 0, 1) : 0);
    if (!config) {
      this.ambientTint = [1, 1, 1];
      this.rimColor = [0, 0, 0, 0];
    } else {
      const t = config.tint;
      this.ambientTint = t ? [clampTint(t[0]), clampTint(t[1]), clampTint(t[2])] : [1, 1, 1];
      const rc = config.rimColor;
      const strength =
        typeof config.rimStrength === 'number' && Number.isFinite(config.rimStrength)
          ? clamp(config.rimStrength, 0, 0.35)
          : 0;
      this.rimColor = rc
        ? [clamp01(rc[0]), clamp01(rc[1]), clamp01(rc[2]), strength]
        : [0.7, 0.78, 1.0, strength];
    }
    this.ambientDirty = true;
  }

  /**
   * Resets internal active-asset tracking so re-entering PoseMeshRenderer later won't ghost-blend
   * an old pose, while KEEPING the last rendered pixels intact in the framebuffer.
   */
  public resetForStandby(): void {
    this.transition = null;
    this.activeAssetKey = null;
    this.activeLoaded = null;
    this.activeFlipX = false;
    this.lastFlipX = false;
    this.lastPrevFlipX = false;
    this.hasDrawnFrame = false;
    this.tactileActive = false;
    this.tactileTargetU = 0;
    this.tactileTargetV = 0;
    this.tactileCurU = 0;
    this.tactileCurV = 0;
    this.tactileVelU = 0;
    this.tactileVelV = 0;
  }

  /**
   * Clears transition/active state. Pass `{ keepPixels: true }` when handing off to the 47-part
   * standing rig to avoid any 1-frame blank canvas flash.
   */
  public clear(opts?: { keepPixels?: boolean }): void {
    this.resetForStandby();
    if (opts?.keepPixels || this.disposed || this.contextLost) return;
    const gl = this.gl;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  /**
   * Pre-warms the framebuffer cleanly with the target pose or outfit at full opacity before
   * fading this canvas in over the 47-part standing rig.
   */
  public preparePrewarm(
    kind: 'pose' | 'outfit',
    id: string,
    input: Partial<Omit<OutfitRenderInput, 'outfitId'>> = {}
  ): boolean {
    if (this.disposed || this.contextLost) return false;
    this.transition = null;
    this.activeAssetKey = null;
    this.activeLoaded = null;
    if (kind === 'pose') {
      return this.render({ ...input, poseId: id as PoseAssetId });
    }
    return this.renderOutfit({ ...input, outfitId: id });
  }

  /** Imperatively triggers a sustained (2.2–3.4s) crisp rigid-body reaction on the active pose/outfit. */
  public triggerReaction(
    kind: PoseReactionKind,
    opts?: { durationSec?: number; dirX?: number; nowSec?: number }
  ): void {
    const startedAtSec =
      typeof opts?.nowSec === 'number' && Number.isFinite(opts.nowSec)
        ? opts.nowSec
        : performance.now() / 1000;
    const durationSec =
      typeof opts?.durationSec === 'number' && Number.isFinite(opts.durationSec) && opts.durationSec > 0.2
        ? opts.durationSec
        : POSE_REACTION_DEFAULT_DURATIONS[kind];
    this.imperativeReaction = {
      kind,
      startedAtSec,
      durationSec,
      dirX: opts?.dirX,
    };
  }

  public getActiveReaction(nowSec = performance.now() / 1000): PoseReactionInput | null {
    const rx = this.imperativeReaction;
    if (!rx) return null;
    if (nowSec - rx.startedAtSec >= rx.durationSec) {
      this.imperativeReaction = null;
      return null;
    }
    return rx;
  }

  public clearReaction(): void {
    this.imperativeReaction = null;
    this.fRxActive = false;
  }

  /** Returns true while a smooth GPU dual-layer cross-dissolve, sustained reaction, or tactile spring-back is active. */
  public isTransitioning(): boolean {
    return (
      this.transition !== null ||
      this.fRxActive ||
      this.tactileActive ||
      Math.hypot(this.tactileCurU, this.tactileCurV) > 1e-4
    );
  }

  /** Cancels any active outgoing cross-dissolve layer. */
  public resetTransition(): void {
    this.transition = null;
  }

  private evaluateReactionFrame(rx: PoseReactionInput | null | undefined, nowSec: number): void {
    this.fRxActive = false;
    this.fRxRot = 0;
    this.fRxShiftX = 0;
    this.fRxShiftY = 0;
    // STRICT ANTI-JELLO INVARIANT: fRxSquashX === 1.0 and fRxSquashY === 1.0 EVERYWHERE (0.0% squash/stretch!)
    this.fRxTailAmp = 0;
    this.fRxTailFreq = 1.4;
    this.fRxShimmer = 0;

    if (!rx) return;
    const dur =
      Number.isFinite(rx.durationSec) && rx.durationSec > 0.2
        ? rx.durationSec
        : POSE_REACTION_DEFAULT_DURATIONS[rx.kind] ?? 2.4;
    const age = nowSec - rx.startedAtSec;
    if (!Number.isFinite(age) || age < 0 || age >= dur) {
      if (this.imperativeReaction === rx && age >= dur) {
        this.imperativeReaction = null;
      }
      return;
    }

    const fadeIn = smoothstep(0, Math.min(0.18, dur * 0.16), age);
    const fadeOut = 1 - smoothstep(Math.max(0.22, dur - 0.55), dur, age);
    const env = fadeIn * fadeOut;
    if (env <= 1e-4) return;

    const dir =
      typeof rx.dirX === 'number' && Number.isFinite(rx.dirX) && Math.abs(rx.dirX) > 0.05
        ? Math.sign(rx.dirX)
        : 1;

    this.fRxActive = true;

    switch (rx.kind) {
      case 'head_pat_happy': {
        this.fRxRot = (dir * 0.022 + Math.sin(age * 2.4) * 0.008) * env;
        this.fRxShiftY = -0.002 * (0.5 + 0.5 * Math.sin(age * 2.6)) * env;
        this.fRxTailAmp = 0.003 * env;
        this.fRxTailFreq = 1.6;
        this.fRxShimmer = 0.22 * env;
        break;
      }
      case 'cheek_poke_shy': {
        const recoil = Math.exp(-age * 1.6) * smoothstep(0, 0.12, age);
        this.fRxShiftX = -dir * 0.01 * recoil + Math.sin(age * 3.0) * 0.003 * env;
        this.fRxRot = -dir * 0.026 * recoil + Math.sin(age * 2.6) * 0.009 * env;
        this.fRxTailAmp = 0.0026 * env;
        this.fRxTailFreq = 1.5;
        this.fRxShimmer = 0.16 * env;
        break;
      }
      case 'chin_purr': {
        const purr = 0.5 + 0.5 * Math.sin(age * 2.4);
        this.fRxRot = Math.sin(age * 1.6) * 0.018 * env;
        this.fRxShiftY = (-0.004 - 0.002 * purr) * env;
        this.fRxTailAmp = 0.0028 * env;
        this.fRxTailFreq = 1.4;
        this.fRxShimmer = 0.18 * env;
        break;
      }
      case 'tail_startle': {
        const hop = Math.sin(clamp(age / 0.48, 0, 1) * Math.PI);
        this.fRxShiftY = -0.024 * hop;
        this.fRxRot = Math.sin(age * 3.4) * 0.02 * env;
        this.fRxTailAmp = 0.003 * env;
        this.fRxTailFreq = 1.8;
        this.fRxShimmer = 0.2 * hop;
        break;
      }
      case 'magic_spark': {
        const lift = smoothstep(0, 0.42, age) * fadeOut;
        this.fRxShiftY = -0.022 * lift - Math.sin(age * 2.0) * 0.004 * env;
        this.fRxShiftX = Math.sin(age * 1.6) * 0.007 * env;
        this.fRxRot = Math.sin(age * 1.6) * 0.02 * env;
        this.fRxTailAmp = 0.0028 * env;
        this.fRxTailFreq = 1.5;
        this.fRxShimmer = (0.55 + 0.2 * Math.sin(age * 4.0)) * env;
        break;
      }
      case 'dizzy_swirl': {
        this.fRxRot = Math.sin(age * 2.6) * 0.036 * env;
        this.fRxShiftX = Math.cos(age * 2.6) * 0.009 * env;
        this.fRxShiftY = Math.sin(age * 5.2) * 0.0025 * env;
        this.fRxTailAmp = 0.0028 * env;
        this.fRxTailFreq = 1.5;
        break;
      }
      case 'cheer_hop': {
        const h1 = Math.sin(clamp((age - 0.06) / 0.52, 0, 1) * Math.PI);
        const h2 = Math.sin(clamp((age - 0.72) / 0.52, 0, 1) * Math.PI);
        const hops = h1 + h2 * 0.85;
        this.fRxShiftY = -0.025 * hops;
        this.fRxShiftX = Math.sin(age * 2.6) * 0.007 * env;
        this.fRxRot = Math.sin(age * 2.6) * 0.022 * env;
        this.fRxTailAmp = 0.003 * env;
        this.fRxTailFreq = 1.6;
        this.fRxShimmer = 0.24 * env;
        break;
      }
    }
  }

  /**
   * Renders one crisp rigid-body animated frame for the requested pose.
   * Automatically triggers on-demand texture decoding if not yet GPU-resident while preserving
   * the previous rendered asset smoothly (ZERO blank flash!).
   */
  public render(input: PoseRenderInput): boolean {
    if (this.disposed || this.contextLost) return false;
    const loaded = this.textures.get(input.poseId);
    if (!loaded) {
      if (this.manifest?.poses?.[input.poseId]) {
        void this.ensurePoseLoaded(input.poseId);
      }
      // Keep rendering previous asset smoothly while decoding so there is ZERO blank flash!
      if (this.activeLoaded && this.activeAssetKey) {
        return this.renderLoadedAsset(
          this.activeAssetKey,
          this.activeLoaded,
          input,
          this.activeOutfitBehavior,
          this.activeActionIdForTrans ?? null,
          undefined
        );
      }
      return false;
    }
    loaded.lastUsedTick = ++this.lruClock;
    const autoClip: ClipEdgeMode =
      input.poseId === 'peek_left' ? 'left' : input.poseId === 'peek_right' ? 'right' : 'none';
    return this.renderLoadedAsset(`pose:${input.poseId}`, loaded, input, undefined, null, autoClip);
  }

  /**
   * Renders one crisp rigid-body animated frame for ANY of the 7 full-body real outfits,
   * supporting all 10 `outfitBehavior`s, tightened shader edge-clip (`0.420`/`0.580`/`0.740`),
   * localized tactile pulls, and all 20 Play Drawer actions (`activeActionId`).
   */
  public renderOutfit(input: OutfitRenderInput): boolean {
    if (this.disposed || this.contextLost) return false;
    const loaded = this.outfitTextures.get(input.outfitId);
    const behavior: OutfitBehaviorMode = input.outfitBehavior ?? 'standing';
    if (!loaded) {
      if (this.outfitManifest?.outfits?.[input.outfitId]) {
        void this.ensureOutfitLoaded(input.outfitId);
      }
      // Keep rendering previous asset smoothly while decoding so there is ZERO blank flash!
      if (this.activeLoaded && this.activeAssetKey) {
        return this.renderLoadedAsset(
          this.activeAssetKey,
          this.activeLoaded,
          input,
          this.activeOutfitBehavior,
          this.activeActionIdForTrans ?? null,
          undefined
        );
      }
      return false;
    }
    loaded.lastUsedTick = ++this.lruClock;
    return this.renderLoadedAsset(
      `outfit:${input.outfitId}:${behavior}`,
      loaded,
      input,
      behavior,
      input.activeActionId ?? null,
      input.clipEdge
    );
  }

  private renderLoadedAsset(
    assetKey: string,
    loaded: LoadedPoseTexture,
    input: Omit<PoseRenderInput, 'poseId'>,
    outfitBehavior: OutfitBehaviorMode | undefined,
    activeActionId: string | null,
    clipEdge: ClipEdgeMode | undefined
  ): boolean {
    const gl = this.gl;
    const rawDpr =
      this.canvas.ownerDocument.defaultView?.devicePixelRatio || window.devicePixelRatio || 1;
    const clientW = Math.max(1, this.canvas.clientWidth);
    const clientH = Math.max(1, this.canvas.clientHeight);
    const minCrispDpr = clientW * clientH <= 420000 ? 2.0 : 1.5;
    const targetDpr = Math.min(Math.max(rawDpr, minCrispDpr), 2.0);
    const maxBackingDim = 2400;
    const dprCap = Math.min(1, maxBackingDim / Math.max(clientW * targetDpr, clientH * targetDpr));
    const dpr = targetDpr * dprCap;
    const displayW = Math.max(1, Math.floor(clientW * dpr));
    const displayH = Math.max(1, Math.floor(clientH * dpr));
    if (this.canvas.width !== displayW || this.canvas.height !== displayH) {
      this.canvas.width = displayW;
      this.canvas.height = displayH;
    }

    const nowSec =
      typeof input.timeSec === 'number' && Number.isFinite(input.timeSec)
        ? input.timeSec
        : performance.now() / 1000;
    const dt =
      this.lastTimeSec === null ? 0.016 : clamp(nowSec - this.lastTimeSec, 0.001, 0.05);
    this.lastTimeSec = nowSec;

    const flipX = Boolean(input.flipX);
    const clipBounds = resolveClipBounds(clipEdge, outfitBehavior, loaded.entry.motionPreset);

    if (this.activeAssetKey !== assetKey) {
      if (this.activeAssetKey && this.activeLoaded) {
        const durMs =
          typeof input.transitionDurationMs === 'number' && Number.isFinite(input.transitionDurationMs)
            ? clamp(input.transitionDurationMs, 120, 900)
            : 380;
        this.transition = {
          prevKey: this.activeAssetKey,
          prevLoaded: this.activeLoaded,
          prevAnchorXOverride: this.activeAnchorXOverride,
          prevAnchorYOverride: this.activeAnchorYOverride,
          prevFlipX: this.activeFlipX,
          prevOutfitBehavior: this.activeOutfitBehavior,
          prevActiveActionId: this.activeActionIdForTrans,
          prevClipBounds: [...this.activeClipBounds] as [number, number, number, number],
          elapsedSec: 0,
          durationSec: durMs / 1000,
        };
      }
      this.activeAssetKey = assetKey;
      this.activeLoaded = loaded;
      this.activeAnchorXOverride = input.anchorXOverride;
      this.activeAnchorYOverride = input.anchorYOverride;
      this.activeFlipX = flipX;
      this.activeOutfitBehavior = outfitBehavior;
      this.activeActionIdForTrans = activeActionId;
      this.activeClipBounds = clipBounds;
      if (loaded.entry.motionPreset !== 'grab_dangle' && outfitBehavior !== 'dangle') {
        this.dangleAngle *= 0.25;
        this.dangleVel = 0;
      }
    } else {
      this.activeLoaded = loaded;
      this.activeAnchorXOverride = input.anchorXOverride;
      this.activeAnchorYOverride = input.anchorYOverride;
      this.activeFlipX = flipX;
      this.activeOutfitBehavior = outfitBehavior;
      this.activeActionIdForTrans = activeActionId;
      this.activeClipBounds = clipBounds;
    }

    // Smooth action blend ramp (~180ms) so entering/exiting any of the 20 actions never snaps
    if (activeActionId) {
      this.currentActionId = activeActionId;
      this.actionBlend = clamp(this.actionBlend + dt / 0.18, 0, 1);
    } else if (this.actionBlend > 0) {
      this.actionBlend = clamp(this.actionBlend - dt / 0.2, 0, 1);
      if (this.actionBlend <= 0) this.currentActionId = null;
    }

    // Smoothly damped kinematic inputs — calm flight smoothing with tau = 0.28s (ZERO flight twitch!)
    const gazeAlpha = 1 - Math.exp(-dt * 4.5);
    const talkAlpha = 1 - Math.exp(-dt * 6.0);
    const moodAlpha = 1 - Math.exp(-dt * 3.2);
    const actionAlpha = 1 - Math.exp(-dt * 5.2);
    const swayAlpha = 1 - Math.exp(-dt * 4.8);
    const flightAlpha = 1 - Math.exp(-dt / 0.28);

    const targetGazeX = clamp(Number.isFinite(input.gazeX) ? input.gazeX! : 0, -1, 1);
    const targetGazeY = clamp(Number.isFinite(input.gazeY) ? input.gazeY! : 0, -1, 1);
    const targetTalk = clamp(Number.isFinite(input.talkEnergy) ? input.talkEnergy! : 0, 0, 1);
    const targetMood = clamp(Number.isFinite(input.moodEnergy) ? input.moodEnergy! : 0, 0, 1);
    const targetAction = clamp(Number.isFinite(input.actionPulse) ? input.actionPulse! : 0, 0, 1);
    const targetSwayX = clamp(Number.isFinite(input.bodySwayX) ? input.bodySwayX! : 0, -1, 1);

    const rawFlightVx = Number.isFinite(input.flightVelX)
      ? input.flightVelX!
      : Number.isFinite(input.dragVelX)
        ? input.dragVelX!
        : 0;
    const rawFlightVy = Number.isFinite(input.flightVelY)
      ? input.flightVelY!
      : Number.isFinite(input.dragVelY)
        ? input.dragVelY!
        : 0;

    // Steady gentle cruise banking strictly <= 7° (0.122 rad) — ZERO twitch!
    const targetBankRad = 0.115 * Math.tanh(rawFlightVx / 680);
    const targetPitchRad = clamp(
      0.085 * Math.tanh(rawFlightVy / 580) + 0.032 * Math.tanh(Math.abs(rawFlightVx) / 520),
      -0.12,
      0.12
    );
    const targetFlightSpeed = Math.hypot(rawFlightVx, rawFlightVy);
    const walkPhase =
      typeof input.walkPhase === 'number' && Number.isFinite(input.walkPhase)
        ? input.walkPhase
        : nowSec * 5.6;

    this.smoothGazeX += (targetGazeX - this.smoothGazeX) * gazeAlpha;
    this.smoothGazeY += (targetGazeY - this.smoothGazeY) * gazeAlpha;
    this.smoothTalk += (targetTalk - this.smoothTalk) * talkAlpha;
    this.smoothMood += (targetMood - this.smoothMood) * moodAlpha;
    this.smoothActionPulse += (targetAction - this.smoothActionPulse) * actionAlpha;
    this.smoothBodySwayX += (targetSwayX - this.smoothBodySwayX) * swayAlpha;
    this.smoothFlightBankRad += (targetBankRad - this.smoothFlightBankRad) * flightAlpha;
    this.smoothFlightPitchRad += (targetPitchRad - this.smoothFlightPitchRad) * flightAlpha;
    this.smoothFlightSpeed += (targetFlightSpeed - this.smoothFlightSpeed) * flightAlpha;

    // Step localized tactile pull spring-back ODE (ζ = 0.92 — silky localized return, zero global jello!)
    if (
      this.tactileActive ||
      Math.hypot(this.tactileCurU, this.tactileCurV) > 1e-4 ||
      Math.hypot(this.tactileVelU, this.tactileVelV) > 1e-3
    ) {
      const kPull = this.tactileActive ? 220 : 145;
      const cPull = 2 * 0.92 * Math.sqrt(kPull);
      const subSteps = dt > 0.012 ? 3 : 1;
      const h = dt / subSteps;
      const decay = Math.exp(-cPull * h);
      for (let s = 0; s < subSteps; s++) {
        this.tactileVelU += (this.tactileTargetU - this.tactileCurU) * kPull * h;
        this.tactileVelU *= decay;
        this.tactileCurU += this.tactileVelU * h;

        this.tactileVelV += (this.tactileTargetV - this.tactileCurV) * kPull * h;
        this.tactileVelV *= decay;
        this.tactileCurV += this.tactileVelV * h;
      }
      const maxMag = resolveTactileMaxMag(this.tactileZone);
      const mag = Math.hypot(this.tactileCurU, this.tactileCurV);
      if (mag > maxMag) {
        const s = maxMag / mag;
        this.tactileCurU *= s;
        this.tactileCurV *= s;
      }
      if (!this.tactileActive && mag < 1e-4 && Math.hypot(this.tactileVelU, this.tactileVelV) < 1e-3) {
        this.tactileCurU = 0;
        this.tactileCurV = 0;
        this.tactileVelU = 0;
        this.tactileVelV = 0;
      }
    }

    // Overdamped collar pendulum ODE for grab_dangle & outfitBehavior:'dangle' (ζ = 0.92 — smooth weighty swing, zero chatter!)
    const needsDangle =
      loaded.entry.motionPreset === 'grab_dangle' ||
      outfitBehavior === 'dangle' ||
      this.transition?.prevLoaded.entry.motionPreset === 'grab_dangle' ||
      this.transition?.prevOutfitBehavior === 'dangle';
    if (needsDangle) {
      const dragVx = Number.isFinite(input.dragVelX) ? input.dragVelX! : 0;
      const targetAngle = 0.18 * Math.tanh(-dragVx / 1050);
      const k = 22;
      const c = 2 * 0.92 * Math.sqrt(k);
      const subSteps = dt > 0.012 ? 3 : 1;
      const h = dt / subSteps;
      for (let s = 0; s < subSteps; s++) {
        const force = (targetAngle - this.dangleAngle) * k;
        this.dangleVel += force * h;
        this.dangleVel *= Math.exp(-c * h);
        this.dangleAngle += this.dangleVel * h;
      }
      this.dangleAngle = 0.2 * Math.tanh(this.dangleAngle / 0.2);
    }

    // Evaluate sustained interactive reaction (strictly rigid, fRxSquashX/Y === 1.0!)
    const activeReaction = input.reaction !== undefined ? input.reaction : this.imperativeReaction;
    this.evaluateReactionFrame(activeReaction, nowSec);

    // Evaluate active outfit action choreography
    evalOutfitActionChoreography(
      this.currentActionId,
      nowSec,
      this.actionBlend,
      this.actionOutScratch
    );

    // Advance dual-layer cross-dissolve clock
    let transEase = 1;
    let transShimmer = 0;
    if (this.transition) {
      this.transition.elapsedSec += dt;
      const rawT = this.transition.elapsedSec / Math.max(0.05, this.transition.durationSec);
      if (rawT >= 1) {
        this.transition = null;
        transEase = 1;
        transShimmer = 0;
      } else {
        transEase = easeInOutCubic(rawT);
        transShimmer = Math.sin(transEase * Math.PI);
      }
    }
    const combinedShimmer = clamp(
      transShimmer + this.fRxShimmer + (outfitBehavior ? this.actionOutScratch.shimmer : 0),
      0,
      1
    );

    gl.viewport(0, 0, displayW, displayH);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    gl.useProgram(this.program);
    if (this.ambientDirty) {
      gl.uniform3f(this.uAmbientTint, this.ambientTint[0], this.ambientTint[1], this.ambientTint[2]);
      gl.uniform4f(
        this.uRimColor,
        this.rimColor[0],
        this.rimColor[1],
        this.rimColor[2],
        this.rimColor[3]
      );
      this.ambientDirty = false;
    }

    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(this.uTex, 0);
    gl.bindVertexArray(this.vao);

    const baseZoom = input.zoom ?? 1.0;
    const basePanX = input.panX ?? 0;
    const basePanY = input.panY ?? 0;

    // Pass 1 (if transitioning): outgoing pose/outfit smoothly alpha-dissolves out (1.0x crisp scale — zero elastic pop!)
    if (this.transition) {
      const prevOpacity = smoothstep(1.0, 0.14, transEase);
      this.deformGrid(
        this.transition.prevLoaded.entry,
        displayW,
        displayH,
        nowSec,
        baseZoom,
        basePanX,
        basePanY,
        this.transition.prevAnchorXOverride,
        this.transition.prevAnchorYOverride,
        true,
        this.transition.prevFlipX,
        walkPhase,
        this.transition.prevOutfitBehavior,
        this.transition.prevActiveActionId ?? null
      );
      this.lastPrevClipBounds = this.transition.prevClipBounds;
      gl.bindTexture(gl.TEXTURE_2D, this.transition.prevLoaded.texture);
      gl.uniform1f(this.uOpacity, prevOpacity);
      gl.uniform1f(this.uShimmer, transShimmer * 0.75);
      gl.uniform4f(
        this.uClipBounds,
        this.transition.prevClipBounds[0],
        this.transition.prevClipBounds[1],
        this.transition.prevClipBounds[2],
        this.transition.prevClipBounds[3]
      );
      gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.clipPositions);
      gl.drawElements(gl.TRIANGLES, INDEX_COUNT, gl.UNSIGNED_SHORT, 0);
    }

    // Pass 2: active incoming pose/outfit (1.0x crisp rigid scale — zero rubbery pop!)
    const currOpacity = this.transition ? transEase : 1.0;
    this.deformGrid(
      loaded.entry,
      displayW,
      displayH,
      nowSec,
      baseZoom,
      basePanX,
      basePanY,
      input.anchorXOverride,
      input.anchorYOverride,
      false,
      flipX,
      walkPhase,
      outfitBehavior,
      activeActionId
    );
    this.lastPanX = basePanX;
    this.lastPanY = basePanY;
    this.lastClipBounds = clipBounds;
    this.hasDrawnFrame = true;

    gl.bindTexture(gl.TEXTURE_2D, loaded.texture);
    gl.uniform1f(this.uOpacity, currOpacity);
    gl.uniform1f(this.uShimmer, combinedShimmer);
    gl.uniform4f(this.uClipBounds, clipBounds[0], clipBounds[1], clipBounds[2], clipBounds[3]);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.clipPositions);
    gl.drawElements(gl.TRIANGLES, INDEX_COUNT, gl.UNSIGNED_SHORT, 0);

    gl.bindVertexArray(null);
    return true;
  }

  /**
   * Computes crisp, proportional rigid-body 20x20 mesh positions in NDC clip space `[-1, 1]`
   * with ZERO rubbery squash/stretch, hard top-headroom safety clamp (ZERO head clipping!),
   * 0.00px contact-edge locking, tightened side-peek (`0.420`/`0.580`), whisper-subtle outer
   * hair/tail-tip breeze (`<= 0.003`), and optional localized radial Gaussian tactile pull.
   */
  private deformGrid(
    entry: PoseAssetEntry,
    displayW: number,
    displayH: number,
    t: number,
    zoom: number,
    panX: number,
    panY: number,
    anchorXOverride: number | undefined,
    anchorYOverride: number | undefined,
    isPrevLayer: boolean,
    flipX: boolean,
    walkPhase: number,
    outfitBehavior: OutfitBehaviorMode | undefined,
    activeActionId: string | null
  ): void {
    const imgAspect = entry.width / Math.max(1, entry.height);
    const viewAspect = displayW / Math.max(1, displayH);
    const fitW = viewAspect > imgAspect ? imgAspect / viewAspect : 1;
    const fitH = viewAspect > imgAspect ? 1 : viewAspect / imgAspect;

    const safeZoom = clamp(Number.isFinite(zoom) ? zoom : 1.0, 0.5, 1.6);
    const quadW = fitW * entry.viewport.scale * safeZoom;
    const quadH = fitH * entry.viewport.scale * safeZoom;

    const preset = entry.motionPreset;
    const isCustomOutfit = preset === 'standing_outfit';
    const behavior: OutfitBehaviorMode = outfitBehavior ?? 'standing';

    // Determine effective image-space anchor & target viewport anchor
    let imgAnchorX = entry.anchor.x;
    let imgAnchorY = entry.anchor.y;
    let targetAX =
      typeof anchorXOverride === 'number' && Number.isFinite(anchorXOverride)
        ? anchorXOverride
        : entry.viewport.anchorX;
    let targetAY =
      typeof anchorYOverride === 'number' && Number.isFinite(anchorYOverride)
        ? anchorYOverride
        : entry.viewport.anchorY;

    // Tightened Wave 12 side-peek alignment for canonical peek_left / peek_right PNGs (`0.420` / `0.580`)
    if (!isCustomOutfit && preset === 'peek_left') {
      imgAnchorX = 0.36;
      targetAX =
        typeof anchorXOverride === 'number' && Number.isFinite(anchorXOverride)
          ? anchorXOverride
          : 0.42;
    } else if (!isCustomOutfit && preset === 'peek_right') {
      imgAnchorX = 0.64;
      targetAX =
        typeof anchorXOverride === 'number' && Number.isFinite(anchorXOverride)
          ? anchorXOverride
          : 0.58;
    }

    if (isCustomOutfit) {
      if (behavior === 'peek_left') {
        imgAnchorX = 0.5;
        imgAnchorY = 0.5;
        targetAX =
          typeof anchorXOverride === 'number' && Number.isFinite(anchorXOverride)
            ? anchorXOverride
            : 0.42;
        targetAY =
          typeof anchorYOverride === 'number' && Number.isFinite(anchorYOverride)
            ? anchorYOverride
            : 0.52;
      } else if (behavior === 'peek_right') {
        imgAnchorX = 0.5;
        imgAnchorY = 0.5;
        targetAX =
          typeof anchorXOverride === 'number' && Number.isFinite(anchorXOverride)
            ? anchorXOverride
            : 0.58;
        targetAY =
          typeof anchorYOverride === 'number' && Number.isFinite(anchorYOverride)
            ? anchorYOverride
            : 0.52;
      } else if (behavior === 'peek_top') {
        imgAnchorX = 0.5;
        imgAnchorY = 0.5;
        targetAX =
          typeof anchorXOverride === 'number' && Number.isFinite(anchorXOverride)
            ? anchorXOverride
            : 0.5;
        targetAY =
          typeof anchorYOverride === 'number' && Number.isFinite(anchorYOverride)
            ? anchorYOverride
            : 0.74;
      } else if (behavior === 'dangle') {
        imgAnchorX = 0.5;
        imgAnchorY = 0.23;
        targetAX =
          typeof anchorXOverride === 'number' && Number.isFinite(anchorXOverride)
            ? anchorXOverride
            : 0.5;
        targetAY =
          typeof anchorYOverride === 'number' && Number.isFinite(anchorYOverride)
            ? anchorYOverride
            : 0.22;
      } else if (behavior === 'fly' || behavior === 'float') {
        imgAnchorX = 0.5;
        imgAnchorY = 0.5;
        targetAX =
          typeof anchorXOverride === 'number' && Number.isFinite(anchorXOverride)
            ? anchorXOverride
            : 0.5;
        targetAY =
          typeof anchorYOverride === 'number' && Number.isFinite(anchorYOverride)
            ? anchorYOverride
            : 0.5;
      } else if (behavior === 'sit_top') {
        // Compute targetAY FIRST before deciding seat-line vs foot-line (fixes Wave 11 head-clip bug!)
        targetAX =
          typeof anchorXOverride === 'number' && Number.isFinite(anchorXOverride)
            ? anchorXOverride
            : 0.5;
        targetAY =
          typeof anchorYOverride === 'number' && Number.isFinite(anchorYOverride)
            ? anchorYOverride
            : 0.58;
        const useSeatLine = targetAY < 0.76;
        imgAnchorX = 0.5;
        imgAnchorY = useSeatLine ? 0.58 : entry.anchor.y;
      } else if (behavior === 'sleep') {
        imgAnchorX = 0.5;
        imgAnchorY = entry.anchor.y;
        targetAY =
          typeof anchorYOverride === 'number' && Number.isFinite(anchorYOverride)
            ? anchorYOverride
            : 0.88;
      }
    }

    const effAnchorX = flipX ? 1 - imgAnchorX : imgAnchorX;
    const quadLeft = targetAX - effAnchorX * quadW;
    let quadTop = targetAY - imgAnchorY * quadH;

    // Hard anti-head-clip safety clamp for ALL non-clipped full-body poses & outfits:
    // ensures top of cat ears / head NEVER gets chopped off the top of the viewport!
    const isEdgeClippedOrCeiling =
      preset === 'peek_top' ||
      preset === 'peek_left' ||
      preset === 'peek_right' ||
      preset === 'ceiling_swing' ||
      (isCustomOutfit &&
        (behavior === 'peek_top' || behavior === 'peek_left' || behavior === 'peek_right'));
    if (!isEdgeClippedOrCeiling) {
      const topBboxNorm = entry.bbox.y / Math.max(1, entry.height);
      const minQuadTop = 0.015 - topBboxNorm * quadH;
      if (quadTop < minQuadTop) {
        quadTop = minQuadTop;
      }
    }

    const dirFlip = flipX ? -1 : 1;
    const gx = this.smoothGazeX * dirFlip;
    const gy = this.smoothGazeY;
    const talk = this.smoothTalk;
    const bodySwayX = this.smoothBodySwayX * dirFlip;
    const flightBankRad = this.smoothFlightBankRad * dirFlip;
    const flightPitchRad = this.smoothFlightPitchRad;

    // Ultra-subtle calm breathing oscillator (<= 0.0020 NDC total vertical lift — barely 1px smooth breath!)
    const breath = 0.5 + 0.5 * Math.sin(t * 2.0);
    const sleepBreath = 0.5 + 0.5 * Math.sin(t * 1.25);
    const talkBob = talk * (0.5 + 0.5 * Math.sin(t * 5.2));
    const micro = evalIdleMicroHabit(t);

    // Pure rigid-body frame transform (applied identically to every solid anatomy vertex — ZERO jello!)
    let pivU = imgAnchorX;
    let pivV = imgAnchorY;
    let rotRad = 0;
    let shiftU = 0;
    let shiftV = 0;
    let rigidScale = 1.0;
    let spinCosX = 1.0;
    let isCeilingSwing = false;

    const isSitEdge = preset === 'sit_edge' || preset.startsWith('sit_edge_');
    const isLoliSit = preset === 'loli_sit' || preset.startsWith('loli_sit_');
    const isSleepCurl = preset === 'sleep_curl' || preset.startsWith('sleep_curl_');
    const isCeiling = preset === 'ceiling_swing' || preset.startsWith('ceiling_swing_');
    const isGoofy = preset === 'goofy_tease' || preset.startsWith('goofy_tease_');
    const isFlyDash = preset === 'fly_dash' || preset.startsWith('fly_dash_');
    const isGrabDangle = preset === 'grab_dangle' || preset.startsWith('grab_dangle_');
    const isStretchCat = preset === 'stretch_cat' || preset.startsWith('stretch_cat_');

    if (isSitEdge) {
      pivU = 0.5;
      pivV = entry.anchor.y; // 0.580 exact window-top seat pivot
      rotRad = clamp(gx * 0.014 + Math.sin(t * 1.1) * 0.005 + micro.rotRad * 0.7, -0.022, 0.022);
      shiftV = -(breath * 0.00095 + talkBob * 0.0006) + micro.shiftV;
    } else if (preset === 'peek_left' || preset === 'peek_right') {
      // STRICT 0.000px horizontal cut alignment along the 0.420 / 0.580 window border!
      pivU = imgAnchorX;
      pivV = 0.5;
      rotRad = 0;
      shiftU = 0;
      shiftV = -(breath * 0.0009 + talkBob * 0.0006);
    } else if (preset === 'peek_top') {
      pivU = 0.5;
      pivV = entry.anchor.y;
      rotRad = clamp(gx * 0.009 + Math.sin(t * 1.1) * 0.003, -0.012, 0.012);
      shiftV = -(breath * 0.0009 + talkBob * 0.0006);
    } else if (isSleepCurl) {
      pivU = 0.5;
      pivV = entry.anchor.y;
      rotRad = 0;
      shiftV = -sleepBreath * 0.001;
    } else if (isGrabDangle) {
      pivU = 0.5;
      pivV = entry.anchor.y; // 0.23 collar pivot
      rotRad = this.dangleAngle * dirFlip + Math.sin(t * 1.6) * 0.012;
      shiftV = -breath * 0.0008;
    } else if (isCeiling) {
      // Top swing ropes stay 0.000px glued to y = 0 while entire swing + Gemini-chan oscillate rigidly (±8.3° at 1.55 rad/s)!
      pivU = 0.53;
      pivV = 0.0;
      rotRad = Math.sin(t * 1.55) * 0.145 + gx * 0.012;
      isCeilingSwing = true;
    } else if (preset === 'float_hover') {
      pivU = 0.5;
      pivV = 0.48;
      rotRad = clamp(flightBankRad + Math.sin(t * 1.1) * 0.014 + gx * 0.012, -0.122, 0.122);
      shiftU = Math.sin(t * 1.1) * 0.0045;
      shiftV = Math.sin(t * 1.5) * 0.008 + Math.cos(t * 0.85) * 0.002 - talkBob * 0.0006;
    } else if (isFlyDash) {
      // Calm, dignified, non-twitchy gliding flight (tau = 0.28s smoothed pitch/bank, <= 7° steady tilt, 1.5 rad/s ±4px glide)
      pivU = 0.5;
      pivV = 0.48;
      rotRad = clamp(flightPitchRad + Math.sin(t * 1.25) * 0.011 - gy * 0.012, -0.122, 0.122);
      shiftV = Math.sin(t * 1.5) * 0.008 - talkBob * 0.0006;
    } else if (preset === 'walk_skip') {
      // Crisp rigid 2-beat step bounce synchronized to walkPhase (ZERO leg-shear or jelly!)
      const stepBounce = Math.abs(Math.sin(walkPhase));
      const strideSin = Math.sin(walkPhase);
      pivU = 0.5;
      pivV = entry.anchor.y;
      rotRad = clamp(strideSin * 0.015 + 0.007, -0.022, 0.022);
      shiftV = -stepBounce * 0.01 - talkBob * 0.0005;
    } else if (isLoliSit) {
      pivU = 0.5;
      pivV = entry.anchor.y;
      rotRad = clamp(gx * 0.012 + Math.sin(t * 1.1) * 0.004 + micro.rotRad * 0.7, -0.018, 0.018);
      shiftV = -(breath * 0.00095 + talkBob * 0.0006) + micro.shiftV;
    } else if (isGoofy) {
      pivU = 0.5;
      pivV = entry.anchor.y;
      rotRad = clamp(0.012 + Math.sin(t * 2.0) * 0.01 + gx * 0.008, -0.026, 0.026);
      shiftV = -(breath * 0.00095 + talkBob * 0.0007);
    } else if (
      preset === 'wave_cheer' ||
      preset === 'tea_snack' ||
      preset === 'tea_snack_maid' ||
      preset === 'study_read' ||
      isStretchCat
    ) {
      pivU = entry.anchor.x;
      pivV = entry.anchor.y;
      rotRad = clamp(gx * 0.012 + Math.sin(t * 1.15) * 0.006 + micro.rotRad, -0.022, 0.022);
      shiftV = -(breath * 0.001 + talkBob * 0.0007) + micro.shiftV;
    } else if (isCustomOutfit) {
      // Full-body custom outfits adapting cleanly across ALL 10 OutfitBehaviorModes + 20 actions!
      if (behavior === 'fly') {
        pivU = 0.5;
        pivV = 0.48;
        rotRad = clamp(0.095 + flightBankRad * 0.45 + flightPitchRad * 0.35 + Math.sin(t * 1.25) * 0.01, -0.14, 0.14);
        shiftV = Math.sin(t * 1.5) * 0.008 - talkBob * 0.0006;
      } else if (behavior === 'float') {
        pivU = 0.5;
        pivV = 0.48;
        rotRad = clamp(flightBankRad * 0.8 + Math.sin(t * 1.1) * 0.014 + gx * 0.012, -0.122, 0.122);
        shiftU = Math.sin(t * 1.1) * 0.005;
        shiftV = Math.sin(t * 1.55) * 0.0085 + Math.cos(t * 0.85) * 0.002 - talkBob * 0.0006;
      } else if (behavior === 'walk') {
        const stepBounce = Math.abs(Math.sin(walkPhase));
        const strideSin = Math.sin(walkPhase);
        pivU = entry.anchor.x;
        pivV = entry.anchor.y;
        rotRad = clamp(strideSin * 0.016 + 0.008, -0.024, 0.024);
        shiftV = -stepBounce * 0.01 - talkBob * 0.0005;
      } else if (behavior === 'dangle') {
        pivU = 0.5;
        pivV = 0.23;
        rotRad = this.dangleAngle * dirFlip + Math.sin(t * 1.6) * 0.012;
        shiftV = -breath * 0.0008;
      } else if (behavior === 'peek_left') {
        // Shy playful outward lean to viewer-right from behind the x = 0.420 clip border!
        pivU = 0.5;
        pivV = 0.72;
        rotRad = 0.165 + Math.sin(t * 1.3) * 0.006;
        shiftV = -(breath * 0.0009 + talkBob * 0.0006);
      } else if (behavior === 'peek_right') {
        // Shy playful outward lean to viewer-left from behind the x = 0.580 clip border!
        pivU = 0.5;
        pivV = 0.72;
        rotRad = -0.165 + Math.sin(t * 1.3) * 0.006;
        shiftV = -(breath * 0.0009 + talkBob * 0.0006);
      } else if (behavior === 'peek_top') {
        pivU = 0.5;
        pivV = 0.54;
        rotRad = clamp(gx * 0.014 + Math.sin(t * 1.2) * 0.006, -0.02, 0.02);
        shiftV = -(breath * 0.0009 + talkBob * 0.0006);
      } else if (behavior === 'sit_top') {
        pivU = 0.5;
        pivV = imgAnchorY;
        rotRad = clamp(gx * 0.013 + Math.sin(t * 1.1) * 0.005 + micro.rotRad * 0.7, -0.02, 0.02);
        shiftV = -(breath * 0.00095 + talkBob * 0.0006) + micro.shiftV;
      } else if (behavior === 'sleep') {
        pivU = 0.5;
        pivV = entry.anchor.y;
        rotRad = 0.055;
        shiftV = -sleepBreath * 0.001;
      } else {
        pivU = entry.anchor.x;
        pivV = entry.anchor.y;
        rotRad = clamp(
          gx * 0.012 + bodySwayX * 0.009 + Math.sin(t * 1.05) * 0.004 + micro.rotRad,
          -0.022,
          0.022
        );
        shiftV = -(breath * 0.001 + talkBob * 0.0007) + micro.shiftV;
      }

      // Layer active Play Drawer action choreography cleanly onto custom outfits
      const canPlayAction =
        behavior !== 'peek_left' &&
        behavior !== 'peek_right' &&
        behavior !== 'peek_top' &&
        behavior !== 'dangle';
      if (canPlayAction && (activeActionId || this.actionBlend > 1e-4) && !isPrevLayer) {
        rotRad += this.actionOutScratch.rotRad * dirFlip;
        shiftU += this.actionOutScratch.shiftU * dirFlip;
        shiftV += this.actionOutScratch.shiftV;
        rigidScale += this.actionOutScratch.scaleDelta;
        spinCosX = this.actionOutScratch.spinCosX;
      }
    }

    // Unified sustained interactive reaction overlay — STRICTLY RIGID (fRxSquashX === 1.0, fRxSquashY === 1.0)!
    if (this.fRxActive && !isPrevLayer) {
      if (preset === 'peek_left' || preset === 'peek_right') {
        shiftV += this.fRxShiftY * 0.55;
      } else if (isCeiling) {
        rotRad += this.fRxRot * dirFlip * 0.7;
      } else if (
        isCustomOutfit &&
        (behavior === 'peek_left' || behavior === 'peek_right' || behavior === 'peek_top')
      ) {
        rotRad += this.fRxRot * dirFlip * 0.45;
        shiftV += this.fRxShiftY * 0.45;
      } else {
        rotRad += this.fRxRot * dirFlip;
        shiftU += this.fRxShiftX * dirFlip;
        shiftV += this.fRxShiftY;
      }
    }

    // Tactile pull rigid-body lean/recoil (100% rigid for ear/hairpin/foot + subtle lean for hem — ZERO skull/face warping!)
    const pullEnergy = !isPrevLayer ? Math.hypot(this.tactileCurU, this.tactileCurV) : 0;
    if (pullEnergy > 1e-4) {
      if (this.tactileZone === 'ear') {
        rotRad += clamp(this.tactileCurU * 1.1, -0.048, 0.048);
        shiftU += clamp(this.tactileCurU * 0.14, -0.008, 0.008);
        shiftV += clamp(this.tactileCurV * 0.12, -0.007, 0.007);
      } else if (this.tactileZone === 'hairpin') {
        rotRad += clamp(this.tactileCurU * 0.9, -0.04, 0.04);
        shiftU += clamp(this.tactileCurU * 0.1, -0.006, 0.006);
      } else if (this.tactileZone === 'foot') {
        shiftV += clamp(this.tactileCurV * 0.12, -0.006, 0.008);
        rotRad += clamp(-this.tactileCurU * 0.35, -0.02, 0.02);
      } else if (this.tactileZone === 'hem') {
        rotRad += clamp(this.tactileCurU * 0.45, -0.022, 0.022);
      }
    }

    // Record exact frame layout & rigid transform for 0.0px-accurate CPU hit-testing & UV/client projection
    const targetRigid = isPrevLayer ? this.lastPrevRigid : this.lastRigid;
    targetRigid.pivU = pivU;
    targetRigid.pivV = pivV;
    targetRigid.rotRad = rotRad;
    targetRigid.shiftU = shiftU;
    targetRigid.shiftV = shiftV;
    targetRigid.scale = rigidScale;
    targetRigid.spinCosX = spinCosX;
    targetRigid.imgAspect = imgAspect;
    targetRigid.isCeilingSwing = isCeilingSwing;

    if (isPrevLayer) {
      this.lastPrevQuadLeft = quadLeft;
      this.lastPrevQuadTop = quadTop;
      this.lastPrevQuadW = quadW;
      this.lastPrevQuadH = quadH;
      this.lastPrevFlipX = flipX;
    } else {
      this.lastQuadLeft = quadLeft;
      this.lastQuadTop = quadTop;
      this.lastQuadW = quadW;
      this.lastQuadH = quadH;
      this.lastFlipX = flipX;
    }

    const cosR = Math.cos(rotRad);
    const sinR = Math.sin(rotRad);
    const hasRot = Math.abs(rotRad) > 1e-6;
    const invAspect = 1 / Math.max(0.01, imgAspect);

    // Whisper-subtle outer hair/tail-tip breeze ONLY (<= 0.003 amplitude, calm low frequency 1.2–1.6 rad/s!)
    const allowHairTipBreeze = !isSleepCurl && !(isCustomOutfit && behavior === 'sleep');
    const isFlightBreeze = isFlyDash || (isCustomOutfit && behavior === 'fly');
    const breezeFreq = isFlightBreeze ? 1.55 : 1.3;
    const tipAmp = isFlightBreeze
      ? clamp(0.002 + 0.0008 * Math.tanh(this.smoothFlightSpeed / 600), 0.002, 0.0028)
      : 0.0024;
    const tailTipAmp = clamp(
      0.0026 + (this.fRxActive && !isPrevLayer ? this.fRxTailAmp * 0.12 : 0),
      0,
      0.003
    );
    const tailFreq = this.fRxActive && !isPrevLayer ? Math.min(1.6, this.fRxTailFreq) : 1.35;

    // Subtle, tightly guarded cloth/fur vertex pinch STRICTLY for `hem` (<=0.018 UV, r=0.090) & `tail` (<=0.020 UV, r=0.085)!
    // `ear`, `hairpin`, and `foot` NEVER deform mesh vertices (0.000 vertex UV distortion!).
    const isHemPull = this.tactileZone === 'hem';
    const isTailPull = this.tactileZone === 'tail';
    const hasMeshTactilePull = pullEnergy > 1e-4 && (isHemPull || isTailPull);
    const pullRadius = hasMeshTactilePull ? resolveTactileRadius(this.tactileZone) : 0.09;
    const pullInv2Sig2 = 1 / (2 * pullRadius * pullRadius);
    const pullMaxDist2 = pullRadius * pullRadius * 9;
    const baseNeckY = entry.faceAnchor?.neckY ?? 0.25;
    const headGuardV = baseNeckY + 0.18;
    const tailTopGuardV = baseNeckY + 0.15;
    const tailBodyCenterX = entry.faceAnchor?.bodyCenterX ?? 0.5;

    let outIdx = 0;
    for (let r = 0; r <= GRID_ROWS; r++) {
      const v = r / GRID_ROWS;
      const swingPinW = isCeilingSwing ? smoothstep(0.0, 0.14, v) : 1.0;
      const effCos = isCeilingSwing ? Math.cos(rotRad * swingPinW) : cosR;
      const effSin = isCeilingSwing ? Math.sin(rotRad * swingPinW) : sinR;

      for (let c = 0; c <= GRID_COLS; c++) {
        const u = c / GRID_COLS;

        // 1. Apply 100% rigid transform (uniform scale + optional spin_twirl cosine yaw + rigid rotation + rigid translation)
        let lu =
          rigidScale === 1.0 && spinCosX === 1.0
            ? u
            : pivU + (u - pivU) * rigidScale * spinCosX;
        let lv = rigidScale === 1.0 ? v : pivV + (v - pivV) * rigidScale;

        if (hasRot && swingPinW > 1e-6) {
          const rx = (lu - pivU) * imgAspect;
          const ry = lv - pivV;
          lu = pivU + (rx * effCos - ry * effSin) * invAspect;
          lv = pivV + (rx * effSin + ry * effCos);
        }

        lu += shiftU;
        lv += shiftV;

        // 2. Subtle, strictly guarded cloth/fur vertex pinch (hem & tail ONLY — ZERO head/face/chest/center-body distortion!)
        if (hasMeshTactilePull) {
          const duO = (u - this.tactileOriginU) * imgAspect;
          const dvO = v - this.tactileOriginV;
          const d2 = duO * duO + dvO * dvO;
          if (d2 < pullMaxDist2) {
            let g = Math.exp(-d2 * pullInv2Sig2);
            if (isHemPull) {
              // Hard upper-body guard: chest, neck, face, eyes, and skull are 100% untouched!
              g *= smoothstep(headGuardV, headGuardV + 0.08, v);
            } else {
              // Hard upper-body + center-body/leg guard: ONLY outer side tail fur moves!
              g *=
                smoothstep(tailTopGuardV, tailTopGuardV + 0.06, v) *
                smoothstep(0.06, 0.13, Math.abs(u - tailBodyCenterX));
            }
            if (g > 1e-5) {
              lu += this.tactileCurU * g;
              lv += this.tactileCurV * g;
            }
          }
        }

        // 3. Whisper-subtle secondary breeze STRICTLY at extreme outer hair & tail tips (<= 0.003!)
        if (allowHairTipBreeze) {
          if (preset === 'peek_left' || preset === 'peek_right') {
            const dirSign = preset === 'peek_left' ? 1 : -1;
            const freeDist = (u - imgAnchorX) * dirSign;
            const outerTipW =
              smoothstep(0.28, 0.48, freeDist) * smoothstep(0.32, 0.52, v) * smoothstep(0.76, 0.6, v);
            if (outerTipW > 1e-4) {
              lu += Math.sin(t * breezeFreq - v * 2.0) * tipAmp * outerTipW;
            }
          } else if (isFlyDash) {
            const trailTipW =
              smoothstep(0.32, 0.1, u) * smoothstep(0.24, 0.42, v) * smoothstep(0.78, 0.62, v);
            if (trailTipW > 1e-4) {
              lv += Math.sin(t * 1.6 + u * 4.0) * 0.0028 * trailTipW;
              lu += Math.cos(t * 1.45 + u * 3.2) * 0.0018 * trailTipW;
            }
          } else {
            const outerHairTipW =
              smoothstep(0.28, 0.42, Math.abs(u - 0.5)) *
              smoothstep(0.3, 0.45, v) *
              smoothstep(0.72, 0.58, v);
            if (outerHairTipW > 1e-4) {
              lu += Math.sin(t * breezeFreq - v * 2.2 + (u < 0.5 ? 0 : 0.8)) * tipAmp * outerHairTipW;
            }
          }
        }

        // Extreme outer cat-tail tip gentle swish (<= 0.003, calm 1.35 rad/s)
        let tailTipW = 0;
        if (isSleepCurl) {
          tailTipW = smoothstep(0.78, 0.9, u) * smoothstep(0.74, 0.5, v);
        } else if (isGoofy) {
          tailTipW = smoothstep(0.34, 0.16, u) * smoothstep(0.36, 0.14, v);
        } else if (preset === 'wave_cheer' || preset === 'loli_sit') {
          tailTipW = smoothstep(0.62, 0.76, u) * smoothstep(0.58, 0.72, v) * smoothstep(0.88, 0.78, v);
        } else if (isStretchCat) {
          tailTipW = smoothstep(0.68, 0.84, u) * smoothstep(0.26, 0.38, v) * smoothstep(0.6, 0.46, v);
        } else if (preset === 'peek_top') {
          tailTipW = smoothstep(0.24, 0.1, u) * smoothstep(0.74, 0.42, v);
        } else if (isCeiling) {
          tailTipW = smoothstep(0.48, 0.34, u) * smoothstep(0.66, 0.84, v);
        } else if (preset !== 'peek_left' && preset !== 'peek_right' && !isFlyDash) {
          tailTipW = smoothstep(0.34, 0.18, u) * smoothstep(0.58, 0.74, v) * smoothstep(0.9, 0.78, v);
        }
        if (tailTipW > 1e-4) {
          lu += Math.sin(t * tailFreq - v * 2.0) * tailTipAmp * tailTipW;
          lv += Math.cos(t * tailFreq - v * 2.0) * (tailTipAmp * 0.45) * tailTipW;
        }

        // 4. Map local image (lu, lv) -> optional horizontal mirror -> viewport [0..1] -> NDC [-1..1]
        const mappedU = flipX ? 1 - lu : lu;
        const vx = quadLeft + mappedU * quadW;
        const vy = quadTop + lv * quadH;
        const ndcX = vx * 2 - 1 + panX;
        const ndcY = 1 - vy * 2 + panY;

        this.clipPositions[outIdx++] = ndcX;
        this.clipPositions[outIdx++] = ndcY;
      }
    }
  }

  /**
   * Projects a normalized image coordinate `(u, v)` in `[0, 1]` on the currently rendered
   * pose/outfit into exact viewport client pixels `(x, y)` (honoring live rigid-body motion,
   * flipX, quad layout, zoom, and pan). Ideal for pixel-locked accessory & expression overlays!
   */
  public imageUVToClientPoint(u: number, v: number): { x: number; y: number } | null {
    if (this.disposed || this.contextLost || !this.hasDrawnFrame || !this.activeLoaded) return null;
    if (this.lastQuadW <= 1e-6 || this.lastQuadH <= 1e-6) return null;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    const rg = this.lastRigid;
    let lu =
      rg.scale === 1.0 && rg.spinCosX === 1.0
        ? u
        : rg.pivU + (u - rg.pivU) * rg.scale * rg.spinCosX;
    let lv = rg.scale === 1.0 ? v : rg.pivV + (v - rg.pivV) * rg.scale;

    const swingPinW = rg.isCeilingSwing ? smoothstep(0.0, 0.14, v) : 1.0;
    const effRot = rg.rotRad * swingPinW;
    if (Math.abs(effRot) > 1e-6) {
      const c = Math.cos(effRot);
      const s = Math.sin(effRot);
      const rx = (lu - rg.pivU) * rg.imgAspect;
      const ry = lv - rg.pivV;
      lu = rg.pivU + (rx * c - ry * s) / Math.max(0.01, rg.imgAspect);
      lv = rg.pivV + (rx * s + ry * c);
    }

    lu += rg.shiftU;
    lv += rg.shiftV;

    const mappedU = this.lastFlipX ? 1 - lu : lu;
    const vx = this.lastQuadLeft + mappedU * this.lastQuadW;
    const vy = this.lastQuadTop + lv * this.lastQuadH;
    const viewX = vx + this.lastPanX * 0.5;
    const viewY = vy - this.lastPanY * 0.5;

    return {
      x: rect.left + viewX * rect.width,
      y: rect.top + viewY * rect.height,
    };
  }

  /**
   * Exact inverse of `imageUVToClientPoint`: projects a viewport client coordinate `(clientX, clientY)`
   * into normalized image UV `(u, v)` in `[0, 1]` on the currently rendered pose/outfit
   * (honoring `clipBounds`, `lastFlipX`, live rigid-body transform, quad layout, zoom, and pan).
   * Returns `null` if outside the canvas or inside a shader-clipped window border region.
   */
  public clientPointToImageUV(
    clientX: number,
    clientY: number
  ): { u: number; v: number } | null {
    if (this.disposed || this.contextLost || !this.hasDrawnFrame || !this.activeLoaded) return null;
    if (this.lastQuadW <= 1e-6 || this.lastQuadH <= 1e-6) return null;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    const viewX = (clientX - rect.left) / rect.width;
    const viewY = (clientY - rect.top) / rect.height;
    if (viewX < 0 || viewX > 1 || viewY < 0 || viewY > 1) return null;

    const cb = this.lastClipBounds;
    if (viewX < cb[0] || viewX > cb[1] || viewY < cb[2] || viewY > cb[3]) return null;

    const vx = viewX - this.lastPanX * 0.5;
    const vy = viewY + this.lastPanY * 0.5;
    const mappedU = (vx - this.lastQuadLeft) / this.lastQuadW;
    let lu = this.lastFlipX ? 1 - mappedU : mappedU;
    let lv = (vy - this.lastQuadTop) / this.lastQuadH;

    const rg = this.lastRigid;
    lu -= rg.shiftU;
    lv -= rg.shiftV;

    const swingPinW = rg.isCeilingSwing ? smoothstep(0.0, 0.14, clamp(lv, 0, 1)) : 1.0;
    const effRot = rg.rotRad * swingPinW;
    if (Math.abs(effRot) > 1e-6) {
      const c = Math.cos(-effRot);
      const s = Math.sin(-effRot);
      const rx = (lu - rg.pivU) * rg.imgAspect;
      const ry = lv - rg.pivV;
      lu = rg.pivU + (rx * c - ry * s) / Math.max(0.01, rg.imgAspect);
      lv = rg.pivV + (rx * s + ry * c);
    }

    const invScale = 1 / Math.max(0.05, rg.scale);
    const invSpinX = Math.abs(rg.spinCosX) < 0.06 ? (rg.spinCosX >= 0 ? 1 / 0.06 : -1 / 0.06) : 1 / rg.spinCosX;
    const u = rg.pivU + (lu - rg.pivU) * invScale * invSpinX;
    const v = rg.pivV + (lv - rg.pivV) * invScale;
    return { u, v };
  }

  /**
   * Returns current quad layout, live rotation, flip state, clip bounds, and measured `faceAnchor`
   * so accessory/expression overlays size & tilt cleanly in sync with the active pose/outfit.
   */
  public getActiveProjectionMetrics(): ActiveProjectionMetrics | null {
    if (
      this.disposed ||
      this.contextLost ||
      !this.hasDrawnFrame ||
      !this.activeLoaded ||
      !this.activeAssetKey
    ) {
      return null;
    }
    return {
      assetKey: this.activeAssetKey,
      width: this.activeLoaded.entry.width,
      height: this.activeLoaded.entry.height,
      quadLeft: this.lastQuadLeft,
      quadTop: this.lastQuadTop,
      quadW: this.lastQuadW,
      quadH: this.lastQuadH,
      flipX: this.lastFlipX,
      rotRad: this.lastFlipX ? -this.lastRigid.rotRad : this.lastRigid.rotRad,
      scale: this.lastRigid.scale,
      clipBounds: this.lastClipBounds,
      faceAnchor: this.activeLoaded.entry.faceAnchor ?? null,
    };
  }

  /**
   * Zero-stall CPU alpha hit test (<0.005ms) using pre-baked 96x128 hitmaps + exact inverse
   * projection + shader `clipBounds` check (ZERO `gl.readPixels`!).
   */
  public isOpaqueAtClientPoint(
    clientX: number,
    clientY: number,
    alphaThreshold = 12
  ): boolean {
    if (this.disposed || this.contextLost || !this.hasDrawnFrame || !this.activeLoaded) return false;

    const uv = this.clientPointToImageUV(clientX, clientY);
    if (uv) {
      const hitmap = this.activeLoaded.hitmap;
      if (hitmap) {
        if (sampleCpuHitmap(hitmap, uv.u, uv.v, alphaThreshold)) return true;
      } else {
        const b = this.activeLoaded.entry.bbox;
        const px = uv.u * this.activeLoaded.entry.width;
        const py = uv.v * this.activeLoaded.entry.height;
        if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) return true;
      }
    }

    // Also test outgoing silhouette during an active cross-dissolve so hover never drops mid-morph
    if (this.transition && this.lastPrevQuadW > 1e-6 && this.lastPrevQuadH > 1e-6) {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const viewX = (clientX - rect.left) / rect.width;
        const viewY = (clientY - rect.top) / rect.height;
        const pcb = this.lastPrevClipBounds;
        if (
          viewX >= 0 &&
          viewX <= 1 &&
          viewY >= 0 &&
          viewY <= 1 &&
          viewX >= pcb[0] &&
          viewX <= pcb[1] &&
          viewY >= pcb[2] &&
          viewY <= pcb[3]
        ) {
          const vx = viewX - this.lastPanX * 0.5;
          const vy = viewY + this.lastPanY * 0.5;
          const rawPu = (vx - this.lastPrevQuadLeft) / this.lastPrevQuadW;
          const pu = this.lastPrevFlipX ? 1 - rawPu : rawPu;
          const pv = (vy - this.lastPrevQuadTop) / this.lastPrevQuadH;
          const prevHitmap = this.transition.prevLoaded.hitmap;
          if (prevHitmap && sampleCpuHitmap(prevHitmap, pu, pv, alphaThreshold)) return true;
        }
      }
    }

    return false;
  }

  public dispose(): void {
    this.loadVersion++;
    this.outfitLoadVersion++;
    this.disposed = true;
    this.hasDrawnFrame = false;
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
    const gl = this.gl;
    if (!this.contextLost) {
      for (const loaded of this.textures.values()) {
        gl.deleteTexture(loaded.texture);
      }
      for (const loaded of this.outfitTextures.values()) {
        gl.deleteTexture(loaded.texture);
      }
      gl.bindVertexArray(null);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null);
      gl.deleteBuffer(this.posBuffer);
      gl.deleteBuffer(this.uvBuffer);
      gl.deleteBuffer(this.indexBuffer);
      gl.deleteVertexArray(this.vao);
      gl.deleteProgram(this.program);
    }
    this.textures.clear();
    this.outfitTextures.clear();
    this.loadingKeys.clear();
    this.manifest = null;
    this.outfitManifest = null;
    this.activeAssetKey = null;
    this.activeLoaded = null;
    this.activeFlipX = false;
    this.lastFlipX = false;
    this.lastPrevFlipX = false;
    this.transition = null;
    this.imperativeReaction = null;
    this.fRxActive = false;
    this.tactileActive = false;
    this.tactileCurU = 0;
    this.tactileCurV = 0;
    this.tactileVelU = 0;
    this.tactileVelV = 0;
    this.lastTimeSec = null;
  }
}
