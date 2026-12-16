#!/usr/bin/env python3
"""
High-Resolution Chroma-Key Matting & Full 8-Outfit Multi-Pose Asset Builder for Gemini-chan (双子星猫娘)

Converts `#00FF00` chroma-key multi-pose illustrations into crystal-clear, zero-green-fringe
native RGBA PNGs in `public/characters/ai-gemini/poses/` (73 total poses covering ALL 8 outfits
across ALL 8 signature pose families), plus a declarative `poses.json` manifest with measured
anchor coordinates, display framing metadata, and measured `faceAnchor` landmarks.
"""

from __future__ import annotations

import argparse
import json
from collections import deque
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

try:
    from scipy.ndimage import label as scipy_label
except Exception:  # pragma: no cover - fallback when scipy unavailable
    scipy_label = None

REPO_ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = REPO_ROOT / "public" / "characters" / "ai-gemini" / "poses"
DEFAULT_SRC_DIR = REPO_ROOT / "raw_assets"

# Canonical family priors for faceAnchor refinement
FAMILY_FACE_PRIORS: dict[str, dict[str, float]] = {
    "loli_sit": {
        "eyeCenterX": 0.505,
        "eyeCenterY": 0.235,
        "headTopY": 0.120,
        "faceWidth": 0.172,
        "neckY": 0.325,
        "bodyCenterX": 0.502,
        "bodyCenterY": 0.500,
    },
    "sit_edge": {
        "eyeCenterX": 0.490,
        "eyeCenterY": 0.176,
        "headTopY": 0.088,
        "faceWidth": 0.145,
        "neckY": 0.252,
        "bodyCenterX": 0.495,
        "bodyCenterY": 0.418,
    },
    "sleep_curl": {
        "eyeCenterX": 0.268,
        "eyeCenterY": 0.405,
        "headTopY": 0.245,
        "faceWidth": 0.165,
        "neckY": 0.500,
        "bodyCenterX": 0.480,
        "bodyCenterY": 0.522,
    },
    "ceiling_swing": {
        "eyeCenterX": 0.520,
        "eyeCenterY": 0.252,
        "headTopY": 0.155,
        "faceWidth": 0.160,
        "neckY": 0.332,
        "bodyCenterX": 0.510,
        "bodyCenterY": 0.485,
    },
    "goofy_tease": {
        "eyeCenterX": 0.515,
        "eyeCenterY": 0.180,
        "headTopY": 0.086,
        "faceWidth": 0.150,
        "neckY": 0.255,
        "bodyCenterX": 0.502,
        "bodyCenterY": 0.422,
    },
    "fly_dash": {
        "eyeCenterX": 0.640,
        "eyeCenterY": 0.215,
        "headTopY": 0.110,
        "faceWidth": 0.135,
        "neckY": 0.290,
        "bodyCenterX": 0.555,
        "bodyCenterY": 0.405,
    },
    "grab_dangle": {
        "eyeCenterX": 0.498,
        "eyeCenterY": 0.178,
        "headTopY": 0.088,
        "faceWidth": 0.145,
        "neckY": 0.252,
        "bodyCenterX": 0.498,
        "bodyCenterY": 0.415,
    },
    "stretch_cat": {
        "eyeCenterX": 0.496,
        "eyeCenterY": 0.212,
        "headTopY": 0.125,
        "faceWidth": 0.140,
        "neckY": 0.285,
        "bodyCenterX": 0.496,
        "bodyCenterY": 0.438,
    },
}

