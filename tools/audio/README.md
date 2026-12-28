# tools/audio — generador del audio de AUSENCIA

Todo el audio de `assets/audio/` se genera con este código. No hay grabaciones ni muestras de terceros
salvo el banco FluidR3 GM (piano, cuerda, coro) y el sintetizador de voz SVOX Pico.

## Requisitos

- Python 3.11+ con `numpy scipy soundfile pyloudnorm mido pyworld "setuptools<81"` (y `matplotlib` para los espectrogramas)
- `fluidsynth` + `/usr/share/sounds/sf2/FluidR3_GM.sf2` (paquete `fluid-soundfont-gm`; otra ruta: `AUSENCIA_SF2`)
- `pico2wave` (paquete `libttspico-utils`, multiverse) y `ffmpeg` con libvorbis

## Uso

```bash
PYTHON=/ruta/venv/bin/python ./build_all.sh       # todo
python gen_sfx.py paso_madera                     # solo lo que contenga ese texto
python gen_music.py "menu|intro"                  # expresión regular
python analyze.py music/                          # medidas: LUFS, LRA, pico real, bandas, costura, avisos
python analyze.py png mus_menu /tmp/menu.png      # forma de onda + espectrograma
python build_manifest.py                          # manifest.json + auditoría de nombres (sale con 1 si falta algo)
```

| Archivo | Qué contiene |
|---|---|
| `dsp.py` | Primitivas: ruido periódico, modos, granos, filtros variables, IR sintéticas, limitador, exportación |
| `gen_sfx.py` | 92 efectos mono |
| `gen_voice.py` | TTS → radio / TV / susurro (WORLD, excitación 100 % ruido) |
| `gen_ambience.py` | 14 bucles |
| `score.py` | Motor de partitura: tempo con rubato, humanización, calibración del banco, instrumentos, mezcla |
| `gen_music.py` | La partitura. El motivo está en `score.MOTIF` |
| `check_motif.py` | Mide en la mezcla final que la melodía destaca |

Cada asset usa una semilla derivada de su nombre: regenerar da el mismo resultado.
Los bucles se construyen en un anillo (eventos módulo N, convolución y limitador circulares); si añades un
filtro a un bucle usa `fft_eq`, no `lp`/`bp`, o aparecerá un salto en la costura (`analyze.py` lo marca como `SEAM`).
