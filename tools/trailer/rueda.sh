#!/bin/bash
# Rueda una toma del tráiler. Uso: tools/trailer/rueda.sh <toma> <carpeta> [previa=n]
export XDG_DATA_HOME="${XDG_DATA_HOME:-$HOME/.local/share}"
"$(dirname "$0")/../captura.sh" "${RES:-1280x536}" --fixed-fps 24 res://src/pruebas/trailer.tscn -- --captura toma=$1 sal=$2 $3 2>&1 | grep -E "TOMA|SCRIPT|ERROR|at:" | sort | uniq -c
