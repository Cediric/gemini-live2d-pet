#!/usr/bin/env python3
"""
Reproducible Museum-Grade Live2D Wardrobe Asset Builder for Gemini-chan (ai-gemini).

Generates:
1. 3 pixel-locked, cel-shaded clothing texture variants directly from native RGBA parts:
   - aurora_coder    (极光星核 · 专注编码装): deep cosmic midnight-teal + aurora cyan-periwinkle
   - sakura_prism    (星樱幻彩 · 梦境礼服装): royal velvet plum + sakura rose + pearl blossom
   - midnight_lounge (星夜微光 · 深夜居家态): soft twilight indigo + moonlit pastel lilac
   (starlight_idol uses the untouched original native parts.)
   Strictly preserves 100% of skin pixels, dark-indigo anime lineart, champagne-gold trims,
   alpha silhouette (0.00px seam error against rig.json), and Gemini 4-point starlight motif.

2. 4 high-resolution (4x supersampled) anime-lineart RGBA Live2D accessories matching
   ZipZipPipe's exact stroke palette, gold shading, and Gemini crystal star motif:
   - acc_glasses.png : Starlight Holo Glasses aligned to eyeRCenter / eyeLCenter (-22.6 deg)
   - acc_tiara.png   : Gemini Star Tiara nestled on the crown between her cat ears
   - acc_halo.png    : Twin-Star Orbital Halo floating behind/above her head
   - acc_wand.png    : Starlight Magic Wand anchored at her outstretched left hand (arm_L)

Usage:
  python scripts/build-wardrobe-assets.py [--preview-dir <dir>]
"""

from __future__ import annotations

import argparse
import json
import math
import os
from pathlib import Path
from typing import Dict, Tuple

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

REPO_ROOT = Path(__file__).resolve().parent.parent
CHAR_ROOT = REPO_ROOT / "public" / "characters" / "ai-gemini"
PARTS_DIR = CHAR_ROOT / "parts"
OUTFITS_DIR = CHAR_ROOT / "outfits"
ACC_DIR = OUTFITS_DIR / "accessories"

CLOTHING_PARTS = (
    "body_inner",
    "skirt_ribbons",
    "skirt_pleated",
    "jacket_torso",
    "arm_L",
    "arm_R",
)

# Parts that contain bare skin and therefore receive an extra skin-guard mask
PARTS_WITH_SKIN = {"body_inner", "arm_L", "arm_R"}

# Exact ZipZipPipe art palette constants for accessories
LINEART_COL = (35, 27, 61, 255)        # #231B3D deep indigo-violet anime ink
GOLD_DARK = (142, 108, 92)             # Warm shaded champagne-bronze
GOLD_MID = (224, 193, 155)             # Signature ZipZipPipe champagne gold
GOLD_LIGHT = (255, 244, 224)           # Crisp specular gold highlight
STAR_CYAN_LIGHT = (145, 224, 255)      # Gemini cyan crystal facet
STAR_CYAN_MID = (92, 168, 252)         # Gemini sky-azure crystal facet
STAR_VIOLET_MID = (176, 114, 252)      # Gemini amethyst crystal facet
STAR_PINK_LIGHT = (242, 166, 250)      # Gemini pink-lilac crystal highlight
STAR_CORE = (255, 250, 255)            # Luminous star center


# ---------------------------------------------------------------------------
# Color-Space Math & Smooth Soft-Mask Utilities
# ---------------------------------------------------------------------------

def smoothstep(edge0: float, edge1: float, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - edge0) / (edge1 - edge0 + 1e-8), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def hue_band(h: np.ndarray, lo: float, hi: float, feather: float = 10.0) -> np.ndarray:
    """Smooth [0, 1] membership for hue in degrees within [lo, hi] (non-wrapping)."""
    return smoothstep(lo - feather, lo + feather, h) * (1.0 - smoothstep(hi - feather, hi + feather, h))


def rgb_to_hsv(rgb: np.ndarray) -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    mx = np.maximum(np.maximum(r, g), b)
    mn = np.minimum(np.minimum(r, g), b)
    df = mx - mn
    h = np.zeros_like(mx)
    nz = df > 1e-6
    rm = nz & (mx == r)
    gm = nz & (mx == g)
    bm = nz & (mx == b)
    h[rm] = (60.0 * ((g[rm] - b[rm]) / df[rm]) + 360.0) % 360.0
    h[gm] = (60.0 * ((b[gm] - r[gm]) / df[gm]) + 120.0) % 360.0
    h[bm] = (60.0 * ((r[bm] - g[bm]) / df[bm]) + 240.0) % 360.0
    s = np.where(mx > 1e-6, df / np.maximum(mx, 1e-6), 0.0)
    return h, s, mx


def hsv_to_rgb(h: np.ndarray, s: np.ndarray, v: np.ndarray) -> np.ndarray:
    h = np.mod(h, 360.0)
    s = np.clip(s, 0.0, 1.0)
    v = np.clip(v, 0.0, 1.0)
    c = v * s
    x = c * (1.0 - np.abs(np.mod(h / 60.0, 2.0) - 1.0))
    m = v - c
    z = np.zeros_like(h)

    r = np.empty_like(h)
    g = np.empty_like(h)
    b = np.empty_like(h)

    m0 = h < 60.0
    m1 = (h >= 60.0) & (h < 120.0)
    m2 = (h >= 120.0) & (h < 180.0)
    m3 = (h >= 180.0) & (h < 240.0)
    m4 = (h >= 240.0) & (h < 300.0)
    m5 = h >= 300.0

    r[m0], g[m0], b[m0] = c[m0], x[m0], z[m0]
    r[m1], g[m1], b[m1] = x[m1], c[m1], z[m1]
    r[m2], g[m2], b[m2] = z[m2], c[m2], x[m2]
    r[m3], g[m3], b[m3] = z[m3], x[m3], c[m3]
    r[m4], g[m4], b[m4] = x[m4], z[m4], c[m4]
    r[m5], g[m5], b[m5] = c[m5], z[m5], x[m5]

    return np.stack([r + m, g + m, b + m], axis=-1)


def compute_material_weights(
    rgb: np.ndarray,
    alpha: np.ndarray,
    has_skin: bool,
    part_id: str,
) -> Dict[str, np.ndarray]:
    """
    Decomposes every opaque pixel into continuous soft material weights:
      - protect: skin + gold trim + dark anime lineart (NEVER altered!)
      - navy:    deep navy-indigo primary cloth (bodice, leotard, skirt outer, sleeves, shoes)
      - purple:  vibrant violet/purple accent cloth (waist sash, inner lining, ribbons, straps)
      - blue:    bright azure-blue cloth stripes / crystal highlight accents
      - white:   white/lilac-shaded ruffles, cuffs, socks (strictly excluding skin!)
    """
    h, s, v = rgb_to_hsv(rgb)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    luma = 0.299 * r + 0.587 * g + 0.114 * b

    # 1. Dark indigo anime lineart protection (preserves crisp ink outlines & tiny creases)
    lineart_w = 1.0 - smoothstep(0.15, 0.24, v)

    # 2. Warm champagne-gold metallic trim/chain/bezel protection
    # Gold has warm hue [14..52], R > G > B, moderate saturation
    gold_hue = hue_band(h, 14.0, 52.0, feather=8.0)
    gold_w = gold_hue * smoothstep(0.08, 0.20, s) * smoothstep(0.32, 0.50, v) * smoothstep(0.02, 0.08, r - b)

    # 3. Skin protection (strictly for parts containing skin: body_inner, arm_L, arm_R)
    # Skin in ZipZipPipe's art is warm peach: R > B + 0.03, H in [335..360] U [0..35], V > 0.55
    if has_skin:
        warm_peach_h = np.maximum(
            1.0 - smoothstep(28.0, 42.0, h),
            smoothstep(326.0, 342.0, h),
        )
        # Note: white socks/ruffles have cool lavender shadow (B >= R - 0.02), while skin has R > B + 0.035
        skin_rb = smoothstep(0.015, 0.055, r - b)
        skin_rg = smoothstep(-0.01, 0.035, r - g)
        skin_v = smoothstep(0.52, 0.68, v)
        skin_s = smoothstep(0.04, 0.10, s) * (1.0 - smoothstep(0.42, 0.58, s))
        skin_w = warm_peach_h * skin_rb * skin_rg * skin_v * skin_s
        # Extra spatial guard on body_inner: neck/belly/thighs/knees are purely skin in specific y-bands
        # where warm shadows occur, while socks are strictly below y=810!
        if part_id == "body_inner":
            H_img, W_img = v.shape
            yy = np.arange(H_img, dtype=np.float32)[:, None]
            # Above leotard collar (neck/chin tab y < 120): 100% skin/lineart
            skin_w = np.maximum(skin_w, (1.0 - smoothstep(105.0, 118.0, yy)) * smoothstep(0.45, 0.60, v))
            # Exposed thigh/knee zone (y in [450..815], excluding dark navy garter strap which has B > R + 0.08!)
            not_navy = 1.0 - smoothstep(0.04, 0.12, b - r)
            thigh_zone = smoothstep(445.0, 465.0, yy) * (1.0 - smoothstep(795.0, 820.0, yy))
            skin_w = np.maximum(skin_w, thigh_zone * not_navy * smoothstep(0.45, 0.60, v))
            # Belly diamond cutout (y in [280..365], x in [50..180]): warm non-navy pixels are skin
            xx = np.arange(W_img, dtype=np.float32)[None, :]
            belly_zone = (
                smoothstep(272.0, 286.0, yy) * (1.0 - smoothstep(358.0, 372.0, yy))
                * smoothstep(48.0, 62.0, xx) * (1.0 - smoothstep(172.0, 186.0, xx))
            )
            skin_w = np.maximum(skin_w, belly_zone * not_navy * smoothstep(0.45, 0.62, v))
    else:
        skin_w = np.zeros_like(v)

    protect_w = np.clip(np.maximum.reduce([lineart_w, gold_w, skin_w]), 0.0, 1.0)
    editable = 1.0 - protect_w

    # 4. Clothing fabric classification (smooth continuous weights!)
    # Primary deep navy-indigo cloth: H in [230..258], S > 0.22, V in [0.20..0.66]
    navy_h = hue_band(h, 232.0, 257.0, feather=9.0)
    navy_w = navy_h * smoothstep(0.20, 0.34, s) * (1.0 - smoothstep(0.58, 0.74, v)) * editable

    # Vibrant violet/purple accent cloth: H in [258..298], S > 0.22, V > 0.38
    # Also catches deep-to-bright purple sleeve linings, waist sash, ribbons, shoe straps
    purple_h = hue_band(h, 258.0, 298.0, feather=9.0)
    purple_w = purple_h * smoothstep(0.20, 0.34, s) * smoothstep(0.32, 0.48, v) * editable

    # Bright periwinkle/azure accent cloth (skirt hem blue stripe, arm_R wristband, brighter blue folds)
    # Keep high-brightness crystal stars mostly recognizable while harmonizing blue cloth panels
    blue_h = hue_band(h, 198.0, 236.0, feather=10.0)
    blue_w = blue_h * smoothstep(0.20, 0.36, s) * smoothstep(0.42, 0.60, v) * editable

    # Bright cool-navy highlights (e.g. specular sheen on navy bodice/skirt/shoes where V > 0.60, H ~ 236..258)
    navy_hi_w = navy_h * smoothstep(0.20, 0.34, s) * smoothstep(0.58, 0.74, v) * editable

    # Crisp white & lilac-shaded ruffles, cuffs, and loose socks:
    # Low saturation (S < 0.24), high brightness (V > 0.56), cool/neutral (NOT warm skin!)
    # On parts with skin, require cool/neutral chroma (R - B < 0.045) AND spatial exclusion of skin
    cool_neutral = 1.0 - smoothstep(0.02, 0.055, r - b) if has_skin else np.ones_like(v)
    white_w = (
        (1.0 - smoothstep(0.18, 0.28, s))
        * smoothstep(0.54, 0.70, v)
        * cool_neutral
        * editable
    )
    if part_id == "body_inner":
        # On body_inner, white socks are below y=800 and chest diamond is above y=235;
        # avoid tinting any subtle specular skin highlight on thighs
        H_img = v.shape[0]
        yy = np.arange(H_img, dtype=np.float32)[:, None]
        allowed_white_y = np.maximum(
            1.0 - smoothstep(235.0, 250.0, yy),
            smoothstep(805.0, 825.0, yy),
        )
        white_w = white_w * allowed_white_y
    elif part_id == "arm_L":
        # Exclude bare shoulder (top-left x<70, y<115) and hand/fingers (x>195, y<200)
        H_img, W_img = v.shape
        yy = np.arange(H_img, dtype=np.float32)[:, None]
        xx = np.arange(W_img, dtype=np.float32)[None, :]
        shoulder_excl = (1.0 - smoothstep(55.0, 75.0, xx)) * (1.0 - smoothstep(70.0, 92.0, yy))
        hand_excl = smoothstep(190.0, 206.0, xx) * (1.0 - smoothstep(168.0, 188.0, yy))
        white_w = white_w * (1.0 - np.maximum(shoulder_excl, hand_excl))
    elif part_id == "arm_R":
        # Exclude bare hand/forearm/shoulder (top-right x>95, y<165)
        H_img, W_img = v.shape
        yy = np.arange(H_img, dtype=np.float32)[:, None]
        xx = np.arange(W_img, dtype=np.float32)[None, :]
        hand_excl = smoothstep(88.0, 108.0, xx) * (1.0 - smoothstep(155.0, 175.0, yy))
        white_w = white_w * (1.0 - hand_excl)

    return {
        "protect": protect_w,
        "navy": navy_w,
        "navy_hi": navy_hi_w,
        "purple": purple_w,
        "blue": blue_w,
        "white": white_w,
        "luma": luma,
    }


