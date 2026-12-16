import type { Live2DWebGLRenderer } from '../engine/webglRenderer';
import type {
  AmbientLightingConfig,
  AppCategory,
  CircadianPhase,
  OutfitId,
  WardrobeAccessoryMeta,
  WardrobeManifest,
  WardrobeOutfitMeta,
} from './types';

export interface WardrobeUserState {
  activeOutfitId: OutfitId;
  autoByContext: boolean;
  accessories: Record<string, boolean>;
}

const WARDROBE_STORAGE_KEY = 'gemini_pet_wardrobe_v2';
const LEGACY_WARDROBE_STORAGE_KEY = 'gemini_pet_wardrobe_v1';

export const REAL_OUTFIT_IDS: readonly OutfitId[] = [
  'starlight_idol',
  'starlight_hoodie',
  'astral_pajamas',
  'prism_sailor',
  'celestial_maid',
  'nebula_winter',
  'starlight_barefoot',
  'cozy_knit_barefoot',
] as const;

export const LEGACY_OUTFIT_ALIASES: Record<string, OutfitId> = {
  aurora_coder: 'starlight_hoodie',
  midnight_lounge: 'astral_pajamas',
  celestial_gold: 'prism_sailor',
  sakura_prism: 'celestial_maid',
  eclipse_neon: 'nebula_winter',
};

export function normalizeOutfitId(
  rawId: string | null | undefined,
  manifest?: WardrobeManifest | null
): OutfitId {
  const clean = typeof rawId === 'string' ? rawId.trim() : '';
  if (!clean) return 'starlight_idol';
  const manifestAlias = manifest?.legacyAliases?.[clean];
  const mapped = manifestAlias || LEGACY_OUTFIT_ALIASES[clean] || clean;
  if ((REAL_OUTFIT_IDS as readonly string[]).includes(mapped)) {
    return mapped as OutfitId;
  }
  return 'starlight_idol';
}