# Exact source art files (100% character-identical Gemini-chan on #00FF00): 21 core + 52 Wave 12 = 73 poses
POSE_SOURCES: dict[str, dict[str, Any]] = {
    # ==================== Core 21 Poses ====================
    "sit_edge": {
        "file": "sit_edge_raw_1797328469791.jpg",
        "name": "Window Sit",
        "nameZh": "坐窗口顶",
        "description": "Sitting comfortably on a window titlebar with legs dangling over the edge",
        "anchorX": 0.50,
        "anchorY": 0.58,
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.58,
        "viewportScale": 0.90,
        "attachEdge": "top",
        "motionPreset": "sit_edge",
        "faceAnchor": {"eyeCenterX": 0.490, "eyeCenterY": 0.178, "headTopY": 0.088, "faceWidth": 0.145, "neckY": 0.255, "bodyCenterX": 0.485, "bodyCenterY": 0.420},
    },
    "peek_left": {
        "file": "gemini_peek_left_v3_1797328718988.jpg",
        "name": "Peek Left Edge",
        "nameZh": "左侧扒窗探头",
        "description": "Clinging shyly to the left border of a window/screen and peeking rightward",
        "anchorX": 0.36,
        "anchorY": 0.50,
        "targetViewportAnchorX": 0.420,
        "targetViewportAnchorY": 0.52,
        "viewportScale": 0.90,
        "attachEdge": "left",
        "motionPreset": "peek_left",
        "faceAnchor": {"eyeCenterX": 0.392, "eyeCenterY": 0.178, "headTopY": 0.090, "faceWidth": 0.145, "neckY": 0.252, "bodyCenterX": 0.385, "bodyCenterY": 0.425},
    },
    "peek_right": {
        "file": "gemini_peek_right_v3_1797328988375.jpg",
        "name": "Peek Right Edge",
        "nameZh": "右侧扒窗探头",
        "description": "Clinging shyly to the right border of a window/screen and peeking leftward",
        "anchorX": 0.64,
        "anchorY": 0.50,
        "targetViewportAnchorX": 0.580,
        "targetViewportAnchorY": 0.52,
        "viewportScale": 0.90,
        "attachEdge": "right",
        "motionPreset": "peek_right",
        "faceAnchor": {"eyeCenterX": 0.590, "eyeCenterY": 0.188, "headTopY": 0.095, "faceWidth": 0.145, "neckY": 0.262, "bodyCenterX": 0.595, "bodyCenterY": 0.430},
    },
    "peek_top": {
        "file": "peek_top_clean_1797328642318.jpg",
        "name": "Peek Top Edge",
        "nameZh": "趴窗托腮",
        "description": "Resting elbows on top of a window titlebar/taskbar, chin propped in hands",
        "anchorX": 0.50,
        "anchorY": "auto_elbow_flat",
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.740,
        "viewportScale": 0.74,
        "attachEdge": "top",
        "motionPreset": "peek_top",
        "faceAnchor": {"eyeCenterX": 0.510, "eyeCenterY": 0.365, "headTopY": 0.175, "faceWidth": 0.255, "neckY": 0.530, "bodyCenterX": 0.505, "bodyCenterY": 0.690},
    },
    "sleep_curl": {
        "file": "sleep_curl_raw_1797328615732.jpg",
        "name": "Sleep Curl",
        "nameZh": "蜷缩打盹",
        "description": "Curled up like a cozy kitten napping peacefully on a window ledge or taskbar",
        "anchorX": 0.50,
        "anchorY": "auto_sleep_base",
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.880,
        "viewportScale": 0.88,
        "attachEdge": "bottom",
        "motionPreset": "sleep_curl",
        "faceAnchor": {"eyeCenterX": 0.268, "eyeCenterY": 0.405, "headTopY": 0.245, "faceWidth": 0.165, "neckY": 0.500, "bodyCenterX": 0.475, "bodyCenterY": 0.525},
    },
    "grab_dangle": {
        "file": "grab_dangle_raw_1797328582989.jpg",
        "name": "Grab Dangle",
        "nameZh": "拎起晃悠",
        "description": "Lifted gently in mid-air with curled cat paws and flustered blush",
        "anchorX": 0.50,
        "anchorY": 0.23,
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.22,
        "viewportScale": 0.90,
        "attachEdge": "top",
        "motionPreset": "grab_dangle",
        "faceAnchor": {"eyeCenterX": 0.495, "eyeCenterY": 0.178, "headTopY": 0.088, "faceWidth": 0.145, "neckY": 0.252, "bodyCenterX": 0.495, "bodyCenterY": 0.415},
    },
    "float_hover": {
        "file": "gemini_chan_float_hover_v3_1797332780722.jpg",
        "name": "Starlight Hover",
        "nameZh": "星光漂浮",
        "description": "Weightless mid-air starlight hover & free 2D gliding flight across the desktop",
        "anchorX": 0.50,
        "anchorY": 0.50,
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.50,
        "viewportScale": 0.90,
        "attachEdge": "none",
        "motionPreset": "float_hover",
        "faceAnchor": {"eyeCenterX": 0.500, "eyeCenterY": 0.185, "headTopY": 0.090, "faceWidth": 0.145, "neckY": 0.260, "bodyCenterX": 0.485, "bodyCenterY": 0.420},
    },
    "wave_cheer": {
        "file": "gemini_chan_wave_cheer_1797332715226.jpg",
        "name": "Wave Cheer",
        "nameZh": "元气招手",
        "description": "Energetic raised-hand waving and cheering greeting beside the cursor",
        "anchorX": 0.50,
        "anchorY": "auto_foot",
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.905,
        "viewportScale": 0.90,
        "attachEdge": "bottom",
        "motionPreset": "wave_cheer",
        "faceAnchor": {"eyeCenterX": 0.516, "eyeCenterY": 0.178, "headTopY": 0.090, "faceWidth": 0.145, "neckY": 0.255, "bodyCenterX": 0.505, "bodyCenterY": 0.420},
    },
    "tea_snack": {
        "file": "gemini_chan_tea_snack_1797332710802.jpg",
        "name": "Starlight Tea & Snack",
        "nameZh": "喝奶茶吃零食",
        "description": "Holding lavender starry boba milk tea and nibbling a golden star macaron",
        "anchorX": 0.50,
        "anchorY": "auto_foot",
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.905,
        "viewportScale": 0.90,
        "attachEdge": "bottom",
        "motionPreset": "tea_snack",
        "faceAnchor": {"eyeCenterX": 0.495, "eyeCenterY": 0.175, "headTopY": 0.088, "faceWidth": 0.145, "neckY": 0.250, "bodyCenterX": 0.490, "bodyCenterY": 0.415},
    },
    "study_read": {
        "file": "gemini_chan_study_read_1797332712069.jpg",
        "name": "Magic Study Notebook",
        "nameZh": "魔法笔记",
        "description": "Holding an open starry magic notebook and thoughtfully tapping a star pen to cheek",
        "anchorX": 0.50,
        "anchorY": "auto_foot",
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.905,
        "viewportScale": 0.90,
        "attachEdge": "bottom",
        "motionPreset": "study_read",
        "faceAnchor": {"eyeCenterX": 0.495, "eyeCenterY": 0.172, "headTopY": 0.088, "faceWidth": 0.145, "neckY": 0.248, "bodyCenterX": 0.495, "bodyCenterY": 0.415},
    },
    "loli_sit": {
        "file": "gemini_chan_wsit_eyelevel_green_1797339217991.jpg",
        "name": "Loli W-Sit",
        "nameZh": "萝莉坐（鸭子坐）",
        "description": "Sitting cutely in a cozy W-sit flush on a window titlebar or taskbar",
        "anchorX": 0.50,
        "anchorY": "auto_foot",
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.880,
        "viewportScale": 0.86,
        "attachEdge": "bottom",
        "motionPreset": "loli_sit",
        "faceAnchor": {"eyeCenterX": 0.508, "eyeCenterY": 0.252, "headTopY": 0.135, "faceWidth": 0.165, "neckY": 0.355, "bodyCenterX": 0.500, "bodyCenterY": 0.540},
    },
    "loli_sit_barefoot": {
        "file": "gemini_chan_wariza_barefoot_v2_1797339310223.jpg",
        "name": "Barefoot Loli W-Sit",
        "nameZh": "赤足萝莉坐",
        "description": "Sitting barefoot in a starry sheer dress on a window titlebar or taskbar",
        "anchorX": 0.50,
        "anchorY": "auto_foot",
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.880,
        "viewportScale": 0.90,
        "attachEdge": "bottom",
        "motionPreset": "loli_sit_barefoot",
        "faceAnchor": {"eyeCenterX": 0.506, "eyeCenterY": 0.226, "headTopY": 0.115, "faceWidth": 0.180, "neckY": 0.315, "bodyCenterX": 0.505, "bodyCenterY": 0.480},
    },
    "stretch_cat": {
        "file": "gemini_chan_stretch_cat_1797339122478.jpg",
        "name": "Big Cat Stretch",
        "nameZh": "猫猫伸懒腰",
        "description": "Stretching both arms high overhead with a happy closed-eye cat smile",
        "anchorX": 0.50,
        "anchorY": "auto_foot",
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.900,
        "viewportScale": 0.90,
        "attachEdge": "bottom",
        "motionPreset": "stretch_cat",
        "faceAnchor": {"eyeCenterX": 0.490, "eyeCenterY": 0.215, "headTopY": 0.130, "faceWidth": 0.135, "neckY": 0.285, "bodyCenterX": 0.490, "bodyCenterY": 0.440},
    },
    "fly_dash": {
        "file": "gemini_chan_fly_dash_1797339359694.jpg",
        "name": "Starlight Fly Dash",
        "nameZh": "星光疾飞",
        "description": "Dynamic forward-leaning mid-air starlight flight with hair and ribbons streaming in the wind",
        "anchorX": 0.50,
        "anchorY": 0.50,
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.50,
        "viewportScale": 0.90,
        "attachEdge": "none",
        "motionPreset": "fly_dash",
        "faceAnchor": {"eyeCenterX": 0.650, "eyeCenterY": 0.215, "headTopY": 0.110, "faceWidth": 0.130, "neckY": 0.290, "bodyCenterX": 0.560, "bodyCenterY": 0.400},
    },
    "walk_skip": {
        "file": "gemini_chan_walk_skip_right_1797339384064.jpg",
        "name": "Lively Walk Skip",
        "nameZh": "元气漫步",
        "description": "Lively mid-stride skipping walk along the taskbar or window titlebar",
        "anchorX": 0.50,
        "anchorY": "auto_foot",
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.900,
        "viewportScale": 0.90,
        "attachEdge": "bottom",
        "motionPreset": "walk_skip",
        "faceAnchor": {"eyeCenterX": 0.544, "eyeCenterY": 0.176, "headTopY": 0.088, "faceWidth": 0.145, "neckY": 0.250, "bodyCenterX": 0.525, "bodyCenterY": 0.415},
    },
    "sit_edge_barefoot": {
        "file": "gemini_starlight_barefoot_sit_edge_1797341483357.jpg",
        "name": "Barefoot Window Sit",
        "nameZh": "赤足坐窗口顶",
        "description": "Sitting comfortably on a window titlebar in the starry sheer sundress with bare feet dangling",
        "anchorX": 0.50,
        "anchorY": 0.580,
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.580,
        "viewportScale": 0.90,
        "attachEdge": "top",
        "motionPreset": "sit_edge_barefoot",
        "faceAnchor": {"eyeCenterX": 0.488, "eyeCenterY": 0.176, "headTopY": 0.088, "faceWidth": 0.145, "neckY": 0.252, "bodyCenterX": 0.505, "bodyCenterY": 0.415},
    },
    "sit_edge_hoodie": {
        "file": "sit_edge_hoodie_1797341488781.jpg",
        "name": "Hoodie Window Sit",
        "nameZh": "卫衣坐窗口顶",
        "description": "Sitting comfortably on a window titlebar in the Starlight Geek Hoodie and striped socks with legs dangling",
        "anchorX": 0.50,
        "anchorY": 0.580,
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.580,
        "viewportScale": 0.90,
        "attachEdge": "top",
        "motionPreset": "sit_edge_hoodie",
        "faceAnchor": {"eyeCenterX": 0.485, "eyeCenterY": 0.176, "headTopY": 0.088, "faceWidth": 0.145, "neckY": 0.252, "bodyCenterX": 0.500, "bodyCenterY": 0.415},
    },
    "sleep_curl_pajamas": {
        "file": "gemini_chan_sleep_curl_pajamas_1797341482528.jpg",
        "name": "Pajamas Sleep Curl",
        "nameZh": "睡衣蜷缩打盹",
        "description": "Curled up napping peacefully in starry cat pajamas and plush cat slippers on a window ledge or taskbar",
        "anchorX": 0.50,
        "anchorY": "auto_sleep_base",
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.880,
        "viewportScale": 0.88,
        "attachEdge": "bottom",
        "motionPreset": "sleep_curl_pajamas",
        "faceAnchor": {"eyeCenterX": 0.268, "eyeCenterY": 0.405, "headTopY": 0.245, "faceWidth": 0.165, "neckY": 0.500, "bodyCenterX": 0.485, "bodyCenterY": 0.520},
    },
    "tea_snack_maid": {
        "file": "gemini_chan_tea_snack_maid_1797341481082.jpg",
        "name": "Maid Tea & Snack",
        "nameZh": "女仆茶会零食",
        "description": "Holding starry boba milk tea and nibbling a golden star cookie in the Celestial Tea Maid outfit",
        "anchorX": 0.50,
        "anchorY": "auto_foot",
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.905,
        "viewportScale": 0.90,
        "attachEdge": "bottom",
        "motionPreset": "tea_snack_maid",
        "faceAnchor": {"eyeCenterX": 0.495, "eyeCenterY": 0.172, "headTopY": 0.088, "faceWidth": 0.145, "neckY": 0.250, "bodyCenterX": 0.495, "bodyCenterY": 0.415},
    },
    "ceiling_swing": {
        "file": "gemini_ceiling_swing_v2_1797341888828.jpg",
        "name": "Starlight Ceiling Swing",
        "nameZh": "屏幕顶星光秋千",
        "description": "Swinging joyfully from a golden-lavender starry swing anchored flush to the top edge of the monitor",
        "anchorX": 0.50,
        "anchorY": 0.0,
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.0,
        "viewportScale": 0.86,
        "attachEdge": "top",
        "motionPreset": "ceiling_swing",
        "faceAnchor": {"eyeCenterX": 0.525, "eyeCenterY": 0.255, "headTopY": 0.160, "faceWidth": 0.165, "neckY": 0.335, "bodyCenterX": 0.510, "bodyCenterY": 0.490},
    },
    "goofy_tease": {
        "file": "gemini_chan_goofy_tease_v2_1797341886123.jpg",
        "name": "Goofy Tease",
        "nameZh": "搞怪鬼脸",
        "description": "Playful cheeky wink and tongue-out tease pose with peace sign and sassy curled cat tail",
        "anchorX": 0.50,
        "anchorY": "auto_foot",
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.900,
        "viewportScale": 0.90,
        "attachEdge": "bottom",
        "motionPreset": "goofy_tease",
        "faceAnchor": {"eyeCenterX": 0.525, "eyeCenterY": 0.182, "headTopY": 0.085, "faceWidth": 0.155, "neckY": 0.258, "bodyCenterX": 0.505, "bodyCenterY": 0.425},
    },

    # ==================== Wave 12: A. loli_sit (+6 -> 8/8 outfits) ====================
    "loli_sit_cozy_knit": {
        "file": "gemini_chan_wariza_cozy_knit_green_1797348840414.jpg",
        "name": "Cozy Knit Barefoot Loli W-Sit",
        "nameZh": "针织赤足萝莉坐",
        "description": "Sitting barefoot in the Cozy Knit sweater in a cozy W-sit flush on a ledge or taskbar",
        "anchorX": 0.50,
        "anchorY": "auto_foot",
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.880,
        "viewportScale": 0.88,
        "attachEdge": "bottom",
        "motionPreset": "loli_sit",
        "faceAnchor": "auto:loli_sit",
    },
    "loli_sit_hoodie": {
        "file": "gemini_starlight_hoodie_wariza_1797348886707.jpg",
        "name": "Hoodie Loli W-Sit",
        "nameZh": "卫衣萝莉坐",
        "description": "Sitting cutely in the Starlight Geek Hoodie in a cozy W-sit flush on a ledge or taskbar",
        "anchorX": 0.50,
        "anchorY": "auto_foot",
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.880,
        "viewportScale": 0.88,
        "attachEdge": "bottom",
        "motionPreset": "loli_sit",
        "faceAnchor": "auto:loli_sit",
    },
    "loli_sit_pajamas": {
        "file": "gemini_astral_pajamas_wariza_v2_1797348869336.jpg",
        "name": "Pajamas Loli W-Sit",
        "nameZh": "睡衣萝莉坐",
        "description": "Sitting cutely in the Astral Cat Pajamas in a cozy W-sit flush on a ledge or taskbar",
        "anchorX": 0.50,
        "anchorY": "auto_foot",
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.880,
        "viewportScale": 0.88,
        "attachEdge": "bottom",
        "motionPreset": "loli_sit",
        "faceAnchor": "auto:loli_sit",
    },
    "loli_sit_sailor": {
        "file": "gemini_chan_prism_sailor_wariza_1797348837240.jpg",
        "name": "Sailor Loli W-Sit",
        "nameZh": "水手服萝莉坐",
        "description": "Sitting cutely in the Prism Star Sailor uniform in a cozy W-sit flush on a ledge or taskbar",
        "anchorX": 0.50,
        "anchorY": "auto_foot",
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.880,
        "viewportScale": 0.88,
        "attachEdge": "bottom",
        "motionPreset": "loli_sit",
        "faceAnchor": "auto:loli_sit",
    },
    "loli_sit_maid": {
        "file": "gemini_celestial_maid_wariza_1797348830390.jpg",
        "name": "Maid Loli W-Sit",
        "nameZh": "女仆萝莉坐",
        "description": "Sitting cutely in the Celestial Tea Maid outfit in a cozy W-sit flush on a ledge or taskbar",
        "anchorX": 0.50,
        "anchorY": "auto_foot",
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.880,
        "viewportScale": 0.88,
        "attachEdge": "bottom",
        "motionPreset": "loli_sit",
        "faceAnchor": "auto:loli_sit",
    },
    "loli_sit_winter": {
        "file": "gemini_chan_wariza_winter_1797348828415.jpg",
        "name": "Winter Loli W-Sit",
        "nameZh": "冬装萝莉坐",
        "description": "Sitting cutely in the Nebula Fur Winter cloak in a cozy W-sit flush on a ledge or taskbar",
        "anchorX": 0.50,
        "anchorY": "auto_foot",
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.880,
        "viewportScale": 0.88,
        "attachEdge": "bottom",
        "motionPreset": "loli_sit",
        "faceAnchor": "auto:loli_sit",
    },

    # ==================== Wave 12: B. sit_edge (+5 -> 8/8 outfits) ====================
    "sit_edge_cozy_knit": {
        "file": "gemini_chan_sit_cozy_knit_barefoot_1797348858518.jpg",
        "name": "Cozy Knit Barefoot Window Sit",
        "nameZh": "针织赤足坐窗口顶",
        "description": "Sitting on a window titlebar in the Cozy Knit sweater with bare feet dangling",
        "anchorX": 0.50,
        "anchorY": 0.580,
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.580,
        "viewportScale": 0.90,
        "attachEdge": "top",
        "motionPreset": "sit_edge",
        "faceAnchor": "auto:sit_edge",
    },
    "sit_edge_pajamas": {
        "file": "astral_pajamas_sit_edge_1797348852957.jpg",
        "name": "Pajamas Window Sit",
        "nameZh": "睡衣坐窗口顶",
        "description": "Sitting on a window titlebar in the Astral Cat Pajamas with cat slippers dangling",
        "anchorX": 0.50,
        "anchorY": 0.580,
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.580,
        "viewportScale": 0.90,
        "attachEdge": "top",
        "motionPreset": "sit_edge",
        "faceAnchor": "auto:sit_edge",
    },
    "sit_edge_sailor": {
        "file": "prism_sailor_sit_edge_1797348860847.jpg",
        "name": "Sailor Window Sit",
        "nameZh": "水手服坐窗口顶",
        "description": "Sitting on a window titlebar in the Prism Star Sailor uniform with legs dangling",
        "anchorX": 0.50,
        "anchorY": 0.580,
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.580,
        "viewportScale": 0.90,
        "attachEdge": "top",
        "motionPreset": "sit_edge",
        "faceAnchor": "auto:sit_edge",
    },
    "sit_edge_maid": {
        "file": "gemini_celestial_maid_sit_edge_1797348857513.jpg",
        "name": "Maid Window Sit",
        "nameZh": "女仆坐窗口顶",
        "description": "Sitting on a window titlebar in the Celestial Tea Maid outfit with legs dangling",
        "anchorX": 0.50,
        "anchorY": 0.580,
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.580,
        "viewportScale": 0.90,
        "attachEdge": "top",
        "motionPreset": "sit_edge",
        "faceAnchor": "auto:sit_edge",
    },
    "sit_edge_winter": {
        "file": "gemini_nebula_winter_sit_edge_v2_1797348908111.jpg",
        "name": "Winter Window Sit",
        "nameZh": "冬装坐窗口顶",
        "description": "Sitting on a window titlebar in the Nebula Fur Winter cloak with boots dangling",
        "anchorX": 0.50,
        "anchorY": 0.580,
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.580,
        "viewportScale": 0.90,
        "attachEdge": "top",
        "motionPreset": "sit_edge",
        "faceAnchor": "auto:sit_edge",
    },

    # ==================== Wave 12: C. sleep_curl (+6 -> 8/8 outfits) ====================
    "sleep_curl_barefoot": {
        "file": "sleep_curl_starlight_barefoot_1797348928615.jpg",
        "name": "Barefoot Sleep Curl",
        "nameZh": "星纱赤足打盹",
        "description": "Curled up napping peacefully in the Starlight Barefoot sundress",
        "anchorX": 0.50,
        "anchorY": "auto_sleep_base",
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.880,
        "viewportScale": 0.88,
        "attachEdge": "bottom",
        "motionPreset": "sleep_curl",
        "faceAnchor": "auto:sleep_curl",
    },
    "sleep_curl_cozy_knit": {
        "file": "sleep_curl_cozy_knit_barefoot_1797348927209.jpg",
        "name": "Cozy Knit Sleep Curl",
        "nameZh": "针织赤足打盹",
        "description": "Curled up napping peacefully in the Cozy Knit barefoot sweater",
        "anchorX": 0.50,
        "anchorY": "auto_sleep_base",
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.880,
        "viewportScale": 0.88,
        "attachEdge": "bottom",
        "motionPreset": "sleep_curl",
        "faceAnchor": "auto:sleep_curl",
    },
    "sleep_curl_hoodie": {
        "file": "sleep_curl_hoodie_1797348925110.jpg",
        "name": "Hoodie Sleep Curl",
        "nameZh": "卫衣蜷缩打盹",
        "description": "Curled up napping peacefully in the Starlight Geek Hoodie",
        "anchorX": 0.50,
        "anchorY": "auto_sleep_base",
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.880,
        "viewportScale": 0.88,
        "attachEdge": "bottom",
        "motionPreset": "sleep_curl",
        "faceAnchor": "auto:sleep_curl",
    },
    "sleep_curl_sailor": {
        "file": "sleep_curl_prism_sailor_1797348929526.jpg",
        "name": "Sailor Sleep Curl",
        "nameZh": "水手服蜷缩打盹",
        "description": "Curled up napping peacefully in the Prism Star Sailor uniform",
        "anchorX": 0.50,
        "anchorY": "auto_sleep_base",
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.880,
        "viewportScale": 0.88,
        "attachEdge": "bottom",
        "motionPreset": "sleep_curl",
        "faceAnchor": "auto:sleep_curl",
    },
    "sleep_curl_maid": {
        "file": "sleep_curl_celestial_maid_1797348961307.jpg",
        "name": "Maid Sleep Curl",
        "nameZh": "女仆蜷缩打盹",
        "description": "Curled up napping peacefully in the Celestial Tea Maid outfit",
        "anchorX": 0.50,
        "anchorY": "auto_sleep_base",
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.880,
        "viewportScale": 0.88,
        "attachEdge": "bottom",
        "motionPreset": "sleep_curl",
        "faceAnchor": "auto:sleep_curl",
    },
    "sleep_curl_winter": {
        "file": "sleep_curl_nebula_winter_1797348965621.jpg",
        "name": "Winter Sleep Curl",
        "nameZh": "冬装蜷缩打盹",
        "description": "Curled up napping peacefully in the warm Nebula Fur Winter cloak",
        "anchorX": 0.50,
        "anchorY": "auto_sleep_base",
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.880,
        "viewportScale": 0.88,
        "attachEdge": "bottom",
        "motionPreset": "sleep_curl",
        "faceAnchor": "auto:sleep_curl",
    },

    # ==================== Wave 12: D. ceiling_swing (+7 -> 8/8 outfits) ====================
    "ceiling_swing_barefoot": {
        "file": "starlight_barefoot_ceiling_swing_1797348964710.jpg",
        "name": "Barefoot Ceiling Swing",
        "nameZh": "星纱赤足荡秋千",
        "description": "Swinging joyfully from the top of the monitor in the Starlight Barefoot sundress",
        "anchorX": 0.50,
        "anchorY": 0.0,
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.0,
        "viewportScale": 0.86,
        "attachEdge": "top",
        "motionPreset": "ceiling_swing",
        "faceAnchor": "auto:ceiling_swing",
    },
    "ceiling_swing_cozy_knit": {
        "file": "cozy_knit_barefoot_ceiling_swing_1797348963081.jpg",
        "name": "Cozy Knit Ceiling Swing",
        "nameZh": "针织赤足荡秋千",
        "description": "Swinging joyfully from the top of the monitor in the Cozy Knit barefoot sweater",
        "anchorX": 0.50,
        "anchorY": 0.0,
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.0,
        "viewportScale": 0.86,
        "attachEdge": "top",
        "motionPreset": "ceiling_swing",
        "faceAnchor": "auto:ceiling_swing",
    },
    "ceiling_swing_hoodie": {
        "file": "starlight_hoodie_ceiling_swing_1797348966189.jpg",
        "name": "Hoodie Ceiling Swing",
        "nameZh": "卫衣荡秋千",
        "description": "Swinging joyfully from the top of the monitor in the Starlight Geek Hoodie",
        "anchorX": 0.50,
        "anchorY": 0.0,
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.0,
        "viewportScale": 0.86,
        "attachEdge": "top",
        "motionPreset": "ceiling_swing",
        "faceAnchor": "auto:ceiling_swing",
    },
    "ceiling_swing_pajamas": {
        "file": "astral_pajamas_ceiling_swing_1797348999977.jpg",
        "name": "Pajamas Ceiling Swing",
        "nameZh": "睡衣荡秋千",
        "description": "Swinging joyfully from the top of the monitor in the Astral Cat Pajamas",
        "anchorX": 0.50,
        "anchorY": 0.0,
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.0,
        "viewportScale": 0.86,
        "attachEdge": "top",
        "motionPreset": "ceiling_swing",
        "faceAnchor": "auto:ceiling_swing",
    },
    "ceiling_swing_sailor": {
        "file": "prism_sailor_ceiling_swing_1797349001360.jpg",
        "name": "Sailor Ceiling Swing",
        "nameZh": "水手服荡秋千",
        "description": "Swinging joyfully from the top of the monitor in the Prism Star Sailor uniform",
        "anchorX": 0.50,
        "anchorY": 0.0,
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.0,
        "viewportScale": 0.86,
        "attachEdge": "top",
        "motionPreset": "ceiling_swing",
        "faceAnchor": "auto:ceiling_swing",
    },
    "ceiling_swing_maid": {
        "file": "celestial_maid_ceiling_swing_v2_1797349079498.jpg",
        "name": "Maid Ceiling Swing",
        "nameZh": "女仆荡秋千",
        "description": "Swinging joyfully from the top of the monitor in the Celestial Tea Maid outfit",
        "anchorX": 0.50,
        "anchorY": 0.0,
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.0,
        "viewportScale": 0.86,
        "attachEdge": "top",
        "motionPreset": "ceiling_swing",
        "faceAnchor": "auto:ceiling_swing",
    },
    "ceiling_swing_winter": {
        "file": "nebula_winter_ceiling_swing_1797349005703.jpg",
        "name": "Winter Ceiling Swing",
        "nameZh": "冬装荡秋千",
        "description": "Swinging joyfully from the top of the monitor in the Nebula Fur Winter cloak",
        "anchorX": 0.50,
        "anchorY": 0.0,
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.0,
        "viewportScale": 0.86,
        "attachEdge": "top",
        "motionPreset": "ceiling_swing",
        "faceAnchor": "auto:ceiling_swing",
    },

    # ==================== Wave 12: E. goofy_tease (+7 -> 8/8 outfits) ====================
    "goofy_tease_barefoot": {
        "file": "gemini_starlight_barefoot_goofy_tease_1797349035197.jpg",
        "name": "Barefoot Goofy Tease",
        "nameZh": "星纱赤足搞怪",
        "description": "Cheeky wink and tongue-out tease pose in the Starlight Barefoot sundress",
        "anchorX": 0.50,
        "anchorY": "auto_foot",
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.900,
        "viewportScale": 0.90,
        "attachEdge": "bottom",
        "motionPreset": "goofy_tease",
        "faceAnchor": "auto:goofy_tease",
    },
    "goofy_tease_cozy_knit": {
        "file": "gemini_cozy_knit_barefoot_goofy_tease_1797349033278.jpg",
        "name": "Cozy Knit Goofy Tease",
        "nameZh": "针织赤足搞怪",
        "description": "Cheeky wink and tongue-out tease pose in the Cozy Knit barefoot sweater",
        "anchorX": 0.50,
        "anchorY": "auto_foot",
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.900,
        "viewportScale": 0.90,
        "attachEdge": "bottom",
        "motionPreset": "goofy_tease",
        "faceAnchor": "auto:goofy_tease",
    },
    "goofy_tease_hoodie": {
        "file": "gemini_chan_starlight_hoodie_goofy_tease_1797349036065.jpg",
        "name": "Hoodie Goofy Tease",
        "nameZh": "卫衣搞怪鬼脸",
        "description": "Cheeky wink and tongue-out tease pose in the Starlight Geek Hoodie",
        "anchorX": 0.50,
        "anchorY": "auto_foot",
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.900,
        "viewportScale": 0.90,
        "attachEdge": "bottom",
        "motionPreset": "goofy_tease",
        "faceAnchor": "auto:goofy_tease",
    },
    "goofy_tease_pajamas": {
        "file": "gemini_chan_astral_pajamas_goofy_tease_1797349032394.jpg",
        "name": "Pajamas Goofy Tease",
        "nameZh": "睡衣搞怪鬼脸",
        "description": "Cheeky wink and tongue-out tease pose in the Astral Cat Pajamas",
        "anchorX": 0.50,
        "anchorY": "auto_foot",
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.900,
        "viewportScale": 0.90,
        "attachEdge": "bottom",
        "motionPreset": "goofy_tease",
        "faceAnchor": "auto:goofy_tease",
    },
    "goofy_tease_sailor": {
        "file": "prism_sailor_goofy_tease_1797349168065.jpg",
        "name": "Sailor Goofy Tease",
        "nameZh": "水手服搞怪鬼脸",
        "description": "Cheeky wink and tongue-out tease pose in the Prism Star Sailor uniform",
        "anchorX": 0.50,
        "anchorY": "auto_foot",
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.900,
        "viewportScale": 0.90,
        "attachEdge": "bottom",
        "motionPreset": "goofy_tease",
        "faceAnchor": "auto:goofy_tease",
    },
    "goofy_tease_maid": {
        "file": "celestial_maid_goofy_tease_1797349080053.jpg",
        "name": "Maid Goofy Tease",
        "nameZh": "女仆搞怪鬼脸",
        "description": "Cheeky wink and tongue-out tease pose in the Celestial Tea Maid outfit",
        "anchorX": 0.50,
        "anchorY": "auto_foot",
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.900,
        "viewportScale": 0.90,
        "attachEdge": "bottom",
        "motionPreset": "goofy_tease",
        "faceAnchor": "auto:goofy_tease",
    },
    "goofy_tease_winter": {
        "file": "gemini_nebula_winter_goofy_tease_1797349075145.jpg",
        "name": "Winter Goofy Tease",
        "nameZh": "冬装搞怪鬼脸",
        "description": "Cheeky wink and tongue-out tease pose in the Nebula Fur Winter cloak",
        "anchorX": 0.50,
        "anchorY": "auto_foot",
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.900,
        "viewportScale": 0.90,
        "attachEdge": "bottom",
        "motionPreset": "goofy_tease",
        "faceAnchor": "auto:goofy_tease",
    },

    # ==================== Wave 12: F. fly_dash (+7 -> 8/8 outfits) ====================
    "fly_dash_barefoot": {
        "file": "starlight_barefoot_fly_dash_1797349083964.jpg",
        "name": "Barefoot Fly Dash",
        "nameZh": "星纱赤足疾飞",
        "description": "Graceful mid-air starlight gliding flight in the Starlight Barefoot sundress",
        "anchorX": 0.50,
        "anchorY": 0.50,
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.50,
        "viewportScale": 0.90,
        "attachEdge": "none",
        "motionPreset": "fly_dash",
        "faceAnchor": "auto:fly_dash",
    },
    "fly_dash_cozy_knit": {
        "file": "cozy_knit_barefoot_fly_dash_1797349159230.jpg",
        "name": "Cozy Knit Fly Dash",
        "nameZh": "针织赤足疾飞",
        "description": "Graceful mid-air starlight gliding flight in the Cozy Knit barefoot sweater",
        "anchorX": 0.50,
        "anchorY": 0.50,
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.50,
        "viewportScale": 0.90,
        "attachEdge": "none",
        "motionPreset": "fly_dash",
        "faceAnchor": "auto:fly_dash",
    },
    "fly_dash_hoodie": {
        "file": "starlight_hoodie_fly_dash_1797349115358.jpg",
        "name": "Hoodie Fly Dash",
        "nameZh": "卫衣星光疾飞",
        "description": "Graceful mid-air starlight gliding flight in the Starlight Geek Hoodie",
        "anchorX": 0.50,
        "anchorY": 0.50,
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.50,
        "viewportScale": 0.90,
        "attachEdge": "none",
        "motionPreset": "fly_dash",
        "faceAnchor": "auto:fly_dash",
    },
    "fly_dash_pajamas": {
        "file": "gemini_chan_astral_pajamas_fly_dash_1797349120481.jpg",
        "name": "Pajamas Fly Dash",
        "nameZh": "睡衣星光疾飞",
        "description": "Graceful mid-air starlight gliding flight in the Astral Cat Pajamas",
        "anchorX": 0.50,
        "anchorY": 0.50,
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.50,
        "viewportScale": 0.90,
        "attachEdge": "none",
        "motionPreset": "fly_dash",
        "faceAnchor": "auto:fly_dash",
    },
    "fly_dash_sailor": {
        "file": "prism_sailor_fly_dash_1797349118224.jpg",
        "name": "Sailor Fly Dash",
        "nameZh": "水手服疾飞",
        "description": "Graceful mid-air starlight gliding flight in the Prism Star Sailor uniform",
        "anchorX": 0.50,
        "anchorY": 0.50,
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.50,
        "viewportScale": 0.90,
        "attachEdge": "none",
        "motionPreset": "fly_dash",
        "faceAnchor": "auto:fly_dash",
    },
    "fly_dash_maid": {
        "file": "celestial_maid_fly_dash_1797349123768.jpg",
        "name": "Maid Fly Dash",
        "nameZh": "女仆星光疾飞",
        "description": "Graceful mid-air starlight gliding flight in the Celestial Tea Maid outfit",
        "anchorX": 0.50,
        "anchorY": 0.50,
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.50,
        "viewportScale": 0.90,
        "attachEdge": "none",
        "motionPreset": "fly_dash",
        "faceAnchor": "auto:fly_dash",
    },
    "fly_dash_winter": {
        "file": "gemini_nebula_winter_fly_dash_1797349119274.jpg",
        "name": "Winter Fly Dash",
        "nameZh": "冬装星光疾飞",
        "description": "Graceful mid-air starlight gliding flight in the Nebula Fur Winter cloak",
        "anchorX": 0.50,
        "anchorY": 0.50,
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.50,
        "viewportScale": 0.90,
        "attachEdge": "none",
        "motionPreset": "fly_dash",
        "faceAnchor": "auto:fly_dash",
    },

    # ==================== Wave 12: G. grab_dangle (+7 -> 8/8 outfits) ====================
    "grab_dangle_barefoot": {
        "file": "starlight_barefoot_grab_dangle_v2_1797349258463.jpg",
        "name": "Barefoot Grab Dangle",
        "nameZh": "星纱赤足拎起",
        "description": "Gently lifted in mid-air in the Starlight Barefoot sundress",
        "anchorX": 0.50,
        "anchorY": 0.23,
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.22,
        "viewportScale": 0.90,
        "attachEdge": "top",
        "motionPreset": "grab_dangle",
        "faceAnchor": "auto:grab_dangle",
    },
    "grab_dangle_cozy_knit": {
        "file": "cozy_knit_barefoot_grab_dangle_v3_1797349342069.jpg",
        "name": "Cozy Knit Grab Dangle",
        "nameZh": "针织赤足拎起",
        "description": "Gently lifted in mid-air in the Cozy Knit barefoot sweater",
        "anchorX": 0.50,
        "anchorY": 0.23,
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.22,
        "viewportScale": 0.90,
        "attachEdge": "top",
        "motionPreset": "grab_dangle",
        "faceAnchor": "auto:grab_dangle",
    },
    "grab_dangle_hoodie": {
        "file": "starlight_hoodie_grab_dangle_1797349211182.jpg",
        "name": "Hoodie Grab Dangle",
        "nameZh": "卫衣拎起晃悠",
        "description": "Gently lifted in mid-air in the Starlight Geek Hoodie",
        "anchorX": 0.50,
        "anchorY": 0.23,
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.22,
        "viewportScale": 0.90,
        "attachEdge": "top",
        "motionPreset": "grab_dangle",
        "faceAnchor": "auto:grab_dangle",
    },
    "grab_dangle_pajamas": {
        "file": "astral_pajamas_grab_dangle_final_1797349273696.jpg",
        "name": "Pajamas Grab Dangle",
        "nameZh": "睡衣拎起晃悠",
        "description": "Gently lifted in mid-air in the Astral Cat Pajamas",
        "anchorX": 0.50,
        "anchorY": 0.23,
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.22,
        "viewportScale": 0.90,
        "attachEdge": "top",
        "motionPreset": "grab_dangle",
        "faceAnchor": "auto:grab_dangle",
    },
    "grab_dangle_sailor": {
        "file": "prism_sailor_grab_dangle_fixed_1797349318766.jpg",
        "name": "Sailor Grab Dangle",
        "nameZh": "水手服拎起晃悠",
        "description": "Gently lifted in mid-air in the Prism Star Sailor uniform",
        "anchorX": 0.50,
        "anchorY": 0.23,
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.22,
        "viewportScale": 0.90,
        "attachEdge": "top",
        "motionPreset": "grab_dangle",
        "faceAnchor": "auto:grab_dangle",
    },
    "grab_dangle_maid": {
        "file": "celestial_maid_grab_dangle_v2_1797349324083.jpg",
        "name": "Maid Grab Dangle",
        "nameZh": "女仆拎起晃悠",
        "description": "Gently lifted in mid-air in the Celestial Tea Maid outfit",
        "anchorX": 0.50,
        "anchorY": 0.23,
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.22,
        "viewportScale": 0.90,
        "attachEdge": "top",
        "motionPreset": "grab_dangle",
        "faceAnchor": "auto:grab_dangle",
    },
    "grab_dangle_winter": {
        "file": "gemini_nebula_winter_grab_dangle_v2_1797349328237.jpg",
        "name": "Winter Grab Dangle",
        "nameZh": "冬装拎起晃悠",
        "description": "Gently lifted in mid-air in the Nebula Fur Winter cloak",
        "anchorX": 0.50,
        "anchorY": 0.23,
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.22,
        "viewportScale": 0.90,
        "attachEdge": "top",
        "motionPreset": "grab_dangle",
        "faceAnchor": "auto:grab_dangle",
    },

    # ==================== Wave 12: H. stretch_cat (+7 -> 8/8 outfits) ====================
    "stretch_cat_barefoot": {
        "file": "gemini_starlight_barefoot_stretch_cat_1797349383406.jpg",
        "name": "Barefoot Cat Stretch",
        "nameZh": "星纱赤足伸懒腰",
        "description": "Stretching both arms high overhead in the Starlight Barefoot sundress",
        "anchorX": 0.50,
        "anchorY": "auto_foot",
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.900,
        "viewportScale": 0.90,
        "attachEdge": "bottom",
        "motionPreset": "stretch_cat",
        "faceAnchor": "auto:stretch_cat",
    },
    "stretch_cat_cozy_knit": {
        "file": "gemini_cozy_knit_stretch_cat_1797349377984.jpg",
        "name": "Cozy Knit Cat Stretch",
        "nameZh": "针织赤足伸懒腰",
        "description": "Stretching both arms high overhead in the Cozy Knit barefoot sweater",
        "anchorX": 0.50,
        "anchorY": "auto_foot",
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.900,
        "viewportScale": 0.90,
        "attachEdge": "bottom",
        "motionPreset": "stretch_cat",
        "faceAnchor": "auto:stretch_cat",
    },
    "stretch_cat_hoodie": {
        "file": "starlight_hoodie_stretch_cat_1797349377294.jpg",
        "name": "Hoodie Cat Stretch",
        "nameZh": "卫衣伸懒腰",
        "description": "Stretching both arms high overhead in the Starlight Geek Hoodie",
        "anchorX": 0.50,
        "anchorY": "auto_foot",
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.900,
        "viewportScale": 0.90,
        "attachEdge": "bottom",
        "motionPreset": "stretch_cat",
        "faceAnchor": "auto:stretch_cat",
    },
    "stretch_cat_pajamas": {
        "file": "gemini_astral_pajamas_stretch_cat_1797349377700.jpg",
        "name": "Pajamas Cat Stretch",
        "nameZh": "睡衣伸懒腰",
        "description": "Stretching both arms high overhead in the Astral Cat Pajamas",
        "anchorX": 0.50,
        "anchorY": "auto_foot",
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.900,
        "viewportScale": 0.90,
        "attachEdge": "bottom",
        "motionPreset": "stretch_cat",
        "faceAnchor": "auto:stretch_cat",
    },
    "stretch_cat_sailor": {
        "file": "gemini_prism_sailor_stretch_cat_1797349550508.jpg",
        "name": "Sailor Cat Stretch",
        "nameZh": "水手服伸懒腰",
        "description": "Stretching both arms high overhead in the Prism Star Sailor uniform",
        "anchorX": 0.50,
        "anchorY": "auto_foot",
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.900,
        "viewportScale": 0.90,
        "attachEdge": "bottom",
        "motionPreset": "stretch_cat",
        "faceAnchor": "auto:stretch_cat",
    },
    "stretch_cat_maid": {
        "file": "gemini_chan_celestial_maid_stretch_cat_1797349451159.jpg",
        "name": "Maid Cat Stretch",
        "nameZh": "女仆伸懒腰",
        "description": "Stretching both arms high overhead in the Celestial Tea Maid outfit",
        "anchorX": 0.50,
        "anchorY": "auto_foot",
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.900,
        "viewportScale": 0.90,
        "attachEdge": "bottom",
        "motionPreset": "stretch_cat",
        "faceAnchor": "auto:stretch_cat",
    },
    "stretch_cat_winter": {
        "file": "gemini_nebula_winter_stretch_cat_1797349433962.jpg",
        "name": "Winter Cat Stretch",
        "nameZh": "冬装伸懒腰",
        "description": "Stretching both arms high overhead in the Nebula Fur Winter cloak",
        "anchorX": 0.50,
        "anchorY": "auto_foot",
        "targetViewportAnchorX": 0.50,
        "targetViewportAnchorY": 0.900,
        "viewportScale": 0.90,
        "attachEdge": "bottom",
        "motionPreset": "stretch_cat",
        "faceAnchor": "auto:stretch_cat",
    },
}


