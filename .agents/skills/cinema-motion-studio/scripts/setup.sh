#!/usr/bin/env bash
# One-time setup: python deps, headless Chromium, ffmpeg check, speech model.
set -e
pip install -q --break-system-packages sherpa-onnx soundfile playwright pillow librosa numpy scipy matplotlib 2>/dev/null || pip install -q sherpa-onnx soundfile playwright pillow librosa numpy scipy matplotlib
python3 -m playwright install chromium
command -v ffmpeg >/dev/null || { echo "Install ffmpeg first (apt install ffmpeg / brew install ffmpeg)"; exit 1; }
python3 -c "import sys;sys.path.insert(0,'$(dirname "$0")');import sync;sync.model();print('ready')"
