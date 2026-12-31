#!/usr/bin/env python3
"""project.json -> video.html (and ElevenLabs script) with 3D depth, B-Roll, Vox & Impeccable design styles.

Usage:
  build.py project.json -o video.html [--style vox-explainer] [--transition auto] [--pacing standard] [--captions kinetic] [--texture auto] [--icons lottie]
  build.py project.json --script
"""
import argparse
import json
import math
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
C = {"p": "var(--p)", "d": "var(--d)", "o": "var(--o)", "dd": "var(--dd)", "m": "var(--m)"}

PACING_PROFILES = {
    "calm": {"id": "calm", "name": "Calm", "wps": 2.0, "transitionBoost": 0.08},
    "standard": {"id": "standard", "name": "Standard", "wps": 2.3, "transitionBoost": 0.0},
    "snappy": {"id": "snappy", "name": "Snappy", "wps": 2.7, "transitionBoost": -0.06},
}

TRANSITION_MODES = {
    "auto": {"id": "auto", "name": "Style Signature"},
    "mixed": {"id": "mixed", "name": "Dynamic Mix (All)"},
    "3d-flip": {"id": "3d-flip", "name": "3D Perspective Flip"},
    "zoom-blur": {"id": "zoom-blur", "name": "B-Roll Zoom & Blur"},
    "wipe-flood": {"id": "wipe-flood", "name": "Accent Flood Wipe"},
    "shutter-slats": {"id": "shutter-slats", "name": "Shutter Slats"},
    "iris-circle": {"id": "iris-circle", "name": "Iris Circle Reveal"},
    "paper-slide": {"id": "paper-slide", "name": "Paper Peel Slide"},
}

CAPTION_STYLES = {
    "kinetic": {"id": "kinetic", "name": "Kinetic Word-Pop"},
    "pill": {"id": "pill", "name": "Contrast Pill"},
    "subtle": {"id": "subtle", "name": "Subtle Subtitle"},
    "off": {"id": "off", "name": "No Captions"},
}

BG_TEXTURES = {
    "auto": {"id": "auto", "name": "Style Default"},
    "clean": {"id": "clean", "name": "Solid Clean"},
    "dots": {"id": "dots", "name": "Dot Grid"},
    "grid": {"id": "grid", "name": "Drafting Grid"},
    "paper": {"id": "paper", "name": "Paper Grain"},
}

ICON_MODES = {
    "lottie": {"id": "lottie", "name": "Animated Lottie"},
    "static": {"id": "static", "name": "Crisp Static"},
    "minimal": {"id": "minimal", "name": "Text Only"},
}