def dilate_mask(mask_bool: np.ndarray, radius: int) -> np.ndarray:
    """Fast square/disc binary dilation via PIL MaxFilter."""
    if radius <= 0:
        return mask_bool
    img = Image.fromarray((mask_bool.astype(np.uint8) * 255), mode="L")
    img = img.filter(ImageFilter.MaxFilter(size=radius * 2 + 1))
    return np.asarray(img, dtype=np.uint8) > 127


def blur_channel(arr: np.ndarray, radius: float) -> np.ndarray:
    """Gaussian blur on a float32 [0..1] 2D image via PIL."""
    u8 = np.clip(np.round(arr * 255.0), 0, 255).astype(np.uint8)
    blurred = Image.fromarray(u8, mode="L").filter(ImageFilter.GaussianBlur(radius=radius))
    return np.asarray(blurred, dtype=np.float32) / 255.0


def remove_tiny_speckles(alpha: np.ndarray, min_area: int = 24) -> np.ndarray:
    """Drop tiny isolated JPEG dust islands while keeping main body and real floating stars."""
    mask = alpha > 0.04
    if scipy_label is not None:
        labeled, num = scipy_label(mask)
        if num == 0:
            return np.zeros_like(alpha)
        counts = np.bincount(labeled.ravel())
        keep_ids = counts >= min_area
        keep_ids[0] = False
        keep = keep_ids[labeled]
        return np.where(keep, alpha, 0.0)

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
    and boundary green-spill neutralization (`maxEdgeGreenExcess = 0.00/255`).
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

    boundary_halo = dilate_mask(alpha < 0.96, radius=4)
    cap_g = np.maximum(ur, ub) * 0.95
    ug_despilled = np.where(boundary_halo, np.minimum(ug, cap_g), ug)
    mint_cap = np.minimum(ug_despilled, ur + 0.52 * np.maximum(0.0, ub - ur) + 0.04)
    is_mint_bleed = boundary_halo & (ug_despilled > ur + 0.11) & (ug_despilled > ub * 0.74)
    ug_despilled = np.where(is_mint_bleed, mint_cap, ug_despilled)

    solid_mask = ((alpha >= 0.92) & (g_excess < 0.035)).astype(np.float32)
    w_blur = blur_channel(solid_mask, radius=2.2)
    r_ext = blur_channel(ur * solid_mask, radius=2.2) / np.maximum(w_blur, 1e-4)
    g_ext = blur_channel(ug_despilled * solid_mask, radius=2.2) / np.maximum(w_blur, 1e-4)
    b_ext = blur_channel(ub * solid_mask, radius=2.2) / np.maximum(w_blur, 1e-4)
    r_ext = np.clip(r_ext, 0.0, 1.0)
    g_ext = np.clip(np.minimum(g_ext, np.maximum(r_ext, b_ext) * 0.95), 0.0, 1.0)
    b_ext = np.clip(b_ext, 0.0, 1.0)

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
        "opaqueRatio": round(float(np.mean(rgba_u8[..., 3] > 200)), 4),
        "maxEdgeGreenExcess255": round(max_edge_g_excess, 2),
        "topRowOpaquePx": int(np.sum(rgba_u8[0, :, 3] >= 64)),
    }
    return Image.fromarray(rgba_u8, mode="RGBA"), stats