export const DEFAULT_WARDROBE_MANIFEST: WardrobeManifest = {
  version: 2,
  characterId: 'ai-gemini',
  defaultOutfitId: 'starlight_idol',
  legacyAliases: { ...LEGACY_OUTFIT_ALIASES },
  outfits: [
    {
      id: 'starlight_idol',
      name: 'Starlight Idol',
      nameZh: '星辉原典·偶像礼服',
      tagline: '47部件原版 Live2D 星穹礼服',
      description: '经典深空藏蓝×星辉紫白歌姬礼服与金色四芒星装饰，完整支持 47 部件 Live2D 物理与 9 款星光配饰',
      accent: '#8b95f6',
      swatches: ['#2b3472', '#8b95f6', '#f8fafc', '#f59e0b'],
      renderMode: 'live2d_rig',
      thumbnail: './characters/ai-gemini/avatar.png',
      sceneHint: '日常舞台 / 互动跳舞',
      partSrcOverrides: {},
      recommendedAccessories: {
        skirt_ribbons: true,
        acc_star_bell: true,
        acc_glasses: false,
        acc_tiara: false,
        acc_halo: false,
        acc_wand: false,
      },
    },
    {
      id: 'starlight_hoodie',
      name: 'Starlight Hoodie',
      nameZh: '星夜极客·连帽卫衣',
      tagline: '宽松星紫猫耳卫衣 + 过膝袜',
      description: '舒适宽大的深空星紫极客猫耳连帽卫衣搭配百褶短裙与厚底运动鞋，写代码与刷终端的专属搭档装',
      accent: '#38bdf8',
      swatches: ['#2b2e5e', '#818cf8', '#38bdf8', '#f8fafc'],
      renderMode: 'full_outfit_mesh',
      texturePath: './characters/ai-gemini/outfits/starlight_hoodie.png',
      thumbnail: './characters/ai-gemini/outfits/starlight_hoodie.png',
      sceneHint: '写代码 / 终端 / 放松',
      partSrcOverrides: {},
    },
    {
      id: 'astral_pajamas',
      name: 'Astral Pajamas',
      nameZh: '星云软绵·猫爪睡衣',
      tagline: '星月滚边睡衣 + 毛绒猫爪拖鞋',
      description: '柔粉薰衣草星月印花软绵睡衣衬衫、荷叶睡裤与紫色毛绒猫爪拖鞋，深夜陪跑与打盹最治愈',
      accent: '#c084fc',
      swatches: ['#e9d5ff', '#a78bfa', '#f9a8d4', '#fef3c7'],
      renderMode: 'full_outfit_mesh',
      texturePath: './characters/ai-gemini/outfits/astral_pajamas.png',
      thumbnail: './characters/ai-gemini/outfits/astral_pajamas.png',
      sceneHint: '深夜 22:30+ / 困倦小憩',
      partSrcOverrides: {},
    },
    {
      id: 'prism_sailor',
      name: 'Prism Sailor',
      nameZh: '双子星院·水手制服',
      tagline: '日系水手服 + 幻彩星芒领结',
      description: '挺括藏蓝雪白双子星学院水手制服、幻彩星芒领结、星纹百褶裙与经典乐福鞋，专注学习与阅读元气满满',
      accent: '#60a5fa',
      swatches: ['#1e293b', '#f8fafc', '#818cf8', '#f472b6'],
      renderMode: 'full_outfit_mesh',
      texturePath: './characters/ai-gemini/outfits/prism_sailor.png',
      thumbnail: './characters/ai-gemini/outfits/prism_sailor.png',
      sceneHint: '学习文档 / 查资料 / 番茄专注',
      partSrcOverrides: {},
    },
    {
      id: 'celestial_maid',
      name: 'Celestial Maid',
      nameZh: '星尘茶会·星空女仆装',
      tagline: '纯白蕾丝围裙 + 泡泡袖女仆裙',
      description: '精致蕾丝发带、星空泡泡袖连衣裙与层叠纯白花边围裙，高好感撒娇与投喂小零食时的专属宠爱造型',
      accent: '#f472b6',
      swatches: ['#1e1b4b', '#ffffff', '#f472b6', '#fbbf24'],
      renderMode: 'full_outfit_mesh',
      texturePath: './characters/ai-gemini/outfits/celestial_maid.png',
      thumbnail: './characters/ai-gemini/outfits/celestial_maid.png',
      sceneHint: '投喂零食 / 高心情 / 羁绊升级',
      partSrcOverrides: {},
    },
    {
      id: 'nebula_winter',
      name: 'Nebula Winter',
      nameZh: '极光星绒·毛领斗篷',
      tagline: '雪白毛领星空斗篷 + 毛球围巾',
      description: '软茸茸雪白毛领星空短斗篷、针织毛球围巾与毛边系带短靴，傍晚听歌摇摆或电量偏低时的暖心冬装',
      accent: '#a5b4fc',
      swatches: ['#312e81', '#f8fafc', '#c4b5fd', '#fbbf24'],
      renderMode: 'full_outfit_mesh',
      texturePath: './characters/ai-gemini/outfits/nebula_winter.png',
      thumbnail: './characters/ai-gemini/outfits/nebula_winter.png',
      sceneHint: '黄昏听歌 / 低电关怀 / 随心换装',
      partSrcOverrides: {},
    },
    {
      id: 'starlight_barefoot',
      name: 'Starlight Barefoot',
      nameZh: '星海赤足·轻纱连衣裙',
      tagline: '轻盈星纱裙 + 鎏金星芒脚链（赤足）',
      description: '半透星海紫蓝轻纱连衣裙搭配细闪鎏金四芒星脚链，居家赤足放松时最自在轻盈',
      accent: '#a78bfa',
      swatches: ['#4338ca', '#a78bfa', '#e0e7ff', '#fbbf24'],
      renderMode: 'full_outfit_mesh',
      texturePath: './characters/ai-gemini/outfits/starlight_barefoot.png',
      thumbnail: './characters/ai-gemini/outfits/starlight_barefoot.png',
      sceneHint: '午后放松 / 居家赤足 / 悠闲陪伴',
      partSrcOverrides: {},
    },
    {
      id: 'cozy_knit_barefoot',
      name: 'Cozy Knit Barefoot',
      nameZh: '软萌赤足·星云针织毛衣',
      tagline: '慵懒萌袖针织衫 + 脚踝丝带（赤足）',
      description: '软乎乎薰衣草星云宽松大毛衣配萌袖与精致脚踝蝴蝶结丝带，慵懒赤足宅家超治愈',
      accent: '#f472b6',
      swatches: ['#c4b5fd', '#f9a8d4', '#f8fafc', '#818cf8'],
      renderMode: 'full_outfit_mesh',
      texturePath: './characters/ai-gemini/outfits/cozy_knit_barefoot.png',
      thumbnail: './characters/ai-gemini/outfits/cozy_knit_barefoot.png',
      sceneHint: '慵懒宅家 / 暖心赤足 / 傍晚小憩',
      partSrcOverrides: {},
    },
  ],
  accessories: [
    {
      id: 'acc_glasses',
      partId: 'acc_glasses',
      name: 'Holo Glasses',
      nameZh: '星光全息眼镜',
      icon: '👓',
      description: '幻彩薰衣草青半框眼镜',
      defaultVisible: false,
    },
    {
      id: 'acc_tiara',
      partId: 'acc_tiara',
      name: 'Gemini Tiara',
      nameZh: '双子星芒皇冠',
      icon: '👑',
      description: '猫耳间的精致金彩星芒小皇冠',
      defaultVisible: false,
    },
    {
      id: 'acc_halo',
      partId: 'acc_halo',
      name: 'Orbital Halo',
      nameZh: '双子星轨光环',
      icon: '💫',
      description: '悬浮于头顶的幻彩星轨光环',
      defaultVisible: false,
    },
    {
      id: 'acc_wand',
      partId: 'acc_wand',
      name: 'Starlight Wand',
      nameZh: '星辰魔法杖',
      icon: '🪄',
      description: '施法动作自动亮起的双子星辰法杖',
      defaultVisible: false,
      autoAction: 'magic_cast',
    },
    {
      id: 'acc_headphones',
      partId: 'acc_headphones',
      name: 'Starlight Studio Headphones',
      nameZh: '星轨监听耳机',
      icon: '🎧',
      description: '优雅挂于颈间的珍珠靛蓝双星灯效监听耳机，播放音乐时自动亮起陪伴听歌',
      defaultVisible: false,
      autoMusicVibe: true,
    },
    {
      id: 'acc_blush_stickers',
      partId: 'acc_blush_stickers',
      name: 'Twin-Star Cheek Stickers',
      nameZh: '双子星辉脸颊贴纸',
      icon: '✨',
      description: '紧贴双颊肌肤的幻彩四芒星与星尘贴纸，随转头与鼓腮表情自然同步',
      defaultVisible: false,
    },
    {
      id: 'acc_star_wings',
      partId: 'acc_star_wings',
      name: 'Twin Starlight Wings',
      nameZh: '双子星光小羽翼',
      icon: '🪽',
      description: '悬浮于双肩后的半透明星辉琉璃小羽翼，随呼吸轻轻舒展，跳跃与施法时闪耀振翅',
      defaultVisible: false,
    },
    {
      id: 'acc_star_bell',
      partId: 'acc_star_bell',
      name: 'Starlight Collar Bell',
      nameZh: '星辉猫猫小铃铛',
      icon: '🔔',
      description: '轻系于衣领金边V口处的香槟金四芒星猫猫小铃铛，随走动与跳跃清脆摆动',
      defaultVisible: false,
    },
    {
      id: 'skirt_ribbons',
      partId: 'skirt_ribbons',
      name: 'Skirt Ribbons',
      nameZh: '华丽裙摆飘带',
      icon: '🎀',
      description: '切换轻便日常态 / 华丽歌姬飘带态',
      defaultVisible: true,
    },
  ],
  autoCircadianRules: {
    dawn: 'prism_sailor',
    morning: 'starlight_idol',
    afternoon: 'prism_sailor',
    evening: 'nebula_winter',
    late_night: 'astral_pajamas',
    deep_night: 'astral_pajamas',
  },
  autoAppCategoryRules: {
    coding: 'starlight_hoodie',
    writing: 'prism_sailor',
    browser: 'prism_sailor',
    design: 'celestial_maid',
    gaming: 'starlight_hoodie',
    video: 'nebula_winter',
  },
};