def transform_outfit_part(
    im: Image.Image,
    outfit_id: str,
    part_id: str,
) -> Image.Image:
    """Applies hand-tuned cel-shaded palette transformation with 0.00px alpha/seam change."""
    arr = np.asarray(im.convert("RGBA"), dtype=np.float32)
    rgb = arr[..., :3] / 255.0
    alpha = arr[..., 3]
    has_skin = part_id in PARTS_WITH_SKIN

    h, s, v = rgb_to_hsv(rgb)
    w = compute_material_weights(rgb, alpha, has_skin, part_id)

    out_rgb = rgb.copy()

    if outfit_id == "aurora_coder":
        # Deep Cosmic Midnight-Teal (navy -> 203 deg) + Aurora Ice-Cyan (purple -> 192 deg)
        # + Glacial Frost-White ruffles (cool azure-tinted shadows)
        # 1) Primary Navy -> Deep Cosmic Midnight-Teal
        h_navy = 203.0 + (h - 247.0) * 0.45
        s_navy = np.clip(s * 1.18 + 0.05, 0.0, 0.84)
        v_navy = np.clip(v * 0.96 + 0.01, 0.0, 1.0)
        rgb_navy = hsv_to_rgb(h_navy, s_navy, v_navy)

        # 2) Bright Navy Highlight -> Luminous Starlight Cerulean
        h_nhi = 199.0 + (h - 245.0) * 0.45
        s_nhi = np.clip(s * 1.10, 0.0, 0.78)
        v_nhi = np.clip(v * 1.03, 0.0, 1.0)
        rgb_nhi = hsv_to_rgb(h_nhi, s_nhi, v_nhi)

        # 3) Vibrant Purple Accent -> Iridescent Aurora Cyan-Aqua
        h_purp = 191.0 + (h - 268.0) * 0.55
        s_purp = np.clip(s * 1.08 + 0.03, 0.0, 0.80)
        v_purp = np.clip(v * 1.04, 0.0, 0.98)
        rgb_purp = hsv_to_rgb(h_purp, s_purp, v_purp)

        # 4) Blue Stripes / Crystal Accents -> Electric Ice-Cyan
        h_blue = 188.0 + (h - 218.0) * 0.45
        s_blue = np.clip(s * 1.06, 0.0, 0.82)
        v_blue = np.clip(v * 1.03, 0.0, 1.0)
        rgb_blue = hsv_to_rgb(h_blue, s_blue, v_blue)

        # 5) White Ruffles / Socks -> Crisp Glacial Frost-White (subtle ice shadow)
        shadow_amt = smoothstep(0.95, 0.68, v)
        tint_white = np.stack([
            rgb[..., 0] * (1.0 - 0.08 * shadow_amt),
            rgb[..., 1] * (1.0 + 0.02 * shadow_amt),
            np.clip(rgb[..., 2] * (1.0 + 0.05 * shadow_amt), 0.0, 1.0),
        ], axis=-1)

        out_rgb = blend_layers(out_rgb, [
            (rgb_navy, w["navy"]),
            (rgb_nhi, w["navy_hi"]),
            (rgb_purp, w["purple"]),
            (rgb_blue, w["blue"] * 0.72),  # keep 28% original dual-tone star prism
            (tint_white, w["white"]),
        ])

    elif outfit_id == "sakura_prism":
        # Royal Velvet Plum-Rose (navy -> 326 deg) + Silky Sakura Blossom Pink (purple -> 334 deg)
        # + Warm Pearl-Blossom Cream White ruffles
        # 1) Primary Navy -> Deep Velvet Plum-Berry (refined royal dark plum, high contrast!)
        h_navy = 326.0 + (h - 247.0) * 0.50
        s_navy = np.clip(s * 0.92 + 0.03, 0.0, 0.66)
        v_navy = np.clip(v * 1.04 + 0.02, 0.0, 0.92)
        rgb_navy = hsv_to_rgb(h_navy, s_navy, v_navy)

        # 2) Bright Navy Highlight -> Luminous Orchid-Rose
        h_nhi = 330.0 + (h - 245.0) * 0.50
        s_nhi = np.clip(s * 0.88, 0.0, 0.62)
        v_nhi = np.clip(v * 1.05, 0.0, 0.98)
        rgb_nhi = hsv_to_rgb(h_nhi, s_nhi, v_nhi)

        # 3) Vibrant Purple Accent -> Silky Sakura Blossom Rose-Pink
        h_purp = 334.0 + (h - 268.0) * 0.50
        s_purp = np.clip(s * 0.88 + 0.02, 0.0, 0.62)
        v_purp = np.clip(v * 1.10 + 0.03, 0.0, 0.99)
        rgb_purp = hsv_to_rgb(h_purp, s_purp, v_purp)

        # 4) Blue Stripes / Crystal Accents -> Warm Prism Lavender-Rose (keep 45% original cyan-prism!)
        h_blue = 308.0 + (h - 218.0) * 0.55
        s_blue = np.clip(s * 0.86, 0.0, 0.68)
        v_blue = np.clip(v * 1.04, 0.0, 1.0)
        rgb_blue = hsv_to_rgb(h_blue, s_blue, v_blue)

        # 5) White Ruffles / Socks -> Warm Pearl-Sakura Ivory (delicate blush-cream shadow)
        shadow_amt = smoothstep(0.96, 0.68, v)
        tint_white = np.stack([
            np.clip(rgb[..., 0] * (1.0 + 0.05 * shadow_amt), 0.0, 1.0),
            np.clip(rgb[..., 1] * (1.0 - 0.01 * shadow_amt), 0.0, 1.0),
            np.clip(rgb[..., 2] * (1.0 - 0.03 * shadow_amt), 0.0, 1.0),
        ], axis=-1)

        out_rgb = blend_layers(out_rgb, [
            (rgb_navy, w["navy"]),
            (rgb_nhi, w["navy_hi"]),
            (rgb_purp, w["purple"]),
            (rgb_blue, w["blue"] * 0.55),
            (tint_white, w["white"]),
        ])

    elif outfit_id == "midnight_lounge":
        # Cozy Low-Glare Twilight Velvet Plum-Indigo + Dreamy Moonlit Periwinkle-Blue + Soft Starlight Cream
        # Distinct at a glance from Starlight Idol while staying ultra-soothing for late-night companion mode!
        # 1) Primary Navy -> Plush Twilight Dusk-Slate (soft low-contrast indigo-charcoal with warm violet cast)
        h_navy = 264.0 + (h - 247.0) * 0.50
        s_navy = np.clip(s * 0.56, 0.0, 0.36)
        v_navy = np.clip(v * 0.86 + 0.09, 0.0, 0.84)
        rgb_navy = hsv_to_rgb(h_navy, s_navy, v_navy)

        # 2) Bright Navy Highlight -> Soft Moonlit Haze-Lilac
        h_nhi = 258.0 + (h - 245.0) * 0.45
        s_nhi = np.clip(s * 0.52, 0.0, 0.38)
        v_nhi = np.clip(v * 0.88 + 0.07, 0.0, 0.90)
        rgb_nhi = hsv_to_rgb(h_nhi, s_nhi, v_nhi)

        # 3) Vibrant Purple Accent -> Dreamy Pastel Moonlit Sky-Periwinkle (soft blue-lilac glow!)
        h_purp = 224.0 + (h - 268.0) * 0.40
        s_purp = np.clip(s * 0.62, 0.0, 0.44)
        v_purp = np.clip(v * 0.96 + 0.04, 0.0, 0.94)
        rgb_purp = hsv_to_rgb(h_purp, s_purp, v_purp)

        # 4) Blue Stripes -> Warm Champagne-Lavender Starlight Mist
        h_blue = 268.0 + (h - 218.0) * 0.40
        s_blue = np.clip(s * 0.50, 0.0, 0.42)
        v_blue = np.clip(v * 0.94 + 0.03, 0.0, 0.95)
        rgb_blue = hsv_to_rgb(h_blue, s_blue, v_blue)

        # 5) White Ruffles / Socks -> Cozy Low-Glare Warm Moonlit Lavender-Cream
        tint_white = np.stack([
            np.clip(rgb[..., 0] * 0.94, 0.0, 1.0),
            np.clip(rgb[..., 1] * 0.92, 0.0, 1.0),
            np.clip(rgb[..., 2] * 0.98, 0.0, 1.0),
        ], axis=-1)

        out_rgb = blend_layers(out_rgb, [
            (rgb_navy, w["navy"]),
            (rgb_nhi, w["navy_hi"]),
            (rgb_purp, w["purple"]),
            (rgb_blue, w["blue"] * 0.68),
            (tint_white, w["white"]),
        ])

    elif outfit_id == "celestial_gold":
        # Radiant Celestial Angelic Pearl-Ivory Silk + Royal Champagne-Gold + Lavender-Star Prism
        # Crisp luminous pearl-white silk (zero olive cast!) with champagne-rose fold shadows & golden accents!
        # 1) Primary Navy -> Radiant Pearl-Ivory Silk (warm pearl-cream highlights, soft champagne-lilac shadows!)
        v_rel = np.clip((v - 0.22) / 0.42, 0.0, 1.0)
        h_navy = np.where(v_rel < 0.42, 26.0, 36.0) + (h - 247.0) * 0.14
        s_navy = np.clip(0.15 - 0.09 * v_rel, 0.04, 0.17)
        v_navy = np.clip(0.76 + 0.22 * (v_rel ** 0.78), 0.74, 0.98)
        rgb_navy = hsv_to_rgb(h_navy, s_navy, v_navy)

        # 2) Bright Navy Highlight -> Radiant Angelic White-Gold Sheen
        h_nhi = 38.0 + (h - 245.0) * 0.12
        s_nhi = np.clip(0.10 - 0.05 * smoothstep(0.60, 0.92, v), 0.03, 0.13)
        v_nhi = np.clip(0.93 + 0.06 * smoothstep(0.58, 0.90, v), 0.92, 0.99)
        rgb_nhi = hsv_to_rgb(h_nhi, s_nhi, v_nhi)

        # 3) Vibrant Purple Accent -> Royal Satin Champagne-Gold (echoing her golden left eye!)
        h_purp = 40.0 + (h - 268.0) * 0.20
        s_purp = np.clip(s * 0.86 + 0.08, 0.30, 0.58)
        v_purp = np.clip(v * 1.14 + 0.08, 0.66, 0.99)
        rgb_purp = hsv_to_rgb(h_purp, s_purp, v_purp)

        # 4) Blue Stripes / Crystal Accents -> Luminous Lavender-Starlight Prism (keep 50% crystal brilliance)
        h_blue = 266.0 + (h - 218.0) * 0.45
        s_blue = np.clip(s * 0.72, 0.14, 0.52)
        v_blue = np.clip(v * 1.06 + 0.04, 0.68, 1.0)
        rgb_blue = hsv_to_rgb(h_blue, s_blue, v_blue)

        # 5) White Ruffles / Socks -> Pure Celestial Silk-White with Soft Warm Champagne-Pearl Shadows
        shadow_amt = smoothstep(0.95, 0.68, v)
        tint_white = np.stack([
            np.clip(rgb[..., 0] * (1.0 + 0.03 * shadow_amt), 0.0, 1.0),
            np.clip(rgb[..., 1] * (1.0 + 0.01 * shadow_amt), 0.0, 1.0),
            np.clip(rgb[..., 2] * (1.0 - 0.02 * shadow_amt), 0.0, 1.0),
        ], axis=-1)

        out_rgb = blend_layers(out_rgb, [
            (rgb_navy, w["navy"]),
            (rgb_nhi, w["navy_hi"]),
            (rgb_purp, w["purple"]),
            (rgb_blue, w["blue"] * 0.52),
            (tint_white, w["white"]),
        ])

    elif outfit_id == "eclipse_neon":
        # Sleek Obsidian-Indigo Cyber-Idol Nightwear + Neon Magenta & Electric Cyan (both heterochromia irises!)
        # 1) Primary Navy -> Deep Matte Obsidian-Indigo (ultra-crisp dark techwear with sharp indigo speculars!)
        h_navy = 244.0 + (h - 247.0) * 0.45
        s_navy = np.clip(s * 0.62, 0.0, 0.44)
        v_navy = np.clip(v * 0.52 + 0.04, 0.14, 0.46)
        rgb_navy = hsv_to_rgb(h_navy, s_navy, v_navy)

        # 2) Bright Navy Highlight -> Sharp Cyber Slate-Indigo Rim Specular
        h_nhi = 238.0 + (h - 245.0) * 0.40
        s_nhi = np.clip(s * 0.72, 0.15, 0.58)
        v_nhi = np.clip(v * 0.76 + 0.06, 0.34, 0.84)
        rgb_nhi = hsv_to_rgb(h_nhi, s_nhi, v_nhi)

        # 3) Vibrant Purple Accent -> Glowing Electric Neon Magenta-Fuchsia (echoing right iris!)
        h_purp = 322.0 + (h - 268.0) * 0.38
        s_purp = np.clip(s * 1.24 + 0.12, 0.45, 0.84)
        v_purp = np.clip(v * 1.08 + 0.06, 0.55, 0.99)
        rgb_purp = hsv_to_rgb(h_purp, s_purp, v_purp)

        # 4) Blue Stripes / Crystal Accents -> Luminous Cyber Electric-Cyan (echoing starlight neon!)
        h_blue = 188.0 + (h - 218.0) * 0.38
        s_blue = np.clip(s * 1.22 + 0.10, 0.40, 0.86)
        v_blue = np.clip(v * 1.08 + 0.05, 0.60, 1.0)
        rgb_blue = hsv_to_rgb(h_blue, s_blue, v_blue)

        # 5) White Ruffles / Socks -> Sleek Cyber-Slate Starlight Silver-Lavender (balanced against obsidian!)
        shadow_amt = smoothstep(0.96, 0.66, v)
        tint_white = np.stack([
            np.clip(rgb[..., 0] * (0.86 - 0.12 * shadow_amt), 0.0, 1.0),
            np.clip(rgb[..., 1] * (0.87 - 0.11 * shadow_amt), 0.0, 1.0),
            np.clip(rgb[..., 2] * (0.94 - 0.03 * shadow_amt), 0.0, 1.0),
        ], axis=-1)

        out_rgb = blend_layers(out_rgb, [
            (rgb_navy, w["navy"]),
            (rgb_nhi, w["navy_hi"]),
            (rgb_purp, w["purple"]),
            (rgb_blue, w["blue"] * 0.78),
            (tint_white, w["white"]),
        ])

    # Strictly preserve exact alpha channel (0.00px seam error!) and original transparent pixels
    out_arr = np.empty_like(arr, dtype=np.uint8)
    out_arr[..., :3] = np.clip(np.round(out_rgb * 255.0), 0, 255).astype(np.uint8)
    out_arr[..., 3] = np.clip(np.round(alpha), 0, 255).astype(np.uint8)
    return Image.fromarray(out_arr, mode="RGBA")


