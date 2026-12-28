#!/bin/bash
# Exporta la demo para Windows, macOS (universal) y Linux y la comprime en build/. Uso: tools/exportar/exportar.sh
# Necesita Godot 4.7.2 y sus plantillas de exportación. Regenera export_presets.cfg (no se versiona).
cd "$(dirname "$0")/../.." || exit 1
cp tools/exportar/presets.cfg export_presets.cfg
mkdir -p build/windows build/macos build/linux; touch build/.gdignore
godot --headless --import . >/dev/null 2>&1
E=0
exporta() { godot --headless --path . --export-release "$1" "$2" > "build/$1.log" 2>&1; [ -s "$2" ] || { echo "FALLA $1"; tail -5 "build/$1.log"; return 1; }; }
exporta Windows build/windows/AUSENCIA.exe & a=$!; exporta macOS build/macos/AUSENCIA-demo-macOS.zip & b=$!; exporta Linux build/linux/AUSENCIA.x86_64 & c=$!
wait $a || E=1; wait $b || E=1; wait $c || E=1
grep -hE "ERROR" build/*.log | sort | uniq -c
exit $E
