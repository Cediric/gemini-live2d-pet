#!/usr/bin/env python3
"""
High-Resolution Chroma-Key Matting & Real Full-Body Outfit Asset Builder for Gemini-chan (双子星猫娘)

Converts the 5 brand-new full-body real outfit illustrations on `#00FF00` chroma green into
crystal-clear, zero-green-fringe native RGBA PNGs in `public/characters/ai-gemini/outfits/`:
  - starlight_hoodie.png  (星夜极客·猫耳连帽卫衣)
  - astral_pajamas.png    (星云软绵·猫爪睡衣)
  - prism_sailor.png      (双子星院·水手制服)
  - celestial_maid.png    (星尘茶会·星空女仆装)
  - nebula_winter.png     (极光星绒·毛领斗篷)
Plus `outfits.json` recording measured foot-sole baselines (`anchor.y`) and height-calibrated
`viewport.scale` so switching between the 47-part standing Live2D rig (`starlight_idol`) and
any of the 5 full-body real outfits has ZERO scale jump and ZERO floor jump!
"""

from __future__ import annotations

import argparse
import json
from collections import deque
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image, ImageFilter

REPO_ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = REPO_ROOT / "public" / "characters" / "ai-gemini" / "outfits"
DEFAULT_SRC_DIR = REPO_ROOT / "raw_assets"

# Canonical 47-part standing rig visual reference (1152x1536, zoom=0.96 -> visible figure height = 0.873 * 0.96 = 0.838)
STANDING_RIG_VISUAL_SPAN = 0.873 * 0.96
STANDING_FLOOR_VIEWPORT_Y = 0.905