def blend_layers(base: np.ndarray, layers: list[Tuple[np.ndarray, np.ndarray]]) -> np.ndarray:
    """Energy-conserving convex blending across material layers (zero darkening on partial masks)."""
    total_w = np.zeros(base.shape[:2], dtype=np.float32)
    acc = np.zeros_like(base, dtype=np.float32)
    for col, weight in layers:
        w = np.clip(weight, 0.0, 1.0)
        acc += col * w[..., None]
        total_w += w
    blended = acc / np.maximum(total_w, 1e-6)[..., None]
    mix_w = np.clip(total_w, 0.0, 1.0)[..., None]
    return base * (1.0 - mix_w) + blended * mix_w


# ---------------------------------------------------------------------------
# High-Resolution 4x Supersampled Anime Accessory Drawing Primitives
# ---------------------------------------------------------------------------

def draw_gemini_star(
    draw: ImageDraw.ImageDraw,
    cx: float,
    cy: float,
    rx: float,
    ry: float,
    angle_deg: float = 0.0,
    inner_ratio: float = 0.30,
    outline_w: int = 8,
    bezel_w: int = 4,
    palette: str = "prism",
) -> None:
    """
    Draws ZipZipPipe's iconic 4-point faceted Gemini star crystal:
      - Crisp dark-indigo outer lineart
      - Champagne-gold metallic bezel frame
      - 4 faceted jewel quadrants (cyan-sky on left, luminous violet-pink on right)
      - Crisp white center glint
    """
    rad = math.radians(angle_deg)
    ca, sa = math.cos(rad), math.sin(rad)

    def rot(px: float, py: float) -> Tuple[float, float]:
        return (cx + px * ca - py * sa, cy + px * sa + py * ca)

    # 8-point star polygon: N, NE_in, E, SE_in, S, SW_in, W, NW_in
    def star_pts(scale: float, ir: float = inner_ratio) -> list[Tuple[float, float]]:
        pts = [
            (0.0, -ry * scale),
            (rx * ir * scale, -ry * ir * scale),
            (rx * scale, 0.0),
            (rx * ir * scale, ry * ir * scale),
            (0.0, ry * scale),
            (-rx * ir * scale, ry * ir * scale),
            (-rx * scale, 0.0),
            (-rx * ir * scale, -ry * ir * scale),
        ]
        return [rot(px, py) for px, py in pts]

    # 1. Outer dark indigo anime ink outline
    outer_scale = 1.0 + (outline_w / max(rx, ry, 1.0)) * 0.55
    draw.polygon(star_pts(outer_scale), fill=LINEART_COL)

    # 2. Champagne-gold metallic bezel (shaded left-bright / right-warm-shadow)
    bezel_scale = 1.0 + (bezel_w / max(rx, ry, 1.0)) * 0.25
    bpts = star_pts(bezel_scale)
    draw.polygon(bpts, fill=GOLD_MID + (255,))
    # Highlight top-left gold bezel facets
    draw.polygon([bpts[0], bpts[7], bpts[6], (cx, cy)], fill=GOLD_LIGHT + (255,))
    draw.polygon([bpts[2], bpts[3], bpts[4], (cx, cy)], fill=GOLD_DARK + (255,))

    # 3. Inner jewel crystal facets (8 triangular facets meeting at center)
    in_scale = max(0.55, 1.0 - (bezel_w * 1.45) / max(rx, ry, 1.0))
    ipts = star_pts(in_scale)
    if palette == "gold":
        facet_cols = [
            (255, 250, 232, 255), (255, 234, 178, 255),
            (242, 204, 134, 255), (218, 170, 108, 255),
            (245, 212, 148, 255), (255, 238, 190, 255),
            (255, 252, 240, 255), (248, 224, 168, 255),
        ]
    elif palette == "rose":
        facet_cols = [
            (255, 228, 248, 255), (244, 152, 222, 255),
            (218, 108, 212, 255), (168, 98, 235, 255),
            (132, 186, 255, 255), (178, 228, 255, 255),
            (238, 246, 255, 255), (255, 206, 242, 255),
        ]
    else:  # Classic Gemini iridescent cyan-violet prism
        facet_cols = [
            (236, 246, 255, 255),  # N -> NE: pale ice highlight
            (204, 136, 255, 255),  # NE -> E: lavender-violet
            (164, 98, 246, 255),   # E -> SE: rich amethyst
            (130, 124, 248, 255),  # SE -> S: periwinkle-violet
            (100, 178, 255, 255),  # S -> SW: sky azure
            (138, 218, 255, 255),  # SW -> W: luminous cyan
            (196, 240, 255, 255),  # W -> NW: bright ice-cyan
            (250, 236, 255, 255),  # NW -> N: pearl-lavender sheen
        ]

    for i in range(8):
        p0 = ipts[i]
        p1 = ipts[(i + 1) % 8]
        draw.polygon([(cx, cy), p0, p1], fill=facet_cols[i])

    # Crisp inner facet specular lines
    draw.line([ipts[0], ipts[4]], fill=(255, 255, 255, 195), width=max(1, outline_w // 4))
    draw.line([ipts[2], ipts[6]], fill=(255, 255, 255, 195), width=max(1, outline_w // 4))

    # Bright starlight core dot
    cr = max(2.0, min(rx, ry) * 0.14)
    draw.ellipse([cx - cr, cy - cr, cx + cr, cy + cr], fill=STAR_CORE + (235,))


def draw_sparkle_dot(draw: ImageDraw.ImageDraw, cx: float, cy: float, r: float, col: Tuple[int, int, int, int]) -> None:
    pts = [
        (cx, cy - r),
        (cx + r * 0.24, cy - r * 0.24),
        (cx + r, cy),
        (cx + r * 0.24, cy + r * 0.24),
        (cx, cy + r),
        (cx - r * 0.24, cy + r * 0.24),
        (cx - r, cy),
        (cx - r * 0.24, cy - r * 0.24),
    ]
    draw.polygon(pts, fill=col)


def build_acc_glasses() -> Tuple[Image.Image, Dict[str, object]]:
    """
    Starlight Holo Glasses (星光全息眼镜):
    Aligned exactly to eyeRCenter=(546.77, 292.63) & eyeLCenter=(613.37, 264.89),
    angle = -22.61 deg. Bounds in canvas: x=496, y=214, w=168, h=130, pivot=[580.07, 278.76].
    """
    bx, by, bw, bh = 496, 214, 168, 130
    S = 4
    W, H = bw * S, bh * S
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # Work in unrotated local glasses frame centered on (0,0), then map via eye-line angle
    mx, my = 580.07, 278.76
    ex_r, ey_r = 546.77, 292.63
    ex_l, ey_l = 613.37, 264.89
    angle = math.atan2(ey_l - ey_r, ex_l - ex_r)  # -22.61 deg
    ca, sa = math.cos(angle), math.sin(angle)
    half_d = math.hypot(ex_l - ex_r, ey_l - ey_r) * 0.5  # 36.075 px

    def to_px(u: float, v: float) -> Tuple[float, float]:
        # u along eye line (+right), v downward perpendicular to eye line
        gx = mx + u * ca - v * sa
        gy = my + u * sa + v * ca
        return ((gx - bx) * S, (gy - by) * S)

    def lens_contour(sign: float, rx: float, ry: float, n: int = 64) -> list[Tuple[float, float]]:
        # Stylish slightly cat-eye anime half-rim lens shape centered on each eye
        uc = sign * half_d
        pts = []
        for i in range(n):
            th = (2.0 * math.pi * i) / n
            ct, st = math.cos(th), math.sin(th)
            # Subtle sleek tech-anime squircle + slight outer top wing lift
            lx = rx * np.sign(ct) * (abs(ct) ** 0.88)
            ly = ry * np.sign(st) * (abs(st) ** 0.90)
            # Lift upper outer corner slightly for flattering anime silhouette
            outer = max(0.0, sign * ct)
            top = max(0.0, -st)
            ly -= outer * top * 2.2
            pts.append(to_px(uc + lx, ly + 0.5))
        return pts

    # 1. Soft translucent holographic tinted lenses (crystal clear so heterochromia eyes shine!)
    lens_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ld = ImageDraw.Draw(lens_layer)
    for sign, tint in [(-1.0, (226, 178, 255, 36)), (1.0, (148, 224, 255, 36))]:
        poly = lens_contour(sign, 25.0, 17.5)
        ld.polygon(poly, fill=tint)
        # Diagonal glass specular sheen stripes (masked inside lens)
        uc = sign * half_d
        sheen1 = [
            to_px(uc - 13, -15),
            to_px(uc - 6, -15),
            to_px(uc - 16, 13),
            to_px(uc - 21, 13),
        ]
        sheen2 = [
            to_px(uc - 2, -15),
            to_px(uc + 1.5, -15),
            to_px(uc - 9, 13),
            to_px(uc - 12, 13),
        ]
        # Clip sheen cleanly to lens polygon using a temporary mask
        lmask = Image.new("L", (W, H), 0)
        ImageDraw.Draw(lmask).polygon(poly, fill=255)
        sh_im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        sh_d = ImageDraw.Draw(sh_im)
        sh_d.polygon(sheen1, fill=(255, 255, 255, 86))
        sh_d.polygon(sheen2, fill=(255, 255, 255, 58))
        sh_im.putalpha(Image.fromarray(np.minimum(np.asarray(sh_im)[..., 3], np.asarray(lmask))))
        lens_layer.alpha_composite(sh_im)

    img.alpha_composite(lens_layer)

    # 2. Delicate glowing iridescent lower holo-rim (half-rim lower edge glow)
    for sign, rim_col in [(-1.0, (226, 156, 255, 200)), (1.0, (124, 222, 255, 200))]:
        poly = lens_contour(sign, 25.2, 17.8, n=72)
        lower_arc = poly[3:34]
        draw.line(lower_arc, fill=(46, 36, 82, 140), width=9, joint="curve")
        draw.line(lower_arc, fill=rim_col, width=5, joint="curve")

    # 3. Crisp upper half-rim frame (dark indigo ink + champagne gold metallic + inner lavender)
    for sign in (-1.0, 1.0):
        poly = lens_contour(sign, 25.6, 18.0, n=72)
        # Upper half arc wraps from index 34..71..3
        upper_arc = poly[33:] + poly[:5]
        # Outer dark indigo lineart
        draw.line(upper_arc, fill=LINEART_COL, width=15, joint="curve")
        # Gold metallic core rim
        draw.line(upper_arc, fill=GOLD_MID + (255,), width=9, joint="curve")
        # Bright gold-white top specular ridge
        upper_hi = lens_contour(sign, 25.8, 18.5, n=72)[38:68]
        draw.line(upper_hi, fill=GOLD_LIGHT + (235,), width=4, joint="curve")

    # 4. Graceful arched champagne-gold nose bridge between lenses
    bridge_pts = [
        to_px(-11.5, -3.0),
        to_px(-5.5, -6.2),
        to_px(0.0, -7.2),
        to_px(5.5, -6.2),
        to_px(11.5, -3.0),
    ]
    draw.line(bridge_pts, fill=LINEART_COL, width=14, joint="curve")
    draw.line(bridge_pts, fill=GOLD_MID + (255,), width=8, joint="curve")
    draw.line(bridge_pts[1:4], fill=GOLD_LIGHT + (240,), width=3, joint="curve")

    # Tiny temple arms tucking cleanly toward hair sides
    for sign in (-1.0, 1.0):
        t_pts = [
            to_px(sign * (half_d + 24.5), -3.8),
            to_px(sign * (half_d + 34.0), -5.0),
            to_px(sign * (half_d + 40.0), -3.5),
        ]
        draw.line(t_pts, fill=LINEART_COL, width=13, joint="curve")
        draw.line(t_pts, fill=GOLD_MID + (255,), width=7, joint="curve")
        # Tiny 4-point Gemini star accent at outer temple hinge!
        sx, sy = to_px(sign * (half_d + 26.5), -4.5)
        draw_gemini_star(draw, sx, sy, rx=22, ry=24, angle_deg=math.degrees(angle), outline_w=5, bezel_w=2)

    out = img.resize((bw, bh), Image.Resampling.LANCZOS)
    meta = {
        "id": "acc_glasses",
        "name": "Starlight Holo Glasses",
        "nameZh": "星光全息眼镜",
        "group": "accessory",
        "zIndex": 35.5,
        "pivot": [580.07, 278.76],
        "meshCols": 8,
        "meshRows": 4,
        "src": "./characters/ai-gemini/outfits/accessories/acc_glasses.png",
        "bounds": {"x": bx, "y": by, "w": bw, "h": bh},
        "visible": False,
        "opacity": 1,
        "attach": "head",
        "physicsScale": 0.25,
    }
    return out, meta


def build_acc_tiara() -> Tuple[Image.Image, Dict[str, object]]:
    """
    Gemini Star Tiara (双子星芒小皇冠):
    Dainty champagne-gold & iridescent 4-point crystal princess tiara nestled snugly
    onto her lavender hair crown between her two cat ears, angled at -22.6 deg!
    """
    bx, by, bw, bh = 448, 68, 168, 130
    S = 4
    W, H = bw * S, bh * S
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # Crown seat nestled directly onto her bangs/crown curve between both cat ears: (530, 146)
    cx, cy = 530.0, 146.0
    angle = math.radians(-22.6)
    ca, sa = math.cos(angle), math.sin(angle)

    def to_px(u: float, v: float) -> Tuple[float, float]:
        gx = cx + u * ca - v * sa
        gy = cy + u * sa + v * ca
        return ((gx - bx) * S, (gy - by) * S)

    # 1. Curved golden diadem base arch hugging the top of her skull
    arch_u = np.linspace(-45.0, 45.0, 45)
    arch_v = (arch_u / 45.0) ** 2 * 13.0 + 3.0
    base_pts = [to_px(float(u), float(v)) for u, v in zip(arch_u, arch_v)]
    # Dark indigo outline + gold band + bright specular inner rim
    draw.line(base_pts, fill=LINEART_COL, width=20, joint="curve")
    draw.line(base_pts, fill=GOLD_DARK + (255,), width=14, joint="curve")
    draw.line(base_pts, fill=GOLD_MID + (255,), width=10, joint="curve")
    hi_pts = [to_px(float(u), float(v - 1.1)) for u, v in zip(arch_u[4:-4], arch_v[4:-4])]
    draw.line(hi_pts, fill=GOLD_LIGHT + (235,), width=4, joint="curve")

    # 2. Delicate symmetric gold filigree spires & scrolls rising from the band
    for sign in (-1.0, 1.0):
        # Inner tall graceful arch meeting center star
        inner_scroll = [
            to_px(sign * 3.0, -32.0),
            to_px(sign * 10.0, -24.0),
            to_px(sign * 16.5, -13.0),
            to_px(sign * 19.0, 1.0),
        ]
        draw.line(inner_scroll, fill=LINEART_COL, width=15, joint="curve")
        draw.line(inner_scroll, fill=GOLD_MID + (255,), width=9, joint="curve")
        draw.line(inner_scroll[:3], fill=GOLD_LIGHT + (230,), width=3, joint="curve")

        # Mid crown wing curl supporting side mini-stars
        mid_scroll = [
            to_px(sign * 17.0, -2.0),
            to_px(sign * 22.0, -18.0),
            to_px(sign * 27.5, -24.0),
            to_px(sign * 33.0, -14.0),
            to_px(sign * 35.0, 5.0),
        ]
        draw.line(mid_scroll, fill=LINEART_COL, width=14, joint="curve")
        draw.line(mid_scroll, fill=GOLD_MID + (255,), width=8, joint="curve")
        draw.line(mid_scroll[1:4], fill=GOLD_LIGHT + (225,), width=3, joint="curve")

        # Outer delicate tip scroll
        outer_scroll = [
            to_px(sign * 34.0, 5.0),
            to_px(sign * 41.0, -8.5),
            to_px(sign * 45.5, 9.5),
        ]
        draw.line(outer_scroll, fill=LINEART_COL, width=12, joint="curve")
        draw.line(outer_scroll, fill=GOLD_MID + (255,), width=6, joint="curve")

        # Tiny pearl-gem studs nestled in the filigree
        px, py = to_px(sign * 14.5, -3.5)
        draw.ellipse([px - 10, py - 10, px + 10, py + 10], fill=LINEART_COL)
        draw.ellipse([px - 7, py - 7, px + 7, py + 7], fill=(242, 232, 255, 255))
        draw.ellipse([px - 4, py - 4, px + 1, py + 1], fill=(255, 255, 255, 255))

        # Side twin mini 4-point Gemini stars (cyan on left, rose-violet on right -> heterochromia nod!)
        sx, sy = to_px(sign * 27.5, -26.5)
        draw_gemini_star(
            draw, sx, sy, rx=30, ry=38,
            angle_deg=-22.6 + sign * 12.0,
            inner_ratio=0.30, outline_w=6, bezel_w=3,
            palette="rose" if sign < 0 else "prism",
        )

    # 3. Centerpiece hero 4-point Gemini crystal star perched majestically at the tiara apex
    hx, hy = to_px(0.0, -25.0)
    # Tiny golden halo behind center star
    draw.ellipse([hx - 36, hy - 36, hx + 36, hy + 36], outline=LINEART_COL, width=11)
    draw.ellipse([hx - 36, hy - 36, hx + 36, hy + 36], outline=GOLD_MID + (255,), width=6)
    draw_gemini_star(
        draw, hx, hy, rx=54, ry=72,
        angle_deg=-22.6, inner_ratio=0.31, outline_w=8, bezel_w=4, palette="prism",
    )
    # Center bottom teardrop gem on diadem band
    gx, gy = to_px(0.0, 2.0)
    draw_gemini_star(draw, gx, gy, rx=18, ry=24, angle_deg=-22.6, outline_w=5, bezel_w=2, palette="gold")

    out = img.resize((bw, bh), Image.Resampling.LANCZOS)
    meta = {
        "id": "acc_tiara",
        "name": "Gemini Star Tiara",
        "nameZh": "双子星芒小皇冠",
        "group": "accessory",
        "zIndex": 37.5,
        "pivot": [cx, cy],
        "meshCols": 8,
        "meshRows": 6,
        "src": "./characters/ai-gemini/outfits/accessories/acc_tiara.png",
        "bounds": {"x": bx, "y": by, "w": bw, "h": bh},
        "visible": False,
        "opacity": 1,
        "attach": "head",
        "physicsScale": 0.4,
    }
    return out, meta


def build_acc_halo() -> Tuple[Image.Image, Dict[str, object]]:
    """
    Twin-Star Orbital Halo (双子星轨光环):
    Ethereal glowing iridescent double orbital ring with twin orbiting 4-point Gemini stars
    floating gracefully behind & above her head (zIndex = -1, attach = head_float).
    """
    bx, by, bw, bh = 370, 2, 294, 166
    S = 4
    W, H = bw * S, bh * S
    cx_g, cy_g = 513.0, 80.0
    angle = math.radians(-21.0)
    ca, sa = math.cos(angle), math.sin(angle)

    def to_px(u: float, v: float) -> Tuple[float, float]:
        gx = cx_g + u * ca - v * sa
        gy = cy_g + u * sa + v * ca
        return ((gx - bx) * S, (gy - by) * S)

    def ellipse_pts(rx: float, ry: float, tilt_deg: float = 0.0, n: int = 128) -> list[Tuple[float, float]]:
        tr = math.radians(tilt_deg)
        ct, st = math.cos(tr), math.sin(tr)
        pts = []
        for i in range(n + 1):
            th = (2.0 * math.pi * i) / n
            ux = rx * math.cos(th)
            vy = ry * math.sin(th)
            pts.append(to_px(ux * ct - vy * st, ux * st + vy * ct))
        return pts

    # 1. Soft dreamy ambient glow pass (clean alpha bloom, no dark fringe!)
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    ring1 = ellipse_pts(112.0, 32.0, tilt_deg=0.0)
    ring2 = ellipse_pts(96.0, 24.0, tilt_deg=11.0)
    # Gradient-tinted glow segments around ring1 (cyan -> lavender -> rose -> gold)
    seg_n = len(ring1) - 1
    for i in range(seg_n):
        t = i / seg_n
        c_r = int(145 + 100 * (0.5 + 0.5 * math.sin(t * 2 * math.pi + 1.2)))
        c_g = int(175 + 65 * (0.5 + 0.5 * math.sin(t * 2 * math.pi + 3.1)))
        c_b = int(245 + 10 * (0.5 + 0.5 * math.cos(t * 2 * math.pi)))
        gd.line([ring1[i], ring1[i + 1]], fill=(c_r, c_g, c_b, 145), width=36)
    gd.line(ring2, fill=(255, 224, 175, 95), width=20)
    glow = glow.filter(ImageFilter.GaussianBlur(radius=18))

    # 2. Crisp core celestial rings (iridescent main halo + fine champagne-gold inner orbit)
    sharp = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sharp)

    # Outer thin celestial orbit ring with crisp anime contour
    sd.line(ring1, fill=(52, 42, 96, 170), width=18, joint="curve")
    for i in range(seg_n):
        t = i / seg_n
        c_r = int(162 + 88 * (0.5 + 0.5 * math.sin(t * 2 * math.pi + 1.0)))
        c_g = int(188 + 60 * (0.5 + 0.5 * math.sin(t * 2 * math.pi + 3.0)))
        c_b = 255
        sd.line([ring1[i], ring1[i + 1]], fill=(c_r, c_g, c_b, 245), width=11)
    # Bright luminous white-ice inner filament
    sd.line(ring1, fill=(255, 252, 255, 235), width=4, joint="curve")

    # Crossing champagne-gold starlight filament ring
    sd.line(ring2, fill=(52, 42, 96, 130), width=10, joint="curve")
    sd.line(ring2, fill=GOLD_MID + (235,), width=5, joint="curve")
    sd.line(ring2, fill=GOLD_LIGHT + (225,), width=2, joint="curve")

    # 3. Twin orbiting 4-point Gemini stars (left prism-cyan, right rose-gold) + top crest star
    s1x, s1y = to_px(-108.0, 7.0)
    draw_gemini_star(sd, s1x, s1y, rx=48, ry=64, angle_deg=-21.0 - 8.0, outline_w=6, bezel_w=3, palette="prism")

    s2x, s2y = to_px(108.0, -7.0)
    draw_gemini_star(sd, s2x, s2y, rx=44, ry=58, angle_deg=-21.0 + 10.0, outline_w=6, bezel_w=3, palette="rose")

    s3x, s3y = to_px(0.0, -32.0)
    draw_gemini_star(sd, s3x, s3y, rx=30, ry=40, angle_deg=-21.0, outline_w=5, bezel_w=2, palette="gold")

    # Delicate floating stardust sparkles along the orbit
    motes = [
        (-66, -24, 15, (215, 245, 255, 240)),
        (62, -26, 17, (255, 224, 246, 240)),
        (-42, 27, 13, (255, 242, 200, 225)),
        (48, 25, 14, (190, 235, 255, 230)),
        (-86, -15, 10, (255, 255, 255, 235)),
        (88, 13, 11, (255, 255, 255, 235)),
    ]
    for u, v, r, col in motes:
        mx, my = to_px(u, v)
        draw_sparkle_dot(sd, mx, my, r, col)

    comp = Image.alpha_composite(glow, sharp)
    out = comp.resize((bw, bh), Image.Resampling.LANCZOS)
    meta = {
        "id": "acc_halo",
        "name": "Twin-Star Orbital Halo",
        "nameZh": "双子星轨光环",
        "group": "accessory",
        "zIndex": -1,
        "pivot": [cx_g, cy_g],
        "meshCols": 8,
        "meshRows": 6,
        "src": "./characters/ai-gemini/outfits/accessories/acc_halo.png",
        "bounds": {"x": bx, "y": by, "w": bw, "h": bh},
        "visible": False,
        "opacity": 1,
        "attach": "head_float",
        "physicsScale": 0.65,
    }
    return out, meta


def build_acc_wand() -> Tuple[Image.Image, Dict[str, object]]:
    """
    Starlight Magic Wand (双子星辰魔法杖) — Wave 2 Grip Polish:
    Anchored inside her curled left fingers ([872, 494], zIndex=6.8 behind arm_L fingers!)
    and angled at -9 deg so the lower wand shaft extends ~52px cleanly BELOW her curled
    fingers into open space (x=876..892, completely clear of her hanging sleeve at x<=855!),
    finishing in a delicate golden 4-point star pommel!
    """
    bx, by, bw, bh = 758, 250, 232, 386
    S = 4
    W, H = bw * S, bh * S
    grip_x, grip_y = 872.0, 494.0
    # -9 deg sends top star crown gently up-left above her thumb (~[849, 344])
    # and lower shaft + golden star pommel cleanly down-right below her curled fingers (~[888, 594])!
    wand_ang = math.radians(-9.0)
    ca, sa = math.cos(wand_ang), math.sin(wand_ang)

    def to_px(u: float, v: float) -> Tuple[float, float]:
        # u = perpendicular right of shaft, v = along shaft (+v downward toward pommel, -v upward toward star crown)
        gx = grip_x + u * ca - v * sa
        gy = grip_y + u * sa + v * ca
        return ((gx - bx) * S, (gy - by) * S)

    # 1. Subtle magical starlight aura behind the scepter crown
    aura = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ad = ImageDraw.Draw(aura)
    hx, hy = to_px(0.0, -150.0)
    ad.ellipse([hx - 170, hy - 170, hx + 170, hy + 170], fill=(155, 195, 255, 85))
    ad.ellipse([hx - 110, hy - 110, hx + 110, hy + 110], fill=(224, 158, 255, 110))
    # Subtle soft gold glow behind lower star pommel
    px_g, py_g = to_px(0.0, 96.0)
    ad.ellipse([px_g - 56, py_g - 56, px_g + 56, py_g + 56], fill=(255, 224, 168, 72))
    aura = aura.filter(ImageFilter.GaussianBlur(radius=30))

    # 2. Sharp anime-lineart wand drawing
    sharp = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sharp)

    # Ribbon streamer fluttering gently from the scepter neck (v = -98)
    for sign, col_fill in [
        (-1.0, (124, 98, 212, 235)),
        (1.0, (74, 150, 238, 235)),
    ]:
        rib_poly = [
            to_px(sign * 4, -100),
            to_px(sign * 26, -88),
            to_px(sign * 42, -64),
            to_px(sign * 34, -46),
            to_px(sign * 24, -68),
            to_px(sign * 8, -84),
        ]
        sd.polygon(rib_poly, fill=col_fill)
        sd.line(rib_poly + [rib_poly[0]], fill=LINEART_COL, width=9, joint="curve")
        sd.line([rib_poly[1], rib_poly[2]], fill=GOLD_LIGHT + (225,), width=4)

    # Extended sleek tapered celestial shaft (v = -106 down to +84, emerging ~52px below curled fingers!)
    shaft_out = [
        to_px(-7.2, -108),
        to_px(7.2, -108),
        to_px(5.4, 86),
        to_px(-5.4, 86),
    ]
    shaft_poly = [
        to_px(-5.0, -106),
        to_px(5.0, -106),
        to_px(3.5, 84),
        to_px(-3.5, 84),
    ]
    sd.polygon(shaft_out, fill=LINEART_COL)
    sd.polygon(shaft_poly, fill=(52, 46, 108, 255))
    # Left metallic lilac specular highlight strip along full shaft
    shaft_hi = [
        to_px(-3.5, -104),
        to_px(-0.6, -104),
        to_px(-0.6, 82),
        to_px(-2.3, 82),
    ]
    sd.polygon(shaft_hi, fill=(142, 130, 216, 245))
    # Diagonal gold spiral wrap bands along upper & lower shaft
    for v_pos in (-82, -56, -30, 28, 50, 70):
        p0 = to_px(-4.8, v_pos - 4)
        p1 = to_px(4.8, v_pos + 4)
        sd.line([p0, p1], fill=GOLD_MID + (255,), width=7)
        sd.line([p0, to_px(0.0, v_pos)], fill=GOLD_LIGHT + (240,), width=3)

    # Ornate gold collar rings at scepter neck, hand grip bounds, and lower pommel neck
    for v_ring, rw in [(-106, 10.5), (-96, 8.5), (-18, 7.2), (20, 7.0), (79, 8.2)]:
        p0, p1 = to_px(-rw, v_ring), to_px(rw, v_ring)
        sd.line([p0, p1], fill=LINEART_COL, width=22)
        sd.line([p0, p1], fill=GOLD_MID + (255,), width=14)
        sd.line([to_px(-rw * 0.7, v_ring - 1.0), to_px(rw * 0.3, v_ring - 1.0)], fill=GOLD_LIGHT + (245,), width=5)

    # Delicate champagne-gold 4-point star pommel emerging cleanly below her hand (v = +96)!
    # Tiny gold pommel ring + faceted golden 4-point star + cyan crystal drop!
    ring_cx, ring_cy = to_px(0.0, 86.0)
    sd.ellipse([ring_cx - 14, ring_cy - 14, ring_cx + 14, ring_cy + 14], outline=LINEART_COL, width=8)
    sd.ellipse([ring_cx - 14, ring_cy - 14, ring_cx + 14, ring_cy + 14], outline=GOLD_MID + (255,), width=4)
    fx, fy = to_px(0.0, 100.0)
    draw_gemini_star(sd, fx, fy, rx=48, ry=64, angle_deg=-9.0, inner_ratio=0.31, outline_w=7, bezel_w=3, palette="gold")
    # Tiny dangling prism crystal bead below the golden star pommel
    dx_b, dy_b = to_px(0.0, 118.0)
    draw_sparkle_dot(sd, dx_b, dy_b, 14, (176, 232, 255, 240))

    # Scepter Crown: Sculpted Champagne-Gold Crescent Moon cradling the Hero Gemini 4-Point Crystal Star!
    cres_outer = []
    cres_inner = []
    for i in range(45):
        th = math.radians(52.0 + (268.0 * i) / 44.0)
        cres_outer.append(to_px(36.0 * math.cos(th), -150.0 + 36.0 * math.sin(th)))
    for i in range(44, -1, -1):
        th = math.radians(52.0 + (268.0 * i) / 44.0)
        cres_inner.append(to_px(25.5 * math.cos(th) + 5.0, -150.0 + 25.5 * math.sin(th) - 2.0))
    cres_poly = cres_outer + cres_inner
    sd.polygon(cres_poly, fill=GOLD_MID + (255,))
    sd.line(cres_poly + [cres_poly[0]], fill=LINEART_COL, width=10, joint="curve")
    sd.line(cres_outer[10:34], fill=GOLD_LIGHT + (240,), width=5, joint="curve")

    # Delicate angled celestial orbit halo around the wand head
    orb = []
    for i in range(65):
        th = (2.0 * math.pi * i) / 64.0
        ox = 50.0 * math.cos(th)
        oy = 15.0 * math.sin(th)
        tr = math.radians(-26.0)
        orb.append(to_px(ox * math.cos(tr) - oy * math.sin(tr), -150.0 + ox * math.sin(tr) + oy * math.cos(tr)))
    sd.line(orb, fill=(140, 224, 255, 200), width=7, joint="curve")
    sd.line(orb, fill=(255, 252, 255, 225), width=3, joint="curve")

    # Hero 4-point Gemini Crystal Star in the heart of the scepter crown!
    draw_gemini_star(sd, hx, hy, rx=104, ry=132, angle_deg=-9.0, inner_ratio=0.30, outline_w=9, bezel_w=4, palette="prism")

    # Orbiting mini star + stardust sparkles around scepter crown
    msx, msy = to_px(38.0, -174.0)
    draw_gemini_star(sd, msx, msy, rx=30, ry=38, angle_deg=-9.0 + 14.0, outline_w=5, bezel_w=2, palette="rose")
    for u, v, r, col in [
        (-44, -178, 18, (205, 244, 255, 245)),
        (48, -132, 16, (255, 222, 248, 245)),
        (-46, -122, 13, (255, 244, 204, 235)),
        (16, -194, 14, (255, 255, 255, 240)),
    ]:
        sx, sy = to_px(u, v)
        draw_sparkle_dot(sd, sx, sy, r, col)

    comp = Image.alpha_composite(aura, sharp)
    out = comp.resize((bw, bh), Image.Resampling.LANCZOS)
    meta = {
        "id": "acc_wand",
        "name": "Starlight Magic Wand",
        "nameZh": "双子星辰魔法杖",
        "group": "accessory",
        "zIndex": 6.8,
        "pivot": [grip_x, grip_y],
        "meshCols": 6,
        "meshRows": 10,
        "src": "./characters/ai-gemini/outfits/accessories/acc_wand.png",
        "bounds": {"x": bx, "y": by, "w": bw, "h": bh},
        "visible": False,
        "opacity": 1,
        "attach": "hand_L",
        "physicsScale": 0.5,
    }
    return out, meta


def build_acc_headphones() -> Tuple[Image.Image, Dict[str, object]]:
    """
    Starlight Studio Headphones (星轨监听耳机):
    Sleek pearl-ivory, starlight-indigo & champagne-gold anime studio headphones worn
    stylishly around her collarbones with both glossy star-LED earcups 100% unobstructed,
    resting cleanly below her chin/hand and flanking her central chest Gemini stars!
    """
    bx, by, bw, bh = 490, 352, 194, 118
    S = 4
    W, H = bw * S, bh * S
    cx_n, cy_n = 584.0, 408.0

    def to_px(gx: float, gy: float) -> Tuple[float, float]:
        return ((gx - bx) * S, (gy - by) * S)

    # Earcup centers placed cleanly on her collarbones (clear of right hand y<=390 AND central chest stars!)
    cup_l_g = (526.0, 422.0)  # Viewer's left earcup (magenta-rose LED)
    cup_r_g = (644.0, 402.0)  # Viewer's right earcup (cyan-sky LED)

    # 1. Soft LED earcup glow layer
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    lcx, lcy = to_px(*cup_l_g)
    rcx, rcy = to_px(*cup_r_g)
    gd.ellipse([lcx - 102, lcy - 102, lcx + 102, lcy + 102], fill=(246, 126, 224, 108))
    gd.ellipse([rcx - 102, rcy - 102, rcx + 102, rcy + 102], fill=(104, 218, 255, 108))
    glow = glow.filter(ImageFilter.GaussianBlur(radius=24))

    sharp = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sharp)

    # 2. Curved studio headband dipping around the sides of her mandarin collar
    # (Drawn cleanly as two sleek metallic arches curving up to her collar sides so the center stays airy!)
    left_arm = [
        to_px(530.0, 412.0),
        to_px(536.0, 392.0),
        to_px(554.0, 375.0),
        to_px(576.0, 367.0),
    ]
    right_arm = [
        to_px(640.0, 392.0),
        to_px(635.0, 375.0),
        to_px(620.0, 365.0),
        to_px(604.0, 363.0),
    ]
    for arm_pts in (left_arm, right_arm):
        sd.line(arm_pts, fill=LINEART_COL, width=38, joint="curve")
        sd.line(arm_pts, fill=(46, 44, 96, 255), width=26, joint="curve")
        sd.line(arm_pts, fill=(244, 240, 252, 255), width=14, joint="curve")
        sd.line(arm_pts, fill=GOLD_MID + (255,), width=5, joint="curve")

    # Gold hinged slider yokes connecting headband arms to each earcup
    for (x0, y0), (x1, y1) in [
        ((534.0, 397.0), (528.0, 415.0)),
        ((636.0, 379.0), (642.0, 395.0)),
    ]:
        p0, p1 = to_px(x0, y0), to_px(x1, y1)
        sd.line([p0, p1], fill=LINEART_COL, width=32)
        sd.line([p0, p1], fill=GOLD_MID + (255,), width=18)
        sd.line([p0, p1], fill=GOLD_LIGHT + (245,), width=6)

    # Helper to draw one bold, unmistakable anime studio earcup
    def draw_earcup(
        gx: float,
        gy: float,
        tilt_deg: float,
        led_col: Tuple[int, int, int, int],
        star_palette: str,
        flip_cushion: float,
    ) -> None:
        rad = math.radians(tilt_deg)
        ca, sa = math.cos(rad), math.sin(rad)

        def ep(u: float, v: float) -> Tuple[float, float]:
            return to_px(gx + u * ca - v * sa, gy + u * sa + v * ca)

        def ell(cu: float, cv: float, ru: float, rv: float, n: int = 56) -> list[Tuple[float, float]]:
            return [
                ep(cu + ru * math.cos(2 * math.pi * i / n), cv + rv * math.sin(2 * math.pi * i / n))
                for i in range(n)
            ]

        # Plush dark-indigo leatherette ear pad (facing inward toward collarbone)
        cush_out = ell(flip_cushion * 7.5, 2.5, 21.0, 26.5)
        cush_in = ell(flip_cushion * 7.0, 2.5, 18.2, 23.6)
        sd.polygon(cush_out, fill=LINEART_COL)
        sd.polygon(cush_in, fill=(40, 35, 76, 255))
        sd.polygon(ell(flip_cushion * 8.0, -3.0, 11.5, 14.0), fill=(72, 64, 126, 215))

        # Sculpted pearl-white studio outer shell
        shell_out = ell(-flip_cushion * 3.0, 0.0, 22.0, 27.5)
        shell_mid = ell(-flip_cushion * 3.0, 0.0, 19.2, 24.6)
        shell_hi = ell(-flip_cushion * 5.2, -4.5, 12.0, 16.0)
        sd.polygon(shell_out, fill=LINEART_COL)
        sd.polygon(shell_mid, fill=(246, 243, 254, 255))
        sd.polygon(ell(-flip_cushion * 1.5, 5.5, 15.5, 15.5), fill=(198, 192, 228, 230))
        sd.polygon(shell_hi, fill=(255, 254, 255, 255))

        # Champagne-gold metallic outer bezel ring
        bezel = ell(-flip_cushion * 3.5, 0.0, 16.2, 21.0, n=60)
        bezel.append(bezel[0])
        sd.line(bezel, fill=LINEART_COL, width=11, joint="curve")
        sd.line(bezel, fill=GOLD_MID + (255,), width=7, joint="curve")
        sd.line(bezel[:24], fill=GOLD_LIGHT + (245,), width=3, joint="curve")

        # Deep cosmic indigo inner acoustic plate
        sd.polygon(ell(-flip_cushion * 3.8, 0.0, 13.8, 18.4), fill=(34, 32, 78, 255))

        # Glowing iridescent LED ring
        led_ring = ell(-flip_cushion * 3.8, 0.0, 11.4, 15.6, n=56)
        led_ring.append(led_ring[0])
        sd.line(led_ring, fill=led_col, width=8, joint="curve")
        sd.line(led_ring, fill=(255, 252, 255, 230), width=3, joint="curve")

        # Iconic 4-point Gemini star emblem centered in the earcup!
        scx, scy = ep(-flip_cushion * 4.0, 0.0)
        draw_gemini_star(
            sd, scx, scy, rx=30, ry=40,
            angle_deg=tilt_deg, inner_ratio=0.30, outline_w=5, bezel_w=2, palette=star_palette,
        )

    # Viewer's left cup (magenta-rose LED echoing right eye) & right cup (cyan-sky LED echoing starlight!)
    draw_earcup(*cup_l_g, tilt_deg=26.0, led_col=(248, 132, 224, 250), star_palette="rose", flip_cushion=1.0)
    draw_earcup(*cup_r_g, tilt_deg=-24.0, led_col=(114, 226, 255, 250), star_palette="prism", flip_cushion=-1.0)

    comp = Image.alpha_composite(glow, sharp)
    out = comp.resize((bw, bh), Image.Resampling.LANCZOS)
    meta = {
        "id": "acc_headphones",
        "name": "Starlight Studio Headphones",
        "nameZh": "星轨监听耳机",
        "group": "accessory",
        "zIndex": 35.2,
        "pivot": [cx_n, cy_n],
        "meshCols": 8,
        "meshRows": 6,
        "src": "./characters/ai-gemini/outfits/accessories/acc_headphones.png",
        "bounds": {"x": bx, "y": by, "w": bw, "h": bh},
        "visible": False,
        "opacity": 1,
        "physicsScale": 0.3,
    }
    return out, meta


def build_acc_blush_stickers() -> Tuple[Image.Image, Dict[str, object]]:
    """
    Twin-Star Cheek Stickers (双子星辉脸颊贴纸):
    Delicate tiny holographic 4-point Gemini star stickers & micro stardust pearls resting
    directly on both rosy cheeks (rose-gold on right cheek, cyan-violet on left cheek),
    aligned to -22.6 deg face plane and strictly clear of eyes, mouth & pointing fingertip!
    """
    bx, by, bw, bh = 524, 268, 120, 64
    S = 4
    W, H = bw * S, bh * S
    angle_deg = -22.6

    def to_px(gx: float, gy: float) -> Tuple[float, float]:
        return ((gx - bx) * S, (gy - by) * S)

    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    # Soft rosy holographic sticker shimmer under each cheek star
    r_cx, r_cy = to_px(544.0, 311.5)
    l_cx, l_cy = to_px(622.5, 285.5)
    gd.ellipse([r_cx - 34, r_cy - 28, r_cx + 34, r_cy + 28], fill=(255, 148, 210, 95))
    gd.ellipse([l_cx - 36, l_cy - 30, l_cx + 36, l_cy + 30], fill=(154, 214, 255, 95))
    glow = glow.filter(ImageFilter.GaussianBlur(radius=12))

    sharp = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sharp)

    # Right cheek sticker (under magenta eye, clear above pointing finger at [551, 329]): rose-gold star + 2 pearl dots
    draw_gemini_star(sd, r_cx, r_cy, rx=20, ry=24, angle_deg=angle_deg, inner_ratio=0.32, outline_w=4, bezel_w=2, palette="rose")
    d1x, d1y = to_px(536.5, 307.0)
    d2x, d2y = to_px(551.5, 314.5)
    draw_sparkle_dot(sd, d1x, d1y, 9, (255, 236, 194, 235))
    draw_sparkle_dot(sd, d2x, d2y, 7, (255, 214, 244, 225))

    # Left cheek sticker (under golden eye, spacious cheek!): cyan-violet prism star + gold mini star + pearl dot
    draw_gemini_star(sd, l_cx, l_cy, rx=22, ry=26, angle_deg=angle_deg, inner_ratio=0.32, outline_w=4, bezel_w=2, palette="prism")
    d3x, d3y = to_px(613.5, 291.5)
    d4x, d4y = to_px(630.5, 280.5)
    draw_gemini_star(sd, d3x, d3y, rx=10, ry=12, angle_deg=angle_deg + 10.0, inner_ratio=0.34, outline_w=3, bezel_w=1, palette="gold")
    draw_sparkle_dot(sd, d4x, d4y, 8, (215, 246, 255, 235))

    comp = Image.alpha_composite(glow, sharp)
    out = comp.resize((bw, bh), Image.Resampling.LANCZOS)
    meta = {
        "id": "acc_blush_stickers",
        "name": "Twin-Star Cheek Stickers",
        "nameZh": "双子星辉脸颊贴纸",
        "group": "accessory",
        "zIndex": 8.5,
        "pivot": [583.0, 298.5],
        "meshCols": 8,
        "meshRows": 4,
        "src": "./characters/ai-gemini/outfits/accessories/acc_blush_stickers.png",
        "bounds": {"x": bx, "y": by, "w": bw, "h": bh},
        "visible": False,
        "opacity": 1,
        "attach": "head",
        "physicsScale": 0.15,
    }
    return out, meta