def measure_face_anchor(rgba_img: Image.Image, family: str) -> dict[str, float]:
    """
    Measures accurate `faceAnchor` landmarks on Gemini-chan RGBA poses by localizing her
    heterochromatic eyes (ruby-pink left eye + amber-gold right eye) & facial skin band
    within a clean family-guided search window.
    """
    prior = dict(FAMILY_FACE_PRIORS.get(family, FAMILY_FACE_PRIORS["sit_edge"]))
    arr = np.asarray(rgba_img, dtype=np.float32)
    h, w, _ = arr.shape
    r, g, b, a = arr[..., 0], arr[..., 1], arr[..., 2], arr[..., 3]
    vis = a >= 128

    # Search window centered around the family prior (prevents false hits on red/gold clothing or pink cat-ear interiors)
    px, py = prior["eyeCenterX"], prior["eyeCenterY"]
    rad_x = 0.16 if family != "fly_dash" else 0.22
    rad_y = 0.055 if family == "goofy_tease" else (0.11 if family != "sleep_curl" else 0.14)
    x0 = max(0, int((px - rad_x) * w))
    x1 = min(w, int((px + rad_x) * w))
    y0 = max(0, int((py - rad_y) * h))
    y1 = min(h, int((py + rad_y) * h))

    roi_vis = np.zeros_like(vis)
    roi_vis[y0:y1, x0:x1] = True
    roi_vis &= vis

    ruby = roi_vis & (r > 150) & (g < 108) & (b > 68) & ((r - g) > 62)
    gold = roi_vis & (r > 170) & (g > 108) & (b < 96) & ((r - b) > 78) & ((g - b) > 36)
    skin = roi_vis & (r > 212) & (g > 172) & (b > 152) & ((r - b) > 12) & ((r - g) < 55) & (g > b + 4)

    ry, rx = np.where(ruby)
    gy, gx = np.where(gold)

    eye_x = prior["eyeCenterX"]
    eye_y = prior["eyeCenterY"]
    fw = prior["faceWidth"]

    # Both heterochromatic eyes found -> gold-standard midpoint & interocular scale!
    if family != "goofy_tease" and rx.size >= 8 and gx.size >= 8:
        rx_m, ry_m = float(np.median(rx)) / w, float(np.median(ry)) / h
        gx_m, gy_m = float(np.median(gx)) / w, float(np.median(gy)) / h
        sep = gx_m - rx_m
        if 0.032 <= sep <= 0.16 and abs(gy_m - ry_m) <= 0.055:
            eye_x = (rx_m + gx_m) * 0.5
            eye_y = (ry_m + gy_m) * 0.5
            fw = float(np.clip(sep * 2.18, prior["faceWidth"] * 0.80, prior["faceWidth"] * 1.25))
    elif rx.size >= 8 and family == "goofy_tease":
        # Goofy tease winks her gold eye, so anchor strictly from her open ruby left eye (x in [0.43..0.53])!
        eye_mask = ruby & (np.arange(w)[None, :] >= int(0.43 * w)) & (np.arange(w)[None, :] <= int(0.53 * w))
        ery, erx = np.where(eye_mask)
        if erx.size >= 8:
            rx_m, ry_m = float(np.median(erx)) / w, float(np.median(ery)) / h
            eye_x = float(np.clip(rx_m + fw * 0.22, 0.48, 0.55))
            eye_y = float(np.clip(ry_m, 0.155, 0.21))
    elif gx.size >= 8 and family != "sleep_curl":
        gx_m, gy_m = float(np.median(gx)) / w, float(np.median(gy)) / h
        eye_x = gx_m - fw * 0.23
        eye_y = gy_m
    else:
        # Closed-eye poses (sleep_curl / stretch_cat): anchor cleanly from upper facial skin centroid
        sy, sx = np.where(skin)
        if sx.size >= 60:
            skin_cx = float(np.median(sx)) / w
            skin_top = float(np.percentile(sy, 15)) / h
            skin_bot = float(np.percentile(sy, 88)) / h
            if abs(skin_cx - prior["eyeCenterX"]) <= 0.08:
                eye_x = skin_cx
            est_ey = skin_top + (skin_bot - skin_top) * 0.42
            if abs(est_ey - prior["eyeCenterY"]) <= 0.07:
                eye_y = est_ey

    dx = eye_x - prior["eyeCenterX"]
    dy = eye_y - prior["eyeCenterY"]
    scale_ratio = fw / max(0.05, prior["faceWidth"])

    head_top_y = float(np.clip(eye_y - (prior["eyeCenterY"] - prior["headTopY"]) * scale_ratio, 0.03, 0.45))
    neck_y = float(np.clip(eye_y + (prior["neckY"] - prior["eyeCenterY"]) * scale_ratio, eye_y + 0.04, 0.72))
    body_cx = float(np.clip(prior["bodyCenterX"] + dx * 0.55, 0.15, 0.85))
    body_cy = float(np.clip(prior["bodyCenterY"] + dy * 0.65, neck_y + 0.04, 0.80))

    return {
        "eyeCenterX": round(eye_x, 3),
        "eyeCenterY": round(eye_y, 3),
        "headTopY": round(head_top_y, 3),
        "faceWidth": round(fw, 3),
        "neckY": round(neck_y, 3),
        "bodyCenterX": round(body_cx, 3),
        "bodyCenterY": round(body_cy, 3),
    }