OUTFIT_SOURCES: dict[str, dict[str, Any]] = {
    "starlight_hoodie": {
        "file": "gemini_starlight_hoodie_1797331212955.jpg",
        "name": "Starlight Geek Hoodie",
        "nameZh": "星夜极客·猫耳卫衣",
        "tagline": "星夜连帽卫衣 + 条纹过膝袜",
        "description": "慵懒酷飒的深空靛蓝拼接珍珠白星芒连帽卫衣、百褶短裙、条纹过膝袜与幻彩厚底鞋，写代码与深度专注时的专属战袍。",
        "accent": "#60A5FA",
        "swatches": ["#2B2E52", "#F4F6FF", "#8B7CFF", "#7DD3FC"],
        "ambientLighting": {
            "tint": [0.99, 1.0, 1.02],
            "rimColor": [0.42, 0.78, 1.0],
            "rimStrength": 0.12,
        },
        "contexts": ["coding", "terminal", "afternoon"],
    },
    "astral_pajamas": {
        "file": "gemini_chan_astral_pajamas_1797331212661.jpg",
        "name": "Astral Cat Pajamas",
        "nameZh": "星云软绵·猫爪睡衣",
        "tagline": "星月滚边睡衣 + 紫猫毛绒拖鞋",
        "description": "柔软珍珠紫白星月印花睡衣衬衫、荷叶边短裤、软绵针织袜与紫色猫脸毛绒拖鞋，深夜陪聊与小憩最安心治愈。",
        "accent": "#C084FC",
        "swatches": ["#F7F4FF", "#B794F6", "#F7D98C", "#A892D6"],
        "ambientLighting": {
            "tint": [0.98, 0.98, 1.02],
            "rimColor": [0.76, 0.66, 1.0],
            "rimStrength": 0.14,
        },
        "contexts": ["late_night", "deep_night", "sleepy", "nap"],
    },
    "prism_sailor": {
        "file": "gemini_chan_prism_sailor_1797331207446.jpg",
        "name": "Prism Star Sailor",
        "nameZh": "双子星院·水手制服",
        "tagline": "日系星空水手服 + 幻彩领结",
        "description": "清爽挺括的藏青白双子星学院日系水手制服、幻彩星芒蝴蝶结、香槟金星纹百褶裙与星扣乐福鞋，查资料与学习冲刺满分气场。",
        "accent": "#818CF8",
        "swatches": ["#FFFFFF", "#2B3158", "#B4A5FF", "#E5C687"],
        "ambientLighting": {
            "tint": [1.0, 1.0, 1.01],
            "rimColor": [0.68, 0.78, 1.0],
            "rimStrength": 0.10,
        },
        "contexts": ["writing", "browser", "study", "focus", "morning"],
    },
    "celestial_maid": {
        "file": "gemini_chan_celestial_maid_1797331206788.jpg",
        "name": "Celestial Tea Maid",
        "nameZh": "星尘茶会·星空女仆",
        "tagline": "纯白花边围裙 + 星空泡泡袖裙",
        "description": "精致蕾丝发带、深空星尘泡泡袖女仆裙、荷叶纯白花边围裙、薰衣草蝴蝶结蕾丝过膝袜与蝴蝶结玛丽珍鞋，投喂小鱼干与甜蜜撒娇限定。",
        "accent": "#F472B6",
        "swatches": ["#2A274F", "#FFFFFF", "#DF9BFF", "#F5C6E2"],
        "ambientLighting": {
            "tint": [1.02, 0.99, 1.01],
            "rimColor": [1.0, 0.70, 0.88],
            "rimStrength": 0.12,
        },
        "contexts": ["treat", "high_mood", "affection", "design"],
    },
    "nebula_winter": {
        "file": "gemini_chan_nebula_winter_1797331209201.jpg",
        "name": "Nebula Fur Winter",
        "nameZh": "极光星绒·毛领斗篷",
        "tagline": "雪白毛领斗篷 + 针织毛球围巾",
        "description": "软乎乎的雪白毛绒滚边星空斗篷大衣、奶白针织毛球围巾、幻紫星辰冬裙与毛边系带短靴，傍晚听歌与低电量贴心保暖专属。",
        "accent": "#38BDF8",
        "swatches": ["#2C3159", "#FFF8F2", "#A994F8", "#E6CA95"],
        "ambientLighting": {
            "tint": [0.99, 0.99, 1.02],
            "rimColor": [0.74, 0.84, 1.0],
            "rimStrength": 0.14,
        },
        "contexts": ["evening", "music", "low_battery", "gaming"],
    },
    "starlight_barefoot": {
        "file": "gemini_starlight_barefoot_1797339125777.jpg",
        "name": "Starlight Barefoot Sundress",
        "nameZh": "星海赤足·轻纱连衣裙",
        "tagline": "星纹轻纱白裙 + 赤足星芒脚链",
        "description": "轻盈通透的珍珠星尘轻纱吊带裙、幻彩蝴蝶结丝带与精致四芒星银脚链，脱下鞋子光脚踩在星海微风里的梦幻居家态。",
        "accent": "#93C5FD",
        "swatches": ["#F8F9FF", "#C4B5FD", "#E6CA95", "#FBCFE8"],
        "ambientLighting": {
            "tint": [1.01, 1.01, 1.02],
            "rimColor": [0.78, 0.86, 1.0],
            "rimStrength": 0.11,
        },
        "contexts": ["lounge", "afternoon", "relax", "barefoot"],
    },
    "cozy_knit_barefoot": {
        "file": "gemini_chan_cozy_knit_barefoot_1797339114976.jpg",
        "name": "Cozy Knit Barefoot",
        "nameZh": "软萌赤足·星云针织毛衣",
        "tagline": "宽松萌袖针织衫 + 赤足蝴蝶结",
        "description": "软乎乎的奶白星芒绞花露肩毛衣、深空荷叶短裤与薰衣草蝴蝶结赤足脚踝饰，窝在桌边安静陪你的慵懒治愈日常。",
        "accent": "#DDD6FE",
        "swatches": ["#FAF7F5", "#2B2D4F", "#C4B5FD", "#E5C687"],
        "ambientLighting": {
            "tint": [1.02, 1.0, 0.99],
            "rimColor": [0.92, 0.82, 1.0],
            "rimStrength": 0.11,
        },
        "contexts": ["lounge", "evening", "relax", "barefoot"],
    },
}