def cubic_bezier(
    p0: Tuple[float, float],
    p1: Tuple[float, float],
    p2: Tuple[float, float],
    p3: Tuple[float, float],
    n: int = 36,
) -> list[Tuple[float, float]]:
    pts = []
    for i in range(n + 1):
        t = i / n
        mt = 1.0 - t
        x = mt**3 * p0[0] + 3 * mt**2 * t * p1[0] + 3 * mt * t**2 * p2[0] + t**3 * p3[0]
        y = mt**3 * p0[1] + 3 * mt**2 * t * p1[1] + 3 * mt * t**2 * p2[1] + t**3 * p3[1]
        pts.append((x, y))
    return pts


def build_acc_star_wings() -> Tuple[Image.Image, Dict[str, object]]:
    """
    Twin Starlight Wings (双子星光小羽翼):
    4x-supersampled translucent iridescent stained-glass crystalline starlight fairy wings
    matching ZipZipPipe's dark-indigo ink, champagne-gold filigree ribs, and 4-point Gemini
    crystal star motif. Anchored behind upper shoulders (zIndex = -0.5, pivot = [575, 430])
    with generous margin inside 1152x1536 canvas for expressive breathing & joyful wing flaps.
    """
    bx, by, bw, bh = 76, 158, 1000, 536
    S = 3  # 3000x1608 supersampled canvas -> razor-sharp LANCZOS downsample!
    W, H = bw * S, bh * S
    root_x, root_y = 575.0, 430.0

    def to_px(sign: float, u: float, v: float) -> Tuple[float, float]:
        # sign = -1 for viewer's left wing, +1 for viewer's right wing
        # u >= 0 extends outward from spine; v < 0 goes upward, v > 0 downward
        gx = root_x + sign * u
        gy = root_y + v
        return ((gx - bx) * S, (gy - by) * S)

    def poly_px(sign: float, pts: list[Tuple[float, float]]) -> list[Tuple[float, float]]:
        return [to_px(sign, u, v) for u, v in pts]

    # 1. Ethereal outer starlight aura bloom behind the wings
    aura = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ad = ImageDraw.Draw(aura)

    # 2. Translucent stained-glass wing membrane layer (per-pane iridescent alpha gradients!)
    mem = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    md = ImageDraw.Draw(mem)

    # 3. Crisp anime ink + champagne-gold filigree veins + embedded 4-point Gemini star gems
    sharp = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sharp)

    for sign in (-1.0, 1.0):
        # Asymmetric heterochromia-inspired color harmony:
        # Left wing (viewer's left, near magenta eye): lavender-rose -> periwinkle -> ice-cyan tips
        # Right wing (viewer's right, near golden eye): ice-cyan -> periwinkle -> soft rose-gold tips
        if sign < 0:
            pane_cols = [
                (172, 134, 252, 148),  # inner upper royal lavender
                (136, 186, 255, 152),  # mid-upper crystalline sky-periwinkle
                (234, 148, 244, 158),  # outer-upper orchid-rose crystal tip
                (128, 214, 255, 142),  # mid pinion ice-cyan
                (186, 138, 252, 138),  # lower-mid amethyst crystal
                (244, 174, 240, 132),  # lower swallowtail rose-lilac plume
            ]
            aura_col = (204, 156, 255, 76)
            star_pal = "rose"
        else:
            pane_cols = [
                (134, 176, 255, 148),  # inner upper starlight azure
                (118, 216, 255, 154),  # mid-upper glowing ice-cyan
                (198, 142, 255, 158),  # outer-upper iridescent amethyst tip
                (238, 166, 246, 142),  # mid pinion rose-lavender
                (136, 194, 255, 138),  # lower-mid periwinkle crystal
                (166, 226, 255, 132),  # lower swallowtail cyan-pearl plume
            ]
            aura_col = (138, 206, 255, 76)
            star_pal = "prism"

        # --- UPPER PRIMARY FAIRY-STAR WING SILHOUETTE (Sweeping grandly out to u=455, v=-235!) ---
        # Top sweeping leading arch from shoulder spine (u=18, v=-10) to soaring tip (u=456, v=-228)
        lead_arch = cubic_bezier((18, -10), (145, -172), (310, -242), (456, -228), n=44)
        # Outer sculpted scalloped crystalline edge descending from soaring tip to secondary pinion tips
        sc1 = cubic_bezier((456, -228), (434, -158), (398, -110), (350, -82), n=22)
        sc2 = cubic_bezier((350, -82), (402, -76), (428, -56), (442, -32), n=18)
        sc3 = cubic_bezier((442, -32), (392, 6), (344, 22), (288, 26), n=20)
        sc4 = cubic_bezier((288, 26), (336, 44), (360, 68), (368, 92), n=16)
        sc5 = cubic_bezier((368, 92), (294, 108), (195, 92), (24, 34), n=28)
        upper_wing = lead_arch + sc1[1:] + sc2[1:] + sc3[1:] + sc4[1:] + sc5[1:]
        upper_px = poly_px(sign, upper_wing)

        # --- LOWER SWALLOWTAIL STARLIGHT PLUME (peeking gracefully at u=360..420, v=+95..+225!) ---
        low_top = cubic_bezier((24, 28), (165, 72), (305, 110), (416, 152), n=28)
        low_outer = cubic_bezier((416, 152), (382, 198), (332, 228), (272, 232), n=24)
        low_inner = cubic_bezier((272, 232), (264, 186), (235, 156), (170, 138), n=20)
        low_ret = cubic_bezier((170, 138), (112, 120), (62, 86), (20, 52), n=18)
        lower_wing = low_top + low_outer[1:] + low_inner[1:] + low_ret[1:]
        lower_px = poly_px(sign, lower_wing)

        # Draw soft ethereal glow aura behind both wing blades
        ad.polygon(upper_px, fill=aura_col)
        ad.polygon(lower_px, fill=aura_col)

        # --- STAINED-GLASS FACETED PANE FILLS INSIDE UPPER & LOWER WINGS ---
        # Divide upper wing into elegant stained-glass crystal cells along curving gold ribs!
        rib1 = cubic_bezier((22, -6), (160, -110), (295, -162), (434, -206), n=26)
        rib2 = cubic_bezier((24, 2), (148, -68), (255, -88), (350, -82), n=24)
        rib3 = cubic_bezier((26, 10), (165, -24), (296, -34), (442, -32), n=26)
        rib4 = cubic_bezier((26, 18), (140, 12), (218, 22), (288, 26), n=22)
        rib5 = cubic_bezier((24, 26), (138, 48), (248, 72), (368, 92), n=24)

        # Base translucent shimmering crystal fill for upper & lower wing
        md.polygon(upper_px, fill=pane_cols[0])
        md.polygon(lower_px, fill=pane_cols[5])

        # Overlay stained-glass crystal sub-panes for rich multi-hue iridescence!
        pane_a = lead_arch + rib1[::-1]
        pane_b = rib1 + sc1[1:] + rib2[::-1]
        pane_c = rib2 + sc2[1:] + rib3[::-1]
        pane_d = rib3 + sc3[1:] + rib4[::-1]
        pane_e = rib4 + sc4[1:] + rib5[::-1]
        for p_pts, p_col in [
            (pane_a, pane_cols[2]),
            (pane_b, pane_cols[1]),
            (pane_c, pane_cols[3]),
            (pane_d, pane_cols[4]),
            (pane_e, pane_cols[1]),
        ]:
            md.polygon(poly_px(sign, p_pts), fill=p_col)

        # Translucent luminous inner crystal highlight shards (catches anime light like beveled glass!)
        hl1 = cubic_bezier((115, -96), (225, -172), (332, -210), (424, -214), n=20)
        hl1_in = cubic_bezier((424, -214), (338, -176), (238, -142), (132, -78), n=20)
        md.polygon(poly_px(sign, hl1 + hl1_in), fill=(255, 252, 255, 118))

        hl2 = cubic_bezier((178, -56), (274, -72), (346, -64), (414, -36), n=18)
        hl2_in = cubic_bezier((414, -36), (332, -38), (254, -44), (178, -56), n=18)
        md.polygon(poly_px(sign, hl2 + hl2_in), fill=(230, 248, 255, 96))

        hl3 = cubic_bezier((230, 126), (318, 148), (376, 160), (394, 164), n=14)
        hl3_in = cubic_bezier((394, 164), (342, 198), (288, 212), (230, 126), n=14)
        md.polygon(poly_px(sign, hl3 + hl3_in), fill=(255, 245, 255, 92))

        # --- CRISP ANIME INK OUTLINE + CHAMPAGNE-GOLD FILIGREE STRUCTURE ---
        # Outer silhouettes: dark indigo anime ink + gold inner bevel
        for outline_px, ink_w, gold_w in [(upper_px, 14, 8), (lower_px, 12, 7)]:
            closed = outline_px + [outline_px[0]]
            sd.line(closed, fill=LINEART_COL, width=ink_w, joint="curve")
            sd.line(closed, fill=GOLD_MID + (255,), width=gold_w, joint="curve")

        # Bold sculpted golden leading crest along upper wing top edge (true celestial armor/filigree!)
        lead_px = poly_px(sign, lead_arch)
        sd.line(lead_px, fill=LINEART_COL, width=22, joint="curve")
        sd.line(lead_px, fill=GOLD_MID + (255,), width=14, joint="curve")
        sd.line(lead_px[3:-2], fill=GOLD_LIGHT + (248,), width=5, joint="curve")

        # Delicate stained-glass filigree gold ribs inside the upper wing
        for rib in (rib1, rib2, rib3, rib4, rib5):
            rpx = poly_px(sign, rib)
            sd.line(rpx, fill=LINEART_COL, width=10, joint="curve")
            sd.line(rpx, fill=GOLD_MID + (245,), width=5, joint="curve")
            sd.line(rpx[2:-2], fill=GOLD_LIGHT + (220,), width=2, joint="curve")

        # Lower wing central golden spine vein
        low_vein = cubic_bezier((32, 38), (175, 100), (288, 152), (378, 174), n=22)
        lv_px = poly_px(sign, low_vein)
        sd.line(lv_px, fill=LINEART_COL, width=10, joint="curve")
        sd.line(lv_px, fill=GOLD_MID + (245,), width=5, joint="curve")

        # Ornate celestial gothic-arch filigree mullions connecting rib1..rib3 cleanly inside the panes!
        arch_top = cubic_bezier((256, -158), (294, -172), (336, -176), (376, -172), n=20)
        arch_mid = cubic_bezier((258, -104), (304, -124), (344, -138), (382, -142), n=20)
        arch_low = cubic_bezier((266, -30), (316, -54), (356, -58), (398, -46), n=20)
        for cr in (arch_top, arch_mid, arch_low):
            cpx = poly_px(sign, cr)
            sd.line(cpx, fill=(56, 46, 102, 190), width=7, joint="curve")
            sd.line(cpx, fill=GOLD_LIGHT + (235,), width=3, joint="curve")

        # Embedded faceted 4-point Gemini Crystal Stars at wing focal joints (100% visible outside back_hair!)
        # 1) Hero mid-upper wing joint star (u=318, v=-146 -> canvas x~257 / 893, y~284!)
        sx1, sy1 = to_px(sign, 318.0, -146.0)
        # Soft luminous diamond starburst behind the hero wing gem
        draw_sparkle_dot(md, sx1, sy1, 92, (255, 250, 255, 130))
        sd.ellipse([sx1 - 36, sy1 - 36, sx1 + 36, sy1 + 36], outline=LINEART_COL, width=8)
        sd.ellipse([sx1 - 36, sy1 - 36, sx1 + 36, sy1 + 36], outline=GOLD_MID + (255,), width=4)
        draw_gemini_star(
            sd, sx1, sy1, rx=46, ry=62,
            angle_deg=sign * 14.0, inner_ratio=0.30, outline_w=6, bezel_w=3, palette=star_pal,
        )

        # 2) Secondary outer pinion mini-star (u=378, v=-52)
        sx2, sy2 = to_px(sign, 378.0, -52.0)
        draw_sparkle_dot(md, sx2, sy2, 54, (240, 250, 255, 120))
        draw_gemini_star(
            sd, sx2, sy2, rx=28, ry=38,
            angle_deg=sign * 22.0, inner_ratio=0.31, outline_w=5, bezel_w=2, palette="gold",
        )

        # 3) Lower swallowtail starlight jewel (u=322, v=168 -> clearly visible beside lower curls!)
        sx3, sy3 = to_px(sign, 322.0, 168.0)
        draw_sparkle_dot(md, sx3, sy3, 56, (255, 236, 255, 118))
        draw_gemini_star(
            sd, sx3, sy3, rx=32, ry=44,
            angle_deg=sign * -16.0, inner_ratio=0.30, outline_w=5, bezel_w=2,
            palette="prism" if sign < 0 else "rose",
        )

        # Delicate floating starlight diamonds & stardust trailing softly off the wingtips!
        motes = [
            (468, -238, 18, (255, 250, 224, 245)),
            (474, -182, 13, (186, 238, 255, 240)),
            (456, -98, 14, (248, 206, 255, 235)),
            (458, -16, 15, (255, 242, 204, 235)),
            (434, 144, 16, (206, 242, 255, 240)),
            (378, 224, 13, (255, 224, 248, 230)),
            (256, -214, 12, (255, 255, 255, 235)),
        ]
        for u, v, r, col in motes:
            mx, my = to_px(sign, u, v)
            draw_sparkle_dot(sd, mx, my, r, col)

    # Apply silky backlit crystalline iridescence & luminous core-to-tip shimmer inside wing membrane!
    mem_arr = np.asarray(mem, dtype=np.float32)
    ma = mem_arr[..., 3]
    yy_m, xx_m = np.mgrid[0:H, 0:W].astype(np.float32)
    rx_m = (root_x - bx) * S
    ry_m = (root_y - by) * S
    dist_norm = np.clip(np.hypot((xx_m - rx_m) / (465.0 * S), (yy_m - ry_m) / (255.0 * S)), 0.0, 1.2)
    # Pearlescent inner heart glow + crystalline edge luminosity
    core_glow = np.exp(-(dist_norm ** 2) * 2.2) * 0.34
    tip_shimmer = smoothstep(0.58, 1.05, dist_norm) * 0.24
    # Smooth diagonal prism light sweep across each crystal wing
    prism_wave = 0.5 + 0.5 * np.sin((np.abs(xx_m - rx_m) * 0.0042 - (yy_m - ry_m) * 0.0055))
    boost = (core_glow + tip_shimmer + prism_wave * 0.14)[..., None]
    mem_arr[..., 0] = np.clip(mem_arr[..., 0] + boost[..., 0] * 145.0, 0.0, 255.0)
    mem_arr[..., 1] = np.clip(mem_arr[..., 1] + boost[..., 0] * 135.0, 0.0, 255.0)
    mem_arr[..., 2] = np.clip(mem_arr[..., 2] + boost[..., 0] * 155.0, 0.0, 255.0)
    # Slightly airier crystal translucency in mid-membrane, firmer luminous alpha at tips & heart
    alpha_mod = 0.86 + 0.26 * core_glow + 0.22 * tip_shimmer
    mem_arr[..., 3] = np.clip(ma * alpha_mod, 0.0, 232.0)
    mem = Image.fromarray(mem_arr.astype(np.uint8), mode="RGBA")

    aura = aura.filter(ImageFilter.GaussianBlur(radius=28))
    comp = Image.alpha_composite(aura, mem)
    comp = Image.alpha_composite(comp, sharp)
    out = comp.resize((bw, bh), Image.Resampling.LANCZOS)
    meta = {
        "id": "acc_star_wings",
        "name": "Twin Starlight Wings",
        "nameZh": "双子星光小羽翼",
        "group": "accessory",
        "zIndex": -0.5,
        "pivot": [root_x, root_y],
        "meshCols": 18,
        "meshRows": 12,
        "src": "./characters/ai-gemini/outfits/accessories/acc_star_wings.png",
        "bounds": {"x": bx, "y": by, "w": bw, "h": bh},
        "visible": False,
        "opacity": 1,
        "physicsScale": 0.9,
    }
    return out, meta