def measure_flush_anchor(rgba_img: Image.Image, mode: str) -> float:
    """Measure pixel-exact flush cut line or flat baseline from the extracted RGBA alpha channel."""
    a = np.asarray(rgba_img)[..., 3]
    h, w = a.shape
    if mode in ("auto_cut_left", "auto_cut_right"):
        edges = []
        for y in range(int(h * 0.25), int(h * 0.56)):
            xs = np.where(a[y] >= 128)[0]
            if xs.size:
                edges.append(int(xs[0]) if mode == "auto_cut_left" else int(xs[-1]))
        if edges:
            vals, counts = np.unique(np.array(edges), return_counts=True)
            best_col = int(vals[int(np.argmax(counts))])
            return round(best_col / w, 4)
        return 0.26 if mode == "auto_cut_left" else 0.72
    if mode == "auto_elbow_flat":
        rows = []
        for x in range(int(w * 0.30), int(w * 0.70)):
            ys = np.where(a[:, x] >= 128)[0]
            if ys.size:
                rows.append(int(ys[-1]))
        if rows:
            vals, counts = np.unique(np.array(rows), return_counts=True)
            best_row = int(vals[int(np.argmax(counts))])
            return round(best_row / h, 4)
        return 0.838
    if mode == "auto_sleep_base":
        rows = []
        for x in range(int(w * 0.18), int(w * 0.92)):
            ys = np.where(a[:, x] >= 128)[0]
            if ys.size:
                rows.append(int(ys[-1]))
        if rows:
            return round(float(np.percentile(rows, 75)) / h, 4)
        return 0.735
    return 0.5


