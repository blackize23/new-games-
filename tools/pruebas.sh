#!/bin/bash
# Pruebas unitarias + partida automática completa del capítulo 1 con las tres respuestas. Uso: tools/pruebas.sh
cd "$(dirname "$0")/.." || exit 1
godot --headless --import . >/dev/null 2>&1
XDG_DATA_HOME="$(mktemp -d)" timeout 60 godot --headless --path . res://src/pruebas/unidad.tscn 2>&1 | grep -E "bien|✗|ERROR"
U=${PIPESTATUS[0]}
D=$(mktemp -d)
for e in verdad mentir callar; do tools/robot.sh punto=casa_noche elige=$e hasta_final limite=900 > "$D/$e" & done; wait
E=0
for e in verdad mentir callar; do echo "capítulo 1 · $e: $(grep ' FIN ' "$D/$e")"; grep -q "FIN PÁGINA FINAL" "$D/$e" || E=1; grep -E "SCRIPT ERROR|^ERROR: [^0-9]" "$D/$e" | sort | uniq -c; done
exit $((U || E))