def build_acc_star_bell() -> Tuple[Image.Image, Dict[str, object]]:
    """
    Catgirl Starlight Collar Bell (星辉猫猫小铃铛):
    Dainty 4x-supersampled champagne-gold & iridescent lavender catgirl star-bell with
    tiny twin ribbons tied right at her golden mandarin collar V-notch ([593, 366]),
    cleanly beneath her chin and above her upper chest star emblem!
    """
    bx, by, bw, bh = 556, 348, 74, 62
    S = 4
    W, H = bw * S, bh * S
    knot_x, knot_y = 593.0, 366.5
    tilt_rad = math.radians(-10.0)
    ca, sa = math.cos(tilt_rad), math.sin(tilt_rad)

    def to_px(u: float, v: float) -> Tuple[float, float]:
        gx = knot_x + u * ca - v * sa
        gy = knot_y + u * sa + v * ca
        return ((gx - bx) * S, (gy - by) * S)

    # 1. Soft golden-lavender starlight sheen behind the bell
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    bcx_g, bcy_g = to_px(0.0, 14.0)
    gd.ellipse([bcx_g - 56, bcy_g - 56, bcx_g + 56, bcy_g + 56], fill=(255, 224, 162, 84))
    gd.ellipse([bcx_g - 34, bcy_g - 34, bcx_g + 34, bcy_g + 34], fill=(214, 168, 255, 72))
    glow = glow.filter(ImageFilter.GaussianBlur(radius=14))

    sharp = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sharp)

    # 2. Tiny twin fluttering iridescent lavender-violet ribbon tails behind the bell
    for sign, col_fill, col_hi in [
        (-1.0, (132, 96, 214, 255), (198, 162, 255, 240)),
        (1.0, (112, 118, 228, 255), (176, 206, 255, 240)),
    ]:
        tail_poly = [
            to_px(sign * 2.5, 2.0),
            to_px(sign * 13.5, 11.5),
            to_px(sign * 18.0, 21.5),
            to_px(sign * 12.2, 19.5),
            to_px(sign * 10.5, 23.5),
            to_px(sign * 6.5, 13.5),
            to_px(sign * 1.5, 5.5),
        ]
        sd.polygon(tail_poly, fill=col_fill)
        sd.line(tail_poly + [tail_poly[0]], fill=LINEART_COL, width=7, joint="curve")
        # Delicate gold ribbon hem accent
        sd.line([tail_poly[1], tail_poly[2]], fill=GOLD_LIGHT + (235,), width=3)
        sd.line([tail_poly[0], tail_poly[1]], fill=col_hi, width=3)

    # 3. Dainty sculpted lavender-gold collar bow loops flanking the knot at [593, 366.5]
    for sign in (-1.0, 1.0):
        loop_poly = [
            to_px(sign * 2.0, -0.5),
            to_px(sign * 10.5, -5.8),
            to_px(sign * 15.8, -2.2),
            to_px(sign * 14.5, 4.2),
            to_px(sign * 8.2, 5.6),
            to_px(sign * 2.0, 2.2),
        ]
        sd.polygon(loop_poly, fill=(154, 112, 232, 255))
        # Inner silk fold highlight
        loop_hi = [
            to_px(sign * 4.5, -0.5),
            to_px(sign * 10.5, -3.5),
            to_px(sign * 13.2, -0.5),
            to_px(sign * 9.0, 2.0),
        ]
        sd.polygon(loop_hi, fill=(214, 184, 255, 235))
        sd.line(loop_poly + [loop_poly[0]], fill=LINEART_COL, width=7, joint="curve")
        # Gold trim border on bow outer loop
        sd.line([loop_poly[1], loop_poly[2], loop_poly[3]], fill=GOLD_MID + (255,), width=3, joint="curve")

    # Center champagne-gold ribbon knot & suspension clasp ring
    kx, ky = to_px(0.0, 0.5)
    sd.ellipse([kx - 16, ky - 14, kx + 16, ky + 14], fill=LINEART_COL)
    sd.ellipse([kx - 12, ky - 10, kx + 12, ky + 10], fill=GOLD_MID + (255,))
    sd.ellipse([kx - 8, ky - 8, kx + 3, ky + 2], fill=GOLD_LIGHT + (245,))
    # Tiny suspension ring connecting knot to bell crown
    rx_c, ry_c = to_px(0.0, 5.0)
    sd.ellipse([rx_c - 10, ry_c - 10, rx_c + 10, ry_c + 10], outline=LINEART_COL, width=6)
    sd.ellipse([rx_c - 10, ry_c - 10, rx_c + 10, ry_c + 10], outline=GOLD_MID + (255,), width=3)

    # 4. Dainty Spherical Champagne-Gold Catgirl Star-Bell (radius ~10.8px in canvas space!)
    # Draw in local supersampled coordinates around bell center (bcx, bcy)
    bcx, bcy = to_px(0.0, 14.5)
    R = 10.6 * S

    # Outer anime ink outline
    sd.ellipse([bcx - R - 5, bcy - R - 5, bcx + R + 5, bcy + R + 5], fill=LINEART_COL)
    # Warm shaded bronze-gold base sphere
    sd.ellipse([bcx - R, bcy - R, bcx + R, bcy + R], fill=(176, 134, 96, 255))
    # Rich champagne-gold midtone body shifted slightly toward upper-left key light
    sd.ellipse([bcx - R * 0.94, bcy - R * 0.96, bcx + R * 0.80, bcy + R * 0.78], fill=(236, 202, 146, 255))
    # Bright luminous golden-ivory upper-left highlight zone
    sd.ellipse([bcx - R * 0.74, bcy - R * 0.82, bcx + R * 0.28, bcy + R * 0.14], fill=(255, 236, 192, 255))
    # Soft lavender starlight bounce-light crescent on lower-right rim (cel-shading depth!)
    sd.arc([bcx - R * 0.84, bcy - R * 0.84, bcx + R * 0.84, bcy + R * 0.84], start=15, end=112, fill=(214, 178, 255, 210), width=6)

    # Sculpted horizontal equatorial bell ridge seam (classic catgirl jingle bell detail!)
    eq_pts = [
        to_px(-10.4, 15.2),
        to_px(-4.5, 16.5),
        to_px(0.0, 16.9),
        to_px(4.5, 16.5),
        to_px(10.4, 15.2),
    ]
    sd.line(eq_pts, fill=LINEART_COL, width=7, joint="curve")
    sd.line([to_px(-9.8, 14.0), to_px(0.0, 15.5), to_px(9.8, 14.0)], fill=GOLD_LIGHT + (230,), width=3, joint="curve")

    # Iconic Gemini 4-point star bell sound-slot + glowing iridescent lavender-cyan interior glint!
    sx_b, sy_b = to_px(0.0, 16.8)
    # Dark vertical bell slot + 4-point star keyhole
    sd.line([to_px(0.0, 17.0), to_px(0.0, 23.6)], fill=LINEART_COL, width=7)
    draw_gemini_star(sd, sx_b, sy_b, rx=16, ry=20, angle_deg=-10.0, inner_ratio=0.34, outline_w=4, bezel_w=1, palette="prism")

    # Crisp anime white specular sparkle dot on top-left bell dome
    hx_b, hy_b = to_px(-4.2, 9.8)
    sd.ellipse([hx_b - 9, hy_b - 7, hx_b + 7, hy_b + 6], fill=(255, 254, 248, 250))
    draw_sparkle_dot(sd, hx_b - 3, hy_b - 2, 12, (255, 255, 255, 245))

    comp = Image.alpha_composite(glow, sharp)
    out = comp.resize((bw, bh), Image.Resampling.LANCZOS)
    meta = {
        "id": "acc_star_bell",
        "name": "Catgirl Starlight Bell",
        "nameZh": "星辉猫猫小铃铛",
        "group": "accessory",
        "zIndex": 6.7,
        "pivot": [knot_x, knot_y],
        "meshCols": 6,
        "meshRows": 8,
        "src": "./characters/ai-gemini/outfits/accessories/acc_star_bell.png",
        "bounds": {"x": bx, "y": by, "w": bw, "h": bh},
        "visible": False,
        "opacity": 1,
        "physicsScale": 0.95,
    }
    return out, meta