STYLES = {
    "broll-explainer": {
        "id": "broll-explainer",
        "name": "B-Roll Explainer",
        "tagline": "Warm studio canvas, morphing cards, blur-swaps & live vector cursor",
        "sourceSkill": "motion-graphics/motion-broll",
        "swatches": ["#FF5A1F", "#16161A", "#E9E7E2", "#FFFFFF"],
        "promptTone": "Interactive B-roll cutaway feel: clean UI cards, crisp comparisons, clear cause-and-effect numbers.",
        "motion": "broll-cursor",
        "transitions": ["zoom-blur", "iris-circle"],
        "transitionDuration": 0.34,
        "darkCanvas": False,
        "p": "#FF5A1F",
        "o": "#D9380A",
        "d": "#16161A",
        "dd": "#C2410C",
        "a": "#D6D3CB",
        "s": "#DFDDD6",
        "m": "#57554F",
        "stage_bg": "#E9E7E2",
        "body_bg": "#CFCBC2",
        "dark_bg": "#16161A",
        "dark_fg": "#F5F4F0",
        "accent_light": "#FF8A5E",
        "tint": "#FFE3D6",
        "icon_dark_bg": "#2B2522",
        "cap_dark": "#16161A",
        "cap_light": "#F5F4F0",
        "cap_hi": "#D9380A",
        "cap_num": "#16161A",
        "cap_night": "#FF8A5E",
        "cap_pill_bg": "#16161A",
        "h_font": '"Manrope",system-ui,sans-serif',
        "h_weight": 700,
        "h_ls": "-0.03em",
        "bar_r": "16px",
        "cards": {
            "rent": ("#FFFFFF", "#16161A", "#57554F", "#FF5A1F", "#FFE3D6", "#FF5A1F"),
            "buy": ("#16161A", "#F5F4F0", "#B8B5AD", "#FF8A5E", "#2B2522", "#FF8A5E"),
            "care": ("#FFF4EE", "#16161A", "#57554F", "#D9380A", "#FFD9C8", "#D9380A"),
        },
        "split_light": ("#FFFFFF", "#16161A"),
        "split_dark": ("#16161A", "#F5F4F0"),
        "extra_css": (
            ".card,[data-card]{border:1px solid rgba(22,22,26,.08);box-shadow:0 24px 54px rgba(22,22,26,.11)!important}"
            "#fx-bg::after{content:\"\";position:absolute;inset:0;background:radial-gradient(circle at 50% 35%,rgba(255,255,255,.55),transparent 70%)}"
        ),
    },
    "vox-explainer": {
        "id": "vox-explainer",
        "name": "Vox Documentary",
        "tagline": "Torn paper, yellow highlighter sweeps, halftone grain & stepped motion",
        "sourceSkill": "motion-graphics-charlie/vox-explainer",
        "swatches": ["#B8312A", "#14213D", "#FBF7EE", "#F2C230"],
        "promptTone": "Curiosity-driven documentary explainer: sharp 'why' hook, concrete sourced facts, bold short takeaways.",
        "motion": "vox-stepped",
        "transitions": ["paper-slide", "shutter-slats"],
        "transitionDuration": 0.32,
        "darkCanvas": False,
        "p": "#B8312A",
        "o": "#B8312A",
        "d": "#14213D",
        "dd": "#0F172A",
        "a": "#DFD4BE",
        "s": "#F1E6D0",
        "m": "#4B5563",
        "stage_bg": "#FBF7EE",
        "body_bg": "#D8CEB8",
        "dark_bg": "#14213D",
        "dark_fg": "#FBF7EE",
        "accent_light": "#F2C230",
        "tint": "#FCEBB6",
        "icon_dark_bg": "#223359",
        "cap_dark": "#14213D",
        "cap_light": "#FBF7EE",
        "cap_hi": "#B8312A",
        "cap_num": "#14213D",
        "cap_night": "#F2C230",
        "cap_pill_bg": "#14213D",
        "h_font": '"Archivo",system-ui,sans-serif',
        "h_weight": 800,
        "h_ls": "-0.025em",
        "bar_r": "4px",
        "cards": {
            "rent": ("#FFFDF8", "#14213D", "#4B5563", "#B8312A", "#FCEBB6", "#14213D"),
            "buy": ("#14213D", "#FBF7EE", "#CBD5E1", "#F2C230", "#223359", "#F2C230"),
            "care": ("#FEF2F2", "#14213D", "#4B5563", "#B8312A", "#FECACA", "#B8312A"),
        },
        "split_light": ("#FFFDF8", "#14213D"),
        "split_dark": ("#14213D", "#FBF7EE"),
        "extra_css": (
            "#stage{background-image:radial-gradient(rgba(20,33,61,.08) 1.5px,transparent 1.5px);background-size:24px 24px}"
            "#fx-bg::after{content:\"\";position:absolute;inset:0;box-shadow:inset 0 0 180px rgba(20,33,61,.16)}"
            ".sc:not(.dark) h1,.sc:not(.dark) h2{display:inline-block;padding:0 14px;"
            "background-image:linear-gradient(120deg,rgba(242,194,48,.58),rgba(242,194,48,.58));"
            "background-repeat:no-repeat;background-position:0 88%;background-size:100% 34%}"
            ".card,[data-card]{border:2px solid #14213D!important;border-radius:10px!important;"
            "box-shadow:10px 10px 0 rgba(20,33,61,.16)!important}"
            ".bar{border:2px solid #14213D;box-shadow:8px 8px 0 rgba(20,33,61,.14)}"
        ),
    },
    "3d-cinematic": {
        "id": "3d-cinematic",
        "name": "3D Depth Sequence",
        "tagline": "Perspective 3D floor grid, tilted depth cards & 3D flip transitions",
        "sourceSkill": "motion-graphics-charlie/title-sequence-3d",
        "swatches": ["#22D3EE", "#07090F", "#F59E0B", "#1E293B"],
        "promptTone": "Scroll-stopping cinematic opener and spatial 3D depth storytelling with sharp focal statements.",
        "motion": "3d-depth",
        "transitions": ["3d-flip", "zoom-blur"],
        "transitionDuration": 0.40,
        "darkCanvas": True,
        "p": "#22D3EE",
        "o": "#F59E0B",
        "d": "#F8FAFC",
        "dd": "#0EA5E9",
        "a": "#1E293B",
        "s": "#0F172A",
        "m": "#94A3B8",
        "stage_bg": "#07090F",
        "body_bg": "#030408",
        "dark_bg": "#07090F",
        "dark_fg": "#F8FAFC",
        "accent_light": "#67E8F9",
        "tint": "#13304A",
        "icon_dark_bg": "#13304A",
        "cap_dark": "#F8FAFC",
        "cap_light": "#F8FAFC",
        "cap_hi": "#22D3EE",
        "cap_num": "#FBBF24",
        "cap_night": "#67E8F9",
        "cap_pill_bg": "#0F172A",
        "h_font": '"Archivo",system-ui,sans-serif',
        "h_weight": 800,
        "h_ls": "-0.03em",
        "bar_r": "8px",
        "cards": {
            "rent": ("#0F172A", "#F8FAFC", "#94A3B8", "#22D3EE", "#13304A", "#22D3EE"),
            "buy": ("#090D16", "#F8FAFC", "#94A3B8", "#67E8F9", "#13304A", "#67E8F9"),
            "care": ("#1E1610", "#F8FAFC", "#CBD5E1", "#FBBF24", "#3B2814", "#FBBF24"),
        },
        "split_light": ("#0F172A", "#F8FAFC"),
        "split_dark": ("#090D16", "#F8FAFC"),
        "extra_css": (
            "#fx-bg::before{content:\"\";position:absolute;left:-35%;right:-35%;bottom:-22%;height:58%;"
            "background-image:linear-gradient(rgba(34,211,238,.22) 1.5px,transparent 1.5px),"
            "linear-gradient(90deg,rgba(34,211,238,.22) 1.5px,transparent 1.5px);"
            "background-size:72px 72px;transform:perspective(680px) rotateX(68deg);transform-origin:bottom center;"
            "mask-image:linear-gradient(to top,rgba(0,0,0,.9),transparent 88%);-webkit-mask-image:linear-gradient(to top,rgba(0,0,0,.9),transparent 88%)}"
            "#fx-bg::after{content:\"\";position:absolute;inset:0;background:radial-gradient(circle at 50% 24%,rgba(34,211,238,.18),transparent 58%)}"
            ".mint{background:rgba(15,23,42,.72)}"
            ".card,[data-card]{border:1.5px solid rgba(34,211,238,.30)!important;box-shadow:0 28px 60px rgba(0,0,0,.52)!important}"
            "table td{color:#F8FAFC}"
        ),
    },
    "explainer-clean": {
        "id": "explainer-clean",
        "name": "Clean Explainer",
        "tagline": "Airy studio light canvas with cobalt accents, camera push-in & live cursor",
        "sourceSkill": "motion-graphics/explainer-default",
        "swatches": ["#2E6BFF", "#111114", "#F7F7F8", "#C83E24"],
        "promptTone": "Minimalist product-demo clarity: short punchy assertions, crisp comparisons, zero clutter.",
        "motion": "camera-push",
        "transitions": ["zoom-blur", "wipe-flood"],
        "transitionDuration": 0.34,
        "darkCanvas": False,
        "p": "#2E6BFF",
        "o": "#C83E24",
        "d": "#111114",
        "dd": "#1E40AF",
        "a": "#E2E3E9",
        "s": "#EEF3FF",
        "m": "#555563",
        "stage_bg": "#F7F7F8",
        "body_bg": "#E5E7EB",
        "dark_bg": "#111114",
        "dark_fg": "#F7F7F8",
        "accent_light": "#93B4FF",
        "tint": "#DCE7FF",
        "icon_dark_bg": "#1E293B",
        "cap_dark": "#111114",
        "cap_light": "#F7F7F8",
        "cap_hi": "#2E6BFF",
        "cap_num": "#C83E24",
        "cap_night": "#93B4FF",
        "cap_pill_bg": "#111114",
        "h_font": '"Manrope",system-ui,sans-serif',
        "h_weight": 700,
        "h_ls": "-0.03em",
        "bar_r": "12px",
        "cards": {
            "rent": ("#FFFFFF", "#111114", "#555563", "#2E6BFF", "#DCE7FF", "#2E6BFF"),
            "buy": ("#111114", "#F7F7F8", "#C7D2FE", "#93B4FF", "#1E293B", "#93B4FF"),
            "care": ("#FFF5F2", "#111114", "#555563", "#C83E24", "#FCE0D8", "#C83E24"),
        },
        "split_light": ("#FFFFFF", "#111114"),
        "split_dark": ("#111114", "#F7F7F8"),
        "extra_css": ".card,[data-card]{border:1px solid #E2E3E9}",
    },
    "paper-cut": {
        "id": "paper-cut",
        "name": "Paper Cut",
        "tagline": "Tactile layered cardstock sheets with cutout shadows & paper peel transitions",
        "sourceSkill": "impeccable/paper-cut",
        "swatches": ["#C85232", "#255E4B", "#F4EDE2", "#C9821E"],
        "promptTone": "Tactile, approachable visual storytelling broken into concrete cutout facts and steps.",
        "motion": "paper-pop",
        "transitions": ["paper-slide", "iris-circle"],
        "transitionDuration": 0.34,
        "darkCanvas": False,
        "p": "#255E4B",
        "o": "#C85232",
        "d": "#2B2118",
        "dd": "#1B4638",
        "a": "#DDD0BD",
        "s": "#EAE0D0",
        "m": "#5E5042",
        "stage_bg": "#F4EDE2",
        "body_bg": "#D9CEBE",
        "dark_bg": "#2B2118",
        "dark_fg": "#F7F1E7",
        "accent_light": "#E5A84B",
        "tint": "#DCE8E2",
        "icon_dark_bg": "#3D2F23",
        "cap_dark": "#2B2118",
        "cap_light": "#F7F1E7",
        "cap_hi": "#255E4B",
        "cap_num": "#C85232",
        "cap_night": "#E5A84B",
        "cap_pill_bg": "#2B2118",
        "h_font": '"DM Serif Display",Georgia,serif',
        "h_weight": 400,
        "h_ls": "-0.02em",
        "bar_r": "18px",
        "cards": {
            "rent": ("#FFFBF4", "#2B2118", "#5E5042", "#255E4B", "#DCE8E2", "#255E4B"),
            "buy": ("#2B2118", "#F7F1E7", "#D6CBB8", "#E5A84B", "#3D2F23", "#E5A84B"),
            "care": ("#FDF1EC", "#2B2118", "#5E5042", "#C85232", "#F8DDD2", "#C85232"),
        },
        "split_light": ("#FFFBF4", "#2B2118"),
        "split_dark": ("#2B2118", "#F7F1E7"),
        "extra_css": (
            "#stage{background-image:radial-gradient(rgba(43,33,24,.06) 1.5px,transparent 1.5px);background-size:28px 28px}"
            ".card,[data-card]{border:2px solid rgba(43,33,24,.14)!important;border-radius:30px!important;"
            "box-shadow:0 12px 0 rgba(43,33,24,.10),0 22px 42px rgba(43,33,24,.12)!important}"
            ".bar{box-shadow:10px 10px 0 rgba(43,33,24,.12)}"
        ),
    },
    "high-energy-hype": {
        "id": "high-energy-hype",
        "name": "High-Energy Hype",
        "tagline": "Warm bone & dark ink showreel with HUD viewfinder, flood wipes & shutter slats",
        "sourceSkill": "motion-graphics/explainer-high-energy",
        "swatches": ["#FF4F1A", "#0B0B10", "#EDEBE4", "#2F47FF"],
        "promptTone": "Fast, punchy, high-contrast hook and short rhythmic spoken lines built for rapid pacing.",
        "motion": "hype-snap",
        "transitions": ["wipe-flood", "shutter-slats"],
        "transitionDuration": 0.24,
        "darkCanvas": False,
        "p": "#FF4F1A",
        "o": "#2F47FF",
        "d": "#0B0B10",
        "dd": "#C8320A",
        "a": "#D5D1C5",
        "s": "#E5E1D6",
        "m": "#4E4D57",
        "stage_bg": "#EDEBE4",
        "body_bg": "#14141B",
        "dark_bg": "#0B0B10",
        "dark_fg": "#EDEBE4",
        "accent_light": "#FF8864",
        "tint": "#FFD8CC",
        "icon_dark_bg": "#241918",
        "cap_dark": "#0B0B10",
        "cap_light": "#EDEBE4",
        "cap_hi": "#D9380A",
        "cap_num": "#2F47FF",
        "cap_night": "#FF8864",
        "cap_pill_bg": "#0B0B10",
        "h_font": '"Archivo",system-ui,sans-serif',
        "h_weight": 800,
        "h_ls": "-0.03em",
        "bar_r": "4px",
        "cards": {
            "rent": ("#FFFFFF", "#0B0B10", "#4E4D57", "#D9380A", "#FFE1D6", "#D9380A"),
            "buy": ("#0B0B10", "#EDEBE4", "#C7C5BE", "#FF8864", "#241918", "#FF8864"),
            "care": ("#EEF0FF", "#0B0B10", "#4E4D57", "#2F47FF", "#DCE0FF", "#2F47FF"),
        },
        "split_light": ("#FFFFFF", "#0B0B10"),
        "split_dark": ("#0B0B10", "#EDEBE4"),
        "extra_css": (
            "#stage::before{content:\"\";position:absolute;inset:42px;pointer-events:none;z-index:20;"
            "background:"
            "linear-gradient(var(--p),var(--p)) top left/46px 4px no-repeat,"
            "linear-gradient(var(--p),var(--p)) top left/4px 46px no-repeat,"
            "linear-gradient(var(--p),var(--p)) top right/46px 4px no-repeat,"
            "linear-gradient(var(--p),var(--p)) top right/4px 46px no-repeat,"
            "linear-gradient(var(--p),var(--p)) bottom left/46px 4px no-repeat,"
            "linear-gradient(var(--p),var(--p)) bottom left/4px 46px no-repeat,"
            "linear-gradient(var(--p),var(--p)) bottom right/46px 4px no-repeat,"
            "linear-gradient(var(--p),var(--p)) bottom right/4px 46px no-repeat;"
            "opacity:.6}"
            ".card,[data-card]{border-radius:20px!important;border:2px solid rgba(11,11,16,.14)}"
        ),
    },
    "engaging-dark": {
        "id": "engaging-dark",
        "name": "Engaging Dark",
        "tagline": "Obsidian dot-grid canvas with azure cards, 3D flips & iris reveals",
        "sourceSkill": "motion-graphics/explainer-engaging",
        "swatches": ["#0A84FF", "#0C0C0E", "#1C1C1F", "#FF6B4A"],
        "promptTone": "Connected step-by-step narrative journey where each scene glides smoothly into the next.",
        "motion": "station-glide",
        "transitions": ["3d-flip", "iris-circle"],
        "transitionDuration": 0.34,
        "darkCanvas": True,
        "p": "#0A84FF",
        "o": "#FF6B4A",
        "d": "#F2F2F7",
        "dd": "#5AC8FA",
        "a": "#2C2C34",
        "s": "#161B26",
        "m": "#A1A1AA",
        "stage_bg": "#121216",
        "body_bg": "#070709",
        "dark_bg": "#0C0C0E",
        "dark_fg": "#F2F2F7",
        "accent_light": "#66B2FF",
        "tint": "#1B314F",
        "icon_dark_bg": "#1B314F",
        "cap_dark": "#F2F2F7",
        "cap_light": "#F2F2F7",
        "cap_hi": "#66B2FF",
        "cap_num": "#FF886B",
        "cap_night": "#66B2FF",
        "cap_pill_bg": "#1C1C1F",
        "h_font": '"Manrope",system-ui,sans-serif',
        "h_weight": 700,
        "h_ls": "-0.025em",
        "bar_r": "12px",
        "cards": {
            "rent": ("#1C1C1F", "#F2F2F7", "#A1A1AA", "#66B2FF", "#1B314F", "#66B2FF"),
            "buy": ("#0C0C0E", "#F2F2F7", "#A1A1AA", "#5AC8FA", "#162A3E", "#5AC8FA"),
            "care": ("#241918", "#F2F2F7", "#C4B5B2", "#FF886B", "#3B221E", "#FF886B"),
        },
        "split_light": ("#1C1C1F", "#F2F2F7"),
        "split_dark": ("#0C0C0E", "#F2F2F7"),
        "extra_css": (
            "#stage{background-image:radial-gradient(#26262E 2px,transparent 2px);background-size:36px 36px}"
            ".mint{background:rgba(10,132,255,0.08)}"
            ".card,[data-card]{border:1px solid #2E2E38}"
            "table td{color:#F2F2F7}"
        ),
    },
    "kinetic-blueprint": {
        "id": "kinetic-blueprint",
        "name": "Blueprint Grid",
        "tagline": "Architectural navy drafting grid, 3D depth cards & shutter transitions",
        "sourceSkill": "motion-graphics/blueprint",
        "swatches": ["#38BDF8", "#0A1E3D", "#F8FAFC", "#FB923C"],
        "promptTone": "Structured engineering breakdown, precise ratios, architectural clarity.",
        "motion": "3d-depth",
        "transitions": ["shutter-slats", "3d-flip"],
        "transitionDuration": 0.34,
        "darkCanvas": True,
        "p": "#38BDF8",
        "o": "#FB923C",
        "d": "#F8FAFC",
        "dd": "#0EA5E9",
        "a": "#1E3A5F",
        "s": "#0F294D",
        "m": "#94A3B8",
        "stage_bg": "#0A1E3D",
        "body_bg": "#051024",
        "dark_bg": "#07162E",
        "dark_fg": "#F8FAFC",
        "accent_light": "#7DD3FC",
        "tint": "#133863",
        "icon_dark_bg": "#133863",
        "cap_dark": "#F8FAFC",
        "cap_light": "#F8FAFC",
        "cap_hi": "#7DD3FC",
        "cap_num": "#FDBA74",
        "cap_night": "#7DD3FC",
        "cap_pill_bg": "#07162E",
        "h_font": '"Archivo",system-ui,sans-serif',
        "h_weight": 700,
        "h_ls": "-0.02em",
        "bar_r": "4px",
        "cards": {
            "rent": ("#0F294D", "#F8FAFC", "#94A3B8", "#7DD3FC", "#133863", "#7DD3FC"),
            "buy": ("#07162E", "#F8FAFC", "#94A3B8", "#38BDF8", "#0F294D", "#38BDF8"),
            "care": ("#271B16", "#F8FAFC", "#CBD5E1", "#FDBA74", "#3E261C", "#FDBA74"),
        },
        "split_light": ("#0F294D", "#F8FAFC"),
        "split_dark": ("#07162E", "#F8FAFC"),
        "extra_css": (
            "#stage{background-image:linear-gradient(rgba(56,189,248,.10) 1px,transparent 1px),"
            "linear-gradient(90deg,rgba(56,189,248,.10) 1px,transparent 1px);background-size:60px 60px}"
            ".mint{background:rgba(56,189,248,.07)}"
            ".card,[data-card]{border:1.5px solid rgba(125,211,252,.35);border-radius:18px!important}"
            "table td{color:#F8FAFC}"
        ),
    },
    "minimal-mono": {
        "id": "minimal-mono",
        "name": "Swiss Minimal",
        "tagline": "Stark monochrome gallery canvas with crimson focal hits & shutter slats",
        "sourceSkill": "impeccable/swiss-minimal",
        "swatches": ["#0D0D0D", "#FAFAFA", "#E11D48", "#52525B"],
        "promptTone": "Ultra-concise Swiss editorial headlines, stark contrasts, zero filler.",
        "motion": "hype-snap",
        "transitions": ["shutter-slats", "wipe-flood"],
        "transitionDuration": 0.24,
        "darkCanvas": False,
        "p": "#0D0D0D",
        "o": "#E11D48",
        "d": "#0D0D0D",
        "dd": "#27272A",
        "a": "#E4E4E7",
        "s": "#F4F4F5",
        "m": "#52525B",
        "stage_bg": "#FAFAFA",
        "body_bg": "#E4E4E7",
        "dark_bg": "#0D0D0D",
        "dark_fg": "#FAFAFA",
        "accent_light": "#FB7185",
        "tint": "#FFE4E6",
        "icon_dark_bg": "#27272A",
        "cap_dark": "#0D0D0D",
        "cap_light": "#FAFAFA",
        "cap_hi": "#0D0D0D",
        "cap_num": "#E11D48",
        "cap_night": "#FB7185",
        "cap_pill_bg": "#0D0D0D",
        "h_font": '"Manrope",system-ui,sans-serif',
        "h_weight": 700,
        "h_ls": "-0.035em",
        "bar_r": "2px",
        "cards": {
            "rent": ("#FFFFFF", "#0D0D0D", "#52525B", "#0D0D0D", "#F4F4F5", "#0D0D0D"),
            "buy": ("#0D0D0D", "#FAFAFA", "#A1A1AA", "#FB7185", "#27272A", "#FB7185"),
            "care": ("#FFF1F2", "#0D0D0D", "#52525B", "#E11D48", "#FFE4E6", "#E11D48"),
        },
        "split_light": ("#FFFFFF", "#0D0D0D"),
        "split_dark": ("#0D0D0D", "#FAFAFA"),
        "extra_css": ".card,[data-card]{border:1.5px solid #D4D4D8;border-radius:16px!important}",
    },
    "editorial-teal": {
        "id": "editorial-teal",
        "name": "Editorial Teal",
        "tagline": "Mint & deep teal data-journalism reel with iris & zoom transitions",
        "sourceSkill": "blog-to-reel",
        "swatches": ["#0D9488", "#042F2E", "#F0FDFA", "#C2410C"],
        "promptTone": "Calm, analytical, trustworthy financial/editorial breakdown with clear data contrasts.",
        "motion": "editorial",
        "transitions": ["iris-circle", "zoom-blur"],
        "transitionDuration": 0.32,
        "darkCanvas": False,
        "p": "#0D9488",
        "o": "#C2410C",
        "d": "#042F2E",
        "dd": "#115E59",
        "a": "#E5EEF1",
        "s": "#F0FDFA",
        "m": "#475569",
        "stage_bg": "#FFFFFF",
        "body_bg": "#cfd8da",
        "dark_bg": "#042F2E",
        "dark_fg": "#FFFFFF",
        "accent_light": "#5EEAD4",
        "tint": "#CCF0EA",
        "icon_dark_bg": "#0F4A48",
        "cap_dark": "#042F2E",
        "cap_light": "#FFFFFF",
        "cap_hi": "#0D9488",
        "cap_num": "#C2410C",
        "cap_night": "#5EEAD4",
        "cap_pill_bg": "#042F2E",
        "h_font": '"DM Serif Display",Georgia,serif',
        "h_weight": 400,
        "h_ls": "-0.02em",
        "bar_r": "14px",
        "cards": {
            "rent": ("#FFFFFF", "#042F2E", "#475569", "#0D9488", "#CCF0EA", "#0D9488"),
            "buy": ("#042F2E", "#FFFFFF", "#B6D5D2", "#5EEAD4", "#0F4A48", "#5EEAD4"),
            "care": ("#FFF7F2", "#042F2E", "#475569", "#C2410C", "#FBE3D5", "#C2410C"),
        },
        "split_light": ("#FFFFFF", "#042F2E"),
        "split_dark": ("#042F2E", "#FFFFFF"),
        "extra_css": "",
    },
}


