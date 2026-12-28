# AUSENCIA · Arquitectura técnica

**Godot 4.7.2 estable · GDScript con tipos · Forward+ · Jolt.** Motor obtenido de su réplica en SourceForge y verificado con la suma SHA-512 oficial.

**Por qué Godot.** Es gratuito y sin regalías, exporta a macOS, Windows y Linux desde una sola máquina y se puede probar sin ventana. A cambio, no trae el realismo inmediato de Unreal.

## Mapa
| Carpeta | Contenido |
|---|---|
| `src/principal.gd` | Arranque y flujo: ident → menú → capítulo → avance → página final → créditos. `DEMO := true` cierra tras el capítulo 1 |
| `src/nucleo/` | Autocargas: `Juego` (estado, fórmulas, guardado), `Ajustes`, `Textos` |
| `src/historia/` | Guion de cada capítulo como corrutinas |
| `src/mundo/` | Constructor de espacios, casa, calle, puertas, atrezo, base `Nivel` |
| `src/jugador/`, `src/personajes/`, `src/infectados/` | Joe, figuras y animación, IA |
| `src/cine/`, `src/audio/`, `src/interfaz/` | Planos y tiempos; buses, capas y culpa sonora; pantallas |
| `src/pruebas/` | Robot jugador y capturas |
| `assets/data/` | `equilibrio.json`, `textos.es.json` |

## Decisiones
1. **Espacios construidos por código** (`Constructor`): un muro es una línea con sus huecos y su colisión. Permite iterar sin editor; a cambio, no se retocan a mano en el editor.
2. **El guion es código lineal** con `await`: se lee como una escena.
3. **Un único estado** (`Juego`), serializable a JSON con versión.
4. **Idiomas:** todo el texto está en `textos.<idioma>.json`. Traducir es añadir un fichero.
5. **La cámara cuelga de una montura**, no del `SpringArm3D`: este reescribe la posición de su hijo directo.

## Guardado
`user://` en la carpeta T33Studios/Ausencia: automático y tres ranuras.

## Calidad
Baja, media, alta y ultra cambian escala interna (FSR 2 desde alta), sombras, oclusión y luz indirecta en pantalla, niebla volumétrica, profundidad de campo y nivel de detalle (`Ajustes.aplicar_video`). **El objetivo de 60 FPS no está medido:** la máquina de desarrollo no tiene tarjeta gráfica.

## Herramientas
| Orden | Qué hace |
|---|---|
| `tools/comprueba.sh` | Importa y compila todos los guiones |
| `tools/pruebas.sh` | Unitarias y capítulo 1 completo con las tres respuestas |
| `tools/robot.sh punto=casa_sotano hasta_final` | Partida automática desde un punto |
| `tools/captura.sh 1280x720 …` | Ejecuta con Vulkan por software |
| `tools/exportar/exportar.sh` | Genera las tres versiones en `build/` |