# ---------------------------------------------------------------------------
# Full Restack Visual QA Composite Generator
# ---------------------------------------------------------------------------

def render_restack(
    rig: dict,
    outfit_overrides: Dict[str, Path] | None = None,
    visible_overrides: Dict[str, bool] | None = None,
    extra_parts: list[Tuple[dict, Image.Image]] | None = None,
) -> Image.Image:
    W, H = rig["canvasWidth"], rig["canvasHeight"]
    canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    skip_default = {
        "eye_L_closed", "eye_R_closed", "eye_L_starry", "eye_R_starry",
        "mouth_cavity", "mouth_tongue", "mouth_teeth", "mouth_lip_open", "mouth_pout",
    }
    vis_map = visible_overrides or {}
    ov_map = outfit_overrides or {}

    all_items: list[Tuple[float, dict, Image.Image | None]] = []
    for p in rig["parts"]:
        pid = p["id"]
        if pid in skip_default:
            continue
        vis = vis_map.get(pid, p.get("visible", True))
        if not vis:
            continue
        all_items.append((float(p["zIndex"]), p, None))
    if extra_parts:
        for meta, im in extra_parts:
            if vis_map.get(meta["id"], meta.get("visible", True)):
                all_items.append((float(meta["zIndex"]), meta, im))

    all_items.sort(key=lambda it: it[0])

    for _, p, pre_im in all_items:
        pid = p["id"]
        if pre_im is not None:
            im = pre_im
        elif pid in ov_map:
            im = Image.open(ov_map[pid]).convert("RGBA")
        else:
            rel = p["src"].replace("./characters/ai-gemini/", "")
            im = Image.open(CHAR_ROOT / rel).convert("RGBA")
        b = p["bounds"]
        tw, th = int(round(b["w"])), int(round(b["h"]))
        if im.size != (tw, th):
            im = im.resize((tw, th), Image.Resampling.LANCZOS)
        canvas.alpha_composite(im, (int(round(b["x"])), int(round(b["y"]))))

    return canvas


