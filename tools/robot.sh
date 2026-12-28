#!/bin/bash
# Partida automática sin ventana, a cámara rápida. Uso: tools/robot.sh <args del robot...>  p. ej. tools/robot.sh punto=calle hasta=edificio
cd "$(dirname "$0")/.." || exit 1
timeout "${LIMITE_REAL:-110}" godot --headless --fixed-fps 30 --path . -- --captura robot "$@" 2>&1 | grep -vE "^\s+at: |^$|^\s+GDScript back|BlendSpace1D" | awk '/^\[/ {print; next} !s[$0]++'
