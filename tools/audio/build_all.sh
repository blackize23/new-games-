#!/usr/bin/env bash
# Regenera TODO el audio de AUSENCIA (unos 6-8 min con 1 proceso).
# PYTHON=/ruta/venv/bin/python AUSENCIA_AUDIO_WORK=/ruta/temporal ./build_all.sh
set -euo pipefail
cd "$(dirname "$0")"
PY="${PYTHON:-python3}"
export OPENBLAS_NUM_THREADS="${OPENBLAS_NUM_THREADS:-2}"
"$PY" gen_sfx.py
"$PY" gen_voice.py
"$PY" gen_ambience.py      # usa los susurros de gen_voice
"$PY" gen_music.py         # usa susurros y respiraciones
"$PY" build_manifest.py
"$PY" analyze.py
"$PY" check_motif.py