def get_style(style_id=None):
    key = (style_id or "broll-explainer").strip()
    return STYLES.get(key, STYLES["broll-explainer"])


# Classic static fallback SVG paths
ICONS = {
    "pin": "M50 90S22 60 22 40a28 28 0 0 1 56 0c0 20-28 50-28 50zM50 30a10 10 0 1 0 .1 0",
    "truck": "M8 28h50v42H8zM58 44h18l16 16v10H58M24 70a8 8 0 1 0 .1 0M74 70a8 8 0 1 0 .1 0",
    "piggy": "M22 52c0-30 58-30 60-4l8 4v12h-10l-6 8v10H62v-8H42v8H30V72q-8-6-8-20zM44 36h18M68 48h.1M22 50q-14 0-10-12",
    "case": "M12 32h76v52H12zM36 32V18h28v14M12 54h76M50 48v12",
    "family": "M8 46L50 12l42 34M18 40v48h64V40M38 58a7 7 0 1 0 .1 0M62 62a5 5 0 1 0 .1 0M28 88c0-24 20-24 20 0M54 88c0-18 16-18 16 0",
    "wallet": "M12 30h70v54H12zM12 30l56-16v16M62 48h28v20H62zM70 58h.1",
    "scale": "M50 14v72M30 86h40M16 28h68M16 28L4 56h24zM84 28L72 56h24z",
    "home": "M8 46L50 12l42 34M18 40v48h64V40M42 88V62h16v26",
    "clock": "M50 12a38 38 0 1 0 .1 0M50 28v24l16 10",
    "shield": "M50 10l34 12v26c0 22-16 38-34 44C32 86 16 70 16 48V22z M36 50l10 10 20-22",
    "trend": "M10 80l28-30 18 16 32-40M62 26h26v26",
    "coins": "M30 30a22 10 0 1 0 .1 0M8 30v14c0 6 10 10 22 10s22-4 22-10V30M52 56a22 10 0 1 0 .1 0M30 56v14c0 6 10 10 22 10s22-4 22-10V56",
    "heart": "M50 86S12 60 12 36a20 20 0 0 1 38-8 20 20 0 0 1 38 8c0 24-38 50-38 50z",
    "check": "M14 52l24 24 48-52",
    "star": "M50 10l12 26 28 4-20 20 5 28-25-14-25 14 5-28L10 40l28-4z",
}

