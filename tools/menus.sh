#!/bin/bash
# Prueba de menús, pausa, guardado y carga con pulsaciones reales, sin ventana. Uso: tools/menus.sh
cd "$(dirname "$0")/.." || exit 1
export XDG_DATA_HOME="$(mktemp -d)"
R=$(timeout 100 godot --headless --fixed-fps 30 --path . res://src/pruebas/menus.tscn -- --captura sin_logo 2>&1)
echo "$R" | grep -E "✓|✗|MENÚS|foco en|ERROR"
echo "$R" | grep -q "todo responde" && ! echo "$R" | grep -q "✗"