export const CIRCADIAN_AMBIENT_LIGHTING: Record<CircadianPhase, AmbientLightingConfig> = {
  dawn: { tint: [1.04, 1.0, 0.96], rimColor: [1.0, 0.82, 0.56], rimStrength: 0.2 },
  morning: { tint: [1.02, 1.01, 0.99], rimColor: [0.99, 0.89, 0.66], rimStrength: 0.14 },
  afternoon: { tint: [1.0, 1.0, 1.02], rimColor: [0.68, 0.82, 1.0], rimStrength: 0.12 },
  evening: { tint: [1.02, 0.96, 1.04], rimColor: [0.89, 0.65, 0.98], rimStrength: 0.22 },
  late_night: { tint: [0.94, 0.95, 1.04], rimColor: [0.64, 0.72, 1.0], rimStrength: 0.26 },
  deep_night: { tint: [0.9, 0.92, 1.05], rimColor: [0.56, 0.64, 0.98], rimStrength: 0.28 },
};

type RendererWithWardrobe = Live2DWebGLRenderer & {
  applyOutfitTextures?: (
    partSrcOverrides: Record<string, string> | null,
    signal?: AbortSignal
  ) => Promise<void>;
  preloadOutfitTextures?: (urls: readonly string[], signal?: AbortSignal) => Promise<void>;
  getActiveOutfitOverrides?: () => Readonly<Record<string, string>>;
  setAmbientLighting?: (cfg?: AmbientLightingConfig | null) => void;
};