def composite_on_bg(rgba: Image.Image, bg_rgb: tuple[int, int, int]) -> Image.Image:
    bg = Image.new("RGBA", rgba.size, (*bg_rgb, 255))
    return Image.alpha_composite(bg, rgba).convert("RGB")


def build_all(src_dir: Path, out_dir: Path, qa_dir: Path | None = None, skip_existing: bool = False) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    poses_manifest: dict[str, Any] = {
        "version": 2,
        "characterId": "ai-gemini",
        "poses": {},
    }

    built_images: dict[str, Image.Image] = {}
    max_green_all = 0.0

    for pose_id, spec in POSE_SOURCES.items():
        src_path = src_dir / spec["file"]
        out_png = out_dir / f"{pose_id}.png"

        if skip_existing and out_png.exists():
            rgba_img = Image.open(out_png).convert("RGBA")
            arr = np.asarray(rgba_img)
            h, w = arr.shape[:2]
            vis = arr[..., 3] >= 16
            ys, xs = np.where(vis)
            bbox = {
                "x": int(xs.min()) if xs.size else 0,
                "y": int(ys.min()) if ys.size else 0,
                "w": int(xs.max() - xs.min() + 1) if xs.size else w,
                "h": int(ys.max() - ys.min() + 1) if ys.size else h,
            }
            semi_vis = (arr[..., 3] >= 8) & (arr[..., 3] < 245)
            max_g = (
                float(np.max(arr[semi_vis, 1].astype(np.float32) - np.maximum(arr[semi_vis, 0], arr[semi_vis, 2]).astype(np.float32)))
                if np.any(semi_vis)
                else 0.0
            )
            stats = {
                "width": w,
                "height": h,
                "bbox": bbox,
                "maxEdgeGreenExcess255": round(max(0.0, max_g), 2),
                "topRowOpaquePx": int(np.sum(arr[0, :, 3] >= 64)),
            }
        else:
            if not src_path.exists():
                raise FileNotFoundError(f"Missing source pose image for {pose_id}: {src_path}")
            raw_img = Image.open(src_path).convert("RGB")
            rgba_img, stats = chroma_key_rgba(raw_img)
            rgba_img.save(out_png, format="PNG", optimize=True)

        built_images[pose_id] = rgba_img
        max_green_all = max(max_green_all, stats["maxEdgeGreenExcess255"])

        w, h = stats["width"], stats["height"]
        bbox = stats["bbox"]
        raw_ax = spec["anchorX"]
        anchor_x = measure_flush_anchor(rgba_img, raw_ax) if isinstance(raw_ax, str) else raw_ax
        raw_ay = spec["anchorY"]
        if raw_ay == "auto_foot":
            anchor_y = round((bbox["y"] + bbox["h"]) / h, 4)
        elif isinstance(raw_ay, str):
            anchor_y = measure_flush_anchor(rgba_img, raw_ay)
        else:
            anchor_y = raw_ay

        raw_fa = spec["faceAnchor"]
        if isinstance(raw_fa, str) and raw_fa.startswith("auto:"):
            face_anchor = measure_face_anchor(rgba_img, raw_fa.split(":", 1)[1])
        else:
            face_anchor = raw_fa

        poses_manifest["poses"][pose_id] = {
            "id": pose_id,
            "name": spec["name"],
            "nameZh": spec["nameZh"],
            "description": spec["description"],
            "src": f"./characters/ai-gemini/poses/{pose_id}.png",
            "width": w,
            "height": h,
            "bbox": bbox,
            "anchor": {
                "x": anchor_x,
                "y": anchor_y,
            },
            "viewport": {
                "anchorX": spec["targetViewportAnchorX"],
                "anchorY": spec["targetViewportAnchorY"],
                "scale": spec["viewportScale"],
            },
            "attachEdge": spec["attachEdge"],
            "motionPreset": spec["motionPreset"],
            "faceAnchor": face_anchor,
        }
        extra = f" topRowPx={stats['topRowOpaquePx']}" if pose_id.startswith("ceiling_swing") else ""
        print(
            f"[ok] {pose_id:24s} -> {out_png.name:28s} "
            f"{w}x{h} a=({anchor_x:.3f},{anchor_y:.3f})->vp({spec['targetViewportAnchorX']:.3f},{spec['targetViewportAnchorY']:.3f}) "
            f"g={stats['maxEdgeGreenExcess255']:.2f}/255{extra}"
        )

    manifest_path = out_dir / "poses.json"
    manifest_path.write_text(
        json.dumps(poses_manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"[ok] wrote {manifest_path} ({len(poses_manifest['poses'])} poses, maxEdgeGreenExcess={max_green_all:.2f}/255)")

    if qa_dir is not None:
        qa_dir.mkdir(parents=True, exist_ok=True)
        generate_wave12_qa_sheets(built_images, poses_manifest["poses"], qa_dir)


def generate_wave12_qa_sheets(
    images: dict[str, Image.Image],
    manifest_poses: dict[str, Any],
    qa_dir: Path,
) -> None:
    """Generate Wave 12 contact sheets for all 52 new poses on white & dark + faceAnchor crosshairs."""
    wave12_ids = [
        pid for pid in POSE_SOURCES.keys()
        if pid not in (
            "sit_edge", "peek_left", "peek_right", "peek_top", "sleep_curl", "grab_dangle",
            "float_hover", "wave_cheer", "tea_snack", "study_read", "loli_sit", "loli_sit_barefoot",
            "stretch_cat", "fly_dash", "walk_skip", "sit_edge_barefoot", "sit_edge_hoodie",
            "sleep_curl_pajamas", "tea_snack_maid", "ceiling_swing", "goofy_tease",
        )
    ]

    # Split 52 poses into 2 clean white-vs-dark grids (26 each, alternating white/dark pairs)
    for part_idx, chunk in enumerate((wave12_ids[:26], wave12_ids[26:]), start=1):
        cols = 6
        tw, th = 220, 270
        rows = (len(chunk) + cols - 1) // cols
        sheet_w = cols * tw
        sheet_h = rows * th * 2
        sheet = Image.new("RGB", (sheet_w, sheet_h), (24, 26, 34))
        draw = ImageDraw.Draw(sheet)
        for idx, pid in enumerate(chunk):
            im = images[pid]
            r, c = divmod(idx, cols)
            x0 = c * tw
            bw, bh = tw - 10, th - 22
            sc = min(bw / im.width, bh / im.height)
            nw, nh = max(1, int(im.width * sc)), max(1, int(im.height * sc))
            resized = im.resize((nw, nh), Image.Resampling.LANCZOS)
            for bg_row, bg_col in enumerate(((255, 255, 255), (20, 20, 24))):
                y0 = (r * 2 + bg_row) * th
                ox = x0 + (tw - nw) // 2
                oy = y0 + 18 + (bh - nh) // 2
                tile = Image.new("RGBA", (tw - 4, th - 4), (*bg_col, 255))
                tile.alpha_composite(resized, (ox - x0 - 2, oy - y0 - 2))
                sheet.paste(tile.convert("RGB"), (x0 + 2, y0 + 2))
                label_col = (20, 24, 36) if bg_row == 0 else (240, 244, 255)
                draw.text((x0 + 6, y0 + 4), pid, fill=label_col)
        out_path = qa_dir / f"wave12_52new_white_vs_dark_part{part_idx}.png"
        sheet.save(out_path, format="PNG")
        print(f"[qa] wrote {out_path}")

    # Face-anchor verification sheet across ALL 52 new poses
    cols, tw, th = 7, 200, 250
    rows = (len(wave12_ids) + cols - 1) // cols
    fa_sheet = Image.new("RGB", (cols * tw, rows * th), (24, 26, 36))
    draw = ImageDraw.Draw(fa_sheet)
    for idx, pid in enumerate(wave12_ids):
        im = images[pid]
        fa = manifest_poses[pid]["faceAnchor"]
        r, c = divmod(idx, cols)
        x0, y0 = c * tw, r * th
        bw, bh = tw - 8, th - 20
        sc = min(bw / im.width, bh / im.height)
        nw, nh = max(1, int(im.width * sc)), max(1, int(im.height * sc))
        ox = x0 + (tw - nw) // 2
        oy = y0 + 18 + (bh - nh) // 2
        bg = Image.new("RGBA", (nw, nh), (244, 246, 252, 255))
        bg.alpha_composite(im.resize((nw, nh), Image.Resampling.LANCZOS))
        fa_sheet.paste(bg.convert("RGB"), (ox, oy))
        draw.text((x0 + 4, y0 + 2), pid, fill=(255, 255, 255))
        ex = ox + fa["eyeCenterX"] * nw
        ey = oy + fa["eyeCenterY"] * nh
        fw = fa["faceWidth"] * nw * 0.5
        ht = oy + fa["headTopY"] * nh
        ny = oy + fa["neckY"] * nh
        bx = ox + fa["bodyCenterX"] * nw
        by = oy + fa["bodyCenterY"] * nh
        draw.line([(ex - fw, ey), (ex + fw, ey)], fill=(0, 200, 255), width=2)
        draw.ellipse([(ex - 3, ey - 3), (ex + 3, ey + 3)], fill=(255, 40, 80))
        draw.line([(ex - fw * 0.8, ht), (ex + fw * 0.8, ht)], fill=(40, 220, 80), width=2)
        draw.line([(ex - fw * 0.6, ny), (ex + fw * 0.6, ny)], fill=(255, 180, 0), width=2)
        draw.ellipse([(bx - 4, by - 4), (bx + 4, by + 4)], fill=(160, 60, 255))
    fa_path = qa_dir / "wave12_52new_face_anchors.png"
    fa_sheet.save(fa_path, format="PNG")
    print(f"[qa] wrote {fa_path}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Build zero-fringe RGBA 8-outfit multi-pose assets for Gemini-chan.")
    parser.add_argument("--src-dir", type=Path, default=DEFAULT_SRC_DIR)
    parser.add_argument("--out-dir", type=Path, default=OUT_DIR)
    parser.add_argument("--qa-dir", type=Path, default=None)
    parser.add_argument("--skip-existing", action="store_true")
    args = parser.parse_args()
    build_all(args.src_dir, args.out_dir, args.qa_dir, skip_existing=args.skip_existing)


if __name__ == "__main__":
    main()