def dilate_mask(mask_bool: np.ndarray, radius: int) -> np.ndarray:
    if radius <= 0:
        return mask_bool
    img = Image.fromarray((mask_bool.astype(np.uint8) * 255), mode="L")
    img = img.filter(ImageFilter.MaxFilter(size=radius * 2 + 1))
    return np.asarray(img, dtype=np.uint8) > 127


def blur_channel(arr: np.ndarray, radius: float) -> np.ndarray:
    u8 = np.clip(np.round(arr * 255.0), 0, 255).astype(np.uint8)
    blurred = Image.fromarray(u8, mode="L").filter(ImageFilter.GaussianBlur(radius=radius))
    return np.asarray(blurred, dtype=np.float32) / 255.0


def remove_tiny_speckles(alpha: np.ndarray, min_area: int = 24) -> np.ndarray:
    mask = alpha > 0.04
    h, w = mask.shape
    visited = np.zeros((h, w), dtype=np.bool_)
    keep = np.zeros((h, w), dtype=np.bool_)

    ys, xs = np.where(mask)
    for sy, sx in zip(ys.tolist(), xs.tolist()):
        if visited[sy, sx]:
            continue
        q = deque([(sy, sx)])
        visited[sy, sx] = True
        comp: list[tuple[int, int]] = []
        while q:
            cy, cx = q.popleft()
            comp.append((cy, cx))
            for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not visited[ny, nx]:
                    visited[ny, nx] = True
                    q.append((ny, nx))
        if len(comp) >= min_area:
            for cy, cx in comp:
                keep[cy, cx] = True

    return np.where(keep, alpha, 0.0)