let cachedManifest: WardrobeManifest | null = null;
let manifestPromise: Promise<WardrobeManifest> | null = null;

function normalizeManifest(raw: unknown): WardrobeManifest {
  if (!raw || typeof raw !== 'object') return DEFAULT_WARDROBE_MANIFEST;
  const obj = raw as Record<string, unknown>;

  const rawOutfits = Array.isArray(obj.outfits) ? obj.outfits : [];
  const outfits: WardrobeOutfitMeta[] =
    rawOutfits.length > 0
      ? rawOutfits
          .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
          .map((item) => {
            const id = normalizeOutfitId(String(item.id || 'starlight_idol'));
            const fallback = DEFAULT_WARDROBE_MANIFEST.outfits.find((o) => o.id === id);
            const rawOverrides =
              (item.partSrcOverrides as Record<string, string> | undefined) ??
              (item.partTextures as Record<string, string> | undefined) ??
              (item.textures as Record<string, string> | undefined) ??
              (item.overrides as Record<string, string> | undefined) ??
              {};
            const partSrcOverrides: Record<string, string> = {};
            for (const [partId, src] of Object.entries(rawOverrides)) {
              if (typeof src === 'string' && src.trim()) {
                partSrcOverrides[partId] = src.trim();
              }
            }
            const rawAcc =
              (item.recommendedAccessories as Record<string, boolean> | undefined) ??
              (item.defaultAccessories as Record<string, boolean> | undefined) ??
              fallback?.recommendedAccessories;
            const swatches = Array.isArray(item.swatches)
              ? item.swatches.filter((s): s is string => typeof s === 'string')
              : Array.isArray(item.palette)
                ? item.palette.filter((s): s is string => typeof s === 'string')
                : fallback?.swatches;
            const renderMode =
              item.renderMode === 'full_outfit_mesh' || item.renderMode === 'live2d_rig'
                ? item.renderMode
                : (fallback?.renderMode ?? (id === 'starlight_idol' ? 'live2d_rig' : 'full_outfit_mesh'));
            const texturePath =
              typeof item.texturePath === 'string' && item.texturePath.trim()
                ? item.texturePath.trim()
                : fallback?.texturePath;
            const thumbnail =
              typeof item.thumbnailSrc === 'string' && item.thumbnailSrc.trim()
                ? item.thumbnailSrc.trim()
                : typeof item.thumbnail === 'string' && item.thumbnail.trim()
                  ? item.thumbnail.trim()
                  : (texturePath ?? fallback?.thumbnail);

            return {
              id,
              name: String(item.name || fallback?.name || id),
              nameZh: String(item.nameZh || item.label || fallback?.nameZh || id),
              tagline: typeof item.tagline === 'string' ? item.tagline : fallback?.tagline,
              description:
                typeof item.description === 'string' ? item.description : fallback?.description,
              accent: typeof item.accent === 'string' ? item.accent : (fallback?.accent ?? '#8b95f6'),
              swatches,
              renderMode,
              texturePath,
              thumbnail,
              sceneHint: typeof item.sceneHint === 'string' ? item.sceneHint : fallback?.sceneHint,
              partSrcOverrides,
              recommendedAccessories: rawAcc,
              ambientLighting:
                (item.ambientLighting as AmbientLightingConfig | null | undefined) ?? null,
            };
          })
      : DEFAULT_WARDROBE_MANIFEST.outfits;

  const rawAccessories = Array.isArray(obj.accessories) ? obj.accessories : [];
  const accessories: WardrobeAccessoryMeta[] =
    rawAccessories.length > 0
      ? rawAccessories
          .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
          .map((item) => {
            const id = String(item.id || item.partId || '');
            const partId = String(item.partId || item.id || '');
            const fallback = DEFAULT_WARDROBE_MANIFEST.accessories.find(
              (a) => a.partId === partId || a.id === id
            );
            return {
              id: id || partId,
              partId: partId || id,
              name: String(item.name || fallback?.name || partId),
              nameZh: String(item.nameZh || item.label || fallback?.nameZh || partId),
              icon: typeof item.icon === 'string' ? item.icon : fallback?.icon,
              description:
                typeof item.description === 'string' ? item.description : fallback?.description,
              defaultVisible:
                typeof item.defaultVisible === 'boolean'
                  ? item.defaultVisible
                  : (fallback?.defaultVisible ?? false),
              autoAction:
                (item.autoAction as WardrobeAccessoryMeta['autoAction']) ?? fallback?.autoAction,
              autoMusicVibe:
                typeof item.autoMusicVibe === 'boolean'
                  ? item.autoMusicVibe
                  : fallback?.autoMusicVibe,
            };
          })
          .filter((a) => Boolean(a.partId))
      : DEFAULT_WARDROBE_MANIFEST.accessories;

  const autoCircadianRules =
    (obj.autoCircadianRules as Partial<Record<CircadianPhase, string>> | undefined) ??
    (obj.circadianRules as Partial<Record<CircadianPhase, string>> | undefined) ??
    DEFAULT_WARDROBE_MANIFEST.autoCircadianRules;

  const autoAppCategoryRules =
    (obj.autoAppCategoryRules as Partial<Record<AppCategory, string>> | undefined) ??
    DEFAULT_WARDROBE_MANIFEST.autoAppCategoryRules;

  const legacyAliases: Record<string, string> = {
    ...LEGACY_OUTFIT_ALIASES,
    ...(obj.legacyAliases && typeof obj.legacyAliases === 'object'
      ? (obj.legacyAliases as Record<string, string>)
      : {}),
  };

  return {
    version: typeof obj.version === 'number' ? obj.version : 2,
    characterId: typeof obj.characterId === 'string' ? obj.characterId : 'ai-gemini',
    defaultOutfitId: normalizeOutfitId(
      typeof obj.defaultOutfitId === 'string' ? obj.defaultOutfitId : 'starlight_idol'
    ),
    legacyAliases,
    outfits,
    accessories,
    autoCircadianRules,
    autoAppCategoryRules,
  };
}