LOTTIE_ICON_MAP = {
    "pin": "mapPin",
    "truck": "truck",
    "piggy": "dollarSign",
    "case": "briefcase",
    "family": "users",
    "wallet": "creditCard",
    "scale": "percent",
    "home": "home",
    "clock": "clock",
    "shield": "shield",
    "trend": "trendingUp",
    "coins": "award",
    "heart": "heart",
    "check": "checkCircle",
    "star": "star",
    "activity": "activity",
    "alertTriangle": "alertTriangle",
    "award": "award",
    "barChart": "barChart",
    "barChart2": "barChart2",
    "bookOpen": "bookOpen",
    "box": "box",
    "briefcase": "briefcase",
    "calendar": "calendar",
    "checkCircle": "checkCircle",
    "checkmark": "checkmark",
    "code": "code",
    "cpu": "cpu",
    "creditCard": "creditCard",
    "database": "database",
    "dollarSign": "dollarSign",
    "fileText": "fileText",
    "film": "film",
    "globe": "globe",
    "info": "info",
    "key": "key",
    "layers": "layers",
    "lock": "lock",
    "mapPin": "mapPin",
    "messageCircle": "messageCircle",
    "percent": "percent",
    "pieChart": "pieChart",
    "pocket": "pocket",
    "shoppingBag": "shoppingBag",
    "target": "target",
    "terminal": "terminal",
    "trendingDown": "trendingDown",
    "trendingUp": "trendingUp",
    "user": "user",
    "users": "users",
    "zap": "zap",
}