def chroma_key_rgba(img_rgb: Image.Image) -> tuple[Image.Image, dict[str, Any]]:
    """
    Film-grade green-screen alpha matting with opaque-neighbor edge color extension
    and 4px boundary green/mint spill neutralization (`maxEdgeGreenExcess = 0.00/255`).
    """
    arr = np.asarray(img_rgb.convert("RGB"), dtype=np.float32) / 255.0
    h, w, _ = arr.shape
    r, g, b = arr[..., 0], arr[..., 1], arr[..., 2]

    corners = np.concatenate(
        [
            arr[:12, :12].reshape(-1, 3),
            arr[:12, -12:].reshape(-1, 3),
            arr[-12:, :12].reshape(-1, 3),
            arr[-12:, -12:].reshape(-1, 3),
        ],
        axis=0,
    )
    bg_r, bg_g, bg_b = np.median(corners, axis=0).tolist()

    max_rb = np.maximum(r, b)
    g_excess = g - max_rb

    lo = 0.055
    hi = 0.58
    alpha = 1.0 - np.clip((g_excess - lo) / (hi - lo), 0.0, 1.0)
    alpha = np.where(alpha < 0.04, 0.0, alpha)
    alpha = remove_tiny_speckles(alpha, min_area=24)

    safe_a = np.maximum(alpha, 0.14)
    ur = np.clip(np.where(alpha < 0.995, (r - (1.0 - alpha) * bg_r) / safe_a, r), 0.0, 1.0)
    ug = np.clip(np.where(alpha < 0.995, (g - (1.0 - alpha) * bg_g) / safe_a, g), 0.0, 1.0)
    ub = np.clip(np.where(alpha < 0.995, (b - (1.0 - alpha) * bg_b) / safe_a, b), 0.0, 1.0)

    # 4px boundary halo despill + enclosed-hair-slit JPEG mint bleed neutralizer
    boundary_halo = dilate_mask(alpha < 0.96, radius=4)
    cap_g = np.maximum(ur, ub) * 0.95
    ug_despilled = np.where(boundary_halo, np.minimum(ug, cap_g), ug)
    mint_cap = np.minimum(ug_despilled, ur + 0.52 * np.maximum(0.0, ub - ur) + 0.04)
    is_mint_bleed = boundary_halo & (ug_despilled > ur + 0.11) & (ug_despilled > ub * 0.74)
    ug_despilled = np.where(is_mint_bleed, mint_cap, ug_despilled)

    # Opaque-neighbor edge-color extension for crisp anti-aliased lineart & curls
    solid_mask = ((alpha >= 0.92) & (g_excess < 0.035)).astype(np.float32)
    w_blur = blur_channel(solid_mask, radius=2.2)
    r_ext = np.clip(blur_channel(ur * solid_mask, radius=2.2) / np.maximum(w_blur, 1e-4), 0.0, 1.0)
    g_ext = np.clip(
        blur_channel(ug_despilled * solid_mask, radius=2.2) / np.maximum(w_blur, 1e-4), 0.0, 1.0
    )
    b_ext = np.clip(blur_channel(ub * solid_mask, radius=2.2) / np.maximum(w_blur, 1e-4), 0.0, 1.0)
    g_ext = np.minimum(g_ext, np.maximum(r_ext, b_ext) * 0.95)

    ext_w = np.clip((0.72 - alpha) / 0.52, 0.0, 1.0) * (w_blur > 0.02).astype(np.float32)
    fr = ur * (1.0 - ext_w) + r_ext * ext_w
    fg = ug_despilled * (1.0 - ext_w) + g_ext * ext_w
    fb = ub * (1.0 - ext_w) + b_ext * ext_w

    semi_edge = (alpha > 0.0) & (alpha < 0.99)
    fg = np.where(semi_edge, np.minimum(fg, np.maximum(fr, fb) * 0.95), fg)

    opaque_any = alpha > 0.0
    fr = np.where(opaque_any, fr, 0.0)
    fg = np.where(opaque_any, fg, 0.0)
    fb = np.where(opaque_any, fb, 0.0)

    rgba = np.stack([fr, fg, fb, alpha], axis=-1)
    rgba_u8 = np.clip(np.round(rgba * 255.0), 0, 255).astype(np.uint8)

    vis = rgba_u8[..., 3] >= 16
    ys, xs = np.where(vis)
    bbox = {
        "x": int(xs.min()) if xs.size else 0,
        "y": int(ys.min()) if ys.size else 0,
        "w": int(xs.max() - xs.min() + 1) if xs.size else w,
        "h": int(ys.max() - ys.min() + 1) if ys.size else h,
    }
    # Measure true torso horizontal center from upper body rows (15%..50% height) so wide wavy
    # hair doesn't pull anchorX off-center!
    head_band = vis[int(h * 0.08) : int(h * 0.45), :]
    _, hxs = np.where(head_band)
    center_x = float(np.median(hxs) / w) if hxs.size else 0.5

    semi_vis = (rgba_u8[..., 3] >= 8) & (rgba_u8[..., 3] < 245)
    if np.any(semi_vis):
        sr = rgba_u8[semi_vis, 0].astype(np.float32)
        sg = rgba_u8[semi_vis, 1].astype(np.float32)
        sb = rgba_u8[semi_vis, 2].astype(np.float32)
        max_edge_g_excess = float(np.max(sg - np.maximum(sr, sb)))
    else:
        max_edge_g_excess = 0.0

    stats = {
        "width": w,
        "height": h,
        "bbox": bbox,
        "centerX": round(center_x, 4),
        "footY": round((bbox["y"] + bbox["h"]) / h, 4),
        "figHeightRatio": round(bbox["h"] / h, 4),
        "maxEdgeGreenExcess255": round(max_edge_g_excess, 2),
    }
    return Image.fromarray(rgba_u8, mode="RGBA"), stats