export async function loadWardrobeManifest(
  url = './characters/ai-gemini/wardrobe.json',
  signal?: AbortSignal
): Promise<WardrobeManifest> {
  if (cachedManifest) return cachedManifest;
  if (!manifestPromise) {
    manifestPromise = fetch(url, { signal })
      .then(async (res) => {
        if (!res.ok) return DEFAULT_WARDROBE_MANIFEST;
        const json = await res.json();
        cachedManifest = normalizeManifest(json);
        return cachedManifest;
      })
      .catch(() => {
        manifestPromise = null;
        return DEFAULT_WARDROBE_MANIFEST;
      });
  }
  return manifestPromise;
}

export function resolveWardrobeAssetUrl(src: string, baseDir = './characters/ai-gemini/'): string {
  const clean = src.trim();
  if (!clean) return clean;
  if (/^(https?:|data:|blob:|\/|\.\/)/i.test(clean)) return clean;
  return `${baseDir.replace(/\/+$/, '')}/${clean.replace(/^\/+/, '')}`;
}

export function buildDefaultWardrobeState(
  manifest: WardrobeManifest = DEFAULT_WARDROBE_MANIFEST
): WardrobeUserState {
  const accessories: Record<string, boolean> = {};
  for (const acc of manifest.accessories) {
    accessories[acc.partId] = acc.defaultVisible;
  }
  return {
    activeOutfitId: normalizeOutfitId(manifest.defaultOutfitId, manifest),
    autoByContext: true,
    accessories,
  };
}

const wardrobeListeners = new Set<(state: WardrobeUserState) => void>();
let storageBound = false;