_LOTTIE_CACHE = None


def _load_lottie_icons():
    global _LOTTIE_CACHE
    if _LOTTIE_CACHE is None:
        path = os.path.join(ROOT, "assets", "lottie-icons.json")
        _LOTTIE_CACHE = json.load(open(path, encoding="utf-8")) if os.path.exists(path) else {}
    return _LOTTIE_CACHE


ART = {"couple": (520, 390, 400, 300), "house": (600, 300, 400, 200), "jar": (220, 190, 110, 95), "key": (180, 120, 150, 100), "box": (180, 120, 150, 100)}
SKY = "M0 290h60V170h80v120h40V90h90v200h50V150l50-50 50 50v140h60V40h70v250h50V190h90v100h60V120h70v170h80"


def ind(n):
    s = str(int(round(n)))
    if len(s) <= 3:
        return s
    r, l = s[:-3], s[-3:]
    g = []
    while len(r) > 2:
        g.insert(0, r[-2:])
        r = r[:-2]
    if r:
        g.insert(0, r)
    return ",".join(g + [l])


def esc(s):
    return str(s).replace("&", "&amp;").replace("<", "&lt;")


def num(cls, n, f, fmt="int", s=None):
    a = (
        f'data-n="{n}" data-f="{esc(f)}"'
        + (" data-c" if fmt == "cr2" else " data-t" if fmt == "dec1" else "")
        + (f' data-s="{s}"' if s is not None else "")
    )
    return f'<div class="{cls}" {a}></div>'


def _resolve_lottie_name(name):
    return LOTTIE_ICON_MAP.get(str(name or ""), "checkCircle")


def _static_path_for(name):
    if name in ICONS:
        return ICONS[name]
    rev = {
        "mapPin": "pin",
        "dollarSign": "coins",
        "briefcase": "case",
        "users": "family",
        "creditCard": "wallet",
        "percent": "scale",
        "trendingUp": "trend",
        "award": "star",
        "checkCircle": "check",
        "checkmark": "check",
        "alertTriangle": "shield",
    }
    return ICONS.get(rev.get(name, "check"), ICONS["check"])


def art(name, st, coins=False, icon_mode="lottie", used_lottie=None):
    if name in ART:
        w, h, vw, vh = ART[name]
        c = ""
        if coins:
            if name == "house":
                c = f'<g fill="{st["o"]}" stroke="none">' + "".join(
                    f'<circle r="15" data-coin="{x},{y}"/>' for x, y in [(30, 30), (370, 40), (40, 170), (360, 160)]
                ) + "</g>"
            else:
                c = f'<g fill="{st["p"]}" stroke="none">' + "".join(
                    f'<circle r="7" data-coin="{x},0"/>' for x in (5, 55, 105)
                ) + "</g>"
        return f'<svg data-art="{name}" width="{w}" height="{h}" viewBox="0 0 {vw} {vh}">{c}</svg>'
    return icon(name, st["p"], st["tint"], s=210, icon_mode=icon_mode, used_lottie=used_lottie)


def icon(n, fg, bg, s=150, icon_mode="lottie", used_lottie=None):
    if icon_mode == "minimal":
        return ""
    sz = round(s * 0.62)
    static_svg = f'<svg data-static-fallback="1" width="{sz}" height="{sz}" viewBox="0 0 100 100" style="stroke:{fg};stroke-width:6"><path d="{_static_path_for(n)}"/></svg>'
    if icon_mode == "static":
        return f'<span style="flex:none;width:{s}px;height:{s}px;border-radius:40px;background:{bg};display:grid;place-items:center">{static_svg}</span>'
    lk = _resolve_lottie_name(n)
    if used_lottie is not None:
        used_lottie.add(lk)
    return (
        f'<span style="flex:none;width:{s}px;height:{s}px;border-radius:40px;background:{bg};display:grid;place-items:center">'
        f'<div data-lottie-icon="{lk}" data-color="{fg}" style="width:{sz}px;height:{sz}px"></div>'
        f"{static_svg}</span>"
    )


