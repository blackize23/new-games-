#!/bin/bash
# Compila todos los scripts del proyecto dentro del motor y lista los errores. Uso: tools/comprueba.sh
cd "$(dirname "$0")/.." || exit 1
timeout 60 godot --headless --import . >/dev/null 2>&1
timeout 60 godot --headless --path . res://src/pruebas/compila.tscn 2>&1 | grep -E "ERROR|at: GDScript|res://|COMPILADOS" | grep -v "^\s*at: .*core/" | head -${1:-40}