export function readWardrobeState(
  manifest: WardrobeManifest = cachedManifest ?? DEFAULT_WARDROBE_MANIFEST
): WardrobeUserState {
  const defaults = buildDefaultWardrobeState(manifest);
  try {
    const raw =
      window.localStorage.getItem(WARDROBE_STORAGE_KEY) ??
      window.localStorage.getItem(LEGACY_WARDROBE_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<WardrobeUserState>;
    const outfitId = normalizeOutfitId(parsed.activeOutfitId, manifest);
    return {
      activeOutfitId: outfitId,
      autoByContext:
        typeof parsed.autoByContext === 'boolean' ? parsed.autoByContext : defaults.autoByContext,
      accessories: {
        ...defaults.accessories,
        ...(parsed.accessories && typeof parsed.accessories === 'object' ? parsed.accessories : {}),
      },
    };
  } catch {
    return defaults;
  }
}

export function writeWardrobeState(next: WardrobeUserState): WardrobeUserState {
  const snapshot: WardrobeUserState = {
    activeOutfitId: normalizeOutfitId(next.activeOutfitId),
    autoByContext: Boolean(next.autoByContext),
    accessories: { ...next.accessories },
  };
  try {
    window.localStorage.setItem(WARDROBE_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // ignore storage errors
  }
  wardrobeListeners.forEach((cb) => cb(snapshot));
  return snapshot;
}

export function patchWardrobeState(patch: Partial<WardrobeUserState>): WardrobeUserState {
  const cur = readWardrobeState();
  return writeWardrobeState({
    ...cur,
    ...patch,
    activeOutfitId:
      patch.activeOutfitId !== undefined
        ? normalizeOutfitId(patch.activeOutfitId)
        : cur.activeOutfitId,
    accessories: patch.accessories ? { ...cur.accessories, ...patch.accessories } : cur.accessories,
  });
}

export function subscribeWardrobeState(cb: (state: WardrobeUserState) => void): () => void {
  wardrobeListeners.add(cb);
  if (!storageBound && typeof window !== 'undefined') {
    storageBound = true;
    window.addEventListener('storage', (e) => {
      if (e.key === WARDROBE_STORAGE_KEY) {
        const latest = readWardrobeState();
        wardrobeListeners.forEach((fn) => fn(latest));
      }
    });
  }
  return () => {
    wardrobeListeners.delete(cb);
  };
}

export function resolveContextOutfitId(
  manifest: WardrobeManifest,
  circadianPhase: CircadianPhase,
  appCategory?: AppCategory
): OutfitId {
  // Late night / deep night always prefers cozy astral_pajamas
  if (circadianPhase === 'late_night' || circadianPhase === 'deep_night') {
    const nightId = normalizeOutfitId(
      manifest.autoCircadianRules?.[circadianPhase] ?? 'astral_pajamas',
      manifest
    );
    return nightId;
  }
  if (appCategory && manifest.autoAppCategoryRules?.[appCategory]) {
    return normalizeOutfitId(manifest.autoAppCategoryRules[appCategory], manifest);
  }
  const circId = manifest.autoCircadianRules?.[circadianPhase];
  if (circId) return normalizeOutfitId(circId, manifest);
  return normalizeOutfitId(manifest.defaultOutfitId, manifest);
}

export async function applyOutfitToRenderer(
  renderer: Live2DWebGLRenderer | null,
  manifest: WardrobeManifest,
  outfitId: string,
  baseDir = './characters/ai-gemini/',
  signal?: AbortSignal
): Promise<boolean> {
  if (!renderer) return false;
  const r = renderer as RendererWithWardrobe;
  if (typeof r.applyOutfitTextures !== 'function') return false;

  const outfit = manifest.outfits.find((o) => o.id === outfitId) ?? manifest.outfits[0];
  if (!outfit) return false;

  const entries = Object.entries(outfit.partSrcOverrides || {});
  if (entries.length === 0) {
    await r.applyOutfitTextures(null, signal);
    return true;
  }
  const resolved: Record<string, string> = {};
  for (const [partId, src] of entries) {
    resolved[partId] = resolveWardrobeAssetUrl(src, baseDir);
  }
  await r.applyOutfitTextures(resolved, signal);
  return true;
}

export function applyCircadianLightingToRenderer(
  renderer: { setAmbientLighting?: (cfg?: AmbientLightingConfig | null) => void } | null,
  phase: CircadianPhase,
  outfitOverride?: AmbientLightingConfig | null
): void {
  if (!renderer || typeof renderer.setAmbientLighting !== 'function') return;
  const circadian = CIRCADIAN_AMBIENT_LIGHTING[phase] ?? null;
  if (outfitOverride && (outfitOverride.rimStrength ?? 0) > 0.01) {
    renderer.setAmbientLighting(outfitOverride);
    return;
  }
  renderer.setAmbientLighting(circadian);
}