def sec(s, inner, extra=""):
    cls = "sc" + (" mint" if s.get("bg") == "mint" else " dark" if s.get("bg") == "dark" else "")
    return f'<section class="{cls}"{extra}>{inner}</section>\n'


H2 = lambda t: f'<h2 data-d="0">{esc(t)}</h2>'


def hook(s, st, icon_mode="lottie", used_lottie=None):
    a = art(s["art"], st, icon_mode=icon_mode, used_lottie=used_lottie) if s.get("art") else ""
    return sec(
        s,
        f'{a}<h1 data-d=".1" data-pop>{esc(s["title"])}</h1><p class="mid" data-d=".25">{esc(s.get("subtitle",""))}</p><p class="t" data-d=".4">{esc(s.get("tagline",""))}</p>',
    )


def stats(s, st, icon_mode="lottie", used_lottie=None):
    o = [H2(s["heading"])]
    if s.get("art"):
        o.append(art(s["art"], st, True, icon_mode=icon_mode, used_lottie=used_lottie))
    rows = s.get("rows", [])
    if rows:
        o.append(
            '<div class="row">'
            + "".join(
                f'<div data-d="{.3+.15*i:.2f}">{num("mid "+rows[i].get("c","o"),r["n"],r["f"],r.get("fmt","int"))}<p>{esc(r["label"])}</p></div>'
                for i, r in enumerate(rows)
            )
            + "</div>"
        )
    if s.get("hero"):
        r = s["hero"]
        o.append(
            f'<div data-d="{.3+.15*len(rows)+.1:.2f}">{num("big "+r.get("c","o"),r["n"],r["f"],r.get("fmt","int"))}<p>{esc(r["label"])}</p></div>'
        )
    if s.get("foot"):
        o.append(f'<p data-d="1">{esc(s["foot"])}</p>')
    if s.get("compare"):
        o.append(
            '<div class="row" data-d="1.2">'
            + "".join(
                f'<p class="{c.get("c","t")}">{esc(c["label"])}<br><b class="mid">{esc(c["value"])}</b></p>'
                for c in s["compare"]
            )
            + "</div>"
        )
    return sec(s, "".join(o), ' data-coins="1"' if s.get("art") == "house" else "")


def bars(s, st, icon_mode="lottie", used_lottie=None):
    B = s["bars"]
    mx = max(b["n"] for b in B)
    cols = "".join(
        f'<div class="col">{num("mid "+("t" if b.get("c")=="p" else ""),b["n"],b["f"])}<div class="bar" data-h="{.2+.2*i:.1f}" style="height:{max(60,round(420*b["n"]/mx))}px;background:{C[b.get("c","d")]}"></div><p>{esc(b["label"])}</p></div>'
        for i, b in enumerate(B)
    )
    o = [H2(s["heading"]), f'<div class="row" style="height:600px">{cols}</div>']
    if s.get("callout"):
        c = s["callout"]
        o.append(
            f'<div data-d=".9" style="border-top:2px solid var(--a);padding-top:28px;width:100%">{num("big t",c["n"],c["f"],s=.9)}<p><b>{esc(c["label"])}</b></p></div>'
        )
    if s.get("art"):
        o.append(art(s["art"], st, True, icon_mode=icon_mode, used_lottie=used_lottie))
    if s.get("foot"):
        o.append(f'<p class="sm">{esc(s["foot"])}</p>')
    return sec(s, "".join(o))