def main() -> None:
    parser = argparse.ArgumentParser(description="Build pixel-locked Live2D wardrobe outfits & accessories.")
    parser.add_argument("--preview-dir", type=str, default="", help="Optional directory for visual QA contact sheets.")
    args = parser.parse_args()

    outfits = ("aurora_coder", "sakura_prism", "midnight_lounge", "celestial_gold", "eclipse_neon")
    for oid in outfits:
        (OUTFITS_DIR / oid).mkdir(parents=True, exist_ok=True)
    ACC_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Generate pixel-locked clothing texture variants
    print("Generating pixel-locked outfit textures...")
    for pid in CLOTHING_PARTS:
        src_path = PARTS_DIR / f"{pid}.png"
        src_im = Image.open(src_path).convert("RGBA")
        src_alpha = np.asarray(src_im)[..., 3]
        for oid in outfits:
            variant = transform_outfit_part(src_im, oid, pid)
            # Verify 0.00px alpha identity invariant!
            var_alpha = np.asarray(variant)[..., 3]
            assert variant.size == src_im.size, f"Size mismatch on {oid}/{pid}"
            assert np.array_equal(src_alpha, var_alpha), f"Alpha mismatch on {oid}/{pid}"
            out_path = OUTFITS_DIR / oid / f"{pid}.png"
            variant.save(out_path, optimize=True)
        print(f"  [OK] {pid}.png -> {len(outfits)} variants ({src_im.size[0]}x{src_im.size[1]}, alpha exact)")

    # 2. Generate 6 high-res anime RGBA accessories
    print("Generating crisp anime RGBA accessories...")
    acc_builders = [
        ("acc_glasses.png", build_acc_glasses),
        ("acc_tiara.png", build_acc_tiara),
        ("acc_halo.png", build_acc_halo),
        ("acc_wand.png", build_acc_wand),
        ("acc_headphones.png", build_acc_headphones),
        ("acc_blush_stickers.png", build_acc_blush_stickers),
        ("acc_star_wings.png", build_acc_star_wings),
        ("acc_star_bell.png", build_acc_star_bell),
    ]
    acc_metas = []
    acc_images: Dict[str, Tuple[dict, Image.Image]] = {}
    for fname, builder in acc_builders:
        im, meta = builder()
        out_path = ACC_DIR / fname
        im.save(out_path, optimize=True)
        acc_metas.append(meta)
        acc_images[meta["id"]] = (meta, im)
        print(f"  [OK] {fname} ({im.size[0]}x{im.size[1]}) z={meta['zIndex']} pivot={meta['pivot']} attach={meta.get('attach', 'body')}")

    # 3. Optional Visual QA Contact Sheets
    if args.preview_dir:
        pdir = Path(args.preview_dir)
        pdir.mkdir(parents=True, exist_ok=True)
        with open(CHAR_ROOT / "rig.json", "r", encoding="utf-8") as f:
            rig = json.load(f)
        # Filter out acc_* from rig in case rig.json already has them, to avoid double drawing
        base_rig = {**rig, "parts": [p for p in rig["parts"] if not p["id"].startswith("acc_")]}
        extras = list(acc_images.values())

        # Sheet 1: 6 Outfits 3x2 gallery with clean labels
        outfit_specs = [
            ("starlight_idol", "1. Starlight Idol (Original)", {}, {"skirt_ribbons": True}),
            ("aurora_coder", "2. Aurora Coder (+Glasses)", {p: OUTFITS_DIR / "aurora_coder" / f"{p}.png" for p in CLOTHING_PARTS}, {"acc_glasses": True, "skirt_ribbons": True}),
            ("sakura_prism", "3. Sakura Prism (+Tiara +CheekStars)", {p: OUTFITS_DIR / "sakura_prism" / f"{p}.png" for p in CLOTHING_PARTS}, {"acc_tiara": True, "acc_blush_stickers": True, "skirt_ribbons": True}),
            ("midnight_lounge", "4. Midnight Lounge (+Halo, No Ribbons)", {p: OUTFITS_DIR / "midnight_lounge" / f"{p}.png" for p in CLOTHING_PARTS}, {"acc_halo": True, "skirt_ribbons": False}),
            ("celestial_gold", "5. Celestial Gold (+Tiara +Halo)", {p: OUTFITS_DIR / "celestial_gold" / f"{p}.png" for p in CLOTHING_PARTS}, {"acc_tiara": True, "acc_halo": True, "skirt_ribbons": True}),
            ("eclipse_neon", "6. Eclipse Neon (+Headphones +Wand)", {p: OUTFITS_DIR / "eclipse_neon" / f"{p}.png" for p in CLOTHING_PARTS}, {"acc_headphones": True, "acc_wand": True, "skirt_ribbons": True}),
        ]
        tw, th = 576, 768
        cols, rows = 3, 2
        header_h = 46
        sheet = Image.new("RGBA", (tw * cols, (th + header_h) * rows), (18, 21, 35, 255))
        sdraw = ImageDraw.Draw(sheet)
        for idx, (oid, title, ov, vis) in enumerate(outfit_specs):
            comp = render_restack(base_rig, ov, vis, extras)
            card_bg = Image.new("RGBA", (base_rig["canvasWidth"], base_rig["canvasHeight"]), (22, 26, 44, 255))
            card_bg.alpha_composite(comp)
            thumb = card_bg.resize((tw, th), Image.Resampling.LANCZOS)
            c_idx, r_idx = idx % cols, idx // cols
            ox, oy = c_idx * tw, r_idx * (th + header_h)
            sheet.paste(thumb, (ox, oy + header_h))
            sdraw.text((ox + 20, oy + 14), title, fill=(238, 242, 255, 255))
            if oid in ("celestial_gold", "eclipse_neon"):
                card_bg.save(pdir / f"outfit_{oid}.png")
        sheet.save(pdir / "wardrobe_6outfits_sheet.png")

        # Sheet 2: Wave 2 All 6 Accessories Close-Up Verification (on original Gemini-chan!)
        all_acc_vis = {
            "acc_glasses": True,
            "acc_tiara": True,
            "acc_halo": True,
            "acc_wand": True,
            "acc_headphones": True,
            "acc_blush_stickers": True,
            "skirt_ribbons": True,
        }
        comp_all = render_restack(base_rig, {}, all_acc_vis, extras)
        bg_all = Image.new("RGBA", (base_rig["canvasWidth"], base_rig["canvasHeight"]), (22, 26, 44, 255))
        bg_all.alpha_composite(comp_all)
        bg_all.crop((310, 0, 1020, 680)).save(pdir / "wardrobe_wave2_accessories_closeup.png")

        # Also clean Wave 2 hero closeup (Headphones + Cheek Stickers + Polished Wand + Tiara without glasses covering cheeks)
        w2_vis = {
            "acc_glasses": False,
            "acc_tiara": True,
            "acc_halo": True,
            "acc_wand": True,
            "acc_headphones": True,
            "acc_blush_stickers": True,
            "skirt_ribbons": True,
        }
        comp_w2 = render_restack(base_rig, {}, w2_vis, extras)
        bg_w2 = Image.new("RGBA", (base_rig["canvasWidth"], base_rig["canvasHeight"]), (22, 26, 44, 255))
        bg_w2.alpha_composite(comp_w2)
        bg_w2.crop((310, 0, 1020, 680)).save(pdir / "wardrobe_wave2_clean_closeup.png")

        # Sheet 3: Wave 3 Twin Starlight Wings Showcase (Starlight Idol + Celestial Gold + Shoulder Close-Up!)
        wings_idol = render_restack(base_rig, {}, {"acc_star_wings": True, "skirt_ribbons": True}, extras)
        bg_wi = Image.new("RGBA", (base_rig["canvasWidth"], base_rig["canvasHeight"]), (20, 23, 40, 255))
        bg_wi.alpha_composite(wings_idol)

        wings_gold = render_restack(
            base_rig,
            {p: OUTFITS_DIR / "celestial_gold" / f"{p}.png" for p in CLOTHING_PARTS},
            {"acc_star_wings": True, "acc_tiara": True, "acc_halo": True, "skirt_ribbons": True},
            extras,
        )
        bg_wg = Image.new("RGBA", (base_rig["canvasWidth"], base_rig["canvasHeight"]), (20, 23, 40, 255))
        bg_wg.alpha_composite(wings_gold)

        # Save side-by-side full-body wings showcase + high-res shoulder close-up!
        tw_w, th_w = 640, 853
        w_sheet = Image.new("RGBA", (tw_w * 2, th_w + 48), (18, 21, 35, 255))
        wdraw = ImageDraw.Draw(w_sheet)
        w_sheet.paste(bg_wi.resize((tw_w, th_w), Image.Resampling.LANCZOS), (0, 48))
        w_sheet.paste(bg_wg.resize((tw_w, th_w), Image.Resampling.LANCZOS), (tw_w, 48))
        wdraw.text((24, 15), "1. Starlight Idol + Twin Starlight Wings", fill=(238, 242, 255, 255))
        wdraw.text((tw_w + 24, 15), "2. Celestial Gold + Wings + Tiara + Halo", fill=(255, 244, 214, 255))
        w_sheet.save(pdir / "wardrobe_wave3_wings_showcase.png")
        bg_wi.crop((40, 80, 1112, 760)).save(pdir / "wardrobe_wave3_wings_closeup.png")

        # Sheet 4: Wave 4 Catgirl Starlight Collar Bell Close-Up (Starlight Idol + Sakura Prism + Headphones combo!)
        bell_idol = render_restack(base_rig, {}, {"acc_star_bell": True, "skirt_ribbons": True}, extras)
        bg_bi = Image.new("RGBA", (base_rig["canvasWidth"], base_rig["canvasHeight"]), (20, 23, 40, 255))
        bg_bi.alpha_composite(bell_idol)

        bell_sakura = render_restack(
            base_rig,
            {p: OUTFITS_DIR / "sakura_prism" / f"{p}.png" for p in CLOTHING_PARTS},
            {"acc_star_bell": True, "acc_tiara": True, "acc_blush_stickers": True, "skirt_ribbons": True},
            extras,
        )
        bg_bs = Image.new("RGBA", (base_rig["canvasWidth"], base_rig["canvasHeight"]), (20, 23, 40, 255))
        bg_bs.alpha_composite(bell_sakura)

        bell_combo = render_restack(
            base_rig,
            {},
            {"acc_star_bell": True, "acc_headphones": True, "acc_star_wings": True, "skirt_ribbons": True},
            extras,
        )
        bg_bc = Image.new("RGBA", (base_rig["canvasWidth"], base_rig["canvasHeight"]), (20, 23, 40, 255))
        bg_bc.alpha_composite(bell_combo)

        crop_box = (375, 120, 775, 560)  # 400x440 tight portrait/collar zoom
        cw, ch = 400, 440
        b_sheet = Image.new("RGBA", (cw * 3, ch + 46), (18, 21, 35, 255))
        bdraw = ImageDraw.Draw(b_sheet)
        b_sheet.paste(bg_bi.crop(crop_box), (0, 46))
        b_sheet.paste(bg_bs.crop(crop_box), (cw, 46))
        b_sheet.paste(bg_bc.crop(crop_box), (cw * 2, 46))
        bdraw.text((16, 14), "1. Starlight Idol + Star Bell", fill=(238, 242, 255, 255))
        bdraw.text((cw + 16, 14), "2. Sakura Prism + Bell + Tiara + Stars", fill=(255, 224, 244, 255))
        bdraw.text((cw * 2 + 16, 14), "3. Bell + Headphones + Wings (0 Clash)", fill=(204, 240, 255, 255))
        b_sheet.save(pdir / "wardrobe_wave4_star_bell_closeup.png")

        # Skin invariance verification check across all 3 generated outfits!
        print("Running skin-invariance check...")
        for pid in ("body_inner", "arm_L", "arm_R"):
            orig = np.asarray(Image.open(PARTS_DIR / f"{pid}.png").convert("RGBA"), dtype=np.float32)
            # Sample strictly peach skin pixels
            r, g, b, a = orig[..., 0], orig[..., 1], orig[..., 2], orig[..., 3]
            pure_skin = (a > 240) & (r > 225) & (g > 180) & (b > 175) & ((r - b) > 22)
            for oid in outfits:
                var = np.asarray(Image.open(OUTFITS_DIR / oid / f"{pid}.png").convert("RGBA"), dtype=np.float32)
                diff = np.abs(var[pure_skin, :3] - orig[pure_skin, :3]).max() if pure_skin.any() else 0.0
                mean_diff = np.abs(var[pure_skin, :3] - orig[pure_skin, :3]).mean() if pure_skin.any() else 0.0
                print(f"  Skin delta {oid:16s}/{pid:10s}: mean={mean_diff:.3f}/255, max={diff:.1f}/255 (n={pure_skin.sum()})")

        print(f"Saved visual QA previews to {pdir}")

    print("\nDone! Built all wardrobe outfits & accessories cleanly.")


if __name__ == "__main__":
    main()
