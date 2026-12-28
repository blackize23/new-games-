#!/bin/bash
# Ejecuta Godot con Vulkan por software en una pantalla virtual. Uso: tools/captura.sh ANCHOxALTO <args de godot...>
R=$1; shift
export VK_ICD_FILENAMES=/usr/share/vulkan/icd.d/lvp_icd.json
exec xvfb-run -a -s "-screen 0 ${R}x24" godot --path "$(dirname "$0")/.." --audio-driver Dummy --resolution "$R" "$@"