def chart(s, st, **_kwargs):
    cur = s.get("cur", "₹")
    N = s["years"]
    fl = s["flat"]["value"]
    cv = s["curve"]
    V = cv["values"] if "values" in cv else [cv["start"] * cv["growth"] ** i for i in range(N)]
    top = max(fl, max(V)) * 1.09
    step = next(x for x in (5000, 10000, 20000, 25000, 50000, 100000, 200000, 500000) if top / x <= 5)
    mxv = math.ceil(top / step) * step
    X = lambda y: 130 + (y - 1) / (N - 1) * 720
    Y = lambda v: 640 - v / mxv * 580
    k = lambda v: cur + (f"{v/1e5:g}L" if s.get("unit") == "lakh" and v >= 1e5 else f"{v/1000:g}K" if v else "0")
    g = "".join(
        f'<path d="M130 {Y(v):.0f}H850" stroke="{st["a"]}" stroke-width="3"/><text x="115" y="{Y(v)+10:.0f}" text-anchor="end">{k(v)}</text>'
        for v in [i * step for i in range(int(mxv / step) + 1)]
    )
    xt = s.get("x_ticks") or sorted({1, N // 4, N // 2, 3 * N // 4, N})
    g += "".join(f'<text x="{X(y):.0f}" y="682" text-anchor="middle">{y}</text>' for y in xt)
    pts = [(X(i + 1), Y(v)) for i, v in enumerate(V)]
    own = Y(fl)
    L = lambda d, x, y, t, c, a="start": f'<g data-d="{d}"><text x="{x}" y="{y:.0f}" text-anchor="{a}" style="fill:{c};font-weight:700">{esc(t)}</text></g>'
    gap0, gap1 = fl - V[0], fl - V[-1]
    line_dark = st["d"]
    line_pri = st["p"]
    svg = (
        f'<svg width="900" height="750" viewBox="0 0 900 750" style="font-size:30px">{g}<path d="M130 40V640H850" stroke-width="4"/><g data-d="2.8"><path d="M130 {own:.0f}H850L'
        + "L".join(f"{a:.0f} {b:.0f}" for a, b in pts[::-1])
        + f'Z" fill="{st["tint"]}" stroke="none" opacity=".7"/></g>'
        f'<path data-line d="M130 {own:.0f}H850" stroke="{line_dark}" stroke-width="7"/><path data-line d="M'
        + "L".join(f"{a:.0f} {b:.0f}" for a, b in pts)
        + f'" stroke="{line_pri}" stroke-width="10"/>'
        + L(0.3, 150, own - 20, s["flat"]["label"], line_dark)
        + L(1, 150, pts[0][1] + 85, cv["label_start"], line_pri)
        + L(3.2, 160, (own + pts[0][1]) / 2 + 10, f"Gap in year 1: {cur}{ind(gap0)}", line_dark)
        + L(4.2, 850, pts[-1][1] + 250, cv["label_end"], line_pri, "end")
        + L(5, 850, (own + pts[-1][1]) / 2 + 10, f"Gap: {cur}{ind(gap1)}", line_dark, "end")
        + f'<text x="20" y="28">{esc(s.get("y_title","Monthly cost"))}</text><text x="490" y="735" text-anchor="middle">{esc(s.get("x_title","Years from today"))}</text></svg>'
    )
    svg = svg.replace("<text ", '<text font-size="30" ')
    return sec(
        s,
        H2(s["heading"])
        + (f'<p data-d=".1">{esc(s["sub"])}</p>' if s.get("sub") else "")
        + svg
        + (f'<p class="t" data-d="5.6"><b>{esc(s["foot"])}</b></p>' if s.get("foot") else ""),
    )


def stack(s, _st, **_kwargs):
    cols = s["columns"]
    mx = max(c["n"] for c in cols)
    o = [H2(s["heading"]), '<div class="row" style="height:790px">']
    for i, c in enumerate(cols):
        h = round(500 * c["n"] / mx)
        cl = "t" if c.get("c") == "p" else ""
        inner = (
            "".join(
                f'<i style="height:{p["pct"]}%;background:{C[p.get("c","p")]}">{esc(p["label"]).replace(chr(10),"<br>")}</i>'
                for p in c["parts"]
            )
            if c.get("parts")
            else ""
        )
        o.append(
            f'<div class="col"><p class="{cl}"><b>{esc(c["title"])}</b></p>{num("mid "+cl,c["n"],c["f"],c.get("fmt","int"),s=.3+i)}<div class="bar" data-h="{.3+i:.1f}" style="height:{h}px;{"" if inner else "background:"+C[c.get("c","d")]}">{inner}</div><p class="sm">{esc(c.get("sub","")).replace(chr(10),"<br>")}</p></div>'
        )
    o.append("</div>")
    if s.get("diff"):
        o.append(f'<div data-d="2.8" data-pop><div class="mid t" style="font-size:80px">{esc(s["diff"])}</div></div>')
    if s.get("foot"):
        o.append(f'<p class="sm" data-d="3">{esc(s["foot"])}</p>')
    return sec(s, "".join(o))


def table(s, _st, **_kwargs):
    o = [H2(s["heading"])]
    if s.get("hero"):
        r = s["hero"]
        o.append(f'<div>{num("big t",r["n"],r["f"],r.get("fmt","int"),s=.1)}<p>{esc(r["label"])}</p></div>')
    HL = ' style="background:var(--p);color:#fff"'
    rows = "".join(
        f'<tr{HL if i==s.get("highlight",-1) else ""}>' + "".join(f"<td>{esc(c)}" for c in r)
        for i, r in enumerate(s["rows"])
    )
    o.append(f'<table data-d=".4"><tr>{"".join("<th>"+esc(c) for c in s["head"])}{rows}</table>')
    return sec(s, "".join(o))


def cards(s, st, icon_mode="lottie", used_lottie=None):
    bg, fg, qc, ac, ib, ic = st["cards"][s.get("variant", "rent")]
    rt = s.get("_reveal", [])
    o = [H2(s["heading"])]
    for i, r in enumerate(s["rows"]):
        d = rt[i] if i < len(rt) else 0.3 + i * 2.4
        if st["motion"] in ("paper-pop", "vox-stepped"):
            tilt = -1.4 if i % 2 == 0 else 1.2
        elif st["motion"] == "3d-depth":
            tilt = -12 if i % 2 == 0 else 12
        else:
            tilt = 0
        o.append(
            f'<div data-card="1" data-tilt="{tilt}" data-d="{d:.2f}" style="width:100%;display:flex;gap:36px;align-items:center;text-align:left;background:{bg};color:{fg};border-radius:40px;padding:38px;box-shadow:0 16px 40px rgba(0,0,0,.10)">{icon(r["icon"],ic,ib,icon_mode=icon_mode,used_lottie=used_lottie)}<div><p style="font-size:34px;color:{qc}">{esc(r["q"])}</p><p style="font:var(--h-w) 50px/1.15 var(--h);color:{ac};margin-top:8px">{esc(r["a"])}</p></div></div>'
        )
    return sec(s, "".join(o))


def split(s, st, icon_mode="lottie", used_lottie=None):
    o = [H2(s["heading"]), '<div class="row" style="align-items:stretch">']
    l_bg, l_fg = st["split_light"]
    d_bg, d_fg = st["split_dark"]
    for i, k in enumerate(("left", "right")):
        c = s[k]
        dk = c.get("style") == "dark"
        bg = d_bg if dk else l_bg
        fg = d_fg if dk else l_fg
        ic_fg = st["accent_light"] if dk else st["p"]
        ic_bg = st["icon_dark_bg"] if dk else st["tint"]
        h_style = f' style="color:{st["accent_light"]}"' if dk else ""
        if st["motion"] in ("paper-pop", "vox-stepped"):
            tilt = -1.2 if i == 0 else 1.2
        elif st["motion"] == "3d-depth":
            tilt = -14 if i == 0 else 14
        else:
            tilt = 0
        o.append(
            f'<div class="card" data-tilt="{tilt}" data-d="{.2+.15*i:.2f}" style="background:{bg};color:{fg};border-radius:40px;box-shadow:0 16px 40px rgba(0,0,0,{.20 if dk else .09})">{icon(c["icon"],ic_fg,ic_bg,icon_mode=icon_mode,used_lottie=used_lottie)}<h2 class="{"" if dk else "t"}"{h_style}>{esc(c["title"])}</h2>'
            + "".join(f"<p>{esc(x)}</p>" for x in c["items"])
            + "</div>"
        )
    o.append("</div>")
    if s.get("foot"):
        o.append(f'<p class="sm" data-d=".6">{esc(s["foot"])}</p>')
    return sec(s, "".join(o))


def end(s, st, **_kwargs):
    return sec(
        {**s, "bg": "dark"},
        f'<h1 data-d="0">{esc(s["title"])}</h1><h2 data-d=".15" style="color:{st["accent_light"]}">{esc(s.get("subtitle",""))}</h2><svg width="900" height="300" viewBox="0 0 900 300" style="stroke:{st["p"]}"><path data-line d="{SKY}"/></svg><p data-d=".3">{esc(s.get("footer",""))}</p>',
    )


R = dict(hook=hook, stats=stats, bars=bars, chart=chart, stack=stack, table=table, cards=cards, split=split, end=end)


def durations(P, wps=2.3):
    S = P["scenes"]
    T = P.get("total", 60)
    w = [max(len(s["line"].split()) / wps, 2.0) + 0.6 for s in S]
    k = T / sum(w)
    auto = [("duration" not in s) for s in S]
    for s, x in zip(S, w):
        s.setdefault("duration", round(x * k, 2))
    if all(auto):
        S[-1]["duration"] = round(T - sum(s["duration"] for s in S[:-1]), 2)
    return S


def est_words(S, wps=2.3):
    out = []
    st = 0
    for i, s in enumerate(S):
        ws = s["line"].split()
        tot = sum(len(w) + 3 for w in ws)
        span = min(s["duration"] - 0.5, len(ws) / wps)
        t = st + 0.2
        for w in ws:
            out.append((i, w, round(t, 2)))
            t += span * (len(w) + 3) / tot
        st += s["duration"]
    return out


def chunks(words):
    ch = []
    cur = []
    for k, (i, w, t) in enumerate(words):
        cur.append([w, t])
        end_w = k == len(words) - 1 or words[k + 1][0] != i
        if w[-1] in ".,?:;" or len(cur) == 4 or end_w or sum(len(x[0]) for x in cur) > 18:
            ch.append(cur)
            cur = []
    return ch


def _texture_css(texture_id, st):
    tex = (texture_id or "auto").strip()
    if tex == "auto":
        return ""
    if tex == "clean":
        return "#stage{background-image:none!important}"
    if tex == "dots":
        dot = "rgba(255,255,255,.11)" if st["darkCanvas"] else "rgba(15,23,42,.10)"
        return f"#stage{{background-image:radial-gradient({dot} 2px,transparent 2px)!important;background-size:34px 34px!important}}"
    if tex == "grid":
        line = "rgba(56,189,248,.13)" if st["darkCanvas"] else "rgba(15,23,42,.06)"
        return f"#stage{{background-image:linear-gradient({line} 1px,transparent 1px),linear-gradient(90deg,{line} 1px,transparent 1px)!important;background-size:56px 56px!important}}"
    if tex == "paper":
        grain = "rgba(255,255,255,.04)" if st["darkCanvas"] else "rgba(43,33,24,.065)"
        return (
            f"#stage{{background-image:radial-gradient({grain} 1.5px,transparent 1.5px)!important;"
            "background-size:26px 26px!important;box-shadow:inset 0 0 120px rgba(0,0,0,.06)}"
        )
    return ""


def _style_css(st, texture_id="auto"):
    return (
        f":root{{--p:{st['p']};--o:{st['o']};--d:{st['d']};--dd:{st['dd']};--a:{st['a']};--s:{st['s']};--m:{st['m']};"
        f"--stage-bg:{st['stage_bg']};--body-bg:{st['body_bg']};--dark-bg:{st['dark_bg']};--dark-fg:{st['dark_fg']};"
        f"--cap-dark:{st['cap_dark']};--cap-light:{st['cap_light']};--cap-hi:{st['cap_hi']};--cap-num:{st['cap_num']};--cap-night:{st['cap_night']};--cap-pill-bg:{st['cap_pill_bg']};"
        f"--h:{st['h_font']};--h-w:{st['h_weight']};--h-ls:{st['h_ls']};--bar-r:{st['bar_r']}}}\n"
        + st["extra_css"]
        + "\n"
        + _texture_css(texture_id, st)
    )


def _style_config(
    st,
    pacing_id="standard",
    caption_style="kinetic",
    bg_texture="auto",
    icon_mode="lottie",
    transition="auto",
):
    pac = PACING_PROFILES.get(pacing_id, PACING_PROFILES["standard"])
    td = max(0.18, round(st["transitionDuration"] + pac["transitionBoost"], 2))
    return {
        "id": st["id"],
        "motion": st["motion"],
        "transitions": st.get("transitions", ["zoom-blur"]),
        "transition": transition if transition in TRANSITION_MODES else "auto",
        "transitionDuration": td,
        "darkCanvas": st["darkCanvas"],
        "capPrimary": st["cap_hi"],
        "capNeg": st["cap_num"],
        "capNight": st["cap_night"],
        "captionStyle": caption_style if caption_style in CAPTION_STYLES else "kinetic",
        "bgTexture": bg_texture if bg_texture in BG_TEXTURES else "auto",
        "iconMode": icon_mode if icon_mode in ICON_MODES else "lottie",
        "pacing": pac["id"],
    }


def build(
    P,
    style_id=None,
    pacing=None,
    caption_style=None,
    bg_texture=None,
    icon_mode=None,
    transition=None,
):
    st = get_style(style_id or P.get("style"))
    pac_id = pacing or P.get("pacing") or "standard"
    pac = PACING_PROFILES.get(pac_id, PACING_PROFILES["standard"])
    cap_id = caption_style or P.get("captionStyle") or "kinetic"
    tex_id = bg_texture or P.get("bgTexture") or "auto"
    ic_mode = icon_mode or P.get("iconMode") or "lottie"
    tr_id = transition or P.get("transition") or "auto"

    S = durations(P, wps=pac["wps"])
    sync = P.get("_sync")
    if sync:
        total = sync["total"]
        words = [(i, w, t) for i, w, t in sync["words"]]
    else:
        total = round(sum(s["duration"] for s in S), 1)
        words = est_words(S, wps=pac["wps"])

    used_lottie = set()
    body = "".join(R[s["type"]](s, st, icon_mode=ic_mode, used_lottie=used_lottie) for s in S)

    all_lottie = _load_lottie_icons() if ic_mode == "lottie" else {}
    subset_lottie = {k: all_lottie[k] for k in sorted(used_lottie) if k in all_lottie}

    e = open(os.path.join(ROOT, "assets", "engine.html"), encoding="utf-8").read()
    sc = [[s.get("id", f"s{i}"), s["duration"], s["line"]] for i, s in enumerate(S)]
    for a, b in [
        ("<!--SECTIONS-->", body),
        ("<!--STYLE_CSS-->", _style_css(st, texture_id=tex_id)),
        (
            "__STYLE_CONFIG__",
            json.dumps(_style_config(st, pac_id, cap_id, tex_id, ic_mode, tr_id), ensure_ascii=False),
        ),
        ("__LOTTIE_ICONS__", json.dumps(subset_lottie, ensure_ascii=False)),
        ("__SCENES__", json.dumps(sc, ensure_ascii=False)),
        ("__CHUNKS__", json.dumps(chunks(words), ensure_ascii=False)),
        ("__TITLE__", esc(P.get("title", "Video"))),
        ("__TOTAL__", f"{total:g}"),
    ]:
        e = e.replace(a, b)
    return e, total


def script(P):
    pac = PACING_PROFILES.get(P.get("pacing") or "standard", PACING_PROFILES["standard"])
    S = durations(P, wps=pac["wps"])
    t = 0
    print("CUE SHEET (generate each line as its own clip, or paste the one-take block)")
    for s in S:
        n = len(s["line"].split())
        flag = "  <-- TOO LONG for slot, shorten the line" if n / s["duration"] > 2.7 else ""
        print(f'{int(t//60):02d}:{t%60:04.1f}  slot {s["duration"]:.1f}s  {n} words{flag}\n         {s["line"]}')
        t += s["duration"]
    print('\nONE-TAKE PASTE BLOCK (ElevenLabs Multilingual v2, speed 1.0)\n```text')
    print("\n\n".join(s["line"] + ("" if i == len(S) - 1 else ' <break time="0.8s" />') for i, s in enumerate(S)))
    print("```")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("project")
    ap.add_argument("-o")
    ap.add_argument("--style", choices=list(STYLES.keys()))
    ap.add_argument("--transition", choices=list(TRANSITION_MODES.keys()))
    ap.add_argument("--pacing", choices=list(PACING_PROFILES.keys()))
    ap.add_argument("--captions", choices=list(CAPTION_STYLES.keys()))
    ap.add_argument("--texture", choices=list(BG_TEXTURES.keys()))
    ap.add_argument("--icons", choices=list(ICON_MODES.keys()))
    ap.add_argument("--script", action="store_true")
    a = ap.parse_args()
    P = json.load(open(a.project, encoding="utf-8"))
    bad = [s["line"] for s in P["scenes"] if "—" in s["line"] or "–" in s["line"]]
    assert not bad, "remove dashes from voice lines: %s" % bad
    if a.script:
        script(P)
    else:
        h, t = build(
            P,
            style_id=a.style,
            pacing=a.pacing,
            caption_style=a.captions,
            bg_texture=a.texture,
            icon_mode=a.icons,
            transition=a.transition,
        )
        open(a.o or "video.html", "w", encoding="utf-8").write(h)
        print("wrote", a.o or "video.html", "total", t, "s", "style", (a.style or P.get("style") or "broll-explainer"))