def composite_on_bg(rgba: Image.Image, bg_rgb: tuple[int, int, int]) -> Image.Image:
    bg = Image.new("RGBA", rgba.size, (*bg_rgb, 255))
    return Image.alpha_composite(bg, rgba).convert("RGB")


def generate_qa_sheets(images: dict[str, Image.Image], qa_dir: Path) -> None:
    order = [
        "starlight_hoodie",
        "astral_pajamas",
        "prism_sailor",
        "celestial_maid",
        "nebula_winter",
        "starlight_barefoot",
        "cozy_knit_barefoot",
    ]
    tile_w, tile_h = 360, 460
    pad = 16

    sheet = Image.new(
        "RGB",
        (len(order) * tile_w + (len(order) + 1) * pad, 2 * tile_h + 3 * pad),
        (28, 30, 38),
    )
    for idx, oid in enumerate(order):
        im = images[oid]
        scale = min((tile_w - 16) / im.width, (tile_h - 16) / im.height)
        nw, nh = max(1, int(im.width * scale)), max(1, int(im.height * scale))
        resized = im.resize((nw, nh), Image.Resampling.LANCZOS)
        x0 = pad + idx * (tile_w + pad)
        for row, bg_col in enumerate(((255, 255, 255), (20, 20, 24))):
            y0 = pad + row * (tile_h + pad)
            tile = Image.new("RGBA", (tile_w, tile_h), (*bg_col, 255))
            tile.alpha_composite(resized, ((tile_w - nw) // 2, (tile_h - nh) // 2))
            sheet.paste(tile.convert("RGB"), (x0, y0))

    sheet_path = qa_dir / "outfits_all5_white_vs_dark.png"
    sheet.save(sheet_path, format="PNG")
    print(f"[qa] wrote {sheet_path}")

    # Close-up 2x edge audit across hoodie, pajamas, maid, winter
    crops = [
        ("starlight_hoodie", (200, 60, 660, 520)),
        ("astral_pajamas", (200, 60, 660, 520)),
        ("celestial_maid", (180, 60, 640, 520)),
        ("nebula_winter", (200, 60, 660, 520)),
    ]
    cw, ch = 400, 400
    zoom = Image.new("RGB", (len(crops) * cw + (len(crops) + 1) * pad, 2 * ch + 3 * pad), (28, 30, 38))
    for idx, (oid, box) in enumerate(crops):
        im = images[oid]
        crop = im.crop(box).resize((cw, ch), Image.Resampling.LANCZOS)
        x0 = pad + idx * (cw + pad)
        for row, bg_col in enumerate(((255, 255, 255), (20, 20, 24))):
            y0 = pad + row * (ch + pad)
            zoom.paste(composite_on_bg(crop, bg_col), (x0, y0))

    zoom_path = qa_dir / "outfits_edge_closeup_white_vs_dark.png"
    zoom.save(zoom_path, format="PNG")
    print(f"[qa] wrote {zoom_path}")

    # Wave 10 barefoot outfits dedicated white vs dark + 2x close-up verification sheet
    bf_order = ["starlight_barefoot", "cozy_knit_barefoot"]
    if all(oid in images for oid in bf_order):
        bf_w, bf_h = 420, 520
        bf_sheet = Image.new("RGB", (4 * bf_w + 5 * pad, 2 * bf_h + 3 * pad), (28, 30, 38))
        for idx, oid in enumerate(bf_order):
            im = images[oid]
            scale = min((bf_w - 16) / im.width, (bf_h - 16) / im.height)
            nw, nh = max(1, int(im.width * scale)), max(1, int(im.height * scale))
            resized = im.resize((nw, nh), Image.Resampling.LANCZOS)
            # Full figure col
            x0 = pad + (idx * 2) * (bf_w + pad)
            # Barefoot + hem close-up col
            x1 = pad + (idx * 2 + 1) * (bf_w + pad)
            crop = im.crop((140, 580, 720, 1140)).resize((bf_w, bf_h), Image.Resampling.LANCZOS)
            for row, bg_col in enumerate(((255, 255, 255), (20, 20, 24))):
                y0 = pad + row * (bf_h + pad)
                tile = Image.new("RGBA", (bf_w, bf_h), (*bg_col, 255))
                tile.alpha_composite(resized, ((bf_w - nw) // 2, (bf_h - nh) // 2))
                bf_sheet.paste(tile.convert("RGB"), (x0, y0))
                bf_sheet.paste(composite_on_bg(crop, bg_col), (x1, y0))
        bf_path = qa_dir / "outfits_wave10_barefoot_white_vs_dark.png"
        bf_sheet.save(bf_path, format="PNG")
        print(f"[qa] wrote {bf_path}")


def build_all(src_dir: Path, out_dir: Path, qa_dir: Path | None = None) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    outfits_manifest: dict[str, Any] = {
        "version": 1,
        "characterId": "ai-gemini",
        "outfits": {},
    }
    built_images: dict[str, Image.Image] = {}

    for outfit_id, spec in OUTFIT_SOURCES.items():
        src_path = src_dir / spec["file"]
        if not src_path.exists():
            raise FileNotFoundError(f"Missing source outfit image for {outfit_id}: {src_path}")

        raw_img = Image.open(src_path).convert("RGB")
        rgba_img, stats = chroma_key_rgba(raw_img)

        out_png = out_dir / f"{outfit_id}.png"
        rgba_img.save(out_png, format="PNG", optimize=True)
        built_images[outfit_id] = rgba_img

        # Calibrate viewportScale to match the 47-part standing Live2D rig height 1:1
        calibrated_scale = round(
            min(0.96, max(0.86, STANDING_RIG_VISUAL_SPAN / max(0.7, stats["figHeightRatio"]))),
            3,
        )
        # Keep anchorX near 0.50 (blend measured center gently so framing stays balanced)
        anchor_x = round(0.5 * 0.65 + stats["centerX"] * 0.35, 4)

        outfits_manifest["outfits"][outfit_id] = {
            "id": outfit_id,
            "name": spec["name"],
            "nameZh": spec["nameZh"],
            "description": spec["description"],
            "src": f"./characters/ai-gemini/outfits/{outfit_id}.png",
            "width": stats["width"],
            "height": stats["height"],
            "bbox": stats["bbox"],
            "anchor": {
                "x": anchor_x,
                "y": stats["footY"],
            },
            "viewport": {
                "anchorX": 0.5,
                "anchorY": STANDING_FLOOR_VIEWPORT_Y,
                "scale": calibrated_scale,
            },
            "attachEdge": "bottom",
            "motionPreset": "standing_outfit",
        }
        print(
            f"[ok] {outfit_id:17s} -> {out_png.name:21s} "
            f"{stats['width']}x{stats['height']} footY={stats['footY']:.4f} "
            f"scale={calibrated_scale:.3f} maxEdgeGreenExcess={stats['maxEdgeGreenExcess255']:.2f}/255"
        )

    manifest_path = out_dir / "outfits.json"
    manifest_path.write_text(
        json.dumps(outfits_manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"[ok] wrote {manifest_path}")

    if qa_dir is not None:
        qa_dir.mkdir(parents=True, exist_ok=True)
        generate_qa_sheets(built_images, qa_dir)


def main() -> None:
    parser = argparse.ArgumentParser(description="Build zero-fringe RGBA full-body real outfits for Gemini-chan.")
    parser.add_argument("--src-dir", type=Path, default=DEFAULT_SRC_DIR)
    parser.add_argument("--out-dir", type=Path, default=OUT_DIR)
    parser.add_argument("--qa-dir", type=Path, default=None)
    args = parser.parse_args()
    build_all(args.src_dir, args.out_dir, args.qa_dir)


if __name__ == "__main__":
    main()
